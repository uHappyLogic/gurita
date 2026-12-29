import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, begin, BETA, byHand, calm, change, choose, closeByUser, context, endRun, errors, FINISH, GUIDELINE, hooks, IDEAS, inLine, lay, NIGHTLY_FIRST, notices, pane, queue, receivers, REVIEW, REVIEW_IDEA, root, row, rowStates, runs, setPaused, states, taskList, terminals, until, withPage } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: how a run started by hand stands
// in the queue.

test('a run started by hand stands in its row from its start, ahead of what waits there, and the row goes on once it finished', async () => {
  for (const at of [ALPHA, IDEAS[0]]) {
    const next: readonly [string, string] = at === ALPHA ? FINISH : REVIEW_IDEA;
    await begin(row(BETA, act('b1', ...REVIEW)), row(at, act('a0', ...next, { state: 'done' }), act('a1', ...next, { waitsFor: 'b1' }), act('a2', ...next)));
    await until(() => states().b1 === 'running', 'the other row started');
    byHand(at);
    assert.deepStrictEqual(rowStates(at), ['done', 'running', 'waiting', 'waiting']);
    endRun(BETA);
    await until(() => states().b1 === 'done', 'the wait is over');
    await calm();
    assert.deepStrictEqual([rowStates(at), terminals.length], [['done', 'running', 'waiting', 'waiting'], 2], 'the run by hand keeps the row back');
    endRun(at);
    await until(() => states().a1 === 'running', 'the row went on');
    assert.deepStrictEqual(rowStates(at), ['done', 'done', 'running', 'waiting']);
  }
});

test('a run by hand going as the first action is queued behind it is part of the row too, finished or stopped', async () => {
  for (const outcome of ['finished', 'stopped']) {
    await begin();
    byHand(ALPHA);
    assert.deepStrictEqual(queue().nodes, [], 'nothing is queued by the run itself');
    change((now) => ({ queue: { ...now, nodes: row(ALPHA, act('a1', ...FINISH)) } }));
    await until(() => rowStates(ALPHA).length === 2, 'the run was taken in');
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['running', 'waiting'], 1]);
    endRun(ALPHA, { outcome });
    const after = outcome === 'finished' ? ['done', 'running'] : ['stopped', 'waiting'];
    await until(() => rowStates(ALPHA)[0] === after[0], 'the end is marked');
    await calm();
    assert.deepStrictEqual(rowStates(ALPHA), after);
  }
});

test('an end that would hold the row for a queued run holds it for one by hand, and the rows waiting for it', async () => {
  const conversation = ['claude "/gurita:discuss-new-task --mission <path>" # interactive'];
  const ends: [string, string[] | undefined, () => void, string][] = [
    ['stopped', undefined, () => endRun(ALPHA, { outcome: 'stopped', line: 1, total: 2, skill: 'derive-tasks' }), 'stopped'],
    ['closed', undefined, () => closeByUser(ALPHA), 'stopped'],
    ['a conversation left', conversation, () => closeByUser(ALPHA), 'done'],
  ];
  for (const [what, lines, end, state] of ends) {
    await begin(row(IDEAS[1], act('i1', ...REVIEW_IDEA)), row(ALPHA, act('a1', ...FINISH, { waitsFor: 'i1' })), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
    await until(() => states().i1 === 'running', 'the idea started');
    byHand(ALPHA, lines);
    endRun(IDEAS[1]);
    await until(() => states().i1 === 'done', 'the wait is over');
    end();
    await until(() => rowStates(ALPHA)[0] === state, `${what}: the end is marked`);
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), states().b1], [[state, state === 'done' ? 'running' : 'waiting'], 'waiting'], what);
    if (what === 'stopped') {
      assert.deepStrictEqual(inLine(ALPHA)[0].end, { line: 1, total: 2, skill: 'derive-tasks' });
    }
  }
});

test('a click on a page is kept in the row as the action it started, Auto-assign and one with values included', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  /** What the run by hand that `start` makes on `at` stands in its row as. */
  const taken = async (at: string, start: () => void): Promise<unknown> => {
    await begin(row(BETA, act('b1', ...REVIEW)), row(at, act('a1', ...FINISH, { waitsFor: 'b1' })));
    await until(() => states().b1 === 'running', 'the other row started');
    pane.openMissionWindow(context, ALPHA);
    receivers.get('gurita.mission')?.({ type: 'ready' });
    await calm();
    start();
    await until(() => rowStates(at)[0] === 'running', 'the click is in the row');
    const { run, values } = inLine(at)[0];
    return { run, values };
  };
  const post = (message: object) => () => receivers.get('gurita.mission')?.({ mission: ALPHA, ...message });
  assert.deepStrictEqual(await taken(ALPHA, post({ type: 'runRecipe', recipe: 'Complete tasks', variant: 'per-task assignment' })), {
    run: { kind: 'recipe', recipe: 'Complete tasks', variant: 'per-task assignment' },
    values: {},
  });
  assert.deepStrictEqual(await taken(ALPHA, () => pane.missionAutoAssign(context, root, ALPHA)), { run: { kind: 'autoAssign' }, values: {} });
  endRun(ALPHA);
  await until(() => rowStates(ALPHA)[0] === 'stopped', 'an Auto-assign run that took nothing holds the row');
  const line = 'claude -p "/gurita:input --idea <idea path> <Short Title>. <idea input>"';
  const typed = { 'Short Title': 'Which cache', 'idea input': 'On disk.\n\nIt lasts.' };
  const input = { name: 'input-mission-idea-question', variant: 'fable xhigh', lines: [line] };
  const { startOnIdea } = require('../ideaWindow') as typeof import('../ideaWindow');
  assert.deepStrictEqual(await taken(IDEAS[2], () => void startOnIdea(context, root, IDEAS[2], input, typed)), {
    run: { kind: 'recipe', recipe: input.name, variant: input.variant },
    values: typed,
  });
  fs.rmSync(GUIDELINE);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('a run by hand leaves a row held by a stopped action as it is, however it ends', async () => {
  for (const outcome of ['finished', 'stopped']) {
    const rows = [row(ALPHA, act('a1', ...REVIEW, { state: 'stopped', end: { line: 1, total: 4 }, told: true }), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a2' }))];
    await begin(...rows);
    byHand(ALPHA);
    await calm();
    assert.deepStrictEqual(queue().nodes, rows.flat());
    endRun(ALPHA, { outcome });
    await until(() => runs.runningMissions().length === 0, 'the run ended');
    await calm();
    assert.deepStrictEqual([queue().nodes, terminals.length], [rows.flat(), 1], outcome);
  }
});

test('a run by hand still going once the stopped action holds the row no more is part of the row from then on', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW, { state: 'stopped' }), act('a2', ...FINISH)));
  byHand(ALPHA);
  await calm();
  choose('a1', 'countAsDone');
  await until(() => rowStates(ALPHA).length === 3, 'the run was taken in');
  endRun(ALPHA, { outcome: 'stopped' });
  await until(() => rowStates(ALPHA)[1] === 'stopped', 'the stop is marked');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'stopped', 'waiting'], 1]);
});

test('under a paused queue a run by hand starts at once, and the row waits on until the queue is resumed', async () => {
  await begin();
  setPaused(true);
  lay(row(ALPHA, act('a1', ...FINISH)));
  assert.strictEqual(byHand(ALPHA), true);
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['running', 'waiting'], 1]);
  endRun(ALPHA);
  await until(() => rowStates(ALPHA)[0] === 'done', 'the end is marked under the pause');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'waiting'], 1]);
  setPaused(false);
  await until(() => states().a1 === 'running', 'the row went on');
});

test('a run by hand on a mission with nothing waiting changes nothing in the queue', async () => {
  const rows = [row(ALPHA, act('a1', ...REVIEW, { state: 'done' }))];
  await begin(...rows);
  byHand(ALPHA);
  byHand(BETA);
  endRun(ALPHA, { outcome: 'stopped' });
  await until(() => !runs.runningMissions().includes(ALPHA), 'the run ended');
  await calm();
  assert.deepStrictEqual(queue().nodes, rows.flat());
});

test('a run by hand and an action clicked during it go ahead of a flow only laid out, the clicked one released and the flow not', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW, { released: false }), act('a2', ...FINISH, { released: false })));
  await withPage(async (post) => {
    byHand(ALPHA);
    assert.deepStrictEqual(rowStates(ALPHA), ['running', 'waiting', 'waiting']);
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => rowStates(ALPHA).length === 4, 'the click is placed');
    assert.deepStrictEqual(inLine(ALPHA).map(({ released }) => released), [true, true, false, false]);
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the clicked action started');
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[1] === 'done', 'and finished');
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), terminals.length, errors], [['done', 'done', 'waiting', 'waiting'], 2, []]);
  });
});

test('a run by hand that gets ahead of an action just being started goes ahead of it in the row', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)));
  // The resuming is written already; the next write marks the first action running.
  hooks.afterWrite = () => void byHand(ALPHA);
  await until(() => rowStates(ALPHA).length === 3, 'the run was taken in');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), states().a1, terminals.length, notices], [['running', 'waiting', 'waiting'], 'waiting', 1, []]);
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'the row went on');
  assert.deepStrictEqual(rowStates(ALPHA), ['done', 'running', 'waiting']);
});
