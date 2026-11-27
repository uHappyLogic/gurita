// The run that writes or updates the assignment guideline, `task_assignment_guideline.md` directly
// in the project root, which the Settings window's Task assignment guideline part starts. The run
// is one interactive CLI line the extension composes from the guideline run's three values
// (`runAssignments.ts`, read as the run starts) and the filled guideline prompt
// (`guidelinePrompt.ts`), in the interactive form `composeLine` in `lineValues.ts` gives, on Claude
// Code, Antigravity, or Codex, never Claude Desktop. It is started the way the Settings window
// starts its install and update runs (`pluginRuns.ts`): as a terminal's own process, created with
// `shellPath` `python3`, `shellArgs` the bundled runner's path and its `chain` command with that one
// line, `cwd` the project root, and `isTransient`, then shown. The runner runs the line in its
// session shell as a chain's interactive line, so the session is the person's to answer in the
// terminal, and `--close-when-finished` is written after `chain` while the auto-close setting is on,
// as for every chain the extension starts (`runnerArguments` in `runs.ts`).
//
// Which write the run makes is judged as it starts: while no `task_assignment_guideline.md` stands
// in the project root it is a first write, and once the file stands an update. Nothing else is read
// for the start: the run is handed no saved pick, so the pick store is not read, and the session
// itself finds when the file last changed and which completed tasks came since, so no git command
// runs as it starts.
//
// The only state held is an in-memory note of the one run going, kept for the extension's session
// from the run's start until its terminal closes: while it stands no second run starts, a start that
// still reaches the extension showing a notification and revealing that run's terminal, so at most
// one guideline run goes at a time. It is a note of its own, apart from the install and update runs'
// note, so neither refuses the other. When the terminal closes the note is cleared and the listener
// is told, and the Settings window posts the part again.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { Assignment } from './defaultAssignment';
import { GUIDELINE_FILE, GuidelineWrite } from './guidelinePrompt';
import { CLI_HARNESSES } from './harnessCheck';
import { CliLineHarness, composeLine } from './lineValues';
import { runnerArguments } from './runs';

const PYTHON = 'python3';

/** One guideline run: the write it makes, a first write or an update of the guideline standing. */
export interface GuidelineRun {
  write: GuidelineWrite;
}

/** The notification a start shows while a guideline run is going. */
export const GUIDELINE_RUN_GOING = 'A run writing or updating the task assignment guideline is already going.';

/** The run going and its terminal, or undefined when none is. */
let going: { run: GuidelineRun; terminal: vscode.Terminal } | undefined;

/** The guideline run going, or undefined when none is. */
export function guidelineRunGoing(): GuidelineRun | undefined {
  return going === undefined ? undefined : { ...going.run };
}

/** Registers the listener that clears the run's note when its terminal closes and then calls `ended`. */
export function registerGuidelineRuns(context: vscode.ExtensionContext, ended: () => void): void {
  context.subscriptions.push(
    vscode.window.onDidCloseTerminal((terminal) => {
      if (going === undefined || going.terminal !== terminal) {
        return;
      }
      going = undefined;
      ended();
    }),
  );
}

/**
 * Whether a guideline run is going, which then shows the notification and reveals that run's
 * terminal, as every start refused while it goes does.
 */
export function guidelineRefusedWhileGoing(): boolean {
  if (going === undefined) {
    return false;
  }
  void vscode.window.showInformationMessage(GUIDELINE_RUN_GOING);
  going.terminal.show();
  return true;
}

/** Whether `task_assignment_guideline.md` stands as a file directly in the project root `root`. */
export function guidelineStands(root: string): boolean {
  try {
    return fs.statSync(path.join(root, GUIDELINE_FILE)).isFile();
  } catch {
    return false;
  }
}

/** The write a run started now at the project root `root` makes: an update once the guideline stands, otherwise the first write. */
export function guidelineWrite(root: string): GuidelineWrite {
  return guidelineStands(root) ? 'update' : 'first write';
}

/** The interactive line of the guideline run under `values`, around the filled prompt `prompt`. */
export function guidelineLine(values: Assignment, prompt: string): string {
  const cli = CLI_HARNESSES.find((harness) => harness.key === values.harness)?.cli;
  if (cli === undefined) {
    throw new Error(`The guideline run takes Claude Code, Antigravity, or Codex, not ${String(values.harness)}.`);
  }
  return composeLine({ harness: cli as CliLineHarness, model: values.model, effort: values.effort }, 'interactive', prompt);
}

/** The runner's arguments for the guideline run's line `line`, the runner's path `runner` first, `--close-when-finished` added when `autoClose` holds. */
export function guidelineRunArguments(runner: string, line: string, autoClose: boolean): string[] {
  return runnerArguments([runner, 'chain', '--', line], autoClose);
}

/** The name of the terminal of a run making `write`. */
export function guidelineRunName(write: GuidelineWrite): string {
  return write === 'update' ? 'Gurita: update the task assignment guideline' : 'Gurita: write the task assignment guideline';
}

/**
 * Starts the guideline run making `write` at the project root `root`, the runner given `args`,
 * unless a run is going: then shows the notification, reveals that run's terminal, and starts
 * nothing. Returns whether the run started.
 */
export function startGuidelineRun(root: string, write: GuidelineWrite, args: readonly string[]): boolean {
  if (guidelineRefusedWhileGoing()) {
    return false;
  }
  const terminal = vscode.window.createTerminal({
    name: guidelineRunName(write),
    shellPath: PYTHON,
    shellArgs: [...args],
    cwd: root,
    isTransient: true,
  });
  going = { run: { write }, terminal };
  terminal.show();
  return true;
}
