// The prompt of the run that assigns a mission's remaining tasks, Auto-assign: text the extension
// owns, not a skill of the plugin, kept as `gurita-vscode/assign_prompt.md` and copied verbatim by
// `scripts/bundle.js` into the package as `bundled/assign_prompt.md` (`ASSIGN_PROMPT_FILE`), and
// filled at run time with what its run is handed (`fillAssignPrompt`): the text of the assignment
// guideline, `task_assignment_guideline.md` in the project root, the mission's remaining tasks, and
// the harnesses the person has enabled with their model and effort lists (`enabledHarnesses`). The
// filled prompt is the one prompt of the run's headless line, which the extension composes from the
// run's three values (`composeLine` in `lineValues.ts`) and hands the runner's `assign` command,
// which checks every entry of the line's print.
//
// The prompt has the run name for each remaining task a harness, a model, and an effort: the
// guideline's preferred values for the task's kind whenever the person has all three enabled and
// listed, and otherwise the nearest values that person has to what the kind demands; and print one
// entry per task in the form the runner's `assign` command reads, a line opening with
// `Task assignment:` and then one JSON object of exactly `title`, `harness`, `model`, and `effort`,
// the harness written by its key. Everything the run reads stands in the prompt: it reads no saved
// pick, no completed task, and no file, and the fill is handed none, so nothing here names or
// computes a version of the guideline.
//
// The template holds three placeholders, each replaced wherever it stands, in one pass, so a value
// holding a placeholder's text is written as it is and never filled in turn:
//
//   {{GUIDELINE}}        the guideline's text, its trailing whitespace dropped, as one fenced block
//                        whose fence is longer than any run of backticks the text holds
//   {{REMAINING_TASKS}}  the remaining tasks, as a JSON array of each one's `title` and `brief`, in
//                        the order handed
//   {{HARNESSES}}        the harnesses handed, as a JSON array of each one's key (`harness`), its
//                        name as the Settings window gives it (`name`), and its `models` and
//                        `efforts`, in the order handed
//
// A template lacking one of the three, or holding any other `{{NAME}}`, is refused with an
// `AssignPromptError`, as are a blank guideline, no remaining task, a blank title or one handed twice,
// no harness, a harness outside the three CLIs or handed twice, a harness listing no model or no
// effort, and a blank model or effort. This module imports nothing from `vscode`: the extension
// hands it the bundled file's path and the values, and composes the run's line from what it returns.

import * as fs from 'node:fs';
import { CLI_HARNESSES, CliHarnessKey } from './harnessCheck';
import type { HarnessLists, HarnessStates } from './harnessSettings';
import type { RemainingTask } from './tasks';

/** The assigning run's prompt in the package, relative to the extension's root. */
export const ASSIGN_PROMPT_FILE = 'bundled/assign_prompt.md';

/** The placeholders the template holds, each replaced wherever it stands. */
export const ASSIGN_PLACEHOLDERS = ['{{GUIDELINE}}', '{{REMAINING_TASKS}}', '{{HARNESSES}}'] as const;

/** One harness an entry can name: a CLI harness the person has enabled, with its model and effort lists. */
export interface HandedHarness {
  harness: CliHarnessKey;
  models: readonly string[];
  efforts: readonly string[];
}

/** What an assigning run is handed, for its prompt to be filled with. */
export interface AssignValues {
  /** The assignment guideline's text, as `task_assignment_guideline.md` holds it. */
  guideline: string;
  /** The mission's remaining tasks, in the task list's order. */
  tasks: readonly RemainingTask[];
  /** The harnesses the person has enabled, with their lists. */
  harnesses: readonly HandedHarness[];
}

/** A template not in form, or values a prompt cannot be filled with. */
export class AssignPromptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssignPromptError';
  }
}

const PLACEHOLDER = /\{\{[A-Z_]+\}\}/g;

/** The assigning run's prompt template, as the file at `file` holds it. */
export function readAssignPrompt(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

/**
 * The harnesses an entry can name: each CLI harness `states` holds enabled, in the order the
 * Settings window lists them, with its model and effort lists from `lists`, a harness listing no
 * model or no effort left out, since it offers nothing an entry can name. Claude Desktop, which
 * takes no model or effort, is never among them.
 */
export function enabledHarnesses(states: HarnessStates, lists: HarnessLists): HandedHarness[] {
  const handed: HandedHarness[] = [];
  for (const { key } of CLI_HARNESSES) {
    const list = lists[key];
    if (states[key] && list !== undefined && list.models.length > 0 && list.efforts.length > 0) {
      handed.push({ harness: key, models: [...list.models], efforts: [...list.efforts] });
    }
  }
  return handed;
}

/** `text` as one fenced block, its fence longer than any run of backticks it holds. */
export function fencedGuideline(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}markdown\n${text}\n${fence}`;
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}

function blank(value: unknown): boolean {
  return !isText(value) || value.trim() === '';
}

/** The remaining tasks as the prompt writes them, each its title and brief alone, refused when not in form. */
function writtenTasks(tasks: readonly RemainingTask[]): { title: string; brief: string }[] {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    throw new AssignPromptError('An assigning run is handed at least one remaining task.');
  }
  const seen = new Set<string>();
  return tasks.map((task) => {
    if (blank(task?.title)) {
      throw new AssignPromptError('A remaining task handed to an assigning run has a blank title.');
    }
    const title = task.title.trim();
    if (seen.has(title)) {
      throw new AssignPromptError(`The remaining task ${JSON.stringify(title)} is handed more than once.`);
    }
    seen.add(title);
    return { title: task.title, brief: isText(task.brief) ? task.brief : '' };
  });
}

/** The harnesses as the prompt writes them, each with its name, refused when not in form. */
function writtenHarnesses(harnesses: readonly HandedHarness[]): { harness: CliHarnessKey; name: string; models: string[]; efforts: string[] }[] {
  if (!Array.isArray(harnesses) || harnesses.length === 0) {
    throw new AssignPromptError('An assigning run is handed at least one enabled harness.');
  }
  const seen = new Set<string>();
  return harnesses.map((each) => {
    const known = CLI_HARNESSES.find((harness) => harness.key === each?.harness);
    if (known === undefined) {
      throw new AssignPromptError(`An assigning run is handed claude, antigravity, or codex, not ${JSON.stringify(each?.harness)}.`);
    }
    if (seen.has(known.key)) {
      throw new AssignPromptError(`The harness ${known.key} is handed more than once.`);
    }
    seen.add(known.key);
    const lists = { model: each.models, effort: each.efforts };
    for (const [kind, list] of Object.entries(lists)) {
      if (!Array.isArray(list) || list.length === 0) {
        throw new AssignPromptError(`The harness ${known.key} is handed with no ${kind}.`);
      }
      if (list.some(blank)) {
        throw new AssignPromptError(`The harness ${known.key} is handed a blank ${kind}.`);
      }
    }
    return { harness: known.key, name: known.name, models: [...each.models], efforts: [...each.efforts] };
  });
}

/** The assigning run's prompt: `template` with its three placeholders filled from `values`, its trailing whitespace dropped. */
export function fillAssignPrompt(template: string, values: AssignValues): string {
  for (const placeholder of ASSIGN_PLACEHOLDERS) {
    if (!template.includes(placeholder)) {
      throw new AssignPromptError(`The assigning prompt holds no ${placeholder}.`);
    }
  }
  const unknown = (template.match(PLACEHOLDER) ?? []).find((each) => !(ASSIGN_PLACEHOLDERS as readonly string[]).includes(each));
  if (unknown !== undefined) {
    throw new AssignPromptError(`The assigning prompt holds ${unknown}, which is none of ${ASSIGN_PLACEHOLDERS.join(', ')}.`);
  }
  if (blank(values.guideline)) {
    throw new AssignPromptError('An assigning run is handed the guideline\'s text, not a blank one.');
  }
  const filled: Record<string, string> = {
    '{{GUIDELINE}}': fencedGuideline(values.guideline.replace(/\s+$/, '')),
    '{{REMAINING_TASKS}}': JSON.stringify(writtenTasks(values.tasks), null, 2),
    '{{HARNESSES}}': JSON.stringify(writtenHarnesses(values.harnesses), null, 2),
  };
  return template.replace(PLACEHOLDER, (placeholder) => filled[placeholder]).replace(/\s+$/, '');
}
