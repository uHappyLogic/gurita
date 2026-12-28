import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { countAsDone, runAgain } from '../canvasChanges';
import { dueNodes } from '../canvasDue';
import { cutLine, startFlow } from '../canvasLines';
import { ACTION_STATES, CanvasNode, CanvasQueue, readCanvasQueue } from '../canvasQueue';
import { stopCutOff } from '../canvasUpkeep';
import { Hold, NODE_GONE, canvasHeldMessage, canvasHold, canvasHoldsToTell, canvasWork, setHeld } from '../canvasWork';
import { canvasOf } from './shortCanvas';

// What a side-bar row, a page, the bell, and the notifications tell of the canvas's queue.

const mission = (letter: string) => ({ kind: 'mission', path: `mission_${letter}/` }) as const;
/** What `text` holds waiting for the mission `letter`. */
const work = (text: string, letter = 'a') => canvasWork(canvasOf(text), mission(letter));
/** The parts of the line behind the next node and the count behind it. */
const waits = (queue: CanvasQueue) => canvasWork(queue, mission('a'))?.line.split(' · ').slice(2).join(' · ');
/** The ids the list names, in its order. */
const order = (text: string) => work(text)?.list.slice(1).map((line) => line.split(' ').at(-1));

/** `queue` with every node in `ids` changed by `change`. */
function put(queue: CanvasQueue, ids: readonly string[], change: Partial<CanvasNode>): CanvasQueue {
  return { ...queue, nodes: queue.nodes.map((each) => (ids.includes(each.id) ? { ...each, ...change } : each)) };
}

/** Runs `check` while the engine holds the nodes `holds` names. */
function whileHeld(holds: Record<string, Hold>, check: () => void): void {
  setHeld(new Map(Object.entries(holds)));
  try {
    check();
  } finally {
    setHeld(new Map());
  }
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasWork.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('a mission or an idea with no node, or with none waiting, has nothing to tell', () => {
  for (const state of ACTION_STATES.filter((each) => each !== 'waiting')) {
    assert.strictEqual(work(`a1:${state} b1`), undefined, state);
  }
  assert.strictEqual(work(''), undefined);
  assert.strictEqual(work('b1'), undefined);
  assert.strictEqual(canvasWork(canvasOf('a1'), { kind: 'idea', path: 'mission_a/' }), undefined, 'a node of the other kind is not its own');
});

test('the waiting nodes alone are counted and listed, those of other missions left out', () => {
  assert.deepStrictEqual(work('a1:done a2:running>a1 a3>a2 b1 a4?>a3'), {
    count: '2 queued',
    list: ['Queued actions: 2', '1. Recipe a3', '2. Recipe a4'],
    line: 'Next in the queue: Recipe a3 · 1 behind it · waits for the running Recipe a2',
  });
  assert.strictEqual(work('a1')?.line, 'Next in the queue: Recipe a1 · none behind it · starts as soon as it can');
});

test('a node is named as its button is, with its subject on one line', () => {
  const run = { kind: 'recipe', recipe: 'answer-open-question', variant: 'default' } as const;
  const queue = put(canvasOf('a1 b1>a1'), ['a1'], { run, values: { 'Short Title': 'Page order', 'answer text': 'By\ntopic' } });
  assert.strictEqual(canvasWork(queue, mission('a'))?.list[1], '1. Answer (Page order)');
  assert.ok(canvasWork(queue, mission('b'))?.line.endsWith(' · waits for Answer (Page order) of Mission a'));
});

test('the nodes are listed in the order they are to run in, whatever turn they have', () => {
  assert.deepStrictEqual(order('a3>a2 a2>a1 a1'), ['a1', 'a2', 'a3'], 'the lines before the turn');
  assert.deepStrictEqual(order('a2>b1 b1>a1 a1'), ['a1', 'a2'], 'also a line through another mission');
  assert.deepStrictEqual(order('a2 a1'), ['a2', 'a1'], 'the turn where no line leads');
  assert.deepStrictEqual(order('a1>b1 a2 b1'), ['a2', 'a1'], 'a free one before an earlier one that waits');
  assert.deepStrictEqual(order('a1? a2>b1 a3 b1:running'), ['a3', 'a2', 'a1'], 'one not started last');
  assert.deepStrictEqual(order('a1>gone a2>b1 a3>c1 b1 c1:stopped'), ['a2', 'a1', 'a3'], 'what goes on by itself before what the user must let go on');
  assert.deepStrictEqual(order('a1:running a2>a1 a3'), ['a2', 'a3'], 'what a going run lets go on is free by its end');
  assert.deepStrictEqual(order('a1 a2>a1 a3'), ['a1', 'a2', 'a3'], 'and so is what each listed one lets go on');
  assert.deepStrictEqual(order('a1>a2 a2>a1'), ['a1', 'a2'], 'a stored circle ends too');
});

test('the next node told is the one that is due, wherever one is', () => {
  for (const text of ['a2 a1', 'a1>b1 a2 b1', 'a1? a2', 'a1:stopped a2>a1 a3', 'a1:done a3>a2 a2>a1', 'a1>gone a2']) {
    const [due] = dueNodes(canvasOf(text)).filter(({ id }) => id.startsWith('a'));
    assert.strictEqual(order(text)?.[0], due.id, text);
  }
});

test('the line names everything the next node waits for', () => {
  assert.strictEqual(waits(canvasOf('a1:stopped a2>a1')), 'waits for the stopped Recipe a1');
  assert.strictEqual(waits(canvasOf('a1:running a2')), 'waits for the running Recipe a1', 'a run no line joins to it included');
  assert.strictEqual(waits(canvasOf('a1:stopped a2')), 'starts as soon as it can', 'but no stopped node that no line joins to it');
  assert.strictEqual(waits(canvasOf('a1>b1,c1,d1,gone b1 c1:stopped d1:done')), 'waits for Recipe b1 of Mission b, the stopped Recipe c1 of Mission c, and an action no longer in the queue');
  assert.strictEqual(waits({ ...canvasOf('a1'), paused: true }), 'waits for the queue to be resumed');
  assert.strictEqual(
    waits({ ...canvasOf('a1:running a2?>a1,b1 b1'), paused: true }),
    'waits for the running Recipe a1, Recipe b1 of Mission b, its flow to be started, and the queue to be resumed',
  );
  for (const state of ['done', 'skipped', 'notRecorded']) {
    assert.strictEqual(waits(canvasOf(`a1>b1 b1:${state}`)), 'starts as soon as it can', state);
  }
});

test('a flow still to be started is named until it is started, wherever ahead of the next node its laid out node stands', () => {
  for (const text of ['a1?', 'a1?>b1 b1:done']) {
    assert.strictEqual(waits(canvasOf(text)), 'waits for its flow to be started', text);
  }
  const far = canvasOf('a1>b1 b1>c1 c1?');
  assert.strictEqual(waits(far), 'waits for Recipe b1 of Mission b and its flow to be started');
  const started = startFlow(far, 'a1');
  assert.ok('queue' in started);
  assert.strictEqual(waits(started.queue), 'waits for Recipe b1 of Mission b');
  // One laid out behind the next node, or in another flow, keeps nothing back.
  assert.strictEqual(waits(canvasOf('a1 a2?>a1 a3? b1?')), 'starts as soon as it can');
});

test('the line names the cause the engine holds the next node for, awaited or not, and only that one\'s', () => {
  whileHeld({ a1: { cause: 'No variant of it can be queued now', awaited: true } }, () => {
    assert.strictEqual(waits(canvasOf('a1 a2>a1')), 'No variant of it can be queued now');
    assert.strictEqual(waits({ ...canvasOf('a1'), paused: true }), 'waits for the queue to be resumed · No variant of it can be queued now');
    assert.strictEqual(waits(canvasOf('a2')), 'starts as soon as it can');
  });
});

/** What holds the mission `a` in `queue`. */
const hold = (queue: CanvasQueue) => canvasHold(queue, mission('a'));

test('taking nodes as held tells whether that changed anything, a cause no more awaited included', () => {
  assert.strictEqual(setHeld(new Map([['a1', { cause: 'Gone', awaited: true as const }]])), true);
  assert.strictEqual(setHeld(new Map([['a1', { cause: 'Gone', awaited: true as const }]])), false);
  assert.strictEqual(setHeld(new Map([['a1', { cause: 'Gone' }]])), true);
  assert.strictEqual(setHeld(new Map()), true);
});

test('a mission is held by a stopped node, told with how it ended, whatever else of it goes on', () => {
  const stop = 'Recipe a1 · Stopped · Ended before it was done';
  for (const text of ['a1:stopped', 'a1:stopped a2>a1', 'a1:stopped a2:running', 'a1:stopped a2']) {
    assert.strictEqual(hold(canvasOf(text)), stop, text);
  }
  const queue = canvasOf('a1:stopped');
  assert.strictEqual(hold(put(queue, ['a1'], { end: { line: 2, total: 4, skill: 'derive-tasks' } })), 'Recipe a1 · Stopped · On line 2 of 4: derive-tasks');
  assert.strictEqual(hold(put(queue, ['a1'], { note: 'Cut off' })), 'Recipe a1 · Cut off');
  assert.strictEqual(canvasHold(queue, { kind: 'idea', path: 'mission_a/' }), undefined, 'a node of the other kind is not its own');
});

test('a mission is held by a wait on a removed node once nothing else keeps that node back', () => {
  for (const text of ['a1>gone', 'a1>gone,b1 b1:done', 'a1>gone a2:running']) {
    assert.strictEqual(hold(canvasOf(text)), `Recipe a1 · ${NODE_GONE}`, text);
  }
  for (const text of ['a1>gone,b1 b1', 'a1?>gone', 'a1:done>gone']) {
    assert.strictEqual(hold(canvasOf(text)), undefined, text);
  }
});

test('a mission is not held by what waits, is only laid out, or stands behind what another one is held by', () => {
  for (const text of ['a1', 'a1?', 'a1:running a2>a1', 'a1>b1 b1:stopped', 'a1>b1 b1>gone', 'a1:done a2:skipped a3:notRecorded']) {
    assert.strictEqual(hold(canvasOf(text)), undefined, text);
  }
});

test('a cause of the engine holds a mission, unless its node only waits for what comes by itself or is not free', () => {
  whileHeld({ a1: { cause: 'Gone' } }, () => {
    assert.strictEqual(hold(canvasOf('a1 a2')), 'Recipe a1 · Gone');
    assert.strictEqual(hold({ ...canvasOf('a1'), paused: true }), 'Recipe a1 · Gone');
    assert.strictEqual(hold(canvasOf('a1>b1 b1')), undefined);
  });
  whileHeld({ a1: { cause: 'Its scope is held by Gamma', awaited: true } }, () => assert.strictEqual(hold(canvasOf('a1')), undefined));
});

test('everything that holds one mission is told', () => {
  assert.strictEqual(hold(canvasOf('a1:stopped a2>gone')), `Recipe a1 · Stopped · Ended before it was done; Recipe a2 · ${NODE_GONE}`);
});

/** The ids of the nodes of `queue` noted as told of. */
const noted = (queue: CanvasQueue) => queue.nodes.filter(({ told }) => told).map(({ id }) => id);
const told = (text: string, ...ids: string[]) => put(canvasOf(text), ids, { told: true });

test('a hold is to be told of until that is noted, which the store keeps, and a further one of the same mission anew', () => {
  whileHeld({ b1: { cause: 'Gone' } }, () => {
    const first = canvasHoldsToTell(canvasOf('a1:stopped b1 a2>gone c1>a1'));
    assert.deepStrictEqual(first.held, [
      { name: 'Mission a', hold: `Recipe a1 · Stopped · Ended before it was done; Recipe a2 · ${NODE_GONE}` },
      { name: 'Mission b', hold: 'Recipe b1 · Gone' },
    ]);
    assert.deepStrictEqual(noted(first.queue), ['a1', 'b1', 'a2']);
    const kept = readCanvasQueue(JSON.parse(JSON.stringify(first.queue)));
    assert.deepStrictEqual(kept, first.queue);
    const again = canvasHoldsToTell(kept);
    assert.deepStrictEqual([again.held, again.queue === kept], [[], true], 'nothing is left to tell or to keep');
  });
  const further = canvasHoldsToTell(told('a1:stopped a2:stopped', 'a1'));
  assert.deepStrictEqual(further.held, [{ name: 'Mission a', hold: 'Recipe a2 · Stopped · Ended before it was done' }]);
  assert.deepStrictEqual(noted(further.queue), ['a1', 'a2']);
});

test('a note goes once its node holds nothing any more, and stays while that is not known', () => {
  const after = (queue: CanvasQueue) => {
    const { held, queue: next } = canvasHoldsToTell(queue);
    assert.deepStrictEqual(held, []);
    return noted(next);
  };
  assert.deepStrictEqual(after(told('a1:running b1:done c1>a1', 'a1', 'b1', 'c1')), []);
  assert.deepStrictEqual(after(told('a1', 'a1')), ['a1'], 'a free node not looked at');
  assert.deepStrictEqual(after({ ...told('a1', 'a1'), paused: true }), ['a1']);
  assert.deepStrictEqual(after(told('a1 a2:running', 'a1')), ['a1'], 'a free node while another of its mission runs');
  whileHeld({ a1: { cause: 'Its scope is held by Gamma', awaited: true } }, () => assert.deepStrictEqual(after(told('a1', 'a1')), [], 'one that only waits'));
});

test('what sets a held node going, and a run cut off, drop the note, so the next hold is told of', () => {
  for (const change of [runAgain(told('a1:stopped', 'a1'), 'a1'), countAsDone(told('a1:stopped', 'a1'), 'a1'), cutLine(told('a1>gone', 'a1'), 'gone', 'a1')]) {
    assert.ok('queue' in change);
    assert.deepStrictEqual(noted(change.queue), []);
  }
  const cut = cutLine(told('b1:done a1>b1', 'a1'), 'b1', 'a1');
  assert.ok('queue' in cut);
  assert.deepStrictEqual(noted(cut.queue), ['a1'], 'a line that held nothing leaves it');
  assert.deepStrictEqual(canvasHoldsToTell(stopCutOff(told('a1:running', 'a1'))!).held, [{ name: 'Mission a', hold: 'Recipe a1 · Cut off as VS Code closed or reloaded' }]);
});

test('a held mission is named by its path where it has no title, one is told by itself, and several in one text', () => {
  const [node] = canvasOf('a1:stopped').nodes;
  const untitled = canvasHoldsToTell({ paused: false, nodes: [{ ...node, subject: { ...node.subject, title: ' ' } }] });
  assert.strictEqual(untitled.held[0].name, 'mission_a/');
  const [alpha, beta] = [{ name: 'Alpha', hold: 'Review · Gone' }, { name: 'Beta', hold: 'Finish · Not started.' }];
  assert.strictEqual(canvasHeldMessage([alpha]), 'Alpha is held in the queue: Review · Gone.');
  assert.strictEqual(canvasHeldMessage([beta]), 'Beta is held in the queue: Finish · Not started.', 'a sentence is not closed twice');
  assert.strictEqual(canvasHeldMessage([alpha, beta]), '2 missions or ideas are held in the queue. Alpha: Review · Gone; Beta: Finish · Not started.');
});

test('a condition is neither counted nor listed, and what follows it waits for it', () => {
  assert.deepStrictEqual(work('a1*? a2>a1.yes'), {
    count: '1 queued',
    list: ['Queued actions: 1', '1. Recipe a2'],
    line: 'Next in the queue: Recipe a2 · none behind it · waits for Open questions left? and its flow to be started',
  });
  assert.strictEqual(work('a1:done a2*>a1'), undefined);
  assert.deepStrictEqual(order('a1:done a2*>a1 a3>a2.yes a4'), ['a4', 'a3'], 'the one that is due before it');
});
