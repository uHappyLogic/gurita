import { test } from 'node:test';
import * as assert from 'node:assert';
import { type CheckInput, type DiscordCheckRow, checkDiscord } from '../discordCheck';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { BOT_PERMISSIONS } from '../discordSettings';
import { ADMINISTRATOR, VIEW_CHANNEL } from '../discordSetup';

// The Discord section's check against a scripted Discord: a fake request function answers each
// route from a small model of one server, its roles, the bot's member, and its channels, which a
// test arranges, and a test scripts a refusal for any one request. Every request sent is recorded,
// so each test pins that the check sent GET requests alone, creating, renaming, and deleting
// nothing. No network connection is opened.

const TOKEN = 'bot-token';
const BOT_ID = '1100000000000000001';
const SERVER = '2200000000000000002';
const BOT_ROLE = '3300000000000000003';
const CATEGORY = 'Gurita missions';
const API = 'https://discord.com/api/v10';
/** The five permissions the bot is asked for and no other: View Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage Channels. */
const ALL_PERMISSIONS = 274877926416n;

interface ChannelModel {
  id: string;
  type: number;
  name: string;
  parent_id: string | null;
  guild_id: string;
  permission_overwrites: unknown[];
}

/** A small model of Discord answering the check's requests, with scripted refusals. */
class FakeDiscord {
  readonly sent: { method: string; route: string }[] = [];
  readonly channels = new Map<string, ChannelModel>();
  readonly refusals = new Map<string, { status: number; body: unknown }>();
  botRolePermissions = ALL_PERMISSIONS;
  private next = 9000000000000000000n;

  add(channel: Omit<ChannelModel, 'id' | 'guild_id' | 'permission_overwrites'> & Partial<ChannelModel>): ChannelModel {
    const made: ChannelModel = { id: (this.next++).toString(), guild_id: SERVER, permission_overwrites: [], ...channel };
    this.channels.set(made.id, made);
    return made;
  }

  readonly request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API), `only Discord's API is reached, not ${url}`);
    const route = url.slice(API.length);
    this.sent.push({ method: init.method, route });
    assert.strictEqual(init.headers.Authorization, `Bot ${TOKEN}`);
    const refused = this.refusals.get(`${init.method} ${route}`);
    const [status, reply] = refused !== undefined ? [refused.status, refused.body] : this.answer(init.method, route);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify(reply)) };
  };

  private answer(method: string, route: string): [number, unknown] {
    assert.strictEqual(method, 'GET', `the check sends GET requests alone, not ${method} ${route}`);
    if (route === '/applications/@me') {
      return [200, { id: BOT_ID, name: 'Gurita bridge', bot: { id: BOT_ID } }];
    }
    if (route === `/guilds/${SERVER}/members/${BOT_ID}`) {
      return [200, { user: { id: BOT_ID }, roles: [BOT_ROLE] }];
    }
    if (route === `/guilds/${SERVER}/roles`) {
      return [200, [{ id: SERVER, permissions: '0' }, { id: BOT_ROLE, permissions: this.botRolePermissions.toString() }]];
    }
    if (route === `/guilds/${SERVER}/channels`) {
      return [200, [...this.channels.values()]];
    }
    const id = /^\/channels\/([0-9]+)$/.exec(route)?.[1];
    const channel = id === undefined ? undefined : this.channels.get(id);
    return channel === undefined ? [404, { message: 'Unknown Channel', code: 10003 }] : [200, channel];
  }
}

const LISTED = 'active-missions, needs-you, finished-missions, and development-ideas';

/** A server set up as Set up Discord leaves it: the private category and its four standing channels. */
function setUpServer(discord: FakeDiscord): { category: ChannelModel; active: ChannelModel; inbox: ChannelModel; finished: ChannelModel; ideas: ChannelModel } {
  const overwrites = [
    { id: SERVER, type: 0, allow: '0', deny: VIEW_CHANNEL.toString() },
    { id: BOT_ID, type: 1, allow: VIEW_CHANNEL.toString(), deny: '0' },
  ];
  const category = discord.add({ type: 4, name: CATEGORY, parent_id: null, permission_overwrites: overwrites });
  const standing = (name: string, type: number): ChannelModel => discord.add({ type, name, parent_id: category.id, permission_overwrites: overwrites });
  return { category, active: standing('active-missions', 15), inbox: standing('needs-you', 0), finished: standing('finished-missions', 15), ideas: standing('development-ideas', 15) };
}

/** The ids Set up Discord remembers of `server`. */
function heldIds(server: ReturnType<typeof setUpServer>): CheckInput['ids'] {
  return {
    categoryId: server.category.id,
    activeMissionsChannelId: server.active.id,
    needsYouChannelId: server.inbox.id,
    finishedMissionsChannelId: server.finished.id,
    developmentIdeasChannelId: server.ideas.id,
  };
}

function input(discord: FakeDiscord, values: Partial<CheckInput> = {}): CheckInput {
  return {
    token: TOKEN,
    serverId: SERVER,
    categoryName: CATEGORY,
    ids: {},
    earlierLayout: false,
    rest: new DiscordRest({ token: TOKEN, request: discord.request }),
    connection: { client: true, state: 'up' },
    ...values,
  };
}

/** Each row as `[fact or permission, passed]`. */
function marks(rows: DiscordCheckRow[]): [string, boolean][] {
  return rows.map((row) => [row.permission ?? row.fact, row.passed]);
}

const FACTS = ['credential', 'server', 'View Channels', 'Send Messages', 'Send Messages in Threads', 'Embed Links', 'Manage Channels', 'category', 'connection'];

/** The rows of a check every fact of which passes but those named in `failing`. */
function expected(...failing: string[]): [string, boolean][] {
  return FACTS.map((fact) => [fact, !failing.includes(fact)]);
}

function row(rows: DiscordCheckRow[], fact: string): DiscordCheckRow {
  const found = rows.find((each) => (each.permission ?? each.fact) === fact);
  assert.ok(found !== undefined, `a row for ${fact}`);
  return found;
}

/** Asserts that `discord` was sent GET requests alone. */
function onlyRead(discord: FakeDiscord): void {
  assert.deepStrictEqual(discord.sent.filter((each) => each.method !== 'GET'), [], 'nothing is created, renamed, or deleted');
}

test('every row passes on a server set up as Set up Discord leaves it, one row per fact, each permission its own, by GET requests alone', async () => {
  const discord = new FakeDiscord();
  setUpServer(discord);
  const rows = await checkDiscord(input(discord));
  assert.deepStrictEqual(marks(rows), expected());
  assert.deepStrictEqual(rows.map((each) => each.text), [
    "The bot's token reads: it belongs to the application Gurita bridge.",
    `The bot is in the server ${SERVER}.`,
    ...BOT_PERMISSIONS.map(([name]) => `The bot holds ${name}.`),
    `The category ${CATEGORY} stands, holding ${LISTED}, open to the bot.`,
    'The Gateway connection is up.',
  ]);
  assert.strictEqual(rows.filter((each) => each.fact === 'permission').length, 5, 'five permission rows');
  assert.ok(!rows.some((each) => /remote control/i.test(each.text)), 'no row for Remote Control');
  onlyRead(discord);
});

test('every row passes with the ids Set up Discord remembered, each channel read by its own wherever it was moved and renamed', async () => {
  const discord = new FakeDiscord();
  const server = setUpServer(discord);
  const { category } = server;
  for (const channel of [server.active, server.inbox, server.finished, server.ideas]) {
    channel.name = `renamed-${channel.name}`;
    channel.parent_id = null;
  }
  const rows = await checkDiscord(input(discord, { ids: heldIds(server) }));
  assert.deepStrictEqual(marks(rows), expected());
  assert.ok(discord.sent.some((each) => each.route === `/channels/${category.id}`), 'the category is read by its id');
  assert.ok(!discord.sent.some((each) => each.route === `/guilds/${SERVER}/channels`), 'and not looked for by its name');
  onlyRead(discord);
});

test('Administrator holds every permission and opens every channel, whatever the overwrites deny', async () => {
  const discord = new FakeDiscord();
  setUpServer(discord);
  discord.botRolePermissions = ADMINISTRATOR;
  for (const channel of discord.channels.values()) {
    channel.permission_overwrites = [{ id: BOT_ID, type: 1, allow: '0', deny: VIEW_CHANNEL.toString() }];
  }
  assert.deepStrictEqual(marks(await checkDiscord(input(discord))), expected());
  onlyRead(discord);
});

test('the credential fails with no token held or a token Discord refuses, saying what to do, and nothing resting on it is checked', async () => {
  const discord = new FakeDiscord();
  setUpServer(discord);
  const none = await checkDiscord(input(discord, { token: undefined }));
  assert.deepStrictEqual(marks(none), expected(...FACTS.slice(0, -1)));
  assert.strictEqual(row(none, 'credential').text, "No bot's token is held: set one under Bot.");
  assert.strictEqual(row(none, 'server').text, "Not checked until the bot's token reads.");
  assert.strictEqual(row(none, 'View Channels').text, "View Channels is not checked until the bot's token reads.");
  assert.strictEqual(row(none, 'category').text, "The category is not checked until the bot's token reads.");
  assert.deepStrictEqual(discord.sent, [], 'with no token nothing is read');

  discord.refusals.set('GET /applications/@me', { status: 401, body: { message: '401: Unauthorized', code: 0 } });
  const refused = await checkDiscord(input(discord));
  assert.deepStrictEqual(marks(refused), expected(...FACTS.slice(0, -1)));
  assert.strictEqual(
    row(refused, 'credential').text,
    "The bot's token does not read: Discord refused to read the application the token belongs to: 401 401: Unauthorized (0). Replace it under Bot with the token from the application's Bot page.",
  );
  onlyRead(discord);
});

test('the server fails with no server set or the bot not in it, saying to add the bot through the link', async () => {
  const discord = new FakeDiscord();
  setUpServer(discord);
  const unset = await checkDiscord(input(discord, { serverId: undefined }));
  assert.deepStrictEqual(marks(unset), expected(...FACTS.slice(1, -1)));
  assert.strictEqual(row(unset, 'server').text, 'No server is set: pick one under Server.');

  discord.refusals.set(`GET /guilds/${SERVER}/members/${BOT_ID}`, { status: 404, body: { message: 'Unknown Guild', code: 10004 } });
  const outside = await checkDiscord(input(discord));
  assert.deepStrictEqual(marks(outside), expected(...FACTS.slice(1, -1)));
  assert.strictEqual(row(outside, 'server').text, `The bot is not in the server ${SERVER}: add it through Add the bot to a server.`);
  assert.strictEqual(row(outside, 'Embed Links').text, 'Embed Links is not checked until the bot is in the server.');
  assert.strictEqual(row(outside, 'category').text, 'The category is not checked until the bot is in the server.');
  onlyRead(discord);
});

test('each permission the link asks for fails alone when the bot lacks it, saying to grant it or add the bot again', async () => {
  for (const [name, bit] of BOT_PERMISSIONS) {
    const discord = new FakeDiscord();
    setUpServer(discord);
    discord.botRolePermissions = ALL_PERMISSIONS & ~bit;
    const rows = await checkDiscord(input(discord));
    // View Channels lacking in the server is given back on the channels by the bot's own overwrite.
    assert.deepStrictEqual(marks(rows), expected(name), `${name} alone fails`);
    assert.strictEqual(row(rows, name).text, `The bot lacks ${name} in the server: grant it to the bot's role, or add the bot again through Add the bot to a server.`);
    onlyRead(discord);
  }
});

test("the category's row reports it missing, with a channel missing, or not open to the bot, Set up Discord being the way to create what is missing", async () => {
  const unnamed = new FakeDiscord();
  setUpServer(unnamed);
  const noName = await checkDiscord(input(unnamed, { categoryName: undefined }));
  assert.deepStrictEqual(marks(noName), expected('category'));
  assert.strictEqual(row(noName, 'category').text, 'No category name stands: set one under Category.');

  const empty = new FakeDiscord();
  const missing = await checkDiscord(input(empty));
  assert.deepStrictEqual(marks(missing), expected('category'));
  assert.strictEqual(row(missing, 'category').text, `No category stands under ${CATEGORY}: Set up Discord creates it with ${LISTED}.`);
  onlyRead(empty);

  for (const each of ['active', 'inbox', 'finished'] as const) {
    const partial = new FakeDiscord();
    const gone = setUpServer(partial)[each];
    partial.channels.delete(gone.id);
    const oneMissing = await checkDiscord(input(partial));
    assert.deepStrictEqual(marks(oneMissing), expected('category'));
    assert.strictEqual(row(oneMissing, 'category').text, `The category ${CATEGORY} stands, but ${gone.name} is missing from it: Set up Discord creates it.`);
    onlyRead(partial);
  }

  // The old layout's text channel is not the forum of its name.
  const old = new FakeDiscord();
  const before = setUpServer(old);
  before.finished.type = 0;
  old.channels.delete(before.active.id);
  const twoMissing = await checkDiscord(input(old));
  assert.strictEqual(
    row(twoMissing, 'category').text,
    `The category ${CATEGORY} stands, but active-missions and finished-missions are missing from it: Set up Discord creates them.`,
  );

  const closed = new FakeDiscord();
  const shut = setUpServer(closed);
  shut.category.permission_overwrites = [{ id: SERVER, type: 0, allow: '0', deny: VIEW_CHANNEL.toString() }];
  closed.botRolePermissions = ALL_PERMISSIONS & ~VIEW_CHANNEL;
  const notOpen = await checkDiscord(input(closed));
  assert.strictEqual(row(notOpen, 'category').passed, false);
  assert.strictEqual(row(notOpen, 'category').text, `The category ${CATEGORY} stands, but it is not open to the bot: allow View Channels to the bot on it in Discord.`);

  for (const each of ['active', 'inbox', 'finished', 'ideas'] as const) {
    const channelShut = new FakeDiscord();
    const channel = setUpServer(channelShut)[each];
    channel.permission_overwrites = [{ id: BOT_ROLE, type: 0, allow: '0', deny: VIEW_CHANNEL.toString() }];
    const channelClosed = await checkDiscord(input(channelShut));
    assert.deepStrictEqual(marks(channelClosed), expected('category'));
    assert.strictEqual(row(channelClosed, 'category').text, `The category ${CATEGORY} stands, but ${channel.name} is not open to the bot: allow View Channels to the bot on it in Discord.`);
    onlyRead(channelShut);
  }
});

test("with the ids remembered the category's row reports it deleted, closed to the bot, or renamed since, creating and renaming nothing", async () => {
  const deleted = new FakeDiscord();
  const gone = setUpServer(deleted);
  deleted.channels.delete(gone.category.id);
  const missing = await checkDiscord(input(deleted, { ids: heldIds(gone) }));
  assert.deepStrictEqual(marks(missing), expected('category'));
  assert.strictEqual(row(missing, 'category').text, `The category ${CATEGORY} is missing: it was deleted in Discord, and Set up Discord creates it afresh with ${LISTED}.`);
  onlyRead(deleted);

  const hidden = new FakeDiscord();
  const kept = setUpServer(hidden);
  hidden.refusals.set(`GET /channels/${kept.category.id}`, { status: 403, body: { message: 'Missing Access', code: 50001 } });
  const forbidden = await checkDiscord(input(hidden, { ids: { categoryId: kept.category.id } }));
  assert.strictEqual(row(forbidden, 'category').text, `The category ${CATEGORY} stands, but it is not open to the bot: allow View Channels to the bot on it in Discord.`);
  const ELSEWHERE = '9900000000000000099';
  hidden.refusals.set(`GET /channels/${ELSEWHERE}`, { status: 403, body: { message: 'Missing Access', code: 50001 } });
  const elsewhere = await checkDiscord(input(hidden, { ids: { categoryId: ELSEWHERE } }));
  const unheld = await checkDiscord(input(hidden, { ids: {} }));
  assert.deepStrictEqual(row(elsewhere, 'category'), row(unheld, 'category'), "an id refused that names no channel of this server is another server's, the category looked for by its name");

  const renamed = new FakeDiscord();
  const standing = setUpServer(renamed);
  const shown = await checkDiscord(
    input(renamed, {
      categoryName: 'Another name',
      ids: heldIds(standing),
    }),
  );
  assert.deepStrictEqual(marks(shown), expected('category'));
  assert.strictEqual(row(shown, 'category').text, `The category stands as ${CATEGORY}, not under Another name: Set up Discord renames it.`);
  onlyRead(renamed);
});

test("the connection's row fails while no connection stands, while it retries, while it opens, and once Discord refused it", async () => {
  const discord = new FakeDiscord();
  setUpServer(discord);
  const cases: [CheckInput['connection'], string][] = [
    [{ client: false, state: undefined }, 'No Gateway connection is open: Set up Discord opens it.'],
    [{ client: true, state: 'reconnecting' }, 'The Gateway connection is down and retrying by itself: check the network, then Check again.'],
    [{ client: true, state: undefined }, 'The Gateway connection is still opening: Check again in a moment.'],
    [
      { client: true, state: 'refused' },
      "Discord refused the Gateway connection: replace the bot's token under Bot, or add the bot again, then Set up Discord.",
    ],
  ];
  for (const [connection, text] of cases) {
    const rows = await checkDiscord(input(discord, { connection }));
    assert.deepStrictEqual(marks(rows), expected('connection'));
    assert.strictEqual(row(rows, 'connection').text, text);
  }
  const unchecked = await checkDiscord(input(discord, { token: undefined, connection: { client: false, state: undefined } }));
  assert.strictEqual(row(unchecked, 'connection').text, 'No Gateway connection is open: Set up Discord opens it.', 'the connection is read even with nothing else checked');
  onlyRead(discord);
});

test("a category holding an earlier layout fails its row with Rebuild as the way on, and the connection's row says none is opened, by GET requests alone", async () => {
  const discord = new FakeDiscord();
  const standing = setUpServer(discord);
  const rows = await checkDiscord(input(discord, { ids: heldIds(standing), earlierLayout: true, connection: { client: false, state: undefined } }));
  assert.deepStrictEqual(marks(rows), expected('category', 'connection'));
  assert.strictEqual(row(rows, 'category').text, `The category ${CATEGORY} stands, but it holds an earlier layout: Rebuild makes the new one in it.`);
  assert.strictEqual(row(rows, 'connection').text, 'No Gateway connection is opened while the category holds an earlier layout.');
  onlyRead(discord);
});
