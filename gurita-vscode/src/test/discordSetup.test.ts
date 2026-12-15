import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { SEND_MESSAGES } from '../discordStanding';
import { SETUP_STEPS, type SetupInput, type SetupOutcome, VIEW_CHANNEL, setUpDiscord } from '../discordSetup';
import { BRIDGE_KEY, LAYOUT_NUMBER, disconnect, isResting, rememberFinishedMissionPost, rememberIds, rememberInboxMessage, rememberMissionPost, storedBridgeState } from '../discordStore';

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
/** The five permissions the bot is asked for and no other: View Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage Channels. */
const ALL_PERMISSIONS = '274877926416';

interface ChannelModel {
  id: string;
  type: number;
  name: string;
  parent_id: string | null;
  guild_id: string;
  permission_overwrites: unknown[];
  available_tags?: { id: string; name: string }[];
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
      if (body.available_tags !== undefined) {
        made.available_tags = body.available_tags.map((tag: { name: string }) => ({ ...tag, id: (this.next++).toString() }));
      }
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

/** The standing channels a setup makes, by name and kind, in their order. */
const STANDING = [
  ['active-missions', 15],
  ['needs-you', 0],
  ['finished-missions', 15],
  ['development-ideas', 15],
] as const;

/** The ids of the standing channels remembered in `state`, in their order. */
function standingIds(state: SetupInput['workspaceState']): (string | undefined)[] {
  const kept = storedBridgeState(state);
  return [kept.activeMissionsChannelId, kept.needsYouChannelId, kept.finishedMissionsChannelId, kept.developmentIdeasChannelId];
}

/** The channel each request creating one made: its name, its kind, and the category it stands in. */
function created(discord: FakeDiscord): unknown[][] {
  return discord.writes().map(({ method, body }) => {
    assert.strictEqual(method, 'POST');
    return [body.name, body.type, body.parent_id];
  });
}

/** The category the model holds under `name`. */
function categoryNamed(discord: FakeDiscord, name: string): ChannelModel[] {
  return [...discord.channels.values()].filter((each) => each.type === 4 && each.name === name);
}

test('a first click creates the category private to the bot, creates the four standing channels in it, remembers the ids, and connects', async () => {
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
  const closed = [
    { id: SERVER, type: 0, allow: '0', deny: (VIEW_CHANNEL | SEND_MESSAGES).toString() },
    { id: BOT_ID, type: 1, allow: (VIEW_CHANNEL | SEND_MESSAGES).toString(), deny: '0' },
  ];
  assert.deepStrictEqual(created(discord), [['gurita', 4, undefined], ...STANDING.map(([name, type]) => [name, type, category.id])]);
  assert.deepStrictEqual(
    discord.writes().map((each) => each.body.permission_overwrites),
    [overwrites, closed, closed, overwrites, closed],
    "the category is private to the bot, and each channel is made under its overwrites, all but the finished missions' closed to people's messages",
  );
  const kept = storedBridgeState(state);
  assert.strictEqual(kept.categoryId, category.id);
  assert.deepStrictEqual(standingIds(state), STANDING.map(([name]) => [...discord.channels.values()].find((each) => each.name === name)?.id));
  const forum = discord.channels.get(kept.activeMissionsChannelId!)!;
  assert.deepStrictEqual(Object.values(kept.stateTags ?? {}), forum.available_tags?.map((tag) => tag.id), "the state tags' ids are remembered too");
  assert.strictEqual(Object.keys(kept.stateTags ?? {}).length, 5);
  const ideas = discord.channels.get(kept.developmentIdeasChannelId!)!;
  assert.deepStrictEqual(ideas.available_tags?.map((tag) => tag.name), ['open questions', 'no open question', 'handed over']);
  assert.deepStrictEqual(Object.values(kept.ideaTags ?? {}), ideas.available_tags?.map((tag) => tag.id), "and the ideas' state tags'");
});

test("a category standing under the configured name is taken as the project's, with each standing channel in it, only what is missing created", async () => {
  const discord = new FakeDiscord();
  discord.add({ name: 'gurita', type: 0, parent_id: null });
  const prepared = discord.add({ name: 'gurita', type: 4, parent_id: null, permission_overwrites: [{ id: SERVER, type: 0, allow: '0', deny: '1024' }, { id: '44', type: 0, allow: '1024', deny: '0' }] });
  const other = discord.add({ name: 'elsewhere', type: 4, parent_id: null });
  discord.add({ name: 'finished-missions', type: 15, parent_id: other.id });
  discord.add({ name: 'finished-missions', type: 0, parent_id: prepared.id });
  const inbox = discord.add({ name: 'needs-you', type: 0, parent_id: prepared.id });
  const state = storage();
  const { outcome } = await run(discord, state);
  assert.deepStrictEqual(outcome, { ok: true, passed: EVERY_STEP, categoryName: 'gurita' });
  assert.deepStrictEqual(
    created(discord),
    [['active-missions', 15, prepared.id], ['finished-missions', 15, prepared.id], ['development-ideas', 15, prepared.id]],
    'no category is created, and neither the forum of the same name elsewhere nor the text channel named as one is taken for it',
  );
  assert.deepStrictEqual(discord.writes()[1].body.permission_overwrites, prepared.permission_overwrites, 'the visibility the found category has is kept');
  const kept = storedBridgeState(state);
  assert.strictEqual(kept.categoryId, prepared.id);
  assert.strictEqual(kept.needsYouChannelId, inbox.id, 'the standing channel in the category is taken');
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
      arrange: (discord) => (discord.botRolePermissions = (BigInt(ALL_PERMISSIONS) & ~(1n << 14n) & ~(1n << 4n)).toString()),
      failed: 'server',
      cause: new RegExp(`^The bot does not hold Embed Links and Manage Channels in the server ${SERVER}: grant them to its role`),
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
      cause: /^Discord refused to create the active-missions channel: 403 Missing Permissions \(50013\)\.$/,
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

  const moved = discord.channels.get(first.activeMissionsChannelId!)!;
  moved.name = 'archive';
  moved.parent_id = null;
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  assert.deepStrictEqual(discord.writes(), [], 'a renamed and moved channel stands by its id');

  discord.channels.delete(first.finishedMissionsChannelId!);
  discord.sent.length = 0;
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  assert.deepStrictEqual(created(discord), [['finished-missions', 15, first.categoryId]], 'only the deleted channel is created again, in the category');
  const second = storedBridgeState(state);
  assert.strictEqual(second.categoryId, first.categoryId);
  assert.strictEqual(second.needsYouChannelId, first.needsYouChannelId);
  assert.notStrictEqual(second.finishedMissionsChannelId, first.finishedMissionsChannelId);

  discord.channels.delete(first.categoryId!);
  discord.sent.length = 0;
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  const [category] = categoryNamed(discord, 'gurita');
  assert.deepStrictEqual(
    created(discord),
    [['gurita', 4, undefined], ...STANDING.map(([name, type]) => [name, type, category.id])],
    'the deleted category is created afresh, with its standing channels in it, the ids held for the old one applying no more',
  );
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
  await rememberIds(state, { categoryId: text.id, needsYouChannelId: text.id });
  assert.strictEqual((await run(discord, state)).outcome.ok, true);
  assert.strictEqual(storedBridgeState(state).categoryId, standing.id);
  assert.notStrictEqual(storedBridgeState(state).needsYouChannelId, text.id, 'the ids held for it apply no more');
});

/** The post, the waiting message, and the finished post a project holds beside its channels' ids in the tests below. */
async function rememberStanding(state: ReturnType<typeof storage>): Promise<void> {
  const { activeMissionsChannelId, needsYouChannelId, finishedMissionsChannelId } = storedBridgeState(state);
  await rememberMissionPost(state, 'mission_alpha/', { id: '71', forum: activeMissionsChannelId!, name: 'Alpha', state: 'idle', content: '**Idle**' });
  await rememberInboxMessage(state, { id: '72', channel: needsYouChannelId!, mission: 'mission_alpha/', wait: 'picks', content: 'Three picks.' });
  await rememberFinishedMissionPost(state, { id: '73', forum: finishedMissionsChannelId!, mission: 'mission_beta/', for: '74' });
}

test('a Disconnect then a second setup in the same server takes the category and its channels up by their ids, creating nothing, clears the mark, and keeps every id', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  await run(discord, state);
  await rememberStanding(state);
  const first = storedBridgeState(state);
  await disconnect(state);
  assert.deepStrictEqual(storedBridgeState(state), { ...first, disconnected: true });
  // Renamed meanwhile, so only their ids can find them.
  discord.channels.get(first.categoryId!)!.name = 'elsewhere';
  discord.channels.get(first.needsYouChannelId!)!.name = 'waiting';
  discord.sent.length = 0;
  assert.deepStrictEqual((await run(discord, state)).outcome, { ok: true, passed: EVERY_STEP, categoryName: 'gurita' });
  assert.deepStrictEqual(discord.writes(), [{ method: 'PATCH', route: `/channels/${first.categoryId}`, body: { name: 'gurita' } }], 'nothing is created');
  assert.deepStrictEqual(storedBridgeState(state), first);
  assert.ok(state.has(BRIDGE_KEY));
});

test('a setup that stops before the ids are remembered leaves the project disconnected', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  await run(discord, state);
  await disconnect(state);
  discord.botInServer = false;
  assert.strictEqual((await run(discord, state)).outcome.ok, false);
  assert.strictEqual(storedBridgeState(state).disconnected, true);
});

test("ids held for another server's category are forgotten with the posts and messages held, whether that category reads or is refused, the one here looked for by its name", async () => {
  for (const how of ['reads', 'refused'] as const) {
    const discord = new FakeDiscord();
    const state = storage();
    await run(discord, state);
    await rememberStanding(state);
    const { categoryId, activeMissionsChannelId, needsYouChannelId, finishedMissionsChannelId, developmentIdeasChannelId } = storedBridgeState(state);
    await disconnect(state);
    const held = discord.channels.get(categoryId!)!;
    for (const id of [categoryId, activeMissionsChannelId, needsYouChannelId, finishedMissionsChannelId, developmentIdeasChannelId]) {
      discord.channels.delete(id!);
    }
    discord.refusals.set(
      `GET /channels/${categoryId}`,
      how === 'reads' ? { status: 200, body: { ...held, guild_id: '2299999999999999999' } } : { status: 403, body: { message: 'Missing Access', code: 50001 } },
    );
    discord.sent.length = 0;
    assert.strictEqual((await run(discord, state)).outcome.ok, true, how);
    const [category] = categoryNamed(discord, 'gurita');
    assert.deepStrictEqual(created(discord), [['gurita', 4, undefined], ...STANDING.map(([name, type]) => [name, type, category.id])], how);
    const kept = storedBridgeState(state);
    assert.strictEqual(kept.categoryId, category.id, how);
    assert.deepStrictEqual([kept.missionPosts, kept.inboxMessages, kept.finishedMissionPosts, kept.disconnected], [undefined, undefined, undefined, undefined], how);
  }
});

test('a held category of this server closed to the bot fails the category step, nothing created and every id kept', async () => {
  const discord = new FakeDiscord();
  const state = storage();
  await run(discord, state);
  await rememberStanding(state);
  const before = storedBridgeState(state);
  discord.refusals.set(`GET /channels/${before.categoryId}`, { status: 403, body: { message: 'Missing Access', code: 50001 } });
  discord.sent.length = 0;
  const { outcome } = await run(discord, state);
  assert.ok(!outcome.ok);
  assert.deepStrictEqual([outcome.failed, outcome.cause], ['category', 'Discord refused to read the category: 403 Missing Access (50001).']);
  assert.deepStrictEqual(discord.writes(), []);
  assert.deepStrictEqual(storedBridgeState(state), before);
});

/** Has `state` hold what it holds in the server set, with the layout number `layout`, or with none. */
async function holdLayout(state: ReturnType<typeof storage>, layout: number | undefined): Promise<void> {
  await state.update(BRIDGE_KEY, { ...(state.get(BRIDGE_KEY) as object), serverId: SERVER, layout });
}

test('a setup stores the number of the layout it made, and one finding an earlier layout in its category stops there, changing nothing in Discord and clearing a Disconnect alone', async () => {
  for (const layout of [undefined, LAYOUT_NUMBER - 1, LAYOUT_NUMBER + 1]) {
    for (const apart of [false, true]) {
      const discord = new FakeDiscord();
      const state = storage();
      await run(discord, state);
      assert.strictEqual(storedBridgeState(state).layout, LAYOUT_NUMBER);
      await holdLayout(state, layout);
      const before = storedBridgeState(state);
      if (apart) {
        await disconnect(state);
      }
      discord.sent.length = 0;
      const { outcome, connects } = await run(discord, state, { categoryName: 'Another name' });
      assert.deepStrictEqual(outcome, {
        ok: false,
        passed: ['application', 'server'],
        failed: 'category',
        cause: 'The category gurita holds an earlier layout, which a rebuild alone replaces: click Rebuild.',
      });
      assert.strictEqual(connects, 0, 'no connection is opened');
      assert.deepStrictEqual(discord.writes(), [], 'nothing is created and nothing renamed');
      assert.deepStrictEqual(storedBridgeState(state), before, 'every id is kept, and no mark of a Disconnect');
      assert.ok(isResting(storedBridgeState(state)), 'the project is at rest, its rebuild there to start');
    }
  }
});

test('a setup of a project whose earlier layout went with its category, or is of another server, makes the layout afresh and forgets what it held', async () => {
  for (const how of ['deleted', 'elsewhere']) {
    const discord = new FakeDiscord();
    const state = storage();
    await run(discord, state);
    const before = storedBridgeState(state);
    await rememberMissionPost(state, 'mission_alpha/', { id: '71', forum: before.activeMissionsChannelId!, name: 'Alpha' });
    await holdLayout(state, undefined);
    if (how === 'deleted') {
      discord.channels.delete(before.categoryId!);
    } else {
      discord.channels.get(before.categoryId!)!.guild_id = '2200000000000000009';
      discord.channels.get(before.categoryId!)!.name = 'another';
    }
    const { outcome, connects } = await run(discord, state);
    assert.strictEqual(outcome.ok, true, how);
    assert.strictEqual(connects, 1);
    const now = storedBridgeState(state);
    assert.notStrictEqual(now.categoryId, before.categoryId);
    assert.deepStrictEqual([now.layout, now.missionPosts], [LAYOUT_NUMBER, undefined], how);
  }
});
