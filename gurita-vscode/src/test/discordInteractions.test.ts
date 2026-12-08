import { test, type TestContext } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { GatewayClient, type GatewaySocket } from '../discordGateway';
import {
  ANSWER_DEADLINE_MS,
  CALLBACK_TYPE,
  CUSTOM_ID_LIMIT,
  DISCORD_ANSWER_MS,
  EPHEMERAL,
  INTERACTION_CREATE,
  KEY_PREFIX,
  NOT_A_BUTTON,
  NOT_LISTED,
  STALE,
  type ClickedMessage,
  type DrawnButton,
  type ShowingButton,
  type InteractionDesk,
  answerInteraction,
  buttonKey,
  withValues,
  refusedAnswer,
  startedAnswer,
} from '../discordInteractions';
import { BRIDGE_KEY, missionOfChannel, rememberIds, rememberMissionStages, rememberQuestionCard, storedBridgeState } from '../discordStore';
import type { ActionOutcome, PageAction } from '../pane';
import { COMPONENT, modalData } from '../discordModals';

// The intake of Discord's interactions against scripted fakes of Discord's transport: a fake
// request function records every request the answer makes, with its route and body, and answers
// each with a success; a fake socket delivers the Gateway's messages, an `INTERACTION_CREATE`
// dispatch among them; and `node:test`'s mock timers pin the three seconds. The action's start and
// the redraw are stand-ins recording what they were handed. No network connection is opened.

const TOKEN = 'bot-token';
const API = 'https://discord.com/api/v10';
const APPLICATION = '1100000000000000001';
const LISTED = '3300000000000000003';
const UNLISTED = '3300000000000000009';
const CHANNEL = '5500000000000000005';
const MESSAGE = '6600000000000000006';
const MISSION = 'gurita-vscode/mission_discord-bridge/';

interface Sent {
  method: string;
  route: string;
  body?: any;
}

/** A Discord answering every request with a success, recording each one. */
class FakeDiscord {
  readonly sent: Sent[] = [];

  readonly request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API), `only Discord's API is reached, not ${url}`);
    const route = url.slice(API.length);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    this.sent.push({ method: init.method, route, ...(body === undefined ? {} : { body }) });
    return { status: 204, headers: { get: () => null }, text: () => Promise.resolve('') };
  };

  /** The requests sent, as `METHOD /route`. */
  routes(): string[] {
    return this.sent.map(({ method, route }) => `${method} ${route}`);
  }
}

const RECIPE: PageAction = { kind: 'recipe', mission: MISSION, recipe: 'Derive tasks' };
/** The state the button was drawn for: the mission standing at Derive tasks. */
const AT_DERIVE = { step: 'derive' };

function drawn(action: PageAction = RECIPE, drawnFor: unknown = AT_DERIVE, label = 'Derive tasks'): DrawnButton {
  return { key: buttonKey(action, drawnFor), label, action };
}

/** A click on the button keyed `key`, from the user `user`, in the channel and message of the status message. */
function click(key: string, user = LISTED, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '7700000000000000007',
    application_id: APPLICATION,
    type: 3,
    token: 'interaction-token',
    guild_id: '2200000000000000002',
    channel_id: CHANNEL,
    member: { user: { id: user }, roles: [], permissions: '0' },
    message: { id: MESSAGE, channel_id: CHANNEL },
    data: { custom_id: key, component_type: 2 },
    ...extra,
  };
}

const CALLBACK = `POST /interactions/7700000000000000007/interaction-token/callback`;
const ORIGINAL = `PATCH /webhooks/${APPLICATION}/interaction-token/messages/@original`;

/** A desk over a fresh fake Discord, the buttons drawn now `buttons`, the start answering `outcome`. */
function desk(buttons: DrawnButton[], outcome: ActionOutcome | Promise<ActionOutcome> = { state: 'started' }, acting: string[] = [LISTED]) {
  const discord = new FakeDiscord();
  const started: PageAction[] = [];
  const redrawn: ClickedMessage[] = [];
  let read = 0;
  const handed: InteractionDesk = {
    rest: new DiscordRest({ token: TOKEN, request: discord.request }),
    actingUsers: acting,
    buttons: () => {
      read += 1;
      return buttons;
    },
    start: (action) => {
      started.push(action);
      return Promise.resolve(outcome);
    },
    redraw: (message) => redrawn.push(message),
  };
  return { discord, started, redrawn, handed, reads: () => read };
}

/** Lets every pending promise and request settle, the mock timers standing still. */
async function settle(): Promise<void> {
  for (let round = 0; round < 10; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test("a click from a listed user on a button drawn for the current read starts its action and is answered, seen only by the clicker, that it started", async () => {
  const button = drawn();
  const { discord, started, redrawn, handed } = desk([drawn({ kind: 'autoAssign', mission: MISSION }, AT_DERIVE, 'Auto-assign'), button]);
  assert.strictEqual(await answerInteraction(click(button.key), handed), 'started');
  assert.deepStrictEqual(started, [RECIPE], 'the button\'s own action is started, through the page\'s start');
  assert.deepStrictEqual(redrawn, []);
  assert.deepStrictEqual(discord.sent, [
    {
      method: 'POST',
      route: CALLBACK.slice('POST '.length),
      body: { type: CALLBACK_TYPE.message, data: { content: startedAnswer('Derive tasks'), flags: EPHEMERAL, allowed_mentions: { parse: [] } } },
    },
  ]);
  assert.strictEqual(startedAnswer('Derive tasks'), 'Started: Derive tasks.');
});

test('a click the start refuses is answered with its refusal in the page\'s own words, and nothing else is sent', async () => {
  const button = drawn();
  const refusal = 'A chain is already running for this mission.';
  const { discord, handed } = desk([button], { state: 'refused', refusal });
  assert.strictEqual(await answerInteraction(click(button.key), handed), 'refused');
  assert.deepStrictEqual(discord.routes(), [CALLBACK]);
  assert.strictEqual(discord.sent[0].body.data.content, refusedAnswer('Derive tasks', refusal));
  assert.strictEqual(discord.sent[0].body.data.content, 'Derive tasks was not started. A chain is already running for this mission.');
  assert.strictEqual(discord.sent[0].body.data.flags, EPHEMERAL);
});

test("a click from a user not on the list is refused whatever the server's roles say, nothing started and no button read", async () => {
  const button = drawn();
  for (const acting of [[LISTED], []]) {
    const { discord, started, redrawn, handed, reads } = desk([button], { state: 'started' }, acting);
    const administrator = click(button.key, acting.length === 0 ? LISTED : UNLISTED, {
      member: { user: { id: acting.length === 0 ? LISTED : UNLISTED }, roles: ['8800000000000000008'], permissions: '8' },
    });
    assert.strictEqual(await answerInteraction(administrator, handed), 'unlisted');
    assert.deepStrictEqual(started, [], 'nothing is started');
    assert.deepStrictEqual(redrawn, []);
    assert.strictEqual(reads(), 0, 'the click is refused before any button is resolved');
    assert.deepStrictEqual(discord.routes(), [CALLBACK]);
    assert.deepStrictEqual(discord.sent[0].body, { type: CALLBACK_TYPE.message, data: { content: NOT_LISTED, flags: EPHEMERAL, allowed_mentions: { parse: [] } } });
  }
});

test('a click outside a server, from a listed user, is taken by its user id', async () => {
  const button = drawn();
  const { started, handed } = desk([button]);
  const direct = click(button.key);
  delete direct.member;
  direct.user = { id: LISTED };
  assert.strictEqual(await answerInteraction(direct, handed), 'started');
  assert.deepStrictEqual(started, [RECIPE]);
});

test('a button that outlived the state it was drawn for starts nothing: the answer says the message is stale and the message it stood on is redrawn', async () => {
  const outlived = drawn(RECIPE, AT_DERIVE);
  const now = drawn(RECIPE, { step: 'execute' });
  assert.notStrictEqual(outlived.key, now.key, 'the same action drawn for another state carries another key');
  const { discord, started, redrawn, handed } = desk([now]);
  assert.strictEqual(await answerInteraction(click(outlived.key), handed), 'stale');
  assert.deepStrictEqual(started, [], 'nothing is started');
  assert.deepStrictEqual(discord.routes(), [CALLBACK]);
  assert.deepStrictEqual(discord.sent[0].body.data, { content: STALE, flags: EPHEMERAL, allowed_mentions: { parse: [] } });
  assert.deepStrictEqual(redrawn, [{ channelId: CHANNEL, messageId: MESSAGE }], 'the message the button stood on is redrawn');

  const foreign = desk([now]);
  assert.strictEqual(await answerInteraction(click('not-a-gurita-key'), foreign.handed), 'stale', 'a key the bridge never draws is stale too');
  assert.deepStrictEqual(foreign.started, []);
});

test("Discord's three seconds: a start settling within the deadline is answered at once, and one that does not is deferred before three seconds pass, its answer edited to the outcome", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.ok(ANSWER_DEADLINE_MS < DISCORD_ANSWER_MS);
  const button = drawn();

  let finish: (outcome: ActionOutcome) => void = () => undefined;
  const slow = new Promise<ActionOutcome>((resolve) => {
    finish = resolve;
  });
  const { discord, handed } = desk([button], slow);
  const answering = answerInteraction(click(button.key), handed);
  await settle();
  t.mock.timers.tick(ANSWER_DEADLINE_MS - 1);
  await settle();
  assert.deepStrictEqual(discord.sent, [], 'nothing is answered while the start may still settle in time');
  t.mock.timers.tick(1);
  await settle();
  assert.deepStrictEqual(discord.sent, [
    { method: 'POST', route: CALLBACK.slice('POST '.length), body: { type: CALLBACK_TYPE.deferredMessage, data: { flags: EPHEMERAL } } },
  ], `deferred at ${ANSWER_DEADLINE_MS} ms, within Discord's ${DISCORD_ANSWER_MS} ms`);

  finish({ state: 'refused', refusal: 'This mission is no longer live.' });
  assert.strictEqual(await answering, 'refused');
  assert.deepStrictEqual(discord.routes(), [CALLBACK, ORIGINAL], 'the deferred answer is edited to the outcome, and nothing more is sent');
  const sent: Sent[] = discord.routes().length === 2 ? [...discord.sent] : [];
  assert.deepStrictEqual(sent[1].body, { content: 'Derive tasks was not started. This mission is no longer live.', allowed_mentions: { parse: [] } });

  const quick = desk([button], new Promise<ActionOutcome>((resolve) => setTimeout(() => resolve({ state: 'started' }), ANSWER_DEADLINE_MS - 1)));
  const answeringQuick = answerInteraction(click(button.key), quick.handed);
  await settle();
  t.mock.timers.tick(ANSWER_DEADLINE_MS - 1);
  assert.strictEqual(await answeringQuick, 'started');
  assert.deepStrictEqual(quick.discord.routes(), [CALLBACK], 'a start settling just within the deadline is answered at once, never deferred');
  assert.strictEqual(quick.discord.sent[0].body.type, CALLBACK_TYPE.message);
});

test("the interaction's token serves its answer alone: every request goes to its callback or, deferred, its one edit, and none is made after", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const button = drawn();
  for (const outcome of [{ state: 'started' } as ActionOutcome, new Promise<ActionOutcome>((resolve) => setTimeout(() => resolve({ state: 'started' }), DISCORD_ANSWER_MS * 10))]) {
    const { discord, handed } = desk([button], outcome);
    const answering = answerInteraction(click(button.key), handed);
    await settle();
    t.mock.timers.tick(DISCORD_ANSWER_MS * 10);
    await answering;
    await settle();
    t.mock.timers.tick(15 * 60 * 1000);
    await settle();
    assert.ok(discord.routes().every((route) => route === CALLBACK || route === ORIGINAL), discord.routes().join(', '));
    assert.ok(discord.routes().length <= 2);
  }
});

test('an interaction that is not a click on a button is refused in words, and one carrying nothing to answer by is passed over', async () => {
  const button = drawn();
  const { discord, started, handed } = desk([button]);
  assert.strictEqual(await answerInteraction(click(button.key, LISTED, { type: 2, data: { name: 'gurita' } }), handed), 'not-a-button');
  assert.deepStrictEqual(started, []);
  assert.deepStrictEqual(discord.routes(), [CALLBACK]);
  assert.strictEqual(discord.sent[0].body.data.content, NOT_A_BUTTON);

  const silent = desk([button]);
  assert.strictEqual(await answerInteraction({ type: 3, data: { custom_id: button.key } }, silent.handed), 'passed');
  assert.strictEqual(await answerInteraction('not an interaction', silent.handed), 'passed');
  assert.deepStrictEqual(silent.discord.sent, []);
});

test("every key stays within Discord's 100 characters whatever the action names, opens with the prefix, and equal buttons drawn for equal states carry equal keys", () => {
  const long = 'x'.repeat(400);
  const actions: PageAction[] = [
    { kind: 'recipe', mission: `${long}/mission_${long}/`, recipe: long },
    { kind: 'alternativeButton', mission: MISSION, question: long, alternative: long },
    { kind: 'questionButton', button: 'answerQuestion', mission: MISSION, question: long, values: {} },
    { kind: 'pause', mission: MISSION, pause: true },
  ];
  const keys = actions.map((action) => buttonKey(action, { questions: [long, long] }));
  for (const key of keys) {
    assert.ok(key.length <= CUSTOM_ID_LIMIT, key);
    assert.ok(key.startsWith(KEY_PREFIX), key);
    assert.match(key, /^[A-Za-z0-9._-]+$/);
  }
  assert.strictEqual(new Set(keys).size, keys.length, 'different actions carry different keys');
  assert.strictEqual(buttonKey({ kind: 'pause', mission: MISSION, pause: true }, { b: 1, a: 2 }), buttonKey({ mission: MISSION, pause: true, kind: 'pause' }, { a: 2, b: 1 }), 'the key does not depend on the order fields were written in');
  assert.notStrictEqual(buttonKey(RECIPE, AT_DERIVE), buttonKey(RECIPE, { step: 'execute' }));
});

/** A fake Gateway socket: a test delivers the Gateway's messages to it. */
class FakeSocket implements GatewaySocket {
  readonly sent: unknown[] = [];
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {}
  deliver(payload: object): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

test("a click reaches the bridge as the Gateway's INTERACTION_CREATE dispatch and is answered over HTTPS, a listed user's started, an unlisted one's refused, and a stale one's redrawn", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const socket = new FakeSocket();
  const client = new GatewayClient({ token: TOKEN, socketFactory: () => socket, random: () => 0.5 });
  const button = drawn();
  const { discord, started, redrawn, handed } = desk([button]);
  const answers: Promise<unknown>[] = [];
  client.onDispatch((type, data) => {
    if (type === INTERACTION_CREATE) {
      answers.push(answerInteraction(data, handed));
    }
  });
  client.start();
  socket.deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
  socket.deliver({ op: 0, t: 'READY', s: 1, d: { session_id: 'session', resume_gateway_url: 'wss://resume.example' } });

  socket.deliver({ op: 0, t: INTERACTION_CREATE, s: 2, d: click(button.key) });
  socket.deliver({ op: 0, t: INTERACTION_CREATE, s: 3, d: click(button.key, UNLISTED) });
  socket.deliver({ op: 0, t: INTERACTION_CREATE, s: 4, d: click(buttonKey(RECIPE, { step: 'first-review' })) });
  assert.deepStrictEqual(await Promise.all(answers), ['started', 'unlisted', 'stale']);
  assert.deepStrictEqual(started, [RECIPE]);
  assert.deepStrictEqual(redrawn, [{ channelId: CHANNEL, messageId: MESSAGE }]);
  assert.deepStrictEqual(
    discord.sent.map((each) => each.body.data.content).sort(),
    [startedAnswer('Derive tasks'), NOT_LISTED, STALE].sort(),
    'each click is answered once, the three answered side by side',
  );
  client.close();
});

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

test('the message a stale button stood on is found the mission of its channel, a stage thread, or a card\'s thread, and of none elsewhere', async () => {
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { actingUsers: [] });
  await rememberIds(workspaceState, { missionChannels: { [MISSION]: CHANNEL, 'other/mission_x/': '5500000000000000015' } });
  await rememberMissionStages(workspaceState, MISSION, { stage: 'derive', threads: { 'first-review': '5500000000000000025', derive: '5500000000000000035' } });
  await rememberQuestionCard(workspaceState, MISSION, 'Short', { channel: '5500000000000000045', message: MESSAGE, question: 'Which?' });
  const state = storedBridgeState(workspaceState);
  assert.strictEqual(missionOfChannel(state, CHANNEL), MISSION);
  assert.strictEqual(missionOfChannel(state, '5500000000000000015'), 'other/mission_x/');
  assert.strictEqual(missionOfChannel(state, '5500000000000000035'), MISSION);
  assert.strictEqual(missionOfChannel(state, '5500000000000000045'), MISSION);
  assert.strictEqual(missionOfChannel(state, '5500000000000000099'), undefined);
});

/** New task's action, carrying no values until its modal's submission fills them. */
const NEW_TASK: PageAction = { kind: 'missionAction', button: 'discussTask', mission: MISSION, values: {} };

/** The button of New task on the status message, its modal asking for the issue. */
function asking(): DrawnButton {
  return { key: buttonKey(NEW_TASK, { message: 'status' }), label: 'New task', action: NEW_TASK, asks: ['issue description'] };
}

/** A submission of the modal keyed `key`, carrying `values` by input, from the user `user`. */
function submission(key: string, values: Record<string, string>, user = LISTED): Record<string, unknown> {
  return click(key, user, {
    type: 5,
    data: {
      custom_id: key,
      components: Object.entries(values).map(([name, value], index) => ({
        type: COMPONENT.label,
        id: index * 2 + 1,
        component: { type: COMPONENT.textInput, id: index * 2 + 2, custom_id: name, value },
      })),
    },
  });
}

test("a click on a button whose run needs a typed value opens its modal, keyed as the button, and starts nothing; dismissing it sends nothing, so nothing starts", async () => {
  const button = asking();
  const { discord, started, handed } = desk([button]);
  assert.strictEqual(await answerInteraction(click(button.key), handed), 'asked');
  assert.deepStrictEqual(started, [], 'the click starts nothing');
  assert.deepStrictEqual(discord.sent, [
    { method: 'POST', route: CALLBACK.slice('POST '.length), body: { type: CALLBACK_TYPE.modal, data: modalData(button.key, 'New task', ['issue description']) } },
  ]);
  assert.strictEqual(CALLBACK_TYPE.modal, 9);
  assert.strictEqual(discord.sent[0].body.data.custom_id, button.key, "the submission comes back under the button's key");
  // A dismissed modal reaches the bot as nothing at all: no interaction, no start.
  assert.deepStrictEqual(started, []);
});

test("the modal's submission from a listed user starts the button's action with the value exactly as typed, answered as a click is; a listed user is checked again and a stale key starts nothing", async () => {
  const button = asking();
  const typed = '  The "pane" splits\nwhen $(width) < 600 ';
  const { discord, started, handed } = desk([button]);
  assert.strictEqual(await answerInteraction(submission(button.key, { 'issue description': typed }), handed), 'started');
  assert.deepStrictEqual(started, [withValues(NEW_TASK, { 'issue description': typed })]);
  assert.deepStrictEqual(started[0], { ...NEW_TASK, values: { 'issue description': typed } }, 'the value is handed on untouched');
  assert.deepStrictEqual(discord.sent[0].body, { type: CALLBACK_TYPE.message, data: { content: startedAnswer('New task'), flags: EPHEMERAL, allowed_mentions: { parse: [] } } });

  const unlisted = desk([button]);
  assert.strictEqual(await answerInteraction(submission(button.key, { 'issue description': 'x' }, UNLISTED), unlisted.handed), 'unlisted');
  assert.deepStrictEqual(unlisted.started, []);

  const moved = desk([{ ...button, key: buttonKey(NEW_TASK, { message: 'status', variant: 'other' }) }]);
  assert.strictEqual(await answerInteraction(submission(button.key, { 'issue description': 'x' }), moved.handed), 'stale', 'what the button was drawn for changed while the modal stood open');
  assert.deepStrictEqual(moved.started, []);
  assert.deepStrictEqual(moved.redrawn, [{ channelId: CHANNEL, messageId: MESSAGE }]);
});

test("a submission of nothing but blanks is handed to the start, which refuses it in the page's words, and the refusal is the answer", async () => {
  const button = asking();
  const refusal = 'No issue description was typed, so nothing was started.';
  const { discord, started, handed } = desk([button], { state: 'refused', refusal });
  assert.strictEqual(await answerInteraction(submission(button.key, { 'issue description': ' \n\t ' }), handed), 'refused');
  assert.deepStrictEqual(started, [{ ...NEW_TASK, values: { 'issue description': ' \n\t ' } }]);
  assert.strictEqual(discord.sent[0].body.data.content, refusedAnswer('New task', refusal));
});

test('a modal submission for a button asking nothing is refused as not a button of the bridge, and starts nothing', async () => {
  const button = drawn();
  const { discord, started, handed } = desk([button]);
  assert.strictEqual(await answerInteraction(submission(button.key, { 'issue description': 'x' }), handed), 'not-a-button');
  assert.deepStrictEqual(started, []);
  assert.strictEqual(discord.sent[0].body.data.content, NOT_A_BUTTON);
  assert.deepStrictEqual(withValues(RECIPE, { note: 'x' }), RECIPE, 'an action taking no values is left unchanged');
});

const FOLLOW_UP = `POST /webhooks/${APPLICATION}/interaction-token`;

/** A card's Show full card, showing `shows`. */
function showing(shows: string[]): ShowingButton {
  return { key: buttonKey({ kind: 'showFullCard', mission: MISSION, question: 'Listing' }, { message: 'card' }), label: 'Show full card', shows };
}

test("Show full card starts nothing and is answered with the whole card, seen only by whoever clicked, a card past one message continued in follow-up replies, and nothing posted where anyone else sees it", async () => {
  const parts = ['**Open question: Listing**\nWhat should Listing be?', '**Full card**\nFull card is how it would be done.', '**Principles applied**\n- Keep it small.'];
  const button = showing(parts);
  const { discord, started, redrawn, handed } = desk([drawn(), button]);
  assert.strictEqual(await answerInteraction(click(button.key), handed), 'shown');
  assert.deepStrictEqual(started, [], 'nothing is started');
  assert.deepStrictEqual(redrawn, []);
  assert.deepStrictEqual(discord.routes(), [CALLBACK, FOLLOW_UP, FOLLOW_UP], "the first part through the click's callback, each further one as a follow-up reply");
  const ephemeral = (content: string) => ({ content, flags: EPHEMERAL, allowed_mentions: { parse: [] } });
  assert.deepStrictEqual(discord.sent[0].body, { type: CALLBACK_TYPE.message, data: ephemeral(parts[0]) });
  assert.deepStrictEqual(
    discord.sent.slice(1).map((each) => each.body),
    parts.slice(1).map(ephemeral),
    'every follow-up is seen only by whoever clicked',
  );
  assert.ok(discord.routes().every((route) => route.includes('interaction-token')), 'nothing is posted into the thread, only replies to the click');

  const one = desk([showing([parts[0]])]);
  assert.strictEqual(await answerInteraction(click(one.handed.buttons()[0].key), one.handed), 'shown');
  assert.deepStrictEqual(one.discord.routes(), [CALLBACK], 'a card within one message is one reply');
});

test('Show full card is refused to a user not on the list, and a modal submission keyed as it is refused as not a button of the bridge, showing nothing', async () => {
  const button = showing(['The card.']);
  const unlisted = desk([button]);
  assert.strictEqual(await answerInteraction(click(button.key, UNLISTED), unlisted.handed), 'unlisted');
  assert.deepStrictEqual(unlisted.discord.sent.map((each) => each.body.data.content), [NOT_LISTED]);

  const submitted = desk([button]);
  assert.strictEqual(await answerInteraction(click(button.key, LISTED, { type: 5, data: { custom_id: button.key, components: [] } }), submitted.handed), 'not-a-button');
  assert.deepStrictEqual(submitted.discord.sent.map((each) => each.body.data.content), [NOT_A_BUTTON]);
  assert.deepStrictEqual(submitted.started, []);
});
