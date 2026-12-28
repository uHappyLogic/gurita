// The run queue as the canvas lays it out: one node for each action the user put on an idea or a
// mission, and whether the queue is paused. A node holds its idea or mission, its state, what it runs
// with its values, every node it waits for, its place on the surface, and whether it is released,
// which it is once the user has started its flow or the action itself. A line on the canvas is a wait
// and nothing else: it may join any two nodes, those of one idea or mission included, and a node may
// wait for several.
//
// A condition is a node too, one that runs nothing: it asks one thing of its idea or mission once the
// one node it waits for, its one way in, has ended, and what follows it follows on one of its two
// outcomes. It has an exit for each, and a node waiting for it names the exit its line leaves (`exits`),
// one alone, while a line from an action has no exit to name. Once it is decided it is done and keeps the
// outcome it had (`outcome`); one passed over was never asked and has none.
//
// The nodes stand in the order they were added in, which is each one's turn: of two nodes of one
// idea or mission free at the same moment the one standing first goes first. Where a node is placed
// on the surface bears on no run.
//
// The queue is kept whole in the project's `workspaceState` under a key of its own
// (`CANVAS_QUEUE_KEY`), empty at first. The queue kept there before the canvas, under
// `gurita.queue`, is neither read, converted, told of, nor removed. A stored value is read back through a
// check of its form that can only hold work back, never let it start early: a node not in form is passed
// over, a wait on a node the queue does not hold is kept, still waiting, a release not in form reads as
// none, a condition with several ways in is not in form, nor is a node naming an exit where there is none
// or naming none of a condition it waits for, nor one with an outcome that is no condition decided, and
// the queue reads as paused where its pause is not in form or anything of it was passed over.
// This module imports nothing from `vscode`.

import { randomUUID } from 'node:crypto';
import type { WorkspaceStorage } from './assignmentStores';
import type { RunEnd } from './lastRun';

/** The `workspaceState` key the canvas's queue is kept under. */
export const CANVAS_QUEUE_KEY = 'gurita.canvasQueue';

/**
 * Every state an action of the queue can be in: `skipped` is one the queue passed over without a run,
 * and `notRecorded` one passed over so because the question its text or alternative was for stands
 * open no more, which keeps that text until the user dismisses it.
 */
export const ACTION_STATES = ['waiting', 'running', 'done', 'stopped', 'skipped', 'notRecorded'] as const;

/** The state of one action of the queue. */
export type ActionState = (typeof ACTION_STATES)[number];

/** Whether an action in `state` is done for whatever waits for it, one passed over without a run included. */
export function countsAsDone(state: ActionState): boolean {
  return state === 'done' || state === 'skipped' || state === 'notRecorded';
}

/** Whether clearing what is done takes an action in `state` out: one not recorded stays until it is dismissed by itself. */
export function isClearable(state: ActionState): boolean {
  return countsAsDone(state) && state !== 'notRecorded';
}

/** Everything a condition can ask of its idea or mission: `openQuestions`, whether it holds an open question. */
export const CONDITIONS = ['openQuestions'] as const;

/** What one condition asks. */
export type Condition = (typeof CONDITIONS)[number];

/** The outcomes of a condition, each with the one exit that leads on from it. */
export const OUTCOMES = ['yes', 'no'] as const;

/** One outcome of a condition, and so one of its exits. */
export type Outcome = (typeof OUTCOMES)[number];

/**
 * What an action runs: the recipe of that name, in the variant chosen as it was queued or started by
 * hand, or Auto-assign, which has neither; or, on a condition, which runs nothing, what it asks.
 */
export type QueuedRun =
  | { readonly kind: 'recipe'; readonly recipe: string; readonly variant: string }
  | { readonly kind: 'autoAssign' }
  | { readonly kind: 'condition'; readonly asks: Condition };

/** Whether a node running `run` is a condition, which runs nothing and has two exits, and no action. */
export function isCondition({ run }: { readonly run: QueuedRun }): boolean {
  return run.kind === 'condition';
}

/** Where the run of an ended action stopped, as its end file says: the recipe line, the number of lines, and the skill that line runs. */
export type QueuedEnd = Omit<RunEnd, 'outcome'>;

/** What an action is queued on: a live mission or an idea. */
export type SubjectKind = 'mission' | 'idea';

/** An action as a node of the canvas holds it. */
export interface QueuedAction {
  /** The action's own id, never used again, the one a wait names it by. */
  readonly id: string;
  readonly state: ActionState;
  readonly run: QueuedRun;
  /**
   * The values its run is filled with beyond the path of its mission or idea, which its node holds,
   * by placeholder name (`Short Title`, `answer text`), each exactly as typed, line breaks included.
   */
  readonly values: Readonly<Record<string, string>>;
  /** What the alternative its `Alternative Id` names says, noted as it was queued, since the question may be gone by its turn. */
  readonly alternative?: string;
  /** Where its run stopped, kept as the run ends and left out where that is not known; the node of a stopped action tells it. */
  readonly end?: QueuedEnd;
  /** The name of the variant its run was started in, noted only where that is not the one it was queued in, which could not be queued any more; its node names it. */
  readonly ranIn?: string;
  /** Why the queue passed it over without a run, kept as it is skipped, or why it counts as stopped though no end of its run was told; its node tells it. */
  readonly note?: string;
  /** On a condition that was decided, the outcome it had, and so the exit the work went on by. */
  readonly outcome?: Outcome;
}

/** The idea or mission a node belongs to, by path, with the title noted for it. */
export interface NodeSubject {
  readonly kind: SubjectKind;
  readonly path: string;
  readonly title: string;
  /** On a mission made of an idea the node was added for, the path of that idea, which its actions on the idea still run on. */
  readonly idea?: string;
}

/** Where a node stands on the canvas's surface, in the surface's own pixels, whatever the pan and the zoom; either may be negative. */
export interface NodePlace {
  readonly x: number;
  readonly y: number;
}

/** One node of the canvas: its action, with what lays it out. */
export interface CanvasNode extends QueuedAction {
  readonly subject: NodeSubject;
  /**
   * The ids of the nodes it waits for, each once and never its own. One may name a node the queue no
   * longer holds, which holds this one until that wait is taken away. A condition has one at most.
   */
  readonly waitsFor: readonly string[];
  /** The exit the line from each condition among `waitsFor` leaves, by that one's id, a condition removed since included; left out where it waits for none. */
  readonly exits?: Readonly<Record<string, Outcome>>;
  readonly place: NodePlace;
  /** Whether the user has started it, by its flow, a click on a page, or a run by hand; one not released is only laid out. */
  readonly released: boolean;
  /**
   * Set while the node holds its idea or mission and nothing more is to be told of it: the notification
   * of the hold was shown, or the run whose stop began it told of itself. It holds nothing back, and
   * goes once the node holds its idea or mission no more.
   */
  readonly told?: true;
}

/** The canvas's whole queue: its nodes in the order they were added in, and whether it is paused. */
export interface CanvasQueue {
  readonly paused: boolean;
  readonly nodes: readonly CanvasNode[];
}

/** The queue of a project whose canvas holds nothing yet: no node, and not paused. */
export const EMPTY_CANVAS_QUEUE: CanvasQueue = { paused: false, nodes: [] };

/** A fresh id for a node, one no other node ever held. */
export function newQueueId(): string {
  return randomUUID();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** `node` waiting for `waitsFor` in place of what it waits for, with the exits it names of those alone. */
export function withWaits({ exits, ...node }: CanvasNode, waitsFor: readonly string[]): CanvasNode {
  const named = Object.entries(exits ?? {}).filter(([id]) => waitsFor.includes(id));
  return { ...node, waitsFor, ...(named.length === 0 ? {} : { exits: Object.fromEntries(named) }) };
}

/** `queue` with every node `nodes` holds for noted as told of its hold, or, with `told` false, as not. */
export function withNodesTold(queue: CanvasQueue, nodes: (node: CanvasNode) => boolean, told: boolean): CanvasQueue {
  const noted = ({ told: _, ...node }: CanvasNode): CanvasNode => (told ? { ...node, told } : node);
  return { ...queue, nodes: queue.nodes.map((node) => (nodes(node) ? noted(node) : node)) };
}

/** What is noted of a node as its state is marked: how its run ended, the variant it was started in where that is not its kept one, why it was passed over or stopped with no end told, and the outcome a condition had. */
export interface NodeMark {
  readonly end?: QueuedEnd;
  readonly ranIn?: string;
  readonly note?: string;
  readonly outcome?: Outcome;
}

/**
 * `queue` with its node of the id `id` in `state`, noted with what `mark` holds and an `end` telling
 * nothing left out; every other node stays as it stands. What an earlier state noted goes, that its hold
 * was told of included, but for the variant its run was started in, which only waiting again drops.
 */
export function inNodeState(queue: CanvasQueue, id: string, state: ActionState, { end, ranIn, note, outcome }: NodeMark = {}): CanvasQueue {
  const marked = ({ end: _, note: __, told: ___, ranIn: before, ...node }: CanvasNode): CanvasNode => {
    const started = ranIn ?? (state === 'waiting' ? undefined : before);
    return {
      ...node,
      state,
      ...(started === undefined ? {} : { ranIn: started }),
      ...(end === undefined || Object.keys(end).length === 0 ? {} : { end }),
      ...(note === undefined ? {} : { note }),
      ...(outcome === undefined ? {} : { outcome }),
    };
  };
  return { ...queue, nodes: queue.nodes.map((node) => (node.id === id ? marked(node) : node)) };
}

/** What a stored action runs, or undefined when it is not in form. */
export function readRun(value: unknown): QueuedRun | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (value.kind === 'autoAssign') {
    return { kind: 'autoAssign' };
  }
  if (value.kind === 'condition') {
    const asks = CONDITIONS.find((each) => each === value.asks);
    return asks === undefined ? undefined : { kind: 'condition', asks };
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

/** A stored node's idea or mission, its known fields alone, or undefined when it is not in form. */
function readSubject(value: unknown): NodeSubject | undefined {
  if (!isRecord(value) || (value.kind !== 'mission' && value.kind !== 'idea') || !isFilled(value.path) || typeof value.title !== 'string') {
    return undefined;
  }
  if (value.idea === undefined) {
    return { kind: value.kind, path: value.path, title: value.title };
  }
  return value.kind === 'mission' && isFilled(value.idea) ? { kind: value.kind, path: value.path, title: value.title, idea: value.idea } : undefined;
}

/** A stored node's place, or undefined when it is not in form. */
export function readPlace(value: unknown): NodePlace | undefined {
  return isRecord(value) && Number.isFinite(value.x) && Number.isFinite(value.y) ? { x: value.x as number, y: value.y as number } : undefined;
}

/** The waits of the stored node of the id `id`, or undefined when they are not in form. */
function readWaits(value: unknown, id: string): string[] | undefined {
  return Array.isArray(value) && value.every(isFilled) && new Set(value).size === value.length && !value.includes(id) ? value : undefined;
}

/** The exits a stored node waiting for `waitsFor` names, none where it holds none, or undefined when they are not in form. */
function readExits(value: unknown, waitsFor: readonly string[]): Record<string, Outcome> | undefined {
  if (value === undefined) {
    return {};
  }
  const entries = isRecord(value) ? Object.entries(value) : [];
  const inForm = entries.every((entry): entry is [string, Outcome] => waitsFor.includes(entry[0]) && OUTCOMES.some((each) => each === entry[1]));
  return isRecord(value) && inForm ? Object.fromEntries(entries) : undefined;
}

/** The action a stored node holds, its known fields alone, or undefined when it is not in form. */
function readAction(value: Record<string, unknown>): QueuedAction | undefined {
  const { id, alternative, ranIn, note } = value;
  const state = ACTION_STATES.find((each) => each === value.state);
  const run = readRun(value.run);
  const values = readValues(value.values);
  const end = value.end === undefined ? undefined : readEnd(value.end);
  if (!isFilled(id) || state === undefined || run === undefined || values === undefined || (value.end !== undefined && end === undefined)) {
    return undefined;
  }
  if ([alternative, ranIn, note].some((each) => each !== undefined && !isFilled(each))) {
    return undefined;
  }
  const outcome = OUTCOMES.find((each) => each === value.outcome);
  if (value.outcome !== undefined && (outcome === undefined || run.kind !== 'condition' || state !== 'done')) {
    return undefined;
  }
  return {
    id,
    state,
    run,
    values,
    ...(isFilled(alternative) ? { alternative } : {}),
    ...(end === undefined ? {} : { end }),
    ...(isFilled(ranIn) ? { ranIn } : {}),
    ...(isFilled(note) ? { note } : {}),
    ...(outcome === undefined ? {} : { outcome }),
  };
}

/** The node a stored value holds, its known fields alone, or undefined when it is not in form. */
function readNode(value: unknown): CanvasNode | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const action = readAction(value);
  const subject = readSubject(value.subject);
  const place = readPlace(value.place);
  const waitsFor = action === undefined ? undefined : readWaits(value.waitsFor, action.id);
  const exits = waitsFor === undefined ? undefined : readExits(value.exits, waitsFor);
  if (action === undefined || subject === undefined || place === undefined || waitsFor === undefined || exits === undefined) {
    return undefined;
  }
  if (isCondition(action) && waitsFor.length > 1) {
    return undefined;
  }
  return withWaits({ ...action, subject, waitsFor, exits, place, released: value.released === true, ...(value.told === true ? { told: true } : {}) }, waitsFor);
}

/**
 * The queue a stored value holds, as the module's header states. Of nodes sharing an id none is kept,
 * since a wait on that id would not tell which of them it is for, and no node whose exits do not match
 * the conditions it waits for. Only where nothing is stored is the
 * queue the empty one, not paused.
 */
export function readCanvasQueue(value: unknown): CanvasQueue {
  if (value === undefined) {
    return EMPTY_CANVAS_QUEUE;
  }
  if (!isRecord(value) || !Array.isArray(value.nodes)) {
    return { paused: true, nodes: [] };
  }
  const read = value.nodes.map(readNode).filter((node) => node !== undefined);
  const held = new Map<string, number>();
  read.forEach(({ id }) => held.set(id, (held.get(id) ?? 0) + 1));
  const single = read.filter(({ id }) => held.get(id) === 1);
  // Without its exit a node would start whichever way its condition went.
  const conditions = new Map(single.map((node) => [node.id, isCondition(node)]));
  const nodes = single.filter(({ waitsFor, exits = {} }) => waitsFor.every((id) => !conditions.has(id) || conditions.get(id) === Object.hasOwn(exits, id)));
  return { paused: value.paused !== false || nodes.length < value.nodes.length, nodes };
}

/** The canvas's queue `storage` holds. */
export function storedCanvasQueue(storage: WorkspaceStorage): CanvasQueue {
  return readCanvasQueue(storage.get(CANVAS_QUEUE_KEY));
}

/**
 * Keeps `queue` in `storage`, whole, in place of the one it holds. The update is made before the
 * call returns, so a read of `storage` right after it finds the new queue.
 */
export async function keepCanvasQueue(storage: WorkspaceStorage, queue: CanvasQueue): Promise<void> {
  await storage.update(CANVAS_QUEUE_KEY, queue);
}
