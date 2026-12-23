import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ActionState, Queue, QueuedRun } from '../queue';
import { dueActions, isQueueDone } from '../queueDue';
import { queueOf } from './shortQueue';

// The queue's rule for which waiting actions are due, what a stopped action holds, and when the whole queue is done.

/** The ids of the actions due in `queue`, each checked to be given with the row it stands in. */
function due(queue: Queue): string[] {
  return dueActions(queue).map(({ row, action }) => {
    assert.ok(queue.rows.includes(row) && row.actions.includes(action));
    return action.id;
  });
}

/** `queue` with every action in `ids` put into `state`. */
function put(queue: Queue, ids: readonly string[], state: ActionState): Queue {
  return {
    ...queue,
    rows: queue.rows.map((row) => ({ ...row, actions: row.actions.map((each) => (ids.includes(each.id) ? { ...each, state } : each)) })),
  };
}

/** The actions that start, in turns, when every due one is run and finishes, until none is due any more. */
function turns(queue: Queue): string[][] {
  const ids = due(queue);
  return ids.length === 0 ? [] : [ids, ...turns(put(queue, ids, 'done'))];
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueDue.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('the actions of a row go one after another', () => {
  assert.deepStrictEqual(due(queueOf('a1 a2 a3')), ['a1']);
  assert.deepStrictEqual(due(queueOf('a1:running a2 a3')), []);
  assert.deepStrictEqual(due(queueOf('a1:done a2 a3')), ['a2']);
  assert.deepStrictEqual(due(queueOf('a1:done a2:running a3')), []);
  assert.deepStrictEqual(due(queueOf('a1:done a2:done', '')), []);
  assert.deepStrictEqual(turns(queueOf('a1 a2 a3')), [['a1'], ['a2'], ['a3']]);
});

test('rows with no wait set are independent, and any number start together, from the top row down', () => {
  assert.deepStrictEqual(due(queueOf('a1', 'b1', 'c1', 'd1')), ['a1', 'b1', 'c1', 'd1']);
  assert.deepStrictEqual(due(queueOf('a1:running a2', 'b1:done b2', 'c1:stopped c2', 'd1')), ['b2', 'd1']);
});

test('an action with a wait and those behind it start only once the one chosen action is done', () => {
  for (const state of ['waiting', 'running', 'stopped']) {
    assert.deepStrictEqual(due(queueOf('a1:done a2>b2 a3', `b1:done b2:${state} b3`)).filter((id) => id.startsWith('a')), [], state);
  }
  // The rest of the other row need not be done.
  assert.deepStrictEqual(due(queueOf('a1:done a2>b2 a3', 'b1:done b2:done b3')), ['a2', 'b3']);
});

test('everything ahead of an action with a wait runs freely', () => {
  assert.deepStrictEqual(due(queueOf('a1 a2 a3>b1', 'b1:running')), ['a1']);
  assert.deepStrictEqual(due(queueOf('a1:done a2 a3>b1', 'b1:running')), ['a2']);
  assert.deepStrictEqual(turns(queueOf('a1 a2>b3 a3', 'b1 b2 b3')), [['a1', 'b1'], ['b2'], ['b3'], ['a2'], ['a3']]);
});

test('a wait that is over does not start an action ahead of its turn in its row', () => {
  assert.deepStrictEqual(due(queueOf('a1:running a2>b1', 'b1:done')), []);
});

test('a paused queue gives nothing due', () => {
  const queue = queueOf('a1 a2', 'b1:done b2', 'c1>b1');
  assert.deepStrictEqual(due(queue), ['a1', 'b2', 'c1']);
  assert.deepStrictEqual(due({ ...queue, paused: true }), []);
});

test('a stopped action holds its row and every row waiting for it or for a held action, on through further waits', () => {
  const queue = queueOf('a1:stopped a2 a3', 'b1 b2>a1 b3', 'c1>a3 c2', 'd1 d2>c2', 'e1>d1 e2', 'f1');
  // Run to its end, the queue starts everything that depends on none of the held actions, and no more.
  assert.deepStrictEqual(turns(queue), [['b1', 'd1', 'f1'], ['e1'], ['e2']]);
});

test('a stopped action holds with no exception by kind of action', () => {
  const runs: QueuedRun[] = [
    { kind: 'autoAssign' },
    ...['Review requirements', 'Answer', 'Finish mission', 'Promote to mission'].map((recipe): QueuedRun => ({ kind: 'recipe', recipe, variant: 'claude' })),
  ];
  const plain = queueOf('a1:stopped a2', 'b1>a1', 'c1>a2');
  for (const stopped of runs) {
    for (const held of runs) {
      const queue = { ...plain, rows: plain.rows.map((row) => ({ ...row, actions: row.actions.map((each) => ({ ...each, run: each.id === 'a1' ? stopped : held })) })) };
      assert.deepStrictEqual(due(queue), [], JSON.stringify([stopped, held]));
    }
  }
});

test('a stopped action counted as done, or removed, lets its row go on', () => {
  const queue = queueOf('a1:stopped a2', 'b1>a1');
  assert.deepStrictEqual(due(put(queue, ['a1'], 'done')), ['a2', 'b1']);
  // A wait on a removed action holds until the user changes it.
  assert.deepStrictEqual(due(queueOf('a2', 'b1>a1')), ['a2']);
});

test('an action passed over without a run counts as done for its row and for whatever waits for it', () => {
  assert.deepStrictEqual(due(queueOf('a1:skipped a2', 'b1>a1 b2')), ['a2', 'b1']);
  assert.deepStrictEqual(due(queueOf('a1:done a2:skipped a3:skipped a4', 'b1:skipped>a4 b2>a3')), ['a4', 'b2']);
});

test('the whole queue is done once every action of every row counts as done and one of them was not passed over', () => {
  assert.ok(isQueueDone(queueOf('a1:done a2:skipped', 'b1:done', 'c1:notRecorded')));
  assert.ok(isQueueDone({ ...queueOf('a1:done'), paused: true }), 'a pause holds nothing back once nothing waits');
  for (const state of ['waiting', 'running', 'stopped']) {
    assert.ok(!isQueueDone(queueOf('a1:done', `b1:done b2:${state}`)), state);
  }
  assert.ok(!isQueueDone(queueOf('a1:skipped', 'b1:notRecorded')), 'nothing ran');
  assert.ok(!isQueueDone(queueOf()), 'an empty queue');
});
