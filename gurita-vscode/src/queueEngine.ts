// The queue's engine: what starts the queued actions as they fall due and marks what became of them.
// Each time something may have made an action due, a change made in the queue's window, the end of a
// run, a re-read the session's live read keeps, or an edit in the Settings window, it takes the
// actions `dueActions` gives, from the top row to the bottom one, and starts every one whose mission
// or idea has no run going, however many runs already go. An action is started as its button starts
// it, through the same functions, by the path of its row and with the values it was queued with, in
// its kept variant as the recipes hold it at that moment, or, where that one is gone or can no longer
// be queued, in another one of its recipe that can (`variantToStart` in `queueVariants.ts`), which is
// noted with the action for its box to name. Where none can, or its recipe is gone, it stays waiting
// with that cause shown, and is looked at again every `UNFIT_POLL_MS` until one can, since nothing
// tells of a recipe file edited by hand.
//
// Just before an action would start, its mission or idea is looked at afresh (`queueSubject.ts`).
// Where that one ended, the mission finished or the idea handed over, the action is passed over with
// a note and its row goes on; where it was removed without that, or how it ended cannot be read, the
// action stays waiting, and so holds its row, with the cause shown in its box until it stands again
// or the user removes the action. One that stands is started on whatever step it has reached. An
// answer, a chosen alternative, or an idea input then has its question looked up there too: where that
// one, or the alternative, is gone, the action is passed over as not recorded, with nothing told but
// in its box, and its row goes on.
//
// An action that derives, adds, or completes tasks (`doesTaskWork`) has two more things looked at last
// of all, once, ahead of everything it runs (`keptBack`). The first is whether a run is going, started
// here or by hand, whose lines enter tasks (`entersTasks`) into a mission of an overlapping scope that
// holds nothing yet (`enteredBeside`), which the gate cannot tell before that run commits its task
// list. The second is its mission's scope gate (`closedScope`). While such a run goes, or another
// started mission holds the scope, or either could not be checked, the action stays waiting with that
// cause, the other mission named, and is looked at again as any held action is: that run's end calls
// for a look, and its commit and a holder's finish commit each set off a re-read. As the due actions
// are started one after another from the top row down, the upper one of two that would enter tasks side
// by side starts, and the lower one finds its run going. No other action is looked at so, nor is a run
// started by hand.
//
// The row of an idea goes on as the row of the mission its promotion makes, whoever started that one:
// at each re-read kept, once no run goes on the idea and its handover mark names a mission the read
// lists (`followPromotions`), also under a pause. An action on that mission whose turn comes while
// the row is still the idea's has the mark read afresh, and is held with the cause where no mission
// was made (`followPromotion`). A promotion started here opens no window (`queuedPromotion` in
// `pane.ts`).
//
// Nothing is started before the re-read a run's end sets off has settled, since the task run and
// Auto-assign take their tasks from the session's live read. An action is marked running in the
// stored queue before its run starts, so none is ever started twice, and done or stopped from its
// run's end as `runs.ts` tells it, by the one `SubjectRun` both are told with. One whose run could
// not be started is marked stopped, with the reason its button would tell kept as its note. The terminal of a run
// started here, and of every run following it, is not shown by itself (`quiet`). A pause holds back
// starts alone: `dueActions` gives none, and the ends of the runs going are marked all the same.
//
// Of the ends of the runs started here `runs.ts` notifies those that stopped alone (`quiet`). One
// notification tells that the whole queue is done, as the write is kept that leaves nothing in it
// waiting, running, or stopped (`keepMarked`): the end of its last run, or the passing over of what
// was left behind that one. What the user counts as done, removes, or clears shows none.
//
// Where a review round finishes and its mission's question document, read as the run ends, holds no
// open question, the rounds waiting directly behind it in the row are marked skipped in the same
// write that marks it done (`passOverRounds`), also under a pause, so nothing of the row can start in
// between. A round is passed over at no other moment, so one behind another action always runs.
//
// A row that becomes held with no run stopping at that moment is told of in one notification naming the
// row and what holds it, its button opening the queue's window (`tellHolds`): one whose run was cut off,
// whose mission or idea is gone or not made yet, whose question document cannot be read, whose run could not be
// started, or whose wait names an action the user removed. It is looked for at the end of every look at
// the due actions, so that what each row's action is held for is known, and the rows the first look
// since the project was opened finds held share one notification. That a row was told of is kept with it
// (`told`), as is, in the write that marks the stop, that a run told of its own. An action that waits
// for another mission's work or for a variant, and starts by itself (`awaited`), is told of nowhere but in its box.
//
// A run ends with the editor, so as the project is opened the engine first marks every action still
// noted as running stopped, whatever its run had done, and then starts what is due as after any other
// change (`goOnWithQueue`): once the first live read has settled, which it starts itself where
// something is due, and nothing where the queue was left paused.
//
// A run started by hand on the mission or idea of a row is taken into that row as a running action,
// ahead of the waiting ones (`takeHandRun`), and marked at its end as a queued one is, so it keeps
// back and holds what a queued run would. It is taken in at its start, or, where nothing waited in
// the row by then, as soon as something does. While a stopped action holds the row it is not, and one
// that ends meanwhile leaves no trace there.
//
// An action clicked on a page or an idea's side-bar row while a run of its mission or idea goes comes
// here too (`onClickBehindRun` in `pane.ts`) and is put into that one's row directly behind the run,
// ahead of what waits there (`addBehindRun`), several clicked during one run in the order of their
// clicks, also where the first one's text was typed last. Which ones those are is kept in memory
// until the next run on it starts, since a run going ends with the editor.

import * as vscode from 'vscode';
import { AUTO_ASSIGN_ACTION } from './autoAssign';
import { startOnIdea } from './ideaWindow';
import { readOverlapping } from './live';
import { ClickBehindRun, missionAutoAssign, onClickBehindRun, onSessionRead, onStartingSelection, queuedPromotion, readRecipeList, runListed, sessionRead, sessionRoot, untilReadSettled } from './pane';
import { ActionState, Queue, QueuePlace, QueueRow, asRunning, inState, keepQueue, newQueueId, notStarted, passedOver, storedQueue, withTold } from './queue';
import { PATH_PLACEHOLDERS, actionKind, actionSubject, doesTaskWork, entersTasks, recipeAction } from './queueActions';
import { actionName } from './queueBoxes';
import { NewAction, addBehindRun, goOnAsMission, passOverRounds, stopCutOff, takeHandRun } from './queueChanges';
import { dueActions, isQueueDone } from './queueDue';
import { chosenAlternative } from './queueAdding';
import { CONVERGED, leavesNoQuestion, readOpenQuestion, readPromotion, readSubject } from './queueSubject';
import { variantToStart } from './queueVariants';
import { changeQueue, onQueueChanged, openQueue, postQueue, queueKept, showHeld } from './queueWindow';
import { Hold, heldMessage, holdsToTell } from './queuedWork';
import { BUTTON_RECIPES, ONE_BLOCK_VARIANT, variantEntry } from './recipes';
import { RunSubject, SubjectRun, SubjectRunEnd, SubjectRunListener, runningIdeas, runningMissions } from './runs';
import { readGate } from './stops';

/** How often, in milliseconds, an action whose recipe has no variant to be queued in is looked at afresh. */
export const UNFIT_POLL_MS = 2000;

/** The notification that the whole queue is done. */
export const QUEUE_DONE_MESSAGE = 'The whole queue is done.';

/** The action that names the one button of that notification and of a held row's, opening the queue's window. */
export const OPEN_QUEUE_ACTION = 'Open queue';

/** What the box of an action tells whose run did not start with nothing told of why. */
export const NOT_STARTED = 'Its run could not be started';

/** Why a due action is not started for want of a recipe or a variant it can be queued in, which is looked at again by a timer. */
interface Unfit extends Hold {
  readonly unfit: true;
  readonly awaited: true;
}

/** An action held as unfit for `cause`. */
function unfitFor(cause: string): Unfit {
  return { cause, unfit: true, awaited: true };
}

/** How a due action is started: `run` starts it, `ranIn` names its variant where that is not its kept one, and `taskWork` is set where a held scope, or tasks being entered beside it, keep it back. */
interface Start {
  /** Starts the action as its button does, and gives back the words a refusal is told in. */
  readonly run: () => string | undefined;
  readonly ranIn?: string;
  readonly taskWork?: true;
}

/** The timer looking again at the actions held as `unfit`, standing while there is one. */
let unfitTimer: ReturnType<typeof setTimeout> | undefined;

/** The id of the action each run belongs to, one the queue started or one started by hand and taken into its row. */
const queuedRuns = new WeakMap<SubjectRun, string>();

/** The runs started by hand that are going, taken into a row or not. */
const handRuns = new Set<SubjectRun>();

/** The runs going, started here or by hand, whose lines enter tasks into their mission's list. */
const enteringRuns = new Set<SubjectRun>();

/** The actions clicked while the run now going on a mission or an idea goes, each its id and its click's place among all clicks, by `subjectKey`. */
const clickedBehind = new Map<string, { id: string; order: number }[]>();

/** The id of the action being marked running, whose start a run started by hand can still get ahead of. */
let claiming: string | undefined;

/** The id of the action being started, from just before its start until its run is told as started. */
let starting: string | undefined;

/** Whether the due actions are being started, and whether something may have made another one due since. */
let advancing = false;
let again = false;

/** Whether the held rows were looked for since the project was opened. */
let toldOnce = false;

/** Has the due actions started from now on, and gives back what `runs.ts` is to tell each run's start and end. */
export function registerQueueEngine(context: vscode.ExtensionContext): SubjectRunListener {
  const look = (): void => {
    // Kept before the calls after it read the queue, so a run going on a mission finds its row.
    void followPromotions(context);
    void takeHandRuns(context);
    void advance(context);
  };
  context.subscriptions.push(
    onQueueChanged(look),
    onSessionRead(look),
    onStartingSelection(look),
    onClickBehindRun((click) => void queueBehindRun(context, click)),
    { dispose: () => clearTimeout(unfitTimer) },
  );
  return {
    quiet: () => starting !== undefined,
    started: (run) => {
      clickedBehind.delete(subjectKey(run.subject));
      if (entersTasks(run.action.lines ?? [])) {
        enteringRuns.add(run);
      }
      if (starting !== undefined) {
        queuedRuns.set(run, starting);
        starting = undefined;
      } else {
        handRuns.add(run);
        void takeHandRuns(context);
      }
    },
    ended: (run, end) => void runEnded(context, run, end),
  };
}

/**
 * Has the queue go on as the project is opened: every action whose run the last close, reload, or
 * restart of the editor cut off is marked stopped, and then the due ones are started. It is called
 * once, by the activation itself, after everything a run tells its start to is registered: the mark is
 * made before this returns, so no run of this session can be taken for one cut off.
 */
export async function goOnWithQueue(context: vscode.ExtensionContext): Promise<void> {
  const stopped = stopCutOff(storedQueue(context.workspaceState));
  if (stopped !== undefined) {
    await keep(context, stopped);
  }
  await advance(context);
}

/** What a row standing for the mission or the idea `subject` holds of it: its kind and its path. */
function rowOf(subject: RunSubject): Pick<QueueRow, 'kind' | 'path'> {
  return typeof subject === 'string' ? { kind: 'mission', path: subject } : { kind: 'idea', path: subject.idea };
}

/** The mission or the idea `subject` as one key, told apart by its kind. */
function subjectKey(subject: RunSubject): string {
  const { kind, path } = rowOf(subject);
  return `${kind} ${path}`;
}

/** The title of the mission or the idea at `path` as the session's live read holds it, else its path. */
function titleOf({ kind, path }: Pick<QueueRow, 'kind' | 'path'>): string {
  const read = sessionRead();
  if (read.state !== 'read') {
    return path;
  }
  const ideas = read.ideas.state === 'read' ? read.ideas.ideas : [];
  return (kind === 'mission' ? read.missions.find(({ mission }) => mission.path === path)?.mission.title : ideas.find((idea) => idea.path === path)?.title) ?? path;
}

/** Puts the action clicked as `click` directly behind the run going on its mission or idea, in the order of the clicks made during that run. */
async function queueBehindRun(context: vscode.ExtensionContext, { subject, run, values, order }: ClickBehindRun): Promise<void> {
  const key = subjectKey(subject);
  const clicked = clickedBehind.get(key) ?? [];
  const at = rowOf(subject);
  const added: NewAction = { id: newQueueId(), run, values, ...chosenAlternative(at, values) };
  clickedBehind.set(key, [...clicked, { id: added.id, order }]);
  const ahead = clicked.filter((each) => each.order < order).map((each) => each.id);
  await changeQueue(context, 'The action was not queued', (queue) => addBehindRun(queue, { id: newQueueId(), ...at, title: titleOf(at) }, added, ahead));
}

/**
 * Marks the action `run` belongs to, where it has one, as `end` says, the review rounds directly behind
 * a round that converged passed over with it, and starts what that end, or the mission or idea now
 * free, made due.
 */
async function runEnded(context: vscode.ExtensionContext, run: SubjectRun, { done, ...stoppedOn }: SubjectRunEnd): Promise<void> {
  handRuns.delete(run);
  enteringRuns.delete(run);
  const id = queuedRuns.get(run);
  if (id !== undefined) {
    const marked = inState(storedQueue(context.workspaceState), id, done ? 'done' : 'stopped', stoppedOn);
    // The run tells of its own stop, or is not to be told of, so the row it holds is not told of again.
    const ended = done ? marked : withTold(marked, (row) => row.actions.some((each) => each.id === id), true);
    const passed = done ? passOverRounds(ended, id, CONVERGED) : ended;
    await keepMarked(context, passed !== ended && converged(run) ? passed : ended);
  }
  await advance(context);
}

/** Whether the mission `run` ran on holds no open question now. */
function converged({ subject }: SubjectRun): boolean {
  const root = sessionRoot();
  return root !== undefined && typeof subject === 'string' && leavesNoQuestion(root, subject);
}

/** Takes every run started by hand that is going into the row of its mission or idea, where it is in none yet and that row has something for it to keep back. */
async function takeHandRuns(context: vscode.ExtensionContext): Promise<void> {
  for (const run of [...handRuns]) {
    const queue = storedQueue(context.workspaceState);
    const { kind, path } = rowOf(run.subject);
    // An action being marked running reads as started, though this run may yet go ahead of it.
    const claimed = queue.rows.some((row) => row.kind === kind && row.path === path && row.actions.some((each) => each.id === claiming));
    if (!handRuns.has(run) || queuedRuns.has(run) || claimed) {
      continue;
    }
    const added = handAction(run, kind);
    const taken = takeHandRun(queue, kind, path, added);
    if (taken === undefined) {
      continue;
    }
    queuedRuns.set(run, added.id);
    if (!(await keep(context, taken))) {
      queuedRuns.delete(run);
    }
  }
}

/** The action `run`, started by hand on a `kind`, stands as in its row. */
function handAction({ subject, action: { name, variant, values } }: SubjectRun, kind: QueueRow['kind']): NewAction {
  const { [PATH_PLACEHOLDERS[kind]]: _, ...others } = values;
  return {
    id: newQueueId(),
    // The stored form asks for a variant's name, so a run started with none is given a recipe's only one's.
    run: variant === undefined && name === AUTO_ASSIGN_ACTION ? { kind: 'autoAssign' } : { kind: 'recipe', recipe: name, variant: variant ?? ONE_BLOCK_VARIANT },
    values: others,
    ...chosenAlternative(rowOf(subject), others),
  };
}

/** Has the row of each idea handed over as a mission the session's live read lists go on as that mission's, unless a run of the idea still goes. */
async function followPromotions(context: vscode.ExtensionContext): Promise<void> {
  const read = sessionRead();
  if (read.state !== 'read' || read.ideas.state !== 'read') {
    return;
  }
  const { ideas } = read.ideas;
  const queue = storedQueue(context.workspaceState);
  const followed = queue.rows.reduce((now, { kind, path }) => {
    const made = kind === 'idea' && !runningIdeas().includes(path) ? ideas.find((idea) => idea.path === path)?.document.handover?.mission : undefined;
    const mission = made === undefined ? undefined : read.missions.find((each) => each.mission.path === made)?.mission;
    return (mission === undefined ? undefined : goOnAsMission(now, path, mission)) ?? now;
  }, queue);
  if (followed !== queue) {
    await keep(context, followed);
  }
}

/**
 * Has the row of the idea at `idea`, in the project at `root`, go on as the row of the mission its
 * mark names now, or gives back the cause its action on that mission is held for where none was made.
 */
async function followPromotion(context: vscode.ExtensionContext, root: string, idea: string): Promise<string | undefined> {
  const made = await readPromotion(root, context.asAbsolutePath('bundled/missions.py'), idea);
  if (made.state === 'held') {
    return made.cause;
  }
  const { mission: path, title = titleOf({ kind: 'mission', path }) } = made;
  const followed = goOnAsMission(storedQueue(context.workspaceState), idea, { path, title });
  // With no such row left a re-read had it go on meanwhile, and its action is due as it is then.
  if (followed === undefined || (await keep(context, followed))) {
    again = true;
  }
  return undefined;
}

/** Starts every due action, looking again for as long as something may have made another one due meanwhile, and then tells of the rows found held. */
async function advance(context: vscode.ExtensionContext): Promise<void> {
  if (advancing) {
    again = true;
    return;
  }
  advancing = true;
  try {
    do {
      again = false;
      await startAllDue(context);
      if (!again) {
        await tellHolds(context);
      }
    } while (again);
  } finally {
    advancing = false;
  }
}

/** Looks once at every due action, starting each that can start and having the others shown as held. */
async function startAllDue(context: vscode.ExtensionContext): Promise<void> {
  clearTimeout(unfitTimer);
  const queue = storedQueue(context.workspaceState);
  if (dueActions(queue).length === 0) {
    if (!queue.paused) {
      showHeld(context, new Map());
    }
    return;
  }
  await untilReadSettled(context);
  const root = sessionRoot();
  if (root === undefined) {
    return;
  }
  const held = new Map<string, Hold>();
  for (const { action } of dueActions(storedQueue(context.workspaceState))) {
    const hold = await startDue(context, root, action.id);
    if (hold !== undefined) {
      held.set(action.id, hold);
    }
  }
  showHeld(context, held);
  if ([...held.values()].some((hold) => 'unfit' in hold)) {
    unfitTimer = setTimeout(() => void advance(context), UNFIT_POLL_MS);
    unfitTimer.unref?.();
  }
}

/**
 * Tells of each held row nothing was told of yet, once that is kept with the queue, so that no reload
 * repeats it: in a notification each, or in one for all of them at the first look since the project
 * was opened.
 */
async function tellHolds(context: vscode.ExtensionContext): Promise<void> {
  const together = !toldOnce;
  toldOnce = true;
  const now = storedQueue(context.workspaceState);
  const { rows, queue } = holdsToTell(now);
  if (queue === now || !(await keep(context, queue)) || rows.length === 0) {
    return;
  }
  for (const each of together ? [rows] : rows.map((row) => [row])) {
    notifyQueue(context, heldMessage(each));
  }
}

/** Shows `message` as an information notification whose one button opens the queue's window. */
function notifyQueue(context: vscode.ExtensionContext, message: string): void {
  void Promise.resolve(vscode.window.showInformationMessage(message, OPEN_QUEUE_ACTION)).then((chosen) => {
    if (chosen === OPEN_QUEUE_ACTION) {
      openQueue(context);
    }
  });
}

/** Whether a run goes on the mission or the idea of `row`, or on the idea its mission was made of, whoever started it. */
function busy({ kind, path, idea }: QueueRow): boolean {
  return (kind === 'mission' ? runningMissions() : runningIdeas()).includes(path) || (idea !== undefined && runningIdeas().includes(idea));
}

/** The place of the action of the id `id` in `queue`, where it is due and nothing goes on its mission or idea. */
function freePlace(queue: Queue, id: string): QueuePlace | undefined {
  const place = dueActions(queue).find(({ action }) => action.id === id);
  return place === undefined || busy(place.row) ? undefined : place;
}

const NAMES = new Intl.ListFormat('en', { type: 'conjunction' });

/** The missions at `paths` by their titles, as one list. */
function missionNames(paths: readonly string[]): string {
  return NAMES.format(paths.map((path) => titleOf({ kind: 'mission', path })));
}

/**
 * Why the task work of the mission at `mission`, in the project at `root`, is kept back by tasks being
 * entered beside it: a run going now enters them into a mission of an overlapping scope that holds
 * nothing yet, or whether one does could not be read. Undefined while there is no such run.
 */
async function enteredBeside(context: vscode.ExtensionContext, root: string, mission: string): Promise<Hold | undefined> {
  const entered = [...enteringRuns].map(({ subject }) => subject).filter((subject) => subject !== mission);
  if (entered.length === 0) {
    return undefined;
  }
  const read = await readOverlapping(root, context.asAbsolutePath('bundled/missions.py'), mission);
  if (read.state === 'failed') {
    return { cause: `Whether tasks are being entered in an overlapping scope could not be checked: ${read.cause}` };
  }
  // One that is started holds its scope, which is the gate's to tell.
  const beside = read.missions.filter(({ path, state }) => state === 'defined' && entered.includes(path));
  return beside.length === 0 ? undefined : { cause: `Tasks are being entered into ${missionNames(beside.map(({ path }) => path))}, whose scope overlaps`, awaited: true };
}

/** Why the scope gate of the mission at `mission`, in the project at `root`, keeps its task work back, read afresh, or undefined while it is free. */
async function closedScope(context: vscode.ExtensionContext, root: string, mission: string): Promise<Hold | undefined> {
  const gate = await readGate(root, context.asAbsolutePath('bundled/missions.py'), mission);
  if (gate.state === 'free') {
    return undefined;
  }
  return gate.state === 'held'
    ? { cause: `Its scope is held by ${missionNames(gate.holders)}`, awaited: true }
    : { cause: `Whether its scope is held could not be checked: ${gate.cause}` };
}

/** Why the task work of the mission at `mission`, in the project at `root`, cannot start now, read afresh, or undefined where it can. */
async function keptBack(context: vscode.ExtensionContext, root: string, mission: string): Promise<Hold | undefined> {
  for (;;) {
    const looked = new Set(enteringRuns);
    // The gate is read second, so that a task list committed between the two reads is found by one of them.
    const hold = (await enteredBeside(context, root, mission)) ?? (await closedScope(context, root, mission));
    // The user may have started a further such run while the two were read.
    if (hold !== undefined || [...enteringRuns].every((run) => looked.has(run))) {
      return hold;
    }
  }
}

/**
 * Starts the action of the id `id`, in the project at `root`, where it is still due, nothing goes on
 * its mission or idea, that one still stands, with the question it records on, and a variant of its
 * recipe can be queued. Where its mission or idea ended, or that question is gone, it is passed over
 * instead, and where the mission or idea is gone otherwise, or the mission is not made yet, or the
 * questions cannot be read, or no variant can be queued, or its task work finds the scope held or
 * tasks being entered into an overlapping one, the cause it is held for is given back.
 */
async function startDue(context: vscode.ExtensionContext, root: string, id: string): Promise<Hold | undefined> {
  const found = freePlace(storedQueue(context.workspaceState), id);
  if (found === undefined) {
    return undefined;
  }
  const at = actionSubject(found.row, found.action.run);
  if (at === undefined) {
    const cause = actionKind(found.action.run) === 'mission' ? await followPromotion(context, root, found.row.path) : undefined;
    return cause === undefined ? undefined : { cause };
  }
  const subject = await readSubject(root, context.asAbsolutePath('bundled/missions.py'), at);
  // The user or a run may have changed the queue while the subject was read.
  let queue = storedQueue(context.workspaceState);
  let place = freePlace(queue, id);
  if (place === undefined) {
    return undefined;
  }
  if (subject.state === 'ended') {
    if (await keepMarked(context, passedOver(queue, id, subject.note))) {
      again = true;
    }
    return undefined;
  }
  if (subject.state === 'held') {
    return { cause: subject.cause };
  }
  const question = readOpenQuestion(root, at, place.action);
  if (question.state === 'gone') {
    if (await keepMarked(context, passedOver(queue, id, question.note, 'notRecorded'))) {
      again = true;
    }
    return undefined;
  }
  if (question.state === 'held') {
    return { cause: question.cause };
  }
  let start = startOf(context, root, place);
  if (start !== undefined && 'run' in start && start.taskWork) {
    const hold = await keptBack(context, root, at.path);
    if (hold !== undefined) {
      return hold;
    }
    // The queue may have changed during those reads too, and the action starts as it is now.
    queue = storedQueue(context.workspaceState);
    place = freePlace(queue, id);
    if (place === undefined) {
      return undefined;
    }
    start = startOf(context, root, place);
  }
  if (start === undefined || 'cause' in start) {
    return start;
  }
  claiming = id;
  const marked = await keep(context, asRunning(storedQueue(context.workspaceState), id, start.ranIn));
  claiming = undefined;
  if (!marked || busy(place.row)) {
    if (marked) {
      // A run started by hand while the mark was written goes first.
      await mark(context, id, 'waiting');
    }
    await takeHandRuns(context);
    return undefined;
  }
  let refusal: string | undefined;
  starting = id;
  try {
    refusal = start.run();
  } catch (error) {
    refusal = error instanceof Error ? error.message : String(error);
  }
  const refused = starting !== undefined;
  starting = undefined;
  if (refused) {
    // Told with its row, as any hold no run told of.
    await keep(context, notStarted(storedQueue(context.workspaceState), id, refusal ?? NOT_STARTED));
  }
  return undefined;
}

/**
 * What starts the action at `place` as its button does, or why it cannot be started now: the recipes
 * cannot be read or no longer hold its recipe, or no variant of that one can be queued. Undefined for
 * an action on a mission not made yet.
 */
function startOf(context: vscode.ExtensionContext, root: string, { row, action }: QueuePlace): Start | Hold | undefined {
  const { run, values } = action;
  const at = actionSubject(row, run);
  if (at === undefined) {
    return undefined;
  }
  const { kind, path } = at;
  if (run.kind === 'autoAssign') {
    return { run: () => missionAutoAssign(context, root, path) };
  }
  const read = readRecipeList(context, root);
  if (read.state === 'failed') {
    return unfitFor(`The recipes could not be read: ${read.cause}`);
  }
  const recipe = read.recipes.find((each) => each.name === run.recipe);
  if (recipe === undefined) {
    return unfitFor(`The recipes hold no variant of ${actionName(run)} any more`);
  }
  const filled = [PATH_PLACEHOLDERS[kind], ...Object.keys(values)];
  const found = variantToStart(recipe, recipeAction(read.recipes, run.recipe)?.variants ?? [], run.variant, filled, read.disabled);
  if ('cause' in found) {
    return unfitFor(found.cause);
  }
  const { variant } = found;
  const ranIn = variant.name === run.variant ? {} : { ranIn: variant.name };
  if (kind === 'idea') {
    return {
      run: () => {
        if (recipe.name === BUTTON_RECIPES.promoteIdea) {
          queuedPromotion(path);
        }
        void startOnIdea(context, root, path, { name: recipe.name, variant: variant.name, lines: [...variant.lines] }, values);
        return undefined;
      },
      ...ranIn,
    };
  }
  const entry = variantEntry(recipe, variant, filled);
  if (entry === undefined || entry.kind === 'unknown') {
    return unfitFor(`Its variant ${variant.name} cannot run here`);
  }
  return { run: () => runListed(context, root, path, entry, variant.name, values), ...ranIn, ...(doesTaskWork(recipe, variant) ? { taskWork: true } : {}) };
}

/** Marks the action of the id `id` in the queue as it is stored now, and tells whether it could be kept. */
function mark(context: vscode.ExtensionContext, id: string, state: ActionState): Promise<boolean> {
  return keep(context, inState(storedQueue(context.workspaceState), id, state));
}

/**
 * Keeps `queue`, in which an action was just marked ended or passed over, as `keep` does, and tells
 * that the whole queue is done where that mark was the last one wanting. It is asked of `queue` and
 * not of what is stored once the write is kept, so of two runs ending at once the later alone tells it.
 */
async function keepMarked(context: vscode.ExtensionContext, queue: Queue): Promise<boolean> {
  const kept = await keep(context, queue);
  if (kept && isQueueDone(queue)) {
    notifyQueue(context, QUEUE_DONE_MESSAGE);
  }
  return kept;
}

/** Keeps `queue`, draws it afresh wherever it shows from what is then kept, and tells whether it could be kept, a failure told to the user. */
async function keep(context: vscode.ExtensionContext, queue: Queue): Promise<boolean> {
  try {
    await keepQueue(context.workspaceState, queue);
  } catch (error) {
    void vscode.window.showErrorMessage(`The queue could not be kept: ${error instanceof Error ? error.message : String(error)}`);
    postQueue(context);
    return false;
  }
  queueKept(context);
  return true;
}
