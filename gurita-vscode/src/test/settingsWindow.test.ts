import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { FakeServer, SERVER_ID, type Sent } from './fakeServer';
// The Settings window, against a stub of the `vscode` module standing in for the editor: the
// webview panels the extension creates, one record per panel with the messages its page posts
// and its reveals, the side-bar view's tree stand-in, the commands, the terminals, and the
// notifications the extension's activation reaches. The terminals record how they were created and
// how often they were shown, and a test closes one with an exit status as the editor does when its
// process ends; the notifications are recorded by kind.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const disposable = { dispose(): void {} };

/** A webview panel the stub's editor created: how it was created, what its page's messages reach, and what was posted to it. */
interface StubPanel {
  viewType: string;
  title: string;
  column: unknown;
  options: { enableScripts?: boolean };
  visible: boolean;
  /** The number of `reveal` calls made on it. */
  reveals: number;
  html: string;
  /** Every message the extension posted to its page, in order. */
  posted: Record<string, unknown>[];
  receive?: (message: unknown) => void;
  /** Closes the panel, as the editor does when the person closes it. */
  dispose?: () => void;
}
/** Every webview panel the stub's editor created, in order. */
const panels: StubPanel[] = [];

/** The commands the extension registered, by id. */
const commands = new Map<string, (...args: unknown[]) => unknown>();

/** The tree data provider the stub's editor was given. */
interface StubProvider {
  onDidChangeTreeData: (listener: () => void) => { dispose(): void };
  getTreeItem(element: unknown): StubTreeItem;
  getChildren(element?: unknown): unknown[];
}
let provider: StubProvider | undefined;

class StubTreeItem {
  id?: string;
  description?: string;
  tooltip?: string;
  iconPath?: unknown;
  command?: unknown;
  contextValue?: string;
  constructor(
    readonly label: string,
    readonly collapsibleState: number,
  ) {}
}

class StubEventEmitter<T> {
  private listeners: ((value: T) => void)[] = [];
  readonly event = (listener: (value: T) => void) => {
    this.listeners.push(listener);
    return disposable;
  };
  fire(value: T): void {
    for (const listener of [...this.listeners]) {
      listener(value);
    }
  }
  dispose(): void {
    this.listeners = [];
  }
}

/** A terminal the stub's editor created: its options, the number of `show` calls, and its exit status once closed. */
interface StubTerminal {
  options: Record<string, unknown>;
  shows: number;
  exitStatus?: { code: number | undefined };
  show(): void;
}
/** Every terminal the stub's editor created, in order. */
const terminals: StubTerminal[] = [];
/** The listeners the extension registered for a terminal's close. */
const closeListeners: ((terminal: unknown) => void)[] = [];
/** Every notification the extension showed, in order, by kind. */
const notifications: { kind: 'information' | 'warning' | 'error'; message: string }[] = [];
/** The actions each error notification carried, in the order the notifications were shown. */
const errorItems: string[][] = [];
/** The action the next error notifications are answered with, in order, none once the list is empty. */
const errorAnswers: (string | undefined)[] = [];
/** Every modal warning the extension opened, in order: its message, its options, and its buttons. */
const modals: { message: string; options: { modal?: boolean; detail?: string }; items: string[] }[] = [];
/** What answers the next modal warnings, in order; one nothing is queued for is dismissed. */
const modalAnswers: (() => string | undefined | Promise<string | undefined>)[] = [];
/** Every input box and quick pick the extension opened, in order. */
const prompts: string[] = [];
/** One entry of a quick pick the extension opened. */
interface StubPickItem {
  label: string;
  description?: string;
  detail?: string;
}
/** Every quick pick the extension opened, in order: its entries and its options. */
const quickPicks: { items: StubPickItem[]; options: { title?: string; placeHolder?: string } }[] = [];
/** The labels the next quick picks are answered with, in order, undefined dismissing one; a pick none is queued for is dismissed. */
const pickAnswers: (string | undefined)[] = [];
/** The options of every input box the extension opened, in order. */
const inputBoxes: { title?: string; prompt?: string; value?: string; password?: boolean; validateInput?: (value: string) => string | undefined }[] = [];
/** The text the next input boxes are answered with, in order, undefined dismissing one; a box none is queued for is dismissed. */
const inputAnswers: (string | undefined)[] = [];
/** Every link the extension opened in the browser, in order. */
const openedLinks: string[] = [];

/** Closes `terminal` with the exit status `code`, as the editor does when its process ends. */
function closeTerminal(terminal: StubTerminal, code: number | undefined): void {
  terminal.exitStatus = { code };
  for (const listener of [...closeListeners]) {
    listener(terminal);
  }
}

const workspace = { folders: undefined as { uri: { fsPath: string } }[] | undefined };
const packaged = new Map<string, string>();

/** The window's remote name as the stub's editor reports it: `undefined`, a local window, unless a test sets one. */
const env = { remoteName: undefined as string | undefined };

/** The platform the extension host really runs on, put back by a test that stands on another one. */
const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform') as PropertyDescriptor;
// The extension host stands on macOS here wherever the suite runs, so Claude Desktop is offered
// unless a test stands the window elsewhere.
Object.defineProperty(process, 'platform', { ...realPlatform, value: 'darwin' });

const stub = {
  env: Object.assign(env, {
    openExternal(uri: { link: string }): Promise<boolean> {
      openedLinks.push(uri.link);
      return Promise.resolve(true);
    },
  }),
  Uri: {
    joinPath: (...parts: unknown[]) => ({ parts }),
    file: (fsPath: string) => ({ fsPath }),
    parse: (link: string) => ({ link }),
  },
  ViewColumn: { Active: -1 },
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  TreeItem: StubTreeItem,
  ThemeIcon: class {
    constructor(readonly id: string) {}
  },
  ThemeColor: class {
    constructor(readonly id: string) {}
  },
  EventEmitter: StubEventEmitter,
  RelativePattern: class {
    constructor(
      readonly base: unknown,
      readonly pattern: string,
    ) {}
  },
  commands: {
    registerCommand(id: string, run: (...args: unknown[]) => unknown) {
      commands.set(id, run);
      return disposable;
    },
  },
  workspace: {
    get workspaceFolders() {
      return workspace.folders;
    },
    getConfiguration: () => ({ get: () => undefined }),
    registerTextDocumentContentProvider: () => disposable,
    createFileSystemWatcher: () => {
      const on = () => () => disposable;
      return { onDidCreate: on(), onDidChange: on(), onDidDelete: on(), dispose(): void {} };
    },
  },
  window: {
    registerWebviewPanelSerializer: () => disposable,
    createTreeView(_id: string, options: { treeDataProvider: StubProvider }) {
      provider = options.treeDataProvider;
      return { ...disposable, message: undefined };
    },
    createWebviewPanel(viewType: string, title: string, column: unknown, options: { enableScripts?: boolean }): unknown {
      const record: StubPanel = { viewType, title, column, options, visible: true, reveals: 0, html: '', posted: [] };
      panels.push(record);
      return {
        get visible() {
          return record.visible;
        },
        reveal(): void {
          record.reveals++;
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
          postMessage(message: Record<string, unknown>): Promise<boolean> {
            record.posted.push(JSON.parse(JSON.stringify(message)));
            return Promise.resolve(true);
          },
        },
        onDidChangeViewState: () => disposable,
        onDidDispose(listener: () => void) {
          record.dispose = listener;
          return disposable;
        },
      };
    },
    createTerminal(options: Record<string, unknown>): StubTerminal {
      const terminal: StubTerminal = {
        options,
        shows: 0,
        show(): void {
          terminal.shows++;
        },
      };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal(listener: (terminal: unknown) => void) {
      closeListeners.push(listener);
      return disposable;
    },
    showInformationMessage(message: string) {
      notifications.push({ kind: 'information', message });
      return Promise.resolve(undefined);
    },
    showWarningMessage(message: string, options?: { modal?: boolean; detail?: string }, ...items: string[]) {
      if (options?.modal === true) {
        modals.push({ message, options, items });
        return Promise.resolve(modalAnswers.shift()?.());
      }
      notifications.push({ kind: 'warning', message });
      return Promise.resolve(undefined);
    },
    showErrorMessage(message: string, ...items: string[]) {
      notifications.push({ kind: 'error', message });
      errorItems.push(items);
      return Promise.resolve(errorAnswers.shift());
    },
    showInputBox: (options: (typeof inputBoxes)[number]) => {
      prompts.push('input box');
      inputBoxes.push(options);
      return Promise.resolve(inputAnswers.shift());
    },
    showQuickPick: (items: StubPickItem[], options: { title?: string; placeHolder?: string }) => {
      prompts.push('quick pick');
      quickPicks.push({ items, options });
      const answer = pickAnswers.shift();
      return Promise.resolve(answer === undefined ? undefined : items.find((each) => each.label === answer));
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const extension = require('../extension') as typeof import('../extension');
const settingsWindow = require('../settingsWindow') as typeof import('../settingsWindow');
const missionTree = require('../missionTree') as typeof import('../missionTree');
const startingRows = require('../startingRows') as typeof import('../startingRows');
const pluginRuns = require('../pluginRuns') as typeof import('../pluginRuns');
const guidelineRun = require('../guidelineRun') as typeof import('../guidelineRun');
const { MISSION_VIEW_TYPE } = require('../pane') as typeof import('../pane');
const { IDEA_VIEW_TYPE } = require('../ideaWindow') as typeof import('../ideaWindow');
Module._load = load;
const assignmentStores = require('../assignmentStores') as typeof import('../assignmentStores');
const guidelinePrompt = require('../guidelinePrompt') as typeof import('../guidelinePrompt');
const lineValues = require('../lineValues') as typeof import('../lineValues');

/** The workspace's storage the stub's editor keeps, by key, as `workspaceState` holds it for the project. */
const workspaceStore = new Map<string, unknown>();
/** The extension's secret storage the stub's editor keeps, by key. */
const secretStore = new Map<string, string>();

const context = {
  subscriptions: [] as unknown[],
  extensionUri: { fsPath: '/extension' },
  asAbsolutePath: (file: string) => packaged.get(file) ?? `/extension/${file}`,
  secrets: {
    get: (key: string) => Promise.resolve(secretStore.get(key)),
    store: (key: string, value: string) => {
      secretStore.set(key, value);
      return Promise.resolve();
    },
    delete: (key: string) => {
      secretStore.delete(key);
      return Promise.resolve();
    },
  },
  workspaceState: {
    keys: () => [...workspaceStore.keys()],
    get: (key: string) => workspaceStore.get(key),
    update: (key: string, value: unknown) => {
      if (value === undefined) {
        workspaceStore.delete(key);
      } else {
        workspaceStore.set(key, JSON.parse(JSON.stringify(value)));
      }
      return Promise.resolve();
    },
  },
} as unknown as import('vscode').ExtensionContext;

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, stdio: 'ignore' });
}

/** Waits until `condition` holds, failing with `what` after a few seconds. */
async function until(condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt++) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`timed out waiting until ${what}`);
}

const ALPHA = 'lib/mission_alpha/';

/** A fresh git project holding one live mission. */
function project(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-settings-')));
  git(root, 'init', '-q');
  fs.mkdirSync(path.join(root, ALPHA), { recursive: true });
  fs.writeFileSync(path.join(root, ALPHA, 'requirements.md'), '# Alpha mission\n\n## Goal\n\nA goal.\n');
  fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), '<open-questions/>\n');
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), '# TASKS TODO\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', `Mission-definition: ${ALPHA}`);
  return root;
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-settings-home-'));
process.env.HOME = home;
fs.mkdirSync(path.join(home, '.gurita'));
/** The line of the own variant `quick` that `discuss-new-mission-idea` gains from the own recipe file. */
const QUICK_LINE = 'agy -i "/gurita:discuss-new-mission-idea <idea description>" --model "gemini-4-argon" --effort low; # interactive';
fs.writeFileSync(path.join(home, '.gurita', 'recipes.md'), '### discuss-new-mission-idea\n\n#### quick\n```\n' + QUICK_LINE + '\n```\n');

/** A stand-in for the packaged check script, printing every harness found at the packaged version and logging each run. */
const checkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-settings-check-'));
const CHECK_LOG = path.join(checkDir, 'runs.log');
fs.writeFileSync(
  path.join(checkDir, 'harness_check.py'),
  [
    'import json',
    `open(${JSON.stringify(CHECK_LOG)}, "a").write("run\\n")`,
    'print(json.dumps({key: {"found": True, "installed": True, "version": "2.0.0"} for key in ("claude", "antigravity", "codex")}))',
    '',
  ].join('\n'),
);
fs.writeFileSync(path.join(checkDir, 'plugin_version.txt'), '2.0.0\n');

/** The number of times the check script ran. */
function checkRuns(): number {
  return fs.existsSync(CHECK_LOG) ? fs.readFileSync(CHECK_LOG, 'utf8').split('\n').filter((line) => line !== '').length : 0;
}

packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
packaged.set('bundled/guideline_prompt.md', path.join(__dirname, '..', '..', 'guideline_prompt.md'));
packaged.set('harness_check.py', path.join(checkDir, 'harness_check.py'));
packaged.set('bundled/plugin_version.txt', path.join(checkDir, 'plugin_version.txt'));
const root = project();
workspace.folders = [{ uri: { fsPath: root } }];

extension.activate(context);
assert.ok(provider !== undefined, 'activation creates the side-bar tree');
const tree = provider;

/** The Settings windows the extension created, in order. */
function settingsPanels(): StubPanel[] {
  return panels.filter((each) => each.viewType === settingsWindow.SETTINGS_VIEW_TYPE);
}

/** The Settings window open now. */
function openWindow(): StubPanel {
  const found = settingsPanels().filter((each) => each.dispose !== undefined);
  assert.strictEqual(found.length, 1, 'one Settings window is open');
  return found[0];
}

/** Delivers `message` to the extension as the open Settings window's page posts it. */
function sendSettings(message: unknown): void {
  const window = openWindow();
  assert.ok(window.receive !== undefined);
  window.receive(message);
}

/** Closes the open Settings window, as the person closing its tab does. */
function closeWindow(): void {
  const window = openWindow();
  const dispose = window.dispose;
  window.dispose = undefined;
  window.receive = undefined;
  dispose?.();
}

/** The messages of `type` posted to `panel` beyond the first `from`. */
function postedOf(panel: StubPanel, type: string, from = 0): Record<string, unknown>[] {
  return panel.posted.slice(from).filter((message) => message.type === type);
}

/** The description of the side-bar view's row labelled `label`, its rows read afresh as the editor reads them on a redraw. */
function rowDescription(label: string): string | undefined {
  const item = tree
    .getChildren()
    .map((row) => tree.getTreeItem(row))
    .find((each) => each.label === label);
  assert.ok(item !== undefined, `no row labelled ${label}`);
  return item.description;
}

test('the manifest contributes the Settings command with a gear icon, offered in the Command Palette as Gurita: Settings and run by an icon action in the view title bar beside Refresh', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const contributed = manifest.contributes.commands.find((each: { command: string }) => each.command === settingsWindow.SETTINGS_COMMAND);
  assert.ok(contributed !== undefined, 'the Settings command is contributed');
  assert.strictEqual(`${contributed.category}: ${contributed.title}`, 'Gurita: Settings');
  assert.strictEqual(contributed.icon, '$(gear)');
  assert.ok(
    !manifest.contributes.menus.commandPalette.some((entry: { command: string }) => entry.command === settingsWindow.SETTINGS_COMMAND),
    'no Command Palette entry hides the Settings command or limits when it is offered',
  );
  assert.deepStrictEqual(
    manifest.contributes.menus['view/title'],
    [
      { command: missionTree.REFRESH_COMMAND, when: `view == ${missionTree.MISSIONS_VIEW}`, group: 'navigation@1' },
      { command: settingsWindow.SETTINGS_COMMAND, when: `view == ${missionTree.MISSIONS_VIEW}`, group: 'navigation@2' },
      { command: 'gurita.openQueue', when: `view == ${missionTree.MISSIONS_VIEW}`, group: 'navigation@3' },
    ],
    "the view's title bar runs Refresh and, beside it, Settings and then Queue",
  );
  assert.ok(commands.has(settingsWindow.SETTINGS_COMMAND), 'activation registers the Settings command');
});

test("the manifest offers Settings as the gear icon action in the editor title bar of every mission's and every idea's window, keyed on the two windows' view types alone", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.deepStrictEqual(
    manifest.contributes.menus['editor/title'].filter((entry: { command: string }) => entry.command === settingsWindow.SETTINGS_COMMAND),
    [
      {
        command: settingsWindow.SETTINGS_COMMAND,
        when: `activeWebviewPanelId == ${MISSION_VIEW_TYPE} || activeWebviewPanelId == ${IDEA_VIEW_TYPE}`,
        group: 'navigation',
      },
    ],
    "both windows' title bars run the same Settings command the side-bar's title-bar action runs",
  );
  const contributed = manifest.contributes.commands.find((each: { command: string }) => each.command === settingsWindow.SETTINGS_COMMAND);
  assert.strictEqual(contributed.icon, '$(gear)', 'shown as the gear codicon');
  assert.ok(
    manifest.contributes.menus['view/title'].some((entry: { command: string }) => entry.command === settingsWindow.SETTINGS_COMMAND),
    "the side-bar's title-bar action runs that one command",
  );
});

test('the Settings command opens one Settings window in the editor area, reveals it while it is open, and opens it afresh once it is closed', async () => {
  const run = commands.get(settingsWindow.SETTINGS_COMMAND);
  assert.ok(run !== undefined);
  assert.deepStrictEqual(settingsPanels(), [], 'no window opens before the command runs');
  run();
  const window = openWindow();
  assert.strictEqual(window.title, settingsWindow.SETTINGS_TITLE);
  assert.strictEqual(window.column, stub.ViewColumn.Active, 'opened in the editor area');
  assert.strictEqual(window.options.enableScripts, true);
  assert.match(window.html, /settings\.js/, "the window loads the Settings window's own script");
  assert.doesNotMatch(window.html, /page\.js/, "and not a mission window's");
  run();
  run();
  assert.strictEqual(settingsPanels().length, 1, 'a second run creates no second window');
  assert.strictEqual(window.reveals, 2, 'each later run reveals the open window');
  assert.deepStrictEqual(
    panels.filter((each) => each.viewType !== settingsWindow.SETTINGS_VIEW_TYPE),
    [],
    'the Settings window is a window of its own, no mission window opened beside it',
  );
  closeWindow();
  run();
  assert.strictEqual(settingsPanels().length, 2, 'a run after the close opens a window afresh');
  assert.strictEqual(openWindow().reveals, 0);
  assert.notStrictEqual(openWindow(), window);
  sendSettings({ type: 'ready' });
  await until(() => postedOf(openWindow(), 'harnessCheck').some((message) => (message.check as { state: string }).state === 'checked'), 'the check is posted');
});

test('the Settings command given a target opens the page at it: at once in a window shown, on the next ready message in one opened afresh or hidden, and nowhere for any other argument', () => {
  const run = commands.get(settingsWindow.SETTINGS_COMMAND);
  assert.ok(run !== undefined);
  const recipe = { type: 'openSection', section: 'variant-edits', recipe: 'discuss-new-task' };
  const runs = { type: 'openSection', section: 'run-assignments' };
  let window = openWindow();
  for (const [target, message] of [
    [{ recipe: 'discuss-new-task' }, recipe],
    [settingsWindow.RUNS_SECTION, runs],
    [settingsWindow.DISCORD_SECTION, { type: 'openSection', section: 'discord' }],
  ] as const) {
    const [from, reveals] = [window.posted.length, window.reveals];
    run(target);
    assert.deepStrictEqual(postedOf(window, 'openSection', from), [message], 'the open window is posted the target at once');
    assert.strictEqual(window.reveals, reveals + 1);
  }

  const hiddenFrom = window.posted.length;
  window.visible = false;
  run({ recipe: 'discuss-new-task' });
  window.visible = true;
  assert.deepStrictEqual(postedOf(window, 'openSection', hiddenFrom), [], 'the page of a hidden tab is loaded afresh, so nothing is posted before it is ready');
  sendSettings({ type: 'ready' });
  assert.deepStrictEqual(postedOf(window, 'openSection', hiddenFrom), [recipe]);

  for (const [target, message] of [[{ recipe: 'discuss-new-task' }, recipe], [settingsWindow.RUNS_SECTION, runs]] as const) {
    closeWindow();
    run(target);
    window = openWindow();
    assert.deepStrictEqual(postedOf(window, 'openSection'), [], 'nothing is posted before the page is ready');
    sendSettings({ type: 'ready' });
    assert.deepStrictEqual(postedOf(window, 'openSection'), [message]);
    sendSettings({ type: 'ready' });
    assert.strictEqual(postedOf(window, 'openSection').length, 1, 'a later ready message opens nothing again');
  }

  const from = window.posted.length;
  for (const other of [undefined, 'nowhere', { recipe: 3 }, { groupId: 1, editorIndex: 0 }, null]) {
    run(other);
  }
  assert.deepStrictEqual(postedOf(window, 'openSection', from), [], 'any other argument opens the window alone');
});

test("a settings jump's click on a mission's page opens the Settings window at its action, in a window shown and in one opened afresh", async () => {
  commands.get(missionTree.OPEN_MISSION_COMMAND)?.(ALPHA);
  const mission = panels.find((each) => each.viewType === MISSION_VIEW_TYPE);
  assert.ok(mission?.receive !== undefined, "the mission's window is open");
  await until(() => {
    mission.receive?.({ type: 'ready' });
    return postedOf(mission, 'page').length > 0;
  }, "the mission's window draws the live read");
  for (const [button, message] of [
    ['discussTask', { type: 'openSection', section: 'variant-edits', recipe: 'discuss-new-task' }],
    ['autoAssign', { type: 'openSection', section: 'run-assignments' }],
  ] as const) {
    const window = openWindow();
    const [from, reveals] = [window.posted.length, window.reveals];
    mission.receive({ type: 'openSettings', mission: ALPHA, button });
    assert.deepStrictEqual(postedOf(window, 'openSection', from), [message]);
    assert.strictEqual(window.reveals, reveals + 1, 'the open window is brought forward');

    closeWindow();
    mission.receive({ type: 'openSettings', mission: ALPHA, button });
    sendSettings({ type: 'ready' });
    assert.deepStrictEqual(postedOf(openWindow(), 'openSection'), [message], 'a window opened afresh is posted it once its page is ready');
  }
});

test("the harness check runs once in the session, across the window's close and reopening, and again only on check again", async () => {
  await until(() => checkRuns() === 1, 'the first opening runs the check');
  sendSettings({ type: 'ready' });
  closeWindow();
  commands.get(settingsWindow.SETTINGS_COMMAND)?.();
  sendSettings({ type: 'ready' });
  const window = openWindow();
  await until(
    () =>
      postedOf(window, 'harnessCheck').length > 0 &&
      postedOf(window, 'variants').length > 0 &&
      postedOf(window, 'discord').length > 0 &&
      postedOf(window, 'discordCheck').length > 0 &&
      postedOf(window, 'principles').length > 0,
    'the reopened window is posted the check kept, its lists, its principle store part, its Discord section, and its Discord check',
  );
  assert.deepStrictEqual(
    postedOf(window, 'harnessCheck').map((message) => (message.check as { state: string }).state),
    ['checked'],
    'the reopened window is posted the result kept, never a run',
  );
  assert.deepStrictEqual(
    postedOf(window, 'discordCheck').map((message) => (message.check as { state: string }).state),
    ['checked'],
    'and the Discord check kept, never a run',
  );
  for (const kind of ['harnessSettings', 'harnessLists', 'defaultAssignment', 'runAssignments', 'guideline', 'guidelineRun', 'principles', 'trainingRun', 'variants', 'discord']) {
    assert.strictEqual(postedOf(window, kind).length, 1, `the reopened window is posted the ${kind} read afresh`);
  }
  assert.deepStrictEqual(
    [...new Set(window.posted.map((message) => message.type))].sort(),
    ['defaultAssignment', 'discord', 'discordCheck', 'guideline', 'guidelineRun', 'harnessCheck', 'harnessLists', 'harnessSettings', 'pluginRun', 'principles', 'runAssignments', 'trainingRun', 'variants', 'workspace'],
    'the window is posted these parts alone, no list of lines beside its variants',
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(checkRuns(), 1, 'neither the close nor the reopening runs the check');
  sendSettings({ type: 'checkHarnesses' });
  await until(() => checkRuns() === 2, 'check again runs the check afresh');
});

test("an edit made in the Settings window reaches the open mission windows' pages and the starting row at once", async () => {
  commands.get(missionTree.OPEN_MISSION_COMMAND)?.(ALPHA);
  const pane = panels.find((each) => each.viewType === MISSION_VIEW_TYPE);
  assert.ok(pane?.receive !== undefined, "the mission's window is open");
  await until(() => {
    pane.receive?.({ type: 'ready' });
    return postedOf(pane, 'page').length > 0;
  }, "the mission's window draws the live read");
  assert.strictEqual(rowDescription('New idea'), 'fable · xhigh', "the recipe's shipped default stands");

  let redraws = 0;
  tree.onDidChangeTreeData(() => {
    redraws++;
  });
  const window = openWindow();
  let from = window.posted.length;
  let paneFrom = pane.posted.length;
  sendSettings({ type: 'pickDefault', recipe: 'discuss-new-mission-idea', variant: { name: 'quick', origin: 'own' } });
  await until(() => postedOf(window, 'variants', from).length > 0 && postedOf(pane, 'page', paneFrom).length > 0, "the edit is posted to the Settings window and the mission's window");
  const { recipes: posted } = postedOf(window, 'variants', from)[0].variants as {
    recipes: { name: string; action?: string; variants: { name: string; isDefault: boolean }[] }[];
  };
  assert.deepStrictEqual(
    Object.fromEntries(posted.flatMap((each) => (each.action === undefined ? [] : [[each.name, each.action]]))),
    {
      'discuss-open-question': 'Discuss',
      'answer-open-question': 'Answer',
      'answer-open-question-with-alternative': 'Answer with this alternative',
      'discuss-new-mission-idea': 'New idea',
      'promote-mission-idea-to-delivery': 'Promote to mission',
      'discuss-new-task': 'New task',
      'discuss-in-mission-context': 'Ask in mission context',
      'init-mission-base-workflow': 'Bootstrap the workflow',
      'review-mission-idea': 'Review idea',
      'discuss-mission-idea-open-question-with-input': 'Give input',
      'discuss-in-mission-idea-context': 'Ask in idea context',
      'discuss-in-mission-idea-context-on-decision': 'Give input',
    },
    "each recipe named after its skill is posted with its action's name, and no other recipe is",
  );
  const listed = posted.find((each) => each.name === 'discuss-new-mission-idea');
  assert.deepStrictEqual(listed?.variants.filter((each) => each.isDefault).map((each) => each.name), ['quick'], 'the window lists the default picked');
  assert.ok(redraws > 0, 'the tree is redrawn');
  assert.strictEqual(rowDescription('New idea'), 'gemini-4-argon · low', 'the New idea row describes the default picked');

  redraws = 0;
  from = window.posted.length;
  paneFrom = pane.posted.length;
  sendSettings({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false });
  await until(() => postedOf(window, 'harnessSettings', from).length > 0 && postedOf(pane, 'page', paneFrom).length > 0, "the harness edit is posted to the Settings window and the mission's window");
  assert.ok(redraws > 0, 'the tree is redrawn');
  assert.strictEqual(rowDescription('New idea'), 'fable · xhigh', 'the row falls back off the disabled harness at once');
  const narrowed = postedOf(pane, 'page', paneFrom)[0];
  assert.ok(
    !JSON.stringify(narrowed.mission).includes('agy '),
    "the mission's page is posted with no variant of the disabled harness selected",
  );

  // With Claude Code disabled too, the row has no variant left to run, and says so at once.
  from = window.posted.length;
  sendSettings({ type: 'setHarnessEnabled', harness: 'claude', enabled: false });
  await until(() => postedOf(window, 'harnessSettings', from).length > 0, 'the harness edit is posted to the window');
  await until(() => rowDescription('New idea') === startingRows.DISABLED_DESCRIPTION, 'the New idea row follows the edit');
  from = window.posted.length;
  sendSettings({ type: 'setHarnessEnabled', harness: 'claude', enabled: true });
  await until(() => postedOf(window, 'harnessSettings', from).length > 0, 'the harness edit is posted to the window');
  assert.strictEqual(rowDescription('New idea'), 'fable · xhigh');
});

test('the refresh command re-reads the open Settings window, its lists posted afresh and the check left as it stands', async () => {
  const window = openWindow();
  const runs = checkRuns();
  const store = path.join(home, '.gurita', 'variants.json');
  const written = JSON.parse(fs.readFileSync(store, 'utf8'));
  written.harnesses = { ...written.harnesses, antigravity: { ...(written.harnesses?.antigravity ?? {}), enabled: true } };
  fs.writeFileSync(store, JSON.stringify(written));
  const from = window.posted.length;
  commands.get(missionTree.REFRESH_COMMAND)?.();
  await until(() => postedOf(window, 'variants', from).length > 0, 'the refresh posts the window its lists afresh');
  assert.deepStrictEqual(
    (postedOf(window, 'harnessSettings', from)[0].settings as { enabled: Record<string, boolean> }).enabled,
    { claude: true, antigravity: true, codex: true, 'claude-desktop': true },
    'the window shows the store as it stands now',
  );
  assert.strictEqual(postedOf(window, 'variants', from).length, 1);
  assert.strictEqual(postedOf(window, 'harnessLists', from).length, 1);
  assert.strictEqual(postedOf(window, 'defaultAssignment', from).length, 1);
  assert.strictEqual(postedOf(window, 'runAssignments', from).length, 1);
  assert.deepStrictEqual(postedOf(window, 'guideline', from), [{ type: 'guideline', guideline: { state: 'read', stands: false } }], 'and whether the guideline stands');
  await until(() => postedOf(window, 'principles', from).length > 0, 'the refresh posts the principle store part');
  assert.deepStrictEqual(postedOf(window, 'principles', from), [{ type: 'principles', principles: { state: 'read', stands: false, count: 0 } }], 'and whether the principle store stands, with the count of new missions');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepStrictEqual(postedOf(window, 'harnessCheck', from), [], 'the refresh posts no check');
  assert.strictEqual(checkRuns(), runs, 'and runs none');
});

test('the window lists no recipe for a retired name only the store holds, and leaves the store as it stands', async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.readFileSync(store, 'utf8');
  const RETIRED = 'ask-in-mission-context';
  try {
    const written = JSON.parse(kept);
    written.variants = [...(written.variants ?? []), { recipe: RETIRED, name: 'custom 1', lines: ['echo retired'], from: { name: 'default', origin: 'shipped' } }];
    written.hidden = [...(written.hidden ?? []), { recipe: RETIRED, name: 'default', origin: 'shipped' }];
    written.defaults = [...(written.defaults ?? []), { recipe: RETIRED, name: 'custom 1', origin: 'stored' }];
    const text = JSON.stringify(written);
    fs.writeFileSync(store, text);
    const from = window.posted.length;
    commands.get(missionTree.REFRESH_COMMAND)?.();
    await until(() => postedOf(window, 'variants', from).length > 0, 'the refresh posts the variants afresh');
    const listed = postedOf(window, 'variants', from)[0].variants as { state: string; recipes: { name: string }[] };
    assert.strictEqual(listed.state, 'read');
    const names = listed.recipes.map((recipe) => recipe.name);
    assert.ok(names.includes('discuss-in-mission-context'), 'the recipe of the current name is listed');
    assert.ok(!names.includes(RETIRED), 'the retired name is not');
    assert.strictEqual(fs.readFileSync(store, 'utf8'), text, 'the store is left byte for byte as it stood');
  } finally {
    fs.writeFileSync(store, kept);
  }
});

/** The default task assignment posted to `panel` beyond the first `from`, once the extension has posted it. */
async function postedDefault(panel: StubPanel, from: number): Promise<Record<string, unknown>> {
  await until(() => postedOf(panel, 'defaultAssignment', from).length > 0, 'the default task assignment is posted');
  const found = postedOf(panel, 'defaultAssignment', from);
  assert.strictEqual(found.length, 1, 'posted once');
  return found[0].assignment as Record<string, unknown>;
}

test("the window posts the default task assignment, the shipped Claude Code, opus, high until one is picked, and stores a pick from the enabled CLIs and that harness's lists in the variant store beside the harness part", async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined;
  try {
    const written = kept === undefined ? {} : JSON.parse(kept);
    delete written.defaultAssignment;
    written.harnesses = { ...(written.harnesses ?? {}), antigravity: { enabled: false }, 'claude-desktop': { enabled: true } };
    fs.writeFileSync(store, JSON.stringify(written));
    const harnesses = JSON.parse(fs.readFileSync(store, 'utf8')).harnesses;

    let from = window.posted.length;
    sendSettings({ type: 'ready' });
    assert.deepStrictEqual(
      await postedDefault(window, from),
      { state: 'read', harness: 'claude', model: 'opus', effort: 'high', set: false },
      'every ready message posts the shipped default while the person has set none',
    );
    assert.strictEqual(postedOf(window, 'workspace', from)[0].desktopOffered, true, 'in a local macOS window, where Claude Desktop is offered elsewhere');

    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'harness', value: 'codex' });
    assert.deepStrictEqual(
      await postedDefault(window, from),
      { state: 'read', harness: 'codex', model: 'gpt-6-luna', effort: 'high', set: true },
      "a harness pick stands on its first listed model and keeps the effort Codex's list offers",
    );
    let stored = JSON.parse(fs.readFileSync(store, 'utf8'));
    assert.deepStrictEqual(stored.defaultAssignment, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'the three values are written together to the per-user store');
    assert.deepStrictEqual(stored.harnesses, harnesses, 'beside the harness part, kept as read');

    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'harness', value: 'claude' });
    assert.deepStrictEqual(await postedDefault(window, from), { state: 'read', harness: 'claude', model: 'fable', effort: 'high', set: true });
    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'model', value: 'sonnet' });
    assert.deepStrictEqual(await postedDefault(window, from), { state: 'read', harness: 'claude', model: 'sonnet', effort: 'high', set: true });
    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'effort', value: 'xhigh' });
    assert.deepStrictEqual(await postedDefault(window, from), { state: 'read', harness: 'claude', model: 'sonnet', effort: 'xhigh', set: true });
    stored = JSON.parse(fs.readFileSync(store, 'utf8'));
    assert.deepStrictEqual(stored.defaultAssignment, { harness: 'claude', model: 'sonnet', effort: 'xhigh' });

    const before = fs.readFileSync(store, 'utf8');
    const errors = notifications.filter((each) => each.kind === 'error').length;
    from = window.posted.length;
    for (const message of [
      { kind: 'harness', value: 'claude-desktop' },
      { kind: 'harness', value: 'antigravity' },
      { kind: 'harness', value: 'agy' },
      { kind: 'harness', value: 'claude' },
      { kind: 'model', value: 'gpt-6-luna' },
      { kind: 'model', value: 'sonnet' },
      { kind: 'effort', value: 'max' },
      { kind: 'models', value: 'opus' },
      { kind: 'effort', value: 3 },
    ]) {
      sendSettings({ type: 'pickDefaultAssignment', ...message });
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before, 'Claude Desktop, a disabled harness, a value no list of the harness offers, or the value standing writes nothing');
    assert.deepStrictEqual(postedOf(window, 'defaultAssignment', from), [], 'and posts nothing');
    assert.strictEqual(notifications.filter((each) => each.kind === 'error').length, errors, 'nor tells of anything');

    from = window.posted.length;
    commands.get(missionTree.REFRESH_COMMAND)?.();
    assert.deepStrictEqual(await postedDefault(window, from), { state: 'read', harness: 'claude', model: 'sonnet', effort: 'xhigh', set: true }, 'a refresh posts the stored default');

    fs.writeFileSync(store, JSON.stringify({ ...stored, defaultAssignment: { harness: 'claude-desktop', model: 'opus', effort: 'high' } }));
    const malformed = fs.readFileSync(store, 'utf8');
    from = window.posted.length;
    sendSettings({ type: 'ready' });
    const failed = await postedDefault(window, from);
    assert.strictEqual(failed.state, 'failed', 'a default naming Claude Desktop is not read');
    assert.match(String(failed.cause), /"harness" is not claude, antigravity, or codex/);
    assert.ok(String(failed.cause).includes(store), 'its cause names the store');
    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'harness', value: 'codex' });
    await until(() => notifications.some((each) => each.kind === 'error' && each.message.startsWith('The default task assignment could not be set:')), 'the refused read is told');
    assert.strictEqual(fs.readFileSync(store, 'utf8'), malformed, 'a pick over a default not in its form writes nothing');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    if (kept === undefined) {
      fs.rmSync(store, { force: true });
    } else {
      fs.writeFileSync(store, kept);
    }
  }
});

/** The values of the two runs the extension owns posted to `panel` beyond the first `from`, once the extension has posted them. */
async function postedRuns(panel: StubPanel, from: number): Promise<Record<string, unknown>[]> {
  await until(() => postedOf(panel, 'runAssignments', from).length > 0, "the runs' values are posted");
  const found = postedOf(panel, 'runAssignments', from);
  assert.strictEqual(found.length, 1, 'posted once');
  return found[0].runs as Record<string, unknown>[];
}

test("the window posts the values of the two runs the extension owns, following the default while unset, and stores a pick of each run's three values together in the variant store, Claude Desktop never taken", async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined;
  try {
    const written = kept === undefined ? {} : JSON.parse(kept);
    delete written.defaultAssignment;
    delete written.runAssignments;
    written.harnesses = { ...(written.harnesses ?? {}), antigravity: { enabled: false }, codex: { enabled: true }, 'claude-desktop': { enabled: true } };
    fs.writeFileSync(store, JSON.stringify(written));
    const harnesses = JSON.parse(fs.readFileSync(store, 'utf8')).harnesses;

    let from = window.posted.length;
    sendSettings({ type: 'ready' });
    assert.deepStrictEqual(
      await postedRuns(window, from),
      [
        { run: 'assign', state: 'read', harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
        { run: 'guideline', state: 'read', harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
        { run: 'training', state: 'read', harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
      ],
      'every ready message posts the three runs on the shipped default while neither they nor the default are set',
    );
    assert.strictEqual(postedOf(window, 'workspace', from)[0].desktopOffered, true, 'in a local macOS window, where Claude Desktop is offered elsewhere');

    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'model', value: 'sonnet' });
    assert.deepStrictEqual(
      (await postedRuns(window, from)).map((each) => [each.run, each.model, each.source]),
      [['assign', 'sonnet', 'default'], ['guideline', 'sonnet', 'default'], ['training', 'sonnet', 'default']],
      "a default picked is posted to the three unset runs at once, which stand on it",
    );

    from = window.posted.length;
    sendSettings({ type: 'pickRunAssignment', run: 'assign', kind: 'harness', value: 'codex' });
    assert.deepStrictEqual(
      await postedRuns(window, from),
      [
        { run: 'assign', state: 'read', harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'run' },
        { run: 'guideline', state: 'read', harness: 'claude', model: 'sonnet', effort: 'high', source: 'default' },
        { run: 'training', state: 'read', harness: 'claude', model: 'sonnet', effort: 'high', source: 'default' },
      ],
      "a harness pick of the assigning run starts from the default it stood on and sets that run alone",
    );
    let stored = JSON.parse(fs.readFileSync(store, 'utf8'));
    assert.deepStrictEqual(stored.runAssignments, { assign: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' } }, "the run's three values are written together to the per-user store");
    assert.deepStrictEqual(stored.defaultAssignment, { harness: 'claude', model: 'sonnet', effort: 'high' }, 'the default is left as it stood');
    assert.deepStrictEqual(stored.harnesses, harnesses, 'beside the harness part, kept as read');

    from = window.posted.length;
    sendSettings({ type: 'pickRunAssignment', run: 'guideline', kind: 'effort', value: 'xhigh' });
    assert.deepStrictEqual((await postedRuns(window, from))[1], { run: 'guideline', state: 'read', harness: 'claude', model: 'sonnet', effort: 'xhigh', source: 'run' });
    from = window.posted.length;
    sendSettings({ type: 'pickRunAssignment', run: 'guideline', kind: 'model', value: 'fable' });
    assert.deepStrictEqual((await postedRuns(window, from))[1], { run: 'guideline', state: 'read', harness: 'claude', model: 'fable', effort: 'xhigh', source: 'run' });
    from = window.posted.length;
    sendSettings({ type: 'pickRunAssignment', run: 'training', kind: 'harness', value: 'codex' });
    assert.deepStrictEqual((await postedRuns(window, from))[2], { run: 'training', state: 'read', harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'run' }, 'the training run is picked as the other two are');
    stored = JSON.parse(fs.readFileSync(store, 'utf8'));
    assert.deepStrictEqual(stored.runAssignments, {
      assign: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
      guideline: { harness: 'claude', model: 'fable', effort: 'xhigh' },
      training: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
    }, 'each run keeps its own entry in the per-user store');

    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'effort', value: 'medium' });
    assert.deepStrictEqual(
      (await postedRuns(window, from)).map((each) => [each.run, each.effort, each.source]),
      [['assign', 'high', 'run'], ['guideline', 'xhigh', 'run'], ['training', 'high', 'run']],
      'once set, a later default leaves the runs as they are',
    );

    const before = fs.readFileSync(store, 'utf8');
    const errors = notifications.filter((each) => each.kind === 'error').length;
    from = window.posted.length;
    for (const message of [
      { run: 'assign', kind: 'harness', value: 'claude-desktop' },
      { run: 'guideline', kind: 'harness', value: 'claude-desktop' },
      { run: 'training', kind: 'harness', value: 'claude-desktop' },
      { run: 'assign', kind: 'harness', value: 'antigravity' },
      { run: 'assign', kind: 'harness', value: 'agy' },
      { run: 'assign', kind: 'harness', value: 'codex' },
      { run: 'assign', kind: 'model', value: 'opus' },
      { run: 'guideline', kind: 'model', value: 'fable' },
      { run: 'guideline', kind: 'effort', value: 'max' },
      { run: 'guideline', kind: 'models', value: 'opus' },
      { run: 'default', kind: 'model', value: 'sonnet' },
      { run: 'guideline', kind: 'effort', value: 3 },
      { kind: 'model', value: 'sonnet' },
    ]) {
      sendSettings({ type: 'pickRunAssignment', ...message });
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before, 'Claude Desktop, a disabled harness, a value no list of the harness offers, the value standing, or a run not offered writes nothing');
    assert.deepStrictEqual(postedOf(window, 'runAssignments', from), [], 'and posts nothing');
    assert.strictEqual(notifications.filter((each) => each.kind === 'error').length, errors, 'nor tells of anything');

    from = window.posted.length;
    commands.get(missionTree.REFRESH_COMMAND)?.();
    assert.deepStrictEqual((await postedRuns(window, from)).map((each) => each.source), ['run', 'run', 'run'], "a refresh posts the runs' stored values");

    fs.writeFileSync(store, JSON.stringify({ ...stored, runAssignments: { assign: { harness: 'claude-desktop', model: 'opus', effort: 'high' }, guideline: stored.runAssignments.guideline, training: stored.runAssignments.training } }));
    const malformed = fs.readFileSync(store, 'utf8');
    from = window.posted.length;
    sendSettings({ type: 'ready' });
    const [failed, other, training] = await postedRuns(window, from);
    assert.strictEqual(failed.state, 'failed', 'a run naming Claude Desktop is not read');
    assert.match(String(failed.cause), /"runAssignments" entry "assign" whose "harness" is not claude, antigravity, or codex/);
    assert.ok(String(failed.cause).includes(store), 'its cause names the store');
    assert.deepStrictEqual(other, { run: 'guideline', state: 'read', harness: 'claude', model: 'fable', effort: 'xhigh', source: 'run' }, 'the other runs read as before');
    assert.deepStrictEqual(training, { run: 'training', state: 'read', harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'run' });
    sendSettings({ type: 'pickRunAssignment', run: 'assign', kind: 'harness', value: 'codex' });
    await until(() => notifications.some((each) => each.kind === 'error' && each.message.startsWith('The values of the Auto-assign run could not be set:')), 'the refused read is told');
    assert.strictEqual(fs.readFileSync(store, 'utf8'), malformed, 'a pick over values not in their form writes nothing');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    if (kept === undefined) {
      fs.rmSync(store, { force: true });
    } else {
      fs.writeFileSync(store, kept);
    }
  }
});

/** The install or update run notes posted to `panel` beyond the first `from`, in order. */
function runNotes(panel: StubPanel, from = 0): unknown[] {
  return postedOf(panel, 'pluginRun', from).map((message) => message.run);
}

/** The states of the harness checks posted to `panel` beyond the first `from`, in order. */
function checkStates(panel: StubPanel, from = 0): string[] {
  return postedOf(panel, 'harnessCheck', from).map((message) => (message.check as { state: string }).state);
}

/** Waits until no check is running, the last check posted to the open window being a result. */
async function checkSettled(): Promise<void> {
  await until(() => {
    const states = checkStates(openWindow());
    return states.length > 0 && states[states.length - 1] !== 'running';
  }, 'the check is done');
}

test('an install starts the packaged install script as a shown terminal of its own at the project root, its note kept and posted, and a success is reported with the restart sentence and the check run afresh', async () => {
  await checkSettled();
  const window = openWindow();
  const from = window.posted.length;
  const created = terminals.length;
  const runs = checkRuns();
  sendSettings({ type: 'runPlugin', harness: 'claude', action: 'install', scopes: ['project'] });
  await until(() => terminals.length === created + 1 && runNotes(window, from).length > 0, 'the run starts');
  const terminal = terminals[created];
  assert.deepStrictEqual(terminal.options, {
    name: 'Gurita: install on Claude Code (project)',
    shellPath: 'python3',
    shellArgs: ['/extension/install_plugin.py', 'claude', 'install', '--project', root, '--scope', 'project', '--wait'],
    cwd: root,
    isTransient: true,
  }, "the terminal's own process is the packaged install script, started at the project root");
  assert.strictEqual(terminal.shows, 1, 'the terminal is shown');
  assert.deepStrictEqual(runNotes(window, from), [{ harness: 'claude', action: 'install', scopes: ['project'] }], 'the window is posted the run going');
  assert.deepStrictEqual(pluginRuns.pluginRunGoing(), { harness: 'claude', action: 'install', scopes: ['project'] }, "the run's note is kept");

  const readyFrom = window.posted.length;
  sendSettings({ type: 'ready' });
  await until(() => runNotes(window, readyFrom).length > 0, 'the ready message is answered');
  assert.deepStrictEqual(runNotes(window, readyFrom), [{ harness: 'claude', action: 'install', scopes: ['project'] }], 'a ready message is posted the run going');
  sendSettings({ type: 'checkHarnesses' });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(checkRuns(), runs, 'check again runs no check while the run goes');

  const told = notifications.length;
  const endFrom = window.posted.length;
  closeTerminal(terminal, 0);
  await until(() => checkRuns() === runs + 1 && checkStates(window, endFrom).includes('checked'), 'the run ending runs the check afresh');
  assert.deepStrictEqual(notifications.slice(told), [
    { kind: 'information', message: `The Gurita plugin was installed on Claude Code. ${pluginRuns.RESTART_SENTENCE}` },
  ], 'a success is reported in an information notification with the restart sentence');
  assert.strictEqual(pluginRuns.RESTART_SENTENCE, 'Running sessions of that harness must be restarted to use the new copy.');
  assert.deepStrictEqual(runNotes(window, endFrom), [null], 'the window is posted that no run is going');
  assert.deepStrictEqual(checkStates(window, endFrom), ['running', 'checked'], 'the whole check runs afresh, its result posted');
  assert.strictEqual(pluginRuns.pluginRunGoing(), undefined, "the run's note is cleared");
});

test('a failed run, a failed release lookup included, is reported as an error with no restart sentence, and the check runs afresh', async () => {
  await checkSettled();
  const window = openWindow();
  for (const [action, code, done] of [
    ['update', 1, 'updated'],
    ['install', undefined, 'installed'],
  ] as const) {
    const from = window.posted.length;
    const created = terminals.length;
    const runs = checkRuns();
    sendSettings({ type: 'runPlugin', harness: 'codex', action });
    await until(() => terminals.length === created + 1 && runNotes(window, from).length > 0, 'the run starts');
    const terminal = terminals[created];
    assert.deepStrictEqual(terminal.options.shellArgs, ['/extension/install_plugin.py', 'codex', action, '--project', root, '--wait'], 'Codex is given no scope');
    assert.strictEqual(terminal.options.name, `Gurita: ${action} on Codex`);
    const told = notifications.length;
    closeTerminal(terminal, code);
    await until(() => checkRuns() === runs + 1 && checkStates(window, from).includes('checked'), 'the run ending runs the check afresh');
    const why = code === undefined ? 'its terminal closed before the run ended' : `the run ended with exit status ${code}, its terminal having shown the cause`;
    assert.deepStrictEqual(notifications.slice(told), [{ kind: 'error', message: `The Gurita plugin could not be ${done} on Codex: ${why}.` }]);
    assert.ok(!notifications[told].message.includes(pluginRuns.RESTART_SENTENCE), 'a failure adds no restart sentence');
    assert.deepStrictEqual(runNotes(window, from).slice(-1), [null]);
    assert.strictEqual(pluginRuns.pluginRunGoing(), undefined);
  }
});

test('a second run is refused while one is going, its terminal revealed, and a closing terminal of another run does not end it', async () => {
  await checkSettled();
  const window = openWindow();
  const from = window.posted.length;
  const created = terminals.length;
  sendSettings({ type: 'runPlugin', harness: 'antigravity', action: 'update' });
  await until(() => terminals.length === created + 1 && runNotes(window, from).length > 0, 'the first run starts');
  const first = terminals[created];
  assert.deepStrictEqual(first.options.shellArgs, ['/extension/install_plugin.py', 'antigravity', 'update', '--project', root, '--wait']);
  const told = notifications.length;
  const shows = first.shows;
  for (const second of [
    { type: 'runPlugin', harness: 'codex', action: 'install' },
    { type: 'runPlugin', harness: 'claude', action: 'update', scopes: ['user', 'local'] },
  ]) {
    sendSettings(second);
  }
  await until(() => notifications.length === told + 2, 'each refusal is told');
  assert.strictEqual(terminals.length, created + 1, 'no second terminal is created');
  assert.deepStrictEqual(notifications.slice(told), [
    { kind: 'information', message: pluginRuns.RUN_GOING },
    { kind: 'information', message: pluginRuns.RUN_GOING },
  ]);
  assert.strictEqual(first.shows, shows + 2, "each refusal reveals the going run's terminal");
  assert.deepStrictEqual(pluginRuns.pluginRunGoing(), { harness: 'antigravity', action: 'update', scopes: [] }, 'the first run is still the one going');

  const other: StubTerminal = { options: {}, shows: 0, show(): void {} };
  closeTerminal(other, 0);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(pluginRuns.pluginRunGoing() !== undefined, "another terminal's close leaves the run going");

  const runs = checkRuns();
  closeTerminal(first, 0);
  await until(() => checkRuns() === runs + 1, 'the run ending runs the check afresh');
  await checkSettled();
  const next = terminals.length;
  sendSettings({ type: 'runPlugin', harness: 'claude', action: 'update', scopes: ['user', 'local'] });
  await until(() => terminals.length === next + 1, 'once the run ended, another starts');
  assert.deepStrictEqual(terminals[next].options.shellArgs, [
    '/extension/install_plugin.py', 'claude', 'update', '--project', root, '--scope', 'user', '--scope', 'local', '--wait',
  ]);
  closeTerminal(terminals[next], 0);
  await until(() => pluginRuns.pluginRunGoing() === undefined, 'that run ends');
  await checkSettled();
});

test("an Update click's request starts the update at once with no confirmation, on Claude Code over every detected scope it names", async () => {
  await checkSettled();
  const window = openWindow();
  for (const [request, args, name] of [
    [
      { type: 'runPlugin', harness: 'claude', action: 'update', scopes: ['user', 'project', 'local'] },
      ['claude', 'update', '--project', root, '--scope', 'user', '--scope', 'project', '--scope', 'local', '--wait'],
      'Gurita: update on Claude Code (user, project, local)',
    ],
    [{ type: 'runPlugin', harness: 'antigravity', action: 'update' }, ['antigravity', 'update', '--project', root, '--wait'], 'Gurita: update on Antigravity'],
  ] as const) {
    const from = window.posted.length;
    const created = terminals.length;
    const told = notifications.length;
    const asked = prompts.length;
    sendSettings(request);
    await until(() => terminals.length === created + 1 && runNotes(window, from).length > 0, 'the update starts');
    const terminal = terminals[created];
    assert.deepStrictEqual(terminal.options.shellArgs, ['/extension/install_plugin.py', ...args], 'the update acts at every scope named');
    assert.strictEqual(terminal.options.name, name);
    assert.strictEqual(terminal.shows, 1, 'its terminal is shown');
    assert.deepStrictEqual(prompts.slice(asked), [], 'no input box or quick pick is opened first');
    assert.deepStrictEqual(notifications.slice(told), [], 'no confirmation or other notification is shown first');
    const runs = checkRuns();
    closeTerminal(terminal, 0);
    await until(() => pluginRuns.pluginRunGoing() === undefined && checkRuns() === runs + 1, 'the update ends');
    await checkSettled();
  }
});

test('a run request naming no harness, action, or scopes the install script takes starts nothing, Claude Desktop taking no install or update', async () => {
  const created = terminals.length;
  const asked = prompts.length;
  for (const request of [
    { type: 'runPlugin', harness: 'claude-desktop', action: 'install' },
    { type: 'runPlugin', harness: 'claude-desktop', action: 'update' },
    { type: 'installPlugin', harness: 'claude-desktop' },
    { type: 'runPlugin', harness: 'vscode', action: 'install' },
    { type: 'runPlugin', harness: 'codex', action: 'remove' },
    { type: 'runPlugin', harness: 'codex', action: 'install', scopes: ['user'] },
    { type: 'runPlugin', harness: 'claude', action: 'install' },
    { type: 'runPlugin', harness: 'claude', action: 'install', scopes: ['user', 'project'] },
    { type: 'runPlugin', harness: 'claude', action: 'update', scopes: ['managed'] },
    { type: 'runPlugin', harness: 'claude', action: 'update', scopes: ['user', 'user'] },
    { type: 'runPlugin', harness: 'claude', action: 'update', scopes: 'user' },
  ]) {
    sendSettings(request);
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(terminals.length, created, 'no terminal is created');
  assert.deepStrictEqual(prompts.slice(asked), [], 'no pick is opened');
  assert.strictEqual(pluginRuns.pluginRunGoing(), undefined);
});

/** Delivers `request` and waits until the extension has opened a quick pick or started a terminal for it, or shown a notification. */
async function settledRequest(request: unknown, what: string): Promise<void> {
  const picks = quickPicks.length;
  const created = terminals.length;
  const told = notifications.length;
  sendSettings(request);
  await until(() => quickPicks.length > picks || terminals.length > created || notifications.length > told, what);
}

/** Ends the run going with a success and waits until the check that follows it is done. */
async function endRun(): Promise<void> {
  const going = terminals[terminals.length - 1];
  const runs = checkRuns();
  closeTerminal(going, 0);
  await until(() => pluginRuns.pluginRunGoing() === undefined && checkRuns() === runs + 1, 'the run ends');
  await checkSettled();
}

test("an Install click's request on Claude Code opens VS Code's quick pick of the scopes on offer, each saying where it is recorded, and installs at the scope picked with no confirmation", async () => {
  await checkSettled();
  const window = openWindow();
  for (const [offered, listed, answer] of [
    [['user', 'project', 'local'], ['user', 'project', 'local'], 'local'],
    [['local', 'user'], ['user', 'local'], 'user'],
    [['project'], ['project'], 'project'],
  ] as const) {
    const from = window.posted.length;
    const created = terminals.length;
    const told = notifications.length;
    const picks = quickPicks.length;
    const asked = prompts.length;
    pickAnswers.push(answer);
    sendSettings({ type: 'installPlugin', harness: 'claude', scopes: offered });
    await until(() => terminals.length === created + 1 && runNotes(window, from).length > 0, 'the install starts');
    assert.strictEqual(quickPicks.length, picks + 1, 'one quick pick is opened');
    assert.deepStrictEqual(prompts.slice(asked), ['quick pick'], 'no input box is opened');
    const pick = quickPicks[picks];
    assert.deepStrictEqual(
      pick.items.map((each) => [each.label, each.description]),
      listed.map((scope) => [scope, pluginRuns.CLAUDE_SCOPE_RECORDS[scope]]),
      'the scopes on offer are listed in the order user, project, local, each with where it is recorded',
    );
    assert.strictEqual(pick.options.title, 'Install the Gurita plugin on Claude Code');
    const terminal = terminals[created];
    assert.deepStrictEqual(terminal.options.shellArgs, ['/extension/install_plugin.py', 'claude', 'install', '--project', root, '--scope', answer, '--wait'], 'the install runs at the scope picked');
    assert.strictEqual(terminal.options.name, `Gurita: install on Claude Code (${answer})`);
    assert.strictEqual(terminal.shows, 1, 'its terminal is shown');
    assert.deepStrictEqual(notifications.slice(told), [], 'no confirmation or other notification is shown first');
    assert.deepStrictEqual(runNotes(window, from), [{ harness: 'claude', action: 'install', scopes: [answer] }]);
    await endRun();
  }
  assert.deepStrictEqual(pluginRuns.CLAUDE_SCOPE_RECORDS, {
    user: 'Recorded in your user settings',
    project: "Recorded in the project's shared .claude/settings.json",
    local: "Recorded in the project's local settings",
  });
});

test('a dismissed scope pick installs nothing', async () => {
  await checkSettled();
  const created = terminals.length;
  const told = notifications.length;
  pickAnswers.push(undefined);
  await settledRequest({ type: 'installPlugin', harness: 'claude', scopes: ['user', 'project'] }, 'the pick opens');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(terminals.length, created, 'no terminal is created');
  assert.deepStrictEqual(notifications.slice(told), [], 'nothing is told');
  assert.strictEqual(pluginRuns.pluginRunGoing(), undefined);
});

test("an Install click's request on Antigravity or Codex starts the install at once, per-user, with no pick and no confirmation", async () => {
  await checkSettled();
  const window = openWindow();
  for (const [harness, name] of [
    ['antigravity', 'Antigravity'],
    ['codex', 'Codex'],
  ] as const) {
    const from = window.posted.length;
    const created = terminals.length;
    const told = notifications.length;
    const asked = prompts.length;
    sendSettings({ type: 'installPlugin', harness });
    await until(() => terminals.length === created + 1 && runNotes(window, from).length > 0, 'the install starts');
    const terminal = terminals[created];
    assert.deepStrictEqual(terminal.options.shellArgs, ['/extension/install_plugin.py', harness, 'install', '--project', root, '--wait'], 'no scope is given');
    assert.strictEqual(terminal.options.name, `Gurita: install on ${name}`);
    assert.deepStrictEqual(prompts.slice(asked), [], 'no input box or quick pick is opened first');
    assert.deepStrictEqual(notifications.slice(told), [], 'no confirmation or other notification is shown first');
    await endRun();
  }
});

test('with no workspace folder open the window is told so, and the scope pick offers user alone', async () => {
  await checkSettled();
  const window = openWindow();
  const readyFrom = window.posted.length;
  sendSettings({ type: 'ready' });
  await until(() => postedOf(window, 'workspace', readyFrom).length > 0, 'the ready message is answered');
  assert.deepStrictEqual(postedOf(window, 'workspace', readyFrom), [{ type: 'workspace', folderOpen: true, desktopOffered: true }], 'a ready message is told a folder is open');

  const folders = workspace.folders;
  workspace.folders = undefined;
  try {
    const closedFrom = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => postedOf(window, 'workspace', closedFrom).length > 0, 'the ready message is answered');
    assert.deepStrictEqual(postedOf(window, 'workspace', closedFrom), [{ type: 'workspace', folderOpen: false, desktopOffered: true }], 'a ready message is told no folder is open');

    const picks = quickPicks.length;
    pickAnswers.push(undefined);
    await settledRequest({ type: 'installPlugin', harness: 'claude', scopes: ['user', 'project', 'local'] }, 'the pick opens');
    assert.deepStrictEqual(
      quickPicks[picks].items.map((each) => each.label),
      ['user'],
      'user alone is offered, project and local not named',
    );

    const created = terminals.length;
    sendSettings({ type: 'installPlugin', harness: 'claude', scopes: ['project', 'local'] });
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.strictEqual(quickPicks.length, picks + 1, 'no pick is opened when only project and local are asked for');
    assert.strictEqual(terminals.length, created, 'nothing is installed');
  } finally {
    workspace.folders = folders;
  }
});

test('an install request while a run is going opens no pick and is refused, its terminal revealed', async () => {
  await checkSettled();
  const window = openWindow();
  const from = window.posted.length;
  const created = terminals.length;
  sendSettings({ type: 'runPlugin', harness: 'codex', action: 'update' });
  await until(() => terminals.length === created + 1 && runNotes(window, from).length > 0, 'the update starts');
  const going = terminals[created];
  const shows = going.shows;
  const picks = quickPicks.length;
  const told = notifications.length;
  sendSettings({ type: 'installPlugin', harness: 'claude', scopes: ['user'] });
  sendSettings({ type: 'installPlugin', harness: 'antigravity' });
  await until(() => notifications.length === told + 2, 'each refusal is told');
  assert.strictEqual(quickPicks.length, picks, 'no quick pick is opened');
  assert.strictEqual(terminals.length, created + 1, 'no second terminal is created');
  assert.deepStrictEqual(notifications.slice(told), [
    { kind: 'information', message: pluginRuns.RUN_GOING },
    { kind: 'information', message: pluginRuns.RUN_GOING },
  ]);
  assert.strictEqual(going.shows, shows + 2, "the going run's terminal is revealed");
  await endRun();
});

test('an install request naming no harness, or no scope Claude Code offers, starts nothing and opens no pick', async () => {
  await checkSettled();
  const created = terminals.length;
  const picks = quickPicks.length;
  for (const request of [
    { type: 'installPlugin', harness: 'vscode' },
    { type: 'installPlugin', harness: 'codex', scopes: ['user'] },
    { type: 'installPlugin', harness: 'claude' },
    { type: 'installPlugin', harness: 'claude', scopes: [] },
    { type: 'installPlugin', harness: 'claude', scopes: ['managed'] },
    { type: 'installPlugin', harness: 'claude', scopes: ['user', 'user'] },
    { type: 'installPlugin', harness: 'claude', scopes: 'user' },
  ]) {
    sendSettings(request);
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(quickPicks.length, picks, 'no quick pick is opened');
  assert.strictEqual(terminals.length, created, 'no terminal is created');
  assert.strictEqual(pluginRuns.pluginRunGoing(), undefined);
});

test("a Claude Desktop pick in the harness dropdown changes the line in place, a headless one-line variant and a chain's last line included, and one on an earlier line of a chain writes nothing", async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined;
  try {
    let from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'starting state, review, alternatives, picks', origin: 'shipped' }, line: 2, harness: 'claude-desktop' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'opus high', origin: 'shipped' }, line: 0, harness: 'claude-desktop', form: 'headless' });
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.strictEqual(
      fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined,
      kept,
      "a pick on a chain's earlier line or of Claude Desktop headless writes nothing",
    );
    assert.deepStrictEqual(postedOf(window, 'variants', from), [], 'and posts nothing');
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'discuss-new-task', variant: { name: 'fable high', origin: 'shipped' }, line: 0, harness: 'claude-desktop' });
    await until(() => postedOf(window, 'variants', from).length > 0, 'the pick is posted to the window');
    type Listed = { recipes: { name: string; variants: { name: string; lines: string[] }[] }[] };
    const linesOf = (recipe: string): [string, string[]][] | undefined =>
      (postedOf(window, 'variants', from)[0].variants as Listed).recipes.find((each) => each.name === recipe)?.variants.map((each) => [each.name, each.lines]);
    assert.deepStrictEqual(
      (JSON.parse(fs.readFileSync(store, 'utf8')).changes as { recipe: string }[]).filter((each) => each.recipe === 'discuss-new-task'),
      [{ recipe: 'discuss-new-task', name: 'fable high', origin: 'shipped', lines: [{ skill: 'discuss-new-task', harness: 'claude-desktop', form: 'interactive' }] }],
      'the pick alone is kept in the variant store',
    );
    assert.deepStrictEqual(linesOf('discuss-new-task'), [['fable high', ['claude-desktop "/gurita:discuss-new-task --mission <path> <issue description>"; # interactive']]], 'the shipped variant is changed in place');
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'opus high', origin: 'shipped' }, line: 0, harness: 'claude-desktop' });
    await until(() => postedOf(window, 'variants', from).length > 0, "the pick on Finish mission's headless line is posted to the window");
    assert.deepStrictEqual(
      linesOf('Finish mission'),
      [['opus high', ['claude-desktop "/gurita:finish-mission --mission <path>"; # interactive']]],
      "Finish mission's headless line is made interactive on Claude Desktop, its -p, model, effort, and bypass flag dropped",
    );
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'starting state, review, alternatives, picks', origin: 'shipped' }, line: 3, harness: 'claude-desktop' });
    await until(() => postedOf(window, 'variants', from).length > 0, "the pick on Review requirements's last line is posted to the window");
    const firstRun = linesOf('Review requirements') ?? [];
    assert.deepStrictEqual(firstRun.map(([name]) => name), ['starting state, review, alternatives, picks']);
    assert.strictEqual(firstRun[0][1].length, 4, 'the chain keeps its four lines');
    assert.ok(firstRun[0][1].slice(0, 3).every((each) => each.startsWith('claude -p ')), 'its earlier lines are kept');
    assert.strictEqual(
      firstRun[0][1][3],
      'claude-desktop "/gurita:recommend-all-open-questions --mission <path>"; # interactive',
      "Review requirements's last line goes to Claude Desktop",
    );
  } finally {
    if (kept === undefined) {
      fs.rmSync(store, { force: true });
    } else {
      fs.writeFileSync(store, kept);
    }
  }
});

test('the window edits no line apart from the variants of its recipe: a duplicate, rename, delete, or reset of a line asks, writes, posts, and tells nothing', async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined;
  const from = window.posted.length;
  const asked = prompts.length;
  const told = notifications.length;
  const shipped = { name: 'opus high', origin: 'shipped' };
  for (const type of ['duplicateLine', 'renameLine', 'deleteLine']) {
    sendSettings({ type, line: 'Finish mission', variant: shipped });
  }
  sendSettings({ type: 'resetLine', line: 'Finish mission', original: shipped });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined, kept, 'nothing is written');
  assert.deepStrictEqual(window.posted.slice(from), [], 'nothing is posted');
  assert.strictEqual(prompts.length, asked, 'no name is asked for');
  assert.strictEqual(notifications.length, told, 'nothing is told');
});

test("a harness pick with its form in the dropdown rewrites the line into that form in place, and an interactive pick on a line that is not last writes nothing", async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined;
  try {
    let from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => postedOf(window, 'variants', from).length > 0, 'the ready message is answered');
    type Listed = { recipes: { name: string; variants: { name: string; lines: string[]; editors: ({ form?: string; forms?: string[] } | null)[] }[] }[] };
    const firstRun = (postedOf(window, 'variants', from)[0].variants as Listed).recipes.find((each) => each.name === 'Review requirements');
    assert.deepStrictEqual(
      firstRun?.variants[0].editors.map((editor) => [editor?.form, editor?.forms]),
      [
        ['headless', ['headless']],
        ['headless', ['headless']],
        ['headless', ['headless']],
        ['headless', ['headless', 'interactive']],
      ],
      'the window is posted each line with its form and the forms its dropdown offers',
    );
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'starting state, review, alternatives, picks', origin: 'shipped' }, line: 0, harness: 'claude', form: 'interactive' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'starting state, review, alternatives, picks', origin: 'shipped' }, line: 1, harness: 'antigravity', form: 'interactive' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'opus high', origin: 'shipped' }, line: 0, harness: 'claude', form: 'sideways' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'opus high', origin: 'shipped' }, line: 0, harness: 'claude', form: 'headless' });
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.strictEqual(
      fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined,
      kept,
      "an interactive pick on a line that is not last, a form not offered, or the entry the line stands on writes nothing",
    );
    assert.deepStrictEqual(postedOf(window, 'variants', from), [], 'and posts nothing');
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'opus high', origin: 'shipped' }, line: 0, harness: 'claude', form: 'interactive' });
    await until(() => postedOf(window, 'variants', from).length > 0, 'the pick is posted to the window');
    assert.deepStrictEqual(
      (JSON.parse(fs.readFileSync(store, 'utf8')).changes as { recipe: string }[]).filter((each) => each.recipe === 'Finish mission'),
      [{ recipe: 'Finish mission', name: 'opus high', origin: 'shipped', lines: [{ skill: 'finish-mission', harness: 'claude', form: 'interactive' }] }],
      'the pick alone is kept in the variant store',
    );
    const finish = (postedOf(window, 'variants', from)[0].variants as Listed).recipes.find((each) => each.name === 'Finish mission');
    assert.deepStrictEqual(
      finish?.variants.map((each) => [each.name, each.lines, each.editors[0]?.form]),
      [['opus high', ['claude "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive'], 'interactive']],
      'the shipped variant is changed in place',
    );
  } finally {
    if (kept === undefined) {
      fs.rmSync(store, { force: true });
    } else {
      fs.writeFileSync(store, kept);
    }
  }
});

test('outside a local macOS window the window is told Claude Desktop is not offered, no line editor offers it, and a pick of it writes nothing', async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined;
  /** Whether any line editor of the variants posted from `from` on offers Claude Desktop. */
  const desktopEditors = (from: number): string[] =>
    (postedOf(window, 'variants', from)[0].variants as { recipes: { name: string; variants: { name: string; editors: ({ harnesses?: string[] } | null)[] }[] }[] }).recipes.flatMap(
      (recipe) => recipe.variants.filter((variant) => variant.editors.some((editor) => editor?.harnesses?.includes('claude-desktop'))).map((variant) => `${recipe.name}/${variant.name}`),
    );
  try {
    let from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => postedOf(window, 'workspace', from).length > 0 && postedOf(window, 'variants', from).length > 0, 'the ready message is answered');
    assert.strictEqual(postedOf(window, 'workspace', from)[0].desktopOffered, true, 'a local macOS window is told it is offered');
    assert.ok(desktopEditors(from).includes('discuss-new-task/fable high'), 'and its line editors offer it');
    for (const [platform, remoteName] of [
      ['linux', undefined],
      ['linux', 'wsl'],
      ['darwin', 'ssh-remote'],
    ] as const) {
      Object.defineProperty(process, 'platform', { ...realPlatform, value: platform });
      env.remoteName = remoteName;
      const where = `on ${platform}${remoteName === undefined ? ' in a local window' : ` in a ${remoteName} window`}`;
      from = window.posted.length;
      sendSettings({ type: 'ready' });
      await until(() => postedOf(window, 'workspace', from).length > 0 && postedOf(window, 'variants', from).length > 0, 'the ready message is answered');
      assert.deepStrictEqual(postedOf(window, 'workspace', from), [{ type: 'workspace', folderOpen: true, desktopOffered: false }], `${where} the window is told it is not offered`);
      assert.deepStrictEqual(desktopEditors(from), [], `${where} no line editor offers it`);
      from = window.posted.length;
      sendSettings({ type: 'replaceLineHarness', recipe: 'discuss-new-task', variant: { name: 'fable high', origin: 'shipped' }, line: 0, harness: 'claude-desktop' });
      await new Promise((resolve) => setTimeout(resolve, 200));
      assert.strictEqual(fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined, kept, `${where} a pick of it writes nothing`);
      assert.deepStrictEqual(postedOf(window, 'variants', from), [], 'and posts nothing');
    }
  } finally {
    Object.defineProperty(process, 'platform', { ...realPlatform, value: 'darwin' });
    env.remoteName = undefined;
    if (kept === undefined) {
      fs.rmSync(store, { force: true });
    } else {
      fs.writeFileSync(store, kept);
    }
  }
});

const BETA = 'lib/mission_beta/';

/** A saved pick of the task titled `title`, made at `pickedAt`, as the mission page's pick control saves it. */
function savedPick(title: string, pickedAt: string): import('../assignmentStores').SavedPick {
  return assignmentStores.makeSavedPick(
    { title, brief: `The brief of ${title}.` },
    { harness: 'claude', model: 'fable', effort: 'xhigh' },
    { harness: 'claude', model: 'opus', effort: 'high', source: 'default' },
    new Date(pickedAt),
  );
}

/** The guideline run notes posted to `panel` beyond the first `from`, in order. */
function guidelineNotes(panel: StubPanel, from = 0): unknown[] {
  return postedOf(panel, 'guidelineRun', from).map((message) => message.run);
}

/** The guideline states posted to `panel` beyond the first `from`, in order. */
function guidelineStates(panel: StubPanel, from = 0): unknown[] {
  return postedOf(panel, 'guideline', from).map((message) => message.guideline);
}

/** The line a guideline run's terminal hands the runner's `chain`, its one argument after `--`. */
function guidelineRunLine(terminal: StubTerminal): string {
  const args = terminal.options.shellArgs as string[];
  assert.deepStrictEqual(args.slice(0, args.length - 1), ['/extension/runner.py', 'chain', '--close-when-finished', '--'], "the terminal runs the bundled runner's chain over one line");
  return args[args.length - 1];
}

/**
 * The words `line` hands the CLI it opens with, as `/bin/sh` reads the line, run with stand-in
 * `claude`, `agy`, and `codex` functions printing each word they are given.
 */
function cliWords(line: string): string[] {
  const standIns = ['claude', 'agy', 'codex'].map((cli) => `${cli}() { printf '%s\\0' ${cli} "$@"; }`).join('\n');
  const printed = execFileSync('/bin/sh', ['-c', `${standIns}\n${line}`], { encoding: 'utf8' });
  return printed.split('\0').slice(0, -1);
}

/** The prompt `line` hands its CLI: the first word after the opening command and form words. */
function linePrompt(line: string): string {
  const handed = cliWords(line);
  return handed[handed[0] === 'agy' ? 2 : 1];
}

/** The guideline run's prompt as the extension fills it for `write`. */
function filledPrompt(write: import('../guidelinePrompt').GuidelineWrite): string {
  return guidelinePrompt.fillGuidelinePrompt(guidelinePrompt.readGuidelinePrompt(path.join(__dirname, '..', '..', 'guideline_prompt.md')), {
    write,
    missionsTool: packaged.get('bundled/missions.py') as string,
  });
}

/** Whether `prompt` hands its run any saved pick: a pick's title, a pick field, or a pick block. */
function handsPicks(prompt: string): boolean {
  return /saved pick|pickedAt|```json|Early task|Later task|Picked after/i.test(prompt);
}

/**
 * Runs `start` with the keys `workspaceState` is read under and the arguments of every `git` the
 * extension runs recorded, git found through a recording stand-in ahead of the real one on `PATH`.
 */
async function recordingReads(start: () => Promise<void>): Promise<{ keys: string[]; gits: string[] }> {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-git-'));
  const log = path.join(bin, 'calls');
  const real = execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const storage = context.workspaceState as unknown as { get: (key: string) => unknown };
  const get = storage.get;
  const keys: string[] = [];
  const pathBefore = process.env.PATH;
  storage.get = (key: string) => {
    keys.push(key);
    return get(key);
  };
  process.env.PATH = `${bin}${path.delimiter}${pathBefore ?? ''}`;
  try {
    await start();
    const gits = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter((each) => each !== '') : [];
    return { keys, gits };
  } finally {
    storage.get = get;
    process.env.PATH = pathBefore;
    fs.rmSync(bin, { recursive: true, force: true });
  }
}

/** The variant store file of the person, as the guideline tests leave it to be put back. */
const STORE = path.join(home, '.gurita', 'variants.json');

test("while no guideline stands the window says so, and a Write click starts the first write as the guideline run's interactive line in a terminal of its own at the project root, handed no saved pick and reading neither the pick store nor git", async () => {
  const window = openWindow();
  const kept = fs.existsSync(STORE) ? fs.readFileSync(STORE, 'utf8') : undefined;
  try {
    const stored = kept === undefined ? {} : JSON.parse(kept);
    stored.harnesses = { ...(stored.harnesses ?? {}), antigravity: { ...(stored.harnesses?.antigravity ?? {}), enabled: true } };
    stored.runAssignments = { guideline: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' } };
    fs.writeFileSync(STORE, JSON.stringify(stored));
    let from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => postedOf(window, 'variants', from).length > 0 && guidelineNotes(window, from).length > 0, 'the ready message is answered');
    assert.deepStrictEqual(guidelineStates(window, from), [{ state: 'read', stands: false }], 'a ready message is told no guideline stands in the project root');
    assert.deepStrictEqual(guidelineNotes(window, from), [null], 'and that no guideline run is going');

    const storage = context.workspaceState as unknown as import('../assignmentStores').WorkspaceStorage;
    await assignmentStores.savePick(storage, ALPHA, savedPick('Early task', '2026-11-20T08:00:00.000Z'));
    await assignmentStores.savePick(storage, BETA, savedPick('Later task', '2026-11-20T09:30:00.000Z'));

    from = window.posted.length;
    const created = terminals.length;
    const reads = await recordingReads(async () => {
      sendSettings({ type: 'writeGuideline' });
      await until(() => terminals.length === created + 1 && guidelineNotes(window, from).length > 0, 'the guideline run starts');
    });
    assert.ok(!reads.keys.includes(assignmentStores.SAVED_PICKS_KEY), 'the start reads no saved pick, though picks are saved');
    assert.deepStrictEqual(reads.gits, [], 'and runs no git');
    const terminal = terminals[created];
    const expected = filledPrompt('first write');
    const line = lineValues.composeLine({ harness: 'agy', model: 'claude-opus-5-5', effort: 'high' }, 'interactive', expected);
    assert.deepStrictEqual(terminal.options, {
      name: 'Gurita: write the task assignment guideline',
      shellPath: 'python3',
      shellArgs: ['/extension/runner.py', 'chain', '--close-when-finished', '--', line],
      cwd: root,
      isTransient: true,
    }, "the terminal's own process is the bundled runner, at the project root, running the one line composed from the run's three values and the filled prompt");
    assert.ok(line.startsWith('agy -i "You are the interactive session Gurita for VS Code started'), 'the line is the interactive form on the run\'s harness, its prompt the filled guideline prompt');
    assert.ok(line.endsWith(' --dangerously-skip-permissions --model claude-opus-5-5 --effort high # interactive'), "with the run's model and effort");
    assert.strictEqual(lineValues.readForm(line), 'interactive');
    assert.deepStrictEqual(
      cliWords(guidelineRunLine(terminal)),
      ['agy', '-i', expected, '--dangerously-skip-permissions', '--model', 'claude-opus-5-5', '--effort', 'high'],
      'run by the shell, the line hands Antigravity the filled prompt whole as one word, then its bypass flag, model, and effort',
    );
    assert.ok(expected.includes('This run follows the part named "First write" below'), 'the run makes the first write');
    assert.ok(!handsPicks(linePrompt(line)), 'the prompt hands the run no saved pick');
    assert.strictEqual(terminal.shows, 1, 'the terminal is shown');
    assert.deepStrictEqual(guidelineNotes(window, from), [{ write: 'first write' }], 'the window is posted the run going');
    assert.deepStrictEqual(guidelineRun.guidelineRunGoing(), { write: 'first write' }, "the run's note is kept");
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "the extension writes nothing into the project's tree");
  } finally {
    if (kept === undefined) {
      fs.rmSync(STORE, { force: true });
    } else {
      fs.writeFileSync(STORE, kept);
    }
  }
});

test('a second guideline start is refused while one is going, its terminal revealed, the install and update runs keeping a note of their own, and the close of its terminal clears the note', async () => {
  await checkSettled();
  const window = openWindow();
  const going = terminals[terminals.length - 1];
  assert.strictEqual(going.options.name, 'Gurita: write the task assignment guideline', 'the guideline run of the test before is going');
  let from = window.posted.length;
  sendSettings({ type: 'ready' });
  await until(() => guidelineNotes(window, from).length > 0, 'the ready message is answered');
  assert.deepStrictEqual(guidelineNotes(window, from), [{ write: 'first write' }], 'a ready message is posted the run going');

  const created = terminals.length;
  const told = notifications.length;
  const shows = going.shows;
  sendSettings({ type: 'writeGuideline' });
  sendSettings({ type: 'writeGuideline' });
  await until(() => notifications.length === told + 2, 'each refusal is told');
  assert.strictEqual(terminals.length, created, 'no second terminal is created');
  assert.deepStrictEqual(notifications.slice(told), [
    { kind: 'information', message: guidelineRun.GUIDELINE_RUN_GOING },
    { kind: 'information', message: guidelineRun.GUIDELINE_RUN_GOING },
  ]);
  assert.strictEqual(guidelineRun.GUIDELINE_RUN_GOING, 'A run writing or updating the task assignment guideline is already going.');
  assert.strictEqual(going.shows, shows + 2, "each refusal reveals the going run's terminal");

  assert.strictEqual(pluginRuns.pluginRunGoing(), undefined, 'the guideline run is no install or update run');
  sendSettings({ type: 'runPlugin', harness: 'codex', action: 'update' });
  await until(() => terminals.length === created + 1, 'an update starts beside it');
  const update = terminals[created];
  assert.deepStrictEqual(update.options.shellArgs, ['/extension/install_plugin.py', 'codex', 'update', '--project', root, '--wait']);
  const runs = checkRuns();
  closeTerminal(update, 0);
  await until(() => checkRuns() === runs + 1, 'the update ending runs the check afresh');
  await checkSettled();
  assert.deepStrictEqual(guidelineRun.guidelineRunGoing(), { write: 'first write' }, "the update's end leaves the guideline run going");

  const other: StubTerminal = { options: {}, shows: 0, show(): void {} };
  closeTerminal(other, 0);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(guidelineRun.guidelineRunGoing() !== undefined, "another terminal's close leaves the run going");

  const missionWindow = panels.find((each) => each.viewType === MISSION_VIEW_TYPE && each.dispose !== undefined);
  assert.ok(missionWindow !== undefined, "the mission's window an earlier test opened stands open");
  const missionFrom = missionWindow.posted.length;
  from = window.posted.length;
  closeTerminal(going, 0);
  await until(
    () => guidelineNotes(window, from).length > 0 && guidelineStates(window, from).length > 0 && postedOf(missionWindow, 'page', missionFrom).length > 0,
    'the end is posted',
  );
  assert.deepStrictEqual(guidelineNotes(window, from), [null], 'the window is posted that no guideline run is going');
  assert.deepStrictEqual(guidelineStates(window, from), [{ state: 'read', stands: false }], 'and whether the guideline stands, read afresh');
  assert.strictEqual(guidelineRun.guidelineRunGoing(), undefined, "the run's note is cleared");
  assert.deepStrictEqual(
    (postedOf(missionWindow, 'page', missionFrom)[0].mission as { autoAssign?: unknown }).autoAssign,
    { guideline: false },
    "the mission's window is posted its page afresh, its Auto-assign button following whether the guideline stands",
  );
});

test("once the guideline stands an Update click starts the update, handed no saved pick and reading neither the pick store nor the guideline's commit date, before and after a commit touches the file", async () => {
  const window = openWindow();
  const kept = fs.existsSync(STORE) ? fs.readFileSync(STORE, 'utf8') : undefined;
  const guideline = path.join(root, guidelinePrompt.GUIDELINE_FILE);
  try {
    const stored = kept === undefined ? {} : JSON.parse(kept);
    delete stored.runAssignments;
    delete stored.defaultAssignment;
    fs.writeFileSync(STORE, JSON.stringify(stored));
    fs.writeFileSync(guideline, '# Task assignment guideline\n');
    let from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => postedOf(window, 'variants', from).length > 0, 'the ready message is answered');
    assert.deepStrictEqual(guidelineStates(window, from), [{ state: 'read', stands: true }], 'a ready message is told the guideline stands');

    const storage = context.workspaceState as unknown as import('../assignmentStores').WorkspaceStorage;
    assert.ok(Object.keys(assignmentStores.storedSavedPicks(storage)).length > 0, 'saved picks stand in the storage');
    const expected = lineValues.composeLine({ harness: 'claude', model: 'opus', effort: 'high' }, 'interactive', filledPrompt('update'));
    for (const committed of [false, true]) {
      if (committed) {
        execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'add', '--', guidelinePrompt.GUIDELINE_FILE], { cwd: root, stdio: 'ignore' });
        git(root, 'commit', '-q', '-m', 'Write the task assignment guideline', '--', guidelinePrompt.GUIDELINE_FILE);
        await assignmentStores.savePick(storage, ALPHA, savedPick('Picked after', '2999-01-01T00:00:00.000Z'));
      }
      const created = terminals.length;
      from = window.posted.length;
      const reads = await recordingReads(async () => {
        sendSettings({ type: 'writeGuideline' });
        await until(() => terminals.length === created + 1 && guidelineNotes(window, from).length > 0, 'the update starts');
      });
      const when = committed ? 'after a commit touches the file' : 'while no commit has touched the file';
      assert.ok(!reads.keys.includes(assignmentStores.SAVED_PICKS_KEY), `${when} the start reads no saved pick`);
      assert.deepStrictEqual(reads.gits, [], `${when} the start runs no git, reading no committer date`);
      const terminal = terminals[created];
      assert.strictEqual(terminal.options.name, 'Gurita: update the task assignment guideline');
      assert.strictEqual(terminal.options.cwd, root);
      const line = guidelineRunLine(terminal);
      assert.strictEqual(line, expected, `${when} an unset run with no default set runs under the shipped Claude Code, opus, high, its prompt the same`);
      assert.ok(linePrompt(line).includes('This run follows the part named "Update" below'), 'the run updates the guideline');
      assert.ok(!handsPicks(linePrompt(line)), 'the prompt hands the run no saved pick');
      assert.deepStrictEqual(guidelineNotes(window, from), [{ write: 'update' }]);
      closeTerminal(terminal, 0);
      await until(() => guidelineRun.guidelineRunGoing() === undefined, 'the run ends');
    }
  } finally {
    workspaceStore.clear();
    // The guideline leaves the project as it came, committed or not.
    const tracked = execFileSync('git', ['ls-files', '--', guidelinePrompt.GUIDELINE_FILE], { cwd: root, encoding: 'utf8' }) !== '';
    if (tracked) {
      git(root, 'rm', '-q', '-f', '--', guidelinePrompt.GUIDELINE_FILE);
      git(root, 'commit', '-q', '-m', 'Remove the task assignment guideline');
    }
    fs.rmSync(guideline, { force: true });
    if (kept === undefined) {
      fs.rmSync(STORE, { force: true });
    } else {
      fs.writeFileSync(STORE, kept);
    }
  }
});

/** The principle store parts posted to `panel` beyond the first `from`, in order. */
function principlesStates(panel: StubPanel, from = 0): unknown[] {
  return postedOf(panel, 'principles', from).map((message) => message.principles);
}

/** The training run notes posted to `panel` beyond the first `from`, in order. */
function trainingNotes(panel: StubPanel, from = 0): unknown[] {
  return postedOf(panel, 'trainingRun', from).map((message) => message.going);
}

/** The finished missions new since the last training in the project `cwd`, as the missions tool's `untrained` query prints them. */
function untrainedLines(cwd: string): string[] {
  return execFileSync('python3', [packaged.get('bundled/missions.py') as string, 'untrained'], { cwd, encoding: 'utf8' })
    .split('\n')
    .filter((line) => line !== '');
}

/** Finishes a mission at `mission` in the project `cwd`: defines it in one commit and removes it under its `Mission-finish:` subject in the next. */
function finishMission(cwd: string, mission: string, title: string): void {
  fs.mkdirSync(path.join(cwd, mission), { recursive: true });
  fs.writeFileSync(path.join(cwd, mission, 'requirements.md'), `# ${title}\n\n## Goal\n\nA goal.\n`);
  git(cwd, 'add', '--', mission);
  git(cwd, 'commit', '-q', '-m', `Mission-definition: ${mission}`);
  git(cwd, 'rm', '-q', '-r', '--', mission);
  git(cwd, 'commit', '-q', '-m', `Mission-finish: ${mission}`, '-m', `${title}\n\n- Done.`);
}

test("the Answer decision principles part is posted the store's state and the count the missions tool's untrained query prints, re-read on every ready message and refresh and on no other moment, a mission finished meanwhile showing only after one", async () => {
  await checkSettled();
  const window = openWindow();
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const store = path.join(root, 'answer_decision_principles.md');
  try {
    let from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => principlesStates(window, from).length > 0 && trainingNotes(window, from).length > 0, 'the ready message is answered');
    assert.deepStrictEqual(untrainedLines(root), [], 'no finished mission stands in the record');
    assert.deepStrictEqual(principlesStates(window, from), [{ state: 'read', stands: false, count: 0 }], 'a ready message is told no store stands and no mission is new');
    assert.deepStrictEqual(trainingNotes(window, from), [false], 'and that no training run is going');
    // Every read an earlier ready message started is let finish, so none is taken for a later moment's.
    await new Promise((resolve) => setTimeout(resolve, 500));

    finishMission(root, 'lib/mission_gamma/', 'Gamma mission');
    from = window.posted.length;
    sendSettings({ type: 'pickRunAssignment', run: 'training', kind: 'effort', value: 'xhigh' });
    await until(() => postedOf(window, 'runAssignments', from).length > 0, 'the pick is answered');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepStrictEqual(principlesStates(window, from), [], 'a mission finished meanwhile is not read on any other moment');

    from = window.posted.length;
    commands.get(missionTree.REFRESH_COMMAND)?.();
    await until(() => principlesStates(window, from).length > 0, 'the refresh posts the part');
    assert.strictEqual(untrainedLines(root).length, 1);
    assert.deepStrictEqual(principlesStates(window, from), [{ state: 'read', stands: false, count: 1 }], 'the refresh re-reads the count, the store absent');

    fs.writeFileSync(store, '# Answer decision principles\n');
    finishMission(root, 'lib/mission_delta/', 'Delta mission');
    from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => principlesStates(window, from).length > 0, 'the ready message is answered');
    assert.deepStrictEqual(principlesStates(window, from), [{ state: 'read', stands: true, count: 2 }], 'a ready message re-reads the count, the store standing');

    git(root, 'commit', '-q', '--allow-empty', '-m', 'Principle-training: answer_decision_principles.md');
    from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => principlesStates(window, from).length > 0, 'the ready message is answered');
    assert.deepStrictEqual(untrainedLines(root), [], 'the training commit leaves no mission new');
    assert.deepStrictEqual(principlesStates(window, from), [{ state: 'read', stands: true, count: 0 }], 'the count falls to zero after a training');
  } finally {
    git(root, 'reset', '-q', '--hard', head);
    fs.rmSync(store, { force: true });
  }
});

test('a Train the principles click starts the training run in a terminal of its own at the project root, posting its note, a second click refused while it goes, and the close of its terminal posting the note and the count re-read', async () => {
  const window = openWindow();
  const kept = fs.existsSync(STORE) ? fs.readFileSync(STORE, 'utf8') : undefined;
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  try {
    const stored = kept === undefined ? {} : JSON.parse(kept);
    stored.harnesses = { ...(stored.harnesses ?? {}), codex: { ...(stored.harnesses?.codex ?? {}), enabled: true } };
    stored.runAssignments = { training: { harness: 'codex', model: 'gpt-5.5', effort: 'high' } };
    fs.writeFileSync(STORE, JSON.stringify(stored));
    finishMission(root, 'lib/mission_gamma/', 'Gamma mission');

    let from = window.posted.length;
    const created = terminals.length;
    sendSettings({ type: 'trainPrinciples' });
    await until(() => terminals.length === created + 1 && trainingNotes(window, from).length > 0, 'the training run starts');
    const terminal = terminals[created];
    const line = lineValues.composeLine({ harness: 'codex', model: 'gpt-5.5', effort: 'high' }, 'interactive', '$gurita:train-principle-store');
    assert.deepStrictEqual(terminal.options, {
      name: 'Gurita: train the principle store',
      shellPath: 'python3',
      shellArgs: ['/extension/runner.py', 'chain', '--close-when-finished', '--', line],
      cwd: root,
      isTransient: true,
    }, "the terminal's own process is the bundled runner at the project root, running the line composed from the training run's three values");
    assert.strictEqual(terminal.shows, 1, 'the terminal is shown');
    assert.deepStrictEqual(trainingNotes(window, from), [true], 'the window is posted the run going');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepStrictEqual(principlesStates(window, from), [], 'the start re-reads no count');

    from = window.posted.length;
    sendSettings({ type: 'ready' });
    await until(() => trainingNotes(window, from).length > 0 && principlesStates(window, from).length > 0, 'the ready message is answered');
    assert.deepStrictEqual(trainingNotes(window, from), [true], 'a ready message is posted the run going');

    const told = notifications.length;
    const shows = terminal.shows;
    sendSettings({ type: 'trainPrinciples' });
    await until(() => notifications.length === told + 1, 'the refusal is told');
    assert.strictEqual(terminals.length, created + 1, 'no second terminal is created');
    assert.deepStrictEqual(notifications.slice(told), [{ kind: 'information', message: 'A run training the principle store is already going.' }]);
    assert.strictEqual(terminal.shows, shows + 1, "the refusal reveals the going run's terminal");

    git(root, 'commit', '-q', '--allow-empty', '-m', 'Principle-training: answer_decision_principles.md');
    fs.writeFileSync(path.join(root, 'answer_decision_principles.md'), '# Answer decision principles\n');
    from = window.posted.length;
    closeTerminal(terminal, 0);
    await until(() => trainingNotes(window, from).length > 0 && principlesStates(window, from).length > 0, 'the end is posted');
    assert.deepStrictEqual(trainingNotes(window, from), [false], 'the window is posted that no training run is going');
    assert.deepStrictEqual(principlesStates(window, from), [{ state: 'read', stands: true, count: 0 }], 'and the part re-read: the store stands and no mission is new');
  } finally {
    git(root, 'reset', '-q', '--hard', head);
    fs.rmSync(path.join(root, 'answer_decision_principles.md'), { force: true });
    if (kept === undefined) {
      fs.rmSync(STORE, { force: true });
    } else {
      fs.writeFileSync(STORE, kept);
    }
  }
});

// The Discord section's tests: Discord's HTTP API stands as a scripted stand-in for the global
// `fetch` the bridge's request layer sends through, each route answered with the reply a test
// scripts and every request recorded, so no network connection is opened.

/** One request the extension sent to Discord: its method, its route under the API, and its headers. */
interface DiscordRequestSent {
  method: string;
  route: string;
  headers: Record<string, string>;
}
/** Every request the extension sent to Discord, in order. */
const discordRequests: DiscordRequestSent[] = [];
/** The reply Discord gives each route, by `METHOD /route`, a status and a JSON body; an unscripted route is never reached. */
const discordReplies = new Map<string, { status: number; body: unknown }>();
/** Answers a request ahead of the replies by route, where a test sets it: a stateful stand-in for Discord, or undefined to fall through. */
let discordHandler: ((method: string, route: string, body: any) => { status: number; body: unknown } | undefined) | undefined;
const DISCORD_API = 'https://discord.com/api/v10';
(globalThis as { fetch: unknown }).fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
  assert.ok(url.startsWith(DISCORD_API), `only Discord's API is reached, not ${url}`);
  const route = url.slice(DISCORD_API.length);
  discordRequests.push({ method: init.method, route, headers: init.headers });
  const reply =
    discordHandler?.(init.method, route, init.body === undefined ? undefined : JSON.parse(init.body)) ?? discordReplies.get(`${init.method} ${route}`);
  if (reply === undefined) {
    return Promise.reject(new Error('no reply scripted'));
  }
  return Promise.resolve({
    status: reply.status,
    headers: { get: () => null },
    text: () => Promise.resolve(JSON.stringify(reply.body)),
  });
};

const BOT_TOKEN = 'MTA1.secret-bot-token.xyz';
const OTHER_TOKEN = 'MTA2.another-token.abc';
const APPLICATION = { id: '1100000000000000001', name: 'Gurita bridge', bot_public: false };
/** The authorization link composed from APPLICATION's id, with exactly the bridge's permissions. */
const LINK = `https://discord.com/oauth2/authorize?client_id=${APPLICATION.id}&scope=bot&permissions=274877926416`;

/** The Settings window, opened through its command when none is open. */
function discordWindow(): StubPanel {
  if (!settingsPanels().some((each) => each.dispose !== undefined)) {
    const open = commands.get(settingsWindow.SETTINGS_COMMAND);
    assert.ok(open !== undefined);
    open();
  }
  return openWindow();
}

/** The Discord section posted to `window` beyond the first `from` messages, once one is. */
async function postedDiscord(window: StubPanel, from: number): Promise<Record<string, unknown>> {
  await until(() => postedOf(window, 'discord', from).length > 0, 'the Discord section is posted');
  return postedOf(window, 'discord', from)[0].discord as Record<string, unknown>;
}

/** Sends `message` from the window's page and answers with the Discord section it posts next. */
async function discordAfter(window: StubPanel, message: unknown): Promise<Record<string, unknown>> {
  const from = window.posted.length;
  sendSettings(message);
  return postedDiscord(window, from);
}

/** The Discord check posted to `window` beyond the first `from` messages once it is no longer running, its last posted. */
async function discordCheckSettled(window: StubPanel, from: number): Promise<Record<string, any>> {
  await until(() => {
    const posted = postedOf(window, 'discordCheck', from);
    return posted.length > 0 && (posted[posted.length - 1].check as { state: string }).state !== 'running';
  }, 'the Discord check ends');
  const posted = postedOf(window, 'discordCheck', from);
  return posted[posted.length - 1].check as Record<string, any>;
}

/** Clears every Discord value, the script, and the record, as a test begins and ends. */
function clearDiscord(): void {
  workspaceStore.delete('gurita.discordBridge');
  secretStore.clear();
  discordReplies.clear();
  discordRequests.length = 0;
  discordHandler = undefined;
  inputAnswers.length = 0;
  pickAnswers.length = 0;
  openedLinks.length = 0;
  errorAnswers.length = 0;
  modals.length = 0;
  modalAnswers.length = 0;
}

test("the Discord section is posted with each ready message, with no token, no server, the project folder's name as the category's, and no one who may act, Discord reached by nothing", async () => {
  clearDiscord();
  const window = discordWindow();
  const from = window.posted.length;
  sendSettings({ type: 'ready' });
  assert.deepStrictEqual(await postedDiscord(window, from), {
    credential: { state: 'none' },
    category: { name: path.basename(root), set: false },
    actingUsers: [],
    setup: { remembered: false },
  });
  assert.deepStrictEqual(discordRequests, [], 'with no token held nothing is read from Discord');
});

test("the bot's token is asked for in an input box drawn as a password, kept in secret storage alone, and the section shows the application it belongs to and never the token", async () => {
  clearDiscord();
  try {
    const window = discordWindow();
    discordReplies.set('GET /applications/@me', { status: 200, body: APPLICATION });
    const boxes = inputBoxes.length;
    inputAnswers.push(`  ${BOT_TOKEN} `);
    const checked = window.posted.length;
    const shown = await discordAfter(window, { type: 'setDiscordToken' });
    await discordCheckSettled(window, checked);
    assert.strictEqual(inputBoxes.length, boxes + 1, 'one input box is opened');
    const box = inputBoxes[boxes];
    assert.strictEqual(box.password, true, 'drawn as a password');
    assert.strictEqual(box.value, undefined, 'opening on nothing');
    assert.ok(box.validateInput !== undefined);
    assert.ok(box.validateInput('   ') !== undefined, 'an empty token is refused');
    assert.ok(box.validateInput('two words') !== undefined, 'a token holding a space is refused');
    assert.strictEqual(box.validateInput(BOT_TOKEN), undefined);

    assert.deepStrictEqual(shown.credential, { state: 'held', application: { id: APPLICATION.id, name: APPLICATION.name }, link: LINK });
    assert.deepStrictEqual([...secretStore.values()], [BOT_TOKEN], 'the token is kept in secret storage, trimmed');
    assert.ok(!JSON.stringify(workspaceStore.get('gurita.discordBridge')).includes(BOT_TOKEN), 'and never in workspace storage');
    assert.ok(!window.posted.some((message) => JSON.stringify(message).includes(BOT_TOKEN)), 'no message posted to the page carries the token');
    assert.deepStrictEqual(
      discordRequests.map((each) => [each.method, each.route, each.headers.Authorization]),
      [
        ['GET', '/applications/@me', `Bot ${BOT_TOKEN}`],
        ['GET', '/applications/@me', `Bot ${BOT_TOKEN}`],
      ],
      'the application is read from Discord with the token, by the section and by the check run afresh on the new token',
    );

    discordRequests.length = 0;
    const from = window.posted.length;
    sendSettings({ type: 'ready' });
    assert.deepStrictEqual((await postedDiscord(window, from)).credential, shown.credential, 'every ready message reads the application afresh');
    assert.strictEqual(discordRequests.length, 1);

    inputAnswers.push(undefined);
    const before = window.posted.length;
    sendSettings({ type: 'setDiscordToken' });
    await until(() => inputBoxes.length === boxes + 2, 'Replace asks again');
    assert.strictEqual(inputBoxes[boxes + 1].password, true, 'Replace asks in a password box too');
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(postedOf(window, 'discord', before), [], 'a dismissed box writes and posts nothing');
    assert.deepStrictEqual([...secretStore.values()], [BOT_TOKEN]);

    inputAnswers.push(OTHER_TOKEN);
    const slots = [...secretStore.keys()];
    await discordAfter(window, { type: 'setDiscordToken' });
    assert.deepStrictEqual([...secretStore.keys()], slots, 'a replaced token is kept under the same key');
    assert.deepStrictEqual([...secretStore.values()], [OTHER_TOKEN]);

    assert.deepStrictEqual((await discordAfter(window, { type: 'removeDiscordToken' })).credential, { state: 'none' }, 'Remove leaves no token held');
    assert.deepStrictEqual([...secretStore.values()], [], 'and deletes it from secret storage');
  } finally {
    clearDiscord();
  }
});

test("a token whose application Discord refuses to read is shown held, with the refusal, and Add the bot to a server opens nothing", async () => {
  clearDiscord();
  try {
    const window = discordWindow();
    discordReplies.set('GET /applications/@me', { status: 401, body: { message: '401: Unauthorized', code: 0 } });
    inputAnswers.push(BOT_TOKEN);
    const shown = await discordAfter(window, { type: 'setDiscordToken' });
    assert.deepStrictEqual(shown.credential, {
      state: 'held',
      cause: 'Discord refused to read the application the token belongs to: 401 401: Unauthorized (0).',
    });
    const told = notifications.length;
    sendSettings({ type: 'addDiscordBot' });
    await until(() => notifications.length > told, 'the refusal is told');
    assert.deepStrictEqual(notifications.slice(told), [
      { kind: 'error', message: 'The bot cannot be added to a server: Discord refused to read the application the token belongs to: 401 401: Unauthorized (0).' },
    ]);
    assert.deepStrictEqual(openedLinks, [], 'nothing is opened');
  } finally {
    clearDiscord();
  }
});

test('Add the bot to a server opens in the browser the authorization link composed from the application read afresh, with exactly the bridge permissions', async () => {
  clearDiscord();
  try {
    const window = discordWindow();
    const told = notifications.length;
    sendSettings({ type: 'addDiscordBot' });
    await until(() => notifications.length > told, 'no token is told');
    assert.deepStrictEqual(notifications.slice(told), [
      { kind: 'error', message: "The bot cannot be added to a server: no bot's token is held for this project." },
    ]);
    discordReplies.set('GET /applications/@me', { status: 200, body: APPLICATION });
    inputAnswers.push(BOT_TOKEN);
    await discordAfter(window, { type: 'setDiscordToken' });
    discordRequests.length = 0;
    sendSettings({ type: 'addDiscordBot' });
    await until(() => openedLinks.length === 1, 'the link is opened');
    assert.deepStrictEqual(openedLinks, [LINK]);
    assert.deepStrictEqual(discordRequests.map((each) => each.route), ['/applications/@me'], 'the application is read afresh at the click');
    const permissions = BigInt(new URL(LINK).searchParams.get('permissions') ?? '0');
    assert.strictEqual(permissions & (1n << 28n), 0n, 'Manage Roles is not asked for');
    assert.strictEqual(permissions & (1n << 34n), 0n, 'Manage Threads is not asked for');
  } finally {
    clearDiscord();
  }
});

test('the target server is picked among the servers the bot was added to, read from Discord at the click, or typed as an id', async () => {
  clearDiscord();
  try {
    const window = discordWindow();
    pickAnswers.push('Type a server id…');
    inputAnswers.push('not an id');
    let picks = quickPicks.length;
    sendSettings({ type: 'pickDiscordServer' });
    await until(() => quickPicks.length === picks + 1, 'the pick opens');
    assert.deepStrictEqual(quickPicks[picks].items.map((each) => each.label), ['Type a server id…'], 'with no token held only the typed id is offered');
    await until(() => inputBoxes.length > 0 && inputBoxes[inputBoxes.length - 1].title === 'The Discord server this project is connected to', 'the id is asked for');
    const box = inputBoxes[inputBoxes.length - 1];
    assert.ok(box.validateInput?.('12ab') !== undefined, 'what is not an id is refused');
    assert.strictEqual(box.validateInput?.('1200000000000000002'), undefined);
    assert.strictEqual(workspaceStore.get('gurita.discordBridge'), undefined, 'a refused id writes nothing');

    pickAnswers.push('Type a server id…');
    inputAnswers.push('1200000000000000002');
    assert.strictEqual((await discordAfter(window, { type: 'pickDiscordServer' })).serverId, '1200000000000000002', 'a typed id is set');

    discordReplies.set('GET /applications/@me', { status: 200, body: APPLICATION });
    discordReplies.set('GET /users/@me/guilds', {
      status: 200,
      body: [
        { id: '1300000000000000003', name: 'Home lab', icon: null },
        { id: '1300000000000000004', name: 'Work', icon: null },
      ],
    });
    inputAnswers.push(BOT_TOKEN);
    await discordAfter(window, { type: 'setDiscordToken' });
    picks = quickPicks.length;
    pickAnswers.push('Work');
    const shown = await discordAfter(window, { type: 'pickDiscordServer' });
    assert.deepStrictEqual(
      quickPicks[picks].items.map((each) => [each.label, each.description]),
      [['Home lab', '1300000000000000003'], ['Work', '1300000000000000004'], ['Type a server id…', undefined]],
      'each server the bot was added to by its name and id, then the typed id',
    );
    assert.strictEqual(shown.serverId, '1300000000000000004', 'the server picked is set');
    assert.ok(discordRequests.some((each) => each.route === '/users/@me/guilds' && each.headers.Authorization === `Bot ${BOT_TOKEN}`));

    discordReplies.set('GET /users/@me/guilds', { status: 403, body: { message: 'Missing Access', code: 50001 } });
    const told = notifications.length;
    picks = quickPicks.length;
    sendSettings({ type: 'pickDiscordServer' });
    await until(() => quickPicks.length === picks + 1, 'the pick opens');
    assert.deepStrictEqual(quickPicks[picks].items.map((each) => each.label), ['Type a server id…'], 'a refused list still offers the typed id');
    assert.deepStrictEqual(notifications.slice(told), [
      { kind: 'error', message: 'The servers the bot was added to could not be listed: Discord refused to list the servers the bot was added to: 403 Missing Access (50001).' },
    ]);
  } finally {
    clearDiscord();
  }
});

test("the category's name is typed in an input box opening on the name standing, refused blank or past 100 characters, and Use the folder's name gives it back to the folder", async () => {
  clearDiscord();
  try {
    const window = discordWindow();
    inputAnswers.push('Gurita missions');
    const boxes = inputBoxes.length;
    const shown = await discordAfter(window, { type: 'setDiscordCategory' });
    const box = inputBoxes[boxes];
    assert.strictEqual(box.value, path.basename(root), "the box opens on the project folder's name");
    assert.strictEqual(box.password, undefined);
    assert.ok(box.validateInput?.('  ') !== undefined, 'a blank name is refused');
    assert.ok(box.validateInput?.('x'.repeat(101)) !== undefined, 'a name past 100 characters is refused');
    assert.strictEqual(box.validateInput?.('x'.repeat(100)), undefined);
    assert.deepStrictEqual(shown.category, { name: 'Gurita missions', set: true });

    inputAnswers.push(undefined);
    sendSettings({ type: 'setDiscordCategory' });
    await until(() => inputBoxes.length === boxes + 2, 'the box opens again');
    assert.strictEqual(inputBoxes[boxes + 1].value, 'Gurita missions', 'on the name set');

    assert.deepStrictEqual((await discordAfter(window, { type: 'resetDiscordCategory' })).category, { name: path.basename(root), set: false });
  } finally {
    clearDiscord();
  }
});

test('each Discord user id that may act is typed in an input box refusing what is not an id or is already listed, and removed by its own control', async () => {
  clearDiscord();
  try {
    const window = discordWindow();
    inputAnswers.push('1400000000000000005');
    assert.deepStrictEqual((await discordAfter(window, { type: 'addDiscordUser' })).actingUsers, ['1400000000000000005']);
    inputAnswers.push('1400000000000000006');
    const boxes = inputBoxes.length;
    assert.deepStrictEqual((await discordAfter(window, { type: 'addDiscordUser' })).actingUsers, ['1400000000000000005', '1400000000000000006']);
    const box = inputBoxes[boxes];
    assert.ok(box.validateInput?.('someone') !== undefined, 'what is not an id is refused');
    assert.ok(box.validateInput?.('1400000000000000005') !== undefined, 'an id already listed is refused');
    assert.strictEqual(box.validateInput?.('1400000000000000007'), undefined);

    assert.deepStrictEqual((await discordAfter(window, { type: 'removeDiscordUser', user: '1400000000000000005' })).actingUsers, ['1400000000000000006']);
    const from = window.posted.length;
    sendSettings({ type: 'removeDiscordUser', user: '1400000000000000009' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(postedOf(window, 'discord', from), [], 'an id not listed removes and posts nothing');
  } finally {
    clearDiscord();
  }
});

// Set up Discord's tests: Discord stands as a stateful stand-in answering the setup's requests from
// one server's channels, and the Gateway as a fake global `WebSocket` that says Hello and, once
// identified, READY, or closes refusing the token, so no network connection is opened.

/** Every Gateway socket the extension opened, with what it sent and the code it was closed with. */
const gatewaySockets: { url: string; sent: { op: number; d: any }[]; closedWith?: number }[] = [];
/** How the fake Gateway answers an identify: READY, or a close refusing the token. */
let gatewayAnswer: 'ready' | 'refuse' = 'ready';
(globalThis as { WebSocket: unknown }).WebSocket = class {
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  private readonly record: (typeof gatewaySockets)[number];
  constructor(url: string) {
    this.record = { url, sent: [] };
    gatewaySockets.push(this.record);
    setImmediate(() => this.onmessage?.({ data: JSON.stringify({ op: 10, d: { heartbeat_interval: 41_250 } }) }));
  }
  send(data: string): void {
    const payload = JSON.parse(data) as { op: number; d: any };
    this.record.sent.push(payload);
    if (payload.op === 2) {
      setImmediate(() =>
        gatewayAnswer === 'ready'
          ? this.onmessage?.({ data: JSON.stringify({ op: 0, t: 'READY', s: 1, d: { session_id: 'session', resume_gateway_url: 'wss://resume.example' } }) })
          : this.onclose?.({ code: 4004 }),
      );
    }
  }
  close(code?: number): void {
    this.record.closedWith = code;
  }
};

/** Keeps BOT_TOKEN as the project's bot's token, as Set token would. */
async function storeTokenForTest(): Promise<void> {
  const { storeToken } = require('../discordStore') as typeof import('../discordStore');
  await storeToken(context, BOT_TOKEN);
}

/** Has Discord answered by a server holding nothing yet, standing in for `fetch` until the next `clearDiscord`. */
function standInDiscord(): FakeServer {
  const server = new FakeServer();
  discordHandler = (method, route, body) => server.handle(method, route, body);
  return server;
}

/** The requests `server` was sent that change something, since the last take. */
function writesOf(server: FakeServer): Sent[] {
  return server.take().filter((each) => each.method !== 'GET');
}

/** Sends Set up Discord and answers with the section posted once the setup ended, having seen it posted while it ran. */
async function setUpClicked(window: StubPanel): Promise<Record<string, any>> {
  const from = window.posted.length;
  sendSettings({ type: 'setUpDiscord' });
  await until(() => postedOf(window, 'discord', from).some((each) => (each.discord as any).setup.run?.state !== 'going'), 'the setup ends');
  const posted = postedOf(window, 'discord', from).map((each) => each.discord as Record<string, any>);
  assert.deepStrictEqual(posted[0].setup.run, { state: 'going' }, 'the section is posted while the setup runs');
  return posted[posted.length - 1];
}

const STEP_NAMES = [
  'Read the application the token belongs to',
  'Check the bot is in the server, holding its permissions',
  'Take or create the category',
  'Take or create the four standing channels',
  'Remember the ids',
  'Open the Gateway connection',
];

test("Set up Discord creates the category and its four standing channels, remembers their ids, connects, keeps every live mission's post, and shows every check passing with the category; Disconnect keeps the ids and closes the connection, deleting nothing and sending nothing more, and a second setup edits the remembered post, making none twice", async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();
    const kept = () => workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    const made = (sent: Sent[]) => sent.filter(({ method }) => method === 'POST').map(({ route, body }) => [route, body.name, body.type]);

    const shown = await setUpClicked(window);
    assert.deepStrictEqual(shown.setup, {
      remembered: true,
      run: { state: 'passed', categoryName: 'Gurita missions', steps: STEP_NAMES.map((step) => ({ step, passed: true })) },
    });
    discord.assertNoOldLayout();
    const category = discord.named('Gurita missions');
    const [active, inbox, finished, ideas] = ['active-missions', 'needs-you', 'finished-missions', 'development-ideas'].map((name) => discord.named(name));
    assert.deepStrictEqual(
      made(writesOf(discord)),
      [
        [`/guilds/${SERVER_ID}/channels`, 'Gurita missions', 4],
        [`/guilds/${SERVER_ID}/channels`, 'active-missions', 15],
        [`/guilds/${SERVER_ID}/channels`, 'needs-you', 0],
        [`/guilds/${SERVER_ID}/channels`, 'finished-missions', 15],
        [`/guilds/${SERVER_ID}/channels`, 'development-ideas', 15],
        [`/channels/${active.id}/threads`, 'Alpha mission', undefined],
      ],
      'the category, its four channels, and the one live mission its post; nothing waits, so nothing is posted in needs-you',
    );
    assert.deepStrictEqual([active, inbox, finished, ideas].map((each) => each.parent_id), Array(4).fill(category.id));
    assert.deepStrictEqual(
      [kept().categoryId, kept().activeMissionsChannelId, kept().needsYouChannelId, kept().finishedMissionsChannelId, kept().developmentIdeasChannelId],
      [category.id, active.id, inbox.id, finished.id, ideas.id],
    );
    assert.deepStrictEqual(Object.values(kept().stateTags), active.available_tags.map((tag: { id: string }) => tag.id));
    const [post] = discord.postsIn('active-missions');
    assert.deepStrictEqual(post.tags, [kept().stateTags.idle], 'a mission nothing runs of and nothing waits on stands idle');
    assert.match(post.message.embeds[0].description, /A goal\./, 'its goal stands under its status');
    assert.strictEqual(kept().missionPosts[ALPHA].id, post.id, "the post's id is kept beside the mission's path");
    assert.deepStrictEqual(discord.inbox(), []);
    assert.strictEqual(gatewaySockets.length, 1, 'the Gateway connection is opened');
    assert.strictEqual(gatewaySockets[0].sent[0].d.token, BOT_TOKEN, 'under the bot token');
    assert.strictEqual(gatewaySockets[0].closedWith, undefined, 'and stands');

    const from = window.posted.length;
    sendSettings({ type: 'ready' });
    assert.deepStrictEqual((await postedDiscord(window, from)).setup, shown.setup, "the outcome is posted again with each reading of the section");

    discord.take();
    const again = await setUpClicked(window);
    assert.strictEqual(again.setup.run.state, 'passed');
    assert.deepStrictEqual(
      writesOf(discord).map(({ method, route }) => [method, route]),
      [['PATCH', `/channels/${post.id}/messages/${post.id}`]],
      "a repeated click creates nothing while everything stands, editing the post's first message afresh",
    );
    discord.posts.delete(post.id);
    await setUpClicked(window);
    const [restored] = discord.postsIn('active-missions');
    assert.ok(restored !== undefined && restored.id !== post.id, 'a post deleted in Discord is made again by a repeated setup');
    assert.strictEqual(kept().missionPosts[ALPHA].id, restored.id);
    assert.strictEqual(gatewaySockets.length, 1, 'and opens no second session');

    discord.take();
    const before = kept();
    const { connectedNow, keepMissionsNow } = require('../discordMissions') as typeof import('../discordMissions');
    assert.strictEqual(connectedNow(context as never), true);
    const disconnected = await discordAfter(window, { type: 'disconnectDiscord' });
    assert.deepStrictEqual(disconnected.setup, { remembered: true, disconnected: true });
    assert.deepStrictEqual(kept(), { ...before, disconnected: true }, 'every id and setting is kept beside the mark');
    assert.strictEqual(connectedNow(context as never), false, 'so a run is handed no option of a connected project');
    assert.strictEqual(gatewaySockets[0].closedWith, 1000, 'the connection is closed, the bot going offline');
    await keepMissionsNow(context as never);
    assert.deepStrictEqual(writesOf(discord), [], 'nothing in Discord is deleted, and a keeping sends nothing');

    const second = await setUpClicked(window);
    assert.strictEqual(second.setup.run.state, 'passed');
    discord.assertNoOldLayout();
    assert.deepStrictEqual(
      writesOf(discord).map(({ method, route }) => [method, route]),
      [['PATCH', `/channels/${restored.id}/messages/${restored.id}`]],
      "the second setup takes the category, its channels, and the mission's post up by their ids, editing the post's first message",
    );
    assert.deepStrictEqual(discord.postsIn('active-missions').map((each) => each.id), [restored.id], 'no post is made twice');
    assert.deepStrictEqual(kept(), before, 'the mark is cleared');
    assert.strictEqual(gatewaySockets.length, 2, 'and connects again');

    // As in another checkout: a setup holding no ids finds the channels by name and leaves the post it knows nothing of.
    const { categoryId: _, activeMissionsChannelId: __, needsYouChannelId: ___, finishedMissionsChannelId: ____, developmentIdeasChannelId: _____, stateTags: ______, ideaTags: _______, missionPosts: ________, ...settings } = kept();
    workspaceStore.set('gurita.discordBridge', settings);
    await setUpClicked(window);
    assert.deepStrictEqual(made(writesOf(discord)), [[`/channels/${active.id}/threads`, 'Alpha mission', undefined]]);
    const beside = discord.postsIn('active-missions').map((each) => each.id);
    assert.strictEqual(beside.length, 2);
    assert.ok(beside.includes(restored.id) && beside.includes(kept().missionPosts[ALPHA].id), 'what stood is left beside the new');
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test('a Disconnect while a keeping runs has it send nothing further and tell nothing, and the next setup makes what was left undone once', async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();
    const { keepMissionsNow } = require('../discordMissions') as typeof import('../discordMissions');
    const { disconnect } = require('../discordStore') as typeof import('../discordStore');
    await setUpClicked(window);
    const kept = () => workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    const [post] = discord.postsIn('active-missions');
    discord.posts.delete(post.id);
    discord.take();
    const errors = notifications.filter((each) => each.kind === 'error').length;
    // Disconnected as the edit of the post is under way: it is found gone, and its repair is never sent.
    discord.script = ({ method }) => {
      if (method === 'PATCH') {
        void disconnect(context.workspaceState as never);
      }
      return undefined;
    };
    await keepMissionsNow(context as never, true);
    assert.deepStrictEqual(writesOf(discord).map(({ method, route }) => [method, route]), [['PATCH', `/channels/${post.id}/messages/${post.id}`]]);
    assert.strictEqual(kept().disconnected, true);
    assert.strictEqual(kept().missionPosts[ALPHA].id, post.id, 'the post is still remembered');
    assert.strictEqual(notifications.filter((each) => each.kind === 'error').length, errors, 'and nothing is told');

    discord.script = () => undefined;
    await setUpClicked(window);
    const posts = discord.postsIn('active-missions');
    assert.strictEqual(posts.length, 1);
    assert.strictEqual(kept().missionPosts[ALPHA].id, posts[0].id);
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test("a live mission's post Discord refuses at Set up Discord is told in an error notification naming the fault, the mission, and the refusal, the setup passing and no id kept", async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();
    const posts = ({ method, route }: Sent) => method === 'POST' && route.endsWith('/threads');
    let refusal = { status: 403, body: { message: 'Missing Permissions', code: 50013 } };
    discord.script = (sent) => (posts(sent) ? refusal : undefined);
    const errors = notifications.filter((each) => each.kind === 'error').length;
    const told = () => notifications.filter((each) => each.kind === 'error').slice(errors).map((each) => each.message);

    const { FAULT_WORDS, FAULT_HELP } = require('../discordFaults') as typeof import('../discordFaults');
    const { missionRefusedMessage, keepMissionsNow } = require('../discordMissions') as typeof import('../discordMissions');
    const shown = await setUpClicked(window);
    assert.strictEqual(shown.setup.run.state, 'passed', "the setup's steps pass");
    const permission = `${FAULT_WORDS.permission} Discord refused to make the post of the mission ${ALPHA}: 403 Missing Permissions (50013). ${FAULT_HELP}`;
    assert.deepStrictEqual(told(), [permission]);
    assert.strictEqual(writesOf(discord).filter(posts).length, 1, 'the refused request is not sent again');
    assert.deepStrictEqual((workspaceStore.get('gurita.discordBridge') as Record<string, any>).missionPosts ?? {}, {}, 'no id is kept');

    // A refusal that is no fault names the mission, told once while every keeping meets it and again at a setup.
    refusal = { status: 400, body: { message: 'Invalid Form Body', code: 50035 } };
    const plain = missionRefusedMessage(ALPHA, `Discord refused to make the post of the mission ${ALPHA}: 400 Invalid Form Body (50035).`);
    await keepMissionsNow(context as never);
    await keepMissionsNow(context as never);
    assert.deepStrictEqual(told(), [permission, plain]);
    await keepMissionsNow(context as never, true);
    assert.deepStrictEqual(told(), [permission, plain, plain]);
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test('a setup that fails at a step shows the steps passed and the one that failed with its cause, nothing created or remembered after it', async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  try {
    const window = discordWindow();
    const none = await setUpClicked(window);
    assert.deepStrictEqual(none.setup, {
      remembered: false,
      run: { state: 'failed', steps: [{ step: STEP_NAMES[0], passed: false, cause: "No bot's token is held for this project." }] },
    });

    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID });
    const discord = standInDiscord();
    discord.botInServer = false;
    const outside = await setUpClicked(window);
    assert.strictEqual(outside.setup.run.state, 'failed');
    assert.deepStrictEqual(outside.setup.run.steps.map((each: { passed: boolean }) => each.passed), [true, false]);
    assert.match(outside.setup.run.steps[1].cause, new RegExp(`^The bot is not in the server ${SERVER_ID}: add it through Add the bot to a server\\.`));
    assert.deepStrictEqual(writesOf(discord), []);
    assert.strictEqual(gatewaySockets.length, 0, 'no connection is opened');

    standInDiscord();
    gatewayAnswer = 'refuse';
    const refused = await setUpClicked(window);
    assert.deepStrictEqual(refused.setup.run.steps.map((each: { step: string; passed: boolean }) => [each.step, each.passed]), STEP_NAMES.map((step, index) => [step, index < 5]));
    assert.match(refused.setup.run.steps[5].cause, /^Discord refused the Gateway connection/);
    assert.strictEqual(refused.setup.remembered, true, 'the ids are remembered before the connection is opened');
    assert.strictEqual(refused.setup.run.categoryName, undefined);
  } finally {
    gatewayAnswer = 'ready';
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

const REBUILD_NAMES = [
  'Read the application the token belongs to',
  'Check the bot is in the server, holding its permissions',
  'Read the category and the channels standing in it',
  'Remove every channel standing in the category',
  'Create the four standing channels',
  'Remember the ids',
  'Open the Gateway connection',
];

/** Opens the window on a project set up in a fresh server, its one live mission posted, and answers with both, what was sent and asked so far taken. */
async function setUpProject(): Promise<{ window: StubPanel; discord: FakeServer }> {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  const window = discordWindow();
  await storeTokenForTest();
  workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
  const discord = standInDiscord();
  const from = window.posted.length;
  assert.strictEqual((await setUpClicked(window)).setup.run.state, 'passed');
  await discordCheckSettled(window, from);
  discord.take();
  return { window, discord };
}

/** Sends Rebuild and answers with the setup part of each section posted until the click settled, its question answered by `answer`. */
async function rebuildClicked(window: StubPanel, answer?: () => string | undefined | Promise<string | undefined>): Promise<Record<string, any>[]> {
  if (answer !== undefined) {
    modalAnswers.push(answer);
  }
  const from = window.posted.length;
  const setups = () => postedOf(window, 'discord', from).map((each) => (each.discord as Record<string, any>).setup);
  sendSettings({ type: 'rebuildDiscord' });
  await until(() => setups().length > 1 && !['asking', 'going'].includes(setups()[setups().length - 1].run?.state), 'the rebuild settles');
  return setups();
}

test('Rebuild asks in a modal warning naming the category, its channels, and the posts going with them, and its confirming button alone runs the rebuild, its steps shown as the setup shows its own', async () => {
  try {
    const { window, discord } = await setUpProject();
    const { closeBridge } = require('../discordBridge') as typeof import('../discordBridge');
    const kept = () => workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    const before = kept();
    const [post] = discord.postsIn('active-missions');
    discord.make({ name: 'pkg-mission-old', type: 0, parent_id: before.categoryId });
    const elsewhere = discord.make({ name: 'general', type: 0 });
    workspaceStore.set('gurita.discordBridge', {
      ...before,
      finishedMissionPosts: ['71', '72'].map((id) => ({ id, forum: before.finishedMissionsChannelId, mission: `mission_${id}/`, for: `${id}0` })),
    });
    // The Gateway connection is down, which neither refuses a rebuild nor stops it.
    closeBridge();

    let asked: string[] = [];
    let meanwhile = 0;
    const checks = window.posted.length;
    const posted = await rebuildClicked(window, async () => {
      asked = writesOf(discord).map(({ method, route }) => `${method} ${route}`);
      // Nothing else is taken while the question stands.
      const from = window.posted.length;
      for (const type of ['rebuildDiscord', 'setUpDiscord', 'disconnectDiscord', 'checkDiscord']) {
        sendSettings({ type });
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
      meanwhile = window.posted.length - from;
      return 'Rebuild';
    });
    assert.deepStrictEqual(modals, [
      {
        message: 'Rebuild what stands in the Discord category Gurita missions?',
        options: {
          modal: true,
          detail: [
            'Every channel standing in the category is removed, whoever made it: active-missions, needs-you, finished-missions, development-ideas, pkg-mission-old.',
            '1 mission post, 0 idea posts, and 2 finished posts go with them, and everything people wrote there.',
            'Discord cannot undo the removal.',
            'The category itself stays, and the new layout is made in it from the live missions and the ideas alone: no mission finished before is posted again.',
          ].join('\n\n'),
        },
        items: ['Rebuild'],
      },
    ]);
    assert.deepStrictEqual(asked, [], 'nothing is changed before the answer');
    assert.strictEqual(meanwhile, 0, 'and no other click is taken');
    assert.deepStrictEqual(posted.map((each) => each.run), [
      { state: 'asking', rebuild: true },
      { state: 'going', rebuild: true },
      { state: 'passed', categoryName: 'Gurita missions', steps: REBUILD_NAMES.map((step) => ({ step, passed: true })), rebuild: true },
    ]);

    const writes = writesOf(discord);
    assert.strictEqual(writes.filter(({ method }) => method === 'DELETE').length, 5);
    assert.ok(!writes.some(({ method, route }) => method !== 'POST' && route === `/channels/${before.categoryId}`), 'the category is left as it stands');
    assert.deepStrictEqual(
      [...discord.channels.values()].filter((each) => each.parent_id === before.categoryId).map((each) => each.name),
      ['active-missions', 'needs-you', 'finished-missions', 'development-ideas'],
    );
    assert.ok(discord.channels.has(elsewhere.id));
    const posts = discord.postsIn('active-missions');
    assert.deepStrictEqual(posts.map((each) => each.name), ['Alpha mission'], 'the live mission is posted again');
    assert.notStrictEqual(posts[0].id, post.id);
    assert.strictEqual(kept().missionPosts[ALPHA].id, posts[0].id);
    assert.deepStrictEqual(discord.postsIn('finished-missions'), []);
    assert.deepStrictEqual(gatewaySockets.map((each) => each.closedWith), [1000, undefined], 'the connection is opened again');
    await until(() => postedOf(window, 'discordCheck', checks).length >= 2, 'the check follows');
    assert.ok(checkMarks(await discordCheckSettled(window, checks)).every(([, passed]) => passed), 'and passes whole');

    const second = await rebuildClicked(window, () => 'Rebuild');
    assert.strictEqual(second[second.length - 1].run.state, 'passed');
    assert.match(modals[1].options.detail ?? '', /1 mission post, 0 idea posts, and 0 finished posts go with them/, 'every click works out afresh what it would remove');
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test('a rebuild whose question is dismissed, or whose list cannot be worked out, removes nothing and leaves the row as it stood', async () => {
  try {
    const { window, discord } = await setUpProject();
    const before = workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    const errors = errorsFrom(0).length;

    const dismissed = await rebuildClicked(window);
    assert.strictEqual(modals.length, 1);
    assert.deepStrictEqual(dismissed.map((each) => [each.run.state, each.run.rebuild]), [['asking', true], ['passed', undefined]], 'the setup shown before is shown again');
    assert.deepStrictEqual(errorsFrom(errors), []);

    discord.script = ({ route }) => (route === `/guilds/${SERVER_ID}/channels` ? { status: 403, body: { message: 'Missing Access', code: 50001 } } : undefined);
    const unworkable = await rebuildClicked(window, () => 'Rebuild');
    assert.strictEqual(modals.length, 1, 'no question is asked');
    assert.deepStrictEqual(errorsFrom(errors), [
      "Nothing was removed from Discord: what a rebuild would remove could not be worked out. Discord refused to list the server's channels: 403 Missing Access (50001).",
    ]);
    assert.deepStrictEqual(unworkable.map((each) => each.run.state), ['asking', 'passed']);

    assert.deepStrictEqual(writesOf(discord), []);
    assert.deepStrictEqual(workspaceStore.get('gurita.discordBridge'), before);
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test('a confirmed rebuild that stops shows the step that failed with its cause, and a failed check of the setup removes nothing', async () => {
  try {
    const { window, discord } = await setUpProject();
    discord.script = ({ route }) => (route.endsWith('/roles') ? { status: 200, body: [{ id: SERVER_ID, permissions: '0' }] } : undefined);
    const stopped = await rebuildClicked(window, () => 'Rebuild');
    const { run } = stopped[stopped.length - 1];
    assert.deepStrictEqual([run.state, run.rebuild], ['failed', true]);
    assert.deepStrictEqual(run.steps.map((each: { step: string; passed: boolean }) => [each.step, each.passed]), [[REBUILD_NAMES[0], true], [REBUILD_NAMES[1], false]]);
    assert.match(run.steps[1].cause, /^The bot does not hold View Channels/);
    assert.deepStrictEqual(writesOf(discord), []);
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test('Rebuild asks nothing of a project not set up, without its token, or disconnected', async () => {
  try {
    const { window, discord } = await setUpProject();
    const { disconnect, removeToken } = require('../discordStore') as typeof import('../discordStore');
    const setUp = workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    const cases: [string, () => unknown][] = [
      ['before a setup', () => workspaceStore.set('gurita.discordBridge', { tokenSlot: setUp.tokenSlot, serverId: SERVER_ID })],
      ['with no server', () => workspaceStore.set('gurita.discordBridge', { ...setUp, serverId: undefined })],
      ['after a Disconnect', () => disconnect(context.workspaceState as never)],
      ['with no token', () => removeToken(context as never)],
    ];
    for (const [name, arrange] of cases) {
      workspaceStore.set('gurita.discordBridge', setUp);
      await arrange();
      const shown = await discordAfter(window, { type: 'rebuildDiscord' });
      assert.strictEqual((shown.setup as Record<string, any>).run.state, 'passed', name);
      assert.deepStrictEqual(modals, [], name);
      assert.deepStrictEqual(writesOf(discord), [], name);
    }
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test('a project holding an earlier layout is at rest: the section says so, a keeping and Set up Discord change nothing in Discord and open no connection, a Disconnect leads back to it, and its rebuild ends it', async () => {
  try {
    const { LAYOUT_NUMBER } = require('../discordStore') as typeof import('../discordStore');
    const { closeBridge } = require('../discordBridge') as typeof import('../discordBridge');
    const { connectedNow, keepMissionsNow } = require('../discordMissions') as typeof import('../discordMissions');
    for (const layout of [undefined, 2, LAYOUT_NUMBER + 1]) {
      const { window, discord } = await setUpProject();
      const kept = () => workspaceStore.get('gurita.discordBridge') as Record<string, any>;
      const { layout: made, ...held } = kept();
      if (layout === 2) {
        // The layout before the forum of the ideas.
        discord.channels.delete(held.developmentIdeasChannelId);
        delete held.developmentIdeasChannelId;
        delete held.ideaTags;
      }
      assert.strictEqual(made, LAYOUT_NUMBER, 'Set up Discord stores the number of the layout it made');
      // As a window opened on a project connected by another copy of the extension.
      sendSettings({ type: 'disconnectDiscord' });
      await until(() => kept().disconnected === true, 'the setup shown is cleared');
      closeBridge();
      workspaceStore.set('gurita.discordBridge', { ...held, missionPosts: {}, layout });
      const sockets = gatewaySockets.length;
      await new Promise((resolve) => setTimeout(resolve, 50));
      discord.take();

      const from = window.posted.length;
      sendSettings({ type: 'ready' });
      assert.deepStrictEqual((await postedDiscord(window, from)).setup, { remembered: true, layoutChanged: true });
      assert.strictEqual(connectedNow(context as never), false, 'its runs are handed no option of a connected project');
      await keepMissionsNow(context as never);
      await keepMissionsNow(context as never, true);
      const setUp = await setUpClicked(window);
      assert.deepStrictEqual([setUp.setup.layoutChanged, setUp.setup.run.state, setUp.setup.run.steps.at(-1).step], [true, 'failed', STEP_NAMES[2]]);

      // Disconnected besides, Rebuild is not taken until Set up Discord brought the project back to its rest.
      const apart = await discordAfter(window, { type: 'disconnectDiscord' });
      assert.deepStrictEqual(apart.setup, { remembered: true, disconnected: true, layoutChanged: true });
      const again = await setUpClicked(window);
      assert.deepStrictEqual([again.setup.layoutChanged, again.setup.disconnected], [true, undefined]);
      assert.deepStrictEqual(writesOf(discord), [], 'nothing is posted, edited, or removed');
      assert.strictEqual(gatewaySockets.length, sockets, 'no connection is opened');
      assert.strictEqual(kept().layout, layout);

      const posted = await rebuildClicked(window, () => 'Rebuild');
      assert.deepStrictEqual(posted.map((each) => [each.run.state, each.layoutChanged]), [['asking', true], ['going', true], ['passed', undefined]], 'the section says so until the rebuild ended');
      assert.strictEqual(kept().layout, LAYOUT_NUMBER);
      assert.strictEqual(connectedNow(context as never), true);
      assert.deepStrictEqual(discord.postsIn('active-missions').map((each) => each.name), ['Alpha mission']);
      assert.deepStrictEqual(
        [...discord.channels.values()].filter((each) => each.parent_id === kept().categoryId).map((each) => each.name),
        ['active-missions', 'needs-you', 'finished-missions', 'development-ideas'],
        'every standing channel stands anew',
      );
      assert.strictEqual(kept().developmentIdeasChannelId, discord.named('development-ideas').id);
      assert.strictEqual(gatewaySockets.length, sockets + 1);
      sendSettings({ type: 'disconnectDiscord' });
      await until(() => kept().disconnected === true, 'disconnected');
    }
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

/** Each row of a Discord check as `[fact or permission, passed]`. */
function checkMarks(check: Record<string, any>): [string, boolean][] {
  return (check.rows as { fact: string; permission?: string; passed: boolean }[]).map((row) => [row.permission ?? row.fact, row.passed]);
}

test('the Discord check runs on Check again and after Set up Discord and Disconnect, by GET requests alone: the category missing before the setup, every row passing after it, and the rows a removed bot fails', async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  const { BOT_PERMISSIONS } = require('../discordSettings') as typeof import('../discordSettings');
  const permissions = BOT_PERMISSIONS.map(([name]) => name);
  const facts = (...failing: string[]): [string, boolean][] =>
    ['credential', 'server', ...permissions, 'category', 'connection'].map((fact) => [fact, !failing.includes(fact)]);
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();

    let from = window.posted.length;
    sendSettings({ type: 'checkDiscord' });
    const before = await discordCheckSettled(window, from);
    assert.strictEqual((postedOf(window, 'discordCheck', from)[0].check as { state: string }).state, 'running', 'the check is posted while it runs');
    assert.deepStrictEqual(checkMarks(before), facts('category', 'connection'));
    assert.strictEqual(before.rows.find((row: { fact: string }) => row.fact === 'category').text, 'No category stands under Gurita missions: Set up Discord creates it with active-missions, needs-you, finished-missions, and development-ideas.');
    assert.deepStrictEqual(writesOf(discord), [], 'the check creates nothing');

    from = window.posted.length;
    await setUpClicked(window);
    const after = await discordCheckSettled(window, from);
    assert.deepStrictEqual(checkMarks(after), facts(), 'once set up every row passes');

    discord.take();
    discord.botInServer = false;
    from = window.posted.length;
    sendSettings({ type: 'checkDiscord' });
    const removed = await discordCheckSettled(window, from);
    assert.deepStrictEqual(checkMarks(removed), facts('server', ...permissions, 'category'));
    assert.strictEqual(removed.rows[1].text, `The bot is not in the server ${SERVER_ID}: add it through Add the bot to a server.`);
    assert.deepStrictEqual(writesOf(discord), [], 'and creates nothing');

    discord.botInServer = true;
    from = window.posted.length;
    sendSettings({ type: 'disconnectDiscord' });
    const disconnected = await discordCheckSettled(window, from);
    assert.deepStrictEqual(checkMarks(disconnected), facts('connection'), 'after a Disconnect the category is still found by its id, the connection closed');
    assert.deepStrictEqual(writesOf(discord), []);
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

// What a refused request shows gone between clicks, made again by the bridge, and the faults it
// cannot repair, each told in one error notification opening the Settings window's Discord section.

/** The error notifications shown beyond the first `from`. */
function errorsFrom(from: number): string[] {
  return notifications.filter((each) => each.kind === 'error').slice(from).map((each) => each.message);
}

test('a withdrawn permission, a bot removed from the server, and a deleted category each raise exactly one error notification naming the fault, whose action opens the Settings window at its Discord section', async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  const discordMissions = require('../discordMissions') as typeof import('../discordMissions');
  const { FAULT_WORDS, FAULT_HELP, OPEN_DISCORD_SETTINGS } = require('../discordFaults') as typeof import('../discordFaults');
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();
    await setUpClicked(window);
    const ids = () => workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    /** Forgets the post kept of the mission, so the next keeping makes it. */
    const forgetPost = () => workspaceStore.set('gurita.discordBridge', { ...ids(), missionPosts: {} });
    const missing = { status: 403, body: { message: 'Missing Permissions', code: 50013 } };

    // A withdrawn permission: every write into a channel refused 403 while the server reads.
    discord.script = ({ method, route }) => (method !== 'GET' && route.startsWith('/channels/') ? missing : undefined);
    let errors = notifications.filter((each) => each.kind === 'error').length;
    errorAnswers.push(OPEN_DISCORD_SETTINGS);
    const posted = window.posted.length;
    const reveals = window.reveals;
    forgetPost();
    await discordMissions.keepMissionsNow(context as never);
    await discordMissions.keepMissionsNow(context as never);
    const permission = errorsFrom(errors);
    assert.strictEqual(permission.length, 1, 'one notification however many requests it refused');
    assert.strictEqual(
      permission[0],
      `${FAULT_WORDS.permission} Discord refused to make the post of the mission ${ALPHA}: 403 Missing Permissions (50013). ${FAULT_HELP}`,
    );
    assert.deepStrictEqual(errorItems.at(-1), [OPEN_DISCORD_SETTINGS], 'it carries the action opening the Discord section');
    await until(() => postedOf(window, 'openSection', posted).length > 0, 'the window is opened at its Discord section');
    assert.deepStrictEqual(postedOf(window, 'openSection', posted), [{ type: 'openSection', section: 'discord' }]);
    assert.ok(window.reveals > reveals, 'the open window is revealed');

    errors = notifications.filter((each) => each.kind === 'error').length;
    await discordMissions.keepMissionsNow(context as never, true);
    assert.strictEqual(errorsFrom(errors).length, 1, 'a setup tells it once again, every refusal of its keeping under that one notification');
    assert.match(errorsFrom(errors)[0], new RegExp(`^${FAULT_WORDS.permission.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));

    // The bot removed from the server: Discord refuses it everything, the server itself included.
    const access = { status: 403, body: { message: 'Missing Access', code: 50001 } };
    discord.script = ({ route }) => (route.startsWith('/channels/') || route.startsWith('/guilds/') ? access : undefined);
    errors = notifications.filter((each) => each.kind === 'error').length;
    await discordMissions.keepMissionsNow(context as never, true);
    await discordMissions.keepMissionsNow(context as never);
    const removed = errorsFrom(errors);
    assert.strictEqual(removed.length, 1, 'one notification');
    assert.ok(removed[0].startsWith(`${FAULT_WORDS.removed} Discord refused to `), removed[0]);
    assert.ok(removed[0].endsWith(FAULT_HELP));

    // A deleted category: the missions' forum is found gone and is to be made again, but the
    // category it would stand in is gone too, and is never made by itself.
    discord.script = () => undefined;
    discord.channels.delete(ids().categoryId);
    discord.channels.delete(ids().activeMissionsChannelId);
    forgetPost();
    discord.take();
    errors = notifications.filter((each) => each.kind === 'error').length;
    await discordMissions.keepMissionsNow(context as never);
    await discordMissions.keepMissionsNow(context as never);
    const deleted = errorsFrom(errors);
    assert.deepStrictEqual(
      deleted,
      [`${FAULT_WORDS.category} Discord refused to read the category's permission overwrites: 404 Unknown Channel (10003). ${FAULT_HELP}`],
      'one notification, and the repair refused for it is told by it alone',
    );
    assert.deepStrictEqual(
      writesOf(discord).filter(({ method, route }) => method === 'POST' && route === `/guilds/${SERVER_ID}/channels`),
      [],
      'neither the category nor a channel in it is made',
    );
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});
