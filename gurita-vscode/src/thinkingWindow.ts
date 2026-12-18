// The Show thinking windows: one webview panel in the editor area per session, opened by a click
// on a task's Show thinking button in a mission window's Tasks pane (`pane.ts`), or on the session of
// the step a chain, an Auto-assign run, or a run on an idea is running (`runningStepSource`), which
// reveals the session's window when one is already open, never two for one transcript. What a running
// banner's Show thinking button does for that step, opening its session or standing disabled with the
// cause in its hover text, is told here too (`runningStepThinking`). Each window's
// editor tab is titled, after `Thinking: `, with the task's title or, for a step, with the skill its
// line invokes, or the run's own name where it invokes none, and carries one fixed built-in codicon
// of its own through a `ThemeIcon`, drawn in the colour the project keeps for the mission or the idea
// the session belongs to (`colours.ts`) and tinted again on every re-read that keeps the colours
// (`tintThinkingWindows`). The title and the session are fixed at opening: once the run has moved on to
// its next step or to a retry, the window stays on the session it was opened on, and that step's
// session opens in a window of its own. Its `webview.html` is set once, to the page shell every window shares, loading the
// text renderer and then its page script (`src/webview/thinking.ts`), which posts a ready message on
// every load; the extension answers each one with the whole session as its transcript stands, read
// through the window's own incremental reader (`JsonLinesReader` in `sessionTranscript.ts`), which
// reads the transcript in its harness's form, a Claude Code transcript, a Codex rollout file, or
// the print the task run kept of an Antigravity session (`sessionEntries`, `sessionJoin`), in the window's one common form, with the task's title, or the step with the run it belongs to, the
// mission or the idea, the session's harness and id, and the transcript's path. The window redraws by itself whenever the transcript changes: the file is
// watched by its size and modification time every `TRANSCRIPT_WATCH_MS` from the window's opening
// until it closes, and each change posts the session afresh, so the window of a task still running
// follows its session live. A transcript that cannot be read posts the cause. The page posts nothing
// else, so the window starts nothing. No serializer is registered for its view type, so a window open
// before a restart or a window reload is not restored.

import * as fs from 'node:fs';
import * as vscode from 'vscode';
import { Colour, Colours, ideaColour, missionColour, storedColours } from './colours';
import { CLI_HARNESSES, CliHarnessKey } from './harnessCheck';
import { readLine } from './lineValues';
import { pageShell, webviewOptions } from './pane';
import { isHeadless, isInteractive } from './recipes';
import { IdeaSubject, RunSubject, runningRunName, runningStepLine, runningStepSession } from './runs';
import { JsonLinesReader, SessionRead, claudeTranscriptFile, sessionEntries, sessionJoin } from './sessionTranscript';
import { tintTab } from './tints';

/** The view type of every Show thinking window. */
export const THINKING_VIEW_TYPE = 'gurita.thinking';

/** The built-in codicon every Show thinking window's editor tab carries, neither a mission's window's nor an idea's. */
export const THINKING_WINDOW_ICON = 'eye';

/** The words before the task's title, or the step's skill, on a Show thinking window's editor tab. */
export const THINKING_TITLE_PREFIX = 'Thinking: ';

/** How often, in milliseconds, an open window's transcript is looked at for a change. */
export const TRANSCRIPT_WATCH_MS = 300;

/**
 * The step a session ran, as its window's heading names it: the name of the run, its recipe's or
 * `Auto-assign`, the step's line and the number of the run's lines, and the skill that line invokes,
 * left out where it invokes none.
 */
export interface ThinkingStep {
  recipe: string;
  line: number;
  total: number;
  skill?: string;
}

/**
 * The session one Show thinking window draws: the mission or the idea it belongs to, by its path, what
 * its tab is titled with, a task's title or, where `step` is set, the step's skill or the run's name,
 * its harness and id, and its transcript's path.
 */
export type ThinkingSource = ({ mission: string } | IdeaSubject) & {
  title: string;
  step?: ThinkingStep;
  harness: CliHarnessKey;
  sessionId: string;
  file: string;
};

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

/**
 * The session of the step the chain or the Auto-assign run going for the mission or the idea
 * `subject`, in the project at `root`, is running, as its Show thinking window draws it: undefined
 * while no step's session is known (`runningStepSession`), for a step on a harness other than Claude
 * Code, and until the session's transcript stands on this machine.
 */
export function runningStepSource(root: string, subject: RunSubject): ThinkingSource | undefined {
  const session = runningStepSession(subject);
  const recipe = runningRunName(subject);
  if (session === undefined || recipe === undefined || session.harness !== 'claude') {
    return undefined;
  }
  const { line, total, skill, harness, sessionId } = session;
  const file = claudeTranscriptFile(root, sessionId);
  if (file === undefined) {
    return undefined;
  }
  return {
    ...(typeof subject === 'string' ? { mission: subject } : { idea: subject.idea }),
    title: skill ?? recipe,
    step: { recipe, line, total, ...(skill === undefined ? {} : { skill }) },
    harness,
    sessionId,
    file,
  };
}

/**
 * What the Show thinking button of a running banner does now: opens the session `source`, or stands
 * disabled, its hover text `cause` saying why the step or the task running has none to open.
 */
export type RunThinking = { state: 'ready'; source: ThinkingSource } | { state: 'none'; cause: string };

/** The parts of a running banner's Show thinking button a page draws: whether a click opens a session, and else the cause. */
export type PostedRunThinking = { state: 'ready' } | { state: 'none'; cause: string };

/** The cause told while no session of the running `what`, a step or a task, is known. */
export function sessionNotReported(what: 'step' | 'task'): string {
  return `No session of the running ${what} has been reported.`;
}

/** The cause told while the session of the running `what`, a step or a task, is known and its transcript does not stand on this machine. */
export function transcriptNotWritten(what: 'step' | 'task'): string {
  return `The transcript of the running ${what}'s session has not been written on this machine yet.`;
}

/** The cause told while a chain runs a shell step. */
export const SHELL_STEP_CAUSE = 'The running step is a shell step, which has no thinking to show.';

/** The cause told while a chain runs an interactive line, on whichever harness. */
export const INTERACTIVE_STEP_CAUSE = "The running step's session is open in the run's terminal.";

/** The cause told while the running step is a headless line on the harness named `name`, one other than Claude Code. */
export function otherHarnessCause(name: string): string {
  return `The running step runs on ${name}; only a Claude Code step's thinking can be shown here.`;
}

/** What `thinking` posts to a page: its state, and the cause where it opens nothing. */
export function postedRunThinking(thinking: RunThinking): PostedRunThinking {
  return thinking.state === 'ready' ? { state: 'ready' } : thinking;
}

/** Whether two states of a running banner's Show thinking button, either none, open the same session or stand disabled for the same cause. */
export function sameRunThinking(one: RunThinking | undefined, other: RunThinking | undefined): boolean {
  if (one?.state === 'ready' && other?.state === 'ready') {
    return one.source.file === other.source.file;
  }
  return one?.state === other?.state && (one?.state !== 'none' || other?.state !== 'none' || one.cause === other.cause);
}

/**
 * What the Show thinking button does now for the chain or the Auto-assign run going for the mission or
 * the idea `subject`, in the project at `root`: opens the running step's session once
 * `runningStepSource` gives it, and otherwise the cause, told by the session, when one is known, and
 * else by the line running.
 */
export function runningStepThinking(root: string, subject: RunSubject): RunThinking {
  const source = runningStepSource(root, subject);
  if (source !== undefined) {
    return { state: 'ready', source };
  }
  const session = runningStepSession(subject);
  const line = runningStepLine(subject);
  if (session === undefined && line !== undefined && isInteractive(line)) {
    return { state: 'none', cause: INTERACTIVE_STEP_CAUSE };
  }
  const cli = session === undefined && line !== undefined ? readLine(line)?.harness : undefined;
  const harness = CLI_HARNESSES.find((each) => (session === undefined ? each.cli === cli : each.key === session.harness));
  if (harness !== undefined && harness.key !== 'claude') {
    return { state: 'none', cause: otherHarnessCause(harness.name) };
  }
  if (session !== undefined) {
    return { state: 'none', cause: transcriptNotWritten('step') };
  }
  return { state: 'none', cause: line === undefined || harness !== undefined || isHeadless(line) ? sessionNotReported('step') : SHELL_STEP_CAUSE };
}

/** The colour `colours` keeps for the mission or the idea the session `source` belongs to, if any. */
function ownerColour(colours: Colours, source: ThinkingSource): Colour | undefined {
  return 'idea' in source ? ideaColour(colours, source.idea) : missionColour(colours, source.mission);
}

/**
 * Draws the codicon of every open Show thinking window's editor tab in the colour kept for the
 * mission or the idea its session belongs to, as the mission windows' tabs are: one whose owner's
 * colour changed follows, and one whose owner no longer stands keeps the colour it has.
 */
export function tintThinkingWindows(context: vscode.ExtensionContext): void {
  const colours = storedColours(context.workspaceState);
  for (const { panel, source } of windows.values()) {
    tintTab(panel, THINKING_WINDOW_ICON, ownerColour(colours, source));
  }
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
  tintTab(panel, THINKING_WINDOW_ICON, ownerColour(storedColours(context.workspaceState), source));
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
