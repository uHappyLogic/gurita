import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { close, context, created, runs, settings, shippedLines, storage, StubTerminal, StubThemeColor, StubThemeIcon } from './runsEditor';
import { COLOURS_KEY } from '../colours';
import { ICONS_KEY } from '../icons';

// The run path over the stub of `runsEditor.ts`, here how a run's terminal is set up: its closing
// by itself, and its icon and colour.

test('the runner is told to close a finished run by itself while the auto-close setting is unset or on', () => {
  for (const value of [undefined, true]) {
    if (value === undefined) {
      delete settings[runs.AUTO_CLOSE_SETTING];
    } else {
      settings[runs.AUTO_CLOSE_SETTING] = value;
    }
    runs.startChain(context, '/project', 'mission_gamma/', 'review', ['echo review'], { path: 'mission_gamma/' });
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args, ['/extension/runner.py', 'chain', '--close-when-finished', '--', 'echo review']);
    close(chain);
  }
});

test('with the auto-close setting off the runner is started without the option, so every run waits for a keypress', () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    runs.startChain(context, '/project', undefined, 'open', ['echo open'], { 'idea description': 'Talk one through.' });
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args, ['/extension/runner.py', 'chain', '--', 'echo open']);
    close(chain);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test('the option is written directly after the runner command, the rest of the arguments unchanged', () => {
  assert.deepStrictEqual(runs.runnerArguments(['r.py', 'chain', '--', 'a'], true), ['r.py', 'chain', '--close-when-finished', '--', 'a']);
  assert.deepStrictEqual(runs.runnerArguments(['r.py', 'chain', '--', 'a'], false), ['r.py', 'chain', '--', 'a']);
});

test('the manifest contributes the auto-close setting as a boolean, shipped on', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8')) as {
    contributes: { configuration: { properties: Record<string, { type: string; default: unknown }> } };
  };
  const setting = manifest.contributes.configuration.properties[`gurita.${runs.AUTO_CLOSE_SETTING}`];
  assert.ok(setting !== undefined);
  assert.strictEqual(setting.type, 'boolean');
  assert.strictEqual(setting.default, true);
});

test("a run's terminal carries the codicon kept for the mission or the idea it runs under in the colour kept for it, a promotion run and a run of the promoted mission alike the idea's, and a run following another its mission's, and a run under no path the default icon", async () => {
  const mission = 'lib/mission_tinted/';
  const idea = 'ideas/tinted/';
  const promoted = 'lib/mission_promoted/';
  const ofMission = { iconPath: new StubThemeIcon('robot'), color: new StubThemeColor('terminal.ansiBlue') };
  const ofIdea = { iconPath: new StubThemeIcon('gift'), color: new StubThemeColor('terminal.ansiCyan') };
  const last = (): StubTerminal => created[created.length - 1];
  const promote = shippedLines('promote-mission-idea-to-delivery');
  // The stored marks of a mission, an idea, and the mission it was promoted to, as `keptMarks` hands them out.
  storage.set(COLOURS_KEY, { missions: { [mission]: 'terminal.ansiBlue', [promoted]: 'terminal.ansiCyan' }, ideas: { [idea]: 'terminal.ansiCyan' } });
  storage.set(ICONS_KEY, { missions: { [mission]: 'robot', [promoted]: 'gift' }, ideas: { [idea]: 'gift' } });
  try {
    assert.strictEqual(runs.startChain(context, '/project', mission, 'review', ['echo review'], {}), true);
    const chain = last();
    assert.deepStrictEqual(chain.icon, ofMission, "a mission's chain");
    const assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign'], () => false, () => undefined, chain as never);
    assert.ok(assign !== undefined);
    assert.notStrictEqual(last(), chain);
    assert.deepStrictEqual(last().icon, ofMission, 'the Auto-assign run following it');
    const assigned = last();
    assert.strictEqual(runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop'], assigned as never), true);
    assert.notStrictEqual(last(), assigned);
    assert.deepStrictEqual(last().icon, ofMission, 'and the task run following that');
    const tasks = last();
    [chain, assigned, tasks].forEach(close);

    for (const name of ['review-mission-idea', 'promote-mission-idea-to-delivery']) {
      assert.strictEqual(await runs.startAction(context, '/project', { idea }, name, name === 'review-mission-idea' ? shippedLines(name) : promote, { 'idea path': idea }), true);
      assert.deepStrictEqual(last().icon, ofIdea, `${name} on an idea`);
      close(last());
    }
    assert.strictEqual(runs.startChain(context, '/project', promoted, 'review', ['echo review'], {}), true);
    assert.deepStrictEqual(last().icon, ofIdea, "a run of the promoted mission carries its idea's icon and colour");
    close(last());

    assert.strictEqual(runs.startChain(context, '/project', undefined, 'discuss-new-mission-idea', ['echo idea'], {}), true);
    assert.deepStrictEqual(last().icon, {}, 'a run under no path is given neither option');
    close(last());

    storage.clear();
    assert.strictEqual(runs.startChain(context, '/project', mission, 'review', ['echo review'], {}), true);
    assert.deepStrictEqual(last().icon, { iconPath: new StubThemeIcon('rocket') }, 'with no icon and no colour kept a mission carries the uncoloured rocket');
    close(last());
    assert.strictEqual(runs.startChain(context, '/project', { idea }, 'review-mission-idea', ['echo review'], {}), true);
    assert.deepStrictEqual(last().icon, { iconPath: new StubThemeIcon('lightbulb') }, 'and an idea the uncoloured light bulb');
    close(last());
  } finally {
    storage.clear();
  }
});
