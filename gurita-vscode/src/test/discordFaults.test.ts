import { test } from 'node:test';
import * as assert from 'node:assert';
import { FaultTeller, FaultWatch, RefusalTeller, faultsOf } from '../discordFaults';
import { DiscordRefusal, DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';

// The faults behind the refusals the Discord bridge meets, against a scripted server read: each
// refusal is made as the request layer makes it, and the one request `faultsOf` sends, the server's
// read, is answered by a fake request function. No network connection is opened.

const SERVER = '2200000000000000002';
const CATEGORY = '4400000000000000004';
const IDS = { serverId: SERVER, categoryId: CATEGORY };

/** A request layer whose server read answers `status`, recording each route it was sent. */
function serverAnswering(status: number, sent: string[] = []): DiscordRest {
  return new DiscordRest({
    token: 'bot-token',
    request: async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
      sent.push(`${init.method} ${url.slice('https://discord.com/api/v10'.length)}`);
      return { status, headers: { get: () => null }, text: () => Promise.resolve(status === 200 ? '{"id":"1"}' : '{"message":"Missing Access","code":50001}') };
    },
  });
}

const forbidden = new DiscordRefusal(403, 'POST', '/channels/5/messages', 'post the goal', 50013, 'Missing Permissions');
const categoryGone = new DiscordRefusal(404, 'GET', `/channels/${CATEGORY}`, "read the category's permission overwrites", 10003, 'Unknown Channel');
const messageGone = new DiscordRefusal(404, 'PATCH', '/channels/5/messages/6', 'edit the status message', 10008, 'Unknown Message');
const repairFailed = new DiscordRefusal(500, 'POST', '/channels/5/messages', 'post the goal', undefined, 'Internal Server Error', true);
const serverError = new DiscordRefusal(500, 'POST', '/channels/5/messages', 'post the status message', undefined, 'Internal Server Error');

test('a 403 is a refused permission while the server reads and the bot removed while it does not, a deleted category its own fault, a refused repair its own, and a 404 or an ordinary refusal none', async () => {
  const sent: string[] = [];
  const kept = await faultsOf([forbidden, forbidden, categoryGone, messageGone, repairFailed, serverError], IDS, serverAnswering(200, sent));
  assert.deepStrictEqual(
    kept.faults.map((fault) => [fault.kind, fault.refusal]),
    [
      ['permission', forbidden],
      ['category', categoryGone],
      ['repair', repairFailed],
    ],
    'each fault once, with the first refusal met of it',
  );
  assert.deepStrictEqual(sent, [`GET /guilds/${SERVER}`], 'the server is read once');
  assert.deepStrictEqual([...kept.texts.keys()].sort(), [forbidden.text, categoryGone.text, repairFailed.text].sort(), 'the refusals sorted into a fault, by their line, an equal line once');
  assert.ok(!kept.texts.has(messageGone.text) && !kept.texts.has(serverError.text), 'a 404 and an ordinary refusal belong to no fault');

  const removed = await faultsOf([forbidden, new DiscordRefusal(404, 'POST', `/guilds/${SERVER}/channels`, 'create a channel', 10004, 'Unknown Guild')], IDS, serverAnswering(403));
  assert.deepStrictEqual(removed.faults.map((fault) => fault.kind), ['removed'], 'one fault for every refusal of the server');

  const none: string[] = [];
  assert.deepStrictEqual((await faultsOf([messageGone, serverError], IDS, serverAnswering(200, none))).faults, []);
  assert.deepStrictEqual(none, [], 'no server read where no refusal asks for it');
});

test('a fault is told once until a drain that landed a request meets none of it, and every fault again at a setup', () => {
  const teller = new FaultTeller();
  const permission = { kind: 'permission' as const, refusal: forbidden };
  assert.deepStrictEqual(teller.take([permission], true), [permission]);
  assert.deepStrictEqual(teller.take([permission], true), [], 'met again, not told again');
  assert.deepStrictEqual(teller.take([], false), [], 'a drain that landed nothing forgets nothing');
  assert.deepStrictEqual(teller.take([permission], true), []);
  assert.deepStrictEqual(teller.take([permission], true, true), [permission], 'a setup tells it again');
  assert.deepStrictEqual(teller.take([], true), [], 'a drain that landed a request and met none of it forgets it');
  assert.deepStrictEqual(teller.take([permission], true), [permission], 'so it is told when met again');
});

test('any other refusal is told once until a keeping meets it no more, and every one again at a setup', () => {
  const teller = new RefusalTeller();
  const alpha = { mission: 'mission_alpha/', text: 'Discord refused to edit the post.' };
  const beta = { ...alpha, mission: 'mission_beta/' };
  assert.deepStrictEqual(teller.take([alpha, alpha]), [alpha], 'met twice in one keeping, told once');
  assert.deepStrictEqual(teller.take([alpha, beta]), [beta], 'another mission met with the same refusal is told, the first not again');
  assert.deepStrictEqual(teller.take([alpha, beta], true), [alpha, beta], 'a setup tells every one again');
  assert.deepStrictEqual(teller.take([beta]), []);
  assert.deepStrictEqual(teller.take([alpha, beta]), [alpha], 'one the keeping before did not meet is told when met again');
  const spark = { idea: 'ideas/spark/', text: alpha.text };
  assert.deepStrictEqual(teller.take([alpha, beta, spark, spark]), [spark], "an idea's is told once alike");
});

test('the watch collects what the request layer meets, its repair view included, until drained', async () => {
  const watch = new FaultWatch();
  let status = 200;
  const rest = new DiscordRest({
    token: 'bot-token',
    watch,
    request: async (): Promise<DiscordResponse> => ({ status, headers: { get: () => null }, text: () => Promise.resolve('{}') }),
  });
  await rest.read('/channels/5', 'read');
  status = 500;
  const refused = await rest.forRepair().post('/channels/5/messages', {}, 'post anew');
  assert.ok(!refused.ok && refused.refusal.repair, "a repair view's refusal says it was a repair's");
  const drained = watch.drain();
  assert.strictEqual(drained.landed, true);
  assert.deepStrictEqual(drained.refused.map((each) => [each.status, each.repair]), [[500, true]]);
  assert.deepStrictEqual(watch.drain(), { refused: [], landed: false }, 'drained once');
});
