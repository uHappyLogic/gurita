import { test } from 'node:test';
import * as assert from 'node:assert';
import type { DiscordRequestInit, DiscordResponse } from '../discordRest';
import {
  AUTHORIZE_URL,
  BOT_PERMISSIONS,
  MANAGE_ROLES,
  authorizationLink,
  botPermissions,
  folderCategoryName,
  readApplication,
  readServers,
  restFor,
} from '../discordSettings';

// What the Settings window's Discord section reads from Discord and composes, against a fake
// request function returning the replies each test scripts, so no network connection is opened.

/** A fake request function answering every request with `status` and `body`, recording each request. */
function scripted(status: number, body: unknown): { request: (url: string, init: DiscordRequestInit) => Promise<DiscordResponse>; sent: [string, DiscordRequestInit][] } {
  const sent: [string, DiscordRequestInit][] = [];
  return {
    sent,
    request: (url, init) => {
      sent.push([url, init]);
      return Promise.resolve({ status, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify(body)) });
    },
  };
}

test('the bot is asked for exactly the five bridge permissions, each by its Discord bit, neither Manage Roles nor Manage Threads among them', () => {
  assert.deepStrictEqual(
    BOT_PERMISSIONS.map(([name, bit]) => [name, bit.toString(2).length - 1]),
    [
      ['View Channels', 10],
      ['Send Messages', 11],
      ['Send Messages in Threads', 38],
      ['Embed Links', 14],
      ['Manage Channels', 4],
    ],
  );
  assert.strictEqual(botPermissions(), '274877926416', 'their sum, written in decimal digits');
  assert.strictEqual(BigInt(botPermissions()) & MANAGE_ROLES, 0n);
  assert.strictEqual(MANAGE_ROLES, 1n << 28n);
  assert.strictEqual(BigInt(botPermissions()) & (1n << 34n), 0n, 'Manage Threads is not asked for');
});

test("the authorization link is composed from the application's id, asking for the bot scope and the bridge permissions alone", () => {
  const link = new URL(authorizationLink('1100000000000000001'));
  assert.strictEqual(`${link.origin}${link.pathname}`, AUTHORIZE_URL);
  assert.deepStrictEqual([...link.searchParams.entries()], [
    ['client_id', '1100000000000000001'],
    ['scope', 'bot'],
    ['permissions', '274877926416'],
  ]);
});

test('the application is read with the token from /applications/@me, and a refusal comes back named', async () => {
  const ok = scripted(200, { id: '11', name: 'Gurita bridge', flags: 0 });
  assert.deepStrictEqual(await readApplication(restFor('tok', ok.request)), { ok: true, value: { id: '11', name: 'Gurita bridge' } });
  assert.deepStrictEqual(ok.sent.map(([url, init]) => [url, init.method, init.headers.Authorization]), [
    ['https://discord.com/api/v10/applications/@me', 'GET', 'Bot tok'],
  ]);

  const refused = await readApplication(restFor('tok', scripted(401, { message: '401: Unauthorized', code: 0 }).request));
  assert.ok(!refused.ok);
  assert.strictEqual(refused.refusal.text, 'Discord refused to read the application the token belongs to: 401 401: Unauthorized (0).');

  const unread = await readApplication(restFor('tok', scripted(200, { name: 'no id' }).request));
  assert.ok(!unread.ok, 'a reply holding no id is not taken');
});

test('the servers the bot was added to are read from /users/@me/guilds in their order, an entry in no form passed over', async () => {
  const ok = scripted(200, [{ id: '1', name: 'Home lab' }, { id: 2, name: 'bad' }, { id: '3', name: 'Work' }]);
  assert.deepStrictEqual(await readServers(restFor('tok', ok.request)), {
    ok: true,
    value: [
      { id: '1', name: 'Home lab' },
      { id: '3', name: 'Work' },
    ],
  });
  assert.strictEqual(ok.sent[0][0], 'https://discord.com/api/v10/users/@me/guilds');
  const refused = await readServers(restFor('tok', scripted(403, { message: 'Missing Access', code: 50001 }).request));
  assert.ok(!refused.ok);
  assert.strictEqual(refused.refusal.text, 'Discord refused to list the servers the bot was added to: 403 Missing Access (50001).');
});

test("the category stands on the project folder's name, cut to 100 characters, and on none with no folder", () => {
  assert.strictEqual(folderCategoryName('/home/x/gurita'), 'gurita');
  assert.strictEqual(folderCategoryName(`/home/x/${'é'.repeat(120)}`), 'é'.repeat(100));
  assert.strictEqual(folderCategoryName(undefined), undefined);
});
