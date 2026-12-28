import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { NODE_STEP, NewNode, countAsDone, runAgain } from '../canvasChanges';
import { dueNodes } from '../canvasDue';
import { CanvasNode, CanvasQueue, NodePlace, readCanvasQueue } from '../canvasQueue';
import { CUT_OFF, addBehindRun, decideCondition, decideConditions, goOnAsMission, passOverRounds, stopCutOff, takeHandRun } from '../canvasUpkeep';
import { ROUND_RECIPE } from '../queueActions';
import type { Outcome } from '../canvasQueue';
import { canvasOf, node } from './shortCanvas';

// What the canvas's queue changes by itself: the nodes it sets into the way of an idea or a mission,
// an idea's nodes going on as its mission's, what a reload cut off, the review rounds passed over, and
// the conditions decided.

const { x: X, y: Y } = NODE_STEP;

/** What `change` gives of `queue`, checking that the queue it was asked of is left as it was and that the one given reads back whole. */
function made<T extends CanvasQueue | undefined>(queue: CanvasQueue, change: (queue: CanvasQueue) => T): T {
  const before = structuredClone(queue);
  const result = change(queue);
  assert.deepStrictEqual(queue, before);
  if (result !== undefined) {
    assert.deepStrictEqual(readCanvasQueue(JSON.parse(JSON.stringify(result))), result);
  }
  return result;
}

/** What is given to add the node of the id `id`. */
function fresh(id: string): NewNode {
  const { subject, run, values } = node(id);
  return { id, subject, run, values };
}

/** `queue` with its nodes standing at `places`, by their ids. */
function at(queue: CanvasQueue, places: Record<string, NodePlace>): CanvasQueue {
  return { ...queue, nodes: queue.nodes.map((each) => ({ ...each, place: places[each.id] ?? each.place })) };
}

/** `queue` with every node at one place, for a comparison of all else. */
const placeless = (queue: CanvasQueue | undefined): CanvasQueue | undefined => queue && { ...queue, nodes: queue.nodes.map((each) => ({ ...each, place: { x: 0, y: 0 } })) };
const placeOf = (queue: CanvasQueue | undefined, id: string): NodePlace | undefined => queue?.nodes.find((each) => each.id === id)?.place;
const due = (queue: CanvasQueue): string[] => dueNodes(queue).map(({ id }) => id);
const ended = (queue: CanvasQueue, id: string, state: CanvasNode['state'] = 'done'): CanvasQueue => ({ ...queue, nodes: queue.nodes.map((each) => (each.id === id ? { ...each, state } : each)) });

/** The queue the short form `text` stands for, once a run by hand on mission `a`, the node a9, was taken into it. */
const byHand = (text: string): CanvasQueue | undefined => placeless(made(canvasOf(text), (queue) => takeHandRun(queue, fresh('a9'))));
/** The queue the short form `text` stands for, once `id` was clicked during a run, behind those of `ahead`. */
const clicked = (text: string, id: string, ...ahead: string[]): CanvasQueue | undefined => placeless(made(canvasOf(text), (queue) => addBehindRun(queue, fresh(id), ahead)));

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasUpkeep.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('a run by hand gets a running node ahead of the nodes that come next, the line that led to them leading through it', () => {
  assert.deepStrictEqual(byHand('a1:done a2>a1 a3>a2 b1>a2'), canvasOf('a1:done a2>a9 a3>a2 b1>a2 a9:running>a1'));
  assert.deepStrictEqual(byHand('a1'), canvasOf('a1>a9 a9:running'));
});

test('a run by hand goes ahead of every node that is next, joined or not, only laid out or released, and releases none', () => {
  const taken = byHand('a1:done a2>a1 a3>a1 a4? a5?>a4');
  assert.deepStrictEqual(taken, canvasOf('a1:done a2>a9 a3>a9 a4?>a9 a5?>a4 a9:running>a1'));
  assert.deepStrictEqual(due(ended(taken!, 'a9')), ['a2']);
  assert.deepStrictEqual(due(ended(taken!, 'a9', 'stopped')), [], 'a stopped run by hand holds them all');
});

test('a node behind another one of its mission is not next, also where the line leads through another mission, unless what stands between is done', () => {
  assert.deepStrictEqual(byHand('a1 b1>a1 a2>b1'), canvasOf('a1>a9 b1>a1 a2>b1 a9:running'));
  assert.deepStrictEqual(byHand('a1 b1:done>a1 a2>b1'), canvasOf('a1>a9 b1:done>a1 a2>b1,a9 a9:running'));
});

test('what a next node waits for that is still to be done, or was removed, goes on holding it behind a run by hand', () => {
  const taken = byHand('a1:done b1 a2>a1,b1,z9');
  assert.deepStrictEqual(taken, canvasOf('a1:done b1 a2>b1,z9,a9 a9:running>a1'));
  assert.deepStrictEqual(due(ended(taken!, 'a9')), ['b1']);
});

test('a run by hand gets no node where nothing of its idea or mission waits', () => {
  for (const text of ['', 'b1', 'a1:done b1>a1', 'a1:running', 'a1:stopped', 'a1:notRecorded']) {
    assert.strictEqual(byHand(text), undefined, text);
  }
  const idea = { ...fresh('a9'), subject: { kind: 'idea' as const, path: 'mission_a/', title: '' } };
  assert.strictEqual(takeHandRun(canvasOf('a1'), idea), undefined);
});

test('what a stopped node of the mission holds is left to it by a run by hand, and what it does not hold is not', () => {
  assert.strictEqual(byHand('a1:stopped a2>a1 a3>a2'), undefined);
  assert.strictEqual(byHand('a1:stopped b1>a1 a2>b1'), undefined);
  assert.deepStrictEqual(byHand('a1:stopped a2>a1 a3'), canvasOf('a1:stopped a2>a1 a3>a9 a9:running'));
  assert.deepStrictEqual(byHand('b1:stopped a1>b1'), canvasOf('b1:stopped a1>b1,a9 a9:running'), "another mission's stop keeps nothing of this one from the run");
});

test('a node set in closes no circle, also where a line over leads from one next node to another', () => {
  assert.deepStrictEqual(byHand('a1 a2:skipped>a1 a3>a2'), canvasOf('a1>a9 a2:skipped>a1 a3>a2,a9 a9:running'));
  assert.deepStrictEqual(clicked('a1 a2:skipped>a1 a3:running>a2 a4>a3', 'a5'), canvasOf('a1 a2:skipped>a1 a3:running>a2 a4>a5 a5>a3'));
  assert.deepStrictEqual(clicked('a1:running a2>a3 a3', 'a4', 'a2'), canvasOf('a1:running a2>a3 a3 a4>a2'), 'the user set the one clicked first behind the next node');
});

test('an action clicked during a run gets a released node directly behind it, the line that led to the next node leading through it', () => {
  const queue = clicked('a1:running a2?>a1 a3?>a2 b1>a1', 'a9');
  assert.deepStrictEqual(queue, canvasOf('a1:running a2?>a9 a3?>a2 b1>a1 a9>a1'));
  assert.deepStrictEqual(due(queue!), []);
  assert.deepStrictEqual(due(ended(queue!, 'a1')), ['b1', 'a9']);
});

test('an action clicked goes ahead also of what no line joins to the run, and of what a stopped node holds', () => {
  const queue = clicked('a1:running a2 b1:done a3>b1', 'a9');
  assert.deepStrictEqual(queue, canvasOf('a1:running a2>a9 b1:done a3>b1,a9 a9>a1'));
  assert.deepStrictEqual(due(ended(queue!, 'a1')), ['a9']);
  assert.deepStrictEqual(clicked('a1:running a2:stopped a3>a2', 'a9'), canvasOf('a1:running a2:stopped a3>a2,a9 a9>a1'));
});

test('several actions clicked during one run stand in the order of their clicks, whichever was typed last', () => {
  /** The order the nodes c, clicked as 1, 2, and 3, run in when they are added in the order of `typed`. */
  const order = (...typed: number[]): string[] => {
    const added: number[] = [];
    let queue = canvasOf('a4:running a5>a4');
    for (const click of typed) {
      const ahead = added.filter((each) => each < click).map((each) => `a${each}`);
      queue = made(queue, (each) => addBehindRun(each, fresh(`a${click}`), ahead));
      added.push(click);
    }
    const ran: string[] = [];
    for (let next = ['a4']; next.length > 0; next = due(queue)) {
      assert.strictEqual(next.length, 1);
      ran.push(next[0]);
      queue = ended(queue, next[0]);
    }
    return ran;
  };
  for (const typed of [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]) {
    assert.deepStrictEqual(order(...typed), ['a4', 'a1', 'a2', 'a3', 'a5'], typed.join());
  }
  assert.deepStrictEqual(clicked('a1:running a2>a1 a3>a2', 'a9', 'a2'), canvasOf('a1:running a2>a1 a3>a9 a9>a2'));
  assert.deepStrictEqual(clicked('a1:running a3>a1', 'a9', 'a2'), canvasOf('a1:running a3>a9 a9>a1'), 'one clicked before was removed since');
});

test('an action clicked during a run that has no node waits for nothing, and the run then gets its node ahead of it', () => {
  const alone = made(canvasOf('b1'), (queue) => addBehindRun(queue, fresh('a1'), []));
  assert.deepStrictEqual(placeless(alone), canvasOf('b1 a1'));
  const taken = made(alone, (queue) => takeHandRun(queue, fresh('a9')));
  assert.deepStrictEqual(placeless(taken), canvasOf('b1 a1>a9 a9:running'));
  assert.deepStrictEqual(placeless(made(taken!, (queue) => addBehindRun(queue, fresh('a2'), ['a1']))), canvasOf('b1 a1>a9 a9:running a2>a1'));
  assert.deepStrictEqual(clicked('a1:stopped a2>a1', 'a9'), canvasOf('a1:stopped a2>a1,a9 a9'));
});

test('a node set in goes to the nearest free spot, below the line it was set into where nothing nearer is free, and no other is moved', () => {
  const row = { a1: { x: 0, y: 0 }, a2: { x: X, y: 0 } };
  const taken = made(at(canvasOf('a1:done a2>a1'), row), (queue) => takeHandRun(queue, fresh('a9')));
  assert.deepStrictEqual(taken?.nodes.map(({ place }) => place), [row.a1, row.a2, { x: X / 2, y: Y }]);
  const behind = made(at(canvasOf('a1:running a2>a1'), row), (queue) => addBehindRun(queue, fresh('a9'), []));
  assert.deepStrictEqual(behind.nodes.map(({ place }) => place), [row.a1, row.a2, { x: X / 2, y: Y }]);
  assert.deepStrictEqual(placeOf(made(behind, (queue) => addBehindRun(queue, fresh('a8'), ['a9'])), 'a8'), { x: X * 1.5, y: Y }, 'beside the one clicked before it');
  // With room beside it the node stands there.
  assert.deepStrictEqual(placeOf(made(at(canvasOf('a1'), { a1: { x: 40, y: 7 } }), (queue) => takeHandRun(queue, fresh('a9'))), 'a9'), { x: 40 - X, y: 7 });
  assert.deepStrictEqual(placeOf(made(at(canvasOf('a1:running a2>a1'), { a2: { x: 5 * X, y: 0 } }), (queue) => addBehindRun(queue, fresh('a9'), [])), 'a9'), { x: X, y: 0 });
});

test('where nothing of its idea or mission stood, the nodes go below everything on the canvas, and none ever covers another', () => {
  const others = at(canvasOf('b1 c1'), { b1: { x: 30, y: 0 }, c1: { x: 900, y: 500 } });
  let queue = made(others, (each) => addBehindRun(each, fresh('a1'), []));
  assert.deepStrictEqual(placeOf(queue, 'a1'), { x: 30, y: 500 + Y });
  queue = made(queue, (each) => takeHandRun(each, fresh('a9')))!;
  assert.deepStrictEqual(placeOf(queue, 'a9'), { x: 30 - X, y: 500 + Y });
  for (const id of ['a2', 'a3', 'a4', 'a5']) {
    queue = made(queue, (each) => addBehindRun(each, fresh(id), []));
  }
  for (const one of queue.nodes) {
    assert.ok(queue.nodes.every((each) => each === one || Math.abs(each.place.x - one.place.x) >= X || Math.abs(each.place.y - one.place.y) >= Y), one.id);
  }
});

test("an idea's nodes go on as its mission's under their ids, with their turns, places, and lines, beside those the mission has", () => {
  const idea = { kind: 'idea', path: 'ideas/one/', title: 'One' } as const;
  const base = at(canvasOf('a1:done a2?>a1,b1 b1 c1>a2'), { a2: { x: 5, y: 6 } });
  const queue = { ...base, nodes: base.nodes.map((each) => (each.id.startsWith('a') ? { ...each, subject: idea } : each)) };
  const next = made(queue, (each) => goOnAsMission(each, 'ideas/one/', { path: 'mission_b/', title: 'Made' }));
  const subject = { kind: 'mission', path: 'mission_b/', title: 'Made', idea: 'ideas/one/' } as const;
  assert.deepStrictEqual(next, { ...queue, nodes: queue.nodes.map((each) => (each.id.startsWith('a') ? { ...each, subject } : each)) });
  assert.deepStrictEqual(due(ended({ ...next!, nodes: next!.nodes.map((each) => ({ ...each, released: true })) }, 'b1', 'running')), [], 'they and the nodes the mission had run one after another');
  assert.strictEqual(goOnAsMission(queue, 'ideas/two/', { path: 'mission_b/', title: 'Made' }), undefined);
  assert.strictEqual(goOnAsMission(queue, 'mission_b/', { path: 'mission_c/', title: 'Made' }), undefined, 'a mission is no idea of its path');
});

test('every running node is stopped as cut off, nothing else changed, and is set going again as any stopped one', () => {
  const queue = { ...canvasOf('a1:done a2:running>a1 a3>a2 b1:running c1:stopped d1:skipped d2?'), paused: true };
  const cut = made(queue, stopCutOff);
  const expected = canvasOf('a1:done a2:stopped>a1 a3>a2 b1:stopped c1:stopped d1:skipped d2?').nodes;
  assert.deepStrictEqual(cut, { paused: true, nodes: expected.map((each) => (['a2', 'b1'].includes(each.id) ? { ...each, note: CUT_OFF } : each)) });
  assert.strictEqual(stopCutOff(cut!), undefined, 'there is nothing to change where none runs');
  for (const change of [runAgain(cut!, 'a2'), countAsDone(cut!, 'a2')]) {
    assert.ok('queue' in change && !('note' in change.queue.nodes[1]));
  }
});

/** The ids of the nodes passed over behind the node `id`, those named in `rounds` being review rounds, checking that nothing else is changed. */
function passed(text: string, id: string, ...rounds: string[]): string[] {
  const base = canvasOf(text);
  const queue: CanvasQueue = { ...base, nodes: base.nodes.map((each) => (rounds.includes(each.id) ? { ...each, run: { kind: 'recipe', recipe: ROUND_RECIPE, variant: each.id } } : each)) };
  const now = made(queue, (each) => passOverRounds(each, id, 'Converged'));
  const skipped = now.nodes.filter((each, index) => each !== queue.nodes[index]).map((each) => each.id);
  assert.deepStrictEqual(now, { ...queue, nodes: queue.nodes.map((each) => (skipped.includes(each.id) ? { ...each, state: 'skipped', note: 'Converged' } : each)) });
  assert.strictEqual(now === queue, skipped.length === 0, 'the queue itself where nothing is passed over');
  return skipped;
}

test('the rounds joined directly behind a round are passed over, up to the first other node', () => {
  assert.deepStrictEqual(passed('a1:done a2>a1 a3>a2 a4>a3 a5>a4', 'a1', 'a1', 'a2', 'a3', 'a5'), ['a2', 'a3']);
  assert.deepStrictEqual(passed('a3?>a2 a1:done a2>a1 a4>a1', 'a1', 'a1', 'a2', 'a3', 'a4'), ['a3', 'a2', 'a4'], 'on every line, whatever their turns, also one only laid out');
  assert.deepStrictEqual(passed('a1:done a2>a1 a3>a2', 'a1', 'a1', 'a3'), []);
  assert.deepStrictEqual(passed('a1:done a2>a1', 'a1', 'a2'), [], 'behind another action a round runs');
  assert.deepStrictEqual(passed('a1:done a2', 'a1', 'a1', 'a2'), [], 'a round no line joins to it runs');
  assert.deepStrictEqual(passed('a1:done b1>a1 a2>b1', 'a1', 'a1', 'a2', 'b1'), [], "another mission's round runs, and what is joined through it");
  assert.deepStrictEqual(passed('a1:done a2:done>a1 a3>a2', 'a1', 'a1', 'a2', 'a3'), []);
  assert.deepStrictEqual(passed('a1:done', 'z9', 'a1'), []);
});

test("a round that waits for another action of its mission too is not passed over, while one waiting for another mission's is", () => {
  assert.deepStrictEqual(passed('a1:done a2>a1 a3>a1,a2 a4>a3', 'a1', 'a1', 'a3', 'a4'), []);
  assert.deepStrictEqual(passed('a1:done a2:done a3>a1,a2 b1 a4>a3,b1,z9', 'a1', 'a1', 'a3', 'a4'), ['a3', 'a4']);
});

test('a node set in goes ahead of a condition that comes next, which then asks once that one is done', () => {
  assert.deepStrictEqual(byHand('a1:done a2*>a1 a3>a2.yes'), canvasOf('a1:done a2*>a9 a3>a2.yes a9:running>a1'));
  assert.deepStrictEqual(byHand('a2*'), canvasOf('a2*>a9 a9:running'));
  assert.deepStrictEqual(clicked('a1:running a2*>a1 a3>a2.yes a4>a2.no', 'a9'), canvasOf('a1:running a2*>a9 a3>a2.yes a4>a2.no a9>a1'));
});

test('a condition whose one way in still holds it gets no second one, what follows it on its idea or mission waiting for the node set in', () => {
  assert.deepStrictEqual(byHand('b1 a2*>b1 a3>a2.yes a4>a3 b2>a2.no'), canvasOf('b1 a2*>b1 a3>a2.yes,a9 a4>a3 b2>a2.no a9:running'));
  assert.deepStrictEqual(byHand('a2*>z9 a3*>a2.no a4>a3.yes'), canvasOf('a2*>z9 a3*>a2.no a4>a3.yes,a9 a9:running'), 'also on through a further condition');
  assert.deepStrictEqual(clicked('a1:running b1:done a2*>b1 a3>a2.yes', 'a9'), canvasOf('a1:running b1:done a2*>b1 a3>a2.yes,a9 a9>a1'));
});

test('a node set in follows on no outcome, so a line from a condition over stays on its node', () => {
  assert.deepStrictEqual(byHand('a1*:done a2>a1.yes a3>a1.no'), canvasOf('a1*:done a2>a1.yes,a9 a3>a1.no,a9 a9:running'));
});

test('a condition ends the group of rounds passed over', () => {
  assert.deepStrictEqual(passed('a1:done a2>a1 a3*>a2 a4>a3.yes a5>a3.no', 'a1', 'a1', 'a2', 'a4', 'a5'), ['a2']);
});

/** The queue the short form `text` stands for, once its condition `id` was decided as `outcome`, and the ids of the nodes that passed over, checking that each is noted with the branch and that nothing else but the condition is changed. */
function decided(text: string, id: string, outcome: Outcome): { queue: CanvasQueue; passed: string[] } {
  const before = canvasOf(text);
  const queue = made(before, (each) => decideCondition(each, id, outcome));
  const passed = queue.nodes.filter((each, index) => each.id !== id && each !== before.nodes[index]).map((each) => each.id);
  const note = `Not on the way taken: Open questions left? ${outcome === 'yes' ? 'Yes' : 'No'}`;
  const expected = before.nodes.map((each) => (each.id === id ? { ...each, state: 'done', outcome } : passed.includes(each.id) ? { ...each, state: 'skipped', note } : each));
  assert.deepStrictEqual(queue, { ...before, nodes: expected });
  return { queue, passed };
}
const passedBy = (text: string, id: string, outcome: Outcome): string[] => decided(text, id, outcome).passed;

test('a branch decided has every node on the way not taken alone passed over, and the way taken go on, whichever it is', () => {
  const text = 'a1:done a2*>a1 a3>a2.yes a4>a3 a5>a2.no a6?>a5';
  const yes = decided(text, 'a2', 'yes');
  assert.deepStrictEqual([yes.passed, due(yes.queue)], [['a5', 'a6'], ['a3']], 'one only laid out too');
  const no = decided(text, 'a2', 'no');
  assert.deepStrictEqual([no.passed, due(no.queue)], [['a3', 'a4'], ['a5']]);
  assert.deepStrictEqual(passedBy('a2* a3>a2.yes a4>a2.yes', 'a2', 'no'), ['a3', 'a4'], 'every node on one exit');
  assert.deepStrictEqual(passedBy('a2* a3>a2.yes', 'a2', 'yes'), [], 'nothing stands on the other way');
});

test('a node of the way not taken is passed over also where it waits for something outside that way', () => {
  for (const further of ['a7', 'b1', 'z9']) {
    assert.deepStrictEqual(passedBy(`a7 b1 a2* a3>a2.no,${further} a4>a3`, 'a2', 'yes'), ['a3', 'a4'], further);
  }
});

test('the node where both ways meet starts once the way taken has reached it, also where one exit leads straight to it', () => {
  const text = 'a2* a3>a2.yes a4>a2.no a5>a3,a4 a6>a5';
  for (const [outcome, taken, left] of [['yes', 'a3', 'a4'], ['no', 'a4', 'a3']] as const) {
    const { queue, passed } = decided(text, 'a2', outcome);
    assert.deepStrictEqual([passed, due(queue), due(ended(queue, taken))], [[left], [taken], ['a5']], outcome);
  }
  const straight = 'a2* a3>a2.yes a5>a3,a2.no';
  const yes = decided(straight, 'a2', 'yes');
  assert.deepStrictEqual([yes.passed, due(yes.queue), due(ended(yes.queue, 'a3'))], [[], ['a3'], ['a5']]);
  const no = decided(straight, 'a2', 'no');
  assert.deepStrictEqual([no.passed, due(no.queue)], [['a3'], ['a5']]);
});

test('a node of another mission is never passed over by a branch, and takes its wait for a passed over one as done', () => {
  const { queue, passed } = decided('a2* a3>a2.yes b1>a3 b2>a2.yes a4>b1 a5>a2.no c1>b1', 'a2', 'no');
  assert.deepStrictEqual(passed, ['a3', 'a4'], 'what the way not taken leads to alone is, also through another mission');
  assert.deepStrictEqual(due(queue), ['b1', 'a5']);
  assert.deepStrictEqual(due(ended(queue, 'b1')), ['b2', 'a5', 'c1']);
});

test('a condition on the way not taken is passed over with both its ways, and one on the way taken decides its own later', () => {
  const text = 'a1* a2*>a1.yes a3>a2.yes a4>a2.no a5>a1.no a6>a4,a5';
  assert.deepStrictEqual(passedBy(text, 'a1', 'no'), ['a2', 'a3', 'a4']);
  const first = decided(text, 'a1', 'yes');
  assert.deepStrictEqual([first.passed, due(first.queue)], [['a5'], []], 'the next condition holds both its ways');
  const second = made(first.queue, (each) => decideCondition(each, 'a2', 'yes'));
  assert.deepStrictEqual(second.nodes.map(({ state }) => state), ['done', 'done', 'waiting', 'skipped', 'skipped', 'skipped']);
  assert.strictEqual(second.nodes[4].note, 'Not on the way taken: Open questions left? Yes');
});

test('the conditions that come next are decided one behind the other, also under a pause, and one that cannot be told stays waiting', () => {
  const queue = { ...canvasOf('a1:done a2*>a1 a3*>a2.no a4>a3.yes a5>a3.no b1* b2>b1.yes c1:stopped c2*>c1 d1:running d2* e1*?'), paused: true };
  const asked: string[] = [];
  const now = made(queue, (each) =>
    decideConditions(each, ({ id }) => {
      asked.push(id);
      return id === 'b1' ? undefined : 'no';
    }),
  );
  assert.deepStrictEqual(asked, ['a2', 'a3', 'b1'], 'none behind a stopped node, beside a run of its mission, or only laid out');
  const states = Object.fromEntries(now.nodes.map(({ id, state }) => [id, state]));
  assert.deepStrictEqual(states, { a1: 'done', a2: 'done', a3: 'done', a4: 'skipped', a5: 'waiting', b1: 'waiting', b2: 'waiting', c1: 'stopped', c2: 'waiting', d1: 'running', d2: 'waiting', e1: 'waiting' });
  assert.strictEqual(decideConditions(now, () => undefined), now, 'the queue itself where nothing is decided');
});
