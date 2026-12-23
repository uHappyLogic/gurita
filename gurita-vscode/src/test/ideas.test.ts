import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Idea, findIdeas, missionIdea, parseReviewed, readIdeas, readRemovedHandover, readReviewed } from '../ideas';

const GUIDE = 'ideas/getting-started-guide/';

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, stdio: 'ignore' });
}

/** A fresh git work tree holding `files`, by path from its top level, nothing committed. */
function project(files: Record<string, string> = {}): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-ideas-')));
  git(root, 'init', '-q');
  write(root, files);
  return root;
}

function write(root: string, files: Record<string, string>): void {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
}

/** Commits all that stands in `root` under `subject`, an empty commit when nothing changed. */
function commit(root: string, subject: string): void {
  git(root, 'add', '.');
  git(root, 'commit', '-q', '--allow-empty', '-m', subject);
}

/** An idea's document: its title line, its goal, and `questions` as its open questions section. */
function idea(title: string, questions = ''): string {
  return `${title}\n\n## Goal\n\nA goal.\n${questions === '' ? '' : `\n## Open questions\n\n${questions}`}`;
}

const TWO_QUESTIONS = '### Who it is for\n\nWho reads it?\n\n### How long it is\n\nHow many pages?\n';

/** The ideas of `root`, the read having to succeed. */
async function ideasOf(root: string): Promise<Idea[]> {
  const read = await readIdeas(root);
  assert.strictEqual(read.state, 'read', JSON.stringify(read));
  return (read as { ideas: Idea[] }).ideas;
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'ideas.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('the ideas are exactly the directories directly under ideas/ at the top level that hold an idea.md, by directory name', () => {
  const root = project({
    'ideas/zeta/idea.md': idea('# Zeta'),
    'ideas/alpha beta/idea.md': idea('# Alpha'),
    'ideas/draft.md': '# A draft\n',
    'ideas/notes/README.md': '# Notes\n',
    'ideas/group/nested/idea.md': idea('# Nested'),
    'ideas/idea.md': idea('# Not in a directory of its own'),
    'ideas/odd/idea.md/file.txt': 'a directory named idea.md\n',
    'lib/ideas/elsewhere/idea.md': idea('# Elsewhere'),
    'docs/idea.md': idea('# Outside'),
  });
  assert.deepStrictEqual(findIdeas(root), ['ideas/alpha beta/', 'ideas/zeta/']);
});

test('a project with no ideas directory holds no idea', async () => {
  const root = project();
  assert.deepStrictEqual(findIdeas(root), []);
  assert.deepStrictEqual(await readIdeas(root), { state: 'read', ideas: [] });
});

test("a mission's idea is the one directly under ideas/ whose handover mark names the mission's path exactly", async () => {
  const handed = (title: string, mission: string) => idea(title, `Handed over as \`${mission}\`. Every further decision is made there.\n`);
  const root = project({
    'ideas/alpha/idea.md': handed('# Alpha', 'lib/mission_guide/'),
    'ideas/beta/idea.md': handed('# Beta', 'lib/mission_guide-two/'),
    'ideas/gamma/idea.md': idea('# Gamma', TWO_QUESTIONS),
    'ideas/group/nested/idea.md': handed('# Nested', 'lib/mission_nested/'),
    'lib/mission_gamma/requirements.md': '# Gamma\n\n## Goal\n\nDeliver `ideas/gamma/idea.md`.\n',
  });
  const read = await readIdeas(root);
  assert.strictEqual(missionIdea(read, 'lib/mission_guide/')?.path, 'ideas/alpha/');
  assert.strictEqual(missionIdea(read, 'lib/mission_guide-two/')?.path, 'ideas/beta/');
  for (const none of ['lib/mission_guide', 'mission_guide/', 'lib/mission_gamma/', 'lib/mission_nested/']) {
    assert.strictEqual(missionIdea(read, none), undefined, `${none} has none, a goal's text naming an idea counting for nothing`);
  }
  assert.strictEqual(missionIdea({ state: 'failed', cause: 'EACCES' }, 'lib/mission_guide/'), undefined);
});

test('an ideas directory that cannot be read fails the read with its cause, and never reads as holding no idea', async (t) => {
  const root = project({ [`${GUIDE}idea.md`]: idea('# Guide') });
  // The module itself, which the compiled namespace import only looks through.
  const listing = t.mock.method(require('node:fs') as typeof fs, 'readdirSync', () => {
    throw Object.assign(new Error('EACCES: permission denied, scandir'), { code: 'EACCES' });
  });
  assert.deepStrictEqual(await readIdeas(root), { state: 'failed', cause: 'EACCES: permission denied, scandir' });
  listing.mock.restore();
  assert.strictEqual((await ideasOf(root)).length, 1);
});

test("an idea carries its document's parts and its title, its path standing for a missing or blank one with no departure told", async () => {
  const root = project({
    'ideas/blank/idea.md': idea('# '),
    'ideas/missing/idea.md': '## Goal\n\nA goal.\n',
    'ideas/titled/idea.md': idea('# A  getting started\tguide', TWO_QUESTIONS),
  });
  const ideas = await ideasOf(root);
  assert.deepStrictEqual(
    ideas.map((each) => [each.path, each.title]),
    [
      ['ideas/blank/', 'ideas/blank/'],
      ['ideas/missing/', 'ideas/missing/'],
      ['ideas/titled/', 'A getting started guide'],
    ],
  );
  for (const { document } of ideas) {
    assert.deepStrictEqual([document.goal.state, document.questions.state, document.decisions.state], ['read', 'read', 'read']);
  }
  const { questions } = ideas[2].document;
  assert.deepStrictEqual(questions.state === 'read' && questions.content.map((each) => each.title), ['Who it is for', 'How long it is']);
});

test('an idea moves through its four states: no review recorded, open questions standing, reviewed with none, and handed over', async () => {
  const root = project({ [`${GUIDE}idea.md`]: idea('# Guide') });
  const state = async () => (await ideasOf(root))[0].state;
  assert.deepStrictEqual(await state(), { state: 'no-review' }, 'in a repository with no commit yet');
  commit(root, `Idea-opening: ${GUIDE}`);
  assert.deepStrictEqual(await state(), { state: 'no-review' });

  // Questions written by hand: the state is still told from the missing review commit alone.
  write(root, { [`${GUIDE}idea.md`]: idea('# Guide', TWO_QUESTIONS) });
  assert.deepStrictEqual(await state(), { state: 'no-review' });
  commit(root, `Idea-review: ${GUIDE}`);
  assert.deepStrictEqual(await state(), { state: 'open-questions', count: 2 });

  write(root, { [`${GUIDE}idea.md`]: idea('# Guide') });
  commit(root, `Idea-input: ${GUIDE}`);
  assert.deepStrictEqual(await state(), { state: 'reviewed' });

  write(root, { [`${GUIDE}idea.md`]: idea('# Guide', `Handed over as \`docs/mission_guide/\`.\n\n${TWO_QUESTIONS}`) });
  commit(root, 'Mission-definition: docs/mission_guide/');
  const [handed] = await ideasOf(root);
  assert.deepStrictEqual(handed.state, { state: 'handed-over' }, 'whatever questions still stand');
  assert.deepStrictEqual(handed.document.handover, { mission: 'docs/mission_guide/' });
});

test('an idea never reviewed is handed over all the same once its mark stands', async () => {
  const root = project({ [`${GUIDE}idea.md`]: idea('# Guide', 'Handed over as `mission_guide/`.\n') });
  commit(root, 'Mission-definition: mission_guide/');
  assert.deepStrictEqual((await ideasOf(root))[0].state, { state: 'handed-over' });
});

test("only a review commit naming the idea's own path counts for it", async () => {
  const root = project({ 'ideas/guide/idea.md': idea('# Guide'), 'ideas/guide-two/idea.md': idea('# Second') });
  commit(root, 'Idea-review: ideas/guide-two/');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'Notes', '-m', 'Idea-review: ideas/guide/');
  assert.deepStrictEqual(
    (await ideasOf(root)).map((each) => [each.path, each.state.state]),
    [
      ['ideas/guide/', 'no-review'],
      ['ideas/guide-two/', 'reviewed'],
    ],
  );
  assert.deepStrictEqual(parseReviewed('Idea-review: ideas/a b/\r\nRe: Idea-review: ideas/c/\n\n'), new Set(['ideas/a b/']));
});

test('a state resting on what did not read is unread with the cause, the other ideas staying read', async () => {
  const root = project({
    'ideas/broken/idea.md': idea('# Broken', '### Same\n\nOne?\n\n### same\n\nTwo?\n'),
    'ideas/whole/idea.md': idea('# Whole'),
  });
  commit(root, 'Idea-review: ideas/broken/');
  commit(root, 'Idea-review: ideas/whole/');
  const [broken, whole] = await ideasOf(root);
  assert.strictEqual(broken.document.questions.state, 'failed');
  assert.deepStrictEqual(broken.state, { state: 'unread', cause: (broken.document.questions as { message: string }).message });
  assert.strictEqual(broken.document.goal.state, 'read');
  assert.deepStrictEqual(whole.state, { state: 'reviewed' });

  const failed = await readReviewed(root, 'gurita-no-such-git');
  assert.ok(failed.state === 'failed' && /ENOENT/.test(failed.cause), JSON.stringify(failed));
  const read = await readIdeas(root, 'gurita-no-such-git');
  assert.deepStrictEqual(read.state === 'read' && read.ideas.map((each) => each.state), [
    { state: 'unread', cause: failed.cause },
    { state: 'unread', cause: failed.cause },
  ]);
});

test('an uncommitted change is read as the document stands and told by nothing', async () => {
  const root = project({ [`${GUIDE}idea.md`]: idea('# Guide') });
  commit(root, `Idea-review: ${GUIDE}`);
  write(root, { [`${GUIDE}idea.md`]: idea('# Guide', TWO_QUESTIONS) });
  const [dirty] = await ideasOf(root);
  commit(root, `Idea-change: ${GUIDE}`);
  assert.deepStrictEqual(await ideasOf(root), [dirty], 'committing the same text changes nothing in the read');
  assert.deepStrictEqual(Object.keys(dirty).sort(), ['document', 'path', 'state', 'title']);
});

test('an idea gone from the work tree had been handed over exactly when the last document git holds of it carries the mark, its removal committed or not', async () => {
  const marked = 'Handed over as `mission_guide/`.\n';
  const root = project({ 'ideas/handed/idea.md': idea('# Handed'), 'ideas/dropped/idea.md': idea('# Dropped', TWO_QUESTIONS) });
  commit(root, 'Two ideas');
  write(root, { 'ideas/handed/idea.md': idea('# Handed', marked) });
  commit(root, 'Handed over');
  const read = (at: string) => readRemovedHandover(root, at);
  const [handed, dropped] = [{ state: 'read', handedOver: true, mission: 'mission_guide/' }, { state: 'read', handedOver: false }];
  fs.rmSync(path.join(root, 'ideas'), { recursive: true });
  assert.deepStrictEqual([await read('ideas/handed/'), await read('ideas/dropped/')], [handed, dropped], 'the removal is not committed yet');
  commit(root, 'Both removed');
  commit(root, 'Something later');
  assert.deepStrictEqual([await read('ideas/handed/'), await read('ideas/dropped/')], [handed, dropped]);
  assert.deepStrictEqual(await read('ideas/never/'), dropped, 'git never held it');
  assert.strictEqual((await readRemovedHandover(root, 'ideas/handed/', path.join(root, 'no-git'))).state, 'failed');
});
