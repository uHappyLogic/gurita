// The queue's window: one webview panel of its own in the editor area for the whole project, opened
// by the Queue command, which the Command Palette offers and which the side-bar view's title bar and
// the editor title bar of every mission's and idea's window run as an icon action beside Settings,
// and revealed when it is already open. Nothing else opens it by itself: no run, no change of the queue,
// and no reload does, so its view type has no serializer and a window open before a restart or a window
// reload is not restored.
//
// Its `webview.html` is set once, to the page shell every window shares with the page script
// `out/webview/queue.js`, which posts a ready message on every load and draws the canvas it is answered
// with: the queue `workspaceState` holds, as `canvasPosted.ts` words it for the page, with the recipes
// read afresh. The canvas is posted again while the window is open by `postQueue`, after each change of
// the queue kept, whoever made it, and each change of what its nodes are held for, after a run's start or
// end, a re-read of the session's live read, and an edit of the recipes in the Settings window. While a
// node runs, its run is also looked at every `RUN_POLL_MS`, since nothing tells of a new task in flight.
//
// The window's controls pause the whole queue or resume it, and clear everything done, and a node dropped
// on the page is kept at that place. One control adds a node for a mission or an idea picked first, and
// the one on each node's edge the next node behind it, on the same idea or mission; what either needs is
// asked for as `queueAdding.ts` states, before anything is changed, and the page then shows the added
// node. One on a waiting node removes it, and one on each flow holding a node only laid out starts that
// flow, releasing the nodes it holds by then, beside the pause, which goes on holding them. A stopped
// node is run again, counted as done, or removed, the only ways what it holds goes on. The text of one not
// recorded is copied, or used for a new action put in its place, until the user dismisses it there. A
// node done clears what is done of its idea or mission alone. One whose mission is gone from the live read
// and stands finished in the project's record opens that finished mission's window; the record is read
// while the queue's window is open and holds such a node not yet found there, as its page loads and after
// each re-read (`lookForFinishes`). From the settings area the page opens beside the canvas a waiting node
// is given another variant, checked as one added is, or put on another question, alternative, or decision
// standing open by then, and its typed text is edited in the input panel, and a waiting condition is
// given another thing to ask. A line drawn
// on the page from one node to another has the second wait for the first, on the outcome whose exit it
// leaves where that is a condition, and one cut there ends that
// wait. By keyboard the same lines are drawn and cut from a waiting node, the other node picked from a list
// as `queueArranging.ts` states: what the node waits for, or which of its own idea or mission it runs before
// or after. The nodes marked on the page are saved as a flow under a name asked for, as `flowSaving.ts`
// states, which changes nothing in the queue. With the queue the page is posted the saved flows, read afresh
// each time, for the palette at the canvas's edge. One dragged from there onto the nodes of an idea or a mission
// is added for that one, and one dropped beside them, or picked in the palette with no place, for the mission or
// the idea then asked for; all its nodes are only laid out, and the page shows the first. A change is made on the queue as it is stored by then, through `changeCanvas`, so the engine
// hears of it; one the queue refuses, as a line that would close a circle, is told with its reason and
// leaves the queue as it was.

import * as os from 'node:os';
import * as vscode from 'vscode';
import { CanvasChange, NewNode, addNode, changeCondition, changeSelected, changeText, changeVariant, clearDone, countAsDone, dismissNode, moveNode, refused, removeNode, runAgain } from './canvasChanges';
import { changeCanvas, onCanvasKept } from './canvasKeeping';
import { addBehind, addFlow, addInPlace, cutLine, drawLine, startFlow } from './canvasLines';
import { PostedCanvas, PostedSavedFlow, canvasRefusalText, holdsValues, postedCanvas, postedSavedFlows } from './canvasPosted';
import { CanvasNode, CanvasQueue, NodePlace, NodeSubject, OUTCOMES, Outcome, newQueueId, storedCanvasQueue } from './canvasQueue';
import { RunFacts, keptText, subjectName } from './canvasWords';
import { heldCause } from './canvasWork';
import { saveMarked } from './flowSaving';
import { readFinishedMissions } from './finishedMissions';
import { openFinishedWindow } from './finishedWindow';
import { onRunningPosted, onSessionRead, onStartingSelection, pageShell, readRecipeList, sessionRead, sessionRoot, startLiveRead, webviewOptions } from './pane';
import { askAction, askSubject, standingValues } from './queueAdding';
import { againRefusal, askOrder, askOtherText, askWait, variantRefusal } from './queueArranging';
import { ideaRunNote, missionTaskInFlight, runNotes } from './runs';
import { SavedFlow, readSavedFlows, savedFlowsFile } from './savedFlows';

/** The view type of the queue's window. */
export const QUEUE_VIEW_TYPE = 'gurita.queue';

/** The command that opens the queue's window, or brings it forward. */
export const QUEUE_COMMAND = 'gurita.openQueue';

/** The title of the window's editor tab. */
export const QUEUE_TITLE = 'Gurita Queue';

/** The built-in codicon of the window's editor tab, which the Queue command carries too. */
export const QUEUE_ICON = 'list-ordered';

/** How often, in milliseconds, the runs of the running nodes are looked at afresh while the window is open. */
export const RUN_POLL_MS = 1000;

/** What the window's page posts, one that a control on a node asks for (`NODE_ASKS`) with that node's id. */
type QueuePageMessage = {
  type?: string;
  paused?: unknown;
  id?: unknown;
  /** The ids of the nodes marked to be saved as a flow. */
  nodes?: unknown;
  /** The ids of the two nodes a line joins, `to` waiting for `from`. */
  from?: unknown;
  to?: unknown;
  /** The outcome of the condition whose exit a line leaves, or whose `+` was pressed; left out for an action. */
  exit?: unknown;
  /** Where a node was dropped, or the first node of a saved flow is to stand. */
  place?: { x?: unknown; y?: unknown } | null;
  /** The name of the saved flow to put on the canvas, and the id of a node of the idea or mission it was dropped on. */
  name?: unknown;
  on?: unknown;
  /** What was picked in a node's settings: a variant's name, what a condition asks, or selected values by placeholder. */
  value?: unknown;
};

/** What the extension posts to the window's page. */
export interface QueueMessage {
  type: 'queue';
  queue: PostedCanvas;
  /** The saved flows, for the page's palette, or, with none, why they could not be read. */
  saved: { readonly flows: readonly PostedSavedFlow[]; readonly failed?: string };
  /** The id of a node just added at the page's asking, for the page to bring into view and select. */
  show?: string;
}

/** The open window's panel, undefined while it is closed. */
let queuePanel: vscode.WebviewPanel | undefined;

/** The timer looking at the running nodes' runs, standing while the window is open and a node runs. */
let runTimer: ReturnType<typeof setInterval> | undefined;

/** What the runs of the running nodes were posted as last, as text to compare. */
let postedRuns = '';

/** The missions gone from the live read that the project's record was found to hold as finished, by path. */
const finishes = new Set<string>();

/** Registers the Queue command and what has the open window drawn afresh. */
export function registerQueueWindow(context: vscode.ExtensionContext): void {
  const redraw = (): void => postQueue(context);
  context.subscriptions.push(
    vscode.commands.registerCommand(QUEUE_COMMAND, () => openQueue(context)),
    onCanvasKept(redraw),
    onRunningPosted(redraw),
    onSessionRead(() => {
      redraw();
      void lookForFinishes(context);
    }),
    onStartingSelection(redraw),
    { dispose: stopWatching },
  );
}

/** Opens the queue's window in the editor area, or reveals it when it is already open, starting the session's live read when nothing has, as every Gurita command does. */
export function openQueue(context: vscode.ExtensionContext): void {
  startLiveRead(context);
  if (queuePanel !== undefined) {
    queuePanel.reveal();
    return;
  }
  const panel = vscode.window.createWebviewPanel(QUEUE_VIEW_TYPE, QUEUE_TITLE, vscode.ViewColumn.Active, webviewOptions(context));
  queuePanel = panel;
  // A codicon as a webview panel's icon is typed from VS Code 1.108 on, above the engine floor, as
  // the mission windows' is.
  (panel as { iconPath?: vscode.IconPath }).iconPath = new vscode.ThemeIcon(QUEUE_ICON);
  const scripts = vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
  panel.webview.html = pageShell(panel.webview, [vscode.Uri.joinPath(scripts, 'text.js'), vscode.Uri.joinPath(scripts, 'queue.js')], QUEUE_TITLE);
  panel.webview.onDidReceiveMessage(
    (message: QueuePageMessage) => {
      if (queuePanel !== panel) {
        return;
      }
      if (message?.type === 'ready') {
        postQueue(context);
        void lookForFinishes(context);
      } else if (message?.type === 'setPaused' && typeof message.paused === 'boolean') {
        void setPaused(context, message.paused);
      } else if (message?.type === 'clearDone') {
        void change(context, NOT_CLEARED, (queue) => clearDone(queue));
      } else if (message?.type === 'addNode') {
        void addNew(context);
      } else if (message?.type === 'saveFlow' && Array.isArray(message.nodes)) {
        void saveNodes(context, message.nodes);
      } else if (message?.type === 'placeFlow' && typeof message.name === 'string') {
        void placeFlow(context, message.name, typeof message.on === 'string' ? message.on : undefined, placeOf(message));
      } else if (typeof message?.type === 'string' && Object.hasOwn(NODE_ASKS, message.type) && typeof message.id === 'string') {
        void NODE_ASKS[message.type](context, message.id, outcomeOf(message.exit));
      } else if (message?.type === 'changeVariant' && typeof message.id === 'string' && typeof message.value === 'string') {
        void changeNodeVariant(context, message.id, message.value);
      } else if (message?.type === 'changeCondition' && typeof message.id === 'string' && typeof message.value === 'string') {
        const { id, value } = message;
        void change(context, 'The condition was not changed', (queue) => changeCondition(queue, id, value));
      } else if (message?.type === 'changeSelected' && typeof message.id === 'string' && typeof message.value === 'object' && message.value !== null) {
        void changeNodeSelected(context, message.id, message.value as Record<string, string>);
      } else if (message?.type === 'drawLine' && typeof message.from === 'string' && typeof message.to === 'string') {
        const { from, to, exit } = message;
        void change(context, NOT_DRAWN, (queue) => drawLine(queue, from, to, outcomeOf(exit)));
      } else if (message?.type === 'cutLine' && typeof message.from === 'string' && typeof message.to === 'string') {
        const { from, to } = message;
        void change(context, NOT_CUT, (queue) => cutLine(queue, from, to));
      } else if (message?.type === 'moveNode' && typeof message.id === 'string') {
        const place = placeOf(message);
        if (place !== undefined) {
          void placeNode(context, message.id, place);
        }
      }
    },
    undefined,
    context.subscriptions,
  );
  panel.onDidDispose(
    () => {
      if (queuePanel === panel) {
        queuePanel = undefined;
        stopWatching();
      }
    },
    undefined,
    context.subscriptions,
  );
}

/** The outcome the page named as `exit`, undefined where it named none, which the queue refuses for a condition. */
function outcomeOf(exit: unknown): Outcome | undefined {
  return OUTCOMES.find((each) => each === exit);
}

/** The place the page posted, undefined where it posted none. */
function placeOf({ place }: QueuePageMessage): NodePlace | undefined {
  const { x, y } = place ?? {};
  return typeof x === 'number' && typeof y === 'number' ? { x, y } : undefined;
}

/** What is told of an action to change that the queue no longer holds. */
const ACTION_GONE = 'the action is no longer in the queue.';

/**
 * Makes `changed` to the queue as it is stored now and keeps it, which has the window drawn afresh. A
 * change refused is told behind `failed`, and the window is drawn from what stands, since its page may
 * show what is over.
 */
async function change(context: vscode.ExtensionContext, failed: string, changed: (queue: CanvasQueue) => CanvasChange): Promise<void> {
  const refusal = await changeCanvas(context, failed, changed);
  if (refusal !== undefined) {
    tellRefused(context, failed, canvasRefusalText(storedCanvasQueue(context.workspaceState), refusal, ACTION_GONE));
  }
}

/** Tells `why` behind `failed`, and has the window drawn from what stands. */
function tellRefused(context: vscode.ExtensionContext, failed: string, why: string): void {
  void vscode.window.showErrorMessage(`${failed}: ${why}`);
  postQueue(context);
}

/** The node of the id `id` as it is stored now, or undefined where the queue does not hold it. */
function storedNode(context: vscode.ExtensionContext, id: string): CanvasNode | undefined {
  return storedCanvasQueue(context.workspaceState).nodes.find((node) => node.id === id);
}

/** Pauses the whole queue, or resumes it, in the stored queue. */
function setPaused(context: vscode.ExtensionContext, paused: boolean): Promise<void> {
  return change(context, `The queue was not ${paused ? 'paused' : 'resumed'}`, (queue) => ({ queue: { ...queue, paused } }));
}

/** What is told once an action was added by itself, the one it was asked for behind being gone by then. */
export const ADDED_ALONE = 'The action it was to follow is no longer in the queue, so the new one was added with no line leading to it.';

/** What is told once an action was added by itself, the condition it was asked for behind having gone the other way, or having been passed over, by then. */
export const ADDED_OFF_WAY = 'The condition it was to follow does not go that way any more, so the new one was added with no line leading to it.';

/** The failure a clearing is told behind. */
const NOT_CLEARED = 'What is done was not cleared';

/** The failures a line drawn and one cut are told behind. */
const NOT_DRAWN = 'The line was not drawn';
const NOT_CUT = 'The line was not cut';

/** The failure an addition is told behind. */
const NOT_ADDED = 'The action was not added';

/** Has the page show the node of the id `id` once the queue holds it, and tells whether it does. */
function showAdded(context: vscode.ExtensionContext, id: string): boolean {
  const kept = storedNode(context, id) !== undefined;
  if (kept) {
    postQueue(context, id);
  }
  return kept;
}

/** Asks for a mission or an idea and for the action to run on it, and adds that one's node, joined to none; a pick dismissed adds nothing. */
async function addNew(context: vscode.ExtensionContext): Promise<void> {
  const subject = await askSubject(context);
  const action = subject === undefined ? undefined : await askAction(context, subject);
  if (subject !== undefined && action !== undefined) {
    await change(context, NOT_ADDED, (queue) => addNode(queue, { ...action, subject }));
    showAdded(context, action.id);
  }
}

/**
 * Asks for an action on the idea or mission of the node of the id `behind`, its text typed on from
 * `start` where one is given, and has `add` put its node behind that one, or by itself, which is told,
 * where that one is gone by then, or is a condition that went another way.
 */
async function addNext(context: vscode.ExtensionContext, behind: string, add: (queue: CanvasQueue, added: NewNode) => CanvasChange, start?: string): Promise<void> {
  const ahead = storedNode(context, behind);
  if (ahead === undefined) {
    return change(context, NOT_ADDED, () => refused('notHeld'));
  }
  const { subject } = ahead;
  const action = await askAction(context, { ...subject, title: subjectName(subject) }, start);
  if (action === undefined) {
    return;
  }
  const added: NewNode = { ...action, subject };
  let alone: string | undefined;
  await change(context, NOT_ADDED, (queue) => {
    const changed = add(queue, added);
    const joined = 'queue' in changed && changed.queue.nodes.some(({ id, waitsFor }) => id === added.id && waitsFor.includes(behind));
    alone = joined ? undefined : queue.nodes.some(({ id }) => id === behind) ? ADDED_OFF_WAY : ADDED_ALONE;
    return changed;
  });
  if (showAdded(context, added.id) && alone !== undefined) {
    void vscode.window.showInformationMessage(alone);
  }
}

/** Saves the nodes `marked` names as a flow, and has the palette hold it. */
async function saveNodes(context: vscode.ExtensionContext, marked: readonly unknown[]): Promise<void> {
  if (await saveMarked(storedCanvasQueue(context.workspaceState), marked)) {
    postQueue(context);
  }
}

/** The failure a saved flow put on the canvas is told behind. */
const NOT_PLACED = 'The flow was not put on the canvas';

/**
 * Adds every node of the saved flow named `name`, as it is saved by now, its first one at `first` where the
 * page tells where it was dropped, for the idea or mission of the node of the id `on`, or, with none there,
 * for one asked for. A pick dismissed adds nothing.
 */
async function placeFlow(context: vscode.ExtensionContext, name: string, on: string | undefined, first: NodePlace | undefined): Promise<void> {
  let flow: SavedFlow | undefined;
  try {
    flow = readSavedFlows(savedFlowsFile(os.homedir())).find((each) => each.name === name);
  } catch (error) {
    return tellRefused(context, NOT_PLACED, error instanceof Error ? error.message : String(error));
  }
  if (flow === undefined) {
    return tellRefused(context, NOT_PLACED, `no flow is saved as ${name} any more.`);
  }
  const { nodes, lines } = flow;
  const subject = (on === undefined ? undefined : storedNode(context, on)?.subject) ?? (await askSubject(context, `put the flow ${name} on`));
  if (subject !== undefined) {
    const ids = nodes.map(newQueueId);
    await change(context, NOT_PLACED, (queue) => addFlow(queue, { nodes, lines }, ids, subject, first));
    showAdded(context, ids[0]);
  }
}

/** The saved flows as the page's palette shows them, read afresh, since every window of the editor writes them. */
function savedNow(): QueueMessage['saved'] {
  try {
    return { flows: postedSavedFlows(readSavedFlows(savedFlowsFile(os.homedir()))) };
  } catch (error) {
    return { flows: [], failed: error instanceof Error ? error.message : String(error) };
  }
}

/** Has the stopped node of the id `id` run again, unless the queue does not take the variant it stands in, which is told. */
async function runNodeAgain(context: vscode.ExtensionContext, id: string): Promise<void> {
  const failed = 'The action was not run again';
  const node = storedNode(context, id);
  const refusal = node?.state === 'stopped' ? againRefusal(context, node) : undefined;
  if (refusal === undefined) {
    await change(context, failed, (queue) => runAgain(queue, id));
  } else {
    tellRefused(context, failed, refusal);
  }
}

/** Has the waiting node of the id `id` run in the variant named `variant`, unless the queue does not take that one, which is told. */
async function changeNodeVariant(context: vscode.ExtensionContext, id: string, variant: string): Promise<void> {
  const failed = 'The variant was not changed';
  const node = storedNode(context, id);
  const refusal = node?.state === 'waiting' ? variantRefusal(context, node, variant) : undefined;
  if (refusal === undefined) {
    await change(context, failed, (queue) => changeVariant(queue, id, variant));
  } else {
    tellRefused(context, failed, refusal);
  }
}

/** Puts the waiting node of the id `id` on the question, alternative, or decision that `picked` names, unless that one stands open no more, which is told. */
async function changeNodeSelected(context: vscode.ExtensionContext, id: string, picked: Readonly<Record<string, string>>): Promise<void> {
  const failed = 'What the action is queued on was not changed';
  const node = storedNode(context, id);
  if (node?.state !== 'waiting') {
    return change(context, failed, () => refused(node === undefined ? 'notHeld' : 'started'));
  }
  const standing = standingValues(node);
  const found = typeof standing === 'string' ? undefined : standing?.find(({ values }) => holdsValues(picked, values));
  if (found === undefined) {
    tellRefused(context, failed, typeof standing === 'string' ? standing : 'what was picked does not stand open any more.');
  } else {
    await change(context, failed, (queue) => changeSelected(queue, id, found.values, found.says));
  }
}

/** Has the typed text of the waiting node of the id `id` edited in the input panel, and keeps it as typed; a panel closed changes nothing. */
async function editText(context: vscode.ExtensionContext, id: string): Promise<void> {
  const failed = 'The text was not changed';
  const node = storedNode(context, id);
  if (node?.state !== 'waiting') {
    return change(context, failed, () => refused(node === undefined ? 'notHeld' : 'started'));
  }
  const typed = await askOtherText(context, node);
  if (typed !== undefined) {
    await change(context, failed, (queue) => changeText(queue, id, typed.name, typed.text));
  }
}

/** The waiting node of the id `id` with the queue it stands in now, or undefined, told behind `failed`, where it waits no more. */
async function waitingNode(context: vscode.ExtensionContext, id: string, failed: string): Promise<{ queue: CanvasQueue; node: CanvasNode } | undefined> {
  const queue = storedCanvasQueue(context.workspaceState);
  const node = queue.nodes.find((each) => each.id === id);
  if (node?.state === 'waiting') {
    return { queue, node };
  }
  await change(context, failed, () => refused(node === undefined ? 'notHeld' : 'started'));
  return undefined;
}

/** Asks which other node the waiting one of the id `id` is to wait for, or to wait for no more, and draws or cuts that line. */
async function pickWait(context: vscode.ExtensionContext, id: string): Promise<void> {
  const now = await waitingNode(context, id, 'What the action waits for was not changed');
  const picked = now === undefined ? undefined : await askWait(now.queue, now.node);
  if (picked !== undefined) {
    const { from, exit, waited } = picked;
    await change(context, waited ? NOT_CUT : NOT_DRAWN, (queue) => (waited ? cutLine(queue, from, id) : drawLine(queue, from, id, exit)));
  }
}

/** Asks which other node of its idea or mission the waiting one of the id `id` is to run before or after, and draws the line that fixes it. */
async function fixOrder(context: vscode.ExtensionContext, id: string): Promise<void> {
  const now = await waitingNode(context, id, 'The order was not changed');
  const picked = now === undefined ? undefined : await askOrder(now.queue, now.node);
  if (picked !== undefined) {
    await change(context, NOT_DRAWN, (queue) => drawLine(queue, picked.from, picked.to, picked.exit));
  }
}

/** Has `use` take the text the node of the id `id` did not record, or tells behind `failed` that it stands there no more. */
async function useKeptText(context: vscode.ExtensionContext, id: string, failed: string, use: (text: string) => PromiseLike<void>): Promise<void> {
  const node = storedNode(context, id);
  if (node?.state === 'notRecorded') {
    await use(keptText(node));
  } else {
    await change(context, failed, () => refused(node === undefined ? 'notHeld' : 'recorded'));
  }
}

/** Clears what is done of the idea or mission the node of the id `id` belongs to by now. */
function clearSubject(context: vscode.ExtensionContext, id: string): Promise<void> {
  return change(context, NOT_CLEARED, (queue) => {
    const node = queue.nodes.find((each) => each.id === id);
    return node === undefined ? refused('notHeld') : clearDone(queue, node.subject);
  });
}

/** Opens the window of the finished mission the node of the id `id` belongs to, under the title noted for it. */
function openFinished(context: vscode.ExtensionContext, id: string): void {
  const subject = storedNode(context, id)?.subject;
  const root = sessionRoot();
  if (subject !== undefined && root !== undefined && isFinished(subject)) {
    openFinishedWindow(context, root, subject.path, subjectName(subject));
  } else {
    tellRefused(context, 'The finished mission was not opened', subject === undefined ? ACTION_GONE : 'the mission does not stand as finished any more.');
  }
}

/** What each control on a node has done, by the type its page posts with the node's id and, from an exit of a condition, its outcome. */
const NODE_ASKS: Readonly<Record<string, (context: vscode.ExtensionContext, id: string, exit?: Outcome) => Promise<void> | void>> = {
  addBehind: (context, behind, exit) => addNext(context, behind, (queue, added) => addBehind(queue, added, behind, exit)),
  pickWait,
  fixOrder,
  removeNode: (context, id) => change(context, 'The action was not removed', (queue) => removeNode(queue, id)),
  startFlow: (context, id) => change(context, 'The flow was not started', (queue) => startFlow(queue, id)),
  runAgain: runNodeAgain,
  countAsDone: (context, id) => change(context, 'The action was not counted as done', (queue) => countAsDone(queue, id)),
  copyText: (context, id) => useKeptText(context, id, 'The text was not copied', (text) => vscode.env.clipboard.writeText(text)),
  useAgain: (context, id) => useKeptText(context, id, NOT_ADDED, (text) => addNext(context, id, (queue, added) => addInPlace(queue, added, id), text)),
  dismissNode: (context, id) => change(context, 'The action was not dismissed', (queue) => dismissNode(queue, id)),
  clearSubject,
  openFinished,
  editText,
};

/** Keeps the node of the id `id` at `place`, where it was dropped. The page shows it there already, so where it could not be kept the page is posted what stands. */
async function placeNode(context: vscode.ExtensionContext, id: string, place: NodePlace): Promise<void> {
  await change(context, 'The action was not moved', (queue) => moveNode(queue, id, place));
  const kept = storedNode(context, id)?.place;
  if (kept !== undefined && (kept.x !== place.x || kept.y !== place.y)) {
    postQueue(context);
  }
}

/** Posts the queue as it is stored now to its window, while that is open, with `show` the node its page is to bring into view. */
export function postQueue(context: vscode.ExtensionContext, show?: string): void {
  if (queuePanel === undefined) {
    return;
  }
  const queue = storedCanvasQueue(context.workspaceState);
  const read = readRecipeList(context);
  const recipes = read.state === 'read' ? read : { recipes: undefined, disabled: [] };
  const message: QueueMessage = { type: 'queue', queue: postedCanvas(queue, { ...recipes, run: runOf, held: heldCause, finished: isFinished, standing: standingValues }), saved: savedNow(), ...(show === undefined ? {} : { show }) };
  postedRuns = runsOf(queue);
  // A window closed meanwhile has no page left to answer.
  void Promise.resolve(queuePanel.webview.postMessage(message)).catch(() => undefined);
  watchRuns(context, queue);
}

/** Whether `subject` is a mission the session's live read no longer holds. */
function isGone({ kind, path }: NodeSubject): boolean {
  const read = sessionRead();
  return kind === 'mission' && read.state === 'read' && !read.missions.some(({ mission }) => mission.path === path);
}

/** Whether `subject` is a mission removed by its finish, as far as the project's record was read. */
function isFinished(subject: NodeSubject): boolean {
  return finishes.has(subject.path) && isGone(subject);
}

/**
 * Reads the project's record for the finishes of the nodes' missions that are gone and not known to be
 * finished, and draws the open window afresh where it holds one; a record that cannot be read is read
 * again after the next re-read.
 */
async function lookForFinishes(context: vscode.ExtensionContext): Promise<void> {
  const root = sessionRoot();
  const sought = new Set(storedCanvasQueue(context.workspaceState).nodes.filter(({ subject }) => isGone(subject) && !finishes.has(subject.path)).map(({ subject }) => subject.path));
  if (queuePanel === undefined || root === undefined || sought.size === 0) {
    return;
  }
  const read = await readFinishedMissions(root, context.asAbsolutePath('bundled/missions.py'));
  const found = read.state === 'read' ? read.missions.filter(({ path }) => sought.has(path)) : [];
  if (found.length > 0) {
    found.forEach(({ path }) => finishes.add(path));
    postQueue(context);
  }
}

/** The run going on the mission or the idea `subject`, undefined while none goes. */
function runOf({ kind, path }: NodeSubject): RunFacts | undefined {
  const ofMission = kind === 'mission' ? runNotes().find((each) => each.mission === path) : undefined;
  const note = kind === 'idea' ? ideaRunNote(path) : ofMission;
  if (note === undefined) {
    return undefined;
  }
  const task = kind === 'mission' ? missionTaskInFlight(path)?.title : undefined;
  return { started: note.started, ...(task === undefined ? {} : { task }), ...(ofMission?.waits === undefined ? {} : { waits: true }) };
}

/** The runs of `queue`'s running nodes as text to compare. */
function runsOf({ nodes }: CanvasQueue): string {
  return JSON.stringify(nodes.filter(({ state }) => state === 'running').map(({ id, subject }) => [id, runOf(subject)]));
}

/** Looks at the running nodes' runs every `RUN_POLL_MS` while `queue` holds one, posting the queue again once one changed. */
function watchRuns(context: vscode.ExtensionContext, queue: CanvasQueue): void {
  if (!queue.nodes.some(({ state }) => state === 'running')) {
    stopWatching();
  } else if (runTimer === undefined) {
    runTimer = setInterval(() => {
      if (runsOf(storedCanvasQueue(context.workspaceState)) !== postedRuns) {
        postQueue(context);
      }
    }, RUN_POLL_MS);
    runTimer.unref?.();
  }
}

/** Ends the look at the running nodes' runs. */
function stopWatching(): void {
  clearInterval(runTimer);
  runTimer = undefined;
}
