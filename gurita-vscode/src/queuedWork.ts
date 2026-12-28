// What the queue holds back for one mission or idea, as it shows outside the queue's window: the count
// its side-bar row carries behind its other slots, the list of the waiting actions its hover text
// closes on, and the one line its page's status area carries, which names the next action, says how
// many stand behind it, and names all it waits for. Only waiting actions are told, one that runs being
// told by the row and the page already, so a mission or an idea with none waiting gives nothing here
// and shows as if there were no queue. All of it is worked out from the stored queue, by the rule of
// `queueDue.ts`, and from the causes for which the engine holds a node of the canvas whose turn
// came, which stand here, in memory alone, since the engine finds them again at each look.
//
// Whether a row is held, and for what, is told here too (`rowHold`), for the side bar's bell and the
// notification of a held row: by a stopped action, or by a cause of its own on the action whose turn
// came, a wait on an action no longer in the queue included. An action that only waits for what comes by
// itself (`Hold.awaited`) holds no row so, nor does one waiting for an action of another row that is held:
// that other row is the one to deal with. Which held rows are still to be told of follows from what
// each row notes (`holdsToTell`). The same for the canvas's queue stands in `canvasWork.ts`, which takes
// the causes and the words of an action from here and is what the side bar, the pages, and the
// notifications tell now; the rows show in the queue's window alone. This module imports nothing from `vscode`.

import { Queue, QueueRow, QueuedAction, countsAsDone, placeOf, withTold } from './queue';
import { actionName, placeName, rowName, stoppedLine, subjectOf } from './queueBoxes';
import { dueActions } from './queueDue';

/** The waiting actions of one mission or idea in the words its row and its page tell them in. */
export interface QueuedWork {
  /** The slot its row's description closes on, such as `2 queued`. */
  readonly count: string;
  /** The lines its row's hover text closes on: how many wait, then each one in its order. */
  readonly list: readonly string[];
  /** The line of its page's status area. */
  readonly line: string;
}

/**
 * Why the engine does not start an action whose turn came. With `awaited` set the action only stays
 * waiting, for another mission's work or for a variant it can be queued in, and starts by itself, so its
 * row does not count as held and nobody is told.
 */
export interface Hold {
  readonly cause: string;
  readonly awaited?: true;
}

/** Why the engine holds each action whose turn came and that it cannot start for a cause of its own, by the action's id. */
let heldFor: ReadonlyMap<string, Hold> = new Map();

/** Takes the actions `holds` names as held, each for its cause, and no other one, and tells whether that changed anything. */
export function setHeld(holds: ReadonlyMap<string, Hold>): boolean {
  const same = holds.size === heldFor.size && [...holds].every(([id, { cause, awaited }]) => heldFor.get(id)?.cause === cause && heldFor.get(id)?.awaited === awaited);
  heldFor = holds;
  return !same;
}

/** Why the engine holds the action or the node of the id `id`, or undefined where it does not. */
export function engineHold(id: string): Hold | undefined {
  return heldFor.get(id);
}

/** The cause the engine holds the action of the id `id` for, or undefined where it does not. */
export function heldCause(id: string): string | undefined {
  return engineHold(id)?.cause;
}

/** `action` by its name, with its shortened subject where it has one. */
export function named(action: Pick<QueuedAction, 'run' | 'values'>): string {
  const subject = subjectOf(action);
  return `${actionName(action.run)}${subject === undefined ? '' : ` (${subject})`}`;
}

/** `name` led by the state of the action it names, where that says more than that it waits too. */
export function withState(name: string, { state }: Pick<QueuedAction, 'state'>): string {
  return state === 'waiting' ? name : `the ${state} ${name}`;
}

/** The cause of a row held by a wait the user removed the other end of. */
export const WAIT_GONE = 'The action it waits for is no longer in the queue';

/** What holds `row` of `queue`, the action with its cause, in words, or undefined while nothing does. */
function holdOf(queue: Queue, row: QueueRow): string | undefined {
  const told = (action: QueuedAction, cause: string): string => `${named(action)} · ${cause}`;
  const stopped = row.actions.find((each) => each.state === 'stopped');
  if (stopped !== undefined) {
    return told(stopped, stopped.note ?? `Stopped · ${stoppedLine(stopped.end)}`);
  }
  const next = row.actions.find((each) => !countsAsDone(each.state));
  if (next?.state !== 'waiting') {
    return undefined;
  }
  const waited = next.waitsFor === undefined ? undefined : placeOf(queue, next.waitsFor);
  if (next.waitsFor !== undefined && (waited === undefined || !countsAsDone(waited.action.state))) {
    return waited === undefined ? told(next, WAIT_GONE) : undefined;
  }
  const hold = heldFor.get(next.id);
  return hold === undefined || hold.awaited ? undefined : told(next, hold.cause);
}

/** What holds the row `queue` has for the mission or the idea `subject`, or undefined where it has none or that is not held. */
export function rowHold(queue: Queue, subject: Pick<QueueRow, 'kind' | 'path'>): string | undefined {
  const row = queue.rows.find((each) => each.kind === subject.kind && each.path === subject.path);
  return row === undefined ? undefined : holdOf(queue, row);
}

/** A held row still to be told of: its name, and what holds it. */
export interface HeldRow {
  readonly name: string;
  readonly hold: string;
}

/**
 * The held rows of `queue` nothing was told of yet, from top to bottom, and `queue` with each row noted
 * as told of while it is held and as not once it is not. A row whose action is due and was not looked
 * at, as under a pause or before the first look since the project was opened, keeps its note, since
 * whether it is still held is not known.
 */
export function holdsToTell(queue: Queue): { readonly rows: readonly HeldRow[]; readonly queue: Queue } {
  const unknown = new Set(dueActions({ ...queue, paused: false }).filter(({ action }) => !heldFor.has(action.id)).map(({ row }) => row.id));
  const rows = queue.rows.flatMap((row) => {
    const hold = row.told === true ? undefined : holdOf(queue, row);
    return hold === undefined ? [] : [{ name: rowName(row), hold }];
  });
  const over = (row: QueueRow): boolean => row.told === true && !unknown.has(row.id) && holdOf(queue, row) === undefined;
  if (rows.length === 0 && !queue.rows.some(over)) {
    return { rows, queue };
  }
  return { rows, queue: withTold(withTold(queue, over, false), (row) => holdOf(queue, row) !== undefined, true) };
}

/** The notification that tells of the held rows `rows`, one or several found held together. */
export function heldMessage(rows: readonly HeldRow[]): string {
  const [{ name, hold }] = rows;
  const text = rows.length === 1 ? `${name} is held in the queue: ${hold}` : `${rows.length} rows are held in the queue. ${rows.map((each) => `${each.name}: ${each.hold}`).join('; ')}`;
  return text.endsWith('.') ? text : `${text}.`;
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
