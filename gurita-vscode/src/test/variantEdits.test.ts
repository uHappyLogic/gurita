import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  Recipe,
  defaultVariant,
  isHeadless,
  isTaskRun,
  mergeRecipes,
  overlayVariantStore,
  parseOwnRecipes,
  parseProjectRecipes,
  parseShippedRecipes,
  readRecipes,
  variantOrigin,
} from '../recipes';
import {
  VariantEditError,
  VariantTarget,
  deleteVariant,
  duplicateVariant,
  lineEditor,
  linePlace,
  lineMatch,
  lineRow,
  pickDefault,
  renameVariant,
  replaceLineHarness,
  replaceLineValue,
  resetVariant,
  resetVariantLines,
  resettableVariants,
  settingsRecipes,
  variantTarget,
} from '../variantEdits';
import { emptyVariantStore, parseVariantStore, readVariantStore } from '../variantStore';

const FIXTURES = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'recipes');
const SHIPPED = path.join(FIXTURES, 'shipped.md');
const OWN = path.join(FIXTURES, 'own.md');
const STORE = path.join(FIXTURES, 'store.json');
const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');

/** The recipe list the two Markdown files yield, before any store is laid over it. */
function base(): Recipe[] {
  return mergeRecipes(parseShippedRecipes(fs.readFileSync(SHIPPED, 'utf8'), SHIPPED), parseOwnRecipes(fs.readFileSync(OWN, 'utf8'), OWN));
}

/** A store path under a fresh temporary home, its `.gurita` directory not yet made. */
function withStore(body: (file: string) => void, text?: string): void {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-variant-edits-'));
  const file = path.join(home, '.gurita', 'variants.json');
  if (text !== undefined) {
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, text);
  }
  try {
    body(file);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

/** The merged recipe list read back from the files and the store. */
function readBack(file: string): Recipe[] {
  return readRecipes(SHIPPED, OWN, file);
}

function byName(recipes: Recipe[], name: string): Recipe {
  const found = recipes.find((recipe) => recipe.name === name);
  assert.ok(found, `no recipe named ${name}`);
  return found;
}

/** A recipe's variants by name and where each comes from. */
function variants(file: string, name: string): [string, string][] {
  return byName(readBack(file), name).variants.map((variant): [string, string] => [variant.name, variantOrigin(variant)]);
}

function defaultOf(file: string, name: string): [string, string] {
  const chosen = defaultVariant(byName(readBack(file), name));
  return [chosen.name, variantOrigin(chosen)];
}

const SHIPPED_CC: VariantTarget = { name: 'On Claude Code', origin: 'shipped' };
const SHIPPED_AGY: VariantTarget = { name: 'On Antigravity', origin: 'shipped' };
const OWN_CC: VariantTarget = { name: 'On Claude Code', origin: 'own' };
const OWN_VARIANT: VariantTarget = { name: 'Own variant', origin: 'own' };
const SHIPPED_VARIANTS: [string, string][] = [
  ['On Claude Code', 'shipped'],
  ['On Antigravity', 'shipped'],
  ['Empty variant', 'shipped'],
  ['On Claude Code', 'own'],
  ['Own variant', 'own'],
];

function refused(edit: () => void, pattern: RegExp): void {
  assert.throws(edit, (error: unknown) => error instanceof VariantEditError && pattern.test(error.message));
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'variantEdits.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test("the Settings list holds the three sources' variants, a project variant by the origin project, and its edits store that origin", () => {
  const project = '/work/project/gurita_recipes.md';
  const three = (): Recipe[] =>
    mergeRecipes(
      parseShippedRecipes('## Recipes\n\n### Chain\n```\necho shipped <path>\n```\n', SHIPPED),
      parseOwnRecipes('### Chain\n#### mine\n```\necho own <path>\n```\n', OWN),
      parseProjectRecipes('### Chain\n#### team\n```\necho project <path>\n```\n\n### Ours\n```\necho ours <path>\n```\n', project),
    );
  const listed = settingsRecipes(three(), emptyVariantStore(), STORE, []);
  assert.deepStrictEqual(
    listed.map((recipe) => [recipe.name, recipe.group, recipe.variants.map((each) => [each.name, each.origin, each.isDefault])]),
    [
      ['Chain', 'shipped', [['default', 'shipped', true], ['team', 'project', false], ['mine', 'own', false]]],
      ['Ours', 'project', [['default', 'project', true]]],
    ],
  );
  const team: VariantTarget = { name: 'team', origin: 'project' };
  withStore((file) => {
    pickDefault(file, three(), 'Chain', team);
    renameVariant(file, three(), 'Chain', team, 'Team renamed');
    deleteVariant(file, three(), 'Ours', { name: 'default', origin: 'project' });
    const store = readVariantStore(file);
    assert.deepStrictEqual(store.variants, [{ recipe: 'Chain', name: 'Team renamed', lines: ['echo project <path>'], copies: { name: 'team', origin: 'project' } }]);
    assert.deepStrictEqual(store.defaults, [{ recipe: 'Chain', name: 'team', origin: 'project' }]);
    assert.deepStrictEqual(store.hidden, [{ recipe: 'Ours', name: 'default', origin: 'project' }]);
    const after = settingsRecipes(three(), store, file, []);
    assert.deepStrictEqual(
      after.map((recipe) => [recipe.name, recipe.variants.map((each) => [each.name, each.origin, each.copies?.origin, each.isDefault]), recipe.hidden]),
      [
        ['Chain', [['default', 'shipped', undefined, false], ['Team renamed', 'stored', 'project', true], ['mine', 'own', undefined, false]], []],
        ['Ours', [], [{ name: 'default', origin: 'project' }]],
      ],
    );
    resetVariant(file, 'Ours', { name: 'default', origin: 'project' });
    assert.deepStrictEqual(readVariantStore(file).hidden, [], "a reset shows the project's variant again");
  });
});

test('a duplicate is a further stored variant holding the same lines, listed after the others, the store file made where missing', () => {
  withStore((file) => {
    assert.deepStrictEqual(variants(file, 'Variants'), SHIPPED_VARIANTS);
    duplicateVariant(file, base(), 'Variants', SHIPPED_AGY, 'On Antigravity again');
    assert.deepStrictEqual(variants(file, 'Variants'), [...SHIPPED_VARIANTS, ['On Antigravity again', 'stored']]);
    const copy = byName(readBack(file), 'Variants').variants[5];
    assert.deepStrictEqual(copy.lines, ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high;']);
    assert.strictEqual(copy.copies, undefined, 'a duplicate stands in for nothing');
    duplicateVariant(file, base(), 'Variants', { name: 'On Antigravity again', origin: 'stored' }, 'Third');
    assert.deepStrictEqual(variants(file, 'Variants').slice(5), [['On Antigravity again', 'stored'], ['Third', 'stored']]);
  });
});

test('a duplicate or a rename to an empty name or one the recipe already uses is refused, nothing written', () => {
  withStore((file) => {
    refused(() => duplicateVariant(file, base(), 'Variants', SHIPPED_AGY, ''), /needs a name/);
    refused(() => duplicateVariant(file, base(), 'Variants', SHIPPED_AGY, '  '), /needs a name/);
    refused(() => duplicateVariant(file, base(), 'Variants', SHIPPED_AGY, 'Own variant'), /^The action recipe Variants already has a variant named Own variant\.$/);
    refused(() => renameVariant(file, base(), 'Variants', SHIPPED_AGY, 'On Claude Code'), /already has a variant named On Claude Code/);
    refused(() => renameVariant(file, base(), 'Variants', SHIPPED_AGY, ''), /needs a name/);
    refused(() => duplicateVariant(file, base(), 'Variants', { name: 'Own variant', origin: 'shipped' }, 'New'), /lists no shipped variant Own variant/);
    refused(() => duplicateVariant(file, base(), 'No such recipe', SHIPPED_AGY, 'New'), /^No action recipe is named No such recipe\.$/);
    assert.ok(!fs.existsSync(file), 'a refused edit writes nothing');
    renameVariant(file, base(), 'Variants', SHIPPED_AGY, 'On Antigravity');
    assert.ok(!fs.existsSync(file), 'a rename to the name a variant has writes nothing');
  });
});

test('renaming a shipped or own variant writes a stored copy standing in for it in its place, a reset showing it again', () => {
  withStore((file) => {
    renameVariant(file, base(), 'Variants', SHIPPED_AGY, 'Antigravity');
    renameVariant(file, base(), 'Variants', OWN_CC, 'Mine on Claude Code');
    assert.deepStrictEqual(variants(file, 'Variants'), [
      ['On Claude Code', 'shipped'],
      ['Antigravity', 'stored'],
      ['Empty variant', 'shipped'],
      ['Mine on Claude Code', 'stored'],
      ['Own variant', 'own'],
    ]);
    const renamed = byName(readBack(file), 'Variants').variants[1];
    assert.deepStrictEqual(renamed.copies, { name: 'On Antigravity', origin: 'shipped' });
    assert.deepStrictEqual(renamed.lines, ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high;']);
    renameVariant(file, base(), 'Variants', variantTarget(renamed), 'Antigravity at high');
    assert.deepStrictEqual(variants(file, 'Variants')[1], ['Antigravity at high', 'stored'], 'a stored copy is renamed in the store');
    assert.strictEqual(readVariantStore(file).variants.length, 2, 'renaming a stored copy writes no second copy');
    resetVariant(file, 'Variants', { name: 'On Antigravity', origin: 'shipped' });
    resetVariant(file, 'Variants', { name: 'On Claude Code', origin: 'own' });
    assert.deepStrictEqual(variants(file, 'Variants'), SHIPPED_VARIANTS);
  });
});

test('a pick on a line of a shipped, project, or own variant changes the variant in place, the store keeping only what was picked and no custom N made', () => {
  withStore((file) => {
    replaceLineValue(file, base(), 'Variants', SHIPPED_CC, 0, 'model', 'sonnet');
    replaceLineValue(file, base(), 'Variants', OWN_CC, 0, 'effort', 'medium');
    assert.deepStrictEqual(variants(file, 'Variants'), SHIPPED_VARIANTS, 'each variant keeps its name, its place, and its origin, none added');
    const listed = byName(readBack(file), 'Variants').variants;
    assert.deepStrictEqual(listed[0].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "sonnet" --effort high;']);
    assert.strictEqual(listed[0].file, SHIPPED, 'the variant still comes from its file');
    assert.deepStrictEqual(listed[3].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "fable" --effort medium;'], 'the own variant of the same name is changed apart');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
      variants: [],
      changes: [
        { recipe: 'Variants', name: 'On Claude Code', origin: 'shipped', lines: [{ skill: 'complete-all-tasks', model: 'sonnet', on: 'claude' }] },
        { recipe: 'Variants', name: 'On Claude Code', origin: 'own', lines: [{ skill: 'complete-all-tasks', effort: 'medium', on: 'claude' }] },
      ],
      hidden: [],
      defaults: [],
    });
    replaceLineValue(file, base(), 'Variants', SHIPPED_CC, 0, 'effort', 'xhigh');
    replaceLineValue(file, base(), 'Variants', SHIPPED_CC, 0, 'model', 'fable');
    assert.deepStrictEqual(readVariantStore(file).changes[0].lines, [{ skill: 'complete-all-tasks', model: 'fable', effort: 'xhigh', on: 'claude' }], 'a further pick joins the line\'s picks');
    const before = fs.readFileSync(file, 'utf8');
    replaceLineValue(file, base(), 'Variants', OWN_CC, 0, 'model', 'fable');
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a value the line already carries writes nothing');
    refused(() => replaceLineValue(file, base(), 'Complete task (Antigravity)', { name: 'default', origin: 'shipped' }, 0, 'effort', 'high'), /carries no effort/);
    refused(() => replaceLineValue(file, base(), 'Variants', OWN_VARIANT, 0, 'model', 'o3'), /carries no model/);
    refused(() => replaceLineValue(file, base(), 'Variants', SHIPPED_AGY, 1, 'model', 'x'), /has no line 2/);
    refused(() => replaceLineValue(file, base(), 'Variants', SHIPPED_AGY, 0, 'model', ''), /An empty model/);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a refused change writes nothing');
  });
  withStore((file) => {
    const project = '/work/project/gurita_recipes.md';
    const team = (): Recipe[] => parseProjectRecipes('### Chain\n#### team\n```\nclaude -p "/gurita:derive-tasks --mission <path>" --model "opus" --effort high;\n```\n', project);
    replaceLineValue(file, team(), 'Chain', { name: 'team', origin: 'project' }, 0, 'model', 'sonnet');
    const changed = overlayVariantStore(team(), readVariantStore(file), file)[0].variants;
    assert.deepStrictEqual(changed.map((each) => [each.name, variantOrigin(each), each.file, each.lines]), [
      ['team', 'project', project, ['claude -p "/gurita:derive-tasks --mission <path>" --model "sonnet" --effort high;']],
    ]);
  });
});

/** A shipped chain running one skill twice, of the lines `lines`, or as it is first written. */
function chainOf(lines: readonly string[]): Recipe[] {
  return parseShippedRecipes(`## Recipes\n\n### Chain\n#### steps\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`, 'chain.md');
}

const STEPS: VariantTarget = { name: 'steps', origin: 'shipped' };
const REVIEW = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;';
const PICKS = 'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "opus" --effort high;';

test('the picks are laid over the lines the recipe file holds now: new, removed, and reordered steps, changed prompts and flags, and every value not picked come from the file', () => {
  withStore((file) => {
    const written = [REVIEW, PICKS, REVIEW];
    const read = (lines: readonly string[]): string[] => overlayVariantStore(chainOf(lines), readVariantStore(file), file)[0].variants[0].lines;
    replaceLineValue(file, chainOf(written), 'Chain', STEPS, 2, 'model', 'sonnet');
    replaceLineHarness(file, chainOf(written), 'Chain', STEPS, 1, 'agy', { models: ['claude-opus-5-5'], efforts: ['high'] }, 'headless');
    const agyPicks = 'agy -p "/gurita:recommend-all-open-questions --mission <path>" --model "claude-opus-5-5" --effort high;';
    assert.deepStrictEqual(readVariantStore(file).changes[0].lines, [
      { skill: 'review-mission-requirements', nth: 2, model: 'sonnet', on: 'claude' },
      { skill: 'recommend-all-open-questions', harness: 'agy', form: 'headless', model: 'claude-opus-5-5', effort: 'high' },
    ], 'a harness pick brings the model and effort it set, a model pick itself alone');
    assert.deepStrictEqual(read(written), [REVIEW, agyPicks, REVIEW.replace('"fable"', '"sonnet"')], 'the second line running one skill is told by its order');
    assert.deepStrictEqual(
      read([PICKS.replace('<path>', '<path> --fast'), 'echo between', REVIEW, REVIEW.replace('xhigh', 'medium --verbose')]),
      [agyPicks.replace('<path>', '<path> --fast'), 'echo between', REVIEW, REVIEW.replace('"fable"', '"sonnet"').replace('xhigh', 'medium --verbose')],
      'a new step, a new order, a changed prompt, a changed flag, and a changed effort nobody picked are taken up',
    );
    assert.deepStrictEqual(read([REVIEW]), [REVIEW], 'a pick whose line is gone is not laid');
    assert.deepStrictEqual(read(written)[1], agyPicks, 'and is laid again once the file holds its line');
  });
});

test('a pick its line can no longer take is not laid, the value of the file standing there with no mark, and a new pick on the line takes its place', () => {
  withStore((file) => {
    const read = (lines: readonly string[]): string[] => overlayVariantStore(chainOf(lines), readVariantStore(file), file)[0].variants[0].lines;
    // The last line made interactive on another harness, then no longer the last one.
    replaceLineHarness(file, chainOf([REVIEW, PICKS]), 'Chain', STEPS, 1, 'codex', { models: ['gpt-6-luna'], efforts: ['high'] }, 'interactive');
    assert.match(read([REVIEW, PICKS])[1], /^codex '\$gurita:recommend-all-open-questions .* # interactive$/);
    assert.deepStrictEqual(read([PICKS, REVIEW]), [PICKS, REVIEW], 'an interactive pick is not laid on an earlier line, nor its model and effort on another harness');
    const listed = settingsRecipes(chainOf([PICKS, REVIEW]), readVariantStore(file), file, [])[0].variants[0];
    assert.deepStrictEqual(Object.keys(listed).sort(), ['editors', 'isDefault', 'lines', 'matches', 'name', 'origin', 'rows'], 'nothing marks it');
    replaceLineValue(file, chainOf([PICKS, REVIEW]), 'Chain', STEPS, 0, 'effort', 'medium');
    assert.deepStrictEqual(readVariantStore(file).changes[0].lines, [{ skill: 'recommend-all-open-questions', effort: 'medium', on: 'claude' }]);
    assert.deepStrictEqual(read([PICKS, REVIEW]), [PICKS.replace('high', 'medium'), REVIEW]);
    // The file moves the line onto another harness, or drops the effort.
    const moved = 'agy -p "/gurita:recommend-all-open-questions --mission <path>" --model "gemini-4-argon" --effort high;';
    assert.deepStrictEqual(read([moved, REVIEW]), [moved, REVIEW], "a value picked on Claude Code is not laid on an Antigravity line");
    const bare = 'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "opus";';
    assert.deepStrictEqual(read([bare, REVIEW]), [bare, REVIEW], 'an effort is not laid on a line carrying none');
  });
});

test('a stored custom N stays as any other stored variant: listed, able to be the default, and changed in place in the store by a pick', () => {
  const line = 'claude -p "/gurita:complete-all-tasks --mission <path>" --model "sonnet" --effort high;';
  const custom: VariantTarget = { name: 'custom 1', origin: 'stored' };
  withStore((file) => {
    assert.deepStrictEqual(variants(file, 'Variants'), [...SHIPPED_VARIANTS, ['custom 1', 'stored']]);
    replaceLineValue(file, base(), 'Variants', custom, 0, 'effort', 'xhigh');
    replaceLineValue(file, base(), 'Variants', SHIPPED_CC, 0, 'model', 'fable');
    pickDefault(file, base(), 'Variants', custom);
    assert.deepStrictEqual(variants(file, 'Variants'), [...SHIPPED_VARIANTS, ['custom 1', 'stored']], 'a pick beside it adds no custom 2');
    const store = readVariantStore(file);
    assert.deepStrictEqual(store.variants, [
      { recipe: 'Variants', name: 'custom 1', lines: [line.replace('high', 'xhigh')], from: { name: 'On Claude Code', origin: 'shipped' } },
    ]);
    assert.deepStrictEqual(store.changes.map((each) => [each.name, each.origin]), [['On Claude Code', 'shipped']], 'its own pick is kept in its lines alone');
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['custom 1', 'stored']);
  }, JSON.stringify({ variants: [{ recipe: 'Variants', name: 'custom 1', lines: [line], from: { name: 'On Claude Code', origin: 'shipped' } }] }));
});

test('a duplicate and a rename of a changed variant hold its lines as they stand, a rename and a delete dropping its picks', () => {
  withStore((file) => {
    const changed = 'claude -p "/gurita:complete-all-tasks --mission <path>" --model "sonnet" --effort high;';
    pickDefault(file, base(), 'Variants', SHIPPED_CC);
    replaceLineValue(file, base(), 'Variants', SHIPPED_CC, 0, 'model', 'sonnet');
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['On Claude Code', 'shipped'], 'a pick moves no default');
    duplicateVariant(file, base(), 'Variants', SHIPPED_CC, 'Twin');
    assert.deepStrictEqual(readVariantStore(file).variants[0].lines, [changed]);
    renameVariant(file, base(), 'Variants', SHIPPED_CC, 'Renamed');
    let listed = byName(readBack(file), 'Variants').variants;
    assert.deepStrictEqual([listed[0].name, listed[0].lines], ['Renamed', [changed]]);
    assert.deepStrictEqual(readVariantStore(file).changes, []);
    replaceLineValue(file, base(), 'Variants', OWN_CC, 0, 'model', 'sonnet');
    deleteVariant(file, base(), 'Variants', OWN_CC);
    assert.deepStrictEqual(readVariantStore(file).changes, []);
    resetVariant(file, 'Variants', { name: 'On Claude Code', origin: 'own' });
    listed = byName(readBack(file), 'Variants').variants;
    assert.deepStrictEqual(listed[3].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "fable" --effort xhigh;'], 'the deleted variant shows again as its file holds it');
  });
});

/** A shipped recipe file holding one recipe of one block, its variant named `default`. */
const ONE_BLOCK = `## Recipes

### Review requirements
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;
claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "opus" --effort high;
\`\`\`
`;

function oneBlock(): Recipe[] {
  return parseShippedRecipes(ONE_BLOCK, 'one-block.md');
}

test('a reset of a stored variant returns its lines to those of the variant it was made from, keeping its name and its entry', () => {
  withStore((file) => {
    const read = (): Recipe => byName(overlayVariantStore(oneBlock(), readVariantStore(file), file), 'Review requirements');
    const shipped = oneBlock()[0].variants[0].lines;
    const mine: VariantTarget = { name: 'Mine', origin: 'stored' };
    duplicateVariant(file, oneBlock(), 'Review requirements', { name: 'default', origin: 'shipped' }, 'Mine');
    replaceLineValue(file, oneBlock(), 'Review requirements', mine, 1, 'effort', 'medium');
    replaceLineHarness(file, oneBlock(), 'Review requirements', mine, 0, 'agy', { models: ['gemini-4-argon'], efforts: ['medium', 'high'] });
    let recipe = read();
    assert.deepStrictEqual(recipe.variants.map((each) => each.name), ['default', 'Mine'], 'every edit keeps its name');
    assert.deepStrictEqual(recipe.variants[0].lines, shipped);
    assert.deepStrictEqual(recipe.variants[1].lines, [
      'agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;',
      'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "opus" --effort medium;',
    ]);
    const listed = settingsRecipes(oneBlock(), readVariantStore(file), file, [])[0].variants;
    assert.deepStrictEqual(listed.map((each) => [each.name, each.from]), [['default', undefined], ['Mine', { name: 'default', origin: 'shipped' }]], 'a stored variant is listed with the variant its reset returns it to');
    resetVariantLines(file, oneBlock(), 'Review requirements', mine);
    recipe = read();
    assert.deepStrictEqual(recipe.variants.map((each) => [each.name, variantOrigin(each)]), [['default', 'shipped'], ['Mine', 'stored']], 'the reset keeps the name and the entry');
    assert.deepStrictEqual(recipe.variants[1].lines, shipped, "the reset returns the lines to the default's");
    assert.strictEqual(readVariantStore(file).variants.length, 1);
    const before = fs.readFileSync(file, 'utf8');
    resetVariantLines(file, oneBlock(), 'Review requirements', mine);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a reset of lines already its source\'s writes nothing');
    resetVariantLines(file, oneBlock(), 'Review requirements', { name: 'default', origin: 'shipped' });
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a reset of a shipped variant nothing was picked on writes nothing');
    renameVariant(file, oneBlock(), 'Review requirements', { name: 'default', origin: 'shipped' }, 'Claude');
    assert.deepStrictEqual(read().variants.map((each) => [each.name, variantOrigin(each)]), [['Claude', 'stored'], ['Mine', 'stored']], 'a rename of a default stays a stored copy in its place');
  });
});

test('a reset of a changed shipped, project, or own variant returns its lines alone to those its file holds now, its name, its place, the picked default, and every other variant kept', () => {
  const project = '/work/project/gurita_recipes.md';
  const line = (model: string): string => `claude -p "/gurita:derive-tasks --mission <path>" --model "${model}" --effort high;`;
  const three = (team = 'opus'): Recipe[] =>
    mergeRecipes(
      parseShippedRecipes(`## Recipes\n\n### Chain\n#### ships\n\`\`\`\n${line('opus')}\n\`\`\`\n`, SHIPPED),
      parseOwnRecipes(`### Chain\n#### mine\n\`\`\`\n${line('opus')}\n\`\`\`\n`, OWN),
      parseProjectRecipes(`### Chain\n#### team\n\`\`\`\n${line(team)}\n\`\`\`\n`, project),
    );
  const targets: VariantTarget[] = [
    { name: 'ships', origin: 'shipped' },
    { name: 'team', origin: 'project' },
    { name: 'mine', origin: 'own' },
  ];
  targets.forEach((target, at) => {
    withStore((file) => {
      const read = (recipes = three()): [string, string, string[]][] =>
        overlayVariantStore(recipes, readVariantStore(file), file)[0].variants.map((each) => [each.name, variantOrigin(each), each.lines]);
      for (const each of targets) {
        replaceLineValue(file, three(), 'Chain', each, 0, 'model', 'sonnet');
      }
      pickDefault(file, three(), 'Chain', target);
      resetVariantLines(file, three(), 'Chain', target);
      assert.deepStrictEqual(read(), targets.map((each, index) => [each.name, each.origin, [line(index === at ? 'opus' : 'sonnet')]]), `the reset of the ${target.origin} variant returns its lines alone`);
      const store = readVariantStore(file);
      assert.deepStrictEqual(store.changes.map((each) => each.name), targets.filter((each) => each !== target).map((each) => each.name), 'its picks alone leave the store');
      assert.deepStrictEqual(store.defaults, [{ recipe: 'Chain', ...target }], 'the picked default stands');
      assert.deepStrictEqual([store.variants, store.hidden], [[], []]);
      if (target.origin === 'project') {
        assert.deepStrictEqual(read(three('fable'))[1][2], [line('fable')], 'the lines are those the file holds now');
      }
    });
  });
  withStore((file) => {
    // A pick its line can no longer take is not laid, and leaves the store with the reset too.
    replaceLineHarness(file, chainOf([REVIEW, PICKS]), 'Chain', STEPS, 1, 'codex', { models: ['gpt-6-luna'], efforts: ['high'] }, 'interactive');
    resetVariantLines(file, chainOf([PICKS, REVIEW]), 'Chain', STEPS);
    assert.deepStrictEqual(readVariantStore(file).changes, []);
  });
});

test("a reset of a duplicate returns its lines to those of its source as it now stands, the picks laid over it included, a renamed one's under its new name", () => {
  withStore((file) => {
    const line = (model: string): string => `claude -p "/gurita:complete-all-tasks --mission <path>" --model "${model}" --effort high;`;
    const twin: VariantTarget = { name: 'Twin', origin: 'stored' };
    const listed = (name: string): { lines: string[]; from?: unknown } | undefined =>
      settingsRecipes(base(), readVariantStore(file), file, []).find((each) => each.name === 'Variants')?.variants.find((each) => each.name === name);
    duplicateVariant(file, base(), 'Variants', SHIPPED_CC, 'Twin');
    replaceLineValue(file, base(), 'Variants', SHIPPED_CC, 0, 'model', 'sonnet');
    assert.deepStrictEqual(listed('Twin')?.lines, [line('opus')], 'a change of its source leaves the duplicate as it stands');
    resetVariantLines(file, base(), 'Variants', twin);
    assert.deepStrictEqual(listed('Twin')?.lines, [line('sonnet')], 'the change made to its source in place is included');
    assert.deepStrictEqual(listed('On Claude Code')?.lines, [line('sonnet')], 'the source is untouched');
    renameVariant(file, base(), 'Variants', SHIPPED_CC, 'Renamed');
    const renamed: VariantTarget = { name: 'Renamed', origin: 'stored', copies: { name: 'On Claude Code', origin: 'shipped' } };
    replaceLineValue(file, base(), 'Variants', renamed, 0, 'model', 'fable');
    assert.deepStrictEqual(listed('Twin')?.from, { name: 'Renamed', origin: 'stored' }, 'its source is named as it is listed now');
    resetVariantLines(file, base(), 'Variants', twin);
    assert.deepStrictEqual(listed('Twin')?.lines, [line('fable')]);
    assert.deepStrictEqual(listed('Renamed')?.from, { name: 'On Claude Code', origin: 'shipped' });
    resetVariantLines(file, base(), 'Variants', renamed);
    assert.deepStrictEqual(listed('Renamed')?.lines, [line('opus')], "a renamed shipped variant returns to its file's lines under its new name");
    deleteVariant(file, base(), 'Variants', renamed);
    resetVariantLines(file, base(), 'Variants', twin);
    assert.deepStrictEqual(listed('Twin')?.lines, [line('opus')], "a deleted source's lines are its file's");
  });
});

test('a duplicate remembers the variant it was made from, its reset following a renamed stored source, and a source no longer held offers no reset', () => {
  withStore((file) => {
    duplicateVariant(file, base(), 'Variants', SHIPPED_AGY, 'Mine');
    duplicateVariant(file, base(), 'Variants', { name: 'Mine', origin: 'stored' }, 'Mine again');
    const stored = readVariantStore(file).variants;
    assert.deepStrictEqual(stored.map((each) => [each.name, each.from]), [
      ['Mine', { name: 'On Antigravity', origin: 'shipped' }],
      ['Mine again', { name: 'Mine', origin: 'stored' }],
    ]);
    replaceLineValue(file, base(), 'Variants', { name: 'Mine', origin: 'stored' }, 0, 'effort', 'medium');
    replaceLineValue(file, base(), 'Variants', { name: 'Mine again', origin: 'stored' }, 0, 'model', 'gemini-4-argon');
    renameVariant(file, base(), 'Variants', { name: 'Mine', origin: 'stored' }, 'Medium');
    assert.deepStrictEqual(readVariantStore(file).variants[1].from, { name: 'Medium', origin: 'stored' }, 'a rename of the source carries the reference');
    resetVariantLines(file, base(), 'Variants', { name: 'Mine again', origin: 'stored' });
    assert.deepStrictEqual(byName(readBack(file), 'Variants').variants.slice(5).map((each) => [each.name, each.lines]), [
      ['Medium', ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort medium;']],
      ['Mine again', ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort medium;']],
    ], "a reset takes its source's lines as they now stand");
    resetVariantLines(file, base(), 'Variants', { name: 'Medium', origin: 'stored' });
    assert.deepStrictEqual(byName(readBack(file), 'Variants').variants[5].lines, ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high;']);
    deleteVariant(file, base(), 'Variants', { name: 'Medium', origin: 'stored' });
    const listed = settingsRecipes(base(), readVariantStore(file), file, []).find((each) => each.name === 'Variants')?.variants ?? [];
    assert.strictEqual(listed.find((each) => each.name === 'Mine again')?.from, undefined, 'a source no longer held offers no reset');
    refused(() => resetVariantLines(file, base(), 'Variants', { name: 'Mine again', origin: 'stored' }), /no longer listed/);
  });
});

test('a harness pick on a shipped or own variant rewrites its line in place onto the picked harness, as a model or effort pick changes it', () => {
  withStore((file) => {
    const agy = { models: ['claude-opus-5-5', 'gemini-4-argon'], efforts: ['medium', 'high'] };
    replaceLineHarness(file, base(), 'Variants', SHIPPED_CC, 0, 'agy', agy);
    replaceLineHarness(file, base(), 'Variants', SHIPPED_AGY, 0, 'claude', { models: ['fable', 'opus'], efforts: ['xhigh'] });
    assert.deepStrictEqual(variants(file, 'Variants'), SHIPPED_VARIANTS, 'no variant is added');
    let listed = byName(readBack(file), 'Variants').variants;
    assert.deepStrictEqual(listed[0].lines, ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high;'], 'an offered effort is kept');
    assert.deepStrictEqual(listed[1].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "fable" --effort xhigh;'], 'an effort not offered becomes the first listed');
    replaceLineValue(file, base(), 'Variants', SHIPPED_CC, 0, 'model', 'gemini-4-argon');
    assert.deepStrictEqual(readVariantStore(file).changes[0].lines, [{ skill: 'complete-all-tasks', harness: 'agy', model: 'gemini-4-argon', effort: 'high' }], 'a model picked after the harness takes the place of the one it set');
    replaceLineHarness(file, base(), 'Variants', SHIPPED_CC, 0, 'claude', { models: ['opus'], efforts: ['high'] });
    listed = byName(readBack(file), 'Variants').variants;
    assert.deepStrictEqual(listed[0].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;'], 'the way back gives the shipped line');
    const before = fs.readFileSync(file, 'utf8');
    replaceLineHarness(file, base(), 'Variants', SHIPPED_CC, 0, 'claude', { models: ['fable'], efforts: ['xhigh'] });
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a line already on the picked harness writes nothing');
    refused(() => replaceLineHarness(file, base(), 'Variants', OWN_VARIANT, 0, 'claude', agy), /cannot be switched onto claude/);
    refused(() => replaceLineHarness(file, base(), 'Chain', { name: 'default', origin: 'shipped' }, 0, 'agy', agy), /cannot be switched onto agy/);
    refused(() => replaceLineHarness(file, base(), 'Variants', OWN_CC, 1, 'agy', agy), /has no line 2/);
    refused(() => replaceLineHarness(file, base(), 'Variants', OWN_CC, 0, 'agy', { models: [], efforts: ['high'] }), /offers no model/);
    refused(() => replaceLineHarness(file, base(), 'Variants', OWN_CC, 0, 'agy', { models: ['x'], efforts: [] }), /offers no effort/);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a refused pick writes nothing');
    replaceLineHarness(file, base(), 'Complete task (Claude Code)', { name: 'default', origin: 'shipped' }, 0, 'agy', agy);
    assert.deepStrictEqual(byName(readBack(file), 'Complete task (Claude Code)').variants.map((each) => [each.name, each.lines]), [
      ['default', ['agy -p "/gurita:complete-task --mission <path> <Task Title>" --model "claude-opus-5-5" --effort high;']],
    ]);
  });
});

test('a harness pick onto Codex writes the codex exec line in place, with no effort override for an empty effort list, and a pick back restores the line', () => {
  withStore((file) => {
    replaceLineHarness(file, base(), 'Variants', SHIPPED_CC, 0, 'codex', { models: ['gpt-5.5'], efforts: ['high', 'medium'] });
    replaceLineHarness(file, base(), 'Variants', SHIPPED_AGY, 0, 'codex', { models: ['gpt-5.5'], efforts: [] });
    let listed = byName(readBack(file), 'Variants').variants;
    assert.deepStrictEqual(listed[0].lines, ["codex exec '$gurita:complete-all-tasks --mission <path>' -m \"gpt-5.5\" -c model_reasoning_effort=high;"]);
    assert.deepStrictEqual(listed[1].lines, ["codex exec '$gurita:complete-all-tasks --mission <path>' -m \"gpt-5.5\";"], 'an empty effort list writes no override');
    replaceLineHarness(file, base(), 'Variants', SHIPPED_CC, 0, 'claude', { models: ['opus'], efforts: ['high'] });
    replaceLineHarness(file, base(), 'Variants', SHIPPED_AGY, 0, 'agy', { models: ['claude-opus-5-5'], efforts: ['high'] });
    listed = byName(readBack(file), 'Variants').variants;
    assert.deepStrictEqual(listed[0].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;'], 'the round trip gives the shipped line');
    assert.deepStrictEqual(listed[1].lines, ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high;'], 'a line without the override takes the first listed effort');
    const before = fs.readFileSync(file, 'utf8');
    refused(() => replaceLineHarness(file, base(), 'Variants', OWN_CC, 0, 'codex', { models: [], efforts: ['high'] }), /codex model list offers no model/);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a refused pick writes nothing');
  });
});

test('deleting a shipped or own variant writes a hiding record, a stored one leaves the store, and a reset shows a hidden one again', () => {
  withStore((file) => {
    deleteVariant(file, base(), 'Variants', SHIPPED_AGY);
    deleteVariant(file, base(), 'Variants', OWN_VARIANT);
    assert.deepStrictEqual(variants(file, 'Variants'), [['On Claude Code', 'shipped'], ['Empty variant', 'shipped'], ['On Claude Code', 'own']]);
    assert.deepStrictEqual(readVariantStore(file).hidden, [
      { recipe: 'Variants', name: 'On Antigravity', origin: 'shipped' },
      { recipe: 'Variants', name: 'Own variant', origin: 'own' },
    ]);
    duplicateVariant(file, base(), 'Variants', SHIPPED_CC, 'Spare');
    deleteVariant(file, base(), 'Variants', { name: 'Spare', origin: 'stored' });
    assert.deepStrictEqual(readVariantStore(file).variants, [], 'a deleted stored variant leaves the store');
    renameVariant(file, base(), 'Variants', SHIPPED_CC, 'Renamed');
    const copy = byName(readBack(file), 'Variants').variants[0];
    assert.deepStrictEqual(variantTarget(copy), { name: 'Renamed', origin: 'stored', copies: { name: 'On Claude Code', origin: 'shipped' } });
    deleteVariant(file, base(), 'Variants', variantTarget(copy));
    assert.deepStrictEqual(variants(file, 'Variants'), [['Empty variant', 'shipped'], ['On Claude Code', 'own']], 'a deleted copy hides what it stood in for');
    assert.deepStrictEqual(
      resettableVariants(readVariantStore(file), 'Variants'),
      [{ name: 'On Antigravity', origin: 'shipped' }, { name: 'Own variant', origin: 'own' }, { name: 'On Claude Code', origin: 'shipped' }],
    );
    resetVariant(file, 'Variants', { name: 'On Antigravity', origin: 'shipped' });
    resetVariant(file, 'Variants', { name: 'Own variant', origin: 'own' });
    resetVariant(file, 'Variants', { name: 'On Claude Code', origin: 'shipped' });
    assert.deepStrictEqual(variants(file, 'Variants'), SHIPPED_VARIANTS);
    assert.deepStrictEqual(byName(readBack(file), 'Variants').variants[0].lines, [
      'claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;',
    ]);
    refused(() => resetVariant(file, 'Variants', { name: 'On Antigravity', origin: 'shipped' }), /No stored copy or hiding record stands/);
  });
});

test('a recipe every variant of which is deleted drops out, and a reset brings it back', () => {
  withStore((file) => {
    const name = 'Complete task (Claude Code)';
    deleteVariant(file, base(), name, { name: 'default', origin: 'shipped' });
    assert.ok(!readBack(file).some((recipe) => recipe.name === name));
    refused(() => deleteVariant(file, base(), name, { name: 'default', origin: 'shipped' }), /No action recipe is named/);
    resetVariant(file, name, { name: 'default', origin: 'shipped' });
    assert.deepStrictEqual(variants(file, name), [['default', 'shipped']]);
  });
});

test('a picked default is stored, replacing the pick standing, a stored copy picked as the variant it stands in for', () => {
  withStore((file) => {
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['On Claude Code', 'shipped'], 'with no pick the first listed variant');
    pickDefault(file, base(), 'Variants', OWN_VARIANT);
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Own variant', 'own']);
    pickDefault(file, base(), 'Variants', SHIPPED_AGY);
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['On Antigravity', 'shipped']);
    assert.deepStrictEqual(readVariantStore(file).defaults, [{ recipe: 'Variants', name: 'On Antigravity', origin: 'shipped' }]);
    replaceLineValue(file, base(), 'Variants', SHIPPED_AGY, 0, 'effort', 'medium');
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['On Antigravity', 'shipped'], 'a line edit leaves the pick on the edited variant, its custom not picked');
    renameVariant(file, base(), 'Variants', SHIPPED_AGY, 'Antigravity');
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Antigravity', 'stored'], 'the copy standing in for the pick is the default');
    pickDefault(file, base(), 'Variants', SHIPPED_CC);
    pickDefault(file, base(), 'Variants', variantTarget(byName(readBack(file), 'Variants').variants[1]));
    assert.deepStrictEqual(readVariantStore(file).defaults, [{ recipe: 'Variants', name: 'On Antigravity', origin: 'shipped' }]);
    resetVariant(file, 'Variants', { name: 'On Antigravity', origin: 'shipped' });
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['On Antigravity', 'shipped'], 'a reset keeps the pick on the variant shown again');
  });
});

test('renaming the picked default carries the pick to the new name', () => {
  withStore((file) => {
    pickDefault(file, base(), 'Variants', SHIPPED_AGY);
    renameVariant(file, base(), 'Variants', SHIPPED_AGY, 'Antigravity');
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Antigravity', 'stored']);
    renameVariant(file, base(), 'Variants', { name: 'Antigravity', origin: 'stored', copies: { name: 'On Antigravity', origin: 'shipped' } }, 'Gemini');
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Gemini', 'stored']);
    duplicateVariant(file, base(), 'Chain', { name: 'default', origin: 'shipped' }, 'Chain copy');
    pickDefault(file, base(), 'Chain', { name: 'Chain copy', origin: 'stored' });
    renameVariant(file, base(), 'Chain', { name: 'Chain copy', origin: 'stored' }, 'Chain renamed');
    assert.deepStrictEqual(defaultOf(file, 'Chain'), ['Chain renamed', 'stored']);
    renameVariant(file, base(), 'Chain', { name: 'default', origin: 'own' }, 'Own chain');
    assert.deepStrictEqual(defaultOf(file, 'Chain'), ['Chain renamed', 'stored'], 'renaming another variant leaves the pick');
  });
});

test('only deleting the picked default drops the pick, the recipe falling back to its first listed variant', () => {
  withStore((file) => {
    pickDefault(file, base(), 'Variants', OWN_VARIANT);
    deleteVariant(file, base(), 'Variants', SHIPPED_AGY);
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Own variant', 'own'], 'deleting another variant leaves the pick');
    deleteVariant(file, base(), 'Variants', SHIPPED_CC);
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Own variant', 'own']);
    deleteVariant(file, base(), 'Variants', OWN_VARIANT);
    assert.deepStrictEqual(readVariantStore(file).defaults, [], 'the pick is dropped');
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Empty variant', 'shipped'], 'the first listed variant is the default');
    resetVariant(file, 'Variants', { name: 'Own variant', origin: 'own' });
    assert.deepStrictEqual(defaultOf(file, 'Variants'), ['Empty variant', 'shipped'], 'a reset brings no dropped pick back');
  });
});

test('an edit keeps the rest of the store as written, its harness part included, and never touches the recipe files', () => {
  const shippedBefore = fs.readFileSync(SHIPPED, 'utf8');
  const ownBefore = fs.readFileSync(OWN, 'utf8');
  withStore((file) => {
    const before = readVariantStore(file);
    duplicateVariant(file, base(), 'Shell steps', { name: 'default', origin: 'shipped' }, 'Shell steps again');
    const after = readVariantStore(file);
    assert.deepStrictEqual(after.harnesses, { kept: ['as', 'read'] });
    assert.deepStrictEqual(after.hidden, before.hidden);
    assert.deepStrictEqual(after.defaults, before.defaults);
    assert.deepStrictEqual(after.variants, [
      ...before.variants,
      { recipe: 'Shell steps', name: 'Shell steps again', lines: ['source .env_fixture', 'echo done'], from: { name: 'default', origin: 'shipped' } },
    ]);
    renameVariant(file, base(), 'Chain', { name: 'Chain on Sonnet', origin: 'stored' }, 'Chain on Sonnet 2');
    assert.ok(
      !readVariantStore(file).variants.some((each) => each.recipe === 'Chain' && each.name === 'Chain on Sonnet'),
      'a renamed stored variant leaves no unread repeat of its old name to surface',
    );
    assert.deepStrictEqual(defaultOf(file, 'Chain'), ['Chain on Sonnet 2', 'stored']);
  }, fs.readFileSync(STORE, 'utf8'));
  assert.strictEqual(fs.readFileSync(SHIPPED, 'utf8'), shippedBefore);
  assert.strictEqual(fs.readFileSync(OWN, 'utf8'), ownBefore);
});

test('the settings list holds every recipe, one of one headless <Task Title> line included, a recipe whose every variant is hidden kept for its resets', () => {
  const store = emptyVariantStore();
  store.hidden.push({ recipe: 'Chain', name: 'default', origin: 'shipped' }, { recipe: 'Chain', name: 'default', origin: 'own' });
  store.variants.push({ recipe: 'Variants', name: 'Faster', lines: ['echo faster'], copies: { name: 'On Antigravity', origin: 'shipped' } });
  store.variants.push({ recipe: 'Stored only', name: 'Mine', lines: ['echo mine'] });
  store.hidden.push({ recipe: 'Stored only', name: 'default', origin: 'shipped' });
  store.defaults.push({ recipe: 'Stored only', name: 'Mine', origin: 'stored' });
  store.defaults.push({ recipe: 'Variants', name: 'On Antigravity', origin: 'shipped' });
  const listed = settingsRecipes(base(), store, '/home/x/.gurita/variants.json', ['answer-open-question']);
  const names = listed.map((recipe) => recipe.name);
  assert.ok(names.includes('Complete task (Claude Code)') && names.includes('Complete task (Antigravity)'), 'a recipe of one headless <Task Title> line is listed as any recipe is');
  assert.ok(names.includes('Interactive task line'));
  assert.deepStrictEqual(names, base().map((recipe) => recipe.name), 'a recipe name only the store holds, its stored variant, hiding record, and pick alike, is not listed');
  const chain = listed.find((recipe) => recipe.name === 'Chain');
  assert.deepStrictEqual(chain && [chain.variants, chain.hidden], [[], [{ name: 'default', origin: 'shipped' }, { name: 'default', origin: 'own' }]]);
  const variants = listed.find((recipe) => recipe.name === 'Variants');
  assert.ok(variants !== undefined);
  assert.deepStrictEqual(
    variants.variants.map((each) => [each.name, each.origin, each.copies?.name, each.isDefault]),
    [
      ['On Claude Code', 'shipped', undefined, false],
      ['Faster', 'stored', 'On Antigravity', true],
      ['Empty variant', 'shipped', undefined, false],
      ['On Claude Code', 'own', undefined, false],
      ['Own variant', 'own', undefined, false],
    ],
    'the stored copy in its place and marked the default, the pick standing for the variant it copies',
  );
  assert.deepStrictEqual(variants.hidden, [], "a stored copy's reset stands on the copy, not among the hidden");
  assert.deepStrictEqual(listed.filter((recipe) => recipe.fixed).map((recipe) => recipe.name), ['answer-open-question']);
});

test('only a claude or agy line carrying both --model and --effort gets model and effort controls, a codex line with -m its model control and, with the effort override, its effort control', () => {
  const all = ['claude', 'antigravity', 'codex'];
  assert.deepStrictEqual(lineEditor('claude -p "/gurita:finish-mission --mission <path>" --model "opus" --effort high;'), {
    harness: 'claude',
    model: 'opus',
    effort: 'high',
    harnesses: all,
  });
  assert.deepStrictEqual(lineEditor('agy -p "x" --model=gemini-4-argon --effort medium;'), { harness: 'antigravity', model: 'gemini-4-argon', effort: 'medium', harnesses: all });
  assert.deepStrictEqual(
    lineEditor('claude "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high; # interactive'),
    { harness: 'claude', model: 'opus', effort: 'high', harnesses: all },
    'an interactive line is offered Codex too',
  );
  assert.deepStrictEqual(
    lineEditor("codex '$gurita:complete-all-tasks --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high; # interactive"),
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', harnesses: all },
    'and so is an interactive bare codex line',
  );
  assert.deepStrictEqual(lineEditor('codex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5;'), { harness: 'codex', model: 'gpt-5.5', harnesses: all });
  assert.deepStrictEqual(lineEditor("codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high;"), {
    harness: 'codex',
    model: 'gpt-5.5',
    effort: 'high',
    harnesses: all,
  });
  assert.deepStrictEqual(lineEditor('codex exec "x" -m gpt-5.5 --effort high;'), { harness: 'codex', model: 'gpt-5.5', harnesses: all }, "a Codex line's --effort gives no effort control");
  assert.deepStrictEqual(lineEditor('codex "x" -m gpt-5.5;'), { harness: 'codex', model: 'gpt-5.5' }, 'a Codex line neither opening codex exec nor invoking its skill as $gurita: gets no harness control');
  for (const line of [
    'claude -p "x" --model "opus";',
    'agy -p "x" --effort high;',
    'claude "/gurita:discuss-new-mission-idea <idea description>"; # interactive',
    'codex exec "x";',
    'codex exec "x" -c model_reasoning_effort=high;',
    'echo <path>',
    'gemini -p "x" --model "pro" --effort high;',
  ]) {
    assert.strictEqual(lineEditor(line), undefined, `${line} is read-only`);
  }
  const listed = settingsRecipes(base(), emptyVariantStore(), '/home/x/.gurita/variants.json', []);
  for (const recipe of listed) {
    for (const variant of recipe.variants) {
      const source = byName(base(), recipe.name).variants.find((each) => each.name === variant.name);
      assert.ok(source !== undefined);
      assert.deepStrictEqual(
        variant.editors,
        variant.lines.map((line, index) => lineEditor(line, linePlace(source, index) === 'last', linePlace(source, index)) ?? null),
        `${recipe.name}: one editor or null per line, each given its place`,
      );
    }
  }
});

test("the settings view lists Complete tasks with its task run, a shipped variant of no line and no line editor, per-task assignment, and a rename of it stays the task run, a duplicate not", () => {
  withStore((file) => {
    const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
    const listed = () => settingsRecipes(shipped, readVariantStore(file), file, []).find((recipe) => recipe.name === 'Complete tasks');
    const read = () => byName(overlayVariantStore(shipped, readVariantStore(file), file), 'Complete tasks');
    assert.deepStrictEqual(
      listed()?.variants.map((variant) => [variant.name, variant.origin, variant.lines, variant.editors, variant.isDefault]),
      [['per-task assignment', 'shipped', [], [], true]],
      'the recipe is listed as every recipe is, its one variant the task run, holding no line to edit',
    );
    renameVariant(file, shipped, 'Complete tasks', { name: 'per-task assignment', origin: 'shipped' }, 'Task run');
    const renamed = read();
    assert.deepStrictEqual(renamed.variants.map((variant) => [variant.name, variantOrigin(variant)]), [['Task run', 'stored']]);
    assert.ok(isTaskRun(renamed, renamed.variants[0]), 'the stored copy a rename makes stand in for it is still the task run');
    duplicateVariant(file, shipped, 'Complete tasks', variantTarget(renamed.variants[0]), 'Copy');
    const duplicated = read();
    assert.deepStrictEqual(duplicated.variants.map((variant) => [variant.name, isTaskRun(duplicated, variant)]), [
      ['Task run', true],
      ['Copy', false],
    ], 'a duplicate of it is no task run');
  });
});

test("under Variants the harness dropdown offers each CLI headless and interactive on a variant's last line and headless alone on every earlier line", () => {
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const both = ['headless', 'interactive'];
  const offered: string[] = [];
  for (const recipe of settingsRecipes(shipped, emptyVariantStore(), '/home/x/.gurita/variants.json', [])) {
    for (const variant of recipe.variants) {
      variant.editors.forEach((editor, index) => {
        assert.ok(editor !== null && editor.harnesses !== undefined, `${recipe.name}/${variant.name}/${index} gets a harness dropdown`);
        assert.deepStrictEqual(editor.harnesses.slice(0, 3), ['claude', 'antigravity', 'codex']);
        assert.strictEqual(editor.form, isHeadless(variant.lines[index]) ? 'headless' : 'interactive', 'the editor carries the line\'s own form');
        assert.deepStrictEqual(editor.forms, index === variant.lines.length - 1 ? both : ['headless'], `${recipe.name}/${variant.name}/${index}`);
        offered.push(`${recipe.name}/${variant.name}/${index} ${editor.form} ${(editor.forms ?? []).join('+')}`);
      });
    }
  }
  assert.deepStrictEqual(offered, [
    'Review requirements/starting state, review, alternatives, picks/0 headless headless',
    'Review requirements/starting state, review, alternatives, picks/1 headless headless',
    'Review requirements/starting state, review, alternatives, picks/2 headless headless',
    'Review requirements/starting state, review, alternatives, picks/3 headless headless+interactive',
    'Approve picks and review again/answer, review, alternatives, picks/0 headless headless',
    'Approve picks and review again/answer, review, alternatives, picks/1 headless headless',
    'Approve picks and review again/answer, review, alternatives, picks/2 headless headless',
    'Approve picks and review again/answer, review, alternatives, picks/3 headless headless+interactive',
    'Derive tasks/answer, derive/0 headless headless',
    'Derive tasks/answer, derive/1 headless headless+interactive',
    'Derive and complete tasks/answer, derive, assign, complete/0 headless headless',
    'Derive and complete tasks/answer, derive, assign, complete/1 headless headless+interactive',
    'Finish mission/opus high/0 headless headless+interactive',
    'discuss-open-question/fable xhigh/0 interactive headless+interactive',
    'discuss-new-mission-idea/fable xhigh/0 interactive headless+interactive',
    'review-mission-idea/fable xhigh/0 headless headless+interactive',
    'discuss-mission-idea-open-question-with-input/fable high/0 headless headless+interactive',
    'discuss-in-mission-idea-context/fable high/0 interactive headless+interactive',
    'discuss-in-mission-idea-context-on-decision/fable high/0 interactive headless+interactive',
    'discuss-new-task/fable high/0 interactive headless+interactive',
    'discuss-in-mission-context/fable high/0 interactive headless+interactive',
    'answer-open-question/fable high/0 headless headless+interactive',
    'answer-open-question-with-alternative/fable high/0 headless headless+interactive',
    'promote-mission-idea-to-delivery/sonnet medium/0 headless headless+interactive',
    'init-mission-base-workflow/sonnet medium/0 headless headless+interactive',
  ], 'the six entries on every last line, the one line of a one-line variant included, and the three headless ones on every earlier line');
  assert.deepStrictEqual(
    lineEditor('claude "/gurita:x --mission <path>" --model "opus" --effort high;', false, 'last'),
    { harness: 'claude', model: 'opus', effort: 'high', harnesses: ['claude', 'antigravity', 'codex'] },
    'a line in neither form picks a harness alone',
  );
});

test("a harness pick with a form rewrites the line in place onto that harness in that form, and an interactive pick on a line that is not its variant's last is refused", () => {
  withStore((file) => {
    const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
    const read = (): Recipe[] => overlayVariantStore(shipped, readVariantStore(file), file);
    const claude = { models: ['fable', 'opus'], efforts: ['high', 'xhigh'] };
    const agy = { models: ['claude-opus-5-5'], efforts: ['high'] };
    const codex = { models: ['gpt-6-luna'], efforts: ['high', 'xhigh'] };
    const reviewShipped = { name: 'starting state, review, alternatives, picks', origin: 'shipped' } as const;
    const finishShipped = { name: 'opus high', origin: 'shipped' } as const;
    const taskShipped = { name: 'fable high', origin: 'shipped' } as const;
    // Finish mission's one headless line made interactive on its own harness: the form alone changes.
    replaceLineHarness(file, shipped, 'Finish mission', finishShipped, 0, 'claude', claude, 'interactive');
    assert.deepStrictEqual(byName(read(), 'Finish mission').variants.map((each) => [each.name, variantOrigin(each), each.lines]), [
      ['opus high', 'shipped', ['claude "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive']],
    ]);
    assert.deepStrictEqual(readVariantStore(file).changes[0].lines, [{ skill: 'finish-mission', harness: 'claude', form: 'interactive' }], 'a pick of the form alone brings no model or effort');
    // discuss-new-task's interactive line made headless on Antigravity.
    replaceLineHarness(file, shipped, 'discuss-new-task', taskShipped, 0, 'agy', agy, 'headless');
    assert.deepStrictEqual(byName(read(), 'discuss-new-task').variants[0].lines, [
      'agy -p "/gurita:discuss-new-task --mission <path> <issue description>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort high;',
    ]);
    // Review requirements's headless last line made interactive on Codex, and its headless first line moved onto Antigravity, staying headless.
    replaceLineHarness(file, shipped, 'Review requirements', reviewShipped, 3, 'codex', codex, 'interactive');
    const firstRun = byName(read(), 'Review requirements').variants[0];
    assert.strictEqual(
      firstRun.lines[3],
      "codex '$gurita:recommend-all-open-questions --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-6-luna\" -c model_reasoning_effort=xhigh; # interactive",
    );
    replaceLineHarness(file, shipped, 'Review requirements', reviewShipped, 0, 'agy', agy, 'headless');
    assert.strictEqual(
      byName(read(), 'Review requirements').variants[0].lines[0],
      'agy -p "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort high;',
      'a pick on another line joins the variant\'s picks',
    );
    // And back to Claude Code headless on the last line.
    replaceLineHarness(file, shipped, 'Review requirements', reviewShipped, 3, 'claude', { models: ['fable'], efforts: ['high', 'xhigh'] }, 'headless');
    assert.strictEqual(byName(read(), 'Review requirements').variants[0].lines[3], shipped[0].variants[0].lines[3], 'the round trip gives the shipped line');
    assert.deepStrictEqual(
      readVariantStore(file).changes.map((each) => [each.recipe, each.name, each.lines.length]),
      [['Finish mission', 'opus high', 1], ['discuss-new-task', 'fable high', 1], ['Review requirements', 'starting state, review, alternatives, picks', 2]],
    );
    const before = fs.readFileSync(file, 'utf8');
    refused(() => replaceLineHarness(file, shipped, 'Review requirements', reviewShipped, 0, 'claude', claude, 'interactive'), /cannot be made interactive: only a variant's last line can/);
    refused(
      () => replaceLineHarness(file, shipped, 'Derive and complete tasks', { name: 'answer, derive, assign, complete', origin: 'shipped' }, 0, 'codex', codex, 'interactive'),
      /cannot be made interactive: only a variant's last line can/,
    );
    refused(() => replaceLineHarness(file, shipped, 'Derive tasks', { name: 'answer, derive', origin: 'shipped' }, 0, 'agy', agy, 'interactive'), /only a variant's last line can/);
    refused(
      () => replaceLineHarness(file, shipped, 'discuss-new-task', taskShipped, 0, 'claude-desktop', { models: [], efforts: [] }, 'headless'),
      /Claude Desktop takes the interactive form alone/,
    );
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a refused pick writes nothing');
  });
});

test("the harness dropdown offers Claude Desktop on a variant's last line, headless or interactive, a chain's included, and on no earlier line of a chain", () => {
  const all = ['claude', 'antigravity', 'codex'];
  const withDesktop = [...all, 'claude-desktop'];
  const interactive = 'claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive';
  assert.deepStrictEqual(lineEditor(interactive, true), { harness: 'claude', model: 'opus', effort: 'high', harnesses: withDesktop });
  assert.deepStrictEqual(lineEditor(interactive), { harness: 'claude', model: 'opus', effort: 'high', harnesses: all }, 'an earlier line of a chain is not offered Claude Desktop');
  assert.deepStrictEqual(
    lineEditor("codex '$gurita:complete-all-tasks --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high; # interactive", true)?.harnesses,
    withDesktop,
    'an interactive bare codex line is offered it too',
  );
  assert.deepStrictEqual(lineEditor('agy -i "/gurita:discuss-in-mission-context --mission <path> <question>" --model "claude-opus-5-5" --effort high; # interactive', true)?.harnesses, withDesktop);
  for (const line of [
    'claude -p "/gurita:finish-mission --mission <path>" --model "opus" --effort high;',
    'agy -p "/gurita:finish-mission --mission <path>" --model "claude-opus-5-5" --effort high;',
    "codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5;",
  ]) {
    assert.deepStrictEqual(lineEditor(line, true)?.harnesses, withDesktop, `the headless ${line} is offered Claude Desktop`);
    assert.deepStrictEqual(lineEditor(line)?.harnesses, all, `${line} on an earlier line of a chain is not`);
  }
  assert.deepStrictEqual(
    lineEditor('claude -p "/gurita:finish-mission --mission <path>" --model "opus" --effort high; # interactive', true)?.harnesses,
    all,
    'a line in neither form is not offered Claude Desktop',
  );
  assert.strictEqual(lineEditor('claude "/gurita:discuss-new-mission-idea <idea description>"; # interactive', true), undefined, 'a line without both flags gets no dropdown');
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const offered: string[] = [];
  for (const recipe of settingsRecipes(shipped, emptyVariantStore(), '/home/x/.gurita/variants.json', [])) {
    for (const variant of recipe.variants) {
      variant.editors.forEach((editor, index) => {
        if (editor?.harnesses?.includes('claude-desktop')) {
          offered.push(`${recipe.name}/${variant.name}/${index}`);
        }
      });
    }
  }
  assert.deepStrictEqual(offered, [
    'Review requirements/starting state, review, alternatives, picks/3',
    'Approve picks and review again/answer, review, alternatives, picks/3',
    'Derive tasks/answer, derive/1',
    'Derive and complete tasks/answer, derive, assign, complete/1',
    'Finish mission/opus high/0',
    'discuss-open-question/fable xhigh/0',
    'discuss-new-mission-idea/fable xhigh/0',
    'review-mission-idea/fable xhigh/0',
    'discuss-mission-idea-open-question-with-input/fable high/0',
    'discuss-in-mission-idea-context/fable high/0',
    'discuss-in-mission-idea-context-on-decision/fable high/0',
    'discuss-new-task/fable high/0',
    'discuss-in-mission-context/fable high/0',
    'answer-open-question/fable high/0',
    'answer-open-question-with-alternative/fable high/0',
    'promote-mission-idea-to-delivery/sonnet medium/0',
    'init-mission-base-workflow/sonnet medium/0',
  ], "every variant's last line, headless or interactive, a chain's and a one-line variant's alike, is offered Claude Desktop, and no earlier line of a chain is");
  const firstRun = settingsRecipes(shipped, emptyVariantStore(), '/home/x/.gurita/variants.json', []).find((recipe) => recipe.name === 'Review requirements');
  assert.deepStrictEqual(
    firstRun?.variants[0].editors.map((editor) => editor?.harnesses),
    [all, all, all, withDesktop],
    "Review requirements's last line is offered Claude Desktop, its three earlier lines the three CLIs alone",
  );
  assert.deepStrictEqual(
    firstRun?.variants[0].editors[3],
    { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: withDesktop, form: 'headless', forms: ['headless', 'interactive'] },
  );
  const prepare = settingsRecipes(shipped, emptyVariantStore(), '/home/x/.gurita/variants.json', []).find((recipe) => recipe.name === 'Derive tasks');
  assert.deepStrictEqual(prepare?.variants[0].editors[1]?.harnesses, withDesktop, "a chain's headless last line is offered it too");
  const finish = settingsRecipes(shipped, emptyVariantStore(), '/home/x/.gurita/variants.json', []).find((recipe) => recipe.name === 'Finish mission');
  assert.deepStrictEqual(
    finish?.variants[0].editors[0],
    { harness: 'claude', model: 'opus', effort: 'high', harnesses: withDesktop, form: 'headless', forms: ['headless', 'interactive'] },
    "Finish mission's headless line is offered Claude Desktop beside both forms of the three CLIs",
  );
});

test('outside a local macOS window no line editor offers Claude Desktop, a line already on it staying listed as its text', () => {
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const desktop = 'claude-desktop "/gurita:finish-mission --mission <path>"; # interactive';
  const store = parseVariantStore(
    JSON.stringify({ variants: [{ recipe: 'Finish mission', name: 'custom 1', from: { name: 'opus high', origin: 'shipped' }, lines: [desktop] }] }),
    '/home/x/.gurita/variants.json',
  );
  const offered = (desktopOffered: boolean) =>
    settingsRecipes(shipped, store, '/home/x/.gurita/variants.json', [], desktopOffered).flatMap((recipe) =>
      recipe.variants.flatMap((variant) =>
        variant.editors.flatMap((editor, index) => (editor?.harnesses?.includes('claude-desktop') ? [`${recipe.name}/${variant.name}/${index}`] : [])),
      ),
    );
  assert.strictEqual(offered(true).length, 17, "offered, the last lines of the four chains' variants and of the thirteen one-line variants offer it");
  assert.deepStrictEqual(offered(false), [], 'not offered, no line editor offers it');
  const finish = settingsRecipes(shipped, store, '/home/x/.gurita/variants.json', [], false).find((recipe) => recipe.name === 'Finish mission');
  assert.deepStrictEqual(
    finish?.variants.map((variant) => [variant.name, variant.editors[0]?.harnesses ?? null]),
    [
      ['opus high', ['claude', 'antigravity', 'codex']],
      ['custom 1', null],
    ],
    'the three CLIs are still offered, and a stored Desktop line is shown as its text',
  );
});

test("a Claude Desktop pick rewrites the line in place onto claude-desktop, a chain's last line and a one-line <Task Title> recipe's included, and an earlier line of a chain is refused", () => {
  withStore((file) => {
    const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
    const none = { models: [], efforts: [] };
    const read = (): Recipe[] => overlayVariantStore(shipped, readVariantStore(file), file);
    replaceLineHarness(file, shipped, 'discuss-new-task', { name: 'fable high', origin: 'shipped' }, 0, 'claude-desktop', none);
    replaceLineHarness(file, shipped, 'discuss-open-question', { name: 'fable xhigh', origin: 'shipped' }, 0, 'claude-desktop', none);
    const task = byName(read(), 'discuss-new-task').variants;
    assert.deepStrictEqual(task.map((each) => [each.name, variantOrigin(each)]), [
      ['fable high', 'shipped'],
    ]);
    assert.deepStrictEqual(task[0].lines, ['claude-desktop "/gurita:discuss-new-task --mission <path> <issue description>"; # interactive']);
    assert.deepStrictEqual(byName(read(), 'discuss-open-question').variants.map((each) => [each.name, each.lines]), [
      ['fable xhigh', ['claude-desktop "/gurita:discuss-open-question --mission <path> <Short Title>. <note>"; # interactive']],
    ]);
    assert.deepStrictEqual(
      readVariantStore(file).changes.map((each) => [each.recipe, each.name, each.lines]),
      [
        ['discuss-new-task', 'fable high', [{ skill: 'discuss-new-task', harness: 'claude-desktop', form: 'interactive' }]],
        ['discuss-open-question', 'fable xhigh', [{ skill: 'discuss-open-question', harness: 'claude-desktop', form: 'interactive' }]],
      ],
      'the picks alone are kept in the variant store',
    );
    const before = fs.readFileSync(file, 'utf8');
    refused(() => replaceLineHarness(file, shipped, 'Review requirements', { name: 'starting state, review, alternatives, picks', origin: 'shipped' }, 2, 'claude-desktop', none), /only a variant's last line can/);
    refused(
      () => replaceLineHarness(file, shipped, 'Derive and complete tasks', { name: 'answer, derive, assign, complete', origin: 'shipped' }, 0, 'claude-desktop', none),
      /only a variant's last line can/,
    );
    refused(() => replaceLineHarness(file, shipped, 'Derive tasks', { name: 'answer, derive', origin: 'shipped' }, 0, 'claude-desktop', none), /only a variant's last line can/);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a refused pick writes nothing');
    replaceLineHarness(file, base(), 'Complete task (Claude Code)', { name: 'default', origin: 'shipped' }, 0, 'claude-desktop', none);
    assert.deepStrictEqual(
      byName(overlayVariantStore(base(), readVariantStore(file), file), 'Complete task (Claude Code)').variants.map((each) => [each.name, each.lines]),
      [
        ['default', ['claude-desktop "/gurita:complete-task --mission <path> <Task Title>"; # interactive']],
      ],
      'a recipe of one headless <Task Title> line goes to Claude Desktop as any one-line variant does',
    );
  });
});

test("a Claude Desktop pick on a chain's last line changes the chain in place, its earlier lines unchanged and its last line rewritten onto claude-desktop", () => {
  withStore((file) => {
    const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
    const none = { models: [], efforts: [] };
    const read = (): Recipe[] => overlayVariantStore(shipped, readVariantStore(file), file);
    const firstRun = byName(shipped, 'Review requirements').variants[0].lines;
    replaceLineHarness(file, shipped, 'Review requirements', { name: 'starting state, review, alternatives, picks', origin: 'shipped' }, 3, 'claude-desktop', none);
    const stored = byName(read(), 'Review requirements').variants;
    assert.deepStrictEqual(stored.map((each) => [each.name, variantOrigin(each)]), [
      ['starting state, review, alternatives, picks', 'shipped'],
    ]);
    assert.deepStrictEqual(stored[0].lines, [
      ...firstRun.slice(0, 3),
      'claude-desktop "/gurita:recommend-all-open-questions --mission <path>"; # interactive',
    ], "the earlier lines are kept, the last made a Desktop line, its model, effort, and bypass flag dropped");
    // A chain's headless last line is made interactive on Claude Desktop.
    replaceLineHarness(file, shipped, 'Derive tasks', { name: 'answer, derive', origin: 'shipped' }, 1, 'claude-desktop', none);
    assert.deepStrictEqual(byName(read(), 'Derive tasks').variants[0].lines, [
      byName(shipped, 'Derive tasks').variants[0].lines[0],
      'claude-desktop "/gurita:derive-tasks --mission <path>"; # interactive',
    ]);
    // A Desktop pick of a headless form is still refused on a chain's last line.
    const before = fs.readFileSync(file, 'utf8');
    refused(
      () => replaceLineHarness(file, shipped, 'Derive and complete tasks', { name: 'answer, derive, assign, complete', origin: 'shipped' }, 1, 'claude-desktop', none, 'headless'),
      /Claude Desktop takes the interactive form alone/,
    );
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a refused pick writes nothing');
  });
});

test("a Claude Desktop pick on a shipped one-line headless recipe makes its line interactive in place, its -p, model, effort, and bypass flag dropped", () => {
  withStore((file) => {
    const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
    const none = { models: [], efforts: [] };
    const read = (): Recipe[] => overlayVariantStore(shipped, readVariantStore(file), file);
    replaceLineHarness(file, shipped, 'Finish mission', { name: 'opus high', origin: 'shipped' }, 0, 'claude-desktop', none);
    const finish = byName(read(), 'Finish mission').variants;
    assert.deepStrictEqual(finish.map((each) => [each.name, variantOrigin(each), each.lines]), [
      ['opus high', 'shipped', ['claude-desktop "/gurita:finish-mission --mission <path>"; # interactive']],
    ]);
    const expected: [string, string][] = [
      ['review-mission-idea', 'claude-desktop "/gurita:review-mission-idea --idea <idea path>"; # interactive'],
      ['discuss-mission-idea-open-question-with-input', 'claude-desktop "/gurita:discuss-mission-idea-open-question --idea <idea path> <Short Title>. <idea input>"; # interactive'],
      ['answer-open-question', 'claude-desktop "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>"; # interactive'],
      ['answer-open-question-with-alternative', 'claude-desktop "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>"; # interactive'],
      ['promote-mission-idea-to-delivery', 'claude-desktop "/gurita:promote-mission-idea-to-delivery --idea <idea path>"; # interactive'],
      ['init-mission-base-workflow', 'claude-desktop "/gurita:init-mission-base-workflow"; # interactive'],
    ];
    for (const [name] of expected) {
      replaceLineHarness(file, shipped, name, { name: byName(shipped, name).variants[0].name, origin: 'shipped' }, 0, 'claude-desktop', none);
    }
    assert.deepStrictEqual(
      expected.map(([name]) => [name, byName(read(), name).variants.map((each) => each.lines)]),
      expected.map(([name, line]) => [name, [[line]]]),
      'every shipped one-line headless recipe goes to Claude Desktop in place',
    );
    const before = fs.readFileSync(file, 'utf8');
    replaceLineHarness(file, shipped, 'Finish mission', variantTarget(finish[0]), 0, 'claude-desktop', none);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'a Desktop line picked onto Claude Desktop again writes nothing');
  });
});

test("a line running a gurita: skill on a known harness is drawn as the skill's name, marked interactive when not headless, with its harness", () => {
  assert.deepStrictEqual(
    lineRow('claude -p "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;'),
    { skill: 'specify-mission-starting-state', interactive: false, harness: 'claude' },
  );
  assert.deepStrictEqual(
    lineRow('agy -i "/gurita:recommend-all-open-questions --mission <path>" --model "gemini-4-argon" --effort medium; # interactive'),
    { skill: 'recommend-all-open-questions', interactive: true, harness: 'antigravity' },
  );
  assert.deepStrictEqual(lineRow("codex exec '$gurita:complete-task --mission <path> <Task Title>';"), {
    skill: 'complete-task',
    interactive: false,
    harness: 'codex',
  });
  assert.deepStrictEqual(lineRow('claude -p "/gurita:finish-mission --mission <path>";'), { skill: 'finish-mission', interactive: false, harness: 'claude' }, 'a line without model or effort still gets its row');
  for (const line of [
    'echo <path>',
    'echo "/gurita:finish-mission"',
    'gemini -p "/gurita:finish-mission --mission <path>" --model "pro" --effort high;',
    'claude -p "Summarize the mission" --model "opus" --effort high;',
    'claude --version; echo "/gurita:finish-mission"',
  ]) {
    assert.strictEqual(lineRow(line), undefined, `${line} keeps its text`);
  }
});

test("what the filter box matches a line by is the harness of a line of a known harness and the model it carries, whether or not the line gets an editor", () => {
  assert.deepStrictEqual(
    lineMatch('claude -p "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;'),
    { harness: 'claude', model: 'fable' },
  );
  assert.deepStrictEqual(lineMatch('agy -i "/gurita:recommend-all-open-questions --mission <path>" --model "gemini-4-argon"; # interactive'), {
    harness: 'antigravity',
    model: 'gemini-4-argon',
  }, 'a line without an effort, which gets no editor, still carries its model');
  assert.deepStrictEqual(lineMatch("codex exec '$gurita:complete-task --mission <path> <Task Title>' -m gpt-5.5;"), { harness: 'codex', model: 'gpt-5.5' });
  assert.deepStrictEqual(lineMatch('claude -p "Summarize the mission";'), { harness: 'claude' }, 'a line of a known harness running no skill and carrying no model');
  assert.deepStrictEqual(lineMatch('claude-desktop "/gurita:finish-mission --mission <path>"; # interactive'), { harness: 'claude-desktop' });
  for (const line of ['echo <path>', 'gemini -p "/gurita:finish-mission --mission <path>" --model "pro" --effort high;']) {
    assert.strictEqual(lineMatch(line), undefined, `${line} is matched by no harness or model`);
  }
});

test('every line of every shipped recipe is posted with what the filter box matches it by', () => {
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const listed = settingsRecipes(shipped, emptyVariantStore(), '/home/x/.gurita/variants.json', []);
  for (const recipe of listed) {
    for (const variant of recipe.variants) {
      assert.deepStrictEqual(variant.matches, variant.lines.map((line) => lineMatch(line) ?? null), `${recipe.name}: one match or null per line`);
    }
  }
  const firstRun = listed.find((recipe) => recipe.name === 'Review requirements');
  assert.ok(firstRun !== undefined);
  assert.ok(firstRun.variants[0].matches.every((match) => match !== null && match.harness === 'claude' && match.model !== undefined));
});

test('every line of every shipped recipe gets the row its text gives', () => {
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const listed = settingsRecipes(shipped, emptyVariantStore(), '/home/x/.gurita/variants.json', []);
  for (const recipe of listed) {
    for (const variant of recipe.variants) {
      assert.deepStrictEqual(variant.rows, variant.lines.map((line) => lineRow(line) ?? null), `${recipe.name}: one row or null per line`);
    }
  }
  const firstRun = listed.find((recipe) => recipe.name === 'Review requirements');
  assert.ok(firstRun !== undefined);
  assert.deepStrictEqual(firstRun.variants[0].rows, [
    { skill: 'specify-mission-starting-state', interactive: false, harness: 'claude' },
    { skill: 'review-mission-requirements', interactive: false, harness: 'claude' },
    { skill: 'provide-alternatives-to-all-open-questions', interactive: false, harness: 'claude' },
    { skill: 'recommend-all-open-questions', interactive: false, harness: 'claude' },
  ]);
});
