// Auto-assign, the button in a mission page's row of mission-wide actions that assigns the mission's
// remaining tasks by a model run, and what the extension keeps of that run's checked result. A click
// composes the run's one headless line from the Auto-assign run's three values (`runAssignments.ts`)
// and the filled assigning prompt (`assignPrompt.ts`), in the headless form `composeLine` in
// `lineValues.ts` gives (`autoAssignLine`), and starts the bundled runner's `assign` command as a
// terminal's own process at the project root, handing it that line, the remaining tasks' titles, the
// enabled harnesses with their model and effort lists, and the result file the extension names
// (`autoAssignArguments`):
//
//   runner.py assign [--close-when-finished] --line LINE --title TITLE... --harness HARNESS...
//     --model HARNESS MODEL... --effort HARNESS EFFORT... --result-file FILE
//
// FILE stands in a directory of its own made afresh under the system's temporary directory
// (`resultSignal`), outside the project, so nothing is written into the project's tree. The runner
// checks every entry of the line's print and writes FILE whole at once, renamed over it, once the
// line has ended; the extension looks for it while the run goes and reads it as soon as it stands, or
// at the latest when the run's terminal closes, as a chain's `--finished-file` is read. The file
// holds one JSON object of four fields, `taken`, each task taken with the harness, model, and effort
// its entry named, `left`, each task left as it was with its reason, `refused`, each entry naming no
// remaining task, and `line_failure`, why the line failed or null.
//
// The read (`readAutoAssignResult`) checks the whole file against what the run was handed, as the
// runner wrote it: every handed title stands in exactly one of `taken` and `left`, every taken entry
// names a handed harness and a model and an effort in that harness's handed lists, and a failed line
// took nothing. A file not in that form is taken as a whole as nothing taken, every task left with
// the cause, and so is a run whose terminal closed with no file standing (`noResultOutcome`). Each
// taken entry is kept as its task's auto-assign result (`autoAssignResults`), hashed against the
// brief the run was handed, so a brief changed while the run went makes the result one that no
// longer applies; a left task is not touched, keeping its pick, its earlier kept result, or the
// default. In the chain of `Prepare and Execute tasks` the same run is a step between the chain's
// lines and the task run, skipped while no `task_assignment_guideline.md` stands
// (`skippedOutcome`, `AUTO_ASSIGN_SKIPPED`), every task then keeping what it had, and the chain goes
// on to the task run only when the step took a task (`tookSomething`). This module imports nothing
// from `vscode`: the extension hands it the values and the file's text, and stores and posts what it
// returns.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { HandedHarness } from './assignPrompt';
import { KeptResult, makeKeptResult } from './assignmentStores';
import type { Assignment } from './defaultAssignment';
import { CLI_HARNESSES, CliHarnessKey } from './harnessCheck';
import { GUIDELINE_FILE } from './guidelinePrompt';
import { CliLineHarness, composeLine } from './lineValues';

/** The name of the action, which its run's terminal is named after. */
export const AUTO_ASSIGN_ACTION = 'Auto-assign';

/** The name of the result file in the directory the extension makes for one run. */
export const RESULT_FILE_NAME = 'result.json';

/** The headless line of the assigning run under `values`, around the filled prompt `prompt`. */
export function autoAssignLine(values: Assignment, prompt: string): string {
  const cli = CLI_HARNESSES.find((harness) => harness.key === values.harness)?.cli;
  if (cli === undefined) {
    throw new Error(`Auto-assign runs on Claude Code, Antigravity, or Codex, not ${String(values.harness)}.`);
  }
  return composeLine({ harness: cli as CliLineHarness, model: values.model, effort: values.effort }, 'headless', prompt);
}

/**
 * The runner's `assign` command with its arguments: `--line` with the composed line, one `--title`
 * per remaining task in the order handed, one `--harness` per enabled harness, then one `--model
 * HARNESS MODEL` per model and one `--effort HARNESS EFFORT` per effort of each harness's lists, and
 * `--result-file` naming the file the extension reads, every value one argument of its own.
 */
export function autoAssignArguments(line: string, titles: readonly string[], harnesses: readonly HandedHarness[], resultFile: string): string[] {
  return [
    'assign',
    '--line',
    line,
    ...titles.flatMap((title) => ['--title', title]),
    ...harnesses.flatMap((each) => ['--harness', each.harness]),
    ...harnesses.flatMap((each) => each.models.flatMap((model) => ['--model', each.harness, model])),
    ...harnesses.flatMap((each) => each.efforts.flatMap((effort) => ['--effort', each.harness, effort])),
    '--result-file',
    resultFile,
  ];
}

/**
 * The result file one assigning run writes: `file` stands in a directory of its own made afresh
 * under the system's temporary directory, `stands` tells whether it stands now, `read` gives its
 * text, and `remove` takes the directory away.
 */
export interface ResultSignal {
  file: string;
  stands(): boolean;
  read(): string;
  remove(): void;
}

/** A new result signal, its directory made under the system's temporary directory and its file not yet written. */
export function resultSignal(): ResultSignal {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-assign-'));
  const file = path.join(directory, RESULT_FILE_NAME);
  return {
    file,
    stands: () => fs.existsSync(file),
    read: () => fs.readFileSync(file, 'utf8'),
    remove: () => fs.rmSync(directory, { recursive: true, force: true }),
  };
}

/** One task the run took, with the harness, the model, and the effort its entry named. */
export interface TakenTask extends Assignment {
  title: string;
}

/** One task the run left as it was, with the reason. */
export interface LeftTask {
  title: string;
  reason: string;
}

/**
 * What one assigning run gave: the tasks taken and the tasks left, both in the handed titles' order,
 * every handed title standing in exactly one of them; the number of remaining tasks it was handed;
 * and, when it took nothing because its line failed, its result file was not in form, or it wrote
 * none, why. A chain's Auto-assign step skipped for want of a guideline gives instead the notice
 * saying so (`skipped`), with no task taken or left and the number of remaining tasks it passed over.
 */
export interface AutoAssignOutcome {
  taken: TakenTask[];
  left: LeftTask[];
  total: number;
  failure?: string;
  skipped?: string;
}

/**
 * The notice a chain's Auto-assign step skipped because no guideline stands gives, in the task run's
 * end and on the mission page.
 */
export const AUTO_ASSIGN_SKIPPED = `The Auto-assign step was skipped because no ${GUIDELINE_FILE} stands in the project root.`;

/** The outcome of a chain's Auto-assign step skipped for want of a guideline, over the remaining tasks `titles`. */
export function skippedOutcome(titles: readonly string[]): AutoAssignOutcome {
  return { taken: [], left: [], total: titles.length, skipped: AUTO_ASSIGN_SKIPPED };
}

/**
 * Whether a chain's Auto-assign step that gave `outcome` lets the chain go on to the task run: it
 * took at least one task. A step that took nothing, its line failing, its print holding no readable
 * entry, its result file not in form, or its run writing none, stops the chain before the task run.
 */
export function tookSomething(outcome: AutoAssignOutcome): boolean {
  return outcome.taken.length > 0;
}

/** The outcome of a run that took nothing for `cause`, every handed title left with it. */
export function noResultOutcome(titles: readonly string[], cause: string): AutoAssignOutcome {
  return { taken: [], left: titles.map((title) => ({ title, reason: cause })), total: titles.length, failure: cause };
}

/** The cause a run whose terminal closed with no result file standing took nothing for. */
export const NO_RESULT_FILE = 'its run ended without writing its result file';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** Why the result document `document` is not one the runner writes for the handed values, or the outcome it gives. */
function checkedOutcome(document: unknown, titles: readonly string[], harnesses: readonly HandedHarness[]): AutoAssignOutcome | string {
  if (!isRecord(document)) {
    return 'it holds no JSON object';
  }
  const { taken, left, refused } = document;
  const lineFailure = document.line_failure;
  if (!Array.isArray(taken) || !Array.isArray(left) || !Array.isArray(refused)) {
    return 'its taken, left, or refused is not a list';
  }
  if (lineFailure !== null && !isText(lineFailure)) {
    return 'its line_failure is neither null nor a reason';
  }
  const handed = new Set(titles);
  const named = new Map<string, TakenTask | LeftTask>();
  const name = (title: unknown): string | undefined => {
    if (typeof title !== 'string' || !handed.has(title)) {
      return `it names ${JSON.stringify(title)}, not one of the remaining tasks it was handed`;
    }
    return named.has(title) ? `it names "${title}" more than once` : undefined;
  };
  for (const entry of taken) {
    if (!isRecord(entry) || Object.keys(entry).sort().join(',') !== 'effort,harness,model,title') {
      return 'a taken entry does not hold exactly title, harness, model, and effort';
    }
    const wrong = name(entry.title);
    if (wrong !== undefined) {
      return wrong;
    }
    const lists = harnesses.find((each) => each.harness === entry.harness);
    if (lists === undefined || typeof entry.model !== 'string' || typeof entry.effort !== 'string' || !lists.models.includes(entry.model) || !lists.efforts.includes(entry.effort)) {
      return `its entry for "${String(entry.title)}" names values the run was not handed`;
    }
    named.set(entry.title as string, { title: entry.title as string, harness: lists.harness as CliHarnessKey, model: entry.model, effort: entry.effort });
  }
  for (const entry of left) {
    if (!isRecord(entry) || !isText(entry.reason)) {
      return 'a left entry does not hold a title and its reason';
    }
    const wrong = name(entry.title);
    if (wrong !== undefined) {
      return wrong;
    }
    named.set(entry.title as string, { title: entry.title as string, reason: entry.reason });
  }
  const missing = titles.find((title) => !named.has(title));
  if (missing !== undefined) {
    return `it names nothing for "${missing}"`;
  }
  if (lineFailure !== null && taken.length > 0) {
    return 'its line failed, yet it takes a task';
  }
  const outcome: AutoAssignOutcome = { taken: [], left: [], total: titles.length };
  for (const title of titles) {
    const each = named.get(title) as TakenTask | LeftTask;
    if ('reason' in each) {
      outcome.left.push(each);
    } else {
      outcome.taken.push(each);
    }
  }
  return lineFailure === null ? outcome : { ...outcome, failure: lineFailure as string };
}

/**
 * The outcome the result file's text `text` gives for a run handed the remaining tasks `titles` and
 * the enabled harnesses `harnesses`: what it took and left, in the handed titles' order, and why
 * its line failed when it did. A file that is not JSON, or not in the form the runner writes for
 * those values, takes nothing, every task left with the cause.
 */
export function readAutoAssignResult(text: string, titles: readonly string[], harnesses: readonly HandedHarness[]): AutoAssignOutcome {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    return noResultOutcome(titles, `its result file could not be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  const checked = checkedOutcome(document, titles, harnesses);
  return typeof checked === 'string' ? noResultOutcome(titles, `its result file is not in form: ${checked}`) : checked;
}

/**
 * The kept auto-assign result of every task `outcome` took, by its title, in order: the harness,
 * the model, and the effort its entry named, with the hash of the brief `briefs` holds for it, the
 * brief the run was handed. A left task gets none.
 */
export function autoAssignResults(outcome: AutoAssignOutcome, briefs: ReadonlyMap<string, string>): { title: string; result: KeptResult }[] {
  return outcome.taken.map((task) => ({
    title: task.title,
    result: makeKeptResult({ harness: task.harness, model: task.model, effort: task.effort }, briefs.get(task.title) ?? ''),
  }));
}
