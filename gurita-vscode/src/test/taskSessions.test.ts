import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  PRINT_DIR_OPTION,
  SESSION_FILE_OPTION,
  SESSION_SIGNAL_PREFIX,
  TASK_SESSIONS_KEY,
  readReportedSessions,
  readTaskSessions,
  readWaitingTask,
  rememberSessions,
  sessionReport,
  storedTaskSessions,
  taskInFlight,
  taskSession,
  withPrintDirectory,
  withReportedSessions,
  withSessionFile,
} from '../taskSessions';
import { antigravityPrintsDirectory } from '../sessionTranscript';

// The sessions of the task run's tasks: the session file the runner `loop` is handed as
// `--session-file` and writes each time a task's session id is known, the print directory it is
// handed as `--print-dir`, and the store in `workspaceState` keeping the latest session per mission
// path and task title.

const MISSION = 'pkg/mission_alpha/';

/** A session file's text in the form the runner writes it. */
function fileText(sessions: unknown[]): string {
  return JSON.stringify({ sessions }, null, 2) + '\n';
}

/** A `workspaceState` stand-in, counting its writes. */
function storage(initial?: unknown): { get(key: string): unknown; update(key: string, value: unknown): Promise<void>; writes: number } {
  const values = new Map<string, unknown>(initial === undefined ? [] : [[TASK_SESSIONS_KEY, initial]]);
  return {
    writes: 0,
    get: (key: string) => values.get(key),
    update(key: string, value: unknown): Promise<void> {
      this.writes += 1;
      values.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve();
    },
  };
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'taskSessions.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a fresh session report names a file in a directory of its own under the temporary directory, not standing, and its removal takes the directory away', () => {
  const report = sessionReport();
  const directory = path.dirname(report.file);
  try {
    assert.strictEqual(SESSION_SIGNAL_PREFIX, 'gurita-sessions-');
    assert.strictEqual(path.basename(report.file), 'sessions.json');
    assert.ok(path.basename(directory).startsWith(SESSION_SIGNAL_PREFIX));
    assert.strictEqual(path.dirname(directory), os.tmpdir());
    assert.strictEqual(fs.existsSync(report.file), false);
    assert.strictEqual(report.read(), undefined, 'nothing is read while the file does not stand');
    fs.writeFileSync(report.file, fileText([]));
    assert.strictEqual(report.read(), fileText([]), 'its text is read as it stands now');
    const other = sessionReport();
    assert.notStrictEqual(path.dirname(other.file), directory, 'each run has a directory of its own');
    other.remove();
  } finally {
    report.remove();
  }
  assert.strictEqual(fs.existsSync(directory), false);
  report.remove();
});

test("the runner loop's arguments carry --session-file naming the file after them", () => {
  assert.strictEqual(SESSION_FILE_OPTION, '--session-file');
  const args = ['loop', '--mission', MISSION, '--default', 'claude', 'opus', 'high'];
  assert.deepStrictEqual(withSessionFile(args, '/tmp/gurita-sessions-x/sessions.json'), [...args, '--session-file', '/tmp/gurita-sessions-x/sessions.json']);
});

test("the runner loop's arguments carry --print-dir naming the directory Antigravity prints are kept in, under the home directory, outside the project", () => {
  assert.strictEqual(PRINT_DIR_OPTION, '--print-dir');
  const args = ['loop', '--mission', MISSION, '--default', 'claude', 'opus', 'high'];
  assert.deepStrictEqual(withPrintDirectory(args, '/home/user/.gurita/antigravity-prints'), [...args, '--print-dir', '/home/user/.gurita/antigravity-prints']);
  assert.strictEqual(antigravityPrintsDirectory('/home/user'), path.join('/home/user', '.gurita', 'antigravity-prints'));
  assert.strictEqual(antigravityPrintsDirectory(), path.join(os.homedir(), '.gurita', 'antigravity-prints'));
});

test("a session file's entries are read in order, each one not in form passed over, and text that is not the file's object holds none", () => {
  const text = fileText([
    { title: 'First Task', harness: 'claude', session_id: 'session-1' },
    { title: 'Second Task', harness: 'codex', session_id: 'thread-2' },
    { title: 'Third Task', harness: 'antigravity', session_id: 'conversation-3' },
    { title: 'Desktop Task', harness: 'claude-desktop', session_id: 'x' },
    { title: '', harness: 'claude', session_id: 'x' },
    { title: 'Blank Id', harness: 'claude', session_id: '  ' },
    { title: 'No Id', harness: 'claude' },
    'not an entry',
  ]);
  assert.deepStrictEqual(readReportedSessions(text), [
    { title: 'First Task', harness: 'claude', sessionId: 'session-1' },
    { title: 'Second Task', harness: 'codex', sessionId: 'thread-2' },
    { title: 'Third Task', harness: 'antigravity', sessionId: 'conversation-3' },
  ]);
  for (const unread of ['', '{"sessions": [', '[]', '{"sessions": {}}', 'null']) {
    assert.deepStrictEqual(readReportedSessions(unread), [], `${JSON.stringify(unread)} holds no session`);
  }
});

test("each entry's started moment is read beside its session when it is whole seconds not below zero, left out otherwise, and the task reported last with its moment is the task in flight", () => {
  const text = fileText([
    { title: 'First Task', harness: 'claude', session_id: 'session-1', started: 1764251405 },
    { title: 'No Moment', harness: 'claude', session_id: 'session-2' },
    { title: 'Fraction', harness: 'codex', session_id: 'thread-3', started: 1.5 },
    { title: 'Text', harness: 'codex', session_id: 'thread-4', started: '1764251405' },
    { title: 'Below Zero', harness: 'antigravity', session_id: 'conversation-5', started: -1 },
    { title: 'Last Task', harness: 'antigravity', session_id: 'conversation-6', started: 0 },
  ]);
  const reported = readReportedSessions(text);
  assert.deepStrictEqual(reported, [
    { title: 'First Task', harness: 'claude', sessionId: 'session-1', started: 1764251405 },
    { title: 'No Moment', harness: 'claude', sessionId: 'session-2' },
    { title: 'Fraction', harness: 'codex', sessionId: 'thread-3' },
    { title: 'Text', harness: 'codex', sessionId: 'thread-4' },
    { title: 'Below Zero', harness: 'antigravity', sessionId: 'conversation-5' },
    { title: 'Last Task', harness: 'antigravity', sessionId: 'conversation-6', started: 0 },
  ]);
  assert.deepStrictEqual(taskInFlight(reported), { title: 'Last Task', started: 0 });
  assert.deepStrictEqual(taskInFlight(reported.slice(0, 1)), { title: 'First Task', started: 1764251405 });
  assert.strictEqual(taskInFlight(reported.slice(0, 2)), undefined, 'a last entry with no moment gives no task in flight');
  assert.strictEqual(taskInFlight([]), undefined, 'nothing reported, nothing in flight');
  assert.deepStrictEqual(
    readTaskSessions(withReportedSessions({}, 'pkg/mission_a/', reported.slice(0, 1))),
    { 'pkg/mission_a/': { 'First Task': { harness: 'claude', sessionId: 'session-1' } } },
    'the moment is never stored with the session',
  );
});

test('the task a session file names as reopened is the one waiting for the person, and a file naming none in form has none waiting', () => {
  const text = (reopened?: unknown) => JSON.stringify({ sessions: [{ title: 'One', harness: 'claude', session_id: 'a' }], reopened });
  assert.strictEqual(readWaitingTask(text({ title: 'One', harness: 'claude', ended_on: null })), 'One');
  assert.strictEqual(readReportedSessions(text({ title: 'One', harness: 'claude', ended_on: null })).length, 1, 'the sessions beside it are read as ever');
  for (const none of [undefined, null, 'One', [], {}, { title: ' ' }, { title: 3 }]) {
    assert.strictEqual(readWaitingTask(text(none)), undefined, JSON.stringify(none));
  }
  for (const unread of ['', '{', '[]', 'null']) {
    assert.strictEqual(readWaitingTask(unread), undefined, unread);
  }
});

test('a reported session replaces whatever was remembered for its title on its mission, every other entry kept, so a task keeps only its newest session', () => {
  const before = readTaskSessions({
    [MISSION]: { 'First Task': { harness: 'claude', sessionId: 'old' }, 'Kept Task': { harness: 'codex', sessionId: 'kept' } },
    'pkg/mission_beta/': { 'First Task': { harness: 'claude', sessionId: 'other mission' } },
  });
  const after = withReportedSessions(before, MISSION, [
    { title: 'First Task', harness: 'antigravity', sessionId: 'first' },
    { title: 'New Task', harness: 'claude', sessionId: 'new' },
    { title: 'First Task', harness: 'antigravity', sessionId: 'newest' },
  ]);
  assert.deepStrictEqual(after, {
    [MISSION]: {
      'First Task': { harness: 'antigravity', sessionId: 'newest' },
      'Kept Task': { harness: 'codex', sessionId: 'kept' },
      'New Task': { harness: 'claude', sessionId: 'new' },
    },
    'pkg/mission_beta/': { 'First Task': { harness: 'claude', sessionId: 'other mission' } },
  });
  assert.deepStrictEqual(taskSession(after, 'pkg/mission_beta/', 'First Task'), { harness: 'claude', sessionId: 'other mission' });
  assert.strictEqual(taskSession(after, MISSION, 'Missing'), undefined);
  assert.strictEqual(taskSession(after, 'pkg/mission_gone/', 'First Task'), undefined);
});

test('a stored value is read entry by entry, an entry not in form passed over and and a mission left with none dropped', () => {
  const read = readTaskSessions({
    [MISSION]: {
      'Good Task': { harness: 'codex', sessionId: 'thread', extra: 'dropped' },
      'Bad Harness': { harness: 'claude-desktop', sessionId: 'x' },
      'No Id': { harness: 'claude' },
    },
    'pkg/mission_empty/': { 'Bad': 'not a session' },
    'pkg/mission_list/': [],
  });
  assert.deepStrictEqual(Object.keys(read), [MISSION]);
  assert.deepStrictEqual(taskSession(read, MISSION, 'Good Task'), { harness: 'codex', sessionId: 'thread' });
  assert.strictEqual(taskSession(read, MISSION, 'Bad Harness'), undefined);
  assert.deepStrictEqual(readTaskSessions(undefined), {});
  assert.deepStrictEqual(readTaskSessions('text'), {});
});

test('remembering writes the store under its own key only when a reported session changes it', async () => {
  assert.strictEqual(TASK_SESSIONS_KEY, 'gurita.taskSessions');
  const state = storage();
  await rememberSessions(state, MISSION, []);
  assert.strictEqual(state.writes, 0, 'nothing reported writes nothing');
  const reported = [{ title: 'First Task', harness: 'claude' as const, sessionId: 'session-1' }];
  await rememberSessions(state, MISSION, reported);
  assert.strictEqual(state.writes, 1);
  assert.deepStrictEqual(state.get(TASK_SESSIONS_KEY), { [MISSION]: { 'First Task': { harness: 'claude', sessionId: 'session-1' } } });
  await rememberSessions(state, MISSION, reported);
  assert.strictEqual(state.writes, 1, 'a session already remembered as it stands writes nothing');
  await rememberSessions(state, MISSION, [...reported, { title: 'Second Task', harness: 'codex', sessionId: 'thread-2' }]);
  assert.strictEqual(state.writes, 2);
  assert.deepStrictEqual(taskSession(storedTaskSessions(state), MISSION, 'Second Task'), { harness: 'codex', sessionId: 'thread-2' });
});
