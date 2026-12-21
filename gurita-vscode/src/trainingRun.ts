// The run that trains the principle store, `answer_decision_principles.md` directly in the project
// root, from the missions finished since its last training, which the Settings window's Answer
// decision principles part starts. The run is one interactive CLI line the extension composes from
// the training run's three values (`runAssignments.ts`, read as the run starts) in the interactive
// form `composeLine` in `lineValues.ts` gives, on Claude Code, Antigravity, or Codex, never Claude
// Desktop. Its prompt is the installed plugin's training skill alone, invoked as
// `/gurita:train-principle-store` on Claude Code and Antigravity and as `$gurita:train-principle-store`
// on Codex, with no argument: the extension holds no prompt of its own for the training, the skill
// finding the missions it reads itself. It is started the way the guideline run is
// (`guidelineRun.ts`): as a terminal's own process, created with `shellPath` `python3`, `shellArgs`
// the bundled runner's path and its `chain` command with that one line, `cwd` the project root, and
// `isTransient`, then shown, `--close-when-finished` written after `chain` while the auto-close
// setting is on (`runnerArguments` in `runs.ts`). Nothing is read for the start beyond the run's
// three values: no git command runs and nothing of the project's tree is read.
//
// The only state held is an in-memory note of the one run going, kept for the extension's session
// from the run's start until its terminal closes: while it stands no second run starts, a start that
// still reaches the extension showing a notification and revealing that run's terminal, so at most
// one training run goes at a time. It is a note of its own, apart from the guideline run's and the
// install and update runs' notes, so none refuses another. When the terminal closes the note is
// cleared and the listener is told, so the Settings window can draw its part again.

import * as vscode from 'vscode';
import type { Assignment } from './defaultAssignment';
import { CLI_HARNESSES } from './harnessCheck';
import { CliLineHarness, composeLine } from './lineValues';
import { runnerArguments } from './runs';

const PYTHON = 'python3';

/** The plugin skill the training run invokes. */
export const TRAINING_SKILL = 'train-principle-store';

/** The name of the training run's terminal. */
export const TRAINING_RUN_NAME = 'Gurita: train the principle store';

/** The notification a start shows while a training run is going. */
export const TRAINING_RUN_GOING = 'A run training the principle store is already going.';

/** The training run's terminal, or undefined when none is going. */
let going: vscode.Terminal | undefined;

/** Whether a training run is going. */
export function trainingRunGoing(): boolean {
  return going !== undefined;
}

/** Registers the listener that clears the run's note when its terminal closes and then calls `ended`. */
export function registerTrainingRuns(context: vscode.ExtensionContext, ended: () => void): void {
  context.subscriptions.push(
    vscode.window.onDidCloseTerminal((terminal) => {
      if (going === undefined || going !== terminal) {
        return;
      }
      going = undefined;
      ended();
    }),
  );
}

/**
 * Whether a training run is going, which then shows the notification and reveals that run's
 * terminal, as every start refused while it goes does.
 */
export function trainingRefusedWhileGoing(): boolean {
  if (going === undefined) {
    return false;
  }
  void vscode.window.showInformationMessage(TRAINING_RUN_GOING);
  going.show();
  return true;
}

/** The prompt of the training run on the CLI `cli`: the training skill invoked as `$gurita:` on Codex and as `/gurita:` otherwise. */
export function trainingPrompt(cli: CliLineHarness): string {
  return `${cli === 'codex' ? '$' : '/'}gurita:${TRAINING_SKILL}`;
}

/** The interactive line of the training run under `values`. */
export function trainingLine(values: Assignment): string {
  const cli = CLI_HARNESSES.find((harness) => harness.key === values.harness)?.cli as CliLineHarness | undefined;
  if (cli === undefined) {
    throw new Error(`The principle training run takes Claude Code, Antigravity, or Codex, not ${String(values.harness)}.`);
  }
  return composeLine({ harness: cli, model: values.model, effort: values.effort }, 'interactive', trainingPrompt(cli));
}

/** The runner's arguments for the training run's line `line`, the runner's path `runner` first, `--close-when-finished` added when `autoClose` holds. */
export function trainingRunArguments(runner: string, line: string, autoClose: boolean): string[] {
  return runnerArguments([runner, 'chain', '--', line], autoClose);
}

/**
 * Starts the training run at the project root `root`, the runner given `args`, unless a run is
 * going: then shows the notification, reveals that run's terminal, and starts nothing. Returns
 * whether the run started.
 */
export function startTrainingRun(root: string, args: readonly string[]): boolean {
  if (trainingRefusedWhileGoing()) {
    return false;
  }
  const terminal = vscode.window.createTerminal({
    name: TRAINING_RUN_NAME,
    shellPath: PYTHON,
    shellArgs: [...args],
    cwd: root,
    isTransient: true,
  });
  going = terminal;
  terminal.show();
  return true;
}
