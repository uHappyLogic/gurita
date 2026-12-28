import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { QueuedAction } from '../canvasQueue';
import { RunFacts, SUBJECT_LENGTH, actionName, hoverOf, keptText, lineOf, named, subjectOf } from '../canvasWords';
import { parseShippedRecipes } from '../recipes';

// The words an action of the queue is told in: its name, its subject, the line following its state, its hover text, and what it kept.

const LINES = ['claude -p "/gurita:review-mission-requirements --mission <path>"', 'claude -p "/gurita:recommend-all-open-questions --mission <path>"'];
const RECIPES = parseShippedRecipes(['## Recipes', '', '### Review requirements', '', '#### quick', '', '```', ...LINES, '```', ''].join('\n'), 'recipes.md');

/** A waiting review with `changes`. */
const action = (changes: Partial<QueuedAction> = {}): QueuedAction => ({ id: 'a1', state: 'waiting', run: { kind: 'recipe', recipe: 'Review requirements', variant: 'quick' }, values: {}, ...changes });

const recipe = (name: string) => ({ kind: 'recipe' as const, recipe: name, variant: 'default' });

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasWords.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('an action is named as the buttons name it, with its subject behind it', () => {
  assert.deepStrictEqual(
    [recipe('Finish mission'), recipe('promote-mission-idea-to-delivery'), recipe('answer-open-question'), { kind: 'autoAssign' as const }].map(actionName),
    ['Finish mission', 'Promote to mission', 'Answer', 'Auto-assign'],
  );
  assert.strictEqual(named(action({ run: recipe('answer-open-question'), values: { 'Short Title': 'Page order', 'answer text': 'By\ntopic' } })), 'Answer (Page order)');
  assert.strictEqual(named(action()), 'Review requirements');
});

test("the subject is the Short Title with the alternative's id, the decision's identifier, or the typed text's opening words, shortened to one line", () => {
  const subject = (values: Record<string, string>) => subjectOf({ values });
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

test("the line after the state is the variant's name or the cause it is held for while an action waits, the task in flight while it runs, and how it ended once it has", () => {
  const line = (changes: Partial<QueuedAction> = {}, run?: RunFacts, held?: string) => lineOf(action(changes), run, held);
  assert.deepStrictEqual([line(), line({}, undefined, 'Its mission was removed'), line({ run: { kind: 'autoAssign' } })], ['quick', 'Its mission was removed', undefined]);
  assert.deepStrictEqual([line({ state: 'running' }), line({ state: 'running' }, { started: 5, task: 'Build It' })], [undefined, 'Build It']);
  assert.deepStrictEqual([line({ state: 'done' }), line({ state: 'skipped' }), line({ state: 'skipped', note: 'Its mission is already finished' })], ['Finished', 'Passed over without a run', 'Its mission is already finished']);
  const stopped = (changes: Partial<QueuedAction>) => line({ state: 'stopped', ...changes });
  assert.strictEqual(stopped({}), 'Ended before it was done');
  assert.strictEqual(stopped({ note: 'Cut off' }), 'Cut off', 'a run whose end is not known is not said to have ended before it was done');
  assert.strictEqual(stopped({ end: { line: 2, total: 4 } }), 'On line 2 of 4');
  assert.strictEqual(stopped({ end: { line: 2, total: 4, skill: 'derive-tasks' } }), 'On line 2 of 4: derive-tasks');
});

test('the variant that ran in place of the chosen one is named behind what the state tells, and its lines stand in the hover text', () => {
  const swapped: Partial<QueuedAction> = { run: { kind: 'recipe', recipe: 'Review requirements', variant: 'chosen' }, ranIn: 'quick' };
  const line = (changes: Partial<QueuedAction>, run?: RunFacts) => lineOf(action({ ...swapped, ...changes }), run, undefined);
  assert.strictEqual(line({ state: 'running' }), 'in quick instead of chosen');
  assert.strictEqual(line({ state: 'running' }, { started: 5, task: 'Build It' }), 'Build It · in quick instead of chosen');
  assert.strictEqual(line({ state: 'stopped', end: { line: 2, total: 4 } }), 'On line 2 of 4 · in quick instead of chosen');
  assert.strictEqual(hoverOf(action(swapped), {}, RECIPES), ['Review requirements', ['Variant: quick', ...LINES].join('\n')].join('\n\n'));
});

test('the hover text holds the whole typed text and what the chosen alternative says, and what the user gave to record is told whole', () => {
  const text = ' On disk,\n\n  "always"\n';
  const typed = action({ state: 'notRecorded', run: recipe('answer-open-question'), values: { 'Short Title': 'Which cache', 'answer text': text } });
  const hover = hoverOf(typed, { title: 'Alpha', told: 'Its question is gone' }, RECIPES);
  assert.ok(hover.startsWith('Answer\nAlpha\nQuestion: Which cache\nIts question is gone\n') && hover.endsWith(`\n\n${text}`), hover);
  const chosen = action({ ...typed, run: recipe('answer-open-question-with-alternative'), values: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' }, alternative: 'On disk.' });
  assert.ok(hoverOf(chosen, {}, RECIPES).endsWith('\n\nOn disk.'));
  assert.deepStrictEqual([keptText(typed), keptText(chosen), keptText({ ...chosen, alternative: undefined })], [text, 'A2 — On disk.', 'A2']);
});
