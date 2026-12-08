import { test } from 'node:test';
import * as assert from 'node:assert';
import { BUTTON_STYLE, COMPONENT } from '../discordButtons';
import { MissionChannelKeeper } from '../discordChannels';
import {
  CAPTURE_LABEL,
  DISCORD_EPOCH,
  type FinishedRecord,
  NO_SUMMARY,
  finishedCaptureButton,
  finishedCaptureButtons,
  finishedParts,
  finishedSince,
  keepFinishedMissions,
  madeOn,
} from '../discordFinished';
import { INTERACTION_TYPE, answerInteraction, startedAnswer } from '../discordInteractions';
import { MESSAGE_LIMIT } from '../discordMessages';
import { DiscordRest, SUPPRESS_NOTIFICATIONS, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { BRIDGE_KEY, disconnect, finishedPost, readBridgeState, rememberIds, rememberMissionMessages, storedBridgeState } from '../discordStore';
import type { PageAction } from '../pane';

// A mission's finish against a scripted Discord: a fake request function holds the channels and
// their messages, answers every request from them, records each with its body, and refuses any one
// request a test scripts, so a test pins the description posted into `finished-missions`, the
// channel removed only once it stands, a long summary continued, a refused post leaving the channel
// standing, a second re-read doing nothing, and a mission finished before the connection posted
// nowhere. The finished missions' read is a function the test hands in, recording each call. No
// network connection is opened.

const TOKEN = 'bot-token';
const SERVER = '2200000000000000002';
const CATEGORY = '4400000000000000004';
const FINISHED = '5500000000000000006';
const LISTED = '3300000000000000003';
const API = 'https://discord.com/api/v10';
const MISSION = 'gurita-vscode/mission_discord-bridge/';
const OTHER = 'mission_docs/';

/** A Discord id made on the UTC day `day`, the `n`th of that moment. */
function idOn(day: string, n = 0): string {
  return ((BigInt(Date.parse(`${day}T12:00:00Z`)) - DISCORD_EPOCH) << 22n | BigInt(n)).toString();
}

const CHANNEL = idOn('2026-12-01', 1);
const OTHER_CHANNEL = idOn('2026-12-01', 2);

interface Sent {
  method: string;
  route: string;
  body?: any;
}

/** A small model of Discord holding channels and their messages, with scripted refusals. */
class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly messages = new Map<string, { id: string; content: string; components?: any[] }[]>([
    [FINISHED, []],
    [CHANNEL, []],
    [OTHER_CHANNEL, []],
  ]);
  /** Scripted refusals by `METHOD /route`, each dropped after one use when `once` is set. */
  readonly refusals = new Map<string, { status: number; body: unknown; once?: boolean }>();
  private next = 9000000000000000000n;

  routes(): string[] {
    return this.sent.map(({ method, route }) => `${method} ${route}`);
  }

  timeline(channel: string): string[] {
    return (this.messages.get(channel) ?? []).map((each) => each.content);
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
    if (route.startsWith('/interactions/')) {
      return [204, undefined];
    }
    let match = /^\/channels\/(\d+)\/messages$/.exec(route);
    if (match && method === 'POST') {
      const channel = this.messages.get(match[1]);
      if (channel === undefined) {
        return [404, { message: 'Unknown Channel', code: 10003 }];
      }
      assert.deepStrictEqual(body.allowed_mentions, { parse: [] }, 'no post allows a mention');
      const message = { id: (this.next++).toString(), content: body.content, ...(body.components ? { components: body.components } : {}) };
      channel.push(message);
      return [200, message];
    }
    match = /^\/channels\/(\d+)$/.exec(route);
    if (match && method === 'DELETE') {
      if (!this.messages.has(match[1])) {
        return [404, { message: 'Unknown Channel', code: 10003 }];
      }
      this.messages.delete(match[1]);
      return [200, { id: match[1] }];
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

/** A connected project's store, its `finished-missions` channel remembered and the mission's channel kept. */
async function connectedStorage(channels: Record<string, string> = { [MISSION]: CHANNEL }): Promise<ReturnType<typeof storage>> {
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, categoryName: 'Gurita', actingUsers: [LISTED] });
  await rememberIds(workspaceState, { categoryId: CATEGORY, finishedMissionsChannelId: FINISHED, missionChannels: channels });
  return workspaceState;
}

const RECORD: FinishedRecord = {
  path: MISSION,
  title: 'Discord bridge',
  date: '2026-12-08',
  summary: '- The bridge reports every run into Discord.\n- Clicks in Discord start the page\'s actions.',
};

/** A read of the finished missions listing `records`, recording each set of gone missions it is asked about. */
function reader(records: FinishedRecord[]): { asked: string[][]; read: (gone: readonly string[]) => Promise<FinishedRecord[]> } {
  const asked: string[][] = [];
  return {
    asked,
    read: (gone) => {
      asked.push([...gone]);
      return Promise.resolve(records.filter((each) => gone.includes(each.path)));
    },
  };
}

test('a finished mission has its description posted into finished-missions, carrying Capture principles, and then its channel removed with its ids forgotten', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  await rememberMissionMessages(workspaceState, MISSION, { goal: ['8800000000000000001'], status: '8800000000000000002' });
  const finishes = reader([RECORD]);

  const outcome = await keepFinishedMissions({ rest, workspaceState, live: [], read: finishes.read });

  assert.deepStrictEqual(outcome, { removed: [MISSION], refused: [] });
  assert.deepStrictEqual(finishes.asked, [[MISSION]], 'the finished missions are read for the mission gone from the live read');
  assert.deepStrictEqual(discord.routes(), [`POST /channels/${FINISHED}/messages`, `DELETE /channels/${CHANNEL}`], 'the description is posted before the channel is removed');
  const [post] = discord.sent;
  assert.strictEqual(
    post.body.content,
    `**Discord bridge**\ngurita-vscode/mission\\_discord-bridge/\nFinished on 2026-12-08.\n\n${RECORD.summary}`,
    'the title, the path, the day it was finished, and the summary',
  );
  assert.strictEqual(post.body.flags, SUPPRESS_NOTIFICATIONS, 'the description is posted silently');
  const button = finishedCaptureButton(MISSION);
  assert.deepStrictEqual(post.body.components, [
    { type: COMPONENT.row, components: [{ type: COMPONENT.button, style: BUTTON_STYLE.secondary, label: CAPTURE_LABEL, custom_id: button.key }] },
  ]);
  assert.deepStrictEqual(button.action, { kind: 'capturePrinciples', mission: MISSION }, 'the button starts what the finished window\'s button starts');
  const state = storedBridgeState(workspaceState);
  assert.deepStrictEqual(state.missionChannels, {}, "the mission's channel is forgotten");
  assert.strictEqual(state.missionMessages?.[MISSION], undefined, "its messages' ids with it");
  assert.deepStrictEqual(finishedPost(state, MISSION), { for: CHANNEL, channel: FINISHED, messages: [discord.messages.get(FINISHED)![0].id], complete: true });
  assert.deepStrictEqual(
    finishedCaptureButtons(state).map((each) => each.key),
    [button.key],
    'the button is among those a click resolves against while the description is kept',
  );
});

test('a summary longer than a message is continued in the next, the button on the last part alone', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  const bullets = Array.from({ length: 60 }, (_, index) => `- Bullet ${index + 1} says what the mission left behind in some words.`).join('\n');
  const record = { ...RECORD, summary: bullets };
  const parts = finishedParts(record);
  assert.ok(parts.length >= 2 && parts.every((part) => [...part].length <= MESSAGE_LIMIT), 'every part holds within one message');

  await keepFinishedMissions({ rest, workspaceState, live: [], read: reader([record]).read });

  assert.deepStrictEqual(discord.timeline(FINISHED), parts);
  assert.deepStrictEqual(discord.timeline(FINISHED).join('\n'), parts.join('\n'));
  const posted = discord.sent.filter((each) => each.method === 'POST');
  assert.deepStrictEqual(
    posted.map((each) => each.body.components !== undefined),
    parts.map((_, index) => index === parts.length - 1),
  );
  assert.deepStrictEqual(discord.routes().slice(-1), [`DELETE /channels/${CHANNEL}`]);
});

test('a refused post leaves the channel standing, told for the mission, and the next keeping continues from the refused part and then removes it', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  const record = { ...RECORD, summary: Array.from({ length: 60 }, (_, index) => `- Bullet ${index + 1} of the summary, written out.`).join('\n') };
  const parts = finishedParts(record);
  let posts = 0;
  const request = discord.request;
  const refusing = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    if (init.method === 'POST' && ++posts === 2) {
      discord.sent.push({ method: init.method, route: url.slice(API.length) });
      return { status: 403, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ message: 'Missing Permissions', code: 50013 })) };
    }
    return request(url, init);
  };

  const first = await keepFinishedMissions({ rest: new DiscordRest({ token: TOKEN, request: refusing }), workspaceState, live: [], read: reader([record]).read });

  assert.deepStrictEqual(first.removed, []);
  assert.strictEqual(first.refused.length, 1);
  assert.strictEqual(first.refused[0].mission, MISSION);
  assert.match(first.refused[0].text, /Missing Permissions/);
  assert.ok(!discord.routes().some((route) => route.startsWith('DELETE')), 'no channel is removed before its description stands');
  assert.strictEqual(storedBridgeState(workspaceState).missionChannels[MISSION], CHANNEL, 'the channel stays kept');
  assert.deepStrictEqual(discord.timeline(FINISHED), [parts[0]]);

  const second = await keepFinishedMissions({ rest, workspaceState, live: [], read: reader([record]).read });

  assert.deepStrictEqual(second, { removed: [MISSION], refused: [] });
  assert.deepStrictEqual(discord.timeline(FINISHED), parts, 'the description stands once, with no part posted twice');
  assert.ok(!discord.messages.has(CHANNEL), 'the channel is removed once it stands');
});

test('a refused removal is told and only the removal is tried again; a channel already gone counts as removed', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  discord.refusals.set(`DELETE /channels/${CHANNEL}`, { status: 403, body: { message: 'Missing Permissions', code: 50013 }, once: true });

  const first = await keepFinishedMissions({ rest, workspaceState, live: [], read: reader([RECORD]).read });
  assert.deepStrictEqual(first.removed, []);
  assert.strictEqual(first.refused.length, 1);
  assert.strictEqual(storedBridgeState(workspaceState).missionChannels[MISSION], CHANNEL);

  const before = discord.sent.length;
  const second = await keepFinishedMissions({ rest, workspaceState, live: [], read: reader([RECORD]).read });
  assert.deepStrictEqual(second, { removed: [MISSION], refused: [] });
  assert.deepStrictEqual(
    discord.sent.slice(before).map(({ method, route }) => `${method} ${route}`),
    [`DELETE /channels/${CHANNEL}`],
    'the description is not posted again',
  );
  assert.strictEqual(discord.timeline(FINISHED).length, 1);

  const gone = new FakeDiscord();
  gone.messages.delete(CHANNEL);
  const elsewhere = await connectedStorage();
  const third = await keepFinishedMissions({ rest: new DiscordRest({ token: TOKEN, request: gone.request }), workspaceState: elsewhere, live: [], read: reader([RECORD]).read });
  assert.deepStrictEqual(third, { removed: [MISSION], refused: [] }, 'a channel Discord answers is gone counts as removed');
  assert.deepStrictEqual(storedBridgeState(elsewhere).missionChannels, {});
});

test('a second re-read does nothing: the description is posted once and the channel removed once', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  const finishes = reader([RECORD]);

  await keepFinishedMissions({ rest, workspaceState, live: [], read: finishes.read });
  const before = discord.sent.length;
  const again = await keepFinishedMissions({ rest, workspaceState, live: [], read: finishes.read });

  assert.deepStrictEqual(again, { removed: [], refused: [] });
  assert.strictEqual(discord.sent.length, before, 'no request is sent');
  assert.strictEqual(finishes.asked.length, 1, 'with no kept channel gone from the live read, the finished missions are not read again');
  assert.strictEqual(discord.timeline(FINISHED).length, 1);
});

test('a mission finished before the connection is posted nowhere, and an older finish of a path used again removes no channel', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const earlier = { ...RECORD, path: OTHER, title: 'Docs', date: '2026-11-20' };

  const workspaceState = await connectedStorage({});
  const finishes = reader([earlier]);
  const none = await keepFinishedMissions({ rest, workspaceState, live: [], read: finishes.read });
  assert.deepStrictEqual(none, { removed: [], refused: [] });
  assert.deepStrictEqual(finishes.asked, [], 'with no channel kept for it, nothing is read');
  assert.deepStrictEqual(discord.sent, []);

  const reused = await connectedStorage({ [OTHER]: OTHER_CHANNEL });
  const outcome = await keepFinishedMissions({ rest, workspaceState: reused, live: [], read: reader([earlier]).read });
  assert.deepStrictEqual(outcome, { removed: [], refused: [] });
  assert.deepStrictEqual(discord.sent, [], 'a finish made before the channel was posts nothing and removes nothing');
  assert.strictEqual(storedBridgeState(reused).missionChannels[OTHER], OTHER_CHANNEL);
  assert.strictEqual(madeOn(OTHER_CHANNEL), '2026-12-01');
  assert.ok(finishedSince('2026-11-30', OTHER_CHANNEL), "the day before the channel's counts, for the author's time zone");
  assert.ok(!finishedSince('2026-11-29', OTHER_CHANNEL));
});

test('a mission gone without a finish, or one whose run is going, keeps its channel, and no finished-missions channel posts nothing', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage({ [MISSION]: CHANNEL, [OTHER]: OTHER_CHANNEL });

  const unfinished = reader([]);
  assert.deepStrictEqual(await keepFinishedMissions({ rest, workspaceState, live: [OTHER], read: unfinished.read }), { removed: [], refused: [] });
  assert.deepStrictEqual(unfinished.asked, [[MISSION]], 'a live mission is never asked about');

  const busy = reader([RECORD]);
  assert.deepStrictEqual(await keepFinishedMissions({ rest, workspaceState, live: [OTHER], busy: new Set([MISSION]), read: busy.read }), { removed: [], refused: [] });
  assert.deepStrictEqual(busy.asked, [], 'a mission whose run is going waits for its end');

  const failed = await keepFinishedMissions({ rest, workspaceState, live: [OTHER], read: () => Promise.resolve(undefined) });
  assert.deepStrictEqual(failed, { removed: [], refused: [] }, 'a read that fails does nothing');

  const bare = storage();
  await bare.update(BRIDGE_KEY, { serverId: SERVER, actingUsers: [], categoryId: CATEGORY, missionChannels: { [MISSION]: CHANNEL } });
  const unset = reader([RECORD]);
  assert.deepStrictEqual(await keepFinishedMissions({ rest, workspaceState: bare, live: [], read: unset.read }), { removed: [], refused: [] });
  assert.deepStrictEqual(unset.asked, []);

  assert.deepStrictEqual(discord.sent, []);
  assert.deepStrictEqual(Object.keys(storedBridgeState(workspaceState).missionChannels).sort(), [MISSION, OTHER].sort());
});

test('the keeper keeps the finishes before the channels, telling a refusal standing across re-reads once', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  discord.refusals.set(`POST /channels/${FINISHED}/messages`, { status: 403, body: { message: 'Missing Permissions', code: 50013 } });
  const keeper = new MissionChannelKeeper();
  const finishes = { read: reader([RECORD]).read };

  const first = await keeper.keep({ rest, workspaceState, live: [], finishes });
  const second = await keeper.keep({ rest, workspaceState, live: [], finishes });
  assert.strictEqual(first.length, 1);
  assert.strictEqual(first[0].mission, MISSION);
  assert.deepStrictEqual(second, [], 'the same refusal is told once');

  discord.refusals.clear();
  const third = await keeper.keep({ rest, workspaceState, live: [], finishes });
  assert.deepStrictEqual(third, []);
  assert.ok(!discord.messages.has(CHANNEL));
  assert.deepStrictEqual(storedBridgeState(workspaceState).missionChannels, {});
});

test('a click on Capture principles starts the finished mission\'s Capture principles', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  await keepFinishedMissions({ rest, workspaceState, live: [], read: reader([RECORD]).read });
  const started: PageAction[] = [];
  const [button] = finishedCaptureButtons(storedBridgeState(workspaceState));

  const outcome = await answerInteraction(
    {
      id: '7700000000000000007',
      application_id: '1100000000000000001',
      type: INTERACTION_TYPE.component,
      token: 'interaction-token',
      data: { custom_id: button.key },
      member: { user: { id: LISTED } },
      message: { id: discord.messages.get(FINISHED)![0].id, channel_id: FINISHED },
    },
    {
      rest,
      actingUsers: [LISTED],
      buttons: () => finishedCaptureButtons(storedBridgeState(workspaceState)),
      start: (action: PageAction) => (started.push(action), Promise.resolve({ state: 'started' as const })),
      redraw: () => assert.fail('nothing is stale'),
    },
  );

  assert.strictEqual(outcome, 'started');
  assert.deepStrictEqual(started, [{ kind: 'capturePrinciples', mission: MISSION }]);
  assert.strictEqual(discord.sent[discord.sent.length - 1].body.data.content, startedAnswer(CAPTURE_LABEL));
});

test('the store keeps each description as written and a disconnect forgets them; a summary none is written says so', async () => {
  const workspaceState = await connectedStorage();
  await keepFinishedMissions({ rest: new DiscordRest({ token: TOKEN, request: new FakeDiscord().request }), workspaceState, live: [], read: reader([RECORD]).read });
  const kept = storedBridgeState(workspaceState).finishedPosts;
  assert.deepStrictEqual(readBridgeState(JSON.parse(JSON.stringify(workspaceState.get(BRIDGE_KEY)))).finishedPosts, kept);
  assert.deepStrictEqual(readBridgeState({ finishedPosts: { [MISSION]: { for: 'x', channel: FINISHED, messages: [] } } }).finishedPosts, undefined, 'a value not in form is passed over');
  await disconnect(workspaceState);
  assert.strictEqual(storedBridgeState(workspaceState).finishedPosts, undefined);

  const [part] = finishedParts({ path: OTHER, title: '-', date: '2026-12-08', summary: '' });
  assert.strictEqual(part, `**mission\\_docs/**\nmission\\_docs/\nFinished on 2026-12-08.\n\n${NO_SUMMARY}`, 'a title none is written stands as the path');
});
