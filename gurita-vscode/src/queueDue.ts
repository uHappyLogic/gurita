// The queue's rule for which waiting actions are due, worked out from the queue as it stands and
// nothing else. The actions of a row go one after another, so at most one action of a row is due, the
// first that does not count as done. Where the user set a wait on it, it is due only once the one
// action it waits for counts as done too; the actions ahead of it are not kept back by that wait,
// those behind it are. Rows are otherwise independent, and any number of them have an action due at
// once. A paused queue has none.
//
// What a stopped action holds follows from the same rule, whatever the actions run: it never counts
// as done by itself, so nothing behind it in its row comes due, nor an action of another row that
// waits for it or for one it holds, on through further waits. The same goes for a wait on an action
// the queue no longer holds. An action passed over without a run counts as done.
//
// Whether the whole queue is done is told here too (`isQueueDone`). This module imports nothing from
// `vscode`.

import { Queue, QueuePlace, QueuedAction, countsAsDone, placeOf } from './queue';

/** Whether the wait of `action`, if it has one, is over. */
function waitIsOver(queue: Queue, { waitsFor }: QueuedAction): boolean {
  if (waitsFor === undefined) {
    return true;
  }
  const waited = placeOf(queue, waitsFor);
  return waited !== undefined && countsAsDone(waited.action.state);
}

/** The waiting actions of `queue` that are to start now, each with its row, from the top row to the bottom one. */
export function dueActions(queue: Queue): QueuePlace[] {
  if (queue.paused) {
    return [];
  }
  return queue.rows.flatMap((row) => {
    const action = row.actions.find((each) => !countsAsDone(each.state));
    return action?.state === 'waiting' && waitIsOver(queue, action) ? [{ row, action }] : [];
  });
}

/**
 * Whether the whole of `queue` is done: every action of it counts as done, so none waits, runs, or
 * is stopped, and at least one was done and not passed over, so that a queue nothing ran in is not.
 */
export function isQueueDone({ rows }: Queue): boolean {
  const states = rows.flatMap((row) => row.actions.map((action) => action.state));
  return states.every(countsAsDone) && states.includes('done');
}
