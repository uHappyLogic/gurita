// A pick made by hand on one row of a mission window's Remaining tasks list: what the row's pick
// control offers, the assignment a pick there sets, and what the saved pick records beside it, so
// the person is asked nothing beyond the pick itself.
//
// The control offers the harnesses that are enabled, Claude Code, Antigravity, and Codex in that
// order and never Claude Desktop, each with its model list and its effort list (`pickOffer`), and
// stands on the values the row's assignment applies now, or, on a task with nothing left to fall
// to, on the default standing (`standingValues`). A pick changes one of the three
// (`pickedAssignment`). A harness is taken only when it is enabled and not the one standing: the
// pick then takes that harness's first listed model and keeps the effort standing where its effort
// list offers it, otherwise taking the first listed, as a pick of the default's harness does
// (`pickedDefault` in `defaultAssignment.ts`). A model or an effort is taken only from the lists of
// the harness standing, only while it is enabled, and only when it is not the value standing; the
// other of the two is kept where that harness's list holds it, otherwise its first listed is taken.
// So a pick always names values the lists hold, and any combination they hold can be reached.
// Nothing checks a model against an effort.
//
// The pick records the assignment that stood on the task's row when it was made, with the source
// that gave it, `auto-assign` or `default` (`replacedBy`): the kept auto-assign result or the
// default the row applied. A row applying a pick records what that pick had recorded, so a second
// pick on a task replaces the first and keeps the assignment the first replaced. A row with nothing
// left to fall to records the default standing, the one it was passed over for. A task carries a
// pick (`carriesPick`) while a pick is saved for it on its mission that no `Task-completion:` commit
// for its title follows, whether it applies or is passed over for a harness disabled or a value
// gone from a list. This module imports nothing from `vscode` and reads no file: the extension
// hands it the row's assignment, the default, the harnesses' states and lists, and the stores.

import type { ReplacedAssignment, SavedPick, SavedPicks } from './assignmentStores';
import { savedPick } from './assignmentStores';
import type { Assignment } from './defaultAssignment';
import { CLI_HARNESSES, CliHarnessKey, isCliHarnessKey } from './harnessCheck';
import type { HarnessLists, HarnessStates } from './harnessSettings';
import { TaskAssignment, TaskCompletion, pickFollowed } from './taskAssignments';

/** Which of a task's three values a pick on its row changes. */
export type PickKind = 'harness' | 'model' | 'effort';

/** Whether `value` names one of a task's three values. */
export function isPickKind(value: unknown): value is PickKind {
  return value === 'harness' || value === 'model' || value === 'effort';
}

/** One harness a row's pick control offers: an enabled CLI with its model list and its effort list. */
export interface PickOffer {
  harness: CliHarnessKey;
  models: string[];
  efforts: string[];
}

/** A pick no assignment can be made of: a harness listing no model or no effort to stand on. */
export class TaskPickError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskPickError';
  }
}

/** The name the Settings window gives the CLI harness `key`. */
function harnessName(key: CliHarnessKey): string {
  return CLI_HARNESSES.find((harness) => harness.key === key)?.name ?? key;
}

/** What a row's pick control offers: every enabled CLI harness, in the window's order, with its lists as `lists` holds them. */
export function pickOffer(states: HarnessStates, lists: HarnessLists): PickOffer[] {
  return CLI_HARNESSES.filter((harness) => states[harness.key] === true).map((harness) => ({
    harness: harness.key,
    models: [...lists[harness.key].models],
    efforts: [...lists[harness.key].efforts],
  }));
}

/** The values a row's pick control stands on: the assignment `row` applies, or `defaultAssignment` when it is unassigned. */
export function standingValues(row: TaskAssignment, defaultAssignment: Assignment): Assignment {
  const values = row.state === 'assigned' ? row.assignment : defaultAssignment;
  return { harness: values.harness, model: values.model, effort: values.effort };
}

/**
 * `wanted` when `listed` holds it, otherwise the first `listed` holds; a list holding nothing is
 * refused, naming `subject`, what the pick is made for.
 */
function keptOrFirst(listed: readonly string[], wanted: string, harness: CliHarnessKey, kind: 'model' | 'effort', subject: string): string {
  if (listed.includes(wanted)) {
    return wanted;
  }
  if (listed.length === 0) {
    throw new TaskPickError(`The ${harnessName(harness)} ${kind} list offers no ${kind} for ${subject}.`);
  }
  return listed[0];
}

/**
 * The assignment a pick of `value` for its `kind` sets on a row standing on `standing`, given each
 * harness's enabled state `states` and each CLI harness's lists `lists`, or undefined when the pick
 * is not one the row offers or changes nothing. A harness is taken only when it is a CLI, enabled,
 * and not the one standing, with its first listed model and the effort standing where its effort
 * list offers it, otherwise its first listed. A model or an effort is taken only from the list of
 * the harness standing, only while that harness is enabled, and only when it is not the value
 * standing, the other of the two kept where that list holds it, otherwise its first listed. A
 * harness listing no model or no effort to stand on is refused with a `TaskPickError` naming
 * `subject`, what the pick is made for: a task's pick unless the caller names another, as the
 * Settings window does for the values of a run the extension owns (`runAssignments.ts`).
 */
export function pickedAssignment(
  standing: Assignment,
  kind: PickKind,
  value: string,
  states: HarnessStates,
  lists: HarnessLists,
  subject = "a task's pick",
): Assignment | undefined {
  if (kind === 'harness') {
    if (!isCliHarnessKey(value) || states[value] !== true || value === standing.harness) {
      return undefined;
    }
    const offer = lists[value];
    if (offer.models.length === 0) {
      throw new TaskPickError(`The ${harnessName(value)} model list offers no model for ${subject}.`);
    }
    return { harness: value, model: offer.models[0], effort: keptOrFirst(offer.efforts, standing.effort, value, 'effort', subject) };
  }
  if (states[standing.harness] !== true) {
    return undefined;
  }
  const offer = lists[standing.harness];
  if (kind === 'model') {
    if (!offer.models.includes(value) || value === standing.model) {
      return undefined;
    }
    return { harness: standing.harness, model: value, effort: keptOrFirst(offer.efforts, standing.effort, standing.harness, 'effort', subject) };
  }
  if (!offer.efforts.includes(value) || value === standing.effort) {
    return undefined;
  }
  return { harness: standing.harness, model: keptOrFirst(offer.models, standing.model, standing.harness, 'model', subject), effort: value };
}

/**
 * The assignment a pick made on the row `row` records as the one it replaced: the kept auto-assign
 * result or the default the row applies, with that source; when the row applies a pick, the
 * assignment that pick, `standingPick`, had recorded; and when the row is unassigned, or applies a
 * pick none is handed for, `defaultAssignment`, the default standing, as the default.
 */
export function replacedBy(row: TaskAssignment, standingPick: SavedPick | undefined, defaultAssignment: Assignment): ReplacedAssignment {
  if (row.state === 'assigned') {
    const { harness, model, effort, source } = row.assignment;
    if (source !== 'pick') {
      return { harness, model, effort, source };
    }
    if (standingPick !== undefined) {
      const replaced = standingPick.replaced;
      return { harness: replaced.harness, model: replaced.model, effort: replaced.effort, source: replaced.source };
    }
  }
  return { harness: defaultAssignment.harness, model: defaultAssignment.model, effort: defaultAssignment.effort, source: 'default' };
}

/**
 * Whether the task titled `title` on the mission at `mission` carries a pick: one is saved for it in
 * `picks` that no `Task-completion:` commit for its title among `completions` follows, whether it
 * applies or is passed over.
 */
export function carriesPick(picks: SavedPicks, mission: string, title: string, completions: readonly TaskCompletion[]): boolean {
  const pick = savedPick(picks, mission, title);
  return pick !== undefined && !pickFollowed(pick, completions);
}
