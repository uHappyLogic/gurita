// The run queue as it stands: the actions the user lined up on the project's ideas and missions, one
// row per idea or mission, each row's actions going one after another in their order, and whether the
// queue is paused. An action holds its state, what it runs (a recipe by its name in the variant
// chosen as it was queued, or Auto-assign, which is no recipe), the values its run is filled with,
// the question it was queued on and the typed text included, and, where the user set one, the one
// action of another row it waits for. Rows and actions carry ids of their own that are never used
// again, so a wait keeps naming the one action it was set on through every move. A run the user
// started by hand on a row's idea or mission stands in the row as an action too, from its start.
//
// An idea's row may hold actions on the mission its promotion is still to make. Once the idea is
// handed over the same row goes on as that mission's, under the mission's path and title, and keeps
// the idea's path beside them (`goOnAsMission` in `queueChanges.ts`). Which of the two an action runs
// on is told by what it runs (`actionKind` in `queueActions.ts`) and is not stored.
//
// The whole queue is kept in the project's `workspaceState` under a key of its own (`QUEUE_KEY`),
// beside the variant selections and the assignment stores, so it belongs to one machine's workspace
// and survives a reload; nothing of it is written into the project's tree or the user's home. A
// stored value is read back through a check of its form that can only hold work back, never let it
// start early: a row with anything not in form is passed over whole, since its actions stand on one
// another, a wait on an action the queue does not hold is kept, still waiting, and a pause not in
// form reads as paused. This module imports nothing from `vscode`: the extension hands it its
// `workspaceState` as a `WorkspaceStorage`.

import { randomUUID } from 'node:crypto';
import type { WorkspaceStorage } from './assignmentStores';
import type { RunEnd } from './lastRun';

/** The `workspaceState` key the queue is kept under. */
export const QUEUE_KEY = 'gurita.queue';

/**
 * Every state an action of the queue can be in: `skipped` is one the queue passed over without a run,
 * and `notRecorded` one passed over so because the question its text or alternative was for stands
 * open no more, which keeps that text until the user dismisses it.
 */
export const ACTION_STATES = ['waiting', 'running', 'done', 'stopped', 'skipped', 'notRecorded'] as const;

/** The state of one action of the queue. */
export type ActionState = (typeof ACTION_STATES)[number];

/** Whether an action in `state` is done for whatever stands behind it or waits for it, one passed over without a run included. */
export function countsAsDone(state: ActionState): boolean {
  return state === 'done' || state === 'skipped' || state === 'notRecorded';
}

/** Whether clearing what is done takes an action in `state` out: one not recorded stays until it is dismissed by itself. */
export function isClearable(state: ActionState): boolean {
  return countsAsDone(state) && state !== 'notRecorded';
}

/** What an action runs: the recipe of that name, in the variant chosen as it was queued or started by hand, or Auto-assign, which has neither. */
export type QueuedRun = { readonly kind: 'recipe'; readonly recipe: string; readonly variant: string } | { readonly kind: 'autoAssign' };

/** Where the run of an ended action stopped, as its end file says: the recipe line, the number of lines, and the skill that line runs. */
export type QueuedEnd = Omit<RunEnd, 'outcome'>;

/** One action of a row. */
export interface QueuedAction {
  /** The action's own id, the one a wait names it by. */
  readonly id: string;
  readonly state: ActionState;
  readonly run: QueuedRun;
  /**
   * The values its run is filled with beyond the path of its mission or idea, which its row holds,
   * by placeholder name (`Short Title`, `answer text`), each exactly as typed, line breaks included.
   */
  readonly values: Readonly<Record<string, string>>;
  /** What the alternative its `Alternative Id` names says, noted as it was queued, since the question may be gone by its turn. */
  readonly alternative?: string;
  /**
   * The id of the action of another row it waits for, left out where the user set no wait. It may
   * name an action the queue no longer holds, one the user removed, which holds this one until the
   * wait is changed.
   */
  readonly waitsFor?: string;
  /** Where its run stopped, kept as the run ends and left out where that is not known; the box of a stopped action tells it. */
  readonly end?: QueuedEnd;
  /** The name of the variant its run was started in, noted only where that is not the one it was queued in, which could not be queued any more; its box names it. */
  readonly ranIn?: string;
  /** Why the queue passed it over without a run, kept as it is skipped, or why it counts as stopped though no end of its run was told; its box tells it. */
  readonly note?: string;
}

/** What a row stands for: a live mission or an idea. */
export type RowKind = 'mission' | 'idea';

/** One row of the queue: its idea or mission, by path, with the title noted for it, and its actions in the order they run. */
export interface QueueRow {
  readonly id: string;
  readonly kind: RowKind;
  readonly path: string;
  readonly title: string;
  /** On a mission's row that began as an idea's, the path of that idea, which its actions on the idea still run on. */
  readonly idea?: string;
  /**
   * Set while the row is held and nothing more is to be told of it: the notification of a held row was
   * shown, or the run whose stop began the hold told of itself. It holds nothing back, and goes once
   * the row is held no more.
   */
  readonly told?: true;
  readonly actions: readonly QueuedAction[];
}

/** The whole queue: its rows from top to bottom, no two of one idea or mission, and whether it is paused. */
export interface Queue {
  readonly paused: boolean;
  readonly rows: readonly QueueRow[];
}

/** One action of the queue with the row it stands in. */
export interface QueuePlace {
  readonly row: QueueRow;
  readonly action: QueuedAction;
}

/** The queue of a project nothing was queued on yet: no row, and not paused, since the queue runs by default. */
export const EMPTY_QUEUE: Queue = { paused: false, rows: [] };

/** The action of the id `id` with its row, or undefined when the queue holds none. */
export function placeOf(queue: Queue, id: string): QueuePlace | undefined {
  for (const row of queue.rows) {
    const action = row.actions.find((each) => each.id === id);
    if (action !== undefined) {
      return { row, action };
    }
  }
  return undefined;
}

/**
 * `queue` with its action of the id `id` in `state`, its run ended as `end` says, or with no `end`
 * where that tells nothing; everything else in it stays as it stands, but for the note of an earlier
 * state and for the variant its run was started in, which one set waiting again leaves behind.
 */
export function inState(queue: Queue, id: string, state: ActionState, end: QueuedEnd = {}): Queue {
  const marked = ({ end: _, note: __, ranIn, ...action }: QueuedAction): QueuedAction => ({
    ...action,
    state,
    ...(ranIn === undefined || state === 'waiting' ? {} : { ranIn }),
    ...(Object.keys(end).length === 0 ? {} : { end }),
  });
  return { ...queue, rows: queue.rows.map((row) => ({ ...row, actions: row.actions.map((each) => (each.id === id ? marked(each) : each)) })) };
}

/** `queue` with its action of the id `id` running, in the variant named `ranIn` where that is another than the one it was queued in. */
export function asRunning(queue: Queue, id: string, ranIn?: string): Queue {
  const running = inState(queue, id, 'running');
  const noted = (action: QueuedAction): QueuedAction => (action.id === id && ranIn !== undefined ? { ...action, ranIn } : action);
  return { ...running, rows: running.rows.map((row) => ({ ...row, actions: row.actions.map(noted) })) };
}

/** `queue` with its action of the id `id` passed over without a run, for the reason `note`, and marked `state`. */
export function passedOver(queue: Queue, id: string, note: string, state: 'skipped' | 'notRecorded' = 'skipped'): Queue {
  const skipped = (action: QueuedAction): QueuedAction => ({ ...action, state, note });
  return { ...queue, rows: queue.rows.map((row) => ({ ...row, actions: row.actions.map((each) => (each.id === id ? skipped(each) : each)) })) };
}

/** `queue` with its action of the id `id` stopped though no run of it began, for the reason `note`. */
export function notStarted(queue: Queue, id: string, note: string): Queue {
  const stopped = inState(queue, id, 'stopped');
  return { ...stopped, rows: stopped.rows.map((row) => ({ ...row, actions: row.actions.map((each) => (each.id === id ? { ...each, note } : each)) })) };
}

/** `queue` with every row `rows` holds for noted as told of its hold, or, with `told` false, as not. */
export function withTold(queue: Queue, rows: (row: QueueRow) => boolean, told: boolean): Queue {
  const noted = ({ told: _, ...row }: QueueRow): QueueRow => (told ? { ...row, told } : row);
  return { ...queue, rows: queue.rows.map((row) => (rows(row) ? noted(row) : row)) };
}

/** A fresh id for a row or an action, one no other row or action ever held. */
export function newQueueId(): string {
  return randomUUID();
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** What a stored action runs, or undefined when it is not in form. */
function readRun(value: unknown): QueuedRun | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (value.kind === 'autoAssign') {
    return { kind: 'autoAssign' };
  }
  return value.kind === 'recipe' && isFilled(value.recipe) && isFilled(value.variant)
    ? { kind: 'recipe', recipe: value.recipe, variant: value.variant }
    : undefined;
}

/** A stored action's values, every one a text, the empty one included, or undefined when they are not in form. */
function readValues(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const entries = Object.entries(value);
  return entries.every((entry): entry is [string, string] => typeof entry[1] === 'string') ? Object.fromEntries(entries) : undefined;
}

/** A stored action's `end`, its known fields alone, or undefined when it is not in form. */
function readEnd(value: unknown): QueuedEnd | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { line, total, skill } = value;
  const placed = Number.isInteger(line) && Number.isInteger(total) && (line as number) >= 1 && (line as number) <= (total as number);
  if ((!placed && (line !== undefined || total !== undefined)) || (skill !== undefined && !isFilled(skill))) {
    return undefined;
  }
  return { ...(placed ? { line: line as number, total: total as number } : {}), ...(skill === undefined ? {} : { skill }) };
}

/** The action a stored value holds, its known fields alone, or undefined when it is not in form. */
export function readAction(value: unknown): QueuedAction | undefined {
  if (!isRecord(value) || !isFilled(value.id)) {
    return undefined;
  }
  const state = ACTION_STATES.find((each) => each === value.state);
  const run = readRun(value.run);
  const values = readValues(value.values);
  const texts = [value.waitsFor, value.note, value.alternative, value.ranIn];
  if (state === undefined || run === undefined || values === undefined || texts.some((each) => each !== undefined && !isFilled(each))) {
    return undefined;
  }
  const end = value.end === undefined ? undefined : readEnd(value.end);
  if (value.end !== undefined && end === undefined) {
    return undefined;
  }
  return {
    id: value.id,
    state,
    run,
    values,
    ...(isFilled(value.alternative) ? { alternative: value.alternative } : {}),
    ...(isFilled(value.waitsFor) ? { waitsFor: value.waitsFor } : {}),
    ...(end === undefined ? {} : { end }),
    ...(isFilled(value.ranIn) ? { ranIn: value.ranIn } : {}),
    ...(isFilled(value.note) ? { note: value.note } : {}),
  };
}

/**
 * The row a stored value holds, its known fields alone, or undefined when it or any action of it is
 * not in form, two actions of one id and a wait on an action of the row itself included.
 */
function readRow(value: unknown): QueueRow | undefined {
  if (!isRecord(value) || !isFilled(value.id) || !isFilled(value.path) || typeof value.title !== 'string' || !Array.isArray(value.actions)) {
    return undefined;
  }
  if ((value.kind !== 'mission' && value.kind !== 'idea') || (value.idea !== undefined && (value.kind !== 'mission' || !isFilled(value.idea)))) {
    return undefined;
  }
  const actions: QueuedAction[] = [];
  for (const each of value.actions) {
    const action = readAction(each);
    if (action === undefined) {
      return undefined;
    }
    actions.push(action);
  }
  const ids = new Set(actions.map((action) => action.id));
  if (ids.size < actions.length || actions.some((action) => action.waitsFor !== undefined && ids.has(action.waitsFor))) {
    return undefined;
  }
  return { id: value.id, kind: value.kind, path: value.path, title: value.title, ...(value.idea === undefined ? {} : { idea: value.idea }), ...(value.told === true ? { told: true } : {}), actions };
}

/**
 * The queue a stored value holds, as the module's header states: its rows in form in their order, a
 * row passed over whole when anything in it is not in form, or when a row before it holds its id,
 * its idea or mission, or the id of one of its actions; paused unless the value says it is not. A
 * value holding no list of rows is the empty queue.
 */
export function readQueue(value: unknown): Queue {
  if (!isRecord(value) || !Array.isArray(value.rows)) {
    return EMPTY_QUEUE;
  }
  const rows: QueueRow[] = [];
  const actions = new Set<string>();
  for (const each of value.rows) {
    const row = readRow(each);
    if (
      row === undefined ||
      rows.some((kept) => kept.id === row.id || (kept.kind === row.kind && kept.path === row.path)) ||
      row.actions.some((action) => actions.has(action.id))
    ) {
      continue;
    }
    rows.push(row);
    row.actions.forEach((action) => actions.add(action.id));
  }
  return { paused: value.paused !== false, rows };
}

/** The queue `storage` holds. */
export function storedQueue(storage: WorkspaceStorage): Queue {
  return readQueue(storage.get(QUEUE_KEY));
}

/**
 * Keeps `queue` in `storage`, whole, in place of the one it holds. The update is made before the
 * call returns, so a read of `storage` right after it finds the new queue.
 */
export async function keepQueue(storage: WorkspaceStorage, queue: Queue): Promise<void> {
  await storage.update(QUEUE_KEY, queue);
}
