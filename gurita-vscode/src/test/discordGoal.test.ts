import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { CUT_MARK, EMPTY_GOAL, GOAL_CAP, STATE_COLOURS, cutGoal, goalEmbed, parseGitHubRemote, readWholeFile, readWholeGoal, requirementsLink, requirementsPath, wholeGoalLine } from '../discordGoal';
import { MISSION_STATES } from '../discordStore';

// The goal's cut, the embed, and the link's parts, composed from values written out here, then the
// link and both fallbacks read from temporary git repositories. A push is made to a bare repository
// beside the checkout or stood in for by the remote-tracking branch it leaves; nothing is fetched
// and no connection is opened.

const MISSION = 'gurita-vscode/mission_x/';
const FILE = 'gurita-vscode/mission_x/requirements.md';
const GITHUB = 'https://github.com/acme/widgets.git';
const FALLBACK = { path: FILE };

/** `count` words of nine letters each, joined by single spaces: ten characters a word but the last. */
function words(count: number): string {
  return Array.from({ length: count }, () => 'abcdefghi').join(' ');
}

test('a goal of up to 1,100 characters stands whole', () => {
  assert.strictEqual(GOAL_CAP, 1100);
  assert.strictEqual(cutGoal('A short goal.'), 'A short goal.');
  assert.strictEqual(cutGoal('  A goal between blank lines.\n\n'), 'A goal between blank lines.');
  const atCap = `${words(109)} ${'x'.repeat(10)}`;
  assert.strictEqual(atCap.length, 1100);
  assert.strictEqual(cutGoal(atCap), atCap);
  assert.strictEqual(cutGoal(`**Bold** and\n\n- a list\n- of two`), '**Bold** and\n\n- a list\n- of two', 'its own Markdown is kept');
});

test('a longer goal is cut at the last whole word within 1,100 characters and ended with (...)', () => {
  // 111 words: the 110th ends at character 1,099 and the 111th would end past the cap.
  const cut = cutGoal(words(111));
  assert.strictEqual(cut, `${words(110)} ${CUT_MARK}`);
  assert.strictEqual(CUT_MARK, '(...)');
  // A word ending exactly at the cap is whole, so it is kept.
  const exact = `${words(109)} ${'x'.repeat(10)}`;
  assert.strictEqual(cutGoal(`${exact} and more`), `${exact} ${CUT_MARK}`);
  // One character past the cap inside a word drops that word whole.
  assert.strictEqual(cutGoal(`${words(109)} ${'x'.repeat(11)}`), `${words(109)} ${CUT_MARK}`);
  // A cut falling in a run of line breaks leaves none before the mark.
  assert.strictEqual(cutGoal(`${words(109)}\n\n${'x'.repeat(20)}`), `${words(109)} ${CUT_MARK}`);
  // A single word longer than the cap has no whole word within it and is cut at the cap.
  assert.strictEqual(cutGoal('y'.repeat(1500)), `${'y'.repeat(1100)} ${CUT_MARK}`);
  for (const goal of [words(111), words(400), 'y'.repeat(1500)]) {
    assert.ok(cutGoal(goal).length <= GOAL_CAP + 1 + CUT_MARK.length, 'the goal kept is within the cap');
  }
});

test("the embed holds the goal with the whole goal's line beneath it, coloured by the mission's state", () => {
  const url = 'https://github.com/acme/widgets/blob/main/gurita-vscode/mission_x/requirements.md';
  assert.deepStrictEqual(goalEmbed('A goal.', 'running', { path: FILE, url }), {
    description: `A goal.\n\n[Whole goal on GitHub](${url})`,
    color: STATE_COLOURS.running,
  });
  assert.deepStrictEqual(goalEmbed('A goal.', 'idle', FALLBACK), {
    description: 'A goal.\n\nWhole goal at the machine: gurita-vscode/mission\\_x/requirements.md',
    color: STATE_COLOURS.idle,
  });
  assert.deepStrictEqual(goalEmbed(words(111), 'stopped', FALLBACK).description, `${words(110)} ${CUT_MARK}\n\n${wholeGoalLine(FALLBACK)}`);
  assert.deepStrictEqual(goalEmbed('  \n', 'waiting', FALLBACK).description, `${EMPTY_GOAL}\n\n${wholeGoalLine(FALLBACK)}`);
  const colours = MISSION_STATES.map((state) => goalEmbed('A goal.', state, FALLBACK).color);
  assert.deepStrictEqual(colours, MISSION_STATES.map((state) => STATE_COLOURS[state]));
  assert.strictEqual(new Set(colours).size, MISSION_STATES.length, 'each state has a colour of its own');
  for (const colour of colours) {
    assert.ok(typeof colour === 'number' && Number.isInteger(colour) && colour >= 0 && colour <= 0xffffff);
  }
});

test('the fallback line holds the file path as plain text, shown as written', () => {
  // Each mark Discord's Markdown reads is escaped, so the line shows `Whole goal at the machine: gurita-vscode/mission_x/requirements.md`.
  assert.strictEqual(wholeGoalLine(FALLBACK), 'Whole goal at the machine: gurita-vscode/mission\\_x/requirements.md');
  assert.strictEqual(wholeGoalLine(FALLBACK).replace(/\\(.)/g, '$1'), 'Whole goal at the machine: gurita-vscode/mission_x/requirements.md');
  assert.strictEqual(wholeGoalLine({ path: 'mission_a/requirements.md' }), 'Whole goal at the machine: mission\\_a/requirements.md');
});

test("a GitHub remote's owner and repository are read from each form git writes an address in", () => {
  const acme = { owner: 'acme', repo: 'widgets' };
  for (const remote of [
    'https://github.com/acme/widgets.git',
    'https://github.com/acme/widgets',
    'https://github.com/acme/widgets/',
    'http://github.com/acme/widgets.git',
    'https://someone@github.com/acme/widgets.git',
    'https://www.github.com/acme/widgets',
    'git@github.com:acme/widgets.git',
    'git@github.com:acme/widgets',
    'ssh://git@github.com/acme/widgets.git',
    'ssh://git@ssh.github.com:443/acme/widgets.git',
    'git://github.com/acme/widgets.git',
    'https://GitHub.com/acme/widgets.git\n',
  ]) {
    assert.deepStrictEqual(parseGitHubRemote(remote), acme, remote);
  }
  assert.deepStrictEqual(parseGitHubRemote('git@github.com:uHappyLogic/gurita.git'), { owner: 'uHappyLogic', repo: 'gurita' });
  assert.deepStrictEqual(parseGitHubRemote('https://github.com/acme/widgets.js.git'), { owner: 'acme', repo: 'widgets.js' });
  for (const remote of [
    'https://gitlab.com/acme/widgets.git',
    'git@bitbucket.org:acme/widgets.git',
    'https://github.example.com/acme/widgets.git',
    'https://notgithub.com/acme/widgets.git',
    'https://github.com/acme',
    'https://github.com/acme/widgets/extra',
    '/srv/git/widgets.git',
    '../widgets.git',
    '',
  ]) {
    assert.strictEqual(parseGitHubRemote(remote), undefined, remote);
  }
});

test('the link is made of the owner, the repository, the local branch, and the mission path', () => {
  const acme = { owner: 'acme', repo: 'widgets' };
  assert.strictEqual(requirementsPath(MISSION), FILE);
  assert.strictEqual(requirementsPath('mission_a/'), 'mission_a/requirements.md');
  assert.strictEqual(requirementsLink(acme, 'main', requirementsPath(MISSION)), 'https://github.com/acme/widgets/blob/main/gurita-vscode/mission_x/requirements.md');
  assert.strictEqual(requirementsLink({ owner: 'uHappyLogic', repo: 'gurita' }, 'main', requirementsPath('mission_a/')), 'https://github.com/uHappyLogic/gurita/blob/main/mission_a/requirements.md');
  // A branch's slashes stay, and whatever a URL or a Markdown link would read is encoded.
  assert.strictEqual(requirementsLink(acme, 'feature/new layout', requirementsPath(MISSION)), `https://github.com/acme/widgets/blob/feature/new%20layout/${FILE}`);
  assert.strictEqual(requirementsLink(acme, 'fix#12', 'docs (old)/mission_x/requirements.md'), 'https://github.com/acme/widgets/blob/fix%2312/docs%20%28old%29/mission_x/requirements.md');
});

/** A temporary project: a git repository on the branch `main` holding the mission's `requirements.md` in one commit. */
function project(): { root: string; git: (...args: string[]) => void; done: () => void } {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-goal-')));
  const root = path.join(base, 'project');
  fs.mkdirSync(root);
  const git = (...args: string[]): void => void execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  fs.mkdirSync(path.join(root, MISSION), { recursive: true });
  fs.writeFileSync(path.join(root, FILE), '# X\n\n## Goal\n\nA goal.\n');
  git('add', '-A');
  git('commit', '-q', '-m', `Mission-definition: ${MISSION}`);
  return { root, git, done: () => fs.rmSync(base, { recursive: true, force: true }) };
}

test("a pushed mission's link names origin's repository and the branch checked out, by its local name", async () => {
  const { root, git, done } = project();
  try {
    git('remote', 'add', 'origin', GITHUB);
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), { path: FILE, url: `https://github.com/acme/widgets/blob/main/${FILE}` });

    // A commit not yet pushed changes nothing: the address changes only with the branch checked out.
    fs.appendFileSync(path.join(root, FILE), '\nMore.\n');
    git('commit', '-q', '-am', 'More');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), { path: FILE, url: `https://github.com/acme/widgets/blob/main/${FILE}` });

    // Another branch checked out and pushed under its own name: the link names it.
    git('checkout', '-q', '-b', 'feature/forum');
    git('update-ref', 'refs/remotes/origin/feature/forum', 'HEAD');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), { path: FILE, url: `https://github.com/acme/widgets/blob/feature/forum/${FILE}` });

    // An ssh address of origin gives the same repository.
    git('remote', 'set-url', 'origin', 'git@github.com:acme/widgets.git');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), { path: FILE, url: `https://github.com/acme/widgets/blob/feature/forum/${FILE}` });
  } finally {
    done();
  }
});

test('the repository is read from the remote named origin alone, whatever other remote stands', async () => {
  const { root, git, done } = project();
  try {
    // A GitHub remote under another name, the branch pushed there and tracked: origin is still the one read.
    git('remote', 'add', 'upstream', 'https://github.com/other/fork.git');
    git('update-ref', 'refs/remotes/upstream/main', 'HEAD');
    git('config', 'branch.main.remote', 'upstream');
    git('config', 'branch.main.merge', 'refs/heads/main');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'no remote is named origin');

    git('remote', 'add', 'origin', GITHUB);
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'the file is pushed to upstream, not to origin');

    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), { path: FILE, url: `https://github.com/acme/widgets/blob/main/${FILE}` });
  } finally {
    done();
  }
});

test("with no GitHub origin the file's path stands in the link's place", async () => {
  const { root, git, done } = project();
  try {
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'no remote at all');
    assert.strictEqual(wholeGoalLine(await readWholeGoal(root, MISSION)), 'Whole goal at the machine: gurita-vscode/mission\\_x/requirements.md');

    // An origin on another host, the file pushed to it.
    git('remote', 'add', 'origin', 'https://gitlab.com/acme/widgets.git');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'origin is not on GitHub');

    // An origin that is a repository on this machine, really pushed to.
    const bare = path.join(path.dirname(root), 'origin.git');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare], { stdio: 'ignore' });
    git('remote', 'set-url', 'origin', bare);
    git('push', '-q', 'origin', 'main');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'origin is a local path');
  } finally {
    done();
  }
});

test("a mission whose requirements.md is not yet pushed shows the path until a later read finds the file pushed", async () => {
  const { root, git, done } = project();
  try {
    // Origin holds the branch as it stood before the mission was defined.
    const bare = path.join(path.dirname(root), 'origin.git');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare], { stdio: 'ignore' });
    git('remote', 'add', 'origin', bare);
    const defined = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    git('checkout', '-q', '--orphan', 'before');
    git('rm', '-rq', '--cached', '.');
    git('commit', '-q', '--allow-empty', '-m', 'Before the mission');
    git('push', '-q', 'origin', 'before:main');
    git('checkout', '-q', '-f', 'main');
    git('remote', 'set-url', 'origin', GITHUB);
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'origin/main stands without the file');
    assert.strictEqual(wholeGoalLine(await readWholeGoal(root, MISSION)), 'Whole goal at the machine: gurita-vscode/mission\\_x/requirements.md');

    // The mission's commit is pushed: the next read gives the link, nothing held from the last.
    git('remote', 'set-url', 'origin', bare);
    git('push', '-q', '-f', 'origin', 'main');
    git('remote', 'set-url', 'origin', GITHUB);
    assert.strictEqual(execFileSync('git', ['rev-parse', 'refs/remotes/origin/main'], { cwd: root, encoding: 'utf8' }).trim(), defined);
    const whole = await readWholeGoal(root, MISSION);
    assert.deepStrictEqual(whole, { path: FILE, url: `https://github.com/acme/widgets/blob/main/${FILE}` });
    assert.strictEqual(wholeGoalLine(whole), `[Whole goal on GitHub](https://github.com/acme/widgets/blob/main/${FILE})`);
  } finally {
    done();
  }
});

test('a branch never pushed under its local name, and no branch checked out, show the path', async () => {
  const { root, git, done } = project();
  try {
    git('remote', 'add', 'origin', GITHUB);
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'main has no remote-tracking branch');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    assert.deepStrictEqual(await readWholeFile(root, FILE), { path: FILE, url: `https://github.com/acme/widgets/blob/main/${FILE}` });
    assert.deepStrictEqual(await readWholeFile(root, 'ideas/spark/idea.md'), { path: 'ideas/spark/idea.md' }, 'a file not yet pushed, an idea\'s alike');

    // The file is pushed on main, while the branch checked out stands on origin under no name of its own.
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', '-b', 'work');
    git('config', 'branch.work.remote', 'origin');
    git('config', 'branch.work.merge', 'refs/heads/main');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'the link would name work, which origin does not hold');

    git('checkout', '-q', '--detach', 'main');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION), FALLBACK, 'a detached HEAD names no branch');

    assert.deepStrictEqual(await readWholeGoal(path.dirname(root), MISSION), FALLBACK, 'a directory that is no repository');
    assert.deepStrictEqual(await readWholeGoal(root, MISSION, path.join(root, 'no-such-git')), FALLBACK, 'git could not be started');
  } finally {
    done();
  }
});
