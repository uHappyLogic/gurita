// What the queue's window draws, worked out from the queue as it stands: one lane per row, one box
// per action, and one mark ahead of each action the user has waiting for an action of another row.
// Every box carries the same few parts, so all take one shape: the action's name, its state, its
// shortened subject where it has one (the question's Short Title with the alternative's id, a
// decision's identifier, or the typed text's opening words), and one further line that follows the
// state: the variant's name while the action waits, the clock with the task in flight while it runs,
// and how it ended afterwards. The whole subject, the variant's lines as the recipes hold them now,
// the whole typed text, and the wait in words stand in the box's hover text. This module imports
// nothing from `vscode`: the window hands it the recipes and what it knows of each row's run.

import { AUTO_ASSIGN_ACTION } from './autoAssign';
import { ActionState, Queue, QueuePlace, QueueRow, QueuedAction, QueuedEnd, QueuedRun, RowKind, countsAsDone, placeOf } from './queue';
import { Recipe, buttonAction } from './recipes';

/** The run going on a row's mission or idea: when it started, in whole seconds since the Unix epoch, and the task in flight during a task run. */
export interface RowRunFacts {
  readonly started: number;
  readonly task?: string;
}

/** What the lanes are drawn from beside the queue itself. */
export interface QueueFacts {
  /** The recipes as merged now, undefined when they could not be read. */
  readonly recipes: readonly Recipe[] | undefined;
  /** The run going on `row`'s mission or idea, undefined while none is known. */
  run(row: QueueRow): RowRunFacts | undefined;
}

/** The mark ahead of an action that waits for one of another row: its words, where that row stands, and whether the wait is over. */
export interface WaitMark {
  readonly text: string;
  /** Whether the row waited for is drawn above or below, left out when the queue no longer holds the action. */
  readonly direction?: 'above' | 'below';
  readonly over: boolean;
}

/** One action as its box shows it. */
export interface QueueBox {
  readonly id: string;
  readonly name: string;
  readonly state: ActionState;
  readonly subject?: string;
  /** The line following the state; beside a clock, the task in flight. Left out where there is nothing to say. */
  readonly line?: string;
  /** When the going run started, in whole seconds since the Unix epoch, which the page's clock counts from. */
  readonly started?: number;
  readonly hover: string;
  readonly wait?: WaitMark;
}

/** One row as its lane shows it. */
export interface QueueLane {
  readonly id: string;
  readonly kind: RowKind;
  readonly title: string;
  readonly path: string;
  readonly boxes: readonly QueueBox[];
}

/** The whole queue as its window's page is posted it. */
export interface PostedQueue {
  readonly paused: boolean;
  readonly lanes: readonly QueueLane[];
}

/** The most characters of a subject a box is posted with, the stylesheet cutting it further where the box is narrower. */
export const SUBJECT_LENGTH = 60;

/** The values taken from what an action was queued on, by placeholder, each with its word in the hover text; every other value was typed. */
const SELECTED_VALUES: Readonly<Record<string, string>> = {
  'Short Title': 'Question',
  'Alternative Id': 'Alternative',
  'Decision Identifier': 'Decision',
};

/** The name the action running `run` carries in the UI: its button's for a fixed-name recipe, else its recipe's own. */
export function actionName(run: QueuedRun): string {
  return run.kind === 'autoAssign' ? AUTO_ASSIGN_ACTION : buttonAction(run.recipe) ?? run.recipe;
}

/** The name `row` is shown under: its noted title, or its path where it has none. */
export function rowName(row: QueueRow): string {
  return row.title.trim() === '' ? row.path : row.title;
}

/** `text` on one line, cut after `SUBJECT_LENGTH` characters with an ellipsis. */
function shortened(text: string): string {
  const characters = [...text.trim().replace(/\s+/g, ' ')];
  return characters.length <= SUBJECT_LENGTH ? characters.join('') : `${characters.slice(0, SUBJECT_LENGTH - 1).join('').trimEnd()}…`;
}

/** The typed values of `action` holding more than blanks, each with its placeholder's name. */
function typedValues({ values }: QueuedAction): [string, string][] {
  return Object.entries(values).filter(([name, value]) => !Object.hasOwn(SELECTED_VALUES, name) && value.trim() !== '');
}

/** The shortened subject of `action`, or undefined for one queued on nothing and with nothing typed. */
function subjectOf(action: QueuedAction): string | undefined {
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
function stoppedLine(end: QueuedEnd | undefined): string {
  if (end?.line === undefined || end.total === undefined) {
    return 'Ended before it was done';
  }
  return `On line ${end.line} of ${end.total}${end.skill === undefined ? '' : `: ${end.skill}`}`;
}

/** The line following the state of `action`, `run` the run known to go on its row. */
function lineOf(action: QueuedAction, run: RowRunFacts | undefined): string | undefined {
  switch (action.state) {
    case 'waiting':
      return action.run.kind === 'recipe' ? action.run.variant : undefined;
    case 'running':
      return run?.task;
    case 'done':
      return 'Finished';
    case 'stopped':
      return stoppedLine(action.end);
    case 'skipped':
      return 'Passed over without a run';
  }
}

/** The mark of the wait `place`'s action has, or undefined when the user set none. */
function waitOf(queue: Queue, { row, action }: QueuePlace): WaitMark | undefined {
  if (action.waitsFor === undefined) {
    return undefined;
  }
  const started = action.state !== 'waiting';
  const waited = placeOf(queue, action.waitsFor);
  if (waited === undefined) {
    return { text: 'Waits for an action no longer in the queue', over: started };
  }
  return {
    text: `Waits for ${actionName(waited.action.run)} of ${rowName(waited.row)}`,
    direction: queue.rows.indexOf(waited.row) < queue.rows.indexOf(row) ? 'above' : 'below',
    over: started || countsAsDone(waited.action.state),
  };
}

/** The lines the variant of `run` holds now, or what keeps them from being shown. */
function variantLines(run: QueuedRun, recipes: readonly Recipe[] | undefined): string[] {
  if (run.kind === 'autoAssign') {
    return [];
  }
  const head = `Variant: ${run.variant}`;
  if (recipes === undefined) {
    return [head, 'Its lines could not be read.'];
  }
  const variant = recipes.find((each) => each.name === run.recipe)?.variants.find((each) => each.name === run.variant);
  return variant === undefined ? [head, 'The recipes hold no such variant now.'] : [head, ...variant.lines];
}

/** The whole hover text of the box of `action`: its parts, each uncut, one beneath the other with a blank line between. */
function hoverOf(action: QueuedAction, line: string | undefined, wait: WaitMark | undefined, recipes: readonly Recipe[] | undefined): string {
  const selected = Object.entries(SELECTED_VALUES).flatMap(([name, word]) => (action.values[name] === undefined ? [] : [`${word}: ${action.values[name]}`]));
  const ended = action.state === 'waiting' || line === undefined ? [] : [line];
  const parts = [[actionName(action.run), ...selected, ...ended], variantLines(action.run, recipes), ...typedValues(action).map(([, value]) => [value]), wait === undefined ? [] : [wait.text]];
  return parts
    .filter((part) => part.length > 0)
    .map((part) => part.join('\n'))
    .join('\n\n');
}

/** The box of the action at `place`. */
function boxOf(queue: Queue, place: QueuePlace, facts: QueueFacts): QueueBox {
  const { row, action } = place;
  const run = action.state === 'running' ? facts.run(row) : undefined;
  const subject = subjectOf(action);
  const line = lineOf(action, run);
  const wait = waitOf(queue, place);
  return {
    id: action.id,
    name: actionName(action.run),
    state: action.state,
    ...(subject === undefined ? {} : { subject }),
    ...(line === undefined ? {} : { line }),
    ...(run === undefined ? {} : { started: run.started }),
    hover: hoverOf(action, line, wait, facts.recipes),
    ...(wait === undefined ? {} : { wait }),
  };
}

/** `queue` as its window's page is posted it, its rows and their actions in their order. */
export function postedQueue(queue: Queue, facts: QueueFacts): PostedQueue {
  return {
    paused: queue.paused,
    lanes: queue.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: rowName(row),
      path: row.path,
      boxes: row.actions.map((action) => boxOf(queue, { row, action }, facts)),
    })),
  };
}
