import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ANSWERED, close, context, created, events, finishedFileOf, history, pollsPass, reportsOf, runs, settings, signalEnd, StubTerminal, until, useHistory } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here the note of a mission's last run and the
// count of its answers.

test("a run ended at its end file is noted as its mission's last run, as its end file says, with the count of the questions answered since the HEAD noted at its start, until the mission's next run starts", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useHistory('1111111111111111111111111111111111111111', ANSWERED);
    runs.startChain(context, '/project', 'mission_nu/', 'Review requirements', ['echo review'], { path: 'mission_nu/' });
    const terminal = created[created.length - 1];
    assert.deepStrictEqual(history.heads, ['/project'], 'HEAD is read from the project root as the run starts');
    history.head = '2222222222222222222222222222222222222222';
    assert.deepStrictEqual(reportsOf('mission_nu/'), [], 'a run going is no last run');
    events.length = 0;
    signalEnd(terminal, { outcome: 'stopped', line: 2, total: 3, skill: 'provide-alternatives-to-all-open-questions' });
    await until(() => runs.runningMissions().length === 0, 'the run is released at its signal');
    assert.deepStrictEqual(history.reads, [{ root: '/project', mission: 'mission_nu/', since: '1111111111111111111111111111111111111111' }], 'the answers are read since the HEAD noted at the start');
    assert.deepStrictEqual(reportsOf('mission_nu/'), [
      { mission: 'mission_nu/', outcome: 'stopped', line: 2, total: 3, skill: 'provide-alternatives-to-all-open-questions', answered: ANSWERED },
    ]);
    assert.deepStrictEqual(events, ['ended '], 'the end is told once, the report already noted');

    close(terminal);
    assert.strictEqual(reportsOf('mission_nu/').length, 1, "the report outlives the terminal's close");
    await pollsPass();
    assert.deepStrictEqual(history.reads.length, 1, 'and the answers are not read again');

    useHistory('3333333333333333333333333333333333333333', 0);
    runs.startChain(context, '/project', 'mission_xi/', 'Review requirements', ['echo review'], { path: 'mission_xi/' });
    const other = created[created.length - 1];
    signalEnd(other, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, "another mission's run is released");
    assert.deepStrictEqual(
      reportsOf('mission_nu/', 'mission_xi/').map((report) => [report.mission, report.outcome, report.answered]),
      [
        ['mission_nu/', 'stopped', ANSWERED],
        ['mission_xi/', 'finished', 0],
      ],
      'each mission keeps its own, a run that answered nothing counting none',
    );
    runs.startChain(context, '/project', 'mission_nu/', 'Review requirements', ['echo again'], { path: 'mission_nu/' });
    const again = created[created.length - 1];
    assert.deepStrictEqual(reportsOf('mission_nu/', 'mission_xi/').map((report) => report.mission), ['mission_xi/'], "the mission's next run clears its report, and only its");
    close(again);
    close(other);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test("a run whose terminal closed before its end file was seen is noted as its file says, and one closed with none standing as stopped, the count of its answers added once read", async () => {
  useHistory('4444444444444444444444444444444444444444', 1);
  runs.startChain(context, '/project', 'mission_omicron/', 'Review requirements', ['echo review'], { path: 'mission_omicron/' });
  const finished = created[created.length - 1];
  events.length = 0;
  // A finished run started with `--close-when-finished` writes its end file and exits at once.
  signalEnd(finished, { outcome: 'finished' });
  close(finished);
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'finished' }], 'noted at the close as its end file says');
  await until(() => reportsOf('mission_omicron/')[0]?.answered !== undefined, 'its answers are added once read');
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'finished', answered: 1 }]);
  assert.deepStrictEqual(events, ['ended ', 'ended '], 'the close is told, then the answers read');
  await pollsPass();
  assert.deepStrictEqual(events, ['ended ', 'ended '], 'and nothing more, the end file not reporting it twice');

  runs.startChain(context, '/project', 'mission_omicron/', 'Review requirements', ['echo review'], { path: 'mission_omicron/' });
  const killed = created[created.length - 1];
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [], 'the next run clears the report');
  close(killed);
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'stopped' }], 'a run killed before its end file stood is noted stopped');
  await until(() => reportsOf('mission_omicron/')[0]?.answered !== undefined, 'its answers are added once read');

  useHistory(undefined, ANSWERED);
  runs.startChain(context, '/project', 'mission_omicron/', 'Review requirements', ['echo review'], { path: 'mission_omicron/' });
  const unread = created[created.length - 1];
  events.length = 0;
  close(unread);
  await pollsPass();
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'stopped' }], 'a HEAD git could not read leaves the answers out');
  assert.deepStrictEqual(history.reads, [], 'and reads none');
  assert.deepStrictEqual(events, ['ended '], 'nothing is told beyond the close');
  useHistory(undefined, undefined);
});

test("the report of Derive and complete tasks is noted once, at the task run's end, with the answers counted since the HEAD noted at its chain's start", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useHistory('5555555555555555555555555555555555555555', ANSWERED);
    let assign: StubTerminal | undefined;
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    runs.startChainThen(context, '/project', 'mission_pi/', 'Derive and complete tasks', ['echo derive'], { path: 'mission_pi/' }, (chain) => {
      assign = runs.startAssignRun(
        context,
        '/project',
        'mission_pi/',
        'Auto-assign',
        ['assign', '--line', 'x'],
        () => fs.existsSync(result),
        () => {
          runs.startTaskRun(context, '/project', 'mission_pi/', 'Complete tasks', ['loop', '--mission', 'mission_pi/'], assign as unknown as import('vscode').Terminal);
        },
        chain,
      ) as unknown as StubTerminal;
    });
    const chain = created[created.length - 1];
    history.head = '6666666666666666666666666666666666666666';
    fs.writeFileSync(finishedFileOf(chain), '');
    signalEnd(chain, { outcome: 'finished' });
    await until(() => assign !== undefined, 'Auto-assign starts');
    fs.writeFileSync(result, '');
    signalEnd(assign as StubTerminal, { outcome: 'finished' });
    await until(() => created[created.length - 1] !== assign, 'the task run starts');
    const task = created[created.length - 1];
    await pollsPass();
    assert.deepStrictEqual(reportsOf('mission_pi/'), [], 'no report is noted between the steps');
    assert.deepStrictEqual(history.heads, ['/project'], 'HEAD is read once, at the chain start');
    signalEnd(task, { outcome: 'stopped' });
    await until(() => reportsOf('mission_pi/').length === 1, "the task run's end notes the report");
    assert.deepStrictEqual(reportsOf('mission_pi/'), [{ mission: 'mission_pi/', outcome: 'stopped', answered: ANSWERED }]);
    assert.deepStrictEqual(history.reads, [{ root: '/project', mission: 'mission_pi/', since: '5555555555555555555555555555555555555555' }]);
    for (const terminal of [chain, assign as StubTerminal, task]) {
      close(terminal);
    }
    assert.strictEqual(reportsOf('mission_pi/').length, 1, 'the closes of its terminals change nothing');
    useHistory(undefined, undefined);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});
