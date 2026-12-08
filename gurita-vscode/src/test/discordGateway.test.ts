import { test, type TestContext } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  DEFAULT_INTENTS,
  ENDING_CLOSE_CODE,
  GATEWAY_URL,
  GatewayClient,
  type GatewaySocket,
  type GatewayState,
  RESUMING_CLOSE_CODE,
  defaultSocketFactory,
  retryDelay,
} from '../discordGateway';

// The Discord bridge's Gateway client against a fake socket: each test scripts the Gateway's
// messages the fake delivers and reads what the client sent, `node:test`'s mock timers driving
// the heartbeat and every wait, so nothing waits and no network connection is opened.

const TOKEN = 'bot-token';
const INTERVAL = 41_250;
const RESUME_URL = 'wss://gateway-us-east1-b.discord.gg';

interface Sent {
  op: number;
  d: any;
}

class FakeSocket implements GatewaySocket {
  readonly sent: Sent[] = [];
  closedWith: number | undefined;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number; reason?: string }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {}

  send(data: string): void {
    this.sent.push(JSON.parse(data) as Sent);
  }

  close(code?: number): void {
    this.closedWith = code;
  }

  deliver(payload: object): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  hello(interval = INTERVAL): void {
    this.deliver({ op: 10, d: { heartbeat_interval: interval }, s: null, t: null });
  }

  ready(sequence = 1): void {
    this.deliver({
      op: 0,
      t: 'READY',
      s: sequence,
      d: { session_id: 'session-1', resume_gateway_url: RESUME_URL, user: { id: '42' } },
    });
  }

  ends(code: number): void {
    this.onerror?.({});
    this.onclose?.({ code });
  }

  ops(): number[] {
    return this.sent.map((payload) => payload.op);
  }
}

interface Harness {
  client: GatewayClient;
  sockets: FakeSocket[];
  states: GatewayState[];
  last(): FakeSocket;
}

function harness(t: TestContext, random = () => 0.5): Harness {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const sockets: FakeSocket[] = [];
  const client = new GatewayClient({
    token: TOKEN,
    random,
    socketFactory: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
  });
  const states: GatewayState[] = [];
  client.onState((state) => states.push(state));
  t.after(() => client.close());
  return { client, sockets, states, last: () => sockets[sockets.length - 1] };
}

/** Starts the client and brings it up: Hello, Identify, and READY at the given sequence. */
function up(t: TestContext, random?: () => number): Harness {
  const h = harness(t, random);
  h.client.start();
  h.last().hello();
  h.last().ready(1);
  return h;
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordGateway.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('on Hello the client identifies with the token, its intents, and the bot shown online, and READY brings it up', (t) => {
  const h = harness(t);
  h.client.start();
  assert.strictEqual(h.sockets.length, 1);
  assert.strictEqual(h.last().url, GATEWAY_URL);
  assert.strictEqual(GATEWAY_URL, 'wss://gateway.discord.gg/?v=10&encoding=json');
  assert.deepStrictEqual(h.last().sent, [], 'the Gateway speaks first');
  assert.strictEqual(h.client.state, undefined);
  h.last().hello();
  assert.strictEqual(h.last().sent.length, 1);
  const identify = h.last().sent[0];
  assert.strictEqual(identify.op, 2);
  assert.strictEqual(identify.d.token, TOKEN);
  assert.strictEqual(identify.d.intents, DEFAULT_INTENTS);
  assert.strictEqual(DEFAULT_INTENTS, 1, 'GUILDS alone, no privileged intent');
  assert.deepStrictEqual(identify.d.presence, { status: 'online', since: null, activities: [], afk: false });
  assert.strictEqual(identify.d.properties.browser, 'gurita-vscode');
  assert.deepStrictEqual(h.states, [], 'nothing is told before the session is ready');
  assert.strictEqual(h.client.connected, false);
  h.last().ready(1);
  assert.deepStrictEqual(h.states, ['up']);
  assert.strictEqual(h.client.connected, true);
});

test('the heartbeat goes after the jittered first wait and then on every interval, carrying the last sequence', (t) => {
  const h = up(t, () => 0.25);
  const socket = h.last();
  t.mock.timers.tick(Math.floor(INTERVAL * 0.25) - 1);
  assert.deepStrictEqual(socket.ops(), [2], 'no beat before the jitter has passed');
  t.mock.timers.tick(1);
  assert.deepStrictEqual(socket.sent[1], { op: 1, d: 1 });
  socket.deliver({ op: 11 });
  socket.deliver({ op: 0, t: 'MESSAGE_CREATE', s: 7, d: {} });
  t.mock.timers.tick(INTERVAL);
  assert.deepStrictEqual(socket.sent[2], { op: 1, d: 7 }, 'the beat carries the last sequence received');
  socket.deliver({ op: 11 });
  t.mock.timers.tick(INTERVAL);
  assert.deepStrictEqual(socket.ops(), [2, 1, 1, 1]);
  assert.strictEqual(h.sockets.length, 1, 'acknowledged beats keep the connection');
  assert.deepStrictEqual(h.states, ['up']);
});

test("a heartbeat the Gateway asks for is sent at once", (t) => {
  const h = up(t);
  h.last().deliver({ op: 0, t: 'GUILD_CREATE', s: 3, d: {} });
  h.last().deliver({ op: 1, d: null });
  assert.deepStrictEqual(h.last().sent[1], { op: 1, d: 3 });
});

test('a withheld ACK closes the zombie connection keeping the session and resumes it on a new socket', (t) => {
  const h = up(t);
  const first = h.last();
  first.deliver({ op: 0, t: 'MESSAGE_CREATE', s: 5, d: {} });
  t.mock.timers.tick(Math.floor(INTERVAL * 0.5));
  assert.deepStrictEqual(first.ops(), [2, 1]);
  assert.strictEqual(h.sockets.length, 1);
  t.mock.timers.tick(INTERVAL);
  assert.strictEqual(first.closedWith, RESUMING_CLOSE_CODE, 'closed with a code that keeps the session resumable');
  assert.notStrictEqual(RESUMING_CLOSE_CODE, 1000);
  assert.notStrictEqual(RESUMING_CLOSE_CODE, 1001);
  assert.deepStrictEqual(first.ops(), [2, 1], 'no second beat goes on the zombie');
  assert.deepStrictEqual(h.states, ['up', 'reconnecting']);
  assert.strictEqual(h.sockets.length, 2, 'the new socket opens at once');
  const second = h.last();
  assert.strictEqual(second.url, `${RESUME_URL}?v=10&encoding=json`);
  second.hello();
  assert.deepStrictEqual(second.sent, [{ op: 6, d: { token: TOKEN, session_id: 'session-1', seq: 5 } }]);
  second.deliver({ op: 0, t: 'RESUMED', s: 6, d: {} });
  assert.deepStrictEqual(h.states, ['up', 'reconnecting', 'up']);
  first.ends(4000);
  assert.strictEqual(h.sockets.length, 2, 'the old socket closing later is read past');
  assert.deepStrictEqual(h.states, ['up', 'reconnecting', 'up']);
});

test('Reconnect from the Gateway resumes at once on a new socket', (t) => {
  const h = up(t);
  const first = h.last();
  first.deliver({ op: 0, t: 'MESSAGE_CREATE', s: 9, d: {} });
  first.deliver({ op: 7, d: null });
  assert.strictEqual(first.closedWith, RESUMING_CLOSE_CODE);
  assert.deepStrictEqual(h.states, ['up', 'reconnecting']);
  assert.strictEqual(h.sockets.length, 2);
  assert.strictEqual(h.last().url, `${RESUME_URL}?v=10&encoding=json`);
  h.last().hello();
  assert.deepStrictEqual(h.last().sent, [{ op: 6, d: { token: TOKEN, session_id: 'session-1', seq: 9 } }]);
  h.last().deliver({ op: 0, t: 'RESUMED', s: 10, d: {} });
  assert.deepStrictEqual(h.states, ['up', 'reconnecting', 'up']);
  assert.strictEqual(h.client.connected, true);
});

test('Invalid Session that may not be resumed waits one to five seconds and identifies afresh', (t) => {
  const h = up(t, () => 0.5);
  const first = h.last();
  first.deliver({ op: 9, d: false });
  assert.strictEqual(first.closedWith, ENDING_CLOSE_CODE);
  assert.deepStrictEqual(h.states, ['up', 'reconnecting']);
  t.mock.timers.tick(2999);
  assert.strictEqual(h.sockets.length, 1, 'no new socket before the wait, 1 s plus 4 s times the random');
  t.mock.timers.tick(1);
  assert.strictEqual(h.sockets.length, 2);
  assert.strictEqual(h.last().url, GATEWAY_URL, 'a new session opens on the Gateway URL');
  h.last().hello();
  assert.deepStrictEqual(h.last().ops(), [2], 'a fresh identify, no resume');
  h.last().ready(1);
  assert.deepStrictEqual(h.states, ['up', 'reconnecting', 'up']);
});

test('Invalid Session that may be resumed waits and resumes', (t) => {
  const h = up(t, () => 0);
  h.last().deliver({ op: 9, d: true });
  assert.strictEqual(h.sockets[0].closedWith, RESUMING_CLOSE_CODE);
  t.mock.timers.tick(999);
  assert.strictEqual(h.sockets.length, 1);
  t.mock.timers.tick(1);
  assert.strictEqual(h.last().url, `${RESUME_URL}?v=10&encoding=json`);
  h.last().hello();
  assert.deepStrictEqual(h.last().sent, [{ op: 6, d: { token: TOKEN, session_id: 'session-1', seq: 1 } }]);
});

test('Invalid Session answering a Resume falls back to a fresh identify', (t) => {
  const h = up(t, () => 0);
  h.last().deliver({ op: 7 });
  h.last().hello();
  assert.deepStrictEqual(h.last().ops(), [6]);
  h.last().deliver({ op: 9, d: false });
  t.mock.timers.tick(1000);
  assert.strictEqual(h.last().url, GATEWAY_URL);
  h.last().hello();
  assert.deepStrictEqual(h.last().ops(), [2]);
  assert.deepStrictEqual(h.states, ['up', 'reconnecting']);
});

test('a socket lost to the network is retried with a growing wait and resumed, and an up resets the wait', (t) => {
  const h = up(t);
  h.last().ends(1006);
  assert.deepStrictEqual(h.states, ['up', 'reconnecting']);
  t.mock.timers.tick(999);
  assert.strictEqual(h.sockets.length, 1);
  t.mock.timers.tick(1);
  assert.strictEqual(h.sockets.length, 2);
  h.last().ends(1006);
  t.mock.timers.tick(1999);
  assert.strictEqual(h.sockets.length, 2, 'the second wait is twice the first');
  t.mock.timers.tick(1);
  assert.strictEqual(h.sockets.length, 3);
  assert.deepStrictEqual(h.states, ['up', 'reconnecting'], 'reconnecting is told once however many tries fail');
  assert.strictEqual(h.last().url, `${RESUME_URL}?v=10&encoding=json`);
  h.last().hello();
  assert.deepStrictEqual(h.last().ops(), [6]);
  h.last().deliver({ op: 0, t: 'RESUMED', s: 2, d: {} });
  assert.deepStrictEqual(h.states, ['up', 'reconnecting', 'up']);
  h.last().ends(1001);
  t.mock.timers.tick(1000);
  assert.strictEqual(h.sockets.length, 4, 'after an up the wait starts again at one second');
  assert.deepStrictEqual([0, 1, 2, 5, 6, 7, 20].map(retryDelay), [1000, 2000, 4000, 32000, 60000, 60000, 60000]);
});

test('a connection never up that cannot be opened is retried and reported reconnecting', (t) => {
  const h = harness(t);
  h.client.start();
  h.last().ends(1006);
  assert.deepStrictEqual(h.states, ['reconnecting']);
  t.mock.timers.tick(1000);
  assert.strictEqual(h.last().url, GATEWAY_URL, 'with no session yet the retry opens a new one');
  h.last().hello();
  assert.deepStrictEqual(h.last().ops(), [2]);
  h.last().ready();
  assert.deepStrictEqual(h.states, ['reconnecting', 'up']);
});

test('a socket factory that throws is retried like a lost socket', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let calls = 0;
  const sockets: FakeSocket[] = [];
  const client = new GatewayClient({
    token: TOKEN,
    socketFactory: (url) => {
      calls += 1;
      if (calls === 1) {
        throw new Error('no network');
      }
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
  });
  t.after(() => client.close());
  const states: GatewayState[] = [];
  client.onState((state) => states.push(state));
  client.start();
  assert.deepStrictEqual(states, ['reconnecting']);
  t.mock.timers.tick(1000);
  assert.strictEqual(sockets.length, 1);
});

test('the Gateway rejecting the token or the intents is refused, and nothing is retried', (t) => {
  for (const code of [4004, 4014, 4013, 4010, 4011, 4012]) {
    const h = up(t);
    h.last().ends(code);
    assert.deepStrictEqual(h.states, ['up', 'refused'], `close ${code}`);
    assert.strictEqual(h.client.state, 'refused');
    assert.strictEqual(h.client.connected, false);
    t.mock.timers.tick(10 * 60_000);
    assert.strictEqual(h.sockets.length, 1, `no retry after close ${code}`);
    h.client.close();
    t.mock.timers.reset();
  }
});

test('a refusal on the first connection is told, and a later start opens a new session', (t) => {
  const h = harness(t);
  h.client.start();
  h.last().hello();
  h.last().ends(4004);
  assert.deepStrictEqual(h.states, ['refused']);
  h.client.start();
  assert.strictEqual(h.sockets.length, 2);
  assert.strictEqual(h.last().url, GATEWAY_URL);
  h.last().hello();
  assert.deepStrictEqual(h.last().ops(), [2]);
  h.last().ready();
  assert.deepStrictEqual(h.states, ['refused', 'up']);
});

test('a close that ends the session reconnects with a fresh identify rather than a resume', (t) => {
  for (const code of [4007, 4009]) {
    const h = up(t);
    h.last().ends(code);
    assert.deepStrictEqual(h.states, ['up', 'reconnecting']);
    t.mock.timers.tick(1000);
    assert.strictEqual(h.last().url, GATEWAY_URL, `close ${code}`);
    h.last().hello();
    assert.deepStrictEqual(h.last().ops(), [2], `close ${code}`);
    h.client.close();
    t.mock.timers.reset();
  }
});

test('close ends the session with 1000, stops the heartbeat and every retry, and tells no listener', (t) => {
  const h = up(t);
  const socket = h.last();
  h.client.close();
  assert.strictEqual(socket.closedWith, ENDING_CLOSE_CODE);
  assert.strictEqual(ENDING_CLOSE_CODE, 1000);
  assert.deepStrictEqual(h.states, ['up']);
  assert.strictEqual(h.client.state, undefined);
  assert.strictEqual(h.client.connected, false);
  t.mock.timers.tick(10 * INTERVAL);
  assert.deepStrictEqual(socket.ops(), [2], 'no beat after the close');
  socket.ends(1000);
  assert.strictEqual(h.sockets.length, 1);
  assert.deepStrictEqual(h.states, ['up']);
  t.mock.timers.reset();

  const lost = up(t);
  lost.last().ends(1006);
  lost.client.close();
  t.mock.timers.tick(10 * 60_000);
  assert.strictEqual(lost.sockets.length, 1, 'a pending retry is dropped by the close');
});

test('a start on a running client opens nothing more', (t) => {
  const h = up(t);
  h.client.start();
  assert.strictEqual(h.sockets.length, 1);
});

test('dispatch listeners hear every event with its data, and a disposed listener hears nothing', (t) => {
  const h = harness(t);
  const heard: Array<[string, unknown]> = [];
  const listener = h.client.onDispatch((type, data) => heard.push([type, data]));
  const stateSeen: GatewayState[] = [];
  const stateListener = h.client.onState((state) => stateSeen.push(state));
  h.client.start();
  h.last().hello();
  h.last().ready();
  h.last().deliver({ op: 0, t: 'INTERACTION_CREATE', s: 2, d: { id: 'i-1' } });
  assert.deepStrictEqual(heard.map(([type]) => type), ['READY', 'INTERACTION_CREATE']);
  assert.deepStrictEqual(heard[1][1], { id: 'i-1' });
  listener.dispose();
  stateListener.dispose();
  h.last().deliver({ op: 0, t: 'MESSAGE_CREATE', s: 3, d: {} });
  h.last().ends(1006);
  assert.strictEqual(heard.length, 2);
  assert.deepStrictEqual(stateSeen, ['up']);
  assert.deepStrictEqual(h.states, ['up', 'reconnecting'], 'listeners still held are told');
});

test('frames that are not Gateway payloads are read past', (t) => {
  const h = harness(t);
  h.client.start();
  h.last().onmessage?.({ data: 'not json' });
  h.last().onmessage?.({ data: JSON.stringify({ t: 'READY' }) });
  h.last().onmessage?.({ data: 42 });
  assert.deepStrictEqual(h.last().sent, []);
  h.last().onmessage?.({ data: new TextEncoder().encode(JSON.stringify({ op: 10, d: { heartbeat_interval: INTERVAL } })) });
  assert.deepStrictEqual(h.last().ops(), [2], 'a binary frame holding JSON is read');
});

test('the default socket factory opens the global WebSocket on the URL', () => {
  const original = (globalThis as { WebSocket?: unknown }).WebSocket;
  const opened: string[] = [];
  class StandIn {
    constructor(url: string) {
      opened.push(url);
    }
  }
  (globalThis as { WebSocket?: unknown }).WebSocket = StandIn;
  try {
    const socket = defaultSocketFactory(GATEWAY_URL);
    assert.ok(socket instanceof StandIn);
    assert.deepStrictEqual(opened, [GATEWAY_URL]);
  } finally {
    (globalThis as { WebSocket?: unknown }).WebSocket = original;
  }
});
