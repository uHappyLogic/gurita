// The words an action of the queue is told to the user in, shared by the canvas's page, the side bar,
// the pages, the notifications, and the questions asked as a node is added or changed: its name, as its
// button carries it; the name of its idea or mission; its shortened subject, where it has one, the
// question's Short Title with the alternative's id, a decision's identifier, or the typed text's opening
// words; the line following its state; and its hover text, in which all of it stands uncut with the
// variant's lines as the recipes hold them now and the whole typed text. The line is the variant's name
// while the action waits, or the cause that keeps it from starting where it is held for one, the task in
// flight while it runs, and how it ended, that it was cut off, why it was passed over, or which outcome a
// condition had, afterwards; one
// started in another variant than the one chosen for it names both there from its start on. What the user
// gave an action to record is told whole too (`keptText`). This module imports nothing from `vscode`.

import { AUTO_ASSIGN_ACTION } from './autoAssign';
import type { Condition, NodeSubject, Outcome, QueuedAction, QueuedEnd, QueuedRun } from './canvasQueue';
import { Recipe, buttonAction } from './recipes';

/** The run going on a node's mission or idea: when it started, in whole seconds since the Unix epoch, and, during a task run, the task in flight and whether a task waits for the user. */
export interface RunFacts {
  readonly started: number;
  readonly task?: string;
  readonly waits?: true;
}

/** The most characters of a subject a node is posted with, the stylesheet cutting it further where the node is narrower. */
export const SUBJECT_LENGTH = 60;

/** The values taken from what an action was queued on, by placeholder, each with its word in the hover text and the settings; every other value was typed. */
export const SELECTED_VALUES: Readonly<Record<string, string>> = {
  'Short Title': 'Question',
  'Alternative Id': 'Alternative',
  'Decision Identifier': 'Decision',
};

/** The name `run` carries where a line leaves it by the exit of the outcome `exit`: a condition's with that outcome, an action's alone. */
export function exitName(run: QueuedRun, exit: Outcome | undefined): string {
  return exit === undefined ? actionName(run) : `${actionName(run)} ${OUTCOME_WORDS[exit]}`;
}

/** What a condition asks, in the words it is named by. */
const CONDITION_WORDS: Readonly<Record<Condition, string>> = { openQuestions: 'Open questions left?' };

/** Each outcome of a condition in words. */
export const OUTCOME_WORDS: Readonly<Record<Outcome, string>> = { yes: 'Yes', no: 'No' };

/** The note of a node passed over since the condition running `run` had the outcome `outcome`, on another way than the node's. */
export function notTakenNote(run: QueuedRun, outcome: Outcome): string {
  return `Not on the way taken: ${exitName(run, outcome)}`;
}

/** The name the action running `run` carries in the UI: its button's for a fixed-name recipe, else its recipe's own; a condition's is what it asks. */
export function actionName(run: QueuedRun): string {
  if (run.kind === 'condition') {
    return CONDITION_WORDS[run.asks];
  }
  return run.kind === 'autoAssign' ? AUTO_ASSIGN_ACTION : buttonAction(run.recipe) ?? run.recipe;
}

/** The name the idea or mission `subject` is shown under: its noted title, or its path where it has none. */
export function subjectName({ title, path }: Pick<NodeSubject, 'title' | 'path'>): string {
  return title.trim() === '' ? path : title;
}

/** `text` on one line, cut after `SUBJECT_LENGTH` characters with an ellipsis. */
export function shortened(text: string): string {
  const characters = [...text.trim().replace(/\s+/g, ' ')];
  return characters.length <= SUBJECT_LENGTH ? characters.join('') : `${characters.slice(0, SUBJECT_LENGTH - 1).join('').trimEnd()}…`;
}

/** The placeholder of the text typed for `action`, blank or not, or undefined for one that takes none; no action takes two. */
export function typedName({ values }: QueuedAction): string | undefined {
  return Object.keys(values).find((name) => !Object.hasOwn(SELECTED_VALUES, name));
}

/** The typed values of `action` holding more than blanks, each with its placeholder's name. */
function typedValues({ values }: Pick<QueuedAction, 'values'>): [string, string][] {
  return Object.entries(values).filter(([name, value]) => !Object.hasOwn(SELECTED_VALUES, name) && value.trim() !== '');
}

/**
 * What the user gave `action` to record, whole: the text typed for it, or the alternative chosen, its
 * id with what it says where that was noted, in the form the answer skill records it.
 */
export function keptText(action: QueuedAction): string {
  const chosen = action.values['Alternative Id'];
  return typedValues(action)[0]?.[1] ?? [chosen, action.alternative].filter((each) => each !== undefined).join(' — ');
}

/** The shortened subject of `action`, or undefined for one queued on nothing and with nothing typed. */
export function subjectOf(action: Pick<QueuedAction, 'values'>): string | undefined {
  const { values } = action;
  const alternative = values['Alternative Id'];
  const title = values['Short Title'] ?? values['Decision Identifier'];
  if (title !== undefined) {
    // The id is kept whole, whatever the title's length.
    return alternative === undefined ? shortened(title) : `${alternative}: ${shortened(title)}`;
  }
  const typed = typedValues(action)[0];
  return typed === undefined ? undefined : shortened(typed[1]);
}

/** How a stopped run ended: the recipe line it stopped on, where one is known, with the skill that line runs. */
export function stoppedLine(end: QueuedEnd | undefined): string {
  if (end?.line === undefined || end.total === undefined) {
    return 'Ended before it was done';
  }
  return `On line ${end.line} of ${end.total}${end.skill === undefined ? '' : `: ${end.skill}`}`;
}

/** The line following the state of `action`, `run` the run known to go on its idea or mission and `held` the cause it is held for. */
export function lineOf(action: QueuedAction, run: RunFacts | undefined, held: string | undefined): string | undefined {
  const { run: what, ranIn } = action;
  const parts = [stateLine(action, run, held), what.kind === 'recipe' && ranIn !== undefined ? `in ${ranIn} instead of ${what.variant}` : undefined].filter((each) => each !== undefined);
  return parts.length === 0 ? undefined : parts.join(' · ');
}

/** The part of that line that follows from the state alone, without the variant that ran in place of the chosen one. */
function stateLine(action: QueuedAction, run: RunFacts | undefined, held: string | undefined): string | undefined {
  switch (action.state) {
    case 'waiting':
      return held ?? (action.run.kind === 'recipe' ? action.run.variant : undefined);
    case 'running':
      return run?.task;
    case 'done':
      return action.outcome === undefined ? 'Finished' : OUTCOME_WORDS[action.outcome];
    case 'stopped':
      return action.note ?? stoppedLine(action.end);
    case 'skipped':
    case 'notRecorded':
      return action.note ?? 'Passed over without a run';
  }
}

/** The lines the variant of `run`, or the one named `ranIn` that ran in its place, holds now, or what keeps them from being shown; none for Auto-assign and a condition, which have no variant. */
export function variantLines(run: QueuedRun, ranIn: string | undefined, recipes: readonly Recipe[] | undefined): readonly string[] {
  if (run.kind !== 'recipe') {
    return [];
  }
  if (recipes === undefined) {
    return ['Its lines could not be read.'];
  }
  const variant = recipes.find((each) => each.name === run.recipe)?.variants.find((each) => each.name === (ranIn ?? run.variant));
  return variant?.lines ?? ['The recipes hold no such variant now.'];
}

/** What stands in an action's hover text beside what the action itself holds: the title of its idea or mission, how it ended or why it is held, and what it waits for, each left out where it is not to be told. */
export interface HoverFacts {
  readonly title?: string;
  readonly told?: string;
  readonly wait?: string;
}

/** The whole hover text of `action`: its parts, each uncut, one beneath the other with a blank line between. */
export function hoverOf(action: QueuedAction, { title, told, wait }: HoverFacts, recipes: readonly Recipe[] | undefined): string {
  const selected = Object.entries(SELECTED_VALUES).flatMap(([name, word]) => (action.values[name] === undefined ? [] : [`${word}: ${action.values[name]}`]));
  const variant = action.run.kind === 'recipe' ? [`Variant: ${action.ranIn ?? action.run.variant}`, ...variantLines(action.run, action.ranIn, recipes)] : [];
  const parts = [[actionName(action.run), ...(title === undefined ? [] : [title]), ...selected, ...(told === undefined ? [] : [told])], variant, ...typedValues(action).map(([, value]) => [value]), action.alternative === undefined ? [] : [action.alternative], wait === undefined ? [] : [wait]];
  return parts
    .filter((part) => part.length > 0)
    .map((part) => part.join('\n'))
    .join('\n\n');
}

/** `action` by its name, with its shortened subject where it has one. */
export function named(action: Pick<QueuedAction, 'run' | 'values'>): string {
  const subject = subjectOf(action);
  return `${actionName(action.run)}${subject === undefined ? '' : ` (${subject})`}`;
}
