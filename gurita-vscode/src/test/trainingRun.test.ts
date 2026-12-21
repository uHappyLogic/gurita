import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
// The principle training run against a stub of the `vscode` module standing in for the editor: the
// terminals the run creates, recording how each was created and how often it was shown, the
// terminal-close event a test fires as the editor does when a terminal's process ends, and the
// notifications shown.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

/** A terminal the stub's editor created: its options and the number of `show` calls. */
interface StubTerminal {
  options: Record<string, unknown>;
  shows: number;
  show(): void;
}
/** Every terminal the stub's editor created, in order. */
const terminals: StubTerminal[] = [];
/** The listeners the extension registered for a terminal's close. */
const closeListeners: ((terminal: unknown) => void)[] = [];
/** Every information notification the extension showed, in order. */
const notifications: string[] = [];

const stub = {
  window: {
    createTerminal(options: Record<string, unknown>): StubTerminal {
      const terminal: StubTerminal = {
        options,
        shows: 0,
        show(): void {
          terminal.shows++;
        },
      };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal(listener: (terminal: unknown) => void) {
      closeListeners.push(listener);
      return { dispose(): void {} };
    },
    showInformationMessage(message: string) {
      notifications.push(message);
      return Promise.resolve(undefined);
    },
  },
  workspace: { getConfiguration: () => ({ get: () => undefined }) },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const trainingRun = require('../trainingRun') as typeof import('../trainingRun');
const guidelineRun = require('../guidelineRun') as typeof import('../guidelineRun');
Module._load = load;
const lineValues = require('../lineValues') as typeof import('../lineValues');

/** Closes `terminal`, as the editor does when its process ends. */
function closeTerminal(terminal: unknown): void {
  for (const listener of [...closeListeners]) {
    listener(terminal);
  }
}

/** The words `line` hands its CLI, as the shell reads it, each CLI stood in for by a function printing them. */
function cliWords(line: string): string[] {
  const standIns = ['claude', 'agy', 'codex'].map((cli) => `${cli}() { printf '%s\\0' ${cli} "$@"; }`).join('\n');
  const printed = execFileSync('/bin/sh', ['-c', `${standIns}\n${line}`], { encoding: 'utf8' });
  return printed.split('\0').slice(0, -1);
}

const ended: string[] = [];
trainingRun.registerTrainingRuns({ subscriptions: [] } as unknown as import('vscode').ExtensionContext, () => ended.push('training'));

test('the training line names the installed skill on each harness, composed from the run\'s three values, with no prompt of the extension\'s own', () => {
  assert.strictEqual(trainingRun.TRAINING_SKILL, 'train-principle-store');
  const cases = [
    {
      values: { harness: 'claude', model: 'opus', effort: 'high' },
      line: 'claude "/gurita:train-principle-store" --dangerously-skip-permissions --model opus --effort high # interactive',
      words: ['claude', '/gurita:train-principle-store', '--dangerously-skip-permissions', '--model', 'opus', '--effort', 'high'],
    },
    {
      values: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'xhigh' },
      line: 'agy -i "/gurita:train-principle-store" --dangerously-skip-permissions --model claude-opus-5-5 --effort xhigh # interactive',
      words: ['agy', '-i', '/gurita:train-principle-store', '--dangerously-skip-permissions', '--model', 'claude-opus-5-5', '--effort', 'xhigh'],
    },
    {
      values: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
      line: "codex '$gurita:train-principle-store' --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high # interactive",
      words: ['codex', '$gurita:train-principle-store', '--dangerously-bypass-approvals-and-sandbox', '-m', 'gpt-6-luna', '-c', 'model_reasoning_effort=high'],
    },
  ] as const;
  for (const { values, line, words } of cases) {
    const composed = trainingRun.trainingLine(values);
    assert.strictEqual(composed, line, `the ${values.harness} line`);
    const cli = { claude: 'claude', antigravity: 'agy', codex: 'codex' }[values.harness] as import('../lineValues').CliLineHarness;
    assert.strictEqual(composed, lineValues.composeLine({ harness: cli, model: values.model, effort: values.effort }, 'interactive', trainingRun.trainingPrompt(cli)), 'it is the line composeLine gives');
    assert.strictEqual(lineValues.readForm(composed), 'interactive', 'in the interactive form');
    assert.strictEqual(lineValues.readSkill(composed), 'train-principle-store', 'running the training skill');
    assert.deepStrictEqual(cliWords(composed), words, 'run by the shell, the line hands its CLI the skill alone as its prompt, no argument after it');
  }
  assert.strictEqual(trainingRun.trainingPrompt('claude'), '/gurita:train-principle-store');
  assert.strictEqual(trainingRun.trainingPrompt('agy'), '/gurita:train-principle-store');
  assert.strictEqual(trainingRun.trainingPrompt('codex'), '$gurita:train-principle-store');
});

test('the training line refuses Claude Desktop and an empty model or effort', () => {
  assert.throws(() => trainingRun.trainingLine({ harness: 'claude-desktop', model: 'opus', effort: 'high' } as never), /Claude Code, Antigravity, or Codex/);
  assert.throws(() => trainingRun.trainingLine({ harness: 'claude', model: '', effort: 'high' }), /empty model/);
  assert.throws(() => trainingRun.trainingLine({ harness: 'codex', model: 'gpt-6-luna', effort: '' }), /empty effort/);
});

test("the runner's arguments run the line as a chain, --close-when-finished after chain while auto-close is on", () => {
  const line = trainingRun.trainingLine({ harness: 'claude', model: 'opus', effort: 'high' });
  assert.deepStrictEqual(trainingRun.trainingRunArguments('/extension/runner.py', line, true), ['/extension/runner.py', 'chain', '--close-when-finished', '--', line]);
  assert.deepStrictEqual(trainingRun.trainingRunArguments('/extension/runner.py', line, false), ['/extension/runner.py', 'chain', '--', line]);
});

test('one training run goes at a time in a terminal of its own at the project root, a second start refused with its terminal revealed, and the close of its terminal clears the note and tells the listener', () => {
  assert.strictEqual(trainingRun.trainingRunGoing(), false, 'no run goes before a start');
  const line = trainingRun.trainingLine({ harness: 'claude', model: 'opus', effort: 'high' });
  const args = trainingRun.trainingRunArguments('/extension/runner.py', line, true);
  assert.strictEqual(trainingRun.startTrainingRun('/project', args), true, 'the first start starts the run');
  assert.strictEqual(terminals.length, 1);
  const terminal = terminals[0];
  assert.deepStrictEqual(terminal.options, {
    name: 'Gurita: train the principle store',
    shellPath: 'python3',
    shellArgs: ['/extension/runner.py', 'chain', '--close-when-finished', '--', line],
    cwd: '/project',
    isTransient: true,
  }, "the terminal's own process is the bundled runner at the project root, running the one line");
  assert.strictEqual(terminal.shows, 1, 'the terminal is shown');
  assert.strictEqual(trainingRun.trainingRunGoing(), true, "the run's note is kept");

  assert.strictEqual(trainingRun.startTrainingRun('/project', args), false, 'a second start starts nothing');
  assert.strictEqual(trainingRun.trainingRefusedWhileGoing(), true, 'a request reaching the extension meanwhile is refused');
  assert.strictEqual(terminals.length, 1, 'no second terminal is created');
  assert.deepStrictEqual(notifications, [trainingRun.TRAINING_RUN_GOING, trainingRun.TRAINING_RUN_GOING], 'each refusal is told');
  assert.strictEqual(trainingRun.TRAINING_RUN_GOING, 'A run training the principle store is already going.');
  assert.strictEqual(terminal.shows, 3, "each refusal reveals the going run's terminal");

  assert.strictEqual(guidelineRun.guidelineRunGoing(), undefined, 'the training run is no guideline run');
  assert.strictEqual(guidelineRun.guidelineRefusedWhileGoing(), false, 'and leaves a guideline start free');

  closeTerminal({ options: {}, shows: 0, show(): void {} });
  assert.strictEqual(trainingRun.trainingRunGoing(), true, "another terminal's close leaves the run going");
  assert.deepStrictEqual(ended, [], 'and tells the listener nothing');

  closeTerminal(terminal);
  assert.strictEqual(trainingRun.trainingRunGoing(), false, "the close of the run's terminal clears the note");
  assert.deepStrictEqual(ended, ['training'], 'and tells the listener once');
  closeTerminal(terminal);
  assert.deepStrictEqual(ended, ['training'], 'a later close of the same terminal tells it nothing more');

  assert.strictEqual(trainingRun.startTrainingRun('/project', args), true, 'once it closed a new run starts');
  assert.strictEqual(terminals.length, 2);
  closeTerminal(terminals[1]);
  assert.deepStrictEqual(ended, ['training', 'training']);
});
