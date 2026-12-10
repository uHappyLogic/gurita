import { test, type TestContext } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  API_BASE,
  ARCHIVED_THREAD,
  DEFAULT_RETRY_MS,
  DiscordRefusal,
  type DiscordRequestInit,
  type DiscordResponse,
  DiscordRest,
  SUPPRESS_NOTIFICATIONS,
  USER_AGENT,
  defaultRequest,
  retryAfterMs,
} from '../discordRest';

// The Discord bridge's request layer against a fake request function: each test scripts the
// HTTP replies the fake returns and reads every request it was handed, `node:test`'s mock timers
// driving `retry_after`, so nothing waits and no network connection is opened.

const TOKEN = 'bot-token';

interface Reply {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

interface Call {
  url: string;
  init: DiscordRequestInit;
}

function response(reply: Reply): DiscordResponse {
  const headers = new Map(Object.entries(reply.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  return {
    status: reply.status,
    headers: { get: (name) => headers.get(name.toLowerCase()) ?? null },
    text: async () =>
      reply.body === undefined ? '' : typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body),
  };
}

/** A layer whose request function answers each call with the next scripted reply, in order. */
function scripted(replies: Reply[]): { rest: DiscordRest; calls: Call[] } {
  const calls: Call[] = [];
  const queue = [...replies];
  const rest = new DiscordRest({
    token: TOKEN,
    request: async (url, init) => {
      calls.push({ url, init });
      const next = queue.shift();
      assert.ok(next, `no reply scripted for ${init.method} ${url}`);
      return response(next);
    },
  });
  return { rest, calls };
}

/** Lets every pending promise settle without moving the mocked clock. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function mockTimers(t: TestContext): void {
  t.mock.timers.enable({ apis: ['setTimeout'] });
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordRest.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('every request goes out under the bot token to API version 10', async () => {
  const { rest, calls } = scripted([
    { status: 200, body: { id: '1' } },
    { status: 200, body: { id: '2' } },
    { status: 200, body: { id: '3' } },
    { status: 204 },
    { status: 204 },
  ]);
  await rest.read('/applications/@me', 'read the application');
  await rest.post('/channels/10/messages', { content: 'hi' }, 'post the status message');
  await rest.edit('/channels/10/messages/20', { content: 'hello' }, 'edit the status message');
  await rest.pin('10', '20', 'pin the status message');
  await rest.remove('/channels/10', 'remove the mission channel');
  assert.strictEqual(API_BASE, 'https://discord.com/api/v10');
  assert.deepStrictEqual(
    calls.map((call) => [call.init.method, call.url]),
    [
      ['GET', `${API_BASE}/applications/@me`],
      ['POST', `${API_BASE}/channels/10/messages`],
      ['PATCH', `${API_BASE}/channels/10/messages/20`],
      ['PUT', `${API_BASE}/channels/10/messages/pins/20`],
      ['DELETE', `${API_BASE}/channels/10`],
    ],
  );
  for (const call of calls) {
    assert.strictEqual(call.init.headers.Authorization, `Bot ${TOKEN}`);
    assert.strictEqual(call.init.headers['User-Agent'], USER_AGENT);
  }
  assert.match(USER_AGENT, /^DiscordBot \(\S+, \S+\)$/);
});

test('a body is sent as JSON and a request with none sends no body', async () => {
  const { rest, calls } = scripted([{ status: 200, body: { id: '1' } }, { status: 200, body: {} }]);
  await rest.post('/guilds/1/channels', { name: 'hi', type: 0 }, 'create a channel');
  await rest.read('/channels/10', 'read the channel');
  assert.strictEqual(calls[0].init.headers['Content-Type'], 'application/json');
  assert.deepStrictEqual(JSON.parse(calls[0].init.body ?? ''), { name: 'hi', type: 0 });
  assert.strictEqual(calls[1].init.body, undefined);
  assert.strictEqual(calls[1].init.headers['Content-Type'], undefined);
});

test('a message posted into a channel or a thread mentioning no user is posted silently, beside any flag it holds, while one naming users in its allowed mentions, an edit, an interaction\'s answer, and any other post are sent as given', async () => {
  const replies = Array.from({ length: 8 }, () => ({ status: 200, body: { id: '1' } }));
  const { rest, calls } = scripted(replies);
  const sent = (index: number): unknown => JSON.parse(calls[index].init.body ?? '');
  await rest.post('/channels/10/messages', { content: 'hi', allowed_mentions: { parse: [] } }, 'post a message');
  await rest.post('/channels/10/messages', { content: 'hi', flags: 4, allowed_mentions: { parse: [], users: [] } }, 'post a message');
  await rest.post('/channels/10/messages', { content: '<@7> hi', allowed_mentions: { parse: [], users: ['7'] } }, 'post a mention');
  await rest.edit('/channels/10/messages/1', { content: 'hi', allowed_mentions: { parse: [] } }, 'edit a message');
  await rest.post('/interactions/5/tok/callback', { type: 4, data: { content: 'hi', flags: 64 } }, 'answer a click');
  await rest.post('/webhooks/6/tok', { content: 'hi', flags: 64 }, 'continue the answer');
  await rest.post('/channels/10/messages/1/threads', { name: 'Derive tasks' }, 'start a thread');
  await rest.post('/guilds/1/channels', { name: 'parser' }, 'create a channel');
  assert.strictEqual(SUPPRESS_NOTIFICATIONS, 4096);
  assert.deepStrictEqual(sent(0), { content: 'hi', allowed_mentions: { parse: [] }, flags: SUPPRESS_NOTIFICATIONS });
  assert.deepStrictEqual(sent(1), { content: 'hi', flags: 4 | SUPPRESS_NOTIFICATIONS, allowed_mentions: { parse: [], users: [] } });
  assert.deepStrictEqual(sent(2), { content: '<@7> hi', allowed_mentions: { parse: [], users: ['7'] } });
  assert.deepStrictEqual(sent(3), { content: 'hi', allowed_mentions: { parse: [] } });
  assert.deepStrictEqual(sent(4), { type: 4, data: { content: 'hi', flags: 64 } });
  assert.deepStrictEqual(sent(5), { content: 'hi', flags: 64 });
  assert.deepStrictEqual(sent(6), { name: 'Derive tasks' });
  assert.deepStrictEqual(sent(7), { name: 'parser' });
});

test('a forum post is started with its first message, tags, and archive time in one request, silently where the message mentions no one', async () => {
  const { rest, calls } = scripted([
    { status: 201, body: { id: '50', message: { id: '50' } } },
    { status: 201, body: { id: '51' } },
    { status: 201, body: { id: '52' } },
  ]);
  const sent = (index: number): unknown => JSON.parse(calls[index].init.body ?? '');
  const message = { content: 'Idle', embeds: [{ description: 'The goal' }], allowed_mentions: { parse: [] } };
  const started = await rest.startPost('30', { name: 'Parser', message, tags: ['4'], archiveMinutes: 10080 }, 'make the post');
  assert.deepStrictEqual(started, { ok: true, status: 201, data: { id: '50', message: { id: '50' } } });
  assert.deepStrictEqual([calls[0].init.method, calls[0].url], ['POST', `${API_BASE}/channels/30/threads`]);
  assert.deepStrictEqual(sent(0), {
    name: 'Parser',
    message: { ...message, flags: SUPPRESS_NOTIFICATIONS },
    applied_tags: ['4'],
    auto_archive_duration: 10080,
  });
  await rest.startPost('31', { name: 'Parser', message: { content: 'Done', flags: 4 } }, 'make the finished post');
  assert.deepStrictEqual(sent(1), { name: 'Parser', message: { content: 'Done', flags: 4 | SUPPRESS_NOTIFICATIONS } });
  const mention = { content: '<@7> hi', allowed_mentions: { parse: [], users: ['7'] } };
  await rest.startPost('31', { name: 'Parser', message: mention }, 'make a mentioning post');
  assert.deepStrictEqual(sent(2), { name: 'Parser', message: mention });
});

test('a post is edited, tagged, reopened with its tags, and removed by its one id, no request naming it', async () => {
  const { rest, calls } = scripted([
    { status: 200, body: { id: '50' } },
    { status: 200, body: { id: '50' } },
    { status: 200, body: { id: '50' } },
    { status: 200, body: { id: '50' } },
  ]);
  await rest.editFirstMessage('50', { content: 'Running' }, 'edit the status message');
  await rest.setTags('50', ['5'], 'tag the post');
  await rest.reopenPost('50', ['6'], 'reopen the post');
  await rest.reopenPost('50', undefined, 'reopen the post');
  await rest.removePost('50', 'remove the post');
  assert.deepStrictEqual(
    calls.map((call) => [call.init.method, call.url, call.init.body === undefined ? undefined : JSON.parse(call.init.body)]),
    [
      ['PATCH', `${API_BASE}/channels/50/messages/50`, { content: 'Running' }],
      ['PATCH', `${API_BASE}/channels/50`, { applied_tags: ['5'] }],
      ['PATCH', `${API_BASE}/channels/50`, { archived: false, applied_tags: ['6'] }],
      ['PATCH', `${API_BASE}/channels/50`, { archived: false }],
      ['DELETE', `${API_BASE}/channels/50`, undefined],
    ],
  );
});

test('an archived post refuses an edit and a tag, each handed back as archived with nothing reopened by the layer, until it is reopened', async () => {
  const archived = { status: 400, body: { message: 'Thread is archived', code: ARCHIVED_THREAD } };
  const { rest, calls } = scripted([archived, archived, { status: 200, body: { id: '50' } }, { status: 200, body: { id: '50' } }]);
  const edited = await rest.editFirstMessage('50', { content: 'Running' }, 'edit the status message');
  const tagged = await rest.setTags('50', ['5'], 'tag the post');
  assert.strictEqual(calls.length, 2, 'neither refusal is retried or answered by a reopening');
  assert.ok(!edited.ok && edited.refusal.archived);
  assert.ok(!edited.ok && edited.refusal.text === 'Discord refused to edit the status message: 400 Thread is archived (50083).');
  assert.ok(!tagged.ok && tagged.refusal.archived && !tagged.refusal.missing && !tagged.refusal.forbidden);
  assert.strictEqual((await rest.reopenPost('50', ['5'], 'reopen the post')).ok, true);
  assert.strictEqual((await rest.editFirstMessage('50', { content: 'Running' }, 'edit the status message')).ok, true);
});

test('every forum request hands its refusal back to the caller, sent once, and through the repair view marked as a repair\'s', async () => {
  const gone = { status: 404, body: { message: 'Unknown Channel', code: 10003 } };
  const denied = { status: 403, body: { message: 'Missing Permissions', code: 50013 } };
  const { rest, calls } = scripted([denied, gone, gone, gone, gone, denied]);
  const replies = [
    await rest.startPost('30', { name: 'Parser', message: { content: 'Idle' } }, 'make the post'),
    await rest.editFirstMessage('50', { content: 'Idle' }, 'edit the status message'),
    await rest.setTags('50', ['5'], 'tag the post'),
    await rest.reopenPost('50', ['5'], 'reopen the post'),
    await rest.removePost('50', 'remove the post'),
    await rest.forRepair().startPost('30', { name: 'Parser', message: { content: 'Idle' } }, 'make the post anew'),
  ];
  assert.strictEqual(calls.length, 6);
  assert.deepStrictEqual(
    replies.map((reply) => (reply.ok ? undefined : [reply.refusal.what, reply.refusal.status, reply.refusal.archived, reply.refusal.repair])),
    [
      ['make the post', 403, false, false],
      ['edit the status message', 404, false, false],
      ['tag the post', 404, false, false],
      ['reopen the post', 404, false, false],
      ['remove the post', 404, false, false],
      ['make the post anew', 403, false, true],
    ],
  );
});

test('a success comes back with its status and parsed data, a 204 with none', async () => {
  const { rest } = scripted([{ status: 201, body: { id: '99', name: 'finished-missions' } }, { status: 204 }]);
  const created = await rest.post('/guilds/1/channels', { name: 'finished-missions' }, 'create finished-missions');
  assert.deepStrictEqual(created, { ok: true, status: 201, data: { id: '99', name: 'finished-missions' } });
  const pinned = await rest.pin('10', '20', 'pin the goal');
  assert.deepStrictEqual(pinned, { ok: true, status: 204, data: undefined });
});

test('a 429 is waited out for its retry_after and the same request sent again', async (t) => {
  mockTimers(t);
  const { rest, calls } = scripted([
    { status: 429, body: { message: 'You are being rate limited.', retry_after: 2.5, global: false } },
    { status: 200, body: { id: '77' } },
  ]);
  const pending = rest.post('/channels/10/messages', { content: 'hi' }, 'post a message');
  await settle();
  assert.strictEqual(calls.length, 1);
  t.mock.timers.tick(2499);
  await settle();
  assert.strictEqual(calls.length, 1, 'not sent again before retry_after has passed');
  t.mock.timers.tick(1);
  await settle();
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[1], calls[0], 'the same request is sent again');
  assert.deepStrictEqual(await pending, { ok: true, status: 200, data: { id: '77' } });
});

test('a 429 repeated is waited out each time until the request goes through', async (t) => {
  mockTimers(t);
  const { rest, calls } = scripted([
    { status: 429, body: { retry_after: 1 } },
    { status: 429, body: { retry_after: 0.25, global: true } },
    { status: 204 },
  ]);
  const pending = rest.remove('/channels/10/messages/20', 'remove a message');
  await settle();
  t.mock.timers.tick(1000);
  await settle();
  assert.strictEqual(calls.length, 2);
  t.mock.timers.tick(250);
  await settle();
  assert.strictEqual(calls.length, 3);
  assert.deepStrictEqual(await pending, { ok: true, status: 204, data: undefined });
});

test('a 429 with no retry_after in its body waits for its Retry-After header', async (t) => {
  mockTimers(t);
  const { rest, calls } = scripted([
    { status: 429, body: 'rate limited', headers: { 'Retry-After': '3' } },
    { status: 200, body: {} },
  ]);
  const pending = rest.read('/channels/10', 'read the channel');
  await settle();
  t.mock.timers.tick(2999);
  await settle();
  assert.strictEqual(calls.length, 1);
  t.mock.timers.tick(1);
  await settle();
  assert.strictEqual(calls.length, 2);
  assert.strictEqual((await pending).ok, true);
});

test('the wait a 429 asks for is read from its body, then its header, else a second', () => {
  assert.strictEqual(retryAfterMs({ retry_after: 0.3341 }, '9'), 335);
  assert.strictEqual(retryAfterMs({ message: 'limited' }, '2'), 2000);
  assert.strictEqual(retryAfterMs(undefined, null), DEFAULT_RETRY_MS);
  assert.strictEqual(retryAfterMs({ retry_after: -1 }, null), DEFAULT_RETRY_MS);
  assert.strictEqual(DEFAULT_RETRY_MS, 1000);
});

test('a 403 comes back as a refusal naming what was refused, not retried', async (t) => {
  mockTimers(t);
  const { rest, calls } = scripted([{ status: 403, body: { message: 'Missing Permissions', code: 50013 } }]);
  const reply = await rest.pin('10', '20', 'pin the status message');
  assert.strictEqual(calls.length, 1);
  t.mock.timers.tick(60_000);
  await settle();
  assert.strictEqual(calls.length, 1, 'a refusal is never sent again');
  assert.strictEqual(reply.ok, false);
  if (reply.ok) {
    return;
  }
  const refusal = reply.refusal;
  assert.ok(refusal instanceof DiscordRefusal);
  assert.strictEqual(refusal.status, 403);
  assert.strictEqual(refusal.method, 'PUT');
  assert.strictEqual(refusal.route, '/channels/10/messages/pins/20');
  assert.strictEqual(refusal.what, 'pin the status message');
  assert.strictEqual(refusal.code, 50013);
  assert.strictEqual(refusal.message, 'Missing Permissions');
  assert.strictEqual(refusal.forbidden, true);
  assert.strictEqual(refusal.missing, false);
  assert.strictEqual(refusal.text, 'Discord refused to pin the status message: 403 Missing Permissions (50013).');
});

test('a 404 comes back as a refusal naming what was refused, not retried', async (t) => {
  mockTimers(t);
  const { rest, calls } = scripted([{ status: 404, body: { message: 'Unknown Message', code: 10008 } }]);
  const reply = await rest.edit('/channels/10/messages/20', { content: 'x' }, 'edit the status message');
  t.mock.timers.tick(60_000);
  await settle();
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(reply.ok, false);
  if (reply.ok) {
    return;
  }
  assert.strictEqual(reply.refusal.status, 404);
  assert.strictEqual(reply.refusal.method, 'PATCH');
  assert.strictEqual(reply.refusal.code, 10008);
  assert.strictEqual(reply.refusal.missing, true);
  assert.strictEqual(reply.refusal.forbidden, false);
  assert.strictEqual(reply.refusal.text, 'Discord refused to edit the status message: 404 Unknown Message (10008).');
});

test('a 404 that follows a waited-out 429 comes back as the refusal', async (t) => {
  mockTimers(t);
  const { rest, calls } = scripted([
    { status: 429, body: { retry_after: 1 } },
    { status: 404, body: { message: 'Unknown Channel', code: 10003 } },
  ]);
  const pending = rest.post('/channels/10/messages', { content: 'hi' }, 'post into the mission channel');
  await settle();
  t.mock.timers.tick(1000);
  const reply = await pending;
  assert.strictEqual(calls.length, 2);
  assert.ok(!reply.ok && reply.refusal.missing);
  assert.ok(!reply.ok && reply.refusal.text === 'Discord refused to post into the mission channel: 404 Unknown Channel (10003).');
});

test('a refusal with no JSON body still names its status', async () => {
  const { rest } = scripted([{ status: 404, body: 'Not Found' }]);
  const reply = await rest.read('/channels/10', 'read the category');
  assert.ok(!reply.ok);
  if (!reply.ok) {
    assert.strictEqual(reply.refusal.code, undefined);
    assert.strictEqual(reply.refusal.text, 'Discord refused to read the category: 404.');
  }
});

test('a request that never reaches Discord comes back as a refusal, not thrown', async () => {
  const rest = new DiscordRest({
    token: TOKEN,
    request: async () => {
      throw new Error('getaddrinfo ENOTFOUND discord.com');
    },
  });
  const reply = await rest.read('/applications/@me', 'read the application');
  assert.ok(!reply.ok);
  if (!reply.ok) {
    assert.strictEqual(reply.refusal.status, 0);
    assert.strictEqual(
      reply.refusal.text,
      'Discord could not be reached to read the application: getaddrinfo ENOTFOUND discord.com.',
    );
  }
});

test('the default request function is the global fetch', async () => {
  const original = globalThis.fetch;
  const handed: Array<[unknown, unknown]> = [];
  globalThis.fetch = (async (url: unknown, init: unknown) => {
    handed.push([url, init]);
    return response({ status: 200, body: { id: '5' } });
  }) as typeof fetch;
  try {
    const reply = await new DiscordRest({ token: TOKEN }).read('/users/@me', 'read the bot');
    assert.deepStrictEqual(reply, { ok: true, status: 200, data: { id: '5' } });
    assert.strictEqual(handed.length, 1);
    assert.strictEqual(handed[0][0], `${API_BASE}/users/@me`);
    const init = { method: 'GET' as const, headers: {} };
    await defaultRequest('https://example.invalid/', init);
    assert.deepStrictEqual(handed[1], ['https://example.invalid/', init]);
  } finally {
    globalThis.fetch = original;
  }
});
