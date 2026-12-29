import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, begin, BETA, byHand, calm, canvas, change, changes, context, endRun, errors, FINISH, GUIDELINE, handed, hooks, IDEAS, lay, lines, linesOf, nodeOf, notices, option, PACKAGE, pane, posts, QUESTIONS, queue, receivers, REVIEW, REVIEW_IDEA, root, row, rowStates, runOf, runs, setPaused, states, stored, taskList, terminals, until, withQuestions } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: which nodes the engine starts and
// in what order: flows beside and behind one another, waits, a pause, and what keeps a start back.

test('two rows with no wait between them start together, each as the run its button starts, and are marked running', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)));
  await until(() => terminals.length === 2, 'both rows started');
  assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', b1: 'running' });
  assert.deepStrictEqual(runs.runningMissions(), [ALPHA, BETA]);
  const queued = handed(runOf(ALPHA));
  assert.strictEqual(linesOf(runOf(ALPHA)).length, 4);
  assert.strictEqual(queued.env.GURITA_PATH, ALPHA);
  await calm();
  assert.strictEqual(terminals.length, 2, 'nothing is started twice');

  await begin();
  pane.openMissionWindow(context, ALPHA);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  await calm();
  receivers.get('gurita.mission')?.({ type: 'runRecipe', mission: ALPHA, recipe: REVIEW[0], variant: REVIEW[1] });
  await until(() => terminals.length === 1, 'the button started its run');
  assert.deepStrictEqual(handed(terminals[0]), queued);
});

test('the actions of a row follow one another, the next taking what the one before it left', async () => {
  await begin(row(ALPHA, act('a1', 'Derive tasks', 'answer, derive'), act('a2', 'Complete tasks', 'per-task assignment'), act('a3', ...FINISH)));
  await until(() => terminals.length === 1, 'the first one started');
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the second one started');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'running', a3: 'waiting' });
  assert.strictEqual(terminals[1].args[1], 'loop');
  assert.ok(terminals[1].args.some((each) => each.includes('Build It')), 'the task just derived is handed over');
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the third one started');
  endRun(ALPHA);
  await until(() => states().a3 === 'done', 'the row is done');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'done', a3: 'done' });
  assert.deepStrictEqual(errors, []);
});

test('a stopped run holds its row and the rows waiting for it, with where it stopped, while others go on', async () => {
  await begin(
    row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)),
    row(BETA, act('b1', ...FINISH, { waitsFor: 'a2' })),
    row(IDEAS[0], act('i1', ...REVIEW_IDEA), act('i2', ...REVIEW_IDEA)),
  );
  await until(() => terminals.length === 2, 'the mission and the idea started');
  endRun(ALPHA, { outcome: 'stopped', line: 2, total: 4, skill: 'review-mission-requirements' });
  await until(() => states().a1 === 'stopped', 'the stop is marked');
  assert.deepStrictEqual(nodeOf('a1')?.end, { line: 2, total: 4, skill: 'review-mission-requirements' });
  endRun(IDEAS[0]);
  await until(() => states().i2 === 'running', 'the idea goes on');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'stopped', a2: 'waiting', b1: 'waiting', i1: 'done', i2: 'running' });
  assert.strictEqual(terminals.length, 3);
});

test('an action starts once the action of another row it waits for is done', async () => {
  await begin(row(ALPHA, act('a1', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
  await until(() => terminals.length === 1, 'the first row started');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'running', b1: 'waiting' });
  endRun(ALPHA);
  await until(() => states().b1 === 'running', 'the waiting row started');
});

test('four queued idea reviews start together, with no limit and no setting for one', async () => {
  await begin(...IDEAS.map((idea, at) => row(idea, act(`i${at}`, ...REVIEW_IDEA))));
  await until(() => terminals.length === 4, 'all four started');
  assert.deepStrictEqual(runs.runningIdeas(), [...IDEAS].sort());
  assert.deepStrictEqual(new Set(Object.values(states())), new Set(['running']));
  assert.deepStrictEqual(terminals.map((each) => each.env.GURITA_IDEA_PATH), IDEAS);
  const manifest = JSON.parse(fs.readFileSync(path.join(PACKAGE, 'package.json'), 'utf8'));
  assert.ok(!Object.keys(manifest.contributes.configuration.properties).some((each) => /queue/i.test(each)));
});

test('a flow only laid out starts nothing until the user starts it, each flow by itself, and a node added to it later waits for a further start', async () => {
  const laidOut = { released: false } as const;
  await begin(row(ALPHA, act('a1', ...REVIEW, laidOut), act('a2', ...FINISH, laidOut)), row(BETA, act('b1', ...REVIEW, laidOut)));
  pane.refreshMissions(context);
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting', a2: 'waiting', b1: 'waiting' }, 0]);

  change((now) => lines.startFlow(now, 'a2'));
  await until(() => states().a1 === 'running', 'the started flow went off');
  const run = { kind: 'recipe', recipe: REVIEW[0], variant: REVIEW[1] } as const;
  change((now) => changes.addNode(now, { id: 'a3', subject: { kind: 'mission', path: ALPHA, title: ALPHA }, run, values: {} }));
  change((now) => lines.drawLine(now, 'a2', 'a3'));
  endRun(ALPHA);
  await until(() => states().a2 === 'running', 'the second node of the flow started');
  endRun(ALPHA);
  await until(() => states().a2 === 'done', 'what was started is done');
  await calm();
  assert.deepStrictEqual([states(), terminals.length, notices], [{ a1: 'done', a2: 'done', a3: 'waiting', b1: 'waiting' }, 2, []], 'neither the other flow nor the added node started, and the queue is not told done');

  change((now) => lines.startFlow(now, 'a1'));
  await until(() => states().a3 === 'running', 'the added node started once its flow was started again');
  assert.deepStrictEqual([states().b1, errors], ['waiting', []]);
});

test("the window's control starts a flow only laid out, at once or, under a pause, once the queue is resumed, and resuming alone starts none", async () => {
  const laidOut = { released: false } as const;
  const post = (message: object) => receivers.get('gurita.queue')?.(message);
  await begin(row(ALPHA, act('a1', ...REVIEW, laidOut)), row(BETA, act('b1', ...REVIEW, laidOut)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, laidOut)));
  await calm();
  assert.strictEqual(terminals.length, 0);
  post({ type: 'startFlow', id: 'a1' });
  await until(() => states().a1 === 'running', 'the started flow went off');
  post({ type: 'setPaused', paused: true });
  await until(() => queue().paused, 'the queue is paused');
  post({ type: 'startFlow', id: 'b1' });
  await until(() => nodeOf('b1')?.released === true, 'the flow is released');
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ a1: 'running', b1: 'waiting', i1: 'waiting' }, 1], 'the pause holds it');
  post({ type: 'setPaused', paused: false });
  await until(() => states().b1 === 'running', 'it started once the queue was resumed');
  await calm();
  assert.deepStrictEqual([states().i1, terminals.length, errors], ['waiting', 2, []], 'the flow not started stays laid out');
});

test('of the nodes of one mission free at once one runs at a time, the one added first going first, past an earlier one that still waits', async () => {
  await begin(row(ALPHA, act('a1', ...FINISH, { waitsFor: 'i1' })), row(ALPHA, act('a2', ...REVIEW)), row(ALPHA, act('a3', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 2, 'the first free node and the idea started');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'waiting', a2: 'running', a3: 'waiting', i1: 'running' });
  endRun(IDEAS[0]);
  await until(() => states().i1 === 'done', 'the wait is over');
  await calm();
  assert.deepStrictEqual([states().a1, terminals.length], ['waiting', 2], 'no node starts beside the run of its mission');
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'the one added first goes first');
  assert.strictEqual(states().a3, 'waiting');
});

test('a node that waits for several starts once the last of them is done, whichever missions and ideas they are of', async () => {
  const joined = row(BETA, act('b1', ...FINISH)).map((each) => ({ ...each, waitsFor: ['a1', 'i1'] }));
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)), joined);
  await until(() => terminals.length === 2, 'the two it waits for started');
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the first one is done');
  await calm();
  assert.deepStrictEqual([states().b1, terminals.length], ['waiting', 2]);
  endRun(IDEAS[0]);
  await until(() => states().b1 === 'running', 'it started');
});

test('under a pause the runs going end as they do, nothing new starts, and resuming goes on', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)));
  await until(() => terminals.length === 2, 'both rows started');
  setPaused(true);
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the end is marked under the pause');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'waiting', b1: 'running' });
  assert.strictEqual(terminals.length, 2);
  setPaused(false);
  await until(() => states().a2 === 'running', 'the row went on');
});

test('a run is filled with the values the action was queued with, exactly as typed', async () => {
  const values = { 'Short Title': 'Which cache', 'answer text': 'On disk.\n\nIt "lasts".' };
  await withQuestions(QUESTIONS, async () => {
    await begin(row(ALPHA, act('a1', 'answer-open-question', 'fable high', { values })));
    await until(() => terminals.length === 1, 'the answer started');
    assert.deepStrictEqual(terminals[0].env, { GURITA_PATH: ALPHA, GURITA_SHORT_TITLE: 'Which cache', GURITA_ANSWER_TEXT: 'On disk.\n\nIt "lasts".' });
  });
});

test('Auto-assign and the chain ending in the task run start as their buttons start them, and are done at their own ends', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  await begin(row(ALPHA, act('a1', '', '', { run: { kind: 'autoAssign' } }), act('a2', 'Derive and complete tasks', 'answer, derive, assign, complete')));
  await until(() => terminals.length === 1, 'Auto-assign started');
  assert.strictEqual(terminals[0].args[1], 'assign');
  endRun(ALPHA);
  await until(() => states().a1 === 'stopped', 'a run that took nothing holds the row');
  await calm();
  assert.strictEqual(terminals.length, 1);

  fs.rmSync(GUIDELINE);
  await begin(row(ALPHA, act('a2', 'Derive and complete tasks', 'answer, derive, assign, complete'), act('a3', ...FINISH)));
  await until(() => terminals.length === 1, 'the chain started');
  fs.writeFileSync(option(terminals[0], '--finished-file'), '');
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the task run followed');
  assert.strictEqual(terminals[1].args[1], 'loop');
  assert.deepStrictEqual(states(), { a2: 'running', a3: 'waiting' }, 'the action still runs');
  endRun(ALPHA);
  await until(() => states().a3 === 'running', 'the next one started at the end of the task run');
  assert.strictEqual(states().a2, 'done');
});

test('an action whose run could not be started is stopped, its held row told of once with the words its button tells it in', async () => {
  await begin(row(ALPHA, act('a1', '', '', { run: { kind: 'autoAssign' } }), act('a2', ...FINISH)));
  await until(() => states().a1 === 'stopped', 'the refusal is marked');
  await calm();
  const refusal = `Auto-assign of ${ALPHA} was not started: no task_assignment_guideline.md stands in the project root.`;
  assert.deepStrictEqual([notices, errors], [[`${ALPHA} is held in the queue: Auto-assign · ${refusal}`], []]);
  assert.strictEqual(nodeOf('a1')?.note, refusal, 'its node keeps it too');
  assert.deepStrictEqual([terminals.length, states().a2], [0, 'waiting']);
});

test('an action never starts beside a run already going on its mission, nor is refused for it', async () => {
  await begin();
  runs.startChain(context, root, ALPHA, 'By hand', ['echo one'], {});
  lay(row(ALPHA, act('a1', ...FINISH)));
  setPaused(false);
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length, notices], [['running', 'waiting'], 1, []]);
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'it started once the run ended');
});

test('nothing starts while the queue cannot be kept', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
  await until(() => terminals.length === 1, 'the row started');
  endRun(ALPHA);
  await until(() => states().a1 === 'done' && states().a2 === 'running' && states().b1 === 'running', 'both went on');
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: row(IDEAS[0], act('i1', ...REVIEW_IDEA)) });
  hooks.failing = true;
  pane.refreshMissions(context);
  await until(() => errors.length > 0, 'the failure is told');
  hooks.failing = false;
  assert.deepStrictEqual([errors[0], states().i1, terminals.length], ['The queue could not be kept: the disk is full', 'waiting', 3]);
});

test("the window's control pauses the queue and resumes it, which starts what is due", async () => {
  await begin();
  lay(row(ALPHA, act('a1', ...REVIEW)));
  const press = (paused: boolean) => receivers.get('gurita.queue')?.({ type: 'setPaused', paused });
  press(true);
  await calm();
  assert.deepStrictEqual([queue().paused, terminals.length], [true, 0]);
  press(false);
  await until(() => states().a1 === 'running', 'the action started');
  assert.deepStrictEqual([terminals.length, errors], [1, []]);
});

test('the queue kept before the canvas is not read: nothing of it starts, shows in the window, or takes in a run', async () => {
  await begin();
  const old = { paused: false, rows: [{ id: 'r', kind: 'mission', path: ALPHA, title: ALPHA, actions: [{ id: 'o1', state: 'waiting', run: { kind: 'recipe', recipe: REVIEW[0], variant: REVIEW[1] }, values: {} }] }] };
  stored.set('gurita.queue', structuredClone(old));
  receivers.get('gurita.queue')?.({ type: 'ready' });
  assert.deepStrictEqual((posts.get('gurita.queue') as import('../queueWindow').QueueMessage).queue.nodes, []);
  setPaused(true);
  setPaused(false);
  pane.refreshMissions(context);
  await calm();
  assert.strictEqual(terminals.length, 0);
  byHand(ALPHA);
  endRun(ALPHA);
  await until(() => runs.runningMissions().length === 0, 'a run by hand ended');
  await calm();
  assert.deepStrictEqual([terminals.length, queue().nodes, notices, errors], [1, [], [], []]);
  assert.deepStrictEqual(stored.get('gurita.queue'), old);
  stored.delete('gurita.queue');
});

test('a finished node stays until it is cleared, and one that waited for it goes on past the clearing', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(BETA, act('b1', ...REVIEW), act('b2', ...FINISH, { waitsFor: 'a1' })));
  await until(() => terminals.length === 2, 'both flows started');
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the first one is done');
  await calm();
  assert.strictEqual(states().a1, 'done', 'nothing done leaves by itself');
  change((now) => changes.clearDone(now, { kind: 'mission', path: ALPHA }));
  await until(() => states().a1 === undefined, 'it is cleared');
  assert.deepStrictEqual(states(), { b1: 'running', b2: 'waiting' });
  endRun(BETA);
  await until(() => terminals.length === 3, 'the node that waited for the cleared one started');
  change((now) => changes.clearDone(now));
  await until(() => states().b1 === undefined, 'the finished node is cleared, the running one kept');
  assert.deepStrictEqual(states(), { b2: 'running' });
  endRun(BETA);
  await until(() => states().b2 === 'done', 'its end is marked all the same');
});
