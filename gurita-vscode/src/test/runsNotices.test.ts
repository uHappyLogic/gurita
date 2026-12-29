import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { close, context, created, editor, finishedFileOf, HEADLESS_LINE, INTERACTIVE_LINE, notificationItems, notifications, pollsPass, runs, settings, SHIPPED_RECIPES, signalEnd, StubTerminal, until, useEditor } from './runsEditor';
import { isHeadless, parseShippedRecipes } from '../recipes';

// The run path over the stub of `runsEditor.ts`, here the notification a run's end is told with.

test("a run-end notification's text names the mission, the action, and whether it finished or stopped, for a stopped chain the recipe line of all its lines and that line's skill", () => {
  assert.strictEqual(runs.runEndMessage('Alpha', 'Review requirements', { outcome: 'finished' }), 'Alpha: Review requirements finished.');
  assert.strictEqual(runs.runEndMessage('Alpha', 'Complete tasks', { outcome: 'stopped' }), 'Alpha: Complete tasks stopped.');
  assert.strictEqual(
    runs.runEndMessage('Alpha', 'Review requirements', { outcome: 'stopped', line: 3, total: 4, skill: 'provide-alternatives-to-all-open-questions' }),
    'Alpha: Review requirements stopped at line 3 of 4 (provide-alternatives-to-all-open-questions).',
  );
  assert.strictEqual(runs.runEndMessage('Alpha', 'Shell chain', { outcome: 'stopped', line: 1, total: 2 }), 'Alpha: Shell chain stopped at line 1 of 2.', 'a line invoking no skill names none');
  assert.strictEqual(runs.OPEN_MISSION_ACTION, 'Open mission');
});

test("a run of a live mission holding a headless line notifies its end the moment its end file stands, offering Open mission, whenever the mission's window is not the active editor or VS Code is not focused, and its terminal's later close adds nothing", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    // The window of another mission is active: the run's end is notified, its button opening the mission's window.
    useEditor({ 'mission_rho/': 'Rho mission' }, ['mission_sigma/']);
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE, INTERACTIVE_LINE], { path: 'mission_rho/' }, undefined, 'default');
    const stopped = created[created.length - 1];
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'nothing is notified while the run goes');
    editor.choose = runs.OPEN_MISSION_ACTION;
    signalEnd(stopped, { outcome: 'stopped', line: 2, total: 4, skill: 'review-mission-requirements' });
    await until(() => notifications.length > 0, 'the end is notified at the end file');
    assert.deepStrictEqual(notifications, ['Rho mission: Review requirements stopped at line 2 of 4 (review-mission-requirements).']);
    assert.deepStrictEqual(notificationItems, [[runs.OPEN_MISSION_ACTION]], 'its one button is Open mission');
    assert.deepStrictEqual(stopped.disposed, 0, 'the terminal still waits on its keypress');
    await until(() => editor.opened.length > 0, 'the click opens the window');
    assert.deepStrictEqual(editor.opened, ['mission_rho/'], "Open mission opens the run's mission's window");
    close(stopped);
    await pollsPass();
    assert.strictEqual(notifications.length, 1, "the terminal's later close adds no second notification");

    // The mission's own window active in a focused VS Code: nothing is notified.
    useEditor({ 'mission_rho/': 'Rho mission' }, ['mission_rho/']);
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_rho/' });
    const watched = created[created.length - 1];
    signalEnd(watched, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, 'the run ends at its signal');
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'the person is plausibly looking at the mission page');
    close(watched);

    // The mission's own window active while VS Code is not focused: notified.
    useEditor({ 'mission_rho/': 'Rho mission' }, ['mission_rho/'], false);
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_rho/' });
    const unfocused = created[created.length - 1];
    signalEnd(unfocused, { outcome: 'finished' });
    await until(() => notifications.length > 0, 'the end is notified while VS Code is not focused');
    assert.deepStrictEqual(notifications, ['Rho mission: Review requirements finished.']);
    close(unfocused);
    assert.deepStrictEqual(editor.opened, [], 'a notification dismissed opens nothing');

    // No mission window active at all in a focused VS Code: notified.
    useEditor({ 'mission_rho/': 'Rho mission' });
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_rho/' });
    const unwatched = created[created.length - 1];
    signalEnd(unwatched, { outcome: 'finished' });
    await until(() => notifications.length > 0, 'the end is notified while no window of the mission is active');
    assert.deepStrictEqual(notifications, ['Rho mission: Review requirements finished.']);
    close(unwatched);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
    useEditor({});
  }
});

test('a task run and an Auto-assign run notify their end, while a run of one interactive line alone, of shell steps, of a mission no longer live, or of no mission notifies nothing', async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useEditor({ 'mission_tau/': 'Tau mission' });
    runs.startTaskRun(context, '/project', 'mission_tau/', 'Complete tasks', ['loop', '--mission', 'mission_tau/']);
    const task = created[created.length - 1];
    signalEnd(task, { outcome: 'finished' });
    await until(() => notifications.length === 1, 'the task run notifies its end');
    close(task);
    const assign = runs.startAssignRun(context, '/project', 'mission_tau/', 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined) as unknown as StubTerminal;
    signalEnd(assign, { outcome: 'stopped' });
    await until(() => notifications.length === 2, 'the Auto-assign run notifies its end');
    close(assign);
    assert.deepStrictEqual(notifications, ['Tau mission: Complete tasks finished.', 'Tau mission: Auto-assign stopped.']);

    // The question card's typed answer and answer with an alternative are one headless line each.
    const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
    for (const name of ['answer-open-question', 'answer-open-question-with-alternative']) {
      const lines = recipes.find((recipe) => recipe.name === name)?.variants[0].lines ?? [];
      assert.ok(lines.length > 0, `the shipped ${name} has its line`);
      useEditor({ 'mission_tau/': 'Tau mission' });
      runs.startChain(context, '/project', 'mission_tau/', name, lines, { path: 'mission_tau/', 'Short Title': 'Naming', 'Alternative Id': 'keep', 'answer text': 'csv' });
      const answer = created[created.length - 1];
      signalEnd(answer, { outcome: 'finished' });
      await until(() => notifications.length === 1, `the ${name} run notifies its end`);
      assert.deepStrictEqual(notifications, [`Tau mission: ${name} finished.`]);
      close(answer);
    }

    // The runs of one interactive line alone: the card's discussion, New task, Ask in mission context.
    useEditor({ 'mission_tau/': 'Tau mission' });
    for (const name of ['discuss-open-question', 'discuss-new-task', 'discuss-in-mission-context']) {
      const lines = recipes.find((recipe) => recipe.name === name)?.variants[0].lines ?? [];
      assert.ok(lines.length === 1 && !isHeadless(lines[0]), `the shipped ${name} is one interactive line`);
      runs.startChain(context, '/project', 'mission_tau/', name, lines, { path: 'mission_tau/' });
      const interactive = created[created.length - 1];
      signalEnd(interactive, { outcome: 'finished' });
      await until(() => runs.runningMissions().length === 0, `the ${name} run ends at its signal`);
      close(interactive);
    }
    runs.startChain(context, '/project', 'mission_tau/', 'shell', ['echo review'], { path: 'mission_tau/' });
    const shell = created[created.length - 1];
    signalEnd(shell, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, 'a chain of shell steps ends at its signal');
    close(shell);

    // A run of a mission no live mission stands at, as one held under a finished mission's path.
    runs.startChain(context, '/project', 'mission_finished/', 'finished', [HEADLESS_LINE], { path: 'mission_finished/' });
    const finished = created[created.length - 1];
    signalEnd(finished, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, "a finished mission's run ends at its signal");
    close(finished);

    // A run of no mission and no idea, as New idea: handed no end file, it ends at its close.
    runs.startChain(context, '/project', undefined, 'New idea', [HEADLESS_LINE], { 'idea description': 'Talk one through.' });
    close(created[created.length - 1]);
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'none of them notifies anything');
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
    useEditor({});
  }
});

test('a run whose terminal closed before its end file stood notifies nothing, and one whose terminal closed by itself once its end file stood notifies once', async () => {
  useEditor({ 'mission_upsilon/': 'Upsilon mission' });
  runs.startChain(context, '/project', 'mission_upsilon/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_upsilon/' });
  const killed = created[created.length - 1];
  close(killed);
  await pollsPass();
  assert.deepStrictEqual(notifications, [], 'a run killed mid-run notifies nothing');

  runs.startChain(context, '/project', 'mission_upsilon/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_upsilon/' });
  const finished = created[created.length - 1];
  // A finished run started with `--close-when-finished` writes its end file and exits at once.
  signalEnd(finished, { outcome: 'finished' });
  close(finished);
  await until(() => notifications.length > 0, 'the end file read at the close is notified');
  await pollsPass();
  assert.deepStrictEqual(notifications, ['Upsilon mission: Review requirements finished.'], 'once');
  useEditor({});
});

test('Derive and complete tasks notifies once, at the task run that ends it, or at the step that stopped, named by its own action', async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useEditor({ 'mission_phi/': 'Phi mission' });
    const derive = (result: string, holder: { assign?: StubTerminal }) =>
      runs.startChainThen(context, '/project', 'mission_phi/', 'Derive and complete tasks', [HEADLESS_LINE], { path: 'mission_phi/' }, (chain) => {
        holder.assign = runs.startAssignRun(
          context,
          '/project',
          'mission_phi/',
          'Auto-assign',
          ['assign', '--line', 'x'],
          () => fs.existsSync(result),
          (stood) => {
            if (stood) {
              runs.startTaskRun(context, '/project', 'mission_phi/', 'Complete tasks', ['loop', '--mission', 'mission_phi/'], holder.assign as unknown as import('vscode').Terminal);
            }
          },
          chain,
        ) as unknown as StubTerminal;
      });

    // Every step runs: one notification, at the task run's end.
    const whole: { assign?: StubTerminal } = {};
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    derive(result, whole);
    const chain = created[created.length - 1];
    fs.writeFileSync(finishedFileOf(chain), '');
    signalEnd(chain, { outcome: 'finished' });
    await until(() => whole.assign !== undefined, 'Auto-assign starts');
    fs.writeFileSync(result, '');
    signalEnd(whole.assign as StubTerminal, { outcome: 'finished' });
    await until(() => created[created.length - 1] !== whole.assign, 'the task run starts');
    const task = created[created.length - 1];
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'no step before the task run notifies');
    signalEnd(task, { outcome: 'finished' });
    await until(() => notifications.length > 0, "the task run's end is notified");
    for (const terminal of [chain, whole.assign as StubTerminal, task]) {
      close(terminal);
    }
    await pollsPass();
    assert.deepStrictEqual(notifications, ['Phi mission: Derive and complete tasks finished.'], 'once, named by the action');

    // Its chain stops: one notification, at the chain's step.
    useEditor({ 'mission_phi/': 'Phi mission' });
    const stopping: { assign?: StubTerminal } = {};
    derive(result, stopping);
    const stopped = created[created.length - 1];
    signalEnd(stopped, { outcome: 'stopped', line: 2, total: 2, skill: 'derive-tasks' });
    await until(() => notifications.length > 0, "the chain's stop is notified");
    close(stopped);
    await pollsPass();
    assert.strictEqual(stopping.assign, undefined, 'nothing follows a stopped chain');
    assert.deepStrictEqual(notifications, ['Phi mission: Derive and complete tasks stopped at line 2 of 2 (derive-tasks).']);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
    useEditor({});
  }
});
