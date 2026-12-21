import { test } from 'node:test';
import * as assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { readRunningLine, readStepSession, runsSteps, stepLines, withStepSessionFile } from '../stepSessions';

// What tells the extension the session of a chain's or an Auto-assign run's running step: the session
// file's text as it reads it, and that file as the bundled runner really writes it, run here over
// stand-in commands, no model session started.

const RUNNER = path.join(__dirname, '..', '..', 'runner.py');

const entry = (line: number, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  line,
  total: 3,
  skill: 'derive-tasks',
  harness: 'claude',
  session_id: `id-${line}`,
  started: 1795791005,
  ...over,
});
const read = (line: unknown, ...sessions: unknown[]): unknown => readStepSession(JSON.stringify({ line, sessions }));

test('the step session file is handed directly after the command of a chain and an Auto-assign run alone', () => {
  assert.deepStrictEqual(withStepSessionFile(['r.py', 'chain', '--', 'a'], 'F'), ['r.py', 'chain', '--session-file', 'F', '--', 'a']);
  assert.deepStrictEqual(['chain', 'assign', 'loop'].map((command) => runsSteps(['r.py', command])), [true, true, false]);
});

test("a run's lines are read from its arguments, and the line running from its session file whether or not that step has a session", () => {
  assert.deepStrictEqual(stepLines(['r.py', 'chain', '--finished-file', 'F', '--', 'a', 'b --line c']), ['a', 'b --line c']);
  assert.deepStrictEqual(stepLines(['r.py', 'assign', '--line', 'claude -p "x"', '--title', 'T']), ['claude -p "x"']);
  assert.strictEqual(readRunningLine(JSON.stringify({ line: 2, sessions: [entry(1)] })), 2);
  for (const text of ['', 'null', '{}', '{"line": 0}', '{"line": "1"}']) {
    assert.strictEqual(readRunningLine(text), undefined, text);
  }
});

test("the last entry is the running step's session only while it names the line running", () => {
  assert.deepStrictEqual(read(2, entry(1), entry(2)), { line: 2, total: 3, skill: 'derive-tasks', harness: 'claude', sessionId: 'id-2' });
  assert.deepStrictEqual(read(1, entry(1, { skill: null })), { line: 1, total: 3, harness: 'claude', sessionId: 'id-1' });
  assert.strictEqual(read(3, entry(1), entry(2)), undefined, 'the chain has moved on');
  assert.strictEqual(read(1), undefined, 'no step had one');
});

test('a text or an entry not in form tells no session', () => {
  for (const text of ['', 'x', 'null', '[]', '3', '{}', '{"line": 1}', '{"line": 1, "sessions": {}}', '{"line": 1, "sessions": [null]}']) {
    assert.strictEqual(readStepSession(text), undefined, text);
  }
  assert.strictEqual(read(undefined, entry(1)), undefined, 'a file naming no running line');
  assert.strictEqual(read(1, entry(1, { harness: 'other' })), undefined);
  assert.strictEqual(read(1, entry(1, { session_id: ' ' })), undefined);
  assert.strictEqual(read(4, entry(4)), undefined, 'a line past the total');
});

test("the runner's own file tells each step's session while it runs, and none while a step without one does", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-step-sessions-'));
  try {
    const bin = path.join(directory, 'bin');
    fs.mkdirSync(bin);
    const file = path.join(directory, 'sessions.json');
    // The stand-in keeps the file as it stands while it runs, then ends its print on a success line.
    fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\ncp '${file}' "${directory}/$2"\necho 'Task completed.'\n`, { mode: 0o755 });
    const kept = path.join(directory, 'shell');
    const lines = ['claude -p "/gurita:complete-task x"', `cp '${file}' '${kept}'`];
    // The runner reads its fixed lines from the `bundled/` beside it, which only a package build
    // writes, so it runs as a copy beside a fixed-line file of its own holding the stand-in's line.
    const runner = path.join(directory, 'runner.py');
    fs.copyFileSync(RUNNER, runner);
    fs.mkdirSync(path.join(directory, 'bundled'));
    fs.writeFileSync(path.join(directory, 'bundled', 'fixed_lines.tsv'), 'success\tTask completed.\n');
    const run = spawnSync('python3', [runner, 'chain', '--close-when-finished', '--session-file', file, '--', ...lines], {
      encoding: 'utf8',
      env: { PATH: `${bin}:${process.env.PATH}`, HOME: directory, SHELL: '/bin/sh' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.strictEqual(run.status, 0, run.stdout + run.stderr);
    const id = JSON.parse(fs.readFileSync(file, 'utf8')).sessions[0].session_id as string;
    assert.deepStrictEqual(readStepSession(fs.readFileSync(path.join(directory, id), 'utf8')), { line: 1, total: 2, skill: 'complete-task', harness: 'claude', sessionId: id });
    assert.strictEqual(readStepSession(fs.readFileSync(kept, 'utf8')), undefined);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
