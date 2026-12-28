// The changes that join the nodes of the canvas's queue and set them going, each a function from one
// queue to the next that keeps nothing itself. A line drawn from one node to another has the second
// wait for the first (`drawLine`). It may join any two nodes, those of one idea or mission included,
// and as many may lead to one node as the user draws. A line is cut again (`cutLine`), also one from a
// node removed since, which holds its node until then. Only a waiting node can still be told what it
// waits for, so a line to one that has started is neither drawn nor cut.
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

import { CanvasChange, onWaiting, refused, replaced } from './canvasChanges';
import { CanvasNode, CanvasQueue } from './canvasQueue';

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

/** Draws a line from the node `from` to the node `to`, which then waits for it beside all it waits for already. */
export function drawLine(queue: CanvasQueue, from: string, to: string): CanvasChange {
  const first = queue.nodes.find(({ id }) => id === from);
  if (first === undefined || queue.nodes.every(({ id }) => id !== to)) {
    return refused('notHeld');
  }
  const circle = wayBack(queue, first, to);
  if (circle !== undefined) {
    return { refusal: { reason: 'circle', circle } };
  }
  return onWaiting(queue, to, (node) =>
    node.waitsFor.includes(from) ? refused('joined') : replaced(queue, { ...node, waitsFor: [...node.waitsFor, from] }),
  );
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
    return replaced(queue, { ...node, ...(stays ? { told } : {}), waitsFor: node.waitsFor.filter((id) => id !== from) });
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
