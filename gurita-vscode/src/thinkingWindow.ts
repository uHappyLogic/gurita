// The Show thinking windows: one webview panel in the editor area per task session, opened by a click
// on a task's Show thinking button in a mission window's Tasks pane (`pane.ts`), which reveals the
// session's window when one is already open, never two for one transcript. Each window's editor tab
// is titled with the task's title after `Thinking: ` and carries one fixed built-in codicon through a
// `ThemeIcon`. Its `webview.html` is set once, to the page shell every window shares, loading the
// text renderer and then its page script (`src/webview/thinking.ts`), which posts a ready message on
// every load; the extension answers each one with the whole session as its transcript stands, read
// through the window's own incremental reader (`JsonLinesReader` in `sessionTranscript.ts`), which
// reads the transcript in its harness's form, a Claude Code transcript, a Codex rollout file, or
// the print the task run kept of an Antigravity session (`sessionEntries`, `sessionJoin`), in the window's one common form, with the task's title, its mission, the session's harness and id, and
// the transcript's path. The window redraws by itself whenever the transcript changes: the file is
// watched by its size and modification time every `TRANSCRIPT_WATCH_MS` from the window's opening
// until it closes, and each change posts the session afresh, so the window of a task still running
// follows its session live. A transcript that cannot be read posts the cause. The page posts nothing
// else, so the window starts nothing. No serializer is registered for its view type, so a window open
// before a restart or a window reload is not restored.

import * as fs from 'node:fs';
import * as vscode from 'vscode';
import type { CliHarnessKey } from './harnessCheck';
import { pageShell, webviewOptions } from './pane';
import { JsonLinesReader, SessionRead, sessionEntries, sessionJoin } from './sessionTranscript';

/** The view type of every Show thinking window. */
export const THINKING_VIEW_TYPE = 'gurita.thinking';

/** The built-in codicon every Show thinking window's editor tab carries. */
export const THINKING_WINDOW_ICON = 'lightbulb';

/** The words before the task's title on a Show thinking window's editor tab. */
export const THINKING_TITLE_PREFIX = 'Thinking: ';

/** How often, in milliseconds, an open window's transcript is looked at for a change. */
export const TRANSCRIPT_WATCH_MS = 300;

/** The session one Show thinking window draws: its task's mission and title, its harness and id, and its transcript's path. */
export interface ThinkingSource {
  mission: string;
  title: string;
  harness: CliHarnessKey;
  sessionId: string;
  file: string;
}

/** What the extension posts to a Show thinking window's page: the session it draws and the session's entries as its transcript stands. */
export interface ThinkingMessage {
  type: 'thinking';
  session: ThinkingSource;
  read: SessionRead;
}

/** One open Show thinking window: its panel, the session it draws, and the reader of its transcript. */
interface ThinkingWindow {
  panel: vscode.WebviewPanel;
  source: ThinkingSource;
  reader: JsonLinesReader;
}

/** Every open Show thinking window, by its transcript's path. */
const windows = new Map<string, ThinkingWindow>();

/** The transcripts whose Show thinking window is open, in the order the windows were opened. */
export function openThinkingWindows(): string[] {
  return [...windows.keys()];
}

/** Posts the window `win` its session's entries as its transcript now stands. */
function answer(win: ThinkingWindow): void {
  const message: ThinkingMessage = { type: 'thinking', session: win.source, read: win.reader.read() };
  void win.panel.webview.postMessage(message);
}

/**
 * Opens the Show thinking window of the session `source` names, or reveals it when one is already
 * open for its transcript, and watches the transcript, posting the session afresh on every change,
 * until the window closes.
 */
export function openThinkingWindow(context: vscode.ExtensionContext, source: ThinkingSource): void {
  const open = windows.get(source.file);
  if (open !== undefined) {
    open.panel.reveal();
    return;
  }
  const title = `${THINKING_TITLE_PREFIX}${source.title}`;
  const panel = vscode.window.createWebviewPanel(THINKING_VIEW_TYPE, title, vscode.ViewColumn.Active, webviewOptions(context));
  const win: ThinkingWindow = { panel, source: { ...source }, reader: new JsonLinesReader(source.file, sessionEntries(source.harness), sessionJoin(source.harness)) };
  windows.set(source.file, win);
  // A codicon as a webview panel's icon is typed from VS Code 1.108 on, above the engine floor, as
  // the mission windows' is.
  (panel as { iconPath?: vscode.IconPath }).iconPath = new vscode.ThemeIcon(THINKING_WINDOW_ICON);
  const scripts = vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
  panel.webview.html = pageShell(panel.webview, [vscode.Uri.joinPath(scripts, 'text.js'), vscode.Uri.joinPath(scripts, 'thinking.js')], title);
  const changed = (now: fs.Stats, before: fs.Stats): void => {
    if (windows.get(source.file) === win && (now.size !== before.size || now.mtimeMs !== before.mtimeMs)) {
      answer(win);
    }
  };
  fs.watchFile(source.file, { interval: TRANSCRIPT_WATCH_MS, persistent: false }, changed);
  panel.webview.onDidReceiveMessage(
    (message: { type?: unknown }) => {
      if (windows.get(source.file) === win && message?.type === 'ready') {
        answer(win);
      }
    },
    undefined,
    context.subscriptions,
  );
  panel.onDidDispose(
    () => {
      fs.unwatchFile(source.file, changed);
      if (windows.get(source.file) === win) {
        windows.delete(source.file);
      }
    },
    undefined,
    context.subscriptions,
  );
}
