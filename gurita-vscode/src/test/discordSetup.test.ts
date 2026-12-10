import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { BOT_PERMISSIONS } from '../discordSettings';
import { SETUP_STEPS, type SetupInput, type SetupOutcome, VIEW_CHANNEL, remakeStandingChannel, setUpDiscord } from '../discordSetup';
import { BRIDGE_KEY, disconnect, rememberIds, setServerId, storedBridgeState } from '../discordStore';

// Set up Discord's steps against a scripted Discord: a fake request function answers each route
// from a small model of one server, its roles, the bot's member, and its channels, which a test
// arranges and reads back, and a test scripts a refusal for any one request; every request sent is
// recorded with its body, so a test pins what the setup created, renamed, and read, and that it
// deleted nothing. The Gateway connection is a stand-in answering as the test scripts, and no
// network connection is opened.

const TOKEN = 'bot-token';
const APPLICATION_ID = '1100000000000000001';
const BOT_ID = '1100000000000000001';
const SERVER = '2200000000000000002';
const BOT_ROLE = '3300000000000000003';
const API = 'https://discord.com/api/v10';
const ALL_PERMISSIONS = BOT_PERMISSIONS.reduce((sum, [, bit]) => sum | bit, 0n).toString();

interface ChannelModel {
  id: string;
  type: number;
  name: string;
  parent_id: string | null;
  guild_id: string;
  permission_overwrites: unknown[];
}

interface Sent {
  method: string;
  route: string;
  body?: any;
}

/** A small model of Discord answering the setup's requests, with scripted refusals. */
class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly channels = new Map<string, ChannelModel>();
  readonly refusals = new Map<string, { status: number; body: unknown }>();
  everyonePermissions = '0';
  botRolePermissions = ALL_PERMISSIONS;
  botInServer = true;
  private next = 9000000000000000000n;

  /** Adds a channel to the server, answering with it. */
  add(channel: Omit<ChannelModel, 'id' | 'guild_id' | 'permission_overwrites'> & Partial<ChannelModel>): ChannelModel {
    const made: ChannelModel = { id: (this.next++).toString(), guild_id: SERVER, permission_overwrites: [], ...channel };
    this.channels.set(made.id, made);
    return made;
  }

  /** The requests that changed something in Discord. */
  writes(): Sent[] {
    return this.sent.filter((each) => each.method !== 'GET');
  }

  readonly request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API), `only Discord's API is reached, not ${url}`);
    const route = url.slice(API.length);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    this.sent.push({ method: init.method, route, ...(body === undefined ? {} : { body }) });
    assert.strictEqual(init.headers.Authorization, `Bot ${TOKEN}`);
    const refused = this.refusals.get(`${init.method} ${route}`);
    const [status, reply] = refused !== undefined ? [refused.status, refused.body] : this.answer(init.method, route, body);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(reply === undefined ? '' : JSON.stringify(reply)) };
  };

  private answer(method: string, route: string, body: any): [number, unknown] {
    const unknownChannel = [404, { message: 'Unknown Channel', code: 10003 }] as [number, unknown];
    if (method === 'GET' && route === '/applications/@me') {
      return [200, { id: APPLICATION_ID, name: 'Gurita bridge', bot: { id: BOT_ID, username: 'gurita' } }];
    }
    if (method === 'GET' && route === `/guilds/${SERVER}/members/${BOT_ID}`) {
      return this.botInServer ? [200, { user: { id: BOT_ID }, roles: [BOT_ROLE] }] : [404, { message: 'Unknown Guild', code: 10004 }];
    }
    if (method === 'GET' && route === `/guilds/${SERVER}/roles`) {
      return [200, [
        { id: SERVER, name: '@everyone', permissions: this.everyonePermissions },
        { id: BOT_ROLE, name: 'Gurita bridge', permissions: this.botRolePermissions },
      ]];
    }
    if (method === 'GET' && route === `/guilds/${SERVER}/channels`) {
      return [200, [...this.channels.values()]];
    }
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      const made = this.add({ name: body.name, type: body.type, parent_id: body.parent_id ?? null, permission_overwrites: body.permission_overwrites ?? [] });
      return [201, made];
    }
    const channel = /^\/channels\/([0-9]+)$/.exec(route);
    if (channel !== null) {
      const standing = this.channels.get(channel[1]);
      if (standing === undefined) {
        return unknownChannel;
      }
      if (method === 'GET') {
        return [200, standing];
      }
      if (method === 'PATCH') {
        Object.assign(standing, body);
        return [200, standing];
      }
    }
    return [405, { message: `${method} ${route} is not scripted`, code: 0 }];
  }
}

/** A `workspaceState` stand-in kept in a map. */
function storage(): Map<string, unknown> & { get(key: string): unknown; update(key: string, value: unknown): Promise<void> } {
  const map = new Map<string, unknown>() as Map<string, unknown> & { update(key: string, value: unknown): Promise<void> };
  map.update = (key, value) => {
    map.set(key, JSON.parse(JSON.stringify(value)));
    return Promise.resolve();
  };
  return map;
}

/** Runs the setup against `discord` with the values given, the connection answering `connection`. */
async function run(
  discord: FakeDiscord,
  workspaceState: SetupInput['workspaceState'],
  values: Partial<Pick<SetupInput, 'token' | 'serverId' | 'categoryName'>> & { connection?: 'up' | 'refused' | 'timeout' } = {},
): Promise<{ outcome: SetupOutcome; connects: number }> {
  let connects = 0;
  const outcome = await setUpDiscord({
    token: 'token' in values ? values.token : TOKEN,
    serverId: 'serverId' in values ? values.serverId : SERVER,
    categoryName: 'categoryName' in values ? values.categoryName : 'gurita',
    workspaceState,
    rest: new DiscordRest({ token: TOKEN, request: discord.request }),
    connect: () => {
      connects++;
      return Promise.resolve(values.connection ?? 'up');
    },
  });
  return { outcome, connects };
}

const EVERY_STEP = [...SETUP_STEPS];

/** The category the model holds under `name`. */
function categoryNamed(discord: FakeDiscord, name: string): ChannelModel[] {
  return [...discord.channels.values()].filter((each) => each.type === 4 && each.name === name);
}

test('a first click creates the category private to the bot, creates the standing channel in it passing its overwrites verbatim, remembers the ids, and connects', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  const { outcome, connects } = await run(discord, state);
  assert.deepStrictEqual(outcome, { ok: true, passed: EVERY_STEP, categoryName: 'gurita' });
  assert.strictEqual(connects, 1, 'the Gateway connection is opened once, last');
  const [category] = categoryNamed(discord, 'gurita');
  const overwrites = [
    { id: SERVER, type: 0, allow: '0', deny: VIEW_CHANNEL.toString() },
    { id: BOT_ID, type: 1, allow: VIEW_CHANNEL.toString(), deny: '0' },
  ];
  assert.deepStrictEqual(
    discord.writes(),
    [
      { method: 'POST', route: `/guilds/${SERVER}/channels`, body: { name: 'gurita', type: 4, permission_overwrites: overwrites } },
      { method: 'POST', route: `/guilds/${SERVER}/channels`, body: { name: 'finished-missions', type: 0, parent_id: category.id, permission_overwrites: overwrites } },
    ],
    'the category denies View Channels to everyone and allows it to the bot, and the channel is created with those overwrites',
  );
  const reads = discord.sent.map((each) => `${each.method} ${each.route}`);
  assert.deepStrictEqual(reads.filter((each) => each === `GET /channels/${category.id}`).length, 1, "the category's overwrites are read afresh before the channel is created");
  const kept = storedBridgeState(state);
  const [finished] = [...discord.channels.values()].filter((each) => each.name === 'finished-missions');
  assert.strictEqual(kept.categoryId, category.id);
  assert.strictEqual(kept.finishedMissionsChannelId, finished.id);
});

test("a category standing under the configured name is taken as the project's, with the standing channel in it, only what is missing created", async () => {
  const discord = new FakeDiscord();
  discord.add({ name: 'gurita', type: 0, parent_id: null });
  const prepared = discord.add({ name: 'gurita', type: 4, parent_id: null, permission_overwrites: [{ id: SERVER, type: 0, allow: '0', deny: '1024' }, { id: '44', type: 0, allow: '1024', deny: '0' }] });
  const other = discord.add({ name: 'elsewhere', type: 4, parent_id: null });
  discord.add({ name: 'finished-missions', type: 0, parent_id: other.id });
  const state = storage();
  const { outcome } = await run(discord, state);
  assert.deepStrictEqual(outcome, { ok: true, passed: EVERY_STEP, categoryName: 'gurita' });
  assert.deepStrictEqual(discord.writes(), [
    {
      method: 'POST',
      route: `/guilds/${SERVER}/channels`,
      body: { name: 'finished-missions', type: 0, parent_id: prepared.id, permission_overwrites: prepared.permission_overwrites },
    },
  ], 'no category is created, the visibility the found category has is kept, and finished-missions is created in it, the one of the same name elsewhere passed over');
  const kept = storedBridgeState(state);
  assert.strictEqual(kept.categoryId, prepared.id);

  const standing = new FakeDiscord();
  const holding = standing.add({ name: 'gurita', type: 4, parent_id: null });
  const finished = standing.add({ name: 'finished-missions', type: 0, parent_id: holding.id });
  const taken = storage();
  assert.strictEqual((await run(standing, taken)).outcome.ok, true);
  assert.deepStrictEqual(standing.writes(), [], 'nothing is created where both stand');
  assert.strictEqual(storedBridgeState(taken).finishedMissionsChannelId, finished.id, 'the standing channel in the category is taken');
});

test('each step that fails stops the setup, named with its cause, every step before it passed and nothing after it sent', async () => {
  const cases: { name: string; arrange: (discord: FakeDiscord, state: ReturnType<typeof storage>) => void; values?: Parameters<typeof run>[2]; failed: string; cause: RegExp }[] = [
    { name: 'no token', arrange: () => {}, values: { token: undefined }, failed: 'application', cause: /^No bot's token is held for this project\.$/ },
    {
      name: 'a token Discord rejects',
      arrange: (discord) => discord.refusals.set('GET /applications/@me', { status: 401, body: { message: '401: Unauthorized', code: 0 } }),
      failed: 'application',
      cause: /^Discord refused to read the application the token belongs to: 401 401: Unauthorized \(0\)\.$/,
    },
    { name: 'no server', arrange: () => {}, values: { serverId: undefined }, failed: 'server', cause: /^No server is set for this project\.$/ },
    {
      name: 'the bot not in the server',
      arrange: (discord) => (discord.botInServer = false),
      failed: 'server',
      cause: new RegExp(`^The bot is not in the server ${SERVER}: add it through Add the bot to a server\\. \\(Discord refused`),
    },
    {
      name: 'a permission lacking',
      arrange: (discord) => (discord.botRolePermissions = (BigInt(ALL_PERMISSIONS) & ~(1n << 51n) & ~(1n << 4n)).toString()),
      failed: 'server',
      cause: new RegExp(`^The bot does not hold Pin Messages and Manage Channels in the server ${SERVER}: grant them to its role`),
    },
    { name: 'no category name', arrange: () => {}, values: { categoryName: undefined }, failed: 'category', cause: /^No category name stands/ },
    {
      name: 'the category refused',
      arrange: (discord) => discord.refusals.set(`POST /guilds/${SERVER}/channels`, { status: 403, body: { message: 'Missing Permissions', code: 50013 } }),
      failed: 'category',
      cause: /^Discord refused to create the category: 403 Missing Permissions \(50013\)\.$/,
    },
    {
      name: 'a channel refused over an overwrite',
      arrange: (discord) => {
        discord.add({ name: 'gurita', type: 4, parent_id: null, permission_overwrites: [{ id: '55', type: 0, allow: '8192', deny: '0' }] });
        discord.refusals.set(`POST /guilds/${SERVER}/channels`, { status: 403, body: { message: 'Missing Permissions', code: 50013 } });
      },
      failed: 'channels',
      cause: /^Discord refused to create the finished-missions channel: 403 Missing Permissions \(50013\)\.$/,
    },
    {
      name: 'the ids not kept',
      arrange: (_discord, state) => {
        state.update = () => Promise.reject(new Error('the workspace storage is closed'));
      },
      failed: 'remember',
      cause: /^the workspace storage is closed$/,
    },
    { name: 'the connection refused', arrange: () => {}, values: { connection: 'refused' }, failed: 'connection', cause: /^Discord refused the Gateway connection/ },
    { name: 'the connection not up', arrange: () => {}, values: { connection: 'timeout' }, failed: 'connection', cause: /did not come up in time; it keeps retrying by itself\.$/ },
  ];
  for (const each of cases) {
    const discord = new FakeDiscord();
    const state = storage();
    each.arrange(discord, state);
    const { outcome, connects } = await run(discord, state, each.values);
    assert.ok(!outcome.ok, `${each.name}: the setup stops`);
    assert.strictEqual(outcome.failed, each.failed, `${each.name}: the step named`);
    assert.match(outcome.cause, each.cause, `${each.name}: its cause`);
    assert.deepStrictEqual(outcome.passed, EVERY_STEP.slice(0, EVERY_STEP.indexOf(outcome.failed)), `${each.name}: every step before it passed`);
    assert.strictEqual(connects, each.failed === 'connection' ? 1 : 0, `${each.name}: the connection is opened only by its own step`);
    if (EVERY_STEP.indexOf(outcome.failed) < EVERY_STEP.indexOf('remember') && each.name !== 'the ids not kept') {
      assert.strictEqual(storedBridgeState(state).categoryId, undefined, `${each.name}: no id is remembered`);
    }
    assert.ok(discord.writes().every((write) => write.method !== 'DELETE'), `${each.name}: nothing is deleted`);
  }
});

test("Administrator holds every permission, and @everyone's permissions count beside the bot's role", async () => {
  for (const [everyone, role] of [['0', (1n << 3n).toString()], [ALL_PERMISSIONS, '0']]) {
    const discord = new FakeDiscord();
    discord.everyonePermissions = everyone;
    discord.botRolePermissions = role;
    assert.strictEqual((await run(discord, storage())).outcome.ok, true);
  }
});

test('a repeated click creates nothing while everything stands, recreates a deleted channel, and creates the category afresh where it was deleted', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  await run(discord, state);
  const first = storedBridgeState(state);
  discord.sent.length = 0;

  assert.deepStrictEqual((await run(discord, state)).outcome, { ok: true, passed: EVERY_STEP, categoryName: 'gurita' });
  assert.deepStrictEqual(discord.writes(), [], 'nothing is created while everything stands');
  assert.ok(!discord.sent.some((each) => each.route === `/guilds/${SERVER}/channels`), 'the ids held are read, not the names');
  assert.strictEqual(categoryNamed(discord, 'gurita').length, 1, 'no second category');

  const moved = discord.channels.get(first.finishedMissionsChannelId!)!;
  moved.name = 'archive';
  moved.parent_id = null;
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  assert.deepStrictEqual(discord.writes(), [], 'a renamed and moved channel stands by its id');

  discord.channels.delete(first.finishedMissionsChannelId!);
  discord.sent.length = 0;
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  assert.deepStrictEqual(
    discord.writes().map((each) => [each.method, each.body?.name, each.body?.parent_id]),
    [['POST', 'finished-missions', first.categoryId]],
    'only the deleted channel is created again, in the category',
  );
  const second = storedBridgeState(state);
  assert.strictEqual(second.categoryId, first.categoryId);
  assert.notStrictEqual(second.finishedMissionsChannelId, first.finishedMissionsChannelId);

  discord.channels.delete(first.categoryId!);
  discord.sent.length = 0;
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  const [category] = categoryNamed(discord, 'gurita');
  assert.deepStrictEqual(
    discord.writes().map((each) => [each.method, each.body?.name, each.body?.type, each.body?.parent_id]),
    [
      ['POST', 'gurita', 4, undefined],
      ['POST', 'finished-missions', 0, category.id],
    ],
    'the deleted category is created afresh, with its standing channel in it',
  );
  assert.ok(!discord.sent.some((each) => each.route === `/guilds/${SERVER}/channels` && each.method === 'GET'), 'a deleted category is created, not looked for by name');
  assert.strictEqual(storedBridgeState(state).categoryId, category.id);
});

test('a repeated click renames the category where the configured name changed, by its id', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  await run(discord, state);
  const { categoryId } = storedBridgeState(state);
  discord.sent.length = 0;
  const { outcome } = await run(discord, state, { categoryName: 'Gurita missions' });
  assert.deepStrictEqual(outcome, { ok: true, passed: EVERY_STEP, categoryName: 'Gurita missions' });
  assert.deepStrictEqual(discord.writes(), [{ method: 'PATCH', route: `/channels/${categoryId}`, body: { name: 'Gurita missions' } }]);
  assert.strictEqual(discord.channels.get(categoryId!)!.name, 'Gurita missions');
  assert.strictEqual(storedBridgeState(state).categoryId, categoryId, 'the same category is kept');
});

test('a held id naming no category of the server set is passed over, the category looked for by its name', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  const standing = discord.add({ name: 'gurita', type: 4, parent_id: null });
  const text = discord.add({ name: 'chat', type: 0, parent_id: null });
  await rememberIds(state, { categoryId: text.id, finishedMissionsChannelId: text.id });
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  assert.strictEqual(storedBridgeState(state).categoryId, standing.id);
  assert.notStrictEqual(storedBridgeState(state).finishedMissionsChannelId, text.id, 'the ids held for it apply no more');
});

test('a Disconnect then a second setup finds the category and its channel again by name, creating nothing', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  await run(discord, state);
  const first = storedBridgeState(state);
  await disconnect(state);
  assert.strictEqual(storedBridgeState(state).categoryId, undefined);
  discord.sent.length = 0;
  assert.deepStrictEqual((await run(discord, state)).outcome, { ok: true, passed: EVERY_STEP, categoryName: 'gurita' });
  assert.deepStrictEqual(discord.writes(), [], 'nothing is created');
  const second = storedBridgeState(state);
  assert.strictEqual(second.categoryId, first.categoryId);
  assert.strictEqual(second.finishedMissionsChannelId, first.finishedMissionsChannelId);
  assert.ok(state.has(BRIDGE_KEY));
});

test("a standing channel gone between setups is made again in the category with its overwrites, its new id kept, and nothing is made where the category is gone too", async () => {
  const discord = new FakeDiscord();
  const state = storage();
  await setServerId(state, SERVER);
  await run(discord, state);
  const first = storedBridgeState(state);
  const category = discord.channels.get(first.categoryId!)!;
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  discord.channels.delete(first.finishedMissionsChannelId!);
  discord.sent.length = 0;
  const remade = await remakeStandingChannel(rest, state, 'finished-missions');
  assert.ok(remade.ok);
  assert.notStrictEqual(remade.id, first.finishedMissionsChannelId);
  assert.strictEqual(storedBridgeState(state).finishedMissionsChannelId, remade.id);
  assert.deepStrictEqual(discord.writes(), [
    {
      method: 'POST',
      route: `/guilds/${SERVER}/channels`,
      body: { name: 'finished-missions', type: 0, parent_id: category.id, permission_overwrites: category.permission_overwrites },
    },
  ]);

  discord.channels.delete(category.id);
  discord.sent.length = 0;
  assert.strictEqual((await remakeStandingChannel(rest, state, 'finished-missions')).ok, false);
  assert.deepStrictEqual(discord.writes(), [], 'neither the category nor a channel in it is made');
});
