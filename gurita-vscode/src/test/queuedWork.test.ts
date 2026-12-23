import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Queue } from '../queue';
import { WAIT_GONE, heldCause, heldMessage, holdsToTell, queuedWork, rowHold, setHeld } from '../queuedWork';
import { queueOf } from './shortQueue';

// What a side-bar row and a page tell of the queue: the count, the list, and the line on the next action.

/** What `queue` holds waiting for its first row's mission. */
const first = (queue: Queue) => queuedWork(queue, { kind: 'mission', path: 'mission_0/' });
/** The line's last part, what the next action waits for. */
const waits = (queue: Queue) => first(queue)?.line.split(' · ').at(-1);

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queuedWork.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a mission or an idea with no row, or with no action waiting in it, has nothing to tell', () => {
  for (const queue of [queueOf(), queueOf(''), queueOf('a1:done a2:running'), queueOf('a1:stopped'), queueOf('a1:skipped')]) {
    assert.strictEqual(first(queue), undefined);
  }
  assert.strictEqual(queuedWork(queueOf('a1'), { kind: 'idea', path: 'mission_0/' }), undefined, 'a row of the other kind is not its own');
});

test('the waiting actions alone are counted and listed in their order, and the line names the first with how many stand behind it', () => {
  const work = first(queueOf('a1:done a2:running a3 a4 a5'));
  assert.strictEqual(work?.count, '3 queued');
  assert.deepStrictEqual(work.list, ['Queued actions: 3', '1. Recipe a3', '2. Recipe a4', '3. Recipe a5']);
  assert.strictEqual(work.line, 'Next in the queue: Recipe a3 · 2 behind it · waits for the running Recipe a2');
  assert.strictEqual(first(queueOf('a1'))?.line, 'Next in the queue: Recipe a1 · none behind it · starts as soon as it can');
});

test('an action is named as its button is, with its subject on one line', () => {
  const queue = queueOf('a1');
  const run = { kind: 'recipe', recipe: 'answer-open-question', variant: 'default' } as const;
  const values = { 'Short Title': 'Page order', 'answer text': 'By\ntopic' };
  const work = first({ ...queue, rows: [{ ...queue.rows[0], actions: [{ ...queue.rows[0].actions[0], run, values }] }] });
  assert.strictEqual(work?.list[1], '1. Answer (Page order)');
  assert.ok(work.line.startsWith('Next in the queue: Answer (Page order) · '), work.line);
});

test('the line names everything the next action waits for: a run or a stopped action ahead, the action of another row, and the pause', () => {
  assert.strictEqual(waits(queueOf('a1:stopped a2')), 'waits for the stopped Recipe a1');
  assert.strictEqual(waits(queueOf('a1>b1', 'b1')), 'waits for Recipe b1 of Mission 1');
  assert.strictEqual(waits(queueOf('a1>b1', 'b1:stopped')), 'waits for the stopped Recipe b1 of Mission 1');
  assert.strictEqual(waits(queueOf('a1>gone')), 'waits for an action no longer in the queue');
  assert.strictEqual(waits({ ...queueOf('a1'), paused: true }), 'waits for the queue to be resumed');
  assert.strictEqual(
    waits({ ...queueOf('a1:running a2>b1', 'b1'), paused: true }),
    'waits for the running Recipe a1, Recipe b1 of Mission 1, and the queue to be resumed',
  );
  for (const over of ['b1:done', 'b1:skipped']) {
    assert.strictEqual(waits(queueOf('a1:done a2:skipped a3>b1', over)), 'starts as soon as it can', 'what counts as done is waited for no more');
  }
});

test('the line names the cause the engine holds the next action for, and only that action\'s', () => {
  const hold = () => new Map([['a1', { cause: 'No variant of it can be queued now', awaited: true as const }]]);
  assert.strictEqual(setHeld(hold()), true);
  assert.strictEqual(setHeld(hold()), false, 'the same causes change nothing');
  assert.strictEqual(heldCause('a1'), 'No variant of it can be queued now');
  assert.strictEqual(first(queueOf('a1 a2'))?.line, 'Next in the queue: Recipe a1 · 1 behind it · No variant of it can be queued now');
  assert.strictEqual(first({ ...queueOf('a1'), paused: true })?.line, 'Next in the queue: Recipe a1 · none behind it · waits for the queue to be resumed · No variant of it can be queued now');
  assert.strictEqual(waits(queueOf('b1')), 'starts as soon as it can');
  assert.strictEqual(setHeld(new Map()), true);
  assert.strictEqual(waits(queueOf('a1')), 'starts as soon as it can');
});

/** What holds each row of `queue`, from top to bottom. */
const holds = (queue: Queue) => queue.rows.map((row) => rowHold(queue, row));

test('a row is held by its stopped action, with how it ended, or by a cause of its own, and not by what another row is held for', () => {
  const cut = queueOf('a1:done a2:stopped a3');
  const [{ actions: [done, stopped, waiting], ...row }] = cut.rows;
  const withStop = (more: object): Queue => ({ ...cut, rows: [{ ...row, actions: [done, { ...stopped, ...more }, waiting] }] });
  assert.deepStrictEqual(holds(cut), ['Recipe a2 · Stopped · Ended before it was done']);
  assert.deepStrictEqual(holds(withStop({ end: { line: 2, total: 4, skill: 'derive-tasks' } })), ['Recipe a2 · Stopped · On line 2 of 4: derive-tasks']);
  assert.deepStrictEqual(holds(withStop({ note: 'Cut off' })), ['Recipe a2 · Cut off']);
  assert.deepStrictEqual(holds({ ...queueOf('a1>gone', 'b1>a1', 'c1:running c2>gone', 'd1:stopped', 'e1>d1', '', 'f1:done f2'), paused: true }), [
    `Recipe a1 · ${WAIT_GONE}`,
    undefined,
    undefined,
    'Recipe d1 · Stopped · Ended before it was done',
    undefined,
    undefined,
    undefined,
  ]);
  assert.strictEqual(rowHold(cut, { kind: 'idea', path: 'mission_0/' }), undefined, 'a row of the other kind is not its own');
});

test('a cause of the engine holds the row, unless the action only waits for what comes by itself', () => {
  setHeld(new Map([['a1', { cause: 'Gone' }], ['b1', { cause: 'Its scope is held by Gamma', awaited: true as const }], ['c2', { cause: 'Gone' }]]));
  assert.deepStrictEqual(holds(queueOf('a1 a2', 'b1', 'c1:running c2')), ['Recipe a1 · Gone', undefined, undefined]);
  assert.strictEqual(setHeld(new Map([['b1', { cause: 'Its scope is held by Gamma' }]])), true, 'the same cause no more awaited is a change');
  assert.deepStrictEqual(holds(queueOf('b1')), ['Recipe b1 · Its scope is held by Gamma']);
  setHeld(new Map());
});

test('a held row is to be told of until that is noted, the note goes once it is held no more, and stays while that is not known', () => {
  setHeld(new Map([['a1', { cause: 'Gone' }]]));
  const first = holdsToTell(queueOf('a1', 'b1:stopped', 'c1>b1'));
  assert.deepStrictEqual(first.rows, [{ name: 'Mission 0', hold: 'Recipe a1 · Gone' }, { name: 'Mission 1', hold: 'Recipe b1 · Stopped · Ended before it was done' }]);
  const told = first.queue.rows.map((row) => row.told);
  assert.deepStrictEqual(told, [true, true, undefined]);
  const again = holdsToTell(first.queue);
  assert.deepStrictEqual([again.rows, again.queue === first.queue], [[], true], 'nothing is left to tell or to keep');

  const noted = (...rows: string[]): Queue => ({ ...queueOf(...rows), rows: queueOf(...rows).rows.map((row) => ({ ...row, told: true as const })) });
  const kept = (queue: Queue) => holdsToTell(queue).queue.rows.map((row) => row.told);
  assert.deepStrictEqual(kept(noted('a1:running', 'b1:done', 'c1>a1', 'd1')), [undefined, undefined, undefined, true], 'the due action not looked at alone keeps it');
  assert.deepStrictEqual(kept({ ...noted('d1'), paused: true }), [true]);
  setHeld(new Map([['d1', { cause: 'Its scope is held by Gamma', awaited: true as const }]]));
  assert.deepStrictEqual(kept(noted('d1')), [undefined], 'one that only waits is held no more');
  setHeld(new Map());
});

test('one held row is told by its name and what holds it, and several in one text', () => {
  const [alpha, beta] = [{ name: 'Alpha', hold: 'Review · Gone' }, { name: 'Beta', hold: 'Finish · Not started.' }];
  assert.strictEqual(heldMessage([alpha]), 'Alpha is held in the queue: Review · Gone.');
  assert.strictEqual(heldMessage([beta]), 'Beta is held in the queue: Finish · Not started.', 'a sentence is not closed twice');
  assert.strictEqual(heldMessage([alpha, beta]), '2 rows are held in the queue. Alpha: Review · Gone; Beta: Finish · Not started.');
});
