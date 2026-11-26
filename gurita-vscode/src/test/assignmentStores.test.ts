import { test } from 'node:test';
import * as assert from 'node:assert';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  AssignmentStoreError,
  KEPT_RESULTS_KEY,
  KeptResult,
  SAVED_PICKS_KEY,
  SavedPick,
  WorkspaceStorage,
  briefHash,
  keepResult,
  keptResult,
  makeKeptResult,
  makeSavedPick,
  readKeptResults,
  readSavedPicks,
  removeKeptResult,
  removeSavedPick,
  savePick,
  savedPick,
  storedKeptResults,
  storedSavedPicks,
  withKeptResult,
  withSavedPick,
  withoutKeptResult,
  withoutSavedPick,
} from '../assignmentStores';
import { ALTERNATIVE_SELECTIONS_KEY, PROJECT_SELECTIONS_KEY, SELECTIONS_KEY } from '../selections';

// The two stores of per-task assignment in the project's `workspaceState`: the saved picks, made by
// hand, and the kept auto-assign results, each written, read back, replaced, and removed through a
// stand-in for `workspaceState` that keeps what it is handed as JSON, as VS Code's does, and each
// read over a stored value not in form.

const ALPHA = 'gurita-vscode/mission_alpha/';
const BETA = 'mission_beta/';

const TASK = { title: 'Store Saved Picks', brief: 'Add the two stores.\n\nVerified by unit tests.' };
const OTHER = { title: 'Resolve Assignments', brief: 'Read the stores in order.' };

const MOMENT = new Date(Date.UTC(2026, 10, 26, 21, 4, 5, 678));
const LATER = new Date(Date.UTC(2026, 10, 27, 8, 0, 0, 0));

/** A stand-in for the project's `workspaceState`: each value kept as its JSON, as VS Code keeps it, by key. */
class Storage implements WorkspaceStorage {
  readonly values = new Map<string, unknown>();
  get(key: string): unknown {
    return this.values.get(key);
  }
  update(key: string, value: unknown): Promise<void> {
    this.values.set(key, JSON.parse(JSON.stringify(value)));
    return Promise.resolve();
  }
}

function pickOn(task: { title: string; brief: string }, moment = MOMENT): SavedPick {
  return makeSavedPick(task, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, { harness: 'claude', model: 'opus', effort: 'high', source: 'default' }, moment);
}

test('the module imports nothing from vscode and writes no file, neither into the project nor into the variant store', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'assignmentStores.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
  assert.doesNotMatch(source, /['"](node:)?fs['"]|['"]\.\/variantStore['"]/, 'it imports neither the file system nor the variant store file');
});

/** VS Code's `workspaceState` is a `WorkspaceStorage` as it stands, which this compiles only while it holds. */
function asStorage(state: import('vscode').Memento): WorkspaceStorage {
  return state;
}

test('the two stores stand under keys of their own beside the three of remembered variant selections', () => {
  assert.strictEqual(typeof asStorage, 'function');
  assert.strictEqual(SAVED_PICKS_KEY, 'gurita.savedPicks');
  assert.strictEqual(KEPT_RESULTS_KEY, 'gurita.keptAutoAssignResults');
  const keys = [SAVED_PICKS_KEY, KEPT_RESULTS_KEY, SELECTIONS_KEY, PROJECT_SELECTIONS_KEY, ALTERNATIVE_SELECTIONS_KEY];
  assert.strictEqual(new Set(keys).size, 5, 'no two keys are the same');
});

test('a saved pick is written to workspaceState and read back whole, holding the task as it stood, the pick, the assignment it replaced, and its moment', async () => {
  const storage = new Storage();
  assert.deepStrictEqual(storedSavedPicks(storage), {}, 'an empty workspaceState holds no pick');
  const pick = pickOn(TASK);
  await savePick(storage, ALPHA, pick);
  assert.deepStrictEqual([...storage.values.keys()], [SAVED_PICKS_KEY], 'only the key of the saved picks is written');
  const stored = storage.values.get(SAVED_PICKS_KEY) as Record<string, Record<string, Record<string, unknown>>>;
  assert.deepStrictEqual(Object.keys(stored), [ALPHA]);
  assert.deepStrictEqual(Object.keys(stored[ALPHA]), [TASK.title], 'the pick is tied to its mission path and task title');
  assert.deepStrictEqual(
    Object.keys(stored[ALPHA][TASK.title]).sort(),
    ['brief', 'effort', 'harness', 'model', 'pickedAt', 'replaced', 'title'],
    'it holds no guideline version and no reason',
  );
  assert.deepStrictEqual(Object.keys(stored[ALPHA][TASK.title].replaced as object).sort(), ['effort', 'harness', 'model', 'source']);
  assert.deepStrictEqual(savedPick(storedSavedPicks(storage), ALPHA, TASK.title), {
    title: 'Store Saved Picks',
    brief: 'Add the two stores.\n\nVerified by unit tests.',
    harness: 'codex',
    model: 'gpt-6-luna',
    effort: 'high',
    replaced: { harness: 'claude', model: 'opus', effort: 'high', source: 'default' },
    pickedAt: '2026-11-26T21:04:05.678Z',
  });
  assert.strictEqual(savedPick(storedSavedPicks(storage), ALPHA, OTHER.title), undefined, 'another task of the mission has none');
  assert.strictEqual(savedPick(storedSavedPicks(storage), BETA, TASK.title), undefined, 'nor does the same title on another mission');
});

test("a pick's moment is the ISO 8601 UTC timestamp of when it was made, whatever the offset the moment was given in", () => {
  assert.strictEqual(pickOn(TASK, new Date('2026-11-26T22:04:05.678+01:00')).pickedAt, '2026-11-26T21:04:05.678Z');
  assert.match(pickOn(TASK, new Date()).pickedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
});

test('a second pick on a task replaces the first, recording the assignment it replaced, and leaves every other pick as it stood', async () => {
  const storage = new Storage();
  await savePick(storage, ALPHA, pickOn(TASK));
  await savePick(storage, ALPHA, pickOn(OTHER));
  await savePick(storage, BETA, pickOn(TASK));
  const second = makeSavedPick(
    { title: TASK.title, brief: 'Add the two stores, revised.' },
    { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' },
    { harness: 'codex', model: 'gpt-6-luna', effort: 'medium', source: 'auto-assign' },
    LATER,
  );
  await savePick(storage, ALPHA, second);
  const picks = storedSavedPicks(storage);
  assert.deepStrictEqual(Object.keys(picks[ALPHA]), [TASK.title, OTHER.title], 'the task keeps one pick, in its place');
  assert.deepStrictEqual(savedPick(picks, ALPHA, TASK.title), {
    title: 'Store Saved Picks',
    brief: 'Add the two stores, revised.',
    harness: 'antigravity',
    model: 'claude-opus-5-5',
    effort: 'high',
    replaced: { harness: 'codex', model: 'gpt-6-luna', effort: 'medium', source: 'auto-assign' },
    pickedAt: '2026-11-27T08:00:00.000Z',
  });
  assert.deepStrictEqual(savedPick(picks, ALPHA, OTHER.title), pickOn(OTHER));
  assert.deepStrictEqual(savedPick(picks, BETA, TASK.title), pickOn(TASK), 'the same title on another mission keeps its own pick');
});

test('a removed pick leaves no trace, its mission map going with its last pick, and removing a pick that is not there changes nothing', async () => {
  const storage = new Storage();
  await savePick(storage, ALPHA, pickOn(TASK));
  await savePick(storage, ALPHA, pickOn(OTHER));
  await savePick(storage, BETA, pickOn(TASK));
  await removeSavedPick(storage, ALPHA, TASK.title);
  assert.deepStrictEqual(storage.values.get(SAVED_PICKS_KEY), { [ALPHA]: { [OTHER.title]: pickOn(OTHER) }, [BETA]: { [TASK.title]: pickOn(TASK) } });
  await removeSavedPick(storage, ALPHA, TASK.title);
  await removeSavedPick(storage, 'mission_gamma/', TASK.title);
  assert.deepStrictEqual(storage.values.get(SAVED_PICKS_KEY), { [ALPHA]: { [OTHER.title]: pickOn(OTHER) }, [BETA]: { [TASK.title]: pickOn(TASK) } });
  await removeSavedPick(storage, ALPHA, OTHER.title);
  await removeSavedPick(storage, BETA, TASK.title);
  assert.deepStrictEqual(storage.values.get(SAVED_PICKS_KEY), {}, 'no title and no mission path of a removed pick stays stored');
  assert.strictEqual(storage.values.has(KEPT_RESULTS_KEY), false, 'the kept results are not touched');
});

test("a kept auto-assign result is written to workspaceState and read back, holding the named harness, model, and effort and the brief's hash", async () => {
  const storage = new Storage();
  assert.deepStrictEqual(storedKeptResults(storage), {}, 'an empty workspaceState holds no result');
  await keepResult(storage, ALPHA, TASK.title, makeKeptResult({ harness: 'claude', model: 'sonnet', effort: 'medium' }, TASK.brief));
  assert.deepStrictEqual([...storage.values.keys()], [KEPT_RESULTS_KEY], 'only the key of the kept results is written');
  const expectedHash = createHash('sha256').update(TASK.brief, 'utf8').digest('hex');
  assert.deepStrictEqual(storage.values.get(KEPT_RESULTS_KEY), {
    [ALPHA]: { [TASK.title]: { harness: 'claude', model: 'sonnet', effort: 'medium', briefHash: expectedHash } },
  }, 'keyed by mission path and task, it holds no guideline version and no reason');
  assert.deepStrictEqual(keptResult(storedKeptResults(storage), ALPHA, TASK.title), { harness: 'claude', model: 'sonnet', effort: 'medium', briefHash: expectedHash });
  assert.strictEqual(keptResult(storedKeptResults(storage), ALPHA, OTHER.title), undefined);
  assert.strictEqual(keptResult(storedKeptResults(storage), BETA, TASK.title), undefined);
});

test("the brief's hash is its SHA-256 as lowercase hex, the same for the same brief and another for a changed one", () => {
  assert.strictEqual(briefHash(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.strictEqual(briefHash(TASK.brief), briefHash(`${TASK.brief}`));
  assert.notStrictEqual(briefHash(TASK.brief), briefHash(`${TASK.brief} `));
  assert.match(briefHash('Zażółć gęślą jaźń'), /^[0-9a-f]{64}$/);
});

test('a later auto-assign result replaces the earlier one, and a removed result goes with its mission map once it holds none', async () => {
  const storage = new Storage();
  await keepResult(storage, ALPHA, TASK.title, makeKeptResult({ harness: 'claude', model: 'sonnet', effort: 'medium' }, TASK.brief));
  await keepResult(storage, ALPHA, OTHER.title, makeKeptResult({ harness: 'claude', model: 'opus', effort: 'high' }, OTHER.brief));
  await keepResult(storage, ALPHA, TASK.title, makeKeptResult({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'A changed brief.'));
  const results = storedKeptResults(storage);
  assert.deepStrictEqual(Object.keys(results[ALPHA]), [TASK.title, OTHER.title]);
  assert.deepStrictEqual(keptResult(results, ALPHA, TASK.title), { harness: 'codex', model: 'gpt-6-luna', effort: 'high', briefHash: briefHash('A changed brief.') });
  assert.deepStrictEqual(keptResult(results, ALPHA, OTHER.title), { harness: 'claude', model: 'opus', effort: 'high', briefHash: briefHash(OTHER.brief) });
  await removeKeptResult(storage, ALPHA, TASK.title);
  assert.strictEqual(keptResult(storedKeptResults(storage), ALPHA, TASK.title), undefined);
  assert.deepStrictEqual(keptResult(storedKeptResults(storage), ALPHA, OTHER.title), { harness: 'claude', model: 'opus', effort: 'high', briefHash: briefHash(OTHER.brief) });
  await removeKeptResult(storage, ALPHA, OTHER.title);
  assert.deepStrictEqual(storage.values.get(KEPT_RESULTS_KEY), {});
  assert.strictEqual(storage.values.has(SAVED_PICKS_KEY), false, 'the saved picks are not touched');
});

test('the saved picks are read over a stored value not in form, every entry not in form passed over and every field beyond the form dropped', () => {
  for (const value of [undefined, null, 'picks', 3, [], [{ [TASK.title]: pickOn(TASK) }]]) {
    assert.deepStrictEqual(readSavedPicks(value), {}, `${JSON.stringify(value)} holds no pick`);
  }
  const good = JSON.parse(JSON.stringify(pickOn(TASK))) as Record<string, unknown>;
  const broken = (change: Record<string, unknown>): Record<string, unknown> => ({ ...good, ...change });
  const stored = {
    [ALPHA]: {
      [TASK.title]: { ...good, reason: 'it is a parser', guidelineVersion: 'abc1234', replaced: { ...(good.replaced as object), reason: 'none' } },
      'Title Not Its Own': good,
      'Desktop': broken({ title: 'Desktop', harness: 'claude-desktop' }),
      'Command Word': broken({ title: 'Command Word', harness: 'agy' }),
      'Empty Model': broken({ title: 'Empty Model', model: '' }),
      'Numeric Effort': broken({ title: 'Numeric Effort', effort: 3 }),
      'No Brief': broken({ title: 'No Brief', brief: undefined }),
      'No Replaced': broken({ title: 'No Replaced', replaced: undefined }),
      'Replaced By Pick': broken({ title: 'Replaced By Pick', replaced: { harness: 'claude', model: 'opus', effort: 'high', source: 'pick' } }),
      'Replaced Desktop': broken({ title: 'Replaced Desktop', replaced: { harness: 'claude-desktop', model: 'opus', effort: 'high', source: 'default' } }),
      'Offset Moment': broken({ title: 'Offset Moment', pickedAt: '2026-11-26T22:04:05.678+01:00' }),
      'Date Only': broken({ title: 'Date Only', pickedAt: '2026-11-26' }),
      'No Such Day': broken({ title: 'No Such Day', pickedAt: '2026-02-30T10:00:00.000Z' }),
      'Epoch Number': broken({ title: 'Epoch Number', pickedAt: MOMENT.getTime() }),
      'Not An Object': 'codex gpt-6-luna high',
      '': broken({ title: '' }),
    },
    [BETA]: 'not a map',
    'mission_gamma/': [good],
    'mission_delta/': { 'Only Broken': broken({ title: 'Only Broken', harness: undefined }) },
  };
  const picks = readSavedPicks(JSON.parse(JSON.stringify(stored)));
  assert.deepStrictEqual(picks, { [ALPHA]: { [TASK.title]: pickOn(TASK) } }, 'only the pick in form is read, its reason and guideline version left behind');
});

test('the kept results are read over a stored value not in form, every entry not in form passed over and every field beyond the form dropped', () => {
  for (const value of [undefined, null, 'results', 3, [], [{}]]) {
    assert.deepStrictEqual(readKeptResults(value), {}, `${JSON.stringify(value)} holds no result`);
  }
  const good = { ...makeKeptResult({ harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, TASK.brief) };
  const stored = {
    [ALPHA]: {
      [TASK.title]: { ...good, guidelineVersion: 'abc1234', reason: 'the guideline says so' },
      'Desktop': { ...good, harness: 'claude-desktop' },
      'Empty Effort': { ...good, effort: '' },
      'No Model': { ...good, model: undefined },
      'Short Hash': { ...good, briefHash: 'abc123' },
      'Upper Hash': { ...good, briefHash: good.briefHash.toUpperCase() },
      'Brief Itself': { ...good, briefHash: TASK.brief },
      'Not An Object': ['claude', 'opus', 'high'],
    },
    [BETA]: null,
    'mission_gamma/': { 'Only Broken': { ...good, briefHash: undefined } },
  };
  const results = readKeptResults(JSON.parse(JSON.stringify(stored)));
  assert.deepStrictEqual(results, { [ALPHA]: { [TASK.title]: good } }, 'only the result in form is read, its guideline version and reason left behind');
});

test('a store whose stored value is not in form is written over with its entries in form and the new one, never refused', async () => {
  const storage = new Storage();
  const good = JSON.parse(JSON.stringify(pickOn(OTHER))) as Record<string, unknown>;
  await storage.update(SAVED_PICKS_KEY, { [ALPHA]: { [OTHER.title]: good, Broken: { ...good, title: 'Broken', harness: 'gemini' } }, [BETA]: 7 });
  await savePick(storage, ALPHA, pickOn(TASK));
  assert.deepStrictEqual(storage.values.get(SAVED_PICKS_KEY), { [ALPHA]: { [OTHER.title]: pickOn(OTHER), [TASK.title]: pickOn(TASK) } });
  await storage.update(KEPT_RESULTS_KEY, 'not a map');
  const result = makeKeptResult({ harness: 'claude', model: 'opus', effort: 'xhigh' }, TASK.brief);
  await keepResult(storage, ALPHA, TASK.title, result);
  assert.deepStrictEqual(storage.values.get(KEPT_RESULTS_KEY), { [ALPHA]: { [TASK.title]: result } });
});

test('a write refuses a pick or a result not in form and leaves the store as it stood', async () => {
  const storage = new Storage();
  await savePick(storage, ALPHA, pickOn(TASK));
  const before = storage.values.get(SAVED_PICKS_KEY);
  const desktop = { ...pickOn(OTHER), harness: 'claude-desktop' } as unknown as SavedPick;
  await assert.rejects(savePick(storage, ALPHA, desktop), AssignmentStoreError);
  assert.throws(() => withSavedPick({}, ALPHA, { ...pickOn(OTHER), model: '' }), AssignmentStoreError);
  assert.throws(() => withSavedPick({}, ALPHA, { ...pickOn(OTHER), pickedAt: 'yesterday' }), AssignmentStoreError);
  assert.throws(() => withSavedPick({}, ALPHA, { ...pickOn(OTHER), title: '' }), AssignmentStoreError);
  assert.throws(
    () => withSavedPick({}, ALPHA, { ...pickOn(OTHER), replaced: { harness: 'claude', model: 'opus', effort: 'high', source: 'pick' as 'default' } }),
    AssignmentStoreError,
  );
  assert.deepStrictEqual(storage.values.get(SAVED_PICKS_KEY), before);
  const result = makeKeptResult({ harness: 'claude', model: 'opus', effort: 'high' }, TASK.brief);
  assert.throws(() => withKeptResult({}, ALPHA, TASK.title, { ...result, briefHash: 'abc' }), AssignmentStoreError);
  assert.throws(() => withKeptResult({}, ALPHA, TASK.title, { ...result, effort: '' }), AssignmentStoreError);
  assert.throws(() => withKeptResult({}, ALPHA, '', result), AssignmentStoreError);
  await assert.rejects(keepResult(storage, ALPHA, TASK.title, { ...result, harness: 'agy' } as unknown as KeptResult), AssignmentStoreError);
  assert.strictEqual(storage.values.has(KEPT_RESULTS_KEY), false);
});

test('a write keeps only the fields of its form, so nothing beyond them reaches workspaceState', async () => {
  const storage = new Storage();
  const extra = { ...pickOn(TASK), reason: 'it is a parser', guidelineVersion: 'abc1234' } as SavedPick;
  await savePick(storage, ALPHA, extra);
  assert.deepStrictEqual(storage.values.get(SAVED_PICKS_KEY), { [ALPHA]: { [TASK.title]: pickOn(TASK) } });
  const result = { ...makeKeptResult({ harness: 'claude', model: 'opus', effort: 'high' }, TASK.brief), guidelineVersion: 'abc1234' } as KeptResult;
  await keepResult(storage, ALPHA, TASK.title, result);
  assert.deepStrictEqual(storage.values.get(KEPT_RESULTS_KEY), { [ALPHA]: { [TASK.title]: makeKeptResult({ harness: 'claude', model: 'opus', effort: 'high' }, TASK.brief) } });
});

test('titles and mission paths are kept as own entries whatever text they hold, __proto__ included', () => {
  const proto = { title: '__proto__', brief: 'A task with an awkward title.' };
  const picks = withSavedPick({}, '__proto__', pickOn(proto));
  assert.deepStrictEqual(savedPick(readSavedPicks(JSON.parse(JSON.stringify(picks))), '__proto__', '__proto__'), pickOn(proto));
  assert.strictEqual(savedPick({}, ALPHA, 'toString'), undefined, 'an inherited name is no pick');
  assert.deepStrictEqual(withoutSavedPick(picks, '__proto__', '__proto__'), {});
  const result = makeKeptResult({ harness: 'claude', model: 'opus', effort: 'high' }, proto.brief);
  const results = withKeptResult({}, ALPHA, 'constructor', result);
  assert.deepStrictEqual(keptResult(readKeptResults(JSON.parse(JSON.stringify(results))), ALPHA, 'constructor'), result);
  assert.strictEqual(keptResult({}, ALPHA, 'hasOwnProperty'), undefined);
  assert.deepStrictEqual(withoutKeptResult(results, ALPHA, 'constructor'), {});
});
