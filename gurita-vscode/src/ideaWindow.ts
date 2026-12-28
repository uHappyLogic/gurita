// The ideas' windows: one webview panel in the editor area per idea, of a view type of its own,
// opened by a click on the idea's row beneath the side-bar view's Ideas row (`missionTree.ts`)
// through the open-idea command, by a pick from the list the Command Palette's Gurita: Open Idea…, the
// same command run with no path, offers (`pickIdea` there), by the Open idea control of the page of the mission the idea was handed
// over as (`onIdeaAsked` in `pane.ts`), or by the button of an idea run's end notification
// (`ideaRunEndNotice`), each of which reveals the idea's window when one is already open, never two
// for one idea. The window of the idea a New idea run makes opens by itself, once, without taking the
// keyboard focus, on the first re-read that lists it while that run's terminal is open (`onIdeaMade`
// in `pane.ts`). Each window's editor tab is titled `Idea: ` and the idea's title, its path where it has
// none (`tabTitle`), the one place where nothing else says that it is an idea's rather than a mission's,
// whose tab keeps its bare title; it is re-titled on every re-read, and carries the codicon its idle row does through a `ThemeIcon`,
// whatever the state of the idea's run: the one the project keeps for the idea (`icons.ts`), in the
// colour kept for it (`colours.ts`).
//
// Its `webview.html` is set once, to the page shell every window shares, loading the text renderer
// and then its page script (`src/webview/idea.ts`), which posts a ready message on every load. Each
// is answered from the session's one live read as it stands, reading nothing afresh, and so is
// every open window that is shown after every re-read that read keeps; a hidden window's page is
// drawn by the ready message it posts when shown again. An answer is one of three: the idea, its
// title, path, and status in words, its three parts as `ideaDocument.ts` read them, each read or
// failed on its own with the message naming the file and the departure, and, once it was handed over,
// the mission its handover mark names with whether that mission is live, or, while it was not, what
// each of its buttons runs and the line standing beside the promotion while questions stand open; and
// the run of the idea that goes, with what its Show thinking button does, or, with none going, how its
// last one ended; the cause the ideas, or the live missions read before them, could not be read; or the
// notice that no idea stands at the window's path, the window staying open and drawn again by the next read that lists it. While the
// first read is under way nothing is answered, the page saying it is being read. The free-prose
// sections of the document are never posted.
//
// The ideas' windows open before a restart or a window reload come back in the editor group and tab
// position they held, through a `WebviewPanelSerializer` for their view type, as the mission windows
// do: each page keeps its idea's path, which the page shell carries, in the webview state it saves,
// beside the sub tab and the open question it shows and the decision last acted on, and a restored window is taken
// over as one opened afresh, its restore starting the session's live read and its page drawn from that
// read at the saved place; a path no idea stands at any longer gets the notice. One whose saved state is
// missing or names no path, or that is first shown while its idea already has a window, is closed.
//
// Every click the page posts back is taken only for the window's own idea and only as the latest
// answer drew it: the one opening the idea's `idea.md` in a native editor, the one opening a
// handed-over idea's mission's window, taken while that mission is live, the one bringing the terminal
// of the run going forward, the one opening the session of the step that run is running in its Show
// thinking window, a pick in a button's dropdown, a button's, and the settings jump's beside a button.
//
// The Show thinking button of the status area stands for the length of every run of the idea, opening
// the running step's session once its transcript stands or disabled for the cause posted, as
// `runningStepThinking` in `thinkingWindow.ts` tells it for the idea's path. While a run goes it is
// looked at afresh every `THINKING_POLL_MS`, a shown window whose button does something else now being
// answered again (`watchThinking`), and a click opens the session running as it arrives.
//
// The buttons are five, each running a shipped recipe by its fixed name (`ideaButtons` in `pane.ts`), so
// a recipe of the project's or the user's own file only adds variants to them: the review pass, the
// free question, and the promotion, which concern the whole idea; the input given on an open
// question, from the button on its card or from the one beneath any of its samples, whose text the
// input then starts from; and the input given on a decision to be made during delivery. Each one's
// variant is remembered once per project, shared with every other idea's window and with the
// promotion's control on an idea's row. A click fills the idea's path and the Short Title or the
// identifier it was made on, asks for the typed input alone, in the input panel, and starts the run
// held under the idea's path, whether or not `idea.md` holds an uncommitted change. A promotion, from
// the window or from the idea's row alike, has the window of the mission it makes open by itself as
// the active editor while its terminal is open (`startOpeningRun` in `pane.ts`). While a run of the
// idea goes a click, on the idea's row too, starts nothing: once its values are typed it is handed to
// the queue, which places it directly behind that run (`placedBehindRun` in `pane.ts`) and starts a
// promotion among them as any queued one, opening no window. Only a conversation, an action whose
// selected variant holds an interactive line, cannot be placed there: its button is drawn disabled, its
// dropdown staying usable, and a click that reaches the extension all the same asks nothing and
// starts nothing, and brings that run's terminal forward. The
// settings jump beside each button has the Settings window opened on that button's recipe, a run going
// or not, since it starts nothing (`askSettings` in `pane.ts`). A
// handed-over idea is posted no button, so no click on its window starts a run. Every open window is
// answered again at each run's start and end, each time a change of the queue is kept, and whenever what a button runs may have changed.

import * as path from 'node:path';
import * as vscode from 'vscode';
import { storedCanvasQueue } from './canvasQueue';
import { canvasWork } from './canvasWork';
import { IDEA_NAME, IdeaDecision, IdeaPart, IdeaQuestion } from './ideaDocument';
import { IdeaStatus, ideaStatus, promotionNotice } from './ideaRows';
import { Idea } from './ideas';
import { RunEnd } from './lastRun';
import {
  ButtonPost,
  FixedButtonEntry,
  IdeaAction,
  PostedButtonRun,
  THINKING_POLL_MS,
  askSettings,
  askValues,
  clickAction,
  ideaButtons,
  onIdeaAsked,
  onIdeaMade,
  onSessionRead,
  onStartingSelection,
  openMissionWindow,
  pageShell,
  placedBehindRun,
  postedRun,
  queuedRun,
  rememberProjectVariant,
  savedPath,
  sessionRead,
  sessionRoot,
  startLiveRead,
  startOpeningRun,
  webviewOptions,
} from './pane';
import { BUTTON_RECIPES } from './recipes';
import { RunEndNotice, RunNote, bringRunTerminal, ideaLastRun, ideaRunNote, runningIdeas, startAction } from './runs';
import { StartingOffer } from './startingRows';
import { PostedRunThinking, RunThinking, openThinkingWindow, postedRunThinking, runningStepThinking, sameRunThinking } from './thinkingWindow';
import { drawTab, ideaLook, storedLooks } from './tints';
import { IDEA_BUTTONS } from './typedValues';

/** The view type of every idea's window. */
export const IDEA_VIEW_TYPE = 'gurita.idea';

/** The command a click on an idea's row runs with the idea's path, opening or revealing its window, and which the Command Palette offers as Gurita: Open Idea… with no path. */
export const OPEN_IDEA_COMMAND = 'gurita.openIdea';

/** What an idea's window's page posts. */
type IdeaPageMessage = {
  type?: 'ready' | 'openDocument' | 'openMission' | 'showTerminal' | 'showThinking' | 'runButton' | 'selectVariant' | 'openSettings';
  idea?: unknown;
  /** The button clicked, or whose dropdown was picked in or settings jump clicked, and the variant it stood on or the one picked. */
  button?: unknown;
  variant?: unknown;
  /** The Short Title or the decision's identifier a button was clicked on. */
  on?: unknown;
  /** The sample a button was clicked beneath, as its text, left out by every other click. */
  sample?: unknown;
};

/** What each button takes from the place it is clicked on, by its placeholder, and what it has typed. */
const ACTIONS: Readonly<Record<IdeaAction, { selected: readonly string[]; typed: readonly string[] }>> = {
  ...IDEA_BUTTONS,
  promoteIdea: { selected: [], typed: [] },
};

/** One idea as its window's page draws it. */
export interface PostedIdea {
  /** Its path as `--idea` takes it, trailing slash included. */
  path: string;
  title: string;
  /** Its document's path, which the notice in place of a part that did not read names. */
  file: string;
  status: IdeaStatus;
  goal: IdeaPart<string>;
  questions: IdeaPart<IdeaQuestion[]>;
  decisions: IdeaPart<IdeaDecision[]>;
  /** Set once the idea was handed over: the mission its mark names, left out when it names none, and whether that mission is live. */
  handover?: { mission?: string; live: boolean };
  /** What each button runs, one whose recipe cannot be read or run left out; none at all once the idea was handed over. */
  buttons?: Partial<Record<IdeaAction, FixedButtonEntry>>;
  /** The line beside the promotion while open questions stand. */
  promotionNotice?: string;
  /** The run of the idea that goes, or, with none going, how its last one ended. */
  run?: RunNote;
  lastRun?: RunEnd;
  /** The status area's line on what waits in the queue for the idea (`canvasWork.ts`); left out while nothing does. */
  queued?: string;
  /** What the status area's Show thinking button does while a run of the idea goes; left out while none does. */
  runThinking?: PostedRunThinking;
}

/** What the extension posts to an idea's window's page. */
export type IdeaMessage = { type: 'idea'; idea: PostedIdea } | { type: 'ideasFailure'; cause: string } | { type: 'ideaNotFound'; path: string };

/** One open idea's window: its idea's path, its panel, and the idea its latest answer posted, undefined while it posted none, with what it posted for the buttons and for Show thinking. */
interface IdeaWindow {
  idea: string;
  panel: vscode.WebviewPanel;
  posted?: PostedIdea;
  posts?: IdeaButtons['posts'];
  runThinking?: RunThinking;
}

/** What the buttons of the ideas' windows run, as the page draws it and as their clicks are checked against. */
type IdeaButtons = ReturnType<typeof ideaButtons>;

/** Every open idea's window, by its idea's path. */
const windows = new Map<string, IdeaWindow>();

/** The paths of the ideas whose window is open, in the order the windows were opened. */
export function openIdeaWindows(): string[] {
  return [...windows.keys()];
}

/** The idea at `idea` as the session's live read holds it, undefined while that read lists none there. */
function readIdea(idea: string): Idea | undefined {
  const read = sessionRead();
  return read.state === 'read' && read.ideas.state === 'read' ? read.ideas.ideas.find((each) => each.path === idea) : undefined;
}

/** What the Show thinking button of the window of the idea at `idea` does now: undefined while no run of the idea goes, and else what `runningStepThinking` gives for it. */
function ideaRunThinking(idea: string): RunThinking | undefined {
  const root = sessionRoot();
  return root === undefined || !runningIdeas().includes(idea) ? undefined : runningStepThinking(root, { idea });
}

/**
 * What the window of the idea at `idea` is answered with from the session's live read as it stands, its
 * buttons running what `buttons` holds, its Show thinking button doing `thinking`, and its status area
 * telling `queued` of the queue, undefined while its first read is under way.
 */
function ideaAnswer(idea: string, buttons: IdeaButtons, thinking: RunThinking | undefined, queued: string | undefined): IdeaMessage | undefined {
  const read = sessionRead();
  if (read.state === 'pending') {
    return undefined;
  }
  if (read.state === 'failed') {
    return { type: 'ideasFailure', cause: read.cause };
  }
  if (read.ideas.state === 'failed') {
    return { type: 'ideasFailure', cause: read.ideas.cause };
  }
  const found = readIdea(idea);
  if (found === undefined) {
    return { type: 'ideaNotFound', path: idea };
  }
  const { goal, questions, decisions, handover } = found.document;
  const posted: PostedIdea = { path: idea, title: found.title, file: `${idea}${IDEA_NAME}`, status: ideaStatus(found.state), goal, questions, decisions };
  if (handover !== undefined) {
    posted.handover = { ...handover, live: read.missions.some(({ mission }) => mission.path === handover.mission) };
  } else {
    posted.buttons = buttons.entries;
    posted.promotionNotice = promotionNotice(found);
  }
  posted.run = ideaRunNote(idea);
  if (posted.run === undefined) {
    posted.lastRun = ideaLastRun(idea);
  }
  if (queued !== undefined) {
    posted.queued = queued;
  }
  if (thinking !== undefined) {
    posted.runThinking = postedRunThinking(thinking);
  }
  return { type: 'idea', idea: posted };
}

/** Answers the window `win` from the session's live read, noting the idea, the buttons, and what Show thinking does as what its latest answer drew. */
function answerWindow(context: vscode.ExtensionContext, win: IdeaWindow, buttons: IdeaButtons): void {
  const thinking = ideaRunThinking(win.idea);
  const answer = ideaAnswer(win.idea, buttons, thinking, canvasWork(storedCanvasQueue(context.workspaceState), { kind: 'idea', path: win.idea })?.line);
  if (answer === undefined) {
    return;
  }
  win.posted = answer.type === 'idea' ? answer.idea : undefined;
  win.posts = win.posted?.buttons === undefined ? undefined : buttons.posts;
  win.runThinking = win.posted === undefined ? undefined : thinking;
  void win.panel.webview.postMessage(answer);
  watchThinking(context);
}

/** The timer of the look at the Show thinking buttons, standing while an idea with an open window has a run going. */
let thinkingTimer: ReturnType<typeof setInterval> | undefined;

/**
 * Starts, while a run of an idea with an open window goes and none is going, the look at the Show
 * thinking buttons: every `THINKING_POLL_MS`, each shown window of such an idea whose button now opens
 * another session, opens none, or stands disabled for another cause than its latest answer posted is
 * answered again. The look stops once no such run goes; the run's end answers every window afresh.
 */
function watchThinking(context: vscode.ExtensionContext): void {
  const running = (): IdeaWindow[] => {
    const ideas = runningIdeas();
    return [...windows.values()].filter((win) => ideas.includes(win.idea));
  };
  if (thinkingTimer !== undefined || running().length === 0) {
    return;
  }
  thinkingTimer = setInterval(() => {
    const going = running();
    if (going.length === 0) {
      clearInterval(thinkingTimer);
      thinkingTimer = undefined;
      return;
    }
    const changed = going.filter((win) => win.panel.visible && win.posted !== undefined && !sameRunThinking(ideaRunThinking(win.idea), win.runThinking));
    if (changed.length > 0) {
      const buttons = ideaButtons(context);
      changed.forEach((win) => answerWindow(context, win, buttons));
    }
  }, THINKING_POLL_MS);
  thinkingTimer.unref?.();
}

/**
 * A click on the Show thinking button of the window `win`: opens the Show thinking window of the
 * session running now, not the one the button was drawn for, or reveals it, so a click after the run
 * moved on to its next step or a retry opens the new one. With none to open now the window is answered
 * afresh, its button following.
 */
function openRunThinking(context: vscode.ExtensionContext, win: IdeaWindow): void {
  if (win.posted === undefined) {
    return;
  }
  const now = ideaRunThinking(win.idea);
  if (now?.state === 'ready') {
    openThinkingWindow(context, now.source);
  } else {
    answerWindow(context, win, ideaButtons(context));
  }
}

/** The editor-tab title of the window of the idea titled `title`: the word saying its kind, then that title. */
function tabTitle(title: string): string {
  return `Idea: ${title}`;
}

/**
 * Re-titles every open idea's window's tab, shown or hidden, draws the idea's kept codicon in its
 * kept colour, and answers those shown, the recipes read once for them all: after a re-read the session's live read kept, at a run's start and end, and once
 * what a button runs may have changed.
 */
export function redrawIdeaWindows(context: vscode.ExtensionContext): void {
  let buttons: IdeaButtons | undefined;
  const kept = storedLooks(context.workspaceState);
  for (const each of windows.values()) {
    const found = readIdea(each.idea);
    if (found !== undefined && each.panel.title !== tabTitle(found.title)) {
      each.panel.title = tabTitle(found.title);
    }
    drawTab(each.panel, ideaLook(kept, each.idea));
    if (each.panel.visible) {
      buttons ??= ideaButtons(context);
      answerWindow(context, each, buttons);
    }
  }
}

/** Opens the `idea.md` of the window `win`'s idea in a native editor, telling in an error notification when it cannot be opened. */
async function openDocument(win: IdeaWindow): Promise<void> {
  const root = sessionRoot();
  if (root === undefined || win.posted === undefined) {
    return;
  }
  const { file } = win.posted;
  try {
    await vscode.window.showTextDocument(vscode.Uri.file(path.join(root, file)));
  } catch (error) {
    void vscode.window.showErrorMessage(`${file} could not be opened: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Opens the window of the mission the window `win`'s idea was handed over as, or reveals it, while that mission is live. */
function openHandedOver(context: vscode.ExtensionContext, win: IdeaWindow): void {
  const handover = win.posted?.handover;
  if (handover?.mission !== undefined && handover.live) {
    openMissionWindow(context, handover.mission);
  }
}

/**
 * Starts the action `run` on the idea at `idea`, held under its path, with `values` beside that path,
 * `closed` called once its terminal closes, and tells whether a terminal was started.
 * A run of the idea going starts nothing and has its terminal brought forward.
 */
export function startOnIdea(
  context: vscode.ExtensionContext,
  root: string | undefined,
  idea: string,
  run: PostedButtonRun,
  values: Readonly<Record<string, string>>,
  closed?: () => void,
): Promise<boolean> {
  return startAction(context, root, { idea }, run.name, run.lines, { 'idea path': idea, ...values }, closed, run.variant);
}

/**
 * Starts the promotion `run` of the idea at `idea`, clicked on its row or in its window, the window of
 * the mission it makes opening by itself; or, while a run of the idea goes, places it directly behind
 * that run, to be started by the queue.
 */
async function startPromotion(context: vscode.ExtensionContext, root: string | undefined, idea: string, run: PostedButtonRun): Promise<void> {
  const click = clickAction({ idea }, queuedRun(run), run.lines);
  if (click === undefined || placedBehindRun(click)) {
    return;
  }
  await startOpeningRun((closed) => startOnIdea(context, root, idea, run, {}, closed), { promotes: idea });
}

/**
 * Promotes the idea at `idea` from its row in the side-bar view, at once, or directly behind the run of
 * the idea that goes, and with nothing asked, on the variant `offer`, what the row was drawn with, stands on; an offer with no variant tells why in an
 * error notification.
 */
export async function promoteIdea(context: vscode.ExtensionContext, idea: string, offer: StartingOffer): Promise<void> {
  if (offer.state !== 'offered') {
    void vscode.window.showErrorMessage(offer.cause);
    return;
  }
  const { name, lines } = offer.variants[offer.selected];
  await startPromotion(context, sessionRoot(), idea, { name: offer.recipe, variant: name, lines });
}

/** The names the part of the idea `posted` a button fills `placeholder` from holds: its Short Titles, or its decisions' identifiers. */
function namesFor(posted: PostedIdea, placeholder: string): string[] {
  if (placeholder === 'Short Title') {
    return posted.questions.state === 'read' ? posted.questions.content.map((each) => each.title) : [];
  }
  return posted.decisions.state === 'read' ? posted.decisions.content.map((each) => each.identifier) : [];
}

/** The samples of the open question of the idea `posted` whose Short Title is `title`, none where it posted no such question. */
function samplesOf(posted: PostedIdea, title: unknown): string[] {
  return posted.questions.state === 'read' ? posted.questions.content.find((each) => each.title === title)?.samples ?? [] : [];
}

/**
 * Runs the button `button` of the window `win`, clicked while standing on the variant named `variant`
 * and, for one on an open question or a decision, on the name `on`: its typed input asked for, the
 * input panel opening on `sample` where the click was made beneath that sample of the question, and its
 * run started, or, while a run of the idea goes, its action placed directly behind that run
 * (`placedBehindRun` in `pane.ts`), a conversation refused before anything is asked. A button, a
 * variant, a name, or a sample of that question the latest answer did not post, and an input panel
 * cancelled or closed start nothing.
 */
async function runButton(context: vscode.ExtensionContext, win: IdeaWindow, button: unknown, variant: unknown, on: unknown, sample: unknown): Promise<void> {
  const { idea, posted, posts } = win;
  if (posted === undefined || posts === undefined || typeof button !== 'string' || !Object.hasOwn(ACTIONS, button)) {
    return;
  }
  const { selected, typed } = ACTIONS[button as IdeaAction];
  const values: Record<string, string> = {};
  for (const placeholder of selected) {
    if (typeof on !== 'string' || !namesFor(posted, placeholder).includes(on)) {
      return;
    }
    values[placeholder] = on;
  }
  const starts: Record<string, string> = {};
  if (sample !== undefined) {
    if (button !== 'inputIdeaQuestion' || typeof sample !== 'string' || !samplesOf(posted, on).includes(sample)) {
      return;
    }
    starts['idea input'] = sample;
  }
  const run = postedRun(posts[button as IdeaAction], variant);
  if (run === undefined) {
    return;
  }
  const root = sessionRoot();
  if (button === 'promoteIdea') {
    await startPromotion(context, root, idea, run);
    return;
  }
  const click = clickAction({ idea }, queuedRun(run), run.lines);
  const answers = click === undefined ? undefined : await askValues(context, typed, starts);
  if (click !== undefined && answers !== undefined && !placedBehindRun(click, { ...values, ...answers })) {
    await startOnIdea(context, root, idea, run, { ...values, ...answers });
  }
}

/** Remembers the variant picked in the dropdown beside the button `button` of the window `win`, when its latest answer posted the button offering it. */
function selectVariant(context: vscode.ExtensionContext, win: IdeaWindow, button: unknown, variant: unknown): void {
  const post: ButtonPost | undefined = typeof button === 'string' && Object.hasOwn(ACTIONS, button) ? win.posts?.[button as IdeaAction] : undefined;
  void rememberProjectVariant(context, post, variant);
}

/**
 * A click on the settings jump beside the button `button` of the window `win`: has the Settings window
 * opened on that button's recipe, whether or not a run is going or the recipe can be run. On a window
 * whose latest answer drew no buttons, and for any other button, it opens nothing.
 */
function openActionSettings(win: IdeaWindow, button: unknown): void {
  if (win.posts !== undefined && typeof button === 'string' && Object.hasOwn(ACTIONS, button)) {
    askSettings({ recipe: BUTTON_RECIPES[button as IdeaAction] });
  }
}

/**
 * Opens the window of the idea at `idea`, or reveals it when one is already open, starting the
 * session's live read when nothing has started it yet: a webview panel of its own in the active
 * editor column, beside every other window, taking the keyboard focus unless `preserveFocus` is set.
 */
export function openIdeaWindow(context: vscode.ExtensionContext, idea: string, preserveFocus = false): void {
  startLiveRead(context);
  const open = windows.get(idea);
  if (open !== undefined) {
    open.panel.reveal(undefined, preserveFocus);
    return;
  }
  const title = tabTitle(readIdea(idea)?.title ?? idea);
  hookIdeaWindow(context, idea, vscode.window.createWebviewPanel(IDEA_VIEW_TYPE, title, { viewColumn: vscode.ViewColumn.Active, preserveFocus }, webviewOptions(context)));
}

/**
 * Restores the idea's window `panel` the editor kept across a restart or a window reload, handed over
 * when it is first shown, from its saved webview state `state`: closed when that state names no idea or
 * the idea it names already has a window, and else taken over as a window opened afresh is.
 */
function restoreIdeaWindow(context: vscode.ExtensionContext, panel: vscode.WebviewPanel, state: unknown): void {
  const idea = savedPath(state, 'idea');
  if (idea === undefined || windows.has(idea)) {
    panel.dispose();
    return;
  }
  startLiveRead(context);
  panel.webview.options = webviewOptions(context);
  const found = readIdea(idea);
  if (found !== undefined) {
    panel.title = tabTitle(found.title);
  }
  hookIdeaWindow(context, idea, panel);
}

/** Takes the panel `panel` over as the window of the idea at `idea`: its tab carrying the idea's codicon in its colour, its page shell carrying the idea's path, its page's messages, and its disposal. */
function hookIdeaWindow(context: vscode.ExtensionContext, idea: string, panel: vscode.WebviewPanel): void {
  drawTab(panel, ideaLook(storedLooks(context.workspaceState), idea));
  const win: IdeaWindow = { idea, panel };
  windows.set(idea, win);
  const scripts = vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
  panel.webview.html = pageShell(panel.webview, [vscode.Uri.joinPath(scripts, 'text.js'), vscode.Uri.joinPath(scripts, 'idea.js')], panel.title, { idea });
  panel.webview.onDidReceiveMessage(
    (message: IdeaPageMessage) => {
      if (windows.get(idea) !== win) {
        return;
      }
      if (message?.type === 'ready') {
        answerWindow(context, win, ideaButtons(context));
      } else if (message?.idea !== idea) {
        return;
      } else if (message.type === 'openDocument') {
        void openDocument(win);
      } else if (message.type === 'openMission') {
        openHandedOver(context, win);
      } else if (message.type === 'showTerminal') {
        bringRunTerminal({ idea });
      } else if (message.type === 'showThinking') {
        openRunThinking(context, win);
      } else if (message.type === 'runButton') {
        void runButton(context, win, message.button, message.variant, message.on, message.sample);
      } else if (message.type === 'selectVariant') {
        selectVariant(context, win, message.button, message.variant);
      } else if (message.type === 'openSettings') {
        openActionSettings(win, message.button);
      }
    },
    undefined,
    context.subscriptions,
  );
  panel.onDidDispose(
    () => {
      if (windows.get(idea) === win) {
        windows.delete(idea);
      }
    },
    undefined,
    context.subscriptions,
  );
}

/**
 * Registers the redraw of every open idea's window after every re-read the session's live read keeps
 * and every change to what a button runs, the opening of the window of each idea a New idea run
 * makes, the opening or reveal of a mission's idea's window from its page's Open idea control, and
 * the serializer that restores the ideas' windows (`restoreIdeaWindow`).
 */
export function registerIdeaWindows(context: vscode.ExtensionContext): void {
  const redraw = (): void => redrawIdeaWindows(context);
  context.subscriptions.push(
    onSessionRead(redraw),
    onStartingSelection(redraw),
    onIdeaMade((idea) => openIdeaWindow(context, idea, true)),
    onIdeaAsked((idea) => openIdeaWindow(context, idea)),
    vscode.window.registerWebviewPanelSerializer(IDEA_VIEW_TYPE, {
      deserializeWebviewPanel: async (panel: vscode.WebviewPanel, state: unknown) => restoreIdeaWindow(context, panel, state),
    }),
  );
}

/**
 * What an idea run's end notification reads of the ideas' windows and opens (`ideaNotice` in
 * `runs.ts`): the title of the idea at a path as the session's live read holds it, none where that
 * read lists no idea there; whether that idea's window is open and the active editor; and the
 * opening or reveal of its window.
 */
export function ideaRunEndNotice(context: vscode.ExtensionContext): RunEndNotice {
  return {
    title: (idea) => readIdea(idea)?.title,
    active: (idea) => windows.get(idea)?.panel.active === true,
    open: (idea) => openIdeaWindow(context, idea),
  };
}
