// The changes the user makes to a single node of the canvas's queue, each a function from one queue to
// the next that keeps nothing itself. A node is added, waiting and only laid out, at the place the user
// gave it or at a free one found here (`freePlace`), and any node's place is moved, which changes
// nothing that runs. Beside its place only a waiting node is changed: it is removed, or given another
// variant, other selected values, or another typed text, or, where it is a condition, another thing to
// ask. One that runs or has ended is fixed.
//
// A stopped node takes three changes, the only ways what it holds goes on: it is run again
// (`runAgain`), counted as done (`countAsDone`), or removed (`removeNode`). A done node takes none,
// so it never runs again.
//
// What is done stays until the user clears it, on one idea or mission or on the whole canvas
// (`clearDone`), and a node not recorded, which holds a text the user would lose, until it is
// dismissed by itself (`dismissNode`). The waits on a node so taken out were over and go with it. A
// wait on a removed node was not, so it stays, holding its node until the user takes it away.
//
// A change that cannot be made is refused with its reason, and the queue it was asked of stands as it
// was. No change here adds a wait, so none can close a circle: the lines between the nodes are drawn
// and cut, and a flow is started, in `canvasLines.ts`, whose refusals are named here too. What the
// queue changes by itself stands in `canvasUpkeep.ts`, which finds its nodes' places here
// (`nearestPlace`), and so do the nodes of a saved flow, which keep how they stood to each other
// (`groupPlaces`). This module imports nothing from `vscode`.

import { subjectKey } from './canvasDue';
import { CONDITIONS, CanvasNode, CanvasQueue, NodePlace, NodeSubject, countsAsDone, isClearable, withWaits } from './canvasQueue';

/**
 * Why a change was refused: `notHeld`, the queue holds no node of that id; `started`, the node to
 * change is not waiting any more; `notStopped`, the node to set going is not stopped any more;
 * `recorded`, the node to dismiss is not marked as not recorded; `nothingDone`, there is nothing to
 * clear; `noPlace`, the place is none on the surface; `noVariant`, the node runs no recipe, or the
 * variant has no name; `noCondition`, the node is no condition, or there is none of that name;
 * `noValue`, the node holds no value of a name given; `joined`, the line to draw
 * stands already; `bothWays`, the node to lead it to follows on the condition's other outcome;
 * `noExit`, the line to draw names no exit of a condition, or one of an action, which has none to name;
 * `notTaken`, the condition to lead it from was decided another way than by that exit, or passed over;
 * `oneWayIn`, the condition to lead it to has its one way in already; `notJoined`, there is no such line
 * to cut; `nothingToStart`, no waiting node of the flow is only laid out; and `circle`, the line would close one, each node of `circle` waiting for the
 * next one and the last, by that line, for the first.
 */
export type CanvasRefusal =
  | { readonly reason: 'notHeld' | 'started' | 'notStopped' | 'recorded' | 'nothingDone' | 'noPlace' | 'noVariant' | 'noCondition' | 'noValue' | 'joined' | 'bothWays' | 'noExit' | 'notTaken' | 'oneWayIn' | 'notJoined' | 'nothingToStart' }
  | { readonly reason: 'circle'; readonly circle: readonly CanvasNode[] };

/** What a change gives: the queue after it, or why it was refused. */
export type CanvasChange = { readonly queue: CanvasQueue } | { readonly refusal: CanvasRefusal };

/** A node to add: its id a fresh one (`newQueueId`), on its idea or mission, with what it runs or, for a condition, what it asks and no value. */
export type NewNode = Pick<CanvasNode, 'id' | 'subject' | 'run' | 'values' | 'alternative'>;

/** How far apart, from corner to corner, two nodes stand that the extension places beside or beneath each other, a node's own size and a gap for the lines included. */
export const NODE_STEP: NodePlace = { x: 260, y: 140 };

/** The refusal for `reason`, which needs nothing told beside it. */
export function refused(reason: Exclude<CanvasRefusal['reason'], 'circle'>): CanvasChange {
  return { refusal: { reason } };
}

function isPlace({ x, y }: NodePlace): boolean {
  return Number.isFinite(x) && Number.isFinite(y);
}

/** The change `change` makes to the node of the id `id`, refused when the queue does not hold it. */
function onNode(queue: CanvasQueue, id: string, change: (node: CanvasNode) => CanvasChange): CanvasChange {
  const node = queue.nodes.find((each) => each.id === id);
  return node === undefined ? refused('notHeld') : change(node);
}

/** The change `change` makes to the node of the id `id`, refused when it is not a waiting one. */
export function onWaiting(queue: CanvasQueue, id: string, change: (node: CanvasNode) => CanvasChange): CanvasChange {
  return onNode(queue, id, (node) => (node.state === 'waiting' ? change(node) : refused('started')));
}

/** The change `change` makes to the node of the id `id`, refused when it is not a stopped one. */
function onStopped(queue: CanvasQueue, id: string, change: (node: CanvasNode) => CanvasChange): CanvasChange {
  return onNode(queue, id, (node) => (node.state === 'stopped' ? change(node) : refused('notStopped')));
}

/** `queue` with `node` standing in the turn of the one of its id. */
export function replaced(queue: CanvasQueue, node: CanvasNode): CanvasChange {
  return { queue: { ...queue, nodes: queue.nodes.map((each) => (each.id === node.id ? node : each)) } };
}

/** `queue` without the nodes `out` holds for, each one that counts as done, and without every wait on them, which was over; so nothing comes due or is held by it. */
function cleared(queue: CanvasQueue, out: (node: CanvasNode) => boolean): CanvasQueue {
  const gone = new Set(queue.nodes.filter(out).map(({ id }) => id));
  const kept = queue.nodes.filter(({ id }) => !gone.has(id));
  return { ...queue, nodes: kept.map((node) => withWaits(node, node.waitsFor.filter((id) => !gone.has(id)))) };
}

/** The place to the right of a node at `place` on which a new node covers no other: the first free spot from that height on down. */
export function placeAfter({ nodes }: Pick<CanvasQueue, 'nodes'>, { x: left, y: top }: NodePlace): NodePlace {
  const x = left + NODE_STEP.x;
  // From the top down, so that a spot moved beneath one node is never again covered by one looked at before.
  const inTheWay = nodes.map(({ place }) => place).filter((place) => Math.abs(place.x - x) < NODE_STEP.x).sort((a, b) => a.y - b.y);
  return { x, y: inTheWay.reduce((y, place) => (Math.abs(place.y - y) < NODE_STEP.y ? place.y + NODE_STEP.y : y), top) };
}

/**
 * A place on which a new node of `subject` covers no other: beside the last added node of that idea or
 * mission, to its right, or, where it has none, at the left edge of what the canvas holds; there the
 * first free spot from that height on down, and for one with no node beneath everything.
 */
export function freePlace({ nodes }: CanvasQueue, subject: Pick<NodeSubject, 'kind' | 'path'>): NodePlace {
  if (nodes.length === 0) {
    return { x: 0, y: 0 };
  }
  const last = nodes.filter((each) => subjectKey(each.subject) === subjectKey(subject)).at(-1);
  if (last === undefined) {
    return { x: Math.min(...nodes.map(({ place }) => place.x)), y: Math.max(...nodes.map(({ place }) => place.y)) + NODE_STEP.y };
  }
  return placeAfter({ nodes }, last.place);
}

/** Whether a node standing at `one` and one at `other` would cover each other; a drag leaves broken numbers, whose rounding is not to count. */
function covers(one: NodePlace, other: NodePlace): boolean {
  return NODE_STEP.x - Math.abs(one.x - other.x) > 0.001 && NODE_STEP.y - Math.abs(one.y - other.y) > 0.001;
}

/** The place nearest to `wanted` on which a node covers none standing at `places`, of two as near the lower one. */
function nearestClear(places: readonly NodePlace[], wanted: NodePlace): NodePlace {
  // The nearest free spot is the wanted one or lies, in one direction or both, just clear of a node.
  const xs = new Set([wanted.x, ...places.flatMap(({ x }) => [x + NODE_STEP.x, x - NODE_STEP.x])]);
  const ys = [...new Set([wanted.y, ...places.flatMap(({ y }) => [y + NODE_STEP.y, y - NODE_STEP.y])])].sort((a, b) => b - a);
  const distance = ({ x, y }: NodePlace): number => Math.round(Math.hypot(x - wanted.x, y - wanted.y));
  // Beneath everything there is always one.
  let nearest: NodePlace = { x: wanted.x, y: places.reduce((y, place) => Math.max(y, place.y + NODE_STEP.y), wanted.y) };
  let least = distance(nearest);
  for (const y of ys) {
    if (distance({ x: wanted.x, y }) >= least) {
      continue;
    }
    for (const x of xs) {
      if (distance({ x, y }) < least && !places.some((place) => covers(place, { x, y }))) {
        nearest = { x, y };
        least = distance(nearest);
      }
    }
  }
  return nearest;
}

/** The place nearest to `wanted` on which a new node covers no other, of two as near the lower one. */
export function nearestPlace({ nodes }: CanvasQueue, wanted: NodePlace): NodePlace {
  return nearestClear(nodes.map(({ place }) => place), wanted);
}

/**
 * The places of new nodes of `subject` that are to stand to each other as those of `stood` do and to cover
 * no other: the nearest ones to where the first of them would stand at `first`, or, where that is not
 * given, to where a single new node would be placed (`freePlace`).
 */
export function groupPlaces(queue: CanvasQueue, stood: readonly NodePlace[], subject: Pick<NodeSubject, 'kind' | 'path'>, first?: NodePlace): NodePlace[] {
  const corner = { x: Math.min(...stood.map(({ x }) => x)), y: Math.min(...stood.map(({ y }) => y)) };
  const shape = stood.map(({ x, y }) => ({ x: x - corner.x, y: y - corner.y }));
  const wanted = first === undefined ? freePlace(queue, subject) : { x: first.x - shape[0].x, y: first.y - shape[0].y };
  // A node of the group covers one standing just where the group's corner would cover that one moved back by the node's own offset.
  const inTheWay = queue.nodes.flatMap(({ place }) => shape.map(({ x, y }) => ({ x: place.x - x, y: place.y - y })));
  const at = nearestClear(inTheWay, wanted);
  return shape.map(({ x, y }) => ({ x: at.x + x, y: at.y + y }));
}

/** Adds `added`, waiting for nothing and only laid out, at `place`, or at a free one where none is given; its turn is the last. */
export function addNode(queue: CanvasQueue, added: NewNode, place: NodePlace = freePlace(queue, added.subject)): CanvasChange {
  if (!isPlace(place)) {
    return refused('noPlace');
  }
  return { queue: { ...queue, nodes: [...queue.nodes, { ...added, state: 'waiting', waitsFor: [], place, released: false }] } };
}

/** Has the node, whatever its state, stand at `place`; its turn and all else of it stay. */
export function moveNode(queue: CanvasQueue, id: string, place: NodePlace): CanvasChange {
  return onNode(queue, id, (node) => (isPlace(place) ? replaced(queue, { ...node, place }) : refused('noPlace')));
}

/** Takes the waiting or stopped node out; a node that waits for it keeps that wait, and is held by it until the user takes it away. */
export function removeNode(queue: CanvasQueue, id: string): CanvasChange {
  return onNode(queue, id, ({ state }) =>
    state === 'waiting' || state === 'stopped' ? { queue: { ...queue, nodes: queue.nodes.filter((each) => each.id !== id) } } : refused('started'),
  );
}

/** Has the waiting node run its recipe in the variant named `variant`. */
export function changeVariant(queue: CanvasQueue, id: string, variant: string): CanvasChange {
  return onWaiting(queue, id, (node) =>
    node.run.kind === 'recipe' && variant.trim() !== '' ? replaced(queue, { ...node, run: { ...node.run, variant } }) : refused('noVariant'),
  );
}

/** Has the waiting condition ask what `asks` names, the lines from its exits staying. */
export function changeCondition(queue: CanvasQueue, id: string, asks: string): CanvasChange {
  const condition = CONDITIONS.find((each) => each === asks);
  return onWaiting(queue, id, (node) =>
    node.run.kind === 'condition' && condition !== undefined ? replaced(queue, { ...node, run: { ...node.run, asks: condition } }) : refused('noCondition'),
  );
}

/**
 * Puts the values picked in `selected` in the place of the waiting node's own of those names, its
 * others kept, with `alternative` what the alternative it then names says; the text noted for the one
 * before goes in any case, since it may tell of another alternative.
 */
export function changeSelected(queue: CanvasQueue, id: string, selected: Readonly<Record<string, string>>, alternative?: string): CanvasChange {
  return onWaiting(queue, id, ({ alternative: _, ...node }) => {
    if (!Object.keys(selected).every((name) => Object.hasOwn(node.values, name))) {
      return refused('noValue');
    }
    return replaced(queue, { ...node, values: { ...node.values, ...selected }, ...(alternative === undefined ? {} : { alternative }) });
  });
}

/** Puts `text`, exactly as typed, in the place of the waiting node's value named `name`, all else of it kept. */
export function changeText(queue: CanvasQueue, id: string, name: string, text: string): CanvasChange {
  return onWaiting(queue, id, (node) =>
    Object.hasOwn(node.values, name) ? replaced(queue, { ...node, values: { ...node.values, [name]: text } }) : refused('noValue'),
  );
}

/**
 * Has the stopped node wait to be started anew, from its first line, released, since the user sets it
 * going by this. It keeps its waits on nodes that count as done, whose lines show what it came after,
 * and loses every other, one on a node removed since included: it had started already, so nothing but
 * a pause or a run going is to hold it. That its stop was told of goes, so that a new hold is told anew.
 */
export function runAgain(queue: CanvasQueue, id: string): CanvasChange {
  return onStopped(queue, id, ({ end: _, ranIn: __, note: ___, told: ____, ...node }) => {
    const done = new Set(queue.nodes.filter(({ state }) => countsAsDone(state)).map((each) => each.id));
    return replaced(queue, withWaits({ ...node, state: 'waiting', released: true }, node.waitsFor.filter((each) => done.has(each))));
  });
}

/** Marks the stopped node done, so every wait on it is over. */
export function countAsDone(queue: CanvasQueue, id: string): CanvasChange {
  return onStopped(queue, id, ({ end: _, note: __, told: ___, ...node }) => replaced(queue, { ...node, state: 'done' }));
}

/** Takes every done node out, of `subject` alone where one is given, with the waits on them; what is still to be done, or was not recorded, stays. */
export function clearDone(queue: CanvasQueue, subject?: Pick<NodeSubject, 'kind' | 'path'>): CanvasChange {
  const out = (node: CanvasNode): boolean => isClearable(node.state) && (subject === undefined || subjectKey(node.subject) === subjectKey(subject));
  return queue.nodes.some(out) ? { queue: cleared(queue, out) } : refused('nothingDone');
}

/** Takes the node not recorded out with the text it kept and every wait on it. */
export function dismissNode(queue: CanvasQueue, id: string): CanvasChange {
  return onNode(queue, id, (node) => (node.state === 'notRecorded' ? { queue: cleared(queue, (each) => each === node) } : refused('recorded')));
}
