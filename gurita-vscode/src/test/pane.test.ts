import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { GIT_WATCHED_PATTERN, WATCHED_PATTERN } from '../refresh';
import { KEPT_RESULTS_KEY, SAVED_PICKS_KEY, briefHash, keepResult, makeKeptResult, makeSavedPick, removeSavedPick, savePick } from '../assignmentStores';
import { enabledHarnesses, fillAssignPrompt, readAssignPrompt } from '../assignPrompt';
import { AUTO_ASSIGN_SKIPPED, NO_RESULT_FILE, autoAssignArguments, autoAssignLine } from '../autoAssign';
import { buildLine } from '../placeholders';
import { TASK_SESSIONS_KEY, storedTaskSessions, taskSession } from '../taskSessions';
import { antigravityEntries, antigravityJoin, antigravityPrintsDirectory, codexEntries, linesEntries } from '../sessionTranscript';
import { parseShippedRecipes } from '../recipes';
import { gitRunHistory } from '../lastRun';
import { readHarnessLists, readHarnessStates } from '../harnessSettings';
import { ALTERNATIVE_SELECTIONS_KEY, PROJECT_SELECTIONS_KEY, SELECTIONS_KEY, rememberAlternativeSelection } from '../selections';
import { refusedAnswer, startedAnswer } from '../discordInteractions';
import { BRIDGE_KEY, storeToken } from '../discordStore';
import { ALTERNATIVE_LABEL, ANSWER_LABEL, DISCUSS_LABEL, SHOW_FULL_CARD_LABEL, allCardButtons, cardButtons, fullCardParts } from '../discordCards';
// The mission windows' and the Settings window's answers to what their pages post, against a stub
// of the `vscode` module standing in for the editor: the webview panels, a mission window per
// mission and the one Settings window, the messages each page posts and each panel is posted, the
// terminals the run path creates, and the notifications.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

interface StubTerminal {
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

const created: StubTerminal[] = [];
/** The listeners of terminal closes registered with the stub's editor, which a test calls as the editor does when a terminal closes. */
const closeListeners: ((terminal: unknown) => void)[] = [];
const notifications: string[] = [];
/** The values the stub's input boxes answer with, one per box in order; an empty queue dismisses the box. */
const typedValues: string[] = [];
/** The options of a box the stub's editor showed: its prompt, the text it opens with, and its validation. */
interface InputBoxOptions {
  prompt?: string;
  /** The text the box opens with. */
  value?: string;
  validateInput?: (value: string) => string | undefined;
}
/** The options of every input box the stub's editor showed, in order. */
const inputBoxes: InputBoxOptions[] = [];
/**
 * The entry of `typedValues` that answers an input panel by pressing its Cancel: every other entry
 * answers a panel by pressing Run with it typed, and an empty queue closes the panel's tab.
 */
const CANCEL_PANEL = '\u0000cancel';
/** An input panel the stub's editor answered: its editor tab's title and the prompt its page was posted. */
interface AnsweredPanel {
  title: string;
  prompt?: unknown;
}
/** Every input panel the stub's editor answered, in order. */
const inputPanels: AnsweredPanel[] = [];
/**
 * Whether the stub's editor answers each input panel by itself from `typedValues`, as soon as the
 * extension has hooked it: its page posting its ready message and then Run, Cancel, or the tab's
 * closing. A test driving a panel by hand turns it off.
 */
let answerPanels = true;
/** Every message the extension posted to any page, the mission windows' and the Settings window's, in order. */
const posted: unknown[] = [];

/** A webview panel the stub's editor created: what its page's messages reach, its disposal, and its reveals. */
interface StubPanel {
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
const panels: StubPanel[] = [];

/**
 * Makes `target` the active editor, as the editor does when a panel is created, revealed, or reached
 * through its tab or keyboard navigation: every other open panel that was active stops being so and
 * `target`, when it was not, becomes so, each change raising that panel's view-state event, the
 * created panel's own excepted, since the editor raises none for a panel's first state.
 */
function activate(target: StubPanel, created = false): void {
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
function panelOf(viewType: string): StubPanel | undefined {
  return [...panels].reverse().find((each) => each.viewType === viewType);
}

/** Whether the stub's VS Code window is focused, as `vscode.window.state.focused` answers. */
let windowFocused = true;
/** The button the person clicks on the next notification, none dismissing it. */
let notificationChoice: string | undefined;

function notify(message: string, ...items: unknown[]): Promise<string | undefined> {
  notifications.push(message);
  const chosen = typeof notificationChoice === 'string' && items.includes(notificationChoice) ? notificationChoice : undefined;
  notificationChoice = undefined;
  return Promise.resolve(chosen);
}

const disposable = { dispose(): void {} };

/** A built-in codicon as the stub's editor takes it, by its id. */
class StubThemeIcon {
  constructor(readonly id: string) {}
}

/**
 * A file system watcher the stub's editor created: the directory and glob it was created over, the
 * listeners registered on it by event kind, and whether it was disposed.
 */
interface StubWatcher {
  base: string;
  pattern: string;
  listeners: Record<'create' | 'change' | 'delete', ((uri: { fsPath: string }) => void)[]>;
  disposed: boolean;
}
/** Every file system watcher the stub's editor created, in order. */
const watchers: StubWatcher[] = [];

/** The watcher over the mission documents the extension created last. */
function documentWatcher(): StubWatcher {
  const found = [...watchers].reverse().find((each) => each.pattern === WATCHED_PATTERN);
  assert.ok(found !== undefined, 'the mission documents are watched');
  return found;
}

/** The workspace the stub's editor holds open: its folders and the `gurita` settings it answers with. */
const workspace = {
  folders: undefined as { uri: { fsPath: string } }[] | undefined,
  settings: {} as Record<string, unknown>,
};

/** The files the stub's extension package holds, by the relative path `asAbsolutePath` is given. */
const packaged = new Map<string, string>();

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
const shownDocuments: { document: StubDocument; options: unknown }[] = [];

/** The window's remote name as the stub's editor reports it: `undefined`, a local window, unless a test sets one. */
const env = { remoteName: undefined as string | undefined };

/** The platform the extension host really runs on, put back by a test that stands on another one. */
const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform') as PropertyDescriptor;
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
      if (viewType === INPUT_VIEW_TYPE && answerPanels) {
        setTimeout(() => answerPanel(record), 0);
      }
      return panel;
    },
    createTerminal(options: { name: string; shellArgs?: string[]; env?: Record<string, string>; cwd?: string }): StubTerminal & { show(preserveFocus?: boolean): void } {
      const handed = takeEndFile(options.shellArgs ?? []);
      const terminal = {
        name: options.name,
        args: handed.args,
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
        return windowFocused;
      },
    },
  },
};

/** The view type of the input panel, as `inputPanel.ts` names it. */
const INPUT_VIEW_TYPE = 'gurita.input';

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

/** Every call `open`, the opener a send to Claude Desktop calls, received, and the error and standard error its next call fails with, or none. */
const desktopOpens: { file: string; args: string[] }[] = [];
let failDesktopOpen: { error: Error; stderr: string } | undefined;
/** The `node:child_process` the send module alone is given, standing in for `open`; every other module keeps the real one, for git and the tools. */
const desktopChildProcess = {
  execFile(file: string, args: string[], callback: (error: Error | null, stdout: string, stderr: string) => void): void {
    desktopOpens.push({ file, args: [...args] });
    const failure = failDesktopOpen;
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
const pane = require('../pane') as typeof import('../pane');
const settingsWindow = require('../settingsWindow') as typeof import('../settingsWindow');
const runs = require('../runs') as typeof import('../runs');
const discordMissions = require('../discordMissions') as typeof import('../discordMissions');
// Loaded under the stub, as it loads `desktop.js`, whose Claude Desktop opener the tests record.
const { ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL, CANCEL_PAUSE_LABEL, DESKTOP_REFUSAL, NEW_TASK_LABEL, PAUSE_LABEL, allButtons, discordRefusal, interactiveRefusal, statusButtons } =
  require('../discordActions') as typeof import('../discordActions');
Module._load = load;

/** The project's `workspaceState` as the stub's editor keeps it, by key. */
const workspaceState = new Map<string, unknown>();

const context = {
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
const windowOf = new Map<string, StubPanel>();

/**
 * Opens the window of `mission`, as a click on its row in the side-bar view does, or reveals it when
 * it is open, and returns it; a window created afresh is delivered the ready message its page posts
 * on loading.
 */
function openWindow(mission: string): StubPanel {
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
function closeWindow(mission: string): void {
  const target = windowOf.get(mission);
  assert.ok(target?.dispose !== undefined, `the window of ${mission} is open`);
  const dispose = target.dispose;
  target.dispose = undefined;
  target.receive = undefined;
  windowOf.delete(mission);
  dispose();
}

/** The terminal names of the runs the two mission-starting rows start, New mission's and Define mission's. */
const STARTING_TERMINALS = new Set(['Gurita: discuss-mission-goal', 'Gurita: define-mission-goal']);

/**
 * Closes, as the editor does, the terminal of every New mission and Define mission run started so
 * far, so no defining run a test started outlives it and opens a later test's mission window by
 * itself. With no run listener registered yet, one that calls nothing at a run's end is registered.
 */
function closeStartingRuns(): void {
  if (closeListeners.length === 0) {
    runs.registerRuns(context, { started: () => {}, ended: () => {} });
  }
  for (const terminal of created.filter((each) => STARTING_TERMINALS.has(each.name))) {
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
function send(message: unknown): void {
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
async function windowPosted(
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

/** Delivers `message` to the extension as the page of the window of `mission` posts it, whatever mission it names. */
function sendFrom(mission: string, message: unknown): void {
  const target = openWindow(mission);
  assert.ok(target.receive !== undefined);
  target.receive(message);
}

/**
 * Opens the window of `mission`, sends `message`, and returns the mission its window is posted in
 * the next page message after it.
 */
async function pageAfter(message: unknown, mission: string): Promise<Record<string, unknown>> {
  const from = openWindow(mission).posts.length;
  send(message);
  return (await windowPosted(mission, 'page', from)).mission as Record<string, unknown>;
}

/** Opens the Settings window, or reveals it when it is open, and delivers the ready message its page posts on loading. */
function showSettings(): void {
  settingsWindow.openSettings(context);
  const target = panelOf(settingsWindow.SETTINGS_VIEW_TYPE);
  assert.ok(target?.receive !== undefined, 'the Settings window listens to its page');
  target.receive({ type: 'ready' });
}

/** Closes the panel of `viewType` the extension created last, as the person closing it does. */
function close(viewType: string): void {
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
function withoutPauseFile(args: readonly string[]): string[] {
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

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, stdio: 'ignore' });
}

const GAMMA = 'pkg/mission_gamma/';

/** The harnesses a headless line's harness dropdown offers, by key. */
const ALL_HARNESSES = ['claude', 'antigravity', 'codex'];
/** The harnesses a variant's last line is offered in a local macOS window, a chain's and a one-line variant's alike: the three CLIs and Claude Desktop, headless line or interactive. */
const LAST_LINE_HARNESSES = [...ALL_HARNESSES, 'claude-desktop'];
/** What a headless line's editor under Variants adds: its form, and the forms offered on a variant's last line, both. */
const LAST_LINE = { form: 'headless', forms: ['headless', 'interactive'] };
/** And on an earlier line, headless alone. */
const EARLIER_LINE = { form: 'headless', forms: ['headless'] };

/** The shipped file the pane reads in the recipe-list test: one recipe section, as the reader takes it. */
const SHIPPED_TEXT = `# Snippets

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
const OWN_TEXT = `### Review requirements
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "sonnet";
\`\`\`

### Mine everywhere
\`\`\`
echo <path>
\`\`\`
`;

/** Waits until the extension has posted a message of `type` beyond the first `from`, and returns it. */
async function postedOf(type: string, from: number): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const found = posted.slice(from).find((message) => (message as { type?: string }).type === type);
    if (found !== undefined) {
      return found as Record<string, unknown>;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`no ${type} message was posted`);
}

test("a mission window is posted its page's recipes in the shipped file's order, then its own, each with its first variant's lines and the variants its dropdown offers", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-')));
    git(root, 'init', '-q');
    fs.mkdirSync(path.join(root, GAMMA), { recursive: true });
    fs.writeFileSync(path.join(root, GAMMA, 'requirements.md'), '# Gamma mission\n\n## Goal\n\nA goal.\n');
    fs.writeFileSync(path.join(root, GAMMA, 'open_questions.xml'), '<open-questions/>\n');
    fs.writeFileSync(path.join(root, GAMMA, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Mission-definition: ${GAMMA}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    const page = (await pageAfter({ type: 'refresh' }, GAMMA)) as { path: string; recipes: { state: string; recipes: unknown[] } };
    assert.strictEqual(page.path, GAMMA, "the window is posted its own mission's page");
    const recipes = page.recipes;
    assert.strictEqual(recipes.state, 'read');
    assert.deepStrictEqual(recipes.recipes, [
      {
        kind: 'runnable',
        name: 'Review requirements',
        group: 'shipped',
        lines: [
          'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;',
          'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "opus" --effort high;',
          'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh;',
        ],
        variants: [
          { name: 'Claude Code', own: false },
          { name: 'Antigravity', own: false },
          { name: 'default', own: true },
        ],
        selected: 0,
      },
      {
        kind: 'runnable',
        name: 'Shell steps',
        group: 'shipped',
        lines: ['echo done'],
        variants: [{ name: 'default', own: false }],
        selected: 0,
      },
      {
        kind: 'runnable',
        name: 'Mixed review',
        group: 'shipped',
        lines: ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;'],
        variants: [{ name: 'default', own: false }],
        selected: 0,
      },
      {
        kind: 'runnable',
        name: 'Mine everywhere',
        group: 'own',
        lines: ['echo <path>'],
        variants: [{ name: 'default', own: true }],
        selected: 0,
      },
    ]);
    const count = created.length;
    send({ type: 'runRecipe', mission: GAMMA, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${GAMMA})`], 'a click runs the listed variant');
  } finally {
    process.env.HOME = home;
  }
});

const DELTA = 'tools/mission_delta/';
const EPSILON = 'mission_epsilon/';

/** A fresh git project holding the live missions `missions`, each definition committed. */
function project(...missions: string[]): string {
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

interface PostedEntry {
  name: string;
  lines: string[];
  variants: { name: string; own: boolean }[];
  selected: number;
}

/** Sends `message` and returns the entry of the recipe `recipe` on the page the window of `mission` is next posted. */
async function entryAfter(message: unknown, mission: string, recipe: string): Promise<PostedEntry> {
  const page = (await pageAfter(message, mission)) as { recipes: { recipes: PostedEntry[] } };
  const found = page.recipes.recipes.find((each) => each.name === recipe);
  assert.ok(found !== undefined, `no ${recipe} on ${mission}'s page`);
  return found;
}

/** The variant an entry's dropdown stands on. */
function selectedName(entry: PostedEntry): string {
  return entry.variants[entry.selected].name;
}

test('a selected variant is remembered per recipe on one mission in workspaceState, wins over the default, and is dropped once gone', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(DELTA, EPSILON);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    fs.mkdirSync(path.join(fakeHome, '.gurita'));
    // The settings view's pick of a default: Antigravity, the second shipped variant.
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: [{ recipe: 'Review requirements', name: 'Antigravity', origin: 'shipped' }] }),
    );
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();

    let entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'Antigravity', 'with nothing remembered the dropdown stands on the default');
    assert.deepStrictEqual(entry.variants, [
      { name: 'Claude Code', own: false },
      { name: 'Antigravity', own: false },
      { name: 'default', own: true },
    ]);

    entry = await entryAfter({ type: 'selectVariant', mission: DELTA, recipe: 'Review requirements', variant: 'default' }, DELTA, 'Review requirements');
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [DELTA]: { 'Review requirements': 'default' } });
    assert.strictEqual(selectedName(entry), 'default', 'a remembered selection wins over the default');
    assert.deepStrictEqual(entry.lines, ['claude -p "/gurita:review-mission-requirements --mission <path>" --model "sonnet";']);

    entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'default', 'the selection is remembered through a re-read');
    entry = await entryAfter({ type: 'refresh' }, EPSILON, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'Antigravity', "another mission's page keeps its own selection, here the default");

    const count = created.length;
    send({ type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'Antigravity' });
    send({ type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'No such variant' });
    send({ type: 'selectVariant', mission: DELTA, recipe: 'Review requirements', variant: 'No such variant' });
    sendFrom(DELTA, { type: 'selectVariant', mission: 'other/mission_zeta/', recipe: 'Review requirements', variant: 'Claude Code' });
    sendFrom(EPSILON, { type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'default' });
    sendFrom(EPSILON, { type: 'selectVariant', mission: DELTA, recipe: 'Review requirements', variant: 'Claude Code' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(created.length, count, "a variant the last posted list does not show selected starts nothing, nor a click naming another window's mission");
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [DELTA]: { 'Review requirements': 'default' } }, 'nor is remembered');
    send({ type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'default' });
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${DELTA})`], 'the selected variant runs');

    // A default picked afresh leaves the remembered selection standing.
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: [{ recipe: 'Review requirements', name: 'Claude Code', origin: 'shipped' }] }),
    );
    entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'default');

    // The remembered variant goes from the own file: it is dropped and the button falls back to the current default.
    fs.writeFileSync(path.join(files, 'recipes.md'), '### Mine everywhere\n```\necho <path>\n```\n');
    entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'Claude Code');
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), {}, 'the remembered variant is dropped');

    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** Two missions of the windows test, the second of which stops being live and comes back. */
const ZETA = 'pkg/mission_zeta/';
const ZETA_TWO = 'mission_zeta_two/';

test("each open mission window is posted its own mission's page from the session's one read, the failure state while the read fails, and the notice while its mission is not live, its page again once it is", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(ZETA, ZETA_TWO);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Refreshes and returns the next message of each window, by mission. */
    const refreshed = async (types: Record<string, string>): Promise<Record<string, Record<string, unknown>>> => {
      const from = Object.fromEntries(Object.keys(types).map((mission) => [mission, openWindow(mission).posts.length]));
      send({ type: 'refresh' });
      const answers: Record<string, Record<string, unknown>> = {};
      for (const [mission, type] of Object.entries(types)) {
        answers[mission] = await windowPosted(mission, type, from[mission]);
      }
      return answers;
    };

    const count = panels.length;
    const [zeta, two] = [openWindow(ZETA), openWindow(ZETA_TWO)];
    assert.strictEqual(panels.length, count + 2, 'each mission gets a window of its own');
    assert.deepStrictEqual([zeta.viewType, two.viewType], [pane.MISSION_VIEW_TYPE, pane.MISSION_VIEW_TYPE]);
    assert.match(zeta.html, /page\.js/, "each window loads the mission page's script");
    assert.match(zeta.html, /<script [^>]*text\.js[^>]*><\/script>\n<script [^>]*page\.js/, 'the text renderer loaded directly ahead of it');
    let answers = await refreshed({ [ZETA]: 'page', [ZETA_TWO]: 'page' });
    assert.strictEqual((answers[ZETA].mission as { path: string }).path, ZETA, 'each window is posted its own mission alone');
    assert.strictEqual((answers[ZETA_TWO].mission as { path: string }).path, ZETA_TWO);
    assert.ok(!('missions' in answers[ZETA]), 'and no other mission beside it');
    const reveals = zeta.reveals;
    assert.strictEqual(openWindow(ZETA), zeta, 'a second opening reveals the open window');
    assert.strictEqual(zeta.reveals, reveals + 1);
    assert.strictEqual(panels.length, count + 2, 'and creates none');
    assert.deepStrictEqual(pane.openMissionWindows().filter((mission) => [ZETA, ZETA_TWO].includes(mission)), [ZETA, ZETA_TWO]);

    // A window opened afresh draws from the session's read, reading nothing of its own.
    closeWindow(ZETA_TWO);
    fs.writeFileSync(path.join(root, ZETA_TWO, 'TASKS_TODO.md'), '# TASKS TODO\n\n## Unread task\n\nA brief.\n\n---\n');
    const reopened = openWindow(ZETA_TWO);
    assert.notStrictEqual(reopened, two, 'a closed window is opened afresh');
    assert.deepStrictEqual(
      ((reopened.posts.find((message) => message.type === 'page')?.mission as { tasks: { remaining: { title: string }[] } }).tasks.remaining.map((each) => each.title)),
      [],
      "its ready message is answered from the session's read",
    );

    // While the live read fails, every window is posted the failure state, and no click starts anything.
    workspace.folders = undefined;
    answers = await refreshed({ [ZETA]: 'liveFailure', [ZETA_TWO]: 'liveFailure' });
    assert.deepStrictEqual(answers[ZETA], { type: 'liveFailure', cause: 'No folder is open in this window.' });
    assert.deepStrictEqual(answers[ZETA_TWO], { type: 'liveFailure', cause: 'No folder is open in this window.' });
    let started = created.length;
    send({ type: 'runRecipe', mission: ZETA, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.strictEqual(created.length, started, 'a click against a failed read starts nothing');
    let from = zeta.posts.length;
    send({ type: 'ready', mission: ZETA });
    assert.deepStrictEqual(zeta.posts.slice(from), [{ type: 'liveFailure', cause: 'No folder is open in this window.' }], 'a ready message is answered with the failure state too');
    workspace.folders = [{ uri: { fsPath: root } }];
    answers = await refreshed({ [ZETA]: 'page', [ZETA_TWO]: 'page' });
    assert.strictEqual((answers[ZETA].mission as { path: string }).path, ZETA, 'each window draws its page again on the next read that succeeds');

    // A mission no longer live: its window stays open with the notice, the other window keeps its page.
    fs.rmSync(path.join(root, ZETA_TWO), { recursive: true });
    answers = await refreshed({ [ZETA]: 'page', [ZETA_TWO]: 'notLive' });
    assert.deepStrictEqual(answers[ZETA_TWO], { type: 'notLive', path: ZETA_TWO });
    assert.ok(pane.openMissionWindows().includes(ZETA_TWO), 'the window stays open');
    started = created.length;
    send({ type: 'runRecipe', mission: ZETA_TWO, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.strictEqual(created.length, started, 'a click reaching the notice starts nothing');
    from = reopened.posts.length;
    send({ type: 'ready', mission: ZETA_TWO });
    assert.deepStrictEqual(reopened.posts.slice(from), [{ type: 'notLive', path: ZETA_TWO }]);
    execFileSync('git', ['checkout', '--', ZETA_TWO], { cwd: root, stdio: 'ignore' });
    answers = await refreshed({ [ZETA_TWO]: 'page' });
    assert.strictEqual((answers[ZETA_TWO].mission as { path: string }).path, ZETA_TWO, 'listed again, the window draws its page again');
    send({ type: 'runRecipe', mission: ZETA_TWO, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.deepStrictEqual(created.slice(started).map((terminal) => terminal.name), [`Gurita: Review requirements (${ZETA_TWO})`], 'and its clicks run again');

    // A click a window posts naming another mission starts nothing.
    started = created.length;
    sendFrom(ZETA, { type: 'runRecipe', mission: ZETA_TWO, recipe: 'Mixed review', variant: 'default' });
    assert.strictEqual(created.length, started);
    send({ type: 'runRecipe', mission: ZETA, recipe: 'Mixed review', variant: 'default' });
    assert.deepStrictEqual(created.slice(started).map((terminal) => terminal.name), [`Gurita: Mixed review (${ZETA})`]);

    // A run's start and end post the running missions to every open window.
    from = zeta.posts.length;
    const twoFrom = reopened.posts.length;
    pane.postRunning();
    assert.deepStrictEqual(zeta.posts.slice(from).map((message) => message.type), ['running']);
    assert.deepStrictEqual(reopened.posts.slice(twoFrom).map((message) => message.type), ['running']);
  } finally {
    process.env.HOME = home;
  }
});

/** Three missions of the tab-title test: two in different scopes that come to share a title, and one whose title no other carries. */
const CHI = 'lib/mission_chi/';
const CHI_ROOT = 'mission_chi/';
const PSI = 'app/mission_psi/';

test("a mission window's tab is titled with its mission's title alone, every colliding tab gaining its scope while another live mission shares the title, re-titled on every live re-read, and carries one fixed codicon", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(CHI, CHI_ROOT, PSI);
    /** Gives the mission at `mission` the title `title` in its `requirements.md`. */
    const retitle = (mission: string, title: string): void => {
      fs.writeFileSync(path.join(root, mission, 'requirements.md'), `# ${title}\n\n## Goal\n\nA goal.\n`);
    };
    retitle(CHI, 'Shared title');
    retitle(CHI_ROOT, 'Another title');
    retitle(PSI, 'Lone title');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Titles');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Refreshes and waits until every window among `missions` is posted its answer. */
    const refreshed = async (...missions: string[]): Promise<void> => {
      const from = missions.map((mission) => openWindow(mission).posts.length);
      send({ type: 'refresh' });
      for (const [index, mission] of missions.entries()) {
        await windowPosted(mission, fs.existsSync(path.join(root, mission)) ? 'page' : 'notLive', from[index]);
      }
    };
    const titles = (): string[] => [CHI, CHI_ROOT, PSI].map((mission) => (windowOf.get(mission) as StubPanel).title);

    // A lone title: each tab carries its mission's title alone, and every one the fixed codicon.
    const psi = openWindow(PSI);
    await refreshed(PSI);
    assert.strictEqual(psi.title, 'Lone title');
    const [chi, chiRoot] = [openWindow(CHI), openWindow(CHI_ROOT)];
    assert.deepStrictEqual(titles(), ['Shared title', 'Another title', 'Lone title'], "a window opened afresh is titled from the session's read");
    for (const each of [chi, chiRoot, psi]) {
      assert.ok(each.iconPath instanceof StubThemeIcon, 'every mission tab carries a built-in codicon through a ThemeIcon');
      assert.strictEqual((each.iconPath as StubThemeIcon).id, pane.MISSION_WINDOW_ICON);
    }
    assert.strictEqual(pane.MISSION_WINDOW_ICON, 'rocket');

    // Two live missions sharing one title: both colliding tabs gain their scope, the lone one does not.
    retitle(CHI_ROOT, 'Shared title');
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.deepStrictEqual(titles(), ['Shared title — lib', 'Shared title — .', 'Lone title'], 'a re-read re-titles the colliding tabs');
    assert.strictEqual(pane.TAB_SCOPE_SEPARATOR, ' — ');

    // A re-read that ends the collision: the title alone again.
    retitle(CHI_ROOT, 'Another title');
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.deepStrictEqual(titles(), ['Shared title', 'Another title', 'Lone title'], 'the re-read ending the collision drops the scope');

    // The collision ended by a mission no longer live: the other tab drops its scope.
    retitle(CHI_ROOT, 'Shared title');
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.deepStrictEqual(titles(), ['Shared title — lib', 'Shared title — .', 'Lone title']);
    fs.rmSync(path.join(root, CHI_ROOT), { recursive: true });
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.strictEqual(chi.title, 'Shared title', 'a mission that stops being live ends the collision');

    // A failed read re-titles nothing.
    workspace.folders = undefined;
    const from = chi.posts.length;
    send({ type: 'refresh' });
    await windowPosted(CHI, 'liveFailure', from);
    assert.strictEqual(chi.title, 'Shared title');
    workspace.folders = [{ uri: { fsPath: root } }];
  } finally {
    process.env.HOME = home;
  }
});

/** Two missions of the run-terminal test, the first of which has a run going. */
const UPSILON = 'pkg/mission_upsilon/';
const PHI = 'mission_phi/';

test("a mission's window becoming the active editor while its run is going brings that run's terminal forward without taking the focus, by every route, and its Show terminal control with the focus", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(UPSILON, PHI);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();

    await pageAfter({ type: 'refresh' }, PHI);
    await pageAfter({ type: 'refresh' }, UPSILON);
    const [upsilon, phi] = [openWindow(UPSILON), openWindow(PHI)];
    assert.ok(phi.active && !upsilon.active, 'the window opened or revealed last is the active editor');

    // A window becoming active while no run of its mission is going brings nothing forward.
    const others = created.map((terminal) => terminal.shows.length);
    activate(upsilon);
    activate(phi);
    assert.deepStrictEqual(created.map((terminal) => terminal.shows.length), others, 'no terminal is shown for a mission with no run going');

    // The run starts from the mission's window, its terminal shown as every run's start shows it.
    const count = created.length;
    const before = Math.floor(Date.now() / 1000);
    const from = windowOf.get(UPSILON)?.posts.length ?? 0;
    const fromPhi = windowOf.get(PHI)?.posts.length ?? 0;
    send({ type: 'runRecipe', mission: UPSILON, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${UPSILON})`]);
    const run = created[created.length - 1];
    assert.deepStrictEqual(run.shows, [undefined], "the run's start shows its terminal");

    // Every window is posted the run's note with the running missions, the line its status area names.
    const after = Math.floor(Date.now() / 1000);
    pane.postRunning();
    sendFrom(UPSILON, { type: 'ready' });
    for (const mission of [UPSILON, PHI]) {
      const running = await windowPosted(mission, 'running', mission === UPSILON ? from : fromPhi);
      const notes = (running.runs as { mission: string; recipe: string; variant?: string; started: number }[]).filter((note) => note.mission === UPSILON);
      assert.deepStrictEqual(
        notes.map(({ started, ...rest }) => rest),
        [{ mission: UPSILON, recipe: 'Review requirements', variant: 'Claude Code' }],
        'the note names the action and the variant the click ran',
      );
      assert.ok(notes[0].started >= before && notes[0].started <= after, "the note's start is the moment the run started");
    }
    const page = await windowPosted(UPSILON, 'page', from);
    assert.deepStrictEqual(page.runs, (await windowPosted(UPSILON, 'running', from)).runs, 'the page is posted the same note');

    // A click on its editor tab, or keyboard navigation between editors, makes the window active.
    activate(phi);
    assert.deepStrictEqual(run.shows, [undefined], "another mission's window becoming active shows nothing of this run");
    activate(upsilon);
    assert.deepStrictEqual(run.shows, [undefined, true], 'the window becoming active brings the terminal forward, keeping the focus');
    activate(phi);
    activate(upsilon);
    assert.deepStrictEqual(run.shows, [undefined, true, true], 'and again each time it becomes active');

    // A click on its row reveals the window, which becomes active.
    activate(phi);
    openWindow(UPSILON);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true], 'a row click revealing the window brings the terminal forward');
    openWindow(UPSILON);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true], 'a reveal of the window already active changes nothing');

    // A row click opening the window afresh makes it the active editor at once.
    closeWindow(UPSILON);
    const reopened = openWindow(UPSILON);
    assert.notStrictEqual(reopened, upsilon);
    assert.ok(reopened.active);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true], 'a window opened afresh brings the terminal forward');

    // A stray message does nothing; the status area's Show terminal control brings the terminal
    // forward and gives it the focus, and one naming a mission the window does not show does nothing.
    sendFrom(UPSILON, { type: 'missionTab', mission: UPSILON });
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true]);
    sendFrom(UPSILON, { type: 'showTerminal', mission: UPSILON });
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true, undefined], 'the control shows the terminal, the focus going to it');
    sendFrom(UPSILON, { type: 'showTerminal', mission: PHI });
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true, undefined], 'a click naming another mission does nothing');

    // A click for the mission whose run is going is refused with the notification and the terminal shown.
    await windowPosted(UPSILON, 'page', 0);
    notifications.length = 0;
    send({ type: 'runRecipe', mission: UPSILON, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.strictEqual(created.length, count + 1, 'the refused click starts nothing');
    assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true, undefined, undefined], 'the refusal shows the terminal as before');
  } finally {
    process.env.HOME = home;
  }
});

/**
 * A stand-in for the packaged check script: it prints the JSON held in `print`, and appends each
 * run's arguments and working directory to `log` as one JSON line.
 */
function stubCheckScript(dir: string): { script: string; print: string; log: string } {
  const script = path.join(dir, 'harness_check.py');
  const print = path.join(dir, 'print.json');
  const log = path.join(dir, 'runs.log');
  fs.writeFileSync(
    script,
    [
      'import json, os, sys',
      `with open(${JSON.stringify(log)}, "a") as handle:`,
      '    handle.write(json.dumps({"argv": sys.argv[1:], "cwd": os.getcwd()}) + "\\n")',
      `with open(${JSON.stringify(print)}) as handle:`,
      '    sys.stdout.write(handle.read())',
      '',
    ].join('\n'),
  );
  return { script, print, log };
}

/** The runs the stub check script logged, each its arguments and working directory. */
function checkRuns(log: string): { argv: string[]; cwd: string }[] {
  if (!fs.existsSync(log)) {
    return [];
  }
  return fs
    .readFileSync(log, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as { argv: string[]; cwd: string });
}

/** Waits until the extension has posted a harness check of `state` beyond the first `from`, and returns it. */
async function checkPosted(state: string, from: number): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const found = posted
      .slice(from)
      .find((message) => (message as { type?: string }).type === 'harnessCheck' && (message as { check: { state: string } }).check.state === state);
    if (found !== undefined) {
      return (found as { check: Record<string, unknown> }).check;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`no ${state} harness check was posted`);
}

const CHECK_PRINT = {
  claude: { found: true, installed: true, version: '2.0.0' },
  antigravity: { found: true, installed: true, version: '1.9.0' },
  codex: { found: false, installed: false, version: null },
};

/** A mission no earlier test holds a run for. */
const ETA = 'pkg/mission_eta/';

test("the Settings window's first opening runs the check once for the session, every later opening, a close and a reopening, and every re-read posting the result kept without running it", async () => {
  const root = project(ETA);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-check-'));
  const stubbed = stubCheckScript(dir);
  fs.writeFileSync(stubbed.print, JSON.stringify(CHECK_PRINT) + '\n');
  fs.writeFileSync(path.join(dir, 'plugin_version.txt'), '2.0.0\n');
  const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
  fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
  fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
  packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
  packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
  packaged.set('harness_check.py', stubbed.script);
  packaged.set('bundled/plugin_version.txt', path.join(dir, 'plugin_version.txt'));
  workspace.folders = [{ uri: { fsPath: root } }];
  workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
  workspaceState.clear();

  const before = (await entryAfter({ type: 'refresh' }, ETA, 'Review requirements')) as unknown;
  assert.deepStrictEqual(checkRuns(stubbed.log), [], "no answer to a mission window's page runs the check");

  let from = posted.length;
  showSettings();
  await checkPosted('running', from);
  const checked = await checkPosted('checked', from);
  assert.deepStrictEqual(checkRuns(stubbed.log), [{ argv: ['--project', root], cwd: root }], 'run once, from the project root');
  const desktop = (checked.harnesses as Record<string, unknown>[])[3];
  assert.deepStrictEqual(checked, {
    state: 'checked',
    harnesses: [
      { key: 'claude', name: 'Claude Code', cli: 'claude', packaged: '2.0.0', installed: '2.0.0' },
      { key: 'antigravity', name: 'Antigravity', cli: 'agy', packaged: '2.0.0', installed: '1.9.0', failed: 'version' },
      { key: 'codex', name: 'Codex', cli: 'codex', packaged: '2.0.0', failed: 'cli' },
      desktop,
    ],
  });
  assert.deepStrictEqual(
    [desktop.key, desktop.name, (desktop.application as { bundle: string }).bundle],
    ['claude-desktop', 'Claude Desktop', '/Applications/Claude.app'],
    "Claude Desktop's presence, read from its bundle on this machine, follows the script's three",
  );

  from = posted.length;
  showSettings();
  assert.deepStrictEqual(await checkPosted('checked', from), checked, 'the window shown again posts the result kept');

  // The window is closed and opened again: a fresh window, the result kept in the session posted to it.
  const first = panelOf(settingsWindow.SETTINGS_VIEW_TYPE);
  close(settingsWindow.SETTINGS_VIEW_TYPE);
  from = posted.length;
  showSettings();
  assert.notStrictEqual(panelOf(settingsWindow.SETTINGS_VIEW_TYPE), first, 'the reopening creates a window afresh');
  assert.deepStrictEqual(await checkPosted('checked', from), checked, 'the reopened window is posted the result kept');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.strictEqual(checkRuns(stubbed.log).length, 1, 'a close and a reopening run no check');
  assert.ok(
    !posted.slice(from).some((message) => (message as { type?: string; check?: { state: string } }).type === 'harnessCheck' && (message as { check: { state: string } }).check.state === 'running'),
    'the reopened window never shows the check running',
  );

  const after = (await entryAfter({ type: 'refresh' }, ETA, 'Review requirements')) as unknown;
  await entryAfter({ type: 'ready', mission: ETA }, ETA, 'Review requirements');
  assert.strictEqual(checkRuns(stubbed.log).length, 1, 'no later opening, re-read, or Refresh runs the check');
  assert.deepStrictEqual(after, before, "a failed check leaves the mission page's recipes as posted");
  const count = created.length;
  send({ type: 'runRecipe', mission: ETA, recipe: 'Review requirements', variant: 'Claude Code' });
  assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${ETA})`], 'a click runs the lines as written');

  fs.writeFileSync(stubbed.print, JSON.stringify({ ...CHECK_PRINT, antigravity: { found: true, installed: false, version: null } }) + '\n');
  from = posted.length;
  send({ type: 'checkHarnesses' });
  const again = (await checkPosted('checked', from)) as { harnesses: { key: string; failed?: string }[] };
  assert.strictEqual(checkRuns(stubbed.log).length, 2, 'check again runs it afresh');
  assert.deepStrictEqual(
    again.harnesses.slice(0, 3).map((each) => [each.key, each.failed]),
    [
      ['claude', undefined],
      ['antigravity', 'plugin'],
      ['codex', 'cli'],
    ],
  );
  assert.deepStrictEqual(again.harnesses[3], desktop, "Claude Desktop's presence is read again with the check");
  from = posted.length;
  showSettings();
  assert.deepStrictEqual(await checkPosted('checked', from), again, 'the fresh result is the one kept');

  fs.writeFileSync(stubbed.print, 'not json\n');
  from = posted.length;
  send({ type: 'checkHarnesses' });
  const failed = await checkPosted('failed', from);
  assert.match(String(failed.cause), /the harness check printed no JSON/);

  // Neither a mission window created afresh nor a Settings window created afresh runs the check again: only check again does.
  fs.writeFileSync(stubbed.print, JSON.stringify(CHECK_PRINT) + '\n');
  closeWindow(ETA);
  await entryAfter({ type: 'ready', mission: ETA }, ETA, 'Review requirements');
  close(settingsWindow.SETTINGS_VIEW_TYPE);
  from = posted.length;
  showSettings();
  assert.deepStrictEqual(await checkPosted('failed', from), failed, 'the last result kept is posted, failed as it was');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.strictEqual(checkRuns(stubbed.log).length, 3, 'no reopening of either window runs the check');
  from = posted.length;
  send({ type: 'checkHarnesses' });
  assert.deepStrictEqual(await checkPosted('checked', from), checked);
  assert.strictEqual(checkRuns(stubbed.log).length, 4);
});

/** The shipped file of the harness test: a recipe on both harnesses, one on Antigravity alone, one of shell steps, and a button recipe. */
const HARNESS_SHIPPED_TEXT = `${SHIPPED_TEXT}
### discuss-mission-goal
\`\`\`
agy "/gurita:discuss-mission-goal <goal>" --model "gemini-4-argon";
\`\`\`
`;

/** A mission no earlier test holds a run for. */
const THETA = 'mission_theta/';

test("disabling a harness is stored in the variant store's harness part and leaves its variants out of the posted list alone", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(THETA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const page = async (message: unknown) => ((await pageAfter(message, THETA)) as { recipes: { recipes: PostedEntry[] } }).recipes.recipes;
    const shown = (entries: PostedEntry[]) => entries.map((entry) => [entry.name, entry.variants.map((each) => each.name), selectedName(entry)]);

    let from = posted.length;
    const initial = await page({ type: 'refresh' });
    assert.deepStrictEqual(shown(initial), [
      ['Review requirements', ['Claude Code', 'Antigravity'], 'Claude Code'],
      ['Shell steps', ['default'], 'default'],
      ['Mixed review', ['default'], 'default'],
    ]);
    await page({ type: 'selectVariant', mission: THETA, recipe: 'Review requirements', variant: 'Antigravity' });

    from = posted.length;
    showSettings();
    assert.deepStrictEqual(await postedOf('harnessSettings', from), {
      type: 'harnessSettings',
      settings: { state: 'read', enabled: { claude: true, antigravity: true, codex: true, 'claude-desktop': true } },
    }, 'every harness starts enabled, whatever its check reports');
    assert.ok(!fs.existsSync(store), 'nothing is written until a harness is disabled');

    from = posted.length;
    let windowFrom = openWindow(THETA).posts.length;
    send({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false });
    assert.deepStrictEqual(await postedOf('harnessSettings', from), {
      type: 'harnessSettings',
      settings: { state: 'read', enabled: { claude: true, antigravity: false, codex: true, 'claude-desktop': true } },
    });
    const live = (await windowPosted(THETA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
    const narrowed = live.recipes.recipes;
    assert.deepStrictEqual(
      pane.startingOffers(context).discussGoal,
      { state: 'disabled', recipe: 'discuss-mission-goal', cause: 'Every variant of discuss-mission-goal this button can run has a line on a disabled harness.' },
      'the mission-starting control whose only variant runs on Antigravity offers no variant',
    );
    assert.deepStrictEqual(shown(narrowed), [
      ['Review requirements', ['Claude Code'], 'Claude Code'],
      ['Shell steps', ['default'], 'default'],
    ], 'the Antigravity variant leaves the dropdown, the recipe left with none its button, the remembered one giving way to the first listed');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(store, 'utf8')).harnesses, { antigravity: { enabled: false } });
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [THETA]: { 'Review requirements': 'Antigravity' } }, 'the remembered selection is kept');

    let count = created.length;
    send({ type: 'runRecipe', mission: THETA, recipe: 'Review requirements', variant: 'Antigravity' });
    send({ type: 'runRecipe', mission: THETA, recipe: 'Mixed review', variant: 'default' });
    await page({ type: 'refresh' });
    assert.strictEqual(created.length, count, 'a click on a left-out variant or recipe is refused');
    assert.deepStrictEqual(shown(await page({ type: 'refresh' })), shown(narrowed), 'a re-read keeps the harness disabled');

    // The mission-starting row left with no variant starts nothing.
    const boxes = inputBoxes.length;
    await pane.runStartingRow(context, 'discussGoal');
    assert.strictEqual(created.length, count, 'a click on a mission-starting row left with no variant starts nothing');
    assert.strictEqual(inputBoxes.length, boxes, 'nor asks for its values');

    windowFrom = openWindow(THETA).posts.length;
    send({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true });
    const again = (await windowPosted(THETA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
    assert.deepStrictEqual(
      shown(again.recipes.recipes)[0],
      ['Review requirements', ['Claude Code', 'Antigravity'], 'Antigravity'],
      'enabled again, the remembered selection comes back',
    );
    assert.strictEqual(pane.startingOffers(context).discussGoal.state, 'offered', 'enabled again, the mission-starting control offers its variant');
    count = created.length;
    typedValues.push('A goal');
    void pane.runStartingRow(context, 'discussGoal');
    for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), ['Gurita: discuss-mission-goal']);
    assert.match(created[created.length - 1].args.join(' '), /^\S+ chain --close-when-finished -- agy /);
    closeStartingRuns();

    from = posted.length;
    send({ type: 'setHarnessEnabled', harness: 'agy', enabled: false });
    send({ type: 'setHarnessEnabled', harness: 'codex', enabled: 'no' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(posted.slice(from), [], 'a key naming no harness or a state not true or false writes nothing');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(store, 'utf8')).harnesses, { antigravity: { enabled: true } });
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** Waits until the extension has posted the harness lists beyond the first `from`, and returns them as read. */
async function postedLists(from: number): Promise<Record<string, { models: string[]; efforts: string[] }>> {
  const message = (await postedOf('harnessLists', from)) as { lists: { state: string; lists?: Record<string, { models: string[]; efforts: string[] }> } };
  assert.strictEqual(message.lists.state, 'read', JSON.stringify(message.lists));
  return message.lists.lists as Record<string, { models: string[]; efforts: string[] }>;
}

test("the settings view's model and effort lists merge the shipped lists with the recipe lines' values, and an added or removed entry is stored as an overlay in the harness part", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), `${OWN_TEXT}
### Codex finish
\`\`\`
codex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5 -c model_reasoning_effort=high;
\`\`\`
`);
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store));
    fs.writeFileSync(
      store,
      JSON.stringify({
        variants: [{ recipe: 'Review requirements', name: 'Neon', lines: ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-neon" --effort xhigh;'] }],
        harnesses: { antigravity: { enabled: false } },
      }),
    );

    let from = posted.length;
    const opened = from;
    showSettings();
    assert.deepStrictEqual(await postedLists(from), {
      claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
      antigravity: { models: ['claude-opus-5-5', 'gemini-4-argon', 'gemini-4-neon'], efforts: ['high', 'medium', 'xhigh'] },
      codex: { models: ['gpt-6-luna', 'gpt-5.5'], efforts: ['high'] },
    }, "the shipped lists first, then the shipped, own, and stored lines' values, Codex's effort read from its override");

    inputBoxes.length = 0;
    typedValues.length = 0;
    typedValues.push(' haiku ');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'claude', kind: 'model' });
    assert.deepStrictEqual((await postedLists(from)).claude.models, ['fable', 'opus', 'sonnet', 'haiku']);
    assert.strictEqual(inputBoxes.length, 1, 'one input box asks for the entry');
    const validate = inputBoxes[0].validateInput;
    assert.ok(validate !== undefined);
    assert.ok(validate('') !== undefined && validate('  ') !== undefined, 'an empty entry is refused');
    assert.ok(validate('opus') !== undefined && validate(' fable') !== undefined, 'an entry the list already offers is refused');
    assert.strictEqual(validate('claude-sonnet-5'), undefined);

    from = posted.length;
    send({ type: 'removeHarnessValue', harness: 'antigravity', kind: 'model', value: 'claude-opus-5-5' });
    assert.deepStrictEqual((await postedLists(from)).antigravity.models, ['gemini-4-argon', 'gemini-4-neon']);
    typedValues.push('low');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'antigravity', kind: 'effort' });
    assert.deepStrictEqual((await postedLists(from)).antigravity.efforts, ['high', 'medium', 'xhigh', 'low']);
    from = posted.length;
    send({ type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'haiku' });
    assert.deepStrictEqual((await postedLists(from)).claude.models, ['fable', 'opus', 'sonnet']);
    typedValues.push('gpt-5.5-codex');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'model' });
    assert.deepStrictEqual(await postedLists(from).then((lists) => lists.codex), { models: ['gpt-6-luna', 'gpt-5.5', 'gpt-5.5-codex'], efforts: ['high'] });
    typedValues.push('low');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'effort' });
    assert.deepStrictEqual(await postedLists(from).then((lists) => lists.codex), { models: ['gpt-6-luna', 'gpt-5.5', 'gpt-5.5-codex'], efforts: ['high', 'low'] });
    from = posted.length;
    send({ type: 'removeHarnessValue', harness: 'codex', kind: 'effort', value: 'high' });
    assert.deepStrictEqual(await postedLists(from).then((lists) => lists.codex.efforts), ['low'], 'an effort a Codex line carries is taken out of the offer');

    const written = JSON.parse(fs.readFileSync(store, 'utf8'));
    assert.deepStrictEqual(written.harnesses, {
      antigravity: { enabled: false, removedModels: ['claude-opus-5-5'], addedEfforts: ['low'] },
      claude: {},
      codex: { addedModels: ['gpt-5.5-codex'], addedEfforts: ['low'], removedEfforts: ['high'] },
    }, 'the overlay is kept in the harness part beside the enabled state');
    assert.strictEqual(written.variants.length, 1, 'the stored variant is kept');
    assert.ok(!fs.readFileSync(path.join(files, 'recipes.md'), 'utf8').includes('gpt-5.5-codex'), 'the own recipe file is not written');

    const before = fs.readFileSync(store, 'utf8');
    const boxes = inputBoxes.length;
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'agy', kind: 'model' });
    send({ type: 'addHarnessValue', harness: 'claude', kind: 'models' });
    send({ type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'not-offered' });
    send({ type: 'removeHarnessValue', harness: 'codex', kind: 'effort', value: 'high' });
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'effort' });
    send({ type: 'addHarnessValue', harness: 'claude', kind: 'effort' });
    send({ type: 'addHarnessValue', harness: 'claude-desktop', kind: 'model' });
    send({ type: 'removeHarnessValue', harness: 'claude-desktop', kind: 'effort', value: 'high' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(inputBoxes.length, boxes + 2, "only a known CLI's model or effort list is asked for, Codex's effort list included and Claude Desktop, which has none, not");
    assert.deepStrictEqual(posted.slice(from), [], 'no harness or list named, no entry offered, or a dismissed box writes and posts nothing');
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);

    // A Codex line's effort dropdown offers Codex's effort list, and a pick rewrites the override's level.
    const listedCodex = (await postedVariants(opened)).find((each) => each.name === 'Codex finish');
    assert.ok(listedCodex !== undefined);
    assert.deepStrictEqual((listedCodex.variants as EditedVariant[]).map((each) => each.editors), [[{ harness: 'codex', model: 'gpt-5.5', effort: 'high', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE }]]);
    send({ type: 'replaceLineValue', recipe: 'Codex finish', variant: { name: listedCodex.variants[0].name, origin: 'own' }, line: 0, kind: 'effort', value: 'max' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before, 'an effort the Codex list does not offer writes nothing');
    from = posted.length;
    send({ type: 'replaceLineValue', recipe: 'Codex finish', variant: { name: listedCodex.variants[0].name, origin: 'own' }, line: 0, kind: 'effort', value: 'low' });
    const changedCodex = (await postedVariants(from)).find((each) => each.name === 'Codex finish');
    assert.ok(changedCodex !== undefined);
    const custom = changedCodex.variants[changedCodex.variants.length - 1] as EditedVariant;
    assert.deepStrictEqual(custom.lines, ['codex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5 -c model_reasoning_effort=low;']);
    assert.deepStrictEqual(custom.editors, [{ harness: 'codex', model: 'gpt-5.5', effort: 'low', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE }]);
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const IOTA = 'pkg/mission_iota/';

/** The own file of the variant-edit test: a variant joining a shipped chain, one joining a button recipe, and a recipe of its own. */
const VARIANT_OWN_TEXT = `${OWN_TEXT}
### discuss-mission-goal
\`\`\`
claude "/gurita:discuss-mission-goal <goal>" --model "opus"; # interactive
\`\`\`
`;

interface ListedVariant {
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
async function postedVariants(from: number): Promise<ListedRecipe[]> {
  const message = (await postedOf('variants', from)) as { variants: { state: string; recipes?: ListedRecipe[] } };
  assert.strictEqual(message.variants.state, 'read', JSON.stringify(message.variants));
  return message.variants.recipes as ListedRecipe[];
}

/** Each listed recipe by its name, fixed mark, variants (name, origin, default), and hidden variants. */
function variantRows(recipes: ListedRecipe[]): [string, boolean, string[], string[]][] {
  return recipes.map((recipe): [string, boolean, string[], string[]] => [
    recipe.name,
    recipe.fixed,
    recipe.variants.map((each) => `${each.name} (${each.origin}${each.copies ? ` of ${each.copies.name}` : ''})${each.isDefault ? ' *' : ''}`),
    recipe.hidden.map((each) => `${each.name} (${each.origin})`),
  ]);
}

test('the settings view lists every recipe with its variants and carries out each variant edit through the store, the pages and buttons following', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(IOTA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), VARIANT_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    inputBoxes.length = 0;
    typedValues.length = 0;
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const stored = () => JSON.parse(fs.readFileSync(store, 'utf8'));
    /** Sends `message` and returns the variant list and the Review requirements dropdown on IOTA's page posted after it. */
    const edit = async (message: unknown) => {
      const from = posted.length;
      const windowFrom = openWindow(IOTA).posts.length;
      send(message);
      const recipes = await postedVariants(from);
      const live = (await windowPosted(IOTA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
      const firstRun = live.recipes.recipes.find((each) => each.name === 'Review requirements');
      assert.ok(firstRun !== undefined);
      return { recipes, dropdown: firstRun.variants.map((each) => each.name), selected: selectedName(firstRun) };
    };
    /** Runs the New mission row, on the discuss-mission-goal variant it draws, with a typed goal and returns the runner's arguments. */
    const discussGoal = async () => {
      const count = created.length;
      typedValues.push('A goal');
      pane.startingOffers(context);
      void pane.runStartingRow(context, 'discussGoal');
      for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.strictEqual(created.length, count + 1);
      return created[created.length - 1].args.join(' ');
    };

    await entryAfter({ type: 'refresh' }, IOTA, 'Review requirements');
    let from = posted.length;
    showSettings();
    let recipes = await postedVariants(from);
    assert.deepStrictEqual(variantRows(recipes), [
      ['Review requirements', false, ['Claude Code (shipped) *', 'Antigravity (shipped)', 'default (own)'], []],
      ['Shell steps', false, ['default (shipped) *'], []],
      ['Mixed review', false, ['default (shipped) *'], []],
      ['discuss-mission-goal', true, ['default (shipped) *', 'default (own)'], []],
      ['Mine everywhere', false, ['default (own) *'], []],
    ], 'the chains, the fixed-name button recipe, and the own items');
    assert.ok(!fs.existsSync(store), 'opening the view writes nothing');

    // Duplicate: the name is asked for in one input box, which refuses an empty name and one the recipe uses.
    typedValues.push(' Fast ');
    let shown = await edit({ type: 'duplicateVariant', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    assert.strictEqual(inputBoxes.length, 1, 'one input box asks for the name');
    let box = inputBoxes[0];
    assert.strictEqual(box.value, undefined, "a duplicate's box opens empty");
    assert.ok(box.validateInput !== undefined);
    assert.ok(box.validateInput('') !== undefined && box.validateInput('  ') !== undefined, 'an empty name is refused');
    assert.ok(box.validateInput('Antigravity') !== undefined && box.validateInput(' default') !== undefined, 'a name the recipe uses is refused');
    assert.strictEqual(box.validateInput(' default'), 'The action recipe already has a variant named default.', 'the refusal names the action recipe');
    assert.strictEqual(box.validateInput('Fast'), undefined);
    assert.deepStrictEqual(stored().variants, [
      { recipe: 'Review requirements', name: 'Fast', lines: recipes[0].variants[0].lines, from: { name: 'Claude Code', origin: 'shipped' } },
    ], 'a duplicate remembers the variant it was made from');
    assert.deepStrictEqual(variantRows(shown.recipes)[0], ['Review requirements', false, ['Claude Code (shipped) *', 'Antigravity (shipped)', 'default (own)', 'Fast (stored)'], []]);
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Antigravity', 'default', 'Fast'], "the duplicate reaches the mission page's dropdown");

    // Rename: the box opens on the current name; a shipped variant gets a stored copy in its place.
    typedValues.push('Gemini');
    shown = await edit({ type: 'renameVariant', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' } });
    box = inputBoxes[1];
    assert.strictEqual(box.value, 'Antigravity', 'a rename opens with the current name filled in');
    assert.ok(box.validateInput !== undefined);
    assert.ok(box.validateInput('') !== undefined, 'an empty name is refused');
    assert.ok(box.validateInput('Claude Code') !== undefined && box.validateInput('Fast') !== undefined, 'a name the recipe uses is refused');
    assert.strictEqual(box.validateInput('Antigravity'), undefined, 'the current name is no other variant');
    assert.deepStrictEqual(variantRows(shown.recipes)[0][2], ['Claude Code (shipped) *', 'Gemini (stored of Antigravity)', 'default (own)', 'Fast (stored)']);
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default', 'Fast'], 'the renamed variant keeps its place');

    // Default: a pick on the stored copy; with nothing remembered the page's dropdown stands on it.
    shown = await edit({ type: 'pickDefault', recipe: 'Review requirements', variant: { name: 'Gemini', origin: 'stored', copies: { name: 'Antigravity', origin: 'shipped' } } });
    assert.deepStrictEqual(stored().defaults, [{ recipe: 'Review requirements', name: 'Antigravity', origin: 'shipped' }]);
    assert.deepStrictEqual(variantRows(shown.recipes)[0][2], ['Claude Code (shipped)', 'Gemini (stored of Antigravity) *', 'default (own)', 'Fast (stored)']);
    assert.strictEqual(shown.selected, 'Gemini');

    // Reset of a stored variant: each is listed with the variant it was made from; a reset keeps its name and entry.
    assert.deepStrictEqual(shown.recipes[0].variants.map((each) => [each.name, each.from]), [
      ['Claude Code', undefined],
      ['Gemini', { name: 'Antigravity', origin: 'shipped' }],
      ['default', undefined],
      ['Fast', { name: 'Claude Code', origin: 'shipped' }],
    ]);
    shown = await edit({ type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'Gemini', origin: 'stored', copies: { name: 'Antigravity', origin: 'shipped' } } });
    assert.deepStrictEqual(variantRows(shown.recipes)[0][2], ['Claude Code (shipped)', 'Gemini (stored of Antigravity) *', 'default (own)', 'Fast (stored)'], 'the reset copy keeps its name, its place, and the pick');
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default', 'Fast']);

    // Delete: a shipped variant gets a hiding record, listed with its reset; the page's dropdown loses it.
    shown = await edit({ type: 'deleteVariant', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    assert.deepStrictEqual(variantRows(shown.recipes)[0], ['Review requirements', false, ['Gemini (stored of Antigravity) *', 'default (own)', 'Fast (stored)'], ['Claude Code (shipped)']]);
    assert.deepStrictEqual(shown.dropdown, ['Gemini', 'default', 'Fast']);
    shown = await edit({ type: 'resetVariant', recipe: 'Review requirements', original: { name: 'Claude Code', origin: 'shipped' } });
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default', 'Fast'], 'reset, the deleted variant shows again');
    shown = await edit({ type: 'deleteVariant', recipe: 'Review requirements', variant: { name: 'Fast', origin: 'stored' } });
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default'], 'a deleted duplicate leaves the store');

    // The fixed-name button runs the default picked in the settings view, its pages posted again with every edit.
    assert.match(await discussGoal(), / chain --close-when-finished -- agy /, 'the shipped variant runs first');
    recipes = (await edit({ type: 'pickDefault', recipe: 'discuss-mission-goal', variant: { name: 'default', origin: 'own' } })).recipes;
    assert.deepStrictEqual(variantRows(recipes)[3][2], ['default (shipped)', 'default (own) *']);
    assert.match(await discussGoal(), / chain --close-when-finished -- claude /, 'the picked own variant runs');
    recipes = (await edit({ type: 'deleteVariant', recipe: 'discuss-mission-goal', variant: { name: 'default', origin: 'own' } })).recipes;
    assert.deepStrictEqual(variantRows(recipes)[3], ['discuss-mission-goal', true, ['default (shipped) *'], ['default (own)']]);
    assert.deepStrictEqual(stored().defaults, [{ recipe: 'Review requirements', name: 'Antigravity', origin: 'shipped' }], 'deleting the picked default drops its pick');
    assert.match(await discussGoal(), / chain --close-when-finished -- agy /, 'the button falls back to the first listed variant');
    closeStartingRuns();

    // A dismissed box, a message naming no listed variant, or no variant in form writes and posts nothing.
    const before = fs.readFileSync(store, 'utf8');
    const boxes = inputBoxes.length;
    from = posted.length;
    send({ type: 'renameVariant', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    send({ type: 'duplicateVariant', recipe: 'Review requirements', variant: { name: 'No such variant', origin: 'shipped' } });
    send({ type: 'deleteVariant', recipe: 'No such recipe', variant: { name: 'Claude Code', origin: 'shipped' } });
    send({ type: 'pickDefault', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'elsewhere' } });
    send({ type: 'resetVariant', recipe: 'Review requirements', original: { name: 'Antigravity', origin: 'shipped' } });
    send({ type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    send({ type: 'deleteVariant', recipe: 'Review requirements' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(inputBoxes.length, boxes + 1, 'only the rename of a listed variant asks for a name');
    assert.deepStrictEqual(posted.slice(from), []);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);

    assert.strictEqual(fs.readFileSync(path.join(files, 'recipes.md'), 'utf8'), VARIANT_OWN_TEXT, 'the own recipe file is never written');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const KAPPA = 'pkg/mission_kappa/';

/** The row a line running a `gurita:` skill is posted with. */
type PostedRow = { skill: string; interactive: boolean; harness: string } | null;

interface EditedVariant extends ListedVariant {
  editors: ({ harness: string; model: string; effort?: string; harnesses?: string[] } | null)[];
  rows: PostedRow[];
}

test("a pick in a line's dropdown on a shipped variant leaves it unchanged beside a custom N holding the changed line, a second pick keeping the name and a reset restoring the lines", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(KAPPA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    inputBoxes.length = 0;
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const stored = () => JSON.parse(fs.readFileSync(store, 'utf8'));
    /** Sends `message` and returns the variants of `recipe` listed and its entry on KAPPA's page posted after it. */
    const pick = async (message: unknown, recipe = 'Review requirements') => {
      const from = posted.length;
      const windowFrom = openWindow(KAPPA).posts.length;
      send(message);
      const recipes = await postedVariants(from);
      const live = (await windowPosted(KAPPA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
      const entry = live.recipes.recipes.find((each) => each.name === recipe);
      const listed = recipes.find((each) => each.name === recipe);
      assert.ok(entry !== undefined && listed !== undefined);
      return { variants: listed.variants as EditedVariant[], entry };
    };

    await entryAfter({ type: 'refresh' }, KAPPA, 'Review requirements');
    const from = posted.length;
    showSettings();
    const listed = (await postedVariants(from))[0].variants as EditedVariant[];
    const shippedLines = listed[0].lines;
    assert.deepStrictEqual(listed.map((each) => [each.name, each.origin, each.editors]), [
      ['Claude Code', 'shipped', [
        { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: ALL_HARNESSES, ...EARLIER_LINE },
        { harness: 'claude', model: 'opus', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE },
        { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE },
      ]],
      ['Antigravity', 'shipped', [{ harness: 'antigravity', model: 'gemini-4-argon', effort: 'medium', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE }]],
      ['default', 'own', [null]],
    ], 'each line with both flags gets its editor, the own line carrying --model alone none');
    assert.deepStrictEqual(listed.map((each) => [each.name, each.rows]), [
      ['Claude Code', [
        { skill: 'review-mission-requirements', interactive: false, harness: 'claude' },
        { skill: 'provide-alternatives-to-all-open-questions', interactive: false, harness: 'claude' },
        { skill: 'recommend-all-open-questions', interactive: false, harness: 'claude' },
      ]],
      ['Antigravity', [{ skill: 'review-mission-requirements', interactive: false, harness: 'antigravity' }]],
      ['default', [{ skill: 'review-mission-requirements', interactive: false, harness: 'claude' }]],
    ], 'each line running a gurita: skill is posted with its row, the own line without an editor included');

    // A model pick on a shipped variant's line: the variant stays as it is, a custom 1 holding the changed line added after the others.
    let shown = await pick({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 1, kind: 'model', value: 'fable' });
    const changed = shippedLines[1].replace('--model "opus"', '--model "fable"');
    assert.deepStrictEqual(stored().variants, [
      { recipe: 'Review requirements', name: 'custom 1', lines: [shippedLines[0], changed, shippedLines[2]], from: { name: 'Claude Code', origin: 'shipped' } },
    ]);
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.isDefault]), [
      ['Claude Code', 'shipped', true],
      ['Antigravity', 'shipped', false],
      ['default', 'own', false],
      ['custom 1', 'stored', false],
    ], 'the shipped variant stays listed and the default, custom 1 beside it');
    assert.deepStrictEqual(shown.variants[0].lines, shippedLines, 'the shipped variant is unchanged');
    assert.deepStrictEqual(shown.variants[3].lines, [shippedLines[0], changed, shippedLines[2]]);
    assert.deepStrictEqual(shown.variants[3].editors[1], { harness: 'claude', model: 'fable', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE });
    assert.deepStrictEqual(shown.variants[3].from, { name: 'Claude Code', origin: 'shipped' });
    assert.deepStrictEqual(shown.entry.variants.map((each) => each.name), ['Claude Code', 'Antigravity', 'default', 'custom 1'], "the mission page's dropdown lists custom 1 last");
    assert.strictEqual(selectedName(shown.entry), 'Claude Code', 'custom 1 is not selected');
    assert.deepStrictEqual(shown.entry.lines, shippedLines, "the page's button still runs the shipped lines");

    // An effort pick, from the harness's whole effort list, on custom 1 changes it in the store, its name kept.
    shown = await pick({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'custom 1', origin: 'stored' }, line: 1, kind: 'effort', value: 'xhigh' });
    assert.strictEqual(stored().variants.length, 1, 'custom 1 is changed in place');
    assert.strictEqual(stored().variants[0].name, 'custom 1', 'a second edit of custom 1 keeps its name');
    assert.strictEqual(stored().variants[0].lines[1], changed.replace('--effort high', '--effort xhigh'));

    // An Antigravity line takes its own harness's effort list, and its custom takes the next number.
    shown = await pick({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' }, line: 0, kind: 'effort', value: 'high' });
    assert.match(shown.variants[4].lines[0], /--model "gemini-4-argon" --effort high;$/);
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin]), [
      ['Claude Code', 'shipped'],
      ['Antigravity', 'shipped'],
      ['default', 'own'],
      ['custom 1', 'stored'],
      ['custom 2', 'stored'],
    ]);

    // A recipe of one block: its default stays unchanged beside its custom 1, a second edit keeps the name, and a reset restores the lines.
    const mixed = ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;'];
    shown = await pick({ type: 'replaceLineValue', recipe: 'Mixed review', variant: { name: 'default', origin: 'shipped' }, line: 0, kind: 'effort', value: 'high' }, 'Mixed review');
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.isDefault]), [['default', 'shipped', true], ['custom 1', 'stored', false]]);
    assert.deepStrictEqual(shown.variants[0].lines, mixed, 'the default is unchanged');
    shown = await pick({ type: 'replaceLineValue', recipe: 'Mixed review', variant: { name: 'custom 1', origin: 'stored' }, line: 0, kind: 'model', value: 'claude-opus-5-5' }, 'Mixed review');
    assert.deepStrictEqual(shown.variants.map((each) => each.name), ['default', 'custom 1'], 'a second edit of custom 1 keeps its name');
    assert.deepStrictEqual(shown.variants[1].lines, ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "claude-opus-5-5" --effort high;']);
    assert.strictEqual(selectedName(shown.entry), 'default');
    shown = await pick({ type: 'resetVariantLines', recipe: 'Mixed review', variant: { name: 'custom 1', origin: 'stored' } }, 'Mixed review');
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.lines]), [['default', 'shipped', mixed], ['custom 1', 'stored', mixed]], 'the reset restores the lines under the same name');
    assert.deepStrictEqual(stored().variants.filter((each: { recipe: string }) => each.recipe === 'Mixed review').map((each: { name: string }) => each.name), ['custom 1'], 'its entry stays in the store');
    assert.deepStrictEqual(shown.entry.variants.map((each) => each.name), ['default', 'custom 1']);

    // A value the list does not offer, the value the line carries, a line without a control, a reset of a variant not stored, or a message not in form writes and posts nothing.
    const before = fs.readFileSync(store, 'utf8');
    const quiet = posted.length;
    const copy = { name: 'custom 1', origin: 'stored' };
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'effort', value: 'max' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'model', value: 'gemini-4-argon' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'model', value: 'fable' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' }, line: 0, kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' }, line: 0, kind: 'effort', value: 'high' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 3, kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: '0', kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'models', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Shell steps', variant: { name: 'default', origin: 'shipped' }, line: 0, kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'custom 1', origin: 'shipped' }, line: 0, kind: 'model', value: 'opus' });
    send({ type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(posted.slice(quiet), []);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);
    assert.strictEqual(inputBoxes.length, 0, 'a pick asks for nothing in an input box');

    assert.strictEqual(fs.readFileSync(path.join(files, 'recipes.md'), 'utf8'), OWN_TEXT, 'the own recipe file is never written');
    assert.strictEqual(fs.readFileSync(path.join(files, 'shipped_recipes.md'), 'utf8'), HARNESS_SHIPPED_TEXT, 'the shipped file is never written');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const SIGMA = 'pkg/mission_sigma/';

test("a pick in a line's harness dropdown rewrites the line onto the picked harness through the store's edit, the redrawn row and the page's button following", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(SIGMA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    inputBoxes.length = 0;
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const stored = () => JSON.parse(fs.readFileSync(store, 'utf8'));
    /** Sends `message` and returns the Review requirements variants listed and the Review requirements entry on SIGMA's page posted after it. */
    const pick = async (message: unknown) => {
      const from = posted.length;
      const windowFrom = openWindow(SIGMA).posts.length;
      send(message);
      const recipes = await postedVariants(from);
      const live = (await windowPosted(SIGMA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
      const entry = live.recipes.recipes.find((each) => each.name === 'Review requirements');
      assert.ok(entry !== undefined);
      return { variants: recipes[0].variants as EditedVariant[], entry };
    };

    await entryAfter({ type: 'refresh' }, SIGMA, 'Review requirements');
    const from = posted.length;
    showSettings();
    const shippedLines = ((await postedVariants(from))[0].variants as EditedVariant[])[0].lines;

    // Claude Code to Antigravity: the prompt and form kept, the first listed model, an effort not offered becoming the first listed,
    // Antigravity's lists starting from its shipped claude-opus-5-5 and high.
    let shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 0, harness: 'antigravity' });
    const onAgy = 'agy -p "/gurita:review-mission-requirements --mission <path>" --model "claude-opus-5-5" --effort high;';
    assert.deepStrictEqual(stored().variants, [
      { recipe: 'Review requirements', name: 'custom 1', lines: [onAgy, shippedLines[1], shippedLines[2]], from: { name: 'Claude Code', origin: 'shipped' } },
    ], 'a shipped variant gets a custom 1 holding the rewritten line beside it');
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin]), [['Claude Code', 'shipped'], ['Antigravity', 'shipped'], ['default', 'own'], ['custom 1', 'stored']]);
    assert.deepStrictEqual(shown.variants[0].lines, shippedLines, 'the shipped variant is unchanged');
    assert.deepStrictEqual(shown.variants[3].editors[0], { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE }, "the redrawn row's dropdowns stand on Antigravity");
    assert.deepStrictEqual(shown.variants[3].rows[0], { skill: 'review-mission-requirements', interactive: false, harness: 'antigravity' });
    assert.deepStrictEqual(shown.entry.lines, shippedLines, "the page's button still runs the selected shipped variant");
    const entry = await entryAfter({ type: 'selectVariant', mission: SIGMA, recipe: 'Review requirements', variant: 'custom 1' }, SIGMA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'custom 1');
    assert.deepStrictEqual(entry.lines, [onAgy, shippedLines[1], shippedLines[2]], "the page's button runs the rewritten line once custom 1 is selected");

    // An offered effort is kept, and custom 1 is changed in place.
    const copy = { name: 'custom 1', origin: 'stored' };
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 1, harness: 'antigravity' });
    assert.strictEqual(stored().variants.length, 1);
    assert.strictEqual(stored().variants[0].name, 'custom 1', 'a second edit of custom 1 keeps its name');
    assert.strictEqual(stored().variants[0].lines[1], 'agy -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "claude-opus-5-5" --effort high;');

    // Antigravity to Claude Code, its medium kept since Claude Code's shipped list offers it, and back again on custom 1.
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' }, line: 0, harness: 'claude' });
    assert.strictEqual(shown.variants[4].name, 'custom 2');
    assert.strictEqual(shown.variants[4].lines[0], 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort medium;');
    assert.deepStrictEqual(shown.variants[4].editors[0], { harness: 'claude', model: 'fable', effort: 'medium', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE });
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'claude' });
    const backOnClaude = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort high;';
    assert.strictEqual(shown.variants[3].lines[0], backOnClaude, 'the way back takes the first listed model and keeps the offered effort');

    // Claude Code to Codex: with Codex's shipped model and effort removed, no Codex model is listed, and the switch is refused
    // in today's error notification, nothing written.
    for (const [kind, value] of [['model', 'gpt-6-luna'], ['effort', 'high']]) {
      const removedFrom = posted.length;
      send({ type: 'removeHarnessValue', harness: 'codex', kind, value });
      await postedLists(removedFrom);
    }
    let before = fs.readFileSync(store, 'utf8');
    assert.deepStrictEqual(JSON.parse(before).harnesses, { codex: { removedModels: ['gpt-6-luna'], removedEfforts: ['high'] } });
    notifications.length = 0;
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'codex' });
    assert.deepStrictEqual(notifications, ['The harness could not be changed: The codex model list offers no model to rewrite a line with.']);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before, 'a refused switch writes nothing');
    assert.strictEqual(shown.variants[3].lines[0], backOnClaude);

    // With a Codex model and no Codex effort listed, the switch goes ahead and writes no effort override.
    typedValues.push('gpt-5.5');
    const listsFrom = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'model' });
    assert.deepStrictEqual((await postedLists(listsFrom)).codex, { models: ['gpt-5.5'], efforts: [] });
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'codex' });
    const onCodex = "codex exec '$gurita:review-mission-requirements --mission <path>' -m \"gpt-5.5\";";
    assert.strictEqual(stored().variants[0].lines[0], onCodex);
    assert.deepStrictEqual(shown.variants[3].editors[0], { harness: 'codex', model: 'gpt-5.5', harnesses: ALL_HARNESSES, ...EARLIER_LINE }, 'a Codex line without the override gets no effort dropdown');
    assert.deepStrictEqual(shown.variants[3].rows[0], { skill: 'review-mission-requirements', interactive: false, harness: 'codex' });
    inputBoxes.length = 0;

    // With a Codex effort listed, an effort Codex offers is kept, written as the override.
    typedValues.push('high');
    const effortsFrom = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'effort' });
    assert.deepStrictEqual((await postedLists(effortsFrom)).codex, { models: ['gpt-5.5'], efforts: ['high'] });
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 1, harness: 'codex' });
    assert.strictEqual(stored().variants[0].lines[1], "codex exec '$gurita:provide-alternatives-to-all-open-questions --mission <path>' -m \"gpt-5.5\" -c model_reasoning_effort=high;");
    assert.deepStrictEqual(shown.variants[3].editors[1], { harness: 'codex', model: 'gpt-5.5', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE });
    inputBoxes.length = 0;

    // Codex back to Claude Code: a line without the override takes the first listed effort, the shipped line given back.
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'claude' });
    assert.strictEqual(shown.variants[3].lines[0], shippedLines[0], 'the round trip gives the shipped line');

    // The harness the line runs on, a harness not named, a line without both flags, or a message not in form writes and posts nothing.
    before = fs.readFileSync(store, 'utf8');
    const quiet = posted.length;
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'claude' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 1, harness: 'codex' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'agy' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' }, line: 0, harness: 'antigravity' });
    send({ type: 'replaceLineHarness', recipe: 'discuss-mission-goal', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 3, harness: 'antigravity' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: '0', harness: 'antigravity' });
    send({ type: 'replaceLineHarness', recipe: 'Shell steps', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'antigravity' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(posted.slice(quiet), []);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);
    assert.strictEqual(inputBoxes.length, 0, 'a pick asks for nothing in an input box');

    assert.strictEqual(fs.readFileSync(path.join(files, 'recipes.md'), 'utf8'), OWN_TEXT, 'the own recipe file is never written');
    assert.strictEqual(fs.readFileSync(path.join(files, 'shipped_recipes.md'), 'utf8'), HARNESS_SHIPPED_TEXT, 'the shipped file is never written');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const MU = 'pkg/mission_mu/';

/** The lines of the seven fixed-name button recipes in the fixed-button test's shipped file, by button. */
const BUTTON_LINES: Record<string, string> = {
  discussQuestion: 'claude "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "fable" --effort xhigh; # interactive',
  answerQuestion: 'claude -p "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>" --model "fable" --effort high;',
  answerWithAlternative: 'claude -p "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>" --model "fable" --effort medium;',
  discussGoal: 'claude "/gurita:discuss-mission-goal <goal>" --model "fable" --effort xhigh; # interactive',
  defineMission: 'claude -p "/gurita:define-mission-goal --at <scope> <goal>" --model "sonnet" --effort medium;',
  discussTask: 'claude "/gurita:discuss-new-task --mission <path> <issue description>" --model "opus" --effort xhigh; # interactive',
  askMission: 'claude "/gurita:ask-in-mission-context --mission <path> <question>" --model "fable" --effort high; # interactive',
};

/** The fixed name of the recipe each button runs. */
const BUTTON_NAMES: Record<string, string> = {
  discussQuestion: 'discuss-open-question',
  answerQuestion: 'answer-open-question',
  answerWithAlternative: 'answer-open-question-with-alternative',
  discussGoal: 'discuss-mission-goal',
  defineMission: 'define-mission-goal',
  discussTask: 'discuss-new-task',
  askMission: 'ask-in-mission-context',
};

/** The shipped file of the fixed-button test: the recipe-list test's recipes and the seven button recipes. */
const BUTTON_SHIPPED_TEXT = `${SHIPPED_TEXT}${Object.keys(BUTTON_LINES)
  .map((key) => `\n### ${BUTTON_NAMES[key]}\n\`\`\`\n${BUTTON_LINES[key]}\n\`\`\`\n`)
  .join('')}`;

/**
 * The own file of the fixed-button test: one more variant for four of the button recipes, and a
 * recipe under the removed button name `answer-open-question-with-recommendation`, which no button runs.
 */
const BUTTON_OWN_TEXT = `### discuss-open-question
\`\`\`
agy -i "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "gemini-4-argon" --effort medium; # interactive
claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "opus" --effort high;
\`\`\`

### define-mission-goal
\`\`\`
echo <goal> <scope>
\`\`\`

### discuss-new-task
\`\`\`
claude -p "/gurita:complete-task --mission <path> <Task Title>" --model "opus" --effort high;
\`\`\`

### ask-in-mission-context
#### Sonnet
\`\`\`
claude "/gurita:ask-in-mission-context --mission <path> <question>" --model "sonnet" --effort medium; # interactive
\`\`\`

### answer-open-question-with-recommendation
\`\`\`
claude -p "/gurita:answer-open-question-with-recommendation --mission <path> <Short Title>" --model "opus" --effort high;
\`\`\`
`;

/** What a fixed-name button is posted as running: the variants its dropdown offers, the one selected, and that variant's lines. */
type PostedButton =
  | {
      state: 'offered';
      lines: string[];
      variants: { name: string; own: boolean }[];
      selected: number;
    }
  | { state: 'disabled'; cause: string };

/** The fixed-name buttons a page message posts for its mission's page. */
function postedButtons(message: Record<string, unknown>): Record<string, PostedButton> {
  assert.strictEqual(message.type, 'page');
  return { ...(message.mission as { buttons: Record<string, PostedButton> }).buttons };
}

test("every fixed-name button on a mission's page is posted with the variants it can run and the lines of the one selected, following a default picked in the settings view", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(MU);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), BUTTON_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Sends `message` and returns the buttons of the next page message the window of MU is posted after it. */
    const buttonsAfter = async (message: unknown) => {
      const from = openWindow(MU).posts.length;
      send(message);
      return postedButtons(await windowPosted(MU, 'page', from));
    };
    const shipped = (key: string, own?: string): PostedButton => ({
      state: 'offered',
      lines: [BUTTON_LINES[key]],
      variants: own !== undefined ? [{ name: 'default', own: false }, { name: own, own: true }] : [{ name: 'default', own: false }],
      selected: 0,
    });
    const initial: Record<string, PostedButton> = {
      discussQuestion: shipped('discussQuestion', 'default'),
      answerQuestion: shipped('answerQuestion'),
      discussTask: shipped('discussTask'),
      askMission: shipped('askMission', 'Sonnet'),
    };

    const first = await buttonsAfter({ type: 'refresh' });
    assert.deepStrictEqual(
      first,
      initial,
      'with no pick each button stands on its first listed variant, the shipped one, an own variant the button cannot run left out of its dropdown, the answer-with-alternative buttons posted per alternative instead',
    );
    const card = Object.keys(first).filter((key) => key !== 'discussTask' && key !== 'askMission');
    assert.deepStrictEqual(card, ['discussQuestion', 'answerQuestion'], "the card's two head buttons, and no answer-with-recommendation button even with a recipe of its old name standing");
    showSettings();

    // A pick of a two-line own variant: the button stands on it, carrying both lines.
    let buttons = await buttonsAfter({ type: 'pickDefault', recipe: 'discuss-open-question', variant: { name: 'default', origin: 'own' } });
    assert.deepStrictEqual(buttons.discussQuestion, {
      ...(initial.discussQuestion as object),
      lines: BUTTON_OWN_TEXT.split('\n').slice(2, 4),
      selected: 1,
    });
    assert.deepStrictEqual({ ...buttons, discussQuestion: undefined }, { ...initial, discussQuestion: undefined }, 'the other buttons stay as they were');

    // A pick of a variant the button cannot run: it stays out of the dropdown, which stands on the first variant offered.
    buttons = await buttonsAfter({ type: 'pickDefault', recipe: 'discuss-new-task', variant: { name: 'default', origin: 'own' } });
    assert.deepStrictEqual(buttons.discussTask, initial.discussTask);
    assert.deepStrictEqual(buttons.discussQuestion.state === 'offered' && buttons.discussQuestion.selected, 1, 'every earlier pick still stands');

    // Disabling a harness leaves its variants out of the buttons' dropdowns, the default giving way to the first offered.
    buttons = await buttonsAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false });
    assert.deepStrictEqual(buttons.discussQuestion, shipped('discussQuestion'));
    buttons = await buttonsAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true });
    assert.deepStrictEqual(buttons.discussQuestion.state === 'offered' && buttons.discussQuestion.selected, 1, 'enabled again, the default comes back');

    // The failure state is posted with no button, an edit made while it stands posts it again, and the next read draws the buttons again.
    workspace.folders = undefined;
    let from = openWindow(MU).posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await windowPosted(MU, 'liveFailure', from), { type: 'liveFailure', cause: 'No folder is open in this window.' });
    from = openWindow(MU).posts.length;
    send({ type: 'pickDefault', recipe: 'define-mission-goal', variant: { name: 'default', origin: 'own' } });
    assert.deepStrictEqual(await windowPosted(MU, 'liveFailure', from), { type: 'liveFailure', cause: 'No folder is open in this window.' }, 'an edit posts the failure state again');
    workspace.folders = [{ uri: { fsPath: root } }];
    buttons = await buttonsAfter({ type: 'refresh' });
    assert.deepStrictEqual(buttons.discussTask, initial.discussTask);

    // A click runs the variant the label shows.
    const count = created.length;
    typedValues.push('An issue');
    send({ type: 'taskButton', mission: MU, variant: 'default' });
    for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.strictEqual(created.length, count + 1);
    assert.match(created[created.length - 1].args.join(' '), / chain --close-when-finished -- claude "\/gurita:discuss-new-task/);
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** Missions no earlier test holds a run for, each starting at most one run in the Ask in mission context test. */
const TAU = 'pkg/mission_tau/';
const KOPPA = 'mission_koppa/';

test('the Ask in mission context button asks for a required question, refusing an empty one, and starts the variant its dropdown stands on with the question as GURITA_QUESTION', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(TAU, KOPPA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), BUTTON_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Sends `message` and returns the Ask in mission context entry of the next page message the window of `mission` is posted after it. */
    const askAfter = async (message: unknown, mission: string) => {
      const from = openWindow(mission).posts.length;
      send(message);
      return postedButtons(await windowPosted(mission, 'page', from)).askMission;
    };
    /** Sends an Ask click on the page of `mission` with `values` queued for its input boxes, and returns the terminal it starts, or none, and the boxes it showed. */
    const click = async (mission: string, variant: unknown, values: string[]) => {
      const count = created.length;
      const boxes = inputBoxes.length;
      typedValues.length = 0;
      typedValues.push(...values);
      send({ type: 'askButton', mission, variant });
      for (let attempt = 0; attempt < 50 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      return { terminal: created.length === count ? undefined : created[created.length - 1], boxes: inputBoxes.slice(boxes) };
    };
    openWindow(KOPPA);

    let entry = await askAfter({ type: 'refresh' }, TAU);
    assert.deepStrictEqual(
      entry,
      {
        state: 'offered',
        lines: [BUTTON_LINES.askMission],
        variants: [{ name: 'default', own: false }, { name: 'Sonnet', own: true }],
        selected: 0,
      },
      'the button is posted with its dropdown offering the shipped and the own variant, standing on the shipped default',
    );

    // The Settings window lists its recipe as a fixed-name button recipe.
    const from = posted.length;
    showSettings();
    const listed = variantRows(await postedVariants(from)).find(([name]) => name === 'ask-in-mission-context');
    assert.deepStrictEqual(listed, ['ask-in-mission-context', true, ['default (shipped) *', 'Sonnet (own)'], []]);
    close(settingsWindow.SETTINGS_VIEW_TYPE);

    // A question box dismissed with Escape starts nothing.
    let run = await click(TAU, 'default', []);
    assert.strictEqual(run.boxes.length, 1, 'one input box asks for the question');
    assert.strictEqual(run.terminal, undefined, 'a dismissed box starts nothing');

    // A click asks for the question in one input box, which refuses an empty entry, and runs the line with the question as its session variable.
    run = await click(TAU, 'default', ['Why is the pane split in two?']);
    assert.strictEqual(run.boxes.length, 1, 'one input box asks for the question');
    const box = run.boxes[0];
    assert.strictEqual(box.prompt, 'The question, answered in the context of this mission');
    assert.ok(box.validateInput !== undefined);
    assert.strictEqual(box.validateInput(''), 'Type a value, or press Escape to start nothing.', 'an empty question is refused');
    assert.strictEqual(box.validateInput('   '), 'Type a value, or press Escape to start nothing.', 'and so is a blank one');
    assert.strictEqual(box.validateInput('Why?'), undefined);
    assert.ok(run.terminal !== undefined, 'the click starts a run');
    assert.ok(
      run.terminal.args.join(' ').includes(' chain --close-when-finished -- claude "/gurita:ask-in-mission-context --mission ${GURITA_PATH} ${GURITA_QUESTION}" --model "fable" --effort high; # interactive'),
      `the run's line is the interactive line of the variant selected, its placeholders written as session variables: ${run.terminal.args.join(' ')}`,
    );
    assert.strictEqual(run.terminal.env?.GURITA_PATH, TAU);
    assert.strictEqual(run.terminal.env?.GURITA_QUESTION, 'Why is the pane split in two?', 'the question reaches the line only as GURITA_QUESTION');

    // The dropdown's selection is remembered for the button on its mission alone, and a click then runs that variant.
    entry = await askAfter({ type: 'selectButtonVariant', button: 'askMission', mission: KOPPA, variant: 'Sonnet' }, KOPPA);
    assert.ok(entry.state === 'offered');
    assert.strictEqual(entry.selected, 1);
    assert.deepStrictEqual(entry.lines, [BUTTON_OWN_TEXT.split('\n').find((line) => line.startsWith('claude "/gurita:ask-in-mission-context'))]);
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [KOPPA]: { 'ask-in-mission-context': 'Sonnet' } });
    run = await click(KOPPA, 'default', ['Why?']);
    assert.strictEqual(run.terminal, undefined, 'a variant the button was not posted standing on starts nothing');
    assert.strictEqual(run.boxes.length, 0, 'nor asks for the question');
    run = await click(KOPPA, 'Sonnet', ['Why?']);
    assert.ok(run.terminal !== undefined);
    assert.ok(
      run.terminal.args.join(' ').includes(' chain --close-when-finished -- claude "/gurita:ask-in-mission-context --mission ${GURITA_PATH} ${GURITA_QUESTION}" --model "sonnet" --effort medium; # interactive'),
      run.terminal.args.join(' '),
    );
    assert.strictEqual(run.terminal.env?.GURITA_QUESTION, 'Why?');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** Missions no earlier test holds a run for, each starting at most one run in the button-selection test. */
const NU = 'pkg/mission_nu/';
const XI = 'mission_xi/';
const OMICRON = 'mission_omicron/';
const PI = 'pkg/mission_pi/';
const RHO = 'mission_rho/';

/** The open question each mission of the button-selection test holds, with two alternatives. */
const SELECTION_QUESTIONS =
  '<open-questions>\n  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n' +
  '    <alternative id="keep">Keep it.</alternative>\n    <alternative id="drop">Drop it.</alternative>\n  </open-question>\n</open-questions>\n';

/** The own file of the button-selection test: a named variant for three of the button recipes and one the buttons cannot run. */
const SELECTION_OWN_TEXT = `### discuss-open-question
#### Gemini
\`\`\`
agy -i "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "gemini-4-argon" --effort medium; # interactive
\`\`\`

### answer-open-question-with-alternative
#### Sonnet
\`\`\`
claude -p "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>" --model "sonnet" --effort high;
\`\`\`

### discuss-mission-goal
#### Opus
\`\`\`
claude "/gurita:discuss-mission-goal <goal>" --model "opus" --effort high; # interactive
\`\`\`

### discuss-new-task
#### Unfillable
\`\`\`
echo <goal>
\`\`\`
`;

test("a fixed-name button's dropdown selection is remembered in workspaceState per recipe on its mission, wins over the default, and is dropped once gone", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const missions = [NU, XI, OMICRON, PI, RHO];
    const root = project(...missions);
    for (const mission of missions) {
      fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), SELECTION_QUESTIONS);
    }
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), SELECTION_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** The page message the window of `mission` was last posted. */
    const latest = (mission: string): Record<string, unknown> => {
      const pages = openWindow(mission).posts.filter((message) => message.type === 'page');
      assert.ok(pages.length > 0, `the window of ${mission} was posted a page`);
      return pages[pages.length - 1];
    };
    /** Sends `message` and waits until the window of `mission`, NU's unless given, is posted its page again. */
    const liveAfter = async (message: unknown, mission = NU) => {
      const from = openWindow(mission).posts.length;
      send(message);
      await windowPosted(mission, 'page', from);
    };
    /** The names a button's dropdown offers and the one it stands on, as the window of `mission` was last posted it. */
    const dropdown = (mission: string, key: string): [string[], string] => {
      const entry = postedButtons(latest(mission))[key];
      assert.ok(entry.state === 'offered', `${key} offers variants`);
      return [entry.variants.map((each) => each.name), entry.variants[entry.selected].name];
    };
    /** The names the answer-with-alternative button of `alternative` on the card of `question` offers and the one it stands on, as the window of `mission` was last posted it. */
    const alternativeDropdown = (mission: string, question: string, alternative: string): [string[], string] => {
      const page = latest(mission).mission as { alternativeButtons: { question: string; alternative: string; entry: PostedButton }[] };
      const entry = page.alternativeButtons.find((each) => each.question === question && each.alternative === alternative)?.entry;
      assert.ok(entry?.state === 'offered', `${alternative} of ${question} offers variants`);
      return [entry.variants.map((each) => each.name), entry.variants[entry.selected].name];
    };
    /** Sends a button's click and returns the runner's arguments of the terminal it starts, or undefined when it starts none. */
    const click = async (message: unknown, values: string[] = []) => {
      const count = created.length;
      typedValues.length = 0;
      typedValues.push(...values);
      send(message);
      for (let attempt = 0; attempt < 30 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      return created.length === count ? undefined : created[created.length - 1].args.join(' ');
    };

    for (const mission of missions) {
      openWindow(mission);
    }
    await liveAfter({ type: 'refresh' });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion'), [['default', 'Gemini'], 'default'], 'with nothing remembered the dropdown stands on the default');
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'keep'), [['default', 'Sonnet'], 'default']);
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'drop'), [['default', 'Sonnet'], 'default']);
    assert.strictEqual(postedButtons(latest(NU)).answerWithAlternative, undefined, 'no one entry is posted for every alternative of the page');
    assert.strictEqual(postedButtons(latest(NU)).discussGoal, undefined, 'no mission-starting button is posted with a page');
    assert.deepStrictEqual(dropdown(NU, 'discussTask'), [['default'], 'default'], 'a variant holding a placeholder the button cannot fill is not offered');

    // A selection on a mission's page is remembered per recipe on that mission, and posted to that mission's window alone.
    const others = missions.filter((mission) => mission !== NU).map((mission) => openWindow(mission).posts.length);
    await liveAfter({ type: 'selectButtonVariant', button: 'discussQuestion', mission: NU, variant: 'Gemini' });
    assert.deepStrictEqual(
      missions.filter((mission) => mission !== NU).map((mission) => openWindow(mission).posts.length),
      others,
      "no other mission's window is posted its page again",
    );
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [NU]: { 'discuss-open-question': 'Gemini' } });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion'), [['default', 'Gemini'], 'Gemini'], 'a remembered selection wins over the default');
    assert.deepStrictEqual(dropdown(XI, 'discussQuestion')[1], 'default', "another mission's page keeps its own selection");
    const entry = postedButtons(latest(NU)).discussQuestion;
    assert.ok(entry.state === 'offered');
    assert.deepStrictEqual(entry.lines, [SELECTION_OWN_TEXT.split('\n')[3]], 'the label and hover text follow the selection');
    // An answer-with-alternative button's selection is remembered per mission, question, and alternative.
    await liveAfter({ type: 'selectAlternativeVariant', mission: NU, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' });
    assert.deepStrictEqual(workspaceState.get('gurita.alternativeVariantSelections'), { [NU]: { 'Pane Layout': { drop: 'Sonnet' } } });
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [NU]: { 'discuss-open-question': 'Gemini' } }, "the other buttons' selections are untouched");
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'drop')[1], 'Sonnet', "the alternative's own dropdown stands on it");
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'keep')[1], 'default', 'every other alternative stays where it stood');
    assert.deepStrictEqual(alternativeDropdown(XI, 'Pane Layout', 'drop')[1], 'default', "another mission's card keeps its own selection");
    const alternativeEntry = (latest(NU).mission as { alternativeButtons: { alternative: string; entry: PostedButton }[] }).alternativeButtons.find(
      (each) => each.alternative === 'drop',
    )?.entry;
    assert.ok(alternativeEntry?.state === 'offered');
    assert.deepStrictEqual(alternativeEntry.lines, [SELECTION_OWN_TEXT.split('\n')[9]], "the button's label and hover text follow its own selection");
    await liveAfter({ type: 'selectAlternativeVariant', mission: OMICRON, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' }, OMICRON);
    await liveAfter({ type: 'selectAlternativeVariant', mission: PI, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' }, PI);
    assert.deepStrictEqual(workspaceState.get('gurita.alternativeVariantSelections'), {
      [NU]: { 'Pane Layout': { drop: 'Sonnet' } },
      [OMICRON]: { 'Pane Layout': { drop: 'Sonnet' } },
      [PI]: { 'Pane Layout': { keep: 'Sonnet' } },
    });
    await liveAfter({ type: 'selectButtonVariant', button: 'discussQuestion', mission: RHO, variant: 'Gemini' }, RHO);
    const remembered = () => workspaceState.get('gurita.variantSelections') as Record<string, Record<string, string>>;
    assert.deepStrictEqual(remembered()[RHO], { 'discuss-open-question': 'Gemini' });
    await liveAfter({ type: 'refresh' });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion')[1], 'Gemini', 'the selection is remembered through a re-read');
    assert.deepStrictEqual(dropdown(XI, 'discussQuestion')[1], 'default');

    // A pick the latest answer did not post is remembered nowhere.
    const before = JSON.stringify([
      workspaceState.get('gurita.variantSelections'),
      workspaceState.get('gurita.projectVariantSelections'),
      workspaceState.get('gurita.alternativeVariantSelections'),
    ]);
    const from = posted.length;
    send({ type: 'selectButtonVariant', button: 'answerWithAlternative', mission: NU, variant: 'Sonnet' });
    send({ type: 'selectAlternativeVariant', mission: NU, question: 'Pane Layout', alternative: 'keep', variant: 'No such variant' });
    send({ type: 'selectAlternativeVariant', mission: NU, question: 'Pane Layout', alternative: 'no such alternative', variant: 'Sonnet' });
    send({ type: 'selectAlternativeVariant', mission: NU, question: 'No Such Question', alternative: 'keep', variant: 'Sonnet' });
    sendFrom(NU, { type: 'selectAlternativeVariant', mission: 'other/mission_zeta/', question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' });
    sendFrom(NU, { type: 'selectAlternativeVariant', mission: XI, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' });
    send({ type: 'selectButtonVariant', button: 'discussQuestion', mission: NU, variant: 'No such variant' });
    send({ type: 'selectButtonVariant', button: 'discussTask', mission: NU, variant: 'Unfillable' });
    sendFrom(NU, { type: 'selectButtonVariant', button: 'discussQuestion', mission: 'other/mission_zeta/', variant: 'Gemini' });
    sendFrom(NU, { type: 'selectButtonVariant', button: 'discussQuestion', mission: XI, variant: 'Gemini' });
    send({ type: 'selectButtonVariant', button: 'noSuchButton', mission: NU, variant: 'Gemini' });
    send({ type: 'selectButtonVariant', button: 'discussGoal', mission: NU, variant: 'Opus' });
    send({ type: 'missionButton', button: 'discussGoal', mission: NU, variant: 'default' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(
      JSON.stringify([
        workspaceState.get('gurita.variantSelections'),
        workspaceState.get('gurita.projectVariantSelections'),
        workspaceState.get('gurita.alternativeVariantSelections'),
      ]),
      before,
    );
    assert.deepStrictEqual(posted.slice(from), [], 'nor posts the pages again');
    assert.deepStrictEqual(workspaceState.get('gurita.projectVariantSelections'), undefined, 'a page selects no mission-starting variant');

    // A click runs the variant selected, and only when the latest answer posted the button standing on it.
    assert.strictEqual(await click({ type: 'questionButton', button: 'discussQuestion', mission: NU, question: 'Pane Layout', variant: 'default' }, ['']), undefined, 'a variant the button was not posted standing on starts nothing');
    assert.strictEqual(await click({ type: 'questionButton', button: 'discussQuestion', mission: NU, question: 'Pane Layout' }, ['']), undefined, 'nor does a click naming none');
    assert.strictEqual(await click({ type: 'taskButton', mission: NU, variant: 'Unfillable' }, ['An issue']), undefined, 'nor one naming a variant the button does not offer');
    assert.strictEqual(
      await click({ type: 'questionButton', button: 'answerWithRecommendation', mission: NU, question: 'Pane Layout', variant: 'default' }),
      undefined,
      'a click posted for the removed answer-with-recommendation button starts nothing',
    );
    assert.match((await click({ type: 'questionButton', button: 'discussQuestion', mission: NU, question: 'Pane Layout', variant: 'Gemini' }, [''])) ?? '', / chain --close-when-finished -- agy -i "\/gurita:discuss-open-question/);
    assert.strictEqual(await click({ type: 'alternativeButton', mission: XI, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' }), undefined, "another mission's page keeps its own selection");
    assert.match((await click({ type: 'questionButton', button: 'discussQuestion', mission: XI, question: 'Pane Layout', variant: 'default' }, [''])) ?? '', / chain --close-when-finished -- claude "\/gurita:discuss-open-question/, 'and runs it');
    assert.strictEqual(await click({ type: 'alternativeButton', mission: OMICRON, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' }), undefined, "a pick on one alternative leaves the card's other buttons where they stood");
    assert.match((await click({ type: 'alternativeButton', mission: OMICRON, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' })) ?? '', /--model "sonnet"/, 'each button runs the variant its own dropdown stands on');
    assert.strictEqual(await click({ type: 'alternativeButton', mission: PI, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' }), undefined);
    assert.match((await click({ type: 'alternativeButton', mission: PI, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' })) ?? '', /--model "sonnet"/);
    assert.strictEqual(await click({ type: 'missionButton', button: 'discussGoal', mission: NU, variant: 'default' }, ['A goal']), undefined, 'a page runs no mission-starting button');

    // A default picked in the settings view leaves every remembered selection standing.
    showSettings();
    await liveAfter({ type: 'pickDefault', recipe: 'discuss-open-question', variant: { name: 'default', origin: 'shipped' } });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion')[1], 'Gemini');

    // Disabling the harness of a remembered variant gives way to the default and keeps the selection for when it is enabled again.
    await liveAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false }, RHO);
    assert.deepStrictEqual(dropdown(RHO, 'discussQuestion'), [['default'], 'default']);
    assert.deepStrictEqual(remembered()[RHO], { 'discuss-open-question': 'Gemini' }, 'the remembered selection is kept');
    assert.strictEqual(await click({ type: 'questionButton', button: 'discussQuestion', mission: RHO, question: 'Pane Layout', variant: 'Gemini' }, ['']), undefined, 'a variant left out for a disabled harness starts nothing');
    await liveAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true }, RHO);
    assert.deepStrictEqual(dropdown(RHO, 'discussQuestion')[1], 'Gemini', 'enabled again, the remembered selection comes back');
    assert.match((await click({ type: 'taskButton', mission: RHO, variant: 'default' }, ['An issue'])) ?? '', / chain --close-when-finished -- claude "\/gurita:discuss-new-task/);

    // The remembered variants go from the own file: they are dropped and the buttons fall back to the default.
    fs.writeFileSync(path.join(files, 'recipes.md'), '');
    await liveAfter({ type: 'refresh' });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion'), [['default'], 'default']);
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), {}, 'the remembered variants are dropped');
    assert.deepStrictEqual(workspaceState.get('gurita.alternativeVariantSelections'), {});
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'drop'), [['default'], 'default']);

    // While the read fails, no click on a window's page starts anything and no pick is remembered.
    fs.writeFileSync(path.join(files, 'recipes.md'), SELECTION_OWN_TEXT);
    workspace.folders = undefined;
    const at = openWindow(NU).posts.length;
    send({ type: 'refresh' });
    await windowPosted(NU, 'liveFailure', at);
    assert.strictEqual(await click({ type: 'taskButton', mission: NU, variant: 'default' }, ['An issue']), undefined, 'a click against a failed read starts nothing');
    send({ type: 'selectButtonVariant', button: 'discussQuestion', mission: NU, variant: 'Gemini' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), {}, 'nor is a pick remembered');
    workspace.folders = [{ uri: { fsPath: root } }];
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** The shipped file the first-review-round test reads: one chain declaring each review round and derive tasks, one undeclared recipe. */
const STAGED_SHIPPED_TEXT = `# Snippets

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

const FRESH = 'pkg/mission_fresh/';
const OPENED = 'pkg/mission_opened/';
const REVIEWED = 'pkg/mission_reviewed/';

/** A question document holding one question with no alternatives. */
const ONE_QUESTION = '<open-questions>\n  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n  </open-question>\n</open-questions>\n';

test("a page filling first review round lists the additional review round's recipes beside Review requirements while a question is open and Review requirements alone for a fresh mission with none, and one review commit puts the first round behind", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(FRESH, OPENED, REVIEWED);
    fs.writeFileSync(path.join(root, OPENED, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    fs.writeFileSync(path.join(root, REVIEWED, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Requirements-review: ${REVIEWED}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; step?: string; additionalRounds?: number; recipes: { state: string; recipes: { name: string }[] } };
    const missions = [FRESH, OPENED, REVIEWED];
    const from = missions.map((mission) => openWindow(mission).posts.length);
    send({ type: 'refresh' });
    const pages = new Map<string, Page>();
    for (const [index, mission] of missions.entries()) {
      pages.set(mission, (await windowPosted(mission, 'page', from[index])).mission as Page);
    }
    const page = (mission: string) => pages.get(mission);
    for (const mission of [FRESH, OPENED]) {
      assert.strictEqual(page(mission)?.step, 'first-review', `${mission}, with no review commit, fills first review round`);
    }
    assert.strictEqual(page(REVIEWED)?.step, 'additional-review', 'one review commit puts the first review round behind a mission whose question lacks alternatives');
    for (const mission of missions) {
      assert.strictEqual(page(mission)?.additionalRounds, undefined, `${mission} carries no round count`);
    }
    assert.deepStrictEqual(page(FRESH)?.recipes.recipes.map((entry) => entry.name), ['Review requirements'], 'a fresh mission with no open question lists Review requirements alone');
    assert.deepStrictEqual(
      page(OPENED)?.recipes.recipes.map((entry) => entry.name),
      ['Review requirements', 'Approve picks and review again', 'Mixed review'],
      'an open question lists the additional review round beside Review requirements',
    );
    assert.deepStrictEqual(
      page(REVIEWED)?.recipes.recipes.map((entry) => entry.name),
      ['Approve picks and review again', 'Mixed review'],
      'a mission past its first review round no longer lists Review requirements',
    );
    const count = created.length;
    send({ type: 'runRecipe', mission: REVIEWED, recipe: 'Review requirements', variant: 'default' });
    send({ type: 'runRecipe', mission: REVIEWED, recipe: 'Approve picks and review again', variant: 'default' });
    send({ type: 'runRecipe', mission: FRESH, recipe: 'Approve picks and review again', variant: 'default' });
    sendFrom(FRESH, { type: 'runRecipe', mission: REVIEWED, recipe: 'Approve picks and review again', variant: 'default' });
    assert.deepStrictEqual(
      created.slice(count).map((terminal) => terminal.name),
      [`Gurita: Approve picks and review again (${REVIEWED})`],
      'Approve picks and review again runs from the page listing it, and from no other',
    );
  } finally {
    process.env.HOME = home;
  }
});

/** The missions of the first-run test: one whose starting-state line committed nothing, and two with a `Starting-state:` commit, one with a question open. */
const UNMADE = 'pkg/mission_unmade/';
const MADE = 'pkg/mission_made/';
const MADE_OPEN = 'pkg/mission_made_open/';

test("a page filling first review round lists Review requirements only while git holds no Starting-state commit for the mission, and Approve picks and review again in its place once one stands, whoever made it", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(UNMADE, MADE, MADE_OPEN);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Starting-state: ${MADE}`);
    fs.writeFileSync(path.join(root, MADE_OPEN, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Starting-state: ${MADE_OPEN}`);
    git(root, 'commit', '-q', '--allow-empty', '-m', 'Starting-state: pkg/mission_other/', '-m', `Starting-state: ${UNMADE}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; step?: string; recipes: { state: string; recipes: { name: string }[] } };
    const missions = [UNMADE, MADE, MADE_OPEN];
    const from = missions.map((mission) => openWindow(mission).posts.length);
    send({ type: 'refresh' });
    const pages = new Map<string, Page>();
    for (const [index, mission] of missions.entries()) {
      pages.set(mission, (await windowPosted(mission, 'page', from[index])).mission as Page);
    }
    const listed = (mission: string) => pages.get(mission)?.recipes.recipes.map((entry) => entry.name);
    for (const mission of missions) {
      assert.strictEqual(pages.get(mission)?.step, 'first-review', `${mission}, with no review commit, fills first review round`);
    }
    assert.deepStrictEqual(
      listed(UNMADE),
      ['Review requirements'],
      "with no Starting-state commit of its own, another mission's or a body mention not counting, Review requirements is listed to be run again whole",
    );
    assert.deepStrictEqual(
      listed(MADE),
      ['Approve picks and review again', 'Mixed review'],
      'a Starting-state commit, made here by hand, lists the additional review round in place of Review requirements',
    );
    assert.deepStrictEqual(listed(MADE_OPEN), ['Approve picks and review again', 'Mixed review'], 'and so it does with a question open');
    const count = created.length;
    send({ type: 'runRecipe', mission: MADE, recipe: 'Review requirements', variant: 'default' });
    send({ type: 'runRecipe', mission: UNMADE, recipe: 'Approve picks and review again', variant: 'default' });
    send({ type: 'runRecipe', mission: MADE, recipe: 'Approve picks and review again', variant: 'default' });
    assert.deepStrictEqual(
      created.slice(count).map((terminal) => terminal.name),
      [`Gurita: Approve picks and review again (${MADE})`],
      'a recipe runs only from a page listing it',
    );
    const after = from.map((_, index) => windowOf.get(missions[index])?.posts.length ?? 0);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Starting-state: ${UNMADE}`);
    send({ type: 'refresh' });
    const unmade = (await windowPosted(UNMADE, 'page', after[0])).mission as Page;
    assert.deepStrictEqual(
      unmade.recipes.recipes.map((entry) => entry.name),
      ['Approve picks and review again', 'Mixed review'],
      'once its Starting-state commit lands, Review requirements leaves the list',
    );
  } finally {
    process.env.HOME = home;
  }
});

/** The missions of the running-stage test: one fresh, whose review run lands its first review commit, and one with a question open. */
const STAGED_FRESH = 'pkg/mission_staged_fresh/';
const STAGED_OPEN = 'pkg/mission_staged_open/';

test("while a run the extension started goes, its mission's page fills the block the running recipe declares and lists that step's recipes, a review commit landing meanwhile moving nothing, and once its terminal closes the review commit count alone decides", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them: a run's start and end post the running missions
  // and every shown page afresh, and a mission's run is noted with the step its recipe declares.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
  });
  try {
    const root = project(STAGED_FRESH, STAGED_OPEN);
    fs.writeFileSync(path.join(root, STAGED_OPEN, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { step?: string; recipes: { recipes: { name: string }[] } };
    type Posted = { mission: Page; running: string[] };
    const missions = [STAGED_FRESH, STAGED_OPEN];
    const from = missions.map((mission) => openWindow(mission).posts.length);
    send({ type: 'refresh' });
    for (const [index, mission] of missions.entries()) {
      await windowPosted(mission, 'page', from[index]);
    }
    const next = async (mission: string, act: () => void): Promise<Posted> => {
      const at = openWindow(mission).posts.length;
      act();
      return (await windowPosted(mission, 'page', at)) as unknown as Posted;
    };
    const names = (posted: Posted) => posted.mission.recipes.recipes.map((entry) => entry.name);
    const close = (terminal: StubTerminal) => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    assert.strictEqual(pane.recipeStage('Approve picks and review again'), 'additional-review', "the recipe's Stage: line, from the session's merged list");
    assert.strictEqual(pane.recipeStage('Review requirements'), 'first-review');
    assert.strictEqual(pane.recipeStage('No such recipe'), undefined);

    // A run of the additional review round from a page filling the first: the run's start fills its block at once.
    const approve = await next(STAGED_OPEN, () => send({ type: 'runRecipe', mission: STAGED_OPEN, recipe: 'Approve picks and review again', variant: 'default' }));
    const approveRun = created[created.length - 1];
    assert.strictEqual(approveRun.name, `Gurita: Approve picks and review again (${STAGED_OPEN})`);
    assert.ok(approve.running.includes(STAGED_OPEN), 'the page is posted as running');
    assert.strictEqual(approve.mission.step, 'additional-review', "the diagram fills the running recipe's block");
    assert.deepStrictEqual(names(approve), ['Approve picks and review again', 'Mixed review'], "and the page lists that step's recipes");
    const ended = await next(STAGED_OPEN, () => close(approveRun));
    assert.ok(!ended.running.includes(STAGED_OPEN));
    assert.strictEqual(ended.mission.step, 'first-review', 'once its terminal closes, no review commit standing, the first review round is filled again');
    assert.deepStrictEqual(names(ended), ['Review requirements', 'Approve picks and review again', 'Mixed review']);

    // A first review run that lands the first review commit: the page keeps the first round until the run ends.
    const review = await next(STAGED_FRESH, () => send({ type: 'runRecipe', mission: STAGED_FRESH, recipe: 'Review requirements', variant: 'default' }));
    const reviewRun = created[created.length - 1];
    assert.strictEqual(review.mission.step, 'first-review');
    fs.writeFileSync(path.join(root, STAGED_FRESH, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Requirements-review: ${STAGED_FRESH}`);
    const reviewed = await next(STAGED_FRESH, () => send({ type: 'refresh' }));
    assert.ok(reviewed.running.includes(STAGED_FRESH));
    assert.strictEqual(reviewed.mission.step, 'first-review', 'a review commit landing while the run goes moves nothing');
    assert.deepStrictEqual(names(reviewed), ['Review requirements', 'Approve picks and review again', 'Mixed review']);
    const after = await next(STAGED_FRESH, () => close(reviewRun));
    assert.strictEqual(after.mission.step, 'additional-review', 'once its terminal closes the review commit count decides');
    assert.deepStrictEqual(names(after), ['Approve picks and review again', 'Mixed review']);
    const reread = await next(STAGED_FRESH, () => send({ type: 'refresh' }));
    assert.strictEqual(reread.mission.step, 'additional-review', 'and the re-read keeps it');
  } finally {
    // The listeners the later tests register while none stands, so they run as they would have.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

/** The mission whose run the end-signal test ends at its signal, a question open and no review commit standing. */
const SIGNALLED = 'pkg/mission_signalled/';

test("a run is shown ended on its page the moment its end file stands, the terminal still open, posted again at the terminal's close, and a new run of the mission over that waiting terminal disposes of it first", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them: a run's start and end post the running missions
  // and every shown page afresh, and a mission's run is noted with the step its recipe declares.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
  });
  try {
    const root = project(SIGNALLED);
    fs.writeFileSync(path.join(root, SIGNALLED, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    type Posted = { mission: { step?: string }; running: string[]; runs: { mission: string }[] };
    await pageAfter({ type: 'refresh' }, SIGNALLED);
    const next = async (act: () => void, fits?: (page: Posted) => boolean): Promise<Posted> => {
      const at = openWindow(SIGNALLED).posts.length;
      act();
      return (await windowPosted(SIGNALLED, 'page', at, fits && ((message) => fits(message as unknown as Posted)))) as unknown as Posted;
    };
    // The page a run's end signal posts, told from one an earlier end's re-read posts while the run still goes.
    const released = (page: Posted) => !page.running.includes(SIGNALLED);
    const closeTerminal = (terminal: StubTerminal) => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };

    // The run starts held: its page drawn running, the running recipe's block filled, its note posted.
    const started = await next(() => send({ type: 'runRecipe', mission: SIGNALLED, recipe: 'Approve picks and review again', variant: 'default' }));
    const first = created[created.length - 1];
    assert.strictEqual(first.name, `Gurita: Approve picks and review again (${SIGNALLED})`);
    assert.ok(first.endFile !== undefined, 'the run of a mission is handed its end file');
    assert.ok(!first.args.includes('--close-when-finished'), 'the auto-close setting is off, so the terminal will wait for a keypress');
    assert.ok(started.running.includes(SIGNALLED));
    assert.strictEqual(started.mission.step, 'additional-review');
    assert.deepStrictEqual(started.runs.filter((note) => note.mission === SIGNALLED).length, 1, 'its note is posted');

    // The runner writes its end file, finished, and waits for a keypress: the page shows the run ended at once.
    const signalled = await next(() => fs.writeFileSync(first.endFile as string, '{"outcome": "finished", "line": null, "total": null, "skill": null}'), released);
    assert.ok(!signalled.running.includes(SIGNALLED), 'the mission is released at the signal, every action button enabled');
    assert.ok(!signalled.runs.some((note) => note.mission === SIGNALLED), "the run's note goes, so the status area's clock stops");
    assert.strictEqual(signalled.mission.step, 'first-review', 'the diagram stops pulsing and falls back to the step the review commit count decides');
    assert.strictEqual(first.disposed, 0, 'the terminal is left open, waiting for its keypress');
    assert.deepStrictEqual(runs.waitingMissions(), [SIGNALLED], 'and noted apart as waiting');
    assert.ok(!runs.runningMissions().includes(SIGNALLED));
    for (let attempt = 0; attempt < 400 && fs.existsSync(path.dirname(first.endFile as string)); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.strictEqual(fs.existsSync(path.dirname(first.endFile as string)), false, "the end file's directory is taken away once read");

    // The keypress closes the terminal: the waiting ends, and the page is posted again, still ended.
    const closed = await next(() => closeTerminal(first));
    assert.ok(!closed.running.includes(SIGNALLED));
    assert.ok(!closed.runs.some((note) => note.mission === SIGNALLED));
    assert.strictEqual(closed.mission.step, 'first-review');
    assert.deepStrictEqual(runs.waitingMissions(), [], 'the terminal is noted no longer');

    // A second run ends at its signal, and a new run is started while its terminal still waits.
    await next(() => send({ type: 'runRecipe', mission: SIGNALLED, recipe: 'Review requirements', variant: 'default' }));
    const second = created[created.length - 1];
    await next(() => fs.writeFileSync(second.endFile as string, '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}'), released);
    assert.deepStrictEqual(runs.waitingMissions(), [SIGNALLED]);
    const at = openWindow(SIGNALLED).posts.length;
    send({ type: 'runRecipe', mission: SIGNALLED, recipe: 'Approve picks and review again', variant: 'default' });
    const third = created[created.length - 1];
    assert.notStrictEqual(third, second, 'the new run starts, not refused');
    assert.strictEqual(second.disposed, 1, 'the waiting terminal is disposed of first');
    assert.deepStrictEqual(runs.waitingMissions(), [], 'ending the waiting');
    const running = (openWindow(SIGNALLED).posts.slice(at) as { type: string; missions?: string[] }[]).filter((message) => message.type === 'running');
    assert.deepStrictEqual(
      running.map((message) => message.missions?.includes(SIGNALLED)),
      [false, true],
      "the running missions are posted at the waiting run's end, the mission released, and then at the new run's start, the mission held",
    );
    const pages = (openWindow(SIGNALLED).posts.slice(at) as unknown as (Posted & { type: string })[]).filter((message) => message.type === 'page');
    assert.deepStrictEqual(
      pages.map((message) => [message.running.includes(SIGNALLED), message.mission.step]),
      [
        [false, 'first-review'],
        [true, 'additional-review'],
      ],
      "and the page likewise: ended with the old terminal, then running the new run's recipe",
    );
    // The editor's own close event for the disposed terminal comes later and changes nothing.
    const after = openWindow(SIGNALLED).posts.length;
    closeTerminal(second);
    assert.ok(runs.runningMissions().includes(SIGNALLED), 'the new run stays held');
    assert.strictEqual(openWindow(SIGNALLED).posts.length, after, 'nothing is posted for a terminal already ended');
    closeTerminal(third);
    assert.ok(!runs.runningMissions().includes(SIGNALLED));
  } finally {
    // The listeners the later tests register while none stands, so they run as they would have.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

/** The missions of the run-end notification test: the one whose runs end, and one whose window stands beside it. */
const NOTIFIED = 'pkg/mission_notified/';
const BYSTANDER = 'pkg/mission_bystander/';

test("a mission run's end is notified with the live mission's title while its window is not the active editor or VS Code is not focused, and Open mission reveals its window", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them, the run-end notice read from the mission windows.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
    notice: pane.runEndNotice(context),
  });
  const closeTerminal = (terminal: StubTerminal) => {
    for (const listener of [...closeListeners]) {
      listener(terminal);
    }
  };
  const until = async (condition: () => boolean, message: string) => {
    for (let attempt = 0; attempt < 400 && !condition(); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.ok(condition(), message);
  };
  try {
    const root = project(NOTIFIED, BYSTANDER);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    await pageAfter({ type: 'refresh' }, NOTIFIED);
    await pageAfter({ type: 'refresh' }, BYSTANDER);
    const notified = openWindow(NOTIFIED);
    const bystander = openWindow(BYSTANDER);

    const notice = pane.runEndNotice(context);
    assert.strictEqual(notice.title(NOTIFIED), 'A mission', "the title the session's live read read");
    assert.strictEqual(notice.title('pkg/mission_gone/'), undefined, 'none for a path no live mission stands at');
    assert.deepStrictEqual([notice.active(NOTIFIED), notice.active(BYSTANDER)], [false, true], 'the window opened last is the active editor');

    // Another mission's window is active: the end is notified, and Open mission reveals the run's mission's window.
    send({ type: 'runRecipe', mission: NOTIFIED, recipe: 'Review requirements', variant: 'default' });
    const first = created[created.length - 1];
    activate(bystander);
    notifications.length = 0;
    notificationChoice = runs.OPEN_MISSION_ACTION;
    const reveals = notified.reveals;
    fs.writeFileSync(first.endFile as string, '{"outcome": "finished", "line": null, "total": null, "skill": null}');
    await until(() => notifications.length > 0, 'the end is notified');
    assert.deepStrictEqual(notifications, ['A mission: Review requirements finished.']);
    await until(() => notified.active, "Open mission makes the mission's window the active editor");
    assert.strictEqual(notified.reveals, reveals + 1, 'by revealing the window already open');
    closeTerminal(first);

    // Its own window active in a focused VS Code: nothing is notified.
    notifications.length = 0;
    send({ type: 'runRecipe', mission: NOTIFIED, recipe: 'Review requirements', variant: 'default' });
    const watched = created[created.length - 1];
    activate(notified);
    fs.writeFileSync(watched.endFile as string, '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}');
    await until(() => !runs.runningMissions().includes(NOTIFIED), 'the run ends at its signal');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepStrictEqual(notifications, [], 'the person is plausibly looking at the mission page');
    closeTerminal(watched);

    // Its own window active while VS Code is not focused: notified.
    windowFocused = false;
    send({ type: 'runRecipe', mission: NOTIFIED, recipe: 'Review requirements', variant: 'default' });
    const unfocused = created[created.length - 1];
    fs.writeFileSync(unfocused.endFile as string, '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}');
    await until(() => notifications.length > 0, 'the end is notified while VS Code is not focused');
    assert.deepStrictEqual(notifications, ['A mission: Review requirements stopped at line 1 of 1 (review-mission-requirements).']);
    closeTerminal(unfocused);
  } finally {
    windowFocused = true;
    notificationChoice = undefined;
    // The listeners the later tests register while none stands, so they run as they would have.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

/** The mission of the last-run test, whose runs answer its questions. */
const REPORTED = 'pkg/mission_reported/';

test("what a mission's last run did is posted with every page and with the running missions once the run ended, its answers read from the commits made since its start, still posted after its window is closed and opened again and its terminal closed, and gone once the mission's next run starts", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them, git read for the runs' reports.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
    history: gitRunHistory,
  });
  try {
    const root = project(REPORTED);
    const questions = path.join(root, REPORTED, 'open_questions.xml');
    fs.writeFileSync(questions, ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    const answer = (subject: string, body: string) => {
      fs.appendFileSync(questions, '<!-- answered -->\n');
      git(root, 'add', '.');
      git(root, 'commit', '-q', '-m', subject, '-m', body);
    };
    answer('Recommendation-answer: Answered before the run', 'early — made before the run started');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    type Report = { mission: string; outcome: string; line?: number; total?: number; skill?: string; answered?: { title: string; answer: string }[] };
    type Posted = { running: string[]; lastRuns: Report[] };
    const reportIn = (posted: { lastRuns?: Report[] }) => (posted.lastRuns ?? []).filter((report) => report.mission === REPORTED);
    await pageAfter({ type: 'refresh' }, REPORTED);
    const next = async (act: () => void, fits?: (page: Posted) => boolean): Promise<Posted> => {
      const at = openWindow(REPORTED).posts.length;
      act();
      return (await windowPosted(REPORTED, 'page', at, fits && ((message) => fits(message as unknown as Posted)))) as unknown as Posted;
    };
    // The page a run's end signal posts, told from one an earlier end's re-read posts while the run still goes.
    const released = (page: Posted) => !page.running.includes(REPORTED);
    const closeTerminal = (terminal: StubTerminal) => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };

    const started = await next(() => send({ type: 'runRecipe', mission: REPORTED, recipe: 'Approve picks and review again', variant: 'default' }));
    const terminal = created[created.length - 1];
    assert.deepStrictEqual(reportIn(started), [], 'a run going posts no last run');
    // The run answers two questions once HEAD was noted at its start, and commits a review besides.
    await new Promise((resolve) => setTimeout(resolve, 300));
    answer('Recommendation-answer: Pane Layout', 'split — two panes side by side');
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${REPORTED}`);
    answer('Manual-answer: Data file format', 'Use CSV. JSON was set aside, since nothing reads it.');

    const at = openWindow(REPORTED).posts.length;
    const ended = await next(
      () => fs.writeFileSync(terminal.endFile as string, JSON.stringify({ outcome: 'stopped', line: 2, total: 3, skill: 'provide-alternatives-to-all-open-questions' })),
      released,
    );
    const expected: Report[] = [
      {
        mission: REPORTED,
        outcome: 'stopped',
        line: 2,
        total: 3,
        skill: 'provide-alternatives-to-all-open-questions',
        answered: [
          { title: 'Pane Layout', answer: 'split' },
          { title: 'Data file format', answer: 'Use CSV.' },
        ],
      },
    ];
    assert.ok(!ended.running.includes(REPORTED));
    assert.deepStrictEqual(reportIn(ended), expected, "the page is posted how the run ended and the questions it answered, the one answered before it left out");
    const running = (openWindow(REPORTED).posts.slice(at) as { type: string; lastRuns?: Report[] }[]).find((message) => message.type === 'running');
    assert.ok(running !== undefined, 'the running missions are posted at the end');
    assert.deepStrictEqual(reportIn(running), expected, 'with the report beside them');

    closeWindow(REPORTED);
    const reopened = (await windowPosted(REPORTED, 'page', (openWindow(REPORTED), 0))) as unknown as Posted;
    assert.deepStrictEqual(reportIn(reopened), expected, 'a window closed and opened again is posted the report');
    const closed = await next(() => closeTerminal(terminal));
    assert.deepStrictEqual(reportIn(closed), expected, "the terminal's close keeps it");

    const again = await next(() => send({ type: 'runRecipe', mission: REPORTED, recipe: 'Approve picks and review again', variant: 'default' }));
    assert.deepStrictEqual(reportIn(again), [], "the mission's next run clears it");
    const second = created[created.length - 1];
    const finished = await next(() => fs.writeFileSync(second.endFile as string, JSON.stringify({ outcome: 'finished', line: null, total: null, skill: null })), released);
    assert.deepStrictEqual(reportIn(finished), [{ mission: REPORTED, outcome: 'finished', answered: [] }], 'a run that answered nothing reports none');
    closeTerminal(second);
  } finally {
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

/** A mission whose task list and question document the watcher test changes. */
const OMEGA = 'pkg/mission_omega/';

test("the live read and its one watcher outlast every mission window, every debounced event re-read whatever is visible and shown in the next ready message's answer, which reads nothing afresh", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(OMEGA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; tasks: { remaining?: { title: string; brief: string }[] }; questions: { questions?: { id: string }[] } };
    const titles = (page: Page): string[] | undefined => page.tasks.remaining?.map((each) => each.title);
    const omegaAfter = async (message: unknown): Promise<Page> => {
      const page = (await pageAfter(message, OMEGA)) as unknown as Page;
      assert.strictEqual(page.path, OMEGA);
      return page;
    };
    const fire = (kind: keyof StubWatcher['listeners'], file: string) => {
      for (const listener of documentWatcher().listeners[kind]) {
        listener({ fsPath: path.join(root, OMEGA, file) });
      }
    };
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const livePosted = (from: number) => posted.slice(from).filter((message) => ['page', 'liveFailure', 'notLive'].includes((message as { type?: string }).type ?? ''));

    assert.deepStrictEqual(titles(await omegaAfter({ type: 'refresh' })), []);
    const watcher = documentWatcher();
    const count = watchers.filter((each) => each.pattern === WATCHED_PATTERN).length;
    assert.strictEqual(watcher.disposed, false);

    // A change no event reports is not shown: a ready message is answered from the current read.
    fs.writeFileSync(path.join(root, OMEGA, 'TASKS_TODO.md'), '# TASKS TODO\n\n## First task\n\nA brief.\n\n---\n');
    assert.deepStrictEqual(titles(await omegaAfter({ type: 'ready', mission: OMEGA })), [], 'a ready message reads nothing afresh');

    // Every mission window is closed: the watcher stays, and its event is re-read with no window to post to.
    for (const mission of [...windowOf.keys()]) {
      closeWindow(mission);
    }
    assert.deepStrictEqual(pane.openMissionWindows(), [], 'no mission window is open');
    assert.strictEqual(watcher.disposed, false, "the watcher survives the windows' disposal");
    assert.deepStrictEqual(
      [watcher.listeners.create.length, watcher.listeners.change.length, watcher.listeners.delete.length],
      [1, 1, 1],
      'its listeners stay registered',
    );
    let from = posted.length;
    fire('change', 'TASKS_TODO.md');
    await wait(1500);
    assert.deepStrictEqual(livePosted(from), [], 'nothing is posted while no window is open');
    assert.deepStrictEqual(titles(await omegaAfter({ type: 'ready', mission: OMEGA })), ['First task'], "the reopened window's ready message is answered with the re-read the event caused");
    assert.strictEqual(watchers.filter((each) => each.pattern === WATCHED_PATTERN).length, count, 'reopening a window creates no second watcher');

    // The window is hidden: an event is re-read all the same, and shown by the ready message the page posts when shown.
    const shownPane = openWindow(OMEGA);
    shownPane.visible = false;
    fs.writeFileSync(
      path.join(root, OMEGA, 'open_questions.xml'),
      '<open-questions>\n  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n  </open-question>\n</open-questions>\n',
    );
    from = posted.length;
    fire('change', 'open_questions.xml');
    await wait(1500);
    assert.deepStrictEqual(livePosted(from), [], 'nothing is posted to a hidden window');
    shownPane.visible = true;
    const shown = await omegaAfter({ type: 'ready', mission: OMEGA });
    assert.deepStrictEqual(shown.questions.questions?.map((each) => each.id), ['Pane Layout'], 'an event during a hidden pane shows in its next ready answer');
    assert.deepStrictEqual(shown.tasks.remaining, [{ title: 'First task', brief: 'A brief.' }]);
    assert.strictEqual(watcher.disposed, false);
  } finally {
    process.env.HOME = home;
  }
});

/** A mission whose review commits the git-state test makes outside the extension's runs. */
const GIT_STATE = 'pkg/mission_git_state/';

test("a commit made outside the extension's runs re-reads everything through the debounce, the git directory watched beside the mission documents for HEAD, packed-refs, and the branch refs only", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(GIT_STATE);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; step?: string; additionalRounds?: number };
    const first = (await pageAfter({ type: 'refresh' }, GIT_STATE)) as unknown as Page;
    assert.strictEqual(first.step, 'first-review', 'no review commit is held yet');

    const gitDir = path.join(root, '.git');
    const deadline = Date.now() + 5000;
    while (!watchers.some((each) => each.base === gitDir && !each.disposed) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const own = watchers.filter((each) => each.base === gitDir && !each.disposed);
    assert.deepStrictEqual(
      own.map((each) => each.pattern),
      [GIT_WATCHED_PATTERN],
      'one watcher over the git directory, covering HEAD, packed-refs, and the branch refs',
    );
    const gitWatcher = own[0];
    assert.deepStrictEqual(
      [gitWatcher.listeners.create.length, gitWatcher.listeners.change.length, gitWatcher.listeners.delete.length],
      [1, 1, 1],
      'it listens to every kind of event',
    );
    assert.strictEqual(documentWatcher().base, root, 'the mission documents stay watched beside it');

    const fire = (kind: keyof StubWatcher['listeners'], ...file: string[]) => {
      for (const listener of gitWatcher.listeners[kind]) {
        listener({ fsPath: path.join(gitDir, ...file) });
      }
    };
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const window = openWindow(GIT_STATE);
    const pagesFrom = (from: number) => window.posts.slice(from).filter((message) => message.type === 'page');

    // A review commit made by hand: no mission document changes, only git state.
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${GIT_STATE}`);
    let from = window.posts.length;
    fire('create', 'refs', 'heads', 'main.lock');
    fire('change', 'index');
    fire('change', 'refs', 'remotes', 'origin', 'main');
    fire('create', 'objects', 'ab', 'cdef');
    await wait(1000);
    assert.deepStrictEqual(pagesFrom(from), [], 'a lock file, the index, a remote ref, or an object re-reads nothing');

    fire('change', 'refs', 'heads', 'main');
    fire('change', 'HEAD');
    fire('change', 'packed-refs');
    const posted = await windowPosted(GIT_STATE, 'page', from);
    assert.strictEqual((posted.mission as Page).step, 'derive', 'the burst re-reads the review count, so the next step moves on');
    await wait(1000);
    assert.strictEqual(pagesFrom(from).length, 1, 'the burst is debounced into one re-read');

    // Two more by hand: the full re-read counts them as additional rounds.
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${GIT_STATE}`);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${GIT_STATE}`);
    from = window.posts.length;
    fire('delete', 'HEAD');
    const again = await windowPosted(GIT_STATE, 'page', from);
    assert.strictEqual((again.mission as Page).additionalRounds, 2, 'the review-round count is read afresh');
  } finally {
    process.env.HOME = home;
  }
});

/** Two missions in one scope, whose notices of what would stop a run the stops test reads. */
const STOP_HOLDER = 'pkg/mission_stop_holder/';
const STOP_WAITER = 'pkg/mission_stop_waiter/';

test("a mission's page is posted what would stop a run of it, read afresh with its other facts on every re-read: its mission files' changes on a document event, the scope gate on a commit", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(STOP_HOLDER, STOP_WAITER);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; stops?: unknown; hold?: string };
    const first = (await pageAfter({ type: 'refresh' }, STOP_WAITER)) as unknown as Page;
    assert.deepStrictEqual(first.stops, { gate: { state: 'free' }, changes: [] }, 'nothing would stop a run of a fresh mission');
    assert.strictEqual(first.hold, 'Will hold pkg/ once started', 'a defined mission is posted the directory it will hold, the parent of its path');
    const unstarted = (await pageAfter({ type: 'ready', mission: STOP_HOLDER }, STOP_HOLDER)) as unknown as Page;
    assert.strictEqual(unstarted.hold, 'Will hold pkg/ once started');

    const gitDir = path.join(root, '.git');
    const deadline = Date.now() + 5000;
    while (!watchers.some((each) => each.base === gitDir && !each.disposed) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const gitWatcher = watchers.filter((each) => each.base === gitDir && !each.disposed)[0];
    assert.ok(gitWatcher !== undefined, 'the git state is watched');
    const window = openWindow(STOP_WAITER);

    // A hand edit of the waiting mission's requirements: the document event re-reads its changes.
    fs.writeFileSync(path.join(root, STOP_WAITER, 'requirements.md'), '# A mission\n\n## Goal\n\nAn edited goal.\n');
    let from = window.posts.length;
    for (const listener of documentWatcher().listeners.change) {
      listener({ fsPath: path.join(root, STOP_WAITER, 'requirements.md') });
    }
    const dirty = (await windowPosted(STOP_WAITER, 'page', from)).mission as Page;
    assert.deepStrictEqual(dirty.stops, { gate: { state: 'free' }, changes: [` M ${STOP_WAITER}requirements.md`] }, 'the uncommitted change is read with the documents');

    // The edit committed and the sibling started by hand: the commit's full re-read reads the gate held and the files clean.
    git(root, 'add', `${STOP_WAITER}requirements.md`);
    git(root, 'commit', '-q', '-m', 'Goal-revision: by hand');
    fs.writeFileSync(path.join(root, STOP_HOLDER, 'TASKS_TODO.md'), '# TASKS TODO\n\n## A task\n\nA brief.\n\n---\n');
    git(root, 'add', `${STOP_HOLDER}TASKS_TODO.md`);
    git(root, 'commit', '-q', '-m', `Task-derivation: ${STOP_HOLDER}`);
    from = window.posts.length;
    for (const listener of gitWatcher.listeners.change) {
      listener({ fsPath: path.join(gitDir, 'HEAD') });
    }
    const held = (await windowPosted(STOP_WAITER, 'page', from)).mission as Page;
    assert.deepStrictEqual(held.stops, { gate: { state: 'held', holders: [STOP_HOLDER] }, changes: [] }, 'the started sibling holds the scope and the committed files hold no change');
    const holder = (await pageAfter({ type: 'ready', mission: STOP_HOLDER }, STOP_HOLDER)) as unknown as Page;
    assert.deepStrictEqual(holder.stops, { gate: { state: 'free' }, changes: [] }, 'the holder itself is not held by a defined sibling');
    assert.strictEqual(held.hold, 'Will hold pkg/ once started', 'the waiter, still defined, keeps the future hold');
    assert.strictEqual(holder.hold, 'Holds pkg/', 'the statement switches to the hold in force once the live read reads the mission started');
  } finally {
    process.env.HOME = home;
  }
});

/** The mission whose completed tasks the completed-tasks test reads. */
const DONE_MISSION = 'pkg/mission_done/';

/** The mission whose completed task's commit link the commit-link test clicks. */
const LINKED_MISSION = 'pkg/mission_linked/';

test("a mission's page is posted its completed tasks, each with its verified bar, as the missions tool's tasks --with-body prints them, read afresh on a commit", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(DONE_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    fs.writeFileSync(path.join(root, DONE_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n\n## A task\n\nA brief.\n\n---\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Task-derivation: ${DONE_MISSION}`);
    type Page = { path: string; completed?: { state: string; tasks?: { hash: string; date: string; mission: string; title: string; bar: string }[] } };
    const first = (await pageAfter({ type: 'refresh' }, DONE_MISSION)) as unknown as Page;
    assert.deepStrictEqual(first.completed, { state: 'read', tasks: [] }, 'no task of a fresh mission is completed');

    const gitDir = path.join(root, '.git');
    const deadline = Date.now() + 5000;
    while (!watchers.some((each) => each.base === gitDir && !each.disposed) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const gitWatcher = watchers.filter((each) => each.base === gitDir && !each.disposed)[0];
    assert.ok(gitWatcher !== undefined, 'the git state is watched');
    const window = openWindow(DONE_MISSION);

    // The task completed and committed with its bar as the body: the commit's re-read posts it completed.
    fs.writeFileSync(path.join(root, DONE_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', `${DONE_MISSION}TASKS_TODO.md`);
    git(root, 'commit', '-q', '-m', 'Task-completion: A task\n\n- The `first` criterion\n- Another criterion');
    const from = window.posts.length;
    for (const listener of gitWatcher.listeners.change) {
      listener({ fsPath: path.join(gitDir, 'HEAD') });
    }
    const done = (await windowPosted(DONE_MISSION, 'page', from)).mission as Page;
    assert.strictEqual(done.completed?.state, 'read');
    assert.deepStrictEqual(
      done.completed?.tasks?.map(({ mission, title, bar }) => ({ mission, title, bar })),
      [{ mission: DONE_MISSION, title: 'A task', bar: '- The `first` criterion\n- Another criterion' }],
    );
    assert.match(done.completed?.tasks?.[0].hash ?? '', /^[0-9a-f]{7,}$/, "the commit's hash is posted with it");
  } finally {
    process.env.HOME = home;
  }
});

test("a click on a completed task's commit link opens that commit, as the extension's commit documents serve it, with the diff language in an editor tab, while a hash the page was not posted opens nothing", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(LINKED_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    fs.writeFileSync(path.join(root, LINKED_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n\n## A task\n\nA brief.\n\n---\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Task-derivation: ${LINKED_MISSION}`);
    fs.writeFileSync(path.join(root, LINKED_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Task-completion: A task\n\n- The criterion');
    type Page = { completed?: { state: string; tasks?: { hash: string }[] } };
    const page = (await pageAfter({ type: 'refresh' }, LINKED_MISSION)) as unknown as Page;
    const hash = page.completed?.tasks?.[0]?.hash;
    assert.ok(hash !== undefined, 'the completed task is posted with its hash');

    shownDocuments.length = 0;
    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: LINKED_MISSION, hash: 'abcdef0' });
    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: 'pkg/mission_other/', hash });
    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: LINKED_MISSION, hash: ['abc'] });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.strictEqual(shownDocuments.length, 0, 'a hash not posted, or another mission, opens nothing');

    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: LINKED_MISSION, hash });
    for (let attempt = 0; attempt < 200 && shownDocuments.length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.strictEqual(shownDocuments.length, 1, 'the commit opens in one editor tab');
    const [{ document, options }] = shownDocuments;
    assert.deepStrictEqual(document, { uri: { scheme: 'gurita-commit', path: `/${hash}.diff`, query: root }, languageId: 'diff' });
    assert.deepStrictEqual(options, { preview: false });
    const commitDocuments = require('../commitDocuments') as typeof import('../commitDocuments');
    const content = await commitDocuments.commitContent(document.uri);
    assert.strictEqual(
      content,
      execFileSync('git', ['show', hash], { cwd: root, encoding: 'utf8' }),
      "the document the link opens holds the commit as git show prints it",
    );
    assert.match(content, /^-## A task$/m, 'the brief among its removed lines');
    assert.match(content, /^    - The criterion$/m, 'the verified bar as its body');
  } finally {
    process.env.HOME = home;
  }
});

/** The mission whose remaining tasks' assignments the assignment tests read. */
const ASSIGN_MISSION = 'pkg/mission_assigned/';

/** One remaining task's assignment as a page is posted it. */
interface PostedAssignment {
  title: string;
  state: string;
  assignment?: { harness: string; model: string; effort: string; source: string };
  earlierBrief?: boolean;
}

/** The assignments the page `page` is posted, one row per remaining task: its title with its harness, model, effort, and source, a pick on an earlier brief so marked, or its state. */
function assignmentRows(page: Record<string, unknown>): string[] {
  const part = page.assignments as { state: string; tasks: PostedAssignment[] } | undefined;
  assert.strictEqual(part?.state, 'read', JSON.stringify(part));
  return part.tasks.map((each) =>
    each.state === 'assigned' && each.assignment !== undefined
      ? `${each.title}: ${each.assignment.harness} ${each.assignment.model} ${each.assignment.effort} by ${each.assignment.source}${each.earlierBrief ? ', earlier brief' : ''}`
      : `${each.title}: ${each.state}`,
  );
}

/** Writes `briefs`, by title, as the task list of the mission at `mission` in the project at `root`, and commits it. */
function writeTasks(root: string, mission: string, briefs: Record<string, string>): void {
  fs.writeFileSync(
    path.join(root, mission, 'TASKS_TODO.md'),
    `# TASKS TODO\n\n${Object.entries(briefs)
      .map(([title, brief]) => `## ${title}\n\n${brief}\n\n---\n`)
      .join('\n')}`,
  );
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', `Task-derivation: ${mission}`);
}

test("a mission's page is posted each remaining task's assignment as it reads now, its pick, else its kept auto-assign result, else the default, and again whenever a pick, a kept result, the default, a harness switch, or a list changes", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(ASSIGN_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const briefs = {
      'Picked Task': 'Picked on its live brief.',
      'Earlier Brief Task': 'The brief as it now reads.',
      'Auto Task': 'Auto-assigned on its live brief.',
      'Changed Brief Task': 'The brief changed since its result.',
      'Followed Task': 'Completed once since its pick.',
      'Default Task': 'Neither picked nor auto-assigned.',
    };
    writeTasks(root, ASSIGN_MISSION, briefs);
    // A completion of Followed Task committed after the moment its pick was made, so that pick no longer applies.
    fs.appendFileSync(path.join(root, ASSIGN_MISSION, 'requirements.md'), '\nA later line.\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Task-completion: Followed Task\n\n- A criterion');

    const storage = context.workspaceState;
    const replaced = { harness: 'claude', model: 'opus', effort: 'high', source: 'default' } as const;
    await savePick(storage, ASSIGN_MISSION, makeSavedPick({ title: 'Picked Task', brief: briefs['Picked Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date()));
    await savePick(
      storage,
      ASSIGN_MISSION,
      makeSavedPick({ title: 'Earlier Brief Task', brief: 'The brief as it stood when picked.' }, { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, replaced, new Date()),
    );
    await savePick(
      storage,
      ASSIGN_MISSION,
      makeSavedPick({ title: 'Followed Task', brief: briefs['Followed Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date('2020-01-01T00:00:00Z')),
    );
    await savePick(storage, 'pkg/mission_other/', makeSavedPick({ title: 'Default Task', brief: briefs['Default Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date()));
    await keepResult(storage, ASSIGN_MISSION, 'Auto Task', makeKeptResult({ harness: 'claude', model: 'fable', effort: 'medium' }, briefs['Auto Task']));
    await keepResult(storage, ASSIGN_MISSION, 'Changed Brief Task', makeKeptResult({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'The brief it was named for.'));

    const first = await pageAfter({ type: 'refresh' }, ASSIGN_MISSION);
    assert.deepStrictEqual(
      assignmentRows(first),
      [
        'Picked Task: codex gpt-6-luna high by pick',
        'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
        'Auto Task: claude fable medium by auto-assign',
        'Changed Brief Task: claude opus high by default',
        'Followed Task: claude opus high by default',
        'Default Task: claude opus high by default',
      ],
      "each task takes its pick, else its kept result on its live brief, else the shipped default; a pick a completion commit follows, a result named for another brief, and another mission's pick give nothing",
    );
    assert.deepStrictEqual(
      (first.tasks as { remaining: { title: string }[] }).remaining.map((task) => task.title),
      Object.keys(briefs),
      'the assignments stand in the order of the remaining tasks',
    );
    assert.ok(
      (workspaceState.get(SAVED_PICKS_KEY) as Record<string, Record<string, unknown>>)[ASSIGN_MISSION]['Followed Task'] !== undefined,
      'the pick a commit follows stays stored',
    );

    showSettings();
    /** Waits until the window is posted its page again after `act`, and returns its assignment rows. */
    const rowsAfter = async (act: () => unknown): Promise<string[]> => {
      const from = openWindow(ASSIGN_MISSION).posts.length;
      await act();
      return assignmentRows((await windowPosted(ASSIGN_MISSION, 'page', from)).mission as Record<string, unknown>);
    };

    // A pick saved: the writer tells the windows, and the task takes it at once.
    let rows = await rowsAfter(async () => {
      await savePick(storage, ASSIGN_MISSION, makeSavedPick({ title: 'Default Task', brief: briefs['Default Task'] }, { harness: 'claude', model: 'sonnet', effort: 'xhigh' }, replaced, new Date()));
      await pane.assignmentsChanged(context);
    });
    assert.strictEqual(rows[5], 'Default Task: claude sonnet xhigh by pick', 'a pick saved shows at once');

    // A result kept on the live brief.
    rows = await rowsAfter(async () => {
      await keepResult(storage, ASSIGN_MISSION, 'Changed Brief Task', makeKeptResult({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, briefs['Changed Brief Task']));
      await pane.assignmentsChanged(context);
    });
    assert.strictEqual(rows[3], 'Changed Brief Task: codex gpt-6-luna high by auto-assign', 'a result kept shows at once, with no mark');

    // The pick removed: the task falls back to the default.
    rows = await rowsAfter(async () => {
      await removeSavedPick(storage, ASSIGN_MISSION, 'Default Task');
      await pane.assignmentsChanged(context);
    });
    assert.strictEqual(rows[5], 'Default Task: claude opus high by default', 'a pick removed leaves the task to the default');

    // The default picked in the Settings window.
    rows = await rowsAfter(() => send({ type: 'pickDefaultAssignment', kind: 'effort', value: 'xhigh' }));
    assert.deepStrictEqual(
      rows,
      [
        'Picked Task: codex gpt-6-luna high by pick',
        'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
        'Auto Task: claude fable medium by auto-assign',
        'Changed Brief Task: codex gpt-6-luna high by auto-assign',
        'Followed Task: claude opus xhigh by default',
        'Default Task: claude opus xhigh by default',
      ],
      'every task on the default takes the one picked',
    );

    // Codex disabled: its pick and its result are passed over for the default, and stay stored.
    const storedPicks = JSON.stringify(workspaceState.get(SAVED_PICKS_KEY));
    const storedResults = JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY));
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'codex', enabled: false }));
    assert.deepStrictEqual(rows.slice(0, 4), [
      'Picked Task: claude opus xhigh by default',
      'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
      'Auto Task: claude fable medium by auto-assign',
      'Changed Brief Task: claude opus xhigh by default',
    ]);
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), storedPicks, 'the pick passed over is not deleted');
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), storedResults, 'nor the result');
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'codex', enabled: true }));
    assert.deepStrictEqual(rows.slice(0, 4), [
      'Picked Task: codex gpt-6-luna high by pick',
      'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
      'Auto Task: claude fable medium by auto-assign',
      'Changed Brief Task: codex gpt-6-luna high by auto-assign',
    ], 'enabled again, the stored pick and result apply again');

    // A model removed from its list: the result naming it falls to the default, and comes back with it.
    rows = await rowsAfter(() => send({ type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'fable' }));
    assert.strictEqual(rows[2], 'Auto Task: claude opus xhigh by default', 'a result naming a model its list no longer holds is passed over');
    typedValues.push('fable');
    rows = await rowsAfter(() => send({ type: 'addHarnessValue', harness: 'claude', kind: 'model' }));
    assert.strictEqual(rows[2], 'Auto Task: claude fable medium by auto-assign', 'the model back in the list, the result applies again');
    rows = await rowsAfter(() => send({ type: 'removeHarnessValue', harness: 'antigravity', kind: 'effort', value: 'high' }));
    assert.strictEqual(rows[1], 'Earlier Brief Task: claude opus xhigh by default', 'a pick naming an effort its list no longer holds is passed over');
    typedValues.push('high');
    rows = await rowsAfter(() => send({ type: 'addHarnessValue', harness: 'antigravity', kind: 'effort' }));
    assert.strictEqual(rows[1], 'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief');

    // The default's harness disabled: a task with no pick or result left to apply has nothing to fall to.
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'claude', enabled: false }));
    assert.deepStrictEqual(rows, [
      'Picked Task: codex gpt-6-luna high by pick',
      'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
      'Auto Task: unassigned',
      'Changed Brief Task: codex gpt-6-luna high by auto-assign',
      'Followed Task: unassigned',
      'Default Task: unassigned',
    ]);
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'claude', enabled: true }));
    assert.strictEqual(rows[4], 'Followed Task: claude opus xhigh by default');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

test("a mission's page is posted the cause its assignments could not be read, and none while its task list does not read", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(ASSIGN_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    writeTasks(root, ASSIGN_MISSION, { 'One Task': 'Its brief.' });
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({ defaultAssignment: { harness: 'claude-desktop', model: 'opus', effort: 'high' } }));
    const failed = (await pageAfter({ type: 'refresh' }, ASSIGN_MISSION)).assignments as { state: string; cause: string };
    assert.strictEqual(failed.state, 'failed', 'a default not in its form is not read');
    assert.match(failed.cause, /"harness" is not claude, antigravity, or codex/);

    fs.rmSync(store);
    assert.deepStrictEqual(assignmentRows(await pageAfter({ type: 'refresh' }, ASSIGN_MISSION)), ['One Task: claude opus high by default'], 'the store read again, the assignments read');
    fs.writeFileSync(path.join(root, ASSIGN_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n\n<<<<<<< ours\n## One Task\n=======\n## Two Task\n>>>>>>> theirs\n');
    const unread = await pageAfter({ type: 'refresh' }, ASSIGN_MISSION);
    assert.strictEqual((unread.tasks as { state: string }).state, 'failed');
    assert.ok(!('assignments' in unread), 'a task list that does not read is posted no assignments');
  } finally {
    process.env.HOME = home;
  }
});

/** A saved pick as `workspaceState` holds it. */
interface StoredPick {
  title: string;
  brief: string;
  harness: string;
  model: string;
  effort: string;
  replaced: { harness: string; model: string; effort: string; source: string };
  pickedAt: string;
}

/** The picks `workspaceState` holds for the mission at `mission`, by title. */
function storedPicksOf(mission: string): Record<string, StoredPick> {
  return ((workspaceState.get(SAVED_PICKS_KEY) ?? {}) as Record<string, Record<string, StoredPick>>)[mission] ?? {};
}

/** The titles of the remaining tasks the page `page` is posted as carrying a pick. */
function carrying(page: Record<string, unknown>): string[] {
  const part = page.assignments as { tasks: { title: string; carriesPick: boolean }[] };
  return part.tasks.filter((each) => each.carriesPick).map((each) => each.title);
}

test("a pick in a remaining task's pick control is saved at once as its pick, holding everything a saved pick holds, and stands over its kept result and the default; a second pick replaces it, keeping the assignment the first replaced; and a removal deletes that one pick, the task falling to its kept result or the default", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(ASSIGN_MISSION, 'pkg/mission_other/');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const briefs = {
      'Auto Task': 'Auto-assigned on its live brief.',
      'Default Task': 'Neither picked nor auto-assigned.',
      'Kept Task': 'Auto-assigned too.',
    };
    writeTasks(root, ASSIGN_MISSION, briefs);
    const storage = context.workspaceState;
    await keepResult(storage, ASSIGN_MISSION, 'Auto Task', makeKeptResult({ harness: 'claude', model: 'fable', effort: 'medium' }, briefs['Auto Task']));
    await keepResult(storage, ASSIGN_MISSION, 'Kept Task', makeKeptResult({ harness: 'antigravity', model: 'gemini-4-argon', effort: 'medium' }, briefs['Kept Task']));
    const results = JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY));

    const first = await pageAfter({ type: 'refresh' }, ASSIGN_MISSION);
    assert.deepStrictEqual(assignmentRows(first), [
      'Auto Task: claude fable medium by auto-assign',
      'Default Task: claude opus high by default',
      'Kept Task: antigravity gemini-4-argon medium by auto-assign',
    ]);
    const part = first.assignments as { offer: { harness: string; models: string[]; efforts: string[] }[]; defaultAssignment: unknown };
    assert.deepStrictEqual(
      part.offer,
      [
        { harness: 'claude', models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
        { harness: 'antigravity', models: ['claude-opus-5-5', 'gemini-4-argon'], efforts: ['high', 'medium'] },
        { harness: 'codex', models: ['gpt-6-luna'], efforts: ['high'] },
      ],
      'each pick control offers the enabled Claude Code, Antigravity, and Codex, never Claude Desktop, with their whole lists',
    );
    assert.deepStrictEqual(part.defaultAssignment, { harness: 'claude', model: 'opus', effort: 'high' }, 'and the default standing, which an unassigned row stands on');
    assert.deepStrictEqual(carrying(first), [], 'no task carries a pick yet');

    // A harness picked on a row standing on its kept result: saved at once, asking nothing.
    const boxes = inputBoxes.length;
    const panelsAnswered = inputPanels.length;
    notifications.length = 0;
    const before = Date.now();
    const picked = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'harness', value: 'codex' }, ASSIGN_MISSION);
    const after = Date.now();
    assert.deepStrictEqual(
      assignmentRows(picked),
      ['Auto Task: codex gpt-6-luna high by pick', 'Default Task: claude opus high by default', 'Kept Task: antigravity gemini-4-argon medium by auto-assign'],
      "the pick stands over the task's kept result at once, Codex's first model taken and its effort kept where listed, otherwise its first",
    );
    assert.deepStrictEqual(carrying(picked), ['Auto Task'], 'the task now carries a pick');
    const saved = storedPicksOf(ASSIGN_MISSION)['Auto Task'];
    assert.deepStrictEqual(
      { ...saved, pickedAt: undefined },
      {
        title: 'Auto Task',
        brief: briefs['Auto Task'],
        harness: 'codex',
        model: 'gpt-6-luna',
        effort: 'high',
        replaced: { harness: 'claude', model: 'fable', effort: 'medium', source: 'auto-assign' },
        pickedAt: undefined,
      },
      'the saved pick holds the title and the live brief, the values picked, and the kept result it replaced with its source',
    );
    assert.match(saved.pickedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'and the moment it was made, as an ISO 8601 UTC timestamp');
    assert.ok(Date.parse(saved.pickedAt) >= before && Date.parse(saved.pickedAt) <= after, 'taken when the pick was made');
    assert.strictEqual(inputBoxes.length, boxes, 'no input box asks anything');
    assert.strictEqual(inputPanels.length, panelsAnswered, 'nor any input panel');
    assert.deepStrictEqual(notifications, [], 'nor any notification');
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), results, 'the kept result stays as it was');

    // A second pick replaces the first, keeping the assignment the first replaced.
    await new Promise((resolve) => setTimeout(resolve, 5));
    let page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'harness', value: 'claude' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[0], 'Auto Task: claude fable high by pick');
    const second = storedPicksOf(ASSIGN_MISSION)['Auto Task'];
    assert.deepStrictEqual(
      second.replaced,
      { harness: 'claude', model: 'fable', effort: 'medium', source: 'auto-assign' },
      'the second pick records the assignment the first replaced, not the first pick',
    );
    assert.ok(Date.parse(second.pickedAt) > Date.parse(saved.pickedAt), 'with the moment of the second pick');
    assert.deepStrictEqual(Object.keys(storedPicksOf(ASSIGN_MISSION)), ['Auto Task'], 'it replaces the first in its place');
    page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'model', value: 'sonnet' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[0], 'Auto Task: claude sonnet high by pick', 'a model pick changes the model alone');
    page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'effort', value: 'medium' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[0], 'Auto Task: claude sonnet medium by pick', 'an effort pick the effort alone, any combination the lists hold taken');
    assert.deepStrictEqual(storedPicksOf(ASSIGN_MISSION)['Auto Task'].replaced, { harness: 'claude', model: 'fable', effort: 'medium', source: 'auto-assign' });

    // A pick on a row standing on the default records the default it replaced.
    page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind: 'effort', value: 'xhigh' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[1], 'Default Task: claude opus xhigh by pick');
    assert.deepStrictEqual(storedPicksOf(ASSIGN_MISSION)['Default Task'].replaced, { harness: 'claude', model: 'opus', effort: 'high', source: 'default' });
    assert.deepStrictEqual(carrying(page), ['Auto Task', 'Default Task']);

    // A pick the row does not offer, or one changing nothing, saves nothing.
    const stored = JSON.stringify(workspaceState.get(SAVED_PICKS_KEY));
    for (const [kind, value] of [
      ['harness', 'claude-desktop'],
      ['harness', 'claude'],
      ['model', 'gpt-6-luna'],
      ['effort', 'low'],
      ['effort', 'xhigh'],
    ]) {
      await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind, value }, ASSIGN_MISSION);
      assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), stored, `a ${kind} pick of ${value} saves nothing`);
    }
    for (const message of [
      { type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind: 'brief', value: 'opus' },
      { type: 'pickTask', mission: ASSIGN_MISSION, title: 'No Such Task', kind: 'model', value: 'opus' },
      { type: 'pickTask', mission: 'pkg/mission_other/', title: 'Default Task', kind: 'model', value: 'opus' },
      { type: 'removePick', mission: ASSIGN_MISSION, title: 'Kept Task' },
      { type: 'removePick', mission: 'pkg/mission_other/', title: 'Auto Task' },
    ]) {
      sendFrom(ASSIGN_MISSION, message);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), stored, 'another kind, a title not posted, another mission, or a task carrying no pick changes nothing');
    assert.deepStrictEqual(notifications, []);

    // A disabled harness is not offered, and a pick of it saves nothing.
    showSettings();
    page = await pageAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false }, ASSIGN_MISSION);
    assert.deepStrictEqual(
      (page.assignments as { offer: { harness: string }[] }).offer.map((each) => each.harness),
      ['claude', 'codex'],
      'a disabled harness is left out of the offer',
    );
    await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind: 'harness', value: 'antigravity' }, ASSIGN_MISSION);
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), stored, 'a pick of a disabled harness saves nothing');
    await pageAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true }, ASSIGN_MISSION);

    // A removal deletes that one pick: the task falls to its kept result, another keeps its pick.
    page = await pageAfter({ type: 'removePick', mission: ASSIGN_MISSION, title: 'Auto Task' }, ASSIGN_MISSION);
    assert.deepStrictEqual(assignmentRows(page), [
      'Auto Task: claude fable medium by auto-assign',
      'Default Task: claude opus xhigh by pick',
      'Kept Task: antigravity gemini-4-argon medium by auto-assign',
    ], 'the task falls at once to its kept result, every other task as it stood');
    assert.deepStrictEqual(Object.keys(storedPicksOf(ASSIGN_MISSION)), ['Default Task'], 'that one pick is deleted, leaving no trace');
    assert.deepStrictEqual(carrying(page), ['Default Task']);
    page = await pageAfter({ type: 'removePick', mission: ASSIGN_MISSION, title: 'Default Task' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[1], 'Default Task: claude opus high by default', 'with no kept result the task falls to the default');
    assert.deepStrictEqual(workspaceState.get(SAVED_PICKS_KEY), {}, 'no pick is left stored');
    assert.deepStrictEqual(carrying(page), []);
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), results, 'the kept results stay as they were');

    // A pick passed over for a disabled harness is still carried, and can be removed.
    await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Kept Task', kind: 'harness', value: 'codex' }, ASSIGN_MISSION);
    page = await pageAfter({ type: 'setHarnessEnabled', harness: 'codex', enabled: false }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[2], 'Kept Task: antigravity gemini-4-argon medium by auto-assign', 'the pick is passed over');
    assert.deepStrictEqual(carrying(page), ['Kept Task'], 'but still carried');
    page = await pageAfter({ type: 'removePick', mission: ASSIGN_MISSION, title: 'Kept Task' }, ASSIGN_MISSION);
    assert.deepStrictEqual(workspaceState.get(SAVED_PICKS_KEY), {});
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

/** Missions no earlier test holds a run for, each starting at most one run in the input panel test. */
const ANSWERED = 'pkg/mission_answered/';
const ISSUED = 'mission_issued/';
const NOTED = 'pkg/mission_noted/';
const BY_HAND = 'mission_by_hand/';

const TASK_RUN_MISSION = 'pkg/mission_task_run/';

test("a click on Complete tasks starts the task run: one runner loop for the mission at the project root, handed every remaining task's assignment, its pick, else its kept result, else the default, and the default, on its command line alone", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(TASK_RUN_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      // The extension's activation registers the listener that clears a run's note once its terminal closes.
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({ defaultAssignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' } }));
    const briefs = {
      'Picked Task': 'Picked by hand.',
      'Auto Task': 'Auto-assigned on its live brief.',
      'Picked Over Kept Task': 'Picked and auto-assigned both.',
      'Changed Brief Task': 'The brief changed since its result.',
      'Default Task': 'Neither picked nor auto-assigned.',
    };
    writeTasks(root, TASK_RUN_MISSION, briefs);
    const storage = context.workspaceState;
    const replaced = { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high', source: 'default' } as const;
    await savePick(storage, TASK_RUN_MISSION, makeSavedPick({ title: 'Picked Task', brief: briefs['Picked Task'] }, { harness: 'claude', model: 'fable', effort: 'xhigh' }, replaced, new Date()));
    await savePick(
      storage,
      TASK_RUN_MISSION,
      makeSavedPick({ title: 'Picked Over Kept Task', brief: briefs['Picked Over Kept Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date()),
    );
    await keepResult(storage, TASK_RUN_MISSION, 'Picked Over Kept Task', makeKeptResult({ harness: 'claude', model: 'sonnet', effort: 'medium' }, briefs['Picked Over Kept Task']));
    await keepResult(storage, TASK_RUN_MISSION, 'Auto Task', makeKeptResult({ harness: 'claude', model: 'opus', effort: 'xhigh' }, briefs['Auto Task']));
    await keepResult(storage, TASK_RUN_MISSION, 'Changed Brief Task', makeKeptResult({ harness: 'claude', model: 'fable', effort: 'medium' }, 'The brief it was named for.'));

    /** The runner as the stub's extension package holds it, which every run's terminal starts. */
    const RUNNER = context.asAbsolutePath('runner.py');
    const page = await pageAfter({ type: 'refresh' }, TASK_RUN_MISSION);
    assert.strictEqual(page.step, 'execute');
    const description = 'Complete every remaining task one by one, each in a session of its own under its assignment, committing each with its verified bar.';
    assert.deepStrictEqual(
      (page.recipes as { recipes: unknown[] }).recipes,
      [{ kind: 'taskRun', name: 'Complete tasks', group: 'shipped', description, variants: [{ name: 'default', own: false }], selected: 0, primary: true }],
      'the page filling execute tasks draws Complete tasks as the task run, with its description and no variant of its own to pick, marked as the one primary button',
    );
    const rows = [
      'Picked Task: claude fable xhigh by pick',
      'Auto Task: claude opus xhigh by auto-assign',
      'Picked Over Kept Task: codex gpt-6-luna high by pick',
      'Changed Brief Task: antigravity claude-opus-5-5 high by default',
      'Default Task: antigravity claude-opus-5-5 high by default',
    ];
    assert.deepStrictEqual(assignmentRows(page), rows);

    const count = created.length;
    notifications.length = 0;
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'default' });
    const started = created.slice(count);
    assert.strictEqual(started.length, 1, 'a click starts one runner for the mission, and no auto-assign beside it');
    const [run] = started;
    assert.strictEqual(run.name, `Gurita: Complete tasks (${TASK_RUN_MISSION})`);
    assert.strictEqual(run.cwd, root, 'started at the project root, as every run is');
    const handed = [
      '--mission',
      TASK_RUN_MISSION,
      '--task', 'Picked Task', 'claude', 'fable', 'xhigh', 'pick',
      '--task', 'Auto Task', 'claude', 'opus', 'xhigh', 'auto-assign',
      '--task', 'Picked Over Kept Task', 'codex', 'gpt-6-luna', 'high', 'pick',
      '--task', 'Changed Brief Task', 'antigravity', 'claude-opus-5-5', 'high', 'default',
      '--task', 'Default Task', 'antigravity', 'claude-opus-5-5', 'high', 'default',
      '--default', 'antigravity', 'claude-opus-5-5', 'high',
    ];
    assert.deepStrictEqual(
      withoutPauseFile(run.args),
      [RUNNER, 'loop', '--close-when-finished', ...handed],
      "the runner's loop is handed each task's assignment as its row reads it, in the list's order, with its source, and the default, the auto-close option set as for every run",
    );
    assert.deepStrictEqual(run.env, {}, 'every value reaches the runner on its command line, none in its environment');
    assert.deepStrictEqual(notifications, []);

    // A pick changed while the run is on counts for no running run: nothing more is read or started.
    const from = openWindow(TASK_RUN_MISSION).posts.length;
    await savePick(storage, TASK_RUN_MISSION, makeSavedPick({ title: 'Default Task', brief: briefs['Default Task'] }, { harness: 'claude', model: 'sonnet', effort: 'medium' }, replaced, new Date()));
    await pane.assignmentsChanged(context);
    await windowPosted(TASK_RUN_MISSION, 'page', from);
    assert.strictEqual(created.length, count + 1, 'nothing is started for the changed pick');
    assert.deepStrictEqual(withoutPauseFile(run.args), [RUNNER, 'loop', '--close-when-finished', ...handed], 'and the run keeps what it was handed');
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'default' });
    assert.strictEqual(created.length, count + 1, 'a second click while the run is going starts nothing');
    assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);
    for (const listener of [...closeListeners]) {
      listener(run);
    }

    // With auto-close off and the default's harness disabled: the default is not handed, and the tasks falling to it get no group.
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    fs.writeFileSync(
      store,
      JSON.stringify({ defaultAssignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, harnesses: { antigravity: { enabled: false } } }),
    );
    const disabled = await pageAfter({ type: 'refresh' }, TASK_RUN_MISSION);
    assert.deepStrictEqual(assignmentRows(disabled), [
      'Picked Task: claude fable xhigh by pick',
      'Auto Task: claude opus xhigh by auto-assign',
      'Picked Over Kept Task: codex gpt-6-luna high by pick',
      'Changed Brief Task: unassigned',
      'Default Task: claude sonnet medium by pick',
    ]);
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'default' });
    assert.strictEqual(created.length, count + 2);
    const second = created[created.length - 1];
    assert.deepStrictEqual(
      withoutPauseFile(second.args),
      [
        RUNNER,
        'loop',
        '--mission',
        TASK_RUN_MISSION,
        '--task', 'Picked Task', 'claude', 'fable', 'xhigh', 'pick',
        '--task', 'Auto Task', 'claude', 'opus', 'xhigh', 'auto-assign',
        '--task', 'Picked Over Kept Task', 'codex', 'gpt-6-luna', 'high', 'pick',
        '--task', 'Default Task', 'claude', 'sonnet', 'medium', 'pick',
      ],
      'an unassigned task and the default passed over are handed nothing, so the run stops before that task',
    );
    for (const listener of [...closeListeners]) {
      listener(second);
    }

    // A project variant joining Complete tasks by its heading is no task run: selected, it runs its lines as a chain.
    fs.writeFileSync(store, JSON.stringify({}));
    fs.writeFileSync(path.join(root, 'gurita_recipes.md'), '### Complete tasks\n#### Project chain\n```\necho project <path>\n```\n');
    const joined = await pageAfter({ type: 'refresh' }, TASK_RUN_MISSION);
    assert.deepStrictEqual(
      ((joined.recipes as { recipes: { kind: string; variants: unknown[] }[] }).recipes).map((entry) => [entry.kind, entry.variants]),
      [['taskRun', [{ name: 'default', own: false }, { name: 'Project chain', own: false, project: true }]]],
    );
    const selected = await pageAfter({ type: 'selectVariant', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'Project chain' }, TASK_RUN_MISSION);
    assert.strictEqual((selected.recipes as { recipes: { kind: string }[] }).recipes[0].kind, 'runnable');
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'Project chain' });
    assert.strictEqual(created.length, count + 3);
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args.slice(0, 3), [RUNNER, 'chain', '--'], 'the project variant runs as a chain');
    assert.deepStrictEqual(chain.env, { GURITA_PATH: TASK_RUN_MISSION });
    for (const listener of [...closeListeners]) {
      listener(chain);
    }
  } finally {
    process.env.HOME = home;
  }
});

test("a click on Complete tasks starts nothing and says why while the mission's task list does not read", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const mission = 'pkg/mission_task_run_unread/';
    const root = project(mission);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(fakeHome, 'recipes.md') };
    workspaceState.clear();
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), '# TASKS TODO\n\n<<<<<<< HEAD\n## A Task\n\nOurs.\n=======\n## Another Task\n\nTheirs.\n>>>>>>> branch\n');
    const page = await pageAfter({ type: 'refresh' }, mission);
    assert.notStrictEqual((page.tasks as { state: string }).state, 'read', 'the task list holds a merge-conflict marker');
    const listed = (page.recipes as { recipes: { name: string; kind: string }[] }).recipes.find((entry) => entry.name === 'Complete tasks');
    assert.strictEqual(listed?.kind, 'taskRun', 'with no step chosen the page lists every recipe, the task run among them');
    const count = created.length;
    notifications.length = 0;
    send({ type: 'runRecipe', mission, recipe: 'Complete tasks', variant: 'default' });
    assert.strictEqual(created.length, count, 'no run starts');
    assert.deepStrictEqual(notifications, [pane.taskRunNotStarted(mission, 'its task list could not be read.')]);
  } finally {
    process.env.HOME = home;
  }
});

const PAUSE_MISSION = 'pkg/mission_pause/';

test("Pause execution writes the task run's pause-request file and Cancel pause removes it, each click posting every window the task runs and the pending pause afresh, while a click with no task run going, for another mission, or of no boolean changes nothing, and the file's directory goes once the run's terminal closes", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(PAUSE_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    writeTasks(root, PAUSE_MISSION, { 'First Task': 'Do the first.', 'Second Task': 'Do the second.' });
    const window = openWindow(PAUSE_MISSION);
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    /** The task runs and the pending pauses the latest message of `type` posted to the window beyond its first `from` carries. */
    const carried = async (type: string, from: number): Promise<[boolean, boolean]> => {
      const message = await windowPosted(PAUSE_MISSION, type, from);
      return [(message.taskRuns as string[]).includes(PAUSE_MISSION), (message.pausing as string[]).includes(PAUSE_MISSION)];
    };
    /** Sends `message` from the window and returns whether it posted a running message. */
    const posts = (message: unknown): boolean => {
      const from = window.posts.length;
      sendFrom(PAUSE_MISSION, message);
      return window.posts.slice(from).some((each) => each.type === 'running');
    };

    // No run going: the page is posted no task run and no pause, and a click changes nothing.
    let from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [false, false], 'the page is posted no task run and no pending pause');
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), false, 'a click with no run going posts nothing');

    // The task run Complete tasks starts is handed its pause-request file and enables the button.
    send({ type: 'runRecipe', mission: PAUSE_MISSION, recipe: 'Complete tasks', variant: 'default' });
    const run = created[created.length - 1];
    assert.strictEqual(run.name, `Gurita: Complete tasks (${PAUSE_MISSION})`);
    withoutPauseFile(run.args);
    const file = run.args[run.args.length - 1];
    assert.deepStrictEqual([runs.taskRunMissions().includes(PAUSE_MISSION), runs.pausingMissions().includes(PAUSE_MISSION)], [true, false]);
    from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [true, false], 'a page answered while the task run goes is posted it, with no pause pending');

    // Pause execution writes the file, the page posted the pause pending; Cancel pause removes it.
    from = window.posts.length;
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), true);
    assert.strictEqual(fs.existsSync(file), true, "the click writes the file the run's runner was handed");
    assert.deepStrictEqual(await carried('running', from), [true, true], 'every window is posted the pause pending');
    from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [true, true], 'and a page answered meanwhile shows it too');
    from = window.posts.length;
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: false }), true);
    assert.strictEqual(fs.existsSync(file), false, 'Cancel pause removes the file, withdrawing the request');
    assert.strictEqual(fs.existsSync(path.dirname(file)), true, 'its directory stays while the run goes');
    assert.deepStrictEqual(await carried('running', from), [true, false], 'every window is posted the pause withdrawn');

    // A click naming another mission, or carrying no boolean, changes nothing.
    assert.strictEqual(posts({ type: 'pauseExecution', mission: 'pkg/mission_elsewhere/', pause: true }), false);
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: 'yes' }), false);
    assert.strictEqual(fs.existsSync(file), false, 'neither writes the file');

    // A pause pending stays shown until the run's terminal closes, which takes the file's directory away.
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), true);
    assert.strictEqual(runs.pausingMissions().includes(PAUSE_MISSION), true);
    close(run);
    assert.strictEqual(fs.existsSync(path.dirname(file)), false, "the run's terminal closing takes the file's directory away");
    assert.deepStrictEqual([runs.taskRunMissions().includes(PAUSE_MISSION), runs.pausingMissions().includes(PAUSE_MISSION)], [false, false]);
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: false }), false, 'a click once the run ended changes nothing');

    // A chain is no task run: its page is posted none, and a click writes nothing and posts nothing.
    fs.writeFileSync(path.join(root, 'gurita_recipes.md'), '### Complete tasks\n#### Project chain\n```\necho project <path>\n```\n');
    await pageAfter({ type: 'refresh' }, PAUSE_MISSION);
    await pageAfter({ type: 'selectVariant', mission: PAUSE_MISSION, recipe: 'Complete tasks', variant: 'Project chain' }, PAUSE_MISSION);
    const count = created.length;
    send({ type: 'runRecipe', mission: PAUSE_MISSION, recipe: 'Complete tasks', variant: 'Project chain' });
    assert.strictEqual(created.length, count + 1);
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args.slice(0, 3), [context.asAbsolutePath('runner.py'), 'chain', '--close-when-finished']);
    assert.ok(!chain.args.includes('--pause-file'), 'a chain is handed no pause-request file');
    assert.ok(runs.runningMissions().includes(PAUSE_MISSION));
    assert.strictEqual(runs.taskRunMissions().includes(PAUSE_MISSION), false);
    from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [false, false], 'a page answered while the chain goes is posted no task run');
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), false, 'a click while a chain goes posts nothing');
    close(chain);
  } finally {
    process.env.HOME = home;
  }
});

const SESSIONS_MISSION = 'pkg/mission_sessions/';

/** A session file in the form the runner's `loop` writes it: each task's title, harness, and session id, in the order known. */
function sessionFileText(sessions: readonly [string, string, string][]): string {
  return JSON.stringify({ sessions: sessions.map(([title, harness, id]) => ({ title, harness, session_id: id })) }, null, 2) + '\n';
}

/** Waits until `holds` reads true of the project's workspaceState, the session file being read every poll; fails after two seconds. */
async function untilStored(holds: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 2000;
  while (!holds()) {
    assert.ok(Date.now() < deadline, what);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test("a task run's session file is read while the run goes and at its terminal's close, the latest session per mission path and task title kept in workspaceState through the run's end, a task started again keeping only its newest session, and nothing written into the project's tree", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(SESSIONS_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    writeTasks(root, SESSIONS_MISSION, { 'First Task': 'Do the first.', 'Second Task': 'Do the second.' });
    await pageAfter({ type: 'refresh' }, SESSIONS_MISSION);
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    const stored = (): unknown => workspaceState.get(TASK_SESSIONS_KEY);
    /** Starts the task run as Complete tasks does and returns its terminal and the session file it was handed. */
    const start = (): { run: StubTerminal; file: string } => {
      const count = created.length;
      send({ type: 'runRecipe', mission: SESSIONS_MISSION, recipe: 'Complete tasks', variant: 'default' });
      assert.strictEqual(created.length, count + 1, 'the click starts one runner');
      const run = created[created.length - 1];
      assert.strictEqual(run.name, `Gurita: Complete tasks (${SESSIONS_MISSION})`);
      withoutPauseFile(run.args);
      return { run, file: run.args[run.args.length - 3] };
    };

    // The first run: a Claude Code session reported as soon as the runner chose its id, then a Codex one.
    const first = start();
    assert.strictEqual(stored(), undefined, 'nothing is remembered before the runner reports a session');
    fs.writeFileSync(first.file, sessionFileText([['First Task', 'claude', 'session-a']]));
    await untilStored(
      () => JSON.stringify(stored()) === JSON.stringify({ [SESSIONS_MISSION]: { 'First Task': { harness: 'claude', sessionId: 'session-a' } } }),
      'the session is remembered while the run goes',
    );
    fs.writeFileSync(first.file, sessionFileText([['First Task', 'claude', 'session-a'], ['Second Task', 'codex', 'thread-b']]));
    close(first.run);
    assert.deepStrictEqual(
      stored(),
      { [SESSIONS_MISSION]: { 'First Task': { harness: 'claude', sessionId: 'session-a' }, 'Second Task': { harness: 'codex', sessionId: 'thread-b' } } },
      "a session written just before the terminal closed is read at the close",
    );
    assert.strictEqual(fs.existsSync(path.dirname(first.file)), false, "the terminal's close takes the session file's directory away");
    assert.deepStrictEqual(
      ['First Task', 'Second Task'].map((title) => taskSession(storedTaskSessions(context.workspaceState), SESSIONS_MISSION, title)),
      [{ harness: 'claude', sessionId: 'session-a' }, { harness: 'codex', sessionId: 'thread-b' }],
      "the run's sessions are kept through its end",
    );

    // A second run, the first stopped: the task started again keeps only its newest session, the other kept as it stood.
    const second = start();
    assert.notStrictEqual(second.file, first.file, 'each run is handed a session file of its own');
    fs.writeFileSync(second.file, sessionFileText([['Second Task', 'antigravity', 'conversation-c']]));
    await untilStored(
      () => (stored() as Record<string, Record<string, { sessionId: string }>>)[SESSIONS_MISSION]['Second Task'].sessionId === 'conversation-c',
      "the newer run's session replaces the earlier one",
    );
    close(second.run);
    assert.deepStrictEqual(stored(), {
      [SESSIONS_MISSION]: { 'First Task': { harness: 'claude', sessionId: 'session-a' }, 'Second Task': { harness: 'antigravity', sessionId: 'conversation-c' } },
    });

    // A run whose runner reported nothing leaves what was remembered as it stood.
    const third = start();
    close(third.run);
    assert.deepStrictEqual(Object.keys(stored() as object), [SESSIONS_MISSION]);
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

const THINKING_MISSION = 'pkg/mission_thinking/';

/** The sample transcript in Claude Code's real form. */
const SAMPLE_TRANSCRIPT = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl');

test("a mission's page is posted a See thinking button for each remaining and completed task with a session remembered on Claude Code whose transcript stands on this machine and for no other task, a click opening the session's own window in the editor area, and the task in flight of a running task run getting its button once its transcript is written", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(THINKING_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    // Six tasks derived, the first then completed, five remaining.
    const remaining = { 'Claude Task': 'One.', 'Elsewhere Task': 'Two.', 'Missing Transcript': 'Three.', 'Codex Task': 'Four.', 'No Session': 'Five.' };
    writeTasks(root, THINKING_MISSION, { 'Done Task': 'Done.', ...remaining });
    writeTasks(root, THINKING_MISSION, remaining);
    fs.appendFileSync(path.join(root, THINKING_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Done Task\n\n- A criterion');
    // The transcripts standing: under the project's own name, one in another project directory, and one named after the Codex session.
    const projects = path.join(fakeHome, '.claude', 'projects');
    const own = path.join(projects, root.replace(/[^A-Za-z0-9]/g, '-'));
    fs.mkdirSync(own, { recursive: true });
    fs.mkdirSync(path.join(projects, '-somewhere-else'), { recursive: true });
    for (const file of [path.join(own, 'session-claude.jsonl'), path.join(own, 'session-done.jsonl'), path.join(own, 'thread-codex.jsonl'), path.join(projects, '-somewhere-else', 'session-elsewhere.jsonl')]) {
      fs.copyFileSync(SAMPLE_TRANSCRIPT, file);
    }
    await context.workspaceState.update(TASK_SESSIONS_KEY, {
      [THINKING_MISSION]: {
        'Claude Task': { harness: 'claude', sessionId: 'session-claude' },
        'Elsewhere Task': { harness: 'claude', sessionId: 'session-elsewhere' },
        'Missing Transcript': { harness: 'claude', sessionId: 'session-missing' },
        'Codex Task': { harness: 'codex', sessionId: 'thread-codex' },
        'Done Task': { harness: 'claude', sessionId: 'session-done' },
        'Dropped Task': { harness: 'claude', sessionId: 'session-claude' },
      },
      'pkg/mission_other/': { 'No Session': { harness: 'claude', sessionId: 'session-claude' } },
    });
    const page = await pageAfter({ type: 'refresh' }, THINKING_MISSION);
    assert.deepStrictEqual(
      (page.completed as { tasks: { title: string }[] }).tasks.map((task) => task.title),
      ['Done Task'],
      'the mission holds a completed task',
    );
    assert.deepStrictEqual(page.thinking, ['Claude Task', 'Elsewhere Task', 'Done Task'], 'the remaining tasks first, then the completed ones, each title once');

    // A click opens the session's own window, answered with the session from its transcript.
    const count = panels.length;
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title: 'Claude Task' });
    assert.strictEqual(panels.length, count + 1, 'the click opens one window');
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.viewType, 'gurita.thinking');
    assert.strictEqual(opened.title, 'Thinking: Claude Task');
    assert.strictEqual((opened.iconPath as StubThemeIcon).id, 'lightbulb');
    opened.receive?.({ type: 'ready' });
    const answered = opened.posts.find((message) => message.type === 'thinking') as { session: Record<string, unknown>; read: { state: string; entries: unknown[] } };
    assert.deepStrictEqual(answered.session, {
      mission: THINKING_MISSION,
      title: 'Claude Task',
      harness: 'claude',
      sessionId: 'session-claude',
      file: path.join(own, 'session-claude.jsonl'),
    });
    assert.strictEqual(answered.read.state, 'read');
    assert.strictEqual(answered.read.entries.length, 14);
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title: 'Claude Task' });
    assert.strictEqual(panels.length, count + 1, 'a second click reveals the window open');
    assert.strictEqual(opened.reveals, 1);
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title: 'Elsewhere Task' });
    assert.strictEqual(panels[panels.length - 1].title, 'Thinking: Elsewhere Task');
    const before = panels.length;
    for (const title of ['Missing Transcript', 'Codex Task', 'No Session', 'Dropped Task', 42]) {
      sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title });
    }
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: 'pkg/mission_other/', title: 'Claude Task' });
    assert.strictEqual(panels.length, before, 'a title the page drew no button for, or another mission, opens nothing');
    for (const each of panels.slice(count)) {
      each.dispose?.();
    }

    // The task run's task in flight: reported before its transcript stands, it gets its button once the transcript is written.
    const run = (() => {
      const created0 = created.length;
      send({ type: 'runRecipe', mission: THINKING_MISSION, recipe: 'Complete tasks', variant: 'default' });
      assert.strictEqual(created.length, created0 + 1, 'the click starts one runner');
      return created[created.length - 1];
    })();
    withoutPauseFile(run.args);
    const sessionFile = run.args[run.args.length - 3];
    // As the extension's run listener does once a run starts.
    pane.postRunning();
    fs.writeFileSync(sessionFile, sessionFileText([['No Session', 'claude', 'session-live']]));
    await untilStored(() => taskSession(storedTaskSessions(context.workspaceState), THINKING_MISSION, 'No Session')?.sessionId === 'session-live', 'the session is remembered');
    const from = windowOf.get(THINKING_MISSION)?.posts.length ?? 0;
    await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
    const latest = windowOf
      .get(THINKING_MISSION)
      ?.posts.filter((message) => message.type === 'page')
      .map((message) => (message.mission as { thinking: string[] }).thinking)
      .pop();
    assert.ok(!(latest ?? []).includes('No Session'), 'no button while its transcript does not stand');
    fs.copyFileSync(SAMPLE_TRANSCRIPT, path.join(own, 'session-live.jsonl'));
    const live = await pageWhere(THINKING_MISSION, from, (each) => (each.thinking as string[]).includes('No Session'));
    assert.deepStrictEqual(live.thinking, ['Claude Task', 'Elsewhere Task', 'No Session', 'Done Task']);
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

const CODEX_THINKING_MISSION = 'pkg/mission_thinking_codex/';

/** The thread id of the sample rollout file in Codex's real form, and the file. */
const SAMPLE_THREAD = '01a21cf5-84a8-7a40-b6fe-c840488f7b36';
const SAMPLE_ROLLOUT = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'codex', `rollout-2026-11-27T13-23-02-${SAMPLE_THREAD}.jsonl`);

test("a mission's page is posted a See thinking button for each task with a session remembered on Codex whose rollout file stands on this machine, a click opening the session's window read from the rollout file in Codex's form, and the Codex task in flight of a running task run getting its button once its rollout file is written", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(CODEX_THINKING_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const remaining = { 'Codex Task': 'One.', 'Missing Rollout': 'Two.', 'Antigravity Task': 'Three.', 'Codex Live': 'Four.' };
    writeTasks(root, CODEX_THINKING_MISSION, { 'Done Codex': 'Done.', ...remaining });
    writeTasks(root, CODEX_THINKING_MISSION, remaining);
    fs.appendFileSync(path.join(root, CODEX_THINKING_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Done Codex\n\n- A criterion');
    // The rollout files standing under Codex's sessions directory, each in a day directory of its own.
    const sessions = path.join(fakeHome, '.codex', 'sessions');
    const day = path.join(sessions, '2026', '11', '27');
    const earlier = path.join(sessions, '2026', '11', '20');
    fs.mkdirSync(day, { recursive: true });
    fs.mkdirSync(earlier, { recursive: true });
    const rollout = path.join(day, `rollout-2026-11-27T13-23-02-${SAMPLE_THREAD}.jsonl`);
    fs.copyFileSync(SAMPLE_ROLLOUT, rollout);
    fs.copyFileSync(SAMPLE_ROLLOUT, path.join(earlier, 'rollout-2026-11-20T09-00-00-thread-done.jsonl'));
    // A Claude Code transcript named after the Antigravity conversation gives that task no button.
    const own = path.join(fakeHome, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
    fs.mkdirSync(own, { recursive: true });
    fs.copyFileSync(SAMPLE_TRANSCRIPT, path.join(own, 'conversation-agy.jsonl'));
    await context.workspaceState.update(TASK_SESSIONS_KEY, {
      [CODEX_THINKING_MISSION]: {
        'Codex Task': { harness: 'codex', sessionId: SAMPLE_THREAD },
        'Missing Rollout': { harness: 'codex', sessionId: 'thread-missing' },
        'Antigravity Task': { harness: 'antigravity', sessionId: 'conversation-agy' },
        'Done Codex': { harness: 'codex', sessionId: 'thread-done' },
      },
    });
    const page = await pageAfter({ type: 'refresh' }, CODEX_THINKING_MISSION);
    assert.deepStrictEqual(page.thinking, ['Codex Task', 'Done Codex'], 'a Codex task whose rollout file stands, remaining or completed, and no other');

    const count = panels.length;
    sendFrom(CODEX_THINKING_MISSION, { type: 'seeThinking', mission: CODEX_THINKING_MISSION, title: 'Codex Task' });
    assert.strictEqual(panels.length, count + 1, 'the click opens one window');
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.title, 'Thinking: Codex Task');
    opened.receive?.({ type: 'ready' });
    const answered = opened.posts.find((message) => message.type === 'thinking') as { session: Record<string, unknown>; read: { state: string; entries: { kind: string; text?: string }[] } };
    assert.deepStrictEqual(answered.session, { mission: CODEX_THINKING_MISSION, title: 'Codex Task', harness: 'codex', sessionId: SAMPLE_THREAD, file: rollout });
    assert.strictEqual(answered.read.state, 'read');
    assert.deepStrictEqual(answered.read.entries, linesEntries(fs.readFileSync(SAMPLE_ROLLOUT, 'utf8'), codexEntries), "the session read in Codex's form");
    assert.deepStrictEqual(answered.read.entries[5], { kind: 'prompt', text: '$gurita:complete-task --mission pkg/mission_alpha/ Parse The Input' });
    const before = panels.length;
    for (const title of ['Missing Rollout', 'Antigravity Task', 'Codex Live']) {
      sendFrom(CODEX_THINKING_MISSION, { type: 'seeThinking', mission: CODEX_THINKING_MISSION, title });
    }
    assert.strictEqual(panels.length, before, 'a title the page drew no button for opens nothing');
    for (const each of panels.slice(count)) {
      each.dispose?.();
    }

    // The task run's Codex task in flight: reported before its rollout file stands, it gets its button once the file is written.
    const run = (() => {
      const created0 = created.length;
      send({ type: 'runRecipe', mission: CODEX_THINKING_MISSION, recipe: 'Complete tasks', variant: 'default' });
      assert.strictEqual(created.length, created0 + 1, 'the click starts one runner');
      return created[created.length - 1];
    })();
    withoutPauseFile(run.args);
    const sessionFile = run.args[run.args.length - 3];
    pane.postRunning();
    fs.writeFileSync(sessionFile, sessionFileText([['Codex Live', 'codex', 'thread-live']]));
    await untilStored(() => taskSession(storedTaskSessions(context.workspaceState), CODEX_THINKING_MISSION, 'Codex Live')?.sessionId === 'thread-live', 'the session is remembered');
    const from = windowOf.get(CODEX_THINKING_MISSION)?.posts.length ?? 0;
    await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
    const latest = windowOf
      .get(CODEX_THINKING_MISSION)
      ?.posts.filter((message) => message.type === 'page')
      .map((message) => (message.mission as { thinking: string[] }).thinking)
      .pop();
    assert.ok(!(latest ?? []).includes('Codex Live'), 'no button while its rollout file does not stand');
    fs.writeFileSync(path.join(day, 'rollout-2026-11-27T14-00-00-thread-live.jsonl'), fs.readFileSync(SAMPLE_ROLLOUT, 'utf8').split('\n').slice(0, 3).join('\n'));
    const live = await pageWhere(CODEX_THINKING_MISSION, from, (each) => (each.thinking as string[]).includes('Codex Live'));
    assert.deepStrictEqual(live.thinking, ['Codex Task', 'Codex Live', 'Done Codex']);
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

const AGY_THINKING_MISSION = 'pkg/mission_thinking_antigravity/';

/** The conversation id of the sample kept print in Antigravity's real `stream-json` form, and the file. */
const SAMPLE_CONVERSATION = '59ffce63-7bf6-4432-8e83-d7c9797d1430';
const SAMPLE_AGY_PRINT = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'antigravity', `${SAMPLE_CONVERSATION}.jsonl`);

test("a mission's page is posted a See thinking button for each task with a session remembered on Antigravity whose print the task run kept stands on this machine, a click opening the session's window read from that print in Antigravity's form, and the Antigravity task in flight getting its button once its print is kept in the directory the run was handed", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(AGY_THINKING_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const remaining = { 'Antigravity Task': 'One.', 'Missing Print': 'Two.', 'Antigravity Live': 'Three.' };
    writeTasks(root, AGY_THINKING_MISSION, { 'Done Antigravity': 'Done.', ...remaining });
    writeTasks(root, AGY_THINKING_MISSION, remaining);
    fs.appendFileSync(path.join(root, AGY_THINKING_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Done Antigravity\n\n- A criterion');
    // The prints the task run kept, under the home directory, outside the project.
    const prints = path.join(fakeHome, '.gurita', 'antigravity-prints');
    fs.mkdirSync(prints, { recursive: true });
    const kept = path.join(prints, `${SAMPLE_CONVERSATION}.jsonl`);
    fs.copyFileSync(SAMPLE_AGY_PRINT, kept);
    fs.copyFileSync(SAMPLE_AGY_PRINT, path.join(prints, 'conversation-done.jsonl'));
    // A print still under the fresh name it takes before its id is known finds nothing.
    fs.copyFileSync(SAMPLE_AGY_PRINT, path.join(prints, '.gurita-print-x1.jsonl'));
    await context.workspaceState.update(TASK_SESSIONS_KEY, {
      [AGY_THINKING_MISSION]: {
        'Antigravity Task': { harness: 'antigravity', sessionId: SAMPLE_CONVERSATION },
        'Missing Print': { harness: 'antigravity', sessionId: '.gurita-print-x1' },
        'Done Antigravity': { harness: 'antigravity', sessionId: 'conversation-done' },
      },
    });
    const page = await pageAfter({ type: 'refresh' }, AGY_THINKING_MISSION);
    assert.deepStrictEqual(page.thinking, ['Antigravity Task', 'Done Antigravity'], 'an Antigravity task whose kept print stands, remaining or completed, and no other');

    const count = panels.length;
    sendFrom(AGY_THINKING_MISSION, { type: 'seeThinking', mission: AGY_THINKING_MISSION, title: 'Antigravity Task' });
    assert.strictEqual(panels.length, count + 1, 'the click opens one window');
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.title, 'Thinking: Antigravity Task');
    opened.receive?.({ type: 'ready' });
    const answered = opened.posts.find((message) => message.type === 'thinking') as { session: Record<string, unknown>; read: { state: string; entries: { kind: string; text?: string }[] } };
    assert.deepStrictEqual(answered.session, { mission: AGY_THINKING_MISSION, title: 'Antigravity Task', harness: 'antigravity', sessionId: SAMPLE_CONVERSATION, file: kept });
    assert.strictEqual(answered.read.state, 'read');
    assert.deepStrictEqual(answered.read.entries, linesEntries(fs.readFileSync(SAMPLE_AGY_PRINT, 'utf8'), antigravityEntries, antigravityJoin), "the session read in Antigravity's form");
    assert.deepStrictEqual(answered.read.entries[answered.read.entries.length - 1], { kind: 'message', text: 'Task completed.\n' });
    const before = panels.length;
    for (const title of ['Missing Print', 'Antigravity Live']) {
      sendFrom(AGY_THINKING_MISSION, { type: 'seeThinking', mission: AGY_THINKING_MISSION, title });
    }
    assert.strictEqual(panels.length, before, 'a title the page drew no button for opens nothing');
    for (const each of panels.slice(count)) {
      each.dispose?.();
    }

    // The task run's Antigravity task in flight: reported before its print is kept, it gets its button once the print stands in the directory the run was handed.
    const run = (() => {
      const created0 = created.length;
      send({ type: 'runRecipe', mission: AGY_THINKING_MISSION, recipe: 'Complete tasks', variant: 'default' });
      assert.strictEqual(created.length, created0 + 1, 'the click starts one runner');
      return created[created.length - 1];
    })();
    withoutPauseFile(run.args);
    const handedPrints = run.args[run.args.length - 5];
    assert.strictEqual(handedPrints, prints, 'the run keeps its prints where the buttons look for them');
    const sessionFile = run.args[run.args.length - 3];
    pane.postRunning();
    fs.writeFileSync(sessionFile, sessionFileText([['Antigravity Live', 'antigravity', 'conversation-live']]));
    await untilStored(() => taskSession(storedTaskSessions(context.workspaceState), AGY_THINKING_MISSION, 'Antigravity Live')?.sessionId === 'conversation-live', 'the session is remembered');
    const from = windowOf.get(AGY_THINKING_MISSION)?.posts.length ?? 0;
    await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
    const latest = windowOf
      .get(AGY_THINKING_MISSION)
      ?.posts.filter((message) => message.type === 'page')
      .map((message) => (message.mission as { thinking: string[] }).thinking)
      .pop();
    assert.ok(!(latest ?? []).includes('Antigravity Live'), 'no button while its print is not kept');
    fs.writeFileSync(path.join(handedPrints, 'conversation-live.jsonl'), fs.readFileSync(SAMPLE_AGY_PRINT, 'utf8').split('\n').slice(0, 3).join('\n'));
    const live = await pageWhere(AGY_THINKING_MISSION, from, (each) => (each.thinking as string[]).includes('Antigravity Live'));
    assert.deepStrictEqual(live.thinking, ['Antigravity Task', 'Antigravity Live', 'Done Antigravity']);
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.ok(fs.existsSync(path.join(handedPrints, 'conversation-live.jsonl')), "the kept print outlives the run's close");
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

const AUTO_MISSION = 'pkg/mission_auto_assign/';

/** The remaining tasks of the Auto-assign tests, by title, each with its brief. */
const AUTO_BRIEFS: Record<string, string> = {
  'Parse The Input': 'Read the input.',
  'Write The Docs': 'Document it.',
  'Ship It': 'Release it.',
};

/** The guideline of the Auto-assign tests, as `task_assignment_guideline.md` holds it. */
const AUTO_GUIDELINE = '# Task assignment guideline\n\n## Parser work\n\n- Tasks: tasks that add or change a parser\n- Demands: care over many cases\n- Harness: claude\n- Model: opus\n- Effort: xhigh\n';

/** A result file in the form the runner's `assign` writes it: the entries taken, the tasks left with their reasons, and why the line failed, or null. */
function assignResult(taken: [string, string, string, string][], left: [string, string][], lineFailure: string | null = null): string {
  const document = {
    taken: taken.map(([title, harness, model, effort]) => ({ title, harness, model, effort })),
    left: left.map(([title, reason]) => ({ title, reason })),
    refused: [],
    line_failure: lineFailure,
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

/** Waits until the window of `mission` has been posted, beyond its first `from` messages, a page `check` holds for, and returns its mission. */
async function pageWhere(mission: string, from: number, check: (page: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const found = windowOf.get(mission)?.posts.slice(from).filter((message) => message.type === 'page').map((message) => message.mission as Record<string, unknown>).find(check);
    if (found !== undefined) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`no page holding what was waited for was posted to the window of ${mission}`);
}

/** The kept auto-assign results `workspaceState` holds for the mission at `mission`. */
function keptOf(mission: string): Record<string, unknown> {
  return ((workspaceState.get(KEPT_RESULTS_KEY) ?? {}) as Record<string, Record<string, unknown>>)[mission] ?? {};
}

test("Auto-assign is posted disabled while no task_assignment_guideline.md stands, and once one stands a click starts one runner assign at the project root, handed the composed headless line, every remaining title, the enabled harnesses with their lists, and a result file outside the project; the file read in full, in part, not at all, and never written each keeps every passing entry and shows the tasks left", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(AUTO_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    const promptFile = path.join(__dirname, '..', '..', 'assign_prompt.md');
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    packaged.set('bundled/assign_prompt.md', promptFile);
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    // The Auto-assign run's own three values, and Antigravity disabled, so it is handed Claude Code and Codex alone.
    fs.writeFileSync(store, JSON.stringify({ runAssignments: { assign: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' } }, harnesses: { antigravity: { enabled: false } } }));
    writeTasks(root, AUTO_MISSION, AUTO_BRIEFS);
    const titles = Object.keys(AUTO_BRIEFS);
    const RUNNER = context.asAbsolutePath('runner.py');

    // No guideline stands: the button is posted disabled, and a click that still reaches the extension starts nothing.
    let page = await pageAfter({ type: 'refresh' }, AUTO_MISSION);
    assert.deepStrictEqual(page.autoAssign, { guideline: false }, 'posted with no guideline standing and no run kept');
    const count = created.length;
    notifications.length = 0;
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.length, count, 'a click on the button drawn disabled starts nothing');
    assert.deepStrictEqual(notifications, []);

    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    page = await pageAfter({ type: 'refresh' }, AUTO_MISSION);
    assert.deepStrictEqual(page.autoAssign, { guideline: true }, 'posted enabled once the guideline stands');

    // What each task stands on before the first run: a pick, an earlier kept result, and the default.
    const storage = context.workspaceState;
    const replaced = { harness: 'claude', model: 'opus', effort: 'high', source: 'default' } as const;
    await savePick(storage, AUTO_MISSION, makeSavedPick({ title: 'Parse The Input', brief: AUTO_BRIEFS['Parse The Input'] }, { harness: 'claude', model: 'fable', effort: 'xhigh' }, replaced, new Date()));
    await keepResult(storage, AUTO_MISSION, 'Write The Docs', makeKeptResult({ harness: 'claude', model: 'sonnet', effort: 'medium' }, AUTO_BRIEFS['Write The Docs']));
    const picks = JSON.stringify(workspaceState.get(SAVED_PICKS_KEY));

    /** Clicks Auto-assign and returns the run's terminal and the result file it was handed. */
    const click = (): { run: StubTerminal; file: string } => {
      const before = created.length;
      notifications.length = 0;
      send({ type: 'autoAssign', mission: AUTO_MISSION });
      assert.strictEqual(created.length, before + 1, 'a click starts one runner');
      assert.deepStrictEqual(notifications, []);
      const run = created[created.length - 1];
      return { run, file: run.args[run.args.length - 1] };
    };
    /** Closes the run's terminal, as the person or the runner's own exit does. */
    const close = (run: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(run);
      }
    };

    // The first run: the arguments a click builds.
    const first = click();
    assert.strictEqual(first.run.name, `Gurita: Auto-assign (${AUTO_MISSION})`);
    assert.strictEqual(first.run.cwd, root, 'started at the project root, as every run is');
    assert.deepStrictEqual(first.run.env, {}, 'every value reaches the runner on its command line, none in its environment');
    const handed = enabledHarnesses(readHarnessStates(store), readHarnessLists(shipped, path.join(files, 'recipes.md'), store, path.join(root, 'gurita_recipes.md')));
    assert.deepStrictEqual(handed.map((each) => each.harness), ['claude', 'codex'], 'the enabled CLI harnesses alone');
    const prompt = fillAssignPrompt(readAssignPrompt(promptFile), { guideline: AUTO_GUIDELINE, tasks: titles.map((title) => ({ title, brief: AUTO_BRIEFS[title] })), harnesses: handed });
    const line = autoAssignLine({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, prompt);
    assert.ok(line.startsWith("codex exec '") || line.startsWith('codex exec "'), 'the headless form on the Auto-assign run\'s harness');
    assert.ok(line.endsWith('--dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high'), "with the run's own model and effort");
    assert.ok(prompt.includes('- Demands: care over many cases') && prompt.includes('"title": "Ship It"'), 'its prompt filled with the guideline and the remaining tasks');
    assert.deepStrictEqual(
      first.run.args,
      [RUNNER, 'assign', '--close-when-finished', ...autoAssignArguments(line, titles, handed, first.file).slice(1)],
      "the runner's assign is handed the line, every remaining title in order, each enabled harness with its whole lists, and the result file, the auto-close option set as for every run",
    );
    assert.ok(first.run.args.includes('--title') && first.run.args.filter((arg) => arg === '--harness').length === 2);
    assert.strictEqual(path.basename(first.file), 'result.json');
    assert.ok(!first.file.startsWith(root), 'the result file stands outside the project');
    assert.ok(fs.existsSync(path.dirname(first.file)) && !fs.existsSync(first.file), "in a directory of the extension's own, not yet written");
    assert.deepStrictEqual(runs.runningMissions().filter((each) => each === AUTO_MISSION), [AUTO_MISSION], "held as the mission's run");
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.filter((each) => each.name === first.run.name).length, 1, 'a second click while the run goes starts nothing');
    assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);

    // Taken in full, read as soon as the file stands, before the terminal closes: every entry is kept, an earlier result replaced, the pick left standing over its result.
    let from = openWindow(AUTO_MISSION).posts.length;
    fs.writeFileSync(first.file, assignResult([
      ['Parse The Input', 'claude', 'opus', 'xhigh'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high'],
      ['Ship It', 'claude', 'sonnet', 'medium'],
    ], []));
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: unknown }).outcome !== undefined);
    assert.deepStrictEqual(page.autoAssign, { guideline: true, outcome: { taken: 3, total: 3, left: [] } }, 'the page is told the run took every task');
    assert.deepStrictEqual(keptOf(AUTO_MISSION), {
      'Parse The Input': { harness: 'claude', model: 'opus', effort: 'xhigh', briefHash: briefHash(AUTO_BRIEFS['Parse The Input']) },
      'Write The Docs': { harness: 'codex', model: 'gpt-6-luna', effort: 'high', briefHash: briefHash(AUTO_BRIEFS['Write The Docs']) },
      'Ship It': { harness: 'claude', model: 'sonnet', effort: 'medium', briefHash: briefHash(AUTO_BRIEFS['Ship It']) },
    }, "each taken task's entry is kept as its result in workspaceState, hashed against its brief, the earlier result replaced");
    assert.deepStrictEqual(assignmentRows(page), [
      'Parse The Input: claude fable xhigh by pick',
      'Write The Docs: codex gpt-6-luna high by auto-assign',
      'Ship It: claude sonnet medium by auto-assign',
    ], 'the rows follow at once, a pick still standing over its kept result');
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), picks, 'no pick is touched');
    assert.strictEqual(fs.existsSync(path.dirname(first.file)), false, "the result file's directory is removed once read");
    assert.ok(runs.runningMissions().includes(AUTO_MISSION), 'read while the run is still held, its terminal open');
    close(first.run);
    assert.ok(!runs.runningMissions().includes(AUTO_MISSION));

    // Taken in part: the passing entry replaces that task's result, and each task left keeps what it had, the left ones and why shown.
    const second = click();
    assert.notStrictEqual(second.file, first.file, 'each run is handed a result file of its own');
    from = openWindow(AUTO_MISSION).posts.length;
    const leftInPart: [string, string][] = [
      ['Parse The Input', 'its entry names the model "gpt-9", not in the model list of claude'],
      ['Ship It', 'the print holds no entry for it'],
    ];
    fs.writeFileSync(second.file, assignResult([['Write The Docs', 'claude', 'opus', 'high']], leftInPart));
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: { taken: number } }).outcome?.taken === 1);
    assert.deepStrictEqual(page.autoAssign, {
      guideline: true,
      outcome: { taken: 1, total: 3, left: leftInPart.map(([title, reason]) => ({ title, reason })) },
    }, 'the page is told which tasks were left and why');
    assert.deepStrictEqual(keptOf(AUTO_MISSION), {
      'Parse The Input': { harness: 'claude', model: 'opus', effort: 'xhigh', briefHash: briefHash(AUTO_BRIEFS['Parse The Input']) },
      'Write The Docs': { harness: 'claude', model: 'opus', effort: 'high', briefHash: briefHash(AUTO_BRIEFS['Write The Docs']) },
      'Ship It': { harness: 'claude', model: 'sonnet', effort: 'medium', briefHash: briefHash(AUTO_BRIEFS['Ship It']) },
    }, 'the taken task is replaced, each left task keeping its earlier result');
    assert.deepStrictEqual(assignmentRows(page), [
      'Parse The Input: claude fable xhigh by pick',
      'Write The Docs: claude opus high by auto-assign',
      'Ship It: claude sonnet medium by auto-assign',
    ], 'a left task keeps its pick or its earlier kept result');
    close(second.run);

    // Taken not at all: a failed line takes nothing, every task kept as it was, the failure and the tasks shown.
    const kept = JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY));
    const third = click();
    from = openWindow(AUTO_MISSION).posts.length;
    const failure = 'the assigning line exited with status 1';
    fs.writeFileSync(third.file, assignResult([], titles.map((title): [string, string] => [title, failure]), failure));
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: { failure?: string } }).outcome?.failure === failure);
    assert.deepStrictEqual(page.autoAssign, {
      guideline: true,
      outcome: { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: failure })), failure },
    });
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), kept, 'nothing is kept');
    close(third.run);

    // A run whose terminal closed with no file standing took nothing, and says so.
    const fourth = click();
    from = openWindow(AUTO_MISSION).posts.length;
    close(fourth.run);
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: { failure?: string } }).outcome?.failure === NO_RESULT_FILE);
    assert.deepStrictEqual((page.autoAssign as { outcome: unknown }).outcome, { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: NO_RESULT_FILE })), failure: NO_RESULT_FILE });
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), kept, 'nothing is kept');
    assert.strictEqual(fs.existsSync(path.dirname(fourth.file)), false, 'the directory is removed at the close');
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), picks, 'no pick was ever touched');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");

    // A guideline gone since the page was posted, and a task list holding no task, start nothing and say why.
    fs.rmSync(path.join(root, 'task_assignment_guideline.md'));
    const before = created.length;
    notifications.length = 0;
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.length, before);
    assert.deepStrictEqual(notifications, [pane.autoAssignNotStarted(AUTO_MISSION, 'no task_assignment_guideline.md stands in the project root.')]);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    writeTasks(root, AUTO_MISSION, {});
    page = await pageAfter({ type: 'refresh' }, AUTO_MISSION);
    assert.deepStrictEqual((page.tasks as { remaining: unknown[] }).remaining, []);
    notifications.length = 0;
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.length, before);
    assert.deepStrictEqual(notifications, [pane.autoAssignNotStarted(AUTO_MISSION, 'no task remains.')]);
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

const PREPARE_MISSION = 'pkg/mission_prepare_execute/';

/** The lines of the one variant of `Derive and complete tasks` the shipped file `file` holds, as written. */
function prepareAndExecuteLines(file: string): string[] {
  const recipe = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file).find((each) => each.name === 'Derive and complete tasks');
  assert.ok(recipe !== undefined && recipe.variants.length === 1);
  return recipe.variants[0].lines;
}

/** The values every `--title` option of a runner's argument list hands, in order. */
function titlesHanded(args: readonly string[]): string[] {
  return args.flatMap((arg, index) => (arg === '--title' ? [args[index + 1]] : []));
}

test("Derive and complete tasks runs its two headless lines as a chain with a finished file, then, once it stands, Auto-assign as a further runner and the task run as Complete tasks would, each following the one before: skipped with its notice while no guideline stands, stopping before the task run when the step took nothing, and going on when it took all or some", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(PREPARE_MISSION);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${PREPARE_MISSION}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    packaged.set('bundled/assign_prompt.md', path.join(__dirname, '..', '..', 'assign_prompt.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const RUNNER = context.asAbsolutePath('runner.py');
    const titles = Object.keys(AUTO_BRIEFS);
    const chainLines = prepareAndExecuteLines(shipped).map((line) => buildLine(line, { path: PREPARE_MISSION }));

    /** Closes `terminal`, as the person or the runner's own exit does. */
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    /** Waits until a terminal beyond the first `count` is created, and returns it. */
    const next = async (count: number): Promise<StubTerminal> => {
      for (let attempt = 0; attempt < 400 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.strictEqual(created.length, count + 1, 'one further runner is started');
      return created[count];
    };
    /** Waits long past the finished file's poll, and asserts no terminal beyond the first `count` was created. */
    const none = async (count: number, why: string): Promise<void> => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      assert.strictEqual(created.length, count, why);
    };
    /** The commit the mission stands on before its tasks are derived. */
    const head = (): string => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    let base = head();
    /** The project put back on `base`, as before a derive, and the mission's page drawn filling derive tasks. */
    const reset = async (): Promise<Record<string, unknown>> => {
      git(root, 'reset', '-q', '--hard', base);
      const page = await pageAfter({ type: 'refresh' }, PREPARE_MISSION);
      assert.strictEqual(page.step, 'derive');
      return page;
    };
    /**
     * Clicks Derive and complete tasks and returns the chain's terminal and its finished file, the
     * runner's `chain` handed the two lines after `--finished-file`, then derives the tasks as its
     * lines would, the session's live read left as it was so they are read afresh from disk.
     */
    const click = (): { chain: StubTerminal; file: string } => {
      const before = created.length;
      notifications.length = 0;
      send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'default' });
      assert.strictEqual(created.length, before + 1, 'a click starts one runner, the chain alone');
      const chain = created[before];
      assert.strictEqual(chain.name, `Gurita: Derive and complete tasks (${PREPARE_MISSION})`);
      assert.strictEqual(chain.cwd, root);
      assert.deepStrictEqual(chain.args.slice(0, 4), [RUNNER, 'chain', '--close-when-finished', '--finished-file']);
      assert.strictEqual(chain.args[5], '--');
      assert.deepStrictEqual(chain.args.slice(6), chainLines, 'the runner is handed the two headless lines alone, as a chain');
      assert.strictEqual(chainLines.length, 2);
      assert.deepStrictEqual(chain.env, { GURITA_PATH: PREPARE_MISSION });
      const file = chain.args[4];
      assert.strictEqual(path.basename(file), 'finished');
      assert.ok(path.basename(path.dirname(file)).startsWith('gurita-chain-') && !file.startsWith(root), 'in a directory of its own outside the project');
      assert.ok(runs.runningMissions().includes(PREPARE_MISSION));
      assert.ok(!runs.taskRunMissions().includes(PREPARE_MISSION), "the chain's lines are no task run, so its page's Pause execution stays disabled");
      writeTasks(root, PREPARE_MISSION, AUTO_BRIEFS);
      return { chain, file };
    };
    const loopArgs = (tasks: string[][], extra: string[] = []): string[] => [
      RUNNER,
      'loop',
      '--close-when-finished',
      '--mission',
      PREPARE_MISSION,
      ...tasks.flatMap((each) => ['--task', ...each]),
      '--default', 'claude', 'opus', 'high',
      ...extra,
    ];
    const outcomeOf = async (from: number, check: (outcome: Record<string, unknown>) => boolean): Promise<unknown> =>
      (await pageWhere(PREPARE_MISSION, from, (page) => {
        const outcome = (page.autoAssign as { outcome?: Record<string, unknown> }).outcome;
        return outcome !== undefined && check(outcome);
      })).autoAssign;

    // The page lists the recipe on its one variant, posted as ending in the task run.
    const page = await reset();
    const listed = (page.recipes as { recipes: { name: string; kind: string; endsInTaskRun?: boolean; variants: unknown[] }[] }).recipes.find(
      (entry) => entry.name === 'Derive and complete tasks',
    );
    assert.deepStrictEqual([listed?.kind, listed?.endsInTaskRun, listed?.variants], ['runnable', true, [{ name: 'default', own: false }]]);
    assert.deepStrictEqual(page.autoAssign, { guideline: false });

    // No guideline stands: the step is skipped and the task run starts at once, handed the notice for its end, the page saying so too.
    let from = openWindow(PREPARE_MISSION).posts.length;
    let count = created.length;
    let { chain, file } = click();
    fs.writeFileSync(file, '');
    let loop = await next(count + 1);
    assert.strictEqual(loop.name, `Gurita: Complete tasks (${PREPARE_MISSION})`, 'started as the Complete tasks button starts the task run, with no Auto-assign run before it');
    assert.strictEqual(loop.cwd, root);
    assert.deepStrictEqual(
      withoutPauseFile(loop.args),
      loopArgs(titles.map((title) => [title, 'claude', 'opus', 'high', 'default']), ['--notice', AUTO_ASSIGN_SKIPPED]),
      'each task the chain derived, read afresh, on the default, and the notice the run prints in its end',
    );
    assert.strictEqual(AUTO_ASSIGN_SKIPPED, 'The Auto-assign step was skipped because no task_assignment_guideline.md stands in the project root.');
    assert.deepStrictEqual(loop.env, {}, 'every value on its command line, none in its environment');
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.skipped !== undefined), {
      guideline: false,
      outcome: { taken: 0, total: 3, left: [], skipped: AUTO_ASSIGN_SKIPPED },
    }, 'the mission page says the step was skipped because no guideline stands');
    assert.strictEqual(fs.existsSync(path.dirname(file)), false, "the finished file's directory is removed once read");
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), 'the task run holds the mission');
    assert.ok(runs.taskRunMissions().includes(PREPARE_MISSION), "the task run the chain ends in enables its page's Pause execution");
    close(chain);
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), "the chain's terminal closing later leaves the task run holding it");
    assert.ok(runs.taskRunMissions().includes(PREPARE_MISSION), 'and its pause request with it');
    send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'default' });
    assert.strictEqual(created.length, count + 2, 'a click while the task run goes starts nothing');
    close(loop);
    assert.ok(!runs.runningMissions().includes(PREPARE_MISSION));
    assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);

    // A chain that stopped, its finished file never written, leads to nothing more.
    await reset();
    count = created.length;
    ({ chain } = click());
    close(chain);
    await none(count + 1, 'a chain that stopped starts no Auto-assign and no task run');

    // The guideline stands and the step takes every task: Auto-assign starts as soon as the finished file stands, while the chain's terminal still stands, then the task run on the results it kept.
    git(root, 'reset', '-q', '--hard', base);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    base = head();
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    let assign = await next(count + 1);
    assert.strictEqual(assign.name, `Gurita: Auto-assign (${PREPARE_MISSION})`);
    assert.strictEqual(assign.cwd, root);
    assert.deepStrictEqual(assign.args.slice(0, 5), [RUNNER, 'assign', '--close-when-finished', '--line', assign.args[4]]);
    assert.ok(assign.args[4].startsWith('claude -p '), "its line composed on the Auto-assign run's values, the default while none is set");
    assert.deepStrictEqual(titlesHanded(assign.args), titles, 'handed the tasks the chain derived, read afresh from the task list');
    assert.deepStrictEqual(assign.env, {});
    const result = assign.args[assign.args.length - 1];
    assert.strictEqual(path.basename(result), 'result.json');
    close(chain);
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), "Auto-assign's run took the mission's note over from the chain");
    assert.ok(!runs.taskRunMissions().includes(PREPARE_MISSION), "the Auto-assign step is no task run, so its page's Pause execution stays disabled");
    from = openWindow(PREPARE_MISSION).posts.length;
    fs.writeFileSync(result, assignResult([
      ['Parse The Input', 'claude', 'fable', 'xhigh'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high'],
      ['Ship It', 'claude', 'sonnet', 'medium'],
    ], []));
    loop = await next(count + 2);
    assert.strictEqual(loop.name, `Gurita: Complete tasks (${PREPARE_MISSION})`);
    assert.deepStrictEqual(withoutPauseFile(loop.args), loopArgs([
      ['Parse The Input', 'claude', 'fable', 'xhigh', 'auto-assign'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high', 'auto-assign'],
      ['Ship It', 'claude', 'sonnet', 'medium', 'auto-assign'],
    ]), 'the task run is handed each kept result, and no notice');
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.taken === 3), { guideline: true, outcome: { taken: 3, total: 3, left: [] } });
    close(assign);
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), 'the task run holds the mission once the Auto-assign terminal closes');
    close(loop);

    // The step takes some: the chain goes on to the task run, each left task on its pick, an earlier kept result, or the default, the page naming them.
    workspaceState.delete(KEPT_RESULTS_KEY);
    await savePick(
      context.workspaceState,
      PREPARE_MISSION,
      makeSavedPick({ title: 'Write The Docs', brief: AUTO_BRIEFS['Write The Docs'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, { harness: 'claude', model: 'opus', effort: 'high', source: 'default' }, new Date()),
    );
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    assign = await next(count + 1);
    from = openWindow(PREPARE_MISSION).posts.length;
    const leftInPart: [string, string][] = [
      ['Write The Docs', 'its entry names the model "gpt-9", not in the model list of claude'],
      ['Ship It', 'the print holds no entry for it'],
    ];
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([['Parse The Input', 'claude', 'opus', 'xhigh']], leftInPart));
    loop = await next(count + 2);
    assert.deepStrictEqual(withoutPauseFile(loop.args), loopArgs([
      ['Parse The Input', 'claude', 'opus', 'xhigh', 'auto-assign'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high', 'pick'],
      ['Ship It', 'claude', 'opus', 'high', 'default'],
    ]), 'the taken task on its result, the left ones on their pick and the default');
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.taken === 1), {
      guideline: true,
      outcome: { taken: 1, total: 3, left: leftInPart.map(([title, reason]) => ({ title, reason })) },
    }, 'the page names the tasks left and why');
    assert.deepStrictEqual(notifications, []);
    close(chain);
    close(assign);
    close(loop);

    // The step takes nothing, its headless line failing: the chain stops before the task run, saying so.
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    assign = await next(count + 1);
    from = openWindow(PREPARE_MISSION).posts.length;
    const failure = 'the assigning line exited with status 1';
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([], titles.map((title): [string, string] => [title, failure]), failure));
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.failure === failure), {
      guideline: true,
      outcome: { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: failure })), failure },
    });
    await none(count + 2, 'a step that took nothing starts no task run');
    assert.deepStrictEqual(notifications, [pane.taskRunNotStarted(PREPARE_MISSION, pane.STEP_TOOK_NOTHING)]);
    close(chain);
    close(assign);
    assert.ok(!runs.runningMissions().includes(PREPARE_MISSION), 'nothing holds the mission once the Auto-assign terminal closes');

    // The step takes nothing, its print holding no readable entry: the chain stops before the task run too.
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    assign = await next(count + 1);
    from = openWindow(PREPARE_MISSION).posts.length;
    const unread = 'the print holds no entry for it';
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([], titles.map((title): [string, string] => [title, unread])));
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.taken === 0 && outcome.failure === undefined), {
      guideline: true,
      outcome: { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: unread })) },
    });
    await none(count + 2, 'a print holding no readable entry starts no task run');
    assert.deepStrictEqual(notifications, [pane.taskRunNotStarted(PREPARE_MISSION, pane.STEP_TOOK_NOTHING)]);
    close(chain);
    close(assign);
    assert.strictEqual(
      execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }),
      '',
      "nothing is written into the project's tree",
    );
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

test("on a connected project Derive and complete tasks is reported as one run, its report carried from its chain to its Auto-assign step and its task run, its end told once with the tasks the chain derived and what the step gave, skipped or taken in part", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const told: string[] = [];
  runs.registerRuns(context, {
    started: () => {},
    ended: () => pane.refreshMissions(context),
    stage: pane.recipeStage,
    report: {
      connected: () => true,
      started: (run) => void told.push(`started ${run.recipe} ${JSON.stringify({ stage: run.stage, chained: run.chained })}`),
      progressed: () => undefined,
      ended: (run, ending) =>
        void told.push(`ended ${run.recipe} ${JSON.stringify({ part: ending.part, derived: ending.derived, assigned: ending.assigned, taskRun: ending.taskRun !== undefined })}`),
      partStarted: (run, part) => void told.push(`part ${run.recipe} ${part}`),
    },
  });
  try {
    const root = project(PREPARE_MISSION);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${PREPARE_MISSION}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    packaged.set('bundled/assign_prompt.md', path.join(__dirname, '..', '..', 'assign_prompt.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const titles = Object.keys(AUTO_BRIEFS);
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    const next = async (count: number): Promise<StubTerminal> => {
      for (let attempt = 0; attempt < 400 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.strictEqual(created.length, count + 1, 'one further runner is started');
      return created[count];
    };
    const toldCount = async (count: number, why: string): Promise<void> => {
      for (let attempt = 0; attempt < 400 && told.length < count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.strictEqual(told.length, count, why);
    };
    const base = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const click = async (): Promise<{ chain: StubTerminal; file: string }> => {
      git(root, 'reset', '-q', '--hard', base);
      await pageAfter({ type: 'refresh' }, PREPARE_MISSION);
      const before = created.length;
      send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'default' });
      const chain = created[before];
      writeTasks(root, PREPARE_MISSION, AUTO_BRIEFS);
      return { chain, file: chain.args[4] };
    };

    // No guideline stands: the step is skipped, and the task run carries the chain's report, its end told with the skip.
    let count = created.length;
    let { chain, file } = await click();
    assert.deepStrictEqual(told, [`started Derive and complete tasks {"stage":"derive","chained":true}`], 'told once, as its chain starts, in the Derive tasks step');
    fs.writeFileSync(file, '');
    let loop = await next(count + 1);
    assert.deepStrictEqual(told.slice(1), ['part Derive and complete tasks tasks'], 'its task run starts under the same report');
    close(chain);
    close(loop);
    await toldCount(3, 'its end is told once, at its task run');
    assert.strictEqual(
      told[2],
      `ended Derive and complete tasks ${JSON.stringify({ part: 'tasks', derived: titles, assigned: { taken: [], left: [], total: 3, skipped: AUTO_ASSIGN_SKIPPED }, taskRun: true })}`,
    );

    // The guideline stands and the step takes one task, leaving two: the report passes through the step to the task run.
    told.length = 0;
    git(root, 'reset', '-q', '--hard', base);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    const guided = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    git(root, 'reset', '-q', '--hard', guided);
    await pageAfter({ type: 'refresh' }, PREPARE_MISSION);
    count = created.length;
    send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'default' });
    chain = created[count];
    file = chain.args[4];
    writeTasks(root, PREPARE_MISSION, AUTO_BRIEFS);
    fs.writeFileSync(file, '');
    const assign = await next(count + 1);
    assert.deepStrictEqual(told.slice(1), ['part Derive and complete tasks assign'], 'its Auto-assign step starts under the same report');
    const left: [string, string][] = [
      ['Write The Docs', 'the print holds no entry for it'],
      ['Ship It', 'the print holds no entry for it'],
    ];
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([['Parse The Input', 'claude', 'opus', 'xhigh']], left));
    loop = await next(count + 2);
    assert.deepStrictEqual(told.slice(2), ['part Derive and complete tasks tasks']);
    close(chain);
    close(assign);
    close(loop);
    await toldCount(4, 'its end is told once, at its task run');
    assert.strictEqual(
      told[3],
      `ended Derive and complete tasks ${JSON.stringify({
        part: 'tasks',
        derived: titles,
        assigned: { taken: [{ title: 'Parse The Input', harness: 'claude', model: 'opus', effort: 'xhigh' }], left: left.map(([title, reason]) => ({ title, reason })), total: 3 },
        taskRun: true,
      })}`,
    );
  } finally {
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

test("a variant of the person's own joining Derive and complete tasks by its heading runs its lines as a chain alone, with no finished file, no Auto-assign step, and no task run", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const mission = 'pkg/mission_prepare_own/';
    const root = project(mission);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${mission}`);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    const lines = prepareAndExecuteLines(shipped);
    fs.writeFileSync(path.join(files, 'recipes.md'), `### Derive and complete tasks\n#### Mine\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const RUNNER = context.asAbsolutePath('runner.py');
    await pageAfter({ type: 'refresh' }, mission);
    const selected = await pageAfter({ type: 'selectVariant', mission, recipe: 'Derive and complete tasks', variant: 'Mine' }, mission);
    const entry = (selected.recipes as { recipes: { name: string; kind: string; endsInTaskRun?: boolean; variants: { name: string }[]; selected: number }[] }).recipes.find(
      (each) => each.name === 'Derive and complete tasks',
    );
    assert.deepStrictEqual([entry?.kind, entry?.endsInTaskRun, entry?.variants[entry.selected].name], ['runnable', undefined, 'Mine']);
    const count = created.length;
    send({ type: 'runRecipe', mission, recipe: 'Derive and complete tasks', variant: 'Mine' });
    assert.strictEqual(created.length, count + 1);
    const chain = created[count];
    assert.deepStrictEqual(chain.args.slice(0, 4), [RUNNER, 'chain', '--close-when-finished', '--'], 'run as a chain with no finished file');
    writeTasks(root, mission, AUTO_BRIEFS);
    for (const listener of [...closeListeners]) {
      listener(chain);
    }
    await new Promise((resolve) => setTimeout(resolve, 700));
    assert.strictEqual(created.length, count + 1, 'nothing follows its lines');
  } finally {
    process.env.HOME = home;
  }
});

test('the answer text, the goal, and the issue description are asked for in one input panel, an editor tab resolving on Run and starting nothing when cancelled or closed, while the scope and the note stay in input boxes', async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const missions = [ANSWERED, ISSUED, NOTED, BY_HAND];
    const root = project(...missions);
    for (const mission of missions) {
      fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), SELECTION_QUESTIONS);
    }
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    for (const mission of missions) {
      openWindow(mission);
    }
    await pageAfter({ type: 'refresh' }, ANSWERED);
    pane.startingOffers(context);

    /** The input panels the extension created beyond its first `from`. */
    const inputPanelsFrom = (from: number) => panels.slice(from).filter((each) => each.viewType === INPUT_VIEW_TYPE);
    /**
     * Starts `click` with `values` queued for its panels and boxes, and returns the terminal it
     * starts, or none, and the panels and boxes it opened, the panels as the stub's editor answered them.
     */
    const ask = async (click: () => void, values: string[]) => {
      const count = created.length;
      const panelCount = panels.length;
      const answeredCount = inputPanels.length;
      const boxCount = inputBoxes.length;
      typedValues.length = 0;
      typedValues.push(...values);
      click();
      for (let attempt = 0; attempt < 40 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      return {
        terminal: created.length === count ? undefined : created[created.length - 1],
        panels: inputPanelsFrom(panelCount),
        answered: inputPanels.slice(answeredCount),
        boxes: inputBoxes.slice(boxCount).map((box) => box.prompt),
      };
    };
    const answer = () => send({ type: 'questionButton', button: 'answerQuestion', mission: ANSWERED, question: 'Pane Layout', variant: 'default' });

    // The answer text: a panel cancelled, then one closed, starts nothing; one Run resolves the text, line breaks included.
    let run = await ask(answer, [CANCEL_PANEL]);
    assert.deepStrictEqual(run.answered, [{ title: 'Gurita: Answer', prompt: 'The answer, recorded as the decision' }], 'one panel asks for the answer text, its page posted the prompt');
    assert.deepStrictEqual(run.boxes, [], 'and no input box');
    assert.strictEqual(run.terminal, undefined, 'a panel cancelled starts nothing');
    assert.strictEqual(run.panels[0].dispose, undefined, 'and is closed');
    assert.match(run.panels[0].html, /<script [^>]*input\.js/, "the panel loads the input page's script");
    assert.doesNotMatch(run.panels[0].html, /page\.js|settings\.js/, 'and no other');
    run = await ask(answer, []);
    assert.strictEqual(run.panels.length, 1);
    assert.strictEqual(run.terminal, undefined, 'a panel whose tab is closed starts nothing');
    run = await ask(answer, ['Keep the layout.\n\nIt reads well.']);
    assert.ok(run.terminal !== undefined, 'Run starts the run');
    assert.strictEqual(run.panels[0].dispose, undefined, 'and closes the panel');
    assert.strictEqual(run.terminal.env?.GURITA_ANSWER_TEXT, 'Keep the layout.\n\nIt reads well.', 'the text reaches the line as typed, as its session variable');
    assert.ok(run.terminal.args.join(' ').includes('answer-open-question --mission ${GURITA_PATH} ${GURITA_SHORT_TITLE}. ${GURITA_ANSWER_TEXT}"'));

    // The issue description: cancelled, closed, and resolved.
    const issue = () => send({ type: 'taskButton', mission: ISSUED, variant: 'default' });
    run = await ask(issue, [CANCEL_PANEL]);
    assert.deepStrictEqual(run.answered, [{ title: 'Gurita: Issue', prompt: 'The issue, to be clarified into tasks for this mission' }]);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(issue, []);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(issue, ['The pane jumps.\nIt should not.']);
    assert.deepStrictEqual(run.boxes, []);
    assert.strictEqual(run.terminal?.env?.GURITA_ISSUE_DESCRIPTION, 'The pane jumps.\nIt should not.');

    // The goal, on New mission alone and on Define mission ahead of the scope, which stays in an input box.
    const newMission = () => void pane.runStartingRow(context, 'discussGoal');
    run = await ask(newMission, [CANCEL_PANEL]);
    assert.deepStrictEqual(run.answered, [{ title: 'Gurita: Goal', prompt: "The mission's goal" }]);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(newMission, []);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(newMission, ['Ship it.\nSoon.']);
    assert.strictEqual(run.terminal?.env?.GURITA_GOAL, 'Ship it.\nSoon.');
    const defineMission = () => void pane.runStartingRow(context, 'defineMission');
    run = await ask(defineMission, ['Ship more.', 'pkg']);
    assert.deepStrictEqual(run.answered.map((each) => each.title), ['Gurita: Goal']);
    assert.deepStrictEqual(run.boxes, ['The scope, the directory holding the core of the work, as a path from the project root'], 'the scope stays in an input box');
    assert.strictEqual(run.terminal?.env?.GURITA_GOAL, 'Ship more.');
    assert.strictEqual(run.terminal?.env?.GURITA_SCOPE, 'pkg');
    run = await ask(defineMission, [CANCEL_PANEL, 'pkg']);
    assert.deepStrictEqual(run.boxes, [], 'a goal panel cancelled asks for no scope');
    assert.strictEqual(run.terminal, undefined);
    closeStartingRuns();

    // The discussion note stays in an input box, and opens no panel.
    run = await ask(() => send({ type: 'questionButton', button: 'discussQuestion', mission: NOTED, question: 'Pane Layout', variant: 'default' }), ['A note']);
    assert.deepStrictEqual(run.panels, []);
    assert.deepStrictEqual(run.boxes, ['An optional note for the discussion, carried after the Short Title; leave it empty for none']);
    assert.ok(run.terminal !== undefined);

    // Driven by hand: a Run with nothing but blanks, or with no text, resolves nothing and keeps the panel open, its ready message answered each time with the prompt.
    answerPanels = false;
    const count = created.length;
    const panelCount = panels.length;
    send({ type: 'questionButton', button: 'answerQuestion', mission: BY_HAND, question: 'Pane Layout', variant: 'default' });
    for (let attempt = 0; attempt < 200 && inputPanelsFrom(panelCount).length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const [byHand] = inputPanelsFrom(panelCount);
    assert.ok(byHand?.receive !== undefined, 'the panel listens to its page');
    byHand.receive({ type: 'ready' });
    byHand.receive({ type: 'ready' });
    assert.deepStrictEqual(
      byHand.posts,
      [{ type: 'input', prompt: 'The answer, recorded as the decision' }, { type: 'input', prompt: 'The answer, recorded as the decision' }],
      'every ready message, a page loaded again included, is answered with the prompt',
    );
    byHand.receive({ type: 'run', value: ' \n ' });
    byHand.receive({ type: 'run' });
    byHand.receive({ type: 'run', value: ['text'] });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(created.length, count, 'a blank, missing, or non-text value starts nothing');
    assert.ok(byHand.dispose !== undefined, 'and leaves the panel open');
    byHand.receive({ type: 'run', value: 'Drop it.' });
    for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.strictEqual(created.length, count + 1);
    assert.strictEqual(created[created.length - 1].env?.GURITA_ANSWER_TEXT, 'Drop it.');
    assert.strictEqual(byHand.dispose, undefined, 'Run closes the panel');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    answerPanels = true;
    process.env.HOME = home;
  }
});

/**
 * Missions no earlier test holds: one live before any defining run, the one a Define mission run
 * defines, the one a New mission conversation defines, one made with no defining run going, one made
 * once a defining run's terminal closed, and one listed first by a re-read under way at a close.
 */
const BEFORE_DEFINE = 'pkg/mission_before_define/';
const DEFINED = 'pkg/mission_defined/';
const CONVERSED = 'pkg/mission_conversed/';
const OUTSIDE = 'pkg/mission_outside/';
const AFTER_CLOSE = 'pkg/mission_after_close/';
const RACED = 'pkg/mission_raced/';

test("the window of a mission a New mission or Define mission run made opens on the first full re-read listing it while the run's terminal is open, once, and no other mission's window opens by itself", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(BEFORE_DEFINE);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    // The run listeners as activation registers them: a closed run's terminal re-reads the live missions.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    pane.startingOffers(context);

    /** The mission windows the extension created beyond its first `from`. */
    const missionPanelsFrom = (from: number) => panels.slice(from).filter((each) => each.viewType === pane.MISSION_VIEW_TYPE);
    /** Runs the starting row `button`, typing the goal and, for Define mission, the scope, and returns its terminal. */
    const start = async (button: 'discussGoal' | 'defineMission'): Promise<StubTerminal> => {
      const count = created.length;
      typedValues.length = 0;
      typedValues.push(...(button === 'defineMission' ? ['Define one more.', 'pkg'] : ['Talk one through.']));
      void pane.runStartingRow(context, button);
      for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      assert.strictEqual(created.length, count + 1, 'the row starts one run');
      return created[created.length - 1];
    };
    /** Makes the mission `mission` titled `title` and commits its definition, as a defining run does. */
    const make = (mission: string, title: string): void => {
      fs.mkdirSync(path.join(root, mission), { recursive: true });
      fs.writeFileSync(path.join(root, mission, 'requirements.md'), `# ${title}\n\n## Goal\n\nA goal.\n`);
      fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), '<open-questions/>\n');
      fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), '# TASKS TODO\n');
      git(root, 'add', '.');
      git(root, 'commit', '-q', '-m', `Mission-definition: ${mission}`);
    };
    /** Closes `terminal` as the editor does. */
    const closeTerminalOf = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    /** Closes `terminal` and waits until the re-read it starts has posted the window of `BEFORE_DEFINE` its page. */
    const closeAndReread = async (terminal: StubTerminal): Promise<void> => {
      const from = windowOf.get(BEFORE_DEFINE)?.posts.length ?? 0;
      closeTerminalOf(terminal);
      await windowPosted(BEFORE_DEFINE, 'page', from);
    };

    // A Define mission run: its mission's window opens on the first re-read listing it, the terminal still open.
    let terminal = await start('defineMission');
    let panelCount = panels.length;
    make(DEFINED, 'Defined mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    let opened = missionPanelsFrom(panelCount);
    assert.strictEqual(opened.length, 1, 'one mission window opens while the run goes');
    assert.strictEqual(opened[0].title, 'Defined mission', "titled with the new mission's title");
    assert.ok(pane.openMissionWindows().includes(DEFINED), 'and it is the window of the mission the run defined');
    assert.ok(opened[0].active, 'as the active editor');
    // Once only: a window closed is not opened again by a later re-read, while the run goes or at its close.
    const dispose = opened[0].dispose;
    assert.ok(dispose !== undefined);
    opened[0].dispose = undefined;
    opened[0].receive = undefined;
    dispose();
    assert.ok(!pane.openMissionWindows().includes(DEFINED), 'the window is closed');
    panelCount = panels.length;
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    await closeAndReread(terminal);
    assert.deepStrictEqual(missionPanelsFrom(panelCount), [], 'the window opens once');

    // A New mission conversation that defines its mission opens its window the same way.
    terminal = await start('discussGoal');
    panelCount = panels.length;
    make(CONVERSED, 'Conversed mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    opened = missionPanelsFrom(panelCount);
    assert.strictEqual(opened.length, 1, "a New mission conversation's mission opens its window while the conversation goes");
    assert.strictEqual(opened[0].title, 'Conversed mission');
    assert.ok(pane.openMissionWindows().includes(CONVERSED));
    await closeAndReread(terminal);

    // A mission no defining run made opens nothing: one made with no run going, and one made once a run's terminal closed.
    panelCount = panels.length;
    make(OUTSIDE, 'Outside mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    terminal = await start('defineMission');
    await closeAndReread(terminal);
    make(AFTER_CLOSE, 'After close mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    assert.deepStrictEqual(missionPanelsFrom(panelCount), [], 'no window opens for a mission no defining run made');
    assert.ok(!pane.openMissionWindows().includes(OUTSIDE) && !pane.openMissionWindows().includes(AFTER_CLOSE));

    // A defining run that made no mission opens nothing, while it goes or at its close.
    terminal = await start('discussGoal');
    panelCount = panels.length;
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    await closeAndReread(terminal);
    assert.deepStrictEqual(missionPanelsFrom(panelCount), [], 'a run that created no mission opens no window');

    // A re-read started while the terminal was open and still under way at its close: the re-read kept in its place opens the window.
    terminal = await start('defineMission');
    panelCount = panels.length;
    make(RACED, 'Raced mission');
    const from = windowOf.get(BEFORE_DEFINE)?.posts.length ?? 0;
    send({ type: 'refresh' });
    closeTerminalOf(terminal);
    await windowPosted(BEFORE_DEFINE, 'page', from);
    for (let attempt = 0; attempt < 200 && !pane.openMissionWindows().includes(RACED); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    opened = missionPanelsFrom(panelCount);
    assert.strictEqual(opened.length, 1, 'the mission the run made opens its window');
    assert.ok(pane.openMissionWindows().includes(RACED));
  } finally {
    process.env.HOME = home;
  }
});

/** The mission of the Claude Desktop test, holding one open question with two alternatives. */
const DESK = 'pkg/mission_desk/';

/** The own file of the Claude Desktop test: a page recipe and a `Desktop` variant of every fixed-name button recipe it fires, each one claude-desktop line. */
const DESKTOP_OWN_TEXT = `### Desktop review
\`\`\`
claude-desktop "/gurita:review-mission-requirements --mission <path>"; # interactive
\`\`\`

### discuss-open-question
#### Desktop
\`\`\`
claude-desktop "/gurita:discuss-open-question --mission <path> <Short Title>. <note>"; # interactive
\`\`\`

### answer-open-question-with-alternative
#### Desktop
\`\`\`
claude-desktop "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>"; # interactive
\`\`\`

### discuss-new-task
#### Desktop
\`\`\`
claude-desktop "/gurita:discuss-new-task --mission <path> <issue description>"; # interactive
\`\`\`

### ask-in-mission-context
#### Desktop
\`\`\`
claude-desktop "/gurita:ask-in-mission-context --mission <path> <question>"; # interactive
\`\`\`

### discuss-mission-goal
#### Desktop
\`\`\`
claude-desktop "/gurita:discuss-mission-goal <goal>"; # interactive
\`\`\`
`;

test("every action of a mission's page and the New mission row whose variant is one claude-desktop line sends it to Claude Desktop through open, with its typed values written in and the project root as folder, starting no run", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(DESK);
    fs.writeFileSync(path.join(root, DESK, 'open_questions.xml'), SELECTION_QUESTIONS);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), DESKTOP_OWN_TEXT);
    fs.mkdirSync(path.join(fakeHome, '.gurita'));
    // The Settings window's pick of the Desktop variant as the default of every fixed-name button recipe.
    const fixed = ['discuss-open-question', 'answer-open-question-with-alternative', 'discuss-new-task', 'ask-in-mission-context', 'discuss-mission-goal'];
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: fixed.map((recipe) => ({ recipe, name: 'Desktop', origin: 'own' })) }),
    );
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    await pageAfter({ type: 'refresh' }, DESK);
    pane.startingOffers(context);
    const folder = `folder=${encodeURIComponent(root)}`;
    /** The runs earlier tests left held, none of them for this test's mission. */
    const held = runs.runningMissions();
    assert.ok(!held.includes(DESK));

    /** Fires `click` with `values` queued for its boxes and panels, and returns the prompt and folder of the one link it passed to open. */
    const sent = async (click: () => void, values: string[] = []): Promise<{ prompt: string | null; folder: string | null }> => {
      const terminals = created.length;
      const from = desktopOpens.length;
      typedValues.length = 0;
      typedValues.push(...values);
      click();
      for (let attempt = 0; attempt < 200 && desktopOpens.length === from; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      assert.strictEqual(desktopOpens.length, from + 1, 'the click passes one link to open');
      const call = desktopOpens[from];
      assert.strictEqual(call.file, 'open');
      assert.strictEqual(call.args.length, 1);
      assert.ok(call.args[0].startsWith('claude://code/new?q=') && call.args[0].endsWith(`&${folder}`), call.args[0]);
      assert.strictEqual(created.length, terminals, 'no terminal is created');
      assert.deepStrictEqual(runs.runningMissions(), held, 'no run is held');
      const link = new URL(call.args[0]);
      return { prompt: link.searchParams.get('q'), folder: link.searchParams.get('folder') };
    };

    notifications.length = 0;
    assert.deepStrictEqual(await sent(() => send({ type: 'runRecipe', mission: DESK, recipe: 'Desktop review', variant: 'default' })), {
      prompt: `/gurita:review-mission-requirements --mission ${DESK}`,
      folder: root,
    }, "a recipe button's variant is sent with the mission's path written in");
    assert.deepStrictEqual(
      await sent(() => send({ type: 'questionButton', button: 'discussQuestion', mission: DESK, question: 'Pane Layout', variant: 'Desktop' }), ['Keep it short']),
      { prompt: `/gurita:discuss-open-question --mission ${DESK} Pane Layout. Keep it short`, folder: root },
      'the discuss button with its note typed',
    );
    assert.deepStrictEqual(
      await sent(() => send({ type: 'alternativeButton', mission: DESK, question: 'Pane Layout', alternative: 'keep', variant: 'Desktop' })),
      { prompt: `/gurita:answer-open-question-with-alternative --mission ${DESK} Pane Layout. keep`, folder: root },
      'the answer-with-alternative button with the Short Title and the Alternative Id from the card',
    );
    assert.deepStrictEqual(
      await sent(() => send({ type: 'taskButton', mission: DESK, variant: 'Desktop' }), ['An issue, "quoted"']),
      { prompt: `/gurita:discuss-new-task --mission ${DESK} An issue, "quoted"`, folder: root },
      'the New task button with its issue typed into the input panel',
    );
    assert.deepStrictEqual(
      await sent(() => send({ type: 'askButton', mission: DESK, variant: 'Desktop' }), ['Why $HOME?']),
      { prompt: `/gurita:ask-in-mission-context --mission ${DESK} Why $HOME?`, folder: root },
      'the Ask in mission context button with its question typed',
    );
    assert.deepStrictEqual(
      await sent(() => void pane.runStartingRow(context, 'discussGoal'), ['A goal']),
      { prompt: '/gurita:discuss-mission-goal A goal', folder: root },
      'the New mission row with its goal typed, at the project root',
    );
    assert.deepStrictEqual(notifications, [], 'a send that went out shows nothing');

    // A failed send is shown in one error notification carrying the cause open reported, and starts nothing in its place.
    failDesktopOpen = { error: new Error('Command failed: open'), stderr: 'No application knows how to open URL claude://code/new.\n' };
    try {
      await sent(() => send({ type: 'runRecipe', mission: DESK, recipe: 'Desktop review', variant: 'default' }));
      for (let attempt = 0; attempt < 200 && notifications.length === 0; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    } finally {
      failDesktopOpen = undefined;
    }
    assert.deepStrictEqual(notifications, ['The action "Desktop review" could not be sent to Claude Desktop: No application knows how to open URL claude://code/new.']);
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

test('outside a local macOS window no variant whose line opens with claude-desktop is listed or selectable for an action, on the page, its buttons, or the New mission row', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(DESK);
    fs.writeFileSync(path.join(root, DESK, 'open_questions.xml'), SELECTION_QUESTIONS);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), DESKTOP_OWN_TEXT);
    fs.mkdirSync(path.join(fakeHome, '.gurita'));
    // The Desktop variant picked as the default of every fixed-name button recipe and enabled, as in a local macOS window.
    const fixed = ['discuss-open-question', 'answer-open-question-with-alternative', 'discuss-new-task', 'ask-in-mission-context', 'discuss-mission-goal'];
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: fixed.map((recipe) => ({ recipe, name: 'Desktop', origin: 'own' })), harnesses: { 'claude-desktop': { enabled: true } } }),
    );
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();

    /** The page's recipe names, the variants each fixed-name button and the New mission row offer, and the one each stands on. */
    const offers = async () => {
      const from = openWindow(DESK).posts.length;
      send({ type: 'refresh' });
      const message = await windowPosted(DESK, 'page', from);
      const mission = message.mission as { recipes: { recipes: PostedEntry[] } };
      const buttons = postedButtons(message);
      const offered = (key: string) => {
        const button = buttons[key];
        return button.state === 'offered' ? [button.variants.map((each) => each.name), button.variants[button.selected].name] : button.state;
      };
      const goal = pane.startingOffers(context).discussGoal;
      return {
        recipes: mission.recipes.recipes.map((entry) => entry.name),
        discussQuestion: offered('discussQuestion'),
        discussTask: offered('discussTask'),
        askMission: offered('askMission'),
        discussGoal: goal.state === 'offered' ? [goal.variants.map((each) => each.name), goal.variants[goal.selected].name] : goal.state,
      };
    };
    const local = await offers();
    assert.ok(local.recipes.includes('Desktop review'), 'in a local macOS window the Desktop variant is listed');
    assert.deepStrictEqual(local.discussTask, [['default', 'Desktop'], 'Desktop'], 'and selectable on a fixed-name button');
    assert.deepStrictEqual(local.discussGoal, [['default', 'Desktop'], 'Desktop'], 'and on the New mission row');

    for (const [platform, remoteName] of [
      ['linux', undefined],
      ['linux', 'wsl'],
      ['darwin', 'ssh-remote'],
    ] as const) {
      Object.defineProperty(process, 'platform', { ...realPlatform, value: platform });
      env.remoteName = remoteName;
      const where = `on ${platform}${remoteName === undefined ? ' in a local window' : ` in a ${remoteName} window`}`;
      try {
        const elsewhere = await offers();
        assert.ok(!elsewhere.recipes.includes('Desktop review'), `${where} the page lists no Desktop variant, though Claude Desktop is enabled`);
        assert.deepStrictEqual(elsewhere.recipes, local.recipes.filter((name) => name !== 'Desktop review'), 'every other recipe stays listed');
        for (const key of ['discussQuestion', 'discussTask', 'askMission', 'discussGoal'] as const) {
          assert.deepStrictEqual(elsewhere[key], [['default'], 'default'], `${where} ${key} offers no Desktop variant, its pick giving way to the default`);
        }
        const opens = desktopOpens.length;
        const terminals = created.length;
        send({ type: 'runRecipe', mission: DESK, recipe: 'Desktop review', variant: 'default' });
        send({ type: 'taskButton', mission: DESK, variant: 'Desktop' });
        await new Promise((resolve) => setTimeout(resolve, 200));
        assert.strictEqual(desktopOpens.length, opens, `${where} a click naming a Desktop variant sends nothing to Claude Desktop`);
        assert.strictEqual(created.length, terminals, 'and starts no run');
      } finally {
        Object.defineProperty(process, 'platform', { ...realPlatform, value: 'darwin' });
        env.remoteName = undefined;
      }
    }
    assert.deepStrictEqual(await offers(), local, 'back in a local macOS window the Desktop variants are listed and selected again');
  } finally {
    process.env.HOME = home;
  }
});

const TIMES_MISSION = 'pkg/mission_times/';

test("a mission's page is posted each completed task's time from its commit's Gurita-Duration trailer, its bar without the trailers, and, while its task run goes, the remaining task its session file reported last with the moment the run reached it, posted no longer once the run's terminal closes", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(TIMES_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const remaining = { 'First Task': 'Do the first.', 'Second Task': 'Do the second.' };
    writeTasks(root, TIMES_MISSION, { 'Timed Done': 'Done.', 'Untimed Done': 'Done too.', ...remaining });
    writeTasks(root, TIMES_MISSION, { 'Untimed Done': 'Done too.', ...remaining });
    fs.appendFileSync(path.join(root, TIMES_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Timed Done\n\n- The timed criterion\n\nGurita-Harness: claude\nGurita-Model: opus\nGurita-Effort: high\nGurita-Source: default\nGurita-Duration: 754s');
    writeTasks(root, TIMES_MISSION, remaining);
    fs.appendFileSync(path.join(root, TIMES_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Untimed Done\n\n- The untimed criterion\n\nGurita-Harness: claude');

    const page = await pageAfter({ type: 'refresh' }, TIMES_MISSION);
    const completed = page.completed as { state: string; tasks: Record<string, unknown>[] };
    assert.strictEqual(completed.state, 'read');
    assert.deepStrictEqual(
      completed.tasks.map(({ title, bar, duration }) => ({ title, bar, duration })),
      [
        { title: 'Untimed Done', bar: '- The untimed criterion', duration: undefined },
        { title: 'Timed Done', bar: '- The timed criterion', duration: 754 },
      ],
      "each completed task carries its commit's time, a commit with none no time, and every bar is drawn without its trailers",
    );
    assert.strictEqual('inFlight' in page, false, 'no task is in flight before a run starts');

    const count = created.length;
    send({ type: 'runRecipe', mission: TIMES_MISSION, recipe: 'Complete tasks', variant: 'default' });
    assert.strictEqual(created.length, count + 1, 'the click starts one runner');
    const run = created[created.length - 1];
    withoutPauseFile(run.args);
    const sessionFile = run.args[run.args.length - 3];
    // As the extension's run listener does once a run starts.
    pane.postRunning();
    const from = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    const file = (sessions: [string, number][]): string =>
      JSON.stringify({ sessions: sessions.map(([title, started], index) => ({ title, harness: 'claude', session_id: `session-${index}`, started })) }, null, 2) + '\n';
    fs.writeFileSync(sessionFile, file([['First Task', 1764251405]]));
    const flying = await pageWhere(TIMES_MISSION, from, (each) => each.inFlight !== undefined);
    assert.deepStrictEqual(flying.inFlight, { title: 'First Task', started: 1764251405 }, 'the task reported last, with the moment the run reached it');
    const next = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    fs.writeFileSync(sessionFile, file([['First Task', 1764251405], ['Second Task', 1764252159]]));
    const moved = await pageWhere(TIMES_MISSION, next, (each) => (each.inFlight as { title?: string } | undefined)?.title === 'Second Task');
    assert.deepStrictEqual(moved.inFlight, { title: 'Second Task', started: 1764252159 }, 'the next task reached is the one in flight');
    const gone = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    fs.writeFileSync(sessionFile, file([['First Task', 1764251405], ['Second Task', 1764252159], ['Dropped Task', 1764252200]]));
    await pageWhere(TIMES_MISSION, gone, (each) => each.inFlight === undefined);
    assert.strictEqual(runs.missionTaskInFlight(TIMES_MISSION)?.title, 'Dropped Task', 'the run reports a task the list does not hold');

    const closing = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    fs.writeFileSync(sessionFile, file([['Second Task', 1764252159]]));
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.strictEqual(runs.missionTaskInFlight(TIMES_MISSION), undefined, "the task in flight is let go at the terminal's close, a last report read at it included");
    const after = await pageWhere(TIMES_MISSION, closing, () => true);
    assert.strictEqual('inFlight' in after, false, "the page posted at the run's end carries no task in flight");
    assert.strictEqual(
      JSON.stringify(workspaceState.get(TASK_SESSIONS_KEY)).includes('started'),
      false,
      'the moment is never stored',
    );
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

// The Discord connection mark's posts: the bridge's Gateway client against a fake global
// `WebSocket` whose messages each test delivers, so no network connection is opened.

/** A Gateway socket the bridge opened, the test delivering Discord's messages and closes to it. */
class MarkSocket {
  static made: MarkSocket[] = [];
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {
    MarkSocket.made.push(this);
  }

  send(_data: string): void {}

  close(_code?: number): void {}

  deliver(payload: object): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  /** Hello, then READY: the session is ready, the connection up. */
  comeUp(): void {
    this.deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
    this.deliver({ op: 0, t: 'READY', s: 1, d: { session_id: 'session', resume_gateway_url: 'wss://resume.example' } });
  }
}

const MARKED = 'pkg/mission_marked/';
const MARK_TWO = 'mission_marked_two/';

test("every open mission window is posted each change of the Discord bridge's state the moment its events show it, and every page carries the state standing, none for a project never connected", async () => {
  const home = process.env.HOME;
  const realSocket = (globalThis as { WebSocket?: unknown }).WebSocket;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  (globalThis as { WebSocket: unknown }).WebSocket = MarkSocket;
  const bridge = require('../discordBridge') as typeof import('../discordBridge');
  try {
    const root = project(MARKED, MARK_TWO);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const [omega, two] = [openWindow(MARKED), openWindow(MARK_TWO)];
    const opened = [omega.posts.length, two.posts.length];
    send({ type: 'refresh' });
    await windowPosted(MARKED, 'page', opened[0], (message) => (message.mission as { path?: string }).path === MARKED);
    await windowPosted(MARK_TWO, 'page', opened[1], (message) => (message.mission as { path?: string }).path === MARK_TWO);
    /** The page posted next to the window of `mission` in answer to its ready message. */
    const pageNow = async (mission: string): Promise<Record<string, unknown>> => {
      const from = openWindow(mission).posts.length;
      send({ type: 'ready', mission });
      return windowPosted(mission, 'page', from);
    };
    /** Each window's posts from the counts `from`, taken at once, with no wait for a re-read. */
    const since = (from: [number, number]): [Record<string, unknown>[], Record<string, unknown>[]] => [omega.posts.slice(from[0]), two.posts.slice(from[1])];
    const counts = (): [number, number] => [omega.posts.length, two.posts.length];

    // A project never connected: no state is posted, and the page carries none.
    assert.strictEqual(bridge.bridgeState(), undefined);
    assert.ok(!('discord' in (await pageNow(MARKED))), 'a page of a project never connected carries no state');
    assert.ok(!omega.posts.some((message) => message.type === 'discord'), 'and no state is posted to it');

    // Refused: Discord rejects the token before the session is ready.
    let from = counts();
    bridge.openBridge('token');
    assert.deepStrictEqual(since(from), [[], []], 'a client that has told nothing yet posts nothing');
    MarkSocket.made[0].deliver({ op: 10, d: { heartbeat_interval: 41_250 } });
    MarkSocket.made[0].onclose?.({ code: 4004 });
    assert.deepStrictEqual(since(from), [[{ type: 'discord', state: 'refused' }], [{ type: 'discord', state: 'refused' }]], 'posted to every open window at once');
    assert.strictEqual((await pageNow(MARK_TWO)).discord, 'refused', 'a page posted afterwards carries the state standing');

    // Closed: the state is taken away.
    from = counts();
    bridge.closeBridge();
    assert.deepStrictEqual(since(from), [[{ type: 'discord' }], [{ type: 'discord' }]]);
    assert.ok(!('discord' in (await pageNow(MARKED))));

    // Up, then Reconnecting, then closed again, each posted the moment the client tells it.
    bridge.openBridge('token');
    from = counts();
    MarkSocket.made[1].comeUp();
    assert.deepStrictEqual(since(from), [[{ type: 'discord', state: 'up' }], [{ type: 'discord', state: 'up' }]]);
    assert.strictEqual((await pageNow(MARKED)).discord, 'up');
    from = counts();
    MarkSocket.made[1].onclose?.({ code: 1006 });
    assert.deepStrictEqual(since(from), [[{ type: 'discord', state: 'reconnecting' }], [{ type: 'discord', state: 'reconnecting' }]]);
    assert.strictEqual((await pageNow(MARK_TWO)).discord, 'reconnecting');
    from = counts();
    bridge.closeBridge();
    assert.deepStrictEqual(since(from), [[{ type: 'discord' }], [{ type: 'discord' }]], 'the retry is dropped with the bridge');
    assert.ok(!('discord' in (await pageNow(MARK_TWO))));
    assert.ok(
      [...omega.posts, ...two.posts].filter((message) => message.type === 'discord').every((message) => Object.keys(message).every((key) => key === 'type' || key === 'state')),
      'a state post carries the state alone, nothing of the page',
    );
  } finally {
    bridge.closeBridge();
    (globalThis as { WebSocket?: unknown }).WebSocket = realSocket;
    process.env.HOME = home;
  }
});

/** The live missions of the window-free test, no earlier test holding a run for any of them: open questions, remaining tasks, and tasks to derive. */
const FREE_QUESTIONS = 'pkg/mission_windowless_questions/';
const FREE_TASKS = 'pkg/mission_windowless_tasks/';
const FREE_DERIVE = 'pkg/mission_windowless_derive/';
/** The finished mission the window-free test runs Capture principles for, listed by no live read. */
const FREE_FINISHED = 'pkg/mission_windowless_finished/';
/** The live missions of the window-free refusal test, as above, and one whose task list does not read. */
const REFUSED_QUESTIONS = 'pkg/mission_refused_questions/';
const REFUSED_TASKS = 'pkg/mission_refused_tasks/';
const REFUSED_UNREAD = 'pkg/mission_refused_unread/';

/**
 * A fresh project for the window-free tests: `questions` holding the open question of the
 * button-selection test, `tasks` reviewed and holding the Auto-assign tests' remaining tasks,
 * `derive`, when given, reviewed with no question and no task, and `unread`, when given, a task list
 * holding a merge-conflict marker; the Auto-assign tests' guideline committed in the project root.
 */
function windowFreeProject(questions: string, tasks: string, derive?: string, unread?: string): string {
  const root = project(...[questions, tasks, derive, unread].filter((each): each is string => each !== undefined));
  fs.writeFileSync(path.join(root, questions, 'open_questions.xml'), SELECTION_QUESTIONS);
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
  for (const reviewed of [tasks, derive].filter((each): each is string => each !== undefined)) {
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${reviewed}`);
  }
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
 * Points the stub's editor at the project `root` for the window-free tests: the real shipped recipe
 * file, the button-selection test's own file, the bundled assigning prompt, an empty variant store
 * under `home`, the auto-close setting off, and nothing remembered in `workspaceState`.
 */
function windowFreeSetup(root: string, home: string): void {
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
async function readListing(...missions: string[]): Promise<void> {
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
function closeTerminal(terminal: StubTerminal): void {
  for (const listener of [...closeListeners]) {
    listener(terminal);
  }
}

/**
 * What a run's terminal was started with, as the window-free test compares a click's run with the
 * entry's: a task run's own files left out, and a chain's finished file, made afresh for each run,
 * standing as `FINISHED` once asserted to stand in a directory of its own under the temporary directory.
 */
function startedWith(terminal: StubTerminal): { name: string; args: string[]; env?: Record<string, string>; cwd?: string } {
  const args = terminal.args[1] === 'loop' ? withoutPauseFile(terminal.args) : [...terminal.args];
  const finished = args.indexOf('--finished-file');
  if (finished >= 0) {
    assert.ok(path.basename(path.dirname(args[finished + 1])).startsWith('gurita-chain-'), args[finished + 1]);
    args[finished + 1] = 'FINISHED';
  }
  return { name: terminal.name, args, env: terminal.env, cwd: terminal.cwd };
}

test("a caller holding no window starts every action of a mission's page, the rows that start a mission, the bootstrap, and Capture principles through startPageAction, on the variant a click selects, asking for nothing and opening no window, each run the one the page's click starts, a waiting terminal closed first", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = windowFreeProject(FREE_QUESTIONS, FREE_TASKS, FREE_DERIVE);
    windowFreeSetup(root, fakeHome);
    // What a click would run is remembered: a variant per recipe on the mission, one per alternative, and one per project for New mission.
    workspaceState.set(SELECTIONS_KEY, { [FREE_QUESTIONS]: { 'discuss-open-question': 'Gemini' } });
    workspaceState.set(ALTERNATIVE_SELECTIONS_KEY, rememberAlternativeSelection({}, FREE_QUESTIONS, 'Pane Layout', 'drop', 'Sonnet'));
    workspaceState.set(PROJECT_SELECTIONS_KEY, { 'discuss-mission-goal': 'Opus' });
    await readListing(FREE_QUESTIONS, FREE_TASKS, FREE_DERIVE);
    const windows = panels.length;
    const boxes = inputBoxes.length;
    notifications.length = 0;

    /** Starts `action` through the entry and returns its outcome and the one terminal it created, asserting it created one. */
    const start = async (action: import('../pane').PageAction): Promise<StubTerminal> => {
      const count = created.length;
      const outcome = await pane.startPageAction(context, action);
      assert.deepStrictEqual(outcome, { state: 'started' }, `${action.kind} starts`);
      assert.strictEqual(created.length, count + 1, `${action.kind} creates one terminal`);
      return created[created.length - 1];
    };
    /** What each action started with through the entry, by a name the click's run is compared under. */
    const free = new Map<string, ReturnType<typeof startedWith>>();
    const startAndClose = async (name: string, action: import('../pane').PageAction): Promise<StubTerminal> => {
      const terminal = await start(action);
      free.set(name, startedWith(terminal));
      closeTerminal(terminal);
      return terminal;
    };

    // A listed recipe, run as a chain on the variant its entry stands on, and ended at its end file, its terminal left waiting.
    const review = await start({ kind: 'recipe', mission: FREE_QUESTIONS, recipe: 'Review requirements' });
    free.set('recipe', startedWith(review));
    assert.strictEqual(review.name, `Gurita: Review requirements (${FREE_QUESTIONS})`);
    assert.strictEqual(review.cwd, root, 'the run starts at the project root');
    assert.strictEqual(review.env?.GURITA_PATH, FREE_QUESTIONS);
    assert.ok(review.endFile !== undefined, 'the run of a mission is handed its end file');
    fs.writeFileSync(review.endFile, '{"outcome": "finished", "line": null, "total": null, "skill": null}');
    for (let attempt = 0; attempt < 400 && !runs.waitingMissions().includes(FREE_QUESTIONS); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.deepStrictEqual(runs.waitingMissions(), [FREE_QUESTIONS], 'the ended run waits for its keypress');

    // A card's Discuss over that waiting terminal closes it first, then runs the variant remembered for it with the note trimmed.
    const discuss = await start({ kind: 'questionButton', button: 'discussQuestion', mission: FREE_QUESTIONS, question: 'Pane Layout', values: { note: '  Keep it short  ' } });
    free.set('discussQuestion', startedWith(discuss));
    assert.strictEqual(review.disposed, 1, 'the waiting terminal is disposed of first');
    assert.deepStrictEqual(runs.waitingMissions(), [], 'ending the waiting');
    assert.ok(discuss.args.join(' ').includes('agy -i "/gurita:discuss-open-question --mission ${GURITA_PATH} ${GURITA_SHORT_TITLE}. ${GURITA_NOTE}"'), 'the Gemini variant remembered for the mission runs');
    assert.strictEqual(discuss.env?.GURITA_SHORT_TITLE, 'Pane Layout');
    assert.strictEqual(discuss.env?.GURITA_NOTE, 'Keep it short', 'the optional note trimmed, as its box gives it');
    closeTerminal(discuss);

    const answer = await startAndClose('answerQuestion', { kind: 'questionButton', button: 'answerQuestion', mission: FREE_QUESTIONS, question: 'Pane Layout', values: { 'answer text': 'Keep the split.\n\nIt reads well.' } });
    assert.strictEqual(answer.env?.GURITA_ANSWER_TEXT, 'Keep the split.\n\nIt reads well.', 'the answer reaches the run exactly as typed, as its session variable');
    const alternative = await startAndClose('alternativeButton', { kind: 'alternativeButton', mission: FREE_QUESTIONS, question: 'Pane Layout', alternative: 'drop' });
    assert.ok(alternative.args.join(' ').includes('--model "sonnet" --effort high;'), 'the Sonnet variant remembered for that alternative runs');
    assert.strictEqual(alternative.env?.GURITA_ALTERNATIVE_ID, 'drop');
    const issue = await startAndClose('discussTask', { kind: 'missionAction', button: 'discussTask', mission: FREE_QUESTIONS, values: { 'issue description': 'An issue, "quoted"' } });
    assert.strictEqual(issue.env?.GURITA_ISSUE_DESCRIPTION, 'An issue, "quoted"');
    const ask = await startAndClose('askMission', { kind: 'missionAction', button: 'askMission', mission: FREE_QUESTIONS, values: { question: 'Why $HOME?' } });
    assert.strictEqual(ask.env?.GURITA_QUESTION, 'Why $HOME?');

    // The rows that start a mission and the bootstrap, belonging to no mission, on the variant the project remembers.
    const goal = await startAndClose('discussGoal', { kind: 'startingRow', button: 'discussGoal', values: { goal: 'A goal' } });
    assert.strictEqual(goal.name, 'Gurita: discuss-mission-goal');
    assert.ok(goal.args.join(' ').includes('--model "opus" --effort high; # interactive'), 'the Opus variant remembered for the project runs');
    assert.strictEqual(goal.endFile, undefined, 'a run for no mission is handed no end file');
    const define = await startAndClose('defineMission', { kind: 'startingRow', button: 'defineMission', values: { goal: 'A goal', scope: 'pkg' } });
    assert.deepStrictEqual([define.env?.GURITA_GOAL, define.env?.GURITA_SCOPE], ['A goal', 'pkg']);
    const bootstrap = await startAndClose('bootstrap', { kind: 'startingRow', button: 'bootstrap', values: {} });
    assert.strictEqual(bootstrap.name, 'Gurita: init-mission-base-workflow');

    // The task run, a pause requested and withdrawn while it goes, and Auto-assign once it closed.
    const taskRun = await start({ kind: 'recipe', mission: FREE_TASKS, recipe: 'Complete tasks' });
    free.set('taskRun', startedWith(taskRun));
    assert.strictEqual(taskRun.args[1], 'loop', 'Complete tasks starts the task run');
    assert.deepStrictEqual(taskRun.args.flatMap((arg, index) => (arg === '--task' ? [taskRun.args[index + 1]] : [])), Object.keys(AUTO_BRIEFS), 'handed every remaining task');
    const pauseFile = taskRun.args[taskRun.args.length - 1];
    assert.deepStrictEqual(await pane.startPageAction(context, { kind: 'pause', mission: FREE_TASKS, pause: true }), { state: 'started' });
    assert.strictEqual(fs.existsSync(pauseFile), true, "the pause writes the run's pause-request file");
    assert.deepStrictEqual(runs.pausingMissions(), [FREE_TASKS]);
    assert.deepStrictEqual(await pane.startPageAction(context, { kind: 'pause', mission: FREE_TASKS, pause: false }), { state: 'started' });
    assert.strictEqual(fs.existsSync(pauseFile), false, 'its withdrawal removes it');
    closeTerminal(taskRun);
    const assign = await start({ kind: 'autoAssign', mission: FREE_TASKS });
    assert.strictEqual(assign.args[1], 'assign', "Auto-assign starts the runner's assign");
    assert.deepStrictEqual(titlesHanded(assign.args), Object.keys(AUTO_BRIEFS));
    closeTerminal(assign);

    // A chain that ends in the task run, handed its finished file.
    const prepare = await startAndClose('prepare', { kind: 'recipe', mission: FREE_DERIVE, recipe: 'Derive and complete tasks' });
    assert.ok(prepare.args.includes('--finished-file'), 'Derive and complete tasks runs as a chain with a finished file');

    // Capture principles for a finished mission, held under its path.
    const capture = await start({ kind: 'capturePrinciples', mission: FREE_FINISHED });
    assert.strictEqual(capture.name, `Gurita: capture-mission-principle-updates (${FREE_FINISHED})`);
    assert.strictEqual(capture.env?.GURITA_PATH, FREE_FINISHED);
    assert.deepStrictEqual(runs.runningMissions().filter((mission) => mission === FREE_FINISHED), [FREE_FINISHED], 'the run is held under the finished mission');
    closeTerminal(capture);

    assert.strictEqual(panels.length, windows, 'no window, and no input panel, was opened');
    assert.strictEqual(inputBoxes.length, boxes, 'no input box was shown');
    assert.deepStrictEqual(notifications, [], 'and nothing was told at the machine');
    for (const mission of [FREE_QUESTIONS, FREE_TASKS, FREE_DERIVE]) {
      assert.ok(!pane.openMissionWindows().includes(mission), `no window of ${mission} is open`);
    }

    // Each run is the one the page's click starts, its values typed into VS Code's own input UI.
    const clicked = async (name: string, click: () => void, values: string[] = []): Promise<void> => {
      const count = created.length;
      typedValues.length = 0;
      typedValues.push(...values);
      click();
      for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      assert.strictEqual(created.length, count + 1, `the click of ${name} starts one run`);
      const terminal = created[created.length - 1];
      assert.deepStrictEqual(startedWith(terminal), free.get(name), `the click of ${name} starts what the entry started`);
      closeTerminal(terminal);
    };
    await pageAfter({ type: 'refresh' }, FREE_QUESTIONS);
    await clicked('recipe', () => send({ type: 'runRecipe', mission: FREE_QUESTIONS, recipe: 'Review requirements', variant: 'default' }));
    await clicked('discussQuestion', () => send({ type: 'questionButton', button: 'discussQuestion', mission: FREE_QUESTIONS, question: 'Pane Layout', variant: 'Gemini' }), ['  Keep it short  ']);
    await clicked('answerQuestion', () => send({ type: 'questionButton', button: 'answerQuestion', mission: FREE_QUESTIONS, question: 'Pane Layout', variant: 'default' }), ['Keep the split.\n\nIt reads well.']);
    await clicked('alternativeButton', () => send({ type: 'alternativeButton', mission: FREE_QUESTIONS, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' }));
    await clicked('discussTask', () => send({ type: 'taskButton', mission: FREE_QUESTIONS, variant: 'default' }), ['An issue, "quoted"']);
    await clicked('askMission', () => send({ type: 'askButton', mission: FREE_QUESTIONS, variant: 'default' }), ['Why $HOME?']);
    pane.startingOffers(context);
    await clicked('discussGoal', () => void pane.runStartingRow(context, 'discussGoal'), ['A goal']);
    await clicked('defineMission', () => void pane.runStartingRow(context, 'defineMission'), ['A goal', 'pkg']);
    await clicked('bootstrap', () => void pane.runStartingRow(context, 'bootstrap'));
    await pageAfter({ type: 'refresh' }, FREE_TASKS);
    await clicked('taskRun', () => send({ type: 'runRecipe', mission: FREE_TASKS, recipe: 'Complete tasks', variant: 'default' }));
    await pageAfter({ type: 'refresh' }, FREE_DERIVE);
    await clicked('prepare', () => send({ type: 'runRecipe', mission: FREE_DERIVE, recipe: 'Derive and complete tasks', variant: 'default' }));
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

test("startPageAction refuses, in the page's own words and telling nothing at the machine, an action of a mission not live, while a run of the mission goes, of a recipe, question, or alternative the page does not draw, of a button with no variant to run, with a required value missing or blank, a pause with no task run, Auto-assign with no guideline, and the task run of a task list that does not read", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = windowFreeProject(REFUSED_QUESTIONS, REFUSED_TASKS, undefined, REFUSED_UNREAD);
    windowFreeSetup(root, fakeHome);
    await readListing(REFUSED_QUESTIONS, REFUSED_TASKS, REFUSED_UNREAD);
    const windows = panels.length;
    const boxes = inputBoxes.length;
    notifications.length = 0;

    /** Starts `action` through the entry, asserting it is refused and starts nothing, and returns the refusal's words. */
    const refused = async (action: import('../pane').PageAction): Promise<string> => {
      const count = created.length;
      const outcome = await pane.startPageAction(context, action);
      assert.strictEqual(outcome.state, 'refused', `${action.kind} is refused`);
      assert.strictEqual(created.length, count, `${action.kind} starts nothing`);
      return outcome.state === 'refused' ? outcome.refusal : '';
    };

    assert.strictEqual(await refused({ kind: 'recipe', mission: 'pkg/mission_nowhere/', recipe: 'Review requirements' }), 'This mission is no longer live.', "the page's notice for a mission the read does not list");
    assert.strictEqual(pane.NOT_LIVE, 'This mission is no longer live.');
    assert.strictEqual(await refused({ kind: 'recipe', mission: REFUSED_QUESTIONS, recipe: 'Complete tasks' }), "Complete tasks is not among this mission's actions.", 'a recipe the page does not list at the step');
    assert.strictEqual(
      await refused({ kind: 'questionButton', button: 'answerQuestion', mission: REFUSED_QUESTIONS, question: 'Nowhere', values: { 'answer text': 'Yes.' } }),
      'Nowhere is not an open question of this mission.',
    );
    assert.strictEqual(await refused({ kind: 'alternativeButton', mission: REFUSED_QUESTIONS, question: 'Pane Layout', alternative: 'nowhere' }), 'nowhere is not an alternative of Pane Layout.');
    assert.strictEqual(
      await refused({ kind: 'questionButton', button: 'answerQuestion', mission: REFUSED_QUESTIONS, question: 'Pane Layout', values: { 'answer text': ' \n\t ' } }),
      'No answer text was typed, so nothing was started.',
      'an answer of nothing but blanks, which the input panel refuses',
    );
    assert.strictEqual(await refused({ kind: 'missionAction', button: 'askMission', mission: REFUSED_QUESTIONS, values: {} }), 'No question was typed, so nothing was started.');
    assert.strictEqual(await refused({ kind: 'startingRow', button: 'defineMission', values: { goal: 'A goal' } }), 'No scope was typed, so nothing was started.');
    assert.strictEqual(
      await refused({ kind: 'pause', mission: REFUSED_TASKS, pause: true }),
      `The pause of the task run of ${REFUSED_TASKS} could not be requested: no task run of it is going.`,
    );
    assert.strictEqual(
      await refused({ kind: 'pause', mission: REFUSED_TASKS, pause: false }),
      `The pause of the task run of ${REFUSED_TASKS} could not be withdrawn: no task run of it is going.`,
    );
    const unread = await refused({ kind: 'recipe', mission: REFUSED_UNREAD, recipe: 'Complete tasks' });
    assert.strictEqual(unread, pane.taskRunNotStarted(REFUSED_UNREAD, 'its task list could not be read.'));

    // A button and a row whose every variant runs on a disabled harness are refused for the cause they are drawn disabled for.
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.writeFileSync(store, JSON.stringify({ harnesses: { claude: { enabled: false } } }));
    const disabledTask = await refused({ kind: 'missionAction', button: 'discussTask', mission: REFUSED_QUESTIONS, values: { 'issue description': 'An issue' } });
    const disabledGoal = await refused({ kind: 'startingRow', button: 'defineMission', values: { goal: 'A goal', scope: '.' } });
    fs.writeFileSync(store, JSON.stringify({}));

    // Auto-assign with the guideline gone since the page drew its button.
    fs.renameSync(path.join(root, 'task_assignment_guideline.md'), path.join(fakeHome, 'guideline.md'));
    const noGuideline = await refused({ kind: 'autoAssign', mission: REFUSED_TASKS });
    assert.strictEqual(noGuideline, pane.autoAssignNotStarted(REFUSED_TASKS, 'no task_assignment_guideline.md stands in the project root.'));
    fs.renameSync(path.join(fakeHome, 'guideline.md'), path.join(root, 'task_assignment_guideline.md'));

    // While a run of the mission goes, every action of it is refused as the page's click is, its terminal not revealed.
    const going = created.length;
    assert.deepStrictEqual(await pane.startPageAction(context, { kind: 'recipe', mission: REFUSED_QUESTIONS, recipe: 'Review requirements' }), { state: 'started' });
    const run = created[going];
    const shows = run.shows.length;
    for (const action of [
      { kind: 'recipe', mission: REFUSED_QUESTIONS, recipe: 'Review requirements' },
      { kind: 'questionButton', button: 'discussQuestion', mission: REFUSED_QUESTIONS, question: 'Pane Layout', values: {} },
      { kind: 'alternativeButton', mission: REFUSED_QUESTIONS, question: 'Pane Layout', alternative: 'keep' },
      { kind: 'missionAction', button: 'askMission', mission: REFUSED_QUESTIONS, values: { question: 'Why?' } },
    ] as import('../pane').PageAction[]) {
      assert.strictEqual(await refused(action), runs.ALREADY_RUNNING, `${action.kind} is refused while the run goes`);
    }
    assert.strictEqual(run.shows.length, shows, "the refusal does not bring the run's terminal forward");
    assert.deepStrictEqual(notifications, [], 'no refusal is told at the machine');
    assert.strictEqual(panels.length, windows, 'no window, and no input panel, was opened');
    assert.strictEqual(inputBoxes.length, boxes, 'no input box was shown');

    // Each refusal the page tells is told by its click in the same words, and each disabled cause drawn in them.
    const told = async (click: () => void): Promise<string[]> => {
      notifications.length = 0;
      const count = created.length;
      click();
      for (let attempt = 0; attempt < 100 && notifications.length === 0; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.strictEqual(created.length, count, 'the click starts nothing');
      return [...notifications];
    };
    fs.writeFileSync(store, JSON.stringify({ harnesses: { claude: { enabled: false } } }));
    const at = openWindow(REFUSED_QUESTIONS).posts.length;
    send({ type: 'refresh' });
    const drawn = postedButtons(await windowPosted(REFUSED_QUESTIONS, 'page', at));
    assert.deepStrictEqual(drawn.discussTask, { state: 'disabled', cause: disabledTask }, 'the page draws the button disabled for the same cause');
    const goalRow = pane.startingOffers(context).defineMission;
    assert.ok(goalRow.state === 'disabled');
    assert.strictEqual(disabledGoal, goalRow.cause, 'the side-bar row is drawn disabled for the same cause');
    assert.deepStrictEqual(await told(() => void pane.runStartingRow(context, 'defineMission')), [disabledGoal], "and the row's click tells it");
    fs.writeFileSync(store, JSON.stringify({}));
    await pageAfter({ type: 'refresh' }, REFUSED_QUESTIONS);
    assert.deepStrictEqual(await told(() => send({ type: 'runRecipe', mission: REFUSED_QUESTIONS, recipe: 'Review requirements', variant: 'default' })), [runs.ALREADY_RUNNING]);
    closeTerminal(run);
    await pageAfter({ type: 'refresh' }, REFUSED_UNREAD);
    assert.deepStrictEqual(await told(() => send({ type: 'runRecipe', mission: REFUSED_UNREAD, recipe: 'Complete tasks', variant: 'default' })), [unread]);
    const page = await pageAfter({ type: 'refresh' }, REFUSED_TASKS);
    assert.deepStrictEqual(page.autoAssign, { guideline: true }, 'the page draws Auto-assign enabled while the guideline stands');
    fs.renameSync(path.join(root, 'task_assignment_guideline.md'), path.join(fakeHome, 'guideline.md'));
    assert.deepStrictEqual(await told(() => send({ type: 'autoAssign', mission: REFUSED_TASKS })), [noGuideline], 'a click once it is gone tells the same words');
  } finally {
    process.env.HOME = home;
  }
});

/** The live missions of the status-message test, one at each step the shipped recipes declare a chain for. */
const STATUS_QUESTIONS = 'pkg/mission_status_questions/';
const STATUS_TASKS = 'pkg/mission_status_tasks/';
const STATUS_DERIVE = 'pkg/mission_status_derive/';
const STATUS_FINISH = 'pkg/mission_status_finish/';

/** Two own recipes of the status-message test, declaring no step, so every page lists them: a chain ending in an interactive Codex line, and one whose last line goes to Claude Desktop. */
const STATUS_OWN_TEXT = `${SELECTION_OWN_TEXT}
### Codex Chain
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "opus" --effort high;
codex '$gurita:recommend-all-open-questions --mission <path>' --dangerously-bypass-approvals-and-sandbox -m "gpt-5.5" -c model_reasoning_effort=high; # interactive
\`\`\`

### Desktop Chain
\`\`\`
claude -p "/gurita:review-mission-requirements --mission <path>" --model "opus" --effort high;
claude-desktop "/gurita:recommend-all-open-questions --mission <path>"; # interactive
\`\`\`
`;

test("a mission's status message in Discord draws the buttons its page lists for its step and Auto-assign, Pause execution or Cancel pause while a task run goes, and a click on each starts through the page's own start, refused in the page's words, a run already going among them, and in Discord's own for a variant sent to Claude Desktop or holding an interactive line on Antigravity or Codex", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const realFetch = globalThis.fetch;
  try {
    const root = windowFreeProject(STATUS_QUESTIONS, STATUS_TASKS, STATUS_DERIVE);
    // A mission whose tasks were all completed, standing at finish.
    fs.mkdirSync(path.join(root, STATUS_FINISH), { recursive: true });
    fs.writeFileSync(path.join(root, STATUS_FINISH, 'requirements.md'), '# A mission\n\n## Goal\n\nA goal.\n');
    fs.writeFileSync(path.join(root, STATUS_FINISH, 'open_questions.xml'), '<open-questions/>\n');
    fs.writeFileSync(path.join(root, STATUS_FINISH, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Mission-definition: ${STATUS_FINISH}`);
    writeTasks(root, STATUS_FINISH, { 'The Only Task': 'Do it.' });
    fs.writeFileSync(path.join(root, STATUS_FINISH, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Task-completion: The Only Task');
    windowFreeSetup(root, fakeHome);
    const own = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(own, 'recipes.md'), STATUS_OWN_TEXT);
    workspace.settings = { ownRecipesFile: path.join(own, 'recipes.md'), autoCloseFinishedRuns: false };
    workspaceState.set(SELECTIONS_KEY, { [STATUS_QUESTIONS]: { 'discuss-open-question': 'Gemini' } });
    await readListing(STATUS_QUESTIONS, STATUS_TASKS, STATUS_DERIVE, STATUS_FINISH);

    // The buttons at each step: the page's recipe list, its primary one marked, then the mission-wide row.
    const drawn = (mission: string) => statusButtons(mission, pane.statusActions(context, mission));
    const labels = (mission: string) => allButtons(drawn(mission)).map((button) => (button.primary ? `*${button.label}` : button.label));
    const ownRows = ['Codex Chain', 'Desktop Chain'];
    assert.deepStrictEqual(labels(STATUS_QUESTIONS), ['*Review requirements', 'Approve picks and review again', ...ownRows, NEW_TASK_LABEL, ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL], 'first review round, a question open');
    assert.deepStrictEqual(labels(STATUS_DERIVE), ['Approve picks and review again', '*Derive tasks', 'Derive and complete tasks', ...ownRows, NEW_TASK_LABEL, ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL], 'derive tasks');
    assert.deepStrictEqual(labels(STATUS_TASKS), ['*Complete tasks', ...ownRows, NEW_TASK_LABEL, ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL], 'execute tasks');
    assert.deepStrictEqual(labels(STATUS_FINISH), ['*Finish mission', ...ownRows, NEW_TASK_LABEL, ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL], 'finish');
    assert.strictEqual(pane.statusActions(context, 'pkg/mission_nowhere/'), undefined, 'a mission the read does not list draws nothing');

    // The project connected, one user listed, and Discord's transport a fake recording every answer.
    const secrets = new Map<string, string>();
    const discordContext = {
      ...context,
      secrets: {
        get: (key: string) => Promise.resolve(secrets.get(key)),
        store: (key: string, value: string) => (secrets.set(key, value), Promise.resolve()),
        delete: (key: string) => (secrets.delete(key), Promise.resolve()),
      },
    } as unknown as import('vscode').ExtensionContext;
    const LISTED = '3300000000000000003';
    workspaceState.set(BRIDGE_KEY, { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [LISTED], categoryId: '4400000000000000004', missionChannels: {} });
    await storeToken(discordContext, 'bot-token');
    const answers: string[] = [];
    globalThis.fetch = (async (url: string, init: { body?: string }) => {
      assert.ok(String(url).startsWith('https://discord.com/api/v10/interactions/'), `only the click's callback is reached, not ${url}`);
      answers.push(JSON.parse(init.body ?? '{}').data.content);
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    notifications.length = 0;
    const opens = desktopOpens.length;

    /** Clicks the button labelled `label` on the status message of `mission`, as the listed user, and returns the answer and the terminals it created. */
    const click = async (mission: string, label: string): Promise<{ answer: string; started: StubTerminal[] }> => {
      const button = allButtons(drawn(mission)).find((each) => each.label === label);
      assert.ok(button !== undefined, `${label} is drawn on ${mission}'s status message`);
      assert.ok(discordMissions.drawnButtons(discordContext).some((each) => each.key === button.key), 'a click resolves against the buttons the bridge draws');
      const count = created.length;
      const before = answers.length;
      await discordMissions.takeInteraction(discordContext, {
        id: '7700000000000000007',
        application_id: '1100000000000000001',
        type: 3,
        token: 'interaction-token',
        data: { custom_id: button.key },
        member: { user: { id: LISTED } },
        message: { id: '6600000000000000006', channel_id: '5500000000000000005' },
      });
      assert.strictEqual(answers.length, before + 1, 'the click is answered once');
      return { answer: answers[answers.length - 1], started: created.slice(count) };
    };

    // Discord's own refusals, with their reasons, starting nothing and sending nothing to Claude Desktop.
    assert.deepStrictEqual(await click(STATUS_DERIVE, 'Desktop Chain'), { answer: refusedAnswer('Desktop Chain', DESKTOP_REFUSAL), started: [] });
    assert.deepStrictEqual(await click(STATUS_DERIVE, 'Codex Chain'), { answer: refusedAnswer('Codex Chain', interactiveRefusal('Codex')), started: [] });
    assert.strictEqual(desktopOpens.length, opens, 'nothing is sent to Claude Desktop');
    const oneLine = await pane.startPageAction(context, { kind: 'questionButton', button: 'discussQuestion', mission: STATUS_QUESTIONS, question: 'Pane Layout', values: {} }, discordRefusal);
    assert.deepStrictEqual(oneLine, { state: 'refused', refusal: interactiveRefusal('Antigravity') }, 'an action of one interactive Antigravity line');

    // A chain started from Discord, then a second click refused in the page's words, before Discord's own.
    const derive = await click(STATUS_DERIVE, 'Derive tasks');
    assert.strictEqual(derive.answer, startedAnswer('Derive tasks'));
    assert.strictEqual(derive.started.length, 1);
    assert.strictEqual(derive.started[0].name, `Gurita: Derive tasks (${STATUS_DERIVE})`);
    assert.strictEqual(derive.started[0].env?.GURITA_PATH, STATUS_DERIVE);
    assert.deepStrictEqual(await click(STATUS_DERIVE, 'Derive tasks'), { answer: refusedAnswer('Derive tasks', runs.ALREADY_RUNNING), started: [] });
    assert.deepStrictEqual(await click(STATUS_DERIVE, 'Desktop Chain'), { answer: refusedAnswer('Desktop Chain', runs.ALREADY_RUNNING), started: [] }, "the page's refusal is weighed first");
    closeTerminal(derive.started[0]);

    // The task run, and while it goes Pause execution, then Cancel pause, on the status message.
    const taskRun = await click(STATUS_TASKS, 'Complete tasks');
    assert.strictEqual(taskRun.answer, startedAnswer('Complete tasks'));
    assert.strictEqual(taskRun.started[0].args[1], 'loop', 'Complete tasks starts the task run');
    assert.deepStrictEqual(labels(STATUS_TASKS), ['*Complete tasks', ...ownRows, PAUSE_LABEL, NEW_TASK_LABEL, ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL], 'Pause execution while the task run goes');
    const pauseFile = taskRun.started[0].args[taskRun.started[0].args.length - 1];
    assert.deepStrictEqual(await click(STATUS_TASKS, PAUSE_LABEL), { answer: startedAnswer(PAUSE_LABEL), started: [] });
    assert.strictEqual(fs.existsSync(pauseFile), true, "the click writes the run's pause-request file");
    assert.deepStrictEqual(labels(STATUS_TASKS), ['*Complete tasks', ...ownRows, CANCEL_PAUSE_LABEL, NEW_TASK_LABEL, ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL], 'Cancel pause while the pause is pending');
    assert.deepStrictEqual(await click(STATUS_TASKS, CANCEL_PAUSE_LABEL), { answer: startedAnswer(CANCEL_PAUSE_LABEL), started: [] });
    assert.strictEqual(fs.existsSync(pauseFile), false, 'the withdrawal removes it');
    assert.deepStrictEqual(await click(STATUS_TASKS, AUTO_ASSIGN_LABEL), { answer: refusedAnswer(AUTO_ASSIGN_LABEL, runs.ALREADY_RUNNING), started: [] });
    closeTerminal(taskRun.started[0]);
    assert.deepStrictEqual(labels(STATUS_TASKS), ['*Complete tasks', ...ownRows, NEW_TASK_LABEL, ASK_MISSION_LABEL, AUTO_ASSIGN_LABEL], 'no pause button once the run ended');

    // Auto-assign, started from Discord.
    const assign = await click(STATUS_TASKS, AUTO_ASSIGN_LABEL);
    assert.strictEqual(assign.answer, startedAnswer(AUTO_ASSIGN_LABEL));
    assert.strictEqual(assign.started[0].args[1], 'assign', "Auto-assign starts the runner's assign");
    closeTerminal(assign.started[0]);

    // At the machine the variants Discord refuses run as they always have.
    const count = created.length;
    assert.deepStrictEqual(await pane.startPageAction(context, { kind: 'recipe', mission: STATUS_DERIVE, recipe: 'Codex Chain' }), { state: 'started' });
    assert.strictEqual(created.length, count + 1);
    closeTerminal(created[created.length - 1]);
    assert.deepStrictEqual(notifications, [], 'nothing was told at the machine');
  } finally {
    globalThis.fetch = realFetch;
    process.env.HOME = home;
  }
});

test("a question's card in Discord draws Answer with this alternative per alternative, Answer, Discuss, and Show full card, each on the variant its page selects, and a click starts the page's own run with the Short Title and the Alternative Id, Answer and Discuss through their modals, while Show full card starts nothing and answers with the whole card", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const realFetch = globalThis.fetch;
  try {
    const root = windowFreeProject(STATUS_QUESTIONS, STATUS_TASKS);
    windowFreeSetup(root, fakeHome);
    await readListing(STATUS_QUESTIONS, STATUS_TASKS);

    const read = pane.sessionRead();
    assert.ok(read.state === 'read');
    const documents = read.missions.find((each) => each.mission.path === STATUS_QUESTIONS)?.documents;
    assert.ok(documents !== undefined && documents.questions.state === 'read');
    const question = documents.questions.questions[0];
    assert.strictEqual(question.id, 'Pane Layout');

    // What the card draws, from the page's own selections: the shipped default where nothing is selected.
    const actions = pane.cardActions(context, STATUS_QUESTIONS);
    assert.ok(actions !== undefined);
    assert.deepStrictEqual([...actions.keys()], ['Pane Layout']);
    const card = actions.get('Pane Layout');
    assert.ok(card !== undefined);
    assert.strictEqual(card.answer.variants, 1, 'Answer offers the shipped variant alone');
    assert.strictEqual(card.discuss.variants, 2, 'Discuss offers the shipped variant and Gemini');
    assert.deepStrictEqual([...card.alternatives.keys()], ['keep', 'drop']);
    const shipped = card.alternatives.get('drop')?.variant;
    assert.ok(shipped !== undefined && shipped !== 'Sonnet', 'each alternative stands on the default');
    assert.strictEqual(pane.cardActions(context, 'pkg/mission_nowhere/'), undefined, 'a mission the read does not list draws nothing');
    assert.deepStrictEqual(pane.cardActions(context, STATUS_TASKS), new Map(), 'a mission holding no open question draws no card');

    const drawnCard = () => cardButtons(STATUS_QUESTIONS, question, pane.cardActions(context, STATUS_QUESTIONS)?.get('Pane Layout'));
    const before = drawnCard();
    assert.deepStrictEqual(allCardButtons(before).map((button) => button.label), [
      `${ALTERNATIVE_LABEL}: keep (${shipped})`,
      `${ALTERNATIVE_LABEL}: drop (${shipped})`,
      ANSWER_LABEL,
      `${DISCUSS_LABEL} (${card.discuss.variant})`,
      SHOW_FULL_CARD_LABEL,
    ]);

    // Another variant selected on the page for one alternative: its button names it, and the one drawn before is stale.
    workspaceState.set(ALTERNATIVE_SELECTIONS_KEY, rememberAlternativeSelection({}, STATUS_QUESTIONS, 'Pane Layout', 'drop', 'Sonnet'));
    const after = drawnCard();
    assert.strictEqual(after.alternatives[1].label, `${ALTERNATIVE_LABEL}: drop (Sonnet)`);
    assert.notStrictEqual(after.alternatives[1].key, before.alternatives[1].key, 'a changed selection makes the button drawn before stale');
    assert.strictEqual(after.alternatives[0].key, before.alternatives[0].key, "the other alternative's button stands");

    // The project connected, one user listed, and Discord's transport a fake recording every answer.
    const secrets = new Map<string, string>();
    const discordContext = {
      ...context,
      secrets: {
        get: (key: string) => Promise.resolve(secrets.get(key)),
        store: (key: string, value: string) => (secrets.set(key, value), Promise.resolve()),
        delete: (key: string) => (secrets.delete(key), Promise.resolve()),
      },
    } as unknown as import('vscode').ExtensionContext;
    const LISTED = '3300000000000000003';
    workspaceState.set(BRIDGE_KEY, { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [LISTED], categoryId: '4400000000000000004', missionChannels: {} });
    await storeToken(discordContext, 'bot-token');
    const sent: { url: string; body: { type?: number; data?: Record<string, unknown>; content?: string; flags?: number } }[] = [];
    globalThis.fetch = (async (url: string, init: { body?: string }) => {
      assert.ok(String(url).startsWith('https://discord.com/api/v10/interactions/'), `only the interaction's callback is reached, not ${url}`);
      sent.push({ url: String(url), body: JSON.parse(init.body ?? '{}') });
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    notifications.length = 0;
    const opened = { panels: panels.length, boxes: inputBoxes.length };
    const drawnKeys = new Set(discordMissions.drawnButtons(discordContext).map((each) => each.key));
    for (const button of allCardButtons(after)) {
      assert.ok(drawnKeys.has(button.key), `a click on ${button.label} resolves against the buttons the bridge draws`);
    }
    assert.ok(!drawnKeys.has(before.alternatives[1].key), 'the stale one does not');

    const interaction = (type: number, data: Record<string, unknown>) => ({
      id: '7700000000000000007',
      application_id: '1100000000000000001',
      type,
      token: 'interaction-token',
      data,
      member: { user: { id: LISTED } },
      message: { id: '6600000000000000006', channel_id: '5500000000000000005' },
    });
    /** Takes `data` and returns the one callback it was answered with and the terminals it created. */
    const take = async (data: Record<string, unknown>) => {
      const count = created.length;
      const from = sent.length;
      await discordMissions.takeInteraction(discordContext, data);
      assert.strictEqual(sent.length, from + 1, 'answered once');
      return { callback: sent[sent.length - 1].body, started: created.slice(count) };
    };
    const submit = (key: string, name: string, value: string) =>
      interaction(5, { custom_id: key, components: [{ type: 18, id: 1, component: { type: 4, id: 2, custom_id: name, value } }] });

    // Answer with this alternative: the page's run, on the variant selected, with the Short Title and the Alternative Id.
    const alternative = await take(interaction(3, { custom_id: after.alternatives[1].key }));
    assert.strictEqual(alternative.callback.data?.content, `Started: ${ALTERNATIVE_LABEL}: drop (Sonnet).`);
    assert.strictEqual(alternative.started.length, 1);
    assert.strictEqual(alternative.started[0].env?.GURITA_PATH, STATUS_QUESTIONS);
    assert.strictEqual(alternative.started[0].env?.GURITA_SHORT_TITLE, 'Pane Layout');
    assert.strictEqual(alternative.started[0].env?.GURITA_ALTERNATIVE_ID, 'drop');
    assert.ok(alternative.started[0].args.join(' ').includes('--model "sonnet"'), 'the Sonnet variant selected for that alternative runs');
    closeTerminal(alternative.started[0]);

    // Answer: its modal, then the page's run with the Short Title and the answer as typed.
    const answer = after.rest[0];
    assert.ok('asks' in answer && answer.asks !== undefined);
    const answerModal = await take(interaction(3, { custom_id: answer.key }));
    assert.strictEqual(answerModal.callback.type, 9, 'answered with a modal');
    assert.deepStrictEqual((answerModal.callback.data?.components as { component: { custom_id: string } }[]).map((each) => each.component.custom_id), ['answer text']);
    assert.deepStrictEqual(answerModal.started, [], 'the click starts nothing');
    const answered = await take(submit(answer.key, 'answer text', 'Keep it, "as is".\n'));
    assert.strictEqual(answered.callback.data?.content, startedAnswer(ANSWER_LABEL));
    assert.strictEqual(answered.started[0].env?.GURITA_SHORT_TITLE, 'Pane Layout');
    assert.strictEqual(answered.started[0].env?.GURITA_ANSWER_TEXT, 'Keep it, "as is".\n');
    assert.ok(answered.started[0].args.join(' ').includes('/gurita:answer-open-question --mission ${GURITA_PATH} ${GURITA_SHORT_TITLE}. ${GURITA_ANSWER_TEXT}'));
    closeTerminal(answered.started[0]);

    // Discuss: its modal asking for the optional note, then the page's run with the Short Title.
    const discuss = after.rest[1];
    const discussModal = await take(interaction(3, { custom_id: discuss.key }));
    assert.strictEqual(discussModal.callback.type, 9);
    const noteInput = (discussModal.callback.data?.components as { component: { custom_id: string; required: boolean } }[])[0].component;
    assert.deepStrictEqual([noteInput.custom_id, noteInput.required], ['note', false], 'the note is optional');
    const discussed = await take(submit(discuss.key, 'note', ''));
    assert.strictEqual(discussed.callback.data?.content, startedAnswer(discuss.label));
    assert.strictEqual(discussed.started[0].env?.GURITA_SHORT_TITLE, 'Pane Layout');
    assert.ok(discussed.started[0].args.join(' ').includes('/gurita:discuss-open-question --mission ${GURITA_PATH} ${GURITA_SHORT_TITLE}'));
    closeTerminal(discussed.started[0]);

    // Show full card: the whole card, seen only by whoever clicked, nothing started.
    const shown = await take(interaction(3, { custom_id: after.rest[2].key }));
    assert.deepStrictEqual(shown.callback, {
      type: 4,
      data: { content: fullCardParts(question)[0], flags: 64, allowed_mentions: { parse: [] } },
    });
    assert.ok(String(shown.callback.data?.content).includes('**keep**\nKeep it.'));
    assert.deepStrictEqual(shown.started, []);

    assert.deepStrictEqual({ panels: panels.length, boxes: inputBoxes.length }, opened, 'no input panel or box was opened at the machine');
    assert.deepStrictEqual(notifications, [], 'nothing was told at the machine');
  } finally {
    globalThis.fetch = realFetch;
    process.env.HOME = home;
  }
});

test("New task and Ask in mission context on a mission's status message open their modal, starting nothing, and its submission starts the page's own run with the value reaching the run's environment exactly as typed, a blank one refused in the page's words", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const realFetch = globalThis.fetch;
  try {
    const root = windowFreeProject(STATUS_QUESTIONS, STATUS_TASKS, STATUS_DERIVE);
    windowFreeSetup(root, fakeHome);
    await readListing(STATUS_QUESTIONS, STATUS_TASKS, STATUS_DERIVE);

    const secrets = new Map<string, string>();
    const discordContext = {
      ...context,
      secrets: {
        get: (key: string) => Promise.resolve(secrets.get(key)),
        store: (key: string, value: string) => (secrets.set(key, value), Promise.resolve()),
        delete: (key: string) => (secrets.delete(key), Promise.resolve()),
      },
    } as unknown as import('vscode').ExtensionContext;
    const LISTED = '3300000000000000003';
    workspaceState.set(BRIDGE_KEY, { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [LISTED], categoryId: '4400000000000000004', missionChannels: {} });
    await storeToken(discordContext, 'bot-token');
    const callbacks: { type: number; data: Record<string, unknown> }[] = [];
    globalThis.fetch = (async (url: string, init: { body?: string }) => {
      assert.ok(String(url).startsWith('https://discord.com/api/v10/interactions/'), `only the interaction's callback is reached, not ${url}`);
      callbacks.push(JSON.parse(init.body ?? '{}'));
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    notifications.length = 0;
    const opened = { panels: panels.length, boxes: inputBoxes.length };

    const buttonOf = (mission: string, label: string) => {
      const button = allButtons(statusButtons(mission, pane.statusActions(context, mission))).find((each) => each.label === label);
      assert.ok(button !== undefined, `${label} is drawn on ${mission}'s status message`);
      return button;
    };
    const interaction = (type: number, data: Record<string, unknown>) => ({
      id: '7700000000000000007',
      application_id: '1100000000000000001',
      type,
      token: 'interaction-token',
      data,
      member: { user: { id: LISTED } },
      message: { id: '6600000000000000006', channel_id: '5500000000000000005' },
    });
    /** Takes `data` and returns the one callback it was answered with and the terminals it created. */
    const take = async (data: Record<string, unknown>) => {
      const count = created.length;
      const before = callbacks.length;
      await discordMissions.takeInteraction(discordContext, data);
      assert.strictEqual(callbacks.length, before + 1, 'answered once');
      return { callback: callbacks[callbacks.length - 1], started: created.slice(count) };
    };
    const submit = (key: string, name: string, value: string) =>
      interaction(5, { custom_id: key, components: [{ type: 18, id: 1, component: { type: 4, id: 2, custom_id: name, value } }] });

    for (const [label, name, variable, skill] of [
      [NEW_TASK_LABEL, 'issue description', 'GURITA_ISSUE_DESCRIPTION', 'discuss-new-task'],
      [ASK_MISSION_LABEL, 'question', 'GURITA_QUESTION', 'ask-in-mission-context'],
    ] as const) {
      const button = buttonOf(STATUS_TASKS, label);
      assert.deepStrictEqual(button.asks, [name]);

      // The click: its modal, asking for the value with the page's prompt, and nothing started.
      const opened = await take(interaction(3, { custom_id: button.key }));
      assert.strictEqual(opened.callback.type, 9, 'answered with a modal');
      assert.strictEqual(opened.callback.data.custom_id, button.key);
      const inputs = opened.callback.data.components as { description: string; component: { custom_id: string } }[];
      assert.deepStrictEqual(inputs.map((each) => each.component.custom_id), [name]);
      assert.strictEqual(inputs[0].description, name === 'question' ? 'The question, answered in the context of this mission' : 'The issue, to be clarified into tasks for this mission');
      assert.deepStrictEqual(opened.started, [], 'the click starts nothing');

      // A submission of nothing but blanks: refused in the page's words, nothing started.
      const blank = await take(submit(button.key, name, '  \n\t '));
      assert.strictEqual(blank.callback.data.content, refusedAnswer(label, pane.valueNotTyped(name)));
      assert.deepStrictEqual(blank.started, []);

      // A submission carrying text: the page's run, the text reaching its environment exactly as typed.
      const typed = `  Why "this", and $(not that)?\n'Second' line\t `;
      const run = await take(submit(button.key, name, typed));
      assert.strictEqual(run.callback.data.content, startedAnswer(label));
      assert.strictEqual(run.started.length, 1);
      assert.strictEqual(run.started[0].env?.[variable], typed, `the ${name} reaches the run as ${variable}, unchanged`);
      assert.strictEqual(run.started[0].env?.GURITA_PATH, STATUS_TASKS);
      assert.ok(run.started[0].args.join(' ').includes(`/gurita:${skill} --mission \${GURITA_PATH} \${${variable}}`), 'the value reaches the line only through its variable');
      assert.ok(!run.started[0].args.join(' ').includes('not that'), 'no value enters the line');
      closeTerminal(run.started[0]);
    }
    assert.deepStrictEqual({ panels: panels.length, boxes: inputBoxes.length }, opened, 'no input panel or box was opened at the machine');
    assert.deepStrictEqual(notifications, [], 'nothing was told at the machine');
  } finally {
    globalThis.fetch = realFetch;
    process.env.HOME = home;
  }
});

test("the new-mission channel's buttons start the side-bar rows' runs from Discord, the bootstrap offer among them only while it stands and New mission's and Define mission's through the goal's modal, and a run of no mission on a connected project is handed an end file, its end posted into new-mission, while an unconnected project's is handed none", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const realFetch = globalThis.fetch;
  const secrets = new Map<string, string>();
  const discordContext = {
    ...context,
    secrets: {
      get: (key: string) => Promise.resolve(secrets.get(key)),
      store: (key: string, value: string) => (secrets.set(key, value), Promise.resolve()),
      delete: (key: string) => (secrets.delete(key), Promise.resolve()),
    },
  } as unknown as import('vscode').ExtensionContext;
  try {
    const root = windowFreeProject(STATUS_QUESTIONS, STATUS_TASKS);
    windowFreeSetup(root, fakeHome);
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context), noMissionEnd: discordMissions.noMissionRunEnds(discordContext) });
    await readListing(STATUS_QUESTIONS, STATUS_TASKS);
    for (let attempt = 0; attempt < 400 && fs.realpathSync(pane.sessionRoot() ?? '/') !== fs.realpathSync(root); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.strictEqual(fs.realpathSync(pane.sessionRoot() ?? '/'), fs.realpathSync(root), "the session's read reads this project");

    // The project connected, its new-mission channel remembered, one user listed, and Discord's transport a fake recording every request.
    const LISTED = '3300000000000000003';
    const NEW_MISSION_CHANNEL = '5500000000000000005';
    workspaceState.set(BRIDGE_KEY, {
      serverId: '2200000000000000002',
      categoryName: 'Gurita',
      actingUsers: [LISTED],
      categoryId: '4400000000000000004',
      newMissionChannelId: NEW_MISSION_CHANNEL,
      missionChannels: {},
    });
    await storeToken(discordContext, 'bot-token');
    const requests: { method: string; route: string; body: any }[] = [];
    globalThis.fetch = (async (url: string, init: { method: string; body?: string }) => {
      assert.ok(String(url).startsWith('https://discord.com/api/v10/'), `only Discord's API is reached, not ${url}`);
      requests.push({ method: init.method, route: String(url).slice('https://discord.com/api/v10'.length), body: init.body === undefined ? undefined : JSON.parse(init.body) });
      return new Response(null, { status: 204 });
    }) as typeof fetch;

    // The buttons, the bootstrap offer among them while neither context file holds the workflow section.
    fs.writeFileSync(path.join(root, 'CLAUDE.md'), '# A project\n');
    const offering = discordMissions.newMissionButtonsNow(discordContext);
    assert.deepStrictEqual(offering.map((each) => each.label.replace(/ \(.*\)$/, '')), ['Bootstrap the workflow', 'New mission', 'Define mission']);
    fs.writeFileSync(path.join(root, 'CLAUDE.md'), '# A project\n\n## Mission Workflow\n\nMissions.\n');
    const buttons = discordMissions.newMissionButtonsNow(discordContext);
    assert.deepStrictEqual(buttons.map((each) => each.label.replace(/ \(.*\)$/, '')), ['New mission', 'Define mission'], 'no bootstrap offer once the section stands');
    const drawn = new Set(discordMissions.drawnButtons(discordContext).map((each) => each.key));
    assert.ok(buttons.every((each) => drawn.has(each.key)), 'a click resolves against them');
    assert.ok(!drawn.has(offering[0].key), 'the bootstrap offer drawn before is stale');
    const [newMission, defineMission] = buttons;

    /** Sends the interaction of `type` on the button `key`, from the listed user, in the new-mission channel. */
    const interact = (key: string, type: number, data: Record<string, unknown> = {}) =>
      discordMissions.takeInteraction(discordContext, {
        id: '7700000000000000007',
        application_id: '1100000000000000001',
        type,
        token: 'interaction-token',
        data: { custom_id: key, ...data },
        member: { user: { id: LISTED } },
        message: { id: '6600000000000000006', channel_id: NEW_MISSION_CHANNEL },
      });
    await interact(newMission.key, 3);
    const modal = requests[requests.length - 1].body;
    assert.strictEqual(modal.type, 9, "New mission's click is answered with a modal");
    assert.deepStrictEqual(modal.data.components.map((each: any) => [each.component.custom_id, each.component.max_length]), [['goal', 4000]]);

    // Define mission submitted from Discord on the connected project: the run is handed an end file.
    const count = created.length;
    await interact(defineMission.key, 5, {
      components: [
        { type: 18, component: { type: 4, custom_id: 'goal', value: 'A goal typed in Discord.' } },
        { type: 18, component: { type: 4, custom_id: 'scope', value: 'pkg' } },
      ],
    });
    assert.strictEqual(requests[requests.length - 1].body.data.content, startedAnswer(defineMission.label));
    const started = created.slice(count);
    assert.strictEqual(started.length, 1);
    const run = started[0];
    assert.strictEqual(run.name, 'Gurita: define-mission-goal');
    assert.strictEqual(run.env?.GURITA_GOAL, 'A goal typed in Discord.');
    assert.strictEqual(run.env?.GURITA_SCOPE, 'pkg');
    assert.ok(run.endFile !== undefined, 'a connected project hands its run of no mission an end file');

    // The end file standing: its end is posted into new-mission, silently.
    const variant = (() => {
      const offer = pane.readStartingOffers(discordContext).defineMission;
      assert.ok(offer.state === 'offered');
      return offer.variants[offer.selected].name;
    })();
    fs.writeFileSync(run.endFile, JSON.stringify({ outcome: 'finished', line: null, total: null, skill: null }));
    for (let attempt = 0; attempt < 200 && !requests.some((each) => each.route === `/channels/${NEW_MISSION_CHANNEL}/messages`); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    const posted = requests.filter((each) => each.route === `/channels/${NEW_MISSION_CHANNEL}/messages`);
    assert.deepStrictEqual(
      posted.map((each) => [each.method, each.body]),
      [['POST', { content: `**Define mission** (${variant}) finished.`, allowed_mentions: { parse: [] }, flags: 4096 }]],
      'the end is posted once into new-mission, silently',
    );
    closeTerminal(run);

    // From the machine, on the same connected project, the side-bar row's run is handed one too.
    const machine = created.length;
    assert.deepStrictEqual(await pane.startPageAction(context, { kind: 'startingRow', button: 'discussGoal', values: { goal: 'A goal' } }), { state: 'started' });
    assert.ok(created[machine].endFile !== undefined, 'a click at the machine on a connected project hands one too');
    closeTerminal(created[machine]);

    // The project no longer connected: its run of no mission is handed none.
    secrets.clear();
    const unconnected = created.length;
    assert.deepStrictEqual(await pane.startPageAction(context, { kind: 'startingRow', button: 'defineMission', values: { goal: 'A goal', scope: '.' } }), { state: 'started' });
    assert.strictEqual(created[unconnected].endFile, undefined, 'an unconnected project hands none');
    assert.deepStrictEqual(created[unconnected].args, run.args, 'and starts it with the same arguments otherwise');
    closeTerminal(created[unconnected]);
  } finally {
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    globalThis.fetch = realFetch;
    process.env.HOME = home;
  }
});

test("a run of a mission is handed a progress file only while the project is connected as it starts, read without waiting from the bridge standing open and the store holding the server's and the category's ids", () => {
  const realSocket = (globalThis as { WebSocket?: unknown }).WebSocket;
  (globalThis as { WebSocket: unknown }).WebSocket = MarkSocket;
  const bridge = require('../discordBridge') as typeof import('../discordBridge');
  const saved = workspaceState.get(BRIDGE_KEY);
  try {
    const reporting = discordMissions.missionRunReports(context);
    workspaceState.delete(BRIDGE_KEY);
    assert.strictEqual(reporting.connected(), false, 'a project never set up');
    workspaceState.set(BRIDGE_KEY, { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [], categoryId: '4400000000000000004', missionChannels: {} });
    assert.strictEqual(reporting.connected(), false, 'ids stored while no bridge stands open');
    bridge.openBridge('token');
    assert.strictEqual(reporting.connected(), true, 'the bridge open and the ids stored, whether or not it is up yet');
    assert.strictEqual(discordMissions.connectedNow(context), true);
    workspaceState.set(BRIDGE_KEY, { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [], missionChannels: {} });
    assert.strictEqual(reporting.connected(), false, "the category's id forgotten, as Disconnect forgets it");
    workspaceState.set(BRIDGE_KEY, { serverId: '2200000000000000002', categoryName: 'Gurita', actingUsers: [], categoryId: '4400000000000000004', missionChannels: {} });
    bridge.closeBridge();
    assert.strictEqual(reporting.connected(), false, 'the bridge closed');
  } finally {
    bridge.closeBridge();
    if (saved === undefined) {
      workspaceState.delete(BRIDGE_KEY);
    } else {
      workspaceState.set(BRIDGE_KEY, saved);
    }
    (globalThis as { WebSocket?: unknown }).WebSocket = realSocket;
  }
});
