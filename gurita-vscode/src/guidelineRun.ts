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
// Which write the run makes and which saved picks it is handed are judged as it starts. While no
// `task_assignment_guideline.md` stands in the project root it is a first write, handed every saved
// pick. Once the file stands it is an update, handed only the picks whose `pickedAt` is later than
// the committer date of the last commit touching that file, as `git log -1 --format=%cI --
// task_assignment_guideline.md` run at the project root prints it, the two compared as moments
// whatever offset each is written at; a pick made at or before that moment is not handed, and while
// no commit has touched the file every saved pick is, as the prompt's update then reads every
// completed task. A removed pick is no longer in the store, so it is handed in neither case.
//
// The only state held is an in-memory note of the one run going, kept for the extension's session
// from the run's start until its terminal closes: while it stands no second run starts, a start that
// still reaches the extension showing a notification and revealing that run's terminal, so at most
// one guideline run goes at a time. It is a note of its own, apart from the install and update runs'
// note, so neither refuses the other. When the terminal closes the note is cleared and the listener
// is told, and the Settings window posts the part again.

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { SavedPick, SavedPicks } from './assignmentStores';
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

/**
 * The committer date of the last commit touching `task_assignment_guideline.md` in the project at
 * `root`, as `git log -1 --format=%cI -- task_assignment_guideline.md` run there prints it, or
 * undefined while no commit has touched it; or the cause git could not be read.
 */
export function readGuidelineChanged(root: string, git = 'git'): Promise<{ committedAt: string | undefined } | { cause: string }> {
  return new Promise((resolve) => {
    execFile(git, ['log', '-1', '--format=%cI', '--', GUIDELINE_FILE], { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        const printed = (stderr ?? '').trim();
        resolve({ cause: printed !== '' ? printed : error.message });
        return;
      }
      const date = stdout.trim();
      if (date !== '' && Number.isNaN(Date.parse(date))) {
        resolve({ cause: `git printed a committer date not in its form: ${date}` });
        return;
      }
      resolve({ committedAt: date === '' ? undefined : date });
    });
  });
}

/**
 * The saved picks a run is handed out of `picks`: every one on a first write, and on an update only
 * those whose `pickedAt` is later than `changedAt`, the committer date of the last commit touching
 * the guideline, every one while no commit has touched it (`changedAt` undefined).
 */
export function guidelinePicks(picks: SavedPicks, write: GuidelineWrite, changedAt: string | undefined): SavedPicks {
  if (write === 'first write' || changedAt === undefined) {
    return picks;
  }
  const since = Date.parse(changedAt);
  const handed: SavedPicks = {};
  for (const [mission, entries] of Object.entries(picks)) {
    const kept: Record<string, SavedPick> = {};
    for (const [title, pick] of Object.entries(entries)) {
      if (Date.parse(pick.pickedAt) > since) {
        Object.defineProperty(kept, title, { value: pick, enumerable: true, writable: true, configurable: true });
      }
    }
    if (Object.keys(kept).length > 0) {
      Object.defineProperty(handed, mission, { value: kept, enumerable: true, writable: true, configurable: true });
    }
  }
  return handed;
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
