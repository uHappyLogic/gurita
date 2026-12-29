import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, ANSWER, begin, BETA, byHand, calm, canvas, change, changes, choose, closeByUser, context, define, endRun, errors, FINISH, git, GUIDELINE, hooks, IDEAS, MISSION_REMOVED, NOT_PROMOTED, notices, option, pane, PLAIN_IDEA, queue, removeAt, revealed, REVIEW, REVIEW_IDEA, root, row, rowStates, states, stopFirst, stored, stub, taskList, terminals, until, withQuestions } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: what is notified of the queue's
// runs, its end, and its holds.

const { OPEN_QUEUE_ACTION, QUEUE_DONE_MESSAGE } = require('../queueEngine') as typeof import('../queueEngine');

test('of queued runs that finish none is notified, and one notification tells that the whole queue is done, its button bringing the window forward', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 3, 'all three rows started');
  endRun(BETA);
  endRun(ALPHA);
  await until(() => states().a2 === 'running' && states().b1 === 'done', 'one row is done, another goes on');
  await calm();
  assert.deepStrictEqual(notices, [], 'neither a run that finished nor the end of a single row is told');
  hooks.pressed = OPEN_QUEUE_ACTION;
  revealed.length = 0;
  try {
    endRun(ALPHA);
    endRun(IDEAS[0]);
    await until(() => notices.length > 0, 'the end of the queue is told');
    await calm();
  } finally {
    hooks.pressed = undefined;
  }
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'done', b1: 'done', i1: 'done' });
  assert.deepStrictEqual([notices, revealed], [[QUEUE_DONE_MESSAGE], ['gurita.queue']], 'once, though two runs ended together');
  change((now) => changes.clearDone(now));
  await until(() => queue().nodes.length === 0, 'what is done is cleared');
  await calm();
  assert.strictEqual(notices.length, 1, 'clearing tells nothing');
});

test('each queued run that stopped is notified once, also while its window is the active editor, and the queue is told done only once a run leaves none stopped', async () => {
  pane.openMissionWindow(context, ALPHA);
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(BETA, act('b1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 3, 'all three rows started');
  endRun(ALPHA, { outcome: 'stopped', line: 2, total: 4, skill: 'review-mission-requirements' });
  await until(() => states().a1 === 'stopped', 'the first one stopped');
  closeByUser(BETA);
  await until(() => states().b1 === 'stopped', 'the second one stopped as its terminal was closed');
  const stops = [`${ALPHA}: Review requirements stopped at line 2 of 4 (review-mission-requirements).`, `${BETA}: Review requirements stopped.`];
  assert.deepStrictEqual(notices, stops);
  closeByUser(ALPHA);
  endRun(IDEAS[0]);
  await until(() => states().i1 === 'done', 'the last one finished');
  await calm();
  assert.deepStrictEqual(notices, stops, 'a queue holding a stopped action is not done, and a later close tells nothing');

  choose('b1', 'countAsDone');
  await until(() => states().b1 === 'done', 'the user counts one as done');
  choose('a1', 'runAgain');
  await until(() => states().a1 === 'running', 'and runs the other again');
  endRun(ALPHA);
  await until(() => notices.length === 3, 'the queue is told done');
  assert.deepStrictEqual(notices, [...stops, QUEUE_DONE_MESSAGE]);
});

test('what the user counts as done or removes tells nothing of the queue', async () => {
  for (const choice of ['countAsDone', 'remove'] as const) {
    await begin(row(ALPHA, act('a1', ...REVIEW)), row(BETA, act('b1', ...REVIEW)));
    await until(() => terminals.length === 2, 'both rows started');
    endRun(ALPHA);
    endRun(BETA, { outcome: 'stopped' });
    await until(() => states().a1 === 'done' && states().b1 === 'stopped', 'one finished and one stopped');
    choose('b1', choice);
    await until(() => states().b1 !== 'stopped', `${choice} was made`);
    await calm();
    assert.deepStrictEqual(notices, [`${BETA}: Review requirements stopped.`], choice);
  }
});

test('whether a queued run is told as stopped follows whether its end counts as done: Auto-assign by what it took, and a chain by the runs following it', async () => {
  const chain = ['Derive and complete tasks', 'answer, derive, assign, complete'] as const;
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It', 'Test It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  try {
    await begin(row(ALPHA, act('a1', '', '', { run: { kind: 'autoAssign' } })));
    await until(() => terminals.length === 1, 'Auto-assign started');
    const [assign] = terminals;
    const [harness, model] = assign.args.slice(assign.args.indexOf('--model') + 1);
    const effort = assign.args[assign.args.findIndex((each, at) => each === '--effort' && assign.args[at + 1] === harness) + 2];
    const outcome = { taken: [{ title: 'Build It', harness, model, effort }], left: [{ title: 'Test It', reason: 'no entry' }], refused: [], line_failure: null };
    fs.writeFileSync(option(assign, '--result-file'), JSON.stringify(outcome));
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'done', 'it counts as done for the one task taken');
    await calm();
    assert.deepStrictEqual(notices, [QUEUE_DONE_MESSAGE], 'its end file says stopped, and it is not told so');

    await begin(row(ALPHA, act('a2', ...chain)));
    await until(() => terminals.length === 1, 'the chain started');
    fs.writeFileSync(option(terminals[0], '--finished-file'), '');
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'its Auto-assign step followed');
    await calm();
    assert.deepStrictEqual(notices, [], 'the chain another run followed is not told');
    endRun(ALPHA);
    await until(() => states().a2 === 'stopped', 'a step that took nothing stops the action');
    assert.deepStrictEqual(notices, [`${ALPHA}: Derive and complete tasks stopped.`]);
  } finally {
    fs.rmSync(GUIDELINE);
    fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  }
});

test('the queue is told done too where what was left behind its last run is passed over, and not where nothing ran', async () => {
  const lost = (id: string) => act(id, ...ANSWER, { values: { 'Short Title': 'Which name', 'answer text': 'Gurita.' } });
  await begin(row(ALPHA, lost('a1')));
  await until(() => states().a1 === 'notRecorded', 'the only action is passed over');
  await calm();
  assert.deepStrictEqual(notices, []);
  await begin(row(ALPHA, act('a1', ...REVIEW), lost('a2'), lost('a3')));
  await until(() => terminals.length === 1, 'the row started');
  endRun(ALPHA);
  await until(() => states().a3 === 'notRecorded', 'what was left is passed over');
  await calm();
  assert.deepStrictEqual([notices, terminals.length], [[QUEUE_DONE_MESSAGE], 1]);
});

test('a run by hand in a row notifies its end as one outside the queue does, also where it stands among queued ones', async () => {
  const headlessLine = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "opus" --effort high;';
  pane.openMissionWindow(context, ALPHA);
  await begin(row(BETA, act('b1', ...REVIEW)), row(ALPHA, act('a1', ...FINISH, { waitsFor: 'b1' })));
  await until(() => states().b1 === 'running', 'the other row started');
  try {
    stub.window.state.focused = false;
    byHand(ALPHA, [headlessLine]);
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[0] === 'done', 'the run by hand finished');
    assert.deepStrictEqual(notices, [`${ALPHA}: By hand finished.`]);
    stub.window.state.focused = true;
    byHand(ALPHA, [headlessLine]);
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => rowStates(ALPHA)[1] === 'stopped', 'the next one stopped');
    await calm();
    assert.strictEqual(notices.length, 1, 'not told while its window is the active editor of a focused editor');
  } finally {
    stub.window.state.focused = true;
  }
});

test('each mission or idea that becomes held with no run stopping is told of once, with its cause and a button opening the window, and anew only once it was held no more', async () => {
  const [mission, unmade] = ['mission_theta/', 'ideas/unmade-yet/'];
  await define(mission);
  await define(unmade, PLAIN_IDEA);
  removeAt(mission, 'Drop the mission');
  hooks.pressed = OPEN_QUEUE_ACTION;
  revealed.length = 0;
  const gone = `${mission} is held in the queue: Review requirements · ${MISSION_REMOVED}.`;
  const notMade = `${unmade} is held in the queue: Finish mission · ${NOT_PROMOTED}.`;
  try {
    await begin(row(mission, act('z1', ...REVIEW), act('z2', ...FINISH)), row(unmade, act('u1', ...FINISH), act('u2', ...REVIEW_IDEA)), row(BETA, act('b1', ...FINISH, { waitsFor: 'z2' })));
    await until(() => notices.length === 2, 'both rows are told of');
    await calm();
    assert.deepStrictEqual([notices, revealed], [[gone, notMade], ['gurita.queue', 'gurita.queue']], 'one each, and none for what waits for a held node');
  } finally {
    hooks.pressed = undefined;
  }
  pane.refreshMissions(context);
  await calm();
  assert.strictEqual(notices.length, 2, 'a further look tells of neither again');

  git('revert', '--no-edit', 'HEAD');
  pane.refreshMissions(context);
  for (const id of ['z1', 'z2']) {
    await until(() => states()[id] === 'running', `the mission stands again, and ${id} started`);
    endRun(mission);
  }
  await until(() => states().z2 === 'done' && states().b1 === 'running', 'what it held is over');
  await calm();
  removeAt(mission, 'Drop the mission again');
  stored.set(canvas.CANVAS_QUEUE_KEY, { ...queue(), nodes: [...queue().nodes, ...row(mission, act('z3', ...REVIEW))] });
  pane.refreshMissions(context);
  await until(() => notices.length === 3, 'held anew it is told of anew');
  assert.deepStrictEqual([notices[2], errors], [gone, []]);
});

test("a hold that began with a stopped run keeps that run's one notification, and one that comes after the user set the row going is told", async () => {
  await stopFirst();
  const stops = [`${ALPHA}: Review requirements stopped at line 2 of 4 (review-mission-requirements).`];
  assert.deepStrictEqual(notices, stops, 'the run alone tells of it');
  choose('a1', 'remove');
  await until(() => notices.length === 3, 'what waited for the removed node is told of');
  assert.deepStrictEqual(notices.slice(1), [ALPHA, BETA].map((at) => `${at} is held in the queue: Finish mission · An action it waits for is no longer in the queue.`));
  await withQuestions(undefined, async () => {
    await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...ANSWER, { values: { 'Short Title': 'Which cache', 'answer text': 'On disk.' } })));
    await until(() => terminals.length === 1, 'the row started');
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'stopped', 'its run stopped');
    await calm();
    assert.deepStrictEqual(notices, [`${ALPHA}: Review requirements stopped.`]);
    choose('a1', 'countAsDone');
    await until(() => notices.length === 2, 'the hold that follows the counted one is a new one');
    assert.strictEqual(notices[1], `${ALPHA} is held in the queue: Answer (Which cache) · The open questions could not be read: open_questions.xml is missing.`);
  });
  await begin();
});
