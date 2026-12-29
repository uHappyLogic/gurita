import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, begin, BETA, byHand, calm, change, choose, context, endRun, errors, FINISH, handed, IDEAS, lines, nodeOf, notices, option, pane, posts, receivers, REVIEW, REVIEW_IDEA, root, row, rowStates, runOf, setPaused, states, stopFirst, taskList, terminals, until } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: what the user does with a stopped
// action, and a task that waits for the user.

test('Run again starts a stopped action anew from its first line, and what it held goes on once it finished', async () => {
  await stopFirst();
  const first = handed(terminals[0]);
  choose('a1', 'runAgain');
  await until(() => terminals.length === 2, 'it started again');
  assert.deepStrictEqual(handed(terminals[1]), first, 'as the whole run it was');
  assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', b1: 'waiting' });
  assert.strictEqual(nodeOf('a1')?.end, undefined, 'where it stopped before is forgotten');
  endRun(ALPHA);
  await until(() => states().a2 === 'running' && states().b1 === 'running', 'its row and the one waiting for it went on');
  assert.deepStrictEqual([states().a1, errors], ['done', []]);
});

test('Count as done lets the row of a stopped action go on and ends the wait another row has on it, with no run', async () => {
  await stopFirst();
  choose('a1', 'countAsDone');
  await until(() => states().a2 === 'running' && states().b1 === 'running', 'both rows went on');
  assert.deepStrictEqual([states().a1, terminals.length, errors], ['done', 3, []]);
});

test('Remove takes a stopped node out, and what waited for it stays held until its line is cut', async () => {
  await stopFirst();
  choose('a1', 'remove');
  await until(() => states().a1 === undefined, 'it is removed');
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ a2: 'waiting', b1: 'waiting' }, 1]);
  change((now) => lines.cutLine(now, 'a1', 'b1'));
  await until(() => states().b1 === 'running', 'the one started once its line was cut');
  assert.strictEqual(states().a2, 'waiting');
  change((now) => lines.cutLine(now, 'a1', 'a2'));
  await until(() => states().a2 === 'running', 'and then the other');
  assert.deepStrictEqual(errors, []);
});

test('under a pause an action to run again waits for the queue to be resumed, and behind a run by hand for its end', async () => {
  await stopFirst();
  setPaused(true);
  choose('a1', 'runAgain');
  await until(() => states().a1 === 'waiting', 'it waits');
  await calm();
  assert.strictEqual(terminals.length, 1);
  setPaused(false);
  await until(() => terminals.length === 2, 'it started');

  await stopFirst();
  byHand(ALPHA);
  choose('a1', 'runAgain');
  await until(() => rowStates(ALPHA).length === 3, 'the run by hand is taken in');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['running', 'waiting', 'waiting'], 2]);
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'it started behind it');
});

test("a queued run's task that waits for the user is told, marked on the page, and holds its own row and what waits for it alone", async () => {
  const COMPLETE = ['Complete tasks', 'per-task assignment'] as const;
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  // Open ahead of the run, since a window made while one goes shows that run's terminal.
  pane.openMissionWindow(context, ALPHA);
  try {
    await begin(row(ALPHA, act('a1', ...COMPLETE), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW), act('b2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, { waitsFor: 'a1' })));
    await until(() => terminals.length === 2, 'both rows started');
    pane.openMissionWindow(context, ALPHA);
    receivers.get('gurita.mission')?.({ type: 'ready' });
    await calm();
    const waits = () => posts.get('gurita.mission').runs.find((each: { mission: string }) => each.mission === ALPHA)?.waits;
    const file = option(runOf(ALPHA), '--session-file');
    const reopened = { title: 'Build It', harness: 'claude', ended_on: null };
    fs.writeFileSync(file, JSON.stringify({ sessions: [], reopened }));
    await until(() => waits() === 'Build It', 'the page is told');
    assert.strictEqual(states().a1, 'running');
    assert.strictEqual(notices.length, 1);
    assert.match(notices[0], /the task "Build It" waits for you/);
    assert.deepStrictEqual(runOf(ALPHA).shows, [], "the queue's run still shows no terminal by itself");

    endRun(BETA);
    await until(() => states().b2 === 'running', 'another row goes on beside it');
    await calm();
    assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', b1: 'done', b2: 'running', i1: 'waiting' });

    fs.writeFileSync(file, JSON.stringify({ sessions: [] }));
    await until(() => waits() === undefined, 'the mark goes as the task ends');
    fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
    endRun(ALPHA);
    await until(() => states().a2 === 'running' && states().i1 === 'running', 'its row and the one waiting for it go on');
  } finally {
    fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  }
});
