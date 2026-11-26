import { test } from 'node:test';
import * as assert from 'node:assert';
import { makeSavedPick, withSavedPick } from '../assignmentStores';
import { Assignment, SHIPPED_DEFAULT } from '../defaultAssignment';
import { HarnessLists, HarnessStates } from '../harnessSettings';
import { TaskAssignment } from '../taskAssignments';
import { TaskPickError, carriesPick, isPickKind, pickOffer, pickedAssignment, replacedBy, standingValues } from '../taskPicks';

// A pick made by hand on a remaining task's row: what its control offers, the assignment a pick of
// each kind sets on the values the row stands on, what the saved pick records as the assignment
// it replaced, and whether a task carries a pick, over fixture harness states, lists, and stores.

const MISSION = 'gurita-vscode/mission_alpha/';

const LISTS: HarnessLists = {
  claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
  antigravity: { models: ['claude-opus-5-5'], efforts: ['high'] },
  codex: { models: ['gpt-6-luna'], efforts: ['high', 'low'] },
};

const ENABLED: HarnessStates = { claude: true, antigravity: true, codex: true, 'claude-desktop': true };

const DEFAULT: Assignment = { ...SHIPPED_DEFAULT };

/** A row applying `values` from `source`. */
function row(values: Assignment, source: 'pick' | 'auto-assign' | 'default', title = 'A Task'): TaskAssignment {
  return { title, state: 'assigned', assignment: { ...values, source }, earlierBrief: false };
}

test('a pick control offers the enabled Claude Code, Antigravity, and Codex in order with their whole lists, never Claude Desktop', () => {
  assert.deepStrictEqual(pickOffer(ENABLED, LISTS), [
    { harness: 'claude', models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
    { harness: 'antigravity', models: ['claude-opus-5-5'], efforts: ['high'] },
    { harness: 'codex', models: ['gpt-6-luna'], efforts: ['high', 'low'] },
  ]);
  assert.deepStrictEqual(
    pickOffer({ ...ENABLED, antigravity: false }, LISTS).map((each) => each.harness),
    ['claude', 'codex'],
    'a disabled harness is not offered',
  );
  assert.ok(isPickKind('harness') && isPickKind('model') && isPickKind('effort') && !isPickKind('brief'));
});

test("a row stands on the values its assignment applies, an unassigned one on the default standing", () => {
  assert.deepStrictEqual(standingValues(row({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'auto-assign'), DEFAULT), { harness: 'codex', model: 'gpt-6-luna', effort: 'high' });
  assert.deepStrictEqual(standingValues({ title: 'A Task', state: 'unassigned' }, DEFAULT), DEFAULT);
});

test("a harness pick takes its first listed model and keeps the effort where listed; a model or effort pick changes that value alone; any combination the lists hold is reached", () => {
  const standing: Assignment = { harness: 'claude', model: 'opus', effort: 'medium' };
  assert.deepStrictEqual(pickedAssignment(standing, 'harness', 'codex', ENABLED, LISTS), { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'an effort Codex does not list falls to its first');
  assert.deepStrictEqual(
    pickedAssignment({ ...standing, effort: 'high' }, 'harness', 'antigravity', ENABLED, LISTS),
    { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' },
    'an effort it lists is kept',
  );
  assert.deepStrictEqual(pickedAssignment(standing, 'model', 'fable', ENABLED, LISTS), { harness: 'claude', model: 'fable', effort: 'medium' });
  assert.deepStrictEqual(pickedAssignment(standing, 'effort', 'xhigh', ENABLED, LISTS), { harness: 'claude', model: 'opus', effort: 'xhigh' });
  assert.deepStrictEqual(
    pickedAssignment({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'effort', 'low', ENABLED, LISTS),
    { harness: 'codex', model: 'gpt-6-luna', effort: 'low' },
    'nothing checks a model against an effort',
  );
  assert.deepStrictEqual(
    pickedAssignment({ harness: 'claude', model: 'gone', effort: 'gone' }, 'effort', 'high', ENABLED, LISTS),
    { harness: 'claude', model: 'fable', effort: 'high' },
    'a model the list no longer holds falls to its first, so the pick names listed values alone',
  );
  assert.deepStrictEqual(pickedAssignment({ harness: 'claude', model: 'gone', effort: 'gone' }, 'model', 'sonnet', ENABLED, LISTS), { harness: 'claude', model: 'sonnet', effort: 'xhigh' });
});

test('a pick the row does not offer or that changes nothing is refused, and a harness listing nothing to stand on throws', () => {
  const standing: Assignment = { harness: 'claude', model: 'opus', effort: 'high' };
  for (const [kind, value] of [
    ['harness', 'claude'],
    ['harness', 'claude-desktop'],
    ['harness', 'other'],
    ['model', 'opus'],
    ['model', 'gpt-6-luna'],
    ['effort', 'high'],
    ['effort', 'low'],
  ] as const) {
    assert.strictEqual(pickedAssignment(standing, kind, value, ENABLED, LISTS), undefined, `${kind} ${value}`);
  }
  assert.strictEqual(pickedAssignment(standing, 'harness', 'codex', { ...ENABLED, codex: false }, LISTS), undefined, 'a disabled harness is not taken');
  assert.strictEqual(pickedAssignment(standing, 'model', 'fable', { ...ENABLED, claude: false }, LISTS), undefined, 'nor a model while the harness standing is disabled');
  assert.throws(() => pickedAssignment(standing, 'harness', 'codex', ENABLED, { ...LISTS, codex: { models: [], efforts: ['high'] } }), TaskPickError);
  assert.throws(() => pickedAssignment(standing, 'harness', 'codex', ENABLED, { ...LISTS, codex: { models: ['gpt-6-luna'], efforts: [] } }), /Codex effort list offers no effort/);
});

test('a pick records the kept result or the default the row applied, a pick on a picked row the assignment the first pick replaced, and an unassigned row the default', () => {
  const named: Assignment = { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' };
  assert.deepStrictEqual(replacedBy(row(named, 'auto-assign'), undefined, DEFAULT), { ...named, source: 'auto-assign' });
  assert.deepStrictEqual(replacedBy(row(DEFAULT, 'default'), undefined, DEFAULT), { ...DEFAULT, source: 'default' });
  const first = makeSavedPick({ title: 'A Task', brief: 'Its brief.' }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, { ...named, source: 'auto-assign' }, new Date());
  assert.deepStrictEqual(
    replacedBy(row({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'pick'), first, DEFAULT),
    { ...named, source: 'auto-assign' },
    'a second pick keeps the assignment the first replaced',
  );
  assert.deepStrictEqual(replacedBy({ title: 'A Task', state: 'unassigned' }, first, DEFAULT), { ...DEFAULT, source: 'default' });
});

test('a task carries a pick while one is saved for it that no later completion follows, applying or passed over', () => {
  const pick = makeSavedPick({ title: 'A Task', brief: 'Its brief.' }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, { ...DEFAULT, source: 'default' }, new Date('2026-11-27T10:00:00Z'));
  const picks = withSavedPick({}, MISSION, pick);
  assert.ok(carriesPick(picks, MISSION, 'A Task', []));
  assert.ok(carriesPick(picks, MISSION, 'A Task', [{ title: 'A Task', committedAt: '2026-11-27T10:00:00+00:00' }]), 'a completion at the moment of the pick does not follow it');
  assert.ok(!carriesPick(picks, MISSION, 'A Task', [{ title: 'A Task', committedAt: '2026-11-27T11:30:00+01:00' }]), 'a later completion does');
  assert.ok(!carriesPick(picks, MISSION, 'Another Task', []));
  assert.ok(!carriesPick(picks, 'mission_beta/', 'A Task', []));
});
