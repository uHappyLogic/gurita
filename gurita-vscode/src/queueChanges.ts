// The changes the user makes to the queue's waiting actions, each a function from one queue to the
// next that keeps nothing itself: an action is added at any place of a row, a row of its own made
// for it where its idea or mission has none, and a waiting one is removed, moved within its row, given another before
// it, given another variant or another typed text, and its wait on one action of another row is set,
// changed, or removed. Only a waiting action is changed so; one that runs or has ended is fixed, and
// no waiting action is moved ahead of it. A wait stands only where the user set one: no change here
// but a clearing, told below, sets, moves, or drops a wait of another action than the one it was
// asked for, so a wait on a removed action stays, holding its action until the user changes it.
//
// A stopped action takes three changes of its own, the only ways its row goes on: it is run again
// (`runAgain`), counted as done (`countAsDone`), or removed as a waiting one is (`removeAction`).
//
// What is done stays in the queue until the user clears it, one completed row (`clearRow`) or
// everything done (`clearDone`). A wait on a cleared action was over and goes with it, the one wait
// dropped with another action: kept, it would name an action the queue no longer holds and so hold
// its own for good.
//
// An action passed over as not recorded is none of what clearing takes out, since it holds the text the
// user would lose: it goes, with every wait on it, only as it is dismissed itself (`dismissAction`),
// and its row cannot be cleared before that.
//
// A change that cannot be made is refused with its reason, and the queue it was asked of stands as
// it was. Of the reasons, the circle is the queue's own rule: a wait or a move after which rows would
// wait for each other, directly or through further rows, is refused with the actions of the circle,
// each with its row, for the user to be told.
//
// Two changes here are not asked for in the queue's window: an action clicked on a page or a side-bar
// row while a run of its mission or idea goes is put directly behind that run (`addBehindRun`), and a
// run started by hand is taken into the row of its mission or idea (`takeHandRun`). Nor is a third,
// made once an idea was handed over: its row goes on as the row of the mission made of it
// (`goOnAsMission`), and takes in the row that mission has got meanwhile, so it never has two. A
// fourth is made as a review round ends with no open question left: the rounds directly behind it are
// passed over (`passOverRounds`). A fifth is made as the project is opened: every action still marked
// running then is stopped (`stopCutOff`). This module imports nothing from `vscode`.

import { Queue, QueuePlace, QueueRow, QueuedAction, RowKind, countsAsDone, inState, isClearable, passedOver, placeOf, withTold } from './queue';
import { isReviewRound } from './queueActions';

/**
 * Why a change was refused: `notHeld`, the queue holds no action of an id it names; `started`, the
 * action to change is not waiting any more; `notStopped`, the action to set going is not stopped any
 * more; `recorded`, the action to dismiss is not marked as not recorded; `notDone`, the row to clear
 * holds an action still to be done; `notDismissed`, it holds one not recorded; `noPlace`, the row has no such
 * place, or an action that is not waiting stands at or behind it; `sameRow`, the wait would be on an action of its own row;
 * `noVariant`, the action runs no recipe, or the variant has no name; `noText`, the action holds no
 * value of that name; and `circle`, rows would wait for each other, each action of `circle` waiting
 * for the next one and the last for the first, by a wait or by standing behind it in its row. A series
 * (`queueSeries.ts`) is refused for two reasons more: `noStep`, the present step of the mission titled
 * `title` cannot be told, and `nothingToAdd`, every row of it holds its Finish mission already.
 */
export type Refusal =
  | { readonly reason: 'notHeld' | 'started' | 'notStopped' | 'recorded' | 'notDone' | 'notDismissed' | 'noPlace' | 'sameRow' | 'noVariant' | 'noText' | 'nothingToAdd' }
  | { readonly reason: 'noStep'; readonly title: string }
  | { readonly reason: 'circle'; readonly circle: readonly QueuePlace[] };

/** What a change gives: the queue after it, or why it was refused. */
export type Change = { readonly queue: Queue } | { readonly refusal: Refusal };

/** An action to put into a row: its id a fresh one (`newQueueId`), waiting, with no wait set. */
export type NewAction = Pick<QueuedAction, 'id' | 'run' | 'values' | 'alternative'>;

function refused(reason: Exclude<Refusal['reason'], 'circle' | 'noStep'>): Change {
  return { refusal: { reason } };
}

/** `queue` with `row`'s actions replaced by `actions`. */
function withActions(queue: Queue, row: QueueRow, actions: readonly QueuedAction[]): Queue {
  return { ...queue, rows: queue.rows.map((each) => (each === row ? { ...row, actions } : each)) };
}

/** The change `change` makes to the action of the id `id`, refused when it is not a waiting one. */
function onWaiting(queue: Queue, id: string, change: (place: QueuePlace) => Change): Change {
  const place = placeOf(queue, id);
  if (place === undefined) {
    return refused('notHeld');
  }
  return place.action.state === 'waiting' ? change(place) : refused('started');
}

/**
 * The change `change` makes to the action of the id `id`, refused when it is not a stopped one. The
 * hold of its row ends with it, so a hold that comes after it is told anew.
 */
function onStopped(queue: Queue, id: string, change: (place: QueuePlace) => Change): Change {
  const place = placeOf(queue, id);
  if (place === undefined) {
    return refused('notHeld');
  }
  if (place.action.state !== 'stopped') {
    return refused('notStopped');
  }
  const changed = change(place);
  return 'queue' in changed ? { queue: withTold(changed.queue, (row) => row.id === place.row.id, false) } : changed;
}

/** `queue` with `action` standing in the place of the one `place` names. */
function replaced(queue: Queue, { row, action: old }: QueuePlace, action: QueuedAction): Queue {
  return withActions(
    queue,
    row,
    row.actions.map((each) => (each === old ? action : each)),
  );
}

/**
 * What the action at `place` still stands behind: every action ahead of it in its row and the one it
 * waits for, those that count as done left out. An action that has started waits for nothing more.
 */
function standsBehind(queue: Queue, { row, action }: QueuePlace): QueuePlace[] {
  if (action.state !== 'waiting') {
    return [];
  }
  const ahead = row.actions.slice(0, row.actions.indexOf(action)).map((each) => ({ row, action: each }));
  const waited = action.waitsFor === undefined ? undefined : placeOf(queue, action.waitsFor);
  return [...(waited === undefined ? [] : [waited]), ...ahead].filter((each) => !countsAsDone(each.action.state));
}

/**
 * The shortest way on which the action of the id `from` stands behind the one of the id `to`, each
 * action of it standing behind the next one and the last behind `to`, or undefined when there is
 * none; from an action to itself it is a circle.
 */
function wayBehind(queue: Queue, from: string, to: string): QueuePlace[] | undefined {
  const start = placeOf(queue, from);
  const paths: QueuePlace[][] = start === undefined ? [] : [[start]];
  const seen = new Set<string>();
  for (const path of paths) {
    for (const next of standsBehind(queue, path[path.length - 1])) {
      if (next.action.id === to) {
        return path;
      }
      if (!seen.has(next.action.id)) {
        seen.add(next.action.id);
        paths.push([...path, next]);
      }
    }
  }
  return undefined;
}

/**
 * `queue` as the change of the action of the id `id` left it, refused when it holds a circle through
 * that action, which any circle a changed wait or place closes leads through.
 */
function withoutCircle(queue: Queue, id: string): Change {
  const circle = wayBehind(queue, id, id);
  return circle === undefined ? { queue } : { refusal: { reason: 'circle', circle } };
}

/**
 * Takes the waiting or stopped action out of its row, which goes on without it; an action of another
 * row that waits for it keeps that wait, and is held by it until the user changes it.
 */
export function removeAction(queue: Queue, id: string): Change {
  const without = ({ row, action }: QueuePlace): Change => ({
    queue: withActions(
      queue,
      row,
      row.actions.filter((each) => each !== action),
    ),
  });
  return placeOf(queue, id)?.action.state === 'stopped' ? onStopped(queue, id, without) : onWaiting(queue, id, without);
}

/**
 * Has the stopped action wait to be started anew, from its first line, in its place. The wait it had
 * was over before its run started and is dropped, so it is held by nothing but a pause or a run
 * going, also where the action it waited for was removed since, and closes no circle.
 */
export function runAgain(queue: Queue, id: string): Change {
  return onStopped(queue, id, (place) => {
    const { end: _, waitsFor: __, ranIn: ___, note: ____, ...action } = place.action;
    return { queue: replaced(queue, place, { ...action, state: 'waiting' }) };
  });
}

/** Marks the stopped action done, so its row goes on and every wait another row has on it is over. */
export function countAsDone(queue: Queue, id: string): Change {
  return onStopped(queue, id, () => ({ queue: inState(queue, id, 'done') }));
}

/**
 * `queue` without the actions `out` holds for, each one that counts as done, in the rows `rows` holds
 * for, and without each of those rows left with no action. Every wait on an action taken out was over, so it is dropped and nothing comes due
 * or is held by the clearing.
 */
function cleared(queue: Queue, rows: (row: QueueRow) => boolean, out = (action: QueuedAction): boolean => isClearable(action.state)): Queue {
  const gone = new Set(queue.rows.filter(rows).flatMap((row) => row.actions.filter(out).map((each) => each.id)));
  const kept = ({ waitsFor, ...action }: QueuedAction): QueuedAction => (waitsFor === undefined || gone.has(waitsFor) ? action : { ...action, waitsFor });
  return {
    ...queue,
    rows: queue.rows.flatMap((row) => {
      const actions = row.actions.filter((each) => !gone.has(each.id)).map(kept);
      return rows(row) && actions.length === 0 ? [] : [{ ...row, actions }];
    }),
  };
}

/** Takes the row of the id `rowId` out of the queue, one whose every action is done and none left as not recorded, or that holds none. */
export function clearRow(queue: Queue, rowId: string): Change {
  const row = queue.rows.find((each) => each.id === rowId);
  if (row === undefined) {
    return refused('notHeld');
  }
  if (!row.actions.every((each) => countsAsDone(each.state))) {
    return refused('notDone');
  }
  return row.actions.every((each) => isClearable(each.state)) ? { queue: cleared(queue, (each) => each === row) } : refused('notDismissed');
}

/** Takes every done action out of the queue, and every row then left with none; what is still to be done, or was not recorded, stays as it stands. */
export function clearDone(queue: Queue): Change {
  return { queue: cleared(queue, () => true) };
}

/** Takes the action not recorded out of the queue with the text it kept, every wait on it, which was over, and its row where that is then left with none. */
export function dismissAction(queue: Queue, id: string): Change {
  const place = placeOf(queue, id);
  if (place === undefined) {
    return refused('notHeld');
  }
  if (place.action.state !== 'notRecorded') {
    return refused('recorded');
  }
  return { queue: cleared(queue, (row) => row === place.row, (action) => action === place.action) };
}

/** Moves the waiting action to the place `to` of its row, counted from 0, behind every action that is not waiting. */
export function moveAction(queue: Queue, id: string, to: number): Change {
  return onWaiting(queue, id, ({ row, action }) => {
    const others = row.actions.filter((each) => each !== action);
    if (!Number.isInteger(to) || to < 0 || to > others.length || others.slice(to).some((each) => each.state !== 'waiting')) {
      return refused('noPlace');
    }
    return withoutCircle(withActions(queue, row, [...others.slice(0, to), action, ...others.slice(to)]), id);
  });
}

/** Puts `added` into the row directly before the waiting action of the id `id`, which keeps the wait it has. */
export function insertBefore(queue: Queue, id: string, added: NewAction): Change {
  return onWaiting(queue, id, ({ row, action }) => {
    const at = row.actions.indexOf(action);
    const fresh: QueuedAction = { ...added, state: 'waiting' };
    return { queue: withActions(queue, row, [...row.actions.slice(0, at), fresh, ...row.actions.slice(at)]) };
  });
}

/**
 * Puts `added` into the row of the id `rowId`: before its action of the id `before`, or, where that
 * one has started since, before the first action still waiting behind it; at the row's end with
 * `before` undefined, or once no such action is left. The row alone must stand, so what the user
 * typed for `added` is not lost to a change of the queue made meanwhile.
 */
export function addAction(queue: Queue, rowId: string, before: string | undefined, added: NewAction): Change {
  const row = queue.rows.find((each) => each.id === rowId);
  if (row === undefined) {
    return refused('notHeld');
  }
  const at = before === undefined ? -1 : row.actions.findIndex((each) => each.id === before);
  const next = at < 0 ? undefined : row.actions.slice(at).find((each) => each.state === 'waiting');
  if (next !== undefined) {
    return insertBefore(queue, next.id, added);
  }
  return { queue: withActions(queue, row, [...row.actions, { ...added, state: 'waiting' }]) };
}

/** Adds `row` beneath every other, holding `added` alone, or, where its idea or mission has a row already, puts `added` at the end of that one. */
export function addRow(queue: Queue, row: Omit<QueueRow, 'actions'>, added: NewAction): Change {
  const held = queue.rows.find((each) => each.kind === row.kind && each.path === row.path);
  return held === undefined
    ? addAction({ ...queue, rows: [...queue.rows, { ...row, actions: [] }] }, row.id, undefined, added)
    : addAction(queue, held.id, undefined, added);
}

/**
 * Puts `added`, an action clicked while a run of the idea or mission `row` stands for goes, directly
 * behind that run: ahead of every action waiting in that one's row but the first ones that `ahead`
 * names, those clicked before it during the same run. Where it has no row, one is made for it as
 * `addRow` does. A stopped action holding the row stays ahead of it, and so holds it too.
 */
export function addBehindRun(queue: Queue, row: Omit<QueueRow, 'actions'>, added: NewAction, ahead: readonly string[]): Change {
  const held = queue.rows.find((each) => each.kind === row.kind && each.path === row.path);
  const next = held?.actions.find((each) => each.state === 'waiting' && !ahead.includes(each.id));
  return next === undefined ? addRow(queue, row, added) : insertBefore(queue, next.id, added);
}

/** Has the waiting action run its recipe in the variant named `variant`. */
export function changeVariant(queue: Queue, id: string, variant: string): Change {
  return onWaiting(queue, id, (place) => {
    const { run } = place.action;
    if (run.kind !== 'recipe' || variant.trim() === '') {
      return refused('noVariant');
    }
    return { queue: replaced(queue, place, { ...place.action, run: { ...run, variant } }) };
  });
}

/** Puts `text`, exactly as typed, in the place of the waiting action's value named `name`, its other values kept. */
export function changeText(queue: Queue, id: string, name: string, text: string): Change {
  return onWaiting(queue, id, (place) => {
    const { values } = place.action;
    if (!Object.hasOwn(values, name)) {
      return refused('noText');
    }
    return { queue: replaced(queue, place, { ...place.action, values: { ...values, [name]: text } }) };
  });
}

/**
 * Has the waiting action wait for the action of another row whose id is `waitsFor`, in place of any
 * wait it has, or, with `waitsFor` undefined, for none.
 */
export function changeWait(queue: Queue, id: string, waitsFor: string | undefined): Change {
  return onWaiting(queue, id, (place) => {
    const { waitsFor: _, ...action } = place.action;
    if (waitsFor === undefined) {
      return { queue: replaced(queue, place, action) };
    }
    const waited = placeOf(queue, waitsFor);
    if (waited === undefined) {
      return refused('notHeld');
    }
    if (waited.row === place.row) {
      return refused('sameRow');
    }
    return withoutCircle(replaced(queue, place, { ...action, waitsFor }), id);
  });
}

/**
 * `queue` with `run`, a run started by hand on the `kind` at `path` that is still going, standing in
 * that one's row as a running action, directly ahead of the actions waiting there; or undefined where
 * there is nothing for it to keep back: no such row, none waiting in it, or a stopped action already
 * holding it, which the run is to leave as it is.
 */
export function takeHandRun(queue: Queue, kind: RowKind, path: string, run: NewAction): Queue | undefined {
  const row = queue.rows.find((each) => each.kind === kind && each.path === path);
  const next = row?.actions.findIndex((each) => each.state === 'waiting') ?? -1;
  if (row === undefined || next < 0 || row.actions.some((each) => each.state === 'stopped')) {
    return undefined;
  }
  const taken: QueuedAction = { ...run, state: 'running' };
  return withTold(withActions(queue, row, [...row.actions.slice(0, next), taken, ...row.actions.slice(next)]), (each) => each.id === row.id, false);
}

/**
 * `queue` with the review rounds waiting directly behind the one of the id `id` passed over for the
 * reason `note`, up to the first action of its row that is none, whatever waits they have; `queue`
 * itself where that action is no round or no round waits directly behind it.
 */
export function passOverRounds(queue: Queue, id: string, note: string): Queue {
  const place = placeOf(queue, id);
  if (place === undefined || !isReviewRound(place.action.run)) {
    return queue;
  }
  const { row, action } = place;
  const behind = row.actions.slice(row.actions.indexOf(action) + 1);
  const other = behind.findIndex((each) => each.state !== 'waiting' || !isReviewRound(each.run));
  return (other < 0 ? behind : behind.slice(0, other)).reduce((now, each) => passedOver(now, each.id, note), queue);
}

/** The note of an action whose run the editor ended with itself. */
export const CUT_OFF = 'Cut off as VS Code closed or reloaded';

/**
 * `queue` with every running action stopped, noted as cut off, or undefined where none runs. It is
 * for the moment the project is opened, when no run goes yet: a run ends with the editor, so one whose
 * end was not marked by then was cut off, whatever it had done. No run told of that stop, so its row
 * is to be told of.
 */
export function stopCutOff(queue: Queue): Queue | undefined {
  const runs = (row: QueueRow): boolean => row.actions.some((each) => each.state === 'running');
  if (!queue.rows.some(runs)) {
    return undefined;
  }
  const stopped = (action: QueuedAction): QueuedAction => (action.state === 'running' ? { ...action, state: 'stopped', note: CUT_OFF } : action);
  const untold = withTold(queue, runs, false);
  return { ...untold, rows: untold.rows.map((row) => ({ ...row, actions: row.actions.map(stopped) })) };
}

/**
 * The actions of the rows `first` and `second` of `queue` as one row's: those that have started, then
 * the waiting ones, each row's in their order and `first`'s ahead, but for one that stands behind an
 * action of `second` by a wait, on through further rows too, which goes behind that one. So no circle
 * is closed. A wait between the two rows is dropped, the order standing for it from now on.
 */
function joined(queue: Queue, first: QueueRow, second: QueueRow): QueuedAction[] {
  const all = [...first.actions, ...second.actions];
  const actions = all.filter((each) => each.state !== 'waiting');
  const [ahead, behind] = [first, second].map((row) => row.actions.filter((each) => each.state === 'waiting'));
  while (ahead.length > 0 || behind.length > 0) {
    const later = ahead.length === 0 || (behind.length > 0 && wayBehind(queue, ahead[0].id, behind[0].id) !== undefined);
    actions.push((later ? behind : ahead).shift() as QueuedAction);
  }
  const ids = new Set(all.map((each) => each.id));
  return actions.map(({ waitsFor, ...action }) => (waitsFor === undefined || ids.has(waitsFor) ? action : { ...action, waitsFor }));
}

/**
 * `queue` with the row of the idea at `idea` going on as the row of `mission`, the one the idea was
 * handed over as: in its place, under its id, with every action where it stands, so each wait on one
 * of them stays. A row the mission has already, made before its idea's handover was read, is taken
 * into it (`joined`). Undefined where that idea has no row.
 */
export function goOnAsMission(queue: Queue, idea: string, mission: Pick<QueueRow, 'path' | 'title'>): Queue | undefined {
  const row = queue.rows.find((each) => each.kind === 'idea' && each.path === idea);
  if (row === undefined) {
    return undefined;
  }
  const second = queue.rows.find((each) => each.kind === 'mission' && each.path === mission.path);
  const told = row.told ?? second?.told;
  const made: QueueRow = {
    id: row.id,
    kind: 'mission',
    path: mission.path,
    title: mission.title,
    idea,
    ...(told === undefined ? {} : { told }),
    actions: second === undefined ? row.actions : joined(queue, row, second),
  };
  return { ...queue, rows: queue.rows.filter((each) => each !== second).map((each) => (each === row ? made : each)) };
}
