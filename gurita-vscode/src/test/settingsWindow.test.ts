import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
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
    showWarningMessage(message: string) {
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
/** The line of the own variant `quick` that `define-mission-goal` gains from the own recipe file. */
const QUICK_LINE = 'agy -p "/gurita:define-mission-goal --at <scope> <goal>" --model "gemini-4-argon" --effort low;';
fs.writeFileSync(path.join(home, '.gurita', 'recipes.md'), '### define-mission-goal\n\n#### quick\n```\n' + QUICK_LINE + '\n```\n');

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

test('the manifest contributes the Settings command with a gear icon, hidden from the Command Palette and run by an icon action in the view title bar beside Refresh', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const contributed = manifest.contributes.commands.find((each: { command: string }) => each.command === settingsWindow.SETTINGS_COMMAND);
  assert.ok(contributed !== undefined, 'the Settings command is contributed');
  assert.strictEqual(contributed.title, 'Settings');
  assert.strictEqual(contributed.icon, '$(gear)');
  assert.ok(
    manifest.contributes.menus.commandPalette.some((entry: { command: string; when: string }) => entry.command === settingsWindow.SETTINGS_COMMAND && entry.when === 'false'),
    'the Settings command is hidden from the Command Palette',
  );
  assert.deepStrictEqual(
    manifest.contributes.menus['view/title'],
    [
      { command: missionTree.REFRESH_COMMAND, when: `view == ${missionTree.MISSIONS_VIEW}`, group: 'navigation@1' },
      { command: settingsWindow.SETTINGS_COMMAND, when: `view == ${missionTree.MISSIONS_VIEW}`, group: 'navigation@2' },
    ],
    "the view's title bar runs Refresh and, beside it, Settings",
  );
  assert.ok(commands.has(settingsWindow.SETTINGS_COMMAND), 'activation registers the Settings command');
});

test("the manifest offers Settings as the gear icon action in every mission window's editor title bar, keyed on the mission window's view type alone", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.deepStrictEqual(
    manifest.contributes.menus['editor/title'],
    [{ command: settingsWindow.SETTINGS_COMMAND, when: `activeWebviewPanelId == ${MISSION_VIEW_TYPE}`, group: 'navigation' }],
    "the mission window's title bar runs the same Settings command the side-bar's title-bar action runs",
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
      postedOf(window, 'discordCheck').length > 0,
    'the reopened window is posted the check kept, its lists, its Discord section, and its Discord check',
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
  for (const kind of ['harnessSettings', 'harnessLists', 'defaultAssignment', 'runAssignments', 'guideline', 'guidelineRun', 'variants', 'discord']) {
    assert.strictEqual(postedOf(window, kind).length, 1, `the reopened window is posted the ${kind} read afresh`);
  }
  assert.deepStrictEqual(
    [...new Set(window.posted.map((message) => message.type))].sort(),
    ['defaultAssignment', 'discord', 'discordCheck', 'guideline', 'guidelineRun', 'harnessCheck', 'harnessLists', 'harnessSettings', 'pluginRun', 'runAssignments', 'variants', 'workspace'],
    'the window is posted these parts alone, no list of lines beside its variants',
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(checkRuns(), 1, 'neither the close nor the reopening runs the check');
  sendSettings({ type: 'checkHarnesses' });
  await until(() => checkRuns() === 2, 'check again runs the check afresh');
});

test("an edit made in the Settings window reaches the open mission windows' pages and the two mission-starting rows at once", async () => {
  commands.get(missionTree.OPEN_MISSION_COMMAND)?.(ALPHA);
  const pane = panels.find((each) => each.viewType === MISSION_VIEW_TYPE);
  assert.ok(pane?.receive !== undefined, "the mission's window is open");
  await until(() => {
    pane.receive?.({ type: 'ready' });
    return postedOf(pane, 'page').length > 0;
  }, "the mission's window draws the live read");
  assert.strictEqual(rowDescription('Define mission'), 'sonnet · medium', "the recipe's shipped default stands");

  let redraws = 0;
  tree.onDidChangeTreeData(() => {
    redraws++;
  });
  const window = openWindow();
  let from = window.posted.length;
  let paneFrom = pane.posted.length;
  sendSettings({ type: 'pickDefault', recipe: 'define-mission-goal', variant: { name: 'quick', origin: 'own' } });
  await until(() => postedOf(window, 'variants', from).length > 0 && postedOf(pane, 'page', paneFrom).length > 0, "the edit is posted to the Settings window and the mission's window");
  const listed = (postedOf(window, 'variants', from)[0].variants as { recipes: { name: string; variants: { name: string; isDefault: boolean }[] }[] }).recipes.find(
    (each) => each.name === 'define-mission-goal',
  );
  assert.deepStrictEqual(listed?.variants.filter((each) => each.isDefault).map((each) => each.name), ['quick'], 'the window lists the default picked');
  assert.ok(redraws > 0, 'the tree is redrawn');
  assert.strictEqual(rowDescription('Define mission'), 'gemini-4-argon · low', 'the Define mission row describes the default picked');

  redraws = 0;
  from = window.posted.length;
  paneFrom = pane.posted.length;
  sendSettings({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false });
  await until(() => postedOf(window, 'harnessSettings', from).length > 0 && postedOf(pane, 'page', paneFrom).length > 0, "the harness edit is posted to the Settings window and the mission's window");
  assert.ok(redraws > 0, 'the tree is redrawn');
  assert.strictEqual(rowDescription('Define mission'), 'sonnet · medium', 'the row falls back off the disabled harness at once');
  const narrowed = postedOf(pane, 'page', paneFrom)[0];
  assert.ok(
    !JSON.stringify(narrowed.mission).includes('agy '),
    "the mission's page is posted with no variant of the disabled harness selected",
  );

  // With Claude Code disabled too, neither row has a variant left to run, and both say so at once.
  assert.strictEqual(rowDescription('New mission'), 'fable · xhigh');
  from = window.posted.length;
  sendSettings({ type: 'setHarnessEnabled', harness: 'claude', enabled: false });
  await until(() => postedOf(window, 'harnessSettings', from).length > 0, 'the harness edit is posted to the window');
  await until(() => rowDescription('New mission') === startingRows.DISABLED_DESCRIPTION, 'the New mission row follows the edit');
  assert.strictEqual(rowDescription('Define mission'), startingRows.DISABLED_DESCRIPTION, 'and so does the Define mission row');
  from = window.posted.length;
  sendSettings({ type: 'setHarnessEnabled', harness: 'claude', enabled: true });
  await until(() => postedOf(window, 'harnessSettings', from).length > 0, 'the harness edit is posted to the window');
  assert.strictEqual(rowDescription('New mission'), 'fable · xhigh');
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
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepStrictEqual(postedOf(window, 'harnessCheck', from), [], 'the refresh posts no check');
  assert.strictEqual(checkRuns(), runs, 'and runs none');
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
      ],
      'every ready message posts both runs on the shipped default while neither they nor the default are set',
    );
    assert.strictEqual(postedOf(window, 'workspace', from)[0].desktopOffered, true, 'in a local macOS window, where Claude Desktop is offered elsewhere');

    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'model', value: 'sonnet' });
    assert.deepStrictEqual(
      (await postedRuns(window, from)).map((each) => [each.run, each.model, each.source]),
      [['assign', 'sonnet', 'default'], ['guideline', 'sonnet', 'default']],
      "a default picked is posted to both unset runs at once, which stand on it",
    );

    from = window.posted.length;
    sendSettings({ type: 'pickRunAssignment', run: 'assign', kind: 'harness', value: 'codex' });
    assert.deepStrictEqual(
      await postedRuns(window, from),
      [
        { run: 'assign', state: 'read', harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'run' },
        { run: 'guideline', state: 'read', harness: 'claude', model: 'sonnet', effort: 'high', source: 'default' },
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
    stored = JSON.parse(fs.readFileSync(store, 'utf8'));
    assert.deepStrictEqual(stored.runAssignments, {
      assign: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
      guideline: { harness: 'claude', model: 'fable', effort: 'xhigh' },
    });

    from = window.posted.length;
    sendSettings({ type: 'pickDefaultAssignment', kind: 'effort', value: 'medium' });
    assert.deepStrictEqual(
      (await postedRuns(window, from)).map((each) => [each.run, each.effort, each.source]),
      [['assign', 'high', 'run'], ['guideline', 'xhigh', 'run']],
      'once set, a later default leaves both runs as they are',
    );

    const before = fs.readFileSync(store, 'utf8');
    const errors = notifications.filter((each) => each.kind === 'error').length;
    from = window.posted.length;
    for (const message of [
      { run: 'assign', kind: 'harness', value: 'claude-desktop' },
      { run: 'guideline', kind: 'harness', value: 'claude-desktop' },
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
    assert.deepStrictEqual((await postedRuns(window, from)).map((each) => each.source), ['run', 'run'], "a refresh posts the runs' stored values");

    fs.writeFileSync(store, JSON.stringify({ ...stored, runAssignments: { assign: { harness: 'claude-desktop', model: 'opus', effort: 'high' }, guideline: stored.runAssignments.guideline } }));
    const malformed = fs.readFileSync(store, 'utf8');
    from = window.posted.length;
    sendSettings({ type: 'ready' });
    const [failed, other] = await postedRuns(window, from);
    assert.strictEqual(failed.state, 'failed', 'a run naming Claude Desktop is not read');
    assert.match(String(failed.cause), /"runAssignments" entry "assign" whose "harness" is not claude, antigravity, or codex/);
    assert.ok(String(failed.cause).includes(store), 'its cause names the store');
    assert.deepStrictEqual(other, { run: 'guideline', state: 'read', harness: 'claude', model: 'fable', effort: 'xhigh', source: 'run' }, 'the other run reads as before');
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

test("a Claude Desktop pick in the harness dropdown stores the line rewritten as a custom N variant, a headless one-line variant and a chain's last line included, and one on an earlier line of a chain writes nothing", async () => {
  const window = openWindow();
  const store = path.join(home, '.gurita', 'variants.json');
  const kept = fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined;
  try {
    let from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'default', origin: 'shipped' }, line: 2, harness: 'claude-desktop' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude-desktop', form: 'headless' });
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.strictEqual(
      fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined,
      kept,
      "a pick on a chain's earlier line or of Claude Desktop headless writes nothing",
    );
    assert.deepStrictEqual(postedOf(window, 'variants', from), [], 'and posts nothing');
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'discuss-new-task', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude-desktop' });
    await until(() => postedOf(window, 'variants', from).length > 0, 'the pick is posted to the window');
    const stored = JSON.parse(fs.readFileSync(store, 'utf8')).variants as { recipe: string; name: string; lines: string[] }[];
    assert.deepStrictEqual(
      stored.filter((each) => each.recipe === 'discuss-new-task').map((each) => [each.name, each.lines]),
      [['custom 1', ['claude-desktop "/gurita:discuss-new-task --mission <path> <issue description>"; # interactive']]],
      'the rewritten line is stored as custom 1 in the variant store',
    );
    const listed = (postedOf(window, 'variants', from)[0].variants as { recipes: { name: string; variants: { name: string; lines: string[] }[] }[] }).recipes.find(
      (each) => each.name === 'discuss-new-task',
    );
    assert.deepStrictEqual(listed?.variants.map((each) => each.name), ['default', 'custom 1'], 'the shipped variant stays listed beside its custom');
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude-desktop' });
    await until(() => postedOf(window, 'variants', from).length > 0, "the pick on Finish mission's headless line is posted to the window");
    const finish = (JSON.parse(fs.readFileSync(store, 'utf8')).variants as { recipe: string; name: string; lines: string[] }[]).filter((each) => each.recipe === 'Finish mission');
    assert.deepStrictEqual(
      finish.map((each) => [each.name, each.lines]),
      [['custom 1', ['claude-desktop "/gurita:finish-mission --mission <path>"; # interactive']]],
      "Finish mission's headless line is stored made interactive on Claude Desktop, its -p, model, effort, and bypass flag dropped",
    );
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'default', origin: 'shipped' }, line: 3, harness: 'claude-desktop' });
    await until(() => postedOf(window, 'variants', from).length > 0, "the pick on Review requirements's last line is posted to the window");
    const firstRun = (JSON.parse(fs.readFileSync(store, 'utf8')).variants as { recipe: string; name: string; lines: string[] }[]).filter((each) => each.recipe === 'Review requirements');
    assert.deepStrictEqual(firstRun.map((each) => each.name), ['custom 1']);
    assert.strictEqual(firstRun[0].lines.length, 4, 'the chain keeps its four lines');
    assert.ok(firstRun[0].lines.slice(0, 3).every((each) => each.startsWith('claude -p ')), 'its earlier lines are kept');
    assert.strictEqual(
      firstRun[0].lines[3],
      'claude-desktop "/gurita:recommend-all-open-questions --mission <path>"; # interactive',
      "Review requirements's last line is stored on Claude Desktop",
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
  const shipped = { name: 'default', origin: 'shipped' };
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

test("a harness pick with its form in the dropdown stores the line rewritten into that form as a custom N variant, and an interactive pick on a line that is not last writes nothing", async () => {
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
        ['interactive', ['headless', 'interactive']],
      ],
      'the window is posted each line with its form and the forms its dropdown offers',
    );
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude', form: 'interactive' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'default', origin: 'shipped' }, line: 1, harness: 'antigravity', form: 'interactive' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude', form: 'sideways' });
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude', form: 'headless' });
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.strictEqual(
      fs.existsSync(store) ? fs.readFileSync(store, 'utf8') : undefined,
      kept,
      "an interactive pick on a line that is not last, a form not offered, or the entry the line stands on writes nothing",
    );
    assert.deepStrictEqual(postedOf(window, 'variants', from), [], 'and posts nothing');
    from = window.posted.length;
    sendSettings({ type: 'replaceLineHarness', recipe: 'Finish mission', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude', form: 'interactive' });
    await until(() => postedOf(window, 'variants', from).length > 0, 'the pick is posted to the window');
    const stored = JSON.parse(fs.readFileSync(store, 'utf8')).variants as { recipe: string; name: string; lines: string[] }[];
    assert.deepStrictEqual(
      stored.filter((each) => each.recipe === 'Finish mission').map((each) => [each.name, each.lines]),
      [['custom 1', ['claude "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive']]],
      'the line rewritten into the interactive form is stored as custom 1 in the variant store',
    );
    const finish = (postedOf(window, 'variants', from)[0].variants as Listed).recipes.find((each) => each.name === 'Finish mission');
    assert.deepStrictEqual(finish?.variants.map((each) => [each.name, each.editors[0]?.form]), [['default', 'headless'], ['custom 1', 'interactive']], 'the shipped variant stays listed beside its custom');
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
    assert.ok(desktopEditors(from).includes('discuss-new-task/default'), 'and its line editors offer it');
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
      sendSettings({ type: 'replaceLineHarness', recipe: 'discuss-new-task', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude-desktop' });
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
const LINK = `https://discord.com/oauth2/authorize?client_id=${APPLICATION.id}&scope=bot&permissions=2252109051382800`;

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

const SERVER_ID = '1300000000000000004';
const BOT_ROLE_ID = '1300000000000000099';

/** One server's channels the stand-in keeps, by id, and the requests that changed them. */
function standInDiscord(options: { botInServer?: boolean } = {}): {
  channels: Map<string, Record<string, unknown>>;
  writes: [string, string, any][];
  messages: Map<string, { id: string; content: string }[]>;
  pins: Set<string>;
  threads: Map<string, Record<string, unknown>>;
} {
  const channels = new Map<string, Record<string, unknown>>();
  /** The threads started from a message, by id, kept apart since a server's channel list holds none. */
  const threads = new Map<string, Record<string, unknown>>();
  const writes: [string, string, any][] = [];
  const messages = new Map<string, { id: string; content: string }[]>();
  const pins = new Set<string>();
  let next = 1500000000000000000n;
  discordHandler = (method, route, body) => {
    if (method !== 'GET') {
      writes.push([method, route, body]);
    }
    if (method === 'GET' && route === '/applications/@me') {
      return { status: 200, body: { ...APPLICATION, bot: { id: APPLICATION.id } } };
    }
    if (method === 'GET' && route === `/guilds/${SERVER_ID}/members/${APPLICATION.id}`) {
      return options.botInServer === false
        ? { status: 404, body: { message: 'Unknown Guild', code: 10004 } }
        : { status: 200, body: { roles: [BOT_ROLE_ID] } };
    }
    if (method === 'GET' && route === `/guilds/${SERVER_ID}/roles`) {
      return { status: 200, body: [{ id: SERVER_ID, permissions: '0' }, { id: BOT_ROLE_ID, permissions: '2252109051382800' }] };
    }
    if (method === 'GET' && route === `/guilds/${SERVER_ID}/channels`) {
      return { status: 200, body: [...channels.values()] };
    }
    if (method === 'GET' && route === `/guilds/${SERVER_ID}`) {
      return { status: 200, body: { id: SERVER_ID, name: 'Server' } };
    }
    if (method === 'POST' && route === `/guilds/${SERVER_ID}/channels`) {
      const made = { id: (next++).toString(), guild_id: SERVER_ID, parent_id: null, ...body };
      channels.set(made.id, made);
      return { status: 201, body: made };
    }
    const id = /^\/channels\/([0-9]+)$/.exec(route)?.[1];
    if (id !== undefined && method === 'GET') {
      const standing = channels.get(id);
      return standing === undefined ? { status: 404, body: { message: 'Unknown Channel', code: 10003 } } : { status: 200, body: standing };
    }
    const posting = /^\/channels\/([0-9]+)\/messages$/.exec(route)?.[1];
    if (posting !== undefined && method === 'POST' && (channels.has(posting) || threads.has(posting))) {
      const message = { id: (next++).toString(), content: body.content as string };
      messages.set(posting, [...(messages.get(posting) ?? []), message]);
      return { status: 200, body: message };
    }
    const editing = /^\/channels\/([0-9]+)\/messages\/([0-9]+)$/.exec(route);
    const edited = editing === null ? undefined : (messages.get(editing[1]) ?? []).find((each) => each.id === editing[2]);
    if (editing !== null && method === 'PATCH') {
      if (edited === undefined) {
        return { status: 404, body: { message: 'Unknown Message', code: 10008 } };
      }
      edited.content = body.content as string;
      return { status: 200, body: edited };
    }
    const pinning = /^\/channels\/([0-9]+)\/messages\/pins\/([0-9]+)$/.exec(route);
    if (pinning !== null && method === 'PUT' && (messages.get(pinning[1]) ?? []).some((each) => each.id === pinning[2])) {
      pins.add(pinning[2]);
      return { status: 204, body: undefined };
    }
    const starting = /^\/channels\/([0-9]+)\/messages\/([0-9]+)\/threads$/.exec(route);
    if (starting !== null && method === 'POST' && (messages.get(starting[1]) ?? []).some((each) => each.id === starting[2])) {
      const made = { id: starting[2], type: 11, parent_id: starting[1], name: body.name };
      threads.set(made.id, made);
      return { status: 201, body: made };
    }
    const inChannel = /^\/channels\/([0-9]+)\//.exec(route)?.[1];
    if (inChannel !== undefined && !channels.has(inChannel) && !threads.has(inChannel)) {
      return { status: 404, body: { message: 'Unknown Channel', code: 10003 } };
    }
    return undefined;
  };
  return { channels, writes, messages, pins, threads };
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
  'Create new-mission and finished-missions where missing',
  'Remember the ids',
  'Open the Gateway connection',
];

test('Set up Discord creates the category and its two channels, remembers their ids, connects, and shows every check passing with the category; Disconnect forgets the ids and closes the connection, deleting nothing, and a second setup finds them again', async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();

    const shown = await setUpClicked(window);
    assert.deepStrictEqual(shown.setup, {
      remembered: true,
      run: { state: 'passed', categoryName: 'Gurita missions', steps: STEP_NAMES.map((step) => ({ step, passed: true })) },
    });
    const creations = () => discord.writes.filter(([method, route]) => method === 'POST' && route === `/guilds/${SERVER_ID}/channels`);
    assert.deepStrictEqual(creations().map(([method, , body]) => [method, body.name, body.type]), [
      ['POST', 'Gurita missions', 4],
      ['POST', 'new-mission', 0],
      ['POST', 'finished-missions', 0],
      ['POST', 'alpha', 0],
    ]);
    const kept = workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    const [category] = [...discord.channels.values()].filter((each) => each.type === 4);
    assert.strictEqual(kept.categoryId, category.id);
    assert.ok(kept.newMissionChannelId !== undefined && kept.finishedMissionsChannelId !== undefined);
    const alphaChannel = [...discord.channels.values()].find((each) => each.name === 'alpha') as Record<string, unknown>;
    assert.deepStrictEqual(
      [alphaChannel.parent_id, alphaChannel.topic, alphaChannel.permission_overwrites],
      [category.id, `Alpha mission — ${ALPHA}`, category.permission_overwrites],
      "the live mission's channel is made in the category, its topic its title and path, with the category's overwrites",
    );
    assert.deepStrictEqual(kept.missionChannels, { [ALPHA]: alphaChannel.id }, "its id is kept beside the mission's path");
    const alphaMessages = discord.messages.get(alphaChannel.id as string) ?? [];
    assert.strictEqual(alphaMessages.length, 3, "the mission's goal, its status message, and the line of the stage it stands at are posted into its channel");
    assert.match(alphaMessages[0].content, /^\*\*Goal\*\*\n\n/, 'the goal first');
    assert.match(alphaMessages[1].content, /^\*\*Alpha mission\*\*\n/, 'the status message after it');
    assert.ok(alphaMessages.slice(0, 2).every((each) => discord.pins.has(each.id)), 'both pinned');
    assert.ok(!discord.pins.has(alphaMessages[2].id), 'the stage line is not pinned');
    assert.deepStrictEqual(kept.missionMessages, { [ALPHA]: { goal: [alphaMessages[0].id], status: alphaMessages[1].id } });
    const [stageThread, ...moreThreads] = [...discord.threads.values()];
    assert.deepStrictEqual(moreThreads, [], 'only the thread of the stage the mission stands at is made');
    assert.strictEqual(stageThread.name, '1. First review round', 'the thread carries its number before the stage');
    assert.strictEqual(alphaMessages[2].content, 'The mission stands at **First review round**.');
    assert.deepStrictEqual([stageThread.id, stageThread.parent_id], [alphaMessages[2].id, alphaChannel.id], 'started from the stage line in the channel');
    assert.match(alphaMessages[1].content, new RegExp(`\nCurrent stage: <#${stageThread.id}>$`), 'the status message links the thread');
    assert.strictEqual(gatewaySockets.length, 1, 'the Gateway connection is opened');
    assert.strictEqual(gatewaySockets[0].sent[0].d.token, BOT_TOKEN, 'under the bot token');
    assert.strictEqual(gatewaySockets[0].closedWith, undefined, 'and stands');

    const from = window.posted.length;
    sendSettings({ type: 'ready' });
    assert.deepStrictEqual((await postedDiscord(window, from)).setup, shown.setup, "the outcome is posted again with each reading of the section");

    discord.writes.length = 0;
    const again = await setUpClicked(window);
    assert.strictEqual(again.setup.run.state, 'passed');
    assert.deepStrictEqual(
      discord.writes.filter(([method]) => method === 'POST'),
      [],
      'a repeated click creates nothing while everything stands, editing and pinning the standing messages afresh',
    );
    discord.messages.set(
      alphaChannel.id as string,
      alphaMessages.filter((each) => each.id !== alphaMessages[1].id),
    );
    discord.writes.length = 0;
    await setUpClicked(window);
    const restored = discord.messages.get(alphaChannel.id as string) ?? [];
    assert.strictEqual(restored.length, 3, 'a status message deleted in Discord is posted again by a repeated setup');
    assert.ok(discord.pins.has(restored[2].id), 'and pinned');
    assert.match(restored[2].content, new RegExp(`\nCurrent stage: <#${stageThread.id}>$`), 'still linking the stage thread');
    assert.strictEqual(discord.threads.size, 1, 'no thread is made again');
    assert.strictEqual((workspaceStore.get('gurita.discordBridge') as Record<string, any>).missionMessages[ALPHA].status, restored[2].id);
    discord.writes.length = 0;
    assert.strictEqual(gatewaySockets.length, 1, 'and opens no second session');

    const disconnected = await discordAfter(window, { type: 'disconnectDiscord' });
    assert.deepStrictEqual(disconnected.setup, { remembered: false });
    const forgotten = workspaceStore.get('gurita.discordBridge') as Record<string, unknown>;
    assert.strictEqual(forgotten.categoryId, undefined);
    assert.strictEqual(forgotten.newMissionChannelId, undefined);
    assert.strictEqual(forgotten.serverId, SERVER_ID, 'the settings are kept');
    assert.strictEqual(gatewaySockets[0].closedWith, 1000, 'the connection is closed, the bot going offline');
    assert.deepStrictEqual(discord.writes, [], 'nothing in Discord is deleted');

    const second = await setUpClicked(window);
    assert.strictEqual(second.setup.run.state, 'passed');
    assert.deepStrictEqual(
      creations().map(([method, , body]) => [method, body.name, body.type]),
      [['POST', 'alpha', 0]],
      "the second setup finds the category and its standing channels by name, while the mission's channel, known by its id alone, is made afresh",
    );
    assert.strictEqual((workspaceStore.get('gurita.discordBridge') as Record<string, string>).categoryId, category.id);
    assert.strictEqual(gatewaySockets.length, 2, 'and connects again');
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

test("a live mission's channel Discord refuses to create at Set up Discord is told in an error notification naming the fault, the mission, and the refusal, the setup passing and no id kept", async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();
    const standIn = discordHandler;
    discordHandler = (method, route, body) =>
      method === 'POST' && body?.name === 'alpha'
        ? (discord.writes.push([method, route, body]), { status: 403, body: { message: 'Missing Permissions', code: 50013 } })
        : standIn?.(method, route, body);
    const errors = notifications.filter((each) => each.kind === 'error').length;

    const { FAULT_WORDS, FAULT_HELP } = require('../discordFaults') as typeof import('../discordFaults');
    const shown = await setUpClicked(window);
    assert.strictEqual(shown.setup.run.state, 'passed', "the setup's steps pass");
    assert.deepStrictEqual(notifications.filter((each) => each.kind === 'error').slice(errors), [
      {
        kind: 'error',
        message: `${FAULT_WORDS.permission} Discord refused to create the channel of the mission ${ALPHA}: 403 Missing Permissions (50013). ${FAULT_HELP}`,
      },
    ]);
    const refused = discord.writes.filter(([, , body]) => body?.name === 'alpha');
    assert.strictEqual(refused.length, 1, 'the refused request is not sent again');
    const [category] = [...discord.channels.values()].filter((each) => each.type === 4);
    assert.deepStrictEqual(refused[0][2].permission_overwrites, category.permission_overwrites, 'it carried the overwrites unmasked');
    assert.deepStrictEqual((workspaceStore.get('gurita.discordBridge') as Record<string, unknown>).missionChannels, {}, 'no id is kept');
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
    const discord = standInDiscord({ botInServer: false });
    const outside = await setUpClicked(window);
    assert.strictEqual(outside.setup.run.state, 'failed');
    assert.deepStrictEqual(outside.setup.run.steps.map((each: { passed: boolean }) => each.passed), [true, false]);
    assert.match(outside.setup.run.steps[1].cause, new RegExp(`^The bot is not in the server ${SERVER_ID}: add it through Add the bot to a server\\.`));
    assert.deepStrictEqual(discord.writes, []);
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
    assert.strictEqual(before.rows.find((row: { fact: string }) => row.fact === 'category').text, 'No category stands under Gurita missions: Set up Discord creates it with its two channels.');
    assert.deepStrictEqual(discord.writes, [], 'the check creates nothing');

    from = window.posted.length;
    await setUpClicked(window);
    const after = await discordCheckSettled(window, from);
    assert.deepStrictEqual(checkMarks(after), facts(), 'once set up every row passes');

    discord.writes.length = 0;
    const standing = discordHandler;
    discordHandler = (method, route, body) =>
      method === 'GET' && route === `/guilds/${SERVER_ID}/members/${APPLICATION.id}` ? { status: 404, body: { message: 'Unknown Guild', code: 10004 } } : standing?.(method, route, body);
    from = window.posted.length;
    sendSettings({ type: 'checkDiscord' });
    const removed = await discordCheckSettled(window, from);
    assert.deepStrictEqual(checkMarks(removed), facts('server', ...permissions, 'category'));
    assert.strictEqual(removed.rows[1].text, `The bot is not in the server ${SERVER_ID}: add it through Add the bot to a server.`);
    assert.deepStrictEqual(discord.writes, [], 'and creates nothing');

    discordHandler = standing;
    from = window.posted.length;
    sendSettings({ type: 'disconnectDiscord' });
    const disconnected = await discordCheckSettled(window, from);
    assert.deepStrictEqual(checkMarks(disconnected), facts('connection'), 'after a Disconnect the category is found again by its name, the connection closed');
    assert.deepStrictEqual(discord.writes, []);
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

// What a refused request shows gone between clicks, made again by the bridge, and the faults it
// cannot repair, each told in one error notification opening the Settings window's Discord section.

/** A run of no mission that finished, as the runner's end file tells it. */
const DEFINED: import('../runs').NoMissionRun = { recipe: 'define-mission-goal', variant: 'default', end: { outcome: 'finished' } as never };

/** The error notifications shown beyond the first `from`. */
function errorsFrom(from: number): string[] {
  return notifications.filter((each) => each.kind === 'error').slice(from).map((each) => each.message);
}

test('a new-mission channel deleted in Discord is made again in the category with its overwrites when a run end is posted into it, the end posted there and the standing message drawn into it at the next keeping, nothing told', async () => {
  clearDiscord();
  gatewaySockets.length = 0;
  gatewayAnswer = 'ready';
  const discordMissions = require('../discordMissions') as typeof import('../discordMissions');
  try {
    const window = discordWindow();
    await storeTokenForTest();
    workspaceStore.set('gurita.discordBridge', { ...(workspaceStore.get('gurita.discordBridge') as object), serverId: SERVER_ID, categoryName: 'Gurita missions' });
    const discord = standInDiscord();
    await setUpClicked(window);
    const gone = (workspaceStore.get('gurita.discordBridge') as Record<string, any>).newMissionChannelId as string;
    discord.channels.delete(gone);
    discord.messages.delete(gone);
    discord.writes.length = 0;
    const errors = notifications.filter((each) => each.kind === 'error').length;

    await discordMissions.reportNoMissionEnd(context as never, DEFINED);
    const remade = (workspaceStore.get('gurita.discordBridge') as Record<string, any>).newMissionChannelId as string;
    assert.notStrictEqual(remade, gone, 'a new channel is kept');
    const [category] = [...discord.channels.values()].filter((each) => each.type === 4);
    const made = discord.channels.get(remade) as Record<string, unknown>;
    assert.deepStrictEqual(
      [made.name, made.type, made.parent_id, made.permission_overwrites],
      ['new-mission', 0, category.id, category.permission_overwrites],
      "made again in the category under its name, with the category's overwrites",
    );
    assert.deepStrictEqual(
      (discord.messages.get(remade) ?? []).map((each) => each.content),
      ['**Define mission** (default) finished.'],
      "the run's end is posted into it",
    );
    assert.strictEqual(discord.writes.filter(([method, , body]) => method === 'POST' && body?.type === 4).length, 0, 'the category is not made');

    await discordMissions.keepMissionChannelsNow(context as never);
    const standing = (workspaceStore.get('gurita.discordBridge') as Record<string, any>).newMissionMessage;
    assert.strictEqual(standing.channel, remade, 'the standing message is kept in the channel made again');
    assert.ok(discord.pins.has(standing.message), 'posted and pinned there');
    assert.match((discord.messages.get(remade) ?? []).at(-1)?.content ?? '', /^\*\*Start a mission\.\*\*/);
    assert.deepStrictEqual(errorsFrom(errors), [], 'nothing is told');
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});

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
    const standIn = discordHandler;
    const ids = () => workspaceStore.get('gurita.discordBridge') as Record<string, any>;
    const missing = { status: 403, body: { message: 'Missing Permissions', code: 50013 } };

    // A withdrawn permission: every write into a channel refused 403 while the server reads.
    discordHandler = (method, route, body) => (method !== 'GET' && route.startsWith('/channels/') ? missing : standIn?.(method, route, body));
    let errors = notifications.filter((each) => each.kind === 'error').length;
    errorAnswers.push(OPEN_DISCORD_SETTINGS);
    const posted = window.posted.length;
    const reveals = window.reveals;
    await discordMissions.reportNoMissionEnd(context as never, DEFINED);
    await discordMissions.reportNoMissionEnd(context as never, DEFINED);
    await discordMissions.keepMissionChannelsNow(context as never);
    const permission = errorsFrom(errors);
    assert.strictEqual(permission.length, 1, 'one notification however many requests it refused');
    assert.strictEqual(
      permission[0],
      `${FAULT_WORDS.permission} Discord refused to post the end of a run into the new-mission channel: 403 Missing Permissions (50013). ${FAULT_HELP}`,
    );
    assert.deepStrictEqual(errorItems.at(-1), [OPEN_DISCORD_SETTINGS], 'it carries the action opening the Discord section');
    await until(() => postedOf(window, 'openSection', posted).length > 0, 'the window is opened at its Discord section');
    assert.deepStrictEqual(postedOf(window, 'openSection', posted), [{ type: 'openSection', section: 'discord' }]);
    assert.ok(window.reveals > reveals, 'the open window is revealed');

    errors = notifications.filter((each) => each.kind === 'error').length;
    await discordMissions.keepMissionChannelsNow(context as never, true);
    assert.strictEqual(errorsFrom(errors).length, 1, 'a setup tells it once again, every refusal of its keeping under that one notification');
    assert.match(errorsFrom(errors)[0], new RegExp(`^${FAULT_WORDS.permission.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));

    // The bot removed from the server: Discord refuses it everything, the server itself included.
    const access = { status: 403, body: { message: 'Missing Access', code: 50001 } };
    discordHandler = (method, route, body) => (route.startsWith('/channels/') || route.startsWith('/guilds/') ? access : standIn?.(method, route, body));
    errors = notifications.filter((each) => each.kind === 'error').length;
    await discordMissions.keepMissionChannelsNow(context as never, true);
    await discordMissions.reportNoMissionEnd(context as never, DEFINED);
    const removed = errorsFrom(errors);
    assert.strictEqual(removed.length, 1, 'one notification');
    assert.ok(removed[0].startsWith(`${FAULT_WORDS.removed} Discord refused to `), removed[0]);
    assert.ok(removed[0].endsWith(FAULT_HELP));

    // A deleted category: the new-mission channel is found gone and is to be made again, but the
    // category it would stand in is gone too, and is never made by itself.
    discordHandler = standIn;
    const category = ids().categoryId as string;
    discord.channels.delete(category);
    discord.channels.delete(ids().newMissionChannelId);
    discord.writes.length = 0;
    errors = notifications.filter((each) => each.kind === 'error').length;
    await discordMissions.reportNoMissionEnd(context as never, DEFINED);
    await discordMissions.reportNoMissionEnd(context as never, DEFINED);
    const deleted = errorsFrom(errors);
    assert.deepStrictEqual(
      deleted,
      [`${FAULT_WORDS.category} Discord refused to read the category's permission overwrites: 404 Unknown Channel (10003). ${FAULT_HELP}`],
      'one notification, and the repair refused for it is told by it alone',
    );
    assert.deepStrictEqual(
      discord.writes.filter(([method, route]) => method === 'POST' && route === `/guilds/${SERVER_ID}/channels`),
      [],
      'neither the category nor a channel in it is made',
    );
  } finally {
    sendSettings({ type: 'disconnectDiscord' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearDiscord();
  }
});
