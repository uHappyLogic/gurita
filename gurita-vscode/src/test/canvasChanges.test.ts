import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CanvasChange, NODE_STEP, NewNode, addNode, changeSelected, changeText, changeVariant, clearDone, countAsDone, dismissNode, freePlace, groupPlaces, moveNode, nearestPlace, removeNode, runAgain } from '../canvasChanges';
import { dueNodes } from '../canvasDue';
import { ACTION_STATES, CanvasNode, CanvasQueue, NodePlace, readCanvasQueue } from '../canvasQueue';
import { canvasOf, node } from './shortCanvas';

// The user's changes to a single node of the canvas: what each gives and what each refuses.

/** Makes `change` on `queue`, checking that the queue it was asked of is left as it was. */
function make(queue: CanvasQueue, change: (queue: CanvasQueue) => CanvasChange): CanvasChange {
  const before = structuredClone(queue);
  const result = change(queue);
  assert.deepStrictEqual(queue, before);
  return result;
}

/** The queue `change` gives, which must read back whole from the store. */
function after(queue: CanvasQueue, change: (queue: CanvasQueue) => CanvasChange): CanvasQueue {
  const result = make(queue, change);
  assert.ok('queue' in result, JSON.stringify(result));
  assert.deepStrictEqual(readCanvasQueue(JSON.parse(JSON.stringify(result.queue))), result.queue);
  return result.queue;
}

/** Why `change` was refused. */
function refusal(queue: CanvasQueue, change: (queue: CanvasQueue) => CanvasChange): string {
  const result = make(queue, change);
  assert.ok('refusal' in result, 'the change was made');
  return result.refusal.reason;
}

/** `queue` with its node of the id `id` changed by `change`. */
function put(queue: CanvasQueue, id: string, change: Partial<CanvasNode>): CanvasQueue {
  return { ...queue, nodes: queue.nodes.map((each) => (each.id === id ? { ...each, ...change } : each)) };
}

/** What is given to add the node of the id `id`. */
function fresh(id: string): NewNode {
  const { subject, run, values } = node(id);
  return { id, subject, run, values };
}

const due = (queue: CanvasQueue): string[] => dueNodes(queue).map(({ id }) => id);

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasChanges.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('a node is added at the place given, last in turn, waiting for nothing and only laid out, so nothing starts', () => {
  const queue = canvasOf('a1:done b1:running');
  const added = after(queue, (each) => addNode(each, { ...fresh('a2'), alternative: 'As it is' }, { x: -40, y: 12.5 }));
  assert.deepStrictEqual(added, { paused: false, nodes: [...queue.nodes, { ...node('a2?'), alternative: 'As it is', place: { x: -40, y: 12.5 } }] });
  assert.deepStrictEqual(due(added), []);
});

test('a node added with no place gets a free one, beside the last of its idea or mission or beneath everything', () => {
  const { x, y } = NODE_STEP;
  const placed = (queue: CanvasQueue, id: string): NodePlace => after(queue, (each) => addNode(each, fresh(id))).nodes.at(-1)!.place;
  assert.deepStrictEqual(placed(canvasOf(''), 'a1'), { x: 0, y: 0 });
  const one = put(canvasOf('a1'), 'a1', { place: { x: 30, y: 50 } });
  assert.deepStrictEqual(placed(one, 'a2'), { x: 30 + x, y: 50 });
  assert.deepStrictEqual(placed(one, 'b1'), { x: 30, y: 50 + y });
  // Two nodes stand in the way, the lower one added first, and the spot between them is too low for a third.
  const crowded = put(put(put(canvasOf('c1 c2 a1'), 'c1', { place: { x: x + 20, y: y + 60 } }), 'c2', { place: { x: x - 20, y: 10 } }), 'a1', { place: { x: 0, y: 0 } });
  assert.deepStrictEqual(placed(crowded, 'a2'), { x, y: 2 * y + 60 });
});

test('a free place never covers a node, however many are added', () => {
  let queue = canvasOf('');
  for (const id of ['a1', 'b1', 'a2', 'c1', 'b2', 'b3', 'a3', 'a4', 'c2', 'd1']) {
    const place = freePlace(queue, node(id).subject);
    assert.ok(queue.nodes.every((each) => Math.abs(each.place.x - place.x) >= NODE_STEP.x || Math.abs(each.place.y - place.y) >= NODE_STEP.y), id);
    queue = after(queue, (each) => addNode(each, fresh(id)));
  }
});

test('the place nearest to a wanted one is that one where it is free, else the nearest beside what stands there, below before above', () => {
  const { x, y } = NODE_STEP;
  assert.deepStrictEqual(nearestPlace(canvasOf(''), { x: 7, y: -3 }), { x: 7, y: -3 });
  const one = canvasOf('a1');
  assert.deepStrictEqual(nearestPlace(one, { x, y: 5 }), { x, y: 5 });
  assert.deepStrictEqual(nearestPlace(one, { x: 10, y: 0 }), { x: 10, y });
  assert.deepStrictEqual(nearestPlace(one, { x: 10, y: -20 }), { x: 10, y: -y });
  assert.deepStrictEqual(nearestPlace(one, { x: x - 30, y: 0 }), { x, y: 0 });
  // A dragged node stands at a broken place, whose rounding neither covers the spot below it nor sends one above.
  const dragged = put(one, 'a1', { place: { x: 0.1, y: 1 / 3 } });
  assert.deepStrictEqual(nearestPlace(dragged, { x: 0.1, y: 1 / 3 }), { x: 0.1, y: 1 / 3 + y });
  // The spots below and above are taken, and so are the ones beside those.
  const column = { ...canvasOf('a1 a2 a3'), nodes: canvasOf('a1 a2 a3').nodes.map((each, at) => ({ ...each, place: { x: 0, y: (at - 1) * y } })) };
  assert.deepStrictEqual(nearestPlace(column, { x: 0, y: 0 }), { x, y: 0 });
});

test('a group of new nodes stands as its nodes stood to each other, its first one where it is wanted or the nearest place at which none covers another', () => {
  const { x, y } = NODE_STEP;
  const on = { kind: 'mission', path: 'mission_a/' } as const;
  // Not the first node but others stand furthest left and up.
  const stood = [{ x: 900, y: 500 }, { x: 900 + x, y: 430 }, { x: 850, y: 500 + y }];
  const from = (first: { x: number; y: number }) => stood.map((each) => ({ x: first.x + each.x - 900, y: first.y + each.y - 500 }));
  assert.deepStrictEqual(groupPlaces(canvasOf(''), stood, on, { x: -40, y: 7 }), from({ x: -40, y: 7 }));
  const one = canvasOf('a1');
  assert.deepStrictEqual(groupPlaces(one, stood, on, { x: 0, y: y + 70 }), from({ x: 0, y: y + 70 }), 'clear of all it stays where it is wanted');
  const free = (places: readonly { x: number; y: number }[]) => places.every((each) => Math.abs(each.x) >= x || Math.abs(each.y) >= y);
  for (const wanted of [{ x: 0, y: 0 }, { x: -x, y: 20 }, { x: 40, y: -y - 10 }]) {
    const places = groupPlaces(one, stood, on, wanted);
    assert.deepStrictEqual(places, from(places[0]));
    assert.ok(free(places) && !free(from(wanted)), JSON.stringify(places));
  }
  const placed = groupPlaces(one, stood, on);
  assert.ok(free(placed) && Math.min(...placed.map((each) => each.x)) >= x, 'with no place wanted it goes behind the last node of its own');
  assert.ok(Math.min(...groupPlaces(one, stood, { kind: 'idea', path: 'ideas/z/' }).map((each) => each.y)) >= y, 'or beneath everything');
});

test('a node in any state is moved, which changes nothing but its place', () => {
  for (const state of ACTION_STATES) {
    const queue = canvasOf(`a1 a2:${state} a3>a2`);
    const moved = after(queue, (each) => moveNode(each, 'a2', { x: 5, y: -7 }));
    assert.deepStrictEqual(moved, put(queue, 'a2', { place: { x: 5, y: -7 } }), state);
    assert.deepStrictEqual(due(moved), due(queue), state);
  }
});

test('a place that is none on the surface is refused', () => {
  for (const place of [{ x: NaN, y: 0 }, { x: 0, y: Infinity }]) {
    assert.strictEqual(refusal(canvasOf('a1'), (queue) => moveNode(queue, 'a1', place)), 'noPlace');
    assert.strictEqual(refusal(canvasOf('a1'), (queue) => addNode(queue, fresh('a2'), place)), 'noPlace');
  }
});

test('a waiting or a stopped node is removed, and a wait on it stays and holds', () => {
  for (const state of ['waiting', 'stopped']) {
    const removed = after(canvasOf(`a1:${state} b1>a1 c1`), (queue) => removeNode(queue, 'a1'));
    assert.deepStrictEqual(removed, canvasOf('b1>a1 c1'), state);
    assert.deepStrictEqual(due(removed), ['c1'], state);
  }
});

test('the variant of a waiting node is changed, and refused on Auto-assign and for a variant with no name', () => {
  const queue = canvasOf('a1? a2>a1');
  assert.deepStrictEqual(after(queue, (each) => changeVariant(each, 'a1', 'codex')), put(queue, 'a1', { run: { kind: 'recipe', recipe: 'Recipe a1', variant: 'codex' } }));
  assert.strictEqual(refusal(queue, (each) => changeVariant(each, 'a1', ' ')), 'noVariant');
  assert.strictEqual(refusal(put(queue, 'a1', { run: { kind: 'autoAssign' } }), (each) => changeVariant(each, 'a1', 'codex')), 'noVariant');
});

test('the selected values of a waiting node are changed, its others kept, the text noted for the alternative never outliving them', () => {
  const values = { 'Short Title': 'Name', 'Alternative Id': 'A', other: 'kept' };
  const queue = put(canvasOf('a1'), 'a1', { values, alternative: 'Says A' });
  assert.deepStrictEqual(
    after(queue, (each) => changeSelected(each, 'a1', { 'Alternative Id': 'B' }, 'Says B')),
    put(queue, 'a1', { values: { ...values, 'Alternative Id': 'B' }, alternative: 'Says B' }),
  );
  const [untold] = after(queue, (each) => changeSelected(each, 'a1', { 'Short Title': 'Colour', 'Alternative Id': 'C' })).nodes;
  assert.deepStrictEqual(untold.values, { 'Short Title': 'Colour', 'Alternative Id': 'C', other: 'kept' });
  assert.ok(!('alternative' in untold));
  assert.strictEqual(refusal(queue, (each) => changeSelected(each, 'a1', { 'Short Title': 'Colour', toString: 'x' })), 'noValue');
});

test('the typed text of a waiting node is changed exactly as typed, all else of it kept', () => {
  const values = { 'Short Title': 'Name', 'answer text': 'old' };
  const queue = put(canvasOf('a1'), 'a1', { values, alternative: 'Says A' });
  const text = '  two\n\nlines "$HOME" ';
  assert.deepStrictEqual(after(queue, (each) => changeText(each, 'a1', 'answer text', text)), put(queue, 'a1', { values: { ...values, 'answer text': text } }));
  assert.strictEqual(refusal(queue, (each) => changeText(each, 'a1', 'input text', text)), 'noValue');
});

test('a stopped node is run again, released, with what its run left dropped and nothing left to hold it', () => {
  const left = { end: { line: 1, total: 2 }, ranIn: 'codex', note: 'Cut off' };
  const queue = put(canvasOf('a1:done b1:skipped c1 a2:stopped?>a1,b1,c1,z9 a3>a2'), 'a2', left);
  const again = after(queue, (each) => runAgain(each, 'a2'));
  assert.deepStrictEqual(again, canvasOf('a1:done b1:skipped c1 a2>a1,b1 a3>a2'));
  assert.deepStrictEqual(due(again), ['c1', 'a2']);
});

test('a stopped node is counted as done, which ends every wait on it, its lines standing', () => {
  const queue = put(canvasOf('a1:done a2:stopped>a1 a3>a2 b1>a2'), 'a2', { end: { line: 1, total: 2 }, note: 'Cut off' });
  const done = after(queue, (each) => countAsDone(each, 'a2'));
  assert.deepStrictEqual(done, canvasOf('a1:done a2:done>a1 a3>a2 b1>a2'));
  assert.deepStrictEqual(due(done), ['a3', 'b1']);
});

test('a node takes only the changes of its state, so a done one never runs again', () => {
  const changes: Record<string, [(queue: CanvasQueue) => CanvasChange, string[], string]> = {
    remove: [(queue) => removeNode(queue, 'a1'), ['waiting', 'stopped'], 'started'],
    variant: [(queue) => changeVariant(queue, 'a1', 'codex'), ['waiting'], 'started'],
    selected: [(queue) => changeSelected(queue, 'a1', { name: 'new' }), ['waiting'], 'started'],
    text: [(queue) => changeText(queue, 'a1', 'name', 'new'), ['waiting'], 'started'],
    runAgain: [(queue) => runAgain(queue, 'a1'), ['stopped'], 'notStopped'],
    countAsDone: [(queue) => countAsDone(queue, 'a1'), ['stopped'], 'notStopped'],
    dismiss: [(queue) => dismissNode(queue, 'a1'), ['notRecorded'], 'recorded'],
  };
  for (const [name, [change, states, reason]] of Object.entries(changes)) {
    for (const state of ACTION_STATES) {
      const queue = put(canvasOf(`a1:${state}`), 'a1', { values: { name: 'old' } });
      if (states.includes(state)) {
        after(queue, change);
      } else {
        assert.strictEqual(refusal(queue, change), reason, `${name} ${state}`);
      }
    }
    assert.strictEqual(refusal(canvasOf('b1'), change), 'notHeld', name);
  }
  assert.strictEqual(refusal(canvasOf('b1'), (queue) => moveNode(queue, 'a1', { x: 0, y: 0 })), 'notHeld');
});

test('everything done is cleared with the waits on it, and what is still to be done or not recorded stays in its turn', () => {
  const queue = canvasOf('a1:done a2:skipped>a1 b1:notRecorded>a1 a3>a2,b1 c1:stopped>a2 d1:running a4?>a1,z9');
  const cleared = after(queue, (each) => clearDone(each));
  assert.deepStrictEqual(cleared, canvasOf('b1:notRecorded a3>b1 c1:stopped d1:running a4?>z9'));
  assert.deepStrictEqual(due(cleared), due(queue));
});

test('what is done of one idea or mission is cleared alone, told by its kind and path', () => {
  const queue = canvasOf('a1:done b1:done>a1 a2>a1,b1');
  assert.deepStrictEqual(after(queue, (each) => clearDone(each, { kind: 'mission', path: 'mission_a/' })), canvasOf('b1:done a2>b1'));
  assert.strictEqual(refusal(queue, (each) => clearDone(each, { kind: 'idea', path: 'mission_a/' })), 'nothingDone');
});

test('clearing where nothing is done is refused', () => {
  assert.strictEqual(refusal(canvasOf('a1 b1:stopped c1:running d1:notRecorded'), (queue) => clearDone(queue)), 'nothingDone');
});

test('a node not recorded is dismissed alone, with the waits on it', () => {
  const queue = canvasOf('a1:notRecorded b1:notRecorded a2>a1,b1 c1:done');
  assert.deepStrictEqual(after(queue, (each) => dismissNode(each, 'a1')), canvasOf('b1:notRecorded a2>b1 c1:done'));
});

test('a condition is added as any node, waiting for nothing and only laid out, and is moved and removed as one', () => {
  const { id, subject, run, values } = node('a2*');
  const added = after(canvasOf('a1'), (each) => addNode(each, { id, subject, run, values }, { x: 0, y: 0 }));
  assert.deepStrictEqual(added, canvasOf('a1 a2*?'));
  assert.deepStrictEqual(after(added, (each) => moveNode(each, 'a2', { x: 3, y: 4 })), put(added, 'a2', { place: { x: 3, y: 4 } }));
  assert.strictEqual(refusal(added, (each) => changeVariant(each, 'a2', 'codex')), 'noVariant');
  assert.deepStrictEqual(after(canvasOf('a1 a2*>a1 a3>a2.yes'), (each) => removeNode(each, 'a2')), canvasOf('a1 a3>a2.yes'), 'what follows it stays held');
});

test('an exit goes with the wait it belongs to as a condition is cleared, and as a node runs again', () => {
  assert.deepStrictEqual(after(canvasOf('a1:stopped a2*:done a3*>a1 a4>a2.yes,a3.no'), (each) => clearDone(each)), canvasOf('a1:stopped a3*>a1 a4>a3.no'));
  assert.deepStrictEqual(after(canvasOf('a1*:done a2:stopped>a1.yes,z9.no'), (each) => runAgain(each, 'a2')), canvasOf('a1*:done a2>a1.yes'));
});
