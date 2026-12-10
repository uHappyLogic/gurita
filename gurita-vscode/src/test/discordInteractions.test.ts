import { test, type TestContext } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { GatewayClient, type GatewaySocket } from '../discordGateway';
import {
  CUSTOM_ID_LIMIT,
  type DrawnButton,
  EPHEMERAL,
  type EndSessionRequest,
  INTERACTION_CREATE,
  type InteractionDesk,
  KEY_PREFIX,
  MESSAGE_CALLBACK,
  NOT_A_BUTTON,
  NOT_LISTED,
  STALE,
  answerInteraction,
  buttonKey,
  refusedAnswer,
} from '../discordInteractions';

// The intake of Discord's interactions against scripted fakes of Discord's transport: a fake
// request function records every request the answer makes, with its route and body, and answers
// each with a success, and a fake socket delivers the Gateway's messages, an `INTERACTION_CREATE`
// dispatch among them. The button's request and the redraw are stand-ins recording that they were
// called. No network connection is opened.

const TOKEN = 'bot-token';
const API = 'https://discord.com/api/v10';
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
}

const SESSION: EndSessionRequest = { mission: MISSION, started: 1_765_000_000, task: 'Add The Parser' };
const LABEL = 'End session';
const MADE = 'Ending the session.';
const CALLBACK = '/interactions/7700000000000000007/interaction-token/callback';

/** A click on the button keyed `key`, from the user `user`. */
function click(key: string, user = LISTED, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '7700000000000000007',
    application_id: '1100000000000000001',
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

/** A desk over a fresh fake Discord drawing the buttons of `sessions`, each session requested noted, its request answered by `request`. */
function desk(sessions: readonly EndSessionRequest[], request: () => string | undefined = () => undefined, acting: string[] = [LISTED]) {
  const discord = new FakeDiscord();
  const requested: EndSessionRequest[] = [];
  const counts = { read: 0, redrawn: 0 };
  const button = (session: EndSessionRequest): DrawnButton => ({
    key: buttonKey(session),
    label: LABEL,
    made: MADE,
    request: () => {
      requested.push(session);
      return request();
    },
  });
  const handed: InteractionDesk = {
    rest: new DiscordRest({ token: TOKEN, request: discord.request }),
    actingUsers: acting,
    buttons: () => {
      counts.read += 1;
      return sessions.map(button);
    },
    redraw: () => {
      counts.redrawn += 1;
    },
  };
  return { discord, requested, counts, handed };
}

/** The one request answering a click with `words`, seen only by whoever clicked. */
function answered(words: string): Sent[] {
  return [{ method: 'POST', route: CALLBACK, body: { type: MESSAGE_CALLBACK, data: { content: words, flags: EPHEMERAL, allowed_mentions: { parse: [] } } } }];
}

test("a click from a listed user makes its own button's request once and is answered with the button's words, seen only by the clicker", async () => {
  const { discord, requested, counts, handed } = desk([{ ...SESSION, task: 'Write The Docs' }, SESSION]);
  assert.strictEqual(await answerInteraction(click(buttonKey(SESSION)), handed), 'requested');
  assert.deepStrictEqual(requested, [SESSION], 'of the session clicked alone');
  assert.deepStrictEqual(discord.sent, answered(MADE));
  assert.strictEqual(counts.redrawn, 0);
  assert.deepStrictEqual([MESSAGE_CALLBACK, EPHEMERAL], [4, 64]);
});

test('a click whose request is refused, or throws, is answered with the words it was refused in, and nothing else is sent', async () => {
  const refusal = 'The session is no longer open, so nothing was ended.';
  const refusing = desk([SESSION], () => refusal);
  assert.strictEqual(await answerInteraction(click(buttonKey(SESSION)), refusing.handed), 'refused');
  assert.deepStrictEqual(refusing.discord.sent, answered(refusedAnswer(LABEL, refusal)));
  assert.strictEqual(refusedAnswer(LABEL, refusal), 'End session was refused. The session is no longer open, so nothing was ended.');

  const throwing = desk([SESSION], () => {
    throw new Error('The disk is full.');
  });
  assert.strictEqual(await answerInteraction(click(buttonKey(SESSION)), throwing.handed), 'refused');
  assert.deepStrictEqual(throwing.discord.sent, answered(refusedAnswer(LABEL, 'The disk is full.')));
});

test("a click from a user not on the list is refused whatever the server's roles say, nothing requested and no button read", async () => {
  for (const [acting, user] of [[[LISTED], UNLISTED], [[], LISTED]] as [string[], string][]) {
    const { discord, requested, counts, handed } = desk([SESSION], undefined, acting);
    const administrator = click(buttonKey(SESSION), user, { member: { user: { id: user }, roles: ['8800000000000000008'], permissions: '8' } });
    assert.strictEqual(await answerInteraction(administrator, handed), 'unlisted');
    assert.deepStrictEqual(requested, []);
    assert.deepStrictEqual(counts, { read: 0, redrawn: 0 }, 'the click is refused before any button is resolved');
    assert.deepStrictEqual(discord.sent, answered(NOT_LISTED));
  }
});

test('a click outside a server, from a listed user, is taken by its user id', async () => {
  const { requested, handed } = desk([SESSION]);
  const direct = click(buttonKey(SESSION));
  delete direct.member;
  direct.user = { id: LISTED };
  assert.strictEqual(await answerInteraction(direct, handed), 'requested');
  assert.deepStrictEqual(requested, [SESSION]);
});

test('a button that outlived its session, or one the bridge never drew, requests nothing: the answer says the message is stale and what stands is kept afresh', async () => {
  for (const key of [buttonKey({ ...SESSION, started: SESSION.started - 60 }), 'not-a-gurita-key']) {
    const { discord, requested, counts, handed } = desk([SESSION]);
    assert.strictEqual(await answerInteraction(click(key), handed), 'stale');
    assert.deepStrictEqual(requested, []);
    assert.deepStrictEqual(discord.sent, answered(STALE));
    assert.strictEqual(counts.redrawn, 1);
  }
});

test("an interaction that is not a click on a button, a slash command or a modal's submission under the button's own key, is refused in words, and one carrying nothing to answer by is passed over", async () => {
  const key = buttonKey(SESSION);
  for (const extra of [{ type: 2, data: { name: 'gurita' } }, { type: 5, data: { custom_id: key, components: [] } }, { data: {} }]) {
    const { discord, requested, handed } = desk([SESSION]);
    assert.strictEqual(await answerInteraction(click(key, LISTED, extra), handed), 'not-a-button');
    assert.deepStrictEqual(requested, []);
    assert.deepStrictEqual(discord.sent, answered(NOT_A_BUTTON));
  }
  const silent = desk([SESSION]);
  assert.strictEqual(await answerInteraction({ type: 3, data: { custom_id: key } }, silent.handed), 'passed');
  assert.strictEqual(await answerInteraction('not an interaction', silent.handed), 'passed');
  assert.deepStrictEqual(silent.discord.sent, []);
});

test("every key stays within Discord's 100 characters whatever the session names, opens with the prefix, and is the same for the same session alone", () => {
  const long = 'x'.repeat(400);
  const sessions: EndSessionRequest[] = [
    SESSION,
    { ...SESSION, mission: `${long}/mission_${long}/` },
    { ...SESSION, started: SESSION.started + 1 },
    { ...SESSION, task: long },
  ];
  const keys = sessions.map(buttonKey);
  for (const key of keys) {
    assert.ok(key.length <= CUSTOM_ID_LIMIT, key);
    assert.ok(key.startsWith(KEY_PREFIX), key);
    assert.match(key, /^[A-Za-z0-9._-]+$/);
  }
  assert.strictEqual(new Set(keys).size, keys.length, 'different sessions carry different keys');
  assert.strictEqual(buttonKey({ task: SESSION.task, started: SESSION.started, mission: SESSION.mission }), keys[0]);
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

test("a click reaches the bridge as the Gateway's INTERACTION_CREATE dispatch and is answered over HTTPS, a listed user's request made, an unlisted one's refused, and a stale one's redrawn", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const socket = new FakeSocket();
  const client = new GatewayClient({ token: TOKEN, socketFactory: () => socket, random: () => 0.5 });
  const { discord, requested, counts, handed } = desk([SESSION]);
  const answers: Promise<unknown>[] = [];
  client.onDispatch((type, data) => {
    if (type === INTERACTION_CREATE) {
      answers.push(answerInteraction(data, handed));
    }
  });
  client.start();
  socket.deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
  socket.deliver({ op: 0, t: 'READY', s: 1, d: { session_id: 'session', resume_gateway_url: 'wss://resume.example' } });

  socket.deliver({ op: 0, t: INTERACTION_CREATE, s: 2, d: click(buttonKey(SESSION)) });
  socket.deliver({ op: 0, t: INTERACTION_CREATE, s: 3, d: click(buttonKey(SESSION), UNLISTED) });
  socket.deliver({ op: 0, t: INTERACTION_CREATE, s: 4, d: click(buttonKey({ ...SESSION, task: 'Gone' })) });
  assert.deepStrictEqual(await Promise.all(answers), ['requested', 'unlisted', 'stale']);
  assert.deepStrictEqual(requested, [SESSION]);
  assert.strictEqual(counts.redrawn, 1);
  assert.deepStrictEqual(discord.sent.map((each) => each.body.data.content).sort(), [MADE, NOT_LISTED, STALE].sort(), 'each click is answered once');
  client.close();
});
