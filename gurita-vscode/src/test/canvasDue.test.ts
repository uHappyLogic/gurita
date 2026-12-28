import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { dueConditions, dueNodes, isCanvasQueueDone } from '../canvasDue';
import { CanvasNode, CanvasQueue } from '../canvasQueue';
import { canvasOf } from './shortCanvas';

// The canvas's rule for which waiting nodes are due, what a stopped node holds, and when the whole queue is done.

/** The ids of the nodes due in `queue`, each checked to be the queue's own. */
function due(queue: CanvasQueue): string[] {
  return dueNodes(queue).map((node) => {
    assert.ok(queue.nodes.includes(node));
    return node.id;
  });
}

/** `queue` with every node in `ids` changed by `change`. */
function put(queue: CanvasQueue, ids: readonly string[], change: Partial<CanvasNode>): CanvasQueue {
  return { ...queue, nodes: queue.nodes.map((each) => (ids.includes(each.id) ? { ...each, ...change } : each)) };
}

/** The nodes that start, in turns, when every due one is run and finishes, until none is due any more. */
function turns(queue: CanvasQueue): string[][] {
  const ids = due(queue);
  return ids.length === 0 ? [] : [ids, ...turns(put(queue, ids, { state: 'done' }))];
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasDue.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('a node is due only once it is released', () => {
  assert.deepStrictEqual(due(canvasOf('a1? b1')), ['b1']);
  assert.deepStrictEqual(due(canvasOf('a1:done a2?>a1')), []);
  // One laid out only keeps no other node of its mission back, but holds what waits for it.
  assert.deepStrictEqual(due(canvasOf('a1? a2')), ['a2']);
  assert.deepStrictEqual(due(canvasOf('a1? b1>a1')), []);
});

test('a node waiting for several others starts only once every one of them counts as done', () => {
  for (const state of ['waiting', 'running', 'stopped']) {
    assert.ok(!due(canvasOf(`a1:done b1:done c1:${state} d1>a1,b1,c1`)).includes('d1'), state);
  }
  for (const state of ['done', 'skipped', 'notRecorded']) {
    assert.deepStrictEqual(due(canvasOf(`a1:done b1:done c1:${state} d1>a1,b1,c1`)), ['d1'], state);
  }
  assert.deepStrictEqual(turns(canvasOf('d1>a1,b2 a1 b1 b2>b1')), [['a1', 'b1'], ['b2'], ['d1']]);
});

test('two unjoined nodes of one mission run one after another, the one added first going first', () => {
  assert.deepStrictEqual(turns(canvasOf('a1 a2')), [['a1'], ['a2']]);
  assert.deepStrictEqual(turns(canvasOf('a2 a1')), [['a2'], ['a1']]);
  // Freed at the same moment by a node of another mission too.
  assert.deepStrictEqual(turns(canvasOf('b1 a2>b1 a1>b1')), [['b1'], ['a2'], ['a1']]);
});

test('a free node is not kept back by an earlier-added one of its mission still waiting for something else', () => {
  assert.deepStrictEqual(due(canvasOf('a1>b1 a2 b1:running')), ['a2']);
  assert.deepStrictEqual(due(canvasOf('a1>b1 a2 b1:stopped')), ['a2']);
});

test('a line between two nodes of one mission sets their order against the order they were added in', () => {
  assert.deepStrictEqual(turns(canvasOf('a1>a3 a2>a1 a3')), [['a3'], ['a1'], ['a2']]);
});

test('no node is due while another of its mission runs, joined to it or not, and other missions go on', () => {
  assert.deepStrictEqual(due(canvasOf('a1 a2:running b1')), ['b1']);
  assert.deepStrictEqual(due(canvasOf('a1:running a2>b1 b1:done b2')), ['b2']);
  assert.deepStrictEqual(due(canvasOf('a1 b1 c1 d1')), ['a1', 'b1', 'c1', 'd1']);
});

test('an idea or mission is told by its kind and path, never by its title', () => {
  const [first, second] = canvasOf('a1 a2').nodes;
  const { subject } = second;
  const beside = (other: CanvasNode['subject']) => due({ paused: false, nodes: [first, { ...second, subject: other }] });
  assert.deepStrictEqual(beside({ ...subject, title: 'Renamed' }), ['a1']);
  assert.deepStrictEqual(beside({ ...subject, path: 'ideas/a/', kind: 'idea' }), ['a1', 'a2']);
});

test('a place on the surface bears on nothing', () => {
  const queue = canvasOf('a1 a2 b1>a1');
  assert.deepStrictEqual(turns(put(queue, ['a1'], { place: { x: 900, y: 900 } })), turns(queue));
});

test('a paused queue gives nothing due', () => {
  const queue = canvasOf('a1 b1:done b2>b1');
  assert.deepStrictEqual(due(queue), ['a1', 'b2']);
  assert.deepStrictEqual(due({ ...queue, paused: true }), []);
});

test('a stopped node holds what stands behind it, on through further waits, and nothing else', () => {
  // `a3` belongs to the same mission and is joined to nothing, so it goes on.
  const queue = canvasOf('a1:stopped a2>a1 a3 b1>a2 b2 c1>b1,b2 d1>b2');
  assert.deepStrictEqual(turns(queue), [['a3', 'b2'], ['d1']]);
  assert.deepStrictEqual(due(put(queue, ['a1'], { state: 'done' })), ['a2', 'b2']);
});

test('a wait on a node the queue does not hold goes on holding', () => {
  assert.deepStrictEqual(due(canvasOf('a1>z9 b1:done b2>b1,z9')), []);
});

test('the whole queue is done once every node counts as done and one of them was not passed over', () => {
  assert.ok(isCanvasQueueDone(canvasOf('a1:done a2:skipped b1:notRecorded')));
  assert.ok(isCanvasQueueDone({ ...canvasOf('a1:done'), paused: true }), 'a pause holds nothing back once nothing waits');
  for (const rest of ['b1', 'b1?', 'b1:running', 'b1:stopped']) {
    assert.ok(!isCanvasQueueDone(canvasOf(`a1:done ${rest}`)), rest);
  }
  assert.ok(!isCanvasQueueDone(canvasOf('a1:skipped b1:notRecorded')), 'nothing ran');
  assert.ok(!isCanvasQueueDone(canvasOf('')), 'an empty queue');
});

test('a condition is never due, holds what stands on either of its ways, and takes no turn from an action', () => {
  assert.deepStrictEqual(due(canvasOf('a1:done a2*>a1 a3>a2.yes a4>a2.no b1>a2.no a5')), ['a5']);
  assert.deepStrictEqual(due(canvasOf('a1*')), []);
  assert.ok(!isCanvasQueueDone(canvasOf('a1:done a2*>a1')));
});

test('a condition is to be decided once it is released and its one way in, where it has one, counts as done, beside no run of its mission', () => {
  const conditions = (text: string, paused = false): string[] => dueConditions({ ...canvasOf(text), paused }).map(({ id }) => id);
  assert.deepStrictEqual(conditions('a1:done a2*>a1 b1:skipped b2*>b1 c1:notRecorded c2*>c1 d1* a3'), ['a2', 'b2', 'c2', 'd1']);
  for (const held of ['a1 a2*>a1', 'a1:running a2*>a1', 'a1:stopped a2*>a1', 'a1:done a2*?>a1', 'a2*>z9', 'a1:done a2*>a1 a3:running', 'a2*:done=yes', 'a2*:skipped']) {
    assert.deepStrictEqual(conditions(held), [], held);
  }
  assert.deepStrictEqual(conditions('a1:done a2*>a1', true), []);
});

test('a queue in which nothing but conditions was decided is not told as done', () => {
  assert.ok(!isCanvasQueueDone(canvasOf('a1:skipped a2*:done=no>a1')));
  assert.ok(isCanvasQueueDone(canvasOf('a1:done a2*:done=no>a1 a3:skipped>a2.yes')));
});
