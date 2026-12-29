import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import { CHAIN_LAST, close, closeFor, context, created, EXIT_REASONS, finishedFileOf, HEADLESS_LINE, INTERACTIVE_LINE, reporting, runs, settings, signal, signalEnd, StubTerminal, subjectsTold, until } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here each run told by its subject as it starts and
// as it ends, and whether it counts as done.

/** Resolves after a short while, as the keeping of an Auto-assign run's results does. */
function resultsKept(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

/** The ends the `runs` listener was told of, each asserted to follow its own run's start, told with its subject released. */
function endsTold(): import('../runs').SubjectRunEnd[] {
  const ends: import('../runs').SubjectRunEnd[] = [];
  subjectsTold.forEach(({ told, run, end, running }, index) => {
    if (told === 'ended') {
      assert.ok(subjectsTold.slice(0, index).some((each) => each.told === 'started' && each.run === run), 'the run of an end is the one its start told');
      assert.strictEqual(running, false, 'its subject is released by then');
      ends.push(end as import('../runs').SubjectRunEnd);
    } else {
      assert.strictEqual(running, true, 'a start is told once its subject is held');
    }
  });
  return ends;
}

test("each run of a mission or an idea is told by its subject as it starts and once as it ends, a finished one as done and a stopped one not, with the line it stopped on, on a project connected to Discord or not, and a run of neither is not told", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const subjects: import('../runs').RunSubject[] = ['lib/mission_told/', { idea: 'ideas/told/' }];
  try {
    for (const connected of [false, true]) {
      reporting.connected = connected;
      for (const subject of subjects) {
        const start = (): StubTerminal => {
          subjectsTold.length = 0;
          assert.strictEqual(runs.startChain(context, '/project', subject, 'Review', [HEADLESS_LINE, HEADLESS_LINE], { path: 'lib/mission_told/' }), true);
          assert.deepStrictEqual(subjectsTold.map(({ told, run }) => [told, run]), [['started', { subject, action: { name: 'Review', lines: [HEADLESS_LINE, HEADLESS_LINE], values: { path: 'lib/mission_told/' } } }]]);
          return created[created.length - 1];
        };
        const finished = start();
        signalEnd(finished, { outcome: 'finished' });
        await until(() => subjectsTold.length === 2, 'the end is told at the end file, the terminal still open');
        close(finished);
        await resultsKept();
        assert.deepStrictEqual(endsTold(), [{ done: true }], 'and not again as the terminal closes');

        const stopped = start();
        signalEnd(stopped, { outcome: 'stopped', line: 2, total: 2, skill: 'derive-tasks' });
        await until(() => subjectsTold.length === 2, 'the stop is told');
        assert.deepStrictEqual(endsTold(), [{ done: false, line: 2, total: 2, skill: 'derive-tasks' }]);

        // The next run disposes of the stopped one's terminal, which tells nothing more of it.
        const closing = start();
        assert.strictEqual(stopped.disposed, 1);
        signalEnd(closing, { outcome: 'finished' });
        closeFor(closing, 'Process');
        assert.deepStrictEqual(endsTold(), [{ done: true }], 'a run that finished and closed by itself is done');
        const killed = start();
        closeFor(killed, 'User');
        assert.deepStrictEqual(endsTold(), [{ done: false }], 'a terminal closed early is not');
      }
    }
    subjectsTold.length = 0;
    runs.startChain(context, '/project', undefined, 'New idea', [INTERACTIVE_LINE], { 'idea description': 'An idea' });
    closeFor(created[created.length - 1], 'User');
    assert.deepStrictEqual(subjectsTold, []);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test('a run made of one interactive line is done once the user closed its terminal, and not when its process ended with no end file, nor is a run of further lines the user closed', async () => {
  const mission = 'lib/mission_interactive/';
  const ended = async (lines: string[], reason: keyof typeof EXIT_REASONS): Promise<import('../runs').SubjectRunEnd[]> => {
    subjectsTold.length = 0;
    await runs.startAction(context, '/project', mission, 'Discuss', lines, { path: mission });
    closeFor(created[created.length - 1], reason);
    return endsTold();
  };
  assert.deepStrictEqual(await ended([INTERACTIVE_LINE], 'User'), [{ done: true }]);
  assert.deepStrictEqual(await ended([INTERACTIVE_LINE], 'Process'), [{ done: false }]);
  assert.deepStrictEqual(await ended([HEADLESS_LINE], 'User'), [{ done: false }]);
  assert.deepStrictEqual(await ended([HEADLESS_LINE, INTERACTIVE_LINE], 'User'), [{ done: false }]);
  assert.deepStrictEqual(await ended([INTERACTIVE_LINE, CHAIN_LAST], 'User'), [{ done: false }], 'its line for Claude Desktop was never sent');
});

test('a task run is done once it finished, and not when it was paused on request or its terminal closed', async () => {
  const mission = 'lib/mission_tasks_told/';
  const start = (): StubTerminal => {
    subjectsTold.length = 0;
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission]);
    return created[created.length - 1];
  };
  const finished = start();
  signal(finished);
  await until(() => subjectsTold.length === 2, 'the end is told');
  assert.deepStrictEqual(endsTold(), [{ done: true }]);
  const paused = start();
  runs.setPause(mission, true);
  signal(paused, 'stopped');
  await until(() => subjectsTold.length === 2, 'the pause is told');
  assert.deepStrictEqual(endsTold(), [{ done: false }]);
  const killed = start();
  closeFor(killed, 'User');
  assert.deepStrictEqual(endsTold(), [{ done: false }]);
});

test('an Auto-assign run is done once it took a task, though its end file says it left others, and not when it took nothing, at its end file and at its close alike', async () => {
  const mission = 'lib/mission_assign_told/';
  const cases: [taken: boolean | 'fails' | undefined, stands: boolean, done: boolean][] = [
    [true, true, true],
    [false, true, false],
    ['fails', true, false],
    [undefined, false, false],
  ];
  for (const byClose of [false, true]) {
    for (const [taken, stands, done] of cases) {
      subjectsTold.length = 0;
      const settle = (): Promise<boolean> | undefined =>
        taken === undefined ? undefined : resultsKept().then(() => (taken === 'fails' ? Promise.reject(new Error('not kept')) : taken));
      const assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => stands, settle) as unknown as StubTerminal;
      if (byClose) {
        closeFor(assign, 'User');
      } else {
        signal(assign, 'stopped');
      }
      await until(() => subjectsTold.length === 2, 'the end is told once what the run took is known');
      assert.deepStrictEqual(endsTold(), [{ done }], `took ${String(taken)}, ${byClose ? 'closed' : 'ended'}`);
    }
  }
});

test('Derive and complete tasks is told as one run, done only at the end of its finished task run, and not where it ended in its chain or its Auto-assign step, nothing following', async () => {
  const mission = 'lib/mission_whole_told/';
  /** Runs the action up to the part named, that part ending as `outcome` says and, but for the task run, followed by nothing. */
  const run = async (last: 'chain' | 'assign' | 'tasks', outcome: 'finished' | 'stopped', closing = false): Promise<import('../runs').SubjectRunEnd[]> => {
    subjectsTold.length = 0;
    let assign: StubTerminal | undefined;
    let task: StubTerminal | undefined;
    let assigned = false;
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', [HEADLESS_LINE], { path: mission }, (chain) => {
      if (last === 'chain') {
        return;
      }
      const settle = async (): Promise<boolean> => {
        await resultsKept();
        if (last === 'tasks') {
          runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission], assign as never);
          task = created[created.length - 1];
        }
        return true;
      };
      assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => assigned, settle, chain) as unknown as StubTerminal;
    });
    const chain = created[created.length - 1];
    if (outcome === 'finished' || last !== 'chain') {
      fs.writeFileSync(finishedFileOf(chain), '');
    }
    signal(chain, last === 'chain' ? outcome : 'finished');
    if (last !== 'chain') {
      await until(() => assign !== undefined, 'Auto-assign follows the chain');
      assert.deepStrictEqual(subjectsTold.map(({ told }) => told), ['started'], 'the step is told as no run of its own');
      assigned = true;
      if (closing) {
        closeFor(assign as unknown as StubTerminal, 'Process');
      } else {
        signal(assign as unknown as StubTerminal, last === 'assign' ? outcome : 'finished');
      }
    }
    if (last === 'tasks') {
      await until(() => task !== undefined, 'the task run follows the step');
      await resultsKept();
      assert.deepStrictEqual(subjectsTold.map(({ told }) => told), ['started'], 'nor is the task run, no end told before it');
      signal(task as unknown as StubTerminal, outcome);
    }
    await until(() => subjectsTold.length === 2, 'the end is told');
    await resultsKept();
    return endsTold();
  };
  assert.deepStrictEqual(await run('tasks', 'finished'), [{ done: true }]);
  assert.deepStrictEqual(await run('tasks', 'finished', true), [{ done: true }], "the step's terminal closed by itself while its results were kept");
  assert.deepStrictEqual(await run('tasks', 'stopped'), [{ done: false }]);
  assert.deepStrictEqual(await run('assign', 'finished'), [{ done: false }], 'its tasks were not completed, though the step took one');
  assert.deepStrictEqual(await run('chain', 'finished'), [{ done: false }], 'nor where nothing could follow the chain');
  assert.deepStrictEqual(await run('chain', 'stopped'), [{ done: false }]);
});

test("a subject's next run can start from the telling of its last one's end", async () => {
  const mission = 'lib/mission_next/';
  subjectsTold.length = 0;
  const push = subjectsTold.push;
  let next = 0;
  subjectsTold.push = (...told) => {
    const length = push.apply(subjectsTold, told);
    if (told[0].told === 'ended' && next++ === 0) {
      assert.strictEqual(runs.startChain(context, '/project', mission, 'Review', [HEADLESS_LINE], { path: mission }), true);
    }
    return length;
  };
  try {
    runs.startChain(context, '/project', mission, 'Review', [HEADLESS_LINE], { path: mission });
    signal(created[created.length - 1]);
    await until(() => subjectsTold.length === 3, 'the next run starts');
    closeFor(created[created.length - 1], 'User');
  } finally {
    subjectsTold.push = push;
  }
  assert.deepStrictEqual(subjectsTold.map(({ told }) => told), ['started', 'ended', 'started', 'ended']);
  assert.notStrictEqual(subjectsTold[2].run, subjectsTold[0].run);
  assert.deepStrictEqual(subjectsTold.map(({ run }) => run.subject), [mission, mission, mission, mission]);
});
