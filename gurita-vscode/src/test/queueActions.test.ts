import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { RowAction, actionKind, actionSubject, rowActions } from '../queueActions';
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

test("an idea's row is offered every action of an idea and, beside them, every one of the mission it is to become, in the recipes' order", () => {
  const all = rowActions('idea', SHIPPED);
  assert.deepStrictEqual(all.filter(({ on }) => on === 'mission'), rowActions('mission', SHIPPED));
  const order = SHIPPED.map(({ name }) => name);
  const places = all.flatMap((each) => (each.kind === 'recipe' ? [order.indexOf(each.recipe.name)] : []));
  assert.deepStrictEqual(places, [...places].sort((one, other) => one - other));
  assert.strictEqual(all.at(-1)?.kind, 'autoAssign');
  const actions = all.filter(({ on }) => on === 'idea');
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

test("an action runs on the row's own mission or idea, one on the idea of a mission's row on the idea it began as, and one on a mission not made on none", () => {
  const recipe = (name: string) => ({ kind: 'recipe' as const, recipe: name, variant: 'any' });
  const [promote, finish, own] = [recipe('promote-mission-idea-to-delivery'), recipe('Finish mission'), recipe('My round')];
  assert.deepStrictEqual([promote, finish, own, { kind: 'autoAssign' as const }].map(actionKind), ['idea', 'mission', 'mission', 'mission']);
  const idea = { id: 'r', kind: 'idea' as const, path: 'ideas/one/', title: 'One', actions: [] };
  const mission = { ...idea, kind: 'mission' as const, path: 'mission_one/' };
  assert.deepStrictEqual([actionSubject(idea, promote), actionSubject(idea, finish)], [{ kind: 'idea', path: 'ideas/one/' }, undefined]);
  assert.deepStrictEqual([actionSubject(mission, promote), actionSubject(mission, finish)], [undefined, { kind: 'mission', path: 'mission_one/' }]);
  assert.deepStrictEqual(actionSubject({ ...mission, idea: 'ideas/one/' }, promote), { kind: 'idea', path: 'ideas/one/' });
});

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueActions.ts'), 'utf8');
  assert.ok(!/from 'vscode'/.test(source));
});
