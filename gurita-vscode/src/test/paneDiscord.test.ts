import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { closeTerminal, context, created, discordMissions, git, ideaWindow, missionsProject, missionsSetup, notifications, openWindow, packaged, pageAfter, pane, project, readListing, runs, SELECTION_QUESTIONS, send, SHIPPED_TEXT, windowPosted, workspace, workspaceState } from './paneEditor';
import { FakeServer, SERVER_ID } from './fakeServer';
import { STALE, buttonKey } from '../discordInteractions';
import { END_SESSION_MADE } from '../discordInbox';
import { BRIDGE_KEY, LAYOUT_NUMBER, setActingUsers, setServerId, rememberIds, storeToken, storedBridgeState } from '../discordStore';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the Discord
// bridge as the mission windows and the extension's own wiring reach it: its state, the progress
// file, and the missions' posts.

// The Discord connection mark's posts: the bridge's Gateway client against a fake global
// `WebSocket` whose messages each test delivers, so no network connection is opened.

/** A Gateway socket the bridge opened, the test delivering Discord's messages and closes to it. */
class MarkSocket {
  static made: MarkSocket[] = [];
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {
    MarkSocket.made.push(this);
  }

  send(_data: string): void {}

  close(_code?: number): void {}

  deliver(payload: object): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  /** Hello, then READY: the session is ready, the connection up. */
  comeUp(): void {
    this.deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
    this.deliver({ op: 0, t: 'READY', s: 1, d: { session_id: 'session', resume_gateway_url: 'wss://resume.example' } });
  }
}

const MARKED = 'pkg/mission_marked/';
const MARK_TWO = 'mission_marked_two/';

test("every open mission window is posted each change of the Discord bridge's state the moment its events show it, and every page carries the state standing, none for a project never connected", async () => {
  const home = process.env.HOME;
  const realSocket = (globalThis as { WebSocket?: unknown }).WebSocket;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  (globalThis as { WebSocket: unknown }).WebSocket = MarkSocket;
  const bridge = require('../discordBridge') as typeof import('../discordBridge');
  try {
    const root = project(MARKED, MARK_TWO);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const [omega, two] = [openWindow(MARKED), openWindow(MARK_TWO)];
    const opened = [omega.posts.length, two.posts.length];
    send({ type: 'refresh' });
    await windowPosted(MARKED, 'page', opened[0], (message) => (message.mission as { path?: string }).path === MARKED);
    await windowPosted(MARK_TWO, 'page', opened[1], (message) => (message.mission as { path?: string }).path === MARK_TWO);
    /** The page posted next to the window of `mission` in answer to its ready message. */
    const pageNow = async (mission: string): Promise<Record<string, unknown>> => {
      const from = openWindow(mission).posts.length;
      send({ type: 'ready', mission });
      return windowPosted(mission, 'page', from);
    };
    /** Each window's posts from the counts `from`, taken at once, with no wait for a re-read. */
    const since = (from: [number, number]): [Record<string, unknown>[], Record<string, unknown>[]] => [omega.posts.slice(from[0]), two.posts.slice(from[1])];
    const counts = (): [number, number] => [omega.posts.length, two.posts.length];

    // A project never connected: no state is posted, and the page carries none.
    assert.strictEqual(bridge.bridgeState(), undefined);
    assert.ok(!('discord' in (await pageNow(MARKED))), 'a page of a project never connected carries no state');
    assert.ok(!omega.posts.some((message) => message.type === 'discord'), 'and no state is posted to it');

    // Refused: Discord rejects the token before the session is ready.
    let from = counts();
    bridge.openBridge('token');
    assert.deepStrictEqual(since(from), [[], []], 'a client that has told nothing yet posts nothing');
    MarkSocket.made[0].deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
    MarkSocket.made[0].onclose?.({ code: 4004 });
    assert.deepStrictEqual(since(from), [[{ type: 'discord', state: 'refused' }], [{ type: 'discord', state: 'refused' }]], 'posted to every open window at once');
    assert.strictEqual((await pageNow(MARK_TWO)).discord, 'refused', 'a page posted afterwards carries the state standing');

    // Closed: the state is taken away.
    from = counts();
    bridge.closeBridge();
    assert.deepStrictEqual(since(from), [[{ type: 'discord' }], [{ type: 'discord' }]]);
    assert.ok(!('discord' in (await pageNow(MARKED))));

    // Up, then Reconnecting, then closed again, each posted the moment the client tells it.
    bridge.openBridge('token');
    from = counts();
    MarkSocket.made[1].comeUp();
    assert.deepStrictEqual(since(from), [[{ type: 'discord', state: 'up' }], [{ type: 'discord', state: 'up' }]]);
    assert.strictEqual((await pageNow(MARKED)).discord, 'up');
    from = counts();
    MarkSocket.made[1].onclose?.({ code: 1006 });
    assert.deepStrictEqual(since(from), [[{ type: 'discord', state: 'reconnecting' }], [{ type: 'discord', state: 'reconnecting' }]]);
    assert.strictEqual((await pageNow(MARK_TWO)).discord, 'reconnecting');
    from = counts();
    bridge.closeBridge();
    assert.deepStrictEqual(since(from), [[{ type: 'discord' }], [{ type: 'discord' }]], 'the retry is dropped with the bridge');
    assert.ok(!('discord' in (await pageNow(MARK_TWO))));
    assert.ok(
      [...omega.posts, ...two.posts].filter((message) => message.type === 'discord').every((message) => Object.keys(message).every((key) => key === 'type' || key === 'state')),
      'a state post carries the state alone, nothing of the page',
    );
  } finally {
    bridge.closeBridge();
    (globalThis as { WebSocket?: unknown }).WebSocket = realSocket;
    process.env.HOME = home;
  }
});

/** The live missions of the Discord test below, no earlier test holding a run for either: one with an open question, one with remaining tasks. */
const STATUS_QUESTIONS = 'pkg/mission_status_questions/';
const STATUS_TASKS = 'pkg/mission_status_tasks/';

/** Who clicks in the test below, listed among who may act. */
const CLICKER = '3300000000000000003';

test("a run of a mission is handed a progress file only while the project is connected as it starts, read without waiting from the bridge standing open and the store holding the server's and the category's ids", () => {
  const realSocket = (globalThis as { WebSocket?: unknown }).WebSocket;
  (globalThis as { WebSocket: unknown }).WebSocket = MarkSocket;
  const bridge = require('../discordBridge') as typeof import('../discordBridge');
  const saved = workspaceState.get(BRIDGE_KEY);
  try {
    const reporting = discordMissions.missionRunReports(context);
    const held = { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [], categoryId: '4400000000000000004', layout: LAYOUT_NUMBER };
    workspaceState.delete(BRIDGE_KEY);
    assert.strictEqual(reporting.connected(), false, 'a project never set up');
    workspaceState.set(BRIDGE_KEY, held);
    assert.strictEqual(reporting.connected(), false, 'ids stored while no bridge stands open');
    bridge.openBridge('token');
    assert.strictEqual(reporting.connected(), true, 'the bridge open and the ids stored, whether or not it is up yet');
    assert.strictEqual(discordMissions.connectedNow(context), true);
    workspaceState.set(BRIDGE_KEY, { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [] });
    assert.strictEqual(reporting.connected(), false, "no category's id held");
    workspaceState.set(BRIDGE_KEY, { ...held, disconnected: true });
    assert.strictEqual(reporting.connected(), false, 'disconnected, its ids kept');
    for (const layout of [undefined, LAYOUT_NUMBER - 1, LAYOUT_NUMBER + 1]) {
      workspaceState.set(BRIDGE_KEY, { ...held, layout });
      assert.strictEqual(reporting.connected(), false, `at rest until its rebuild, its layout ${layout}`);
    }
    workspaceState.set(BRIDGE_KEY, held);
    bridge.closeBridge();
    assert.strictEqual(reporting.connected(), false, 'the bridge closed');
  } finally {
    bridge.closeBridge();
    if (saved === undefined) {
      workspaceState.delete(BRIDGE_KEY);
    } else {
      workspaceState.set(BRIDGE_KEY, saved);
    }
    (globalThis as { WebSocket?: unknown }).WebSocket = realSocket;
  }
});

test("a connected project's missions stand in the new layout through the extension's own wiring: every re-read keeps a post per live mission and a message per wait, a task run is drawn on its mission's post and waits in needs-you once it hands a task over, End session is the one click answered, and no request is one of the old layout's", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const realFetch = globalThis.fetch;
  const realSocket = (globalThis as { WebSocket?: unknown }).WebSocket;
  const bridge = require('../discordBridge') as typeof import('../discordBridge');
  const secrets = new Map<string, string>();
  const subscriptions: { dispose(): void }[] = [];
  const bridged = {
    ...context,
    subscriptions,
    secrets: {
      get: (key: string) => Promise.resolve(secrets.get(key)),
      store: (key: string, value: string) => (secrets.set(key, value), Promise.resolve()),
      delete: (key: string) => (secrets.delete(key), Promise.resolve()),
    },
  } as unknown as import('vscode').ExtensionContext;
  const until = async (condition: () => boolean, message: string): Promise<void> => {
    for (let attempt = 0; attempt < 400 && !condition(); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.ok(condition(), message);
  };
  const server = new FakeServer();
  try {
    const root = missionsProject(STATUS_QUESTIONS, STATUS_TASKS);
    /** Commits the open question carrying `pick`, its recommendation, or none. */
    const picked = (pick: string): void => {
      fs.writeFileSync(path.join(root, STATUS_QUESTIONS, 'open_questions.xml'), SELECTION_QUESTIONS.replace('  </open-question>', `${pick}  </open-question>`));
      git(root, 'commit', '-q', '-a', '-m', 'Recommendation: Pane Layout');
    };
    missionsSetup(root, fakeHome);
    const ids = server.setUp();
    await setServerId(bridged.workspaceState, SERVER_ID);
    await setActingUsers(bridged.workspaceState, [CLICKER]);
    await rememberIds(bridged.workspaceState, ids);
    await storeToken(bridged, 'bot-token');
    globalThis.fetch = server.request as unknown as typeof fetch;
    (globalThis as { WebSocket: unknown }).WebSocket = MarkSocket;
    bridge.openBridge('bot-token');
    const socket = MarkSocket.made[MarkSocket.made.length - 1];
    socket.comeUp();
    notifications.length = 0;

    // As the extension's activation registers them.
    discordMissions.registerMissionKeeping(bridged);
    discordMissions.registerInteractions(bridged);
    runs.registerRuns(context, {
      started: () => pane.postRunning(),
      ended: () => {
        pane.postRunning();
        pane.refreshMissions(context);
      },
      stage: pane.recipeStage,
      ideaNotice: ideaWindow.ideaRunEndNotice(context),
      report: discordMissions.missionRunReports(bridged),
    });
    const tag = (mission: string): string | undefined => {
      const post = server.posts.get(storedBridgeState(bridged.workspaceState).missionPosts?.[mission]?.id ?? '');
      return Object.entries(ids.stateTags).find(([, id]) => post?.tags.includes(id))?.[0];
    };
    const content = (mission: string): string => server.posts.get(storedBridgeState(bridged.workspaceState).missionPosts?.[mission]?.id ?? '')?.message.content ?? '';

    // A re-read: a post per live mission and nothing waiting, then the picks coming to stand waiting in needs-you.
    await readListing(STATUS_QUESTIONS, STATUS_TASKS);
    await until(() => tag(STATUS_QUESTIONS) === 'idle' && tag(STATUS_TASKS) === 'idle', 'each live mission has its post');
    assert.strictEqual(server.postsIn('active-missions').length, 2);
    assert.ok(content(STATUS_TASKS).includes('Tasks: 0 of 3 done'), 'its counts read from the project');
    assert.deepStrictEqual(server.inbox(), []);
    picked('    <recommendation option="keep">It stays.</recommendation>\n');
    pane.refreshMissions(context);
    await until(() => server.inbox().length === 1 && tag(STATUS_QUESTIONS) === 'waiting', 'the pick waits to be approved');
    assert.match(server.inbox()[0].content, /1 open question carries a pick to be approved\. It is settled at the machine\.$/);
    picked('');
    pane.refreshMissions(context);
    await until(() => server.inbox().length === 0 && tag(STATUS_QUESTIONS) === 'idle', 'the pick gone, its message is removed');

    // The task run: drawn on its mission's post, then waiting once it hands its task over.
    const count = created.length;
    await pageAfter({ type: 'refresh' }, STATUS_TASKS);
    send({ type: 'runRecipe', mission: STATUS_TASKS, recipe: 'Complete tasks', variant: 'per-task assignment' });
    await until(() => created.length > count, "the page's click starts the run");
    const run = created[count];
    await until(() => tag(STATUS_TASKS) === 'running' && content(STATUS_TASKS).includes('Run: Complete tasks · 0 of 3 done'), 'the run is drawn');
    const files = path.dirname(run.endFile as string);
    const started = Math.floor(Date.now() / 1000);
    fs.writeFileSync(run.args[run.args.indexOf('--session-file') + 1], JSON.stringify({ sessions: [{ title: 'Parse The Input', harness: 'claude', started, session_id: 'session-0' }] }));
    await until(() => content(STATUS_TASKS).includes('· on Parse The Input'), 'its task in flight too');
    assert.deepStrictEqual(discordMissions.drawnButtons(), []);
    fs.writeFileSync(path.join(files, 'progress'), JSON.stringify({ title: 'Parse The Input', harness: 'claude', ended_on: null }));
    await until(() => runs.endableSessions().length === 1, 'the task is handed over');
    fs.writeFileSync(path.join(files, 'remote-id'), 'session_01AbCdEf\n');
    await until(() => server.inbox().length === 1 && tag(STATUS_TASKS) === 'waiting', 'it waits in needs-you');
    const [message] = server.inbox();
    assert.ok(message.content.startsWith(`<@${CLICKER}> `) && message.content.includes('<https://claude.ai/code/session_01AbCdEf>'));
    const [button] = discordMissions.drawnButtons();
    assert.strictEqual(message.components[0].components[0].custom_id, button.key, 'End session, the one button the bridge draws');
    assert.strictEqual(discordMissions.drawnButtons().length, 1);

    // Clicks, as the Gateway hands them over: a button of a session not open is stale, End session is answered.
    const click = async (key: string): Promise<string> => {
      const from = server.sent.length;
      socket.deliver({
        op: 0,
        t: 'INTERACTION_CREATE',
        s: 2,
        d: { id: '7700000000000000007', application_id: '1100000000000000001', type: 3, token: 'interaction-token', data: { custom_id: key }, member: { user: { id: CLICKER } }, message: { id: '1', channel_id: '2' } },
      });
      const answer = (): any => server.sent.slice(from).find((each) => each.route.startsWith('/interactions/'));
      await until(() => answer() !== undefined, 'the click is answered');
      return answer().body.data.content;
    };
    const terminals = created.length;
    assert.strictEqual(await click(buttonKey({ mission: STATUS_TASKS, started, task: 'A Task Left' })), STALE);
    assert.strictEqual(created.length, terminals, 'and starts nothing');
    assert.strictEqual(await click(button.key), END_SESSION_MADE);
    assert.strictEqual(fs.existsSync(path.join(files, 'end-session')), true, "the task run's end-session request file is written");

    // The session left and the run finished: nothing waits.
    fs.rmSync(path.join(files, 'progress'));
    fs.writeFileSync(run.endFile as string, '{"outcome": "finished", "line": null, "total": null, "skill": null}');
    await until(() => server.inbox().length === 0 && tag(STATUS_TASKS) === 'idle' && content(STATUS_TASKS).includes('Last run: Complete tasks finished'), 'the run ended');
    closeTerminal(run);

    // An idea: its post made, marked at the handover, and removed once its directory is gone.
    const sparkFile = path.join(root, 'ideas', 'spark', 'idea.md');
    const idea = (): import('./fakeServer').FakePost | undefined => server.postsIn('development-ideas')[0];
    fs.mkdirSync(path.dirname(sparkFile), { recursive: true });
    fs.writeFileSync(sparkFile, '# Spark\n\n## Goal\n\nA goal.\n\n## Open questions\n\n### Where It Lives\n\nWhere?\n');
    pane.refreshMissions(context);
    await until(() => idea()?.tags[0] === ids.ideaTags['open-questions'], 'the idea has its post');
    assert.strictEqual(idea()?.name, 'Spark');
    assert.strictEqual(idea()?.message.content, '**Open questions** standing, no review recorded.\nOpen questions: 1');
    assert.match(idea()?.message.embeds[0].description, /^A goal\.\n\nWhole goal at the machine: ideas\/spark\/idea\.md$/);

    // A run of it: its session's way in on the idea's post, then its stop waiting in needs-you until its terminal closes.
    const plain = idea()?.message.content;
    await runs.startAction(context, root, { idea: 'ideas/spark/' }, 'discuss-in-mission-idea-context', ['claude "/gurita:discuss-in-mission-idea-context --idea <idea path>"; # interactive'], { 'idea path': 'ideas/spark/' });
    const talk = created[created.length - 1];
    fs.writeFileSync(path.join(path.dirname(talk.endFile as string), 'progress'), '{"line": 1, "total": 1, "skill": "discuss-in-mission-idea-context"}');
    await until(() => idea()?.message.content.includes('\nThe session **Spark · discuss-in-mission-idea-context** is open for Remote Control: ') === true, 'the way in is drawn');
    assert.deepStrictEqual(server.inbox(), []);
    fs.writeFileSync(talk.endFile as string, '{"outcome": "stopped", "line": 1, "total": 1, "skill": null, "ended_on": "(no headless line read)"}');
    await until(() => server.inbox().length === 1 && idea()?.message.content === plain, 'the session left, the stop waits');
    assert.strictEqual(server.inbox()[0].content, `<@${CLICKER}> **Spark**: discuss-in-mission-idea-context stopped at line 1 of 1. It is settled at the machine.\nRun ended on: (no headless line read)`);
    closeTerminal(talk);
    await until(() => server.inbox().length === 0, 'its terminal closed, nothing waits');

    fs.writeFileSync(sparkFile, `# Spark\n\n## Goal\n\nA goal.\n\n## Open questions\n\nHanded over as \`${STATUS_TASKS}\`.\n`);
    pane.refreshMissions(context);
    await until(() => idea()?.tags[0] === ids.ideaTags['handed-over'] && idea()?.message.content.startsWith('**Handed over** as the mission '), 'the handover is marked');
    fs.rmSync(path.join(root, 'ideas'), { recursive: true });
    pane.refreshMissions(context);
    await until(() => idea() === undefined, 'its post goes with it');

    server.assertNoOldLayout();
    assert.strictEqual(server.postsIn('active-missions').length, 2, 'each mission kept its one post throughout');
    assert.deepStrictEqual(notifications, [], 'nothing was refused');
  } finally {
    for (const each of subscriptions) {
      each.dispose();
    }
    bridge.closeBridge();
    workspaceState.delete(BRIDGE_KEY);
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    globalThis.fetch = realFetch;
    (globalThis as { WebSocket?: unknown }).WebSocket = realSocket;
    process.env.HOME = home;
  }
});
