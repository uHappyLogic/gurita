import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, activations, ALPHA, begin, BETA, calm, context, endRun, FINISH, GUIDELINE, hooks, IDEAS, openIdeaWindow, option, pane, receivers, REVIEW, REVIEW_IDEA, root, row, runOf, runs, states, stub, taskList, terminals, until } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: what the runs the queue starts do
// in the terminal panel.

/** How often each terminal created since the test began was shown. */
const shown = () => terminals.map((each) => each.shows.length);

test('no run the queue starts shows its terminal, which is listed as one started by hand is, while one started by hand is shown', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  await begin(row(ALPHA, act('a1', 'Complete tasks', 'per-task assignment')), row(BETA, act('b1', ...REVIEW), act('b2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 3, 'the three rows started');
  endRun(BETA);
  await until(() => states().b2 === 'running', 'the second action started');
  const queued = [...terminals];
  assert.deepStrictEqual(shown(), [0, 0, 0, 0]);

  runs.startChain(context, root, { idea: IDEAS[1] }, 'By hand', ['echo one'], {});
  assert.deepStrictEqual(terminals.at(-1)?.shows, [undefined], 'a run started by hand meanwhile is shown, with the focus');
  endRun(BETA);
  await until(() => states().b2 === 'done', 'the row is done');
  runs.startChain(context, root, BETA, 'Finish mission', ['echo one'], {});
  const byHand = runOf(BETA);
  assert.deepStrictEqual(byHand.shows, [undefined], 'and so is one following a queued run on the same mission');
  assert.strictEqual(byHand.name, queued[3].name);
  assert.deepStrictEqual(queued[3].options, byHand.options, 'both are created alike');
  assert.ok(byHand.options.iconPath !== undefined && byHand.options.color !== undefined);
  assert.ok(queued.every((each) => each.options.hideFromUser === undefined && each.shows.length === 0));
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('the Auto-assign step and the task run of a queued action show no terminal either, and those of a click do', async () => {
  const chain = ['Derive and complete tasks', 'answer, derive, assign, complete'] as const;
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  /** Lets the chain of `ALPHA` finish, and then its Auto-assign step with a task taken. */
  const goOn = async (): Promise<void> => {
    fs.writeFileSync(option(terminals[0], '--finished-file'), '');
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the Auto-assign step followed');
    const [, assign] = terminals;
    const [harness, model] = assign.args.slice(assign.args.indexOf('--model') + 1);
    const effort = assign.args[assign.args.findIndex((each, at) => each === '--effort' && assign.args[at + 1] === harness) + 2];
    fs.writeFileSync(option(assign, '--result-file'), JSON.stringify({ taken: [{ title: 'Build It', harness, model, effort }], left: [], refused: [], line_failure: null }));
    endRun(ALPHA);
    await until(() => terminals.length === 3, 'the task run followed');
    assert.deepStrictEqual(terminals.map((each) => each.args[1]), ['chain', 'assign', 'loop']);
  };
  await begin(row(ALPHA, act('a1', ...chain)));
  await until(() => terminals.length === 1, 'the chain started');
  await goOn();
  assert.deepStrictEqual(shown(), [0, 0, 0]);

  await begin();
  pane.openMissionWindow(context, ALPHA);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  await calm();
  const entry: Parameters<typeof pane.runListed>[3] = { kind: 'runnable', name: chain[0], group: 'shipped', lines: ['echo one'], endsInTaskRun: true };
  assert.strictEqual(pane.runListed(context, root, ALPHA, entry, chain[1]), undefined);
  await goOn();
  assert.deepStrictEqual(shown(), [1, 1, 1]);
  fs.rmSync(GUIDELINE);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test("a queued run's terminal comes forward on Show terminal, and a mission's without the focus as its window becomes the active editor", async () => {
  await begin();
  pane.openMissionWindow(context, ALPHA);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  openIdeaWindow(context, IDEAS[0]);
  receivers.get('gurita.idea')?.({ type: 'ready' });
  await calm();
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 2, 'both rows started');
  await calm();
  assert.deepStrictEqual(shown(), [0, 0], 'the open windows bring nothing forward by themselves');
  activations.get('gurita.mission')?.();
  assert.deepStrictEqual(runOf(ALPHA).shows, [true]);
  receivers.get('gurita.mission')?.({ type: 'showTerminal', mission: ALPHA });
  assert.deepStrictEqual(runOf(ALPHA).shows, [true, undefined]);
  receivers.get('gurita.idea')?.({ type: 'showTerminal', idea: IDEAS[0] });
  assert.deepStrictEqual(runOf(IDEAS[0]).shows, [undefined]);
});

test("a queued run leaves the ended run's terminal open where the panel shows it, and takes any other away as a click does", async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH), act('a3', ...FINISH)));
  await until(() => terminals.length === 1, 'the row started');
  const [read] = terminals;
  stub.window.activeTerminal = read;
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the second one started');
  assert.deepStrictEqual([read.disposed, runs.waitingMissions()], [0, []], 'left open, and no longer waiting');
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the third one started');
  assert.deepStrictEqual(terminals.map((each) => each.disposed), [0, 1, 0]);
  hooks.closeTerminal?.(read);
  await calm();
  assert.deepStrictEqual([states(), runs.runningMissions()], [{ a1: 'done', a2: 'done', a3: 'running' }, [ALPHA]], 'its later close ends nothing');
  endRun(ALPHA);
  await until(() => states().a3 === 'done', 'the row is done');
  stub.window.activeTerminal = terminals[2];
  runs.startChain(context, root, ALPHA, 'By hand', ['echo one'], {});
  assert.strictEqual(terminals[2].disposed, 1, 'a run started by hand takes the shown one away as before');
});
