import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { close, connectLayout, context, created, disconnectLayout, finishedFileOf, LISTED_MENTIONS, pollsPass, reporting, runs, settings, signal, signalEnd, StubTerminal, taskProject, until, useHistory, writeProgress, writeReopened, writeSessions } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here a run drawn on its mission's post in Discord.

test("a connected chain driven through scripted progress and end files is drawn on its mission's one post, at each line it passes and then how it ended, finished and stopped alike, a stopped one waiting in needs-you until its terminal is closed, while a finished run, and one whose terminal closed before its end signal, leave nothing waiting", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_threaded/';
  try {
    const layout = await connectLayout(mission, 'Threaded');
    const { server, state, runLine } = layout;
    assert.deepStrictEqual([state(), runLine()], ['idle', undefined], 'before any run');
    useHistory('abc1234', 1);

    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo one', 'echo two'], { path: mission }, undefined, 'Opus deep');
    const finished = created[created.length - 1];
    await until(() => runLine() === 'Run: Review requirements', 'the run is drawn as it starts');
    assert.strictEqual(state(), 'running');
    writeProgress(finished, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => runLine() === 'Run: Review requirements · line 1 of 2 (answer-all-open-questions-with-recommendation)', 'at its first line');
    writeProgress(finished, 2, 2, 'review-mission-requirements');
    await until(() => runLine() === 'Run: Review requirements · line 2 of 2 (review-mission-requirements)', 'at its second line');
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Review requirements finished', 'how it ended, at the end file');
    await until(() => state() === 'idle', 'nothing waits on a finished run');
    close(finished);
    await layout.keep();
    assert.deepStrictEqual(layout.posted(), [], 'and nothing is posted in needs-you');

    // A chain started from a question's control, stopped at its end signal with its terminal left open.
    useHistory('abc1234', 0);
    await runs.startAction(context, '/project', mission, 'answer-open-question', ['echo one', 'false', 'echo three'], { path: mission, 'Short Title': 'Data file format', 'answer text': 'csv' });
    const stopped = created[created.length - 1];
    writeProgress(stopped, 2, 3, null);
    await until(() => runLine() === 'Run: answer-open-question · line 2 of 3', 'drawn at line 2');
    signalEnd(stopped, { outcome: 'stopped', line: 2, total: 3, ended_on: '(the line printed nothing)' } as never);
    await until(() => server.inbox().length === 1, 'its stop waits in needs-you');
    assert.strictEqual(server.inbox()[0].content, `${LISTED_MENTIONS} **Threaded**: answer-open-question stopped at line 2 of 3. It is settled at the machine.\nRun ended on: (the line printed nothing)`);
    assert.strictEqual(server.inbox()[0].components?.length ?? 0, 0, 'with no button');
    await until(() => state() === 'stopped', 'and the post shows it stopped');
    assert.strictEqual(runLine(), 'Last run: answer-open-question stopped at line 2 of 3');
    await layout.keep();
    assert.strictEqual(layout.posted().length, 1, 'told once');
    close(stopped);
    await layout.keep();
    assert.deepStrictEqual(server.inbox(), [], 'its terminal closed, the wait is settled and its message removed');
    assert.deepStrictEqual([state(), runLine()], ['idle', 'Last run: answer-open-question stopped at line 2 of 3']);

    // A chain whose terminal closed before its end signal leaves nothing waiting.
    runs.startChain(context, '/project', mission, 'Review requirements', ['echo one'], { path: mission });
    close(created[created.length - 1]);
    await until(() => runLine() === 'Last run: Review requirements stopped', 'reported stopped at the close');
    await layout.keep();
    assert.strictEqual(state(), 'idle');
    assert.strictEqual(layout.posted().length, 1);
    await layout.end();
  } finally {
    disconnectLayout();
  }
});

test("a connected task run driven through scripted session, progress, and end files is drawn on its mission's post task by task, a task handed to the person waiting in needs-you until it ended, a pause drawn nowhere until the run ended at it, and a stopped run waiting there in its place", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_tasked/';
  const { root, list, taskContext } = taskProject(mission);
  const args = ['loop', '--mission', mission, '--default', 'codex', 'gpt-5', 'medium'];
  try {
    const layout = await connectLayout(mission, 'Tasked');
    const { server, counts, state, runLine } = layout;

    // A run handing its first task to the person, then completing the next headless, paused on request before the third.
    list('Add The Parser', 'Write The Docs', 'Ship It');
    counts.done = '0 of 3 done';
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args, undefined, 'default');
    const paused = created[created.length - 1];
    await until(() => runLine() === 'Run: Complete tasks · 0 of 3 done', 'the run is drawn as it starts');
    const now = Math.floor(Date.now() / 1000);
    writeSessions(paused, [{ title: 'Add The Parser', harness: 'codex', started: now - 754 }]);
    await until(() => runLine() === 'Run: Complete tasks · 0 of 3 done · on Add The Parser', 'the task in flight');
    assert.strictEqual(state(), 'running');
    writeReopened(paused, { title: 'Add The Parser', harness: 'codex', ended_on: 'No task matches the given name.' });
    await until(() => server.inbox().length === 1, 'the hand-over waits in needs-you');
    assert.strictEqual(
      server.inbox()[0].content,
      `${LISTED_MENTIONS} **Tasked**: the task **Add The Parser** was handed to you. Its session on Codex waits at the machine, where it is both entered and left.\nIts session ended on: No task matches the given name.`,
    );
    await until(() => state() === 'waiting', 'and the post shows the mission waiting on you');
    assert.strictEqual(layout.lines()[0], '**Waiting on you**: the task **Add The Parser** was handed to you.');
    await pollsPass();
    assert.strictEqual(layout.posted().length, 1, 'a hand-over read again is not posted twice');
    writeReopened(paused, undefined);
    list('Write The Docs', 'Ship It');
    counts.done = '1 of 3 done';
    writeSessions(paused, [
      { title: 'Add The Parser', harness: 'codex', started: now - 754 },
      { title: 'Write The Docs', harness: 'codex', started: now - 60 },
    ]);
    await until(() => runLine() === 'Run: Complete tasks · 1 of 3 done · on Write The Docs', 'the next task');
    await until(() => server.inbox().length === 0 && state() === 'running', 'the task ended, its message removed');
    const before = server.sent.length;
    assert.strictEqual(runs.setPause(mission, true), true);
    await pollsPass();
    assert.strictEqual(server.sent.length, before, 'a pause sends nothing');
    list('Ship It');
    counts.done = '2 of 3 done';
    signalEnd(paused, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Complete tasks paused on request before Ship It', 'where it paused');
    await until(() => state() === 'stopped', 'its terminal still open, it waits');
    assert.deepStrictEqual(server.inbox().map((each) => each.content), [`${LISTED_MENTIONS} **Tasked**: Complete tasks paused on request before Ship It. It is settled at the machine.`]);
    assert.strictEqual(layout.posted().length, 2);
    close(paused);

    // A run handing its task to the person, who leaves it without its commit: the run stops there.
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
    const stopped = created[created.length - 1];
    writeSessions(stopped, [{ title: 'Ship It', harness: 'antigravity', started: now }]);
    writeReopened(stopped, { title: 'Ship It', harness: 'antigravity', ended_on: null });
    await until(() => server.inbox().some((each) => each.content.includes('the task **Ship It** was handed to you. Its session on Antigravity waits')), 'handed to the person');
    assert.strictEqual(server.inbox().length, 1, "the run before it settled, its message is gone");
    writeReopened(stopped, undefined);
    signalEnd(stopped, { outcome: 'stopped', ended_on: 'Task session ended on: (no fixed line)' } as never);
    await until(() => runLine() === 'Last run: Complete tasks stopped at Ship It', 'where it stopped');
    await layout.keep();
    assert.deepStrictEqual(
      server.inbox().map((each) => each.content),
      [`${LISTED_MENTIONS} **Tasked**: Complete tasks stopped at Ship It. It is settled at the machine.\nRun ended on: Task session ended on: (no fixed line)`],
      "the run's stop waits in the hand-over's place",
    );
    close(stopped);

    // A run completing the last task: it finishes, and nothing waits.
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
    const finished = created[created.length - 1];
    writeSessions(finished, [{ title: 'Ship It', harness: 'codex', started: now }]);
    await until(() => runLine() === 'Run: Complete tasks · 2 of 3 done · on Ship It', 'on its task');
    list();
    counts.done = '3 of 3 done';
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Complete tasks finished', 'finished');
    await layout.keep();
    assert.deepStrictEqual([state(), server.inbox().length], ['idle', 0]);
    assert.ok(layout.lines().includes('Tasks: 3 of 3 done'), 'its counts read afresh');
    close(finished);
    await layout.end();

    // An unconnected project's task run is handed no progress file and draws nothing.
    const sent = server.sent.length;
    reporting.connected = false;
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
    const quiet = created[created.length - 1];
    writeSessions(quiet, [{ title: 'Ship It', harness: 'claude', started: now }]);
    signal(quiet);
    await pollsPass();
    close(quiet);
    assert.strictEqual(server.sent.length, sent);
  } finally {
    disconnectLayout();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("on a connected project Derive and complete tasks is drawn on its mission's post under its own name through its three parts, finished and stopped at each of them, and an Auto-assign run started alone as any other run", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_derived/';
  const { root, list, taskContext } = taskProject(mission);
  const TITLES = ['Add The Parser', 'Ship It'];
  /**
   * Starts Derive and complete tasks as the page does: its chain, and once the chain's finished file
   * stands, Auto-assign following it, whose result, once it stands, leads to the task run following
   * it where the step `took` a task.
   */
  const startDeriveAndComplete = (took: boolean): { chain: StubTerminal; assign: () => StubTerminal | undefined; result: string } => {
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    let assign: StubTerminal | undefined;
    runs.startChainThen(taskContext, root, mission, 'Derive and complete tasks', ['echo answer', 'echo derive'], { path: mission }, (chain) => {
      assign = runs.startAssignRun(
        taskContext,
        root,
        mission,
        'Auto-assign',
        ['assign', '--line', 'x'],
        () => fs.existsSync(result),
        () => {
          if (took) {
            runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission, '--task', 'Add The Parser', 'claude', 'opus', 'high', 'auto-assign'], assign as never);
          }
        },
        chain,
      ) as unknown as StubTerminal;
    }, 'default');
    return { chain: created[created.length - 1], assign: () => assign, result };
  };
  try {
    const layout = await connectLayout(mission, 'Derived');
    const { server, counts, state, runLine } = layout;
    const NAME = 'Derive and complete tasks';
    /** Runs the chain to its finish, the tasks derived, and returns its Auto-assign run once it started. */
    const finishChain = async (run: ReturnType<typeof startDeriveAndComplete>): Promise<StubTerminal> => {
      writeProgress(run.chain, 2, 2, 'derive-tasks');
      await until(() => runLine() === `Run: ${NAME} · line 2 of 2 (derive-tasks)`, 'at its second line');
      list(...TITLES);
      counts.done = '0 of 2 done';
      fs.writeFileSync(finishedFileOf(run.chain), '');
      signal(run.chain);
      await until(() => run.assign() !== undefined && runLine() === `Run: ${NAME} · Auto-assign step`, 'at its Auto-assign step');
      return run.assign() as StubTerminal;
    };

    // An Auto-assign run started alone, stopped at its end with its terminal left open.
    list(...TITLES);
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    const alone = runs.startAssignRun(taskContext, root, mission, 'Auto-assign', ['assign', '--line', 'x'], () => fs.existsSync(result), () => undefined) as unknown as StubTerminal;
    await until(() => runLine() === 'Run: Auto-assign', 'drawn as it starts');
    fs.writeFileSync(result, '{}');
    signalEnd(alone, { outcome: 'stopped', ended_on: null } as never);
    await until(() => server.inbox().length === 1 && runLine() === 'Last run: Auto-assign stopped', 'its stop waits');
    close(alone);

    // Finished through its three parts.
    list();
    let run = startDeriveAndComplete(true);
    await until(() => runLine() === `Run: ${NAME}`, 'drawn as its chain starts');
    assert.strictEqual(server.inbox().length, 0, 'the run before it settled');
    let assign = await finishChain(run);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === `Run: ${NAME} · task run · 0 of 2 done`, 'at its task run');
    const tasks = created[created.length - 1];
    const now = Math.floor(Date.now() / 1000);
    writeSessions(tasks, [{ title: 'Add The Parser', harness: 'claude', started: now - 30 }]);
    await until(() => runLine() === `Run: ${NAME} · task run · 0 of 2 done · on Add The Parser`, 'on its first task');
    list();
    counts.done = '2 of 2 done';
    signalEnd(tasks, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === `Last run: ${NAME} finished`, 'finished');
    await layout.keep();
    assert.deepStrictEqual([state(), server.inbox().length], ['idle', 0]);
    assert.strictEqual(layout.posted().length, 1, 'nothing waited on the way');
    for (const terminal of [run.chain, assign, tasks]) {
      close(terminal);
    }

    // Stopped in its chain.
    run = startDeriveAndComplete(true);
    writeProgress(run.chain, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => runLine()?.startsWith(`Run: ${NAME} · line 1 of 2`) === true, 'at its first line');
    signalEnd(run.chain, { outcome: 'stopped', line: 1, total: 2, skill: 'answer-all-open-questions-with-recommendation', ended_on: '(the line printed nothing)' } as never);
    const inChain = `${NAME} stopped at line 1 of 2 (answer-all-open-questions-with-recommendation)`;
    await until(() => runLine() === `Last run: ${inChain}`, 'the line it stopped on');
    await layout.keep();
    assert.strictEqual(run.assign(), undefined, 'no Auto-assign step starts');
    assert.deepStrictEqual(server.inbox().map((each) => each.content), [`${LISTED_MENTIONS} **Derived**: ${inChain}. It is settled at the machine.\nRun ended on: (the line printed nothing)`]);
    close(run.chain);

    // Stopped at its Auto-assign step, which took nothing: no task run starts.
    run = startDeriveAndComplete(false);
    assign = await finishChain(run);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === `Last run: ${NAME} stopped at its Auto-assign step`, 'at its Auto-assign step');
    await layout.keep();
    assert.deepStrictEqual([state(), server.inbox().length], ['stopped', 1]);
    close(run.chain);
    close(assign);

    // Stopped in its task run, a task handed to the person and left without its commit.
    run = startDeriveAndComplete(true);
    assign = await finishChain(run);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === `Run: ${NAME} · task run · 0 of 2 done`, 'at its task run');
    const stopped = created[created.length - 1];
    writeSessions(stopped, [{ title: 'Add The Parser', harness: 'claude', started: now }]);
    writeReopened(stopped, { title: 'Add The Parser', harness: 'claude', ended_on: 'No task matches the given name.' });
    await until(() => state() === 'waiting', 'handed to the person');
    const [endable] = runs.endableSessions();
    assert.strictEqual(endable?.session.task, 'Add The Parser', 'End session can end the session of a task its task run reopened');
    assert.strictEqual(runs.requestEndSession(mission, endable.run.started, 'Add The Parser'), undefined);
    assert.strictEqual(fs.existsSync(stopped.endSessionFile as string), true, "the task run's own request file is written");
    writeReopened(stopped, undefined);
    signalEnd(stopped, { outcome: 'stopped', ended_on: 'Task session ended on: (no fixed line)' } as never);
    await until(() => runLine() === `Last run: ${NAME} stopped at Add The Parser`, 'the task it stopped at');
    await layout.keep();
    assert.strictEqual(state(), 'stopped');
    for (const terminal of [run.chain, assign, stopped]) {
      close(terminal);
    }
    await layout.end();
  } finally {
    disconnectLayout();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
