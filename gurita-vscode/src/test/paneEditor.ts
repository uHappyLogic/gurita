import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { takeStepSessionFile } from './stepSessionFile';
import { WATCHED_PATTERN } from '../refresh';
import { antigravityPrintsDirectory } from '../sessionTranscript';

// What the tests of the mission windows and the Settings window, the `pane*.test.ts` files, share:
// a stub of the `vscode` module standing in for the editor, with the webview panels, a mission
// window per mission and the one Settings window, the messages each page posts and each panel is
// posted, the terminals the run path creates, and the notifications, and the helpers and texts more
// than one of the files use. Each test file is a process of its own, so each has a stub and a
// session of the extension of its own, made as this module is loaded; it is imported ahead of any
// module of the extension that needs the editor. It holds no test.

const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

export interface StubTerminal {
  name: string;
  /** The runner's arguments the terminal was created with. */
  args: string[];
  /** The `preserveFocus` argument of every `show` call, in order. */
  shows: (boolean | undefined)[];
  /** The environment the terminal was created with, its session variables among it. */
  env?: Record<string, string>;
  /** The directory the terminal's process starts in. */
  cwd?: string;
  /** The end file the runner was handed, taken out of `args`, for a run of a mission. */
  endFile?: string;
  /** The session file a chain or an Auto-assign run was handed, taken out of `args`, for a run of a mission. */
  stepSessionFile?: string;
  /** How many times the terminal was disposed of. */
  disposed?: number;
}

/**
 * The runner arguments `args` the stub's editor was handed without the `--end-file` the extension
 * hands every run of a mission directly after the command and its `--close-when-finished`, and that
 * file, asserting it is `end` in a directory of its own opening `gurita-end-` under the system's
 * temporary directory, not yet written as the run starts; `args` unchanged and no file when there is none.
 */
function takeEndFile(args: readonly string[]): { args: string[]; endFile?: string } {
  const at = args.indexOf('--end-file');
  if (at < 0) {
    return { args: [...args] };
  }
  assert.ok(at === 2 || (at === 3 && args[2] === '--close-when-finished'), 'the end file is handed directly after the command');
  const file = args[at + 1];
  assert.strictEqual(path.basename(file), 'end');
  assert.ok(path.basename(path.dirname(file)).startsWith('gurita-end-'), `${file} stands in a directory of its own`);
  assert.strictEqual(path.dirname(path.dirname(file)), os.tmpdir(), `${file} stands under the temporary directory`);
  assert.strictEqual(fs.existsSync(file), false, 'the run has not ended as it starts');
  const progress = args[at + 2] === '--progress-file' ? 2 : 0;
  const remote = progress > 0 && args[at + 4] === '--remote-control' ? 3 : 0;
  return { args: [...args.slice(0, at), ...args.slice(at + 2 + progress + remote)], endFile: file };
}

export const created: StubTerminal[] = [];
/** The listeners of terminal closes registered with the stub's editor, which a test calls as the editor does when a terminal closes. */
export const closeListeners: ((terminal: unknown) => void)[] = [];
export const notifications: string[] = [];
/** The values the stub's input boxes answer with, one per box in order; an empty queue dismisses the box. */
export const typedValues: string[] = [];
/** The options of a box the stub's editor showed: its prompt, the text it opens with, and its validation. */
interface InputBoxOptions {
  prompt?: string;
  /** The text the box opens with. */
  value?: string;
  validateInput?: (value: string) => string | undefined;
}
/** The options of every input box the stub's editor showed, in order. */
export const inputBoxes: InputBoxOptions[] = [];
/**
 * The entry of `typedValues` that answers an input panel by pressing its Cancel: every other entry
 * answers a panel by pressing Run with it typed, and an empty queue closes the panel's tab.
 */
export const CANCEL_PANEL = '\u0000cancel';
/** An input panel the stub's editor answered: its editor tab's title and the prompt its page was posted. */
interface AnsweredPanel {
  title: string;
  prompt?: unknown;
}
/** Every input panel the stub's editor answered, in order. */
export const inputPanels: AnsweredPanel[] = [];

/** What a test sets to steer the stub, kept in one object, since an imported binding cannot be assigned. */
export const hooks: {
  /**
   * Whether the stub's editor answers each input panel by itself from `typedValues`, as soon as the
   * extension has hooked it: its page posting its ready message and then Run, Cancel, or the tab's
   * closing. A test driving a panel by hand turns it off.
   */
  answerPanels: boolean;
  /** Whether the stub's VS Code window is focused, as `vscode.window.state.focused` answers. */
  windowFocused: boolean;
  /** The button the person clicks on the next notification, none dismissing it. */
  notificationChoice?: string;
  /** The error and standard error the next call of `open` fails with, or none. */
  failDesktopOpen?: { error: Error; stderr: string };
} = { answerPanels: true, windowFocused: true };
/** Every message the extension posted to any page, the mission windows' and the Settings window's, in order. */
export const posted: unknown[] = [];

/** A webview panel the stub's editor created: what its page's messages reach, its disposal, and its reveals. */
export interface StubPanel {
  viewType: string;
  /** Its editor tab's title, as created and as the extension last set it. */
  title: string;
  /** The icon its editor tab carries, as the extension last set it. */
  iconPath?: unknown;
  visible: boolean;
  /** Whether it is the active editor. */
  active: boolean;
  /** The number of `reveal` calls made on it. */
  reveals: number;
  /** The script its page shell loads. */
  html: string;
  /** Every message the extension posted to this panel's page, in order. */
  posts: Record<string, unknown>[];
  receive?: (message: unknown) => void;
  /** The listener of its view-state changes, with the panel object the editor hands it. */
  viewState?: () => void;
  /** Closes the panel, as the editor does when the person closes it. */
  dispose?: () => void;
}
/** Every webview panel the stub's editor created, in order. */
export const panels: StubPanel[] = [];

/**
 * Makes `target` the active editor, as the editor does when a panel is created, revealed, or reached
 * through its tab or keyboard navigation: every other open panel that was active stops being so and
 * `target`, when it was not, becomes so, each change raising that panel's view-state event, the
 * created panel's own excepted, since the editor raises none for a panel's first state.
 */
export function activate(target: StubPanel, created = false): void {
  for (const each of panels) {
    if (each !== target && each.active && each.dispose !== undefined) {
      each.active = false;
      each.viewState?.();
    }
  }
  if (!target.active) {
    target.active = true;
    if (!created) {
      target.viewState?.();
    }
  }
}

/** The panel of `viewType` the extension created last. */
export function panelOf(viewType: string): StubPanel | undefined {
  return [...panels].reverse().find((each) => each.viewType === viewType);
}

function notify(message: string, ...items: unknown[]): Promise<string | undefined> {
  notifications.push(message);
  const chosen = typeof hooks.notificationChoice === 'string' && items.includes(hooks.notificationChoice) ? hooks.notificationChoice : undefined;
  hooks.notificationChoice = undefined;
  return Promise.resolve(chosen);
}

const disposable = { dispose(): void {} };

/** A theme colour as the stub's editor takes it, by its id. */
export class StubThemeColor {
  constructor(readonly id: string) {}
}

/** A built-in codicon as the stub's editor takes it, by its id, with the colour it is drawn in. */
export class StubThemeIcon {
  constructor(
    readonly id: string,
    readonly color?: StubThemeColor,
  ) {}
}

/**
 * A file system watcher the stub's editor created: the directory and glob it was created over, the
 * listeners registered on it by event kind, and whether it was disposed.
 */
export interface StubWatcher {
  base: string;
  pattern: string;
  listeners: Record<'create' | 'change' | 'delete', ((uri: { fsPath: string }) => void)[]>;
  disposed: boolean;
}
/** Every file system watcher the stub's editor created, in order. */
export const watchers: StubWatcher[] = [];

/** The watcher over the mission documents the extension created last. */
export function documentWatcher(): StubWatcher {
  const found = [...watchers].reverse().find((each) => each.pattern === WATCHED_PATTERN);
  assert.ok(found !== undefined, 'the mission documents are watched');
  return found;
}

/** The workspace the stub's editor holds open: its folders and the `gurita` settings it answers with. */
export const workspace = {
  folders: undefined as { uri: { fsPath: string } }[] | undefined,
  settings: {} as Record<string, unknown>,
};

/** The files the stub's extension package holds, by the relative path `asAbsolutePath` is given. */
export const packaged = new Map<string, string>();

/** A URI as the stub's editor builds it from its components. */
interface StubUri {
  scheme: string;
  path: string;
  query: string;
}
/** A text document the stub's editor opened, by its URI, with its language. */
interface StubDocument {
  uri: StubUri;
  languageId: string;
}
/** Every text document the stub's editor showed in an editor tab, in order, with the options it was shown with. */
export const shownDocuments: { document: StubDocument; options: unknown }[] = [];

/** The window's remote name as the stub's editor reports it: `undefined`, a local window, unless a test sets one. */
export const env = { remoteName: undefined as string | undefined };

/** The platform the extension host really runs on, put back by a test that stands on another one. */
export const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform') as PropertyDescriptor;
// The extension host stands on macOS here wherever the suite runs, so Claude Desktop is offered
// unless a test stands the window elsewhere.
Object.defineProperty(process, 'platform', { ...realPlatform, value: 'darwin' });

const stub = {
  env,
  Uri: {
    joinPath: (...parts: unknown[]) => ({ parts }),
    file: (fsPath: string) => ({ fsPath }),
    from: (components: StubUri): StubUri => ({ scheme: components.scheme, path: components.path, query: components.query }),
  },
  ViewColumn: { Active: -1 },
  ThemeIcon: StubThemeIcon,
  ThemeColor: StubThemeColor,
  languages: {
    setTextDocumentLanguage: (document: StubDocument, languageId: string) => Promise.resolve({ ...document, languageId }),
  },
  RelativePattern: class {
    constructor(
      readonly base: unknown,
      readonly pattern: string,
    ) {}
  },
  workspace: {
    get workspaceFolders() {
      return workspace.folders;
    },
    getConfiguration: () => ({ get: (key: string, fallback?: unknown) => (key in workspace.settings ? workspace.settings[key] : fallback) }),
    openTextDocument: (uri: StubUri): Promise<StubDocument> => Promise.resolve({ uri, languageId: 'plaintext' }),
    createFileSystemWatcher: (glob: { base: { fsPath: string }; pattern: string }) => {
      const watcher: StubWatcher = { base: glob.base.fsPath, pattern: glob.pattern, listeners: { create: [], change: [], delete: [] }, disposed: false };
      watchers.push(watcher);
      const on = (kind: keyof StubWatcher['listeners']) => (listener: (uri: { fsPath: string }) => void) => {
        watcher.listeners[kind].push(listener);
        return {
          dispose(): void {
            watcher.listeners[kind] = watcher.listeners[kind].filter((each) => each !== listener);
          },
        };
      };
      return {
        onDidCreate: on('create'),
        onDidChange: on('change'),
        onDidDelete: on('delete'),
        dispose(): void {
          watcher.disposed = true;
        },
      };
    },
  },
  window: {
    createWebviewPanel(viewType: string, title: string): unknown {
      const record: StubPanel = { viewType, title, visible: true, active: false, reveals: 0, html: '', posts: [] };
      panels.push(record);
      activate(record, true);
      const panel = {
        get title() {
          return record.title;
        },
        set title(value: string) {
          record.title = value;
        },
        get iconPath() {
          return record.iconPath;
        },
        set iconPath(value: unknown) {
          record.iconPath = value;
        },
        get visible() {
          return record.visible;
        },
        get active() {
          return record.active;
        },
        reveal(): void {
          record.reveals++;
          activate(record);
        },
        webview: {
          set html(value: string) {
            record.html = value;
          },
          get html() {
            return record.html;
          },
          cspSource: 'stub-csp',
          asWebviewUri: (uri: unknown) => ({ toString: () => `webview:${JSON.stringify(uri)}` }),
          onDidReceiveMessage(listener: (message: unknown) => void) {
            record.receive = listener;
            return disposable;
          },
          postMessage(message: unknown): Promise<boolean> {
            posted.push(message);
            record.posts.push(message as Record<string, unknown>);
            return Promise.resolve(true);
          },
        },
        onDidChangeViewState(listener: (event: { webviewPanel: unknown }) => void) {
          record.viewState = () => listener({ webviewPanel: panel });
          return disposable;
        },
        onDidDispose(listener: () => void) {
          record.dispose = () => {
            record.active = false;
            listener();
          };
          return disposable;
        },
        dispose(): void {
          const dispose = record.dispose;
          record.dispose = undefined;
          record.receive = undefined;
          dispose?.();
        },
      };
      if (viewType === INPUT_VIEW_TYPE && hooks.answerPanels) {
        setTimeout(() => answerPanel(record), 0);
      }
      return panel;
    },
    createTerminal(options: { name: string; shellArgs?: string[]; env?: Record<string, string>; cwd?: string }): StubTerminal & { show(preserveFocus?: boolean): void } {
      const handed = takeEndFile(options.shellArgs ?? []);
      const { args, stepSessionFile } = takeStepSessionFile(handed.args, handed.endFile !== undefined);
      const terminal = {
        name: options.name,
        args,
        stepSessionFile,
        endFile: handed.endFile,
        env: options.env === undefined ? undefined : { ...options.env },
        cwd: options.cwd,
        shows: [] as (boolean | undefined)[],
        disposed: 0,
        show(preserveFocus?: boolean): void {
          terminal.shows.push(preserveFocus);
        },
        dispose(): void {
          terminal.disposed += 1;
        },
      };
      created.push(terminal);
      return terminal;
    },
    onDidCloseTerminal(listener: (terminal: unknown) => void) {
      closeListeners.push(listener);
      return disposable;
    },
    showTextDocument: (document: StubDocument, options: unknown) => {
      shownDocuments.push({ document, options });
      return Promise.resolve(undefined);
    },
    showInputBox: (options: InputBoxOptions) => {
      inputBoxes.push(options);
      return Promise.resolve(typedValues.shift());
    },
    showInformationMessage: notify,
    showWarningMessage: notify,
    showErrorMessage: notify,
    state: {
      get focused(): boolean {
        return hooks.windowFocused;
      },
    },
  },
};

/** The view type of the input panel, as `inputPanel.ts` names it. */
export const INPUT_VIEW_TYPE = 'gurita.input';

/**
 * Answers the input panel `record` as its page and the person do: its ready message, then, by the
 * next entry of `typedValues`, Run with that text typed, Cancel, or, the queue empty, its tab closed.
 */
function answerPanel(record: StubPanel): void {
  const answered: AnsweredPanel = { title: record.title };
  inputPanels.push(answered);
  record.receive?.({ type: 'ready' });
  answered.prompt = record.posts.find((message) => message.type === 'input')?.prompt;
  const typed = typedValues.shift();
  if (typed === undefined) {
    record.dispose?.();
  } else if (typed === CANCEL_PANEL) {
    record.receive?.({ type: 'cancel' });
  } else {
    record.receive?.({ type: 'run', value: typed });
  }
}

/** Every call `open`, the opener a send to Claude Desktop calls, received, in order. */
export const desktopOpens: { file: string; args: string[] }[] = [];
/** The `node:child_process` the send module alone is given, standing in for `open`; every other module keeps the real one, for git and the tools. */
const desktopChildProcess = {
  execFile(file: string, args: string[], callback: (error: Error | null, stdout: string, stderr: string) => void): void {
    desktopOpens.push({ file, args: [...args] });
    const failure = hooks.failDesktopOpen;
    setImmediate(() => (failure === undefined ? callback(null, '', '') : callback(failure.error, '', failure.stderr)));
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) =>
  request === 'vscode'
    ? stub
    : request === 'node:child_process' && ((parent as { filename?: string } | undefined)?.filename ?? '').endsWith(`${path.sep}desktop.js`)
      ? desktopChildProcess
      : load(request, parent, isMain);
export const pane = require('../pane') as typeof import('../pane');
export const settingsWindow = require('../settingsWindow') as typeof import('../settingsWindow');
export const runs = require('../runs') as typeof import('../runs');
export const discordMissions = require('../discordMissions') as typeof import('../discordMissions');
export const ideaWindow = require('../ideaWindow') as typeof import('../ideaWindow');
Module._load = load;

/** The project's `workspaceState` as the stub's editor keeps it, by key. */
export const workspaceState = new Map<string, unknown>();

export const context = {
  subscriptions: [] as unknown[],
  extensionUri: { fsPath: '/extension' },
  asAbsolutePath: (file: string) => packaged.get(file) ?? `/extension/${file}`,
  workspaceState: {
    keys: () => [...workspaceState.keys()],
    get: (key: string) => workspaceState.get(key),
    update: (key: string, value: unknown) => {
      workspaceState.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve();
    },
  },
} as unknown as import('vscode').ExtensionContext;

/** The mission window open for each mission, by its path, as `openWindow` opened it. */
export const windowOf = new Map<string, StubPanel>();

/**
 * Opens the window of `mission`, as a click on its row in the side-bar view does, or reveals it when
 * it is open, and returns it; a window created afresh is delivered the ready message its page posts
 * on loading.
 */
export function openWindow(mission: string): StubPanel {
  const count = panels.length;
  pane.openMissionWindow(context, mission);
  if (panels.length > count) {
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.viewType, pane.MISSION_VIEW_TYPE);
    windowOf.set(mission, opened);
    opened.receive?.({ type: 'ready' });
  }
  const found = windowOf.get(mission);
  assert.ok(found?.receive !== undefined, `the window of ${mission} is open`);
  return found;
}

/** Closes the window of `mission`, as the person closing its editor tab does. */
export function closeWindow(mission: string): void {
  const target = windowOf.get(mission);
  assert.ok(target?.dispose !== undefined, `the window of ${mission} is open`);
  const dispose = target.dispose;
  target.dispose = undefined;
  target.receive = undefined;
  windowOf.delete(mission);
  dispose();
}

/** The terminal name of the runs the starting row, New idea, starts. */
const STARTING_TERMINAL = 'Gurita: discuss-new-mission-idea';

/**
 * Closes, as the editor does, the terminal of every New idea run started so
 * far, so no opening run a test started outlives it and opens a later test's mission window by
 * itself. With no run listener registered yet, one that calls nothing at a run's end is registered.
 */
export function closeStartingRuns(): void {
  if (closeListeners.length === 0) {
    runs.registerRuns(context, { started: () => {}, ended: () => {} });
  }
  for (const terminal of created.filter((each) => each.name === STARTING_TERMINAL)) {
    for (const listener of [...closeListeners]) {
      listener(terminal);
    }
  }
}

/** The messages only the Settings window's page posts: its check-again control and its edits. */
const SETTINGS_MESSAGES = new Set([
  'checkHarnesses',
  'setHarnessEnabled',
  'addHarnessValue',
  'removeHarnessValue',
  'duplicateVariant',
  'renameVariant',
  'deleteVariant',
  'pickDefault',
  'pickDefaultAssignment',
  'resetVariant',
  'resetVariantLines',
  'replaceLineValue',
  'replaceLineHarness',
]);

/**
 * Delivers a message to the extension as the page that posts it does: a message of the Settings
 * window's page from that window, opened first when it is not; `refresh` as the refresh command
 * runs it; and every other from the window of the mission it names, opened first when it is not, a
 * ready message naming its window's mission here alone, since a page's own carries none.
 */
export function send(message: unknown): void {
  const { type, mission } = message as { type?: string; mission?: unknown };
  if (type === 'refresh') {
    pane.refreshMissions(context);
    return;
  }
  const settings = SETTINGS_MESSAGES.has(type ?? '');
  if (settings) {
    if (panelOf(settingsWindow.SETTINGS_VIEW_TYPE)?.dispose === undefined) {
      settingsWindow.openSettings(context);
    }
    const target = panelOf(settingsWindow.SETTINGS_VIEW_TYPE);
    assert.ok(target?.receive !== undefined, 'the Settings window listens to its page');
    target.receive(message);
    return;
  }
  assert.ok(typeof mission === 'string', `a ${type} message names its window's mission`);
  const target = openWindow(mission);
  assert.ok(target.receive !== undefined);
  target.receive(type === 'ready' ? { type: 'ready' } : message);
}

/**
 * Waits until the window of `mission` has been posted a message of `type` beyond its first `from`,
 * one `fits` holds for when given, and returns it. A wait on a run's end signal gives `fits`: the
 * re-read an earlier end started posts its page whenever its read of git returns, before the end
 * file is looked for or after, so the first page beyond `from` is not always the one awaited.
 */
export async function windowPosted(
  mission: string,
  type: string,
  from: number,
  fits?: (message: Record<string, unknown>) => boolean,
): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const found = windowOf.get(mission)?.posts.slice(from).find((message) => message.type === type && (fits === undefined || fits(message)));
    if (found !== undefined) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`no ${type} message was posted to the window of ${mission}`);
}

/** What each click made while a run of its mission went asked the queue to place behind that run, in order. */
export const placedClicks: unknown[] = [];
pane.onClickBehindRun(({ subject, run, values }) => placedClicks.push({ subject, run, values }));

/** Delivers `message` to the extension as the page of the window of `mission` posts it, whatever mission it names. */
export function sendFrom(mission: string, message: unknown): void {
  const target = openWindow(mission);
  assert.ok(target.receive !== undefined);
  target.receive(message);
}

/**
 * Opens the window of `mission`, sends `message`, and returns the mission its window is posted in
 * the next page message after it.
 */
export async function pageAfter(message: unknown, mission: string): Promise<Record<string, unknown>> {
  const from = openWindow(mission).posts.length;
  send(message);
  return (await windowPosted(mission, 'page', from)).mission as Record<string, unknown>;
}

/**
 * Opens the Settings window, or reveals it when it is open, and delivers the ready message its page
 * posts on loading, resolving once the answer's principle store part, read by running the missions
 * tool and so the slowest of its reads, is posted, so no part of the answer lands after a later step.
 */
export async function showSettings(): Promise<void> {
  settingsWindow.openSettings(context);
  const target = panelOf(settingsWindow.SETTINGS_VIEW_TYPE);
  assert.ok(target?.receive !== undefined, 'the Settings window listens to its page');
  const from = posted.length;
  target.receive({ type: 'ready' });
  for (let attempt = 0; attempt < 400; attempt++) {
    if (posted.slice(from).some((message) => (message as { type?: string }).type === 'principles')) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail('the principle store part was not posted');
}

/** Closes the panel of `viewType` the extension created last, as the person closing it does. */
export function close(viewType: string): void {
  const target = panelOf(viewType);
  assert.ok(target?.dispose !== undefined, `a ${viewType} panel is open`);
  const dispose = target.dispose;
  target.dispose = undefined;
  target.receive = undefined;
  dispose();
}

/**
 * A task run's runner arguments `args` without the `--print-dir`, the `--session-file`, and the
 * `--pause-file` it is handed last, in that order, asserting the first names the directory Antigravity
 * task sessions' prints are kept in, `~/.gurita/antigravity-prints`, outside the project, and each
 * other a file of the run's own, `sessions.json` in a directory opening `gurita-sessions-` and `pause`
 * in one opening `gurita-pause-`, each under the system's temporary directory, outside the project,
 * and neither standing as the run starts.
 */
export function withoutPauseFile(args: readonly string[]): string[] {
  assert.strictEqual(args[args.length - 2], '--pause-file', 'the task run is handed its pause-request file last');
  const file = args[args.length - 1];
  assert.strictEqual(path.basename(file), 'pause');
  assert.ok(path.basename(path.dirname(file)).startsWith('gurita-pause-'), `${file} stands in a directory of its own`);
  assert.strictEqual(path.dirname(path.dirname(file)), os.tmpdir(), `${file} stands under the temporary directory`);
  assert.strictEqual(fs.existsSync(file), false, 'no pause is requested as the run starts');
  assert.strictEqual(args[args.length - 4], '--session-file', 'the task run is handed its session file just before it');
  const sessions = args[args.length - 3];
  assert.strictEqual(path.basename(sessions), 'sessions.json');
  assert.ok(path.basename(path.dirname(sessions)).startsWith('gurita-sessions-'), `${sessions} stands in a directory of its own`);
  assert.strictEqual(path.dirname(path.dirname(sessions)), os.tmpdir(), `${sessions} stands under the temporary directory`);
  assert.strictEqual(fs.existsSync(sessions), false, 'no session is reported as the run starts');
  assert.strictEqual(args[args.length - 6], '--print-dir', 'the task run is handed its print directory just before the session file');
  assert.strictEqual(args[args.length - 5], antigravityPrintsDirectory(), 'the prints are kept under the home directory, the same for every run');
  return args.slice(0, -6);
}

export function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, stdio: 'ignore' });
}

/** The shipped file the pane reads in the recipe-list test: one recipe section, as the reader takes it. */
export const SHIPPED_TEXT = `# Snippets

## Recipes

### Review requirements

#### Claude Code
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;
claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "opus" --effort high;
claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh;
\`\`\`

#### Antigravity
\`\`\`
agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;
\`\`\`

### Shell steps
\`\`\`
echo done
\`\`\`

### Mixed review
\`\`\`
agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;
\`\`\`
`;

/** The own file the pane reads in the recipe-list test: one recipe joining a shipped one, one of its own. */
export const OWN_TEXT = `### Review requirements
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "sonnet";
\`\`\`

### Mine everywhere
\`\`\`
echo <path>
\`\`\`
`;

/** Waits until the extension has posted a message of `type` beyond the first `from`, and returns it. */
export async function postedOf(type: string, from: number): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const found = posted.slice(from).find((message) => (message as { type?: string }).type === type);
    if (found !== undefined) {
      return found as Record<string, unknown>;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`no ${type} message was posted`);
}

/** A fresh git project holding the live missions `missions`, each definition committed. */
export function project(...missions: string[]): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-')));
  git(root, 'init', '-q');
  for (const mission of missions) {
    fs.mkdirSync(path.join(root, mission), { recursive: true });
    fs.writeFileSync(path.join(root, mission, 'requirements.md'), '# A mission\n\n## Goal\n\nA goal.\n');
    fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), '<open-questions/>\n');
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Mission-definition: ${mission}`);
  }
  return root;
}

export interface PostedEntry {
  name: string;
  lines: string[];
  variants: { name: string; own: boolean; isDefault?: true }[];
  selected: number;
}

/** Sends `message` and returns the entry of the recipe `recipe` on the page the window of `mission` is next posted. */
export async function entryAfter(message: unknown, mission: string, recipe: string): Promise<PostedEntry> {
  const page = (await pageAfter(message, mission)) as { recipes: { recipes: PostedEntry[] } };
  const found = page.recipes.recipes.find((each) => each.name === recipe);
  assert.ok(found !== undefined, `no ${recipe} on ${mission}'s page`);
  return found;
}

/** The variant an entry's dropdown stands on. */
export function selectedName(entry: PostedEntry): string {
  return entry.variants[entry.selected].name;
}

export interface ListedVariant {
  name: string;
  origin: string;
  copies?: { name: string; origin: string };
  lines: string[];
  isDefault: boolean;
  from?: { name: string; origin: string };
}

interface ListedRecipe {
  name: string;
  group: string;
  fixed: boolean;
  variants: ListedVariant[];
  hidden: { name: string; origin: string }[];
}

/** Waits until the extension has posted the variant list beyond the first `from`, and returns its recipes as read. */
export async function postedVariants(from: number): Promise<ListedRecipe[]> {
  const message = (await postedOf('variants', from)) as { variants: { state: string; recipes?: ListedRecipe[] } };
  assert.strictEqual(message.variants.state, 'read', JSON.stringify(message.variants));
  return message.variants.recipes as ListedRecipe[];
}

/** Each listed recipe by its name, fixed mark, variants (name, origin, default), and hidden variants. */
export function variantRows(recipes: ListedRecipe[]): [string, boolean, string[], string[]][] {
  return recipes.map((recipe): [string, boolean, string[], string[]] => [
    recipe.name,
    recipe.fixed,
    recipe.variants.map((each) => `${each.name} (${each.origin}${each.copies ? ` of ${each.copies.name}` : ''})${each.isDefault ? ' *' : ''}`),
    recipe.hidden.map((each) => `${each.name} (${each.origin})`),
  ]);
}

/** The lines of the seven fixed-name button recipes in the fixed-button test's shipped file, by button. */
export const BUTTON_LINES: Record<string, string> = {
  discussQuestion: 'claude "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "fable" --effort xhigh; # interactive',
  answerQuestion: 'claude -p "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>" --model "fable" --effort high;',
  answerWithAlternative: 'claude -p "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>" --model "fable" --effort medium;',
  discussGoal: 'claude "/gurita:discuss-new-mission-idea <idea description>" --model "fable" --effort xhigh; # interactive',
  promoteIdea: 'claude -p "/gurita:promote-mission-idea-to-delivery --idea <idea path>" --model "sonnet" --effort medium;',
  discussTask: 'claude "/gurita:discuss-new-task --mission <path> <issue description>" --model "opus" --effort xhigh; # interactive',
  askMission: 'claude "/gurita:discuss-in-mission-context --mission <path> <question>" --model "fable" --effort high; # interactive',
};

/** The fixed name of the recipe each button runs. */
const BUTTON_NAMES: Record<string, string> = {
  discussQuestion: 'discuss-open-question',
  answerQuestion: 'answer-open-question',
  answerWithAlternative: 'answer-open-question-with-alternative',
  discussGoal: 'discuss-new-mission-idea',
  promoteIdea: 'promote-mission-idea-to-delivery',
  discussTask: 'discuss-new-task',
  askMission: 'discuss-in-mission-context',
};

/** The shipped file of the fixed-button test: the recipe-list test's recipes and the seven button recipes. */
export const BUTTON_SHIPPED_TEXT = `${SHIPPED_TEXT}${Object.keys(BUTTON_LINES)
  .map((key) => `\n### ${BUTTON_NAMES[key]}\n\`\`\`\n${BUTTON_LINES[key]}\n\`\`\`\n`)
  .join('')}`;

/**
 * The own file of the fixed-button test: one more variant for four of the button recipes, and a
 * recipe under the removed button name `answer-open-question-with-recommendation`, which no button runs.
 */
export const BUTTON_OWN_TEXT = `### discuss-open-question
\`\`\`
agy -i "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "gemini-4-argon" --effort medium; # interactive
claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "opus" --effort high;
\`\`\`

### promote-mission-idea-to-delivery
\`\`\`
echo <idea path>
\`\`\`

### discuss-new-task
\`\`\`
claude -p "/gurita:complete-task --mission <path> <Task Title>" --model "opus" --effort high;
\`\`\`

### discuss-in-mission-context
#### Sonnet
\`\`\`
claude "/gurita:discuss-in-mission-context --mission <path> <question>" --model "sonnet" --effort medium; # interactive
\`\`\`

### answer-open-question-with-recommendation
\`\`\`
claude -p "/gurita:answer-open-question-with-recommendation --mission <path> <Short Title>" --model "opus" --effort high;
\`\`\`
`;

/** What a fixed-name button is posted as running: the variants its dropdown offers, the one selected, and that variant's lines. */
export type PostedButton =
  | {
      state: 'offered';
      lines: string[];
      variants: { name: string; own: boolean; isDefault?: true }[];
      selected: number;
      conversation?: true;
    }
  | { state: 'disabled'; cause: string };

/** The fixed-name buttons a page message posts for its mission's page. */
export function postedButtons(message: Record<string, unknown>): Record<string, PostedButton> {
  assert.strictEqual(message.type, 'page');
  return { ...(message.mission as { buttons: Record<string, PostedButton> }).buttons };
}

/** The open question each mission of the button-selection test holds, with two alternatives. */
export const SELECTION_QUESTIONS =
  '<open-questions>\n  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n' +
  '    <alternative id="keep">Keep it.</alternative>\n    <alternative id="drop">Drop it.</alternative>\n  </open-question>\n</open-questions>\n';

/** The own file of the button-selection test: a named variant for three of the button recipes and one the buttons cannot run. */
export const SELECTION_OWN_TEXT = `### discuss-open-question
#### Gemini
\`\`\`
agy -i "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "gemini-4-argon" --effort medium; # interactive
\`\`\`

### answer-open-question-with-alternative
#### Sonnet
\`\`\`
claude -p "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>" --model "sonnet" --effort high;
\`\`\`

### discuss-new-mission-idea
#### Opus
\`\`\`
claude "/gurita:discuss-new-mission-idea <idea description>" --model "opus" --effort high; # interactive
\`\`\`

### discuss-new-task
#### Unfillable
\`\`\`
echo <idea path>
\`\`\`
`;

/** The shipped file the first-review-round test reads: one chain declaring each review round and derive tasks, one undeclared recipe. */
export const STAGED_SHIPPED_TEXT = `# Snippets

## Recipes

### Review requirements
Stage: first review round
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;
\`\`\`

### Approve picks and review again
Stage: additional review round
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;
\`\`\`

### Mixed review
Stage: additional review round
\`\`\`
agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;
\`\`\`

### Derive tasks
Stage: derive tasks
\`\`\`
claude -p "/gurita:derive-tasks --mission <path>" --model "fable" --effort xhigh;
\`\`\`
`;

/** A question document holding one question with no alternatives. */
export const ONE_QUESTION = '<open-questions>\n  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n  </open-question>\n</open-questions>\n';

/** One remaining task's assignment as a page is posted it. */
interface PostedAssignment {
  title: string;
  state: string;
  assignment?: { harness: string; model: string; effort: string; source: string };
  earlierBrief?: boolean;
}

/** The assignments the page `page` is posted, one row per remaining task: its title with its harness, model, effort, and source, a pick on an earlier brief so marked, or its state. */
export function assignmentRows(page: Record<string, unknown>): string[] {
  const part = page.assignments as { state: string; tasks: PostedAssignment[] } | undefined;
  assert.strictEqual(part?.state, 'read', JSON.stringify(part));
  return part.tasks.map((each) =>
    each.state === 'assigned' && each.assignment !== undefined
      ? `${each.title}: ${each.assignment.harness} ${each.assignment.model} ${each.assignment.effort} by ${each.assignment.source}${each.earlierBrief ? ', earlier brief' : ''}`
      : `${each.title}: ${each.state}`,
  );
}

/** Writes `briefs`, by title, as the task list of the mission at `mission` in the project at `root`, and commits it. */
export function writeTasks(root: string, mission: string, briefs: Record<string, string>): void {
  fs.writeFileSync(
    path.join(root, mission, 'TASKS_TODO.md'),
    `# TASKS TODO\n\n${Object.entries(briefs)
      .map(([title, brief]) => `## ${title}\n\n${brief}\n\n---\n`)
      .join('\n')}`,
  );
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', `Task-derivation: ${mission}`);
}

/** A session file in the form the runner's `loop` writes it: each task's title, harness, and session id, in the order known. */
export function sessionFileText(sessions: readonly [string, string, string][]): string {
  return JSON.stringify({ sessions: sessions.map(([title, harness, id]) => ({ title, harness, session_id: id })) }, null, 2) + '\n';
}

/** Waits until `holds` reads true of the project's workspaceState, the session file being read every poll; fails after two seconds. */
export async function untilStored(holds: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 2000;
  while (!holds()) {
    assert.ok(Date.now() < deadline, what);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** The remaining tasks of the Auto-assign tests, by title, each with its brief. */
export const AUTO_BRIEFS: Record<string, string> = {
  'Parse The Input': 'Read the input.',
  'Write The Docs': 'Document it.',
  'Ship It': 'Release it.',
};

/** The guideline of the Auto-assign tests, as `task_assignment_guideline.md` holds it. */
export const AUTO_GUIDELINE = '# Task assignment guideline\n\n## Parser work\n\n- Tasks: tasks that add or change a parser\n- Demands: care over many cases\n- Harness: claude\n- Model: opus\n- Effort: xhigh\n';

/** Waits until the window of `mission` has been posted, beyond its first `from` messages, a page `check` holds for, and returns its mission. */
export async function pageWhere(mission: string, from: number, check: (page: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const found = windowOf.get(mission)?.posts.slice(from).filter((message) => message.type === 'page').map((message) => message.mission as Record<string, unknown>).find(check);
    if (found !== undefined) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`no page holding what was waited for was posted to the window of ${mission}`);
}

/**
 * A fresh project for the tests below: `questions` holding the open question of the button-selection
 * test, `tasks` reviewed and holding the Auto-assign tests' remaining tasks, and `unread`, when
 * given, a task list holding a merge-conflict marker; the Auto-assign tests' guideline committed in
 * the project root.
 */
export function missionsProject(questions: string, tasks: string, unread?: string): string {
  const root = project(...[questions, tasks, unread].filter((each): each is string => each !== undefined));
  fs.writeFileSync(path.join(root, questions, 'open_questions.xml'), SELECTION_QUESTIONS);
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
  git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${tasks}`);
  writeTasks(root, tasks, AUTO_BRIEFS);
  fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
  if (unread !== undefined) {
    fs.writeFileSync(path.join(root, unread, 'TASKS_TODO.md'), '# TASKS TODO\n\n<<<<<<< HEAD\n## A Task\n\nOurs.\n=======\n## Another Task\n\nTheirs.\n>>>>>>> branch\n');
  }
  return root;
}

/**
 * Points the stub's editor at the project `root` for the tests below: the real shipped recipe
 * file, the button-selection test's own file, the bundled assigning prompt, an empty variant store
 * under `home`, the auto-close setting off, and nothing remembered in `workspaceState`.
 */
export function missionsSetup(root: string, home: string): void {
  const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
  fs.writeFileSync(path.join(files, 'recipes.md'), SELECTION_OWN_TEXT);
  packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
  packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
  packaged.set('bundled/assign_prompt.md', path.join(__dirname, '..', '..', 'assign_prompt.md'));
  packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
  workspace.folders = [{ uri: { fsPath: root } }];
  workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
  workspaceState.clear();
  const store = path.join(home, '.gurita', 'variants.json');
  fs.mkdirSync(path.dirname(store), { recursive: true });
  fs.writeFileSync(store, JSON.stringify({}));
  if (closeListeners.length === 0) {
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
  }
}

/** Re-reads the live missions, with no window opened, and waits until the session's read lists every one of `missions`. */
export async function readListing(...missions: string[]): Promise<void> {
  pane.refreshMissions(context);
  for (let attempt = 0; attempt < 400; attempt++) {
    const read = pane.sessionRead();
    if (read.state === 'read' && missions.every((mission) => read.missions.some((each) => each.mission.path === mission))) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`the session's read never listed ${missions.join(', ')}`);
}

/** Closes the run of `terminal`, as the person or the runner's own exit does. */
export function closeTerminal(terminal: StubTerminal): void {
  for (const listener of [...closeListeners]) {
    listener(terminal);
  }
}
