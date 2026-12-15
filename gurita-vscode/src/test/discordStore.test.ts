import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  BRIDGE_KEY,
  BridgeStorage,
  DiscordStoreError,
  LAYOUT_NUMBER,
  TOKEN_SECRET_PREFIX,
  clearDisconnected,
  connected,
  disconnect,
  isConnected,
  isSetUp,
  forgetIds,
  forgetInboxMessage,
  forgetStanding,
  holdsEarlierLayout,
  ideaPost,
  isResting,
  maySend,
  missionPost,
  readBridgeState,
  rememberIds,
  rememberFinishedMissionPost,
  rememberIdeaPost,
  rememberInboxMessage,
  rememberMissionPost,
  removeToken,
  setActingUsers,
  setCategoryName,
  setServerId,
  storeToken,
  storedBridgeState,
  storedToken,
} from '../discordStore';
import { KEPT_RESULTS_KEY, SAVED_PICKS_KEY } from '../assignmentStores';
import { ALTERNATIVE_SELECTIONS_KEY, PROJECT_SELECTIONS_KEY, SELECTIONS_KEY } from '../selections';
import { TASK_SESSIONS_KEY } from '../taskSessions';

// The store of a project's Discord bridge, driven through a stub of the `ExtensionContext` VS Code
// hands the extension: its `secrets`, keeping each secret by key as VS Code's encrypted storage
// does, one per extension for every project on the machine, and its `workspaceState`, keeping each
// value as its JSON, by key, for the one workspace. Each test pins what both storages hold after a
// value is set, replaced, removed, and disconnected, the six keys the extension already keeps in
// `workspaceState` standing untouched beside the bridge's own.

const SERVER = '1300000000000000001';
const OTHER_SERVER = '1300000000000000002';
const CATEGORY = '1300000000000000010';
const FINISHED = '1300000000000000012';
const IDEAS = '1300000000000000013';
const ALPHA_CHANNEL = '1300000000000000021';
const BETA_CHANNEL = '1300000000000000022';
const USER = '400000000000000001';
const OTHER_USER = '400000000000000002';
const TOKEN = 'MTMwMDAwMDAwMDAwMDAwMDAwMQ.Gabcde.token-one';
const NEW_TOKEN = 'MTMwMDAwMDAwMDAwMDAwMDAwMQ.Gfghij.token-two';

/** The six keys the extension keeps in `workspaceState` beside the bridge's, each with a value of its own. */
const PRESENT = {
  [SELECTIONS_KEY]: { 'mission_alpha/': { 'Review requirements': 'Opus' } },
  [PROJECT_SELECTIONS_KEY]: { 'promote-mission-idea-to-delivery': 'Opus' },
  [ALTERNATIVE_SELECTIONS_KEY]: { 'mission_alpha/': { 'Some Question': { A: 'Opus' } } },
  [SAVED_PICKS_KEY]: { 'mission_alpha/': {} },
  [KEPT_RESULTS_KEY]: { 'mission_alpha/': {} },
  [TASK_SESSIONS_KEY]: { 'mission_alpha/': { 'Some Task': { harness: 'claude', sessionId: 'abc' } } },
};

/** A stub of the `ExtensionContext` VS Code hands the extension: its secret storage and the open workspace's `workspaceState`. */
class StubContext implements BridgeStorage {
  /** The extension's secret storage, shared by every project opened on the machine. */
  readonly secretValues: Map<string, string>;
  /** The open workspace's `workspaceState`, each value kept as its JSON. */
  readonly stateValues = new Map<string, unknown>(Object.entries(JSON.parse(JSON.stringify(PRESENT))));

  constructor(secretValues = new Map<string, string>()) {
    this.secretValues = secretValues;
  }

  readonly secrets = {
    get: (key: string): Promise<string | undefined> => Promise.resolve(this.secretValues.get(key)),
    store: (key: string, value: string): Promise<void> => {
      this.secretValues.set(key, value);
      return Promise.resolve();
    },
    delete: (key: string): Promise<void> => {
      this.secretValues.delete(key);
      return Promise.resolve();
    },
  };

  readonly workspaceState = {
    keys: (): readonly string[] => [...this.stateValues.keys()],
    get: (key: string): unknown => this.stateValues.get(key),
    update: (key: string, value: unknown): Promise<void> => {
      if (value === undefined) {
        this.stateValues.delete(key);
      } else {
        this.stateValues.set(key, JSON.parse(JSON.stringify(value)));
      }
      return Promise.resolve();
    },
  };

  /** What the bridge's own `workspaceState` key holds. */
  get bridge(): unknown {
    return this.stateValues.get(BRIDGE_KEY);
  }

  /** Fails unless the six keys the extension kept before the bridge still hold exactly what they held. */
  assertPresentKeysUntouched(): void {
    for (const [key, value] of Object.entries(PRESENT)) {
      assert.deepStrictEqual(this.stateValues.get(key), value, `${key} is untouched`);
    }
    assert.deepStrictEqual([...this.stateValues.keys()].filter((key) => !(key in PRESENT)), this.bridge === undefined ? [] : [BRIDGE_KEY], 'the bridge adds one key of its own and no other');
  }
}

/** VS Code's `ExtensionContext` is a `BridgeStorage` as it stands, which this compiles only while it holds. */
function asStorage(context: import('vscode').ExtensionContext): BridgeStorage {
  return context;
}

test('the module imports nothing from vscode and writes no file, neither into the project nor into the variant store', () => {
  assert.strictEqual(typeof asStorage, 'function');
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordStore.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
  assert.doesNotMatch(source, /['"](node:)?fs['"]|['"]\.\/variantStore['"]|getConfiguration|globalState/, 'it touches no file, no setting, and no machine-wide state');
});

test("the bridge's key stands beside the six present workspaceState keys, none of them the same", () => {
  assert.strictEqual(BRIDGE_KEY, 'gurita.discordBridge');
  const keys = [BRIDGE_KEY, ...Object.keys(PRESENT)];
  assert.strictEqual(new Set(keys).size, 7);
});

test('an untouched project holds nothing of the bridge and is not connected', async () => {
  const context = new StubContext();
  assert.strictEqual(await storedToken(context), undefined);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState), { actingUsers: [] });
  assert.strictEqual(await isConnected(context), false);
  assert.strictEqual(context.secretValues.size, 0);
  context.assertPresentKeysUntouched();
});

test("the token is kept in secret storage under the project's own slot, never in workspaceState, and is replaced and removed there", async () => {
  const context = new StubContext();
  await storeToken(context, TOKEN);
  const slot = storedBridgeState(context.workspaceState).tokenSlot;
  assert.ok(slot !== undefined, 'the slot is held in the bridge key');
  assert.deepStrictEqual([...context.secretValues], [[`${TOKEN_SECRET_PREFIX}${slot}`, TOKEN]], 'one secret, under the slot');
  assert.deepStrictEqual(context.bridge, { tokenSlot: slot, actingUsers: [] });
  assert.doesNotMatch(JSON.stringify([...context.stateValues]), /token-one/, 'the token itself never reaches workspaceState');
  assert.strictEqual(await storedToken(context), TOKEN);

  await storeToken(context, NEW_TOKEN);
  assert.deepStrictEqual([...context.secretValues], [[`${TOKEN_SECRET_PREFIX}${slot}`, NEW_TOKEN]], 'replaced under the same slot');
  assert.strictEqual(storedBridgeState(context.workspaceState).tokenSlot, slot);
  assert.strictEqual(await storedToken(context), NEW_TOKEN);

  await removeToken(context);
  assert.strictEqual(context.secretValues.size, 0, 'removed from secret storage');
  assert.strictEqual(await storedToken(context), undefined);
  assert.deepStrictEqual(context.bridge, { tokenSlot: slot, actingUsers: [] }, 'the slot stays for the next token');
  await storeToken(context, TOKEN);
  assert.deepStrictEqual([...context.secretValues], [[`${TOKEN_SECRET_PREFIX}${slot}`, TOKEN]], 'a token set again takes the same key');
  context.assertPresentKeysUntouched();
});

test('the token is held for the project alone: a second project on the machine shares the secret storage but reads no token', async () => {
  const machine = new Map<string, string>();
  const first = new StubContext(machine);
  const second = new StubContext(machine);
  await storeToken(first, TOKEN);
  assert.strictEqual(await storedToken(second), undefined, 'the other workspace holds no slot');
  await storeToken(second, NEW_TOKEN);
  assert.strictEqual(machine.size, 2, 'each project under a key of its own');
  assert.strictEqual(await storedToken(first), TOKEN);
  assert.strictEqual(await storedToken(second), NEW_TOKEN);
  await removeToken(second);
  assert.strictEqual(await storedToken(first), TOKEN, "removing one project's token leaves the other's");
});

test('a token not in form is refused and nothing is written', async () => {
  const context = new StubContext();
  for (const token of ['', '   ', 'two words']) {
    await assert.rejects(storeToken(context, token), DiscordStoreError);
  }
  assert.strictEqual(context.secretValues.size, 0);
  assert.strictEqual(context.bridge, undefined);
});

test("the server id, the category's name, and the acting users are set, replaced, and removed under the bridge's key alone", async () => {
  const context = new StubContext();
  await setServerId(context.workspaceState, SERVER);
  await setCategoryName(context.workspaceState, 'gurita');
  await setActingUsers(context.workspaceState, [USER, OTHER_USER, USER]);
  assert.deepStrictEqual(context.bridge, { serverId: SERVER, categoryName: 'gurita', actingUsers: [USER, OTHER_USER] }, 'set, each user once');

  await setServerId(context.workspaceState, OTHER_SERVER);
  await setCategoryName(context.workspaceState, 'Gurita missions');
  await setActingUsers(context.workspaceState, [OTHER_USER]);
  assert.deepStrictEqual(context.bridge, { serverId: OTHER_SERVER, categoryName: 'Gurita missions', actingUsers: [OTHER_USER] }, 'replaced');

  await setServerId(context.workspaceState, undefined);
  await setCategoryName(context.workspaceState, undefined);
  await setActingUsers(context.workspaceState, []);
  assert.deepStrictEqual(context.bridge, { actingUsers: [] }, 'removed');
  assert.strictEqual(context.secretValues.size, 0, 'no setting reaches secret storage');
  context.assertPresentKeysUntouched();
});

test('a setting not in form is refused and leaves what is held as it stands', async () => {
  const context = new StubContext();
  await setServerId(context.workspaceState, SERVER);
  const before = context.bridge;
  assert.throws(() => setServerId(context.workspaceState, 'my server'), DiscordStoreError);
  assert.throws(() => setCategoryName(context.workspaceState, ''), DiscordStoreError);
  assert.throws(() => setCategoryName(context.workspaceState, '  '), DiscordStoreError);
  assert.throws(() => setCategoryName(context.workspaceState, 'x'.repeat(101)), DiscordStoreError);
  assert.throws(() => setActingUsers(context.workspaceState, [USER, '@someone']), DiscordStoreError);
  assert.throws(() => rememberIds(context.workspaceState, { categoryId: 'general' }), DiscordStoreError);
  assert.deepStrictEqual(context.bridge, before);
  await setCategoryName(context.workspaceState, 'x'.repeat(100));
  assert.strictEqual(storedBridgeState(context.workspaceState).categoryName, 'x'.repeat(100), 'a name of 100 characters is taken');
});

test("the four standing channels' ids and the state tags' ids are kept, the tags replaced whole, and forgotten with every other id", async () => {
  const context = new StubContext();
  const ids = { categoryId: CATEGORY, activeMissionsChannelId: ALPHA_CHANNEL, needsYouChannelId: BETA_CHANNEL, finishedMissionsChannelId: FINISHED, developmentIdeasChannelId: IDEAS };
  const ideaTags = { 'open-questions': '16', 'no-open-question': '17', 'handed-over': '18' };
  const tags = { waiting: '11', running: '12', stopped: '13', idle: '14', absent: '15' };
  await rememberIds(context.workspaceState, { ...ids, stateTags: tags, ideaTags });
  assert.deepStrictEqual(storedBridgeState(context.workspaceState), { actingUsers: [], layout: LAYOUT_NUMBER, ...ids, stateTags: tags, ideaTags });
  await rememberIds(context.workspaceState, { needsYouChannelId: OTHER_SERVER });
  assert.deepStrictEqual(storedBridgeState(context.workspaceState), { actingUsers: [], layout: LAYOUT_NUMBER, ...ids, needsYouChannelId: OTHER_SERVER, stateTags: tags, ideaTags }, 'the ids not given are kept');
  await rememberIds(context.workspaceState, { stateTags: { idle: '24' } });
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).stateTags, { idle: '24' }, "another forum's tags replace those kept");
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).ideaTags, ideaTags, "and the ideas' stay");
  await rememberIds(context.workspaceState, { ideaTags: { 'handed-over': '28' } });
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).ideaTags, { 'handed-over': '28' });
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).stateTags, { idle: '24' });

  const before = context.bridge;
  assert.throws(() => rememberIds(context.workspaceState, { activeMissionsChannelId: 'active-missions' }), DiscordStoreError);
  assert.throws(() => rememberIds(context.workspaceState, { stateTags: { idle: 'idle' } }), DiscordStoreError);
  assert.throws(() => rememberIds(context.workspaceState, { stateTags: { paused: '31' } as never }), DiscordStoreError);
  assert.throws(() => rememberIds(context.workspaceState, { ideaTags: { reviewed: '31' } as never }), DiscordStoreError);
  assert.deepStrictEqual(context.bridge, before, 'an id not in form is refused and nothing written');
  assert.deepStrictEqual(
    readBridgeState({ needsYouChannelId: 7, stateTags: { idle: '14', running: 'running', paused: '31' }, ideaTags: { 'open-questions': '16', 'handed-over': 'handed over', reviewed: '31' } }),
    { actingUsers: [], stateTags: { idle: '14' }, ideaTags: { 'open-questions': '16' } },
    'a stored id not in form is passed over',
  );

  await forgetIds(context.workspaceState);
  assert.deepStrictEqual(context.bridge, { actingUsers: [] });
  context.assertPresentKeysUntouched();
});

test("each mission's post is kept by its path, replaced whole, and forgotten one by one or with every other id", async () => {
  const context = new StubContext();
  const alpha = { id: ALPHA_CHANNEL, forum: FINISHED, name: 'Alpha', state: 'idle' as const, content: '**Idle**', goal: 'A goal.' };
  const beta = { id: BETA_CHANNEL, forum: FINISHED, name: 'Beta' };
  await rememberMissionPost(context.workspaceState, 'mission_alpha/', alpha);
  await rememberMissionPost(context.workspaceState, '__proto__', beta);
  assert.deepStrictEqual(missionPost(storedBridgeState(context.workspaceState), 'mission_alpha/'), alpha);
  assert.deepStrictEqual(missionPost(storedBridgeState(context.workspaceState), '__proto__'), beta, 'any path is kept as an own property');
  assert.strictEqual(missionPost(storedBridgeState(context.workspaceState), 'toString'), undefined);

  await rememberMissionPost(context.workspaceState, 'mission_alpha/', { ...beta, name: 'Alpha' });
  assert.deepStrictEqual(missionPost(storedBridgeState(context.workspaceState), 'mission_alpha/'), { ...beta, name: 'Alpha' }, 'replaced whole');
  const before = context.bridge;
  assert.throws(() => rememberMissionPost(context.workspaceState, '', alpha), DiscordStoreError);
  assert.throws(() => rememberMissionPost(context.workspaceState, 'mission_alpha/', { ...alpha, id: 'alpha' }), DiscordStoreError);
  assert.throws(() => rememberMissionPost(context.workspaceState, 'mission_alpha/', { ...alpha, name: '' }), DiscordStoreError);
  assert.deepStrictEqual(context.bridge, before);
  await rememberMissionPost(context.workspaceState, '__proto__', undefined);
  assert.deepStrictEqual(Object.keys(storedBridgeState(context.workspaceState).missionPosts ?? {}), ['mission_alpha/']);
  assert.deepStrictEqual(
    readBridgeState({ missionPosts: { 'mission_alpha/': { ...alpha, state: 'paused', content: 7 }, 'mission_beta/': { ...beta, forum: 'forum' }, '': beta } }).missionPosts,
    { 'mission_alpha/': { id: ALPHA_CHANNEL, forum: FINISHED, name: 'Alpha', goal: 'A goal.' } },
    'a stored field not in form is passed over, and a post without its ids whole',
  );

  await forgetIds(context.workspaceState);
  assert.deepStrictEqual(context.bridge, { actingUsers: [] });
  context.assertPresentKeysUntouched();
});

test("each idea's post is kept by its path beside the missions', its state one of an idea's document, and forgotten one by one or with every other id", async () => {
  const context = new StubContext();
  const spark = { id: ALPHA_CHANNEL, forum: IDEAS, name: 'Spark', state: 'open-questions' as const, content: '**Open questions** standing.', goal: 'A goal.' };
  const other = { id: BETA_CHANNEL, forum: IDEAS, name: 'Other' };
  const mission = { id: OTHER_SERVER, forum: FINISHED, name: 'Alpha' };
  await rememberMissionPost(context.workspaceState, 'mission_alpha/', mission);
  await rememberIdeaPost(context.workspaceState, 'ideas/spark/', spark);
  await rememberIdeaPost(context.workspaceState, '__proto__', other);
  assert.deepStrictEqual(ideaPost(storedBridgeState(context.workspaceState), 'ideas/spark/'), spark);
  assert.deepStrictEqual(ideaPost(storedBridgeState(context.workspaceState), '__proto__'), other, 'any path is kept as an own property');
  assert.strictEqual(ideaPost(storedBridgeState(context.workspaceState), 'toString'), undefined);
  assert.strictEqual(ideaPost(storedBridgeState(context.workspaceState), 'mission_alpha/'), undefined);

  const before = context.bridge;
  assert.throws(() => rememberIdeaPost(context.workspaceState, '', spark), DiscordStoreError);
  assert.throws(() => rememberIdeaPost(context.workspaceState, 'ideas/spark/', { ...spark, forum: 'ideas' }), DiscordStoreError);
  assert.deepStrictEqual(context.bridge, before);
  assert.deepStrictEqual(
    readBridgeState({ ideaPosts: { 'ideas/spark/': { ...spark, state: 'idle', content: 7 }, 'ideas/other/': { ...other, id: 'x' }, '': other } }).ideaPosts,
    { 'ideas/spark/': { id: ALPHA_CHANNEL, forum: IDEAS, name: 'Spark', goal: 'A goal.' } },
    "a stored field not in form, a mission's state among them, is passed over, and a post without its ids whole",
  );

  await rememberIdeaPost(context.workspaceState, '__proto__', undefined);
  assert.deepStrictEqual(Object.keys(storedBridgeState(context.workspaceState).ideaPosts ?? {}), ['ideas/spark/']);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).missionPosts, { 'mission_alpha/': mission });
  await forgetIds(context.workspaceState);
  assert.deepStrictEqual(context.bridge, { actingUsers: [] });
  context.assertPresentKeysUntouched();
});

test('the needs-you messages are kept by id in the order they were posted, replaced in place, and forgotten one by one or with every other id', async () => {
  const context = new StubContext();
  const picks = { id: ALPHA_CHANNEL, channel: FINISHED, mission: 'mission_alpha/', wait: 'picks', content: 'Three picks.' };
  const stopped = { id: BETA_CHANNEL, channel: FINISHED, mission: 'mission_alpha/', wait: 'stopped 7' };
  await rememberInboxMessage(context.workspaceState, picks);
  await rememberInboxMessage(context.workspaceState, stopped);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).inboxMessages, [picks, stopped]);
  await rememberInboxMessage(context.workspaceState, { ...picks, content: 'Two picks.' });
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).inboxMessages, [{ ...picks, content: 'Two picks.' }, stopped]);

  const before = context.bridge;
  assert.throws(() => rememberInboxMessage(context.workspaceState, { ...picks, id: 'picks' }), DiscordStoreError);
  assert.throws(() => rememberInboxMessage(context.workspaceState, { ...picks, mission: '' }), DiscordStoreError);
  assert.throws(() => rememberInboxMessage(context.workspaceState, { ...picks, wait: '' }), DiscordStoreError);
  assert.deepStrictEqual(context.bridge, before);
  assert.deepStrictEqual(
    readBridgeState({ inboxMessages: [{ ...picks, content: 7 }, { ...stopped, channel: 'needs-you' }, 'stopped'] }).inboxMessages,
    [{ id: ALPHA_CHANNEL, channel: FINISHED, mission: 'mission_alpha/', wait: 'picks' }],
    'a stored content not in form is passed over, and a message without its ids whole',
  );

  await forgetInboxMessage(context.workspaceState, ALPHA_CHANNEL);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).inboxMessages, [stopped]);
  const { mission: _, ...unowned } = picks;
  const ofIdea = { ...unowned, idea: 'ideas/spark/', wait: 'stopped 7' };
  await rememberInboxMessage(context.workspaceState, ofIdea);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).inboxMessages, [stopped, ofIdea], "an idea's message is kept as the idea's");
  assert.deepStrictEqual(
    readBridgeState({ inboxMessages: [unowned, { ...ofIdea, idea: '' }, { ...ofIdea, mission: 'mission_alpha/' }] }).inboxMessages,
    undefined,
    'one of neither, or of both, is passed over',
  );
  await forgetIds(context.workspaceState);
  assert.deepStrictEqual(context.bridge, { actingUsers: [] });
  context.assertPresentKeysUntouched();
});

test('the posts of the finished missions are kept in the order they were made, two of one path side by side, and forgotten with every other id', async () => {
  const context = new StubContext();
  const first = { id: ALPHA_CHANNEL, forum: FINISHED, mission: 'mission_alpha/', for: BETA_CHANNEL };
  const second = { id: BETA_CHANNEL, forum: FINISHED, mission: 'mission_alpha/', for: ALPHA_CHANNEL };
  await rememberFinishedMissionPost(context.workspaceState, first);
  await rememberFinishedMissionPost(context.workspaceState, second);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState).finishedMissionPosts, [first, second]);

  const before = context.bridge;
  for (const wrong of [{ id: 'x' }, { forum: 'x' }, { mission: '' }, { for: 'x' }]) {
    assert.throws(() => rememberFinishedMissionPost(context.workspaceState, { ...first, ...wrong }), DiscordStoreError);
    assert.strictEqual(readBridgeState({ finishedMissionPosts: [{ ...first, ...wrong }] }).finishedMissionPosts, undefined, 'a stored post not in form is passed over');
  }
  assert.deepStrictEqual(context.bridge, before);

  await forgetIds(context.workspaceState);
  assert.deepStrictEqual(context.bridge, { actingUsers: [] });
  context.assertPresentKeysUntouched();
});

test('what stands in one channel is forgotten with it, and all that stands in the category at once, the category and every setting kept', async () => {
  const context = new StubContext();
  await setServerId(context.workspaceState, SERVER);
  await setActingUsers(context.workspaceState, [USER]);
  const set = { serverId: SERVER, actingUsers: [USER], layout: LAYOUT_NUMBER, categoryId: CATEGORY };
  const tags = { idle: '14' };
  await rememberIds(context.workspaceState, { categoryId: CATEGORY, activeMissionsChannelId: ALPHA_CHANNEL, needsYouChannelId: BETA_CHANNEL, finishedMissionsChannelId: FINISHED, developmentIdeasChannelId: IDEAS, stateTags: tags, ideaTags: { 'handed-over': '18' } });
  const post = { id: '71', forum: ALPHA_CHANNEL, name: 'Alpha' };
  const message = { id: '72', channel: BETA_CHANNEL, mission: 'mission_alpha/', wait: 'picks' };
  const finished = { id: '73', forum: FINISHED, mission: 'mission_beta/', for: '74' };
  await rememberMissionPost(context.workspaceState, 'mission_alpha/', post);
  await rememberIdeaPost(context.workspaceState, 'ideas/spark/', { id: '75', forum: IDEAS, name: 'Spark' });
  await rememberInboxMessage(context.workspaceState, message);
  await rememberFinishedMissionPost(context.workspaceState, finished);
  const all = storedBridgeState(context.workspaceState);

  await forgetStanding(context.workspaceState, OTHER_SERVER);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState), all, 'a channel the bridge does not remember takes nothing with it');
  await forgetStanding(context.workspaceState, IDEAS);
  const { developmentIdeasChannelId: _, ideaTags: __, ideaPosts: ___, ...without } = all;
  assert.deepStrictEqual(storedBridgeState(context.workspaceState), without, "the ideas' forum goes with its tags and posts alone");
  await forgetStanding(context.workspaceState, ALPHA_CHANNEL);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState), { ...set, needsYouChannelId: BETA_CHANNEL, finishedMissionsChannelId: FINISHED, inboxMessages: [message], finishedMissionPosts: [finished] });
  await forgetStanding(context.workspaceState, BETA_CHANNEL);
  assert.deepStrictEqual(storedBridgeState(context.workspaceState), { ...set, finishedMissionsChannelId: FINISHED, finishedMissionPosts: [finished] });
  await rememberMissionPost(context.workspaceState, 'mission_alpha/', post);
  await rememberIds(context.workspaceState, { stateTags: tags, developmentIdeasChannelId: IDEAS, ideaTags: { 'handed-over': '18' } });
  await forgetStanding(context.workspaceState);
  assert.deepStrictEqual(context.bridge, set);
  assert.ok(isSetUp(storedBridgeState(context.workspaceState)), 'the project stays set up');
  context.assertPresentKeysUntouched();
});

test('the project is connected only while its token is held, its server id set, and its category remembered', async () => {
  const context = new StubContext();
  await setServerId(context.workspaceState, SERVER);
  await rememberIds(context.workspaceState, { categoryId: CATEGORY });
  assert.strictEqual(await isConnected(context), false, 'no token');
  await storeToken(context, TOKEN);
  assert.strictEqual(await isConnected(context), true);
  await setServerId(context.workspaceState, undefined);
  assert.strictEqual(await isConnected(context), false, 'no server');
  await setServerId(context.workspaceState, SERVER);
  await removeToken(context);
  assert.strictEqual(await isConnected(context), false, 'the token removed');
  assert.strictEqual(connected(TOKEN, { serverId: SERVER, actingUsers: [] }), false, 'never set up');
  assert.strictEqual(connected(TOKEN, { serverId: SERVER, categoryId: CATEGORY, layout: LAYOUT_NUMBER, actingUsers: [] }), true);
  assert.strictEqual(connected(TOKEN, { serverId: SERVER, categoryId: CATEGORY, layout: LAYOUT_NUMBER, actingUsers: [], disconnected: true }), false, 'disconnected since');
  assert.strictEqual(isSetUp({ serverId: SERVER, categoryId: CATEGORY, actingUsers: [], disconnected: true }), false);
});

test('a disconnect marks the project disconnected and forgets nothing, and remembering the category again alone clears the mark', async () => {
  const context = new StubContext();
  await storeToken(context, TOKEN);
  await setServerId(context.workspaceState, SERVER);
  await setCategoryName(context.workspaceState, 'gurita');
  await setActingUsers(context.workspaceState, [USER]);
  await rememberIds(context.workspaceState, { categoryId: CATEGORY, finishedMissionsChannelId: FINISHED, stateTags: { idle: '14' } });
  await rememberMissionPost(context.workspaceState, 'mission_alpha/', { id: ALPHA_CHANNEL, forum: BETA_CHANNEL, name: 'Alpha', state: 'idle', content: '**Idle**' });
  await rememberInboxMessage(context.workspaceState, { id: ALPHA_CHANNEL, channel: BETA_CHANNEL, mission: 'mission_alpha/', wait: 'picks', content: 'Three picks.' });
  await rememberFinishedMissionPost(context.workspaceState, { id: ALPHA_CHANNEL, forum: FINISHED, mission: 'mission_beta/', for: BETA_CHANNEL });
  assert.strictEqual(await isConnected(context), true);
  const secretsBefore = [...context.secretValues];
  const before = context.bridge as Record<string, unknown>;

  await disconnect(context.workspaceState);
  assert.deepStrictEqual(context.bridge, { ...before, disconnected: true }, 'the mark alone is added');
  assert.deepStrictEqual([...context.secretValues], secretsBefore, 'secret storage untouched');
  assert.strictEqual(await storedToken(context), TOKEN);
  assert.strictEqual(await isConnected(context), false);
  context.assertPresentKeysUntouched();

  await rememberIds(context.workspaceState, { needsYouChannelId: OTHER_SERVER });
  await setCategoryName(context.workspaceState, 'gurita');
  assert.strictEqual(await isConnected(context), false, "one channel's id remembered leaves the mark");
  await rememberIds(context.workspaceState, { categoryId: CATEGORY });
  assert.deepStrictEqual(context.bridge, { ...before, needsYouChannelId: OTHER_SERVER }, 'a second setup takes every id up again');
  assert.strictEqual(await isConnected(context), true);
});

test('a stored value is read field by field, a field not in form passed over', () => {
  assert.deepStrictEqual(readBridgeState(undefined), { actingUsers: [] });
  assert.deepStrictEqual(readBridgeState([SERVER]), { actingUsers: [] });
  assert.deepStrictEqual(
    readBridgeState({
      tokenSlot: 'not-a-slot',
      serverId: 1300000000000000001,
      categoryName: '',
      actingUsers: [USER, 'someone', USER, 7],
      categoryId: CATEGORY,
      finishedMissionsChannelId: 'finished-missions',
      disconnected: 'yes',
      layout: '2',
      extra: true,
    }),
    { actingUsers: [USER], categoryId: CATEGORY },
  );
});

test('a project holding a category id with no layout number, or with another than the one the code makes, is at rest and not connected, and the current one is connected', () => {
  const held = { serverId: SERVER, categoryId: CATEGORY, actingUsers: [] };
  assert.strictEqual(LAYOUT_NUMBER, 3, "the layout with the ideas' forum, 2 being the one without it");
  const cases: [string, object, boolean][] = [
    ['no number, as every project connected before one was stored', held, true],
    ['an earlier number', { ...held, layout: LAYOUT_NUMBER - 1 }, true],
    ['a later number, made by a later copy of the extension', { ...held, layout: LAYOUT_NUMBER + 1 }, true],
    ['a number not in form', { ...held, layout: String(LAYOUT_NUMBER) }, true],
    ['the current number', { ...held, layout: LAYOUT_NUMBER }, false],
  ];
  for (const [what, stored, rests] of cases) {
    const state = readBridgeState(stored);
    assert.deepStrictEqual([holdsEarlierLayout(state), isResting(state), maySend(state), connected(TOKEN, state)], [rests, rests, !rests, !rests], what);
    assert.strictEqual(isSetUp(state), true, `${what}: set up, so its rebuild can be started`);
  }
  assert.strictEqual(holdsEarlierLayout({ serverId: SERVER, actingUsers: [] }), false, 'a project never set up holds no layout');
  const disconnected = readBridgeState({ ...held, disconnected: true });
  assert.deepStrictEqual([holdsEarlierLayout(disconnected), isResting(disconnected), maySend(disconnected)], [true, false, false], 'disconnected, it is not waiting for a rebuild');
});

test("the layout's number is stored as the category is remembered and by nothing else, kept across a disconnect, and forgotten with the ids", async () => {
  const context = new StubContext();
  const layout = () => storedBridgeState(context.workspaceState).layout;
  const earlier = { serverId: SERVER, actingUsers: [USER], categoryId: CATEGORY, finishedMissionsChannelId: FINISHED };
  await context.workspaceState.update(BRIDGE_KEY, earlier);
  await rememberIds(context.workspaceState, { needsYouChannelId: BETA_CHANNEL });
  await setCategoryName(context.workspaceState, 'gurita');
  await forgetStanding(context.workspaceState);
  await disconnect(context.workspaceState);
  assert.strictEqual(layout(), undefined, 'neither a repair, a setting, a removal, nor a disconnect stores one');
  await clearDisconnected(context.workspaceState);
  assert.deepStrictEqual(context.bridge, { serverId: SERVER, categoryName: 'gurita', actingUsers: [USER], categoryId: CATEGORY }, 'the mark alone is cleared');
  assert.ok(isResting(storedBridgeState(context.workspaceState)));

  await rememberIds(context.workspaceState, { categoryId: CATEGORY });
  assert.strictEqual(layout(), LAYOUT_NUMBER);
  assert.strictEqual((context.bridge as Record<string, unknown>).layout, LAYOUT_NUMBER, "beside the ids under the bridge's one key");
  await disconnect(context.workspaceState);
  await forgetStanding(context.workspaceState);
  assert.strictEqual(layout(), LAYOUT_NUMBER);
  await forgetIds(context.workspaceState);
  assert.strictEqual(layout(), undefined);
  context.assertPresentKeysUntouched();
});
