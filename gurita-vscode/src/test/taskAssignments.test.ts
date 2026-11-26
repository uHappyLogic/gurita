import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { WorkspaceStorage, briefHash, keepResult, makeKeptResult, makeSavedPick, savePick, storedKeptResults, storedSavedPicks } from '../assignmentStores';
import { Assignment, SHIPPED_DEFAULT } from '../defaultAssignment';
import { HarnessLists, HarnessStates } from '../harnessSettings';
import {
  AssignmentFacts,
  TaskAssignment,
  TaskCompletion,
  parseTaskCompletions,
  readTaskCompletions,
  taskAssignment,
  taskAssignments,
  taskRunArguments,
  taskRunHanding,
} from '../taskAssignments';

// The read that gives every remaining task of a mission its assignment, in one order, saved pick,
// then kept auto-assign result, then the default, read over fixture stores kept in a stand-in for
// `workspaceState`, fixture harness states and model and effort lists, and fixture commit dates,
// those of `git log` read from a repository made for the test among them.

const MISSION = 'gurita-vscode/mission_alpha/';
const OTHER_MISSION = 'mission_beta/';

const FIRST = { title: 'Store Saved Picks', brief: 'Add the two stores.\n\nVerified by unit tests.' };
const SECOND = { title: 'Resolve Assignments', brief: 'Read the stores in order.' };
const THIRD = { title: 'Show Assignments', brief: 'Draw each assignment beside its task.' };

/** The moment the fixture picks are made: 2026-11-26 21:04:05.678 UTC. */
const MOMENT = new Date(Date.UTC(2026, 10, 26, 21, 4, 5, 678));

const LISTS: HarnessLists = {
  claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
  antigravity: { models: ['claude-opus-5-5'], efforts: ['high'] },
  codex: { models: ['gpt-6-luna'], efforts: ['high'] },
};

const ENABLED: HarnessStates = { claude: true, antigravity: true, codex: true, 'claude-desktop': true };

const PICKED: Assignment = { harness: 'codex', model: 'gpt-6-luna', effort: 'high' };
const NAMED: Assignment = { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' };
const DEFAULT: Assignment = { ...SHIPPED_DEFAULT };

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
  snapshot(): string {
    return JSON.stringify([...this.values.entries()]);
  }
}

/** Saves the pick of `picked` on `task` in `storage` under `mission`, made at `moment`. */
async function pickOn(storage: Storage, task: { title: string; brief: string }, picked = PICKED, mission = MISSION, moment = MOMENT): Promise<void> {
  await savePick(storage, mission, makeSavedPick(task, picked, { ...DEFAULT, source: 'default' }, moment));
}

/** Keeps the result of `named` on `task` in `storage` under `mission`, named for the brief `brief`. */
async function resultOn(storage: Storage, task: { title: string; brief: string }, named = NAMED, mission = MISSION, brief = task.brief): Promise<void> {
  await keepResult(storage, mission, task.title, makeKeptResult(named, brief));
}

/** The facts the stores in `storage` give, with the default, states, lists, and commits as handed. */
function facts(storage: Storage, overrides: Partial<AssignmentFacts> = {}): AssignmentFacts {
  return {
    picks: storedSavedPicks(storage),
    results: storedKeptResults(storage),
    defaultAssignment: DEFAULT,
    states: ENABLED,
    lists: LISTS,
    completions: [],
    ...overrides,
  };
}

function assigned(title: string, assignment: Assignment, source: 'pick' | 'auto-assign' | 'default', earlierBrief = false): TaskAssignment {
  return { title, state: 'assigned', assignment: { harness: assignment.harness, model: assignment.model, effort: assignment.effort, source }, earlierBrief };
}

function unassigned(title: string): TaskAssignment {
  return { title, state: 'unassigned' };
}

function withLists(changes: Partial<HarnessLists>): HarnessLists {
  return { ...LISTS, ...changes };
}

test('the module imports nothing from vscode and reads no file, so it reads no assignment guideline', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'taskAssignments.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
  assert.doesNotMatch(source, /from\s+['"](node:)?fs(\/promises)?['"]|require\(\s*['"](node:)?fs/);
  assert.doesNotMatch(source, /task_assignment_guideline/);
});

test('every remaining task reads in one order, its saved pick, then its kept auto-assign result, then the default, each with its source named', async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST);
  await resultOn(storage, FIRST);
  await resultOn(storage, SECOND);
  assert.deepStrictEqual(taskAssignments(MISSION, [FIRST, SECOND, THIRD], facts(storage)), [
    assigned(FIRST.title, PICKED, 'pick'),
    assigned(SECOND.title, NAMED, 'auto-assign'),
    assigned(THIRD.title, DEFAULT, 'default'),
  ]);
  assert.deepStrictEqual(
    taskAssignments(MISSION, [THIRD, SECOND, FIRST], facts(storage)).map((each) => each.title),
    [THIRD.title, SECOND.title, FIRST.title],
  );
  assert.deepStrictEqual(taskAssignments(MISSION, [], facts(storage)), []);
});

test("the default is the one standing, the person's own or the shipped one", async () => {
  const storage = new Storage();
  const own: Assignment = { harness: 'codex', model: 'gpt-6-luna', effort: 'high' };
  assert.deepStrictEqual(taskAssignment(MISSION, THIRD, facts(storage)), assigned(THIRD.title, SHIPPED_DEFAULT, 'default'));
  assert.deepStrictEqual(taskAssignment(MISSION, THIRD, facts(storage, { defaultAssignment: own })), assigned(THIRD.title, own, 'default'));
});

test("a pick applies by the mission's path and the task's title, a pick saved for another mission or another title giving the task nothing", async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST, PICKED, OTHER_MISSION);
  await pickOn(storage, SECOND);
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage)), assigned(FIRST.title, DEFAULT, 'default'));
  assert.deepStrictEqual(taskAssignment(OTHER_MISSION, FIRST, facts(storage)), assigned(FIRST.title, PICKED, 'pick'));
  assert.deepStrictEqual(taskAssignment(OTHER_MISSION, SECOND, facts(storage)), assigned(SECOND.title, DEFAULT, 'default'));
});

test("a pick stops applying once a Task-completion commit for its title follows it, its committer date later than the pick's moment", async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST);
  await resultOn(storage, FIRST);
  const before = storage.snapshot();
  const after = (committedAt: string): TaskAssignment => taskAssignment(MISSION, FIRST, facts(storage, { completions: [{ title: FIRST.title, committedAt }] }));

  // Committed a second after the pick, the date written at +01:00: the pick no longer applies.
  assert.deepStrictEqual(after('2026-11-26T22:04:06+01:00'), assigned(FIRST.title, NAMED, 'auto-assign'));
  assert.deepStrictEqual(after('2026-11-27T08:00:00Z'), assigned(FIRST.title, NAMED, 'auto-assign'));
  // Committed at or before the pick's moment, compared as moments: the pick still applies.
  assert.deepStrictEqual(after('2026-11-26T22:04:05+01:00'), assigned(FIRST.title, PICKED, 'pick'));
  assert.deepStrictEqual(after('2026-11-26T21:04:05.678Z'), assigned(FIRST.title, PICKED, 'pick'));
  assert.deepStrictEqual(after('2026-11-25T09:00:00Z'), assigned(FIRST.title, PICKED, 'pick'));
  // A date that cannot be read follows nothing.
  assert.deepStrictEqual(after('not a date'), assigned(FIRST.title, PICKED, 'pick'));

  // A later commit for another title leaves the pick applying.
  const other: TaskCompletion[] = [{ title: SECOND.title, committedAt: '2026-11-27T08:00:00Z' }];
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { completions: other })), assigned(FIRST.title, PICKED, 'pick'));
  // Among several commits, one following the pick is enough.
  const several: TaskCompletion[] = [
    { title: FIRST.title, committedAt: '2026-11-25T09:00:00Z' },
    { title: FIRST.title, committedAt: '2026-11-27T08:00:00Z' },
  ];
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { completions: several })), assigned(FIRST.title, NAMED, 'auto-assign'));
  // The read deletes nothing: the pick stands in the store as it was saved.
  assert.strictEqual(storage.snapshot(), before);

  // With no kept result to fall to, a task whose pick is followed takes the default.
  const bare = new Storage();
  await pickOn(bare, FIRST);
  const done: TaskCompletion[] = [{ title: FIRST.title, committedAt: '2026-11-27T08:00:00Z' }];
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(bare, { completions: done })), assigned(FIRST.title, DEFAULT, 'default'));
});

test('a pick still applies on a changed brief, marked as made for an earlier brief, and no other assignment carries the mark', async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST);
  await resultOn(storage, SECOND);
  const changed = { title: FIRST.title, brief: `${FIRST.brief}\n\nAnd one more sentence.` };
  assert.deepStrictEqual(taskAssignment(MISSION, changed, facts(storage)), assigned(FIRST.title, PICKED, 'pick', true));
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage)), assigned(FIRST.title, PICKED, 'pick', false));
  assert.deepStrictEqual(taskAssignment(MISSION, SECOND, facts(storage)), assigned(SECOND.title, NAMED, 'auto-assign', false));
  assert.deepStrictEqual(taskAssignment(MISSION, THIRD, facts(storage)), assigned(THIRD.title, DEFAULT, 'default', false));
});

test('a kept result applies by the title and the hash of the brief, and on a mismatch no longer applies, the task falling to the default', async () => {
  const storage = new Storage();
  await resultOn(storage, SECOND);
  assert.strictEqual(storedKeptResults(storage)[MISSION][SECOND.title].briefHash, briefHash(SECOND.brief));
  assert.deepStrictEqual(taskAssignment(MISSION, SECOND, facts(storage)), assigned(SECOND.title, NAMED, 'auto-assign'));
  const changed = { title: SECOND.title, brief: 'Read the stores in another order.' };
  assert.deepStrictEqual(taskAssignment(MISSION, changed, facts(storage)), assigned(SECOND.title, DEFAULT, 'default'));
  // A result named for the brief as it now stands applies again.
  await resultOn(storage, changed);
  assert.deepStrictEqual(taskAssignment(MISSION, changed, facts(storage)), assigned(SECOND.title, NAMED, 'auto-assign'));
  // A result kept for another mission or another title gives the task nothing.
  const other = new Storage();
  await resultOn(other, SECOND, NAMED, OTHER_MISSION);
  await resultOn(other, THIRD, NAMED, MISSION, SECOND.brief);
  assert.deepStrictEqual(taskAssignment(MISSION, SECOND, facts(other)), assigned(SECOND.title, DEFAULT, 'default'));
});

test('a pick or result naming a disabled harness is passed over without being deleted, and applies again once the harness is enabled', async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST);
  await resultOn(storage, FIRST);
  const before = storage.snapshot();
  const states = (changes: Partial<HarnessStates>): HarnessStates => ({ ...ENABLED, ...changes });

  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { states: states({ codex: false }) })), assigned(FIRST.title, NAMED, 'auto-assign'));
  assert.deepStrictEqual(
    taskAssignment(MISSION, FIRST, facts(storage, { states: states({ codex: false, antigravity: false }) })),
    assigned(FIRST.title, DEFAULT, 'default'),
  );
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { states: states({ antigravity: false }) })), assigned(FIRST.title, PICKED, 'pick'));
  assert.strictEqual(storage.snapshot(), before);
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage)), assigned(FIRST.title, PICKED, 'pick'));
  // Claude Desktop's switch counts for none of the three CLIs.
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { states: states({ 'claude-desktop': false }) })), assigned(FIRST.title, PICKED, 'pick'));
});

test("a model or an effort no longer in its harness's list passes the stored one over without deleting it, and it applies again once the value is back", async () => {
  const storage = new Storage();
  const fable: Assignment = { harness: 'claude', model: 'fable', effort: 'xhigh' };
  await pickOn(storage, FIRST, fable);
  await resultOn(storage, FIRST);
  await resultOn(storage, SECOND);
  const before = storage.snapshot();

  const noFable = withLists({ claude: { models: ['opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] } });
  const noXhigh = withLists({ claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['high', 'medium'] } });
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { lists: noFable })), assigned(FIRST.title, NAMED, 'auto-assign'));
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { lists: noXhigh })), assigned(FIRST.title, NAMED, 'auto-assign'));

  const noOpusModel = withLists({ antigravity: { models: [], efforts: ['high'] } });
  const noHighEffort = withLists({ antigravity: { models: ['claude-opus-5-5'], efforts: ['medium'] } });
  assert.deepStrictEqual(taskAssignment(MISSION, SECOND, facts(storage, { lists: noOpusModel })), assigned(SECOND.title, DEFAULT, 'default'));
  assert.deepStrictEqual(taskAssignment(MISSION, SECOND, facts(storage, { lists: noHighEffort })), assigned(SECOND.title, DEFAULT, 'default'));

  assert.strictEqual(storage.snapshot(), before);
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage)), assigned(FIRST.title, fable, 'pick'));
  assert.deepStrictEqual(taskAssignment(MISSION, SECOND, facts(storage)), assigned(SECOND.title, NAMED, 'auto-assign'));
});

test('the default is passed over on the same terms, and a task with nothing left to fall to reads as unassigned', async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST);
  await resultOn(storage, SECOND);
  const claudeOff: HarnessStates = { ...ENABLED, claude: false };
  assert.deepStrictEqual(taskAssignments(MISSION, [FIRST, SECOND, THIRD], facts(storage, { states: claudeOff })), [
    assigned(FIRST.title, PICKED, 'pick'),
    assigned(SECOND.title, NAMED, 'auto-assign'),
    unassigned(THIRD.title),
  ]);
  const noOpus = withLists({ claude: { models: ['fable', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] } });
  const noHigh = withLists({ claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'medium'] } });
  assert.deepStrictEqual(taskAssignment(MISSION, THIRD, facts(storage, { lists: noOpus })), unassigned(THIRD.title));
  assert.deepStrictEqual(taskAssignment(MISSION, THIRD, facts(storage, { lists: noHigh })), unassigned(THIRD.title));

  // Every source passed over leaves the task unassigned, and every one of them still stored.
  const allOff: HarnessStates = { ...ENABLED, claude: false, codex: false, antigravity: false };
  assert.deepStrictEqual(taskAssignments(MISSION, [FIRST, SECOND, THIRD], facts(storage, { states: allOff })), [
    unassigned(FIRST.title),
    unassigned(SECOND.title),
    unassigned(THIRD.title),
  ]);
  assert.strictEqual(storedSavedPicks(storage)[MISSION][FIRST.title].harness, 'codex');
  assert.strictEqual(storedKeptResults(storage)[MISSION][SECOND.title].harness, 'antigravity');
  assert.deepStrictEqual(taskAssignment(MISSION, THIRD, facts(storage)), assigned(THIRD.title, DEFAULT, 'default'));
});

test('nothing checks a model against an effort: a pick, a result, or the default naming any combination the lists hold applies', async () => {
  const storage = new Storage();
  const lists = withLists({ antigravity: { models: ['claude-opus-5-5'], efforts: ['high', 'xhigh'] }, codex: { models: ['gpt-6-luna'], efforts: ['high', 'xhigh'] } });
  const agyXhigh: Assignment = { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'xhigh' };
  const fableMedium: Assignment = { harness: 'claude', model: 'fable', effort: 'medium' };
  const lunaXhigh: Assignment = { harness: 'codex', model: 'gpt-6-luna', effort: 'xhigh' };
  await pickOn(storage, FIRST, agyXhigh);
  await resultOn(storage, SECOND, fableMedium);
  assert.deepStrictEqual(taskAssignments(MISSION, [FIRST, SECOND, THIRD], facts(storage, { lists, defaultAssignment: lunaXhigh })), [
    assigned(FIRST.title, agyXhigh, 'pick'),
    assigned(SECOND.title, fableMedium, 'auto-assign'),
    assigned(THIRD.title, lunaXhigh, 'default'),
  ]);
});

test('the task completions of a git log print are its Task-completion subjects, each title with its committer date', () => {
  const print = [
    '2026-11-26T23:41:27+01:00\tTask-completion: Store Saved Picks And Kept Results',
    '2026-11-26T22:10:00+01:00\tRequirements-review: gurita-vscode/mission_alpha/',
    '2026-11-26T21:00:00Z\tTask-completion:   Padded Title  \r',
    '2026-11-26T20:00:00+01:00\tTask-completion:',
    'not a date\tTask-completion: Unread Date',
    '2026-11-26T19:00:00+01:00\tTask-completion: Title\tWith A Tab',
    'no tab on this line',
    '',
  ].join('\n');
  assert.deepStrictEqual(parseTaskCompletions(print), [
    { title: 'Store Saved Picks And Kept Results', committedAt: '2026-11-26T23:41:27+01:00' },
    { title: 'Padded Title', committedAt: '2026-11-26T21:00:00Z' },
    { title: 'Title\tWith A Tab', committedAt: '2026-11-26T19:00:00+01:00' },
  ]);
  assert.deepStrictEqual(parseTaskCompletions(''), []);
});

/** Runs git in `cwd` with a fixed identity, with the committer and author dates given, signing nothing. */
function git(cwd: string, dates: { committer?: string; author?: string }, ...args: string[]): void {
  const env = { ...process.env };
  if (dates.committer !== undefined) {
    env.GIT_COMMITTER_DATE = dates.committer;
  }
  if (dates.author !== undefined) {
    env.GIT_AUTHOR_DATE = dates.author;
  }
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, env, stdio: 'ignore' });
}

/** Commits a change to `file` under `root` with `subject`, at the committer and author dates given. */
function commitChange(root: string, file: string, subject: string, committer: string, author = committer): void {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.appendFileSync(target, `${subject}\n`);
  git(root, {}, 'add', '--', file);
  git(root, { committer, author }, 'commit', '-q', '-m', subject);
}

test("the task completions read from git are the mission directory's Task-completion commits, each with its committer date, not its author date", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-assignments-')));
  git(root, {}, 'init', '-q');
  commitChange(root, `${MISSION}TASKS_TODO.md`, 'Task-completion: Store Saved Picks', '2026-11-26T22:04:06+01:00', '2026-11-20T08:00:00+01:00');
  commitChange(root, `${OTHER_MISSION}TASKS_TODO.md`, 'Task-completion: Resolve Assignments', '2026-11-26T22:30:00+01:00');
  commitChange(root, `${MISSION}requirements.md`, `Requirements-review: ${MISSION}`, '2026-11-26T22:40:00+01:00');
  commitChange(root, 'src/other.ts', 'Task-completion: Show Assignments', '2026-11-26T22:50:00+01:00');
  commitChange(root, `${MISSION}TASKS_TODO.md`, 'Task-completion: Resolve Assignments', '2026-11-27T01:00:00+02:00');

  const completions = await readTaskCompletions(root, MISSION);
  assert.deepStrictEqual(completions, [
    { title: 'Resolve Assignments', committedAt: '2026-11-27T01:00:00+02:00' },
    { title: 'Store Saved Picks', committedAt: '2026-11-26T22:04:06+01:00' },
  ]);

  // Read back, the first commit follows a pick made a second before its committer date, though
  // authored days earlier, and the pick then no longer applies.
  const storage = new Storage();
  await pickOn(storage, FIRST);
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(storage, { completions })), assigned(FIRST.title, DEFAULT, 'default'));
  const later = new Storage();
  await pickOn(later, FIRST, PICKED, MISSION, new Date(Date.UTC(2026, 10, 26, 21, 4, 6, 1)));
  assert.deepStrictEqual(taskAssignment(MISSION, FIRST, facts(later, { completions })), assigned(FIRST.title, PICKED, 'pick'));
});

test('the task completions read as undefined where git cannot be read', async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-assignments-')));
  assert.strictEqual(await readTaskCompletions(root, MISSION), undefined);
  assert.strictEqual(await readTaskCompletions(root, MISSION, path.join(root, 'no-such-git')), undefined);
});

test("the task run is handed every remaining task's assignment with its source, in the list's order, and the default standing", async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST);
  await resultOn(storage, FIRST, { harness: 'claude', model: 'sonnet', effort: 'medium' });
  await resultOn(storage, SECOND);
  const handing = taskRunHanding(MISSION, [FIRST, SECOND, THIRD], facts(storage, { defaultAssignment: { harness: 'claude', model: 'fable', effort: 'xhigh' } }));
  assert.deepStrictEqual(handing, {
    tasks: [
      { title: FIRST.title, assignment: { ...PICKED, source: 'pick' } },
      { title: SECOND.title, assignment: { ...NAMED, source: 'auto-assign' } },
      { title: THIRD.title, assignment: { harness: 'claude', model: 'fable', effort: 'xhigh', source: 'default' } },
    ],
    defaultAssignment: { harness: 'claude', model: 'fable', effort: 'xhigh' },
  });
  assert.deepStrictEqual(taskRunArguments(MISSION, handing), [
    'loop',
    '--mission',
    MISSION,
    '--task', FIRST.title, 'codex', 'gpt-6-luna', 'high', 'pick',
    '--task', SECOND.title, 'antigravity', 'claude-opus-5-5', 'high', 'auto-assign',
    '--task', THIRD.title, 'claude', 'fable', 'xhigh', 'default',
    '--default', 'claude', 'fable', 'xhigh',
  ], 'one --task group of five per task, each value an argument of its own, then one --default group');
});

test('a task with nothing left to fall to is handed no group, the default none while it is passed over, and a repeated title once', async () => {
  const storage = new Storage();
  await pickOn(storage, FIRST);
  const disabled: HarnessStates = { ...ENABLED, claude: false };
  const handing = taskRunHanding(MISSION, [FIRST, SECOND, { ...FIRST, brief: 'A second section of the same title.' }], facts(storage, { states: disabled }));
  assert.deepStrictEqual(handing, { tasks: [{ title: FIRST.title, assignment: { ...PICKED, source: 'pick' } }] }, "the shipped default's harness disabled: SECOND unassigned, and no default");
  assert.deepStrictEqual(taskRunArguments(MISSION, handing), ['loop', '--mission', MISSION, '--task', FIRST.title, 'codex', 'gpt-6-luna', 'high', 'pick']);
  const unlisted = taskRunHanding(MISSION, [SECOND], facts(storage, { defaultAssignment: { harness: 'claude', model: 'haiku', effort: 'high' } }));
  assert.deepStrictEqual(unlisted, { tasks: [] }, 'a default whose model the list no longer holds is passed over');
  assert.deepStrictEqual(taskRunArguments(MISSION, unlisted), ['loop', '--mission', MISSION]);
  assert.deepStrictEqual(taskRunArguments(MISSION, taskRunHanding(MISSION, [], facts(storage))), ['loop', '--mission', MISSION, '--default', 'claude', 'opus', 'high'], 'no remaining task: the default alone');
  const before = storage.snapshot();
  taskRunHanding(MISSION, [FIRST, SECOND], facts(storage, { states: disabled }));
  assert.strictEqual(storage.snapshot(), before, 'the hand-over writes nothing');
});
