import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, begin, BETA, calm, choose, context, CONVERGED, endRun, errors, FINISH, lay, NO_QUESTIONS, nodeOf, notices, QUESTIONS, REVIEW, root, ROUND, row, rowStates, runs, setPaused, states, terminals, until, withQuestions } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: review rounds passed over once
// one leaves no open question.

test('a round that leaves no open question has the rounds directly behind it skipped, up to the next different action, and a round behind that one runs all the same', async () => {
  await begin(
    row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND), act('a3', ...ROUND), act('a4', ...FINISH), act('a5', ...ROUND), act('a6', ...ROUND)),
    row(BETA, act('b1', ...REVIEW, { waitsFor: 'a3' })),
  );
  await until(() => terminals.length === 1, 'the first round started, with no question open');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', a3: 'waiting', a4: 'waiting', a5: 'waiting', a6: 'waiting', b1: 'waiting' });
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the different action and the one waiting for a skipped round started');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'skipped', a3: 'skipped', a4: 'running', a5: 'waiting', a6: 'waiting', b1: 'running' });
  assert.deepStrictEqual([nodeOf('a2')?.note, nodeOf('a3')?.note], [CONVERGED, CONVERGED]);
  endRun(ALPHA);
  await until(() => states().a5 === 'running', 'the round behind the different action runs');
  endRun(ALPHA);
  await until(() => states().a6 === 'skipped', 'and the one behind it is skipped');
  assert.deepStrictEqual([terminals.length, errors, notices], [4, [], []]);
});

test('a round that leaves a question open has the next one run, and the rounds left are skipped once one leaves none', async () => {
  await withQuestions(QUESTIONS, async () => {
    await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND), act('a3', ...ROUND)));
    await until(() => states().a1 === 'running', 'the first round started');
    endRun(ALPHA);
    await until(() => states().a2 === 'running', 'the second round started');
    assert.strictEqual(states().a3, 'waiting');
    fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), NO_QUESTIONS);
    endRun(ALPHA);
    await until(() => states().a3 === 'skipped', 'the third round is skipped');
    assert.deepStrictEqual([states().a2, terminals.length], ['done', 2]);
  });
});

test('a round is judged by the document as its run ends, also under a pause, and a question asked since brings no skipped round back', async () => {
  await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND)));
  await until(() => states().a1 === 'running', 'the first round started');
  setPaused(true);
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the end is marked');
  assert.strictEqual(states().a2, 'skipped', 'in the one write that marks the end');
  await withQuestions(QUESTIONS, async () => {
    setPaused(false);
    await calm();
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'done', a2: 'skipped' }, 1]);
  });
});

test('no round is skipped behind one that stopped, behind another action, or where the question document cannot be read', async () => {
  await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND)), row(BETA, act('b1', ...REVIEW), act('b2', ...ROUND)));
  await until(() => terminals.length === 2, 'both rows started');
  endRun(ALPHA, { outcome: 'stopped' });
  endRun(BETA);
  await until(() => states().a1 === 'stopped' && states().b2 === 'running', 'the round behind the review runs');
  assert.strictEqual(states().a2, 'waiting');
  choose('a1', 'countAsDone');
  await until(() => states().a2 === 'running', 'the round behind one counted as done runs');

  for (const text of [undefined, '<<<<<<< ours\n']) {
    await withQuestions(text, async () => {
      await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND)));
      await until(() => states().a1 === 'running', 'the first round started');
      endRun(ALPHA);
      await until(() => states().a2 === 'running', 'the second round started too');
    });
  }
});

test('a round started by hand counts as the round of its row, the ones waiting directly behind it skipped once it leaves no open question', async () => {
  await begin();
  runs.startChain(context, root, ALPHA, ROUND[0], ['echo one'], {}, undefined, ROUND[1]);
  lay(row(ALPHA, act('a1', ...ROUND), act('a2', ...FINISH)));
  setPaused(false);
  await until(() => rowStates(ALPHA).length === 3, 'the run was taken in');
  endRun(ALPHA);
  await until(() => states().a2 === 'running', 'the row went on');
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'skipped', 'running'], 2]);
});
