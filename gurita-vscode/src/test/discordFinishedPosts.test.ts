import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  type AllPostsInput,
  DISCORD_EPOCH,
  EMBED_DESCRIPTION_LIMIT,
  type FinishedPostsInput,
  type FinishedRecord,
  NO_SUMMARY,
  finishedEmbedText,
  finishedSince,
  keepAllPosts,
  keepFinishedPosts,
  madeOn,
} from '../discordFinishedPosts';
import { SerialKeeper } from '../discordKeeping';
import type { PostFace } from '../discordPosts';
import { type DiscordRequestInit, type DiscordResponse, DiscordRest, SUPPRESS_NOTIFICATIONS } from '../discordRest';
import { absentStatus } from '../discordStatus';
import { missionPost, rememberIds, rememberMissionPost, setServerId, storedBridgeState } from '../discordStore';

// The keeper of the finished missions' posts against a scripted Discord: a fake request function
// holds two forums and their posts, answers every route from them, a 404 for what is gone, records
// each request with its body, and gives whatever other reply a test scripts. The finished missions'
// read is a function the test hands in. No network connection is opened.

const API = 'https://discord.com/api/v10';
const SERVER = '2200000000000000002';
const CATEGORY = '2200000000000000010';
const ACTIVE = '2200000000000000011';
const FINISHED = '2200000000000000013';
const TAGS = { waiting: '31', running: '32', stopped: '33', idle: '34', absent: '35' };
const ALPHA = 'gurita-vscode/mission_alpha/';
const BETA = 'mission_beta/';

/** A Discord id made at noon of the UTC day `day`, the `n`th of that moment. */
function idOn(day: string, n: number): string {
  return (((BigInt(Date.parse(`${day}T12:00:00Z`)) - DISCORD_EPOCH) << 22n) | BigInt(n)).toString();
}

const ALPHA_POST = idOn('2026-12-01', 1);
const BETA_POST = idOn('2026-12-01', 2);

interface Sent {
  method: string;
  route: string;
  body?: any;
}

class FakeDiscord {
  readonly sent: Sent[] = [];
  /** Each forum's posts, by the post's id, with the body each was started with. */
  readonly forums = new Map<string, Map<string, any>>([
    [ACTIVE, new Map([[ALPHA_POST, {}], [BETA_POST, {}]])],
    [FINISHED, new Map()],
  ]);
  category = true;
  /** The reply a test scripts for a request, the model's own where it gives none. */
  script: (sent: Sent) => [number, unknown] | undefined = () => undefined;
  /** Awaited before each reply, while a test holds one back. */
  hold: Promise<void> | undefined;
  readonly rest = new DiscordRest({ token: 'bot-token', request: (url, init) => this.request(url, init) });
  private made = 10;

  /** The requests sent since the last take. */
  take(): Sent[] {
    return this.sent.splice(0);
  }

  /** The names of the posts standing in the forum `forum`. */
  names(forum: string): string[] {
    return [...(this.forums.get(forum)?.values() ?? [])].map((each) => each.name);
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
    const gone: [number, unknown] = [404, { message: 'Unknown Channel', code: 10003 }];
    if (method === 'GET' && route === '/applications/@me') {
      return [200, { id: '1', bot: { id: '1100000000000000001' } }];
    }
    if (method === 'GET' && route === `/channels/${CATEGORY}`) {
      return this.category ? [200, { id: CATEGORY, type: 4, permission_overwrites: [] }] : gone;
    }
    const id = idOn('2026-12-10', this.made++);
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      this.forums.set(id, new Map());
      return [201, { ...body, id }];
    }
    const started = /^\/channels\/([0-9]+)\/threads$/.exec(route);
    if (method === 'POST' && started !== null) {
      const forum = this.forums.get(started[1]);
      if (forum === undefined) {
        return gone;
      }
      forum.set(id, body);
      return [201, { id }];
    }
    const named = /^\/channels\/([0-9]+)(?:\/messages\/\1)?$/.exec(route);
    const forum = [...this.forums.values()].find((posts) => posts.has(named?.[1] ?? ''));
    if (named === null || forum === undefined) {
      return gone;
    }
    if (method === 'DELETE') {
      forum.delete(named[1]);
    } else {
      assert.strictEqual(method, 'PATCH');
    }
    return [200, { id: named[1] }];
  }
}

type Storage = FinishedPostsInput['workspaceState'];

/** A project set up in the new layout, each mission of `kept` keeping its post in `active-missions`. */
async function connectedProject(kept: Record<string, string> = { [ALPHA]: ALPHA_POST }): Promise<Storage> {
  const map = new Map<string, unknown>();
  const state = {
    get: (key: string) => map.get(key),
    update: (key: string, value: unknown) => {
      map.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve();
    },
  } as Storage;
  await setServerId(state, SERVER);
  await rememberIds(state, { categoryId: CATEGORY, activeMissionsChannelId: ACTIVE, finishedMissionsChannelId: FINISHED, stateTags: TAGS });
  for (const [mission, id] of Object.entries(kept)) {
    await rememberMissionPost(state, mission, { id, forum: ACTIVE, name: mission, state: 'running', content: '**Running**' });
  }
  return state;
}

const RECORD: FinishedRecord = { path: ALPHA, title: 'Mission alpha', date: '2026-12-08', summary: '- The alpha stands.\n- Its `tests` pass.' };
const BETA_RECORD: FinishedRecord = { ...RECORD, path: BETA, title: 'Mission beta' };
const DESCRIPTION = `**Mission alpha**\ngurita-vscode/mission\\_alpha/\nFinished on 2026-12-08.\n\n${RECORD.summary}`;

/** A read of the finished missions listing `records`, recording each set of gone missions it is asked about. */
function reader(...records: FinishedRecord[]): { asked: string[][]; read: FinishedPostsInput['read'] } {
  const asked: string[][] = [];
  return {
    asked,
    read: (gone) => {
      asked.push([...gone]);
      return Promise.resolve(records.filter((each) => gone.includes(each.path)));
    },
  };
}

const routes = (sent: Sent[]): string[] => sent.map(({ method, route }) => `${method} ${route}`);
const MAKE = `POST /channels/${FINISHED}/threads`;
const REMOVE = `DELETE /channels/${ALPHA_POST}`;
const DENIED: [number, unknown] = [403, { message: 'Missing Permissions', code: 50013 }];

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordFinishedPosts.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a finished mission gets one silent post named by its title, its description in one embed with no button, and then its post in active-missions is removed', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject({ [ALPHA]: ALPHA_POST, [BETA]: BETA_POST });
  const finishes = reader(RECORD);
  const input = { rest: discord.rest, workspaceState, live: [BETA], read: finishes.read };
  assert.deepStrictEqual(await keepFinishedPosts(input), { left: new Set(), refused: [] });
  assert.deepStrictEqual(finishes.asked, [[ALPHA]], 'only the mission gone from the live read is asked about');
  assert.deepStrictEqual(discord.take(), [
    {
      method: 'POST',
      route: `/channels/${FINISHED}/threads`,
      body: { name: 'Mission alpha', message: { embeds: [{ description: DESCRIPTION }], allowed_mentions: { parse: [] }, flags: SUPPRESS_NOTIFICATIONS } },
    },
    { method: 'DELETE', route: `/channels/${ALPHA_POST}` },
  ]);
  const state = storedBridgeState(workspaceState);
  assert.strictEqual(missionPost(state, ALPHA), undefined);
  assert.ok(missionPost(state, BETA) !== undefined, "a live mission's post is kept");
  const [id] = discord.forums.get(FINISHED)!.keys();
  assert.deepStrictEqual(state.finishedMissionPosts, [{ id, forum: FINISHED, mission: ALPHA, for: ALPHA_POST }]);

  await keepFinishedPosts(input);
  assert.deepStrictEqual(discord.take(), [], 'a second keeping finds nothing to do');
  assert.strictEqual(finishes.asked.length, 1, 'and reads no finish');
});

test('a description past the limit is cut within 4,096 characters at a whole word and ends with the mark, one at the limit standing whole', async () => {
  const head = finishedEmbedText({ ...RECORD, summary: 'x' }).length - 1;
  const full = { ...RECORD, summary: 'x'.repeat(EMBED_DESCRIPTION_LIMIT - head) };
  assert.strictEqual(finishedEmbedText(full).length, 4096);
  assert.ok(finishedEmbedText(full).endsWith('xxx'));

  const long = { ...RECORD, summary: Array.from({ length: 900 }, (_, index) => `word${index}é`).join(' ') };
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject();
  await keepFinishedPosts({ rest: discord.rest, workspaceState, live: [], read: reader(long).read });
  const sent = discord.take();
  assert.deepStrictEqual(routes(sent), [MAKE, REMOVE], 'nothing is written beneath the one message');
  const { description } = sent[0].body.message.embeds[0];
  assert.ok([...description].length <= 4096 && [...description].length > 4080, `${[...description].length} characters`);
  assert.match(description, / word[0-9]+é \(\.\.\.\)$/);
});

test('a finish holding no title or no summary is named by its path and says so', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject();
  await keepFinishedPosts({ rest: discord.rest, workspaceState, live: [], read: reader({ ...RECORD, title: '-', summary: '' }).read });
  const { name, message } = discord.take()[0].body;
  assert.strictEqual(name, ALPHA);
  assert.ok(message.embeds[0].description.endsWith(`\n\n${NO_SUMMARY}`));
});

test('a mission whose run still goes, or whose finishes do not read, is left as it stands until they do', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject();
  const input = { rest: discord.rest, workspaceState, live: [] };
  assert.deepStrictEqual(await keepFinishedPosts({ ...input, busy: new Set([ALPHA]), read: reader(RECORD).read }), { left: new Set([ALPHA]), refused: [] });
  assert.deepStrictEqual(await keepFinishedPosts({ ...input, read: () => Promise.resolve(undefined) }), { left: new Set([ALPHA]), refused: [] });
  assert.deepStrictEqual(discord.take(), []);
  await keepFinishedPosts({ ...input, busy: new Set(), read: reader(RECORD).read });
  assert.deepStrictEqual(routes(discord.take()), [MAKE, REMOVE], "the run's end posts it");
});

test('no mission finished before its post was made, and none the bridge keeps no post for, is posted', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject();
  const older = reader({ ...RECORD, date: '2026-11-29' }, BETA_RECORD);
  assert.deepStrictEqual(await keepFinishedPosts({ rest: discord.rest, workspaceState, live: [], read: older.read }), { left: new Set(), refused: [] });
  assert.deepStrictEqual(older.asked, [[ALPHA]], 'a mission with no post is not asked about');
  assert.deepStrictEqual(discord.take(), []);
  assert.ok(missionPost(storedBridgeState(workspaceState), ALPHA) !== undefined);
});

test("a finish counts for a post made on its day or the day after, the slack the author's own time zone takes", () => {
  const post = ((BigInt(Date.UTC(2026, 11, 1, 12)) - DISCORD_EPOCH) << 22n).toString();
  assert.strictEqual(madeOn(post), '2026-12-01');
  assert.ok(finishedSince('2026-12-01', post));
  assert.ok(finishedSince('2026-11-30', post));
  assert.ok(!finishedSince('2026-11-29', post));
});

test('a project whose finished-missions forum is not remembered gets nothing sent', async () => {
  const discord = new FakeDiscord();
  const workspaceState = { get: () => undefined, update: () => Promise.resolve() } as Storage;
  assert.deepStrictEqual(await keepFinishedPosts({ rest: discord.rest, workspaceState, live: [], read: reader(RECORD).read }), { left: new Set(), refused: [] });
  assert.deepStrictEqual(discord.take(), []);
});

test("a refused post leaves the mission's post standing, told for its mission, the others finished, and the next keeping tries again", async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject({ [ALPHA]: ALPHA_POST, [BETA]: BETA_POST });
  const input = { rest: discord.rest, workspaceState, live: [], read: reader(RECORD, BETA_RECORD).read };
  discord.script = ({ method, body }) => (method === 'POST' && body.name === 'Mission alpha' ? DENIED : undefined);
  assert.deepStrictEqual(await keepFinishedPosts(input), {
    left: new Set([ALPHA]),
    refused: [{ mission: ALPHA, text: `Discord refused to make the post of the finished mission ${ALPHA}: 403 Missing Permissions (50013).` }],
  });
  assert.deepStrictEqual(routes(discord.take()), [MAKE, MAKE, `DELETE /channels/${BETA_POST}`]);
  assert.strictEqual(missionPost(storedBridgeState(workspaceState), ALPHA)?.id, ALPHA_POST);

  discord.script = ({ method }) => (method === 'POST' ? [201, {}] : undefined);
  assert.deepStrictEqual((await keepFinishedPosts(input)).refused, [{ mission: ALPHA, text: `Discord gave no post for the finished mission ${ALPHA}.` }]);
  assert.deepStrictEqual(routes(discord.take()), [MAKE]);

  discord.script = () => undefined;
  assert.deepStrictEqual(await keepFinishedPosts(input), { left: new Set(), refused: [] });
  assert.deepStrictEqual(discord.names(FINISHED), ['Mission beta', 'Mission alpha']);
  assert.deepStrictEqual(discord.names(ACTIVE), []);
});

test('a refused removal alone is tried again, the finished post made once, and a post gone already counts as removed', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject();
  const input = { rest: discord.rest, workspaceState, live: [], read: reader(RECORD).read };
  discord.script = ({ method }) => (method === 'DELETE' ? DENIED : undefined);
  assert.deepStrictEqual(await keepFinishedPosts(input), {
    left: new Set([ALPHA]),
    refused: [{ mission: ALPHA, text: `Discord refused to remove the post of the finished mission ${ALPHA}: 403 Missing Permissions (50013).` }],
  });
  assert.deepStrictEqual(routes(discord.take()), [MAKE, REMOVE]);
  discord.script = () => undefined;
  discord.forums.get(ACTIVE)!.clear();
  assert.deepStrictEqual(await keepFinishedPosts(input), { left: new Set(), refused: [] });
  assert.deepStrictEqual(routes(discord.take()), [REMOVE]);
  assert.strictEqual(missionPost(storedBridgeState(workspaceState), ALPHA), undefined);
  assert.deepStrictEqual(discord.names(FINISHED), ['Mission alpha']);
});

test('a path finished a second time gets a second post, the first one kept', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject();
  await keepFinishedPosts({ rest: discord.rest, workspaceState, live: [], read: reader(RECORD).read });
  const again = idOn('2026-12-09', 3);
  discord.forums.get(ACTIVE)!.set(again, {});
  await rememberMissionPost(workspaceState, ALPHA, { id: again, forum: ACTIVE, name: 'Alpha again' });
  await keepFinishedPosts({ rest: discord.rest, workspaceState, live: [], read: reader({ ...RECORD, title: 'Alpha again', date: '2026-12-10' }).read });
  assert.deepStrictEqual(discord.names(FINISHED), ['Mission alpha', 'Alpha again']);
  assert.deepStrictEqual(storedBridgeState(workspaceState).finishedMissionPosts?.map((each) => each.for), [ALPHA_POST, again]);
});

test('the forum found gone is made again once and every finished mission posted in it; where the category is gone too, the refusal is answered and nothing removed', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject({ [ALPHA]: ALPHA_POST, [BETA]: BETA_POST });
  const input = { rest: discord.rest, workspaceState, live: [], read: reader(RECORD, BETA_RECORD).read };
  discord.forums.delete(FINISHED);
  discord.category = false;
  const { left, refused } = await keepFinishedPosts(input);
  assert.deepStrictEqual(left, new Set([ALPHA, BETA]));
  assert.deepStrictEqual(refused.map((each) => each.text), Array(2).fill("Discord refused to read the category's permission overwrites: 404 Unknown Channel (10003)."));
  assert.deepStrictEqual(discord.take().filter((each) => each.method === 'DELETE'), []);

  discord.category = true;
  assert.deepStrictEqual(await keepFinishedPosts(input), { left: new Set(), refused: [] });
  const forum = storedBridgeState(workspaceState).finishedMissionsChannelId!;
  assert.notStrictEqual(forum, FINISHED);
  assert.deepStrictEqual([...discord.forums.keys()], [ACTIVE, forum], 'one forum is made');
  assert.deepStrictEqual(discord.names(forum), ['Mission alpha', 'Mission beta']);
  assert.deepStrictEqual(discord.names(ACTIVE), []);
});

const face = (mission: string, text: string): PostFace => ({ path: mission, title: mission, status: { state: 'running', text } });

test('one keeping of all posts finishes first, leaves a finish not yet done with untouched, and draws a mission gone without one as not checked out', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject({ [ALPHA]: ALPHA_POST, [BETA]: BETA_POST });
  const input: AllPostsInput = { rest: discord.rest, workspaceState, live: [], finishes: { read: reader(RECORD).read } };
  discord.script = ({ method }) => (method === 'POST' ? DENIED : undefined);
  const refusals = await keepAllPosts(input);
  assert.deepStrictEqual(refusals.map((each) => each.mission), [ALPHA]);
  const absent = [`PATCH /channels/${BETA_POST}`, `PATCH /channels/${BETA_POST}/messages/${BETA_POST}`];
  const sent = discord.take();
  assert.deepStrictEqual(routes(sent), [MAKE, ...absent], "the finished mission's post is not tagged not checked out");
  assert.strictEqual(sent[2].body.content, absentStatus().text);
  discord.script = () => undefined;
  assert.deepStrictEqual(await keepAllPosts(input), []);
  assert.deepStrictEqual(routes(discord.take()), [MAKE, REMOVE]);
});

test('kept one keeping at a time, a finish met while one still draws the mission as live makes it no second post', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedProject();
  const keeper = new SerialKeeper(keepAllPosts);
  let release: () => void = () => undefined;
  discord.hold = new Promise((resolve) => {
    release = resolve;
  });
  const keep = (live: PostFace[]) => keeper.keep({ rest: discord.rest, workspaceState, live, finishes: { read: reader(RECORD).read } });
  const calls = [keep([face(ALPHA, '**Running** on')]), keep([]), keep([])];
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(discord.sent.length, 1, 'the finish waits for the keeping before it');
  release();
  assert.deepStrictEqual(await Promise.all(calls), [[], [], []]);
  assert.deepStrictEqual(routes(discord.take()), [`PATCH /channels/${ALPHA_POST}/messages/${ALPHA_POST}`, MAKE, REMOVE]);
});
