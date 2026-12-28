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
// flow, releasing the nodes it holds by then, beside the pause, which goes on holding them. A line drawn
// on the page from one node to another has the second wait for the first, and one cut there ends that
// wait. A change is made on the queue as it is stored by then, through `changeCanvas`, so the engine
// hears of it; one the queue refuses, as a line that would close a circle, is told with its reason and
// leaves the queue as it was.

import * as vscode from 'vscode';
import { CanvasChange, NewNode, addNode, clearDone, moveNode, refused, removeNode } from './canvasChanges';
import { changeCanvas, onCanvasKept } from './canvasKeeping';
import { addBehind, cutLine, drawLine, startFlow } from './canvasLines';
import { PostedCanvas, canvasRefusalText, postedCanvas } from './canvasPosted';
import { CanvasQueue, NodePlace, NodeSubject, storedCanvasQueue } from './canvasQueue';
import { RunFacts, subjectName } from './canvasWords';
import { heldCause } from './canvasWork';
import { onRunningPosted, onSessionRead, onStartingSelection, pageShell, recipeFiles, startLiveRead, webviewOptions } from './pane';
import { askAction, askSubject } from './queueAdding';
import { Recipe, readRecipes } from './recipes';
import { ideaRunNote, missionTaskInFlight, runNotes } from './runs';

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

/** What the window's page posts. */
type QueuePageMessage = {
  type?: 'ready' | 'setPaused' | 'clearDone' | 'addNode' | 'addBehind' | 'removeNode' | 'startFlow' | 'moveNode' | 'drawLine' | 'cutLine';
  paused?: unknown;
  id?: unknown;
  /** The ids of the two nodes a line joins, `to` waiting for `from`. */
  from?: unknown;
  to?: unknown;
  place?: { x?: unknown; y?: unknown } | null;
};

/** What the extension posts to the window's page. */
export interface QueueMessage {
  type: 'queue';
  queue: PostedCanvas;
  /** The id of a node just added at the page's asking, for the page to bring into view and select. */
  show?: string;
}

/** The open window's panel, undefined while it is closed. */
let queuePanel: vscode.WebviewPanel | undefined;

/** The timer looking at the running nodes' runs, standing while the window is open and a node runs. */
let runTimer: ReturnType<typeof setInterval> | undefined;

/** What the runs of the running nodes were posted as last, as text to compare. */
let postedRuns = '';

/** Registers the Queue command and what has the open window drawn afresh. */
export function registerQueueWindow(context: vscode.ExtensionContext): void {
  const redraw = (): void => postQueue(context);
  context.subscriptions.push(
    vscode.commands.registerCommand(QUEUE_COMMAND, () => openQueue(context)),
    onCanvasKept(redraw),
    onRunningPosted(redraw),
    onSessionRead(redraw),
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
      } else if (message?.type === 'setPaused' && typeof message.paused === 'boolean') {
        void setPaused(context, message.paused);
      } else if (message?.type === 'clearDone') {
        void change(context, 'What is done was not cleared', clearDone);
      } else if (message?.type === 'addNode') {
        void addNew(context);
      } else if (message?.type === 'addBehind' && typeof message.id === 'string') {
        void addNext(context, message.id);
      } else if (message?.type === 'removeNode' && typeof message.id === 'string') {
        const { id } = message;
        void change(context, 'The action was not removed', (queue) => removeNode(queue, id));
      } else if (message?.type === 'startFlow' && typeof message.id === 'string') {
        const { id } = message;
        void change(context, 'The flow was not started', (queue) => startFlow(queue, id));
      } else if (message?.type === 'drawLine' && typeof message.from === 'string' && typeof message.to === 'string') {
        const { from, to } = message;
        void change(context, 'The line was not drawn', (queue) => drawLine(queue, from, to));
      } else if (message?.type === 'cutLine' && typeof message.from === 'string' && typeof message.to === 'string') {
        const { from, to } = message;
        void change(context, 'The line was not cut', (queue) => cutLine(queue, from, to));
      } else if (message?.type === 'moveNode' && typeof message.id === 'string') {
        const { x, y } = message.place ?? {};
        if (typeof x === 'number' && typeof y === 'number') {
          void placeNode(context, message.id, { x, y });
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
    void vscode.window.showErrorMessage(`${failed}: ${canvasRefusalText(storedCanvasQueue(context.workspaceState), refusal, ACTION_GONE)}`);
    postQueue(context);
  }
}

/** Pauses the whole queue, or resumes it, in the stored queue. */
function setPaused(context: vscode.ExtensionContext, paused: boolean): Promise<void> {
  return change(context, `The queue was not ${paused ? 'paused' : 'resumed'}`, (queue) => ({ queue: { ...queue, paused } }));
}

/** What is told once an action was added by itself, the one it was asked for behind being gone by then. */
export const ADDED_ALONE = 'The action it was to follow is no longer in the queue, so the new one was added with no line leading to it.';

/** The failure an addition is told behind. */
const NOT_ADDED = 'The action was not added';

/** Has the page show the node of the id `id` once the queue holds it, and tells whether it does. */
function showAdded(context: vscode.ExtensionContext, id: string): boolean {
  const kept = storedCanvasQueue(context.workspaceState).nodes.some((node) => node.id === id);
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

/** Asks for an action on the idea or mission of the node of the id `behind`, and adds its node as the next one behind that one, or by itself, which is told, where that one is gone by then. */
async function addNext(context: vscode.ExtensionContext, behind: string): Promise<void> {
  const ahead = storedCanvasQueue(context.workspaceState).nodes.find(({ id }) => id === behind);
  if (ahead === undefined) {
    return change(context, NOT_ADDED, () => refused('notHeld'));
  }
  const { subject } = ahead;
  const action = await askAction(context, { ...subject, title: subjectName(subject) });
  if (action === undefined) {
    return;
  }
  const added: NewNode = { ...action, subject };
  let joined = true;
  await change(context, NOT_ADDED, (queue) => {
    joined = queue.nodes.some(({ id }) => id === behind);
    return addBehind(queue, added, behind);
  });
  if (showAdded(context, added.id) && !joined) {
    void vscode.window.showInformationMessage(ADDED_ALONE);
  }
}

/** Keeps the node of the id `id` at `place`, where it was dropped. The page shows it there already, so where it could not be kept the page is posted what stands. */
async function placeNode(context: vscode.ExtensionContext, id: string, place: NodePlace): Promise<void> {
  await change(context, 'The action was not moved', (queue) => moveNode(queue, id, place));
  const kept = storedCanvasQueue(context.workspaceState).nodes.find((node) => node.id === id)?.place;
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
  const message: QueueMessage = { type: 'queue', queue: postedCanvas(queue, { recipes: readRecipesNow(context), run: runOf, held: heldCause }), ...(show === undefined ? {} : { show }) };
  postedRuns = runsOf(queue);
  // A window closed meanwhile has no page left to answer.
  void Promise.resolve(queuePanel.webview.postMessage(message)).catch(() => undefined);
  watchRuns(context, queue);
}

/** The merged recipes read afresh, undefined when they cannot be read. */
function readRecipesNow(context: vscode.ExtensionContext): Recipe[] | undefined {
  try {
    const files = recipeFiles(context);
    return readRecipes(files.shipped, files.own, files.store, files.project);
  } catch {
    return undefined;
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
