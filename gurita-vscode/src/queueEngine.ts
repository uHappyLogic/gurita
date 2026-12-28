// The queue's engine: what starts the nodes of the canvas's queue as they fall due and marks what
// became of them. It reads and keeps that queue alone (`canvasQueue.ts`).
//
// Each time something may have made a node due, a change the user made to the queue, the end of a run, a
// re-read the session's live read keeps, or an edit in the Settings window, it takes the nodes
// `dueNodes` gives, in the order they were added in, and starts every one whose mission or idea has no
// run going, however many runs already go. A node only laid out, its flow not started by the user, is
// never among them. An action is started as its button starts it, through the same functions, by the
// path of its mission or idea and with the values it was queued with, in its kept variant as the recipes
// hold it at that moment, or, where that one is gone or can no longer be queued, in another one of its
// recipe that can (`variantToStart` in `queueVariants.ts`), which is noted on its node. Where none can,
// or its recipe is gone, it stays waiting with that cause shown, and is looked at again every
// `UNFIT_POLL_MS` until one can, since nothing tells of a recipe file edited by hand.
//
// Just before an action would start, its mission or idea is looked at afresh (`queueSubject.ts`).
// Where that one ended, the mission finished or the idea handed over, the node is passed over with a
// note and what waits for it goes on; where it was removed without that, or how it ended cannot be read,
// the node stays waiting, and so holds what waits for it, with the cause shown until it stands again or
// the user removes the node. One that stands is started on whatever step it has reached. An answer, a
// chosen alternative, or an idea input then has its question looked up there too: where that one, or the
// alternative, is gone, the node is passed over as not recorded, with nothing told but on it, and what
// waits for it goes on.
//
// An action that derives, adds, or completes tasks (`doesTaskWork`) has two more things looked at last
// of all, once, ahead of everything it runs (`keptBack`). The first is whether a run is going, started
// here or by hand, whose lines enter tasks (`entersTasks`) into a mission of an overlapping scope that
// holds nothing yet (`enteredBeside`), which the gate cannot tell before that run commits its task
// list. The second is its mission's scope gate (`closedScope`). While such a run goes, or another
// started mission holds the scope, or either could not be checked, the node stays waiting with that
// cause, the other mission named, and is looked at again as any held node is: that run's end calls
// for a look, and its commit and a holder's finish commit each set off a re-read. As the due nodes
// are started one after another in the order they were added in, the earlier one of two that would enter
// tasks side by side starts, and the later one finds its run going. No other action is looked at so, nor
// is a run started by hand.
//
// The nodes of an idea go on as those of the mission its promotion makes, whoever started that one:
// at each re-read kept, once no run goes on the idea and its handover mark names a mission the read
// lists (`followPromotions`), also under a pause. A node for that mission whose turn comes while it is
// still the idea's has the mark read afresh, and is held with the cause where no mission was made
// (`followPromotion`). A promotion started here opens no window (`queuedPromotion` in `pane.ts`).
//
// Nothing is started before the re-read a run's end sets off has settled, since the task run and
// Auto-assign take their tasks from the session's live read. A node is marked running in the stored
// queue before its run starts, so none is ever started twice, and done or stopped from its run's end as
// `runs.ts` tells it, by the one `SubjectRun` both are told with. One whose run could not be started is
// marked stopped, with the reason its button would tell kept as its note. The terminal of a run
// started here, and of every run following it, is not shown by itself (`quiet`). A pause holds back
// starts alone: `dueNodes` gives none, and the ends of the runs going are marked all the same.
//
// Of the ends of the runs started here `runs.ts` notifies those that stopped alone (`quiet`). One
// notification tells that the whole queue is done, as the write is kept that leaves nothing in it
// waiting, running, or stopped (`keepMarked`): the end of its last run, or the passing over of what
// was left behind that one. What the user counts as done, removes, or clears shows none.
//
// Where a review round finishes and its mission's question document, read as the run ends, holds no
// open question, the rounds joined directly behind it are marked skipped in the same write that marks
// it done (`passOverRounds`), also under a pause, so none of them can start in between. A round is
// passed over at no other moment, so one behind another action always runs.
//
// A condition is decided as the run before it ends as done, in that same write and after the rounds
// were passed over, by whether its mission or idea then holds an open question (`decideConditions`), also
// under a pause. One not decided so is decided at the next look at what is due, ahead of every start
// (`decideDue`): one whose way in was done before, counted as done, or passed over, or whose question
// document could not be read as the run ended. There its mission or idea is looked at first, as an
// action's is: a condition on a finished mission is passed over, one on an idea handed over goes on as
// one of the mission made of it, and one that cannot be answered holds both its ways with the cause.
//
// A mission or an idea that becomes held with no run stopping at that moment is told of in one
// notification naming it and what holds it, its button opening the queue's window (`tellHolds`): by a
// node whose run was cut off, whose mission or idea is gone or not made yet, whose question document
// cannot be read, whose run could not be started, or that waits for a node the user removed. It is looked
// for at the end of every look at the due nodes, so that what each is held for is known, and those the
// first look since the project was opened finds held share one notification. That a hold was told of is
// kept on its node (`told`), as is, in the write that marks the stop, that a run told of its own. A node
// that waits for another mission's work or for a variant, and starts by itself (`awaited`), is told of
// in no notification.
//
// A run ends with the editor, so as the project is opened the engine first marks every node still
// noted as running stopped, whatever its run had done, and then starts what is due as after any other
// change (`goOnWithQueue`): once the first live read has settled, which it starts itself where
// something is due, and nothing where the queue was left paused.
//
// A run started by hand on a mission or an idea of the queue is given a running node of its own there,
// ahead of the waiting ones (`takeHandRun`), and marked at its end as a queued one is, so it keeps
// back and holds what a queued run would. It gets it at its start, or, where nothing waited there by
// then, as soon as something does. Where a stopped node holds all that waits there it gets none, and one
// that ends meanwhile leaves no trace.
//
// An action clicked on a page or an idea's side-bar row while a run of its mission or idea goes comes
// here too (`onClickBehindRun` in `pane.ts`) and gets a released node directly behind the run, ahead of
// what waits there (`addBehindRun`), several clicked during one run in the order of their clicks, also
// where the first one's text was typed last. Which ones those are is kept in memory until the next run
// on it starts, since a run going ends with the editor.

import * as vscode from 'vscode';
import { AUTO_ASSIGN_ACTION } from './autoAssign';
import { NewNode } from './canvasChanges';
import { dueConditions, dueNodes, isCanvasQueueDone, subjectKey } from './canvasDue';
import { changeCanvas, keepCanvas, onCanvasChanged, showHeld } from './canvasKeeping';
import { CanvasNode, CanvasQueue, NodeSubject, Outcome, inNodeState, newQueueId, storedCanvasQueue, withNodesTold } from './canvasQueue';
import { addBehindRun, decideCondition, decideConditions, goOnAsMission, passOverRounds, stopCutOff, takeHandRun } from './canvasUpkeep';
import { actionName } from './canvasWords';
import { Hold, canvasHeldMessage, canvasHoldsToTell } from './canvasWork';
import { startOnIdea } from './ideaWindow';
import { readOverlapping } from './live';
import { ClickBehindRun, missionAutoAssign, onClickBehindRun, onSessionRead, onStartingSelection, queuedPromotion, readRecipeList, runListed, sessionRead, sessionRoot, untilReadSettled } from './pane';
import { PATH_PLACEHOLDERS, actionKind, actionSubject, doesTaskWork, entersTasks, recipeAction } from './queueActions';
import { chosenAlternative } from './queueAdding';
import { CONVERGED, NO_IDEA_NAMED, leavesNoQuestion, readCondition, readOpenQuestion, readPromotion, readSubject } from './queueSubject';
import { variantToStart } from './queueVariants';
import { openQueue } from './queueWindow';
import { BUTTON_RECIPES, ONE_BLOCK_VARIANT, variantEntry } from './recipes';
import { RunSubject, SubjectRun, SubjectRunEnd, SubjectRunListener, runningIdeas, runningMissions } from './runs';
import { readGate } from './stops';

/** How often, in milliseconds, an action whose recipe has no variant to be queued in is looked at afresh. */
export const UNFIT_POLL_MS = 2000;

/** The notification that the whole queue is done. */
export const QUEUE_DONE_MESSAGE = 'The whole queue is done.';

/** The action that names the one button of that notification and of one telling of a hold, opening the queue's window. */
export const OPEN_QUEUE_ACTION = 'Open queue';

/** What is noted on a node whose run did not start with nothing told of why. */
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

/** The timer looking again at the nodes held as `unfit`, standing while there is one. */
let unfitTimer: ReturnType<typeof setTimeout> | undefined;

/** The id of the node each run belongs to, one the queue started or one started by hand and given a node. */
const queuedRuns = new WeakMap<SubjectRun, string>();

/** The runs started by hand that are going, given a node or not. */
const handRuns = new Set<SubjectRun>();

/** The runs going, started here or by hand, whose lines enter tasks into their mission's list. */
const enteringRuns = new Set<SubjectRun>();

/** The nodes of the actions clicked while the run now going on a mission or an idea goes, each its id and its click's place among all clicks, by `subjectKey`. */
const clickedBehind = new Map<string, { id: string; order: number }[]>();

/** The id of the node being marked running, whose start a run started by hand can still get ahead of. */
let claiming: string | undefined;

/** The id of the node being started, from just before its start until its run is told as started. */
let starting: string | undefined;

/** Whether the due nodes are being started, and whether something may have made another one due since. */
let advancing = false;
let again = false;

/** Whether what is held was looked for since the project was opened. */
let toldOnce = false;

/** Has the due nodes started from now on, and gives back what `runs.ts` is to tell each run's start and end. */
export function registerQueueEngine(context: vscode.ExtensionContext): SubjectRunListener {
  const look = (): void => {
    // Kept before the calls after it read the queue, so a run going on a mission finds its nodes.
    void followPromotions(context);
    void takeHandRuns(context);
    void advance(context);
  };
  context.subscriptions.push(
    onCanvasChanged(look),
    onSessionRead(look),
    onStartingSelection(look),
    onClickBehindRun((click) => void queueBehindRun(context, click)),
    { dispose: () => clearTimeout(unfitTimer) },
  );
  return {
    quiet: () => starting !== undefined,
    started: (run) => {
      clickedBehind.delete(subjectKey(runsOn(run.subject)));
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
 * Has the queue go on as the project is opened: every node whose run the last close, reload, or
 * restart of the editor cut off is marked stopped, and then the due ones are started. It is called
 * once, by the activation itself, after everything a run tells its start to is registered: the mark is
 * made before this returns, so no run of this session can be taken for one cut off.
 */
export async function goOnWithQueue(context: vscode.ExtensionContext): Promise<void> {
  const stopped = stopCutOff(storedCanvasQueue(context.workspaceState));
  if (stopped !== undefined) {
    await keepCanvas(context, stopped);
  }
  await advance(context);
}

/** The mission or the idea `subject` of a run by its kind and its path. */
function runsOn(subject: RunSubject): Pick<NodeSubject, 'kind' | 'path'> {
  return typeof subject === 'string' ? { kind: 'mission', path: subject } : { kind: 'idea', path: subject.idea };
}

/** The title of the mission or the idea at `path` as the session's live read holds it, or undefined where it holds none. */
function readTitle({ kind, path }: Pick<NodeSubject, 'kind' | 'path'>): string | undefined {
  const read = sessionRead();
  if (read.state !== 'read') {
    return undefined;
  }
  const ideas = read.ideas.state === 'read' ? read.ideas.ideas : [];
  return kind === 'mission' ? read.missions.find(({ mission }) => mission.path === path)?.mission.title : ideas.find((idea) => idea.path === path)?.title;
}

/** The mission or the idea a run goes on as a new node of `queue` names it: under the title read, else under the one its nodes there carry, else under its path. */
function newSubject({ nodes }: CanvasQueue, subject: RunSubject): NodeSubject {
  const at = runsOn(subject);
  const noted = nodes.find((node) => subjectKey(node.subject) === subjectKey(at))?.subject.title;
  return { ...at, title: readTitle(at) ?? noted ?? at.path };
}

/** Puts the action clicked as `click` directly behind the run going on its mission or idea, in the order of the clicks made during that run. */
async function queueBehindRun(context: vscode.ExtensionContext, { subject, run, values, order }: ClickBehindRun): Promise<void> {
  const at = runsOn(subject);
  const key = subjectKey(at);
  const clicked = clickedBehind.get(key) ?? [];
  const id = newQueueId();
  clickedBehind.set(key, [...clicked, { id, order }]);
  const ahead = clicked.filter((each) => each.order < order).map((each) => each.id);
  const added = { id, run, values, ...chosenAlternative(at, values) };
  await changeCanvas(context, 'The action was not queued', (queue) => ({ queue: addBehindRun(queue, { ...added, subject: newSubject(queue, subject) }, ahead) }));
}

/**
 * Marks the node `run` belongs to, where it has one, as `end` says, the review rounds joined directly behind
 * a round that converged passed over with it and the conditions that come next decided, and starts what
 * that end, or the mission or idea now free, made due.
 */
async function runEnded(context: vscode.ExtensionContext, run: SubjectRun, { done, ...stoppedOn }: SubjectRunEnd): Promise<void> {
  handRuns.delete(run);
  enteringRuns.delete(run);
  const id = queuedRuns.get(run);
  if (id !== undefined) {
    const marked = inNodeState(storedCanvasQueue(context.workspaceState), id, done ? 'done' : 'stopped', { end: stoppedOn });
    // The run tells of its own stop, or is not to be told of, so the hold it begins is not told of again.
    const ended = done ? marked : withNodesTold(marked, (node) => node.id === id, true);
    const passed = done ? passOverRounds(ended, id, CONVERGED) : ended;
    const left = passed !== ended && converged(run) ? passed : ended;
    await keepMarked(context, done ? decideConditions(left, (node) => outcomeNow(left, node)) : left);
  }
  await advance(context);
}

/** Whether the mission `run` ran on holds no open question now. */
function converged({ subject }: SubjectRun): boolean {
  const root = sessionRoot();
  return root !== undefined && typeof subject === 'string' && leavesNoQuestion(root, subject);
}

/** The outcome the condition `node` of `queue` has now, or undefined where a run still goes on its mission or idea or it cannot be told. */
function outcomeNow(queue: CanvasQueue, { subject, run }: CanvasNode): Outcome | undefined {
  const root = sessionRoot();
  if (root === undefined || run.kind !== 'condition' || busy(queue, subject)) {
    return undefined;
  }
  const read = readCondition(root, subject, run.asks);
  return read.state === 'decided' ? read.outcome : undefined;
}

/** Gives every run started by hand that is going a node of its mission or idea, where it has none yet and something waits there for it to keep back. */
async function takeHandRuns(context: vscode.ExtensionContext): Promise<void> {
  for (const run of [...handRuns]) {
    const queue = storedCanvasQueue(context.workspaceState);
    const key = subjectKey(runsOn(run.subject));
    // A node being marked running reads as started, though this run may yet go ahead of it.
    const claimed = queue.nodes.some((node) => node.id === claiming && subjectKey(node.subject) === key);
    if (!handRuns.has(run) || queuedRuns.has(run) || claimed) {
      continue;
    }
    const added = handNode(queue, run);
    const taken = takeHandRun(queue, added);
    if (taken === undefined) {
      continue;
    }
    queuedRuns.set(run, added.id);
    if (!(await keepCanvas(context, taken))) {
      queuedRuns.delete(run);
    }
  }
}

/** The node `run`, started by hand, gets in `queue`. */
function handNode(queue: CanvasQueue, { subject, action: { name, variant, values } }: SubjectRun): NewNode {
  const at = newSubject(queue, subject);
  const { [PATH_PLACEHOLDERS[at.kind]]: _, ...others } = values;
  return {
    id: newQueueId(),
    subject: at,
    // The stored form asks for a variant's name, so a run started with none is given a recipe's only one's.
    run: variant === undefined && name === AUTO_ASSIGN_ACTION ? { kind: 'autoAssign' } : { kind: 'recipe', recipe: name, variant: variant ?? ONE_BLOCK_VARIANT },
    values: others,
    ...chosenAlternative(at, others),
  };
}

/** Has the nodes of each idea handed over as a mission the session's live read lists go on as that mission's, unless a run of the idea still goes. */
async function followPromotions(context: vscode.ExtensionContext): Promise<void> {
  const read = sessionRead();
  if (read.state !== 'read' || read.ideas.state !== 'read') {
    return;
  }
  const { ideas } = read.ideas;
  const queue = storedCanvasQueue(context.workspaceState);
  const queued = new Set(queue.nodes.filter(({ subject }) => subject.kind === 'idea').map(({ subject }) => subject.path));
  const followed = [...queued].reduce((now, path) => {
    const made = runningIdeas().includes(path) ? undefined : ideas.find((idea) => idea.path === path)?.document.handover?.mission;
    const mission = made === undefined ? undefined : read.missions.find((each) => each.mission.path === made)?.mission;
    return (mission === undefined ? undefined : goOnAsMission(now, path, mission)) ?? now;
  }, queue);
  if (followed !== queue) {
    await keepCanvas(context, followed);
  }
}

/**
 * Has the nodes of the idea at `idea`, in the project at `root`, go on as those of the mission its mark
 * names now, or gives back the cause its node for that mission is held for where none was made.
 */
async function followPromotion(context: vscode.ExtensionContext, root: string, idea: string): Promise<string | undefined> {
  const made = await readPromotion(root, context.asAbsolutePath('bundled/missions.py'), idea);
  if (made.state === 'held') {
    return made.cause;
  }
  const { mission: path, title = readTitle({ kind: 'mission', path }) ?? path } = made;
  const followed = goOnAsMission(storedCanvasQueue(context.workspaceState), idea, { path, title });
  // With no such node left a re-read had them go on meanwhile, and this one is due as it is then.
  if (followed === undefined || (await keepCanvas(context, followed))) {
    again = true;
  }
  return undefined;
}

/** Starts every due node, looking again for as long as something may have made another one due meanwhile, and then tells of what was found held. */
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

/** Looks once at every condition to be decided and then at every due node, deciding and starting each that can be and having the others shown as held. */
async function startAllDue(context: vscode.ExtensionContext): Promise<void> {
  clearTimeout(unfitTimer);
  const queue = storedCanvasQueue(context.workspaceState);
  if (dueNodes(queue).length === 0 && dueConditions(queue).length === 0) {
    if (!queue.paused) {
      showHeld(new Map());
    }
    return;
  }
  await untilReadSettled(context);
  const root = sessionRoot();
  if (root === undefined) {
    return;
  }
  const held = await decideDue(context, root);
  for (const { id } of dueNodes(storedCanvasQueue(context.workspaceState))) {
    const hold = await startDue(context, root, id);
    if (hold !== undefined) {
      held.set(id, hold);
    }
  }
  showHeld(held);
  if ([...held.values()].some((hold) => 'unfit' in hold)) {
    unfitTimer = setTimeout(() => void advance(context), UNFIT_POLL_MS);
    unfitTimer.unref?.();
  }
}

/** Decides every condition that is to be decided now, and those that come next by that, in the project at `root`, and gives back why each one that cannot be is held. */
async function decideDue(context: vscode.ExtensionContext, root: string): Promise<Map<string, Hold>> {
  const held = new Map<string, Hold>();
  const looked = new Set<string>();
  for (;;) {
    const next = dueConditions(storedCanvasQueue(context.workspaceState)).find(({ id }) => !looked.has(id));
    if (next === undefined) {
      return held;
    }
    looked.add(next.id);
    const hold = await decideNode(context, root, next);
    if (hold !== undefined) {
      held.set(next.id, hold);
    }
  }
}

/**
 * Decides the condition `asked`, in the project at `root`, where nothing goes on its mission or idea and
 * that one still stands. On a finished mission it is passed over, on an idea handed over the nodes go on as
 * those of the mission made, for a further look, and where it cannot be answered the cause it is held for
 * is given back.
 */
async function decideNode(context: vscode.ExtensionContext, root: string, asked: CanvasNode): Promise<Hold | undefined> {
  if (busy(storedCanvasQueue(context.workspaceState), asked.subject)) {
    return undefined;
  }
  const subject = await readSubject(root, context.asAbsolutePath('bundled/missions.py'), asked.subject);
  // The user or a run may have changed the queue while the subject was read.
  const queue = storedCanvasQueue(context.workspaceState);
  const node = dueConditions(queue).find(({ id }) => id === asked.id);
  if (node === undefined || node.run.kind !== 'condition' || busy(queue, node.subject)) {
    return undefined;
  }
  if (subjectKey(node.subject) !== subjectKey(asked.subject)) {
    again = true;
    return undefined;
  }
  if (subject.state === 'held') {
    return { cause: subject.cause };
  }
  if (subject.state === 'ended') {
    if (node.subject.kind === 'idea') {
      const cause = await followPromotion(context, root, node.subject.path);
      return cause === undefined ? undefined : { cause };
    }
    await keepMarked(context, inNodeState(queue, node.id, 'skipped', { note: subject.note }));
    return undefined;
  }
  const read = readCondition(root, node.subject, node.run.asks);
  if (read.state === 'held') {
    return { cause: read.cause };
  }
  await keepMarked(context, decideCondition(queue, node.id, read.outcome));
  return undefined;
}

/**
 * Tells of each mission or idea with a hold nothing was told of yet, once that is kept with the queue,
 * so that no reload repeats it: in a notification each, or in one for all of them at the first look
 * since the project was opened.
 */
async function tellHolds(context: vscode.ExtensionContext): Promise<void> {
  const together = !toldOnce;
  toldOnce = true;
  const now = storedCanvasQueue(context.workspaceState);
  const { held, queue } = canvasHoldsToTell(now);
  if (queue === now || !(await keepCanvas(context, queue)) || held.length === 0) {
    return;
  }
  for (const each of together ? [held] : held.map((one) => [one])) {
    notifyQueue(context, canvasHeldMessage(each));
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

/** Whether a run goes on the mission or the idea `subject` of a node of `queue`, or on the idea that mission was made of, whoever started it. */
function busy({ nodes }: CanvasQueue, subject: NodeSubject): boolean {
  const { kind, path } = subject;
  // A node the mission got by itself names no idea, but others of that mission may.
  const ideas = nodes.filter((node) => subjectKey(node.subject) === subjectKey(subject)).map((node) => node.subject.idea);
  return (kind === 'mission' ? runningMissions() : runningIdeas()).includes(path) || runningIdeas().some((idea) => ideas.includes(idea));
}

/** The node of the id `id` in `queue`, where it is due and nothing goes on its mission or idea. */
function startable(queue: CanvasQueue, id: string): CanvasNode | undefined {
  const node = dueNodes(queue).find((each) => each.id === id);
  return node === undefined || busy(queue, node.subject) ? undefined : node;
}

const NAMES = new Intl.ListFormat('en', { type: 'conjunction' });

/** The missions at `paths` by their titles, as one list. */
function missionNames(paths: readonly string[]): string {
  return NAMES.format(paths.map((path) => readTitle({ kind: 'mission', path }) ?? path));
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
 * Starts the node of the id `id`, in the project at `root`, where it is still due, nothing goes on
 * its mission or idea, that one still stands, with the question it records on, and a variant of its
 * recipe can be queued. Where its mission or idea ended, or that question is gone, it is passed over
 * instead, and where the mission or idea is gone otherwise, or the mission is not made yet, or the
 * action runs on an idea its mission was not made of here, or the
 * questions cannot be read, or no variant can be queued, or its task work finds the scope held or
 * tasks being entered into an overlapping one, the cause it is held for is given back.
 */
async function startDue(context: vscode.ExtensionContext, root: string, id: string): Promise<Hold | undefined> {
  const found = startable(storedCanvasQueue(context.workspaceState), id);
  if (found === undefined) {
    return undefined;
  }
  const at = actionSubject(found.subject, found.run);
  if (at === undefined) {
    // A saved flow can put an action on an idea onto a mission that began as none here.
    const cause = actionKind(found.run) === 'mission' ? await followPromotion(context, root, found.subject.path) : NO_IDEA_NAMED;
    return cause === undefined ? undefined : { cause };
  }
  const subject = await readSubject(root, context.asAbsolutePath('bundled/missions.py'), at);
  // The user or a run may have changed the queue while the subject was read.
  let queue = storedCanvasQueue(context.workspaceState);
  let node = startable(queue, id);
  if (node === undefined) {
    return undefined;
  }
  if (subject.state === 'ended') {
    if (await keepMarked(context, inNodeState(queue, id, 'skipped', { note: subject.note }))) {
      again = true;
    }
    return undefined;
  }
  if (subject.state === 'held') {
    return { cause: subject.cause };
  }
  const question = readOpenQuestion(root, at, node);
  if (question.state === 'gone') {
    if (await keepMarked(context, inNodeState(queue, id, 'notRecorded', { note: question.note }))) {
      again = true;
    }
    return undefined;
  }
  if (question.state === 'held') {
    return { cause: question.cause };
  }
  let start = startOf(context, root, node);
  if (start !== undefined && 'run' in start && start.taskWork) {
    const hold = await keptBack(context, root, at.path);
    if (hold !== undefined) {
      return hold;
    }
    // The queue may have changed during those reads too, and the node starts as it is now.
    queue = storedCanvasQueue(context.workspaceState);
    node = startable(queue, id);
    if (node === undefined) {
      return undefined;
    }
    start = startOf(context, root, node);
  }
  if (start === undefined || 'cause' in start) {
    return start;
  }
  claiming = id;
  const marked = await keepCanvas(context, inNodeState(storedCanvasQueue(context.workspaceState), id, 'running', { ranIn: start.ranIn }));
  claiming = undefined;
  if (!marked || busy(storedCanvasQueue(context.workspaceState), node.subject)) {
    if (marked) {
      // A run started by hand while the mark was written goes first.
      await keepCanvas(context, inNodeState(storedCanvasQueue(context.workspaceState), id, 'waiting'));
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
    // Told as any hold no run told of.
    await keepCanvas(context, inNodeState(storedCanvasQueue(context.workspaceState), id, 'stopped', { note: refusal ?? NOT_STARTED }));
  }
  return undefined;
}

/**
 * What starts the action of a node as its button does, or why it cannot be started now: the recipes
 * cannot be read or no longer hold its recipe, or no variant of that one can be queued. Undefined for
 * an action on a mission not made yet.
 */
function startOf(context: vscode.ExtensionContext, root: string, { subject, run, values }: CanvasNode): Start | Hold | undefined {
  const at = actionSubject(subject, run);
  // A condition runs nothing and is decided, never started.
  if (at === undefined || run.kind === 'condition') {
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

/**
 * Keeps `queue`, in which a node was just marked ended or passed over, as `keepCanvas` does, and tells
 * that the whole queue is done where that mark was the last one wanting. It is asked of `queue` and
 * not of what is stored once the write is kept, so of two runs ending at once the later alone tells it.
 */
async function keepMarked(context: vscode.ExtensionContext, queue: CanvasQueue): Promise<boolean> {
  const kept = await keepCanvas(context, queue);
  if (kept && isCanvasQueueDone(queue)) {
    notifyQueue(context, QUEUE_DONE_MESSAGE);
  }
  return kept;
}
