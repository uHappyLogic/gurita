// The changes the canvas's queue takes with nobody asking for them on the canvas, each a function from
// one queue to the next that keeps nothing itself. Two set a node into the way of its idea or mission.
// A run started by hand stands as a running node directly ahead of the nodes that come next there
// (`takeHandRun`), and an action clicked while a run goes as a waiting, released one directly behind
// that run (`addBehindRun`), several in the order of their clicks. The nodes that come next then wait
// for the new one too, whether or not a line led to them, so none of them gets ahead of it, and a line
// that led to them leads through it: from the run, or from what was done before, to the new node and
// on. A line from anything still to be done stays as well, since it goes on holding its node.
//
// A condition keeps its one way in: where it still waits for something the new node does not stand for,
// the nodes that follow it wait for the new one instead. The new node itself follows on no outcome, so a
// line from a condition decided before stays on the node it leads to.
//
// No node is moved, reordered, or released by this, and no circle is closed. The new node goes to the
// free spot nearest to the run or to the next node; its turn is the last, as any added node's.
//
// Beside these the nodes of an idea go on as those of the mission made of it (`goOnAsMission`), every
// node still running as the project is opened is stopped (`stopCutOff`), and the review rounds joined
// directly behind one that left no open question are passed over (`passOverRounds`). A condition is decided
// (`decideCondition`): it is done with its outcome, and what its idea or mission holds on the way not taken
// alone is passed over, while a node both ways lead to, and any of another idea or mission, goes on once
// what it waits for counts as done. When each is
// called for is the engine's to tell. This module imports nothing from `vscode`.

import { NODE_STEP, NewNode, freePlace, nearestPlace } from './canvasChanges';
import { dueConditions, subjectKey } from './canvasDue';
import { CanvasNode, CanvasQueue, NodePlace, NodeSubject, Outcome, countsAsDone, inNodeState, isCondition, withWaits } from './canvasQueue';
import { notTakenNote } from './canvasWords';
import { isReviewRound } from './queueActions';

/** The nodes `ids` name and every one they stand behind, on through further lines, or, with `open`, through those alone that still hold: a node that counts as done is then neither given nor gone on from. */
export function behindThese({ nodes }: CanvasQueue, ids: readonly string[], open = false): Set<CanvasNode> {
  const held = new Map(nodes.map((node) => [node.id, node]));
  const found = new Set<CanvasNode>();
  const add = (id: string): void => {
    const node = held.get(id);
    if (node !== undefined && !(open && countsAsDone(node.state))) {
      found.add(node);
    }
  };
  ids.forEach(add);
  // The set grows as it is gone through.
  for (const node of found) {
    node.waitsFor.forEach(add);
  }
  return found;
}

/** Whether a node belongs to the idea or mission `subject`. */
function belongsTo(subject: Pick<NodeSubject, 'kind' | 'path'>): (node: CanvasNode) => boolean {
  const key = subjectKey(subject);
  return (node) => subjectKey(node.subject) === key;
}

/** The nodes of `among` that stand behind no node of `ahead` that still holds them. */
function first(queue: CanvasQueue, among: readonly CanvasNode[], ahead: readonly CanvasNode[]): CanvasNode[] {
  return among.filter(({ waitsFor }) => {
    const before = behindThese(queue, waitsFor, true);
    return !ahead.some((node) => before.has(node));
  });
}

/** The ids of the actions that count as done and that `next` waited for, but for one that itself stands behind any of `next`, through which no line can lead to them. */
function doneAhead(queue: CanvasQueue, next: readonly CanvasNode[]): string[] {
  const waited = new Set(next.flatMap(({ waitsFor }) => waitsFor));
  return queue.nodes
    .filter((node) => waited.has(node.id) && countsAsDone(node.state) && !isCondition(node))
    .filter(({ id }) => {
      const before = behindThese(queue, [id]);
      return !next.some((node) => before.has(node));
    })
    .map(({ id }) => id);
}

/**
 * `queue` with each of the nodes `next` waiting for the one of the id `id` in place of those `over`
 * names, but for those `left` holds for. A condition that would so get a second way in is left as it is,
 * and the waiting nodes of its idea or mission that follow it wait for that one too in its place.
 */
export function ledThrough(queue: CanvasQueue, next: readonly CanvasNode[], over: readonly string[], id: string, left: (node: CanvasNode) => boolean = () => false): CanvasQueue {
  const full = (node: CanvasNode): boolean => isCondition(node) && node.waitsFor.some((each) => !over.includes(each));
  const led = new Set(next.filter((node) => !left(node)).map((node) => node.id));
  // The set grows as it is gone through.
  for (const each of led) {
    const condition = queue.nodes.find((node) => node.id === each);
    if (condition !== undefined && full(condition)) {
      const own = belongsTo(condition.subject);
      queue.nodes.filter((node) => own(node) && node.state === 'waiting' && node.waitsFor.includes(each) && !left(node)).forEach((node) => led.add(node.id));
    }
  }
  const through = (node: CanvasNode): CanvasNode => withWaits(node, [...node.waitsFor.filter((each) => !over.includes(each)), id]);
  return { ...queue, nodes: queue.nodes.map((node) => (led.has(node.id) && !full(node) ? through(node) : node)) };
}

/**
 * `queue` with `node` added and set ahead of the nodes `next`, each of which waits for it from now on
 * in place of what it waits for itself. One of them that it already stands behind, by a line whose wait
 * is over, is left as it is, since the line would close a circle.
 */
function setInto(queue: CanvasQueue, node: CanvasNode, next: readonly CanvasNode[]): CanvasQueue {
  const before = behindThese(queue, node.waitsFor);
  const led = ledThrough(queue, next, node.waitsFor, node.id, (each) => before.has(each));
  return { ...led, nodes: [...led.nodes, node] };
}

/**
 * The free spot beside the node at `place`, after it or, with `before` set, ahead of it: directly
 * there, or, where another node stands in the way, such as the one a line leads to, below that line.
 */
function beside(queue: CanvasQueue, { x, y }: NodePlace, before = false): NodePlace {
  // Half a step off, the spot directly there is nearest, and the one below the line next to it.
  return nearestPlace(queue, { x: x + (before ? -NODE_STEP.x : NODE_STEP.x) / 2, y });
}

/**
 * `queue` with `run`, a run started by hand that is still going, standing as a running node directly
 * ahead of the nodes of its idea or mission that come next: the waiting ones, only laid out or
 * released, that stand behind no other waiting one there. Those a stopped node of that idea or mission
 * holds are left as they are, that node alone being what lets them go on. Undefined where there is none
 * for the run to keep back.
 */
export function takeHandRun(queue: CanvasQueue, run: NewNode): CanvasQueue | undefined {
  const own = queue.nodes.filter(belongsTo(run.subject));
  const waiting = own.filter(({ state }) => state === 'waiting');
  const next = first(queue, waiting, own.filter(({ state }) => state === 'waiting' || state === 'stopped'));
  if (next.length === 0) {
    return undefined;
  }
  return setInto(queue, { ...run, state: 'running', waitsFor: doneAhead(queue, next), place: beside(queue, next[0].place, true), released: true }, next);
}

/**
 * `queue` with `added`, an action clicked while a run of its idea or mission goes, waiting and released
 * directly behind that run: ahead of every node waiting there but those `ahead` names, the ones clicked
 * before it during the same run, behind the last of which it goes. A run started by hand may have no
 * node, nothing having waited for it to keep back; the added one is then only set ahead of what waits.
 */
export function addBehindRun(queue: CanvasQueue, added: NewNode, ahead: readonly string[]): CanvasQueue {
  const own = queue.nodes.filter(belongsTo(added.subject));
  const waiting = own.filter(({ state }) => state === 'waiting');
  const clicked = waiting.filter(({ id }) => ahead.includes(id));
  const last = clicked.filter((node) => !clicked.some((other) => other !== node && behindThese(queue, [other.id]).has(node)));
  const after = last.length > 0 ? last : own.filter(({ state }) => state === 'running');
  const others = waiting.filter((node) => !clicked.includes(node));
  const next = first(queue, others, others);
  const place = after.length > 0 ? beside(queue, after[0].place) : next.length > 0 ? beside(queue, next[0].place, true) : freePlace(queue, added.subject);
  const waitsFor = after.length > 0 ? after.map(({ id }) => id) : doneAhead(queue, next);
  return setInto(queue, { ...added, state: 'waiting', waitsFor, place, released: true }, next);
}

/**
 * `queue` with every node of the idea at `idea` going on as one of `mission`, the mission the idea was
 * handed over as: under its id, in its turn and its place, with every line, and with the idea's path
 * kept for what still runs on the idea. The nodes the mission has already stand beside them as they
 * are. Undefined where the idea has no node.
 */
export function goOnAsMission(queue: CanvasQueue, idea: string, mission: Pick<NodeSubject, 'path' | 'title'>): CanvasQueue | undefined {
  const own = belongsTo({ kind: 'idea', path: idea });
  if (!queue.nodes.some(own)) {
    return undefined;
  }
  const subject: NodeSubject = { kind: 'mission', path: mission.path, title: mission.title, idea };
  return { ...queue, nodes: queue.nodes.map((node) => (own(node) ? { ...node, subject } : node)) };
}

/** The note of a node whose run the editor ended with itself. */
export const CUT_OFF = 'Cut off as VS Code closed or reloaded';

/**
 * `queue` with every running node stopped, noted as cut off, or undefined where none runs. It is for
 * the moment the project is opened, when no run goes yet: a run ends with the editor, so one whose end
 * was not marked by then was cut off, whatever it had done. No run told of that stop, so it is to be
 * told of.
 */
export function stopCutOff(queue: CanvasQueue): CanvasQueue | undefined {
  if (queue.nodes.every(({ state }) => state !== 'running')) {
    return undefined;
  }
  const cutOff = ({ told: _, ...node }: CanvasNode): CanvasNode => ({ ...node, state: 'stopped', note: CUT_OFF });
  return { ...queue, nodes: queue.nodes.map((node) => (node.state === 'running' ? cutOff(node) : node)) };
}

/**
 * `queue` with the waiting review rounds joined directly behind the one of the id `id` passed over for
 * the reason `note`, and those joined directly behind them, up to the first node of the same idea or
 * mission that is none. A round that also stands behind another node there still to be done is left to
 * run, as is all behind it; what else it waits for, on another idea or mission, is not looked at.
 * `queue` itself where that node is no round or none waits so behind it.
 */
export function passOverRounds(queue: CanvasQueue, id: string, note: string): CanvasQueue {
  const round = queue.nodes.find((node) => node.id === id);
  if (round === undefined || !isReviewRound(round.run)) {
    return queue;
  }
  const own = belongsTo(round.subject);
  const rounds = queue.nodes.filter((node) => own(node) && node.state === 'waiting' && isReviewRound(node.run));
  const passed = new Set([round]);
  const goesToo = (node: CanvasNode): boolean =>
    !passed.has(node) &&
    [...passed].some((each) => node.waitsFor.includes(each.id)) &&
    [...behindThese(queue, node.waitsFor, true)].every((each) => passed.has(each) || !own(each));
  for (let found = rounds.filter(goesToo); found.length > 0; found = rounds.filter(goesToo)) {
    found.forEach((node) => passed.add(node));
  }
  passed.delete(round);
  return passed.size === 0 ? queue : { ...queue, nodes: queue.nodes.map((node) => (passed.has(node) ? { ...node, state: 'skipped', note } : node)) };
}

/** The nodes of `queue` that a line leaving the condition of the id `id` by an exit `leaves` holds for leads to, and all that stand behind them, on through further lines, whichever idea or mission they are of. */
function onWay({ nodes }: CanvasQueue, id: string, leaves: (exit: Outcome) => boolean): Set<CanvasNode> {
  const found = new Set(nodes.filter(({ exits = {} }) => Object.hasOwn(exits, id) && leaves(exits[id])));
  // The set grows as it is gone through.
  for (const each of found) {
    nodes.filter(({ waitsFor }) => waitsFor.includes(each.id)).forEach((node) => found.add(node));
  }
  return found;
}

/**
 * `queue` with the condition of the id `id` decided as `outcome`: done, and every waiting node of its
 * idea or mission that is reached from it by another exit alone passed over with a note naming it, one
 * only laid out, a further condition, and one that waits for something outside that way too included. One
 * that the exit taken leads to as well is left, its wait on what was passed over being over by that.
 */
export function decideCondition(queue: CanvasQueue, id: string, outcome: Outcome): CanvasQueue {
  const condition = queue.nodes.find((node) => node.id === id);
  if (condition === undefined) {
    return queue;
  }
  const own = belongsTo(condition.subject);
  const taken = onWay(queue, id, (exit) => exit === outcome);
  const passed = [...onWay(queue, id, (exit) => exit !== outcome)].filter((node) => own(node) && node.state === 'waiting' && !taken.has(node));
  const note = notTakenNote(condition.run, outcome);
  return passed.reduce((now, node) => inNodeState(now, node.id, 'skipped', { note }), inNodeState(queue, id, 'done', { outcome }));
}

/**
 * `queue` with every condition decided that is to be decided now, a pause aside, as `outcomeOf` tells
 * it, and then those that come next by that. One it tells no outcome of stays waiting.
 */
export function decideConditions(queue: CanvasQueue, outcomeOf: (condition: CanvasNode) => Outcome | undefined): CanvasQueue {
  const asked = new Set<string>();
  let now = queue;
  for (;;) {
    const next = dueConditions({ ...now, paused: false }).find(({ id }) => !asked.has(id));
    if (next === undefined) {
      return now;
    }
    asked.add(next.id);
    const outcome = outcomeOf(next);
    now = outcome === undefined ? now : decideCondition(now, next.id, outcome);
  }
}
