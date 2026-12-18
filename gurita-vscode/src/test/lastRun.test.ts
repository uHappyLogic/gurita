import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { countAnswers, countAnswerSubjects, parseRemoteSessionId, parseRunEnd, readHead, readRemoteSessionId, readRunEnd } from '../lastRun';

const MISSION = 'lib/mission_alpha/';
const OTHER = 'lib/mission_beta/';

const IDENTITY = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false'];

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', [...IDENTITY, ...args], { cwd, encoding: 'utf8' });
}

/** A git repository holding the two missions' question documents in one first commit. */
function repository(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-last-run-')));
  git(root, 'init', '-q');
  for (const mission of [MISSION, OTHER]) {
    fs.mkdirSync(path.join(root, mission), { recursive: true });
    fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), '<open-questions>\n</open-questions>\n');
  }
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', `Mission-definition: ${MISSION}`);
  return root;
}

/** Commits a change to the question document of `mission` with the message `message`, read from standard input. */
function commit(root: string, mission: string, message: string): void {
  const file = path.join(root, mission, 'open_questions.xml');
  fs.appendFileSync(file, `<!-- ${Math.random()} -->\n`);
  git(root, 'add', '-A');
  execFileSync('git', [...IDENTITY, 'commit', '-q', '-F', '-'], { cwd: root, input: message });
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'lastRun.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test("the end file's text reads as the runner's outcome, with a stopped chain's line, total, and skill", () => {
  assert.deepStrictEqual(parseRunEnd('{"outcome": "finished", "line": null, "total": null, "skill": null}'), { outcome: 'finished' });
  assert.deepStrictEqual(
    parseRunEnd(JSON.stringify({ outcome: 'stopped', line: 3, total: 5, skill: 'review-mission-requirements' }, null, 2)),
    { outcome: 'stopped', line: 3, total: 5, skill: 'review-mission-requirements' },
  );
  assert.deepStrictEqual(parseRunEnd('{"outcome": "stopped", "line": 2, "total": 4, "skill": null}'), { outcome: 'stopped', line: 2, total: 4 }, 'a line invoking no skill names none');
  assert.deepStrictEqual(parseRunEnd('{"outcome": "stopped", "line": null, "total": null, "skill": null}'), { outcome: 'stopped' }, 'a task run or an assigning run that stopped names no line');
  assert.deepStrictEqual(parseRunEnd('{"outcome": "stopped", "line": 6, "total": 5}'), { outcome: 'stopped' }, 'a line past the total is not kept');
  assert.deepStrictEqual(parseRunEnd(''), { outcome: 'stopped' }, 'a text that is no object reads as stopped');
  assert.deepStrictEqual(parseRunEnd('{"outcome": "done"}'), { outcome: 'stopped' }, 'an outcome not told finished reads as stopped');
  assert.deepStrictEqual(readRunEnd(path.join(os.tmpdir(), 'gurita-no-such-end-file')), { outcome: 'stopped' }, 'a file that cannot be read reads as stopped');
});

test("a log's print counts its answer subjects, every other subject passed over", () => {
  const print = [
    'Recommendation-answer: Data file format',
    'Requirements-review: lib/mission_alpha/',
    'Alternative-answer: Cache size',
    'Manual-answer: Naming',
    'Manual-answer: ',
    'Undo Manual-answer: Naming',
    '',
  ].join('\n');
  assert.strictEqual(countAnswerSubjects(print), 3);
  assert.strictEqual(countAnswerSubjects(''), 0);
});

test("the answers counted since a noted HEAD are the mission's answer commits made after it, and nothing else", async () => {
  const root = repository();
  commit(root, MISSION, 'Recommendation-answer: Made before the run\n\nold — before');
  const head = await readHead(root);
  assert.ok(head !== undefined && /^[0-9a-f]{40}$/.test(head), 'HEAD reads as its commit');
  assert.strictEqual(await countAnswers(root, MISSION, head), 0, 'no commit made since answers nothing');

  commit(root, MISSION, 'Recommendation-answer: Data file format\n\ncsv — CSV is read with the standard library');
  assert.strictEqual(await countAnswers(root, MISSION, head), 1, 'a single answer counts one');
  commit(root, MISSION, 'Requirements-review: lib/mission_alpha/\n\nManual-answer: a line of a body is no answer');
  commit(root, OTHER, "Alternative-answer: Another mission's question\n\nx — y");
  commit(root, MISSION, 'Alternative-answer: Cache size\n\nsmall — 64 entries');
  commit(root, MISSION, 'Manual-answer: Naming\n\nCall it gurita. It is short.\n\nCo-Authored-By: A <a@example.com>');
  assert.strictEqual(await countAnswers(root, MISSION, head), 3);
  assert.strictEqual(await countAnswers(root, OTHER, head), 1, "another mission's answers are its own");
});

test('a git read that fails reads as undefined, never as a count of none', async () => {
  const bare = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-last-run-none-')));
  assert.strictEqual(await readHead(bare), undefined, 'a directory holding no repository has no HEAD');
  git(bare, 'init', '-q');
  assert.strictEqual(await readHead(bare), undefined, 'nor has a repository holding no commit');
  const root = repository();
  assert.strictEqual(await countAnswers(root, MISSION, 'not-a-commit'), undefined);
  assert.strictEqual(await countAnswers(root, MISSION, 'deadbeefdeadbeef'), undefined, 'a commit git does not hold reads as failed');
  assert.strictEqual(await readHead(root, path.join(os.tmpdir(), 'gurita-no-such-git')), undefined, 'a git that cannot be started reads as failed');
});

test("an id file's text reads as the remote session's id on its first line, one word, and anything else as none", () => {
  assert.strictEqual(parseRemoteSessionId('session_01AbCdEf\n'), 'session_01AbCdEf');
  assert.strictEqual(parseRemoteSessionId('  session_01AbCdEf  '), 'session_01AbCdEf', 'the line is trimmed');
  assert.strictEqual(parseRemoteSessionId(''), undefined, 'an empty file names none');
  assert.strictEqual(parseRemoteSessionId('\nsession_01'), undefined, 'a blank first line names none');
  assert.strictEqual(parseRemoteSessionId('two words'), undefined);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-remote-id-'));
  const file = path.join(directory, 'remote-id');
  assert.strictEqual(readRemoteSessionId(file), undefined, 'a file not standing names none');
  fs.writeFileSync(file, 'session_01AbCdEf\n');
  assert.strictEqual(readRemoteSessionId(file), 'session_01AbCdEf');
  fs.rmSync(directory, { recursive: true, force: true });
});
