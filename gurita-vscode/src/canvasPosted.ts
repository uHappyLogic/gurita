// What the canvas's page is posted, worked out from the canvas's queue as it stands: every node, every
// line, and every flow, and whether anything can be cleared. The page knows nothing of its own, so all
// it shows of them is worded here, with the words `canvasWords.ts` has for an action.
//
// A node carries its action's name, its state, the title of its idea or mission, its shortened subject,
// and the line following its state: the variant's name while it waits, or what keeps it from starting
// where the engine holds it or a node it waits for was removed, the task in flight while it runs, and how
// it ended afterwards. All of it stands uncut in the hover text, with the variant's lines, the typed text,
// and everything a waiting node waits for. A line is a wait, told by the two nodes it joins and by how far
// the work has come along it, which follows from the node it leads from alone. A wait on a node removed
// since is posted as a line too, one from an id no posted node carries, since it holds its node until the
// user cuts it. A flow is all nodes joined by lines, and each node stands in exactly one.
// A node whose mission is finished says so, for the page to offer that mission's window.
//
// Why a change of the canvas was refused is worded here too (`canvasRefusalText`). This module imports
// nothing from `vscode`: the window hands it the recipes and what it knows of each run.

import type { CanvasRefusal } from './canvasChanges';
import { subjectKey } from './canvasDue';
import { flowOf } from './canvasLines';
import { ActionState, CanvasNode, CanvasQueue, NodePlace, NodeSubject, SubjectKind, isClearable } from './canvasQueue';
import { RunFacts, actionName, hoverOf, lineOf, named, subjectName, subjectOf } from './canvasWords';
import { LIST, NODE_GONE, goneAhead, isLaidOut, waitsOf } from './canvasWork';
import type { Recipe } from './recipes';

/** What the canvas is worded from beside its queue. */
export interface CanvasFacts {
  /** The recipes as merged now, undefined when they could not be read. */
  readonly recipes: readonly Recipe[] | undefined;
  /** The run going on the idea or mission `subject`, undefined while none is known. */
  run(subject: NodeSubject): RunFacts | undefined;
  /** Why the engine holds the waiting node of the id `id` though its turn came, undefined where it does not. */
  held(id: string): string | undefined;
  /** Whether the mission `subject` was removed by its finish, so that it has a finished mission's window. */
  finished(subject: NodeSubject): boolean;
}

/** One node as the page shows it. */
export interface PostedNode {
  readonly id: string;
  readonly place: NodePlace;
  /** Its idea or mission, whose nodes are told by the same kind and path, whatever title each noted. */
  readonly kind: SubjectKind;
  readonly path: string;
  readonly title: string;
  readonly name: string;
  readonly state: ActionState;
  /** Set on a waiting node the user has not started yet. */
  readonly laidOut?: true;
  /** Set while a task of the running node waits for the user; its state stays `running`, as the queue treats it. */
  readonly waitsForUser?: true;
  /** Set on a node whose mission is finished, the window of which it can open. */
  readonly finished?: true;
  readonly subject?: string;
  /** The line following the state; beside a clock, the task in flight. Left out where there is nothing to say. */
  readonly line?: string;
  /** When the going run started, in whole seconds since the Unix epoch, which the page's clock counts from. */
  readonly started?: number;
  readonly hover: string;
}

/**
 * How far the work has come along a line, by the node it leads from: `waiting`, that one is still to
 * run; `running`, it runs; `stopped`, the work stopped there; `done`, it was done and the work went on;
 * `passedOver`, it was passed over without a run, so the wait is over though no work came along; and
 * `gone`, it was removed, and the line holds the node it leads to until it is cut.
 */
export type LineProgress = 'waiting' | 'running' | 'stopped' | 'done' | 'passedOver' | 'gone';

/** One line as the page shows it, by the ids of its nodes: `to` waits for `from`, which names no posted node where the line is `gone`. */
export interface PostedLine {
  readonly from: string;
  readonly to: string;
  readonly progress: LineProgress;
}

/** One flow: the ids of its nodes, in the order they were added in, and whether it holds any the user has not started yet. */
export interface PostedFlow {
  readonly nodes: readonly string[];
  readonly toStart: boolean;
}

/** The whole canvas as its page is posted it. */
export interface PostedCanvas {
  readonly paused: boolean;
  /** Whether clearing everything done would take anything out. */
  readonly clearable: boolean;
  readonly nodes: readonly PostedNode[];
  readonly lines: readonly PostedLine[];
  readonly flows: readonly PostedFlow[];
}

/** How far the work has come along a line that leads from a node in each state. */
const PROGRESS: Readonly<Record<ActionState, LineProgress>> = {
  waiting: 'waiting',
  running: 'running',
  stopped: 'stopped',
  done: 'done',
  skipped: 'passedOver',
  notRecorded: 'passedOver',
};

/** `node` as the page shows it. */
function postedNode(queue: CanvasQueue, node: CanvasNode, facts: CanvasFacts): PostedNode {
  const { id, place, subject: of, state } = node;
  const waiting = state === 'waiting';
  const run = state === 'running' ? facts.run(of) : undefined;
  const held = waiting ? facts.held(id) ?? (goneAhead(queue, node).length > 0 ? NODE_GONE : undefined) : undefined;
  const title = subjectName(of);
  const subject = subjectOf(node);
  const line = lineOf(node, run, held);
  const waits = waiting ? waitsOf(queue, node) : [];
  return {
    id,
    place,
    kind: of.kind,
    path: of.path,
    title,
    name: actionName(node.run),
    state,
    ...(isLaidOut(node) ? { laidOut: true } : {}),
    ...(run?.waits === undefined ? {} : { waitsForUser: run.waits }),
    ...(facts.finished(of) ? { finished: true } : {}),
    ...(subject === undefined ? {} : { subject }),
    ...(line === undefined ? {} : { line }),
    ...(run === undefined ? {} : { started: run.started }),
    hover: hoverOf(node, { title, told: waiting ? held : line, wait: waits.length === 0 ? undefined : `Waits for ${LIST.format(waits)}` }, facts.recipes),
  };
}

/** Every line of `queue`, in the order of the nodes they lead to. */
function postedLines({ nodes }: CanvasQueue): PostedLine[] {
  const states = new Map(nodes.map(({ id, state }) => [id, state]));
  return nodes.flatMap(({ id: to, waitsFor }) =>
    waitsFor.map((from) => {
      const state = states.get(from);
      return { from, to, progress: state === undefined ? 'gone' : PROGRESS[state] };
    }),
  );
}

/** Every flow of `queue`, in the order of their first added nodes; a node no line joins is one by itself. */
function postedFlows(queue: CanvasQueue): PostedFlow[] {
  const told = new Set<string>();
  return queue.nodes.flatMap(({ id }) => {
    if (told.has(id)) {
      return [];
    }
    const flow = flowOf(queue, id);
    flow.forEach((node) => told.add(node.id));
    return [{ nodes: flow.map((node) => node.id), toStart: flow.some(isLaidOut) }];
  });
}

/** `queue` as the canvas's page is posted it, its nodes in the order they were added in. */
export function postedCanvas(queue: CanvasQueue, facts: CanvasFacts): PostedCanvas {
  return {
    paused: queue.paused,
    clearable: queue.nodes.some(({ state }) => isClearable(state)),
    nodes: queue.nodes.map((node) => postedNode(queue, node, facts)),
    lines: postedLines(queue),
    flows: postedFlows(queue),
  };
}

/** `node` as the user is told of it: its name with its subject and its idea or mission, and, where `queue` holds others there told by the same words, which of them it is in the order they were added in. */
export function nodeName({ nodes }: CanvasQueue, node: CanvasNode): string {
  const name = named(node);
  const alike = nodes.filter((each) => subjectKey(each.subject) === subjectKey(node.subject) && named(each) === name);
  const which = alike.length > 1 ? ` (number ${alike.findIndex(({ id }) => id === node.id) + 1} added)` : '';
  return `${name}${which} of ${subjectName(node.subject)}`;
}

/** The refusal of a line that would close `circle`, each node of which waits for the next one, and the last would, by that line, for the first. */
function circleText(queue: CanvasQueue, circle: readonly CanvasNode[]): string {
  const names = circle.map((node) => nodeName(queue, node));
  const last = names[names.length - 1];
  if (names.length === 1) {
    return `the line would lead back. ${last} would wait for itself.`;
  }
  const waits = names.slice(0, -1).map((name, at) => `${name}${at === 0 ? ' waits' : ''} for ${names[at + 1]}`);
  return `the line would lead back. ${waits.join(', ')}, and ${last} would wait for ${names[0]}.`;
}

/**
 * Why a change of `queue` was refused, in words for the user, `gone` standing for one that named what
 * the queue no longer holds. A circle names each of its nodes with its idea or mission.
 */
export function canvasRefusalText(queue: CanvasQueue, refusal: CanvasRefusal, gone: string): string {
  switch (refusal.reason) {
    case 'notHeld':
      return gone;
    case 'started':
      return 'the action is not waiting any more.';
    case 'notStopped':
      return 'the action is not stopped any more.';
    case 'recorded':
      return 'the action is not marked as not recorded.';
    case 'nothingDone':
      return 'nothing there is done.';
    case 'noPlace':
      return 'the canvas has no such place.';
    case 'noVariant':
      return 'the action runs in no such variant.';
    case 'noValue':
      return 'the action holds no such value.';
    case 'joined':
      return 'the line stands already.';
    case 'notJoined':
      return 'the line does not stand any more.';
    case 'nothingToStart':
      return 'its flow holds no action still to be started.';
    case 'circle':
      return circleText(queue, refusal.circle);
  }
}
