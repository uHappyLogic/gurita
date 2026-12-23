import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Queue } from '../queue';
import { heldCause, queuedWork, setHeld } from '../queuedWork';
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
  assert.strictEqual(setHeld(new Map([['a1', 'No variant of it can be queued now']])), true);
  assert.strictEqual(setHeld(new Map([['a1', 'No variant of it can be queued now']])), false, 'the same causes change nothing');
  assert.strictEqual(heldCause('a1'), 'No variant of it can be queued now');
  assert.strictEqual(first(queueOf('a1 a2'))?.line, 'Next in the queue: Recipe a1 · 1 behind it · No variant of it can be queued now');
  assert.strictEqual(first({ ...queueOf('a1'), paused: true })?.line, 'Next in the queue: Recipe a1 · none behind it · waits for the queue to be resumed · No variant of it can be queued now');
  assert.strictEqual(waits(queueOf('b1')), 'starts as soon as it can');
  assert.strictEqual(setHeld(new Map()), true);
  assert.strictEqual(waits(queueOf('a1')), 'starts as soon as it can');
});
