import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, Action, ALPHA, ANSWER, begin, BETA, calm, cause, change, changes, choose, CHOOSE, context, define, endRun, errors, FINISH, git, IDEA_HANDED_OVER, IDEA_REMOVED, MISSION_FINISHED, MISSION_REMOVED, nodeOf, notes, notices, PACKAGED, pane, QUESTIONS, queue, removeAt, REVIEW, REVIEW_IDEA, root, row, rowStates, states, taskList, terminals, until, withQuestions } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: actions whose mission, idea, or
// question is gone or cannot be read as their turn comes.

const HANDED_OVER = '# An idea\n\n## Goal\n\nA goal.\n\n## Open questions\n\nHanded over as `mission_made/`.\n';

test('the actions on a mission finished meanwhile are passed over with a note, whatever their variant, and what waits for them goes on', async () => {
  const at = 'mission_epsilon/';
  // The runs of the test before are closed first, since the end of one has the missions read again.
  await begin();
  await define(at);
  removeAt(at, `Mission-finish: ${at}\n\nEpsilon\n\n- It was built.`);
  await begin(row(at, act('e1', ...REVIEW), act('e2', 'Weekly', 'gone'), act('e3', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'e2' })));
  assert.ok((pane.sessionRead() as { missions: { mission: { path: string } }[] }).missions.some(({ mission }) => mission.path === at), 'the live read still holds the mission');
  await until(() => states().b1 === 'running', 'the row waiting for a skipped action started');
  await until(() => states().e3 === 'skipped', 'the whole row is passed over');
  assert.deepStrictEqual(notes(at), Array(3).fill(['skipped', MISSION_FINISHED]));
  assert.deepStrictEqual([terminals.map((each) => each.name), errors], [[`Gurita: Finish mission (${BETA})`], []]);
});

test('the actions on an idea handed over are passed over with a note, while its document stands and once the finish of its mission removed it', async () => {
  const [standing, removed] = ['ideas/handed/', 'ideas/finished/'];
  await define(standing, HANDED_OVER);
  await define(removed, HANDED_OVER);
  removeAt(removed, 'Mission-finish: mission_made/');
  await begin(row(standing, act('h1', ...REVIEW_IDEA)), row(removed, act('f1', ...REVIEW_IDEA), act('f2', ...REVIEW_IDEA)), row(BETA, act('b1', ...REVIEW, { waitsFor: 'f2' })));
  await until(() => states().b1 === 'running', 'the row waiting for one of them started');
  assert.deepStrictEqual([notes(standing), notes(removed)], [[['skipped', IDEA_HANDED_OVER]], Array(2).fill(['skipped', IDEA_HANDED_OVER])]);
  assert.strictEqual(terminals.length, 1);
  removeAt(standing, 'Tidy up');
});

test('a mission or an idea removed without its finish or a handover holds its row and what waits for it, with the cause, until it stands again or the action is removed', async () => {
  const [mission, idea] = ['mission_zeta/', 'ideas/dropped/'];
  await define(mission);
  await define(idea, '# Dropped\n\n## Goal\n\nA goal.\n');
  removeAt(mission, 'Drop the mission');
  removeAt(idea, 'Drop the idea');
  await begin(row(mission, act('z1', ...REVIEW), act('z2', ...FINISH)), row(idea, act('d1', ...REVIEW_IDEA)), row(BETA, act('b1', ...FINISH, { waitsFor: 'z2' })), row(ALPHA, act('a1', ...REVIEW)));
  await until(() => cause('z1') === MISSION_REMOVED && cause('d1') === IDEA_REMOVED, 'both causes are shown');
  await until(() => states().a1 === 'running', 'a row that depends on neither starts');
  await calm();
  assert.deepStrictEqual(states(), { z1: 'waiting', z2: 'waiting', d1: 'waiting', b1: 'waiting', a1: 'running' });
  assert.strictEqual(cause('z2'), undefined, 'the first node alone tells the cause');
  assert.deepStrictEqual([terminals.length, errors], [1, []]);

  git('revert', '--no-edit', 'HEAD~1');
  pane.refreshMissions(context);
  await until(() => states().z1 === 'running', 'the mission stands again, and its row goes on');
  await until(() => cause('z1') === undefined, 'and is held for nothing');
  choose('d1', 'remove');
  await until(() => states().d1 === undefined, 'the action on the idea is removed');
  await begin();
  removeAt(mission, 'Drop the mission again');
});

test("an action whose mission is gone, and whose finish cannot be read, stays waiting with the tool's word on it", async () => {
  const at = 'mission_eta/';
  await begin();
  const tool = PACKAGED['bundled/missions.py'];
  await define(at);
  removeAt(at, `Mission-finish: ${at}\n\nEta\n\n- It was built.`);
  PACKAGED['bundled/missions.py'] = path.join(root, 'no-tool.py');
  try {
    // Nothing is re-read here, so the live read stands as the working tool gave it.
    await begin(row(at, act('t1', ...REVIEW)));
    await until(() => cause('t1')?.startsWith('Its mission is gone, and whether it was finished could not be read: ') === true, 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length], [{ t1: 'waiting' }, 0]);
  } finally {
    PACKAGED['bundled/missions.py'] = tool;
  }
  pane.refreshMissions(context);
  await until(() => states().t1 === 'skipped', 'it is passed over once the finish could be read');
});

test('on a mission that stands an action starts whatever step the mission has reached', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), QUESTIONS);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  pane.refreshMissions(context);
  await begin(row(ALPHA, act('a1', ...FINISH), act('a2', 'Derive tasks', 'answer, derive'), act('a3', ...REVIEW)));
  for (const id of ['a1', 'a2', 'a3']) {
    await until(() => states()[id] === 'running', `${id} started`);
    endRun(ALPHA);
  }
  await until(() => states().a3 === 'done', 'the row is done');
  fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), '<open-questions>\n</open-questions>\n');
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

const { QUESTION_GONE, ALTERNATIVE_GONE } = require('../queueSubject') as typeof import('../queueSubject');

const INPUT = ['discuss-mission-idea-open-question-with-input', 'fable high'] as const;

test('an answer, a chosen alternative, and an input whose question or alternative is gone are passed over as not recorded, their text kept, and what stands behind goes on', async () => {
  const idea = 'ideas/asking/';
  await begin();
  await define(idea, '# Asking\n\n## Goal\n\nA goal.\n\n## Open questions\n\n### Who reads it\n\nWho?\n');
  await withQuestions(QUESTIONS, async () => {
    const lost = [
      act('a1', ...ANSWER, { values: { 'Short Title': 'Which name', 'answer text': 'Gurita.\n\nAs it is.' } }),
      act('a2', ...CHOOSE, { values: { 'Short Title': 'Which name', 'Alternative Id': 'A1' }, alternative: 'A long one.' }),
      act('a3', ...CHOOSE, { values: { 'Short Title': 'Which cache', 'Alternative Id': 'A3' }, alternative: 'Nowhere.' }),
    ];
    const gone = act('i1', ...INPUT, { values: { 'Short Title': 'Who writes it', 'idea input': 'The author' } });
    await begin(row(ALPHA, ...lost, act('a4', ...FINISH)), row(idea, gone, act('i2', ...INPUT, { values: { 'Short Title': 'Who reads it', 'idea input': 'Newcomers' } })), row(BETA, act('b1', ...REVIEW, { waitsFor: 'a3' })));
    await until(() => terminals.length === 3, 'both rows and the one waiting for a passed over action went on');
    assert.deepStrictEqual(states(), { a1: 'notRecorded', a2: 'notRecorded', a3: 'notRecorded', a4: 'running', i1: 'notRecorded', i2: 'running', b1: 'running' });
    const kept = ({ id, run, values, alternative }: Action, note: string) => [id, 'notRecorded', run, values, alternative, note];
    const held = (...ids: string[]) => ids.map(nodeOf).map((node) => [node?.id, node?.state, node?.run, node?.values, node?.alternative, node?.note]);
    assert.deepStrictEqual(held('a1', 'a2', 'a3', 'i1'), [kept(lost[0], QUESTION_GONE), kept(lost[1], QUESTION_GONE), kept(lost[2], ALTERNATIVE_GONE), kept(gone, QUESTION_GONE)]);
    assert.deepStrictEqual([errors, notices], [[], []]);

    endRun(ALPHA);
    endRun(idea);
    await until(() => states().a4 === 'done' && states().i2 === 'done', 'their runs ended');
    change((now) => changes.clearDone(now));
    await until(() => states().a4 === undefined, 'what is done is cleared');
    assert.deepStrictEqual([rowStates(ALPHA), rowStates(idea)], [Array(3).fill('notRecorded'), ['notRecorded']], 'what was not recorded stays');
    ['a1', 'a2', 'a3', 'i1'].forEach((id) => choose(id, 'dismiss'));
    await until(() => queue().nodes.every(({ subject }) => subject.path === BETA), 'each goes as it is dismissed');
  });
  await begin();
  removeAt(idea, 'Tidy up');
});

test('an answer and a chosen alternative start on a question that stands, matched as the skills match it, also one asked since the last re-read', async () => {
  await begin();
  await calm();
  await withQuestions(QUESTIONS, async () => {
    await begin(row(ALPHA, act('a1', ...CHOOSE, { values: { 'Short Title': 'which  CACHE', 'Alternative Id': 'a2' } })));
    await until(() => states().a1 === 'running', 'the alternative is recorded');
    assert.strictEqual(terminals[0].env.GURITA_ALTERNATIVE_ID, 'a2');
  });
});

test('an answer whose question document cannot be read stays waiting with the cause, and starts once it can', async () => {
  const answer = act('a1', ...ANSWER, { values: { 'Short Title': 'Which cache', 'answer text': 'On disk.' } });
  for (const [text, words] of [[undefined, /^The open questions could not be read: open_questions.xml is missing$/], ['<<<<<<< ours\n', /^The open questions could not be read: open_questions.xml holds a merge-conflict marker/]] as const) {
    await withQuestions(text, async () => {
      await begin(row(ALPHA, answer, act('a2', ...FINISH)));
      await until(() => words.test(cause('a1') ?? ''), 'the cause is shown');
      await calm();
      assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting', a2: 'waiting' }, 0]);
      fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), QUESTIONS);
      pane.refreshMissions(context);
      await until(() => states().a1 === 'running', 'it starts once they can be read');
    });
  }
  await begin();
});
