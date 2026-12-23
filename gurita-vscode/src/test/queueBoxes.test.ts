import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Queue, QueuedAction } from '../queue';
import { QueueBox, QueueFacts, SUBJECT_LENGTH, keptText, postedQueue, refusalText } from '../queueBoxes';
import { changeWait, moveAction } from '../queueChanges';
import { parseShippedRecipes } from '../recipes';
import { queueOf } from './shortQueue';

// What the queue's window draws of a queue: its lanes, each action's box, and the marks of the waits.

const RECIPES = parseShippedRecipes(
  [
    '## Recipes',
    '',
    '### Review requirements',
    '',
    '#### quick',
    '',
    '```',
    'claude -p "/gurita:review-mission-requirements --mission <path>"',
    'claude -p "/gurita:recommend-all-open-questions --mission <path>"',
    '```',
    '',
  ].join('\n'),
  'recipes.md',
);

const FACTS: QueueFacts = { recipes: RECIPES, run: () => undefined, finished: () => false, held: () => undefined };

/** The box a queue holding `changes`' one action draws, with the facts `facts`. */
function boxOf(changes: Partial<QueuedAction>, facts: QueueFacts = FACTS): QueueBox {
  const action: QueuedAction = { id: 'a1', state: 'waiting', run: { kind: 'recipe', recipe: 'Review requirements', variant: 'quick' }, values: {}, ...changes };
  const queue: Queue = { paused: false, rows: [{ id: 'row', kind: 'mission', path: 'mission_a/', title: 'A', actions: [action] }] };
  return postedQueue(queue, facts).lanes[0].boxes[0];
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueBoxes.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('each row is one lane, its actions in their order, named by its title or, with none noted, its path', () => {
  const queue = queueOf('a1:done a2:running a3', 'b1');
  const posted = postedQueue({ ...queue, paused: true, rows: [queue.rows[0], { ...queue.rows[1], kind: 'idea', path: 'ideas/b/', title: ' ' }] }, FACTS);
  assert.strictEqual(posted.paused, true);
  assert.deepStrictEqual(
    posted.lanes.map(({ id, kind, title, path: at, boxes }) => [id, kind, title, at, boxes.map((box) => `${box.id}:${box.state}`)]),
    [
      ['row-0', 'mission', 'Mission 0', 'mission_0/', ['a1:done', 'a2:running', 'a3:waiting']],
      ['row-1', 'idea', 'ideas/b/', 'ideas/b/', ['b1:waiting']],
    ],
  );
});

test('a done row stays a lane with every box, told as completed, and only what is done or empty can be cleared', () => {
  const posted = postedQueue(queueOf('a1:done a2:skipped', 'b1:done b2', 'c1:stopped', ''), FACTS);
  assert.deepStrictEqual(posted.lanes.map((lane) => [lane.boxes.length, lane.completed, lane.clearable]), [[2, true, true], [2, false, false], [1, false, false], [0, false, true]]);
  const clearable = (...rows: string[]) => postedQueue(queueOf(...rows), FACTS).clearable;
  assert.deepStrictEqual([clearable('a1 a2', 'b1:done b2'), clearable('a1', ''), clearable('a1:running a2', 'b1:stopped'), clearable()], [true, true, false, false]);
});

test('a lane says whether its mission is finished, under the title and path noted for its row', () => {
  const [gone, live] = postedQueue(queueOf('a1:done', 'b1:done'), { ...FACTS, finished: (row) => row.path === 'mission_0/' }).lanes;
  assert.deepStrictEqual([gone.finished, gone.title, gone.path, live.finished], [true, 'Mission 0', 'mission_0/', false]);
});

test('a box names its action as the buttons do', () => {
  const name = (recipe: string) => boxOf({ run: { kind: 'recipe', recipe, variant: 'default' } }).name;
  assert.strictEqual(name('Finish mission'), 'Finish mission');
  assert.strictEqual(name('promote-mission-idea-to-delivery'), 'Promote to mission');
  assert.strictEqual(name('answer-open-question'), 'Answer');
  assert.strictEqual(boxOf({ run: { kind: 'autoAssign' } }).name, 'Auto-assign');
});

test("a box's subject is the Short Title with the alternative's id, the decision's identifier, or the typed text's opening words, shortened to one line", () => {
  const subject = (values: Record<string, string>) => boxOf({ values }).subject;
  assert.strictEqual(subject({}), undefined);
  assert.strictEqual(subject({ note: '  ' }), undefined);
  assert.strictEqual(subject({ 'Short Title': 'Which cache', 'answer text': 'Redis' }), 'Which cache');
  assert.strictEqual(subject({ 'Short Title': 'Which cache', 'Alternative Id': 'B' }), 'B: Which cache');
  assert.strictEqual(subject({ 'Decision Identifier': 'Queue window', 'idea input': 'Lanes' }), 'Queue window');
  assert.strictEqual(subject({ 'issue description': '\n The  login\n page breaks' }), 'The login page breaks');
  const long = subject({ 'issue description': 'word '.repeat(60) }) as string;
  assert.ok(long.length <= SUBJECT_LENGTH && long.endsWith('…'), long);
  assert.match(subject({ 'Short Title': 'T'.repeat(200), 'Alternative Id': 'B' }) as string, /^B: T+…$/, 'the id is never cut away');
});

test("the line after the state is the variant's name while an action waits and how it ended once it has", () => {
  assert.strictEqual(boxOf({}).line, 'quick');
  assert.strictEqual(boxOf({ run: { kind: 'autoAssign' } }).line, undefined, 'Auto-assign has no variant');
  assert.strictEqual(boxOf({ state: 'done' }).line, 'Finished');
  assert.strictEqual(boxOf({ state: 'skipped' }).line, 'Passed over without a run');
  const skipped = boxOf({ state: 'skipped', note: 'Its mission is already finished' });
  assert.strictEqual(skipped.line, 'Its mission is already finished');
  assert.match(skipped.hover, /^Review requirements\nIts mission is already finished\n/);
  assert.strictEqual(boxOf({ state: 'stopped' }).line, 'Ended before it was done');
  assert.strictEqual(boxOf({ state: 'stopped', note: 'Cut off' }).line, 'Cut off', 'a run whose end is not known is not said to have ended before it was done');
  assert.strictEqual(boxOf({ state: 'stopped', end: { line: 2, total: 4 } }).line, 'On line 2 of 4');
  assert.strictEqual(boxOf({ state: 'stopped', end: { line: 2, total: 4, skill: 'derive-tasks' } }).line, 'On line 2 of 4: derive-tasks');
});

test('a box names the variant that ran in place of the chosen one behind what its state tells, and its hover text holds the lines that ran', () => {
  const swapped: Partial<QueuedAction> = { run: { kind: 'recipe', recipe: 'Review requirements', variant: 'chosen' }, ranIn: 'quick' };
  const line = (changes: Partial<QueuedAction>, facts?: QueueFacts) => boxOf({ ...swapped, ...changes }, facts).line;
  assert.strictEqual(line({ state: 'running' }), 'in quick instead of chosen');
  assert.strictEqual(line({ state: 'running' }, { ...FACTS, run: () => ({ started: 500, task: 'Build It' }) }), 'Build It · in quick instead of chosen');
  assert.strictEqual(line({ state: 'done' }), 'Finished · in quick instead of chosen');
  assert.strictEqual(line({ state: 'stopped', end: { line: 2, total: 4 } }), 'On line 2 of 4 · in quick instead of chosen');
  const { hover } = boxOf({ ...swapped, state: 'done' });
  assert.strictEqual(hover, ['Review requirements\nFinished · in quick instead of chosen', ['Variant: quick', ...RECIPES[0].variants[0].lines].join('\n')].join('\n\n'));
});

test('the box of an action not recorded tells the question, the reason, and the whole of what the user gave, and its lane is neither done nor cleared', () => {
  const run = (recipe: string) => ({ kind: 'recipe' as const, recipe, variant: 'default' });
  const text = ' On disk,\n\n  "always"\n';
  const typed: Partial<QueuedAction> = { state: 'notRecorded', run: run('answer-open-question'), values: { 'Short Title': 'Which cache', 'answer text': text }, note: 'Its question is gone' };
  const answer = boxOf(typed);
  assert.deepStrictEqual([answer.name, answer.state, answer.subject, answer.line], ['Answer', 'notRecorded', 'Which cache', 'Its question is gone']);
  assert.ok(answer.hover.startsWith('Answer\nQuestion: Which cache\nIts question is gone\n') && answer.hover.endsWith(`\n\n${text}`), answer.hover);
  const chosen: Partial<QueuedAction> = { ...typed, run: run('answer-open-question-with-alternative'), values: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' }, alternative: 'On disk.' };
  assert.strictEqual(boxOf(chosen).subject, 'A2: Which cache');
  assert.ok(boxOf(chosen).hover.endsWith('\n\nOn disk.'), 'what the alternative says is told where its question is gone');
  const kept = (changes: Partial<QueuedAction>) => keptText({ id: 'a1', state: 'notRecorded', run: run('x'), values: {}, ...changes });
  assert.deepStrictEqual([kept(typed), kept(chosen), kept({ ...chosen, alternative: undefined })], [text, 'A2 — On disk.', 'A2']);
  const posted = postedQueue(queueOf('a1:done a2:notRecorded', 'b1:notRecorded'), FACTS);
  assert.deepStrictEqual(posted.lanes.map((lane) => [lane.completed, lane.clearable]), [[false, false], [false, false]]);
  assert.deepStrictEqual([posted.clearable, postedQueue(queueOf('b1:notRecorded'), FACTS).clearable], [true, false]);
});

test('a waiting action the engine holds tells the cause in the place of its variant, whole in the hover text, and one in another state does not', () => {
  const facts: QueueFacts = { ...FACTS, held: (id) => (id === 'a1' ? 'Its mission was removed' : undefined) };
  const held = boxOf({}, facts);
  assert.deepStrictEqual([held.state, held.line], ['waiting', 'Its mission was removed']);
  assert.match(held.hover, /^Review requirements\nIts mission was removed\n\nVariant: quick\n/);
  assert.strictEqual(boxOf({ id: 'a2' }, facts).line, 'quick');
  assert.strictEqual(boxOf({ state: 'done' }, facts).line, 'Finished');
});

test("a running action's box carries its run's start and task in flight, and no other box does", () => {
  const facts: QueueFacts = { ...FACTS, run: ({ path: at }) => (at === 'mission_a/' ? { started: 500, task: 'Build It' } : undefined) };
  const running = boxOf({ state: 'running' }, facts);
  assert.strictEqual(running.started, 500);
  assert.strictEqual(running.line, 'Build It');
  assert.strictEqual(boxOf({ state: 'running' }, { ...facts, run: () => ({ started: 500 }) }).line, undefined);
  for (const state of ['waiting', 'done', 'stopped', 'skipped'] as const) {
    assert.strictEqual(boxOf({ state }, facts).started, undefined, state);
  }
});

test("a running action's box is marked while a task of its run waits for the user, its state staying running, and no other box is", () => {
  const facts: QueueFacts = { ...FACTS, run: () => ({ started: 500, task: 'Build It', waits: true }) };
  const running = boxOf({ state: 'running' }, facts);
  assert.deepStrictEqual([running.state, running.waitsForUser, running.line], ['running', true, 'Build It']);
  assert.strictEqual('waitsForUser' in boxOf({ state: 'running' }, { ...FACTS, run: () => ({ started: 500, task: 'Build It' }) }), false);
  for (const state of ['waiting', 'done', 'stopped', 'skipped', 'notRecorded'] as const) {
    assert.strictEqual('waitsForUser' in boxOf({ state }, facts), false, state);
  }
});

test("the hover text holds the variant's lines as the recipes hold them and the whole typed text", () => {
  const typed = `First line\n\n${'long '.repeat(80)}end`;
  const { hover } = boxOf({ values: { 'Short Title': 'Which cache', 'Alternative Id': 'B', 'answer text': typed } });
  assert.strictEqual(hover, ['Review requirements\nQuestion: Which cache\nAlternative: B', ['Variant: quick', ...RECIPES[0].variants[0].lines].join('\n'), typed].join('\n\n'));
  assert.match(boxOf({ run: { kind: 'recipe', recipe: 'Review requirements', variant: 'gone' } }).hover, /Variant: gone\nThe recipes hold no such variant now\./);
  assert.match(boxOf({}, { ...FACTS, recipes: undefined }).hover, /Variant: quick\nIts lines could not be read\./);
  assert.match(boxOf({ state: 'stopped', end: { line: 1, total: 2 } }).hover, /^Review requirements\nOn line 1 of 2\n/);
});

test('an action waiting for one of another row carries the mark of its wait, naming the action and its row and pointing towards it, and no other does', () => {
  const boxes = (...rows: string[]) => postedQueue(queueOf(...rows), FACTS).lanes.flatMap((lane) => lane.boxes);
  const [a1, a2, b1, b2] = boxes('a1 a2>b1', 'b1 b2>a1');
  assert.strictEqual(a1.wait, undefined);
  assert.strictEqual(b1.wait, undefined);
  assert.deepStrictEqual(a2.wait, { text: 'Waits for Recipe b1 of Mission 1', direction: 'below', over: false });
  assert.deepStrictEqual(b2.wait, { text: 'Waits for Recipe a1 of Mission 0', direction: 'above', over: false });
  assert.ok(a2.hover.endsWith('\n\nWaits for Recipe b1 of Mission 1'));
  assert.strictEqual(boxes('a1>b1', 'b1:done')[0].wait?.over, true);
  assert.strictEqual(boxes('a1>b1', 'b1:skipped')[0].wait?.over, true);
  assert.strictEqual(boxes('a1>b1', 'b1:stopped')[0].wait?.over, false);
  assert.deepStrictEqual(boxes('a1>gone')[0].wait, { text: 'Waits for an action no longer in the queue', over: false });
  assert.strictEqual(boxes('a1:done>gone')[0].wait?.over, true);
});

test('the box of a waiting action alone says which changes it takes, and none offers a place ahead of a started one', () => {
  const [lane] = postedQueue(queueOf('a1:done a2:running a3 a4 a5'), FACTS).lanes;
  assert.deepStrictEqual(lane.boxes.map(({ changes }) => (changes === undefined ? undefined : [changes.earlier, changes.later])), [undefined, undefined, [false, true], [true, true], [true, false]]);
  for (const state of ['running', 'done', 'stopped', 'skipped', 'notRecorded'] as const) {
    assert.strictEqual(boxOf({ state }).changes, undefined, state);
  }
  const offers = (changes: Partial<QueuedAction>) => [boxOf(changes).changes?.variant, boxOf(changes).changes?.text];
  assert.deepStrictEqual(offers({}), [true, false]);
  assert.deepStrictEqual(offers({ run: { kind: 'autoAssign' } }), [false, false]);
  assert.deepStrictEqual(offers({ values: { 'Short Title': 'T', 'Alternative Id': 'B' } }), [true, false], 'what was picked is no typed text');
  assert.deepStrictEqual(offers({ values: { 'Short Title': 'T', note: '' } }), [true, true], 'a text left empty can be typed');
});

test('a refusal for a circle names every action of it with its row, its place where another there has its name', () => {
  const told = (queue: Queue, change: ReturnType<typeof changeWait>) => ('refusal' in change ? refusalText(queue, change.refusal, 'gone') : 'not refused');
  const two = queueOf('a1>b1', 'b1');
  assert.strictEqual(told(two, changeWait(two, 'b1', 'a1')), 'rows would wait for each other. Recipe b1 of Mission 1 would wait for Recipe a1 of Mission 0, and Recipe a1 of Mission 0 for Recipe b1 of Mission 1.');
  const plain = queueOf('a1 a2', 'b1>a2');
  const run = { kind: 'recipe', recipe: 'Finish mission', variant: 'claude' } as const;
  const alike: Queue = { ...plain, rows: [{ ...plain.rows[0], actions: plain.rows[0].actions.map((each) => ({ ...each, run })) }, plain.rows[1]] };
  assert.strictEqual(
    told(alike, changeWait(alike, 'a1', 'b1')),
    'rows would wait for each other. Finish mission (action 1) of Mission 0 would wait for Recipe b1 of Mission 1, ' +
      'Recipe b1 of Mission 1 for Finish mission (action 2) of Mission 0, and Finish mission (action 2) of Mission 0 for Finish mission (action 1) of Mission 0.',
  );
  assert.strictEqual(told(two, moveAction(two, 'a1', 3)), 'its row has no such place for it.');
  assert.strictEqual(told(two, changeWait(two, 'nowhere', undefined)), 'gone');
});
