import { ActionState, Queue, QueuedAction } from '../queue';

// Queues written short for the tests of the queue's rules: `queueOf('a1:done a2>b1', 'b1')` is two
// rows, the second action of the first waiting for the one action of the second.

/** An action from its short form: its id, a state other than waiting behind `:`, and what it waits for behind `>`. */
export function action(text: string): QueuedAction {
  const [, id, state, waitsFor] = /^(\w+)(?::(\w+))?(?:>(\w+))?$/.exec(text)!;
  return {
    id,
    state: (state ?? 'waiting') as ActionState,
    run: { kind: 'recipe', recipe: `Recipe ${id}`, variant: 'claude' },
    values: {},
    ...(waitsFor === undefined ? {} : { waitsFor }),
  };
}

/** A queue of one row per text, each row's actions in their short form. */
export function queueOf(...rows: string[]): Queue {
  return {
    paused: false,
    rows: rows.map((row, at) => ({
      id: `row-${at}`,
      kind: 'mission',
      path: `mission_${at}/`,
      title: `Mission ${at}`,
      actions: row.split(' ').filter(Boolean).map(action),
    })),
  };
}
