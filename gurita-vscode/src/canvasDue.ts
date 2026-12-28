// The canvas's rule for which waiting nodes are due, worked out from its queue as it stands and
// nothing else. A node is free once it is released and every node it waits for counts as done,
// whichever idea or mission those belong to. The nodes of one idea or mission run one after another:
// none of them is due while another runs, and of several free at the same moment only the one added
// first is, which an earlier-added one that is not free does not keep back. Ideas and missions are
// otherwise independent, and any number of them have a node due at once. A paused queue has none.
//
// What a stopped node holds follows from the same rule: it never counts as done by itself, so no node
// waiting for it comes due, nor one waiting for a node it holds, on through further waits, while a
// node of the same idea or mission that no line joins to it goes on. The same goes for a wait on a
// node the queue does not hold. A node passed over without a run counts as done.
//
// A condition runs nothing, so it is never due, takes no turn from an action, and holds what stands on
// either of its ways as long as it waits. When it is to be decided follows from the same rule and is told
// apart (`dueConditions`).
//
// Whether the whole queue is done is told here too (`isCanvasQueueDone`). This module imports nothing
// from `vscode`.

import { CanvasNode, CanvasQueue, NodeSubject, countsAsDone, isCondition } from './canvasQueue';

/** What tells one idea or mission from every other; its title is only noted and may differ from node to node. */
export function subjectKey({ kind, path }: Pick<NodeSubject, 'kind' | 'path'>): string {
  return `${kind}:${path}`;
}

/** The waiting nodes of `queue` that are to start now, at most one of each idea or mission, in the order they were added in. */
export function dueNodes({ paused, nodes }: CanvasQueue): CanvasNode[] {
  if (paused) {
    return [];
  }
  const done = new Set(nodes.filter(({ state }) => countsAsDone(state)).map(({ id }) => id));
  const taken = new Set(nodes.filter(({ state }) => state === 'running').map(({ subject }) => subjectKey(subject)));
  return nodes.filter((node) => {
    const { state, released, waitsFor, subject } = node;
    const key = subjectKey(subject);
    if (isCondition(node) || state !== 'waiting' || !released || taken.has(key) || !waitsFor.every((id) => done.has(id))) {
      return false;
    }
    taken.add(key);
    return true;
  });
}

/**
 * The conditions of `queue` that are to be decided now, in the order they were added in: the released
 * ones whose one way in, where they have one, counts as done, none while a node of their idea or mission
 * runs, which may still change what they ask about.
 */
export function dueConditions({ paused, nodes }: CanvasQueue): CanvasNode[] {
  if (paused) {
    return [];
  }
  const done = new Set(nodes.filter(({ state }) => countsAsDone(state)).map(({ id }) => id));
  const running = new Set(nodes.filter(({ state }) => state === 'running').map(({ subject }) => subjectKey(subject)));
  return nodes.filter((node) => isCondition(node) && node.state === 'waiting' && node.released && !running.has(subjectKey(node.subject)) && node.waitsFor.every((id) => done.has(id)));
}

/**
 * Whether the whole of `queue` is done: every node of it counts as done, so none waits, one only laid
 * out included, runs, or is stopped, and at least one action was done and not passed over, so that a
 * queue nothing ran in is not, whatever conditions were decided in it.
 */
export function isCanvasQueueDone({ nodes }: CanvasQueue): boolean {
  return nodes.every(({ state }) => countsAsDone(state)) && nodes.some((node) => node.state === 'done' && !isCondition(node));
}
