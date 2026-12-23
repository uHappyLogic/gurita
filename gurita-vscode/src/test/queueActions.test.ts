import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { RowAction, rowActions } from '../queueActions';
import { mergeRecipes, parseOwnRecipes, parseProjectRecipes, parseShippedRecipes } from '../recipes';

// The list of actions a row of the queue can be given, over the shipped recipes with a project's and
// a person's own.

const SHIPPED_FILE = path.join(__dirname, '..', '..', 'shipped_recipes.md');
const SHIPPED = parseShippedRecipes(fs.readFileSync(SHIPPED_FILE, 'utf8'), SHIPPED_FILE);

const names = (actions: readonly RowAction[]): string[] => actions.map((each) => each.name);

const MISSION_ACTIONS = [
  'Review requirements',
  'Approve picks and review again',
  'Derive tasks',
  'Derive and complete tasks',
  'Complete tasks',
  'Finish mission',
  'Discuss',
  'New task',
  'Ask in mission context',
  'Answer',
  'Answer with this alternative',
];

test("a mission's row is offered every action of a mission, whatever step it declares, in the recipes' order, and Auto-assign last", () => {
  const project = parseProjectRecipes('### Check it\nStage: finish\n```\nnpm test;\n```\n\n### Unfilled\n```\necho <Task Title>;\n```\n\n### Unknown\n```\necho <nothing known>;\n```\n', 'project.md');
  const own = parseOwnRecipes('### My round\n```\nclaude -p "/gurita:review-mission-requirements --mission <path>";\n```\n', 'own.md');
  assert.deepStrictEqual(names(rowActions('mission', SHIPPED)), [...MISSION_ACTIONS, 'Auto-assign']);
  assert.deepStrictEqual(names(rowActions('mission', mergeRecipes(SHIPPED, own, project))), [...MISSION_ACTIONS, 'Check it', 'My round', 'Auto-assign']);
});

test("an idea's row is offered every action of an idea, in the recipes' order, and none of a mission's", () => {
  const actions = rowActions('idea', SHIPPED);
  assert.deepStrictEqual(names(actions), ['Review idea', 'Give input', 'Ask in idea context', 'Give input', 'Promote to mission']);
  assert.deepStrictEqual(
    actions.map((each) => (each.kind === 'recipe' ? [...each.selected, ...each.typed] : [])),
    [[], ['Short Title', 'idea input'], ['idea question'], ['Decision Identifier', 'idea input'], []],
  );
});

test('an answer takes its question and its text, and a chosen alternative its question and id', () => {
  const values = new Map(rowActions('mission', SHIPPED).map((each) => [each.name, each.kind === 'recipe' ? [each.selected, each.typed] : undefined]));
  assert.deepStrictEqual(values.get('Answer'), [['Short Title'], ['answer text']]);
  assert.deepStrictEqual(values.get('Answer with this alternative'), [['Short Title', 'Alternative Id'], []]);
  assert.deepStrictEqual(values.get('Finish mission'), [[], []]);
});

test('an action carries the variants that can run on its row, the first of a name alone', () => {
  const project = parseProjectRecipes(
    '### Finish mission\n\n#### opus high\n```\necho second;\n```\n\n#### codex\n```\necho <path>;\n```\n\n#### on a task\n```\necho <Task Title>;\n```\n\n#### empty\n',
    'project.md',
  );
  const finish = rowActions('mission', mergeRecipes(SHIPPED, [], project)).find((each) => each.name === 'Finish mission');
  assert.ok(finish?.kind === 'recipe');
  assert.deepStrictEqual(finish.variants.map((each) => [each.name, each.project === true]), [['opus high', false], ['codex', true]]);
});

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueActions.ts'), 'utf8');
  assert.ok(!/from 'vscode'/.test(source));
});
