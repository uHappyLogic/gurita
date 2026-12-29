import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import { close, context, created, editor, notificationItems, notifications, pollsPass, reporting, runs, StubTerminal, taskProject, until, useEditor, waitsTold } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here a task the task run reopens for the person.

/** Writes the session file the task run of `terminal` was handed as the runner does while the session of the task `reopened` is open for the person, or without one for `undefined`. */
function writeWaiting(terminal: StubTerminal, reopened: string | undefined): void {
  const args = terminal.args ?? [];
  const file = args[args.indexOf('--session-file') + 1];
  const task = reopened === undefined ? {} : { reopened: { title: reopened, harness: 'claude', ended_on: null } };
  fs.writeFileSync(`${file}.writing`, JSON.stringify({ sessions: [{ title: 'Add The Parser', harness: 'claude', session_id: 'session-0', started: 1764251405 }], ...task }));
  fs.renameSync(`${file}.writing`, file);
}

test('on a project connected to Discord or not, each task a task run reopens for the person is notified once with the mission, the task, and a button to its terminal, and waits until it ends', async () => {
  const mission = 'lib/mission_waiting/';
  const { root, taskContext } = taskProject(mission);
  const args = ['loop', '--mission', mission, '--default', 'codex', 'gpt-5', 'medium'];
  const waits = () => runs.runNotes().find((each) => each.mission === mission)?.waits;
  // The person looks at the mission's own page, which holds back a run's end notification alone.
  useEditor({ [mission]: 'Waiting' }, [mission]);
  try {
    for (const connected of [false, true]) {
      reporting.connected = connected;
      notifications.length = notificationItems.length = waitsTold.length = 0;
      runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
      const terminal = created[created.length - 1];
      assert.strictEqual(terminal.remoteControl !== undefined, connected, 'Remote Control is asked for on a connected project alone');
      assert.strictEqual(terminal.progressFile !== undefined, connected);
      const shown = terminal.shown;

      writeWaiting(terminal, undefined);
      await until(() => runs.missionTaskInFlight(mission) !== undefined, 'the task in flight');
      assert.deepStrictEqual([waits(), notifications, waitsTold], [undefined, [], []], 'a headless task waits for nobody');

      editor.choose = runs.SHOW_TERMINAL_ACTION;
      writeWaiting(terminal, 'Add The Parser');
      await until(() => waits() === 'Add The Parser', 'the task waits');
      await until(() => terminal.shown === shown + 1, 'the button brings the terminal forward');
      assert.deepStrictEqual(notifications, ['Waiting: the task "Add The Parser" waits for you in its terminal.']);
      assert.deepStrictEqual(notificationItems, [['Show terminal']]);
      assert.deepStrictEqual(runs.runningMissions(), [mission], 'the run still goes');
      await pollsPass();
      assert.strictEqual(notifications.length, 1, 'it is told once');

      writeWaiting(terminal, undefined);
      await until(() => waits() === undefined, 'the task ended');
      writeWaiting(terminal, 'Ship It');
      await until(() => waits() === 'Ship It', 'a later one waits');
      assert.strictEqual(notifications.length, 2);
      assert.deepStrictEqual(waitsTold, [[mission], [], [mission]]);
      close(terminal);
      assert.deepStrictEqual(runs.missionsWithWaitingTask(), [], 'nothing waits once the run is over');
      assert.strictEqual(notifications.length, 2, 'the end begins no wait');
    }
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
  }
});

test('a task reopened in the task run that follows another run waits too, and one named only as the run ends is not told', async () => {
  const mission = 'lib/mission_followed/';
  const { root, taskContext } = taskProject(mission);
  const args = ['loop', '--mission', mission, '--default', 'codex', 'gpt-5', 'medium'];
  notifications.length = 0;
  runs.startChain(context, root, mission, 'Derive and complete tasks', ['echo derive'], { path: mission });
  const chain = created[created.length - 1];
  runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args, chain as unknown as import('vscode').Terminal);
  const terminal = created[created.length - 1];
  writeWaiting(terminal, 'Add The Parser');
  await until(() => notifications.length === 1, 'the task is told');
  assert.deepStrictEqual(notifications, [`${mission}: the task "Add The Parser" waits for you in its terminal.`], 'a mission with no title known is named by its path');
  assert.deepStrictEqual(runs.runNotes().map(({ recipe, waits }) => [recipe, waits]), [['Derive and complete tasks', 'Add The Parser']]);
  close(terminal);
  close(chain);

  runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
  const cut = created[created.length - 1];
  writeWaiting(cut, 'Ship It');
  close(cut);
  await pollsPass();
  assert.strictEqual(notifications.length, 1);
  assert.deepStrictEqual(runs.missionsWithWaitingTask(), []);
});
