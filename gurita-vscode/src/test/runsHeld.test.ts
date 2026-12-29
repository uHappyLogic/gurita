import { test } from 'node:test';
import * as assert from 'node:assert';
import { close, context, created, events, notifications, runs, StubTerminal } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here what a run holds and is noted with from its
// start to its terminal's close.

test("a mission's run is posted as held when it starts and as cleared when its terminal closes", () => {
  events.length = 0;
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  assert.deepStrictEqual(events, ['started lib/mission_alpha/']);
  assert.deepStrictEqual(runs.runningMissions(), ['lib/mission_alpha/']);

  runs.startChain(context, '/project', 'mission_beta/', 'review', ['echo review'], { path: 'mission_beta/' });
  const beta = created[created.length - 1];
  assert.deepStrictEqual(runs.runningMissions(), ['lib/mission_alpha/', 'mission_beta/']);

  close(alpha);
  assert.deepStrictEqual(events, ['started lib/mission_alpha/', 'started lib/mission_alpha/,mission_beta/', 'ended mission_beta/']);
  assert.deepStrictEqual(runs.runningMissions(), ['mission_beta/']);
  close(beta);
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test("a mission's run is noted, from its start until its terminal closes, with the step the stage listener gives for the action it is started as", () => {
  const seen: (string | undefined)[] = [];
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'Review requirements', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  seen.push(runs.runningStage('lib/mission_alpha/'));
  runs.startChain(context, '/project', 'mission_beta/', 'review', ['echo review'], { path: 'mission_beta/' });
  const beta = created[created.length - 1];
  assert.strictEqual(runs.runningStage('mission_beta/'), undefined, 'an action whose recipe declares no step is noted with none');
  runs.startChain(context, '/project', undefined, 'Review requirements', ['echo define'], { 'idea path': 'ideas/alpha/' });
  const starting = created[created.length - 1];
  assert.deepStrictEqual(seen, ['first-review']);
  close(alpha);
  assert.strictEqual(runs.runningStage('lib/mission_alpha/'), undefined, 'the step goes once the terminal closes');
  close(beta);
  close(starting);
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test("a mission's run is noted beside its terminal with the action it is started as, the variant the click ran, and the moment it started, until its terminal closes", () => {
  const before = Math.floor(Date.now() / 1000);
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'Review requirements', ['echo review'], { path: 'lib/mission_alpha/' }, undefined, 'Opus deep');
  const alpha = created[created.length - 1];
  runs.startChain(context, '/project', 'mission_beta/', 'review', ['echo review'], { path: 'mission_beta/' });
  const beta = created[created.length - 1];
  runs.startChain(context, '/project', undefined, 'New idea', ['echo open'], { 'idea description': 'An idea' });
  const starting = created[created.length - 1];
  const after = Math.floor(Date.now() / 1000);
  const notes = runs.runNotes();
  assert.deepStrictEqual(
    notes.map(({ started, ...rest }) => rest),
    [
      { mission: 'lib/mission_alpha/', recipe: 'Review requirements', variant: 'Opus deep' },
      { mission: 'mission_beta/', recipe: 'review' },
    ],
    'each mission run is noted with its action and the variant the click ran, a run of no mission with none',
  );
  for (const note of notes) {
    assert.ok(note.started >= before && note.started <= after, 'the start is the moment the run started, in whole seconds');
  }
  close(alpha);
  assert.deepStrictEqual(runs.runNotes().map((note) => note.mission), ['mission_beta/'], 'the note goes once its terminal closes');
  close(beta);
  close(starting);
  assert.deepStrictEqual(runs.runNotes(), []);
});

test("a run following another keeps that run's note, its action, variant, and start, even once the terminal it follows has closed", () => {
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'Derive and complete tasks', ['echo derive'], { path: 'lib/mission_alpha/' }, undefined, 'default');
  const chain = created[created.length - 1];
  const [noted] = runs.runNotes();
  close(chain);
  const assign = runs.startAssignRun(context, '/project', 'lib/mission_alpha/', 'Auto-assign', ['assign'], () => false, () => undefined, chain as unknown as import('vscode').Terminal);
  assert.ok(assign !== undefined);
  assert.deepStrictEqual(runs.runNotes(), [noted], "the Auto-assign step keeps the chain's note");
  assert.strictEqual(runs.startTaskRun(context, '/project', 'lib/mission_alpha/', 'Complete tasks', ['loop', 'lib/mission_alpha/'], assign), true);
  const task = created[created.length - 1];
  assert.deepStrictEqual(runs.runNotes(), [noted], "the task run keeps it too, so the action's clock runs on");
  close(assign as unknown as StubTerminal);
  close(task);
  runs.startAssignRun(context, '/project', 'lib/mission_alpha/', 'Auto-assign', ['assign'], () => false, () => undefined);
  const alone = created[created.length - 1];
  assert.deepStrictEqual(
    runs.runNotes().map(({ started, ...rest }) => rest),
    [{ mission: 'lib/mission_alpha/', recipe: 'Auto-assign' }],
    'a run following none is noted afresh, with no variant where the click ran none',
  );
  close(alone);
});

test("the Show terminal control's call brings the mission's run terminal forward, and does nothing for a mission with no run", () => {
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  const shown = alpha.shown;
  assert.strictEqual(runs.bringRunTerminal('lib/mission_alpha/'), true);
  assert.strictEqual(alpha.shown, shown + 1, 'the terminal is shown');
  assert.strictEqual(runs.bringRunTerminal('mission_beta/'), false, 'a mission with no run has no terminal to bring forward');
  close(alpha);
  assert.strictEqual(runs.bringRunTerminal('lib/mission_alpha/'), false, 'nor once its terminal closed');
});

test('a click that reaches the extension while its mission runs is refused, as the fallback', () => {
  notifications.length = 0;
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  const count = created.length;
  const shown = alpha.shown;
  events.length = 0;
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  assert.strictEqual(created.length, count);
  assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);
  assert.strictEqual(alpha.shown, shown + 1);
  assert.deepStrictEqual(events, []);
  close(alpha);
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test("a starting row's run holds no mission and is still posted", () => {
  events.length = 0;
  runs.startChain(context, '/project', undefined, 'open', ['echo open'], { 'idea description': 'Talk one through.' });
  const starting = created[created.length - 1];
  assert.deepStrictEqual(events, ['started ']);
  assert.deepStrictEqual(runs.runningMissions(), []);
  close(starting);
  assert.deepStrictEqual(events, ['started ', 'ended ']);
});

test("a closed terminal the extension never started is not the end of a run", () => {
  events.length = 0;
  close({ name: 'another', shown: 0, icon: {} });
  assert.deepStrictEqual(events, []);
});
