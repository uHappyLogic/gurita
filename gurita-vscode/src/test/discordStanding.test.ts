import { test } from 'node:test';
import * as assert from 'node:assert';
import { FaultWatch } from '../discordFaults';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { type StandingIds, remakeStanding, takeStandingChannels } from '../discordStanding';
import { rememberIds, setServerId, storedBridgeState } from '../discordStore';

// The four standing channels against a scripted Discord: a fake request function answers each route
// from a small model of one server's channels, giving every tag a creating or editing request names
// an id as Discord does, and a test scripts which creating requests are refused. Every request is
// recorded with its body, so a test pins what was created and that a standing channel was left as it
// was. No network connection is opened.

const TOKEN = 'bot-token';
const API = 'https://discord.com/api/v10';
const SERVER = '2200000000000000002';
const BOT_ID = '1100000000000000001';
const VIEW = 1n << 10n;
const SEND = 1n << 11n;
const TAG_NAMES = ['waiting on you', 'running', 'stopped', 'idle', 'not checked out'];
const IDEA_TAG_NAMES = ['open questions', 'no open question', 'handed over'];

interface Tag {
  id: string;
  name: string;
  moderated: boolean;
}

interface ChannelModel {
  id: string;
  type: number;
  name: string;
  parent_id: string | null;
  permission_overwrites: any[];
  available_tags?: Tag[];
}

interface Sent {
  method: string;
  route: string;
  body?: any;
}

class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly channels = new Map<string, ChannelModel>();
  /** The refusal a creating request meets, where a test scripts one. */
  refuseCreation: (body: any) => [number, unknown] | undefined = () => undefined;
  readonly watch = new FaultWatch();
  readonly rest = new DiscordRest({ token: TOKEN, request: (url, init) => this.request(url, init), watch: this.watch });
  private next = 9000000000000000000n;

  id(): string {
    return (this.next++).toString();
  }

  add(channel: Partial<ChannelModel> & Pick<ChannelModel, 'type' | 'name'>): ChannelModel {
    const made: ChannelModel = { id: this.id(), parent_id: null, permission_overwrites: [], ...channel };
    this.channels.set(made.id, made);
    return made;
  }

  writes(): Sent[] {
    return this.sent.filter((each) => each.method !== 'GET');
  }

  named(name: string): ChannelModel[] {
    return [...this.channels.values()].filter((each) => each.name === name);
  }

  private async request(url: string, init: DiscordRequestInit): Promise<DiscordResponse> {
    assert.ok(url.startsWith(API));
    const route = url.slice(API.length);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    this.sent.push({ method: init.method, route, ...(body === undefined ? {} : { body }) });
    const [status, reply] = this.answer(init.method, route, body);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify(reply)) };
  }

  private tags(given: any[]): Tag[] {
    return given.map((tag) => ({ ...tag, id: tag.id ?? this.id() }));
  }

  private answer(method: string, route: string, body: any): [number, unknown] {
    if (method === 'GET' && route === '/applications/@me') {
      return [200, { id: '1', bot: { id: BOT_ID } }];
    }
    if (method === 'GET' && route === `/guilds/${SERVER}/channels`) {
      return [200, [...this.channels.values()]];
    }
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      const refused = this.refuseCreation(body);
      return refused ?? [201, this.add({ ...body, ...(body.available_tags === undefined ? {} : { available_tags: this.tags(body.available_tags) }) })];
    }
    const channel = this.channels.get(/^\/channels\/([0-9]+)$/.exec(route)?.[1] ?? '');
    if (channel === undefined) {
      return [404, { message: 'Unknown Channel', code: 10003 }];
    }
    if (method === 'PATCH') {
      Object.assign(channel, body, body.available_tags === undefined ? {} : { available_tags: this.tags(body.available_tags) });
    }
    return [200, channel];
  }
}

function storage(): { get(key: string): unknown; update(key: string, value: unknown): Promise<void> } {
  const map = new Map<string, unknown>();
  return {
    get: (key) => map.get(key),
    update: (key, value) => {
      map.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve();
    },
  };
}

/** The project's category, private as the setup makes it, with an overwrite of a person's own beside. */
const OVERWRITES = [
  { id: SERVER, type: 0, allow: '0', deny: VIEW.toString() },
  { id: BOT_ID, type: 1, allow: VIEW.toString(), deny: '0' },
  { id: '44', type: 0, allow: VIEW.toString(), deny: '0' },
];
const CLOSED = [
  { id: SERVER, type: 0, allow: '0', deny: (VIEW | SEND).toString() },
  { id: BOT_ID, type: 1, allow: (VIEW | SEND).toString(), deny: '0' },
  { id: '44', type: 0, allow: VIEW.toString(), deny: '0' },
];

function categoryIn(discord: FakeDiscord, overwrites: any[] = OVERWRITES): ChannelModel {
  return discord.add({ name: 'gurita', type: 4, permission_overwrites: overwrites });
}

async function take(discord: FakeDiscord, category: ChannelModel, held: StandingIds = {}): Promise<Required<StandingIds>> {
  const taken = await takeStandingChannels({ rest: discord.rest, serverId: SERVER, categoryId: category.id, botId: BOT_ID, held });
  assert.ok(taken.ok, taken.ok ? '' : taken.text);
  return taken.value;
}

/** The channels created, by name, type, and overwrites. */
function created(discord: FakeDiscord): [string, number, unknown][] {
  return discord.writes().filter((each) => each.method === 'POST').map((each) => [each.body.name, each.body.type, each.body.permission_overwrites]);
}

test('where none stands the three forums and the inbox are created in the category, all but the finished missions closed to messages, and their ids and the tags are answered', async () => {
  const discord = new FakeDiscord();
  const category = categoryIn(discord);
  const ids = await take(discord, category);
  const base = { parent_id: category.id };
  assert.deepStrictEqual(discord.writes(), [
    {
      method: 'POST',
      route: `/guilds/${SERVER}/channels`,
      body: {
        ...base,
        name: 'active-missions',
        type: 15,
        permission_overwrites: CLOSED,
        default_forum_layout: 1,
        default_auto_archive_duration: 10080,
        available_tags: TAG_NAMES.map((name) => ({ name, moderated: false })),
      },
    },
    { method: 'POST', route: `/guilds/${SERVER}/channels`, body: { ...base, name: 'needs-you', type: 0, permission_overwrites: CLOSED } },
    { method: 'POST', route: `/guilds/${SERVER}/channels`, body: { ...base, name: 'finished-missions', type: 15, permission_overwrites: OVERWRITES } },
    {
      method: 'POST',
      route: `/guilds/${SERVER}/channels`,
      body: {
        ...base,
        name: 'development-ideas',
        type: 15,
        permission_overwrites: CLOSED,
        default_forum_layout: 1,
        default_auto_archive_duration: 10080,
        available_tags: IDEA_TAG_NAMES.map((name) => ({ name, moderated: false })),
      },
    },
  ]);
  assert.ok([...TAG_NAMES, ...IDEA_TAG_NAMES].every((name) => name.length <= 20), "each tag's name is within Discord's 20 characters");
  const [active] = discord.named('active-missions');
  const [ideas] = discord.named('development-ideas');
  assert.deepStrictEqual(ids, {
    activeMissionsChannelId: active.id,
    needsYouChannelId: discord.named('needs-you')[0].id,
    finishedMissionsChannelId: discord.named('finished-missions')[0].id,
    developmentIdeasChannelId: ideas.id,
    stateTags: Object.fromEntries(['waiting', 'running', 'stopped', 'idle', 'absent'].map((state, index) => [state, active.available_tags![index].id])),
    ideaTags: Object.fromEntries(['open-questions', 'no-open-question', 'handed-over'].map((state, index) => [state, ideas.available_tags![index].id])),
  });
  const state = storage();
  await rememberIds(state, ids);
  assert.deepStrictEqual(storedBridgeState(state), { actingUsers: [], ...ids }, 'the store remembers what was answered');
});

test("Send Messages is added where the category has no overwrite for everyone or the bot, and turned where it has the opposite", async () => {
  const bare = new FakeDiscord();
  await take(bare, categoryIn(bare, []));
  const added = [
    { id: SERVER, type: 0, allow: '0', deny: SEND.toString() },
    { id: BOT_ID, type: 1, allow: SEND.toString(), deny: '0' },
  ];
  assert.deepStrictEqual(created(bare), [['active-missions', 15, added], ['needs-you', 0, added], ['finished-missions', 15, []], ['development-ideas', 15, added]]);

  const opposite = new FakeDiscord();
  await take(opposite, categoryIn(opposite, [{ id: SERVER, type: 0, allow: SEND.toString(), deny: '0' }, { id: BOT_ID, type: 1, allow: '0', deny: SEND.toString() }]));
  assert.deepStrictEqual(created(opposite)[0], ['active-missions', 15, added]);
});

test("where Discord refuses the added overwrite the channel is created under the category's overwrites alone, and the refusal shows as no fault", async () => {
  for (const status of [400, 403]) {
    const discord = new FakeDiscord();
    const category = categoryIn(discord);
    discord.refuseCreation = (body) => (JSON.stringify(body.permission_overwrites) === JSON.stringify(CLOSED) ? [status, { message: 'Missing Permissions', code: 50013 }] : undefined);
    const ids = await take(discord, category);
    assert.deepStrictEqual(created(discord), [
      ['active-missions', 15, CLOSED],
      ['active-missions', 15, OVERWRITES],
      ['needs-you', 0, CLOSED],
      ['needs-you', 0, OVERWRITES],
      ['finished-missions', 15, OVERWRITES],
      ['development-ideas', 15, CLOSED],
      ['development-ideas', 15, OVERWRITES],
    ]);
    const [ideas] = discord.named('development-ideas');
    assert.strictEqual(ids.developmentIdeasChannelId, ideas.id);
    assert.deepStrictEqual(ideas.available_tags!.map((tag) => tag.name), IDEA_TAG_NAMES, 'the open forum of the ideas has its tags');
    const [active] = discord.named('active-missions');
    assert.strictEqual(ids.activeMissionsChannelId, active.id);
    assert.strictEqual(active.available_tags!.length, 5, 'the open forum has its tags');
    assert.deepStrictEqual(discord.watch.drain().refused, []);
  }
});

test('a channel refused under both overwrites, or failed by no refusal of the request, is answered with its line, the open request seen by the watch', async () => {
  const refused = new FakeDiscord();
  const category = categoryIn(refused);
  refused.refuseCreation = () => [403, { message: 'Missing Permissions', code: 50013 }];
  const input = { serverId: SERVER, categoryId: category.id, botId: BOT_ID, held: {} };
  assert.deepStrictEqual(await takeStandingChannels({ ...input, rest: refused.rest }), {
    ok: false,
    text: 'Discord refused to create the active-missions channel: 403 Missing Permissions (50013).',
  });
  assert.strictEqual(refused.writes().length, 2);
  assert.strictEqual(refused.watch.drain().refused.length, 1);

  const failed = new FakeDiscord();
  const other = categoryIn(failed);
  failed.refuseCreation = () => [502, {}];
  assert.deepStrictEqual(await takeStandingChannels({ ...input, categoryId: other.id, rest: failed.rest }), { ok: false, text: 'Discord refused to create the active-missions channel: 502.' });
  assert.strictEqual(failed.writes().length, 1, 'a request that may have made the channel is not sent again');
});

test('standing channels are taken by their ids wherever they are, and by name and kind in the category where none is held, nothing written', async () => {
  const discord = new FakeDiscord();
  const category = categoryIn(discord);
  const ids = await take(discord, category);
  discord.sent.length = 0;
  assert.deepStrictEqual(await take(discord, category), ids, 'found by name');
  assert.deepStrictEqual(discord.writes(), [], 'what stands keeps what it has');

  const active = discord.channels.get(ids.activeMissionsChannelId)!;
  Object.assign(active, { name: 'missions', parent_id: null, permission_overwrites: [] });
  active.available_tags![3].name = 'resting';
  const ideas = discord.channels.get(ids.developmentIdeasChannelId)!;
  Object.assign(ideas, { name: 'ideas', parent_id: null, permission_overwrites: [] });
  ideas.available_tags![2].name = 'promoted';
  discord.sent.length = 0;
  assert.deepStrictEqual(await take(discord, category, ids), ids, 'a renamed and moved channel, and a renamed tag, stand by their ids');
  assert.ok(discord.sent.every((each) => each.method === 'GET' && each.route.startsWith('/channels/')));
});

test('a channel of another kind is taken neither by its name nor by a held id, and one held and gone is created again', async () => {
  const discord = new FakeDiscord();
  const category = categoryIn(discord);
  const text = discord.add({ name: 'finished-missions', type: 0, parent_id: category.id });
  discord.add({ name: 'active-missions', type: 0, parent_id: category.id });
  discord.add({ name: 'needs-you', type: 15, parent_id: category.id });
  discord.add({ name: 'development-ideas', type: 0, parent_id: category.id });
  discord.add({ name: 'needs-you', type: 0, parent_id: null });
  const ids = await take(discord, category, { finishedMissionsChannelId: text.id });
  assert.deepStrictEqual(created(discord).map(([name, type]) => [name, type]), [['active-missions', 15], ['needs-you', 0], ['finished-missions', 15], ['development-ideas', 15]]);
  assert.notStrictEqual(ids.finishedMissionsChannelId, text.id);

  discord.channels.delete(ids.needsYouChannelId);
  discord.sent.length = 0;
  const again = await take(discord, category, ids);
  assert.deepStrictEqual(created(discord).map(([name]) => name), ['needs-you']);
  assert.deepStrictEqual(again, { ...ids, needsYouChannelId: again.needsYouChannelId });
  assert.notStrictEqual(again.needsYouChannelId, ids.needsYouChannelId);
});

test('a state tag a standing forum lacks is added beside those it has', async () => {
  const discord = new FakeDiscord();
  const category = categoryIn(discord);
  const own = { id: '71', name: 'urgent', moderated: true };
  const idle = { id: '72', name: 'idle', moderated: false };
  const forum = discord.add({ name: 'active-missions', type: 15, parent_id: category.id, available_tags: [own, idle] });
  const ids = await take(discord, category);
  assert.deepStrictEqual(discord.writes()[0], {
    method: 'PATCH',
    route: `/channels/${forum.id}`,
    body: { available_tags: [own, idle, ...['waiting on you', 'running', 'stopped', 'not checked out'].map((name) => ({ name, moderated: false }))] },
  });
  assert.strictEqual(ids.stateTags.idle, '72');
  assert.deepStrictEqual(Object.keys(ids.stateTags).sort(), ['absent', 'idle', 'running', 'stopped', 'waiting']);
});

test("an idea's state tag the standing forum of the ideas lacks is added beside those it has, and one Discord refuses to add is answered with its line", async () => {
  const discord = new FakeDiscord();
  const category = categoryIn(discord);
  const own = { id: '71', name: 'urgent', moderated: true };
  const handed = { id: '72', name: 'handed over', moderated: false };
  const forum = discord.add({ name: 'development-ideas', type: 15, parent_id: category.id, available_tags: [own, handed] });
  const ids = await take(discord, category);
  assert.deepStrictEqual(discord.writes().filter((each) => each.method === 'PATCH'), [
    {
      method: 'PATCH',
      route: `/channels/${forum.id}`,
      body: { available_tags: [own, handed, ...['open questions', 'no open question'].map((name) => ({ name, moderated: false }))] },
    },
  ]);
  assert.strictEqual(ids.developmentIdeasChannelId, forum.id);
  assert.deepStrictEqual(ids.ideaTags, { 'open-questions': forum.available_tags![2].id, 'no-open-question': forum.available_tags![3].id, 'handed-over': '72' });

  forum.available_tags = [];
  const refusing = new DiscordRest({
    token: TOKEN,
    request: (_url, init) =>
      Promise.resolve(
        init.method === 'PATCH'
          ? { status: 403, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ message: 'Missing Permissions', code: 50013 })) }
          : { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify([...discord.channels.values()])) },
      ),
  });
  assert.deepStrictEqual(await takeStandingChannels({ rest: refusing, serverId: SERVER, categoryId: category.id, botId: BOT_ID, held: {} }), {
    ok: false,
    text: 'Discord refused to add the state tags the development-ideas channel lacks: 403 Missing Permissions (50013).',
  });
});

test('a standing channel gone between setups is created again as the setup creates it, its ids remembered, and nothing where the category is gone too', async () => {
  const discord = new FakeDiscord();
  const category = categoryIn(discord);
  const state = storage();
  assert.deepStrictEqual(await remakeStanding(discord.rest, state, 'needs-you'), { ok: false }, 'nothing is remembered yet');
  await setServerId(state, SERVER);
  const ids = await take(discord, category);
  await rememberIds(state, { categoryId: category.id, ...ids });
  for (const [name, field, overwrites] of [
    ['active-missions', 'activeMissionsChannelId', CLOSED],
    ['needs-you', 'needsYouChannelId', CLOSED],
    ['finished-missions', 'finishedMissionsChannelId', OVERWRITES],
    ['development-ideas', 'developmentIdeasChannelId', CLOSED],
  ] as const) {
    discord.channels.delete(ids[field]);
    discord.sent.length = 0;
    const remade = await remakeStanding(discord.rest, state, name);
    assert.ok(remade.ok);
    assert.deepStrictEqual(created(discord).map((each) => [each[0], each[2]]), [[name, overwrites]]);
    assert.strictEqual(storedBridgeState(state)[field], remade.id);
    assert.notStrictEqual(remade.id, ids[field]);
  }
  const tags = discord.named('active-missions')[0].available_tags!.map((tag) => tag.id);
  assert.deepStrictEqual(Object.values(storedBridgeState(state).stateTags!), tags, "the new forum's tags replace the gone one's");
  const ideaTags = discord.named('development-ideas')[0].available_tags!.map((tag) => tag.id);
  assert.deepStrictEqual(Object.values(storedBridgeState(state).ideaTags!), ideaTags, "and so do those of the ideas' forum");

  discord.refuseCreation = (body) => (JSON.stringify(body.permission_overwrites) === JSON.stringify(CLOSED) ? [403, { message: 'Missing Permissions', code: 50013 }] : undefined);
  discord.watch.drain();
  assert.ok((await remakeStanding(discord.rest, state, 'needs-you')).ok);
  assert.deepStrictEqual(discord.watch.drain().refused, [], 'the refused overwrite is no fault of a repair');

  discord.channels.delete(category.id);
  discord.sent.length = 0;
  assert.strictEqual((await remakeStanding(discord.rest, state, 'active-missions')).ok, false);
  assert.deepStrictEqual(discord.writes(), [], 'neither the category nor a channel in it is made');
  assert.ok(discord.watch.drain().refused.every((refusal) => refusal.repair), 'a repair is marked as one');
});
