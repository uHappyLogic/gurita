import { test, type TestContext } from 'node:test';
import * as assert from 'node:assert';
import { CONNECTION_WAIT_MS, bridgeClient, bridgeState, closeBridge, onBridgeDispatch, onBridgeState, openBridge, settled } from '../discordBridge';
import { ENDING_CLOSE_CODE, GATEWAY_URL } from '../discordGateway';

// The window's bridge connection against a fake global `WebSocket`, the one the Gateway client
// opens by default: each socket made is recorded, a test delivers the Gateway's messages to it, and
// `node:test`'s mock timers drive the wait, so no network connection is opened.

class FakeSocket {
  static made: FakeSocket[] = [];
  readonly sent: { op: number; d: any }[] = [];
  closedWith: number | undefined;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.made.push(this);
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }

  close(code?: number): void {
    this.closedWith = code;
  }

  deliver(payload: object): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  /** Hello, then READY once identify is sent. */
  comeUp(): void {
    this.deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
    this.deliver({ op: 0, t: 'READY', s: 1, d: { session_id: 'session', resume_gateway_url: 'wss://resume.example' } });
  }
}

(globalThis as { WebSocket: unknown }).WebSocket = FakeSocket;

function fresh(t: TestContext): void {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  FakeSocket.made.length = 0;
  t.after(() => closeBridge());
}

test('the bridge opens one Gateway session under the token, kept by a second opening under the same token and closed by closeBridge', async (t) => {
  fresh(t);
  const client = openBridge('token-a');
  assert.strictEqual(bridgeClient(), client);
  assert.deepStrictEqual(FakeSocket.made.map((each) => each.url), [GATEWAY_URL]);
  const waiting = settled(client);
  FakeSocket.made[0].comeUp();
  assert.strictEqual(await waiting, 'up');
  assert.strictEqual(FakeSocket.made[0].sent[0].d.token, 'token-a', 'identify carries the token');

  assert.strictEqual(openBridge('token-a'), client, 'the client standing is kept');
  assert.strictEqual(FakeSocket.made.length, 1, 'and no second session is opened');
  assert.strictEqual(await settled(client), 'up', 'a client already up answers at once');

  const replaced = openBridge('token-b');
  assert.notStrictEqual(replaced, client);
  assert.strictEqual(FakeSocket.made[0].closedWith, ENDING_CLOSE_CODE, 'a changed token closes the old session');
  assert.strictEqual(FakeSocket.made.length, 2);

  closeBridge();
  assert.strictEqual(bridgeClient(), undefined);
  assert.strictEqual(FakeSocket.made[1].closedWith, ENDING_CLOSE_CODE, 'the bot goes offline');
});

test('waiting on the connection answers refused when Discord rejects the token, and a refused client is opened afresh', async (t) => {
  fresh(t);
  const client = openBridge('token-a');
  const waiting = settled(client);
  FakeSocket.made[0].onclose?.({ code: 4004 });
  assert.strictEqual(await waiting, 'refused');
  const again = openBridge('token-a');
  assert.notStrictEqual(again, client, 'a repeated opening after a refusal tries again');
  assert.strictEqual(FakeSocket.made.length, 2);
});

test('waiting on the connection answers timeout when it neither comes up nor is refused in time', async (t) => {
  fresh(t);
  const client = openBridge('token-a');
  let answer: string | undefined;
  void settled(client).then((each) => (answer = each));
  t.mock.timers.tick(CONNECTION_WAIT_MS - 1);
  await Promise.resolve();
  assert.strictEqual(answer, undefined);
  t.mock.timers.tick(1);
  await Promise.resolve();
  assert.strictEqual(answer, 'timeout');
});

test("the bridge's state is told on each change its client's events show, none once closed or replaced, and a replaced client's events are told no more", (t) => {
  fresh(t);
  const told: (string | undefined)[] = [];
  const listening = onBridgeState((state) => told.push(state));
  t.after(() => listening.dispose());
  assert.strictEqual(bridgeState(), undefined, 'no state while no bridge stands');
  openBridge('token-a');
  assert.deepStrictEqual(told, [], 'a client that has told nothing yet tells nothing');
  const first = FakeSocket.made[0];
  first.comeUp();
  assert.deepStrictEqual(told, ['up']);
  assert.strictEqual(bridgeState(), 'up');
  openBridge('token-a');
  assert.deepStrictEqual(told, ['up'], 'a second opening under the same token tells nothing');
  first.onclose?.({ code: 1006 });
  assert.deepStrictEqual(told, ['up', 'reconnecting']);
  openBridge('token-b');
  assert.deepStrictEqual(told, ['up', 'reconnecting', undefined], 'a changed token closes the old client, its state taken away');
  first.comeUp();
  assert.deepStrictEqual(told, ['up', 'reconnecting', undefined], "the replaced client's events are told no more");
  const second = FakeSocket.made[FakeSocket.made.length - 1];
  second.deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
  second.onclose?.({ code: 4004 });
  assert.deepStrictEqual(told, ['up', 'reconnecting', undefined, 'refused']);
  closeBridge();
  assert.deepStrictEqual(told, ['up', 'reconnecting', undefined, 'refused', undefined]);
  closeBridge();
  assert.deepStrictEqual(told, ['up', 'reconnecting', undefined, 'refused', undefined], 'a bridge already closed tells nothing');
});

test("each dispatch of the standing client is relayed to the bridge's dispatch listeners, an interaction's among them, and none once the bridge is closed", (t) => {
  fresh(t);
  const heard: [string, unknown][] = [];
  const listening = onBridgeDispatch((type, data) => heard.push([type, data]));
  t.after(() => listening.dispose());
  openBridge('token-a');
  FakeSocket.made[0].comeUp();
  FakeSocket.made[0].deliver({ op: 0, t: 'INTERACTION_CREATE', s: 2, d: { id: 'click' } });
  assert.deepStrictEqual(heard.map(([type]) => type), ['READY', 'INTERACTION_CREATE']);
  assert.deepStrictEqual(heard[1][1], { id: 'click' });

  openBridge('token-b');
  FakeSocket.made[1].comeUp();
  FakeSocket.made[1].deliver({ op: 0, t: 'INTERACTION_CREATE', s: 2, d: { id: 'second' } });
  assert.deepStrictEqual(heard.at(-1), ['INTERACTION_CREATE', { id: 'second' }], 'a client opened under another token is relayed too');

  const before = heard.length;
  const closed = FakeSocket.made[1];
  closeBridge();
  closed.deliver({ op: 0, t: 'INTERACTION_CREATE', s: 3, d: { id: 'late' } });
  assert.strictEqual(heard.length, before, 'nothing is relayed once the bridge is closed');
});
