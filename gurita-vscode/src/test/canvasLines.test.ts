import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CanvasChange, CanvasRefusal, NODE_STEP, addNode } from '../canvasChanges';
import { dueNodes } from '../canvasDue';
import { addBehind, addFlow, addInPlace, cutLine, drawLine, flowOf, startFlow } from '../canvasLines';
import { ACTION_STATES, CanvasQueue, readCanvasQueue } from '../canvasQueue';
import { goOnAsMission } from '../canvasUpkeep';
import { flowOfNodes } from '../savedFlows';
import { canvasOf, node } from './shortCanvas';

// The lines between the nodes of the canvas and the start of a flow: what each change gives and what
// each refuses.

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
function refusal(queue: CanvasQueue, change: (queue: CanvasQueue) => CanvasChange): CanvasRefusal {
  const result = make(queue, change);
  assert.ok('refusal' in result, 'the change was made');
  return result.refusal;
}

/** The ids of the circle the line from `from` to `to` was refused for. */
function circle(queue: CanvasQueue, from: string, to: string): string[] {
  const refused = refusal(queue, (each) => drawLine(each, from, to));
  assert.ok(refused.reason === 'circle', refused.reason);
  return refused.circle.map(({ id }) => id);
}

const due = (queue: CanvasQueue): string[] => dueNodes(queue).map(({ id }) => id);
const flow = (queue: CanvasQueue, id: string): string[] => flowOf(queue, id).map((each) => each.id);

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasLines.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('a line has its second node wait for its first, between nodes of one mission and of two', () => {
  const queue = canvasOf('a1 a2 b1');
  assert.deepStrictEqual(due(queue), ['a1', 'b1']);
  const within = after(queue, (each) => drawLine(each, 'a2', 'a1'));
  assert.deepStrictEqual(within, canvasOf('a1>a2 a2 b1'));
  assert.deepStrictEqual(due(within), ['a2', 'b1']);
  const across = after(within, (each) => drawLine(each, 'a1', 'b1'));
  assert.deepStrictEqual(across, canvasOf('a1>a2 a2 b1>a1'));
  assert.deepStrictEqual(due(across), ['a2']);
});

test('as many lines lead to one node as are drawn, from nodes in any state, and it waits for all of them', () => {
  const ids = ACTION_STATES.map((_, index) => `b${index}`);
  const others = ACTION_STATES.map((state, index) => `${ids[index]}:${state}`).join(' ');
  const joined = ids.reduce((queue, id) => after(queue, (each) => drawLine(each, id, 'a1')), canvasOf(`${others} a1`));
  assert.deepStrictEqual(joined, canvasOf(`${others} a1>${ids.join(',')}`));
  assert.deepStrictEqual(due(joined), []);
});

test('the next node is added behind one in any state with the line that joins them, only laid out, beside it and covering none', () => {
  const { id, run, values, subject } = node('b9');
  for (const state of ACTION_STATES) {
    const queue = canvasOf(`a1:${state} b1`);
    const once = after(queue, (each) => addBehind(each, { id, run, values, subject }, 'a1'));
    assert.deepStrictEqual(once.nodes.slice(0, 2), queue.nodes);
    assert.deepStrictEqual(once.nodes[2], { ...node('b9?>a1'), subject: queue.nodes[0].subject, place: { x: NODE_STEP.x, y: 0 } }, 'on the mission of the one ahead');
    const twice = after(once, (each) => addBehind(each, { id: 'b8', run, values, subject }, 'a1'));
    assert.deepStrictEqual([twice.nodes[3].waitsFor, twice.nodes[3].place], [['a1'], { x: NODE_STEP.x, y: NODE_STEP.y }]);
    assert.ok(!due(twice).includes('b9') && !due(twice).includes('b8'));
  }
});

test('a node to be added behind one that is gone is added by itself, on its own mission', () => {
  const { id, run, values, subject } = node('b9');
  const queue = canvasOf('a1');
  assert.deepStrictEqual(after(queue, (each) => addBehind(each, { id, run, values, subject }, 'z9')), after(queue, (each) => addNode(each, { id, run, values, subject })));
});

test('a node added in the place of one not recorded is waited for by what comes next there on its idea or mission, past what is done since, and by nothing else', () => {
  const { id, run, values, subject } = node('a9');
  const added = { id, run, values, subject };
  const queue = canvasOf('a1:notRecorded a2>a1 a3:done>a1 a4>a3 a5>a2,a4 a6 a7:running>a1 b1>a1');
  const { nodes } = after(queue, (each) => addInPlace(each, added, 'a1'));
  assert.deepStrictEqual(nodes.map((each) => [each.id, each.waitsFor]), [
    ['a1', []], ['a2', ['a9']], ['a3', ['a1']], ['a4', ['a3', 'a9']], ['a5', ['a2', 'a4']], ['a6', []], ['a7', ['a1']], ['b1', ['a1']], ['a9', ['a1']],
  ]);
  assert.deepStrictEqual(nodes.map(({ waitsFor, ...rest }) => rest).slice(0, 8), queue.nodes.map(({ waitsFor, ...rest }) => rest));
  assert.strictEqual(nodes[8].released, false);
  assert.deepStrictEqual(after(queue, (each) => addInPlace(each, added, 'z9')), after(queue, (each) => addNode(each, added)), 'by itself where that one is gone');
});

test('a line is cut alone, the others to its node staying', () => {
  const cut = after(canvasOf('a1 b1:done c1>a1,b1'), (each) => cutLine(each, 'a1', 'c1'));
  assert.deepStrictEqual(cut, canvasOf('a1 b1:done c1>b1'));
  assert.deepStrictEqual(due(cut), ['a1', 'c1']);
});

test('a wait on a node removed since is cut too, which lets its node go on', () => {
  const cut = after(canvasOf('a1>z9'), (each) => cutLine(each, 'z9', 'a1'));
  assert.deepStrictEqual(cut, canvasOf('a1'));
  assert.deepStrictEqual(due(cut), ['a1']);
});

test('a line that stands already, one that does not, and one with a node the queue does not hold are refused', () => {
  const queue = canvasOf('a1 a2>a1');
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'a1', 'a2')), { reason: 'joined' });
  assert.deepStrictEqual(refusal(queue, (each) => cutLine(each, 'a2', 'a1')), { reason: 'notJoined' });
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'z9', 'a2')), { reason: 'notHeld' });
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'a1', 'z9')), { reason: 'notHeld' });
  assert.deepStrictEqual(refusal(queue, (each) => cutLine(each, 'a1', 'z9')), { reason: 'notHeld' });
});

test('a line to a node that has started is neither drawn nor cut', () => {
  for (const state of ACTION_STATES.filter((each) => each !== 'waiting')) {
    const queue = canvasOf(`a1:done b1 a2:${state}>a1`);
    assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'b1', 'a2')), { reason: 'started' }, state);
    assert.deepStrictEqual(refusal(queue, (each) => cutLine(each, 'a1', 'a2')), { reason: 'started' }, state);
  }
});

test('a line that would close a circle is refused with its nodes, each waiting for the next and the last for the first', () => {
  assert.deepStrictEqual(circle(canvasOf('a1'), 'a1', 'a1'), ['a1']);
  assert.deepStrictEqual(circle(canvasOf('a1 a2>a1'), 'a2', 'a1'), ['a2', 'a1']);
  assert.deepStrictEqual(circle(canvasOf('a1 a2>a1 a3>a2 a4>a3'), 'a3', 'a1'), ['a3', 'a2', 'a1']);
});

test('a circle through nodes of two missions is refused, whatever else its nodes wait for', () => {
  const queue = canvasOf('a1 c1 b1>c1,a1 b2>b1 a2>z9,c1,b2');
  const refused = refusal(queue, (each) => drawLine(each, 'a2', 'a1'));
  assert.deepStrictEqual(refused, { reason: 'circle', circle: ['a2', 'b2', 'b1', 'a1'].map((id) => queue.nodes.find((each) => each.id === id)) });
  // The same nodes joined onward close none, though two ways lead from the first to the last.
  after(queue, (each) => drawLine(each, 'a1', 'a2'));
});

test('of several circles a line would close the shortest is named', () => {
  assert.deepStrictEqual(circle(canvasOf('a1 a2>a1 a3>a2 b1>a3,a1'), 'b1', 'a1'), ['b1', 'a1']);
});

test('a circle is refused through nodes that are done too, and only laid out', () => {
  assert.deepStrictEqual(circle(canvasOf('a1:done a2:done>a1 a3?>a2'), 'a3', 'a1'), ['a3', 'a2', 'a1']);
});

test('a flow is all nodes joined by lines, whichever way these lead, in the order they were added in', () => {
  const queue = canvasOf('a1 b1:done c1>z9 a2>a1,b1 b2>b1 d1>z9 c2>c1');
  for (const id of ['a1', 'b1', 'a2', 'b2']) {
    assert.deepStrictEqual(flow(queue, id), ['a1', 'b1', 'a2', 'b2'], id);
  }
  assert.deepStrictEqual(flow(queue, 'c2'), ['c1', 'c2']);
  assert.deepStrictEqual(flow(queue, 'd1'), ['d1']);
  assert.deepStrictEqual(flow(queue, 'z9'), []);
});

test('starting a flow releases the nodes it holds, from whichever of them it is asked, and no other flow', () => {
  const queue = canvasOf('a1? a2?>a1 b1?>a2 c1? a3?');
  assert.deepStrictEqual(due(queue), []);
  for (const id of ['a1', 'a2', 'b1']) {
    const started = after(queue, (each) => startFlow(each, id));
    assert.deepStrictEqual(started, canvasOf('a1 a2>a1 b1>a2 c1? a3?'), id);
    assert.deepStrictEqual(due(started), ['a1'], id);
  }
});

test('a paused queue has its flow released too, and nothing of it due', () => {
  const started = after({ ...canvasOf('a1?'), paused: true }, (each) => startFlow(each, 'a1'));
  assert.deepStrictEqual(started, { ...canvasOf('a1'), paused: true });
  assert.deepStrictEqual(due(started), []);
});

test('a node added to a started flow is only laid out until the flow is started again', () => {
  const { id, subject, run, values } = node('a2');
  const started = after(canvasOf('a1?'), (each) => startFlow(each, 'a1'));
  const added = after(after(started, (each) => addNode(each, { id, subject, run, values }, { x: 0, y: 0 })), (each) => drawLine(each, 'a1', 'a2'));
  assert.deepStrictEqual(added, canvasOf('a1 a2?>a1'));
  const ended = { ...added, nodes: added.nodes.map((each) => (each.id === 'a1' ? { ...each, state: 'done' as const } : each)) };
  assert.deepStrictEqual(due(ended), []);
  assert.deepStrictEqual(due(after(ended, (each) => startFlow(each, 'a1'))), ['a2']);
});

test('no line drawn, joining two flows, or cut changes what is released', () => {
  const joined = after(canvasOf('a1 a2>a1 b1? b2?>b1'), (each) => drawLine(each, 'a2', 'b2'));
  assert.deepStrictEqual(joined, canvasOf('a1 a2>a1 b1? b2?>b1,a2'));
  assert.deepStrictEqual(due(joined), ['a1']);
  const back = after(joined, (each) => drawLine(each, 'b1', 'a1'));
  assert.deepStrictEqual(back, canvasOf('a1>b1 a2>a1 b1? b2?>b1,a2'));
  assert.deepStrictEqual(due(back), []);
  assert.deepStrictEqual(after(back, (each) => cutLine(each, 'b1', 'a1')), joined);
});

test('starting a flow with nothing only laid out, or at a node the queue does not hold, is refused', () => {
  assert.deepStrictEqual(refusal(canvasOf('a1:done? a2>a1 b1?'), (each) => startFlow(each, 'a2')), { reason: 'nothingToStart' });
  assert.deepStrictEqual(refusal(canvasOf('b1?'), (each) => startFlow(each, 'z9')), { reason: 'notHeld' });
});

test('a line from each exit of a condition names the one it leaves, any number leaving one, and nothing on either way is due', () => {
  const queue = canvasOf('a1:done a2* a3 a4 b1');
  const joined = [['a1', 'a2'], ['a2', 'a3', 'yes'], ['a2', 'a4', 'no'], ['a2', 'b1', 'no']] as const;
  const drawn = joined.reduce((now, [from, to, exit]) => after(now, (each) => drawLine(each, from, to, exit)), queue);
  assert.deepStrictEqual(drawn, canvasOf('a1:done a2*>a1 a3>a2.yes a4>a2.no b1>a2.no'));
  assert.deepStrictEqual(due(drawn), []);
  assert.deepStrictEqual(flow(drawn, 'b1'), ['a1', 'a2', 'a3', 'a4', 'b1']);
});

test('the next node is added behind an exit of a condition, and a condition behind an action, each only laid out', () => {
  const [condition, next] = [node('a2*'), node('a3')].map(({ id, run, values, subject }) => ({ id, run, values, subject }));
  const placeless = (queue: CanvasQueue): CanvasQueue => ({ ...queue, nodes: queue.nodes.map((each) => ({ ...each, place: { x: 0, y: 0 } })) });
  const asked = after(canvasOf('a1'), (each) => addBehind(each, condition, 'a1'));
  assert.deepStrictEqual(placeless(asked), canvasOf('a1 a2*?>a1'));
  assert.deepStrictEqual(placeless(after(asked, (each) => addBehind(each, next, 'a2', 'no'))), canvasOf('a1 a2*?>a1 a3?>a2.no'));
  assert.deepStrictEqual(refusal(asked, (each) => addBehind(each, next, 'a2')), { reason: 'noExit' });
});

test('a line from a condition with no exit named, and one from an action with one, are refused', () => {
  const queue = canvasOf('a1 a2* a3');
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'a2', 'a3')), { reason: 'noExit' });
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'a1', 'a3', 'yes')), { reason: 'noExit' });
});

test('a node follows on one outcome of a condition alone, and on the other only once that line is cut', () => {
  const queue = canvasOf('a1* a2>a1.yes');
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'a1', 'a2', 'yes')), { reason: 'joined' });
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'a1', 'a2', 'no')), { reason: 'bothWays' });
  const cut = after(queue, (each) => cutLine(each, 'a1', 'a2'));
  assert.deepStrictEqual(cut, canvasOf('a1* a2'));
  assert.deepStrictEqual(after(cut, (each) => drawLine(each, 'a1', 'a2', 'no')), canvasOf('a1* a2>a1.no'));
  assert.deepStrictEqual(after(canvasOf('a1* b1* a2>a1.yes'), (each) => drawLine(each, 'b1', 'a2', 'no')), canvasOf('a1* b1* a2>a1.yes,b1.no'), 'each of two conditions by its own exit');
});

test('a condition has one way in, whatever stands at its other end', () => {
  for (const text of ['a1 a2 a3*>a1', 'a1:done a2 a3*>a1', 'a2 a3*>a1']) {
    assert.deepStrictEqual(refusal(canvasOf(text), (each) => drawLine(each, 'a2', 'a3')), { reason: 'oneWayIn' }, text);
  }
});

test('a circle through a condition is refused with it among the nodes, by whichever exit it would close', () => {
  const queue = canvasOf('a1 a2*>a1 a3>a2.yes a4>a2.no b1>a4');
  assert.deepStrictEqual(circle(queue, 'a3', 'a1'), ['a3', 'a2', 'a1']);
  assert.deepStrictEqual(circle(queue, 'b1', 'a1'), ['b1', 'a4', 'a2', 'a1']);
  assert.deepStrictEqual(circle(queue, 'a3', 'a2'), ['a3', 'a2'], 'before its one way in is looked at');
  const back = refusal(canvasOf('a1* a2>a1.yes a3*>a2'), (each) => drawLine(each, 'a3', 'a1', 'no'));
  assert.ok(back.reason === 'circle');
  assert.deepStrictEqual(back.circle.map(({ id }) => id), ['a3', 'a2', 'a1']);
  // Both ways may meet further on, which closes none.
  assert.deepStrictEqual(after(queue, (each) => drawLine(each, 'a3', 'b1')), canvasOf('a1 a2*>a1 a3>a2.yes a4>a2.no b1>a4,a3'));
});

test('a node added in the place of one not recorded leads to a condition that comes next there, or to what follows it where its one way in is taken', () => {
  const { id, run, values, subject } = node('a9');
  const waitsOf = (text: string) => after(canvasOf(text), (each) => addInPlace(each, { id, run, values, subject }, 'a1')).nodes.map((each) => [each.id, each.waitsFor, each.exits]);
  assert.deepStrictEqual(waitsOf('a1:notRecorded a2*>a1 a3>a2.yes'), [['a1', [], undefined], ['a2', ['a9'], undefined], ['a3', ['a2'], { a2: 'yes' }], ['a9', ['a1'], undefined]]);
  assert.deepStrictEqual(waitsOf('a1:notRecorded b1>a1 a2*>b1 a3>a2.yes'), [
    ['a1', [], undefined], ['b1', ['a1'], undefined], ['a2', ['b1'], undefined], ['a3', ['a2', 'a9'], { a2: 'yes' }], ['a9', ['a1'], undefined],
  ]);
});

test('from a condition decided or passed over a line leaves by the exit taken alone, and a node added behind another one is added with no line', () => {
  const queue = canvasOf('a1*:done=yes a2 b1*:skipped');
  assert.deepStrictEqual(after(queue, (each) => drawLine(each, 'a1', 'a2', 'yes')), canvasOf('a1*:done=yes a2>a1.yes b1*:skipped'));
  assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'a1', 'a2', 'no')), { reason: 'notTaken' });
  for (const exit of ['yes', 'no'] as const) {
    assert.deepStrictEqual(refusal(queue, (each) => drawLine(each, 'b1', 'a2', exit)), { reason: 'notTaken' }, 'one never asked has no way taken');
  }
  const { id, run, values, subject } = node('a9');
  const waitsOf = (exit: 'yes' | 'no') => after(queue, (each) => addBehind(each, { id, run, values, subject }, 'a1', exit)).nodes.at(-1)?.waitsFor;
  assert.deepStrictEqual([waitsOf('yes'), waitsOf('no')], [['a1'], []]);
});

test('a saved flow is added whole, each node waiting and only laid out, with its lines and exits, joined to nothing standing there and leaving it as it is', () => {
  const saved = canvasOf('s1:done s2*:done=yes>s1 s3:stopped>s2.yes s4>s2.no s5:running>s3,s4');
  const flow = flowOfNodes(saved.nodes.map((each, at) => ({ ...each, place: { x: at * NODE_STEP.x, y: 0 } })));
  const on = { kind: 'mission', path: 'mission_a/', title: 'Mission a' } as const;
  const ids = ['n1', 'n2', 'n3', 'n4', 'n5'];
  // One of each state, whatever step the mission stands at, with the same actions among them.
  const standing = canvasOf('a1:done a2:running>a1 a3:stopped a4?>a3 b1');
  const added = after(standing, (each) => addFlow(each, flow, ids, on, { x: 0, y: 1000 }));
  assert.deepStrictEqual(added.nodes.slice(0, 5), standing.nodes);
  assert.deepStrictEqual(added.nodes.slice(5), canvasOf('n1? n2*?>n1 n3?>n2.yes n4?>n2.no n5?>n3,n4').nodes.map((each, at) => ({ ...each, subject: on, run: saved.nodes[at].run, place: { x: at * NODE_STEP.x, y: 1000 } })));
  assert.deepStrictEqual([flowOf(added, 'n3').map(({ id }) => id), due(added)], [ids, due(standing)], 'nothing starts by it');
  const twice = after(added, (each) => addFlow(each, flow, ids.map((id) => `${id}0`), on, { x: 0, y: 1000 }));
  assert.strictEqual(twice.nodes.length, 15);
  assert.strictEqual(new Set(twice.nodes.slice(5).map(({ place }) => `${place.x} ${place.y}`)).size, 10, 'one put on another covers none of it');
  assert.deepStrictEqual(refusal(standing, (each) => addFlow(each, flow, ids, on, { x: Infinity, y: 0 })), { reason: 'noPlace' });
});

test("a flow put on an idea goes on over the mission made of it, and one put on that mission knows the idea by the nodes standing there", () => {
  const flow = flowOfNodes(canvasOf('s1 s2>s1').nodes);
  const idea = { kind: 'idea', path: 'ideas/a/', title: 'A' } as const;
  const mission = { kind: 'mission', path: 'mission_a/', title: 'Mission a' } as const;
  const added = after(canvasOf(''), (each) => addFlow(each, flow, ['n1', 'n2'], idea));
  const made = goOnAsMission(added, idea.path, mission) as CanvasQueue;
  assert.deepStrictEqual(made.nodes.map(({ id, waitsFor, subject }) => [id, waitsFor, subject]), [['n1', [], { ...mission, idea: idea.path }], ['n2', ['n1'], { ...mission, idea: idea.path }]]);
  assert.deepStrictEqual(after(made, (each) => addFlow(each, flow, ['n3', 'n4'], mission)).nodes[2].subject, { ...mission, idea: idea.path });
  assert.deepStrictEqual(after(canvasOf('a1'), (each) => addFlow(each, flow, ['n3', 'n4'], mission)).nodes[1].subject, mission);
});
