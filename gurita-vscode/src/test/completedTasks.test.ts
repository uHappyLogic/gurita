import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TasksPrintError, parseCompletedTasks, readCompletedTasks, splitTrailers, taskDuration } from '../completedTasks';

// The read of a mission's completed tasks, against its stated print and git fixtures run through
// the plugin's own missions tool.

const MISSIONS_TOOL = path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py');

const ALPHA = 'pkg/mission_alpha/';
const BETA = 'pkg/mission_beta/';

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, stdio: 'ignore' });
}

/** Commits every change in `root` under `message`, at the author date `date` when given. */
function commit(root: string, message: string, date?: string): void {
  git(root, 'add', '-A');
  const env = date === undefined ? process.env : { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', message], { cwd: root, stdio: 'ignore', env });
}

/** A git repository holding the given missions, each defined in a commit of its own. */
function project(...missions: string[]): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-completed-')));
  git(root, 'init', '-q');
  for (const mission of missions) {
    fs.mkdirSync(path.join(root, mission), { recursive: true });
    fs.writeFileSync(path.join(root, mission, 'requirements.md'), '# A mission\n\n## Goal\n\nA goal.\n');
    fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), '<open-questions/>\n');
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), '# TASKS TODO\n');
    commit(root, `Mission-definition: ${mission}`);
  }
  return root;
}

/** Writes the task list of the mission at `mission` with one section per title. */
function taskList(root: string, mission: string, ...titles: string[]): void {
  const sections = titles.map((title) => `## ${title}\n\nA brief of ${title}.\n\n---\n`).join('\n');
  fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), `# TASKS TODO\n${sections === '' ? '' : `\n${sections}`}`);
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'completedTasks.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a print is read as one completed task per column-0 line, its indented body lines beneath it its verified bar', () => {
  const print = [
    `abc1234\t2026-11-24\t${ALPHA}\tSecond Task`,
    '    - The `second` criterion',
    '    ',
    '    - Another criterion',
    `def5678\t2026-11-23\t${ALPHA}\tBare Task`,
    '0123abc\t2026-11-22\t-\tFirst Task',
    '        - An indented line keeps its own indent',
    '',
  ].join('\n');
  assert.deepStrictEqual(parseCompletedTasks(print), [
    { hash: 'abc1234', date: '2026-11-24', mission: ALPHA, title: 'Second Task', bar: '- The `second` criterion\n\n- Another criterion' },
    { hash: 'def5678', date: '2026-11-23', mission: ALPHA, title: 'Bare Task', bar: '' },
    { hash: '0123abc', date: '2026-11-22', mission: '-', title: 'First Task', bar: '    - An indented line keeps its own indent' },
  ]);
  assert.deepStrictEqual(parseCompletedTasks(''), [], 'an empty print is no completed task');
  assert.deepStrictEqual(
    parseCompletedTasks(`abc1234\t2026-11-24\t${ALPHA}\tA Task\r\n    - A bar\r\n`),
    [{ hash: 'abc1234', date: '2026-11-24', mission: ALPHA, title: 'A Task', bar: '- A bar' }],
    'CRLF line endings are dropped',
  );
});

test("a print with the trailer paragraph kept gives each task its bar as drawn without it and its Gurita-Duration as its time, and a task whose commit carries no such trailer no time", () => {
  const print = [
    `abc1234\t2026-11-27\t${ALPHA}\tTimed Task`,
    '    - The `timed` criterion',
    '    - Another criterion',
    '    ',
    '    Gurita-Harness: claude',
    '    Gurita-Model: opus',
    '    Gurita-Effort: high',
    '    Gurita-Source: default',
    '    Gurita-Duration: 754s',
    `bcd2345\t2026-11-26\t${ALPHA}\tUntimed Task`,
    '    - A criterion',
    '    ',
    '    Gurita-Harness: codex',
    '    Co-Authored-By: Someone <someone@example.com>',
    `cde3456\t2026-11-25\t${ALPHA}\tPlain Task`,
    '    - A bar with no trailer',
    `def4567\t2026-11-24\t${ALPHA}\tTrailers Only`,
    '    Gurita-Duration: 34s',
    `ef05678\t2026-11-23\t${ALPHA}\tLong Task`,
    '    - Long',
    '    ',
    '    Gurita-Duration: 3723s',
    '',
  ].join('\n');
  assert.deepStrictEqual(parseCompletedTasks(print), [
    { hash: 'abc1234', date: '2026-11-27', mission: ALPHA, title: 'Timed Task', bar: '- The `timed` criterion\n- Another criterion', duration: 754 },
    { hash: 'bcd2345', date: '2026-11-26', mission: ALPHA, title: 'Untimed Task', bar: '- A criterion' },
    { hash: 'cde3456', date: '2026-11-25', mission: ALPHA, title: 'Plain Task', bar: '- A bar with no trailer' },
    { hash: 'def4567', date: '2026-11-24', mission: ALPHA, title: 'Trailers Only', bar: '', duration: 34 },
    { hash: 'ef05678', date: '2026-11-23', mission: ALPHA, title: 'Long Task', bar: '- Long', duration: 3723 },
  ]);
});

test('the closing paragraph is taken off only when its every line is a trailer, as the missions tool takes it off', () => {
  assert.deepStrictEqual(splitTrailers(['- A', '', 'Gurita-Model: opus', 'Gurita-Duration: 5s', '']), { bar: ['- A'], trailers: ['Gurita-Model: opus', 'Gurita-Duration: 5s'] });
  assert.deepStrictEqual(splitTrailers(['- A', '', 'Gurita-Duration: 5s', 'not a trailer']), { bar: ['- A', '', 'Gurita-Duration: 5s', 'not a trailer'], trailers: [] });
  assert.deepStrictEqual(splitTrailers(['- A', '- B']), { bar: ['- A', '- B'], trailers: [] }, 'a bar of bullets is no trailer paragraph');
  assert.deepStrictEqual(splitTrailers(['Gurita-Duration:  ']), { bar: ['Gurita-Duration:  '], trailers: [] }, 'a trailer needs a value');
  assert.deepStrictEqual(splitTrailers([]), { bar: [], trailers: [] });
});

test("a Gurita-Duration trailer gives its whole seconds only in its one form, and none stands for a value not in it", () => {
  assert.strictEqual(taskDuration(['Gurita-Duration: 754s']), 754);
  assert.strictEqual(taskDuration(['Gurita-Duration: 0s']), 0);
  assert.strictEqual(taskDuration(['Gurita-Harness: claude', 'Gurita-Duration: 12s']), 12);
  for (const value of ['754', '12m 34s', '-3s', '1.5s', '٣s', 's', '754 s', '99999999999999999999s']) {
    assert.strictEqual(taskDuration([`Gurita-Duration: ${value}`]), undefined, `${value} is not a time`);
  }
  assert.strictEqual(taskDuration(['Gurita-Harness: claude']), undefined, 'no trailer, no time');
  assert.strictEqual(taskDuration(['gurita-duration: 5s']), undefined, 'the token is read as the commit tool writes it');
});

test('a print not in the stated form is refused with a message of its own', () => {
  assert.throws(() => parseCompletedTasks('    - A bar before any task\n'), TasksPrintError);
  assert.throws(() => parseCompletedTasks('abc1234\t2026-11-24\tA Task\n'), TasksPrintError);
  assert.throws(() => parseCompletedTasks(`abc1234\t\t${ALPHA}\tA Task\n`), TasksPrintError);
});

test("a mission's completed tasks are read from its Task-completion commits, newest first, each with its verified bar, and only its own", async () => {
  const root = project(ALPHA, BETA);
  assert.deepStrictEqual(await readCompletedTasks(root, MISSIONS_TOOL, ALPHA), { state: 'read', tasks: [] }, 'a fresh mission has no completed task');

  taskList(root, ALPHA, 'First Task', 'Second Task');
  taskList(root, BETA, 'Beta Task');
  commit(root, 'Task-derivation: both missions', '2026-11-20T10:00:00');
  taskList(root, ALPHA, 'Second Task');
  commit(root, 'Task-completion: First Task\n\n- The `first` criterion\n- Another criterion', '2026-11-21T10:00:00');
  taskList(root, BETA);
  commit(root, 'Task-completion: Beta Task\n\n- A criterion of beta', '2026-11-22T10:00:00');
  taskList(root, ALPHA);
  commit(root, 'Task-completion: Second Task', '2026-11-23T10:00:00');

  const read = await readCompletedTasks(root, MISSIONS_TOOL, ALPHA);
  assert.strictEqual(read.state, 'read');
  assert.deepStrictEqual(
    read.state === 'read' ? read.tasks.map(({ date, mission, title, bar }) => ({ date, mission, title, bar })) : [],
    [
      { date: '2026-11-23', mission: ALPHA, title: 'Second Task', bar: '' },
      { date: '2026-11-21', mission: ALPHA, title: 'First Task', bar: '- The `first` criterion\n- Another criterion' },
    ],
  );
  if (read.state === 'read') {
    for (const task of read.tasks) {
      assert.match(task.hash, /^[0-9a-f]{7,}$/, 'each carries its commit hash');
    }
  }
});

test("the read keeps each commit's trailers through --with-trailers, so a task commit recording its time gives that time, its bar the same as without them", async () => {
  const root = project(ALPHA);
  taskList(root, ALPHA, 'First Task', 'Second Task');
  commit(root, 'Task-derivation: alpha', '2026-11-20T10:00:00');
  taskList(root, ALPHA, 'Second Task');
  commit(root, 'Task-completion: First Task\n\n- The first criterion\n\nGurita-Harness: claude\nGurita-Model: opus\nGurita-Effort: high\nGurita-Source: default', '2026-11-21T10:00:00');
  taskList(root, ALPHA);
  commit(root, 'Task-completion: Second Task\n\n- The second criterion\n\nGurita-Harness: claude\nGurita-Duration: 754s', '2026-11-22T10:00:00');
  const read = await readCompletedTasks(root, MISSIONS_TOOL, ALPHA);
  assert.strictEqual(read.state, 'read');
  assert.deepStrictEqual(
    read.state === 'read' ? read.tasks.map(({ title, bar, duration }) => ({ title, bar, duration })) : [],
    [
      { title: 'Second Task', bar: '- The second criterion', duration: 754 },
      { title: 'First Task', bar: '- The first criterion', duration: undefined },
    ],
  );
  const without = execFileSync('python3', [MISSIONS_TOOL, 'tasks', ALPHA, '--with-body'], { cwd: root, encoding: 'utf8' });
  assert.deepStrictEqual(
    read.state === 'read' ? read.tasks.map(({ hash, date, mission, title, bar }) => ({ hash, date, mission, title, bar })) : [],
    parseCompletedTasks(without),
    'every bar is what the print without --with-trailers gives',
  );
});

test('a read that fails carries its cause: the tool refusing the path, or python not starting', async () => {
  const root = project(ALPHA);
  const refused = await readCompletedTasks(root, MISSIONS_TOOL, 'pkg/mission_typo/');
  assert.strictEqual(refused.state, 'failed');
  assert.match(refused.state === 'failed' ? refused.cause : '', /^Error: /, "the tool's Error: line");
  const unstarted = await readCompletedTasks(root, MISSIONS_TOOL, ALPHA, path.join(root, 'no-python'));
  assert.strictEqual(unstarted.state, 'failed');
  assert.match(unstarted.state === 'failed' ? unstarted.cause : '', /ENOENT/);
});
