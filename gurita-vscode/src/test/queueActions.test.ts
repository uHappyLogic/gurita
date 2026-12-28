import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { NodeAction, TASK_SKILLS, actionKind, actionSubject, doesTaskWork, entersTasks, isReviewRound, nodeActions } from '../queueActions';
import { mergeRecipes, parseOwnRecipes, parseProjectRecipes, parseShippedRecipes } from '../recipes';

// The list of actions a node of the canvas can be added with, over the shipped recipes with a project's and
// a person's own.

const SHIPPED_FILE = path.join(__dirname, '..', '..', 'shipped_recipes.md');
const SHIPPED = parseShippedRecipes(fs.readFileSync(SHIPPED_FILE, 'utf8'), SHIPPED_FILE);

const names = (actions: readonly NodeAction[]): string[] => actions.map((each) => each.name);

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

test("a mission is offered every action of a mission, whatever step it declares, in the recipes' order, then Auto-assign, and the condition last", () => {
  const project = parseProjectRecipes('### Check it\nStage: finish\n```\nnpm test;\n```\n\n### Unfilled\n```\necho <Task Title>;\n```\n\n### Unknown\n```\necho <nothing known>;\n```\n', 'project.md');
  const own = parseOwnRecipes('### My round\n```\nclaude -p "/gurita:review-mission-requirements --mission <path>";\n```\n', 'own.md');
  assert.deepStrictEqual(names(nodeActions('mission', SHIPPED)), [...MISSION_ACTIONS, 'Auto-assign', 'Open questions left?']);
  assert.deepStrictEqual(names(nodeActions('mission', mergeRecipes(SHIPPED, own, project))), [...MISSION_ACTIONS, 'Check it', 'My round', 'Auto-assign', 'Open questions left?']);
});

test("an idea is offered every action of an idea and, beside them, every one of the mission it is to become, in the recipes' order, the condition asking about the idea itself", () => {
  const offered = nodeActions('idea', SHIPPED);
  assert.deepStrictEqual(offered.at(-1), { kind: 'condition', on: 'idea', name: 'Open questions left?', asks: 'openQuestions' });
  const all = offered.slice(0, -1);
  assert.deepStrictEqual(all.filter(({ on }) => on === 'mission'), nodeActions('mission', SHIPPED).slice(0, -1));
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
  const values = new Map(nodeActions('mission', SHIPPED).map((each) => [each.name, each.kind === 'recipe' ? [each.selected, each.typed] : undefined]));
  assert.deepStrictEqual(values.get('Answer'), [['Short Title'], ['answer text']]);
  assert.deepStrictEqual(values.get('Answer with this alternative'), [['Short Title', 'Alternative Id'], []]);
  assert.deepStrictEqual(values.get('Finish mission'), [[], []]);
});

test('an action carries the variants that can run on its mission or idea, the first of a name alone', () => {
  const project = parseProjectRecipes(
    '### Finish mission\n\n#### opus high\n```\necho second;\n```\n\n#### codex\n```\necho <path>;\n```\n\n#### on a task\n```\necho <Task Title>;\n```\n\n#### empty\n',
    'project.md',
  );
  const finish = nodeActions('mission', mergeRecipes(SHIPPED, [], project)).find((each) => each.name === 'Finish mission');
  assert.ok(finish?.kind === 'recipe');
  assert.deepStrictEqual(finish.variants.map((each) => [each.name, each.project === true]), [['opus high', false], ['codex', true]]);
});

test("an action runs on its node's own mission or idea, one on an idea on the idea the node's mission was made of, and one on a mission not made on none", () => {
  const recipe = (name: string) => ({ kind: 'recipe' as const, recipe: name, variant: 'any' });
  const [promote, finish, own] = [recipe('promote-mission-idea-to-delivery'), recipe('Finish mission'), recipe('My round')];
  assert.deepStrictEqual([promote, finish, own, { kind: 'autoAssign' as const }].map(actionKind), ['idea', 'mission', 'mission', 'mission']);
  const idea = { kind: 'idea' as const, path: 'ideas/one/' };
  const mission = { ...idea, kind: 'mission' as const, path: 'mission_one/' };
  assert.deepStrictEqual([actionSubject(idea, promote), actionSubject(idea, finish)], [{ kind: 'idea', path: 'ideas/one/' }, undefined]);
  assert.deepStrictEqual([actionSubject(mission, promote), actionSubject(mission, finish)], [undefined, { kind: 'mission', path: 'mission_one/' }]);
  assert.deepStrictEqual(actionSubject({ ...mission, idea: 'ideas/one/' }, promote), { kind: 'idea', path: 'ideas/one/' });
  const condition = { kind: 'condition', asks: 'openQuestions' } as const;
  assert.deepStrictEqual([actionSubject(idea, condition), actionSubject(mission, condition)], [idea, mission], 'a condition asks about its own');
});

test('an action does task work by the skills its lines run, whatever its name, and by the task run it is or ends in', () => {
  const project = parseProjectRecipes(
    [
      ['Finish mission', 'and derive', '$gurita:derive-tasks --mission <path>'],
      ['Derive tasks', 'review alone', '$gurita:review-mission-requirements --mission <path>'],
      ['Add one', 'only', '$gurita:submit-task --mission <path> Tidy up'],
    ].map(([name, variant, prompt]) => `### ${name}\n\n#### ${variant}\n\`\`\`\ncodex exec '${prompt}';\n\`\`\`\n`).join('\n'),
    'project.md',
  );
  const does = nodeActions('idea', mergeRecipes(SHIPPED, [], project)).flatMap((each) =>
    each.kind === 'recipe' ? each.variants.filter((variant) => doesTaskWork(each.recipe, variant)).map((variant) => `${each.name}: ${variant.name}`) : [],
  );
  assert.deepStrictEqual(does, [
    'Derive tasks: answer, derive',
    'Derive and complete tasks: answer, derive, assign, complete',
    'Complete tasks: per-task assignment',
    'Finish mission: and derive',
    'New task: fable high',
    'Add one: only',
  ]);
});

test('a run enters tasks by the skills its lines run, completing them entering none', () => {
  const entering = TASK_SKILLS.filter((skill) => entersTasks(['echo one', `codex exec '$gurita:${skill} --mission <path>';`]));
  assert.deepStrictEqual(entering, ['derive-tasks', 'submit-task', 'discuss-new-task']);
  assert.ok(!entersTasks([]) && !entersTasks(['claude "/gurita:discuss-in-mission-context --mission <path>";']));
});

test('one shipped action is a review round, told by its recipe in any variant', () => {
  const rounds = nodeActions('idea', SHIPPED).filter((each) => each.kind === 'recipe' && isReviewRound({ kind: 'recipe', recipe: each.recipe.name, variant: 'any' }));
  assert.deepStrictEqual(names(rounds), ['Approve picks and review again']);
  assert.ok(!isReviewRound({ kind: 'autoAssign' }));
});

test("the task skills are those the plugin's scope gate stops, but for the conversation that adds a task only on a confirmed plan, and the one that hands over to such a skill", () => {
  const skills = path.join(__dirname, '..', '..', '..', 'core', 'skills');
  const gated = fs.readdirSync(skills).filter((name) => {
    const file = path.join(skills, name, 'SKILL.md');
    return fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('check-scope-gate.md');
  });
  assert.deepStrictEqual([...TASK_SKILLS, 'discuss-in-mission-context'].sort(), [...gated, 'discuss-new-task'].sort());
});

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueActions.ts'), 'utf8');
  assert.ok(!/from 'vscode'/.test(source));
});
