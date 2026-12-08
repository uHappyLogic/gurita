import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ANSWER_LENGTH, gitRunHistory, parseAnswers, parseRemoteSessionId, parseRunEnd, readAnswers, readCommits, readHead, readRemoteSessionId, readRunEnd, shortAnswer } from '../lastRun';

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

test("an embedded answer's short form is the body's text before its first spaced em dash, a typed one the body's first sentence cut to a fixed length", () => {
  assert.strictEqual(shortAnswer('Alternative-answer', 'csv — CSV, read with the standard library — and nothing else'), 'csv');
  assert.strictEqual(shortAnswer('Recommendation-answer', 'Only the headline sticks — A run that records every standing recommendation answers a dozen questions.\n'), 'Only the headline sticks');
  assert.strictEqual(shortAnswer('Recommendation-answer', 'CSV'), 'CSV', 'a body with no separator is the answer whole');
  assert.strictEqual(shortAnswer('Manual-answer', 'Use CSV. JSON was considered and set aside.\n\nCo-Authored-By: Someone <x@example.com>'), 'Use CSV.');
  assert.strictEqual(shortAnswer('Manual-answer', 'Use CSV\nfor every file'), 'Use CSV for every file', 'a body of no full sentence is its opening paragraph, its lines joined');
  const long = 'Scripted capture as an ordinary agent task, chosen over the standing pick (On-list maintainer task) and matching none of the alternatives';
  const cut = shortAnswer('Manual-answer', `${long}. More.`);
  assert.strictEqual(cut.length, ANSWER_LENGTH);
  assert.ok(cut.endsWith('…'), 'a cut opening ends in an ellipsis');
  assert.ok(long.startsWith(cut.slice(0, -1)));
  assert.strictEqual(shortAnswer('Manual-answer', 'version 1.2 stays. Then more.'), 'version 1.2 stays.', 'a full stop inside a number ends no sentence');
  assert.strictEqual(shortAnswer('Manual-answer', ''), '');
});

test("a log's print reads as the answered questions in its order, every other subject passed over", () => {
  const print = [
    '\x1eRecommendation-answer: Data file format\x1fcsv — CSV is read with the standard library\n\n',
    '\x1eRequirements-review: lib/mission_alpha/\x1f\n',
    '\x1eAlternative-answer: Cache size\x1fsmall — 64 entries\n',
    '\x1eManual-answer: Naming\x1fCall it gurita. It is short.\n\nCo-Authored-By: A <a@example.com>\n',
  ].join('');
  assert.deepStrictEqual(parseAnswers(print), [
    { title: 'Data file format', answer: 'csv' },
    { title: 'Cache size', answer: 'small' },
    { title: 'Naming', answer: 'Call it gurita.' },
  ]);
  assert.deepStrictEqual(parseAnswers(''), []);
});

test("the answers read since a noted HEAD are the mission's answer commits made after it, oldest first, and nothing else", async () => {
  const root = repository();
  commit(root, MISSION, 'Recommendation-answer: Made before the run\n\nold — before');
  const head = await readHead(root);
  assert.ok(head !== undefined && /^[0-9a-f]{40}$/.test(head), 'HEAD reads as its commit');
  assert.deepStrictEqual(await readAnswers(root, MISSION, head), [], 'no commit made since answers nothing');

  commit(root, MISSION, 'Recommendation-answer: Data file format\n\ncsv — CSV is read with the standard library');
  commit(root, MISSION, 'Requirements-review: lib/mission_alpha/\n');
  commit(root, OTHER, "Alternative-answer: Another mission's question\n\nx — y");
  commit(root, MISSION, 'Alternative-answer: Cache size\n\nsmall — 64 entries');
  commit(root, MISSION, 'Manual-answer: Naming\n\nCall it gurita. It is short.\n\nCo-Authored-By: A <a@example.com>');
  assert.deepStrictEqual(await readAnswers(root, MISSION, head), [
    { title: 'Data file format', answer: 'csv' },
    { title: 'Cache size', answer: 'small' },
    { title: 'Naming', answer: 'Call it gurita.' },
  ]);
  assert.deepStrictEqual(await readAnswers(root, OTHER, head), [{ title: "Another mission's question", answer: 'x' }], "another mission's answers are its own");
});

test('a git read that fails reads as undefined, never as an empty list', async () => {
  const bare = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-last-run-none-')));
  assert.strictEqual(await readHead(bare), undefined, 'a directory holding no repository has no HEAD');
  git(bare, 'init', '-q');
  assert.strictEqual(await readHead(bare), undefined, 'nor has a repository holding no commit');
  const root = repository();
  assert.strictEqual(await readAnswers(root, MISSION, 'not-a-commit'), undefined);
  assert.strictEqual(await readAnswers(root, MISSION, 'deadbeefdeadbeef'), undefined, 'a commit git does not hold reads as failed');
  assert.strictEqual(await readHead(root, path.join(os.tmpdir(), 'gurita-no-such-git')), undefined, 'a git that cannot be started reads as failed');
});

test('the commits read since a noted HEAD are the subjects of every commit made after it, oldest first, whatever they changed', async () => {
  const root = repository();
  const head = await readHead(root);
  assert.ok(head !== undefined);
  assert.deepStrictEqual(await readCommits(root, head), [], 'no commit made since reads as none');
  commit(root, MISSION, 'Manual-answer: Naming\n\nCall it gurita.');
  commit(root, OTHER, 'Task-completion: Add The Parser\n\n- the parser stands');
  assert.deepStrictEqual(await readCommits(root, head), ['Manual-answer: Naming', 'Task-completion: Add The Parser']);
  assert.deepStrictEqual(await gitRunHistory.commits?.(root, head), ['Manual-answer: Naming', 'Task-completion: Add The Parser'], 'the run history reads them');
  assert.strictEqual(await readCommits(root, 'not-a-commit'), undefined);
  assert.strictEqual(await readCommits(root, 'deadbeefdeadbeef'), undefined, 'a commit git does not hold reads as failed');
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
