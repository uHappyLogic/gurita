import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseIdeaDocument } from '../ideaDocument';
import { IdeaRow, NO_REVIEW_HINT, ideaHidden, ideaRow, ideaStatus, promotionNotice } from '../ideaRows';
import { Idea, ReviewedRead, ideaState } from '../ideas';

const GUIDE = 'ideas/guide/';
const IDLE = { running: false, stopped: false };
const REVIEWED: ReviewedRead = { state: 'read', paths: new Set([GUIDE]) };
const NOT_REVIEWED: ReviewedRead = { state: 'read', paths: new Set() };
const TWO_QUESTIONS = '### Who it is for\n\nWho reads it?\n\n### How long it is\n\nHow many pages?\n';
const DUPLICATED = '### Who it is for\n\nWho reads it?\n\n### Who it is for\n\nWho?\n';
const MARK = 'Handed over as `docs/mission_guide/`. Every further decision is made there.\n\n';

/** The idea whose document holds `questions` under its open questions heading, read against `reviewed`. */
function idea(questions: string, reviewed: ReviewedRead, title = '# A guide\n\n'): Idea {
  const document = parseIdeaDocument(`${title}## Goal\n\nA goal.\n\n## Open questions\n\n${questions}`);
  return { path: GUIDE, title: document.title ?? GUIDE, document, state: ideaState(GUIDE, document, reviewed) };
}

function hover(row: IdeaRow): string[] {
  return row.tooltip.split('\n');
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'ideaRows.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test("an idea's row tells its four states apart in its description, the hover text spelling the state out", () => {
  const none = ideaRow(idea(TWO_QUESTIONS, NOT_REVIEWED), IDLE);
  assert.strictEqual(none.label, 'A guide');
  assert.strictEqual(none.path, GUIDE);
  assert.strictEqual(none.description, 'No review recorded', 'whatever questions stand');
  assert.strictEqual(NO_REVIEW_HINT, 'A review pass that found nothing to raise or list leaves no record.');
  assert.deepStrictEqual(hover(none), ['A guide', GUIDE, 'State: no review recorded', NO_REVIEW_HINT, 'Open questions: 2', 'Run: not going']);

  const open = ideaRow(idea(TWO_QUESTIONS, REVIEWED), IDLE);
  assert.strictEqual(open.description, '2 Q');
  assert.deepStrictEqual(hover(open), ['A guide', GUIDE, 'State: open questions standing', 'Open questions: 2', 'Run: not going']);

  const reviewed = ideaRow(idea('', REVIEWED), IDLE);
  assert.strictEqual(reviewed.description, 'Reviewed');
  assert.deepStrictEqual(hover(reviewed), ['A guide', GUIDE, 'State: reviewed, no open question standing', 'Open questions: 0', 'Run: not going']);

  const handed = ideaRow(idea(MARK + TWO_QUESTIONS, REVIEWED), IDLE);
  assert.strictEqual(handed.description, 'Handed over');
  assert.deepStrictEqual(hover(handed), ['A guide', GUIDE, 'State: handed over', 'Open questions: 2', 'Run: not going']);
});

test('an idea is hidden only while the mission its mark names is live, with no run of it going and none stopped with its terminal open', () => {
  const live = new Set(['docs/mission_guide/', 'mission_other/']);
  const handed = idea(MARK + TWO_QUESTIONS, REVIEWED);
  assert.strictEqual(ideaHidden(handed, live, IDLE), true);
  assert.strictEqual(ideaHidden(handed, live, { running: true, stopped: false }), false, 'its promotion still goes');
  assert.strictEqual(ideaHidden(handed, live, { running: false, stopped: true }), false, 'its stopped promotion waits');
  assert.strictEqual(ideaHidden(handed, new Set(['mission_other/']), IDLE), false, 'no live mission stands at the path');
  assert.strictEqual(ideaHidden(idea('Handed over as a mission.\n', REVIEWED), live, IDLE), false, 'the mark names no path');
  assert.strictEqual(ideaHidden(idea(TWO_QUESTIONS, REVIEWED), live, IDLE), false, 'not handed over');
});

test('what did not read stands as the placeholder in its own slot, its cause in the hover text', () => {
  const cause = 'idea.md: the Short Title "Who it is for" at line 13 stands twice';
  const unread = ideaRow(idea(DUPLICATED, REVIEWED), IDLE);
  assert.strictEqual(unread.description, '? · ? Q', 'a reviewed idea is told by its questions, so neither reads');
  assert.deepStrictEqual(hover(unread), ['A guide', GUIDE, `State: not read (${cause})`, `Open questions: not read (${cause})`, 'Run: not going']);

  const none = ideaRow(idea(DUPLICATED, NOT_REVIEWED), IDLE);
  assert.strictEqual(none.description, 'No review recorded · ? Q', 'a state told without the questions stays told');
  assert.ok(none.tooltip.includes(`\nOpen questions: not read (${cause})\n`), none.tooltip);
  assert.strictEqual(ideaRow(idea(MARK + DUPLICATED, REVIEWED), IDLE).description, 'Handed over · ? Q');

  const git = ideaRow(idea(TWO_QUESTIONS, { state: 'failed', cause: 'fatal: bad object HEAD' }), IDLE);
  assert.strictEqual(git.description, '?', 'a failed git read leaves the state alone unread');
  assert.deepStrictEqual(hover(git).slice(2, 4), ['State: not read (fatal: bad object HEAD)', 'Open questions: 2']);
});

test('an idea with no title is labelled with its path, which its hover text names once', () => {
  const row = ideaRow(idea('', REVIEWED, ''), IDLE);
  assert.strictEqual(row.label, GUIDE);
  assert.deepStrictEqual(hover(row).slice(0, 2), [GUIDE, 'State: reviewed, no open question standing']);
});

test('an idea runs while a run of it goes, waits only on a stopped run, and is idle otherwise, its open questions being no wait', () => {
  const open = idea(TWO_QUESTIONS, REVIEWED);
  assert.strictEqual(ideaRow(open, IDLE).state, 'idle');
  assert.strictEqual(ideaRow(open, { running: false, stopped: true }).state, 'waiting');
  const going = ideaRow(open, { running: true, stopped: false });
  assert.strictEqual(going.state, 'running');
  assert.ok(going.tooltip.endsWith('\nRun: going'));
  assert.strictEqual(ideaRow(open, { running: true, stopped: true }).state, 'running', 'a going run stands before a stopped one');
});

test("an idea's window states the same states in words, the hint or the cause as the detail", () => {
  assert.deepStrictEqual(ideaStatus({ state: 'no-review' }), { text: 'No review recorded', detail: NO_REVIEW_HINT });
  assert.deepStrictEqual(ideaStatus({ state: 'open-questions', count: 1 }), { text: '1 open question standing' });
  assert.deepStrictEqual(ideaStatus({ state: 'open-questions', count: 3 }), { text: '3 open questions standing' });
  assert.deepStrictEqual(ideaStatus({ state: 'reviewed' }), { text: 'Reviewed, no open question standing' });
  assert.deepStrictEqual(ideaStatus({ state: 'handed-over' }), { text: 'Handed over' });
  assert.deepStrictEqual(ideaStatus({ state: 'unread', cause: 'no git' }), { text: 'Status not read', detail: 'no git' });
});

test("a row not handed over names the promotion's variant, and while open questions stand the line that it leaves them unanswered", () => {
  const offer = { state: 'offered' as const, recipe: 'r', variants: [{ name: 'default', lines: ['claude -p "x" --model "sonnet" --effort medium;'] }], selected: 0 };
  const promote = 'Promote to mission: default (Claude Code · sonnet · medium)';
  const two = '2 open questions stand: a promotion leaves them unanswered.';
  const tail = (row: IdeaRow): string[] => hover(row).slice(hover(row).findIndex((line) => line.startsWith('Open questions')) + 1);
  const open = ideaRow(idea(TWO_QUESTIONS, NOT_REVIEWED), IDLE, offer);
  assert.deepStrictEqual(tail(open), [promote, two, 'Run: not going'], 'whatever the state');
  assert.strictEqual(open.promotable, true);
  assert.strictEqual(promotionNotice(idea('### One\n\nWhat?\n', REVIEWED)), '1 open question stands: a promotion leaves it unanswered.');
  assert.deepStrictEqual(tail(ideaRow(idea('', REVIEWED), IDLE, offer)), [promote, 'Run: not going']);
  assert.deepStrictEqual(tail(ideaRow(idea(DUPLICATED, REVIEWED), IDLE, offer)), [promote, 'Run: not going'], 'questions that do not read are not counted');
  assert.deepStrictEqual(tail(ideaRow(idea('', REVIEWED), IDLE, { state: 'disabled', recipe: 'r', cause: 'All are off.' })), ['Promote to mission: no variant enabled (All are off.)', 'Run: not going']);

  const handed = ideaRow(idea(MARK + TWO_QUESTIONS, REVIEWED), IDLE, offer);
  assert.deepStrictEqual(tail(handed), ['Run: not going']);
  assert.strictEqual(handed.promotable, false);
  assert.strictEqual(promotionNotice(idea(MARK + TWO_QUESTIONS, REVIEWED)), undefined);
});

test("an idea whose row of the queue is held waits on the user, also while a run of it goes, its hover text naming what holds it", () => {
  const open = idea(TWO_QUESTIONS, REVIEWED);
  for (const running of [false, true]) {
    const plain = ideaRow(open, { running, stopped: false });
    const held = ideaRow(open, { running, stopped: false }, undefined, undefined, 'Review idea · Gone');
    assert.deepStrictEqual(held, { ...plain, state: 'waiting', tooltip: `${plain.tooltip}\nHeld in the queue: Review idea · Gone` });
  }
});
