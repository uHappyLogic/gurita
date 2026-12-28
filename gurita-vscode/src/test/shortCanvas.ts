import { CanvasNode, CanvasQueue } from '../canvasQueue';
import { ActionState } from '../queue';

// Canvas queues written short for the tests of their rules: `canvasOf('a1:done b1 a2>a1,b1 a3?')` is
// four nodes in the order they were added in, three of mission `a` and one of mission `b`, the third
// waiting for the first two and the last only laid out.

/** A node from its short form: its id, whose first letter names its mission, a state other than waiting behind `:`, `?` where it is not released, and the ids it waits for behind `>`. */
export function node(text: string): CanvasNode {
  const [, id, state, laidOut, waitsFor] = /^([a-z]\d+)(?::(\w+))?(\?)?(?:>([\w,]+))?$/.exec(text)!;
  return {
    id,
    subject: { kind: 'mission', path: `mission_${id[0]}/`, title: `Mission ${id[0]}` },
    state: (state ?? 'waiting') as ActionState,
    run: { kind: 'recipe', recipe: `Recipe ${id}`, variant: 'claude' },
    values: {},
    waitsFor: waitsFor?.split(',') ?? [],
    place: { x: 0, y: 0 },
    released: laidOut === undefined,
  };
}

/** A queue, not paused, of the nodes in their short form. */
export function canvasOf(text: string): CanvasQueue {
  return { paused: false, nodes: text.split(' ').filter(Boolean).map(node) };
}
