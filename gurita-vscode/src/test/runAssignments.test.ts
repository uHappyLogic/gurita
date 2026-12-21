import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Assignment, SHIPPED_DEFAULT, setDefaultAssignment } from '../defaultAssignment';
import { HarnessLists, HarnessStates, harnessStates, setHarnessEnabled } from '../harnessSettings';
import {
  RUN_KEYS,
  RUN_NAMES,
  RunAssignmentError,
  isRunKey,
  pickedRunAssignment,
  readRunAssignment,
  runAssignment,
  setRunAssignment,
  storedRunAssignment,
  withRunAssignment,
} from '../runAssignments';
import { VariantStoreError, emptyVariantStore, parseVariantStore, readVariantStore } from '../variantStore';

// The values of the two runs the extension owns, the run that assigns a mission's tasks and the
// run that writes the assignment guideline, read from and written to the `runAssignments` part of
// the per-user variant store file; the fallback of a run whose values are unset onto the person's
// default task assignment, or the shipped Claude Code, `opus`, `high`; and the picks the Settings
// window's dropdowns make on them.

const FILE = '/home/someone/.gurita/variants.json';

/** A fresh variant store file path under a temporary home, its directory not yet made. */
function storeFile(): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-')), '.gurita', 'variants.json');
}

const ALL_ENABLED: HarnessStates = { claude: true, antigravity: true, codex: true, 'claude-desktop': true };

const LISTS: HarnessLists = {
  claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
  antigravity: { models: ['claude-opus-5-5', 'gemini-4-argon'], efforts: ['low', 'high'] },
  codex: { models: ['gpt-6-luna'], efforts: ['medium'] },
};

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'runAssignments.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('the three runs are the one that assigns a mission\'s tasks, the one that writes the assignment guideline, and the one that trains the principle store', () => {
  assert.deepStrictEqual(RUN_KEYS, ['assign', 'guideline', 'training']);
  assert.deepStrictEqual(RUN_NAMES, { assign: 'Auto-assign', guideline: 'Assignment guideline', training: 'Principle training' });
  assert.ok(isRunKey('assign') && isRunKey('guideline') && isRunKey('training'));
  for (const value of ['default', 'Assign', 'Training', 'train', '', undefined, 3, '__proto__']) {
    assert.ok(!isRunKey(value), JSON.stringify(value));
  }
});

test('while a run\'s values are unset it stands on the shipped Claude Code, opus, high, the person having set no default either', () => {
  for (const run of RUN_KEYS) {
    assert.deepStrictEqual(runAssignment(emptyVariantStore(), FILE, run), { assignment: { harness: 'claude', model: 'opus', effort: 'high' }, source: 'shipped' });
    assert.strictEqual(storedRunAssignment(emptyVariantStore(), FILE, run), undefined);
  }
  const missing = storeFile();
  assert.deepStrictEqual(readRunAssignment(missing, 'assign'), { assignment: SHIPPED_DEFAULT, source: 'shipped' }, 'a missing store file reads the shipped default');
  assert.ok(!fs.existsSync(missing), 'and reading writes nothing');
  const read = runAssignment(emptyVariantStore(), FILE, 'guideline');
  read.assignment.model = 'sonnet';
  assert.strictEqual(runAssignment(emptyVariantStore(), FILE, 'guideline').assignment.model, 'opus', 'each read hands out its own copy of the shipped value');
  const empty = parseVariantStore(JSON.stringify({ runAssignments: {} }), FILE);
  assert.deepStrictEqual(runAssignment(empty, FILE, 'assign').source, 'shipped', 'an empty part sets no run');
});

test("while a run's values are unset it stands on the person's default as it stands when the run reads it, the three taken together", () => {
  const file = storeFile();
  setDefaultAssignment(file, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' });
  for (const run of RUN_KEYS) {
    assert.deepStrictEqual(readRunAssignment(file, run), { assignment: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, source: 'default' });
  }
  setDefaultAssignment(file, { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' });
  assert.deepStrictEqual(
    readRunAssignment(file, 'assign'),
    { assignment: { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' }, source: 'default' },
    'a run started after the default changed reads the default as it now stands',
  );
  assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).runAssignments, undefined, 'following the default writes nothing for the runs');
});

test('once a run\'s three values are set they replace the default for that run alone, the other still following the default', () => {
  const file = storeFile();
  setDefaultAssignment(file, { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' });
  setRunAssignment(file, 'assign', { harness: 'codex', model: 'gpt-6-luna', effort: 'medium' });
  assert.deepStrictEqual(readRunAssignment(file, 'assign'), { assignment: { harness: 'codex', model: 'gpt-6-luna', effort: 'medium' }, source: 'run' });
  assert.deepStrictEqual(readRunAssignment(file, 'guideline'), { assignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, source: 'default' }, 'the other run still follows the default');
  setDefaultAssignment(file, { harness: 'claude', model: 'sonnet', effort: 'medium' });
  assert.deepStrictEqual(readRunAssignment(file, 'assign').assignment, { harness: 'codex', model: 'gpt-6-luna', effort: 'medium' }, 'a later default leaves a set run as it is');
  assert.deepStrictEqual(readRunAssignment(file, 'guideline').assignment, { harness: 'claude', model: 'sonnet', effort: 'medium' }, 'and moves the run that follows it');

  setRunAssignment(file, 'guideline', { harness: 'claude', model: 'fable', effort: 'xhigh' });
  assert.deepStrictEqual(readRunAssignment(file, 'training'), { assignment: { harness: 'claude', model: 'sonnet', effort: 'medium' }, source: 'default' }, 'the training run still follows the default');
  setRunAssignment(file, 'training', { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' });
  assert.deepStrictEqual(readRunAssignment(file, 'training'), { assignment: { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' }, source: 'run' });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
    variants: [],
    hidden: [],
    defaults: [],
    defaultAssignment: { harness: 'claude', model: 'sonnet', effort: 'medium' },
    runAssignments: {
      assign: { harness: 'codex', model: 'gpt-6-luna', effort: 'medium' },
      guideline: { harness: 'claude', model: 'fable', effort: 'xhigh' },
      training: { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' },
    },
  }, "each run's three values are written together as its entry of the runAssignments part, beside the default");
  const store = withRunAssignment(emptyVariantStore(), FILE, 'assign', { harness: 'claude', model: 'opus', effort: 'high' });
  assert.deepStrictEqual(runAssignment(store, FILE, 'assign'), { assignment: { harness: 'claude', model: 'opus', effort: 'high' }, source: 'run' }, 'values set to the shipped default are still the run\'s own');
});

test("a run's values are written beside every other part of the store, kept as read, and a harness switch written beside them keeps them", () => {
  const file = storeFile();
  const kept = {
    variants: [{ recipe: 'Review requirements', name: 'Neon', lines: ['agy -p "/gurita:x" --model "gemini-4-neon" --effort xhigh;'] }],
    hidden: [{ recipe: 'Review requirements', name: 'Claude Code', origin: 'shipped' }],
    defaults: [{ recipe: 'Review requirements', name: 'Neon', origin: 'stored' }],
    harnesses: { antigravity: { enabled: false, addedEfforts: ['low'] }, kept: ['as', 'read'] },
    defaultAssignment: { harness: 'claude', model: 'opus', effort: 'xhigh' },
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...kept, runAssignments: { guideline: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, later: 'kept' } }));
  setRunAssignment(file, 'assign', { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
    ...kept,
    runAssignments: {
      guideline: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
      later: 'kept',
      assign: { harness: 'antigravity', model: 'gemini-4-argon', effort: 'low' },
    },
  });
  setRunAssignment(file, 'assign', { harness: 'claude', model: 'sonnet', effort: 'medium' });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).runAssignments.assign, { harness: 'claude', model: 'sonnet', effort: 'medium' }, 'a second pick replaces the first whole');

  setHarnessEnabled(file, 'codex', false);
  setDefaultAssignment(file, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' });
  const after = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepStrictEqual(after.runAssignments.assign, { harness: 'claude', model: 'sonnet', effort: 'medium' }, 'a harness switch and a default written beside them keep the runs as read');
  assert.deepStrictEqual(after.runAssignments.guideline, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' });
  assert.deepStrictEqual(readVariantStore(file).runAssignments, after.runAssignments);
});

test('a runs part or an entry not in its form is refused naming the file, never filled from the default, while the other run and the rest of the store read as before', () => {
  const part = (value: unknown) => parseVariantStore(JSON.stringify({ harnesses: { antigravity: { enabled: false } }, defaultAssignment: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, runAssignments: value }), FILE);
  for (const [value, cause] of [
    ['claude', /"runAssignments" part that is not an object/],
    [[{ harness: 'claude', model: 'opus', effort: 'high' }], /"runAssignments" part that is not an object/],
  ] as const) {
    for (const run of RUN_KEYS) {
      assert.throws(() => runAssignment(part(value), FILE, run), (error: unknown) => error instanceof VariantStoreError && error.message.includes(FILE) && cause.test(error.message));
    }
  }
  for (const [entry, cause] of [
    ['codex', /"runAssignments" entry "assign" that is not an object/],
    [null, /"runAssignments" entry "assign" that is not an object/],
    [{ harness: 'claude-desktop', model: 'opus', effort: 'high' }, /entry "assign" whose "harness" is not claude, antigravity, or codex/],
    [{ harness: 'agy', model: 'opus', effort: 'high' }, /entry "assign" whose "harness" is not claude, antigravity, or codex/],
    [{ model: 'opus', effort: 'high' }, /entry "assign" whose "harness" is not claude, antigravity, or codex/],
    [{ harness: 'codex' }, /entry "assign" whose "model" is not text or is empty/],
    [{ harness: 'codex', model: 'gpt-6-luna' }, /entry "assign" whose "effort" is not text or is empty/],
    [{ harness: 'claude', model: '', effort: 'high' }, /entry "assign" whose "model" is not text or is empty/],
    [{ harness: 'claude', model: 'opus', effort: 3 }, /entry "assign" whose "effort" is not text or is empty/],
  ] as const) {
    const store = part({ assign: entry, guideline: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' } });
    assert.throws(
      () => runAssignment(store, FILE, 'assign'),
      (error: unknown) => error instanceof VariantStoreError && error.message.includes(FILE) && cause.test(error.message),
      `${JSON.stringify(entry)}: an entry missing a value is refused, never filled from the default`,
    );
    assert.deepStrictEqual(runAssignment(store, FILE, 'guideline'), { assignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, source: 'run' }, 'the other run reads as before');
    assert.deepStrictEqual(harnessStates(store, FILE).antigravity, false, 'the harness part reads as before');
  }
  const unset = part({ guideline: { harness: 'claude', model: 'opus', effort: 'high' } });
  assert.deepStrictEqual(runAssignment(unset, FILE, 'assign'), { assignment: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, source: 'default' }, 'a run with no entry follows the default');
  const broken = parseVariantStore(JSON.stringify({ defaultAssignment: { harness: 'claude-desktop', model: 'opus', effort: 'high' }, runAssignments: { assign: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' } } }), FILE);
  assert.deepStrictEqual(runAssignment(broken, FILE, 'assign').source, 'run', 'a set run reads no default, so a default not in its form leaves it standing');
  assert.throws(() => runAssignment(broken, FILE, 'guideline'), /"defaultAssignment" whose "harness" is not claude, antigravity, or codex/, 'a run following a default not in its form cannot be read');
});

test("a run's values are set only on one of the three CLIs, with a model and an effort that are not empty, and a refused write writes nothing", () => {
  for (const assignment of [
    { harness: 'claude-desktop', model: 'opus', effort: 'high' },
    { harness: 'agy', model: 'opus', effort: 'high' },
    { harness: 'claude', model: '', effort: 'high' },
    { harness: 'codex', model: 'gpt-6-luna', effort: '' },
  ]) {
    assert.throws(() => withRunAssignment(emptyVariantStore(), FILE, 'assign', assignment as Assignment), RunAssignmentError, JSON.stringify(assignment));
  }
  assert.throws(() => withRunAssignment(emptyVariantStore(), FILE, 'default' as 'assign', SHIPPED_DEFAULT), /No run the extension owns is named default/);
  assert.throws(() => withRunAssignment(parseVariantStore(JSON.stringify({ runAssignments: 'x' }), FILE), FILE, 'assign', SHIPPED_DEFAULT), VariantStoreError);
  const file = storeFile();
  assert.throws(() => setRunAssignment(file, 'guideline', { harness: 'claude-desktop', model: 'opus', effort: 'high' } as unknown as Assignment), RunAssignmentError);
  assert.ok(!fs.existsSync(file), 'a refused run value writes nothing');
});

test("a run's harness pick takes an enabled CLI alone, never Claude Desktop, standing on its first listed model and keeping the effort where that harness's list offers it", () => {
  const shipped: Assignment = { ...SHIPPED_DEFAULT };
  assert.deepStrictEqual(pickedRunAssignment(shipped, 'assign', 'harness', 'antigravity', ALL_ENABLED, LISTS), { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' });
  assert.deepStrictEqual(pickedRunAssignment(shipped, 'guideline', 'harness', 'codex', ALL_ENABLED, LISTS), { harness: 'codex', model: 'gpt-6-luna', effort: 'medium' }, "an effort the harness's list lacks gives way to the first listed");
  for (const value of ['claude', 'claude-desktop', 'agy', 'desktop', '']) {
    assert.strictEqual(pickedRunAssignment(shipped, 'assign', 'harness', value, ALL_ENABLED, LISTS), undefined, `a pick of ${JSON.stringify(value)} changes nothing`);
  }
  assert.strictEqual(pickedRunAssignment(shipped, 'assign', 'harness', 'antigravity', { ...ALL_ENABLED, antigravity: false }, LISTS), undefined, 'a disabled harness is not taken');
  assert.throws(() => pickedRunAssignment(shipped, 'assign', 'harness', 'codex', ALL_ENABLED, { ...LISTS, codex: { models: [], efforts: ['high'] } }), /The Codex model list offers no model for the Auto-assign run\./);
  assert.throws(() => pickedRunAssignment(shipped, 'guideline', 'harness', 'codex', ALL_ENABLED, { ...LISTS, codex: { models: ['gpt-6-luna'], efforts: [] } }), /The Codex effort list offers no effort for the Assignment guideline run\./);
});

test("a run's model or effort pick takes a value of the standing harness's lists alone, while it is enabled, so the run's values are always picked from the lists", () => {
  const shipped: Assignment = { ...SHIPPED_DEFAULT };
  assert.deepStrictEqual(pickedRunAssignment(shipped, 'assign', 'model', 'sonnet', ALL_ENABLED, LISTS), { harness: 'claude', model: 'sonnet', effort: 'high' });
  assert.deepStrictEqual(pickedRunAssignment(shipped, 'guideline', 'effort', 'xhigh', ALL_ENABLED, LISTS), { harness: 'claude', model: 'opus', effort: 'xhigh' });
  assert.strictEqual(pickedRunAssignment(shipped, 'assign', 'model', 'opus', ALL_ENABLED, LISTS), undefined, 'the value standing changes nothing');
  assert.strictEqual(pickedRunAssignment(shipped, 'assign', 'model', 'gpt-6-luna', ALL_ENABLED, LISTS), undefined, "another harness's model is not taken");
  assert.strictEqual(pickedRunAssignment(shipped, 'assign', 'effort', 'low', ALL_ENABLED, LISTS), undefined, "another harness's effort is not taken");
  assert.strictEqual(pickedRunAssignment(shipped, 'assign', 'model', 'sonnet', { ...ALL_ENABLED, claude: false }, LISTS), undefined, 'nothing is picked on a disabled harness');
  assert.deepStrictEqual(
    pickedRunAssignment({ harness: 'claude', model: 'haiku', effort: 'max' }, 'assign', 'effort', 'medium', ALL_ENABLED, LISTS),
    { harness: 'claude', model: 'fable', effort: 'medium' },
    'a default value the lists no longer hold gives way to the first listed when a run takes it',
  );
  assert.deepStrictEqual(
    pickedRunAssignment({ harness: 'claude', model: 'haiku', effort: 'max' }, 'guideline', 'model', 'opus', ALL_ENABLED, LISTS),
    { harness: 'claude', model: 'opus', effort: 'xhigh' },
  );
});
