import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { RunningRuns } from '../running';

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'running.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test("a mission's run is held until its terminal closes, other missions unaffected", () => {
  const runs = new RunningRuns<string>();
  assert.deepStrictEqual(runs.missions(), []);
  runs.hold('mission_beta/', 'beta terminal');
  runs.hold('lib/mission_alpha/', 'alpha terminal');
  assert.deepStrictEqual(runs.missions(), ['lib/mission_alpha/', 'mission_beta/']);
  assert.strictEqual(runs.terminal('lib/mission_alpha/'), 'alpha terminal');
  assert.strictEqual(runs.close('alpha terminal'), true);
  assert.deepStrictEqual(runs.missions(), ['mission_beta/']);
  assert.strictEqual(runs.terminal('lib/mission_alpha/'), undefined);
  assert.strictEqual(runs.terminal('mission_beta/'), 'beta terminal');
});

test('a mission-starting run belongs to no mission', () => {
  const runs = new RunningRuns<string>();
  runs.hold(undefined, 'starting terminal');
  assert.deepStrictEqual(runs.missions(), []);
  assert.strictEqual(runs.close('starting terminal'), true);
  assert.strictEqual(runs.close('starting terminal'), false);
});

test('a terminal the note never held clears nothing', () => {
  const runs = new RunningRuns<string>();
  runs.hold('mission_beta/', 'beta terminal');
  assert.strictEqual(runs.close('another terminal'), false);
  assert.deepStrictEqual(runs.missions(), ['mission_beta/']);
});

test("a mission's run is noted with the step its recipe declares beside its terminal until that terminal closes, a run declaring none noted with none", () => {
  const runs = new RunningRuns<string>();
  runs.hold('lib/mission_alpha/', 'alpha terminal', 'first-review');
  runs.hold('mission_beta/', 'beta terminal');
  runs.hold(undefined, 'starting terminal', 'derive');
  assert.strictEqual(runs.stage('lib/mission_alpha/'), 'first-review');
  assert.strictEqual(runs.stage('mission_beta/'), undefined, 'a recipe declaring no step is noted with none');
  assert.strictEqual(runs.stage('pkg/mission_gamma/'), undefined, 'a mission with no run has no step');
  assert.strictEqual(runs.close('alpha terminal'), true);
  assert.strictEqual(runs.stage('lib/mission_alpha/'), undefined, 'the step goes with the terminal');
  assert.strictEqual(runs.terminal('mission_beta/'), 'beta terminal');
});

test("a run that takes a mission's note over replaces the step with its own, or with none", () => {
  const runs = new RunningRuns<string>();
  runs.hold('lib/mission_alpha/', 'chain terminal', 'derive');
  runs.hold('lib/mission_alpha/', 'assign terminal');
  assert.strictEqual(runs.stage('lib/mission_alpha/'), undefined);
  runs.hold('lib/mission_alpha/', 'task terminal', 'execute');
  assert.strictEqual(runs.stage('lib/mission_alpha/'), 'execute');
  assert.strictEqual(runs.close('chain terminal'), false, 'a terminal whose note was taken over clears nothing');
  assert.strictEqual(runs.stage('lib/mission_alpha/'), 'execute');
  assert.strictEqual(runs.close('task terminal'), true);
  assert.deepStrictEqual(runs.missions(), []);
});

test("a mission's run released at its end signal is held no longer, its step going, while its terminal stays noted as waiting until it closes", () => {
  const runs = new RunningRuns<string>();
  runs.hold('mission_beta/', 'beta terminal', 'first-review');
  runs.hold('lib/mission_alpha/', 'alpha terminal');
  assert.strictEqual(runs.release('beta terminal'), 'mission_beta/');
  assert.deepStrictEqual(runs.missions(), ['lib/mission_alpha/']);
  assert.strictEqual(runs.terminal('mission_beta/'), undefined);
  assert.strictEqual(runs.stage('mission_beta/'), undefined);
  assert.strictEqual(runs.waiting('mission_beta/'), 'beta terminal');
  assert.deepStrictEqual(runs.waitingMissions(), ['mission_beta/']);
  assert.strictEqual(runs.release('beta terminal'), undefined, 'a terminal holding no run releases nothing');
  assert.strictEqual(runs.release('unknown terminal'), undefined);
  assert.strictEqual(runs.close('beta terminal'), true, 'the waiting terminal is noted until it closes');
  assert.deepStrictEqual(runs.waitingMissions(), []);
  assert.strictEqual(runs.close('beta terminal'), false);
  assert.strictEqual(runs.terminal('lib/mission_alpha/'), 'alpha terminal', 'other missions unaffected');
});

test('a run that took the note over leaves the run it follows nothing to release', () => {
  const runs = new RunningRuns<string>();
  runs.hold('mission_beta/', 'chain terminal');
  runs.hold('mission_beta/', 'task terminal');
  assert.strictEqual(runs.release('chain terminal'), undefined);
  assert.deepStrictEqual(runs.waitingMissions(), []);
  assert.deepStrictEqual(runs.missions(), ['mission_beta/']);
  assert.strictEqual(runs.close('chain terminal'), false);
});

test('the mission a terminal holds the run of is found by the terminal while it holds it, and none once taken over, released, or closed', () => {
  const runs = new RunningRuns<string>();
  runs.hold('mission_beta/', 'chain terminal');
  runs.hold(undefined, 'starting terminal');
  assert.strictEqual(runs.mission('chain terminal'), 'mission_beta/');
  assert.strictEqual(runs.mission('starting terminal'), undefined, 'a mission-starting run holds no mission');
  runs.hold('mission_beta/', 'task terminal');
  assert.strictEqual(runs.mission('chain terminal'), undefined, 'a run taken over holds it no longer');
  assert.strictEqual(runs.mission('task terminal'), 'mission_beta/');
  runs.release('task terminal');
  assert.strictEqual(runs.mission('task terminal'), undefined, 'nor does a released one, though its terminal waits');
  runs.hold('mission_gamma/', 'gamma terminal');
  runs.close('gamma terminal');
  assert.strictEqual(runs.mission('gamma terminal'), undefined, 'nor a closed one');
});
