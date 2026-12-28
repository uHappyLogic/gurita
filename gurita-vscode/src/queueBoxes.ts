// What the queue's window draws, worked out from the queue as it stands: one lane per row, one box
// per action, and one mark ahead of each action the user has waiting for an action of another row.
// Every box carries the same few parts, so all take one shape: the action's name, its state, its
// shortened subject where it has one (the question's Short Title with the alternative's id, a
// decision's identifier, or the typed text's opening words), and one further line that follows the
// state: the variant's name while the action waits, or the cause that keeps it from starting where its
// turn came and the engine holds it for one, the clock with the task in flight while it runs, its state
// then marked where that task waits for the user, and how
// it ended, that it was cut off, or why it was passed over, afterwards; one started in another variant than the one chosen
// for it names both there from its start on. The whole subject, the variant's lines as the recipes hold them now,
// the whole typed text, and the wait in words stand in the box's hover text. A waiting action's box
// also says which changes it offers, and no other box does: the three choices on a stopped action, and
// those on one not recorded, follow from its state alone. A lane says whether its row is completed, whether the row can be
// cleared, and whether its mission is finished, whose window it then opens. How an action is named to the user
// beside its row, and why a change was refused, are worded here too. The line and the hover text of an
// action are shared with the canvas's nodes, which `canvasPosted.ts` words. This module imports
// nothing from `vscode`: the window hands it the recipes and what it knows of each row's run.

import { AUTO_ASSIGN_ACTION } from './autoAssign';
import { ActionState, Queue, QueuePlace, QueueRow, QueuedAction, QueuedEnd, QueuedRun, RowKind, countsAsDone, isClearable, placeOf } from './queue';
import type { Refusal } from './queueChanges';
import { Recipe, buttonAction } from './recipes';

/** The run going on a row's mission or idea: when it started, in whole seconds since the Unix epoch, and, during a task run, the task in flight and whether a task waits for the user. */
export interface RowRunFacts {
  readonly started: number;
  readonly task?: string;
  readonly waits?: true;
}

/** What the lanes are drawn from beside the queue itself. */
export interface QueueFacts {
  /** The recipes as merged now, undefined when they could not be read. */
  readonly recipes: readonly Recipe[] | undefined;
  /** The run going on `row`'s mission or idea, undefined while none is known. */
  run(row: QueueRow): RowRunFacts | undefined;
  /** Whether `row`'s mission was removed by its finish, so that it has a finished mission's window. */
  finished(row: QueueRow): boolean;
  /** Why the engine holds the waiting action of the id `id` though its turn came, undefined where it does not. */
  held(id: string): string | undefined;
}

/** The mark ahead of an action that waits for one of another row: its words, where that row stands, and whether the wait is over. */
export interface WaitMark {
  readonly text: string;
  /** Whether the row waited for is drawn above or below, left out when the queue no longer holds the action. */
  readonly direction?: 'above' | 'below';
  readonly over: boolean;
}

/** The changes a waiting action's box offers beside its removal and its wait, which every one offers. */
export interface BoxChanges {
  /** Whether it can move one place earlier, and one place later, in its row. */
  readonly earlier: boolean;
  readonly later: boolean;
  /** Whether it runs in a variant, and whether it holds a typed text. */
  readonly variant: boolean;
  readonly text: boolean;
}

/** One action as its box shows it. */
export interface QueueBox {
  readonly id: string;
  readonly name: string;
  readonly state: ActionState;
  /** Set while a task of the running action waits for the user; the action's state stays `running`, as the queue treats it. */
  readonly waitsForUser?: true;
  readonly subject?: string;
  /** The line following the state; beside a clock, the task in flight. Left out where there is nothing to say. */
  readonly line?: string;
  /** When the going run started, in whole seconds since the Unix epoch, which the page's clock counts from. */
  readonly started?: number;
  readonly hover: string;
  readonly wait?: WaitMark;
  /** Left out for an action that has started, which is fixed. */
  readonly changes?: BoxChanges;
}

/** One row as its lane shows it. */
export interface QueueLane {
  readonly id: string;
  readonly kind: RowKind;
  readonly title: string;
  readonly path: string;
  /** Whether it holds actions and every one of them is done, none left as not recorded. */
  readonly completed: boolean;
  /** Whether it can be cleared: it is completed, or holds no action at all. */
  readonly clearable: boolean;
  /** Whether it can open the window of its finished mission. */
  readonly finished: boolean;
  readonly boxes: readonly QueueBox[];
}

/** The whole queue as its window's page is posted it. */
export interface PostedQueue {
  readonly paused: boolean;
  /** Whether clearing everything done would take anything out. */
  readonly clearable: boolean;
  readonly lanes: readonly QueueLane[];
}

/** An action as its words are worked out from it, one of a row and a node of the canvas alike. */
type WordedAction = Omit<QueuedAction, 'waitsFor'>;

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

/** The name `row`, or the idea or mission of a node of the canvas, is shown under: its noted title, or its path where it has none. */
export function rowName(row: Pick<QueueRow, 'title' | 'path'>): string {
  return row.title.trim() === '' ? row.path : row.title;
}

/** `text` on one line, cut after `SUBJECT_LENGTH` characters with an ellipsis. */
function shortened(text: string): string {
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

/** The action at `place` with its row, as the user is told of it, its place in the row told where `queue` holds another of its name there. */
export function placeName(queue: Queue, { row, action }: QueuePlace): string {
  const name = actionName(action.run);
  const held = queue.rows.find((each) => each.id === row.id)?.actions;
  // An action a refused change would have added stands in its own row alone.
  const actions = held?.some((each) => each.id === action.id) ? held : row.actions;
  const alike = actions.filter((each) => actionName(each.run) === name).length > 1;
  return `${name}${alike ? ` (action ${actions.findIndex((each) => each.id === action.id) + 1})` : ''} of ${rowName(row)}`;
}

/**
 * Why a change of `queue` was refused, in words for the user, `gone` standing for one that named
 * what the queue no longer holds. A circle names each of its actions with its row.
 */
export function refusalText(queue: Queue, refusal: Refusal, gone: string): string {
  switch (refusal.reason) {
    case 'notHeld':
      return gone;
    case 'started':
      return 'the action is not waiting any more.';
    case 'notStopped':
      return 'the action is not stopped any more.';
    case 'recorded':
      return 'the action is not marked as not recorded.';
    case 'notDone':
      return 'it holds an action still to be done.';
    case 'notDismissed':
      return 'it holds an action that was not recorded, to be dismissed first.';
    case 'noPlace':
      return 'its row has no such place for it.';
    case 'sameRow':
      return 'both actions stand in one row, which runs in its order already.';
    case 'noVariant':
      return 'the action runs in no variant.';
    case 'noText':
      return 'the action holds no such text.';
    case 'noStep':
      return `the next step of ${refusal.title} could not be told.`;
    case 'nothingToAdd':
      return 'every row of it holds its Finish mission already.';
    case 'circle': {
      const names = refusal.circle.map((place) => placeName(queue, place));
      const waits = names.map((name, at) => `${name}${at === 0 ? ' would wait' : ''} for ${names[(at + 1) % names.length]}`);
      return `rows would wait for each other. ${waits.slice(0, -1).join(', ')}, and ${waits[waits.length - 1]}.`;
    }
  }
}

/** How a stopped run ended: the recipe line it stopped on, where one is known, with the skill that line runs. */
export function stoppedLine(end: QueuedEnd | undefined): string {
  if (end?.line === undefined || end.total === undefined) {
    return 'Ended before it was done';
  }
  return `On line ${end.line} of ${end.total}${end.skill === undefined ? '' : `: ${end.skill}`}`;
}

/** The line following the state of `action`, `run` the run known to go on its idea or mission and `held` the cause it is held for. */
export function lineOf(action: WordedAction, run: RowRunFacts | undefined, held: string | undefined): string | undefined {
  const { run: what, ranIn } = action;
  const parts = [stateLine(action, run, held), what.kind === 'recipe' && ranIn !== undefined ? `in ${ranIn} instead of ${what.variant}` : undefined].filter((each) => each !== undefined);
  return parts.length === 0 ? undefined : parts.join(' · ');
}

/** The part of that line that follows from the state alone, without the variant that ran in place of the chosen one. */
function stateLine(action: WordedAction, run: RowRunFacts | undefined, held: string | undefined): string | undefined {
  switch (action.state) {
    case 'waiting':
      return held ?? (action.run.kind === 'recipe' ? action.run.variant : undefined);
    case 'running':
      return run?.task;
    case 'done':
      return 'Finished';
    case 'stopped':
      return action.note ?? stoppedLine(action.end);
    case 'skipped':
    case 'notRecorded':
      return action.note ?? 'Passed over without a run';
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

/** The lines the variant of `run`, or the one named `ranIn` that ran in its place, holds now, or what keeps them from being shown. */
function variantLines(run: QueuedRun, ranIn: string | undefined, recipes: readonly Recipe[] | undefined): string[] {
  if (run.kind === 'autoAssign') {
    return [];
  }
  const name = ranIn ?? run.variant;
  const head = `Variant: ${name}`;
  if (recipes === undefined) {
    return [head, 'Its lines could not be read.'];
  }
  const variant = recipes.find((each) => each.name === run.recipe)?.variants.find((each) => each.name === name);
  return variant === undefined ? [head, 'The recipes hold no such variant now.'] : [head, ...variant.lines];
}

/** What stands in an action's hover text beside what the action itself holds: the title of its idea or mission, how it ended or why it is held, and what it waits for, each left out where it is not to be told. */
export interface HoverFacts {
  readonly title?: string;
  readonly told?: string;
  readonly wait?: string;
}

/** The whole hover text of `action`: its parts, each uncut, one beneath the other with a blank line between. */
export function hoverOf(action: WordedAction, { title, told, wait }: HoverFacts, recipes: readonly Recipe[] | undefined): string {
  const selected = Object.entries(SELECTED_VALUES).flatMap(([name, word]) => (action.values[name] === undefined ? [] : [`${word}: ${action.values[name]}`]));
  const parts = [[actionName(action.run), ...(title === undefined ? [] : [title]), ...selected, ...(told === undefined ? [] : [told])], variantLines(action.run, action.ranIn, recipes), ...typedValues(action).map(([, value]) => [value]), action.alternative === undefined ? [] : [action.alternative], wait === undefined ? [] : [wait]];
  return parts
    .filter((part) => part.length > 0)
    .map((part) => part.join('\n'))
    .join('\n\n');
}

/** The changes the box of the action at `place` offers, or undefined for one that has started. */
function changesOf({ row, action }: QueuePlace): BoxChanges | undefined {
  if (action.state !== 'waiting') {
    return undefined;
  }
  const at = row.actions.indexOf(action);
  return {
    earlier: at > 0 && row.actions[at - 1].state === 'waiting',
    later: at < row.actions.length - 1,
    variant: action.run.kind === 'recipe',
    text: typedName(action) !== undefined,
  };
}

/** The box of the action at `place`. */
function boxOf(queue: Queue, place: QueuePlace, facts: QueueFacts): QueueBox {
  const { row, action } = place;
  const run = action.state === 'running' ? facts.run(row) : undefined;
  const subject = subjectOf(action);
  const held = action.state === 'waiting' ? facts.held(action.id) : undefined;
  const line = lineOf(action, run, held);
  const wait = waitOf(queue, place);
  const changes = changesOf(place);
  return {
    id: action.id,
    name: actionName(action.run),
    state: action.state,
    ...(run?.waits === undefined ? {} : { waitsForUser: run.waits }),
    ...(subject === undefined ? {} : { subject }),
    ...(line === undefined ? {} : { line }),
    ...(run === undefined ? {} : { started: run.started }),
    hover: hoverOf(action, { told: action.state === 'waiting' ? held : line, wait: wait?.text }, facts.recipes),
    ...(wait === undefined ? {} : { wait }),
    ...(changes === undefined ? {} : { changes }),
  };
}

/** The lane of `row`. */
function laneOf(queue: Queue, row: QueueRow, facts: QueueFacts): QueueLane {
  const clearable = row.actions.every((each) => isClearable(each.state));
  return {
    id: row.id,
    kind: row.kind,
    title: rowName(row),
    path: row.path,
    completed: clearable && row.actions.length > 0,
    clearable,
    finished: facts.finished(row),
    boxes: row.actions.map((action) => boxOf(queue, { row, action }, facts)),
  };
}

/** `queue` as its window's page is posted it, its rows and their actions in their order. */
export function postedQueue(queue: Queue, facts: QueueFacts): PostedQueue {
  return {
    paused: queue.paused,
    clearable: queue.rows.some((row) => row.actions.length === 0 || row.actions.some((each) => isClearable(each.state))),
    lanes: queue.rows.map((row) => laneOf(queue, row, facts)),
  };
}
