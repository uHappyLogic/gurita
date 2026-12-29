import { test } from 'node:test';
import * as assert from 'node:assert';
import { act, ALPHA, ANSWER, begin, byHand, calm, CHOOSE, context, endRun, errors, FINISH, hooks, IDEAS, inLine, lay, NIGHTLY_FIRST, notices, openIdeaWindow, pane, posts, queue, receivers, REVIEW, REVIEW_IDEA, row, rowStates, runs, setPaused, states, terminals, until, withPage } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: what a click on a page queues,
// and what the open pages are posted of the queue.

/** What stands in the row of `at`: each action's state with its recipe, or Auto-assign, and its values. */
const standing = (at: string) =>
  inLine(at).map(({ state, run, values }) => [state, run.kind === 'recipe' ? run.recipe : run.kind, values]);

test('clicks on a page while a run goes are placed directly behind it in their order, ahead of what waits, and run in turn', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)));
  await until(() => terminals.length === 1, 'the row started');
  await withPage(async (post) => {
    // The answer is clicked first and typed last.
    receivers.delete('gurita.input');
    post({ type: 'questionButton', button: 'answerQuestion', question: 'Which cache', variant: ANSWER[1] });
    await until(() => receivers.has('gurita.input'), 'the answer is asked for');
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    post({ type: 'alternativeButton', question: 'Which cache', alternative: 'A1', variant: CHOOSE[1] });
    post({ type: 'autoAssign' });
    await until(() => rowStates(ALPHA).length === 5, 'three are placed');
    receivers.get('gurita.input')?.({ type: 'run', value: 'On disk.\n\nIt "lasts".' });
    await until(() => rowStates(ALPHA).length === 6, 'the answer is placed too');
    await calm();
    assert.deepStrictEqual(inLine(ALPHA).map((each) => each.alternative), [undefined, undefined, undefined, 'In memory.', undefined, undefined], 'what the chosen one says is kept');
    assert.deepStrictEqual(standing(ALPHA), [
      ['running', REVIEW[0], {}],
      ['waiting', ANSWER[0], { 'Short Title': 'Which cache', 'answer text': 'On disk.\n\nIt "lasts".' }],
      ['waiting', NIGHTLY_FIRST[0], {}],
      ['waiting', CHOOSE[0], { 'Short Title': 'Which cache', 'Alternative Id': 'A1' }],
      ['waiting', 'autoAssign', {}],
      ['waiting', FINISH[0], {}],
    ]);
    assert.deepStrictEqual([terminals.length, notices, errors], [1, [], []], 'nothing is started, refused, or told');

    // During the next run a click goes ahead of those of the run before.
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the answer started');
    assert.deepStrictEqual(terminals[1].env, { GURITA_PATH: ALPHA, GURITA_SHORT_TITLE: 'Which cache', GURITA_ANSWER_TEXT: 'On disk.\n\nIt "lasts".' });
    receivers.get('gurita.mission')?.({ type: 'ready' });
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => rowStates(ALPHA).length === 7, 'it is placed');
    assert.deepStrictEqual(standing(ALPHA).map(([, name]) => name), [REVIEW[0], ANSWER[0], NIGHTLY_FIRST[0], NIGHTLY_FIRST[0], CHOOSE[0], 'autoAssign', FINISH[0]]);
    assert.deepStrictEqual(rowStates(ALPHA).slice(0, 3), ['done', 'running', 'waiting']);
  });
});

test('a click during a run by hand makes the row, the run standing ahead of it, and one with nothing going starts at once ahead of what is queued', async () => {
  await begin();
  await withPage(async (post) => {
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => terminals.length === 1, 'the first click started its run');
    assert.deepStrictEqual(queue().nodes, []);
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: 'first' });
    await until(() => rowStates(ALPHA).length === 2, 'the second is queued behind it');
    assert.deepStrictEqual([rowStates(ALPHA), queue().nodes[0].subject.title, terminals.length], [['running', 'waiting'], ALPHA, 1]);
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'and starts once it finished');

    setPaused(true);
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[1] === 'done', 'it is done');
    lay(row(ALPHA, act('a1', ...FINISH)));
    await calm();
    receivers.get('gurita.mission')?.({ type: 'ready' });
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => terminals.length === 3, 'a click under a pause starts at once');
    assert.deepStrictEqual(standing(ALPHA).map(([state, name]) => [state, name]), [['running', NIGHTLY_FIRST[0]], ['waiting', FINISH[0]]]);
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => rowStates(ALPHA).length === 3, 'and one more is placed behind it');
    assert.deepStrictEqual(standing(ALPHA).map(([, name]) => name), [NIGHTLY_FIRST[0], NIGHTLY_FIRST[0], FINISH[0]]);
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[0] === 'done', 'its end is marked');
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'waiting', 'waiting'], 3], 'the pause holds back what stands in the queue');
  });
});

test('a value typed while a run started meanwhile is queued behind that run, and a conversation is refused before anything is asked', async () => {
  await begin();
  await withPage(async (post) => {
    receivers.delete('gurita.input');
    post({ type: 'questionButton', button: 'answerQuestion', question: 'Which cache', variant: ANSWER[1] });
    await until(() => receivers.has('gurita.input'), 'the answer is asked for');
    byHand(ALPHA);
    receivers.get('gurita.input')?.({ type: 'run', value: 'On disk.' });
    await until(() => rowStates(ALPHA).length === 2, 'the answer is queued');
    assert.deepStrictEqual(standing(ALPHA)[1], ['waiting', ANSWER[0], { 'Short Title': 'Which cache', 'answer text': 'On disk.' }]);
    assert.deepStrictEqual([terminals.length, notices], [1, []]);

    receivers.delete('gurita.input');
    const before = queue();
    post({ type: 'taskButton', variant: 'fable high' });
    await until(() => notices.length === 1, 'the conversation is refused');
    await calm();
    assert.deepStrictEqual([notices, receivers.has('gurita.input'), queue(), terminals.length], [[runs.ALREADY_RUNNING], false, before, 1]);
  });
});

test('a click that cannot be kept is told, and the queue stays as it was', async () => {
  await begin();
  await withPage(async (post) => {
    byHand(ALPHA);
    hooks.failing = true;
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => errors.length > 0, 'the failure is told');
    hooks.failing = false;
    assert.deepStrictEqual([errors, queue().nodes], [['The action was not queued: the disk is full'], []]);
  });
});

test('a click during a run on an action ending in Claude Desktop, no conversation, is refused in the words of the queue', async () => {
  const lines = ['claude-desktop "/gurita:finish-mission --mission <path>"'];
  const run = { kind: 'recipe', recipe: 'Nightly', variant: 'desk' } as const;
  await begin();
  const idle = pane.clickAction(ALPHA, run, lines);
  assert.ok(idle !== undefined && !pane.placedBehindRun(idle), 'with nothing going it is started as ever');
  byHand(ALPHA);
  assert.strictEqual(pane.clickAction(ALPHA, run, lines), undefined);
  assert.strictEqual(pane.placedBehindRun(idle), true, 'nor is it placed behind a run that started since the click');
  assert.deepStrictEqual([errors.length, notices, queue().nodes], [2, [], []]);
  assert.match(errors[0], /^Nightly cannot be queued in its variant desk: its last line goes to Claude Desktop/);
});

test("the open pages of a mission and an idea are posted what waits for them at every change of the queue, the engine's own marks included, and nothing once none waits", async () => {
  const mission = () => posts.get('gurita.mission')?.queued;
  const idea = () => posts.get('gurita.idea')?.idea?.queued;
  await begin();
  pane.openMissionWindow(context, ALPHA);
  openIdeaWindow(context, IDEAS[0]);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  receivers.get('gurita.idea')?.({ type: 'ready' });
  await calm();
  assert.strictEqual(posts.get('gurita.mission')?.type, 'page');
  assert.strictEqual(posts.get('gurita.idea')?.type, 'idea');
  assert.deepStrictEqual(['queued' in posts.get('gurita.mission'), 'queued' in posts.get('gurita.idea').idea], [false, false]);

  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, { waitsFor: 'a2' })));
  await until(() => terminals.length === 1, 'the first action started');
  await calm();
  assert.strictEqual(mission(), 'Next in the queue: Finish mission · none behind it · waits for the running Review requirements');
  assert.strictEqual(idea(), `Next in the queue: Review idea · none behind it · waits for Finish mission of ${ALPHA}`);

  setPaused(true);
  await calm();
  assert.ok(mission().endsWith(' · waits for the running Review requirements and the queue to be resumed'), mission());
  setPaused(false);
  endRun(ALPHA);
  await until(() => states().a2 === 'running', 'the second action started');
  await calm();
  assert.strictEqual(mission(), undefined, 'nothing waits for the mission any more');
  assert.strictEqual(idea(), `Next in the queue: Review idea · none behind it · waits for the running Finish mission of ${ALPHA}`);
  await begin();
});
