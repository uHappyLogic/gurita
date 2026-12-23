// The queue's window: one webview panel of its own in the editor area for the whole project, opened
// by the Queue command, which the Command Palette offers and which the side-bar view's title bar and
// the editor title bar of every mission's and idea's window run as an icon action beside Settings,
// and revealed when it is already open. Nothing else opens it: no run, no change of the queue, and
// no reload does, so its view type has no serializer and a window open before a restart or a window
// reload is not restored.
//
// Its `webview.html` is set once, to the page shell every window shares with the page script
// `out/webview/queue.js`, which posts a ready message on every load and draws the queue it is
// answered with: the one `workspaceState` holds, as `queueBoxes.ts` words it for the page, with the
// recipes read afresh. The queue is posted again while the window is open by `postQueue`, which every
// change of the stored queue has called once it is kept (`queueKept`), and after a run's start or end, a re-read of the
// session's live read, and an edit of the recipes in the Settings window. While an action runs, its
// run is also looked at every `RUN_POLL_MS`, since nothing tells of a new task in flight. The
// window's controls pause the whole queue or resume it, and add a row or an action: what is added is
// asked for first (`queueAdding.ts`), and put into the stored queue as it stands once all was given,
// a new row with its first action. A series of missions and ideas is added the same way, in one change
// (`queueSeries.ts`). A waiting action is moved, removed, given another variant or typed
// text, and has its wait set or taken away from the buttons of its box, what a change needs being
// asked for first too (`queueArranging.ts`). A stopped action is run again, counted as done, or
// removed from the buttons of its box, which alone set its row going. The text of an action passed over as
// not recorded is copied, or used for a new action put where that one stands, from the buttons of its
// box, until the user dismisses it there. What is done stays where it
// stands until the user clears one completed row or everything done. A row whose mission is gone
// from the live read and stands finished in the project's record opens that finished mission's
// window; the record is read while the queue's window is open and holds such a row not yet found
// there, as it opens and after each re-read (`lookForFinishes`). A change the queue refuses is told with its reason, the
// rows and actions that would wait for each other named, and leaves the queue as it was. What a
// change made due is started by the queue's engine (`queueEngine.ts`), which hears of each change
// kept (`onQueueChanged`) and tells which actions it holds for a cause of their own (`showHeld`), a
// cause `queuedWork.ts` keeps in memory alone, since the engine finds it again. What shows the queue
// outside this window, the side bar's rows and the missions' and ideas' pages, hears of every change
// kept, the engine's own marks included, and of each change of those causes, whether or not the window
// is open (`onQueueKept`).

import * as vscode from 'vscode';
import { readFinishedMissions } from './finishedMissions';
import { openFinishedWindow } from './finishedWindow';
import { onRunningPosted, onSessionRead, onStartingSelection, pageShell, recipeFiles, sessionRead, sessionRoot, startLiveRead, webviewOptions } from './pane';
import { ActionState, Queue, QueuePlace, QueueRow, keepQueue, newQueueId, placeOf, storedQueue } from './queue';
import { askAction, askRow, askSeries, seriesChange } from './queueAdding';
import { againRefusal, askOtherText, askOtherVariant, askWait } from './queueArranging';
import { PostedQueue, RowRunFacts, keptText, postedQueue, refusalText, rowName } from './queueBoxes';
import { Change, addAction, addRow, changeText, changeVariant, changeWait, clearDone, clearRow, countAsDone, dismissAction, moveAction, removeAction, runAgain } from './queueChanges';
import { Hold, heldCause, setHeld } from './queuedWork';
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

/** How often, in milliseconds, the runs of the running actions are looked at afresh while the window is open. */
export const RUN_POLL_MS = 1000;

/**
 * What the window's page posts; an action is added to the row of the id `row`, before its action of
 * the id `before`, or at its end with none named, `changeAction` makes `change` to the waiting,
 * stopped, or not recorded action of the id `action`, and `clearRow` and `openFinished` are asked for the row of the id `row`.
 */
type QueuePageMessage = {
  type?: 'ready' | 'setPaused' | 'addRow' | 'addSeries' | 'addAction' | 'changeAction' | 'clearRow' | 'clearDone' | 'openFinished';
  paused?: unknown;
  row?: unknown;
  before?: unknown;
  action?: unknown;
  change?: unknown;
};

/** What the extension posts to the window's page. */
export interface QueueMessage {
  type: 'queue';
  queue: PostedQueue;
}

/** The open window's panel, undefined while it is closed. */
let queuePanel: vscode.WebviewPanel | undefined;

/** The timer looking at the running actions' runs, standing while the window is open and an action runs. */
let runTimer: ReturnType<typeof setInterval> | undefined;

/** What the runs of the running actions were posted as last, as text to compare. */
let postedRuns = '';

/** The missions gone from the live read that the project's record was found to hold as finished, by path. */
const finishes = new Set<string>();

/** Has the actions that `holds` names shown as held, each for its cause, and no other one, wherever the queue shows. */
export function showHeld(context: vscode.ExtensionContext, holds: ReadonlyMap<string, Hold>): void {
  if (setHeld(holds)) {
    queueKept(context);
  }
}

/** What is called after each change the user made to the stored queue, in the window or by a click behind a run. */
const changeListeners: (() => void)[] = [];

/** Calls `listener` after each change the user made to the queue (`changeQueue`), once it is kept, until the returned disposable is disposed. */
export function onQueueChanged(listener: () => void): vscode.Disposable {
  changeListeners.push(listener);
  return {
    dispose(): void {
      const index = changeListeners.indexOf(listener);
      if (index >= 0) {
        changeListeners.splice(index, 1);
      }
    },
  };
}

/** What is called each time the stored queue, or what its actions are held for, was changed, by the user or by the engine. */
const keptListeners: (() => void)[] = [];

/** Calls `listener` each time a change of the stored queue is kept, whoever made it (`queueKept`), until the returned disposable is disposed. */
export function onQueueKept(listener: () => void): vscode.Disposable {
  keptListeners.push(listener);
  return {
    dispose(): void {
      const index = keptListeners.indexOf(listener);
      if (index >= 0) {
        keptListeners.splice(index, 1);
      }
    },
  };
}

/** Draws the queue afresh wherever it shows, in its window and outside it, which whatever changes the stored queue calls once `keepQueue` kept it. */
export function queueKept(context: vscode.ExtensionContext): void {
  postQueue(context);
  for (const listener of [...keptListeners]) {
    listener();
  }
}

/** Registers the Queue command and what has the open window drawn afresh. */
export function registerQueueWindow(context: vscode.ExtensionContext): void {
  const redraw = (): void => postQueue(context);
  context.subscriptions.push(
    vscode.commands.registerCommand(QUEUE_COMMAND, () => openQueue(context)),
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
      } else if (message?.type === 'addRow') {
        void addNewRow(context);
      } else if (message?.type === 'addSeries') {
        void addNewSeries(context);
      } else if (message?.type === 'addAction') {
        void addToRow(context, message.row, message.before);
      } else if (message?.type === 'changeAction') {
        void changeOne(context, message.action, message.change);
      } else if (message?.type === 'clearRow' && typeof message.row === 'string') {
        const row = message.row;
        void changeQueue(context, 'The row was not cleared', (queue) => clearRow(queue, row), 'it is no longer in the queue.');
      } else if (message?.type === 'clearDone') {
        void changeQueue(context, 'What is done was not cleared', clearDone);
      } else if (message?.type === 'openFinished') {
        openFinished(context, message.row);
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

/**
 * Makes `change` to the queue as it is stored now, keeps it, and draws the window from what is then
 * kept. A change refused or a write that fails is told behind `failed`, `gone` standing for what
 * the queue no longer holds.
 */
export async function changeQueue(
  context: vscode.ExtensionContext,
  failed: string,
  change: (queue: Queue) => Change,
  gone = 'its row is no longer in the queue.',
): Promise<void> {
  try {
    const queue = storedQueue(context.workspaceState);
    const changed = change(queue);
    if ('refusal' in changed) {
      throw new Error(refusalText(queue, changed.refusal, gone));
    }
    await keepQueue(context.workspaceState, changed.queue);
  } catch (error) {
    void vscode.window.showErrorMessage(`${failed}: ${error instanceof Error ? error.message : String(error)}`);
    postQueue(context);
    return;
  }
  queueKept(context);
  for (const listener of [...changeListeners]) {
    listener();
  }
}

/** Pauses the whole queue, or resumes it, in the stored queue. */
function setPaused(context: vscode.ExtensionContext, paused: boolean): Promise<void> {
  return changeQueue(context, `The queue was not ${paused ? 'paused' : 'resumed'}`, (queue) => ({ queue: { ...queue, paused } }));
}

/** Asks for a mission or an idea with no row yet and for its first action, and adds the row holding it, or nothing when either pick is dismissed. */
async function addNewRow(context: vscode.ExtensionContext): Promise<void> {
  const subject = await askRow(context, storedQueue(context.workspaceState));
  const added = subject === undefined ? undefined : await askAction(context, subject);
  if (subject !== undefined && added !== undefined) {
    await changeQueue(context, 'The row was not added', (queue) => addRow(queue, { id: newQueueId(), ...subject }, added));
  }
}

/** Asks for the missions and ideas of a series in their order, and adds to the row of each what the series gives it, all in one change, or nothing when a pick is dismissed. */
async function addNewSeries(context: vscode.ExtensionContext): Promise<void> {
  const picked = await askSeries(context, storedQueue(context.workspaceState));
  if (picked !== undefined) {
    await changeQueue(context, 'The series was not added', (queue) => seriesChange(context, queue, picked));
  }
}

/** Asks for an action and adds it to the row of the id `rowId`, before its action of the id `before`, or at its end where that is no id. */
async function addToRow(context: vscode.ExtensionContext, rowId: unknown, before: unknown): Promise<void> {
  const row = storedQueue(context.workspaceState).rows.find((each) => each.id === rowId);
  const added = row === undefined ? undefined : await askAction(context, { kind: row.kind, path: row.path, title: rowName(row) });
  if (row !== undefined && added !== undefined) {
    await changeQueue(context, 'The action was not added', (queue) => addAction(queue, row.id, typeof before === 'string' ? before : undefined, added));
  }
}

/** What is told of an action to change that the queue no longer holds. */
const ACTION_GONE = 'the action is no longer in the queue.';

/** Moves the action of the id `id` by `by` places in its row, from the place it has by then. */
function move(context: vscode.ExtensionContext, { action: { id } }: QueuePlace, by: 1 | -1): Promise<void> {
  const moved = (queue: Queue): Change => moveAction(queue, id, (placeOf(queue, id)?.row.actions.findIndex((each) => each.id === id) ?? 0) + by);
  return changeQueue(context, 'The action was not moved', moved, ACTION_GONE);
}

/** Takes the action at `place` out of the queue. */
function remove(context: vscode.ExtensionContext, { action: { id } }: QueuePlace): Promise<void> {
  return changeQueue(context, 'The action was not removed', (queue) => removeAction(queue, id), ACTION_GONE);
}

/** The changes a box offers, by the name its page posts, each asking first for what it needs. */
type BoxActions = Readonly<Record<string, (context: vscode.ExtensionContext, queue: Queue, place: QueuePlace) => Promise<void>>>;

/** Each change a waiting action's box offers. */
const CHANGES: BoxActions = {
  earlier: (context, _, place) => move(context, place, -1),
  later: (context, _, place) => move(context, place, 1),
  remove: (context, _, place) => remove(context, place),
  variant: async (context, shown, place) => {
    const variant = await askOtherVariant(context, shown, place);
    if (variant !== undefined) {
      await changeQueue(context, 'The variant was not changed', (queue) => changeVariant(queue, place.action.id, variant), ACTION_GONE);
    }
  },
  text: async (context, _, place) => {
    const typed = await askOtherText(context, place);
    if (typed !== undefined) {
      await changeQueue(context, 'The text was not changed', (queue) => changeText(queue, place.action.id, typed.name, typed.text), ACTION_GONE);
    }
  },
  wait: async (context, shown, place) => {
    const picked = await askWait(shown, place);
    if (picked !== undefined) {
      const gone = 'one of the two actions is no longer in the queue.';
      await changeQueue(context, 'The wait was not changed', (queue) => changeWait(queue, place.action.id, picked.waitsFor), gone);
    }
  },
};

/** Each choice a stopped action's box offers. */
const CHOICES: BoxActions = {
  runAgain: async (context, _, place) => {
    const failed = 'The action was not run again';
    const refusal = againRefusal(context, place);
    if (refusal === undefined) {
      await changeQueue(context, failed, (queue) => runAgain(queue, place.action.id), ACTION_GONE);
    } else {
      void vscode.window.showErrorMessage(`${failed}: ${refusal}`);
    }
  },
  countAsDone: (context, _, { action: { id } }) => changeQueue(context, 'The action was not counted as done', (queue) => countAsDone(queue, id), ACTION_GONE),
  remove: (context, _, place) => remove(context, place),
};

/** Each choice the box of an action not recorded offers. */
const KEPT_CHOICES: BoxActions = {
  copy: async (_, __, { action }) => {
    await vscode.env.clipboard.writeText(keptText(action));
  },
  useAgain: async (context, _, { row, action }) => {
    const added = await askAction(context, { kind: row.kind, path: row.path, title: rowName(row) }, keptText(action));
    if (added !== undefined) {
      // Ahead of what still waits behind it, as the one not recorded was.
      await changeQueue(context, 'The action was not added', (queue) => addAction(queue, row.id, action.id, added));
    }
  },
  dismiss: (context, _, { action: { id } }) => changeQueue(context, 'The action was not dismissed', (queue) => dismissAction(queue, id), ACTION_GONE),
};

/** What the box of an action in each state offers, by that state; one in any other offers nothing. */
const OFFERED: Readonly<Partial<Record<ActionState, BoxActions>>> = { waiting: CHANGES, stopped: CHOICES, notRecorded: KEPT_CHOICES };

/**
 * Makes the change named `change` to the action of the id `id`; one gone, or whose state offers that
 * change no more since the page was drawn, is told, and nothing is asked for it.
 */
async function changeOne(context: vscode.ExtensionContext, id: unknown, change: unknown): Promise<void> {
  if (typeof id !== 'string' || typeof change !== 'string' || !Object.values(OFFERED).some((each) => Object.hasOwn(each, change))) {
    return;
  }
  const queue = storedQueue(context.workspaceState);
  const place = placeOf(queue, id);
  const offered = (place === undefined ? undefined : OFFERED[place.action.state]) ?? {};
  if (place !== undefined && Object.hasOwn(offered, change)) {
    await offered[change](context, queue, place);
  } else {
    const past = Object.hasOwn(CHANGES, change) ? 'started' : Object.hasOwn(CHOICES, change) ? 'notStopped' : 'recorded';
    const refusal: Change = { refusal: { reason: place === undefined ? 'notHeld' : past } };
    await changeQueue(context, 'The action was not changed', () => refusal, ACTION_GONE);
  }
}

/** Posts the queue as it is stored now to its window, while that is open. */
export function postQueue(context: vscode.ExtensionContext): void {
  if (queuePanel === undefined) {
    return;
  }
  const queue = storedQueue(context.workspaceState);
  const message: QueueMessage = { type: 'queue', queue: postedQueue(queue, { recipes: readRecipesNow(context), run: rowRun, finished: isFinished, held: heldCause }) };
  postedRuns = runsOf(queue);
  // A window closed meanwhile has no page left to answer.
  void Promise.resolve(queuePanel.webview.postMessage(message)).catch(() => undefined);
  watchRuns(context, queue);
}

/** Whether `row` stands for a mission the session's live read no longer holds. */
function isGone({ kind, path }: QueueRow): boolean {
  const read = sessionRead();
  return kind === 'mission' && read.state === 'read' && !read.missions.some(({ mission }) => mission.path === path);
}

/** Whether `row`'s mission was removed by its finish, as far as the project's record was read. */
function isFinished(row: QueueRow): boolean {
  return finishes.has(row.path) && isGone(row);
}

/**
 * Reads the project's record for the finishes of the rows whose mission is gone and not known to be
 * finished, and draws the open window afresh where it holds one; a record that cannot be read is
 * read again after the next re-read.
 */
async function lookForFinishes(context: vscode.ExtensionContext): Promise<void> {
  const root = sessionRoot();
  const sought = storedQueue(context.workspaceState).rows.filter((row) => isGone(row) && !finishes.has(row.path));
  if (queuePanel === undefined || root === undefined || sought.length === 0) {
    return;
  }
  const read = await readFinishedMissions(root, context.asAbsolutePath('bundled/missions.py'));
  const found = read.state === 'read' ? sought.filter((row) => read.missions.some(({ path }) => path === row.path)) : [];
  if (found.length > 0) {
    found.forEach((row) => finishes.add(row.path));
    postQueue(context);
  }
}

/** Opens the window of the finished mission the row of the id `rowId` stands for, under the title noted for the row. */
function openFinished(context: vscode.ExtensionContext, rowId: unknown): void {
  const row = storedQueue(context.workspaceState).rows.find((each) => each.id === rowId);
  const root = sessionRoot();
  if (row !== undefined && root !== undefined && isFinished(row)) {
    openFinishedWindow(context, root, row.path, rowName(row));
  }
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

/** The run going on the mission or the idea of `row`, undefined while none goes. */
function rowRun({ kind, path }: QueueRow): RowRunFacts | undefined {
  const ofMission = kind === 'mission' ? runNotes().find((each) => each.mission === path) : undefined;
  const note = kind === 'idea' ? ideaRunNote(path) : ofMission;
  if (note === undefined) {
    return undefined;
  }
  const task = kind === 'mission' ? missionTaskInFlight(path)?.title : undefined;
  return { started: note.started, ...(task === undefined ? {} : { task }), ...(ofMission?.waits === undefined ? {} : { waits: true }) };
}

/** Whether an action of `row` runs. */
function runs(row: QueueRow): boolean {
  return row.actions.some((action) => action.state === 'running');
}

/** The runs of `queue`'s running actions as text to compare. */
function runsOf(queue: Queue): string {
  return JSON.stringify(queue.rows.filter(runs).map((row) => [row.id, rowRun(row)]));
}

/** Looks at the running actions' runs every `RUN_POLL_MS` while `queue` holds one, posting the queue again once one changed. */
function watchRuns(context: vscode.ExtensionContext, queue: Queue): void {
  if (!queue.rows.some(runs)) {
    stopWatching();
  } else if (runTimer === undefined) {
    runTimer = setInterval(() => {
      if (runsOf(storedQueue(context.workspaceState)) !== postedRuns) {
        postQueue(context);
      }
    }, RUN_POLL_MS);
    runTimer.unref?.();
  }
}

/** Ends the look at the running actions' runs. */
function stopWatching(): void {
  clearInterval(runTimer);
  runTimer = undefined;
}
