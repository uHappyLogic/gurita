import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { SerialKeeper } from '../discordKeeping';
import type { IdeaRefusal } from '../discordIdeaPosts';
import { type LayoutMission, keepLayout } from '../discordLayout';
import type { PostRefusal } from '../discordPosts';
import { REBUILD_STEPS, REBUILD_STEP_NAMES, type RebuildInput, type RebuildOutcome, planRebuild, rebuildDiscord, rebuildQuestion } from '../discordRebuild';
import { DiscordRest } from '../discordRest';
import { SEND_MESSAGES } from '../discordStanding';
import { BRIDGE_KEY, LAYOUT_NUMBER, disconnect, isResting, isSetUp, maySend, rememberFinishedMissionPost, rememberIds, setServerId, storedBridgeState } from '../discordStore';
import { type MissionDocuments, documentFacts } from '../documents';
import { parseIdeaDocument } from '../ideaDocument';
import type { Idea } from '../ideas';
import { BOT_ID, FakeServer, SERVER_ID, type Sent } from './fakeServer';

// The rebuild against one scripted server: what it lists, what it removes whatever the bridge
// remembers, and the layout it makes, the missions kept through the window's own kind of keeper. No
// network connection is opened, the Gateway connection a stand-in answering as the test scripts.

const TOKEN = 'bot-token';
const ALPHA = { path: 'pkg/mission_alpha/', title: 'Alpha' };
const BETA = { path: 'mission_beta/', title: 'Beta' };
/** An idea handed over before the rebuild. */
const SPARK: Idea = {
  path: 'ideas/spark/',
  title: 'Spark',
  document: parseIdeaDocument('# Spark\n\n## Goal\n\nA goal.\n\n## Open questions\n\nHanded over as `mission_beta/`.\n'),
  state: { state: 'handed-over' },
};
const OVERWRITES = [{ id: SERVER_ID, type: 0, allow: '0', deny: '1024' }, { id: BOT_ID, type: 1, allow: '1024', deny: '0' }];
const FORBIDDEN = { status: 403, body: { message: 'Missing Permissions', code: 50013 } };

function live(mission: { path: string; title: string }): LayoutMission {
  const questions: MissionDocuments['questions'] = { state: 'read', questions: [] };
  const tasks: MissionDocuments['tasks'] = { state: 'read', remaining: [] };
  return {
    mission,
    documents: { introduction: { state: 'read', title: mission.title, goal: 'A goal.' }, questions, tasks, facts: documentFacts(questions, tasks) },
    workflow: { step: 'derive', defaultPane: 'questions' },
    run: { running: false },
    facts: { sessions: [] },
  };
}

interface Project {
  server: FakeServer;
  workspaceState: RebuildInput['workspaceState'];
  rest: DiscordRest;
  /** The missions a keeping finds live, and every path it asked the finishes for. */
  missions: LayoutMission[];
  asked: string[][];
  /** What every keeping waits for once its inbox is kept, resolved unless a test holds it. */
  gate: Promise<void>;
  /** One keeping of `missions` through the project's one keeper. */
  keep: (atSetup?: boolean) => Promise<(PostRefusal | IdeaRefusal)[]>;
  rebuild: (values?: { token?: undefined; connection?: 'up' | 'refused' | 'timeout' }) => Promise<{ outcome: RebuildOutcome; connects: number }>;
}

/** A project set up in a server of its own, its category holding the four standing channels, the missions Alpha and Beta live. */
async function project(): Promise<Project> {
  const map = new Map<string, unknown>();
  const workspaceState = {
    get: (key: string) => map.get(key),
    update: (key: string, value: unknown) => (map.set(key, JSON.parse(JSON.stringify(value))), Promise.resolve()),
  } as RebuildInput['workspaceState'];
  const server = new FakeServer();
  const ids = server.setUp();
  server.channels.get(ids.categoryId).permission_overwrites = OVERWRITES;
  await setServerId(workspaceState, SERVER_ID);
  await rememberIds(workspaceState, ids);
  const rest = new DiscordRest({ token: TOKEN, request: server.request });
  const made: Project = {
    server,
    workspaceState,
    rest,
    missions: [live(ALPHA), live(BETA)],
    asked: [],
    gate: Promise.resolve(),
    keep: (atSetup = false) => keeper.keep({ atSetup }),
    rebuild: async (values = {}) => {
      let connects = 0;
      const outcome = await rebuildDiscord({
        token: 'token' in values ? values.token : TOKEN,
        workspaceState,
        rest,
        alone: (work) => keeper.alone(work),
        keep: async () => assert.deepStrictEqual(await made.keep(true), []),
        connect: () => {
          connects++;
          return Promise.resolve(values.connection ?? 'up');
        },
      });
      return { outcome, connects };
    },
  };
  const keeper = new SerialKeeper(({ atSetup }: { atSetup?: boolean }) =>
    keepLayout({
      rest,
      workspaceState,
      missions: made.missions,
      done: () => made.gate.then(() => '3 of 5'),
      whole: (mission) => Promise.resolve({ path: `${mission}requirements.md` }),
      ideas: { ideas: [SPARK], whole: (idea) => Promise.resolve({ path: `${idea}idea.md` }) },
      finishes: {
        read: (gone) => {
          made.asked.push([...gone]);
          return Promise.resolve(gone.map((path) => ({ path, title: 'Finished', date: '2999-01-01', summary: '- Done.' })));
        },
        busy: new Set(),
      },
      atSetup,
    }),
  );
  return made;
}

const writes = (sent: readonly Sent[]): Sent[] => sent.filter((each) => each.method !== 'GET');
const removed = (sent: readonly Sent[]): string[] => sent.filter((each) => each.method === 'DELETE').map((each) => each.route.slice('/channels/'.length));

/** The names of the channels standing in the project's category. */
function inCategory({ server, workspaceState }: Project): string[] {
  const { categoryId } = storedBridgeState(workspaceState);
  return [...server.channels.values()].filter((each) => each.parent_id === categoryId).map((each) => each.name);
}

test('the module imports nothing from vscode, and each step has its name', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordRebuild.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
  assert.deepStrictEqual(Object.keys(REBUILD_STEP_NAMES), [...REBUILD_STEPS]);
});

test("the plan names the category and every channel a rebuild removes, with the posts going with them, and changes nothing", async () => {
  const each = await project();
  const { server, workspaceState } = each;
  await each.keep();
  const { categoryId, needsYouChannelId, finishedMissionsChannelId } = storedBridgeState(workspaceState);
  await rememberFinishedMissionPost(workspaceState, { id: '73', forum: finishedMissionsChannelId!, mission: 'mission_gone/', for: '74' });
  await rememberFinishedMissionPost(workspaceState, { id: '75', forum: '76', mission: 'mission_older/', for: '77' });
  server.make({ name: 'pkg-mission-alpha', type: 0, parent_id: categoryId });
  server.make({ name: 'general', type: 0 });
  server.channels.get(needsYouChannelId!).parent_id = null;
  const before = storedBridgeState(workspaceState);
  server.take();
  assert.deepStrictEqual(await planRebuild({ rest: each.rest, workspaceState }), {
    ok: true,
    value: { categoryName: 'Gurita', channels: ['active-missions', 'needs-you', 'finished-missions', 'development-ideas', 'pkg-mission-alpha'], missionPosts: 2, ideaPosts: 1, finishedPosts: 1 },
  });
  assert.deepStrictEqual(writes(server.sent), []);
  assert.deepStrictEqual(storedBridgeState(workspaceState), before);
});

test('the question names the category, every channel, and the posts going with them, and says where none stands', () => {
  const question = rebuildQuestion({ categoryName: 'Gurita', channels: ['active-missions', 'general'], missionPosts: 2, ideaPosts: 3, finishedPosts: 1 });
  assert.match(question.message, /Gurita/);
  assert.match(question.detail, /: active-missions, general\.\n\n2 mission posts, 3 idea posts, and 1 finished post go with them/);
  assert.match(question.detail, /Discord cannot undo the removal\./);
  const empty = rebuildQuestion({ categoryName: 'Gurita', channels: [], missionPosts: 0, ideaPosts: 0, finishedPosts: 0 });
  assert.match(empty.detail, /^No channel stands in the category to remove\.\n\nDiscord cannot undo the removal\./);
});

test('a list that cannot be worked out is answered with its cause, and the rebuild stops on it at the category step, nothing removed', async () => {
  const elsewhere = '1399999999999999999';
  const cases: { name: string; arrange: (each: Project) => unknown; cause: RegExp }[] = [
    { name: 'disconnected', arrange: ({ workspaceState }) => disconnect(workspaceState), cause: /^The project is not set up: Set up Discord first\.$/ },
    {
      name: 'the category deleted',
      arrange: ({ server, workspaceState }) => server.channels.delete(storedBridgeState(workspaceState).categoryId!),
      cause: /^The category was deleted in Discord: Set up Discord creates it afresh\.$/,
    },
    {
      name: "another server's category",
      arrange: ({ server, workspaceState }) => (server.channels.get(storedBridgeState(workspaceState).categoryId!).guild_id = elsewhere),
      cause: new RegExp(`^The category remembered is none of the server ${SERVER_ID}:`),
    },
    {
      name: 'the category closed to the bot',
      arrange: ({ server, workspaceState }) => {
        const route = `/channels/${storedBridgeState(workspaceState).categoryId}`;
        server.script = (sent) => (sent.route === route ? FORBIDDEN : undefined);
      },
      cause: /^Discord refused to read the category: 403 Missing Permissions \(50013\)\.$/,
    },
    {
      name: 'the list refused',
      arrange: ({ server }) => (server.script = ({ route }) => (route === `/guilds/${SERVER_ID}/channels` ? FORBIDDEN : undefined)),
      cause: /^Discord refused to list the server's channels: 403 Missing Permissions \(50013\)\.$/,
    },
    {
      name: 'no list given',
      arrange: ({ server }) => (server.script = ({ route }) => (route === `/guilds/${SERVER_ID}/channels` ? { status: 200, body: {} } : undefined)),
      cause: /^Discord gave no list of the server's channels\.$/,
    },
  ];
  for (const { name, arrange, cause } of cases) {
    const each = await project();
    await each.keep();
    await arrange(each);
    const before = storedBridgeState(each.workspaceState);
    each.server.take();
    const plan = await planRebuild(each);
    assert.ok(!plan.ok, name);
    assert.match(plan.text, cause, name);
    const { outcome, connects } = await each.rebuild();
    assert.deepStrictEqual(outcome, { ok: false, passed: ['application', 'server'], failed: 'category', cause: plan.text }, name);
    assert.strictEqual(connects, 0, name);
    assert.deepStrictEqual(writes(each.server.sent), [], name);
    assert.deepStrictEqual(storedBridgeState(each.workspaceState), before, name);
  }
});

test("a rebuild stops at a setup's check that fails, the step named with its cause, nothing listed or removed and every id kept", async () => {
  const cases: { name: string; arrange: (each: Project) => unknown; token?: undefined; failed: string; passed: string[]; cause: RegExp }[] = [
    { name: 'no token', arrange: () => {}, token: undefined, failed: 'application', passed: [], cause: /^No bot's token is held for this project\.$/ },
    {
      name: 'a token Discord rejects',
      arrange: ({ server }) => (server.script = ({ route }) => (route === '/applications/@me' ? { status: 401, body: { message: '401: Unauthorized', code: 0 } } : undefined)),
      failed: 'application',
      passed: [],
      cause: /^Discord refused to read the application the token belongs to: 401/,
    },
    { name: 'no server', arrange: ({ workspaceState }) => setServerId(workspaceState, undefined), failed: 'server', passed: ['application'], cause: /^No server is set for this project\.$/ },
    { name: 'the bot not in the server', arrange: ({ server }) => (server.botInServer = false), failed: 'server', passed: ['application'], cause: /^The bot is not in the server/ },
    {
      name: 'a permission lacking',
      arrange: ({ server }) => (server.script = ({ route }) => (route.endsWith('/roles') ? { status: 200, body: [{ id: SERVER_ID, permissions: (274877926416n & ~(1n << 4n)).toString() }] } : undefined)),
      failed: 'server',
      passed: ['application'],
      cause: /^The bot does not hold Manage Channels in the server/,
    },
  ];
  for (const each of cases) {
    const standing = await project();
    await standing.keep();
    await each.arrange(standing);
    const before = storedBridgeState(standing.workspaceState);
    standing.server.take();
    const { outcome, connects } = await standing.rebuild('token' in each ? { token: undefined } : {});
    assert.ok(!outcome.ok, each.name);
    assert.deepStrictEqual([outcome.failed, outcome.passed], [each.failed, each.passed], each.name);
    assert.match(outcome.cause, each.cause, each.name);
    assert.strictEqual(connects, 0, each.name);
    assert.deepStrictEqual(writes(standing.server.sent), [], each.name);
    assert.ok(!standing.server.sent.some(({ route }) => route === `/guilds/${SERVER_ID}/channels`), each.name);
    assert.deepStrictEqual(storedBridgeState(standing.workspaceState), before, each.name);
  }
});

test('a rebuild removes every channel of the category whoever made it and a remembered one moved out, keeps the category untouched, and makes the new layout from the live missions and the ideas alone, each channel anew', async () => {
  const each = await project();
  const { server, workspaceState } = each;
  await each.keep();
  const before = storedBridgeState(workspaceState);
  await rememberFinishedMissionPost(workspaceState, { id: '73', forum: before.finishedMissionsChannelId!, mission: 'mission_gone/', for: '74' });
  const category = server.channels.get(before.categoryId!);
  category.name = 'Renamed by its owner';
  const kept = { ...category };
  // An earlier layout's channels, a second forum of the same name, a person's voice channel, and one moved out of the category.
  const unremembered = [
    server.make({ name: 'new-mission', type: 0, parent_id: category.id }),
    server.make({ name: 'mission-alpha', type: 0, parent_id: category.id }),
    server.make({ name: 'active-missions', type: 15, parent_id: category.id }),
    server.make({ name: 'talk', type: 2, parent_id: category.id }),
  ].map((made) => made.id);
  server.channels.get(before.needsYouChannelId!).parent_id = null;
  server.channels.get(before.developmentIdeasChannelId!).parent_id = null;
  const other = server.make({ name: 'Other', type: 4 });
  const spared = [other, server.make({ name: 'needs-you', type: 0, parent_id: other.id }), server.make({ name: 'general', type: 0 })].map((made) => made.id);
  // Beta finished since the last keeping, so nothing of it is live.
  each.missions = [live(ALPHA)];
  server.take();

  const { outcome, connects } = await each.rebuild();
  assert.deepStrictEqual(outcome, { ok: true, passed: [...REBUILD_STEPS], categoryName: 'Renamed by its owner' });
  assert.strictEqual(connects, 1);
  assert.deepStrictEqual(removed(server.sent).sort(), [before.activeMissionsChannelId, before.needsYouChannelId, before.finishedMissionsChannelId, before.developmentIdeasChannelId, ...unremembered].sort());
  assert.deepStrictEqual(server.channels.get(category.id), kept, 'the category keeps its name, place, and overwrites');
  assert.ok(!writes(server.sent).some(({ route }) => route === `/channels/${category.id}`));
  assert.ok(spared.every((id) => server.channels.has(id)), 'nothing outside the category is removed');

  assert.deepStrictEqual(inCategory(each), ['active-missions', 'needs-you', 'finished-missions', 'development-ideas']);
  const creating = server.sent.filter(({ method, route }) => method === 'POST' && route === `/guilds/${SERVER_ID}/channels`);
  const closed = (1024n | SEND_MESSAGES).toString();
  assert.deepStrictEqual(creating.map(({ body }) => [body.name, body.type, body.permission_overwrites]), [
    ['active-missions', 15, [{ ...OVERWRITES[0], deny: closed }, { ...OVERWRITES[1], allow: closed }]],
    ['needs-you', 0, [{ ...OVERWRITES[0], deny: closed }, { ...OVERWRITES[1], allow: closed }]],
    ['finished-missions', 15, OVERWRITES],
    ['development-ideas', 15, [{ ...OVERWRITES[0], deny: closed }, { ...OVERWRITES[1], allow: closed }]],
  ]);
  const order = writes(server.sent).map(({ method, route }) => (method === 'DELETE' ? 'remove' : route.endsWith('/threads') ? 'post' : 'create'));
  assert.deepStrictEqual(order, [...Array(8).fill('remove'), ...Array(4).fill('create'), 'post', 'post'], 'removed, made, and then the missions and the ideas kept');

  const now = storedBridgeState(workspaceState);
  const standing = [...server.channels.values()].filter((channel) => channel.parent_id === category.id).map((channel) => channel.id);
  assert.deepStrictEqual([now.activeMissionsChannelId, now.needsYouChannelId, now.finishedMissionsChannelId, now.developmentIdeasChannelId], standing);
  assert.strictEqual(now.categoryId, category.id);
  assert.deepStrictEqual(Object.values(now.stateTags ?? {}), server.channels.get(standing[0]).available_tags.map((tag: { id: string }) => tag.id));
  assert.deepStrictEqual(Object.values(now.ideaTags ?? {}), server.channels.get(standing[3]).available_tags.map((tag: { id: string }) => tag.id));
  assert.deepStrictEqual([...server.posts.values()].map((post) => [post.forum, post.name]), [[standing[0], 'Alpha'], [standing[3], 'Spark']], 'no mission finished before is posted');
  assert.deepStrictEqual(Object.keys(now.missionPosts ?? {}), [ALPHA.path]);
  assert.deepStrictEqual(Object.keys(now.ideaPosts ?? {}), [SPARK.path]);
  const [spark] = server.postsIn('development-ideas');
  assert.deepStrictEqual([spark.tags, spark.message.content], [[now.ideaTags?.['handed-over']], '**Handed over** as the mission mission\\_beta/\nOpen questions: 0'], 'an idea handed over before is posted as marked');
  assert.deepStrictEqual([now.finishedMissionPosts, now.inboxMessages], [undefined, undefined]);
  assert.deepStrictEqual(each.asked, [], 'the finished missions are not even read');
  server.assertNoOldLayout();
});

test('what the bridge held for a channel already deleted by hand is forgotten too', async () => {
  const each = await project();
  await each.keep();
  each.server.handle('DELETE', `/channels/${storedBridgeState(each.workspaceState).activeMissionsChannelId}`);
  each.missions = [live(ALPHA)];
  each.server.take();
  assert.strictEqual((await each.rebuild()).outcome.ok, true);
  assert.deepStrictEqual([...each.server.posts.values()].map((post) => post.name), ['Alpha', 'Spark'], 'Beta, gone since, gets no post');
  assert.deepStrictEqual(inCategory(each), ['active-missions', 'needs-you', 'finished-missions', 'development-ideas']);
});

test('a channel Discord refuses to remove stops the rebuild, what went before it forgotten alone, no keeping makes it again, and the next rebuild goes on', async () => {
  const each = await project();
  const { server, workspaceState } = each;
  await each.keep();
  const before = storedBridgeState(workspaceState);
  server.script = ({ method, route }) => (method === 'DELETE' && route === `/channels/${before.needsYouChannelId}` ? FORBIDDEN : undefined);
  const { outcome, connects } = await each.rebuild();
  assert.deepStrictEqual(outcome, {
    ok: false,
    passed: ['application', 'server', 'category'],
    failed: 'removal',
    cause: 'Discord refused to remove the channel needs-you: 403 Missing Permissions (50013). 1 of the 4 channels was removed before it.',
  });
  assert.strictEqual(connects, 0);
  const { activeMissionsChannelId: _, stateTags: _tags, missionPosts: _posts, ...rest } = before;
  assert.deepStrictEqual(storedBridgeState(workspaceState), rest);
  assert.ok(isSetUp(storedBridgeState(workspaceState)), 'the rebuild can be started again');

  server.take();
  assert.deepStrictEqual(await each.keep(), []);
  assert.deepStrictEqual(writes(server.sent), [], 'the removed forum is not repaired');
  server.script = () => undefined;
  assert.strictEqual((await each.rebuild()).outcome.ok, true);
  assert.deepStrictEqual(inCategory(each), ['active-missions', 'needs-you', 'finished-missions', 'development-ideas']);
  assert.deepStrictEqual(server.postsIn('active-missions').map((post) => post.name), ['Alpha', 'Beta']);
});

test('a channel gone as it is removed counts as removed, and one that cannot be created stops the rebuild with the project still set up', async () => {
  const each = await project();
  const { server, workspaceState } = each;
  const { needsYouChannelId } = storedBridgeState(workspaceState);
  server.script = ({ method, route, body }) => {
    if (method === 'DELETE' && route === `/channels/${needsYouChannelId}`) {
      server.channels.delete(needsYouChannelId!);
      return { status: 404, body: { message: 'Unknown Channel', code: 10003 } };
    }
    return method === 'POST' && body?.name === 'finished-missions' ? FORBIDDEN : undefined;
  };
  const { outcome, connects } = await each.rebuild();
  assert.deepStrictEqual(outcome, {
    ok: false,
    passed: ['application', 'server', 'category', 'removal'],
    failed: 'channels',
    cause: 'Discord refused to create the finished-missions channel: 403 Missing Permissions (50013).',
  });
  assert.strictEqual(connects, 0);
  const { categoryId, activeMissionsChannelId, missionPosts } = storedBridgeState(workspaceState);
  assert.ok(isSetUp(storedBridgeState(workspaceState)));
  assert.deepStrictEqual([server.channels.has(categoryId!), activeMissionsChannelId, missionPosts], [true, undefined, undefined]);
  server.script = () => undefined;
  assert.strictEqual((await each.rebuild()).outcome.ok, true);
  assert.deepStrictEqual(inCategory(each), ['active-missions', 'needs-you', 'finished-missions', 'development-ideas'], 'the two made before the refusal are removed with the rest');
});

test('a Gateway connection refused or not up fails the last step, the new layout standing', async () => {
  for (const [connection, cause] of [['refused', /^Discord refused the Gateway connection/], ['timeout', /did not come up in time/]] as const) {
    const each = await project();
    const { outcome, connects } = await each.rebuild({ connection });
    assert.ok(!outcome.ok);
    assert.deepStrictEqual([outcome.failed, outcome.passed, connects], ['connection', REBUILD_STEPS.slice(0, -1), 1]);
    assert.match(outcome.cause, cause);
    assert.deepStrictEqual(each.server.postsIn('active-missions').map((post) => post.name), ['Alpha', 'Beta']);
  }
});

test('a keeping running as a rebuild starts ends first, and those asked for meanwhile wait for the removal, so none makes a removed channel again', async () => {
  const each = await project();
  const { server } = each;
  server.take();
  // One keeping held in flight and one waiting, the rebuild started over both, and one more asked for at the first removal.
  let release: () => void = () => undefined;
  each.gate = new Promise((resolve) => (release = resolve));
  const keepings = [each.keep(), each.keep()];
  let asked = false;
  server.script = ({ method }) => {
    if (method === 'DELETE' && !asked) {
      asked = true;
      keepings.push(each.keep());
    }
    return undefined;
  };
  const rebuilt = each.rebuild();
  for (let turns = 0; turns < 20; turns++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.ok(server.sent.some(({ route }) => route.endsWith('/roles')), 'the checks, which change nothing, wait for no keeping');
  assert.deepStrictEqual(writes(server.sent), [], 'nothing is removed while the keeping is in flight');
  release();
  assert.strictEqual((await rebuilt).outcome.ok, true);
  assert.deepStrictEqual((await Promise.all(keepings)).flat(), []);
  const changes = writes(server.sent).map(({ method, route }) => (method === 'DELETE' ? 'remove' : route.endsWith('/threads') ? 'post' : 'create'));
  const first = changes.indexOf('remove');
  assert.deepStrictEqual(changes.slice(first, first + 8), [...Array(4).fill('remove'), ...Array(4).fill('create')], 'nothing is sent between them');
  assert.strictEqual(changes.filter((change) => change === 'create').length, 4);
  assert.deepStrictEqual(inCategory(each), ['active-missions', 'needs-you', 'finished-missions', 'development-ideas']);
  assert.deepStrictEqual(server.postsIn('active-missions').map((post) => post.name), ['Alpha', 'Beta']);
});

test("work given the keeper's turn alone holds back the keeping already waiting, and frees the turn where it fails", async () => {
  const told: string[] = [];
  const releases: (() => void)[] = [];
  const held = (): Promise<void> => new Promise((resolve) => releases.push(resolve));
  const keeper = new SerialKeeper(async ({ name }: { atSetup?: boolean; name: string }) => {
    told.push(`${name} starts`);
    await held();
    told.push(`${name} ends`);
  });
  const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const first = keeper.keep({ name: 'first' });
  const second = keeper.keep({ name: 'second' });
  const alone = keeper.alone(async () => {
    told.push('alone starts');
    await held();
    told.push('alone ends');
    throw new Error('refused');
  });
  const failed = assert.rejects(alone, /^Error: refused$/);
  await turn();
  assert.deepStrictEqual(told, ['first starts']);
  releases.shift()!();
  await first;
  await turn();
  assert.deepStrictEqual(told.splice(0), ['first starts', 'first ends', 'alone starts']);
  const third = keeper.keep({ name: 'third' });
  releases.shift()!();
  await failed;
  await turn();
  assert.deepStrictEqual(told, ['alone ends', 'third starts'], 'the one waiting is made once, of the latest input');
  releases.shift()!();
  await Promise.all([second, third]);
});

test('a project at rest with an earlier layout is worked out and rebuilt as any other, and is at rest until the new layout is remembered', async () => {
  const each = await project();
  const { server, workspaceState } = each;
  const { categoryId, finishedMissionsChannelId } = storedBridgeState(workspaceState);
  // As a project connected before a number was stored: its category and one standing channel remembered, and one channel per mission.
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER_ID, actingUsers: [], categoryId, finishedMissionsChannelId });
  server.make({ name: 'pkg-mission-alpha', type: 0, parent_id: categoryId });
  assert.ok(isResting(storedBridgeState(workspaceState)));
  const plan = await planRebuild({ rest: each.rest, workspaceState });
  assert.ok(plan.ok);
  assert.deepStrictEqual(plan.value.channels, ['active-missions', 'needs-you', 'finished-missions', 'development-ideas', 'pkg-mission-alpha']);

  server.script = ({ method, body }) => (method === 'POST' && body?.name === 'finished-missions' ? FORBIDDEN : undefined);
  const stopped = await each.rebuild();
  assert.ok(!stopped.outcome.ok && stopped.connects === 0);
  assert.ok(isResting(storedBridgeState(workspaceState)), 'a rebuild that stopped leaves the rest as it was');

  server.script = () => undefined;
  const { outcome, connects } = await each.rebuild();
  assert.strictEqual(outcome.ok, true);
  assert.strictEqual(connects, 1);
  assert.strictEqual(storedBridgeState(workspaceState).layout, LAYOUT_NUMBER);
  assert.ok(maySend(storedBridgeState(workspaceState)), 'the rest is over');
  assert.deepStrictEqual(inCategory(each), ['active-missions', 'needs-you', 'finished-missions', 'development-ideas']);
  assert.deepStrictEqual(server.postsIn('active-missions').map((post) => post.name), ['Alpha', 'Beta']);
});
