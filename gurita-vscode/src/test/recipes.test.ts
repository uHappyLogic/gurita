import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  BUTTON_RECIPES,
  buttonRecipe,
  declaredStage,
  defaultVariant,
  firstVariant,
  isHeadless,
  isRemoteControlLine,
  mergeRecipes,
  overlayVariantStore,
  ownRecipesFile,
  ONE_BLOCK_VARIANT,
  OPEN_QUESTION_PAIRED_STAGES,
  PAIRED_STAGES,
  pageRecipes,
  parseOwnRecipes,
  parseProjectRecipes,
  parseShippedRecipes,
  PROJECT_GROUP_HEADING,
  PROJECT_RECIPES_FILE,
  projectRecipesFile,
  readRecipes,
  Recipe,
  STAGE_NAMES,
  stageRecipes,
  TASK_RUN_RECIPE,
  TASK_RUN_VARIANT,
  PREPARE_AND_EXECUTE_RECIPE,
  Variant,
  endsInTaskRun,
  isTaskRun,
  markPrimary,
  variantOrigin,
} from '../recipes';
import { readLine } from '../lineValues';
import { IDEA_BUTTONS, IdeaButton, PANEL_VALUES, PROMPTS } from '../typedValues';
import { parseVariantStore } from '../variantStore';
import { settingsRecipes } from '../variantEdits';
import { WORKFLOW_STEPS, WorkflowStep } from '../workflow';

const FIXTURES = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'recipes');
const SHIPPED = path.join(FIXTURES, 'shipped.md');
const OWN = path.join(FIXTURES, 'own.md');
const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');

function shipped(): Recipe[] {
  return parseShippedRecipes(fs.readFileSync(SHIPPED, 'utf8'), SHIPPED);
}

function own(): Recipe[] {
  return parseOwnRecipes(fs.readFileSync(OWN, 'utf8'), OWN);
}

function byName(recipes: Recipe[], name: string): Recipe {
  const found = recipes.find((recipe) => recipe.name === name);
  assert.ok(found, `no recipe named ${name}`);
  return found;
}

/** The first variant of the recipe named `name`, the one a recipe runs until a variant can be chosen. */
function runs(recipes: Recipe[], name: string): Variant {
  return firstVariant(byName(recipes, name));
}

/** Each recipe's group, name, and variants, each variant by its name and whether it is the person's own. */
function outline(recipes: Recipe[]): [string, string, [string, boolean][]][] {
  return recipes.map((recipe) => [recipe.group, recipe.name, recipe.variants.map((variant): [string, boolean] => [variant.name, variant.own])]);
}

test('the shipped file yields only the blocks under its recipe section, each in the shipped group', () => {
  const names = shipped().map((recipe) => [recipe.group, recipe.name]);
  assert.deepStrictEqual(names, [
    ['shipped', 'Chain'],
    ['shipped', 'Shell steps'],
    ['shipped', 'Complete task (Claude Code)'],
    ['shipped', 'Interactive task line'],
    ['shipped', 'answer-open-question'],
    ['shipped', 'Fenced heading'],
    ['shipped', 'Variants'],
    ['shipped', 'Complete task (Antigravity)'],
    ['shipped', 'Two fences'],
    ['shipped', 'Block before variants'],
  ]);
  assert.ok(!shipped().some((recipe) => recipe.name === 'Under a retired host heading'), 'a retired host heading is not read');
});

test('a recipe of one block and no #### holds its first fenced block, as written, as its one variant, named default', () => {
  const recipes = shipped();
  assert.deepStrictEqual(outline([byName(recipes, 'Chain')]), [['shipped', 'Chain', [['default', false]]]]);
  assert.deepStrictEqual(runs(recipes, 'Chain').lines, [
    'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable";',
    'claude "/gurita:recommend-all-open-questions --mission <path>" --model "fable"; # interactive',
  ]);
  assert.deepStrictEqual(runs(recipes, 'Complete task (Antigravity)').lines, [
    'agy -p "/gurita:complete-task --mission <path> <Task Title>" --model "claude-opus-5-5";',
  ]);
  assert.deepStrictEqual(byName(recipes, 'Two fences').variants.length, 1);
  assert.deepStrictEqual(runs(recipes, 'Two fences').lines, ['agy -p "/gurita:derive-tasks --mission <path>";']);
  assert.strictEqual(runs(recipes, 'Chain').file, SHIPPED);
  assert.strictEqual(runs(recipes, 'Chain').own, false);
});

test('a recipe holds one variant per #### sub-heading, each its first fenced block, the first of a repeated name kept', () => {
  const recipe = byName(shipped(), 'Variants');
  assert.deepStrictEqual(outline([recipe]), [
    ['shipped', 'Variants', [['On Claude Code', false], ['On Antigravity', false], ['Empty variant', false]]],
  ]);
  assert.deepStrictEqual(
    recipe.variants.map((variant) => variant.lines),
    [
      ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;'],
      ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high;'],
      [],
    ],
  );
  for (const variant of recipe.variants) {
    assert.strictEqual(variant.file, SHIPPED);
    assert.deepStrictEqual(variant.unknownPlaceholders, []);
  }
  assert.deepStrictEqual(recipe.variants[0].knownPlaceholders, ['path']);
  assert.deepStrictEqual(recipe.variants[2].knownPlaceholders, []);
  assert.strictEqual(recipe.stage, 'execute', 'the stage line stands once for the whole recipe, and one under a variant is not read');
});

test('once a recipe holds a #### sub-heading, a block above its first sub-heading is not read', () => {
  const recipe = byName(shipped(), 'Block before variants');
  assert.deepStrictEqual(outline([recipe]), [['shipped', 'Block before variants', [['Only variant', false]]]]);
  assert.deepStrictEqual(firstVariant(recipe).lines, ['agy -p "/gurita:finish-mission --mission <path>";']);
});

test('a #### sub-heading outside any recipe is not read, and a heading with no fence beneath it holds no line', () => {
  const recipes = parseOwnRecipes(
    '#### Above every recipe\n```\necho above\n```\n### Recipe\n#### Bare\n## Section\n#### Under a section\n```\necho under\n```\n### No fence\n',
    OWN,
  );
  assert.deepStrictEqual(outline(recipes), [
    ['own', 'Recipe', [['Bare', true]]],
    ['own', 'No fence', [['default', true]]],
  ]);
  assert.deepStrictEqual(firstVariant(recipes[0]).lines, []);
  assert.deepStrictEqual(firstVariant(recipes[1]).lines, []);
});

test('heading lines inside a fence are lines of the recipe, not headings', () => {
  assert.deepStrictEqual(runs(shipped(), 'Fenced heading').lines, [
    '## Not a heading',
    '### Not a recipe',
    '#### Not a variant',
    'echo <mystery thing> <path>',
  ]);
});

test('a line is headless when it holds a gurita: invocation and no # interactive mark', () => {
  assert.strictEqual(isHeadless('claude -p "/gurita:derive-tasks --mission <path>";'), true);
  assert.strictEqual(isHeadless("codex exec '$gurita:derive-tasks --mission <path>';"), true);
  assert.strictEqual(isHeadless('claude "/gurita:derive-tasks --mission <path>"; # interactive'), false);
  assert.strictEqual(isHeadless('claude-wait;'), false);
});

test('placeholders are split into known and unknown, each named once in order of appearance', () => {
  const answer = runs(shipped(), 'answer-open-question');
  assert.deepStrictEqual(answer.knownPlaceholders, ['path', 'Short Title', 'answer text']);
  assert.deepStrictEqual(answer.unknownPlaceholders, []);
  const fenced = runs(shipped(), 'Fenced heading');
  assert.deepStrictEqual(fenced.knownPlaceholders, ['path']);
  assert.deepStrictEqual(fenced.unknownPlaceholders, ['mystery thing']);
  const second = runs(own(), 'My second own recipe');
  assert.deepStrictEqual(second.knownPlaceholders, ['question']);
  assert.deepStrictEqual(second.unknownPlaceholders, ['unknown one']);
});

test('the own file is a flat list of ### recipes in the same variant form, the first of a repeated name kept', () => {
  const recipes = own();
  assert.deepStrictEqual(outline(recipes), [
    ['own', 'Chain', [['default', true]]],
    ['own', 'My first own recipe', [['default', true]]],
    ['own', 'Complete task (Antigravity)', [['default', true]]],
    ['own', 'My second own recipe', [['default', true]]],
    ['own', 'Variants', [['On Claude Code', true], ['Own variant', true]]],
    ['own', 'My variant recipe', [['First', true], ['Second', true]]],
  ]);
  assert.deepStrictEqual(runs(recipes, 'Chain').lines, [
    'claude-wait;',
    'claude -p "/gurita:review-mission-requirements --mission <path>" --model "opus";',
  ]);
  const variants = byName(recipes, 'My variant recipe');
  assert.deepStrictEqual(variants.variants.map((variant) => variant.lines), [['echo first <path>'], ['echo second <Task Title>']]);
  assert.deepStrictEqual(variants.variants.map((variant) => variant.knownPlaceholders), [['path'], ['Task Title']]);
  assert.ok(variants.variants.every((variant) => variant.file === OWN));
  assert.strictEqual(variants.stage, 'finish');
});

test('an own recipe carrying a shipped name joins it as further variants, the rest following in file order', () => {
  const merged = mergeRecipes(shipped(), own());
  assert.deepStrictEqual(outline(merged), [
    ['shipped', 'Chain', [['default', false], ['default', true]]],
    ['shipped', 'Shell steps', [['default', false]]],
    ['shipped', 'Complete task (Claude Code)', [['default', false]]],
    ['shipped', 'Interactive task line', [['default', false]]],
    ['shipped', 'answer-open-question', [['default', false]]],
    ['shipped', 'Fenced heading', [['default', false]]],
    [
      'shipped',
      'Variants',
      [['On Claude Code', false], ['On Antigravity', false], ['Empty variant', false], ['On Claude Code', true], ['Own variant', true]],
    ],
    ['shipped', 'Complete task (Antigravity)', [['default', false], ['default', true]]],
    ['shipped', 'Two fences', [['default', false]]],
    ['shipped', 'Block before variants', [['Only variant', false]]],
    ['own', 'My first own recipe', [['default', true]]],
    ['own', 'My second own recipe', [['default', true]]],
    ['own', 'My variant recipe', [['First', true], ['Second', true]]],
  ]);
  assert.deepStrictEqual(
    byName(merged, 'Complete task (Antigravity)').variants.map((variant) => [variant.file, variant.lines]),
    [
      [SHIPPED, ['agy -p "/gurita:complete-task --mission <path> <Task Title>" --model "claude-opus-5-5";']],
      [OWN, ["codex exec '$gurita:complete-task --mission <path> <Task Title>';"]],
    ],
  );
  const twins = byName(merged, 'Variants').variants.filter((variant) => variant.name === 'On Claude Code');
  assert.deepStrictEqual(
    twins.map((variant) => [variant.own, variant.lines]),
    [
      [false, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;']],
      [true, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "fable" --effort xhigh;']],
    ],
    'an own variant carrying a shipped variant\'s name is kept beside it',
  );
  assert.deepStrictEqual(runs(merged, 'Chain'), runs(shipped(), 'Chain'), 'the first variant stays the shipped one');
});

test("the merged list keeps the shipped file's order, and no recipe under any other heading is read", () => {
  const text =
    '## Recipes\n\n### B\n```\necho b\n```\n\n## Claude Code\n\n### A\n```\necho a\n```\n\n## Recipes\n\n### C\n```\necho c\n```\n\n## Antigravity\n\n### D\n```\necho d\n```\n';
  const merged = mergeRecipes(parseShippedRecipes(text, SHIPPED), parseOwnRecipes('### Mine\n```\necho mine\n```\n', OWN));
  assert.deepStrictEqual(
    merged.map((recipe) => [recipe.group, recipe.name]),
    [
      ['shipped', 'B'],
      ['shipped', 'C'],
      ['own', 'Mine'],
    ],
  );
});

test('readRecipes reads both files and treats a missing own file as holding no recipe', () => {
  assert.deepStrictEqual(readRecipes(SHIPPED, OWN), mergeRecipes(shipped(), own()));
  assert.deepStrictEqual(readRecipes(SHIPPED), shipped());
  const missing = path.join(os.tmpdir(), `gurita-no-such-recipes-${process.pid}.md`);
  assert.deepStrictEqual(readRecipes(SHIPPED, missing), shipped());
});

const PROJECT = '/work/project/gurita_recipes.md';

/** Each recipe's group, name, stage, and variants, each variant by its name and where it comes from. */
function origins(recipes: Recipe[]): [string, string, string | undefined, [string, string][]][] {
  return recipes.map((recipe) => [
    recipe.group,
    recipe.name,
    recipe.stage,
    recipe.variants.map((variant): [string, string] => [variant.name, variantOrigin(variant)]),
  ]);
}

test("the project's recipe file is gurita_recipes.md directly in the project root, read flat into the project group", () => {
  assert.strictEqual(PROJECT_RECIPES_FILE, 'gurita_recipes.md');
  assert.strictEqual(projectRecipesFile('/work/project'), path.join('/work/project', 'gurita_recipes.md'));
  const recipes = parseProjectRecipes('Prose.\n\n## A heading\n\n### Ours\nStage: derive tasks\n```\necho ours <path>\n```\n\n### Ours\n```\necho repeated\n```\n', PROJECT);
  assert.deepStrictEqual(origins(recipes), [['project', 'Ours', 'derive', [['default', 'project']]]]);
  const variant = firstVariant(recipes[0]);
  assert.strictEqual(variant.project, true);
  assert.strictEqual(variant.own, false, "a project variant is not the person's own");
  assert.strictEqual(variant.file, PROJECT);
  assert.deepStrictEqual(variant.lines, ['echo ours <path>']);
  assert.ok(!('project' in firstVariant(own()[0])) && !('project' in firstVariant(shipped()[0])), 'no other source carries the project mark');
});

test('the three sources merge shipped, then project, then own, one name forming one recipe that keeps the first source\'s name, group, and stage', () => {
  const shippedList = parseShippedRecipes(
    '## Recipes\n\n### Chain\nStage: finish\n#### fast\n```\necho shipped fast\n```\n#### slow\n```\necho shipped slow\n```\n\n### Only shipped\n```\necho s\n```\n',
    SHIPPED,
  );
  const projectList = parseProjectRecipes(
    '### Ours\nStage: derive tasks\n```\necho project ours\n```\n\n### Chain\nStage: execute tasks\n#### fast\n```\necho project fast\n```\n#### team\n```\necho project team\n```\n',
    PROJECT,
  );
  const ownList = parseOwnRecipes(
    '### Ours\nStage: finish\n#### mine\n```\necho own mine\n```\n\n### Chain\n#### fast\n```\necho own fast\n```\n\n### Mine\n```\necho own\n```\n',
    OWN,
  );
  const merged = mergeRecipes(shippedList, ownList, projectList);
  assert.deepStrictEqual(origins(merged), [
    ['shipped', 'Chain', 'finish', [['fast', 'shipped'], ['slow', 'shipped'], ['fast', 'project'], ['team', 'project'], ['fast', 'own']]],
    ['shipped', 'Only shipped', undefined, [['default', 'shipped']]],
    ['project', 'Ours', 'derive', [['default', 'project'], ['mine', 'own']]],
    ['own', 'Mine', undefined, [['default', 'own']]],
  ]);
  assert.deepStrictEqual(
    byName(merged, 'Chain').variants.map((variant) => variant.lines[0]),
    ['echo shipped fast', 'echo shipped slow', 'echo project fast', 'echo project team', 'echo own fast'],
    "a variant carrying another source's variant name is kept as a second entry beside it",
  );
  assert.deepStrictEqual(mergeRecipes(shippedList, ownList), mergeRecipes(shippedList, ownList, []), 'no project list merges as before');
});

test('readRecipes reads the project file beside the other two, a missing project file meaning the project has no recipes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-project-recipes-'));
  try {
    const file = projectRecipesFile(dir);
    const missing = readRecipes(SHIPPED, OWN, undefined, file);
    assert.deepStrictEqual(missing, mergeRecipes(shipped(), own()), 'an absent file holds no recipe');
    fs.writeFileSync(file, '### Project only\n```\necho <path>\n```\n\n### Chain\n#### team\n```\necho team\n```\n');
    const read = readRecipes(SHIPPED, OWN, undefined, file);
    assert.deepStrictEqual(read, mergeRecipes(shipped(), own(), parseProjectRecipes(fs.readFileSync(file, 'utf8'), file)));
    assert.deepStrictEqual(
      byName(read, 'Chain').variants.map((variant) => [variant.name, variantOrigin(variant)]),
      [['default', 'shipped'], ['team', 'project'], ['default', 'own']],
    );
    assert.strictEqual(byName(read, 'Project only').group, 'project');
    assert.strictEqual(read.findIndex((recipe) => recipe.name === 'Project only'), shipped().length, 'the project recipes follow the shipped ones');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a page entry marks a project variant as the project's in its dropdown, and the project heading names the group", () => {
  assert.strictEqual(PROJECT_GROUP_HEADING, 'Project actions');
  const merged = mergeRecipes(
    parseShippedRecipes('## Recipes\n\n### Chain\n```\necho shipped <path>\n```\n', SHIPPED),
    parseOwnRecipes('### Chain\n#### mine\n```\necho own <path>\n```\n', OWN),
    parseProjectRecipes('### Chain\n#### team\n```\necho project <path>\n```\n\n### Ours\n```\necho ours <path>\n```\n', PROJECT),
  );
  const listed = pageRecipes(merged, ['path']);
  assert.deepStrictEqual(
    listed.map((entry) => [entry.name, entry.group, entry.variants]),
    [
      ['Chain', 'shipped', [{ name: 'default', own: false, isDefault: true }, { name: 'team', own: false, project: true }, { name: 'mine', own: true }]],
      ['Ours', 'project', [{ name: 'default', own: false, project: true, isDefault: true }]],
    ],
  );
  const staged = mergeRecipes(
    parseShippedRecipes('## Recipes\n\n### Prepare\nStage: derive tasks\n```\necho <path>\n```\n', SHIPPED),
    [],
    parseProjectRecipes('### Ours at finish\nStage: finish\n```\necho <path>\n```\n', PROJECT),
  );
  assert.deepStrictEqual(
    pageRecipes(stageRecipes(staged, 'derive'), ['path']).map((entry) => [entry.name, entry.group]),
    [['Prepare', 'shipped']],
    'a project recipe declaring another step is not listed, so the page draws no project heading',
  );
  assert.deepStrictEqual(
    pageRecipes(stageRecipes(staged, 'finish'), ['path']).map((entry) => [entry.name, entry.group]),
    [['Ours at finish', 'project']],
  );
});

test('CRLF line ends are read like LF ones', () => {
  const text = fs.readFileSync(SHIPPED, 'utf8').replace(/\n/g, '\r\n');
  assert.deepStrictEqual(parseShippedRecipes(text, SHIPPED), shipped());
});

/** The stage the one recipe of an own-file text declares, or undefined when it is undeclared. */
function stageOf(text: string): string | undefined {
  const recipes = parseOwnRecipes(text, OWN);
  assert.strictEqual(recipes.length, 1);
  return recipes[0].stage;
}

test('the stage names are the diagram labels of every step but define, each declaring its step', () => {
  assert.deepStrictEqual([...STAGE_NAMES], [
    ['first review round', 'first-review'],
    ['additional review round', 'additional-review'],
    ['derive tasks', 'derive'],
    ['execute tasks', 'execute'],
    ['follow up tasks', 'follow-up'],
    ['finish', 'finish'],
  ]);
  assert.deepStrictEqual([...STAGE_NAMES.values()], WORKFLOW_STEPS.filter((step) => step !== 'define'));
  for (const [name, step] of STAGE_NAMES) {
    assert.strictEqual(stageOf(`### Recipe\nStage: ${name}\n\`\`\`\necho <path>\n\`\`\`\n`), step);
  }
});

test('a recipe declares its step by one Stage line between its heading and its first fence', () => {
  const recipes = shipped();
  assert.strictEqual(byName(recipes, 'Chain').stage, 'additional-review');
  assert.strictEqual(byName(recipes, 'Shell steps').stage, 'execute');
  assert.deepStrictEqual(runs(recipes, 'Shell steps').lines, ['source .env_fixture', 'echo done']);
  assert.strictEqual(stageOf('### Recipe\n\nProse first.\nStage:   finish  \n\n```\necho <path>\n```\n'), 'finish');
  assert.strictEqual(stageOf('### Recipe\nStage:derive tasks\n```\necho <path>\n```\n'), 'derive');
});

test('a recipe with no stage line before its first fence is undeclared', () => {
  const recipes = shipped();
  const undeclared = byName(recipes, 'Complete task (Claude Code)');
  assert.strictEqual(undeclared.stage, undefined);
  assert.ok(!('stage' in undeclared));
  assert.strictEqual(byName(recipes, 'Two fences').stage, undefined, 'a stage line after the first fence is not read');
  const inFence = parseOwnRecipes('### Recipe\n```\nStage: finish\necho <path>\n```\n', OWN)[0];
  assert.strictEqual(inFence.stage, undefined);
  assert.deepStrictEqual(firstVariant(inFence).lines, ['Stage: finish', 'echo <path>']);
  assert.strictEqual(stageOf('### Recipe\n  Stage: finish\n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(stageOf('Stage: finish\n### Recipe\n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(stageOf('### Recipe\n```\necho <path>\n```\n## Next\nStage: finish\n'), undefined);
  assert.strictEqual(stageOf('### Recipe\n#### Variant\nStage: finish\n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(stageOf('### Recipe\nStage: finish\n#### Variant\n```\necho <path>\n```\n'), 'finish');
});

test('a stage line naming a step the reader does not know, or more than one stage line, counts as undeclared', () => {
  assert.strictEqual(byName(shipped(), 'Complete task (Antigravity)').stage, undefined);
  assert.strictEqual(byName(own(), 'My second own recipe').stage, undefined);
  for (const name of ['define', 'Execute Tasks', 'execute', 'execute  tasks', 'deploy', '']) {
    assert.strictEqual(stageOf(`### Recipe\nStage: ${name}\n\`\`\`\necho <path>\n\`\`\`\n`), undefined, name);
  }
  assert.strictEqual(stageOf('### Recipe\nStage: finish\nStage: finish\n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(stageOf('### Recipe\nStage: finish\nStage: derive tasks\n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(declaredStage(['execute tasks']), 'execute');
  assert.strictEqual(declaredStage([]), undefined);
  assert.strictEqual(declaredStage(['constructor']), undefined);
});

test('an own recipe declares its stage the same way, and one joining a shipped recipe keeps the shipped declaration', () => {
  assert.strictEqual(byName(own(), 'My first own recipe').stage, 'execute');
  assert.strictEqual(byName(own(), 'Chain').stage, undefined);
  assert.strictEqual(byName(own(), 'Variants').stage, 'finish');
  const merged = mergeRecipes(shipped(), own());
  assert.strictEqual(byName(merged, 'Chain').stage, 'additional-review');
  assert.strictEqual(byName(merged, 'Variants').stage, 'execute');
  assert.strictEqual(byName(merged, 'Shell steps').stage, 'execute');
  assert.strictEqual(byName(merged, 'My first own recipe').stage, 'execute');
  assert.strictEqual(byName(readRecipes(SHIPPED, OWN), 'My first own recipe').stage, 'execute');
});

/** Every `###` block of a Markdown text that stands under its recipe section, with its stage lines' count. */
function stageLineCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  let section: string | undefined;
  let name: string | undefined;
  let inFence = false;
  let fenceRead = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('```')) {
      inFence = !inFence;
      fenceRead = fenceRead || !inFence;
    } else if (inFence) {
      continue;
    } else if (line.startsWith('### ')) {
      name = section === 'Recipes' ? line.slice(4).trim() : undefined;
      fenceRead = false;
      if (name !== undefined) {
        counts.set(name, 0);
      }
    } else if (line.startsWith('## ')) {
      section = line.slice(3).trim();
      name = undefined;
    } else if (name !== undefined && /^\s*Stage\s*:/i.test(line)) {
      assert.ok(!fenceRead, `${name} holds a stage line after its fence`);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return counts;
}

test('every shipped chain declares exactly one step, and no shipped recipe declares follow up tasks', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const buttons: readonly string[] = Object.values(BUTTON_RECIPES);
  const chains = recipes.filter((recipe) => !buttons.includes(recipe.name));
  assert.deepStrictEqual(
    chains.map((recipe) => [recipe.group, recipe.name, recipe.stage]),
    [
      ['shipped', 'Review requirements', 'first-review'],
      ['shipped', 'Approve picks and review again', 'additional-review'],
      ['shipped', 'Derive tasks', 'derive'],
      ['shipped', 'Derive and complete tasks', 'derive'],
      ['shipped', 'Complete tasks', 'execute'],
      ['shipped', 'Finish mission', 'finish'],
    ],
  );
  const counts = stageLineCounts(fs.readFileSync(SHIPPED_RECIPES, 'utf8'));
  assert.deepStrictEqual([...counts.keys()], recipes.map((recipe) => recipe.name));
  for (const recipe of recipes) {
    const declares = chains.includes(recipe);
    assert.strictEqual(counts.get(recipe.name), declares ? 1 : 0, recipe.name);
    if (!declares) {
      assert.strictEqual(recipe.stage, undefined, recipe.name);
    }
  }
  assert.ok(!recipes.some((recipe) => recipe.stage === 'follow-up'));
  assert.ok(!recipes.some((recipe) => /extra requirement surface stretch/i.test(recipe.name)));
});

/** The description the one recipe of an own-file text carries, or undefined when it has none. */
function descriptionOf(text: string): string | undefined {
  const recipes = parseOwnRecipes(text, OWN);
  assert.strictEqual(recipes.length, 1);
  return recipes[0].description;
}

test('a recipe carries the one line its Description: line gives, read beside the stage line before its first fence or ####', () => {
  assert.strictEqual(descriptionOf('### Recipe\nStage: finish\nDescription: Close the mission.\n```\necho <path>\n```\n'), 'Close the mission.');
  assert.strictEqual(descriptionOf('### Recipe\nDescription:   Spaces trimmed.  \nStage: finish\n```\necho <path>\n```\n'), 'Spaces trimmed.');
  assert.strictEqual(descriptionOf('### Recipe\n\nProse first.\nDescription:No space.\n\n```\necho <path>\n```\n'), 'No space.');
  assert.strictEqual(descriptionOf('### Recipe\nDescription: Above the variants.\n#### One\n```\necho <path>\n```\n'), 'Above the variants.');
  const both = parseOwnRecipes('### Recipe\nStage: derive tasks\nDescription: Derive it.\n```\necho <path>\n```\n', OWN)[0];
  assert.strictEqual(both.stage, 'derive', 'the description line leaves the stage line read');
  assert.deepStrictEqual(firstVariant(both).lines, ['echo <path>'], 'the description line is no line of the recipe');
});

test('a recipe with no description line, more than one, one of no text, or one inside or after a fence or under a #### has no description', () => {
  const none = parseOwnRecipes('### Recipe\n```\necho <path>\n```\n', OWN)[0];
  assert.strictEqual(none.description, undefined);
  assert.ok(!('description' in none));
  assert.strictEqual(descriptionOf('### Recipe\nDescription: One.\nDescription: Two.\n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(descriptionOf('### Recipe\nDescription:   \n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(descriptionOf('### Recipe\n  Description: Indented.\n```\necho <path>\n```\n'), undefined);
  assert.strictEqual(descriptionOf('### Recipe\n```\necho <path>\nDescription: In the fence.\n```\n'), undefined);
  assert.strictEqual(descriptionOf('### Recipe\n```\necho <path>\n```\nDescription: After the fence.\n'), undefined);
  assert.strictEqual(descriptionOf('### Recipe\n#### Variant\nDescription: Under a variant.\n```\necho <path>\n```\n'), undefined);
  const inFence = parseOwnRecipes('### Recipe\n```\nDescription: In the fence.\n```\n', OWN)[0];
  assert.deepStrictEqual(firstVariant(inFence).lines, ['Description: In the fence.'], 'a description line inside the fence is an ordinary line');
});

test('the shipped file is read the same way, and an own recipe joining a shipped one keeps the shipped description', () => {
  const shippedText = '## Recipes\n### Chain\nStage: finish\nDescription: The shipped one.\n```\necho <path>\n```\n### Bare\n```\necho <path>\n```\n';
  const ownText =
    '### Chain\nDescription: Not read.\n```\necho own <path>\n```\n### Bare\nDescription: Not read either.\n```\necho own <path>\n```\n### Mine\nDescription: My own.\n```\necho <path>\n```\n';
  const shippedList = parseShippedRecipes(shippedText, SHIPPED);
  assert.strictEqual(byName(shippedList, 'Chain').description, 'The shipped one.');
  const merged = mergeRecipes(shippedList, parseOwnRecipes(ownText, OWN));
  assert.strictEqual(byName(merged, 'Chain').description, 'The shipped one.');
  assert.strictEqual(byName(merged, 'Bare').description, undefined, "the shipped recipe's declaration stands, its lack of one included");
  assert.strictEqual(byName(merged, 'Mine').description, 'My own.');
  const file = '/home/someone/.gurita/variants.json';
  const store = parseVariantStore(JSON.stringify({ variants: [{ recipe: 'Chain', name: 'Stored', lines: ['echo stored <path>'] }] }), file);
  assert.strictEqual(byName(overlayVariantStore(merged, store, file), 'Chain').description, 'The shipped one.', 'the variant store keeps it');
  assert.deepStrictEqual(
    pageRecipes(merged, ['path']).map((entry) => [entry.name, entry.description]),
    [
      ['Chain', 'The shipped one.'],
      ['Bare', undefined],
      ['Mine', 'My own.'],
    ],
    'a mission page is posted each recipe with its description',
  );
  const bare = pageRecipes(merged, ['path']).find((entry) => entry.name === 'Bare');
  assert.ok(bare !== undefined && !('description' in bare), 'a recipe with none is posted with none');
});

test('every shipped chain carries one description line, and no other shipped recipe carries one', () => {
  const text = fs.readFileSync(SHIPPED_RECIPES, 'utf8');
  const recipes = parseShippedRecipes(text, SHIPPED_RECIPES);
  const buttons: readonly string[] = Object.values(BUTTON_RECIPES);
  const chains = recipes.filter((recipe) => !buttons.includes(recipe.name));
  assert.strictEqual(chains.length, 6);
  for (const recipe of recipes) {
    if (chains.includes(recipe)) {
      assert.ok(recipe.description !== undefined && recipe.description.trim() !== '', `${recipe.name} carries a description`);
      assert.ok(!recipe.description.includes('\n'), `${recipe.name}'s description is one line`);
    } else {
      assert.strictEqual(recipe.description, undefined, recipe.name);
    }
  }
  const page = pageRecipes(stageRecipes(recipes, undefined), ['path']);
  assert.deepStrictEqual(
    page.map((entry) => entry.name),
    chains.map((recipe) => recipe.name),
  );
  assert.ok(page.every((entry) => entry.description === byName(recipes, entry.name).description), 'each chain reaches the page with its description');
});

test('the shipped Complete tasks keeps its name, its execute tasks stage, and its description and holds no line, its one variant per-task assignment being the task run', () => {
  const text = fs.readFileSync(SHIPPED_RECIPES, 'utf8');
  const recipes = parseShippedRecipes(text, SHIPPED_RECIPES);
  const execute = recipes.filter((recipe) => recipe.stage === 'execute');
  assert.deepStrictEqual(execute.map((recipe) => recipe.name), [TASK_RUN_RECIPE], 'one recipe runs the execute tasks step, named Complete tasks');
  const recipe = byName(recipes, 'Complete tasks');
  assert.strictEqual(recipe.group, 'shipped');
  assert.strictEqual(
    recipe.description,
    'Complete every remaining task one by one, each in a session of its own under its assignment, committing each with its verified bar.',
    'its description slot beside the button stays, saying what the task run does',
  );
  assert.deepStrictEqual(
    recipe.variants.map((variant) => [variant.name, variant.lines, variantOrigin(variant)]),
    [[TASK_RUN_VARIANT, [], 'shipped']],
    'Normal difficulty and Critical tasks are gone, so the recipe has no variant of its own to pick: its one variant, per-task assignment, holds no line',
  );
  assert.strictEqual(TASK_RUN_VARIANT, 'per-task assignment');
  assert.ok(isTaskRun(recipe, recipe.variants[0]), 'that variant is the task run');
  const block = text.slice(text.indexOf('### Complete tasks\n'), text.indexOf('\n### ', text.indexOf('### Complete tasks\n') + 1));
  assert.ok(!block.includes('```') && block.split('####').length === 2, `the recipe holds its one #### sub-heading and no fenced block: ${block}`);
  assert.ok(!block.includes('complete-all-tasks'), 'and no complete-all-tasks line');
  for (const retired of ['Complete tasks of normal difficulty', 'Complete tasks (critical tasks)']) {
    assert.ok(!recipes.some((each) => each.name.startsWith(retired)), retired);
  }
  assert.ok(
    !recipes.some((each) => each.name !== 'Derive and complete tasks' && each.variants.some((variant) => variant.name === 'Normal difficulty' || variant.name === 'Critical tasks')),
    'no other shipped recipe holds the retired variants',
  );
});

test('the task run is the shipped Complete tasks variant of no line, or the stored copy a rename makes stand in for it, never a project, own, or other stored variant joining it nor a variant of another recipe', () => {
  const shippedText = `## Recipes\n\n### ${TASK_RUN_RECIPE}\nStage: execute tasks\nDescription: Run them.\n\n#### ${TASK_RUN_VARIANT}\n\n### Finish mission\nStage: finish\n\n### Lined\n\`\`\`\necho <path>\n\`\`\`\n`;
  const shippedList = parseShippedRecipes(shippedText, SHIPPED);
  assert.ok(isTaskRun(byName(shippedList, TASK_RUN_RECIPE), byName(shippedList, TASK_RUN_RECIPE).variants[0]));
  assert.ok(!isTaskRun(byName(shippedList, 'Finish mission'), byName(shippedList, 'Finish mission').variants[0]), "another recipe's variant of no line is none");
  const withLines = parseShippedRecipes(`## Recipes\n\n### ${TASK_RUN_RECIPE}\n#### ${TASK_RUN_VARIANT}\n\`\`\`\necho <path>\n\`\`\`\n`, SHIPPED);
  assert.ok(!isTaskRun(withLines[0], withLines[0].variants[0]), 'a shipped variant holding a line is none');
  const project = parseProjectRecipes(`### ${TASK_RUN_RECIPE}\n#### Project chain\n\`\`\`\necho project <path>\n\`\`\`\n#### Project empty\n`, '/p/gurita_recipes.md');
  const ownList = parseOwnRecipes(`### ${TASK_RUN_RECIPE}\n#### Mine\n\`\`\`\necho mine <path>\n\`\`\`\n#### Own empty\n`, OWN);
  const merged = mergeRecipes(shippedList, ownList, project);
  const joined = byName(merged, TASK_RUN_RECIPE);
  assert.deepStrictEqual(
    joined.variants.map((variant) => [variant.name, variantOrigin(variant), isTaskRun(joined, variant)]),
    [
      [TASK_RUN_VARIANT, 'shipped', true],
      ['Project chain', 'project', false],
      ['Project empty', 'project', false],
      ['Mine', 'own', false],
      ['Own empty', 'own', false],
    ],
    'a project or own variant joining the recipe by its heading is no task run, one of no line included',
  );
  const file = '/home/someone/.gurita/variants.json';
  const store = parseVariantStore(JSON.stringify({ variants: [{ recipe: TASK_RUN_RECIPE, name: 'Stored', lines: [], from: { name: TASK_RUN_VARIANT, origin: 'shipped' } }] }), file);
  const overlaid = byName(overlayVariantStore(merged, store, file), TASK_RUN_RECIPE);
  assert.ok(!isTaskRun(overlaid, overlaid.variants[overlaid.variants.length - 1]), 'nor is a stored duplicate of it');
  const renamedStore = parseVariantStore(
    JSON.stringify({
      variants: [
        { recipe: TASK_RUN_RECIPE, name: 'Task run', lines: [], copies: { name: TASK_RUN_VARIANT, origin: 'shipped' } },
        { recipe: TASK_RUN_RECIPE, name: 'Old copy', lines: ['echo old <path>'], copies: { name: 'Normal difficulty', origin: 'shipped' } },
      ],
    }),
    file,
  );
  const renamed = byName(overlayVariantStore(shippedList, renamedStore, file), TASK_RUN_RECIPE);
  assert.deepStrictEqual(
    renamed.variants.map((variant) => [variant.name, variantOrigin(variant), isTaskRun(renamed, variant)]),
    [
      ['Task run', 'stored', true],
      ['Old copy', 'stored', false],
    ],
    'the copy a rename makes stand in for the shipped variant is the task run, and a stored copy of a retired variant, holding its lines, is not',
  );
  assert.deepStrictEqual(
    pageRecipes(stageRecipes([renamed], 'execute'), ['path']).map((entry) => [entry.kind, entry.variants.map((choice) => choice.name)]),
    [['taskRun', ['Task run', 'Old copy']]],
    'a page draws the renamed task run under its new name',
  );
  const outdated = parseVariantStore(
    JSON.stringify({
      variants: [{ recipe: TASK_RUN_RECIPE, name: 'Task run', lines: [], copies: { name: 'default', origin: 'shipped' } }],
      hidden: [{ recipe: TASK_RUN_RECIPE, name: 'default', origin: 'shipped' }],
      defaults: [{ recipe: TASK_RUN_RECIPE, name: 'default', origin: 'shipped' }],
    }),
    file,
  );
  const unmatched = byName(overlayVariantStore(shippedList, outdated, file), TASK_RUN_RECIPE);
  assert.deepStrictEqual(
    unmatched.variants.map((variant) => [variant.name, variantOrigin(variant), isTaskRun(unmatched, variant)]),
    [
      [TASK_RUN_VARIANT, 'shipped', true],
      ['Task run', 'stored', false],
    ],
    'a copy of the default the variant was once shipped as stands in for nothing and is no task run, and a record hiding that default hides nothing',
  );
  assert.deepStrictEqual(
    pageRecipes(stageRecipes([unmatched], 'execute'), ['path'], new Map([[TASK_RUN_RECIPE, 'default']])).map((entry) => [entry.kind, entry.variants.map((choice) => choice.name), entry.selected]),
    [['taskRun', [TASK_RUN_VARIANT], 0]],
    'the page draws the task run alone, a selection remembered as default falling back to it',
  );
  const alone = parseOwnRecipes(`### ${TASK_RUN_RECIPE}\nStage: execute tasks\n`, OWN);
  assert.ok(!isTaskRun(alone[0], alone[0].variants[0]), 'nor an own recipe of the name the shipped file does not hold');
});

test('a mission page draws the task run as an entry of its own kind, its dropdown offering per-task assignment and the variants joining it, each joined one drawn and run as a chain', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const description = byName(recipes, 'Complete tasks').description;
  assert.deepStrictEqual(
    pageRecipes(stageRecipes(recipes, 'execute'), ['path']),
    [{ kind: 'taskRun', name: 'Complete tasks', group: 'shipped', description, variants: [{ name: 'per-task assignment', own: false, isDefault: true }], selected: 0 }],
    'a page filling execute tasks lists Complete tasks alone, as the task run, holding no line, on its one variant, per-task assignment',
  );
  const project = parseProjectRecipes('### Complete tasks\n#### Project chain\n```\necho project <path>\n```\n', '/p/gurita_recipes.md');
  const ownList = parseOwnRecipes('### Complete tasks\nStage: finish\n#### Mine\n```\nclaude "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high; # interactive\n```\n', OWN);
  const merged = mergeRecipes(recipes, ownList, project);
  const page = (remembered?: string) =>
    pageRecipes(stageRecipes(merged, 'execute'), ['path'], new Map(remembered === undefined ? [] : [['Complete tasks', remembered]]));
  const choices = [
    { name: 'per-task assignment', own: false, isDefault: true },
    { name: 'Project chain', own: false, project: true },
    { name: 'Mine', own: true },
  ];
  assert.deepStrictEqual(
    page(),
    [{ kind: 'taskRun', name: 'Complete tasks', group: 'shipped', description, variants: choices, selected: 0 }],
    'the joined recipe keeps the shipped stage and description and stands on the task run by default',
  );
  assert.deepStrictEqual(
    page('Mine'),
    [
      {
        kind: 'runnable',
        name: 'Complete tasks',
        group: 'shipped',
        description,
        lines: ['claude "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high; # interactive'],
        conversation: true,
        variants: choices,
        selected: 2,
      },
    ],
    'an own variant joining it by its heading is drawn as any variant, its lines run as a chain and not as a task run',
  );
  assert.strictEqual(page('Project chain')[0].kind, 'runnable', "and so is the project's");
  assert.deepStrictEqual(
    pageRecipes(stageRecipes(recipes, 'execute'), ['path'], new Map([['Complete tasks', 'Normal difficulty']]))[0].variants,
    [{ name: 'per-task assignment', own: false, isDefault: true }],
    'a selection remembered under a retired variant name stands on the task run',
  );
});

test('Derive and complete tasks declares derive tasks and holds one variant, answer, derive, assign, complete, its two headless Derive tasks lines and no interactive line, which ends in the task run', () => {
  const text = fs.readFileSync(SHIPPED_RECIPES, 'utf8');
  const recipes = parseShippedRecipes(text, SHIPPED_RECIPES);
  const recipe = byName(recipes, PREPARE_AND_EXECUTE_RECIPE);
  assert.strictEqual(recipe.group, 'shipped');
  assert.strictEqual(recipe.stage, 'derive');
  assert.strictEqual(
    recipe.description,
    "Record every standing recommendation as its question's answer, derive the task list, auto-assign the tasks where the project has an assignment guideline, then complete every task one by one.",
  );
  const prepare = byName(recipes, 'Derive tasks').variants[0].lines;
  assert.strictEqual(prepare.length, 2);
  assert.deepStrictEqual(
    recipe.variants.map((variant) => [variant.name, variant.lines, variantOrigin(variant)]),
    [['answer, derive, assign, complete', prepare, 'shipped']],
    'the two variants became one, named by its steps, holding the answer sweep and derive-tasks as Derive tasks does',
  );
  assert.ok(recipe.variants[0].lines.every((line) => isHeadless(line)), 'both lines are headless');
  assert.ok(!recipe.variants[0].lines.some((line) => line.includes('# interactive') || line.includes('complete-all-tasks')), 'its interactive complete-all-tasks line is gone');
  const block = text.slice(text.indexOf(`### ${PREPARE_AND_EXECUTE_RECIPE}\n`), text.indexOf('\n### ', text.indexOf(`### ${PREPARE_AND_EXECUTE_RECIPE}\n`) + 1));
  assert.ok(block.split('####').length === 2, `the recipe holds one #### sub-heading: ${block}`);
  assert.ok(!recipes.some((each) => each.variants.some((variant) => variant.name === 'Normal difficulty' || variant.name === 'Critical tasks')), 'no shipped recipe holds the retired variants');
  assert.ok(endsInTaskRun(recipe, recipe.variants[0]), 'its one variant ends in the task run');
  assert.ok(!isTaskRun(recipe, recipe.variants[0]), 'and is no task run itself, running its lines first');
  assert.ok(
    recipes.every((each) => each.name === PREPARE_AND_EXECUTE_RECIPE || each.variants.every((variant) => !endsInTaskRun(each, variant))),
    'no other shipped recipe ends in the task run, Derive tasks with the same two lines included',
  );
  assert.deepStrictEqual(
    pageRecipes(stageRecipes(recipes, 'derive'), ['path']).map((entry) => [entry.kind, entry.name, entry.kind === 'runnable' ? entry.endsInTaskRun : undefined]),
    [
      ['runnable', 'Approve picks and review again', undefined],
      ['runnable', 'Derive tasks', undefined],
      ['runnable', PREPARE_AND_EXECUTE_RECIPE, true],
    ],
    'a page filling derive tasks is posted Derive and complete tasks as a runnable entry marked as ending in the task run, and nothing else so marked',
  );
  const entry = pageRecipes(stageRecipes(recipes, 'derive'), ['path'])[2];
  assert.deepStrictEqual(entry, {
    kind: 'runnable',
    name: PREPARE_AND_EXECUTE_RECIPE,
    group: 'shipped',
    description: recipe.description,
    lines: prepare,
    endsInTaskRun: true,
    variants: [{ name: 'answer, derive, assign, complete', own: false, isDefault: true }],
    selected: 0,
  });
  assert.deepStrictEqual(
    pageRecipes(stageRecipes(recipes, 'derive'), ['path'], new Map([[PREPARE_AND_EXECUTE_RECIPE, 'Critical tasks']]))[2].variants,
    [{ name: 'answer, derive, assign, complete', own: false, isDefault: true }],
    'a selection remembered under a retired variant name stands on the shipped variant',
  );
});

test('only the shipped Derive and complete tasks variant ends in the task run, never a project, own, or stored variant of it, a rename\'s copy included, nor a recipe of the person\'s own holding its lines', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const lines = byName(recipes, PREPARE_AND_EXECUTE_RECIPE).variants[0].lines;
  const fence = `\`\`\`\n${lines.join('\n')}\n\`\`\`\n`;
  const project = parseProjectRecipes(`### ${PREPARE_AND_EXECUTE_RECIPE}\n#### Project chain\n${fence}`, '/p/gurita_recipes.md');
  const ownList = parseOwnRecipes(`### ${PREPARE_AND_EXECUTE_RECIPE}\n#### Mine\n${fence}\n### My prepare and execute\nStage: derive tasks\n${fence}`, OWN);
  const merged = mergeRecipes(recipes, ownList, project);
  const joined = byName(merged, PREPARE_AND_EXECUTE_RECIPE);
  assert.deepStrictEqual(
    joined.variants.map((variant) => [variant.name, variantOrigin(variant), endsInTaskRun(joined, variant)]),
    [
      ['answer, derive, assign, complete', 'shipped', true],
      ['Project chain', 'project', false],
      ['Mine', 'own', false],
    ],
    "a project or own variant joining the recipe by its heading, its very lines included, gets no Auto-assign step and no task run",
  );
  const mine = byName(merged, 'My prepare and execute');
  assert.strictEqual(mine.group, 'own');
  assert.ok(!endsInTaskRun(mine, mine.variants[0]), "a recipe of the person's own holding the same lines is a chain alone");
  const file = '/home/someone/.gurita/variants.json';
  const store = parseVariantStore(
    JSON.stringify({
      variants: [
        { recipe: PREPARE_AND_EXECUTE_RECIPE, name: 'Renamed', lines, copies: { name: 'answer, derive, assign, complete', origin: 'shipped' } },
        { recipe: PREPARE_AND_EXECUTE_RECIPE, name: 'custom 1', lines, from: { name: 'answer, derive, assign, complete', origin: 'shipped' } },
        { recipe: PREPARE_AND_EXECUTE_RECIPE, name: 'Old copy', lines: [...lines, 'claude "/gurita:complete-all-tasks --mission <path>"; # interactive'], copies: { name: 'Normal difficulty', origin: 'shipped' } },
      ],
    }),
    file,
  );
  const overlaid = byName(overlayVariantStore(merged, store, file), PREPARE_AND_EXECUTE_RECIPE);
  assert.deepStrictEqual(
    overlaid.variants.map((variant) => [variant.name, variantOrigin(variant), endsInTaskRun(overlaid, variant)]),
    [
      ['Renamed', 'stored', false],
      ['Project chain', 'project', false],
      ['Mine', 'own', false],
      ['custom 1', 'stored', false],
      ['Old copy', 'stored', false],
    ],
    'every stored variant of it, a rename\'s copy, a custom N, and a copy of a retired variant alike, runs its lines as a chain alone',
  );
  const picked = (pick: unknown): Recipe => {
    const change = { recipe: PREPARE_AND_EXECUTE_RECIPE, name: 'answer, derive, assign, complete', origin: 'shipped', lines: [{ skill: 'derive-tasks', ...(pick as object) }] };
    return byName(overlayVariantStore(merged, parseVariantStore(JSON.stringify({ changes: [change] }), file), file), PREPARE_AND_EXECUTE_RECIPE);
  };
  const cheaper = picked({ model: 'sonnet', on: 'claude' });
  assert.match(cheaper.variants[0].lines[1], /--model "?sonnet"?/);
  assert.ok(endsInTaskRun(cheaper, cheaper.variants[0]), 'the shipped variant with a model picked on a line still ends in the task run');
  const sent = picked({ harness: 'claude-desktop', form: 'interactive' });
  assert.match(sent.variants[0].lines[1], /^claude-desktop /);
  assert.ok(!endsInTaskRun(sent, sent.variants[0]), 'with its last line sent to Claude Desktop, whose end nothing tells, it does not');
  const page = (remembered: string) =>
    pageRecipes(stageRecipes(merged, 'derive'), ['path'], new Map([[PREPARE_AND_EXECUTE_RECIPE, remembered]])).find((entry) => entry.name === PREPARE_AND_EXECUTE_RECIPE);
  for (const name of ['Project chain', 'Mine']) {
    const drawn = page(name);
    assert.ok(drawn?.kind === 'runnable' && !('endsInTaskRun' in drawn), `${name} is posted as a runnable entry with no mark`);
  }
  const shippedEntry = page('answer, derive, assign, complete');
  assert.ok(shippedEntry?.kind === 'runnable' && shippedEntry.endsInTaskRun === true, 'the shipped variant is posted marked');
  const lookalike = parseShippedRecipes(`## Recipes\n\n### Derive tasks\n${fence}`, SHIPPED);
  assert.ok(!endsInTaskRun(lookalike[0], lookalike[0].variants[0]), "a shipped recipe of another name is none, whatever it holds");
  const empty = parseShippedRecipes(`## Recipes\n\n### ${PREPARE_AND_EXECUTE_RECIPE}\nStage: derive tasks\n`, SHIPPED);
  assert.ok(!endsInTaskRun(empty[0], empty[0].variants[0]), 'nor a shipped variant of no line');
});

test('Every shipped chain holds one variant named by the steps it goes through with no model or effort, Finish mission and every button recipe hold one variant, the mixed-agent chain shipped nowhere, and no shipped variant holds a line run on Antigravity or Codex', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const variants = (name: string) =>
    byName(recipes, name).variants.map((variant) => [variant.name, variant.lines.map((line) => line.split(' ')[0])]);
  assert.deepStrictEqual(variants('Review requirements'), [['starting state, review, alternatives, picks', ['claude', 'claude', 'claude', 'claude']]]);
  assert.deepStrictEqual(variants('Approve picks and review again'), [['answer, review, alternatives, picks', ['claude', 'claude', 'claude', 'claude']]]);
  assert.deepStrictEqual(byName(recipes, 'Approve picks and review again').variants[0].lines, [
    'claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;',
    'claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;',
    'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;',
    'claude -p "/gurita:recommend-all-open-questions --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;',
  ]);
  assert.ok(!recipes.some((recipe) => recipe.name === 'Requirements iteration'), 'the old name is shipped no more');
  assert.ok(
    !recipes.some((recipe) => recipe.name.startsWith('Mixed-agent') || recipe.variants.some((variant) => variant.name.startsWith('Mixed-agent'))),
    'the mixed-agent chain is shipped as no recipe and no variant',
  );
  assert.deepStrictEqual(variants('Derive tasks'), [['answer, derive', ['claude', 'claude']]]);
  assert.deepStrictEqual(variants('Derive and complete tasks'), [['answer, derive, assign, complete', ['claude', 'claude']]]);
  assert.deepStrictEqual(variants('Complete tasks'), [['per-task assignment', []]]);
  assert.deepStrictEqual(variants('Finish mission'), [['opus high', ['claude']]]);
  for (const recipe of recipes) {
    for (const variant of recipe.variants) {
      assert.ok(!variant.lines.some((line) => line.startsWith('agy ')), `${recipe.name} / ${variant.name} ships no Antigravity line`);
      assert.ok(!variant.lines.some((line) => line.startsWith('codex ')), `${recipe.name} / ${variant.name} ships no Codex line`);
      assert.ok(!/Claude Code|Antigravity|Codex/.test(variant.name), `${recipe.name} / ${variant.name} names no harness`);
      assert.ok(variant.name !== ONE_BLOCK_VARIANT, `${recipe.name} names its variant`);
      assert.ok(variant.lines.length === 1 || !/fable|opus|sonnet|high|medium/.test(variant.name), `${recipe.name} / ${variant.name} names no model or effort`);
    }
  }
  const named = recipes.filter((recipe) => /\((Claude Code|Antigravity|Codex)\)$/.test(recipe.name)).map((recipe) => recipe.name);
  assert.deepStrictEqual(named, [], 'no shipped heading names its harness');
  for (const name of Object.values(BUTTON_RECIPES)) {
    assert.strictEqual(byName(recipes, name).variants.length, 1, name);
  }
});

/** Each one-line variant of `recipes`, as `recipe: name`, whose name is not its line's model, then its effort. */
function misnamedOneLiners(recipes: Recipe[]): string[] {
  return recipes.flatMap((recipe) =>
    recipe.variants
      .filter((variant) => {
        const values = variant.lines.length === 1 ? readLine(variant.lines[0]) : undefined;
        return variant.lines.length === 1 && variant.name !== `${values?.model} ${values?.effort}`;
      })
      .map((variant) => `${recipe.name}: ${variant.name}`),
  );
}

test("every one-line shipped variant is named by its line's model, then its effort, a line changed without its heading caught", () => {
  const text = fs.readFileSync(SHIPPED_RECIPES, 'utf8');
  const recipes = parseShippedRecipes(text, SHIPPED_RECIPES);
  assert.deepStrictEqual(misnamedOneLiners(recipes), [], "a one-line variant's #### heading is its line's model, then its effort");
  assert.deepStrictEqual(
    recipes.flatMap((recipe) => recipe.variants.filter((variant) => variant.lines.length === 1).map((variant) => [recipe.name, variant.name])),
    [
      ['Finish mission', 'opus high'],
      ['discuss-open-question', 'fable xhigh'],
      ['discuss-new-mission-idea', 'fable xhigh'],
      ['review-mission-idea', 'fable xhigh'],
      ['discuss-mission-idea-open-question-with-input', 'fable high'],
      ['discuss-in-mission-idea-context', 'fable high'],
      ['discuss-in-mission-idea-context-on-decision', 'fable high'],
      ['discuss-new-task', 'fable high'],
      ['discuss-in-mission-context', 'fable high'],
      ['answer-open-question', 'fable high'],
      ['answer-open-question-with-alternative', 'fable high'],
      ['promote-mission-idea-to-delivery', 'sonnet medium'],
      ['init-mission-base-workflow', 'sonnet medium'],
    ],
  );
  const changed = (from: string, to: string): string[] => {
    assert.ok(text.includes(from), from);
    return misnamedOneLiners(parseShippedRecipes(text.replace(from, to), SHIPPED_RECIPES));
  };
  const finish = 'claude -p "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions';
  assert.deepStrictEqual(changed(`${finish} --model "opus" --effort high;`, `${finish} --model "opus" --effort xhigh;`), ['Finish mission: opus high']);
  assert.deepStrictEqual(changed(`${finish} --model "opus"`, `${finish} --model "sonnet"`), ['Finish mission: opus high']);
  assert.deepStrictEqual(changed(`#### opus high\n\`\`\`\n${finish}`, `\`\`\`\n${finish}`), ['Finish mission: default'], 'nor may the heading be left out');
});

test('a stored copy of a shipped variant the file no longer holds stays listed as a stored variant of its recipe', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const file = '/home/someone/.gurita/variants.json';
  const lines = ['agy -p "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort medium;'];
  const store = parseVariantStore(
    JSON.stringify({
      variants: [{ recipe: 'Finish mission', name: 'Antigravity', lines, copies: { name: 'Antigravity', origin: 'shipped' } }],
      hidden: [{ recipe: 'Complete tasks', name: 'Antigravity', origin: 'shipped' }],
    }),
    file,
  );
  const overlaid = overlayVariantStore(recipes, store, file);
  assert.deepStrictEqual(
    byName(overlaid, 'Finish mission').variants.map((variant) => [variant.name, variant.own, variant.stored === true, variant.lines]),
    [
      ['opus high', false, false, byName(recipes, 'Finish mission').variants[0].lines],
      ['Antigravity', true, true, lines],
    ],
  );
  assert.deepStrictEqual(
    byName(overlaid, 'Complete tasks').variants.map((variant) => variant.name),
    ['per-task assignment'],
    'a hiding record of a removed variant hides nothing that stands',
  );
});

test('stored variants under the old name Requirements iteration form no recipe, and nothing under it reaches the renamed recipe', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const RENAMED = 'Approve picks and review again';
  const OLD = 'Requirements iteration';
  const MIXED = 'Mixed-agent (Gemini reviews, Claude annotates)';
  const file = '/home/someone/.gurita/variants.json';
  const copied = ['claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;'];
  const mixed = ['agy -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "gemini-4-argon" --effort medium;'];
  const mine = ['claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;'];
  const store = parseVariantStore(
    JSON.stringify({
      variants: [
        { recipe: OLD, name: 'default', lines: copied, copies: { name: 'default', origin: 'shipped' } },
        { recipe: OLD, name: MIXED, lines: mixed, copies: { name: MIXED, origin: 'shipped' } },
        { recipe: OLD, name: 'Mine', lines: mine },
      ],
      hidden: [{ recipe: OLD, name: 'default', origin: 'shipped' }],
      defaults: [{ recipe: OLD, name: MIXED, origin: 'shipped' }],
    }),
    file,
  );
  const overlaid = overlayVariantStore(recipes, store, file);
  const renamed = byName(overlaid, RENAMED);
  assert.deepStrictEqual(
    renamed.variants.map((variant) => [variant.name, variant.own, variant.stored === true, variant.lines]),
    [['answer, review, alternatives, picks', false, false, byName(recipes, RENAMED).variants[0].lines]],
    'the renamed recipe shows its one shipped variant, no record under the old name hiding or replacing it',
  );
  assert.strictEqual(renamed.picked, undefined, 'a picked default under the old name is no pick of the renamed recipe');
  assert.strictEqual(defaultVariant(renamed).name, 'answer, review, alternatives, picks', 'the renamed recipe opens on its first variant');
  assert.deepStrictEqual(
    overlaid.map((recipe) => recipe.name),
    recipes.map((recipe) => recipe.name),
    'the old name forms no recipe, so no page lists it',
  );
});

test('state stored under the removed answer-open-question-with-recommendation joins an own file recipe of that name, which the Settings window lists and no mission page draws, and forms none without it', () => {
  const REMOVED = 'answer-open-question-with-recommendation';
  const shippedRecipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  assert.ok(!shippedRecipes.some((recipe) => recipe.name === REMOVED), 'the shipped file holds no recipe of the removed name');
  assert.ok(!(Object.values(BUTTON_RECIPES) as string[]).includes(REMOVED), 'no fixed-name button runs it');
  const ownLine = 'claude -p "/gurita:answer-open-question-with-recommendation --mission <path> <Short Title>" --model "opus" --effort high;';
  const ownFile = parseOwnRecipes(`### ${REMOVED}\n\`\`\`\n${ownLine}\n\`\`\`\n`, OWN);
  const base = mergeRecipes(shippedRecipes, ownFile);
  const file = '/home/someone/.gurita/variants.json';
  const copied = ['claude -p "/gurita:answer-open-question-with-recommendation --mission <path> <Short Title>" --dangerously-skip-permissions --model "fable" --effort high;'];
  const mine = ['agy -p "/gurita:answer-open-question-with-recommendation --mission <path> <Short Title>" --model "gemini-4-argon" --effort medium;'];
  const store = parseVariantStore(
    JSON.stringify({
      variants: [
        { recipe: REMOVED, name: 'Fable copy', lines: copied, copies: { name: 'default', origin: 'shipped' } },
        { recipe: REMOVED, name: 'Mine', lines: mine },
      ],
      defaults: [{ recipe: REMOVED, name: 'Mine', origin: 'stored' }],
    }),
    file,
  );
  const overlaid = overlayVariantStore(base, store, file);
  const orphan = byName(overlaid, REMOVED);
  assert.strictEqual(orphan.group, 'own');
  assert.strictEqual(orphan.stage, undefined);
  assert.deepStrictEqual(
    orphan.variants.map((variant) => [variant.name, variant.own, variant.stored === true, variant.lines]),
    [
      ['default', true, false, [ownLine]],
      ['Fable copy', true, true, copied],
      ['Mine', true, true, mine],
    ],
    'the own file block and every variant stored under the name stand in one own recipe',
  );
  for (const step of [undefined, ...WORKFLOW_STEPS]) {
    const listed = pageRecipes(step === undefined ? overlaid : stageRecipes(overlaid, step), ['path']).map((entry) => entry.name);
    assert.ok(!listed.includes(REMOVED), `no mission page draws it${step === undefined ? '' : ` on a page filling ${step}`}`);
  }
  const settings = settingsRecipes(base, store, file, Object.values(BUTTON_RECIPES));
  const entry = settings.find((each) => each.name === REMOVED);
  assert.ok(entry !== undefined, 'the Settings window lists it');
  assert.strictEqual(entry.fixed, false, 'as an ordinary recipe, with no fixed-name note');
  assert.strictEqual(entry.group, 'own');
  assert.deepStrictEqual(
    entry.variants.map((variant) => variant.name),
    ['default', 'Fable copy', 'Mine'],
  );
  assert.ok(
    settings.filter((each) => each.fixed).every((each) => each.name !== REMOVED),
    'it stands among no fixed-name button recipes',
  );
  assert.ok(!overlayVariantStore(shippedRecipes, store, file).some((recipe) => recipe.name === REMOVED), 'with no own block of the name, the stored variants form no recipe');
  assert.ok(!settingsRecipes(shippedRecipes, store, file, Object.values(BUTTON_RECIPES)).some((recipe) => recipe.name === REMOVED), 'and the Settings window lists none');
});

test('what was stored under the removed discuss-mission-idea-open-question is read without listing it and left as it stood, and joins a recipe of that name of the project or the user, which no page draws', () => {
  const REMOVED = 'discuss-mission-idea-open-question';
  const KEPT = 'discuss-mission-idea-open-question-with-input';
  const buttons: readonly string[] = Object.values(BUTTON_RECIPES);
  assert.ok(!buttons.includes(REMOVED) && buttons.includes(KEPT), "Give input's recipe alone is run by a button");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-removed-'));
  try {
    const file = path.join(dir, 'variants.json');
    const lines = (effort: string) => [`claude "/gurita:${REMOVED} --idea <idea path> <Short Title>" --dangerously-skip-permissions --model "fable" --effort ${effort}; # interactive`];
    fs.writeFileSync(
      file,
      JSON.stringify({
        variants: [
          { recipe: REMOVED, name: 'Talk', lines: lines('high'), copies: { name: 'fable xhigh', origin: 'shipped' } },
          { recipe: REMOVED, name: 'custom 1', lines: lines('medium'), from: { name: 'fable xhigh', origin: 'shipped' } },
        ],
        hidden: [{ recipe: REMOVED, name: 'fable xhigh', origin: 'shipped' }],
        defaults: [{ recipe: REMOVED, name: 'custom 1', origin: 'stored' }],
      }),
    );
    const before = fs.readFileSync(file, 'utf8');
    const store = parseVariantStore(before, file);
    const listed = (base: Recipe[]) => settingsRecipes(base, store, file, buttons);

    const alone = readRecipes(SHIPPED_RECIPES, undefined, file);
    assert.deepStrictEqual(alone, readRecipes(SHIPPED_RECIPES), 'the list reads as without a store');
    assert.ok(!alone.some((recipe) => recipe.name === REMOVED) && alone.some((recipe) => recipe.name === KEPT));
    const settings = listed(readRecipes(SHIPPED_RECIPES)).map((recipe) => recipe.name);
    assert.ok(!settings.includes(REMOVED) && settings.includes(KEPT), 'Variants lists no entry of the removed name');

    const held = path.join(dir, 'held.md');
    fs.writeFileSync(held, `### ${REMOVED}\n\`\`\`\n${lines('xhigh')[0]}\n\`\`\`\n`);
    for (const [group, own, project] of [['own', held, undefined], ['project', undefined, held]] as const) {
      const recipes = readRecipes(SHIPPED_RECIPES, own, file, project);
      const joined = byName(recipes, REMOVED);
      assert.strictEqual(joined.group, group);
      assert.deepStrictEqual(joined.variants.map((variant) => variant.name), ['default', 'Talk', 'custom 1'], group);
      assert.strictEqual(defaultVariant(joined).name, 'custom 1', 'the picked default stands again');
      assert.ok(!pageRecipes(recipes, ['path']).some((entry) => entry.name === REMOVED), 'no page draws it');
      const entry = listed(readRecipes(SHIPPED_RECIPES, own, undefined, project)).find((recipe) => recipe.name === REMOVED);
      assert.strictEqual(entry?.fixed, false, 'Variants lists it as an ordinary recipe');
    }
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'the store is left as it stood');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('no shipped recipe completes one task: none holds a complete-task line or <Task Title>, the task run composing each task\'s line itself', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  for (const recipe of recipes) {
    for (const variant of recipe.variants) {
      assert.ok(!variant.lines.some((line) => line.includes('gurita:complete-task ')), `${recipe.name} / ${variant.name} holds no complete-task line`);
      assert.ok(!variant.knownPlaceholders.includes('Task Title'), `${recipe.name} / ${variant.name} holds no <Task Title>`);
    }
  }
});

/**
 * An own-file list of one undeclared recipe, then one recipe declaring each step a stage line can
 * name, in the diagram's order, each named by the stage it declares, then one whose stage line
 * names a step the reader does not know.
 */
function staged(): Recipe[] {
  const declared = [...STAGE_NAMES.keys()].map((name) => `### ${name}\nStage: ${name}\n\`\`\`\necho ${name} <path>\n\`\`\`\n`);
  const text = ['### Undeclared\n```\necho <path>\n```\n', ...declared, '### Unknown stage\nStage: deploy\n```\necho <path>\n```\n'].join('\n');
  return parseOwnRecipes(text, OWN);
}

/**
 * The names of the recipes of `staged` a page whose diagram fills `step` lists, `questionsOpen`
 * whether a question of its mission is open and `firstRunMade` whether a starting-state commit stands for it.
 */
function listedAt(step: WorkflowStep | undefined, questionsOpen = false, firstRunMade = false): string[] {
  return stageRecipes(staged(), step, questionsOpen, firstRunMade).map((recipe) => recipe.name);
}

test('a page whose diagram fills a step lists the recipes declaring it and every undeclared recipe', () => {
  assert.deepStrictEqual(
    staged().map((recipe) => [recipe.name, recipe.stage]),
    [
      ['Undeclared', undefined],
      ['first review round', 'first-review'],
      ['additional review round', 'additional-review'],
      ['derive tasks', 'derive'],
      ['execute tasks', 'execute'],
      ['follow up tasks', 'follow-up'],
      ['finish', 'finish'],
      ['Unknown stage', undefined],
    ],
  );
  assert.deepStrictEqual(listedAt('first-review'), ['Undeclared', 'first review round', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('additional-review'), ['Undeclared', 'additional review round', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('execute'), ['Undeclared', 'execute tasks', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('follow-up'), ['Undeclared', 'follow up tasks', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('define'), ['Undeclared', 'Unknown stage']);
});

test("derive tasks lists the additional review round's recipes beside its own, and finish follow up tasks'", () => {
  assert.deepStrictEqual([...PAIRED_STAGES], [
    ['derive', 'additional-review'],
    ['finish', 'follow-up'],
  ]);
  assert.deepStrictEqual(listedAt('derive'), ['Undeclared', 'additional review round', 'derive tasks', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('finish'), ['Undeclared', 'follow up tasks', 'finish', 'Unknown stage']);
  assert.ok(!listedAt('additional-review').includes('derive tasks'), 'the pair lists the optional step beside the filled one only');
  assert.ok(!listedAt('follow-up').includes('finish'), 'the pair lists the optional step beside the filled one only');
});

test("first review round lists the additional review round's recipes beside its own while a question is open, and its own alone while none is", () => {
  assert.deepStrictEqual([...OPEN_QUESTION_PAIRED_STAGES], [['first-review', 'additional-review']]);
  assert.deepStrictEqual(listedAt('first-review'), ['Undeclared', 'first review round', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('first-review', true), ['Undeclared', 'first review round', 'additional review round', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('additional-review', true), listedAt('additional-review'), 'an open question pairs nothing with the additional review round');
  assert.deepStrictEqual(listedAt('derive', true), listedAt('derive'), 'nor changes the pair of derive tasks');
  assert.deepStrictEqual(listedAt('finish', true), listedAt('finish'));
  assert.deepStrictEqual(listedAt(undefined, true), listedAt(undefined));
});

test("once the first run is made, first review round lists the additional review round's recipes in place of its own, whether or not a question is open", () => {
  assert.deepStrictEqual(listedAt('first-review', false, true), ['Undeclared', 'additional review round', 'Unknown stage']);
  assert.deepStrictEqual(listedAt('first-review', true, true), ['Undeclared', 'additional review round', 'Unknown stage']);
  for (const step of [...WORKFLOW_STEPS.filter((each) => each !== 'first-review'), undefined]) {
    for (const questionsOpen of [false, true]) {
      assert.deepStrictEqual(listedAt(step, questionsOpen, true), listedAt(step, questionsOpen), `a made first run changes nothing at ${String(step)}`);
    }
  }
});

test('an undeclared recipe is listed whatever the step, and a page with no step chosen lists every recipe in order', () => {
  for (const step of [...WORKFLOW_STEPS, undefined]) {
    assert.ok(listedAt(step).includes('Undeclared'), String(step));
    assert.ok(listedAt(step).includes('Unknown stage'), String(step));
  }
  const recipes = staged();
  const every = stageRecipes(recipes, undefined);
  assert.deepStrictEqual(every, recipes);
  assert.notStrictEqual(every, recipes, 'a fresh list');
  assert.deepStrictEqual(stageRecipes([], 'execute'), []);
});

test('the stage filter holds the shipped recipes, the own group, and the unfillable-placeholder rule within it', () => {
  const merged = mergeRecipes(shipped(), own());
  const at = (step: WorkflowStep | undefined) =>
    pageRecipes(stageRecipes(merged, step), ['path']).map((entry) => [entry.kind, entry.group, entry.name]);
  const every = [
    ['runnable', 'shipped', 'Chain'],
    ['runnable', 'shipped', 'Shell steps'],
    ['unknown', 'shipped', 'Fenced heading'],
    ['runnable', 'shipped', 'Variants'],
    ['runnable', 'shipped', 'Two fences'],
    ['runnable', 'shipped', 'Block before variants'],
    ['unknown', 'own', 'My second own recipe'],
    ['runnable', 'own', 'My variant recipe'],
  ];
  const without = (...names: string[]) => every.filter(([, , name]) => !names.includes(name));
  assert.deepStrictEqual(at(undefined), every);
  assert.deepStrictEqual(at('execute'), without('Chain', 'My variant recipe'), 'Chain keeps its shipped stage beside its own variant');
  assert.deepStrictEqual(at('finish'), without('Chain', 'Shell steps', 'Variants'), 'Variants keeps its shipped stage, not the own one');
  const declared = (step: WorkflowStep | undefined) =>
    pageRecipes(stageRecipes(shipped(), step), ['path']).map((entry) => entry.name);
  assert.deepStrictEqual(declared('derive'), ['Chain', 'Fenced heading', 'Two fences', 'Block before variants']);
  assert.deepStrictEqual(declared('execute'), ['Shell steps', 'Fenced heading', 'Variants', 'Two fences', 'Block before variants']);
  assert.deepStrictEqual(declared('first-review'), ['Fenced heading', 'Two fences', 'Block before variants']);
});

test('each step lists exactly the shipped chains that fit it, and no step chosen lists every chain', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const at = (step: WorkflowStep | undefined) =>
    pageRecipes(stageRecipes(recipes, step), ['path']).map((entry) => [entry.group, entry.name]);
  const review = [['shipped', 'Approve picks and review again']];
  assert.deepStrictEqual(at('first-review'), [['shipped', 'Review requirements']], 'a fresh mission with no open question lists Review requirements alone');
  assert.deepStrictEqual(
    pageRecipes(stageRecipes(recipes, 'first-review', true), ['path']).map((entry) => [entry.group, entry.name]),
    [['shipped', 'Review requirements'], ...review],
    'a first review round with a question open lists Approve picks and review again beside Review requirements',
  );
  for (const questionsOpen of [false, true]) {
    assert.deepStrictEqual(
      pageRecipes(stageRecipes(recipes, 'first-review', questionsOpen, true), ['path']).map((entry) => [entry.group, entry.name]),
      review,
      'once a starting-state commit stands, first review round lists Approve picks and review again in place of Review requirements',
    );
  }
  assert.deepStrictEqual(at('additional-review'), review, 'the additional review round lists Approve picks and review again alone');
  assert.deepStrictEqual(at('derive'), [
    ['shipped', 'Approve picks and review again'],
    ['shipped', 'Derive tasks'],
    ['shipped', 'Derive and complete tasks'],
  ]);
  assert.deepStrictEqual(at('execute'), [['shipped', 'Complete tasks']]);
  assert.deepStrictEqual(at('finish'), [['shipped', 'Finish mission']]);
  assert.deepStrictEqual(at(undefined), pageRecipes(recipes, ['path']).map((entry) => [entry.group, entry.name]));
  assert.strictEqual(at(undefined).length, 6);
});

test('a page lists the recipes it can fill, in the merged order, each by its default variant with its lines and the variants its dropdown offers, and names each unknown placeholder and its file', () => {
  const listed = pageRecipes(mergeRecipes(shipped(), own()), ['path']);
  assert.deepStrictEqual(
    listed.map((entry) => [entry.kind, entry.group, entry.name]),
    [
      ['runnable', 'shipped', 'Chain'],
      ['runnable', 'shipped', 'Shell steps'],
      ['unknown', 'shipped', 'Fenced heading'],
      ['runnable', 'shipped', 'Variants'],
      ['runnable', 'shipped', 'Two fences'],
      ['runnable', 'shipped', 'Block before variants'],
      ['unknown', 'own', 'My second own recipe'],
      ['runnable', 'own', 'My variant recipe'],
    ],
  );
  assert.deepStrictEqual(listed[0], {
    kind: 'runnable',
    name: 'Chain',
    group: 'shipped',
    lines: [
      'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable";',
      'claude "/gurita:recommend-all-open-questions --mission <path>" --model "fable"; # interactive',
    ],
    conversation: true,
    variants: [
      { name: 'default', own: false, isDefault: true },
      { name: 'default', own: true },
    ],
    selected: 0,
  }, 'an entry holding an interactive line, one of several, is marked a conversation');
  assert.deepStrictEqual(listed[3], {
    kind: 'runnable',
    name: 'Variants',
    group: 'shipped',
    lines: ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;'],
    variants: [
      { name: 'On Claude Code', own: false, isDefault: true },
      { name: 'On Antigravity', own: false },
      { name: 'On Claude Code', own: true },
      { name: 'Own variant', own: true },
    ],
    selected: 0,
  });
  assert.deepStrictEqual(listed[7], {
    kind: 'runnable',
    name: 'My variant recipe',
    group: 'own',
    lines: ['echo first <path>'],
    variants: [{ name: 'First', own: true, isDefault: true }],
    selected: 0,
  });
  assert.deepStrictEqual(listed[1], {
    kind: 'runnable',
    name: 'Shell steps',
    group: 'shipped',
    lines: ['source .env_fixture', 'echo done'],
    variants: [{ name: 'default', own: false, isDefault: true }],
    selected: 0,
  });
  const fenced = listed[2];
  assert.ok(fenced.kind === 'unknown');
  assert.deepStrictEqual(fenced.placeholders, ['mystery thing']);
  assert.strictEqual(fenced.file, SHIPPED);
  const second = listed[6];
  assert.ok(second.kind === 'unknown');
  assert.deepStrictEqual(second.placeholders, ['unknown one']);
  assert.strictEqual(second.file, OWN);
});

test('a recipe holding a placeholder the page cannot fill is left off, and listed once the page can fill it', () => {
  const names = (fillable: string[]) => pageRecipes(shipped(), fillable).map((entry) => entry.name);
  assert.ok(!names(['path']).includes('answer-open-question'));
  assert.ok(!names(['path']).includes('Complete task (Claude Code)'));
  assert.ok(names(['path', 'Task Title']).includes('Complete task (Claude Code)'));
});

test("no recipe a button outside the chains runs by its fixed name is listed, whatever placeholders the page fills", () => {
  const names = (recipes: Recipe[], fillable: string[]) => pageRecipes(recipes, fillable).map((entry) => entry.name);
  assert.ok(!names(shipped(), ['path', 'Short Title', 'answer text']).includes('answer-open-question'));
  const own = parseOwnRecipes('### answer-open-question\n```\necho <path>\n```\n', OWN);
  const merged = mergeRecipes(shipped(), own);
  assert.deepStrictEqual(byName(merged, 'answer-open-question').variants.length, 2, 'the own block joins the button recipe');
  assert.ok(!names(merged, ['path']).includes('answer-open-question'), 'a variant the page could fill draws no dropdown for a button recipe');
  assert.deepStrictEqual(names(own, ['path']), []);
});

test("a page entry's dropdown offers the variants the page can draw and stands on the remembered one, else the default, else the first drawn", () => {
  const merged = mergeRecipes(shipped(), own());
  const entry = (remembered: [string, string][], recipes: Recipe[] = merged) => {
    const found = pageRecipes(recipes, ['path'], new Map(remembered)).find((each) => each.name === 'Variants');
    assert.ok(found !== undefined && found.kind === 'runnable');
    return { variant: found.variants[found.selected], lines: found.lines };
  };
  const antigravity = { name: 'On Antigravity', own: false, isDefault: true };
  assert.deepStrictEqual(entry([]).variant, { name: 'On Claude Code', own: false, isDefault: true }, 'nothing remembered and no pick: the first variant');
  assert.deepStrictEqual(entry([['Variants', 'Own variant']]), {
    variant: { name: 'Own variant', own: true },
    lines: ["codex exec '$gurita:complete-all-tasks --mission <path>';"],
  });
  assert.deepStrictEqual(entry([['Chain', 'Own variant']]).variant.name, 'On Claude Code', "another recipe's selection is not read");
  const picked = merged.map((recipe) => (recipe.name === 'Variants' ? { ...recipe, picked: { name: 'On Antigravity', origin: 'shipped' as const } } : recipe));
  assert.deepStrictEqual(entry([], picked).variant, antigravity, 'nothing remembered: the picked default');
  assert.deepStrictEqual(entry([['Variants', 'Own variant']], picked).variant.name, 'Own variant', 'a remembered selection wins over the default');
  assert.deepStrictEqual(entry([['Variants', 'Gone']], picked).variant, antigravity, 'a remembered variant the recipe lacks: the default');
  assert.deepStrictEqual(entry([['Variants', 'Empty variant']], picked).variant, antigravity, 'a remembered variant the page cannot draw: the default');
  const unfillable = merged.map((recipe) =>
    recipe.name === 'My variant recipe' ? { ...recipe, picked: { name: 'Second', origin: 'own' as const } } : recipe,
  );
  const mine = pageRecipes(unfillable, ['path']).find((each) => each.name === 'My variant recipe');
  assert.ok(mine !== undefined);
  assert.deepStrictEqual(mine.variants, [{ name: 'First', own: true }], 'a variant the page cannot fill is left out of the dropdown');
  assert.deepStrictEqual(mine.variants[mine.selected].name, 'First', 'a default the page cannot draw gives way to the first drawn');
});

test('the own recipe file defaults to ~/.gurita/recipes.md and honours the setting, expanding a leading ~', () => {
  assert.strictEqual(ownRecipesFile(undefined, '/home/someone'), '/home/someone/.gurita/recipes.md');
  assert.strictEqual(ownRecipesFile('  ', '/home/someone'), '/home/someone/.gurita/recipes.md');
  assert.strictEqual(ownRecipesFile('~/notes/recipes.md', '/home/someone/'), '/home/someone/notes/recipes.md');
  assert.strictEqual(ownRecipesFile('/srv/recipes.md', '/home/someone'), '/srv/recipes.md');
  assert.strictEqual(ownRecipesFile('$HOME/recipes.md', '/home/someone'), '$HOME/recipes.md');
});

test('the button recipes carry the twelve fixed names, each the bare name of its skill, or that name with a suffix saying what input it carries', () => {
  assert.deepStrictEqual(Object.values(BUTTON_RECIPES), [
    'discuss-open-question',
    'answer-open-question',
    'answer-open-question-with-alternative',
    'discuss-new-mission-idea',
    'promote-mission-idea-to-delivery',
    'discuss-new-task',
    'discuss-in-mission-context',
    'init-mission-base-workflow',
    'review-mission-idea',
    'discuss-mission-idea-open-question-with-input',
    'discuss-in-mission-idea-context',
    'discuss-in-mission-idea-context-on-decision',
  ]);
});

test('a discuss-new-task recipe holds the issue description as a known placeholder and runs from the new-task button only', () => {
  const recipes = parseShippedRecipes(
    '## Recipes\n\n### discuss-new-task\n```\nclaude "/gurita:discuss-new-task --mission <path> <issue description>" --model "fable"; # interactive\n```\n',
    SHIPPED,
  );
  const recipe = runs(recipes, BUTTON_RECIPES.discussTask);
  assert.deepStrictEqual(recipe.knownPlaceholders, ['path', 'issue description']);
  assert.deepStrictEqual(recipe.unknownPlaceholders, []);
  assert.deepStrictEqual(pageRecipes(recipes, ['path']), []);
  const found = buttonRecipe(recipes, BUTTON_RECIPES.discussTask, ['path', 'issue description']);
  assert.ok(found.state === 'found');
  const short = buttonRecipe(recipes, BUTTON_RECIPES.discussTask, ['path']);
  assert.ok(short.state === 'refused');
  assert.match(short.cause, /has no value for: <issue description>\./);
});

test('the shipped recipe file carries every button recipe as one Claude Code block, discuss-new-task its one interactive line', () => {
  const file = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const recipes = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file);
  for (const name of Object.values(BUTTON_RECIPES)) {
    assert.strictEqual(byName(recipes, name).group, 'shipped');
    assert.strictEqual(byName(recipes, name).variants.length, 1, name);
    assert.ok(runs(recipes, name).lines.every((line) => line.startsWith('claude ')), name);
  }
  const recipe = runs(recipes, BUTTON_RECIPES.discussTask);
  assert.deepStrictEqual(recipe.lines, [
    'claude "/gurita:discuss-new-task --mission <path> <issue description>" --dangerously-skip-permissions --model "fable" --effort high; # interactive',
  ]);
  assert.strictEqual(isHeadless(recipe.lines[0]), false);
  const found = buttonRecipe(recipes, BUTTON_RECIPES.discussTask, ['path', 'issue description']);
  assert.ok(found.state === 'found');
  assert.ok(!pageRecipes(recipes, ['path']).some((entry) => entry.name === BUTTON_RECIPES.discussTask));
});

test('a discuss-in-mission-context recipe holds the question as a known placeholder and runs from its fixed-name button only', () => {
  const recipes = parseShippedRecipes(
    '## Recipes\n\n### discuss-in-mission-context\n```\nclaude "/gurita:discuss-in-mission-context --mission <path> <question>" --model "fable"; # interactive\n```\n',
    SHIPPED,
  );
  const recipe = runs(recipes, BUTTON_RECIPES.askMission);
  assert.deepStrictEqual(recipe.knownPlaceholders, ['path', 'question']);
  assert.deepStrictEqual(recipe.unknownPlaceholders, []);
  assert.deepStrictEqual(pageRecipes(recipes, ['path']), [], 'kept out of the recipe list by its name');
  assert.deepStrictEqual(pageRecipes(recipes, ['path', 'question']), [], 'even where the page could fill the question');
  const found = buttonRecipe(recipes, BUTTON_RECIPES.askMission, ['path', 'question']);
  assert.ok(found.state === 'found');
  const short = buttonRecipe(recipes, BUTTON_RECIPES.askMission, ['path']);
  assert.ok(short.state === 'refused');
  assert.match(short.cause, /has no value for: <question>\./);
});

test('the shipped discuss-in-mission-context recipe is one interactive Claude Code line, kept out of the recipe list at every step', () => {
  const file = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const recipes = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file);
  const recipe = runs(recipes, BUTTON_RECIPES.askMission);
  assert.deepStrictEqual(recipe.lines, [
    'claude "/gurita:discuss-in-mission-context --mission <path> <question>" --dangerously-skip-permissions --model "fable" --effort high; # interactive',
  ]);
  assert.strictEqual(isHeadless(recipe.lines[0]), false);
  assert.strictEqual(byName(recipes, BUTTON_RECIPES.askMission).stage, undefined, 'it declares no step');
  const found = buttonRecipe(recipes, BUTTON_RECIPES.askMission, ['path', 'question']);
  assert.ok(found.state === 'found');
  assert.ok(!pageRecipes(recipes, ['path']).some((entry) => entry.name === BUTTON_RECIPES.askMission));
});

test('the shipped init-mission-base-workflow recipe is one headless line taking no value, kept out of the recipe list at every step', () => {
  const file = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const recipes = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file);
  const recipe = runs(recipes, BUTTON_RECIPES.bootstrap);
  assert.deepStrictEqual(recipe.lines, [
    'claude -p "/gurita:init-mission-base-workflow" --dangerously-skip-permissions --model "sonnet" --effort medium;',
  ]);
  assert.strictEqual(isHeadless(recipe.lines[0]), true);
  assert.deepStrictEqual(recipe.knownPlaceholders, []);
  assert.deepStrictEqual(recipe.unknownPlaceholders, []);
  assert.strictEqual(byName(recipes, BUTTON_RECIPES.bootstrap).stage, undefined, 'it declares no step');
  const found = buttonRecipe(recipes, BUTTON_RECIPES.bootstrap, []);
  assert.ok(found.state === 'found', 'the bootstrap offer row, holding no value, can run it');
  assert.ok(!pageRecipes(recipes, ['path']).some((entry) => entry.name === BUTTON_RECIPES.bootstrap));
});

test('the shipped discuss-open-question recipe carries the optional note directly after the Short Title', () => {
  const file = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const recipes = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file);
  const recipe = runs(recipes, BUTTON_RECIPES.discussQuestion);
  assert.deepStrictEqual(recipe.lines, [
    'claude "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive',
  ]);
  assert.deepStrictEqual(recipe.knownPlaceholders, ['path', 'Short Title', 'note']);
  assert.deepStrictEqual(recipe.unknownPlaceholders, []);
  assert.ok(buttonRecipe(recipes, BUTTON_RECIPES.discussQuestion, ['path', 'Short Title', 'note']).state === 'found');
  assert.ok(!pageRecipes(recipes, ['path']).some((entry) => entry.name === BUTTON_RECIPES.discussQuestion));
});

test('each of the four idea recipes ships as one line its action can run on the values it holds, kept out of the recipe list at every step', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const flags = (effort: string) => `--dangerously-skip-permissions --model "fable" --effort ${effort};`;
  const expected: Record<IdeaButton, { name: string; line: string; headless: boolean }> = {
    reviewIdea: {
      name: 'review-mission-idea',
      line: `claude -p "/gurita:review-mission-idea --idea <idea path>" ${flags('xhigh')}`,
      headless: true,
    },
    inputIdeaQuestion: {
      name: 'discuss-mission-idea-open-question-with-input',
      line: `claude -p "/gurita:discuss-mission-idea-open-question --idea <idea path> <Short Title>. <idea input>" ${flags('high')}`,
      headless: true,
    },
    askIdea: {
      name: 'discuss-in-mission-idea-context',
      line: `claude "/gurita:discuss-in-mission-idea-context --idea <idea path> <idea question>" ${flags('high')} # interactive`,
      headless: false,
    },
    inputIdeaDecision: {
      name: 'discuss-in-mission-idea-context-on-decision',
      line: `claude "/gurita:discuss-in-mission-idea-context --idea <idea path> On the decision <Decision Identifier>: <idea input>" ${flags('high')} # interactive`,
      headless: false,
    },
  };
  const fillable = new Set(['path']);
  for (const [button, { name, line, headless }] of Object.entries(expected) as [IdeaButton, (typeof expected)[IdeaButton]][]) {
    assert.strictEqual(BUTTON_RECIPES[button], name);
    const { selected, typed } = IDEA_BUTTONS[button];
    const holds = ['idea path', ...selected, ...typed];
    const found = buttonRecipe(recipes, name, holds);
    assert.ok(found.state === 'found', `${name} runs on the values its action holds`);
    assert.deepStrictEqual(found.variants.map((variant) => variant.lines), [[line]], name);
    assert.strictEqual(isHeadless(line), headless, name);
    assert.deepStrictEqual(found.variant.knownPlaceholders, holds, `${name} uses every value its action holds`);
    assert.deepStrictEqual(found.variant.unknownPlaceholders, []);
    assert.strictEqual(found.recipe.stage, undefined, 'it declares no step');
    for (const value of typed) {
      assert.ok(PROMPTS[value] !== undefined && PANEL_VALUES[value] !== undefined, `<${value}> is asked for in the input panel`);
    }
    holds.forEach((placeholder) => fillable.add(placeholder));
  }
  const names: string[] = Object.values(expected).map((each) => each.name);
  for (const step of [undefined, ...WORKFLOW_STEPS]) {
    assert.ok(!pageRecipes(stageRecipes(recipes, step), [...fillable]).some((entry) => names.includes(entry.name)), `none is listed on a page filling ${step}`);
  }
});

test('no shipped recipe chains a review pass behind another idea step: every line on an idea stands alone in its recipe', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const ideaLines = recipes.flatMap((recipe) => recipe.variants).filter((variant) => variant.lines.some((line) => line.includes('mission-idea')));
  assert.strictEqual(ideaLines.length, 6, 'the opening, the promotion, and the four on an existing idea');
  assert.ok(ideaLines.every((variant) => variant.lines.length === 1));
});

test('a button finds its recipe by fixed name and runs its first variant, an own recipe of the same name adding variants after it', () => {
  const found = buttonRecipe(shipped(), 'answer-open-question', ['path', 'Short Title', 'answer text']);
  assert.ok(found.state === 'found');
  assert.strictEqual(found.variant.file, SHIPPED);
  assert.deepStrictEqual(found.variant.lines, [
    'claude -p "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>";',
  ]);
  const replacement = parseOwnRecipes(
    '### answer-open-question\n```\nclaude -p "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>" --model "opus";\n```\n',
    OWN,
  );
  const replaced = buttonRecipe(mergeRecipes(shipped(), replacement), 'answer-open-question', [
    'path',
    'Short Title',
    'answer text',
  ]);
  assert.ok(replaced.state === 'found');
  assert.strictEqual(replaced.variant.file, SHIPPED, 'the shipped variant stays first');
  assert.strictEqual(replaced.recipe.group, 'shipped');
  assert.deepStrictEqual(replaced.recipe.variants.map((variant) => [variant.name, variant.own]), [
    ['default', false],
    ['default', true],
  ]);
  const ownOnly = buttonRecipe(mergeRecipes(shipped(), parseOwnRecipes('### discuss-new-mission-idea\n#### Mine\n```\necho <idea description>\n```\n', OWN)), 'discuss-new-mission-idea', ['idea description']);
  assert.ok(ownOnly.state === 'found');
  assert.strictEqual(ownOnly.recipe.group, 'own');
  assert.deepStrictEqual([ownOnly.variant.name, ownOnly.variant.own, ownOnly.variant.lines], ['Mine', true, ['echo <idea description>']]);
});

test('a button refuses a recipe it cannot run, naming the recipe and the cause', () => {
  const recipes = mergeRecipes(shipped(), own());
  assert.deepStrictEqual(buttonRecipe(recipes, 'discuss-new-mission-idea', ['idea description']), {
    state: 'refused',
    cause: 'No action is named discuss-new-mission-idea.',
  });
  const short = buttonRecipe(recipes, 'answer-open-question', ['path', 'Short Title']);
  assert.ok(short.state === 'refused');
  assert.match(short.cause, /answer-open-question in .*shipped\.md holds a placeholder this button has no value for: <answer text>\./);
  const unknown = buttonRecipe(recipes, 'Fenced heading', ['path']);
  assert.ok(unknown.state === 'refused');
  assert.match(unknown.cause, /<mystery thing>/);
});

/** The names of the entries `markPrimary` marks primary out of the page list a page filling `step` shows from `recipes`. */
function primaries(recipes: Recipe[], step: WorkflowStep | undefined, questionsOpen = false, firstRunMade = false): string[] {
  const listed = stageRecipes(recipes, step, questionsOpen, firstRunMade);
  return markPrimary(pageRecipes(listed, ['path']), listed, step)
    .filter((entry) => entry.primary === true)
    .map((entry) => entry.name);
}

test("the one primary button at each filled step is the first listed shipped recipe declaring it, and none where no listed recipe declares the step or the diagram fills no block", () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const expected: [WorkflowStep | undefined, string[]][] = [
    ['define', []],
    ['first-review', ['Review requirements']],
    ['additional-review', ['Approve picks and review again']],
    ['derive', ['Derive tasks']],
    ['execute', ['Complete tasks']],
    ['follow-up', []],
    ['finish', ['Finish mission']],
    [undefined, []],
  ];
  assert.deepStrictEqual(
    expected.map(([step]) => step),
    [...WORKFLOW_STEPS, undefined],
    'every step is pinned, and the diagram filling none',
  );
  for (const [step, primary] of expected) {
    assert.deepStrictEqual(primaries(recipes, step), primary, `the page filling ${step ?? 'no block'}`);
  }
  assert.deepStrictEqual(primaries(recipes, 'first-review', true), ['Review requirements'], 'an open question leaves Approve picks and review again beside it secondary');
  assert.deepStrictEqual(primaries(recipes, 'first-review', false, true), [], 'a first run made lists no recipe declaring first review round, so none is primary');
  const derive = stageRecipes(recipes, 'derive');
  const page = markPrimary(pageRecipes(derive, ['path']), derive, 'derive');
  assert.deepStrictEqual(
    page.map((entry) => [entry.name, entry.primary === true]),
    [
      ['Approve picks and review again', false],
      ['Derive tasks', true],
      ['Derive and complete tasks', false],
    ],
    'at derive tasks the second recipe declaring it and the optional step beside it stay secondary',
  );
});

test('the primary button is looked for in the page\'s group order, the shipped recipes, then the project\'s, then your own, skipping an entry that draws no button', () => {
  const shippedText = '## Recipes\n\n### Shipped later\nStage: finish\n```\necho shipped <path>\n```\n';
  const ownText = '### Mine\nStage: follow up tasks\n```\necho mine <path>\n```\n\n### Unknown here\nStage: execute tasks\n```\necho <nowhere>\n```\n';
  const projectText = '### Ours\nStage: follow up tasks\n```\necho ours <path>\n```\n\n### Ours too\nStage: follow up tasks\n```\necho ours too <path>\n```\n';
  const own = parseOwnRecipes(ownText, OWN);
  const project = parseProjectRecipes(projectText, PROJECT);
  const recipes = [...parseShippedRecipes(shippedText, SHIPPED), ...own, ...project];
  const entries = pageRecipes(recipes, ['path']);
  assert.deepStrictEqual(entries.map((entry) => entry.name), ['Shipped later', 'Mine', 'Unknown here', 'Ours', 'Ours too'], 'your own recipe is listed before the project\'s here');
  const marked = (step: WorkflowStep) => markPrimary(entries, recipes, step).filter((entry) => entry.primary === true).map((entry) => entry.name);
  assert.deepStrictEqual(marked('follow-up'), ['Ours'], "the project's recipe wins over your own, the page drawing it first");
  assert.deepStrictEqual(marked('finish'), ['Shipped later']);
  assert.deepStrictEqual(marked('execute'), [], 'an entry drawing no button is never primary');
  assert.deepStrictEqual(entries.filter((entry) => entry.primary === true), [], 'the list it was given is left unmarked');
});

test("a chain line is started for Remote Control only where it is interactive and its command is claude, as the runner decides, every shipped interactive line among them", () => {
  assert.strictEqual(isRemoteControlLine('claude "/gurita:discuss-open-question --mission <path> <Short Title>" --model "fable"; # interactive'), true);
  assert.strictEqual(isRemoteControlLine('  claude --resume x; # interactive'), true, 'leading blanks are passed over');
  assert.strictEqual(isRemoteControlLine('claude -p "/gurita:derive-tasks --mission <path>";'), false, 'a headless line is not');
  assert.strictEqual(isRemoteControlLine('agy -i "/gurita:discuss-open-question"; # interactive'), false, 'another harness is not');
  assert.strictEqual(isRemoteControlLine('codex "/gurita:discuss-open-question"; # interactive'), false);
  assert.strictEqual(isRemoteControlLine('claude-desktop "/gurita:discuss-open-question"; # interactive'), false, 'Claude Desktop is not claude');
  assert.strictEqual(isRemoteControlLine('echo claude; # interactive'), false, 'claude must be the command');
  const shippedRecipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const interactive = shippedRecipes.flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines)).filter((line) => /#\s*interactive\s*$/.test(line));
  assert.ok(interactive.length > 0);
  assert.ok(interactive.every((line) => isRemoteControlLine(line)), 'every shipped interactive line is a claude line');
});
