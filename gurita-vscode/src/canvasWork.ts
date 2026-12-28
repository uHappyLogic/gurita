// What the canvas's queue holds back for one mission or idea, as it shows outside the queue's window:
// the count and the list of the waiting nodes for the side-bar row, and the one line of its page's status
// area, which names the next node and all it waits for (`canvasWork`). A node only laid out waits as any
// other, for its flow to be started too, and a condition, which runs nothing, is neither counted nor
// listed, though what follows it waits for it. A mission or an idea with no node waiting gives nothing here and
// shows as if there were no queue.
//
// The nodes of one idea or mission are told in the order they are to run in, as far as it can be known:
// no node ahead of one it stands behind, one that is free ahead of one that still waits, one that comes
// free by itself ahead of one only the user can let go on, and else in their turns. So a node that is due
// is always the next one told.
//
// Whether a mission or an idea is held, and by what, is told here for the side bar's bell and for the
// notification (`canvasHold`). Three things hold it, each through a node of its own: a stopped node, a
// released node that waits for nothing any more but a node the user removed, and a cause of the engine's
// on a node that is free, unless that one only waits for what comes by itself (`Hold.awaited`). Several
// can at once, since what no line joins goes on beside a stopped node. A node waiting for one that is
// held holds nothing itself, nor does one only laid out, which the user has not started. What was told of
// is noted on the node that holds (`told`), and what is still to be told of follows from that
// (`canvasHoldsToTell`).
//
// All of it is worked out from the stored queue and from the causes the engine holds nodes for, which
// stand here, in memory alone (`setHeld`), since the engine finds them again at each look. This module
// imports nothing from `vscode`.

import { subjectKey } from './canvasDue';
import { CanvasNode, CanvasQueue, NodeSubject, QueuedAction, countsAsDone, isCondition, withNodesTold } from './canvasQueue';
import { behindThese } from './canvasUpkeep';
import { named, stoppedLine, subjectName } from './canvasWords';

/** The waiting actions of one mission or idea in the words its row and its page tell them in. */
export interface QueuedWork {
  /** The slot its row's description closes on, such as `2 queued`. */
  readonly count: string;
  /** The lines its row's hover text closes on: how many wait, then each one in its order. */
  readonly list: readonly string[];
  /** The line of its page's status area. */
  readonly line: string;
}

/**
 * Why the engine does not start an action whose turn came. With `awaited` set the action only stays
 * waiting, for another mission's work or for a variant it can be queued in, and starts by itself, so it
 * does not hold its mission or idea and nobody is told.
 */
export interface Hold {
  readonly cause: string;
  readonly awaited?: true;
}

/** Why the engine holds each node whose turn came and that it cannot start for a cause of its own, by the node's id. */
let heldFor: ReadonlyMap<string, Hold> = new Map();

/** Takes the nodes `holds` names as held, each for its cause, and no other one, and tells whether that changed anything. */
export function setHeld(holds: ReadonlyMap<string, Hold>): boolean {
  const same = holds.size === heldFor.size && [...holds].every(([id, { cause, awaited }]) => heldFor.get(id)?.cause === cause && heldFor.get(id)?.awaited === awaited);
  heldFor = holds;
  return !same;
}

/** Why the engine holds the node of the id `id`, or undefined where it does not. */
export function engineHold(id: string): Hold | undefined {
  return heldFor.get(id);
}

/** The cause the engine holds the node of the id `id` for, or undefined where it does not. */
export function heldCause(id: string): string | undefined {
  return engineHold(id)?.cause;
}

/** `name` led by the state of the action it names, where that says more than that it waits too. */
function withState(name: string, { state }: Pick<QueuedAction, 'state'>): string {
  return state === 'waiting' ? name : `the ${state} ${name}`;
}

/** The nodes of `queue` that belong to the idea or mission `subject`, in their turns. */
function nodesOf({ nodes }: CanvasQueue, subject: Pick<NodeSubject, 'kind' | 'path'>): CanvasNode[] {
  return nodes.filter((node) => subjectKey(node.subject) === subjectKey(subject));
}

/** The ids `node` waits for that `queue` holds no node of. */
export function goneAhead(queue: CanvasQueue, { waitsFor }: CanvasNode): string[] {
  return waitsFor.filter((id) => queue.nodes.every((each) => each.id !== id));
}

/** The nodes `node` itself waits for that are still to be done, in the order of its waits. */
function openAhead({ nodes }: CanvasQueue, { waitsFor }: CanvasNode): CanvasNode[] {
  return waitsFor.flatMap((id) => nodes.filter((each) => each.id === id && !countsAsDone(each.state)));
}

/** Whether `node` waits for no other one: it is released, and every node it waits for counts as done. */
function isFree(queue: CanvasQueue, node: CanvasNode): boolean {
  return node.state === 'waiting' && node.released && goneAhead(queue, node).length === 0 && openAhead(queue, node).length === 0;
}

/** Whether `node` is waiting and was not started by the user yet. */
export function isLaidOut({ state, released }: CanvasNode): boolean {
  return state === 'waiting' && !released;
}

/** How soon `node` can start, less being sooner: at once, by itself once other work is done, or only once the user does something. */
function wait(queue: CanvasQueue, node: CanvasNode): 0 | 1 | 2 {
  if (isFree(queue, node)) {
    return 0;
  }
  const chain = [node, ...behindThese(queue, node.waitsFor, true)];
  return chain.some((each) => isLaidOut(each) || each.state === 'stopped' || goneAhead(queue, each).length > 0) ? 2 : 1;
}

/** `queue` with the nodes `over` holds for taken as done. */
function asIfDone(queue: CanvasQueue, over: (node: CanvasNode) => boolean): CanvasQueue {
  return { ...queue, nodes: queue.nodes.map((node) => (over(node) ? { ...node, state: 'done' } : node)) };
}

/** The waiting nodes among `own` that run something, `own` being all those of one idea or mission, in the order they are to run in. */
function inOrder(queue: CanvasQueue, own: readonly CanvasNode[]): CanvasNode[] {
  // None of them starts before the run going there ends, so what that run lets go on is free by then.
  let then = asIfDone(queue, (node) => node.state === 'running' && own.includes(node));
  let left = own.filter((node) => node.state === 'waiting' && !isCondition(node));
  const order: CanvasNode[] = [];
  while (left.length > 0) {
    const first = left.filter((node) => {
      const before = behindThese(then, node.waitsFor, true);
      return !left.some((other) => before.has(other));
    });
    // A stored queue is not checked for a circle, in which no node is first.
    const [next] = (first.length > 0 ? first : left).map((node) => ({ node, wait: wait(then, node) })).sort((a, b) => a.wait - b.wait);
    order.push(next.node);
    left = left.filter((node) => node !== next.node);
    then = asIfDone(then, (node) => node === next.node);
  }
  return order;
}

/** Several things in one sentence, the last joined by `and`. */
export const LIST = new Intl.ListFormat('en', { type: 'conjunction' });

/** Everything `next`, a waiting node, waits for: the run going on its idea or mission, the nodes that lead to it, the start of its flow, and the pause. */
export function waitsOf(queue: CanvasQueue, next: CanvasNode): string[] {
  const own = nodesOf(queue, next.subject);
  const ahead = new Set([...own.filter(({ state }) => state === 'running'), ...openAhead(queue, next)]);
  // A node laid out anywhere ahead is of the same flow, and that flow's start lets it go on.
  const laidOut = [next, ...behindThese(queue, next.waitsFor, true)].some(isLaidOut);
  return [
    ...[...ahead].map((node) => withState(own.includes(node) ? named(node) : `${named(node)} of ${subjectName(node.subject)}`, node)),
    ...(goneAhead(queue, next).length === 0 ? [] : ['an action no longer in the queue']),
    ...(laidOut ? ['its flow to be started'] : []),
    ...(queue.paused ? ['the queue to be resumed'] : []),
  ];
}

/** What the canvas's queue holds waiting for the mission or the idea `subject`, or undefined with nothing waiting there. */
export function canvasWork(queue: CanvasQueue, subject: Pick<NodeSubject, 'kind' | 'path'>): QueuedWork | undefined {
  const waiting = inOrder(queue, nodesOf(queue, subject));
  if (waiting.length === 0) {
    return undefined;
  }
  const behind = waiting.length - 1;
  const waits = waitsOf(queue, waiting[0]);
  const held = engineHold(waiting[0].id)?.cause;
  return {
    count: `${waiting.length} queued`,
    list: [`Queued actions: ${waiting.length}`, ...waiting.map((each, at) => `${at + 1}. ${named(each)}`)],
    line: [
      `Next in the queue: ${named(waiting[0])}`,
      `${behind === 0 ? 'none' : behind} behind it`,
      ...(waits.length === 0 ? [] : [`waits for ${LIST.format(waits)}`]),
      ...(held === undefined ? [] : [held]),
      ...(waits.length === 0 && held === undefined ? ['starts as soon as it can'] : []),
    ].join(' · '),
  };
}

/** The cause of a hold by a wait the user removed the other end of. */
export const NODE_GONE = 'An action it waits for is no longer in the queue';

/** What `node` holds its idea or mission by, itself with the cause, in words, or undefined where it does not. */
function holdBy(queue: CanvasQueue, node: CanvasNode): string | undefined {
  const told = (cause: string): string => `${named(node)} · ${cause}`;
  if (node.state === 'stopped') {
    return told(node.note ?? `Stopped · ${stoppedLine(node.end)}`);
  }
  if (node.state === 'waiting' && node.released && goneAhead(queue, node).length > 0 && openAhead(queue, node).length === 0) {
    return told(NODE_GONE);
  }
  const hold = isFree(queue, node) ? engineHold(node.id) : undefined;
  return hold === undefined || hold.awaited ? undefined : told(hold.cause);
}

/** What the nodes `nodes` hold their ideas or missions by, one text for each that does. */
function holdsBy(queue: CanvasQueue, nodes: readonly CanvasNode[]): string[] {
  return nodes.map((node) => holdBy(queue, node)).filter((hold) => hold !== undefined);
}

/** What holds the mission or the idea `subject` in `queue`, everything that does, or undefined where nothing does. */
export function canvasHold(queue: CanvasQueue, subject: Pick<NodeSubject, 'kind' | 'path'>): string | undefined {
  const holds = holdsBy(queue, nodesOf(queue, subject));
  return holds.length === 0 ? undefined : holds.join('; ');
}

/** A held mission or idea still to be told of: its name, and what of all that holds it was not told yet. */
export interface HeldSubject {
  readonly name: string;
  readonly hold: string;
}

/**
 * The held missions and ideas of `queue` with a hold nothing was told of yet, and `queue` with each node
 * noted as told of while it holds its own and as not once it does not. A free node the engine has not
 * looked at, as under a pause, before the first look since the project was opened, or while another node
 * of its mission runs, keeps its note, since whether it still holds is not known.
 */
export function canvasHoldsToTell(queue: CanvasQueue): { readonly held: readonly HeldSubject[]; readonly queue: CanvasQueue } {
  const untold = queue.nodes.filter((node) => node.told !== true && holdBy(queue, node) !== undefined);
  const over = new Set(
    queue.nodes.filter((node) => node.told === true && holdBy(queue, node) === undefined && !(isFree(queue, node) && engineHold(node.id) === undefined)),
  );
  if (untold.length === 0 && over.size === 0) {
    return { held: [], queue };
  }
  const held = [...new Set(untold.map(({ subject }) => subjectKey(subject)))].map((key) => {
    const nodes = untold.filter(({ subject }) => subjectKey(subject) === key);
    return { name: subjectName(nodes[0].subject), hold: holdsBy(queue, nodes).join('; ') };
  });
  return { held, queue: withNodesTold(withNodesTold(queue, (node) => over.has(node), false), (node) => untold.includes(node), true) };
}

/** The notification that tells of the held missions and ideas `held`, one or several found held together. */
export function canvasHeldMessage(held: readonly HeldSubject[]): string {
  const [{ name, hold }] = held;
  const text = held.length === 1 ? `${name} is held in the queue: ${hold}` : `${held.length} missions or ideas are held in the queue. ${held.map((each) => `${each.name}: ${each.hold}`).join('; ')}`;
  return text.endsWith('.') ? text : `${text}.`;
}
