// The ideas' windows: one webview panel in the editor area per idea, of a view type of its own,
// opened by a click on the idea's row beneath the side-bar view's Ideas row (`missionTree.ts`)
// through a hidden command, or by the button of an idea run's end notification
// (`ideaRunEndNotice`), either of which reveals the idea's window when one is already open, never two
// for one idea. Each window's editor tab is titled with the idea's title, its path where it has
// none, re-titled on every re-read, and carries the codicon its row does through a `ThemeIcon`.
//
// Its `webview.html` is set once, to the page shell every window shares, loading the text renderer
// and then its page script (`src/webview/idea.ts`), which posts a ready message on every load. Each
// is answered from the session's one live read as it stands, reading nothing afresh, and so is
// every open window that is shown after every re-read that read keeps; a hidden window's page is
// drawn by the ready message it posts when shown again. An answer is one of three: the idea, its
// title, path, and status in words, its three parts as `ideaDocument.ts` read them, each read or
// failed on its own with the message naming the file and the departure, and, once it was handed over,
// the mission its handover mark names with whether that mission is live; the cause the ideas, or the
// live missions read before them, could not be read; or the notice that no idea stands at the
// window's path, the window staying open and drawn again by the next read that lists it. While the
// first read is under way nothing is answered, the page saying it is being read. The free-prose
// sections of the document are never posted.
//
// The page posts two clicks back, each taken only for the window's own idea and only as the latest
// answer drew it: the one opening the idea's `idea.md` in a native editor, and the one opening a
// handed-over idea's mission's window, taken while that mission is live.

import * as path from 'node:path';
import * as vscode from 'vscode';
import { IDEA_NAME, IdeaDecision, IdeaPart, IdeaQuestion } from './ideaDocument';
import { IdeaStatus, ideaStatus } from './ideaRows';
import { Idea } from './ideas';
import { onSessionRead, openMissionWindow, pageShell, sessionRead, sessionRoot, startLiveRead, webviewOptions } from './pane';
import { RunEndNotice } from './runs';

/** The view type of every idea's window. */
export const IDEA_VIEW_TYPE = 'gurita.idea';

/** The built-in codicon every idea's window's editor tab carries, the one its row shows while idle. */
export const IDEA_WINDOW_ICON = 'lightbulb';

/** The hidden command a click on an idea's row runs with the idea's path, opening or revealing its window. */
export const OPEN_IDEA_COMMAND = 'gurita.openIdea';

/** What an idea's window's page posts. */
type IdeaPageMessage = {
  type?: 'ready' | 'openDocument' | 'openMission';
  idea?: unknown;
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
}

/** What the extension posts to an idea's window's page. */
export type IdeaMessage = { type: 'idea'; idea: PostedIdea } | { type: 'ideasFailure'; cause: string } | { type: 'ideaNotFound'; path: string };

/** One open idea's window: its idea's path, its panel, and the idea its latest answer posted, undefined while it posted none. */
interface IdeaWindow {
  idea: string;
  panel: vscode.WebviewPanel;
  posted?: PostedIdea;
}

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

/** What the window of the idea at `idea` is answered with from the session's live read as it stands, undefined while its first read is under way. */
export function ideaAnswer(idea: string): IdeaMessage | undefined {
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
  }
  return { type: 'idea', idea: posted };
}

/** Answers the window `win` from the session's live read, noting the idea posted as what its latest answer drew. */
function answerWindow(win: IdeaWindow): void {
  const answer = ideaAnswer(win.idea);
  if (answer === undefined) {
    return;
  }
  win.posted = answer.type === 'idea' ? answer.idea : undefined;
  void win.panel.webview.postMessage(answer);
}

/** Re-titles every open idea's window's tab, shown or hidden, and answers those shown, after a re-read the session's live read kept. */
function redrawWindows(): void {
  for (const each of windows.values()) {
    const title = readIdea(each.idea)?.title;
    if (title !== undefined && each.panel.title !== title) {
      each.panel.title = title;
    }
    if (each.panel.visible) {
      answerWindow(each);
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
 * Opens the window of the idea at `idea`, or reveals it when one is already open, starting the
 * session's live read when nothing has started it yet: a webview panel of its own in the active
 * editor column, beside every other window.
 */
export function openIdeaWindow(context: vscode.ExtensionContext, idea: string): void {
  startLiveRead(context);
  const open = windows.get(idea);
  if (open !== undefined) {
    open.panel.reveal();
    return;
  }
  const title = readIdea(idea)?.title ?? idea;
  hookIdeaWindow(context, idea, vscode.window.createWebviewPanel(IDEA_VIEW_TYPE, title, vscode.ViewColumn.Active, webviewOptions(context)));
}

/** Takes the panel `panel` over as the window of the idea at `idea`: its tab's codicon, its page shell, its page's messages, and its disposal. */
function hookIdeaWindow(context: vscode.ExtensionContext, idea: string, panel: vscode.WebviewPanel): void {
  // A codicon as a webview panel's icon is typed from VS Code 1.108 on, above the engine floor, as
  // the mission windows' is.
  (panel as { iconPath?: vscode.IconPath }).iconPath = new vscode.ThemeIcon(IDEA_WINDOW_ICON);
  const win: IdeaWindow = { idea, panel };
  windows.set(idea, win);
  const scripts = vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
  panel.webview.html = pageShell(panel.webview, [vscode.Uri.joinPath(scripts, 'text.js'), vscode.Uri.joinPath(scripts, 'idea.js')], panel.title);
  panel.webview.onDidReceiveMessage(
    (message: IdeaPageMessage) => {
      if (windows.get(idea) !== win) {
        return;
      }
      if (message?.type === 'ready') {
        answerWindow(win);
      } else if (message?.idea !== idea) {
        return;
      } else if (message.type === 'openDocument') {
        void openDocument(win);
      } else if (message.type === 'openMission') {
        openHandedOver(context, win);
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

/** Registers the redraw of every open idea's window after every re-read the session's live read keeps. */
export function registerIdeaWindows(context: vscode.ExtensionContext): void {
  context.subscriptions.push(onSessionRead(redrawWindows));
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
