import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { LineForm, SwitchableHarness } from '../lineValues';
import { offeredVariants, queueRefusal, variantToStart } from '../queueVariants';
import { Recipe, Variant, readRecipes } from '../recipes';
import { replaceLineHarness, variantTarget } from '../variantEdits';

// Which variants of an action can be queued, over the shipped recipes, a project's, and variants
// edited in the Settings window.

const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');
const OFFER = { models: ['opus'], efforts: ['high'] };

const PROJECT = `
### Talk it over
\`\`\`
claude "/gurita:discuss-in-mission-context --mission <path>" --model "opus" --effort high; # interactive
\`\`\`

### Check and talk
\`\`\`
npm test;
claude "/gurita:discuss-in-mission-context --mission <path>" --model "opus" --effort high; # interactive
\`\`\`

### Discuss headless
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "opus" --effort high;
\`\`\`

### Finish mission

#### by hand
\`\`\`
claude "/gurita:finish-mission --mission <path>" --model "opus" --effort high; # interactive
\`\`\`

#### on desktop
\`\`\`
claude-desktop "/gurita:finish-mission --mission <path>"; # interactive
\`\`\`

#### on codex
\`\`\`
codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high;
\`\`\`
`;

/** The recipes of the shipped file, a project's file, and a fresh store, with a way to switch one line of a recipe's first variant. */
class Files {
  private readonly root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-queue-variants-'));
  private readonly store = path.join(this.root, '.gurita', 'variants.json');
  private readonly project = path.join(this.root, 'gurita_recipes.md');

  constructor() {
    fs.writeFileSync(this.project, PROJECT);
  }

  read(): Recipe[] {
    return readRecipes(SHIPPED_RECIPES, undefined, this.store, this.project);
  }

  recipe(name: string): Recipe {
    const found = this.read().find((each) => each.name === name);
    assert.ok(found, `no recipe named ${name}`);
    return found;
  }

  variant(recipe: string, name?: string): Variant {
    const { variants } = this.recipe(recipe);
    const found = name === undefined ? variants[0] : variants.find((each) => each.name === name);
    assert.ok(found, `no variant ${name} of ${recipe}`);
    return found;
  }

  /** Switches the last line of the recipe's first variant, as the Settings window does. */
  switchLast(recipe: string, harness: SwitchableHarness, form?: LineForm): void {
    const variant = this.variant(recipe);
    const base = readRecipes(SHIPPED_RECIPES, undefined, undefined, this.project);
    replaceLineHarness(this.store, base, recipe, variantTarget(variant), variant.lines.length - 1, harness, OFFER, form);
  }

  remove(): void {
    fs.rmSync(this.root, { recursive: true, force: true });
  }
}

function withFiles(body: (files: Files) => void): void {
  const files = new Files();
  try {
    body(files);
  } finally {
    files.remove();
  }
}

function names(variants: readonly Variant[]): string[] {
  return variants.map((each) => each.name);
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queueVariants.ts'), 'utf8');
  assert.doesNotMatch(source, /['"]vscode['"]/);
});

test('of the shipped recipes only the conversations are refused, and every variant is offered', () => {
  const recipes = readRecipes(SHIPPED_RECIPES);
  const refused = recipes.filter((recipe) => recipe.variants.some((each) => queueRefusal(recipe.name, each) !== undefined));
  assert.deepStrictEqual(refused.map((each) => each.name), [
    'discuss-open-question',
    'discuss-new-mission-idea',
    'discuss-in-mission-idea-context',
    'discuss-in-mission-idea-context-on-decision',
    'discuss-new-task',
    'discuss-in-mission-context',
  ]);
  for (const recipe of recipes) {
    assert.deepStrictEqual(offeredVariants(recipe.variants), recipe.variants);
  }
});

test('an interactive line is refused with the reason, wherever the variant comes from', () =>
  withFiles((files) => {
    const reason = 'Discuss cannot be queued in its variant fable xhigh: it holds an interactive line, which needs you in its session. Start it by hand.';
    assert.strictEqual(queueRefusal('Discuss', files.variant('discuss-open-question')), reason);
    assert.match(queueRefusal('Talk it over', files.variant('Talk it over')) ?? '', /holds an interactive line/);
    assert.match(queueRefusal('Check and talk', files.variant('Check and talk')) ?? '', /holds an interactive line/, 'one line of several is enough');
    assert.match(queueRefusal('Finish mission', files.variant('Finish mission', 'by hand')) ?? '', /holds an interactive line/);
    assert.strictEqual(queueRefusal('Discuss headless', files.variant('Discuss headless')), undefined, 'the name decides nothing');
  }));

test('a variant for Claude Desktop is left out of those offered, an interactive one is not', () =>
  withFiles((files) => {
    const { variants } = files.recipe('Finish mission');
    assert.deepStrictEqual(names(offeredVariants(variants)), ['opus high', 'by hand', 'on codex']);
    const reason = queueRefusal('Finish mission', files.variant('Finish mission', 'on desktop')) ?? '';
    assert.match(reason, /its last line goes to Claude Desktop/, 'its own reason, though the line carries the interactive mark');
    assert.doesNotMatch(reason, /interactive/);
  }));

test('a variant with a line on a disabled harness is left out too, and refused', () =>
  withFiles((files) => {
    const { variants } = files.recipe('Finish mission');
    assert.deepStrictEqual(names(offeredVariants(variants, ['codex'])), ['opus high', 'by hand']);
    assert.match(queueRefusal('Finish mission', files.variant('Finish mission', 'on codex'), ['codex']) ?? '', /disabled harness/);
    assert.strictEqual(queueRefusal('Finish mission', files.variant('Finish mission', 'on codex')), undefined);
  }));

test('an action switched to a headless form in the Settings window can be queued, and one made interactive no more', () =>
  withFiles((files) => {
    files.switchLast('discuss-open-question', 'claude', 'headless');
    assert.strictEqual(queueRefusal('Discuss', files.variant('discuss-open-question')), undefined);
    files.switchLast('Talk it over', 'claude', 'headless');
    assert.strictEqual(queueRefusal('Talk it over', files.variant('Talk it over')), undefined);
    files.switchLast('Finish mission', 'claude', 'interactive');
    assert.match(queueRefusal('Finish mission', files.variant('Finish mission')) ?? '', /holds an interactive line/);
  }));

test('a chain whose last line was switched onto Claude Desktop is offered no more', () =>
  withFiles((files) => {
    files.switchLast('Derive tasks', 'claude-desktop');
    const { variants } = files.recipe('Derive tasks');
    assert.strictEqual(variants.length, 1);
    assert.deepStrictEqual(offeredVariants(variants), []);
    assert.match(queueRefusal('Derive tasks', variants[0]) ?? '', /goes to Claude Desktop/);
  }));

test('an action starts in its kept variant while that can be queued, else in the default, else in the first that can, else in none, told why', () =>
  withFiles((files) => {
    const recipe = files.recipe('Finish mission');
    const start = (kept: string, disabled: SwitchableHarness[] = [], variants = recipe.variants, filled = ['path']) => {
      const found = variantToStart(recipe, variants, kept, filled, disabled as never);
      return 'cause' in found ? found.cause : found.variant.name;
    };
    assert.strictEqual(start('on codex'), 'on codex');
    for (const kept of ['by hand', 'on desktop', 'gone']) {
      assert.strictEqual(start(kept), 'opus high', kept);
    }
    assert.strictEqual(start('on codex', ['codex']), 'opus high');
    assert.strictEqual(start('gone', ['claude']), 'on codex', 'the default does not fit');
    assert.strictEqual(
      start('on codex', ['claude', 'codex']),
      'No variant of it can be queued now: opus high has a line on a disabled harness; by hand holds an interactive line; on desktop ends in Claude Desktop; on codex has a line on a disabled harness',
    );
    assert.match(start('opus high', [], recipe.variants, []), /opus high cannot run here/, 'its values fill not every placeholder');
    assert.match(start('opus high', [], []), /opus high cannot run here/);
  }));
