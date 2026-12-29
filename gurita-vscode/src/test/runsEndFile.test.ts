import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { close, context, created, events, finishedFileOf, notifications, pollsPass, runs, settings, signal, StubTerminal, until } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here the end file a run is handed, and its mission
// released the moment that file stands.

test('every run of a mission is handed an end file directly after its command, a chain, a task run, and an assigning run alike, and a run of no mission none', () => {
  assert.deepStrictEqual(runs.withEndFile(['r.py', 'chain', '--', 'a'], 'F'), ['r.py', 'chain', '--end-file', 'F', '--', 'a']);
  assert.deepStrictEqual(
    runs.runnerArguments(runs.withEndFile(['r.py', 'loop', '--mission', 'm/'], 'F'), true),
    ['r.py', 'loop', '--close-when-finished', '--end-file', 'F', '--mission', 'm/'],
  );
  runs.startChain(context, '/project', 'mission_eta/', 'review', ['echo review'], { path: 'mission_eta/' });
  const chain = created[created.length - 1];
  assert.ok(chain.endFile !== undefined, 'a chain of a mission is handed one');
  assert.deepStrictEqual(chain.args, ['/extension/runner.py', 'chain', '--close-when-finished', '--', 'echo review'], 'the rest of its arguments unchanged');
  close(chain);
  assert.strictEqual(fs.existsSync(path.dirname(chain.endFile)), false, "a run closed before its end file stood has the file's directory taken away at the close");
  runs.startTaskRun(context, '/project', 'mission_eta/', 'Complete tasks', ['loop', '--mission', 'mission_eta/']);
  const task = created[created.length - 1];
  assert.ok(task.endFile !== undefined, 'a task run is handed one');
  close(task);
  const assign = runs.startAssignRun(context, '/project', 'mission_eta/', 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
  assert.ok((assign as unknown as StubTerminal).endFile !== undefined, 'an assigning run is handed one');
  close(assign as unknown as StubTerminal);
  runs.startChain(context, '/project', undefined, 'open', ['echo open'], { 'idea description': 'Talk one through.' });
  const starting = created[created.length - 1];
  assert.strictEqual(starting.endFile, undefined, 'a run of no mission is handed none');
  close(starting);
});

test("the moment a run's end file stands its mission is released, its step and note going and `ended` told, while its terminal, still open, is noted as waiting until it closes", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    events.length = 0;
    notifications.length = 0;
    runs.startChain(context, '/project', 'mission_theta/', 'Review requirements', ['echo review'], { path: 'mission_theta/' }, undefined, 'Opus deep');
    const terminal = created[created.length - 1];
    assert.strictEqual(runs.runningStage('mission_theta/'), 'first-review');
    await pollsPass();
    assert.deepStrictEqual(runs.runningMissions(), ['mission_theta/'], 'held while no end file stands');

    signal(terminal, 'stopped');
    await until(() => runs.runningMissions().length === 0, 'the mission is released at the signal');
    assert.deepStrictEqual(events, ['started mission_theta/', 'ended '], '`ended` is told at the signal, the mission already released');
    assert.strictEqual(runs.runningStage('mission_theta/'), undefined, 'its step goes');
    assert.deepStrictEqual(runs.runNotes(), [], 'and its note');
    assert.deepStrictEqual(runs.waitingMissions(), ['mission_theta/'], 'its terminal is noted as waiting');
    assert.strictEqual(terminal.disposed, 0, 'and left open');
    assert.strictEqual(runs.bringRunTerminal('mission_theta/'), false, 'no run goes for the Show terminal control to bring forward');
    assert.strictEqual(runs.refuseWhileRunning('mission_theta/'), false, 'a click is refused no longer');
    assert.deepStrictEqual(notifications, []);
    await until(() => !fs.existsSync(path.dirname(terminal.endFile as string)), "the end file's directory is taken away once read");
    await pollsPass();
    assert.deepStrictEqual(events, ['started mission_theta/', 'ended '], 'the signal is told once');

    close(terminal);
    assert.deepStrictEqual(events, ['started mission_theta/', 'ended ', 'ended '], "the terminal's close is told too");
    assert.deepStrictEqual(runs.waitingMissions(), [], 'ending the waiting');
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test("a task run released at its end file is a task run no longer, its pause request and session file let go then rather than at its terminal's close", async () => {
  runs.startTaskRun(context, '/project', 'mission_iota/', 'Complete tasks', ['loop', '--mission', 'mission_iota/']);
  const task = created[created.length - 1];
  const args = task.args ?? [];
  const pause = args[args.length - 1];
  const sessions = args[args.indexOf('--session-file') + 1];
  assert.deepStrictEqual(runs.taskRunMissions(), ['mission_iota/']);
  assert.strictEqual(runs.setPause('mission_iota/', true), true);
  assert.deepStrictEqual(runs.pausingMissions(), ['mission_iota/']);
  signal(task);
  await until(() => runs.runningMissions().length === 0, 'the task run is released at the signal');
  assert.deepStrictEqual(runs.taskRunMissions(), []);
  assert.deepStrictEqual(runs.pausingMissions(), []);
  assert.strictEqual(fs.existsSync(path.dirname(pause)), false, 'the pause request is taken away');
  assert.strictEqual(fs.existsSync(path.dirname(sessions)), false, 'the session file is taken away after its last read');
  assert.strictEqual(runs.missionTaskInFlight('mission_iota/'), undefined);
  assert.strictEqual(runs.setPause('mission_iota/', true), false, 'a pause has no run left to ask of');
  close(task);
  assert.deepStrictEqual(runs.waitingMissions(), []);
});

test("a new run of a mission whose terminal waits after its end file disposes of that terminal first, ending its run as its close would, and the editor's later close of it changes nothing", async () => {
  runs.startChain(context, '/project', 'mission_kappa/', 'review', ['echo review'], { path: 'mission_kappa/' });
  const waiting = created[created.length - 1];
  runs.startChain(context, '/project', 'mission_lambda/', 'review', ['echo review'], { path: 'mission_lambda/' });
  const other = created[created.length - 1];
  signal(waiting, 'stopped');
  signal(other);
  await until(() => runs.waitingMissions().length === 2, 'both runs are released at their signals');

  events.length = 0;
  notifications.length = 0;
  runs.startChain(context, '/project', 'mission_kappa/', 'review', ['echo again'], { path: 'mission_kappa/' });
  const again = created[created.length - 1];
  assert.notStrictEqual(again, waiting, 'the new run starts, nothing refusing it');
  assert.deepStrictEqual(notifications, []);
  assert.strictEqual(waiting.disposed, 1, "the mission's waiting terminal is disposed of");
  assert.strictEqual(other.disposed, 0, "another mission's is left as it stands");
  assert.deepStrictEqual(events, ['ended ', 'started mission_kappa/'], 'the waiting run ends before the new one starts');
  assert.deepStrictEqual(runs.waitingMissions(), ['mission_lambda/']);
  assert.deepStrictEqual(runs.runningMissions(), ['mission_kappa/']);

  close(waiting);
  assert.deepStrictEqual(events, ['ended ', 'started mission_kappa/'], "the editor's close of the disposed terminal is told nothing more");
  assert.deepStrictEqual(runs.runningMissions(), ['mission_kappa/'], 'and leaves the new run held');
  close(again);
  close(other);
  assert.deepStrictEqual(runs.waitingMissions(), []);
});

test('a run that follows one at its finished or result file takes the note over before that run is released, so its mission is held unbroken from the chain to the task run, and released only at the last end file', async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    events.length = 0;
    let assign: StubTerminal | undefined;
    let keeping = false;
    const held: boolean[] = [];
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    const started = runs.startChainThen(context, '/project', 'mission_mu/', 'Derive and complete tasks', ['echo derive'], { path: 'mission_mu/' }, (chain) => {
      assign = runs.startAssignRun(
        context,
        '/project',
        'mission_mu/',
        'Auto-assign',
        ['assign', '--line', 'x'],
        () => fs.existsSync(result),
        // As Auto-assign's own does: the results are kept, which takes a while, before the task run starts.
        () => {
          keeping = true;
          return pollsPass().then(() => {
            held.push(runs.runningMissions().includes('mission_mu/'));
            keeping = false;
            return runs.startTaskRun(context, '/project', 'mission_mu/', 'Complete tasks', ['loop', '--mission', 'mission_mu/'], assign as unknown as import('vscode').Terminal);
          });
        },
        chain,
      ) as unknown as StubTerminal;
    });
    assert.strictEqual(started, true);
    const chain = created[created.length - 1];
    // The runner writes the finished file and then, at once, its end file.
    fs.writeFileSync(finishedFileOf(chain), '');
    signal(chain);
    await until(() => assign !== undefined, 'the run following the chain starts');
    await pollsPass();
    assert.deepStrictEqual(runs.runningMissions(), ['mission_mu/'], 'the chain is never released, the following run holding the note');
    assert.deepStrictEqual(runs.waitingMissions(), [], 'nor is its terminal noted as waiting');

    const followed = assign as StubTerminal;
    fs.writeFileSync(result, '');
    signal(followed);
    await until(() => keeping, 'the result file is read');
    await until(() => created[created.length - 1] !== followed, 'the task run starts once the results are kept');
    assert.deepStrictEqual(held, [true], 'the mission is still held while the results are kept');
    const task = created[created.length - 1];
    assert.deepStrictEqual(runs.runningMissions(), ['mission_mu/']);
    assert.ok(!events.includes('ended '), 'no end is told between the chain and the task run');

    signal(task);
    await until(() => runs.runningMissions().length === 0, 'the task run is released at its own end file');
    assert.deepStrictEqual(runs.waitingMissions(), ['mission_mu/']);
    for (const terminal of [chain, followed, task]) {
      close(terminal);
    }
    assert.deepStrictEqual(runs.waitingMissions(), []);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});
