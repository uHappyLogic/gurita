import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { close, context, created, finishedFileOf, pollsPass, reporting, runs, settings, signal, StubTerminal, until } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here the session a run's step runs in.

/** One entry of a step session file, as the runner writes it. */
function stepEntry(line: number, total: number, skill: string | null, id: string): Record<string, unknown> {
  return { line, total, skill, harness: 'claude', session_id: id, started: 1795791005 };
}

/** Writes the session file the chain or the Auto-assign run of `terminal` was handed as the runner does as its line `line` starts, whole and at once. */
function writeStep(terminal: StubTerminal, line: number, ...sessions: Record<string, unknown>[]): void {
  assert.ok(terminal.stepSessionFile !== undefined, 'the run was handed a session file');
  const beside = `${terminal.stepSessionFile}.writing`;
  fs.writeFileSync(beside, JSON.stringify({ line, sessions }));
  fs.renameSync(beside, terminal.stepSessionFile);
}

test("every chain and Auto-assign run of a mission or an idea is handed a session file of its own, on a project connected to Discord or not, its progress file only on a connected one, and a run of neither none", async () => {
  const mission = 'lib/mission_stepped/';
  try {
    for (const connected of [false, true]) {
      reporting.connected = connected;
      const count = created.length;
      const last = (): StubTerminal => created[created.length - 1];
      runs.startChain(context, '/project', mission, 'Review requirements', ['echo review'], { path: mission });
      close(last());
      runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, () => undefined);
      close(last());
      runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
      close(last());
      await runs.startAction(context, '/project', { idea: 'ideas/stepped/' }, 'Review idea', ['echo review'], { 'idea path': 'ideas/stepped/' });
      close(last());
      const started = created.slice(count);
      const files = started.map((terminal) => terminal.stepSessionFile);
      assert.ok(files.every((file) => file !== undefined), 'each is handed one');
      assert.strictEqual(new Set(files).size, 4, 'and each its own');
      assert.ok(files.every((file) => !fs.existsSync(path.dirname(file as string))), 'its directory gone once the terminal closed');
      assert.deepStrictEqual(started.map((terminal) => terminal.progressFile !== undefined), Array(4).fill(connected));
      await runs.startAction(context, '/project', undefined, 'discuss-new-mission-idea', ['echo open'], {});
      assert.strictEqual(last().stepSessionFile, undefined, 'a run of neither is handed none');
      close(last());
    }
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
  }
});

test("a mission chain's running step's session is held under the mission's path with its line, total, and skill, a retry's in place of its step's first, let go at a step reporting none, and gone with the run", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_steps/';
  const session = (): unknown => runs.runningStepSession(mission);
  try {
    assert.strictEqual(session(), undefined);
    runs.startChain(context, '/project', mission, 'Review requirements', ['echo one', 'echo two', 'echo three'], { path: mission });
    const chain = created[created.length - 1];
    await pollsPass();
    assert.strictEqual(session(), undefined, 'none is known before the runner reports one');

    const first = stepEntry(1, 3, 'derive-tasks', 'id-1');
    writeStep(chain, 1, first);
    await until(() => session() !== undefined, 'the first step reported');
    assert.deepStrictEqual(session(), { line: 1, total: 3, skill: 'derive-tasks', harness: 'claude', sessionId: 'id-1' });
    assert.strictEqual(runs.runningStepSession('lib/mission_other/'), undefined, 'of that mission alone');
    assert.strictEqual(runs.runningStepSession({ idea: mission }), undefined, 'and of no idea at the path');

    const retried = stepEntry(1, 3, 'derive-tasks', 'id-2');
    writeStep(chain, 1, retried);
    await until(() => runs.runningStepSession(mission)?.sessionId === 'id-2', "the retry's session takes its place");

    writeStep(chain, 2, retried);
    await until(() => session() === undefined, 'the session is let go once a step reporting none starts');

    writeStep(chain, 3, retried, stepEntry(3, 3, null, 'id-3'));
    await until(() => session() !== undefined, 'the third step reported');
    assert.deepStrictEqual(session(), { line: 3, total: 3, harness: 'claude', sessionId: 'id-3' }, 'a line invoking no skill naming none');

    signal(chain);
    await until(() => runs.runningMissions().length === 0, 'the run ends at its end file');
    assert.strictEqual(session(), undefined, 'nothing is held past the run');
    close(chain);
    assert.strictEqual(fs.existsSync(path.dirname(chain.stepSessionFile as string)), false);

    runs.startChain(context, '/project', mission, 'Review requirements', ['echo one'], { path: mission });
    const killed = created[created.length - 1];
    writeStep(killed, 1, stepEntry(1, 1, null, 'id-4'));
    await until(() => session() !== undefined, 'the next run reports its own');
    close(killed);
    assert.strictEqual(session(), undefined, 'a terminal closed mid-run lets it go too');
    assert.strictEqual(fs.existsSync(path.dirname(killed.stepSessionFile as string)), false);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test("an idea's run and an Auto-assign run hold their running step's session under the idea's and the mission's path", async () => {
  const idea = { idea: 'ideas/steps/' };
  await runs.startAction(context, '/project', idea, 'Review idea', ['echo review'], { 'idea path': idea.idea });
  const review = created[created.length - 1];
  writeStep(review, 1, stepEntry(1, 1, 'review-mission-idea', 'idea-1'));
  await until(() => runs.runningStepSession(idea) !== undefined, "the idea's step reported");
  assert.deepStrictEqual(runs.runningStepSession(idea), { line: 1, total: 1, skill: 'review-mission-idea', harness: 'claude', sessionId: 'idea-1' });
  assert.strictEqual(runs.runningStepSession(idea.idea), undefined, 'under the idea, not a mission');
  close(review);
  assert.strictEqual(runs.runningStepSession(idea), undefined);

  const mission = 'lib/mission_assigned/';
  const assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined) as unknown as StubTerminal;
  writeStep(assign, 1, stepEntry(1, 1, null, 'assign-1'));
  await until(() => runs.runningStepSession(mission) !== undefined, "the assigning line's session reported");
  assert.deepStrictEqual(runs.runningStepSession(mission), { line: 1, total: 1, harness: 'claude', sessionId: 'assign-1' });
  close(assign);
  assert.strictEqual(runs.runningStepSession(mission), undefined);
  assert.strictEqual(fs.existsSync(path.dirname(assign.stepSessionFile as string)), false);
});

test("a run following a chain holds its own step's session alone, and the chain's session file is taken away at the chain's end file while its terminal still waits", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_followed/';
  try {
    let assign: StubTerminal | undefined;
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, (terminal) => {
      assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined, terminal) as unknown as StubTerminal;
    });
    const chain = created[created.length - 1];
    writeStep(chain, 1, stepEntry(1, 1, 'derive-tasks', 'chain-1'));
    await until(() => runs.runningStepSession(mission)?.sessionId === 'chain-1', "the chain's step reported");
    fs.writeFileSync(finishedFileOf(chain), '');
    await until(() => assign !== undefined, 'the run following it starts');
    assert.strictEqual(runs.runningStepSession(mission), undefined, "the chain's session stands for it no longer");
    const followed = assign as StubTerminal;
    writeStep(followed, 1, stepEntry(1, 1, null, 'assign-1'));
    signal(chain);
    await until(() => !fs.existsSync(path.dirname(chain.stepSessionFile as string)), "the chain's session file is taken away");
    await until(() => runs.runningStepSession(mission)?.sessionId === 'assign-1', "the following run's step reported");
    close(chain);
    assert.strictEqual(runs.runningStepSession(mission)?.sessionId, 'assign-1', "the chain's close leaves it");
    close(followed);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});
