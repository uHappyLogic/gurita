import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { MissionChannelKeeper } from '../discordChannels';
import { statusButtons, statusComponents } from '../discordActions';
import {
  EMPTY_GOAL,
  GOAL_HEADING,
  MESSAGE_LIMIT,
  NOT_IN_TREE,
  type DrawnMessages,
  type MissionFace,
  escapeMarkdown,
  goalParts,
  goneStatusText,
  keepMissionMessages,
  statusText,
} from '../discordMessages';
import { BRIDGE_KEY, disconnect, forgetMissionChannel, rememberIds, rememberMissionMessages, storedBridgeState } from '../discordStore';
import type { LiveMission } from '../live';
import type { MissionDocuments } from '../documents';
import { missionRow } from '../missionRows';

// The goal and status messages pinned in each mission's channel, against a scripted Discord: a fake
// request function holds one server's channels, each channel's messages in the order posted, and
// its pins, answers the keeping's requests from them, and records every request with its body, so a
// test pins what was posted, edited, pinned, and removed, and in which order. A test deletes or
// unpins a message as someone would in Discord, and scripts a refusal for any one request. No
// network connection is opened.

const TOKEN = 'bot-token';
const SERVER = '2200000000000000002';
const CATEGORY = '4400000000000000004';
const API = 'https://discord.com/api/v10';

interface Sent {
  method: string;
  route: string;
  body?: any;
}

interface Message {
  id: string;
  content: string;
  components?: unknown[];
}

/** A small model of Discord holding channels, their messages, and their pins. */
class FakeDiscord {
  readonly sent: Sent[] = [];
  /** Each channel's messages, in the order posted, by the channel's id. */
  readonly messages = new Map<string, Message[]>();
  /** Each channel's pinned message ids, by the channel's id. */
  readonly pins = new Map<string, Set<string>>();
  readonly refusals = new Map<string, { status: number; body: unknown; once?: boolean }>();
  private next = 9000000000000000000n;

  writes(): Sent[] {
    return this.sent.filter((each) => each.method !== 'GET');
  }

  /** The requests sent, as `METHOD /route`. */
  routes(): string[] {
    return this.sent.map(({ method, route }) => `${method} ${route}`);
  }

  /** The content of each message standing in the channel, in timeline order. */
  timeline(channel: string): string[] {
    return (this.messages.get(channel) ?? []).map((each) => each.content);
  }

  /** The content of each pinned message standing in the channel, in timeline order. */
  pinned(channel: string): string[] {
    const pins = this.pins.get(channel) ?? new Set();
    return (this.messages.get(channel) ?? []).filter((each) => pins.has(each.id)).map((each) => each.content);
  }

  /** Deletes a message as someone would in Discord, its pin with it. */
  deleteMessage(channel: string, id: string): void {
    this.messages.set(channel, (this.messages.get(channel) ?? []).filter((each) => each.id !== id));
    this.pins.get(channel)?.delete(id);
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
    const unknownMessage: [number, unknown] = [404, { message: 'Unknown Message', code: 10008 }];
    if (method === 'GET' && route === `/channels/${CATEGORY}`) {
      return [200, { id: CATEGORY, type: 4, guild_id: SERVER, permission_overwrites: [] }];
    }
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      const id = (this.next++).toString();
      this.messages.set(id, []);
      return [201, { id, guild_id: SERVER, ...body }];
    }
    let match = /^\/channels\/(\d+)\/messages$/.exec(route);
    if (match && method === 'POST') {
      const channel = this.messages.get(match[1]);
      if (channel === undefined) {
        return [404, { message: 'Unknown Channel', code: 10003 }];
      }
      assert.ok([...body.content].length <= MESSAGE_LIMIT, 'no message passes 2,000 characters');
      assert.deepStrictEqual(body.allowed_mentions, { parse: [] }, 'no post allows a mention');
      const message: Message = { id: (this.next++).toString(), content: body.content, ...(body.components ? { components: body.components } : {}) };
      channel.push(message);
      return [200, message];
    }
    match = /^\/channels\/(\d+)\/messages\/(\d+)$/.exec(route);
    if (match) {
      const channel = this.messages.get(match[1]) ?? [];
      const message = channel.find((each) => each.id === match![2]);
      if (message === undefined) {
        return unknownMessage;
      }
      if (method === 'PATCH') {
        assert.ok([...body.content].length <= MESSAGE_LIMIT, 'no edit passes 2,000 characters');
        assert.deepStrictEqual(body.allowed_mentions, { parse: [] }, 'no edit allows a mention');
        message.content = body.content;
        if (body.components !== undefined) {
          message.components = body.components;
        }
        return [200, message];
      }
      if (method === 'DELETE') {
        this.deleteMessage(match[1], message.id);
        return [204, undefined];
      }
    }
    match = /^\/channels\/(\d+)\/messages\/pins\/(\d+)$/.exec(route);
    if (match && method === 'PUT') {
      if (!(this.messages.get(match[1]) ?? []).some((each) => each.id === match![2])) {
        return unknownMessage;
      }
      const pins = this.pins.get(match[1]) ?? new Set<string>();
      pins.add(match[2]);
      this.pins.set(match[1], pins);
      return [204, undefined];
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

async function connectedStorage(): Promise<ReturnType<typeof storage>> {
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, categoryName: 'Gurita', actingUsers: [] });
  await rememberIds(workspaceState, { categoryId: CATEGORY });
  return workspaceState;
}

const BRIDGE: LiveMission = { path: 'gurita-vscode/mission_discord-bridge/', state: 'started', title: 'Discord bridge' };
const GOAL = 'Build the Discord bridge drafted in `ideas/discord.md` into Gurita for VS Code.';

/** The documents of a mission with `questions` open questions and `tasks` remaining tasks, every part read. */
function documents(goal: string, questions: number, tasks: number): MissionDocuments {
  return {
    introduction: { state: 'read', title: BRIDGE.title, goal },
    questions: { state: 'read', questions: Array.from({ length: questions }, () => ({}) as never) },
    tasks: { state: 'read', remaining: Array.from({ length: tasks }, () => ({}) as never) },
    facts: { questionsEmpty: questions === 0, tasksRemain: tasks > 0 },
  } as MissionDocuments;
}

/** The face the extension draws for the bridge mission: its goal and its row's hover text as the status message. */
function face(goal: string, tasks: number, running = false): MissionFace {
  const row = missionRow(BRIDGE, documents(goal, 0, tasks), { step: 'execute' } as never, { running });
  return { path: BRIDGE.path, goal, status: statusText(row.tooltip) };
}

/** A keeper's keeping of the bridge mission, as a re-read or a setup makes it. */
function keepWith(keeper: MissionChannelKeeper, discord: FakeDiscord, workspaceState: ReturnType<typeof storage>, faces: MissionFace[], atSetup = false) {
  return keeper.keep(
    {
      rest: new DiscordRest({ token: TOKEN, request: discord.request }),
      workspaceState,
      live: faces.map((each) => (each.path === BRIDGE.path ? BRIDGE : { path: each.path, state: 'started' as const, title: each.path })),
      faces,
    },
    atSetup,
  );
}

function channelOf(workspaceState: ReturnType<typeof storage>, mission = BRIDGE.path): string {
  return storedBridgeState(workspaceState).missionChannels[mission];
}

test('a new channel gets the goal posted as a message of its own and then the status message, both pinned, the status message spelling out the row\'s hover text', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const told = await keepWith(new MissionChannelKeeper(), discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(told, []);
  const channel = channelOf(workspaceState);

  const [goalId, statusId] = (discord.messages.get(channel) ?? []).map((each) => each.id);
  assert.deepStrictEqual(discord.routes(), [
    `GET /channels/${CATEGORY}`,
    `POST /guilds/${SERVER}/channels`,
    `POST /channels/${channel}/messages`,
    `PUT /channels/${channel}/messages/pins/${goalId}`,
    `POST /channels/${channel}/messages`,
    `PUT /channels/${channel}/messages/pins/${statusId}`,
  ]);
  const status = [
    '**Discord bridge**',
    'gurita-vscode/mission\\_discord-bridge/',
    'Holds gurita-vscode/',
    'Next step: Execute tasks',
    'Open questions: 0',
    'Remaining tasks: 3',
    'Run: not going',
  ].join('\n');
  assert.deepStrictEqual(discord.timeline(channel), [`${GOAL_HEADING}\n\n${GOAL}`, status], 'the goal first, the status message just after it');
  assert.deepStrictEqual(discord.pinned(channel), discord.timeline(channel), 'both are pinned');
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionMessages, { [BRIDGE.path]: { goal: [goalId], status: statusId } });
});

test('the status message is edited in place on a re-read that changes what it draws, and a re-read changing nothing sends nothing', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  const channel = channelOf(workspaceState);
  const statusId = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].status;
  discord.sent.length = 0;

  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(discord.writes(), [], 'nothing changed, nothing is sent');

  await keepWith(keeper, discord, workspaceState, [face(GOAL, 2, true)]);
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${channel}/messages/${statusId}`], 'only the status message is edited, the goal unchanged');
  assert.match(discord.timeline(channel)[1], /Remaining tasks: 2\nRun: going$/);
  assert.strictEqual(discord.timeline(channel).length, 2, 'no message is posted');
});

test("the status message carries its buttons as components, edited in place when only its buttons change, and a re-read drawing the same buttons sends nothing", async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  const withButtons = (pause?: boolean): MissionFace => ({
    ...face(GOAL, 3),
    components: statusComponents(statusButtons(BRIDGE.path, { recipes: [{ name: 'Complete tasks', variant: 'default', variants: 1, primary: true }], missionActions: [], ...(pause === undefined ? {} : { pause }) })),
  });
  await keepWith(keeper, discord, workspaceState, [withButtons()]);
  const channel = channelOf(workspaceState);
  const statusId = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].status;
  const status = () => (discord.messages.get(channel) ?? []).find((each) => each.id === statusId);
  const labels = () => ((status()?.components ?? []) as { components: { label: string }[] }[]).map((row) => row.components.map((each) => each.label));
  assert.deepStrictEqual(labels(), [['Complete tasks'], ['Auto-assign']], 'posted with its buttons');
  discord.sent.length = 0;

  await keepWith(keeper, discord, workspaceState, [withButtons()]);
  assert.deepStrictEqual(discord.writes(), [], 'the same buttons, nothing sent');

  await keepWith(keeper, discord, workspaceState, [withButtons(true)]);
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${channel}/messages/${statusId}`], 'a task run going: the status message alone is edited');
  assert.deepStrictEqual(labels(), [['Complete tasks'], ['Pause execution', 'Auto-assign']]);
  discord.sent.length = 0;
  await keepWith(keeper, discord, workspaceState, [withButtons(false)]);
  assert.deepStrictEqual(labels(), [['Complete tasks'], ['Cancel pause', 'Auto-assign']], 'a pause pending');
  assert.strictEqual(discord.timeline(channel).length, 2, 'no message is posted');
});

test('a changed goal is edited in place, its message keeping its id and its pin', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  const channel = channelOf(workspaceState);
  const kept = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path];
  discord.sent.length = 0;

  const changed = `${GOAL} Its first shape only.`;
  await keepWith(keeper, discord, workspaceState, [face(changed, 3)]);
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${channel}/messages/${kept?.goal[0]}`]);
  assert.deepStrictEqual(discord.timeline(channel)[0], `${GOAL_HEADING}\n\n${changed}`);
  assert.deepStrictEqual(discord.pinned(channel).length, 2);
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path], kept, 'the ids stay');
});

test('a goal past one message is continued in the next, each part pinned and within 2,000 characters, and a goal growing or shrinking posts or removes a part', async () => {
  const paragraph = 'A sentence of the goal that runs on for a while. '.repeat(30).trim();
  const long = [paragraph, paragraph, paragraph].join('\n\n');
  const parts = goalParts(long);
  assert.strictEqual(parts.length, 3);
  assert.ok(parts.every((part) => [...part].length <= MESSAGE_LIMIT));
  assert.ok(parts[0].startsWith(`${GOAL_HEADING}\n\n`));
  assert.strictEqual(parts.join(' ').replace(/\s+/g, ' '), `${GOAL_HEADING} ${long}`.replace(/\s+/g, ' '), 'nothing of the goal is lost');

  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  await keepWith(keeper, discord, workspaceState, [face(long, 3)]);
  const channel = channelOf(workspaceState);
  assert.deepStrictEqual(discord.timeline(channel).slice(0, 3), parts, 'the parts come first, in order');
  assert.match(discord.timeline(channel)[3], /^\*\*Discord bridge\*\*/, 'the status message follows them');
  assert.strictEqual(discord.pinned(channel).length, 4, 'every part and the status message are pinned');
  const kept = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path];
  assert.strictEqual(kept?.goal.length, 3);

  discord.sent.length = 0;
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(discord.routes(), [
    `PATCH /channels/${channel}/messages/${kept?.goal[0]}`,
    `DELETE /channels/${channel}/messages/${kept?.goal[1]}`,
    `DELETE /channels/${channel}/messages/${kept?.goal[2]}`,
  ]);
  assert.deepStrictEqual(discord.timeline(channel)[0], `${GOAL_HEADING}\n\n${GOAL}`);
  assert.strictEqual(discord.timeline(channel).length, 2);
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].goal, [kept?.goal[0]]);

  discord.sent.length = 0;
  const grownGoal = `${GOAL}\n\n${paragraph}\n\n${paragraph}`;
  await keepWith(keeper, discord, workspaceState, [face(grownGoal, 3)]);
  const grown = goalParts(grownGoal);
  assert.strictEqual(grown.length, 2);
  const added = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].goal[1];
  assert.deepStrictEqual(discord.routes(), [
    `PATCH /channels/${channel}/messages/${kept?.goal[0]}`,
    `POST /channels/${channel}/messages`,
    `PUT /channels/${channel}/messages/pins/${added}`,
  ]);
  assert.strictEqual(discord.pinned(channel).length, 3, 'the part the goal grew by is pinned');
});

test('a goal holding no break within the limit is cut hard, and an empty goal says so', () => {
  const unbroken = 'x'.repeat(4500);
  const parts = goalParts(unbroken);
  assert.deepStrictEqual(parts.map((part) => [...part].length), [MESSAGE_LIMIT, MESSAGE_LIMIT, 4500 + GOAL_HEADING.length + 2 - 2 * MESSAGE_LIMIT]);
  assert.deepStrictEqual(goalParts('  \n'), [`${GOAL_HEADING}\n\n${EMPTY_GOAL}`]);
});

test('a status message deleted in Discord is posted and pinned anew by the next re-read, its new id kept and nothing told, and a repeated Set up Discord pins an unpinned goal again', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  const channel = channelOf(workspaceState);
  const kept = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path];
  discord.deleteMessage(channel, kept?.status as string);
  discord.pins.get(channel)?.delete(kept?.goal[0] as string);
  discord.sent.length = 0;

  assert.deepStrictEqual(await keepWith(keeper, discord, workspaceState, [face(GOAL, 2)]), [], 'a re-read tells nothing');
  const restored = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path];
  assert.notStrictEqual(restored?.status, kept?.status, 'a new id is kept');
  assert.deepStrictEqual(restored?.goal, kept?.goal);
  assert.deepStrictEqual(discord.routes(), [
    `PATCH /channels/${channel}/messages/${kept?.status}`,
    `POST /channels/${channel}/messages`,
    `PUT /channels/${channel}/messages/pins/${restored?.status}`,
  ]);
  assert.match(discord.timeline(channel)[1], /Remaining tasks: 2/, 'the status message is drawn again from the read');
  assert.ok(discord.pinned(channel).includes(discord.timeline(channel)[1]), 'and pinned');

  discord.sent.length = 0;
  assert.deepStrictEqual(await keepWith(keeper, discord, workspaceState, [face(GOAL, 2)]), []);
  assert.deepStrictEqual(discord.routes(), [], 'the restored message is not posted twice');

  assert.deepStrictEqual(await keepWith(keeper, discord, workspaceState, [face(GOAL, 2)], true), []);
  assert.deepStrictEqual(discord.pinned(channel), discord.timeline(channel), 'a setup pins the unpinned goal again');
  discord.sent.length = 0;
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 2)], true);
  assert.ok(!discord.routes().some((route) => route.startsWith('POST')), 'a setup finding both messages standing posts nothing');
});

test("a mission's channel deleted in Discord is made again by the next re-read, with the category's overwrites, its goal and status message posted and pinned anew and their ids kept, nothing told", async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  const gone = channelOf(workspaceState);
  discord.messages.delete(gone);
  discord.pins.delete(gone);
  discord.sent.length = 0;

  assert.deepStrictEqual(await keepWith(keeper, discord, workspaceState, [face(GOAL, 2)]), [], 'nothing is told');
  const remade = channelOf(workspaceState);
  assert.notStrictEqual(remade, gone, 'a new channel is kept');
  const creation = discord.sent.find((each) => each.method === 'POST' && each.route === `/guilds/${SERVER}/channels`);
  assert.deepStrictEqual(
    [creation?.body.name, creation?.body.parent_id, creation?.body.permission_overwrites],
    ['discord-bridge', CATEGORY, []],
    "made in the category under the mission's name with the category's overwrites as read",
  );
  assert.ok(
    discord.routes().indexOf(`GET /channels/${CATEGORY}`) < discord.routes().indexOf(`POST /guilds/${SERVER}/channels`),
    'the overwrites are read afresh just before',
  );
  assert.strictEqual(discord.timeline(remade).length, 2);
  assert.match(discord.timeline(remade)[0], /^\*\*Goal\*\*/);
  assert.match(discord.timeline(remade)[1], /Remaining tasks: 2/, 'the status message drawn from the read');
  assert.deepStrictEqual(discord.pinned(remade), discord.timeline(remade), 'both pinned');
  const kept = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path];
  assert.deepStrictEqual([kept?.goal, kept?.status], [[discord.messages.get(remade)?.[0].id], discord.messages.get(remade)?.[1].id]);

  discord.sent.length = 0;
  assert.deepStrictEqual(await keepWith(keeper, discord, workspaceState, [face(GOAL, 2)]), []);
  assert.deepStrictEqual(discord.writes(), [], 'a later re-read makes nothing more');
});

test('a mission gone from the live read has its status message say it is not in the checked-out tree with no button, its goal left, and redrawn when it returns', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  const channel = channelOf(workspaceState);
  const kept = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path];
  const shown = discord.timeline(channel)[1];
  discord.sent.length = 0;

  await keepWith(keeper, discord, workspaceState, []);
  assert.deepStrictEqual(discord.writes(), [
    {
      method: 'PATCH',
      route: `/channels/${channel}/messages/${kept?.status}`,
      body: { content: goneStatusText(BRIDGE.path), allowed_mentions: { parse: [] }, components: [] },
    },
  ]);
  assert.deepStrictEqual(discord.timeline(channel), [`${GOAL_HEADING}\n\n${GOAL}`, `**gurita-vscode/mission\\_discord-bridge/**\n${NOT_IN_TREE}`]);
  assert.deepStrictEqual((discord.messages.get(channel) ?? [])[1].components, [], 'it carries no button');
  assert.strictEqual(channelOf(workspaceState), channel, 'the channel is kept');

  discord.sent.length = 0;
  await keepWith(keeper, discord, workspaceState, []);
  assert.deepStrictEqual(discord.writes(), [], 'a re-read leaving it gone sends nothing');

  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${channel}/messages/${kept?.status}`], 'returning, its status message is drawn again in place');
  assert.deepStrictEqual(discord.timeline(channel)[1], shown);
  assert.deepStrictEqual(discord.pinned(channel).length, 2);
});

test('a goal not read is left as posted, none posted until it reads, and a refused post keeps no id so the next re-read posts it', async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  const unread: MissionFace = { path: BRIDGE.path, status: face(GOAL, 3).status };
  await keepWith(keeper, discord, workspaceState, [unread]);
  const channel = channelOf(workspaceState);
  assert.strictEqual(discord.timeline(channel).length, 1, 'only the status message is posted');
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].goal, []);

  discord.refusals.set(`POST /channels/${channel}/messages`, { status: 403, body: { message: 'Missing Permissions', code: 50013 }, once: true });
  const told = await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(told, [
    { mission: BRIDGE.path, text: `Discord refused to post the goal of the mission ${BRIDGE.path}: 403 Missing Permissions (50013).` },
  ]);
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].goal, []);
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.strictEqual(storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].goal.length, 1, 'posted once Discord takes it');
  assert.strictEqual(discord.pinned(channel).length, 2);
});

test('a keeping with no channel kept for a mission posts no message, and a project not connected sends nothing', async () => {
  const discord = new FakeDiscord();
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, actingUsers: [] });
  const drawn = new Map<string, DrawnMessages>();
  const refused = await keepMissionMessages({
    rest: new DiscordRest({ token: TOKEN, request: discord.request }),
    workspaceState,
    live: [face(GOAL, 3)],
    drawn,
    atSetup: false,
  });
  assert.deepStrictEqual(refused, []);
  assert.deepStrictEqual(discord.sent, []);
});

test('the store keeps the message ids by mission path, forgets them with the channel, and a disconnect clears them', async () => {
  const workspaceState = await connectedStorage();
  await rememberIds(workspaceState, { missionChannels: { [BRIDGE.path]: '5500000000000000005', 'mission_other/': '5600000000000000006' } });
  await rememberMissionMessages(workspaceState, BRIDGE.path, { goal: ['7100000000000000001', '7100000000000000002'], status: '7100000000000000003' });
  await rememberMissionMessages(workspaceState, 'mission_other/', { goal: [], status: '7200000000000000003' });
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionMessages, {
    [BRIDGE.path]: { goal: ['7100000000000000001', '7100000000000000002'], status: '7100000000000000003' },
    'mission_other/': { goal: [], status: '7200000000000000003' },
  });
  assert.throws(() => rememberMissionMessages(workspaceState, BRIDGE.path, { goal: ['first'] }));

  await forgetMissionChannel(workspaceState, BRIDGE.path);
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionMessages, { 'mission_other/': { goal: [], status: '7200000000000000003' } });
  await disconnect(workspaceState);
  assert.strictEqual(storedBridgeState(workspaceState).missionMessages, undefined);
  assert.ok(!('missionMessages' in (workspaceState.get(BRIDGE_KEY) as object)), 'nothing is written for no message');
});

test("the status message's lines show as written in Discord's Markdown", () => {
  assert.strictEqual(escapeMarkdown('a_b*c~d`e|f>g#h[i]<@1>'), 'a\\_b\\*c\\~d\\`e\\|f\\>g\\#h\\[i\\]\\<@1\\>');
  assert.strictEqual(escapeMarkdown('- a list-like title'), '\\- a list-like title');
  assert.strictEqual(statusText('Title *bold*\nmission_x/'), '**Title \\*bold\\***\nmission\\_x/');
});

test("forgetting what the keeper drew of a mission's messages has the next keeping edit them afresh, the redraw of a message a stale button stood on", async () => {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  const channel = channelOf(workspaceState);
  const { goal: [goalId], status: statusId } = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path] ?? { goal: [] };
  discord.sent.length = 0;

  keeper.forget('other/mission_x/');
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(discord.writes(), [], "forgetting another mission's drawing redraws nothing of this one");

  keeper.forget(BRIDGE.path);
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${channel}/messages/${goalId}`, `PATCH /channels/${channel}/messages/${statusId}`], 'both messages are edited in place, nothing posted or pinned');
  discord.sent.length = 0;

  keeper.forget();
  await keepWith(keeper, discord, workspaceState, [face(GOAL, 3)]);
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${channel}/messages/${goalId}`, `PATCH /channels/${channel}/messages/${statusId}`], "forgetting every mission's drawing redraws this one too");
});
