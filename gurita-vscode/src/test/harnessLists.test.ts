import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  SHIPPED_LISTS,
  derivedLists,
  editHarnessList,
  harnessLists,
  harnessStates,
  isListKind,
  mergedLists,
  readHarnessLists,
  withHarnessEnabled,
  withListValueAdded,
  withListValueRemoved,
} from '../harnessSettings';
import { parseShippedRecipes } from '../recipes';
import { VariantStoreError, emptyVariantStore, parseVariantStore, readVariantStore, writeVariantStore } from '../variantStore';

const FILE = '/home/someone/.gurita/variants.json';
const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');

/** Lines on each harness, a shell step, and a command the extension does not know. */
const LINES = [
  'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;',
  'echo between;',
  'agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;',
  'claude -p "/gurita:derive-tasks --mission <path>" --model "opus" --effort high;',
  "codex exec '$gurita:complete-task --mission <path>' -m gpt-5.5 -c model_reasoning_effort=xhigh;",
  'codex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5-mini --effort max;',
  "codex exec '$gurita:derive-tasks --mission <path>' --config model_reasoning_effort=medium;",
  'claude -p "/gurita:finish-mission --mission <path>" --model "fable" --effort medium;',
  'claude -p "/gurita:discuss-new-mission-idea" --model sonnet;',
  'claude -p "/gurita:discuss-in-mission-context" --effort max;',
  'mytool --model hidden --effort low',
];

test('each harness has a model list and one effort list read from the lines, Codex its efforts from the model_reasoning_effort override', () => {
  assert.deepStrictEqual(derivedLists(LINES), {
    claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium', 'max'] },
    antigravity: { models: ['gemini-4-argon'], efforts: ['medium'] },
    codex: { models: ['gpt-5.5', 'gpt-5.5-mini'], efforts: ['xhigh', 'medium'] },
  }, "a Codex line's --effort is no Codex effort");
  assert.deepStrictEqual(derivedLists([]), {
    claude: { models: [], efforts: [] },
    antigravity: { models: [], efforts: [] },
    codex: { models: [], efforts: [] },
  }, 'the derived values are those the lines carry alone, the shipped lists not among them');
  assert.ok(isListKind('model') && isListKind('effort') && !isListKind('models') && !isListKind(undefined));
});

test("the extension ships a model list and an effort list for each CLI harness, the values the shipped recipe file's lines gave, every one kept though fewer lines carry them now", () => {
  assert.deepStrictEqual(SHIPPED_LISTS, {
    claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
    antigravity: { models: ['claude-opus-5-5'], efforts: ['high'] },
    codex: { models: ['gpt-6-luna'], efforts: ['high'] },
  });
  assert.deepStrictEqual(mergedLists([]), SHIPPED_LISTS, 'with no line the lists are the shipped ones');
  const shippedLines = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES).flatMap((recipe) =>
    recipe.variants.flatMap((variant) => variant.lines),
  );
  const derived = derivedLists(shippedLines);
  assert.deepStrictEqual(
    [derived.antigravity, derived.codex],
    [{ models: [], efforts: [] }, { models: [], efforts: [] }],
    'no shipped line runs on Antigravity or Codex',
  );
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-harness-lists-'));
  assert.deepStrictEqual(
    readHarnessLists(SHIPPED_RECIPES, path.join(dir, 'recipes.md'), path.join(dir, 'variants.json')),
    SHIPPED_LISTS,
    "the shipped recipe file's lines carry no value beyond the shipped lists, and every shipped value stays listed though no line carries it",
  );
});

test('the shipped values come first and the derived ones after, in order of first appearance, a shipped value a line carries listed once', () => {
  const lines = [
    'claude -p "/gurita:derive-tasks --mission <path>" --model haiku --effort low;',
    'claude -p "/gurita:derive-tasks --mission <path>" --model "sonnet" --effort high;',
    'claude -p "/gurita:finish-mission --mission <path>" --model claude-sonnet-5 --effort max;',
    'claude "/gurita:discuss-new-mission-idea" --model haiku --effort low; # interactive',
    'agy -p "/gurita:derive-tasks --mission <path>" --model "gemini-4-argon" --effort medium;',
    'agy -p "/gurita:finish-mission --mission <path>" --model "claude-opus-5-5" --effort high;',
    "codex exec '$gurita:derive-tasks --mission <path>' -m gpt-5.5 -c model_reasoning_effort=xhigh;",
    "codex exec '$gurita:finish-mission --mission <path>' -m gpt-6-luna -c model_reasoning_effort=high;",
  ];
  const expected = {
    claude: { models: ['fable', 'opus', 'sonnet', 'haiku', 'claude-sonnet-5'], efforts: ['xhigh', 'high', 'medium', 'low', 'max'] },
    antigravity: { models: ['claude-opus-5-5', 'gemini-4-argon'], efforts: ['high', 'medium'] },
    codex: { models: ['gpt-6-luna', 'gpt-5.5'], efforts: ['high', 'xhigh'] },
  };
  assert.deepStrictEqual(mergedLists(lines), expected);
  assert.deepStrictEqual(harnessLists(emptyVariantStore(), FILE, lines), expected, 'with no overlay the lists offered are the merged ones');
  assert.deepStrictEqual(mergedLists([]), SHIPPED_LISTS, 'merging leaves the shipped lists as they stand');
});

test('no list shrinks when the shipped recipe file carries none of the shipped values', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-harness-lists-'));
  const shipped = path.join(dir, 'shipped_recipes.md');
  fs.writeFileSync(shipped, '## Recipes\n\n### Review\n```\nclaude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions;\necho done;\n```\n');
  assert.deepStrictEqual(readHarnessLists(shipped, path.join(dir, 'recipes.md'), path.join(dir, 'variants.json')), SHIPPED_LISTS);
});

test('the overlay is laid over the merged list: a shipped value no line carries is removed and added back, and an added entry follows the merged ones', () => {
  let store = withListValueRemoved(emptyVariantStore(), FILE, [], 'codex', 'model', 'gpt-6-luna');
  assert.deepStrictEqual(store.harnesses, { codex: { removedModels: ['gpt-6-luna'] } }, 'a shipped value is recorded as removed though no line carries it');
  assert.deepStrictEqual(harnessLists(store, FILE, []).codex, { models: [], efforts: ['high'] });
  store = withListValueAdded(store, FILE, [], 'codex', 'model', 'gpt-6-luna');
  assert.deepStrictEqual(store.harnesses, { codex: {} }, 'a shipped value added back needs no entry of its own');
  assert.deepStrictEqual(harnessLists(store, FILE, []).codex, SHIPPED_LISTS.codex);
  assert.deepStrictEqual(
    withListValueAdded(emptyVariantStore(), FILE, [], 'claude', 'effort', 'medium').harnesses,
    { claude: {} },
    'a shipped value needs no entry of its own',
  );
  store = withListValueAdded(emptyVariantStore(), FILE, LINES, 'antigravity', 'model', 'gemini-4-neon');
  store = withListValueRemoved(store, FILE, LINES, 'antigravity', 'effort', 'high');
  assert.deepStrictEqual(store.harnesses, { antigravity: { addedModels: ['gemini-4-neon'], removedEfforts: ['high'] } });
  assert.deepStrictEqual(harnessLists(store, FILE, LINES).antigravity, {
    models: ['claude-opus-5-5', 'gemini-4-argon', 'gemini-4-neon'],
    efforts: ['medium'],
  }, 'the added entry follows the shipped and the derived values, and the removed shipped one leaves the offer');
});

test('an added entry follows the merged ones and a removed one leaves the offer, the overlay kept beside the enabled state', () => {
  let store = withHarnessEnabled(emptyVariantStore(), FILE, 'claude', false);
  store = withListValueAdded(store, FILE, LINES, 'claude', 'model', 'claude-sonnet-5');
  store = withListValueRemoved(store, FILE, LINES, 'claude', 'model', 'sonnet');
  store = withListValueAdded(store, FILE, LINES, 'claude', 'effort', 'low');
  store = withListValueRemoved(store, FILE, LINES, 'claude', 'effort', 'max');
  store = withListValueAdded(store, FILE, LINES, 'codex', 'model', 'gpt-5.5-codex');
  store = withListValueAdded(store, FILE, LINES, 'codex', 'effort', 'low');
  store = withListValueRemoved(store, FILE, LINES, 'codex', 'effort', 'medium');
  assert.deepStrictEqual(store.harnesses, {
    claude: { enabled: false, addedModels: ['claude-sonnet-5'], removedModels: ['sonnet'], addedEfforts: ['low'], removedEfforts: ['max'] },
    codex: { addedModels: ['gpt-5.5-codex'], addedEfforts: ['low'], removedEfforts: ['medium'] },
  });
  assert.deepStrictEqual(harnessLists(store, FILE, LINES), {
    claude: { models: ['fable', 'opus', 'claude-sonnet-5'], efforts: ['xhigh', 'high', 'medium', 'low'] },
    antigravity: { models: ['claude-opus-5-5', 'gemini-4-argon'], efforts: ['high', 'medium'] },
    codex: { models: ['gpt-6-luna', 'gpt-5.5', 'gpt-5.5-mini', 'gpt-5.5-codex'], efforts: ['high', 'xhigh', 'low'] },
  });
  assert.deepStrictEqual(harnessStates(store, FILE), { claude: false, antigravity: true, codex: true, 'claude-desktop': true }, 'the enabled state is kept');
});

test('adding a removed derived entry takes it out of the removed ones, and removing an added entry takes it out of the added ones', () => {
  let store = withListValueRemoved(emptyVariantStore(), FILE, LINES, 'antigravity', 'model', 'gemini-4-argon');
  assert.deepStrictEqual(harnessLists(store, FILE, LINES).antigravity.models, ['claude-opus-5-5']);
  store = withListValueAdded(store, FILE, LINES, 'antigravity', 'model', 'gemini-4-argon');
  assert.deepStrictEqual(store.harnesses, { antigravity: {} }, 'a derived entry added back needs no entry of its own');
  assert.deepStrictEqual(harnessLists(store, FILE, LINES).antigravity.models, ['claude-opus-5-5', 'gemini-4-argon']);
  store = withListValueAdded(store, FILE, LINES, 'antigravity', 'model', 'gemini-4-neon');
  store = withListValueRemoved(store, FILE, LINES, 'antigravity', 'model', 'gemini-4-neon');
  assert.deepStrictEqual(store.harnesses, { antigravity: {} }, 'an added entry removed leaves no removal behind');
  const kept = parseVariantStore(JSON.stringify({ harnesses: { claude: { models: ['opus'], enabled: true }, kept: ['as', 'read'] } }), FILE);
  const edited = withListValueAdded(kept, FILE, LINES, 'claude', 'effort', 'low');
  assert.deepStrictEqual(edited.harnesses, { claude: { models: ['opus'], enabled: true, addedEfforts: ['low'] }, kept: ['as', 'read'] });
  assert.deepStrictEqual(kept.harnesses, { claude: { models: ['opus'], enabled: true }, kept: ['as', 'read'] }, 'the store given is not changed');
});

test('a removed entry stays out of the offer when a line carries it again, and an added one carried by a line is listed once', () => {
  const store = parseVariantStore(JSON.stringify({ harnesses: { claude: { addedModels: ['opus', 'haiku'], removedModels: ['fable'] } } }), FILE);
  assert.deepStrictEqual(harnessLists(store, FILE, LINES).claude.models, ['opus', 'sonnet', 'haiku']);
});

test("an empty entry is refused, and Codex's effort overlay is laid over its merged efforts", () => {
  assert.throws(() => withListValueAdded(emptyVariantStore(), FILE, LINES, 'claude', 'model', ''), /empty model/);
  assert.throws(() => withListValueRemoved(emptyVariantStore(), FILE, LINES, 'codex', 'effort', ''), /empty effort/);
  const store = parseVariantStore(JSON.stringify({ harnesses: { codex: { addedEfforts: ['high', 'xhigh'], removedEfforts: ['medium'] } } }), FILE);
  assert.deepStrictEqual(harnessLists(store, FILE, LINES).codex, { models: ['gpt-6-luna', 'gpt-5.5', 'gpt-5.5-mini'], efforts: ['high', 'xhigh'] });
  assert.deepStrictEqual(
    withListValueAdded(emptyVariantStore(), FILE, LINES, 'codex', 'effort', 'xhigh').harnesses,
    { codex: {} },
    'an effort a Codex line carries needs no entry of its own',
  );
});

test('an overlay field not an array of text is refused, naming the file', () => {
  for (const claude of [{ addedModels: 'opus' }, { removedEfforts: [1] }, { addedEfforts: {} }]) {
    const store = parseVariantStore(JSON.stringify({ harnesses: { claude } }), FILE);
    assert.throws(() => harnessLists(store, FILE, LINES), (error: unknown) => error instanceof VariantStoreError && error.message.includes(FILE));
    assert.throws(() => harnessStates(store, FILE), VariantStoreError);
  }
});

test('the lists merge the shipped ones with the shipped, own, and stored lines, and an edit is written to the variant store file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-harness-lists-'));
  const shipped = path.join(dir, 'shipped_recipes.md');
  const own = path.join(dir, 'recipes.md');
  const storeFile = path.join(dir, '.gurita', 'variants.json');
  fs.writeFileSync(
    shipped,
    '## Recipes\n\n### Review\n```\nclaude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;\n```\n',
  );
  fs.writeFileSync(own, '### Mine\n```\ncodex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5 -c model_reasoning_effort=high;\n```\n');
  fs.mkdirSync(path.dirname(storeFile));
  fs.writeFileSync(
    storeFile,
    JSON.stringify({
      variants: [{ recipe: 'Review', name: 'Agy', lines: ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-neon" --effort xhigh;'] }],
      hidden: [{ recipe: 'Review', name: 'Review', origin: 'shipped' }],
    }),
  );
  assert.deepStrictEqual(readHarnessLists(shipped, own, storeFile), {
    claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
    antigravity: { models: ['claude-opus-5-5', 'gemini-4-neon'], efforts: ['high', 'xhigh'] },
    codex: { models: ['gpt-6-luna', 'gpt-5.5'], efforts: ['high'] },
  }, 'a hidden shipped variant still carries its values');
  assert.deepStrictEqual(readHarnessLists(shipped, path.join(dir, 'missing.md'), storeFile).codex, SHIPPED_LISTS.codex, 'a missing own file holds no line');
  editHarnessList(shipped, own, storeFile, 'antigravity', 'effort', 'add', 'low');
  editHarnessList(shipped, own, storeFile, 'claude', 'model', 'remove', 'fable');
  assert.deepStrictEqual(readHarnessLists(shipped, own, storeFile), {
    claude: { models: ['opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
    antigravity: { models: ['claude-opus-5-5', 'gemini-4-neon'], efforts: ['high', 'xhigh', 'low'] },
    codex: { models: ['gpt-6-luna', 'gpt-5.5'], efforts: ['high'] },
  });
  const written = readVariantStore(storeFile);
  assert.deepStrictEqual(written.harnesses, { antigravity: { addedEfforts: ['low'] }, claude: { removedModels: ['fable'] } });
  assert.strictEqual(written.variants.length, 1, 'the stored variants are kept');
  written.changes.push({ recipe: 'Mine', name: 'default', origin: 'own', lines: [{ skill: 'finish-mission', model: 'gpt-7', on: 'codex' }] });
  writeVariantStore(storeFile, written);
  assert.deepStrictEqual(readHarnessLists(shipped, own, storeFile).codex.models, ['gpt-6-luna', 'gpt-5.5', 'gpt-7'], 'a value only a pick holds is listed, the value of the file beside it');
  assert.deepStrictEqual(
    fs.readFileSync(own, 'utf8'),
    '### Mine\n```\ncodex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5 -c model_reasoning_effort=high;\n```\n',
    'the own recipe file is not written',
  );
});
