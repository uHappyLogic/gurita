import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import {
  CHANNEL_NAME_LIMIT,
  CHANNEL_TOPIC_LIMIT,
  MissionChannelKeeper,
  channelForm,
  keepMissionChannels,
  missionChannelNames,
  missionChannelTopic,
  missionSlug,
} from '../discordChannels';
import { BRIDGE_KEY, rememberIds, storedBridgeState } from '../discordStore';
import type { LiveMission } from '../live';

// The channel each live mission keeps, against a scripted Discord: a fake request function answers
// each route from a small model of one server's channels, the category's permission overwrites
// among them, which a test changes between requests, and a test scripts a refusal for any one
// request; every request sent is recorded with its body, so a test pins what was created, that
// each creation carried the overwrites standing at that moment, and that nothing was renamed or
// removed. No network connection is opened.

const TOKEN = 'bot-token';
const SERVER = '2200000000000000002';
const CATEGORY = '4400000000000000004';
const API = 'https://discord.com/api/v10';
const EVERYONE_DENIED = { id: SERVER, type: 0, allow: '0', deny: '1024' };
const BOT_ALLOWED = { id: '1100000000000000001', type: 1, allow: '1024', deny: '0' };

interface Sent {
  method: string;
  route: string;
  body?: any;
}

/** A small model of Discord answering the keeping's requests, with scripted refusals. */
class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly channels = new Map<string, Record<string, unknown>>();
  /** Scripted refusals by `METHOD /route`, each used once and then dropped when `once` is set. */
  readonly refusals = new Map<string, { status: number; body: unknown; once?: boolean }>();
  overwrites: unknown[] = [EVERYONE_DENIED, BOT_ALLOWED];
  private next = 9000000000000000000n;

  writes(): Sent[] {
    return this.sent.filter((each) => each.method !== 'GET');
  }

  readonly request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API), `only Discord's API is reached, not ${url}`);
    const route = url.slice(API.length);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    this.sent.push({ method: init.method, route, ...(body === undefined ? {} : { body }) });
    assert.strictEqual(init.headers.Authorization, `Bot ${TOKEN}`);
    const key = `${init.method} ${route}`;
    const refused = this.refusals.get(key);
    if (refused?.once) {
      this.refusals.delete(key);
    }
    const [status, reply] = refused !== undefined ? [refused.status, refused.body] : this.answer(init.method, route, body);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(reply === undefined ? '' : JSON.stringify(reply)) };
  };

  private answer(method: string, route: string, body: any): [number, unknown] {
    if (method === 'GET' && route === `/channels/${CATEGORY}`) {
      return [200, { id: CATEGORY, type: 4, name: 'Gurita', guild_id: SERVER, permission_overwrites: structuredClone(this.overwrites) }];
    }
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      const made = { id: (this.next++).toString(), guild_id: SERVER, ...body };
      this.channels.set(made.id, made);
      return [201, made];
    }
    return [404, { message: 'Unknown Channel', code: 10003 }];
  }
}

/** An in-memory `workspaceState`. */
function storage(): { get(key: string): unknown; update(key: string, value: unknown): Promise<void> } {
  const values = new Map<string, unknown>();
  return {
    get: (key: string) => structuredClone(values.get(key)),
    update: (key: string, value: unknown) => {
      values.set(key, structuredClone(value));
      return Promise.resolve();
    },
  };
}

/** A connected project's store: its server set and its category's id remembered. */
async function connectedStorage(): Promise<ReturnType<typeof storage>> {
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, categoryName: 'Gurita', actingUsers: [] });
  await rememberIds(workspaceState, { categoryId: CATEGORY });
  return workspaceState;
}

function mission(path: string, title: string): LiveMission {
  return { path, state: 'started', title };
}

const BRIDGE = mission('gurita-vscode/mission_discord-bridge/', 'Discord bridge');

test('a first mission gets a channel in the category named by its slug, its topic the title and path, carrying the overwrites read from the category just before, its id kept beside the path', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const outcome = await keepMissionChannels({ rest: new DiscordRest({ token: TOKEN, request: discord.request }), workspaceState, live: [BRIDGE] });

  assert.deepStrictEqual(
    discord.sent.map(({ method, route }) => `${method} ${route}`),
    [`GET /channels/${CATEGORY}`, `POST /guilds/${SERVER}/channels`],
    "the category's overwrites are read afresh just before the creating request",
  );
  assert.deepStrictEqual(discord.sent[1].body, {
    name: 'discord-bridge',
    type: 0,
    parent_id: CATEGORY,
    topic: 'Discord bridge — gurita-vscode/mission_discord-bridge/',
    permission_overwrites: [EVERYONE_DENIED, BOT_ALLOWED],
  });
  const [made] = discord.channels.values();
  assert.deepStrictEqual(outcome, { made: [{ mission: BRIDGE.path, channelId: made.id }], refused: [] });
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionChannels, { [BRIDGE.path]: made.id });
  assert.strictEqual(storedBridgeState(workspaceState).categoryId, CATEGORY, 'the other ids are kept');
});

test("each creating request passes the category's overwrites verbatim as they stand at that moment", async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  await keepMissionChannels({ rest, workspaceState, live: [BRIDGE] });
  const changed = [{ id: '7700000000000000007', type: 0, allow: '3072', deny: '0', extra: 'kept as given' }];
  discord.overwrites = changed;
  const other = mission('mission_user-guide/', 'User guide');
  await keepMissionChannels({ rest, workspaceState, live: [BRIDGE, other] });
  const creations = discord.writes();
  assert.strictEqual(creations.length, 2, 'the mission already holding a channel gets none');
  assert.deepStrictEqual(creations[0].body.permission_overwrites, [EVERYONE_DENIED, BOT_ALLOWED]);
  assert.deepStrictEqual(creations[1].body.permission_overwrites, changed, 'the second creation carries the overwrites standing at its moment, unchanged');
  assert.strictEqual(creations[1].body.name, 'user-guide');
});

test('two live missions sharing a slug each get the slug followed by the separator and the scope, as the tabs add it, while a mission alone with its slug keeps it bare', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const live = [
    mission('mission_docs/', 'Docs at the root'),
    mission('gurita-vscode/mission_docs/', 'Docs of the extension'),
    mission('core/My Tools/mission_docs/', 'Docs of the tools'),
    BRIDGE,
  ];
  assert.deepStrictEqual([...missionChannelNames(live).values()], ['docs—.', 'docs—gurita-vscode', 'docs—core-my-tools', 'discord-bridge']);
  await keepMissionChannels({ rest: new DiscordRest({ token: TOKEN, request: discord.request }), workspaceState, live });
  assert.deepStrictEqual(
    discord.writes().map((each) => [each.body.name, each.body.topic]),
    [
      ['docs—.', 'Docs at the root — mission_docs/'],
      ['docs—gurita-vscode', 'Docs of the extension — gurita-vscode/mission_docs/'],
      ['docs—core-my-tools', 'Docs of the tools — core/My Tools/mission_docs/'],
      ['discord-bridge', 'Discord bridge — gurita-vscode/mission_discord-bridge/'],
    ],
  );
  assert.deepStrictEqual(Object.keys(storedBridgeState(workspaceState).missionChannels), live.map((each) => each.path));
});

test('a channel renamed in Discord stays the mission\'s, known by its id: a re-read sends nothing, renaming nothing and making no second channel', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  await keepMissionChannels({ rest, workspaceState, live: [BRIDGE] });
  const [made] = discord.channels.values();
  made.name = 'renamed-by-hand';
  discord.sent.length = 0;

  const again = await keepMissionChannels({ rest, workspaceState, live: [BRIDGE] });
  assert.deepStrictEqual(again, { made: [], refused: [] });
  assert.deepStrictEqual(discord.sent, [], 'no request is sent for a mission holding a channel id');
  assert.strictEqual(storedBridgeState(workspaceState).missionChannels[BRIDGE.path], made.id);
});

test('a creation refused over an overwrite outside the bot\'s permissions is answered as a refusal, never retried with the overwrites masked, and no id is kept, so the next re-read tries again', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  discord.overwrites = [{ id: '7700000000000000007', type: 0, allow: String(1n << 28n), deny: '0' }];
  discord.refusals.set(`POST /guilds/${SERVER}/channels`, { status: 403, body: { message: 'Missing Permissions', code: 50013 }, once: true });

  const refused = await keepMissionChannels({ rest, workspaceState, live: [BRIDGE] });
  assert.deepStrictEqual(refused, {
    made: [],
    refused: [
      {
        mission: BRIDGE.path,
        text: `Discord refused to create the channel of the mission ${BRIDGE.path}: 403 Missing Permissions (50013).`,
      },
    ],
  });
  const creations = discord.writes();
  assert.strictEqual(creations.length, 1, 'the refused request is not sent again');
  assert.deepStrictEqual(creations[0].body.permission_overwrites, discord.overwrites, 'the request carried the overwrites unmasked');
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionChannels, {}, 'no id is kept');

  const next = await keepMissionChannels({ rest, workspaceState, live: [BRIDGE] });
  assert.strictEqual(next.made.length, 1, 'the next re-read makes the channel once Discord takes it');
  assert.deepStrictEqual(discord.writes()[1].body.permission_overwrites, discord.overwrites);
});

test("a category whose overwrites cannot be read is a refusal for the mission, with no channel created", async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  discord.refusals.set(`GET /channels/${CATEGORY}`, { status: 403, body: { message: 'Missing Access', code: 50001 } });
  const outcome = await keepMissionChannels({ rest: new DiscordRest({ token: TOKEN, request: discord.request }), workspaceState, live: [BRIDGE] });
  assert.deepStrictEqual(outcome.refused, [
    { mission: BRIDGE.path, text: "Discord refused to read the category's permission overwrites: 403 Missing Access (50001)." },
  ]);
  assert.deepStrictEqual(discord.writes(), []);
});

test('a mission gone from the live read keeps its channel and its id, nothing removed, and gets no second channel when it returns', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  await keepMissionChannels({ rest, workspaceState, live: [BRIDGE] });
  const [made] = discord.channels.values();
  discord.sent.length = 0;

  assert.deepStrictEqual(await keepMissionChannels({ rest, workspaceState, live: [] }), { made: [], refused: [] });
  assert.deepStrictEqual(discord.sent, [], 'nothing is removed in Discord');
  assert.strictEqual(storedBridgeState(workspaceState).missionChannels[BRIDGE.path], made.id, 'its id is kept');

  await keepMissionChannels({ rest, workspaceState, live: [BRIDGE] });
  assert.deepStrictEqual(discord.sent, [], 'returning, it has its channel still');
});

test('a project whose server or category is not remembered gets nothing made', async () => {
  const discord = new FakeDiscord();
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, actingUsers: [] });
  const outcome = await keepMissionChannels({ rest: new DiscordRest({ token: TOKEN, request: discord.request }), workspaceState, live: [BRIDGE] });
  assert.deepStrictEqual(outcome, { made: [], refused: [] });
  assert.deepStrictEqual(discord.sent, []);
});

test('the keeper runs one keeping at a time, so calls made together make one channel per mission, and tells a standing refusal once across re-reads but again at a setup', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const keeper = new MissionChannelKeeper();
  const other = mission('mission_user-guide/', 'User guide');

  const told = await Promise.all([
    keeper.keep({ rest, workspaceState, live: [BRIDGE] }),
    keeper.keep({ rest, workspaceState, live: [BRIDGE] }),
    keeper.keep({ rest, workspaceState, live: [BRIDGE, other] }),
  ]);
  assert.deepStrictEqual(told, [[], [], []]);
  assert.deepStrictEqual(
    discord.writes().map((each) => each.body.name),
    ['discord-bridge', 'user-guide'],
    'the calls waiting ran once, with the latest live missions',
  );

  discord.refusals.set(`POST /guilds/${SERVER}/channels`, { status: 403, body: { message: 'Missing Permissions', code: 50013 } });
  const third = mission('mission_third/', 'Third');
  const refusal = { mission: third.path, text: `Discord refused to create the channel of the mission ${third.path}: 403 Missing Permissions (50013).` };
  assert.deepStrictEqual(await keeper.keep({ rest, workspaceState, live: [third] }), [refusal], 'a refusal is told');
  assert.deepStrictEqual(await keeper.keep({ rest, workspaceState, live: [third] }), [], 'standing across a re-read, it is not told again');
  assert.deepStrictEqual(await keeper.keep({ rest, workspaceState, live: [third] }, true), [refusal], 'a setup tells it again');
  discord.refusals.clear();
  assert.deepStrictEqual(await keeper.keep({ rest, workspaceState, live: [third] }), []);
  assert.ok(storedBridgeState(workspaceState).missionChannels[third.path] !== undefined, 'once Discord takes it the channel is made');
});

test("names and topics take Discord's forms and limits", () => {
  assert.strictEqual(missionSlug('a/b/mission_x-y/'), 'x-y');
  assert.strictEqual(missionSlug('a/plain/'), 'plain');
  assert.strictEqual(channelForm('Mixed Case/Path  Name'), 'mixed-case-path-name');
  assert.strictEqual([...channelForm('x'.repeat(150))].length, CHANNEL_NAME_LIMIT);
  const topic = missionChannelTopic({ path: 'mission_long/', title: 't'.repeat(2000) });
  assert.strictEqual([...topic].length, CHANNEL_TOPIC_LIMIT);
  assert.ok(topic.endsWith(' — mission_long/'), 'the path is kept whole, the title cut');
});
