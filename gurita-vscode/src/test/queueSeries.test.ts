import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Queue, QueueRow, QueuedAction, readQueue } from '../queue';
import { recipeAction } from '../queueActions';
import { refusalText } from '../queueBoxes';
import type { Change } from '../queueChanges';
import { dueActions } from '../queueDue';
import { FINISH_RECIPE, REVIEW_RECIPE, SeriesSubject, addSeries, seriesSteps } from '../queueSeries';
import { parseShippedRecipes } from '../recipes';
import { nextStep } from '../workflow';
import { action, queueOf } from './shortQueue';

// What the step adding a series gives each row, from the step a mission stands at and from what its
// row holds already, and the waits it sets between the rows.

const PROMOTE = 'promote-mission-idea-to-delivery';
const ROUND = 'Approve picks and review again';
const DERIVE = 'Derive and complete tasks';
const COMPLETE = 'Complete tasks';
const EMPTY: Queue = { paused: false, rows: [] };

const mission = (name: string, more: Partial<SeriesSubject> = {}): SeriesSubject => ({ kind: 'mission', path: `mission_${name}/`, title: name, step: 'first-review', ...more });
const idea = (name: string, more: Partial<SeriesSubject> = {}): SeriesSubject => ({ kind: 'idea', path: `ideas/${name}/`, title: name, ...more });

/** A queue holding one row for `subject`, its actions the recipes `held` names, waiting but where `:` gives another state. */
function holding(subject: Pick<SeriesSubject, 'kind' | 'path' | 'title'>, ...held: string[]): Queue {
  const actions = held.map((each, at): QueuedAction => {
    const [recipe, state = 'waiting'] = each.split(':');
    return { ...action(`h${at}:${state}`), run: { kind: 'recipe', recipe, variant: 'any' } };
  });
  return { paused: false, rows: [{ id: 'held', kind: subject.kind, path: subject.path, title: subject.title, actions }] };
}

/** Adds the series, its actions given the ids `n1`, `n2`, and so on, checking that the queue it was asked of is left as it was. */
function add(queue: Queue, ...subjects: SeriesSubject[]): Change {
  const before = structuredClone(queue);
  let [actions, made] = [0, 0];
  const change = addSeries(queue, subjects, (_, recipe) => ({ id: `n${++actions}`, run: { kind: 'recipe', recipe, variant: 'any' }, values: {} }), () => `row-n${++made}`);
  assert.deepStrictEqual(queue, before);
  return change;
}

/** The rows the series gives, which must read back whole from the store. */
function rows(queue: Queue, ...subjects: SeriesSubject[]): readonly QueueRow[] {
  const change = add(queue, ...subjects);
  assert.ok('queue' in change, JSON.stringify(change));
  assert.deepStrictEqual(readQueue(JSON.parse(JSON.stringify(change.queue))), change.queue);
  return change.queue.rows;
}

const recipes = (row: QueueRow): string[] => row.actions.map(({ run }) => (run.kind === 'recipe' ? run.recipe : run.kind));

test('the module imports nothing from vscode, and the shipped recipes hold every action of the flow', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueSeries.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
  const file = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const shipped = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file);
  for (const name of [PROMOTE, REVIEW_RECIPE, ROUND, DERIVE, COMPLETE, FINISH_RECIPE]) {
    assert.ok(recipeAction(shipped, name) !== undefined, name);
  }
});

test('an idea gets the whole flow, and a mission the flow from its present step on, each step an action of its own', () => {
  assert.deepStrictEqual(seriesSteps(EMPTY, idea('one')), [PROMOTE, REVIEW_RECIPE, DERIVE, FINISH_RECIPE]);
  const none = { lacksAlternatives: false, lacksPick: false, questionsEmpty: true, tasksRemain: false };
  const picked = { ...none, questionsEmpty: false };
  const cases: [string, Parameters<typeof nextStep>, string[]][] = [
    ['not reviewed yet', ['defined', none, 0], [REVIEW_RECIPE, DERIVE, FINISH_RECIPE]],
    ['reviewed, with no question open', ['defined', none, 1], [DERIVE, FINISH_RECIPE]],
    ['reviewed, every open question carrying a pick', ['defined', picked, 1], [DERIVE, FINISH_RECIPE]],
    ['reviewed, an open question without a pick', ['defined', { ...picked, lacksPick: true }, 1], [ROUND, DERIVE, FINISH_RECIPE]],
    ['tasks derived but not all completed', ['started', { ...none, tasksRemain: true }, 1], [COMPLETE, FINISH_RECIPE]],
    ['tasks remaining beside open questions that all carry a pick', ['started', { ...picked, tasksRemain: true }, 1], [DERIVE, FINISH_RECIPE]],
    ['every task completed', ['started', none, 1], [FINISH_RECIPE]],
  ];
  for (const [told, facts, steps] of cases) {
    const step = nextStep(...facts);
    assert.ok(step !== undefined, told);
    assert.deepStrictEqual(rows(EMPTY, mission('one', { step })).map(recipes), [steps], told);
  }
});

test("each row's first added action alone waits, for the Finish mission of the row before it, in the order given", () => {
  const made = rows(queueOf('a1'), idea('one'), mission('two', { step: 'execute' }), mission('three', { step: 'finish' }));
  assert.deepStrictEqual(made.map((row) => [row.kind, row.path, row.title]), [['mission', 'mission_0/', 'Mission 0'], ['idea', 'ideas/one/', 'one'], ['mission', 'mission_two/', 'two'], ['mission', 'mission_three/', 'three']]);
  const [other, one, two, three] = made;
  assert.deepStrictEqual(other, queueOf('a1').rows[0], 'a row of no series stays as it is');
  assert.deepStrictEqual(one.actions.map((each) => each.waitsFor), [undefined, undefined, undefined, undefined]);
  assert.deepStrictEqual(two.actions.map((each) => each.waitsFor), [one.actions[3].id, undefined]);
  assert.deepStrictEqual(three.actions.map((each) => each.waitsFor), [two.actions[1].id]);
  assert.deepStrictEqual(dueActions({ paused: false, rows: [one, two, three] }).map(({ action: each }) => each.id), [one.actions[0].id], 'one mission is carried through after another');
});

test('a row in use gets only what follows the furthest action of the flow it holds, waiting or running, behind all it holds', () => {
  const one = mission('one');
  const added = (...held: string[]) => {
    const [row] = rows(holding(one, ...held), one);
    assert.deepStrictEqual(recipes(row).slice(0, held.length), held.map((each) => each.split(':')[0]));
    return recipes(row).slice(held.length);
  };
  assert.deepStrictEqual(added(REVIEW_RECIPE, 'answer-open-question', 'answer-open-question'), [DERIVE, FINISH_RECIPE]);
  assert.deepStrictEqual(added(`${REVIEW_RECIPE}:running`), [DERIVE, FINISH_RECIPE]);
  assert.deepStrictEqual(added(DERIVE, REVIEW_RECIPE), [FINISH_RECIPE], 'the furthest in the flow, not the last in the row');
  assert.deepStrictEqual(added('answer-open-question'), [REVIEW_RECIPE, DERIVE, FINISH_RECIPE], 'none of the flow held gives it from the present step on');
  for (const state of ['done', 'stopped', 'skipped']) {
    assert.deepStrictEqual(added(`${DERIVE}:${state}`), [REVIEW_RECIPE, DERIVE, FINISH_RECIPE], state);
  }
  assert.deepStrictEqual(seriesSteps(holding(idea('two'), `${PROMOTE}:running`), idea('two')), [REVIEW_RECIPE, DERIVE, FINISH_RECIPE]);
  assert.deepStrictEqual(seriesSteps(holding(one, PROMOTE), { ...one, step: 'execute' }), [COMPLETE, FINISH_RECIPE], 'a promotion left in the row of a mission counts for nothing');
  assert.deepStrictEqual(seriesSteps(holding(one, DERIVE), { ...one, step: undefined }), [FINISH_RECIPE], 'the step need not be known then');
});

test('the action a step opens the flow on in place of another counts as that one, at that step alone', () => {
  const held = (recipe: string, step: SeriesSubject['step']) => seriesSteps(holding(mission('one'), recipe), mission('one', { step }));
  assert.deepStrictEqual(held(COMPLETE, 'execute'), [FINISH_RECIPE]);
  assert.deepStrictEqual(held(ROUND, 'additional-review'), [DERIVE, FINISH_RECIPE]);
  assert.deepStrictEqual(held(COMPLETE, 'derive'), [DERIVE, FINISH_RECIPE], 'the picks standing beside the tasks are still to be recorded');
  assert.deepStrictEqual(held(ROUND, 'first-review'), [REVIEW_RECIPE, DERIVE, FINISH_RECIPE]);
});

test('a row holding Finish mission gets nothing, and the next one waits for that one; a series of such rows alone is refused', () => {
  const one = mission('one');
  const queue = holding(one, FINISH_RECIPE, 'answer-open-question');
  const [held, next] = rows(queue, one, mission('two', { step: 'derive' }));
  assert.deepStrictEqual(held, queue.rows[0]);
  assert.deepStrictEqual(next.actions.map((each) => each.waitsFor), ['h0', undefined]);
  assert.deepStrictEqual(add(queue, one), { refusal: { reason: 'nothingToAdd' } });
});

test('a run going in no row counts as held, but a Finish mission, behind which one is queued for the next row to wait for', () => {
  assert.deepStrictEqual(seriesSteps(EMPTY, mission('one', { going: REVIEW_RECIPE })), [DERIVE, FINISH_RECIPE]);
  assert.deepStrictEqual(seriesSteps(EMPTY, idea('one', { going: PROMOTE })), [REVIEW_RECIPE, DERIVE, FINISH_RECIPE]);
  assert.deepStrictEqual(seriesSteps(EMPTY, mission('one', { going: 'discuss-new-task' })), [REVIEW_RECIPE, DERIVE, FINISH_RECIPE]);
  const [one, two] = rows(EMPTY, mission('one', { step: 'finish', going: FINISH_RECIPE }), mission('two'));
  assert.deepStrictEqual(recipes(one), [FINISH_RECIPE]);
  assert.strictEqual(two.actions[0].waitsFor, one.actions[0].id);
});

test('a mission whose idea still has its row is given its actions there, and no second row', () => {
  const made = rows(holding(idea('one'), `${PROMOTE}:done`, REVIEW_RECIPE), mission('one', { idea: 'ideas/one/' }), mission('two'));
  assert.deepStrictEqual(made.map((row) => [row.id, row.path]), [['held', 'ideas/one/'], [made[1].id, 'mission_two/']]);
  assert.deepStrictEqual(recipes(made[0]), [PROMOTE, REVIEW_RECIPE, DERIVE, FINISH_RECIPE]);
  assert.strictEqual(made[1].actions[0].waitsFor, made[0].actions[3].id);
});

test('a mission whose step cannot be told refuses the whole series, naming it', () => {
  const change = add(EMPTY, idea('one'), mission('two', { step: undefined }));
  assert.ok('refusal' in change);
  assert.strictEqual(refusalText(EMPTY, change.refusal, 'gone'), 'the next step of two could not be told.');
});

test('a series whose waits would make a circle is refused whole, naming the rows and actions that would wait for each other', () => {
  // Ids are never used again, so only a wait naming an id the series is about to give can close one here.
  const four = mission('four', { step: 'finish' });
  const held = holding(four, 'answer-open-question');
  const queue: Queue = { ...held, rows: [{ ...held.rows[0], actions: [{ ...held.rows[0].actions[0], waitsFor: 'n2' }] }] };
  const closed = add(queue, four, mission('five', { step: 'derive' }));
  assert.ok('refusal' in closed && closed.refusal.reason === 'circle', JSON.stringify(closed));
  assert.strictEqual(
    refusalText(queue, closed.refusal, 'gone'),
    'rows would wait for each other. Derive and complete tasks of five would wait for Finish mission of four, Finish mission of four for Answer of four, and Answer of four for Derive and complete tasks of five.',
  );
});
