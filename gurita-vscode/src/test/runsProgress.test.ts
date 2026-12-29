import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ANSWERED, close, context, created, pollsPass, reporting, reportsOf, runs, settings, signalEnd, StubTerminal, until, useEditor, useHistory, writeProgress } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here the progress file a run is handed, and what
// is reported of a run from it.

test('a run of no mission started through startAction is handed no end file and no progress file, on a project connected to Discord as on any other, and ends at its terminal\'s close', async () => {
  const lines = ['claude -p "/gurita:promote-mission-idea-to-delivery --idea <idea path>"'];
  const start = async (): Promise<StubTerminal> => {
    assert.strictEqual(await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', lines, { 'idea path': 'ideas/alpha/' }, () => void (closedTold += 1), 'default'), true);
    return created[created.length - 1];
  };
  let closedTold = 0;
  try {
    const unconnected = await start();
    reporting.connected = true;
    reporting.told.length = 0;
    const connected = await start();
    for (const terminal of [unconnected, connected]) {
      assert.deepStrictEqual([terminal.endFile, terminal.progressFile], [undefined, undefined]);
    }
    assert.deepStrictEqual(connected.args, unconnected.args, 'a connected project starts it with the same arguments');
    assert.strictEqual(closedTold, 0);
    close(unconnected);
    close(connected);
    assert.strictEqual(closedTold, 2, 'each ends at its close');
    assert.deepStrictEqual(reporting.told, [], 'and nothing of it is reported');
  } finally {
    reporting.connected = false;
  }
});

test("on a project connected to Discord every run of a mission, a chain, the task run, and Auto-assign alike, is handed a progress file directly after its end file, its other arguments as an unconnected run's, while an unconnected project's, one whose check throws, and every run of no mission are handed none", async () => {
  const mission = 'lib/mission_progress/';
  const startAll = async (): Promise<StubTerminal[]> => {
    const count = created.length;
    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo review'], { path: mission }, undefined, 'default');
    close(created[created.length - 1]);
    runs.startChain(context, '/project', mission, 'Review requirements', ['echo review'], { path: mission });
    close(created[created.length - 1]);
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, () => undefined, 'default');
    close(created[created.length - 1]);
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission]);
    close(created[created.length - 1]);
    runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
    close(created[created.length - 1]);
    return created.slice(count);
  };
  /** A run's arguments with the session's own temporary files, which differ from run to run, written as their option alone. */
  const shape = (terminal: StubTerminal): string[] =>
    (terminal.args ?? []).map((arg, index, all) => (['--finished-file', '--pause-file', '--session-file'].includes(all[index - 1] ?? '') ? '<file>' : arg));
  try {
    reporting.connected = false;
    const unconnected = await startAll();
    assert.deepStrictEqual(unconnected.map((terminal) => terminal.progressFile), [undefined, undefined, undefined, undefined, undefined], 'an unconnected project hands none');
    assert.ok(unconnected.every((terminal) => terminal.endFile !== undefined), 'each still handed its end file');

    reporting.connected = true;
    const connected = await startAll();
    for (const terminal of connected) {
      assert.ok(terminal.progressFile !== undefined, `${terminal.name} is handed a progress file`);
    }
    assert.deepStrictEqual(connected.map(shape), unconnected.map(shape), 'every other argument as the unconnected run has it');
    assert.deepStrictEqual(connected.map((terminal) => terminal.env), unconnected.map((terminal) => terminal.env));
    assert.strictEqual(fs.existsSync(path.dirname(connected[0].progressFile as string)), false, "the progress file's directory is taken away with the end file's");

    reporting.fails = true;
    const failing = await startAll();
    assert.deepStrictEqual(failing.map((terminal) => terminal.progressFile), [undefined, undefined, undefined, undefined, undefined], 'a check that throws counts as not connected');
    reporting.fails = false;

    await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', ['echo define'], { 'idea path': 'ideas/alpha/' });
    const noMission = created[created.length - 1];
    assert.strictEqual(noMission.progressFile, undefined, 'a run of no mission is handed none');
    close(noMission);
  } finally {
    reporting.connected = false;
    reporting.fails = false;
    reporting.told.length = 0;
  }
});

test("a connected project's chain is reported as it starts, as each line its progress file names starts, and once at its end file with how it ended and for a stopped one the line it ended on, while the page's last run holds none of it", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const finishedMission = 'lib/mission_reported/';
  const stoppedMission = 'lib/mission_halted/';
  try {
    reporting.connected = true;
    reporting.told.length = 0;
    useEditor({ [finishedMission]: 'Reported', [stoppedMission]: 'Halted' });
    useHistory('abc1234', ANSWERED);

    // A finished chain.
    await runs.startAction(context, '/project', finishedMission, 'Review requirements', ['echo one', 'echo two'], { path: finishedMission }, undefined, 'Opus deep');
    const finished = created[created.length - 1];
    const started = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.ok(Math.abs(started.started - Date.now() / 1000) < 5, "the start is the run note's moment");
    assert.deepStrictEqual(started, { mission: finishedMission, recipe: 'Review requirements', started: started.started });
    assert.deepStrictEqual(runs.runNotes().find((note) => note.mission === finishedMission)?.started, started.started);
    writeProgress(finished, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => reporting.told.length === 2, 'the first line is reported');
    await pollsPass();
    assert.strictEqual(reporting.told.length, 2, 'a line read again is not told twice');
    writeProgress(finished, 2, 2, null);
    await until(() => reporting.told.length === 3, 'the second line is reported');
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => reporting.told.length === 4, 'the end is reported at the end file');
    assert.deepStrictEqual(reporting.told.slice(1), [
      'progressed Review requirements {"line":1,"total":2,"skill":"answer-all-open-questions-with-recommendation"}',
      'progressed Review requirements {"line":2,"total":2}',
      `ended Review requirements ${JSON.stringify({ end: { outcome: 'finished' } })}`,
    ]);
    close(finished);
    await pollsPass();
    assert.strictEqual(reporting.told.length, 4, "its terminal's close reports nothing more");

    // A stopped chain fired from a question's control: the line it ended on is told, the page's report holding none of it.
    reporting.told.length = 0;
    useHistory('abc1234', 0);
    await runs.startAction(context, '/project', stoppedMission, 'answer-open-question', ['echo answer'], { path: stoppedMission, 'Short Title': 'Data file format', 'answer text': 'csv' });
    const stopped = created[created.length - 1];
    assert.deepStrictEqual(JSON.parse(reporting.told[0].slice('started '.length)), {
      mission: stoppedMission,
      recipe: 'answer-open-question',
      started: (JSON.parse(reporting.told[0].slice('started '.length)) as { started: number }).started,
    });
    writeProgress(stopped, 1, 1, 'answer-open-question');
    await until(() => reporting.told.length === 2, 'its line is reported');
    signalEnd(stopped, { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question', ended_on: '(the line printed nothing)' } as never);
    await until(() => reporting.told.length === 3, 'the end is reported at the end file');
    assert.strictEqual(
      reporting.told[2],
      `ended answer-open-question ${JSON.stringify({
        end: { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question' },
        endedOn: '(the line printed nothing)',
      })}`,
    );
    assert.deepStrictEqual(reportsOf(stoppedMission), [{ mission: stoppedMission, outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question', answered: 0 }], "the page's last run holds no line it ended on");
    close(stopped);

    // A chain whose terminal closed before its end file stood is reported stopped at the close.
    reporting.told.length = 0;
    runs.startChain(context, '/project', finishedMission, 'discuss-in-mission-context', ['echo ask'], { path: finishedMission });
    close(created[created.length - 1]);
    assert.deepStrictEqual(reporting.told.slice(1), ['ended discuss-in-mission-context {"end":{"outcome":"stopped"}}'], 'reported at the close');

    // Derive and complete tasks is one run whose report its task run carries on, told once at the end it reaches.
    reporting.told.length = 0;
    runs.startChainThen(context, '/project', finishedMission, 'Derive and complete tasks', ['echo derive'], { path: finishedMission }, () => undefined);
    const derive = created[created.length - 1];
    const chained = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(chained, { mission: finishedMission, recipe: 'Derive and complete tasks', started: chained.started, chained: true });
    runs.startTaskRun(context, '/project', finishedMission, 'Complete tasks', ['loop', '--mission', finishedMission], derive as never);
    assert.deepStrictEqual(reporting.told.slice(1), ['part Derive and complete tasks tasks']);
    close(derive);
    await pollsPass();
    assert.strictEqual(reporting.told.length, 2, "the chain's close ends nothing, its report carried on");
    close(created[created.length - 1]);
    await until(() => reporting.told.length === 3, 'its end is told at its task run');
    assert.match(reporting.told[2], /^ended Derive and complete tasks .*"taskRun":\{"paused":false,"remaining":\[\]\},"part":"tasks"\}$/, 'its end told with the part it ended in');

    // An Auto-assign run started on its own is reported at its start and its end.
    reporting.told.length = 0;
    const assignRun = runs.startAssignRun(context, '/project', finishedMission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined) as unknown as StubTerminal;
    const assigning = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(assigning, { mission: finishedMission, recipe: 'Auto-assign', started: assigning.started });
    close(assignRun);
    assert.deepStrictEqual(reporting.told.slice(1), ['ended Auto-assign {"end":{"outcome":"stopped"}}'], 'its end is told at its close');
    reporting.told.length = 0;

    // The task run of Complete tasks is reported as a task run.
    runs.startTaskRun(context, '/project', finishedMission, 'Complete tasks', ['loop', '--mission', finishedMission]);
    const tasks = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(tasks, { mission: finishedMission, recipe: 'Complete tasks', started: tasks.started, tasks: true });
    close(created[created.length - 1]);
    await until(() => reporting.told.length === 2, 'its end is reported at the close');
    assert.match(reporting.told[1], /^ended Complete tasks .*"taskRun":\{"paused":false,"remaining":\[\]\}\}$/);
    reporting.told.length = 0;

    // An unconnected project's chain is reported nowhere.
    reporting.connected = false;
    runs.startChain(context, '/project', finishedMission, 'Review requirements', ['echo review'], { path: finishedMission });
    const quiet = created[created.length - 1];
    assert.strictEqual(quiet.progressFile, undefined);
    signalEnd(quiet, { outcome: 'finished' });
    await pollsPass();
    close(quiet);
    assert.deepStrictEqual(reporting.told, []);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useHistory(undefined, undefined);
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});
