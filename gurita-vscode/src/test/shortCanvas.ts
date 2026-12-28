import { ActionState, CanvasNode, CanvasQueue, Outcome } from '../canvasQueue';

// Canvas queues written short for the tests of their rules: `canvasOf('a1:done b1 a2>a1,b1 a3?')` is
// four nodes in the order they were added in, three of mission `a` and one of mission `b`, the third
// waiting for the first two and the last only laid out. `a4*>a3 a5>a4.yes` is a condition behind the
// third node and a node following on one of its outcomes, `a4*:done=yes` one decided.

/** A node from its short form: its id, whose first letter names its mission, `*` where it is a condition, a state other than waiting behind `:`, a condition's outcome behind `=`, `?` where it is not released, and the ids it waits for behind `>`, a condition's with the exit its line leaves behind `.`. */
export function node(text: string): CanvasNode {
  const [, id, condition, state, outcome, laidOut, waits] = /^([a-z]\d+)(\*)?(?::(\w+))?(?:=(yes|no))?(\?)?(?:>([\w.,]+))?$/.exec(text)!;
  const waitsFor = waits?.split(',').map((wait) => wait.split('.')) ?? [];
  const exits = waitsFor.filter(([, exit]) => exit !== undefined) as [string, Outcome][];
  return {
    id,
    subject: { kind: 'mission', path: `mission_${id[0]}/`, title: `Mission ${id[0]}` },
    state: (state ?? 'waiting') as ActionState,
    run: condition === undefined ? { kind: 'recipe', recipe: `Recipe ${id}`, variant: 'claude' } : { kind: 'condition', asks: 'openQuestions' },
    values: {},
    ...(outcome === undefined ? {} : { outcome: outcome as Outcome }),
    waitsFor: waitsFor.map(([each]) => each),
    ...(exits.length === 0 ? {} : { exits: Object.fromEntries(exits) }),
    place: { x: 0, y: 0 },
    released: laidOut === undefined,
  };
}

/** A queue, not paused, of the nodes in their short form. */
export function canvasOf(text: string): CanvasQueue {
  return { paused: false, nodes: text.split(' ').filter(Boolean).map(node) };
}
