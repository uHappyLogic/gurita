import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Queue, readQueue } from '../queue';
import { CUT_OFF, Change, addAction, addBehindRun, addRow, changeText, changeVariant, changeWait, clearDone, clearRow, countAsDone, dismissAction, goOnAsMission, insertBefore, moveAction, passOverRounds, removeAction, runAgain, stopCutOff, takeHandRun } from '../queueChanges';
import { dueActions } from '../queueDue';
import { action, queueOf } from './shortQueue';

// The changes of the queue's waiting actions: what each gives, what each refuses, and the circles of
// waits no change may close.

/** Makes `change` on `queue`, checking that the queue it was asked of is left as it was. */
function make(queue: Queue, change: (queue: Queue) => Change): Change {
  const before = structuredClone(queue);
  const result = change(queue);
  assert.deepStrictEqual(queue, before);
  return result;
}

/** The queue `change` gives, which must read back whole from the store. */
function after(queue: Queue, change: (queue: Queue) => Change): Queue {
  const result = make(queue, change);
  assert.ok('queue' in result, JSON.stringify(result));
  assert.deepStrictEqual(readQueue(JSON.parse(JSON.stringify(result.queue))), result.queue);
  return result.queue;
}

/** Why `change` was refused, a circle as its actions' ids behind their rows' titles. */
function refusal(queue: Queue, change: (queue: Queue) => Change): string | string[] {
  const result = make(queue, change);
  assert.ok('refusal' in result, 'the change was made');
  return result.refusal.reason === 'circle' ? result.refusal.circle.map(({ row, action: each }) => `${row.title}: ${each.id}`) : result.refusal.reason;
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueChanges.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('a waiting action is removed, and a wait another row has on it stays', () => {
  assert.deepStrictEqual(after(queueOf('a1 a2 a3', 'b1>a2'), (queue) => removeAction(queue, 'a2')), queueOf('a1 a3', 'b1>a2'));
  assert.deepStrictEqual(after(queueOf('a1'), (queue) => removeAction(queue, 'a1')), queueOf(''));
});

test('a waiting action is moved to any place of its row, its wait and every other going with it', () => {
  const queue = queueOf('a1 a2>b1 a3', 'b1 b2>a3');
  assert.deepStrictEqual(after(queue, (each) => moveAction(each, 'a2', 0)), queueOf('a2>b1 a1 a3', 'b1 b2>a3'));
  assert.deepStrictEqual(after(queue, (each) => moveAction(each, 'a1', 2)), queueOf('a2>b1 a3 a1', 'b1 b2>a3'));
  assert.deepStrictEqual(after(queue, (each) => moveAction(each, 'a2', 1)), queue);
});

test('a move to a place the row does not have, or ahead of an action that is not waiting, is refused', () => {
  for (const to of [-1, 3, 0.5, NaN]) {
    assert.strictEqual(refusal(queueOf('a1 a2 a3'), (queue) => moveAction(queue, 'a2', to)), 'noPlace');
  }
  for (const state of ['running', 'done', 'stopped', 'skipped']) {
    const queue = queueOf(`a1:${state} a2 a3`);
    assert.strictEqual(refusal(queue, (each) => moveAction(each, 'a3', 0)), 'noPlace');
    assert.deepStrictEqual(after(queue, (each) => moveAction(each, 'a3', 1)), queueOf(`a1:${state} a3 a2`));
  }
});

test('an action is inserted directly before a waiting one, waiting, with no wait of its own', () => {
  const { id, run, values } = action('new');
  assert.deepStrictEqual(
    after(queueOf('a1:running a2>b1', 'b1'), (queue) => insertBefore(queue, 'a2', { id, run, values })),
    queueOf('a1:running new a2>b1', 'b1'),
  );
});

test('an action is added before any waiting action or at the end of its row, and never ahead of one that started', () => {
  const { id, run, values } = action('new');
  const added = { id, run, values };
  const add = (row: string, before?: string) => after(queueOf(row, 'b1'), (queue) => addAction(queue, 'row-0', before, added));
  assert.deepStrictEqual(add('a1 a2>b1', 'a1'), queueOf('new a1 a2>b1', 'b1'));
  assert.deepStrictEqual(add('a1 a2>b1', 'a2'), queueOf('a1 new a2>b1', 'b1'));
  assert.deepStrictEqual(add('a1 a2'), queueOf('a1 a2 new', 'b1'));
  assert.deepStrictEqual(add(''), queueOf('new', 'b1'));
  assert.deepStrictEqual(add('a1:done a2:running a3 a4', 'a1'), queueOf('a1:done a2:running new a3 a4', 'b1'), 'the action it was to stand before has started since');
  assert.deepStrictEqual(add('a1:running', 'a1'), queueOf('a1:running new', 'b1'));
  assert.deepStrictEqual(add('a1 a2', 'gone'), queueOf('a1 a2 new', 'b1'), 'the action it was to stand before was removed since');
  assert.strictEqual(refusal(queueOf('a1'), (queue) => addAction(queue, 'row-9', undefined, added)), 'notHeld');
});

test('a row is added beneath the others with its first action, and an idea or a mission never gets a second one', () => {
  const { id, run, values } = action('new');
  const row = (at: number) => ({ id: 'row-1', kind: 'mission' as const, path: `mission_${at}/`, title: `Mission ${at}` });
  assert.deepStrictEqual(after(queueOf('a1'), (queue) => addRow(queue, row(1), { id, run, values })), queueOf('a1', 'new'));
  assert.deepStrictEqual(after(queueOf('a1'), (queue) => addRow(queue, row(0), { id, run, values })), queueOf('a1 new'));
});

test('an action clicked during a run goes directly behind it, ahead of what waits there but what was clicked before it, a row made where there is none', () => {
  const { id, run, values } = action('new');
  const row = (at: number) => ({ id: `row-${at}`, kind: 'mission' as const, path: `mission_${at}/`, title: `Mission ${at}` });
  const placed = (actions: string, ...ahead: string[]) => after(queueOf(actions, 'b1'), (queue) => addBehindRun(queue, row(0), { id, run, values }, ahead));
  assert.deepStrictEqual(placed('a1:done a2:running a3>b1 a4'), queueOf('a1:done a2:running new a3>b1 a4', 'b1'));
  assert.deepStrictEqual(placed('a1:running c1 c2 a3', 'c1', 'c2'), queueOf('a1:running c1 c2 new a3', 'b1'));
  assert.deepStrictEqual(placed('a1:running c1 c2 a3', 'c1'), queueOf('a1:running c1 new c2 a3', 'b1'), 'one clicked later but placed sooner stays behind');
  assert.deepStrictEqual(placed('a1:running a3 c1', 'c1'), queueOf('a1:running new a3 c1', 'b1'), 'one the user moved back holds nothing ahead');
  assert.deepStrictEqual(placed('a1:running c1', 'c1', 'gone'), queueOf('a1:running c1 new', 'b1'));
  assert.deepStrictEqual(placed('a1:running'), queueOf('a1:running new', 'b1'));
  assert.deepStrictEqual(placed('a1:stopped a2'), queueOf('a1:stopped new a2', 'b1'), 'a stopped action holds it as it holds the row');
  assert.deepStrictEqual(after(queueOf('a1'), (queue) => addBehindRun(queue, row(1), { id, run, values }, [])), queueOf('a1', 'new'));
});

test('the variant of a waiting action is changed, and refused on Auto-assign and for a variant with no name', () => {
  const queue = queueOf('a1 a2>b1', 'b1');
  const changed = after(queue, (each) => changeVariant(each, 'a2', 'codex'));
  assert.deepStrictEqual(changed.rows[0].actions[1], { ...queue.rows[0].actions[1], run: { kind: 'recipe', recipe: 'Recipe a2', variant: 'codex' } });
  assert.deepStrictEqual([changed.rows[0].actions[0], changed.rows[1]], [queue.rows[0].actions[0], queue.rows[1]]);
  const assign: Queue = { ...queue, rows: [{ ...queue.rows[0], actions: [{ id: 'a1', state: 'waiting', run: { kind: 'autoAssign' }, values: {} }] }] };
  assert.strictEqual(refusal(assign, (each) => changeVariant(each, 'a1', 'codex')), 'noVariant');
  assert.strictEqual(refusal(queue, (each) => changeVariant(each, 'a1', ' ')), 'noVariant');
});

test('the typed text of a waiting action is changed exactly as typed, its other values kept', () => {
  const plain = queueOf('a1');
  const values = { 'Short Title': 'A pick', 'answer text': 'Old' };
  const queue: Queue = { ...plain, rows: [{ ...plain.rows[0], actions: [{ ...plain.rows[0].actions[0], values }] }] };
  const text = ' New\n\n  "second" $HOME line\n';
  assert.deepStrictEqual(after(queue, (each) => changeText(each, 'a1', 'answer text', text)).rows[0].actions[0].values, { ...values, 'answer text': text });
  assert.strictEqual(refusal(queue, (each) => changeText(each, 'a1', 'idea input', text)), 'noText');
  assert.strictEqual(refusal(queue, (each) => changeText(each, 'a1', 'toString', text)), 'noText');
});

test('a wait is set, changed, and removed, on one action of another row alone', () => {
  const queue = queueOf('a1 a2', 'b1 b2');
  const set = after(queue, (each) => changeWait(each, 'a2', 'b1'));
  assert.deepStrictEqual(set, queueOf('a1 a2>b1', 'b1 b2'));
  assert.deepStrictEqual(after(set, (each) => changeWait(each, 'a2', 'b2')), queueOf('a1 a2>b2', 'b1 b2'));
  assert.deepStrictEqual(after(set, (each) => changeWait(each, 'a2', undefined)), queue);
  assert.strictEqual(refusal(set, (each) => changeWait(each, 'a2', 'a1')), 'sameRow');
  assert.strictEqual(refusal(set, (each) => changeWait(each, 'a2', 'a2')), 'sameRow');
  assert.strictEqual(refusal(set, (each) => changeWait(each, 'a2', 'gone')), 'notHeld');
});

test('a stopped action is run again in its place, its end and the wait it is past dropped, counted as done, or removed with every wait on it kept', () => {
  const plain = queueOf('a0:done a1:stopped>c1 a2', 'b1>a1', 'c1:done');
  const queue: Queue = { ...plain, rows: [{ ...plain.rows[0], actions: plain.rows[0].actions.map((each) => (each.id === 'a1' ? { ...each, end: { line: 2, total: 4 } } : each)) }, ...plain.rows.slice(1)] };
  assert.deepStrictEqual(after(queue, (each) => runAgain(each, 'a1')), queueOf('a0:done a1 a2', 'b1>a1', 'c1:done'));
  assert.deepStrictEqual(after(queue, (each) => countAsDone(each, 'a1')), queueOf('a0:done a1:done>c1 a2', 'b1>a1', 'c1:done'));
  assert.deepStrictEqual(after(queue, (each) => removeAction(each, 'a1')), queueOf('a0:done a2', 'b1>a1', 'c1:done'));
});

test('only a stopped action is run again or counted as done', () => {
  for (const change of [runAgain, countAsDone]) {
    for (const state of ['waiting', 'running', 'done', 'skipped']) {
      assert.strictEqual(refusal(queueOf(`a1:${state} a2`), (queue) => change(queue, 'a1')), 'notStopped', `${change.name}: ${state}`);
    }
    assert.strictEqual(refusal(queueOf('b1'), (queue) => change(queue, 'a1')), 'notHeld');
  }
});

test('one completed row is cleared, alone, and one with anything still to be done is not', () => {
  const queue = queueOf('a1:done a2:skipped', 'b1:done b2', 'c1:done');
  assert.deepStrictEqual(after(queue, (each) => clearRow(each, 'row-0')).rows, queue.rows.slice(1));
  assert.strictEqual(refusal(queue, (each) => clearRow(each, 'row-1')), 'notDone');
  for (const state of ['waiting', 'running', 'stopped']) {
    assert.strictEqual(refusal(queueOf(`a1:done a2:${state}`), (each) => clearRow(each, 'row-0')), 'notDone', state);
  }
  assert.strictEqual(refusal(queue, (each) => clearRow(each, 'nowhere')), 'notHeld');
  assert.deepStrictEqual(after(queueOf(''), (each) => clearRow(each, 'row-0')).rows, [], 'a row emptied by hand can go too');
});

test('everything done is cleared at once, in every row, and whatever is still to be done stays in its order', () => {
  const queue = queueOf('a1:done a2:skipped', 'b1:done b2:running b3', 'c1:stopped c2', '');
  const cleared = after({ ...queue, paused: true }, clearDone);
  assert.strictEqual(cleared.paused, true);
  assert.deepStrictEqual(cleared.rows, [
    { ...queue.rows[1], actions: [action('b2:running'), action('b3')] },
    queue.rows[2],
  ]);
  assert.deepStrictEqual(after(cleared, clearDone), cleared, 'nothing more is done');
});

test('a wait on a cleared action was over and goes with it, so clearing holds nothing and has nothing start', () => {
  const due = (queue: Queue) => dueActions(queue).map((each) => each.action.id);
  const queue = queueOf('a1:done a2:done', 'b1>a2 b2>c1', 'c1>gone', 'd1:done>a1 d2>c1');
  assert.deepStrictEqual(due(queue), ['b1']);
  const row = after(queue, (each) => clearRow(each, 'row-0'));
  assert.deepStrictEqual(row.rows, [queueOf('', 'b1 b2>c1').rows[1], queue.rows[2], { ...queue.rows[3], actions: [action('d1:done'), action('d2>c1')] }]);
  assert.deepStrictEqual(due(row), ['b1']);
  const all = after(queue, clearDone);
  assert.deepStrictEqual(all.rows.map((each) => each.actions), [[action('b1'), action('b2>c1')], [action('c1>gone')], [action('d2>c1')]], 'every other wait stays');
  assert.deepStrictEqual(due(all), ['b1']);
});

test('an action not recorded is left by every clearing, and goes, with the waits on it and a row left empty, as it is dismissed', () => {
  const queue = queueOf('a1:done a2:notRecorded', 'b1>a2 b2', 'c1:notRecorded');
  assert.strictEqual(refusal(queue, (each) => clearRow(each, 'row-0')), 'notDismissed');
  assert.strictEqual(refusal(queueOf('a1:notRecorded a2'), (each) => clearRow(each, 'row-0')), 'notDone');
  const cleared = after(queue, clearDone);
  assert.deepStrictEqual(cleared.rows, [{ ...queue.rows[0], actions: [action('a2:notRecorded')] }, queue.rows[1], queue.rows[2]]);
  assert.deepStrictEqual(dueActions(cleared).map((each) => each.action.id), ['b1'], 'it holds nothing');
  const dismissed = after(queue, (each) => dismissAction(each, 'a2'));
  assert.deepStrictEqual(dismissed.rows, [{ ...queue.rows[0], actions: [action('a1:done')] }, { ...queue.rows[1], actions: [action('b1'), action('b2')] }, queue.rows[2]]);
  assert.deepStrictEqual(dueActions(dismissed).map((each) => each.action.id), ['b1']);
  assert.deepStrictEqual(after(queue, (each) => dismissAction(each, 'c1')).rows, queue.rows.slice(0, 2));
  for (const state of ['waiting', 'running', 'done', 'stopped', 'skipped']) {
    assert.strictEqual(refusal(queueOf(`a1:${state}`), (each) => dismissAction(each, 'a1')), 'recorded', state);
  }
  assert.strictEqual(refusal(queue, (each) => dismissAction(each, 'gone')), 'notHeld');
});

test('an action that runs or has ended is fixed, a stopped one but for its removal, and one the queue does not hold is not changed', () => {
  const { id, run, values } = action('new');
  const changes: ((queue: Queue) => Change)[] = [
    (queue) => removeAction(queue, 'a1'),
    (queue) => moveAction(queue, 'a1', 1),
    (queue) => insertBefore(queue, 'a1', { id, run, values }),
    (queue) => changeVariant(queue, 'a1', 'codex'),
    (queue) => changeText(queue, 'a1', 'answer text', 'New'),
    (queue) => changeWait(queue, 'a1', 'b1'),
    (queue) => changeWait(queue, 'a1', undefined),
  ];
  for (const [at, change] of changes.entries()) {
    for (const state of ['running', 'done', 'skipped', 'notRecorded', ...(at === 0 ? [] : ['stopped'])]) {
      assert.strictEqual(refusal(queueOf(`a1:${state} a2`, 'b1'), change), 'started', `${state}: ${change}`);
    }
    assert.strictEqual(refusal(queueOf('b1'), change), 'notHeld', String(change));
  }
});

test('a wait that would make two rows wait for each other is refused, naming the rows and actions', () => {
  assert.deepStrictEqual(refusal(queueOf('a1', 'b1>a1'), (queue) => changeWait(queue, 'a1', 'b1')), ['Mission 0: a1', 'Mission 1: b1']);
  assert.deepStrictEqual(refusal(queueOf('a1 a2 a3', 'b1>a3 b2 b3'), (queue) => changeWait(queue, 'a1', 'b3')), [
    'Mission 0: a1',
    'Mission 1: b3',
    'Mission 1: b1',
    'Mission 0: a3',
  ]);
});

test('a wait that would close a circle through further rows is refused, naming every row of it', () => {
  const queue = queueOf('a1 a2', 'b1>a2 b2', 'c1>b2 c2', 'd1>c1');
  assert.deepStrictEqual(refusal(queue, (each) => changeWait(each, 'a1', 'c2')), [
    'Mission 0: a1',
    'Mission 2: c2',
    'Mission 2: c1',
    'Mission 1: b2',
    'Mission 1: b1',
    'Mission 0: a2',
  ]);
});

test('a changed wait that would close a circle is refused, and the wait it had stands', () => {
  const queue = queueOf('a1>c1', 'b1>a1', 'c1');
  assert.deepStrictEqual(refusal(queue, (each) => changeWait(each, 'a1', 'b1')), ['Mission 0: a1', 'Mission 1: b1']);
  assert.strictEqual(queue.rows[0].actions[0].waitsFor, 'c1');
});

test('two rows waiting for each other in an order that can be run are no circle', () => {
  assert.deepStrictEqual(after(queueOf('a1 a2', 'b1>a1 b2'), (queue) => changeWait(queue, 'a2', 'b2')), queueOf('a1 a2>b2', 'b1>a1 b2'));
});

test('a move that would make rows wait for each other, directly or through further rows, is refused', () => {
  const direct = queueOf('a1 a2>b1', 'b1>a1');
  assert.deepStrictEqual(refusal(direct, (queue) => moveAction(queue, 'a1', 1)), ['Mission 0: a1', 'Mission 0: a2', 'Mission 1: b1']);
  assert.deepStrictEqual(refusal(direct, (queue) => moveAction(queue, 'a2', 0)), ['Mission 0: a2', 'Mission 1: b1', 'Mission 0: a1']);
  const further = queueOf('a1 a2 a3>c1', 'b1>a1', 'c1>b1');
  assert.deepStrictEqual(refusal(further, (queue) => moveAction(queue, 'a3', 0)), ['Mission 0: a3', 'Mission 2: c1', 'Mission 1: b1', 'Mission 0: a1']);
  assert.deepStrictEqual(after(further, (queue) => moveAction(queue, 'a3', 1)), queueOf('a1 a3>c1 a2', 'b1>a1', 'c1>b1'));
});

test('a wait on an action already done, or passed over, counts for nothing in a circle', () => {
  for (const state of ['done', 'skipped']) {
    const queue = queueOf(`a1:${state} a2`, 'b1>a1');
    assert.deepStrictEqual(after(queue, (each) => changeWait(each, 'a2', 'b1')), queueOf(`a1:${state} a2>b1`, 'b1>a1'));
    const kept = queueOf('a1', `b1:${state}>a1 b2`);
    assert.deepStrictEqual(after(kept, (each) => changeWait(each, 'a1', 'b1')), queueOf('a1>b1', `b1:${state}>a1 b2`));
  }
});

test('an action that has started waits for nothing more, so a wait on it closes no circle', () => {
  for (const state of ['running', 'stopped']) {
    assert.deepStrictEqual(after(queueOf('a1', `b1:${state}>a1`), (queue) => changeWait(queue, 'a1', 'b1')), queueOf('a1>b1', `b1:${state}>a1`));
  }
});

test('a wait on a removed action closes no circle, and is changed like any other', () => {
  const queue = queueOf('a1', 'b1>gone');
  assert.deepStrictEqual(after(queue, (each) => changeWait(each, 'a1', 'b1')), queueOf('a1>b1', 'b1>gone'));
  assert.deepStrictEqual(after(queue, (each) => changeWait(each, 'b1', 'a1')), queueOf('a1', 'b1>a1'));
});

test('a run started by hand is put, running, between what has started in its row and what waits there', () => {
  const { id, run, values } = action('h');
  const taken = (queue: Queue, path = 'mission_0/', kind: 'mission' | 'idea' = 'mission') => takeHandRun(queue, kind, path, { id, run, values });
  assert.deepStrictEqual(taken(queueOf('a1:done a2:running a3>b1 a4', 'b1')), queueOf('a1:done a2:running h:running a3>b1 a4', 'b1'));
  assert.deepStrictEqual(taken(queueOf('a1', 'b1>a1'), 'mission_1/'), queueOf('a1', 'h:running b1>a1'));
  for (const queue of [queueOf(''), queueOf('a1:done'), queueOf('a1:stopped a2')]) {
    assert.strictEqual(taken(queue), undefined);
  }
  assert.strictEqual(taken(queueOf('a1'), 'mission_9/'), undefined);
  assert.strictEqual(taken(queueOf('a1'), 'mission_0/', 'idea'), undefined);
});

/** `queue` with its first row standing for the idea at `ideas/one/`. */
const ofIdea = (queue: Queue): Queue => ({ ...queue, rows: queue.rows.map((row, at) => (at === 0 ? { ...row, kind: 'idea', path: 'ideas/one/', title: 'One' } : row)) });
/** The queue after the idea of its first row was handed over as the mission of its second one, each row's actions in their short form. */
function handedOver(...rows: string[]): string[] {
  const queue = ofIdea(queueOf(...rows));
  const before = structuredClone(queue);
  const next = goOnAsMission(queue, 'ideas/one/', { path: 'mission_1/', title: 'Made' });
  assert.ok(next !== undefined);
  assert.deepStrictEqual(queue, before);
  assert.deepStrictEqual(readQueue(JSON.parse(JSON.stringify(next))), next, 'it reads back whole');
  const [{ actions: _, ...row }] = next.rows;
  assert.deepStrictEqual(row, { id: 'row-0', kind: 'mission', path: 'mission_1/', title: 'Made', idea: 'ideas/one/' });
  return next.rows.map((each) => each.actions.map(({ id, waitsFor }) => (waitsFor === undefined ? id : `${id}>${waitsFor}`)).join(' '));
}

test("an idea's row goes on as its mission's in its place, every action and every wait on one of them standing", () => {
  const queue = ofIdea(queueOf('a1:done a2>c1 a3', 'b1>a3', 'c1'));
  const next = goOnAsMission(queue, 'ideas/one/', { path: 'mission_9/', title: 'Made' });
  assert.deepStrictEqual(next?.rows[0], { ...queue.rows[0], kind: 'mission', path: 'mission_9/', title: 'Made', idea: 'ideas/one/' });
  assert.deepStrictEqual(next?.rows.slice(1), queue.rows.slice(1));
  assert.strictEqual(goOnAsMission(queue, 'ideas/two/', { path: 'mission_9/', title: 'Made' }), undefined);
});

test('a row the mission has already is taken into the one that was its idea\'s, so that no action waits for one behind it', () => {
  assert.deepStrictEqual(handedOver('a1:done a2', 'b1:running b2'), ['a1 b1 a2 b2']);
  assert.deepStrictEqual(handedOver('a1 a2>b1 a3', 'b1 b2', 'c1>b2'), ['a1 b1 a2 a3 b2', 'c1>b2'], 'a wait between the two gives way to the order');
  assert.deepStrictEqual(handedOver('a1 a2>c1', 'b1 b2 b3', 'c1>b2'), ['a1 b1 b2 a2>c1 b3', 'c1>b2'], 'also where it leads through a further row');
  assert.deepStrictEqual(handedOver('a1 a2', 'b1>a2'), ['a1 a2 b1']);
});

test('every running action is stopped as cut off, nothing else changed, and is set going again as any stopped one', () => {
  const queue = { ...queueOf('a1:done a2:running a3', 'b1:running>a1 b2', 'c1:stopped c2>a2', 'd1:skipped d2'), paused: true };
  const before = structuredClone(queue);
  const cut = stopCutOff(queue);
  assert.ok(cut !== undefined);
  assert.deepStrictEqual(queue, before);
  assert.deepStrictEqual(readQueue(JSON.parse(JSON.stringify(cut))), cut, 'it reads back whole from the store');
  const expected = queueOf('a1:done a2:stopped a3', 'b1:stopped>a1 b2', 'c1:stopped c2>a2', 'd1:skipped d2');
  const noted = expected.rows.map((row) => ({ ...row, actions: row.actions.map((each) => (['a2', 'b1'].includes(each.id) ? { ...each, note: CUT_OFF } : each)) }));
  assert.deepStrictEqual(cut, { paused: true, rows: noted });
  assert.strictEqual(stopCutOff(cut), undefined, 'there is nothing to change where none runs');

  const kept = (change: (queue: Queue) => Change) => after(cut, change).rows[0].actions[1];
  assert.deepStrictEqual(kept((each) => runAgain(each, 'a2')), action('a2'));
  assert.deepStrictEqual(kept((each) => countAsDone(each, 'a2')), action('a2:done'));
});

test('the rounds waiting directly behind a round are passed over, whatever waits they have, up to the first other action, and nothing else is changed', () => {
  /** `queue` with every action whose id begins with `r` a review round. */
  const withRounds = (queue: Queue): Queue => ({
    ...queue,
    rows: queue.rows.map((row) => ({
      ...row,
      actions: row.actions.map((each) => (each.id.startsWith('r') ? { ...each, run: { kind: 'recipe', recipe: 'Approve picks and review again', variant: each.id } } : each)),
    })),
  });
  const passed = (id: string, ...rows: string[]): string[] => {
    const queue = withRounds(queueOf(...rows));
    const before = structuredClone(queue);
    const now = passOverRounds(queue, id, 'Converged');
    assert.deepStrictEqual(queue, before);
    assert.deepStrictEqual(readQueue(JSON.parse(JSON.stringify(now))), now);
    const skipped = now.rows.flatMap((row) => row.actions.filter((each) => each.state === 'skipped'));
    assert.ok(skipped.every((each) => each.note === 'Converged'));
    assert.strictEqual(now === queue, skipped.length === 0, 'the queue itself where nothing is passed over');
    return skipped.map((each) => each.id);
  };
  assert.deepStrictEqual(passed('r1', 'r0 r1:done r2 r3>b1 a1 r4', 'b1 r5'), ['r2', 'r3']);
  assert.deepStrictEqual(passed('r1', 'r1:done r2 r3'), ['r2', 'r3']);
  assert.deepStrictEqual(passed('r1', 'r1:done a1 r2'), []);
  assert.deepStrictEqual(passed('a1', 'a1:done r1 r2'), []);
  assert.deepStrictEqual(passed('r1', 'r1:done'), []);
  assert.deepStrictEqual(passed('gone', 'r1:done r2'), []);
});

test('what was told of a held row is forgotten as its stopped action is dealt with, a run by hand joins it, or its run is cut off, and goes on with the mission', () => {
  const noted = (...rows: string[]): Queue => ({ ...queueOf(...rows), rows: queueOf(...rows).rows.map((row) => ({ ...row, told: true as const })) });
  const told = (queue: Queue | undefined) => queue?.rows.map((row) => row.told);
  for (const change of [runAgain, countAsDone, removeAction]) {
    assert.deepStrictEqual(told(after(noted('a1:stopped a2', 'b1:stopped'), (each) => change(each, 'a1'))), [undefined, true], change.name);
  }
  assert.deepStrictEqual(told(after(noted('a1 a2'), (each) => removeAction(each, 'a1'))), [true], 'a waiting one taken out leaves the hold of its row as it is');
  assert.deepStrictEqual(told(takeHandRun(noted('a1', 'b1'), 'mission', 'mission_0/', { id: 'h', run: { kind: 'autoAssign' }, values: {} })), [undefined, true]);
  assert.deepStrictEqual(told(stopCutOff(noted('a1:running', 'b1:stopped'))), [undefined, true]);
  const { rows: [first, second] } = queueOf('a1', 'b1:stopped');
  const idea = { ...first, kind: 'idea' as const, path: 'ideas/one/' };
  for (const rows of [[{ ...idea, told: true as const }, second], [idea, { ...second, told: true as const }]]) {
    assert.deepStrictEqual(told(goOnAsMission({ paused: false, rows }, 'ideas/one/', { path: 'mission_1/', title: 'One' })), [true]);
  }
});
