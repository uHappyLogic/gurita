import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, ASKED, begin, BETA, byHand, calm, cause, context, DERIVE, endRun, errors, EXECUTE, FINISH, hooks, IDEAS, lay, notices, pane, PREPARE, REVIEW, REVIEW_IDEA, root, row, runs, setPaused, states, taskList, terminals, until, withGate } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: task work kept back while a run
// going enters tasks into an overlapping mission.

const DEFINED = (mission: string): string => `${mission}\tdefined\tA title\n`;

const STARTED = (mission: string): string => `${mission}\tstarted\tA title\n`;

const entering = (mission: string): string => `Tasks are being entered into ${mission}, whose scope overlaps`;

/** A line entering tasks, as each skill that does is run. */
const enterLine = (skill: string): string => `claude -p "/gurita:${skill} --mission <path>" --model "opus" --effort high;`;

test('of two derivations of overlapping missions whose turns come at once the upper one starts, and the lower one waits, the gate holding it on once the tasks are committed', async () => {
  await withGate(async (gate, overlaps) => {
    for (const [upper, lower] of [[ALPHA, BETA], [BETA, ALPHA]]) {
      overlaps(lower, DEFINED(upper));
      overlaps(upper, DEFINED(lower));
      gate(undefined, lower);
      await begin(row(upper, act('u1', ...DERIVE), act('u2', ...REVIEW)), row(lower, act('l1', ...PREPARE), act('l2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, { waitsFor: 'l1' })), row(IDEAS[1], act('i2', ...REVIEW_IDEA)));
      await until(() => cause('l1') === entering(upper), 'the lower one names the upper mission');
      await until(() => states().i2 === 'running', 'a row that does not depend on it goes on');
      pane.refreshMissions(context);
      await calm();
      assert.deepStrictEqual(states(), { u1: 'running', u2: 'waiting', l1: 'waiting', l2: 'waiting', i1: 'waiting', i2: 'running' }, 'it holds its place while the run goes');
      assert.deepStrictEqual([terminals.length, errors, notices], [2, [], []]);

      overlaps(lower, STARTED(upper));
      gate(`${upper}\n`, lower);
      pane.refreshMissions(context);
      await until(() => cause('l1') === `Its scope is held by ${upper}`, 'the gate holds it on after the commit, the run still going');
      endRun(upper);
      await until(() => states().u2 === 'running', 'the upper row goes on');
      await calm();
      assert.strictEqual(states().l1, 'waiting');
      gate(undefined, lower);
      pane.refreshMissions(context);
      await until(() => states().l1 === 'running', 'it starts once the upper mission is finished');
    }
  });
});

test('a run started by hand that enters tasks keeps every kind of task work of an overlapping mission waiting, which starts once it ends without tasks', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  await withGate(async (_, overlaps) => {
    overlaps(ALPHA, DEFINED(BETA));
    for (const [[recipe, variant], skill, end] of [
      [DERIVE, 'derive-tasks', { outcome: 'finished' }],
      [PREPARE, 'submit-task', { outcome: 'stopped', line: 1, total: 1, skill: 'submit-task' }],
      [EXECUTE, 'discuss-new-task', undefined],
    ] as const) {
      await begin();
      byHand(BETA, ['echo one', enterLine(skill)]);
      lay(row(ALPHA, act('a1', recipe, variant)));
      setPaused(false);
      await until(() => cause('a1') === entering(BETA), `${recipe} waits for the run of ${skill}`);
      assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 1]);
      if (end === undefined) {
        hooks.closeTerminal?.(terminals[0]);
      } else {
        endRun(BETA, end);
      }
      await until(() => states().a1 === 'running', `${recipe} started after the end`);
    }
  });
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('task work is kept back by no run that enters no tasks, on no overlapping mission, or on a mission that holds its scope already, and no other action is kept back', async () => {
  await withGate(async (_, overlaps) => {
    for (const [print, line, action] of [
      [DEFINED(BETA), enterLine('review-mission-requirements'), DERIVE],
      [DEFINED(BETA), enterLine('complete-task'), DERIVE],
      ['', enterLine('derive-tasks'), DERIVE],
      [DEFINED('mission_other/'), enterLine('derive-tasks'), DERIVE],
      [STARTED(BETA), enterLine('derive-tasks'), DERIVE],
      [DEFINED(BETA), enterLine('derive-tasks'), REVIEW],
      [DEFINED(BETA), enterLine('derive-tasks'), FINISH],
    ] as const) {
      overlaps(ALPHA, print);
      await begin();
      byHand(BETA, [line]);
      lay(row(ALPHA, act('a1', action[0], action[1])));
      setPaused(false);
      await until(() => states().a1 === 'running', `${action[0]} started beside ${line} with ${JSON.stringify(print)}`);
    }
  });
});

test('a run started by hand is not kept back by tasks being entered beside it', async () => {
  await withGate(async (_, overlaps) => {
    overlaps(BETA, DEFINED(ALPHA));
    await begin(row(ALPHA, act('a1', ...DERIVE)));
    await until(() => states().a1 === 'running', 'the queued derivation started');
    assert.strictEqual(byHand(BETA, [enterLine('derive-tasks')]), true);
    assert.deepStrictEqual(runs.runningMissions(), [ALPHA, BETA]);
  });
});

test('task work waits too for a run entering tasks that was started by hand while the gate was read', async () => {
  await withGate(async (gate, overlaps) => {
    overlaps(ALPHA, DEFINED(BETA));
    gate('ask');
    await begin(row(ALPHA, act('a1', ...DERIVE)));
    await until(() => fs.existsSync(ASKED), 'the gate is being read');
    byHand(BETA, [enterLine('derive-tasks')]);
    gate(undefined);
    fs.rmSync(ASKED);
    await until(() => cause('a1') === entering(BETA), 'the run is found');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 1]);
  });
});

test('task work stays waiting with the cause where the overlapping missions cannot be read while a run enters tasks', async () => {
  await withGate(async (_, overlaps) => {
    overlaps(ALPHA, 'Error: not a git work tree');
    await begin();
    byHand(BETA, [enterLine('derive-tasks')]);
    lay(row(ALPHA, act('a1', ...DERIVE)));
    setPaused(false);
    await until(() => cause('a1') === 'Whether tasks are being entered in an overlapping scope could not be checked: Error: not a git work tree', 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 1]);
    endRun(BETA);
    await until(() => states().a1 === 'running', 'it starts once the run ended');
  });
});
