// The changes that join the nodes of the canvas's queue and set them going, each a function from one
// queue to the next that keeps nothing itself. A line drawn from one node to another has the second
// wait for the first (`drawLine`). It may join any two nodes, those of one idea or mission included,
// and as many may lead to one node as the user draws. A line is cut again (`cutLine`), also one from a
// node removed since, which holds its node until then. The next node behind another is added with the
// line that joins the two (`addBehind`), or in the place of one not recorded, whose text it is given
// (`addInPlace`). A saved flow is put on an idea or a mission whole (`addFlow`): new nodes with the lines
// between them alone, joined to nothing that stands there. Only a waiting node can still be told what it
// waits for, so a line to one that has started is neither drawn nor cut.
//
// A condition has two exits, one for each outcome, and a line drawn from it names the one it leaves
// (`exits`), while a line from an action names none. Any number of lines leave one exit, but a node follows
// on one outcome of a condition alone, since on both it would follow whichever way that one goes. A
// condition itself takes one line in, from the node whose outcome it asks about. Once it is decided, or
// passed over, a line leaves it by the exit taken alone, since what stands on the other way is passed over
// as it is decided and never after.
//
// Every flow only leads onward: a line that would close a circle is refused with the nodes of the
// circle, for the user to be told. The circle is looked for over all lines, whatever the states of the
// nodes, so the lines standing on the canvas never lead back.
//
// A flow is all nodes joined by lines, in whichever direction these lead (`flowOf`). Starting it
// (`startFlow`) releases the nodes it holds at that moment and no other. The release is kept on each
// node and no line changes it: a node that comes into a started flow later is only laid out until the
// flow is started again, and a released one stays so in whatever flow it comes to stand. This module
// imports nothing from `vscode`.

import { CanvasChange, NewNode, addNode, groupPlaces, onWaiting, placeAfter, refused, replaced } from './canvasChanges';
import { subjectKey } from './canvasDue';
import { CanvasNode, CanvasQueue, NodePlace, NodeSubject, Outcome, countsAsDone, isCondition, withWaits } from './canvasQueue';
import { behindThese, ledThrough } from './canvasUpkeep';
import type { SavedFlow } from './savedFlows';

/**
 * The shortest way against the lines of `queue` from `from` to the node of the id `to`, both included,
 * each node of it waiting for the next one, or undefined when there is none; from a node to itself it
 * is that node alone.
 */
function wayBack({ nodes }: CanvasQueue, from: CanvasNode, to: string): CanvasNode[] | undefined {
  const held = new Map(nodes.map((node) => [node.id, node]));
  const seen = new Set([from.id]);
  const ways: CanvasNode[][] = [[from]];
  // The list grows as it is gone through, the shorter ways always ahead of the longer ones.
  for (const way of ways) {
    const last = way[way.length - 1];
    if (last.id === to) {
      return way;
    }
    for (const id of last.waitsFor) {
      const next = held.get(id);
      if (next !== undefined && !seen.has(id)) {
        seen.add(id);
        ways.push([...way, next]);
      }
    }
  }
  return undefined;
}

/**
 * Whether no line can leave `node` by the exit of the outcome `exit` any more: a condition decided went on
 * by the other one alone, and one passed over by neither. An action's one exit, given as none, never closes.
 */
export function isExitClosed(node: Pick<CanvasNode, 'state' | 'outcome'>, exit: Outcome | undefined): boolean {
  return countsAsDone(node.state) && node.outcome !== exit;
}

/**
 * Draws a line from the node `from` to the node `to`, which then waits for it beside all it waits for
 * already; from a condition it leaves the exit of the outcome `exit`, on which `to` then follows.
 */
export function drawLine(queue: CanvasQueue, from: string, to: string, exit?: Outcome): CanvasChange {
  const first = queue.nodes.find(({ id }) => id === from);
  if (first === undefined || queue.nodes.every(({ id }) => id !== to)) {
    return refused('notHeld');
  }
  if (isCondition(first) !== (exit !== undefined)) {
    return refused('noExit');
  }
  const circle = wayBack(queue, first, to);
  if (circle !== undefined) {
    return { refusal: { reason: 'circle', circle } };
  }
  return onWaiting(queue, to, (node) => {
    if (node.waitsFor.includes(from)) {
      return refused(node.exits?.[from] === exit ? 'joined' : 'bothWays');
    }
    if (isExitClosed(first, exit)) {
      return refused('notTaken');
    }
    if (isCondition(node) && node.waitsFor.length > 0) {
      return refused('oneWayIn');
    }
    return replaced(queue, { ...node, waitsFor: [...node.waitsFor, from], ...(exit === undefined ? {} : { exits: { ...node.exits, [from]: exit } }) });
  });
}

/**
 * Adds `added` as the next node behind the one of the id `behind`: waiting for it by a line, which leaves
 * a condition by the exit of the outcome `exit`, only laid out, at the first free spot to its right, and
 * on the idea or mission that one stands for by now, whatever `added` names. Where the queue does not hold
 * that one any more, or the condition it is went another way meanwhile, it is added with no line, since what
 * was asked for it, a typed text above all, would be lost by a refusal.
 */
export function addBehind(queue: CanvasQueue, added: NewNode, behind: string, exit?: Outcome): CanvasChange {
  const ahead = queue.nodes.find(({ id }) => id === behind);
  if (ahead === undefined) {
    return addNode(queue, added);
  }
  const changed = addNode(queue, { ...added, subject: ahead.subject }, placeAfter(queue, ahead.place));
  if ('refusal' in changed) {
    return changed;
  }
  const joined = drawLine(changed.queue, behind, added.id, exit);
  return 'refusal' in joined && joined.refusal.reason === 'notTaken' ? changed : joined;
}

/**
 * Adds `added` as `addBehind` does behind the node not recorded of the id `behind`, and in its place
 * for what still waits there: the waiting nodes of the same idea or mission that come next behind that
 * one, also past others done since, wait for the new one, a line straight from that one leading through
 * it. The new node waits for that one alone, which none of these leads to, so no circle closes.
 */
export function addInPlace(queue: CanvasQueue, added: NewNode, behind: string): CanvasChange {
  const changed = addBehind(queue, added, behind);
  const ahead = queue.nodes.find(({ id }) => id === behind);
  if ('refusal' in changed || ahead === undefined) {
    return changed;
  }
  const waiting = queue.nodes.filter((node) => {
    return node.state === 'waiting' && subjectKey(node.subject) === subjectKey(ahead.subject) && behindThese(queue, node.waitsFor).has(ahead);
  });
  const next = waiting.filter((node) => !waiting.some((other) => behindThese(queue, node.waitsFor).has(other)));
  return { queue: ledThrough(changed.queue, next, [behind], added.id) };
}

/**
 * Adds every node of the saved flow `flow` for `subject`, in the flow's order and with its lines, each only
 * laid out, `ids` holding a fresh id for each. The nodes stand to each other as they were saved, the first
 * one at `first` where that is given, as near to it as they cover no other. None is joined to a node standing
 * already, and none tells where it came from. An action on an idea runs, on a mission, on the idea that the
 * nodes standing there name as the one it was made of.
 */
export function addFlow(queue: CanvasQueue, { nodes, lines }: Omit<SavedFlow, 'name'>, ids: readonly string[], subject: NodeSubject, first?: NodePlace): CanvasChange {
  const idea = subject.idea ?? queue.nodes.find((node) => subjectKey(node.subject) === subjectKey(subject) && node.subject.idea !== undefined)?.subject.idea;
  const on: NodeSubject = { ...subject, ...(idea === undefined ? {} : { idea }) };
  const places = groupPlaces(queue, nodes.map(({ place }) => place), on, first);
  const added = nodes.reduce<CanvasChange>(
    (changed, { run }, at) => ('refusal' in changed ? changed : addNode(changed.queue, { id: ids[at], subject: on, run, values: {} }, places[at])),
    { queue },
  );
  return lines.reduce((changed, { from, to, exit }) => ('refusal' in changed ? changed : drawLine(changed.queue, ids[from], ids[to], exit)), added);
}

/**
 * Cuts the line from `from`, which the queue need not hold any more, to the node `to`, which then waits
 * only for what else leads to it. Cut from a node removed since, it ends the hold the user may have been
 * told of, so whatever holds the node next is to be told anew.
 */
export function cutLine(queue: CanvasQueue, from: string, to: string): CanvasChange {
  return onWaiting(queue, to, ({ told, ...node }) => {
    if (!node.waitsFor.includes(from)) {
      return refused('notJoined');
    }
    const stays = told === true && queue.nodes.some(({ id }) => id === from);
    return replaced(queue, withWaits({ ...node, ...(stays ? { told } : {}) }, node.waitsFor.filter((id) => id !== from)));
  });
}

/**
 * The flow the node of the id `id` stands in, itself included, in the order the nodes were added in;
 * none where the queue does not hold it. Nodes waiting for one same node the queue does not hold are
 * not joined by that.
 */
export function flowOf({ nodes }: CanvasQueue, id: string): CanvasNode[] {
  const joined = new Map(nodes.map((node) => [node.id, new Set<string>()]));
  for (const node of nodes) {
    for (const waited of node.waitsFor) {
      joined.get(waited)?.add(node.id);
      if (joined.has(waited)) {
        joined.get(node.id)?.add(waited);
      }
    }
  }
  const flow = new Set(joined.has(id) ? [id] : []);
  // The set grows as it is gone through, until no line leads out of it.
  for (const each of flow) {
    joined.get(each)?.forEach((next) => flow.add(next));
  }
  return nodes.filter((node) => flow.has(node.id));
}

/** Starts the flow the node of the id `id` stands in: releases every waiting node it holds now, refused when none of them is only laid out. */
export function startFlow(queue: CanvasQueue, id: string): CanvasChange {
  const flow = flowOf(queue, id);
  if (flow.length === 0) {
    return refused('notHeld');
  }
  const laidOut = new Set(flow.filter(({ state, released }) => state === 'waiting' && !released));
  if (laidOut.size === 0) {
    return refused('nothingToStart');
  }
  return { queue: { ...queue, nodes: queue.nodes.map((node) => (laidOut.has(node) ? { ...node, released: true } : node)) } };
}
