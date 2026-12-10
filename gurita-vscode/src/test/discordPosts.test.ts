import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FaultWatch } from '../discordFaults';
import { STATE_COLOURS } from '../discordGoal';
import { keepAllPosts } from '../discordFinishedPosts';
import { SerialKeeper } from '../discordKeeping';
import { type PostFace, type PostsInput, keepMissionPosts, postName } from '../discordPosts';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse, SUPPRESS_NOTIFICATIONS } from '../discordRest';
import { absentStatus } from '../discordStatus';
import { type MissionState, missionPost, rememberIds, setActingUsers, setServerId, storedBridgeState } from '../discordStore';

// The keeper of the mission posts against a scripted Discord: a fake request function answers each
// route from a small model of one server's forums and posts, refusing a write to an archived post
// with 50083 and one to a post or a first message that is gone with 404, as Discord does, and a test
// scripts any other refusal. Every request is recorded with its body, so a test pins exactly what was
// sent. No network connection is opened.

const API = 'https://discord.com/api/v10';
const SERVER = '2200000000000000002';
const CATEGORY = '2200000000000000010';
const FORUM = '2200000000000000011';
const USER = '400000000000000001';
const TAGS = { waiting: '31', running: '32', stopped: '33', idle: '34', absent: '35' };
const ALPHA = 'gurita-vscode/mission_alpha/';
const BETA = 'mission_beta/';
const ALPHA_GOAL = 'Do alpha.\n\nWhole goal at the machine: gurita-vscode/mission\\_alpha/requirements.md';

interface Sent {
  method: string;
  route: string;
  body?: any;
}

interface Post {
  forum: string;
  name: string;
  tags: string[];
  archiveMinutes: number;
  archived: boolean;
  /** The first message as it stands, undefined once deleted. */
  message?: any;
}

class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly forums = new Set([FORUM]);
  readonly posts = new Map<string, Post>();
  category = true;
  /** The reply a test scripts for a request, the model's own where it gives none. */
  script: (sent: Sent) => [number, unknown] | undefined = () => undefined;
  /** Awaited before each reply, while a test holds one back. */
  hold: Promise<void> | undefined;
  readonly watch = new FaultWatch();
  readonly rest = new DiscordRest({ token: 'bot-token', request: (url, init) => this.request(url, init), watch: this.watch });
  private next = 9000000000000000000n;

  /** The requests sent since the last take, each as its method and route, with its body. */
  take(): Sent[] {
    return this.sent.splice(0);
  }

  private async request(url: string, init: DiscordRequestInit): Promise<DiscordResponse> {
    assert.ok(url.startsWith(API));
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    const sent: Sent = { method: init.method, route: url.slice(API.length), ...(body === undefined ? {} : { body }) };
    this.sent.push(sent);
    await this.hold;
    const [status, reply] = this.script(sent) ?? this.answer(sent);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(reply === undefined ? '' : JSON.stringify(reply)) };
  }

  private answer({ method, route, body }: Sent): [number, unknown] {
    const unknownChannel: [number, unknown] = [404, { message: 'Unknown Channel', code: 10003 }];
    if (method === 'GET' && route === '/applications/@me') {
      return [200, { id: '1', bot: { id: '1100000000000000001' } }];
    }
    if (method === 'GET' && route === `/channels/${CATEGORY}`) {
      return this.category ? [200, { id: CATEGORY, type: 4, permission_overwrites: [] }] : unknownChannel;
    }
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      const id = (this.next++).toString();
      this.forums.add(id);
      return [201, { ...body, id, available_tags: body.available_tags.map((tag: any, index: number) => ({ ...tag, id: `4${index + 1}` })) }];
    }
    const started = /^\/channels\/([0-9]+)\/threads$/.exec(route);
    if (method === 'POST' && started !== null) {
      if (!this.forums.has(started[1])) {
        return unknownChannel;
      }
      const id = (this.next++).toString();
      this.posts.set(id, { forum: started[1], name: body.name, tags: body.applied_tags, archiveMinutes: body.auto_archive_duration, archived: false, message: body.message });
      return [201, { id }];
    }
    const named = /^\/channels\/([0-9]+)(?:\/messages\/([0-9]+))?$/.exec(route);
    const post = this.posts.get(named?.[1] ?? '');
    if (named === null || post === undefined || !this.forums.has(post.forum)) {
      return unknownChannel;
    }
    if (method === 'DELETE' && named[2] === undefined) {
      this.posts.delete(named[1]);
      return [200, { id: named[1] }];
    }
    assert.strictEqual(method, 'PATCH');
    if (post.archived && body.archived !== false) {
      return [400, { message: 'Thread is archived', code: 50083 }];
    }
    if (named[2] === undefined) {
      post.archived = body.archived ?? post.archived;
      post.tags = body.applied_tags ?? post.tags;
      return [200, { id: named[1] }];
    }
    assert.strictEqual(named[2], named[1], "only a post's first message is ever written to");
    if (post.message === undefined) {
      return [404, { message: 'Unknown Message', code: 10008 }];
    }
    post.message = { ...post.message, ...body };
    return [200, { id: named[1] }];
  }
}

type Storage = PostsInput['workspaceState'];

function storage(): Storage {
  const map = new Map<string, unknown>();
  return {
    get: (key: string) => map.get(key),
    update: (key: string, value: unknown) => {
      map.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve();
    },
  } as Storage;
}

/** A project set up in the new layout, with a user who may act. */
async function connectedProject(): Promise<Storage> {
  const state = storage();
  await setServerId(state, SERVER);
  await setActingUsers(state, [USER]);
  await rememberIds(state, { categoryId: CATEGORY, activeMissionsChannelId: FORUM, stateTags: TAGS });
  return state;
}

function face(mission: string, state: MissionState, text: string, over: Partial<PostFace> = {}): PostFace {
  const name = mission === ALPHA ? 'alpha' : 'beta';
  return {
    path: mission,
    title: `Mission ${name}`,
    status: { state, text },
    goal: { text: `Do ${name}.`, whole: { path: `${mission}requirements.md` } },
    ...over,
  };
}

/** A keeping that is to meet no refusal. */
async function keep(discord: FakeDiscord, workspaceState: Storage, live: PostFace[], over: Partial<PostsInput> = {}): Promise<Sent[]> {
  assert.deepStrictEqual(await keepMissionPosts({ rest: discord.rest, workspaceState, live, ...over }), []);
  return discord.take();
}

function keptId(state: Storage, mission: string): string {
  const id = missionPost(storedBridgeState(state), mission)?.id;
  assert.ok(id !== undefined, `${mission} keeps a post`);
  return id;
}

/** The request editing the first message of `id`. */
function edit(id: string, content: string, state: MissionState, goal = ALPHA_GOAL): Sent {
  return { method: 'PATCH', route: `/channels/${id}/messages/${id}`, body: { content, embeds: [{ description: goal, color: STATE_COLOURS[state] }], allowed_mentions: { parse: [] } } };
}

function tag(id: string, state: MissionState): Sent {
  return { method: 'PATCH', route: `/channels/${id}`, body: { applied_tags: [TAGS[state]] } };
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordPosts.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test("each live mission gets one post, named by its title and tagged by its state, its first message the status and the goal, silent and mentioning no one, and none twice", async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const live = [face(ALPHA, 'idle', '**Idle** at its next step.'), face(BETA, 'running', '**Running**', { goal: undefined })];
  const made = { method: 'POST', route: `/channels/${FORUM}/threads` };
  assert.deepStrictEqual(await keep(discord, state, live), [
    {
      ...made,
      body: {
        name: 'Mission alpha',
        message: {
          content: '**Idle** at its next step.',
          embeds: [{ description: ALPHA_GOAL, color: STATE_COLOURS.idle }],
          allowed_mentions: { parse: [] },
          flags: SUPPRESS_NOTIFICATIONS,
        },
        applied_tags: [TAGS.idle],
        auto_archive_duration: 10080,
      },
    },
    {
      ...made,
      body: {
        name: 'Mission beta',
        message: { content: '**Running**', allowed_mentions: { parse: [] }, flags: SUPPRESS_NOTIFICATIONS },
        applied_tags: [TAGS.running],
        auto_archive_duration: 10080,
      },
    },
  ]);
  assert.strictEqual(discord.posts.size, 2);
  assert.ok(discord.posts.has(keptId(state, ALPHA)));
  assert.deepStrictEqual(await keep(discord, state, live), [], 'nothing changed, so nothing is sent, though nothing but the store was held between the two');
});

test('a project whose forum is not remembered gets nothing sent', async () => {
  const discord = new FakeDiscord();
  assert.deepStrictEqual(await keep(discord, storage(), [face(ALPHA, 'idle', 'x')]), []);
});

test("a post's name is the title cut to Discord's limit, or the path where the title is blank", () => {
  assert.strictEqual(postName(' A title ', ALPHA), 'A title');
  assert.strictEqual(postName('é'.repeat(101), ALPHA), 'é'.repeat(100));
  assert.strictEqual(postName(' ', ALPHA), ALPHA);
});

test('the first message is edited in place only where it changed, and the tag set in a request of its own only when the state changes, no request renaming the post', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  await keep(discord, state, [face(ALPHA, 'running', '**Running**\nRun: line 1'), face(BETA, 'idle', '**Idle**')]);
  const id = keptId(state, ALPHA);
  const beta = face(BETA, 'idle', '**Idle**');

  assert.deepStrictEqual(await keep(discord, state, [face(ALPHA, 'running', '**Running**\nRun: line 2', { title: 'A new title' }), beta]), [edit(id, '**Running**\nRun: line 2', 'running')]);
  const grown = ALPHA_GOAL.replace('Do alpha.', 'Do alpha and more.');
  assert.deepStrictEqual(
    await keep(discord, state, [face(ALPHA, 'running', '**Running**\nRun: line 2', { goal: { text: 'Do alpha and more.', whole: { path: `${ALPHA}requirements.md` } } }), beta]),
    [edit(id, '**Running**\nRun: line 2', 'running', grown)],
    'a changed goal is edited in',
  );
  assert.deepStrictEqual(await keep(discord, state, [face(ALPHA, 'running', '**Running**\nRun: line 2', { goal: undefined }), beta]), [], 'a goal that does not read is left as drawn');
  assert.deepStrictEqual(
    await keep(discord, state, [face(ALPHA, 'stopped', '**Stopped**', { goal: undefined }), beta]),
    [tag(id, 'stopped'), edit(id, '**Stopped**', 'stopped', grown)],
  );

  discord.posts.get(id)!.tags = ['77'];
  assert.deepStrictEqual(await keep(discord, state, [face(ALPHA, 'stopped', '**Stopped** again', { goal: undefined }), beta]), [edit(id, '**Stopped** again', 'stopped', grown)]);
  assert.deepStrictEqual(discord.posts.get(id)!.tags, ['77'], 'a tag changed by hand stands until the next change of state');
  assert.strictEqual(discord.posts.get(id)!.name, 'Mission alpha');
});

test("a setup's keeping edits every first message afresh and makes none twice", async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const live = [face(ALPHA, 'idle', '**Idle**')];
  await keep(discord, state, live);
  assert.deepStrictEqual(await keep(discord, state, live, { atSetup: true }), [edit(keptId(state, ALPHA), '**Idle**', 'idle')]);
});

test('a post found archived is reopened in the request that changes its tag, and then its message is edited', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  await keep(discord, state, [face(ALPHA, 'idle', '**Idle**')]);
  const id = keptId(state, ALPHA);
  discord.posts.get(id)!.archived = true;
  assert.deepStrictEqual(await keep(discord, state, [face(ALPHA, 'idle', '**Idle**')]), [], 'an archived post with nothing new stays archived');
  assert.deepStrictEqual(await keep(discord, state, [face(ALPHA, 'running', '**Running**')]), [
    tag(id, 'running'),
    { method: 'PATCH', route: `/channels/${id}`, body: { archived: false, applied_tags: [TAGS.running] } },
    edit(id, '**Running**', 'running'),
  ]);
  const post = discord.posts.get(id)!;
  assert.deepStrictEqual([post.archived, post.tags, post.message.content], [false, [TAGS.running], '**Running**']);
});

test('a post found archived whose state did not change is reopened with its tags left, then edited', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  await keep(discord, state, [face(ALPHA, 'idle', '**Idle**')]);
  const id = keptId(state, ALPHA);
  Object.assign(discord.posts.get(id)!, { archived: true, tags: ['77'] });
  const changed = edit(id, '**Idle**\nTasks: 1 of 2 done', 'idle');
  assert.deepStrictEqual(await keep(discord, state, [face(ALPHA, 'idle', '**Idle**\nTasks: 1 of 2 done')]), [
    changed,
    { method: 'PATCH', route: `/channels/${id}`, body: { archived: false } },
    changed,
  ]);
  assert.deepStrictEqual(discord.posts.get(id)!.tags, ['77']);
});

test('a mission gone without a finish keeps its post under the not checked out tag and is drawn again when it returns', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const alpha = face(ALPHA, 'running', '**Running**');
  await keep(discord, state, [alpha]);
  const id = keptId(state, ALPHA);
  const gone = absentStatus().text;
  assert.deepStrictEqual(await keep(discord, state, [], { finished: new Set([ALPHA]) }), [], "a finished mission's post is left as it stands");
  assert.deepStrictEqual(await keep(discord, state, []), [tag(id, 'absent'), edit(id, gone, 'absent')]);
  assert.match(discord.posts.get(id)!.message.content, /^\*\*Not checked out\*\*\n.*not in the checked-out tree/);
  assert.deepStrictEqual(await keep(discord, state, []), []);
  assert.deepStrictEqual(await keep(discord, state, [alpha]), [tag(id, 'running'), edit(id, '**Running**', 'running')]);
  assert.strictEqual(keptId(state, ALPHA), id);
  assert.strictEqual(discord.posts.size, 1);
});

test('a post left without its first message is removed and made anew, its new id kept in place of the old', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  await keep(discord, state, [face(ALPHA, 'idle', '**Idle**')]);
  const old = keptId(state, ALPHA);
  discord.posts.get(old)!.message = undefined;
  const sent = await keep(discord, state, [face(ALPHA, 'idle', '**Idle**\nTasks: 1 of 2 done', { title: 'Alpha renamed' })]);
  assert.deepStrictEqual(sent.map(({ method, route }) => [method, route]), [
    ['PATCH', `/channels/${old}/messages/${old}`],
    ['DELETE', `/channels/${old}`],
    ['POST', `/channels/${FORUM}/threads`],
  ]);
  assert.deepStrictEqual(sent[2].body, {
    name: 'Alpha renamed',
    message: { ...edit(old, '**Idle**\nTasks: 1 of 2 done', 'idle').body, flags: SUPPRESS_NOTIFICATIONS },
    applied_tags: [TAGS.idle],
    auto_archive_duration: 10080,
  });
  const id = keptId(state, ALPHA);
  assert.notStrictEqual(id, old);
  assert.deepStrictEqual([...discord.posts.keys()], [id]);
});

test('a post gone whole is made anew, a live mission\'s and one not checked out alike', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const live = [face(ALPHA, 'idle', '**Idle**'), face(BETA, 'idle', '**Idle**')];
  await keep(discord, state, live);
  discord.posts.clear();
  const sent = await keep(discord, state, [face(ALPHA, 'running', '**Running**')]);
  assert.deepStrictEqual(sent.filter((each) => each.method === 'POST').map(({ body }) => [body.name, body.applied_tags, body.message.flags]), [
    ['Mission alpha', [TAGS.running], SUPPRESS_NOTIFICATIONS],
    ['Mission beta', [TAGS.absent], SUPPRESS_NOTIFICATIONS],
  ]);
  assert.deepStrictEqual([...discord.posts.keys()], [keptId(state, ALPHA), keptId(state, BETA)]);
});

test('what is left of a post that cannot be removed is kept, no second post made, and the next keeping repairs it', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const live = [face(ALPHA, 'idle', '**Idle**')];
  await keep(discord, state, live);
  const old = keptId(state, ALPHA);
  discord.posts.get(old)!.message = undefined;
  discord.script = ({ method }) => (method === 'DELETE' ? [403, { message: 'Missing Permissions', code: 50013 }] : undefined);
  discord.watch.drain();
  assert.deepStrictEqual(await keepMissionPosts({ rest: discord.rest, workspaceState: state, live, atSetup: true }), [
    { mission: ALPHA, text: `Discord refused to remove what is left of the post of the mission ${ALPHA}: 403 Missing Permissions (50013).` },
  ]);
  assert.strictEqual(keptId(state, ALPHA), old);
  assert.strictEqual(discord.watch.drain().refused.at(-1)?.repair, true, 'the removal goes out as a repair');
  discord.script = () => undefined;
  discord.take();
  assert.deepStrictEqual((await keep(discord, state, live)).map(({ method }) => method), ['PATCH', 'DELETE', 'POST']);
  assert.notStrictEqual(keptId(state, ALPHA), old);
  assert.strictEqual(discord.posts.size, 1);
});

test('a refused tag, edit, or post is answered for its mission, the others kept, and sent again by the next keeping', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const refused: [number, unknown] = [403, { message: 'Missing Permissions', code: 50013 }];
  const why = '403 Missing Permissions (50013).';
  discord.script = ({ method, body }) => (method === 'POST' && body.name === 'Mission alpha' ? refused : undefined);
  const at = (live: PostFace[]) => keepMissionPosts({ rest: discord.rest, workspaceState: state, live });
  assert.deepStrictEqual(await at([face(ALPHA, 'idle', '**Idle**'), face(BETA, 'idle', '**Idle**')]), [{ mission: ALPHA, text: `Discord refused to make the post of the mission ${ALPHA}: ${why}` }]);
  assert.strictEqual(missionPost(storedBridgeState(state), ALPHA), undefined);
  keptId(state, BETA);

  discord.script = () => undefined;
  await keep(discord, state, [face(ALPHA, 'idle', '**Idle**'), face(BETA, 'idle', '**Idle**')]);
  const id = keptId(state, ALPHA);
  discord.script = ({ method }) => (method === 'PATCH' ? refused : undefined);
  const running = [face(ALPHA, 'running', '**Running**'), face(BETA, 'idle', '**Idle**')];
  assert.deepStrictEqual(await at(running), [
    { mission: ALPHA, text: `Discord refused to tag the post of the mission ${ALPHA}: ${why}` },
    { mission: ALPHA, text: `Discord refused to edit the status message of the mission ${ALPHA}: ${why}` },
  ]);
  discord.script = () => undefined;
  discord.take();
  assert.deepStrictEqual(await keep(discord, state, running), [tag(id, 'running'), edit(id, '**Running**', 'running')]);
});

test('the forum found gone is made again, and every mission gets its post in the new one by the same keeping', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const alpha = face(ALPHA, 'idle', '**Idle**');
  await keep(discord, state, [alpha]);
  discord.forums.clear();
  // Alpha stands unchanged, so only the post Beta is to be given shows that the forum is gone.
  await keep(discord, state, [alpha, face(BETA, 'running', '**Running**')]);
  const forum = storedBridgeState(state).activeMissionsChannelId;
  assert.notStrictEqual(forum, FORUM);
  assert.deepStrictEqual([...discord.forums], [forum], 'one forum is made');
  for (const [mission, tagId] of [[ALPHA, '44'], [BETA, '42']] as const) {
    const post = discord.posts.get(keptId(state, mission))!;
    assert.deepStrictEqual([post.forum, post.tags], [forum, [tagId]], "in the new forum, under the new forum's tag");
  }
  assert.strictEqual([...discord.posts.values()].filter((post) => post.forum === forum).length, 2);
  assert.deepStrictEqual(await keep(discord, state, [alpha, face(BETA, 'running', '**Running**')]), []);
});

test('where the category is gone too neither it nor a post is made, and the refusal is answered', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  discord.forums.clear();
  discord.category = false;
  const refusals = await keepMissionPosts({ rest: discord.rest, workspaceState: state, live: [face(ALPHA, 'idle', '**Idle**')] });
  assert.deepStrictEqual(refusals, [{ mission: ALPHA, text: "Discord refused to read the category's permission overwrites: 404 Unknown Channel (10003)." }]);
  assert.strictEqual(discord.take().filter((each) => each.method === 'POST').length, 1, 'the one post refused');
});

test('the keeper runs one keeping at a time, the calls made meanwhile one keeping of the latest values', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const keeper = new SerialKeeper(keepAllPosts);
  let release: () => void = () => undefined;
  discord.hold = new Promise((resolve) => {
    release = resolve;
  });
  const at = (text: string, atSetup = false) => keeper.keep({ rest: discord.rest, workspaceState: state, live: [face(ALPHA, 'idle', text)], finishes: { read: () => Promise.resolve([]) }, atSetup });
  const calls = [at('one'), at('two', true), at('three')];
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(discord.sent.length, 1, 'the second waits for the first');
  release();
  assert.deepStrictEqual(await Promise.all(calls), [[], [], []]);
  const id = keptId(state, ALPHA);
  assert.strictEqual(discord.posts.size, 1);
  assert.deepStrictEqual(discord.take().slice(1), [edit(id, 'three', 'idle')]);
  await at('four');
  assert.deepStrictEqual(discord.take(), [edit(id, 'four', 'idle')], 'a later call runs at once');
});
