import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  Assignment,
  DefaultAssignmentError,
  SHIPPED_DEFAULT,
  defaultAssignment,
  pickedDefault,
  readDefaultAssignment,
  setDefaultAssignment,
  storedDefault,
  withDefaultAssignment,
} from '../defaultAssignment';
import { HarnessLists, HarnessStates, harnessStates, setHarnessEnabled } from '../harnessSettings';
import { VariantStoreError, emptyVariantStore, parseVariantStore, readVariantStore } from '../variantStore';

// The person's default task assignment, read from and written to the `defaultAssignment` part of
// the per-user variant store file, with the shipped Claude Code, `opus`, `high` standing while the
// person has set none, and the picks the Settings window's dropdowns make on it.

const FILE = '/home/someone/.gurita/variants.json';

/** A fresh variant store file path under a temporary home, its directory not yet made. */
function storeFile(): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-default-')), '.gurita', 'variants.json');
}

const ALL_ENABLED: HarnessStates = { claude: true, antigravity: true, codex: true, 'claude-desktop': true };

const LISTS: HarnessLists = {
  claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
  antigravity: { models: ['claude-opus-5-5', 'gemini-4-argon'], efforts: ['low', 'high'] },
  codex: { models: ['gpt-6-luna'], efforts: ['medium'] },
};

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'defaultAssignment.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('the shipped default is Claude Code, opus, high, and it stands while the store holds no default of the person', () => {
  assert.deepStrictEqual(SHIPPED_DEFAULT, { harness: 'claude', model: 'opus', effort: 'high' });
  assert.ok(Object.isFrozen(SHIPPED_DEFAULT), 'the shipped value cannot be changed in place');
  assert.deepStrictEqual(defaultAssignment(emptyVariantStore(), FILE), { assignment: { harness: 'claude', model: 'opus', effort: 'high' }, set: false });
  assert.strictEqual(storedDefault(emptyVariantStore(), FILE), undefined);
  const other = parseVariantStore(JSON.stringify({ harnesses: { claude: { enabled: false }, codex: { addedModels: ['gpt-5.5'] } }, variants: [] }), FILE);
  assert.deepStrictEqual(defaultAssignment(other, FILE), { assignment: SHIPPED_DEFAULT, set: false }, 'the harness part sets no default, a disabled Claude Code included');
  const missing = storeFile();
  assert.deepStrictEqual(readDefaultAssignment(missing), { assignment: SHIPPED_DEFAULT, set: false }, 'a missing store file reads the shipped default');
  assert.ok(!fs.existsSync(missing), 'and reading writes nothing');
  const read = defaultAssignment(emptyVariantStore(), FILE);
  read.assignment.model = 'sonnet';
  assert.strictEqual(defaultAssignment(emptyVariantStore(), FILE).assignment.model, 'opus', 'each read hands out its own copy of the shipped value');
});

test("a default the person sets is written to the store's defaultAssignment part whole and read back, every other part kept as read", () => {
  const file = storeFile();
  setDefaultAssignment(file, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
    variants: [],
    hidden: [],
    defaults: [],
    defaultAssignment: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
  }, "the store file and its directory are made, holding the three values together");
  assert.deepStrictEqual(readDefaultAssignment(file), { assignment: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, set: true });

  const kept = {
    variants: [{ recipe: 'Review requirements', name: 'Neon', lines: ['agy -p "/gurita:x" --model "gemini-4-neon" --effort xhigh;'] }],
    hidden: [{ recipe: 'Review requirements', name: 'Claude Code', origin: 'shipped' }],
    defaults: [{ recipe: 'Review requirements', name: 'Neon', origin: 'stored' }],
    harnesses: { antigravity: { enabled: false, addedEfforts: ['low'] }, kept: ['as', 'read'] },
  };
  fs.writeFileSync(file, JSON.stringify({ ...kept, defaultAssignment: { harness: 'claude', model: 'opus', effort: 'high' } }));
  setDefaultAssignment(file, { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { ...kept, defaultAssignment: { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' } }, 'a second pick replaces the first whole');
  assert.deepStrictEqual(readDefaultAssignment(file).assignment, { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' });

  setHarnessEnabled(file, 'codex', false);
  const after = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepStrictEqual(after.defaultAssignment, { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' }, 'a harness switch written beside it keeps the default as read');
  assert.deepStrictEqual(after.harnesses.codex, { enabled: false });
  assert.deepStrictEqual(readVariantStore(file).defaultAssignment, { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' });

  const store = withDefaultAssignment(emptyVariantStore(), { harness: 'claude', model: 'sonnet', effort: 'medium' });
  assert.deepStrictEqual(defaultAssignment(store, FILE), { assignment: { harness: 'claude', model: 'sonnet', effort: 'medium' }, set: true }, 'a default the person sets to the shipped harness is still theirs');
});

test('a default part not in its form is refused naming the file, while the rest of the store reads as before', () => {
  for (const [part, cause] of [
    ['claude', /"defaultAssignment" part that is not an object/],
    [['claude', 'opus', 'high'], /"defaultAssignment" part that is not an object/],
    [{ harness: 'claude-desktop', model: 'opus', effort: 'high' }, /"harness" is not claude, antigravity, or codex/],
    [{ harness: 'agy', model: 'opus', effort: 'high' }, /"harness" is not claude, antigravity, or codex/],
    [{ model: 'opus', effort: 'high' }, /"harness" is not claude, antigravity, or codex/],
    [{ harness: 'claude', effort: 'high' }, /"model" is not text or is empty/],
    [{ harness: 'claude', model: '', effort: 'high' }, /"model" is not text or is empty/],
    [{ harness: 'claude', model: 'opus', effort: 3 }, /"effort" is not text or is empty/],
  ] as const) {
    const store = parseVariantStore(JSON.stringify({ harnesses: { antigravity: { enabled: false } }, defaultAssignment: part }), FILE);
    assert.throws(() => defaultAssignment(store, FILE), (error: unknown) => error instanceof VariantStoreError && error.message.includes(FILE) && cause.test(error.message), JSON.stringify(part));
    assert.deepStrictEqual(harnessStates(store, FILE).antigravity, false, 'the harness part reads as before');
  }
});

test('a default is set only on one of the three CLIs, with a model and an effort that are not empty', () => {
  for (const assignment of [
    { harness: 'claude-desktop', model: 'opus', effort: 'high' },
    { harness: 'claude', model: '', effort: 'high' },
    { harness: 'codex', model: 'gpt-6-luna', effort: '' },
  ]) {
    assert.throws(() => withDefaultAssignment(emptyVariantStore(), assignment as Assignment), DefaultAssignmentError);
  }
  const file = storeFile();
  assert.throws(() => setDefaultAssignment(file, { harness: 'claude-desktop', model: 'opus', effort: 'high' } as unknown as Assignment), DefaultAssignmentError);
  assert.ok(!fs.existsSync(file), 'a refused default writes nothing');
});

test("a harness pick takes an enabled CLI alone, standing on its first listed model and keeping the effort where that harness's list offers it", () => {
  const shipped: Assignment = { ...SHIPPED_DEFAULT };
  assert.deepStrictEqual(pickedDefault(shipped, 'harness', 'antigravity', ALL_ENABLED, LISTS), { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, 'the effort high is kept');
  assert.deepStrictEqual(pickedDefault(shipped, 'harness', 'codex', ALL_ENABLED, LISTS), { harness: 'codex', model: 'gpt-6-luna', effort: 'medium' }, "an effort the harness's list lacks gives way to the first listed");
  assert.deepStrictEqual(pickedDefault({ harness: 'codex', model: 'gpt-6-luna', effort: 'medium' }, 'harness', 'claude', ALL_ENABLED, LISTS), { harness: 'claude', model: 'fable', effort: 'medium' });
  for (const value of ['claude', 'claude-desktop', 'agy', 'desktop', '']) {
    assert.strictEqual(pickedDefault(shipped, 'harness', value, ALL_ENABLED, LISTS), undefined, `a pick of ${JSON.stringify(value)} changes nothing`);
  }
  assert.strictEqual(pickedDefault(shipped, 'harness', 'antigravity', { ...ALL_ENABLED, antigravity: false }, LISTS), undefined, 'a disabled harness is not taken');
  assert.deepStrictEqual(
    pickedDefault(shipped, 'harness', 'codex', { ...ALL_ENABLED, claude: false }, LISTS),
    { harness: 'codex', model: 'gpt-6-luna', effort: 'medium' },
    'a default standing on a disabled harness moves onto an enabled one',
  );
  assert.throws(() => pickedDefault(shipped, 'harness', 'codex', ALL_ENABLED, { ...LISTS, codex: { models: [], efforts: ['high'] } }), /Codex model list offers no model/);
  assert.throws(() => pickedDefault(shipped, 'harness', 'codex', ALL_ENABLED, { ...LISTS, codex: { models: ['gpt-6-luna'], efforts: [] } }), /Codex effort list offers no effort/);
});

test("a model or effort pick takes a value of the default harness's lists alone, while that harness is enabled", () => {
  const shipped: Assignment = { ...SHIPPED_DEFAULT };
  assert.deepStrictEqual(pickedDefault(shipped, 'model', 'sonnet', ALL_ENABLED, LISTS), { harness: 'claude', model: 'sonnet', effort: 'high' });
  assert.deepStrictEqual(pickedDefault(shipped, 'effort', 'xhigh', ALL_ENABLED, LISTS), { harness: 'claude', model: 'opus', effort: 'xhigh' });
  assert.strictEqual(pickedDefault(shipped, 'model', 'opus', ALL_ENABLED, LISTS), undefined, 'the value standing changes nothing');
  assert.strictEqual(pickedDefault(shipped, 'model', 'gpt-6-luna', ALL_ENABLED, LISTS), undefined, "another harness's model is not taken");
  assert.strictEqual(pickedDefault(shipped, 'effort', 'low', ALL_ENABLED, LISTS), undefined, "another harness's effort is not taken");
  assert.strictEqual(pickedDefault(shipped, 'model', 'sonnet', { ...ALL_ENABLED, claude: false }, LISTS), undefined, 'nothing is picked on a disabled harness');
  assert.strictEqual(pickedDefault(shipped, 'effort', 'xhigh', { ...ALL_ENABLED, claude: false }, LISTS), undefined);
  assert.deepStrictEqual(
    pickedDefault({ harness: 'codex', model: 'gpt-5.5', effort: 'medium' }, 'effort', 'medium', ALL_ENABLED, LISTS),
    undefined,
    'the effort standing changes nothing, whatever the model',
  );
  assert.deepStrictEqual(
    pickedDefault({ harness: 'codex', model: 'gpt-5.5', effort: 'max' }, 'effort', 'medium', ALL_ENABLED, LISTS),
    { harness: 'codex', model: 'gpt-5.5', effort: 'medium' },
    'a value the lists no longer hold stands until another is picked, and nothing checks the model against the effort',
  );
});
