// What the queue holds back for one mission or idea, as it shows outside the queue's window: the count
// its side-bar row carries behind its other slots, the list of the waiting actions its hover text
// closes on, and the one line its page's status area carries, which names the next action, says how
// many stand behind it, and names all it waits for. Only waiting actions are told, one that runs being
// told by the row and the page already, so a mission or an idea with none waiting gives nothing here
// and shows as if there were no queue. All of it is worked out from the stored queue, by the same rule
// `queueDue.ts` starts actions by, and from the causes for which the engine holds an action whose turn
// came, which stand here, in memory alone, since the engine finds them again at each look. This module
// imports nothing from `vscode`.

import { Queue, QueueRow, QueuedAction, countsAsDone, placeOf } from './queue';
import { actionName, placeName, subjectOf } from './queueBoxes';

/** The waiting actions of one mission or idea in the words its row and its page tell them in. */
export interface QueuedWork {
  /** The slot its row's description closes on, such as `2 queued`. */
  readonly count: string;
  /** The lines its row's hover text closes on: how many wait, then each one in its order. */
  readonly list: readonly string[];
  /** The line of its page's status area. */
  readonly line: string;
}

/** Why the engine holds each action whose turn came and that it cannot start for a cause of its own, by the action's id. */
let heldFor: ReadonlyMap<string, string> = new Map();

/** Takes the actions `causes` names as held, each for its cause, and no other one, and tells whether that changed anything. */
export function setHeld(causes: ReadonlyMap<string, string>): boolean {
  const same = causes.size === heldFor.size && [...causes].every(([id, cause]) => heldFor.get(id) === cause);
  heldFor = causes;
  return !same;
}

/** The cause the engine holds the action of the id `id` for, or undefined where it does not. */
export function heldCause(id: string): string | undefined {
  return heldFor.get(id);
}

/** `action` by its name, with its shortened subject where it has one. */
function named(action: QueuedAction): string {
  const subject = subjectOf(action);
  return `${actionName(action.run)}${subject === undefined ? '' : ` (${subject})`}`;
}

/** `name` led by the state of the action it names, where that says more than that it waits too. */
function withState(name: string, { state }: QueuedAction): string {
  return state === 'waiting' ? name : `the ${state} ${name}`;
}

const LIST = new Intl.ListFormat('en', { type: 'conjunction' });

/** Everything `next`, the first waiting action of `row`, waits for: what stands ahead of it, its own wait, and the pause. */
function waitsOf(queue: Queue, row: QueueRow, next: QueuedAction): string[] {
  const ahead = row.actions.slice(0, row.actions.indexOf(next)).filter((each) => !countsAsDone(each.state));
  const waits = ahead.map((each) => withState(named(each), each));
  if (next.waitsFor !== undefined) {
    const waited = placeOf(queue, next.waitsFor);
    if (waited === undefined) {
      waits.push('an action no longer in the queue');
    } else if (!countsAsDone(waited.action.state)) {
      waits.push(withState(placeName(queue, waited), waited.action));
    }
  }
  return queue.paused ? [...waits, 'the queue to be resumed'] : waits;
}

/** What `queue` holds waiting for the mission or the idea `subject`, or undefined with nothing waiting there. */
export function queuedWork(queue: Queue, subject: Pick<QueueRow, 'kind' | 'path'>): QueuedWork | undefined {
  const row = queue.rows.find((each) => each.kind === subject.kind && each.path === subject.path);
  const waiting = row?.actions.filter((each) => each.state === 'waiting') ?? [];
  if (row === undefined || waiting.length === 0) {
    return undefined;
  }
  const behind = waiting.length - 1;
  const waits = waitsOf(queue, row, waiting[0]);
  const held = heldCause(waiting[0].id);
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
