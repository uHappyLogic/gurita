import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { COLOUR_PALETTE, storedColours } from '../colours';
import { ICON_SET, storedIcons } from '../icons';
import { IDEAS_WATCHED_PATTERN, WATCHED_PATTERN } from '../refresh';
// The side-bar view's tree, against a stub of the `vscode` module standing in for the editor: a
// tree stand-in recording the view the extension creates and its data provider, the event
// emitter, tree items, and theme icons, beside the file system watcher, the terminals, the
// mission windows a row's click opens, the commands, the input boxes and input panels, the QuickPick,
// `workspaceState`, and the notifications the extension's activation reaches.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const disposable = { dispose(): void {} };

/** A file system watcher the stub's editor created: the glob it was created over and the listeners registered on it by event kind. */
interface StubWatcher {
  pattern: string;
  listeners: Record<'create' | 'change' | 'delete', ((uri: { fsPath: string }) => void)[]>;
}
const watchers: StubWatcher[] = [];

/** The watchers over the mission documents, leaving out the one over the git state. */
function documentWatchers(): StubWatcher[] {
  return watchers.filter((each) => each.pattern === WATCHED_PATTERN);
}

/** A terminal the stub's editor created, with the options it was created with. */
interface StubTerminal {
  name: string;
  options: { name: string; shellArgs?: string[]; cwd?: string; env?: Record<string, string> };
  show(preserveFocus?: boolean): void;
}
const terminals: StubTerminal[] = [];
let closeTerminal: ((terminal: StubTerminal) => void) | undefined;

/** A webview panel the stub's editor created: its view type, its title, its reveals, and the listener its page's messages reach. */
interface StubPanel {
  viewType: string;
  title: string;
  reveals: number;
  receive?: (message: unknown) => void;
}
/** Every webview panel the stub's editor created, in order. */
const webviewPanels: StubPanel[] = [];

/** The commands the extension registered, by id. */
const commands = new Map<string, (...args: unknown[]) => unknown>();

/** The answers the next input boxes give, in order, and the prompts each box was opened with. */
const inputAnswers: (string | undefined)[] = [];
const inputPrompts: string[] = [];

/** A QuickPick item as the extension offers it. */
interface StubPickItem {
  label: string;
  description?: string;
  detail?: string;
}
/** Every QuickPick the extension opened, with its items, and the label the next one picks, undefined dismissing it. */
const quickPicks: { items: StubPickItem[]; options: { title?: string } }[] = [];
let nextPick: string | undefined;

/** The error notifications the extension showed. */
const errors: string[] = [];

/** The information and warning notifications the extension showed. */
const notices: string[] = [];

/** The tree data provider the stub's editor was given, as the tree stand-in holds it. */
interface StubProvider {
  onDidChangeTreeData: (listener: () => void) => { dispose(): void };
  getTreeItem(element: unknown): StubTreeItem;
  getChildren(element?: unknown): unknown[];
}
/** Every tree view the extension created, by the view id it named, with the view object it was given. */
/** The badge a tree view carries, as the extension sets it. */
interface StubBadge {
  value: number;
  tooltip: string;
}
const treeViews: { id: string; provider: StubProvider; view: { message?: string; badge?: StubBadge; dispose(): void } }[] = [];

class StubTreeItem {
  id?: string;
  description?: string;
  tooltip?: string;
  iconPath?: StubThemeIcon;
  command?: { command: string; title: string; arguments?: unknown[] };
  contextValue?: string;
  constructor(
    readonly label: string,
    readonly collapsibleState: number,
  ) {}
}

class StubThemeColor {
  constructor(readonly id: string) {}
}

class StubThemeIcon {
  constructor(
    readonly id: string,
    readonly color?: StubThemeColor,
  ) {}
}

class StubEventEmitter<T> {
  private listeners: ((value: T) => void)[] = [];
  readonly event = (listener: (value: T) => void) => {
    this.listeners.push(listener);
    return {
      dispose: () => {
        this.listeners = this.listeners.filter((each) => each !== listener);
      },
    };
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

const workspace = { folders: undefined as { uri: { fsPath: string } }[] | undefined };
const packaged = new Map<string, string>();

/** The text the extension last put on the clipboard. */
let clipboardText: string | undefined;

/** The window's remote name as the stub's editor reports it: `undefined`, a local window, unless a test sets one, and its clipboard. */
const env = {
  remoteName: undefined as string | undefined,
  clipboard: {
    writeText: (text: string) => {
      clipboardText = text;
      return Promise.resolve();
    },
  },
};

/** The files the extension opened in an editor, by path, an open of a missing one failing as the editor's does. */
const shownDocuments: string[] = [];

/** The commands of the editor's own the extension ran, with their arguments. */
const executed: { id: string; args: unknown[] }[] = [];

const stub = {
  env,
  Uri: {
    joinPath: (...parts: unknown[]) => ({ parts }),
    file: (fsPath: string) => ({ fsPath }),
  },
  ViewColumn: { Active: -1 },
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  TreeItem: StubTreeItem,
  ThemeIcon: StubThemeIcon,
  ThemeColor: StubThemeColor,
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
    executeCommand(id: string, ...args: unknown[]) {
      executed.push({ id, args });
      return Promise.resolve(undefined);
    },
  },
  workspace: {
    get workspaceFolders() {
      return workspace.folders;
    },
    getConfiguration: () => ({ get: () => undefined }),
    createFileSystemWatcher: (glob: { pattern: string }) => {
      const watcher: StubWatcher = { pattern: glob.pattern, listeners: { create: [], change: [], delete: [] } };
      watchers.push(watcher);
      const on = (kind: keyof StubWatcher['listeners']) => (listener: (uri: { fsPath: string }) => void) => {
        watcher.listeners[kind].push(listener);
        return disposable;
      };
      return { onDidCreate: on('create'), onDidChange: on('change'), onDidDelete: on('delete'), dispose(): void {} };
    },
    registerTextDocumentContentProvider: () => disposable,
  },
  window: {
    createWebviewPanel(viewType: string, title: string): unknown {
      const record: StubPanel = { viewType, title, reveals: 0 };
      webviewPanels.push(record);
      let receive: ((message: unknown) => void) | undefined;
      let disposed: (() => void) | undefined;
      const panel = {
        visible: true,
        reveal(): void {
          record.reveals++;
        },
        webview: {
          html: '',
          cspSource: 'stub-csp',
          asWebviewUri: (uri: unknown) => ({ toString: () => `webview:${JSON.stringify(uri)}` }),
          onDidReceiveMessage: (listener: (message: unknown) => void) => {
            receive = listener;
            record.receive = listener;
            return disposable;
          },
          postMessage: (message: { type?: string; prompt?: string }) => {
            if (message?.type === 'input' && typeof message.prompt === 'string') {
              inputPrompts.push(message.prompt);
            }
            return Promise.resolve(true);
          },
        },
        onDidChangeViewState: () => disposable,
        onDidDispose: (listener: () => void) => {
          disposed = listener;
          return disposable;
        },
        dispose(): void {
          const listener = disposed;
          disposed = undefined;
          listener?.();
        },
      };
      // An input panel is answered as its page and the person do: its ready message, then Run with
      // the next of `inputAnswers` typed, or, that answer undefined, its tab closed.
      if (viewType === 'gurita.input') {
        setTimeout(() => {
          receive?.({ type: 'ready' });
          const typed = inputAnswers.shift();
          if (typed === undefined) {
            panel.dispose();
          } else {
            receive?.({ type: 'run', value: typed });
          }
        }, 0);
      }
      return panel;
    },
    registerWebviewPanelSerializer: () => disposable,
    createTreeView(id: string, options: { treeDataProvider: StubProvider }) {
      const view: { message?: string; badge?: StubBadge; dispose(): void } = { ...disposable, message: undefined };
      treeViews.push({ id, provider: options.treeDataProvider, view });
      return view;
    },
    createTerminal(options: StubTerminal['options']): StubTerminal {
      const terminal = { name: options.name, options, show(): void {} };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal(listener: (terminal: StubTerminal) => void) {
      closeTerminal = listener;
      return disposable;
    },
    showInformationMessage: (message: string) => {
      notices.push(message);
      return Promise.resolve(undefined);
    },
    showWarningMessage: (message: string) => {
      notices.push(message);
      return Promise.resolve(undefined);
    },
    showErrorMessage: (message: string) => {
      errors.push(message);
      return Promise.resolve(undefined);
    },
    showInputBox: (options: { prompt: string }) => {
      inputPrompts.push(options.prompt);
      return Promise.resolve(inputAnswers.shift());
    },
    showTextDocument: (uri: { fsPath: string }) => {
      if (!fs.existsSync(uri.fsPath)) {
        return Promise.reject(new Error(`cannot open ${uri.fsPath}`));
      }
      shownDocuments.push(uri.fsPath);
      return Promise.resolve({});
    },
    showQuickPick: <T extends StubPickItem>(items: T[], options: { title?: string }) => {
      quickPicks.push({ items, options });
      return Promise.resolve(items.find((item) => item.label === nextPick));
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const extension = require('../extension') as typeof import('../extension');
const runs = require('../runs') as typeof import('../runs');
const missionTree = require('../missionTree') as typeof import('../missionTree');
const pane = require('../pane') as typeof import('../pane');
const ideaWindow = require('../ideaWindow') as typeof import('../ideaWindow');
const startingRows = require('../startingRows') as typeof import('../startingRows');
const selections = require('../selections') as typeof import('../selections');
const settingsWindow = require('../settingsWindow') as typeof import('../settingsWindow');
const pluginNotice = require('../pluginNotice') as typeof import('../pluginNotice');
const bootstrapOffer = require('../bootstrapOffer') as typeof import('../bootstrapOffer');
const canvasKeeping = require('../canvasKeeping') as typeof import('../canvasKeeping');
const { CANVAS_QUEUE_KEY, storedCanvasQueue } = require('../canvasQueue') as typeof import('../canvasQueue');
Module._load = load;

/** The project's `workspaceState`, by key. */
const stored = new Map<string, unknown>();

const context = {
  subscriptions: [] as unknown[],
  extensionUri: { fsPath: '/extension' },
  asAbsolutePath: (file: string) => packaged.get(file) ?? `/extension/${file}`,
  workspaceState: {
    keys: () => [...stored.keys()],
    get: (key: string) => stored.get(key),
    update: (key: string, value: unknown) => {
      stored.set(key, value);
      return Promise.resolve();
    },
  },
} as unknown as import('vscode').ExtensionContext;

const ALPHA = 'lib/mission_alpha/';
const BETA = 'mission_beta/';
const GAMMA = 'pkg/mission_gamma/';
const DELTA = 'tools/mission_delta/';

const TWO_QUESTIONS =
  '<open-questions>\n' +
  '  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n  </open-question>\n' +
  '  <open-question id="Tab Order">\n    <question>Which order?</question>\n  </open-question>\n' +
  '</open-questions>\n';

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, stdio: 'ignore' });
}

/** Writes `files`, by path from the project root, and commits them under `subject`. */
function commit(root: string, subject: string, files: Record<string, string>): void {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', subject);
}

/** A context file holding the workflow section, which keeps the bootstrap offer row away. */
const BOOTSTRAPPED = '# Project\n\nNotes.\n\n## Mission Workflow\n\nThis project uses the mission-driven workflow.\n';

/** A fresh empty git project whose `CLAUDE.md` holds the workflow section, so no bootstrap offer row stands. */
function emptyProject(): string {
  const empty = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-tree-empty-')));
  git(empty, 'init', '-q');
  fs.writeFileSync(path.join(empty, 'CLAUDE.md'), BOOTSTRAPPED);
  return empty;
}

/**
 * A fresh git project of four live missions, its `CLAUDE.md` holding the workflow section: alpha
 * with two questions lacking alternatives and no task, beta with no question and one task, gamma
 * with no question document, and delta with no question and a task list holding a conflict marker.
 */
function project(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-tree-')));
  git(root, 'init', '-q');
  commit(root, 'Workflow-bootstrap: missions', { 'CLAUDE.md': BOOTSTRAPPED });
  commit(root, `Mission-definition: ${ALPHA}`, {
    [`${ALPHA}requirements.md`]: '# Alpha mission\n\n## Goal\n\nA goal.\n',
    [`${ALPHA}open_questions.xml`]: TWO_QUESTIONS,
    [`${ALPHA}TASKS_TODO.md`]: '# TASKS TODO\n',
  });
  commit(root, `Mission-definition: ${BETA}`, {
    [`${BETA}requirements.md`]: '# Beta mission\n\n## Goal\n\nA goal.\n',
    [`${BETA}open_questions.xml`]: '<open-questions/>\n',
    [`${BETA}TASKS_TODO.md`]: '# TASKS TODO\n',
  });
  commit(root, `Task-derivation: ${BETA}`, { [`${BETA}TASKS_TODO.md`]: '# TASKS TODO\n\n## Build it\n\nBuild it.\n\n---\n' });
  commit(root, `Mission-definition: ${GAMMA}`, {
    [`${GAMMA}requirements.md`]: '# Gamma mission\n\n## Goal\n\nA goal.\n',
    [`${GAMMA}TASKS_TODO.md`]: '# TASKS TODO\n',
  });
  commit(root, `Mission-definition: ${DELTA}`, {
    [`${DELTA}requirements.md`]: '# Delta mission\n\n## Goal\n\nA goal.\n',
    [`${DELTA}open_questions.xml`]: '<open-questions/>\n',
    [`${DELTA}TASKS_TODO.md`]: '# TASKS TODO\n\n<<<<<<< ours\n## One\n=======\n## Two\n>>>>>>> theirs\n',
  });
  return root;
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

process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-tree-home-'));
packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));

/**
 * A stand-in for the packaged check script, logging each run and printing the result the test last
 * wrote to `CHECK_RESULT`, or, while `CHECK_FAILS` exists, failing with its text on stderr.
 */
const checkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-tree-check-'));
const CHECK_LOG = path.join(checkDir, 'runs.log');
const CHECK_RESULT = path.join(checkDir, 'result.json');
const CHECK_FAILS = path.join(checkDir, 'fails.txt');
fs.writeFileSync(
  path.join(checkDir, 'harness_check.py'),
  [
    'import os, sys',
    `open(${JSON.stringify(CHECK_LOG)}, "a").write("run\\n")`,
    `if os.path.exists(${JSON.stringify(CHECK_FAILS)}):`,
    `    sys.stderr.write(open(${JSON.stringify(CHECK_FAILS)}).read())`,
    '    sys.exit(1)',
    `sys.stdout.write(open(${JSON.stringify(CHECK_RESULT)}).read())`,
    '',
  ].join('\n'),
);
fs.writeFileSync(path.join(checkDir, 'plugin_version.txt'), '2.0.0\n');
packaged.set('harness_check.py', path.join(checkDir, 'harness_check.py'));
packaged.set('bundled/plugin_version.txt', path.join(checkDir, 'plugin_version.txt'));

/** One harness's print as the check script gives it. */
type PrintedHarness = { found: boolean; installed: boolean; version: string | null; disabled?: boolean; error?: string };
const PASSING: PrintedHarness = { found: true, installed: true, version: '2.0.0' };

/** Writes the result the stand-in check prints next: every harness passing but those `changed` names. */
function checkPrints(changed: Partial<Record<'claude' | 'antigravity' | 'codex', PrintedHarness>> = {}): void {
  fs.writeFileSync(CHECK_RESULT, JSON.stringify({ claude: PASSING, antigravity: PASSING, codex: PASSING, ...changed }));
}
checkPrints();

/** The number of times the check script ran. */
function checkRuns(): number {
  return fs.existsSync(CHECK_LOG) ? fs.readFileSync(CHECK_LOG, 'utf8').split('\n').filter((line) => line !== '').length : 0;
}

/** The line of the own variant `quick` that `promote-mission-idea-to-delivery` gains from the own recipe file. */
const QUICK_LINE = 'agy -p "/gurita:promote-mission-idea-to-delivery --idea <idea path>" --model "gemini-4-argon" --effort low;';
fs.mkdirSync(path.join(process.env.HOME, '.gurita'));
/** The line of the own variant `quick` that `discuss-new-mission-idea` gains from the own recipe file. */
const QUICK_IDEA_LINE = 'agy -i "/gurita:discuss-new-mission-idea <idea description>" --model "gemini-4-argon" --effort low; # interactive';
fs.writeFileSync(
  path.join(process.env.HOME, '.gurita', 'recipes.md'),
  `### promote-mission-idea-to-delivery\n\n#### quick\n\`\`\`\n${QUICK_LINE}\n\`\`\`\n\n### discuss-new-mission-idea\n\n#### quick\n\`\`\`\n${QUICK_IDEA_LINE}\n\`\`\`\n`,
);

/** The label of the one starting row, standing above every mission row. */
const STARTING_LABELS = ['New idea'];

/** The label of the Finished missions row, standing beneath every mission row while the live read has read. */
const FINISHED_LABEL = 'Finished missions';

/** The label of the Ideas row, standing beneath every mission row and above the Finished missions row while the live read has read. */
const IDEAS_LABEL = 'Ideas';

/** The labels of the two rows with child rows, standing beneath every mission row. */
const GROUP_LABELS = [IDEAS_LABEL, FINISHED_LABEL];
const root = project();
workspace.folders = [{ uri: { fsPath: root } }];

extension.activate(context);
assert.strictEqual(treeViews.length, 1, 'activation creates one tree view');
const { provider, view } = treeViews[0];
let redraws = 0;
provider.onDidChangeTreeData(() => {
  redraws++;
});

/** The tree items of the view's root, as the editor draws them on resolving it. */
function items(): StubTreeItem[] {
  return provider.getChildren().map((row) => provider.getTreeItem(row));
}

function item(label: string): StubTreeItem {
  const found = items().find((each) => each.label === label);
  assert.ok(found !== undefined, `no row labelled ${label}`);
  return found;
}

/** The icon the project keeps for the mission or the idea whose row is `row`, told by the row's id: the one it shows while idle. */
function keptIcon(row: StubTreeItem): string {
  const id = row.id ?? '';
  const { missions, ideas } = storedIcons(context.workspaceState);
  const prefix = `${missionTree.IDEAS_ID}.`;
  const icon = id.startsWith(prefix) ? ideas[id.slice(prefix.length)] : missions[id];
  assert.ok(icon !== undefined, `an icon is kept for ${id}`);
  return icon;
}

test("the tree is created under the manifest's view id, and nothing is read before the view's first resolution, which starts the session's read", async () => {
  assert.strictEqual(treeViews[0].id, missionTree.MISSIONS_VIEW);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(watchers.length, 0, 'no file is watched before the view is resolved');
  assert.strictEqual(redraws, 0, 'no read is kept before the view is resolved');
  assert.strictEqual(checkRuns(), 0, 'the harness check does not run before the view is resolved');
  assert.deepStrictEqual(
    items().map((each) => each.label),
    STARTING_LABELS,
    'the first resolution draws the one starting row and no mission row until the read settles',
  );
  await until(() => redraws > 0, 'the first read redraws the tree');
  assert.strictEqual(documentWatchers().length, 1, 'the first read that succeeds watches the mission documents');
  await until(() => checkRuns() === 1, "the view's first resolution runs the harness check in the background");
  assert.deepStrictEqual(
    items().map((each) => each.label),
    [...STARTING_LABELS, 'Alpha mission', 'Beta mission', 'Gamma mission', 'Delta mission', ...GROUP_LABELS],
    'one row per live mission, in the order the live read prints them, beneath the one starting row, and the Ideas and Finished missions rows beneath them',
  );
  for (const row of provider.getChildren()) {
    if (!GROUP_LABELS.includes(provider.getTreeItem(row).label)) {
      assert.deepStrictEqual(provider.getChildren(row), [], 'no row but the Ideas and the Finished missions rows has child rows');
    }
  }
});

test("each row is a leaf labelled with the title, described by the short step name and both counts, with the path, the directory it will hold, and five facts in full in its tooltip, its click running the open-mission command with its path", () => {
  const alpha = item('Alpha mission');
  assert.strictEqual(alpha.collapsibleState, stub.TreeItemCollapsibleState.None);
  assert.deepStrictEqual(alpha.command, { command: missionTree.OPEN_MISSION_COMMAND, title: 'Open Mission', arguments: [ALPHA] });
  assert.strictEqual(alpha.id, ALPHA);
  assert.strictEqual(alpha.description, 'Review · 2 Q · 0 T');
  assert.strictEqual(
    alpha.tooltip,
    ['Alpha mission', ALPHA, 'Will hold lib/ once started', 'Next step: First review round', 'Open questions: 2', 'Remaining tasks: 0', 'Run: not going'].join('\n'),
  );
  assert.strictEqual(alpha.iconPath?.id, keptIcon(alpha));
  assert.strictEqual(item('Beta mission').description, 'Execute · 0 Q · 1 T');
});

test("a click on a mission's row opens that mission's own window in the editor area, a second click revealing it, and several missions' windows open at once", async () => {
  const open = commands.get(missionTree.OPEN_MISSION_COMMAND);
  assert.ok(open !== undefined, 'activation registers the open-mission command');
  const count = webviewPanels.length;
  const click = (label: string) => {
    const row = item(label);
    assert.ok(row.command !== undefined);
    commands.get(row.command.command)?.(...(row.command.arguments ?? []));
  };
  click('Alpha mission');
  assert.deepStrictEqual(
    webviewPanels.slice(count).map((each) => [each.viewType, each.title]),
    [[pane.MISSION_VIEW_TYPE, 'Alpha mission']],
    "the click opens one window of the mission view type, titled with the mission's title",
  );
  click('Beta mission');
  assert.deepStrictEqual(
    webviewPanels.slice(count).map((each) => each.title),
    ['Alpha mission', 'Beta mission'],
    "another mission's click opens a window of its own beside the first",
  );
  click('Alpha mission');
  assert.strictEqual(webviewPanels.length, count + 2, 'a click for a mission whose window is open creates no second window');
  assert.strictEqual(webviewPanels[count].reveals, 1, 'it reveals the open window');
  assert.strictEqual(webviewPanels[count + 1].reveals, 0);
  assert.deepStrictEqual(pane.openMissionWindows(), [ALPHA, BETA]);
  const before = terminals.length;
  nextPick = undefined;
  await open?.();
  await open?.(42);
  assert.strictEqual(quickPicks.length, 2, 'the command run without a mission path opens a QuickPick instead');
  assert.strictEqual(webviewPanels.length, count + 2, 'and a dismissed QuickPick opens nothing');
  assert.strictEqual(terminals.length, before, 'and a click starts no run');
  quickPicks.length = 0;
});

test('the Command Palette\'s Open Mission… lists the live missions in a QuickPick and opens or reveals the picked one\'s window', async () => {
  const open = commands.get(missionTree.OPEN_MISSION_COMMAND);
  assert.ok(open !== undefined);
  const count = webviewPanels.length;
  const before = terminals.length;
  nextPick = 'Gamma mission';
  await open();
  assert.strictEqual(quickPicks.length, 1, 'run with no mission path, as the Command Palette runs it, the command opens one QuickPick');
  assert.deepStrictEqual(
    quickPicks[0].items.map((each) => [each.label, each.description]),
    [
      ['Alpha mission', ALPHA],
      ['Beta mission', BETA],
      ['Gamma mission', GAMMA],
      ['Delta mission', DELTA],
    ],
    'it lists every live mission in the order the live read prints them, labelled by title and described by path',
  );
  assert.strictEqual(quickPicks[0].options.title, missionTree.PICK_MISSION_TITLE);
  assert.deepStrictEqual(
    webviewPanels.slice(count).map((each) => [each.viewType, each.title]),
    [[pane.MISSION_VIEW_TYPE, 'Gamma mission']],
    "the pick opens the picked mission's own window",
  );
  assert.ok(pane.openMissionWindows().includes(GAMMA));
  nextPick = 'Alpha mission';
  const alpha = webviewPanels.find((each) => each.viewType === pane.MISSION_VIEW_TYPE && each.title === 'Alpha mission');
  assert.ok(alpha !== undefined, "Alpha mission's window is open");
  const reveals = alpha.reveals;
  await open();
  assert.strictEqual(webviewPanels.length, count + 1, 'picking a mission whose window is open creates no second window');
  assert.strictEqual(alpha.reveals, reveals + 1, 'it reveals the open window');
  assert.strictEqual(terminals.length, before, 'and the command starts no run');
  nextPick = undefined;
  quickPicks.length = 0;
});

test('with no mission live or while the live read fails, Open Mission… opens no QuickPick and says so in a notification', async () => {
  const open = commands.get(missionTree.OPEN_MISSION_COMMAND);
  const refresh = commands.get(missionTree.REFRESH_COMMAND);
  assert.ok(open !== undefined && refresh !== undefined);
  const count = webviewPanels.length;
  workspace.folders = [{ uri: { fsPath: emptyProject() } }];
  refresh();
  await until(() => view.message === missionTree.NO_MISSION_MESSAGE, 'the read lists no mission');
  notices.length = 0;
  await open();
  assert.deepStrictEqual(notices, [missionTree.NO_MISSION_MESSAGE], 'with no mission live it says so');
  workspace.folders = undefined;
  refresh();
  await until(() => view.message !== missionTree.NO_MISSION_MESSAGE, 'the read fails');
  errors.length = 0;
  await open();
  assert.deepStrictEqual(errors, [`${missionTree.FAILURE_MESSAGE} No folder is open in this window.`], 'while the read fails it says so with the cause');
  assert.strictEqual(quickPicks.length, 0, 'no QuickPick opens in either state');
  assert.strictEqual(webviewPanels.length, count, 'and no window opens');
  workspace.folders = [{ uri: { fsPath: root } }];
  refresh();
  await until(() => view.message === undefined && items().some((each) => each.label === 'Alpha mission'), 'the read with missions is drawn again');
  notices.length = 0;
  errors.length = 0;
});

test('a step or count that could not be read shows the placeholder in its own slot, with the cause in the hover text and no other icon', () => {
  const gamma = item('Gamma mission');
  assert.strictEqual(gamma.description, '? · ? Q · 0 T');
  assert.ok(gamma.tooltip?.includes(`\nNext step: not read (${GAMMA}open_questions.xml is missing)\n`), gamma.tooltip);
  assert.ok(gamma.tooltip?.includes(`\nOpen questions: not read (${GAMMA}open_questions.xml is missing)\n`), gamma.tooltip);
  assert.strictEqual(gamma.iconPath?.id, keptIcon(gamma));
  const delta = item('Delta mission');
  assert.strictEqual(delta.description, '? · 0 Q · ? T');
  assert.ok(delta.tooltip?.includes(`\nRemaining tasks: not read (${DELTA}TASKS_TODO.md does not parse: `), delta.tooltip);
  assert.ok(delta.tooltip?.includes(`\nNext step: not read (${DELTA}TASKS_TODO.md does not parse: `), delta.tooltip);
  assert.strictEqual(delta.iconPath?.id, keptIcon(delta));
});

test("a run's start and end each redraw the tree, its mission's row spinning while it goes", async () => {
  const before = redraws;
  runs.startChain(context, root, ALPHA, 'review', ['echo review'], { path: ALPHA });
  assert.strictEqual(redraws, before + 1, "the run's start redraws the tree");
  assert.strictEqual(item('Alpha mission').iconPath?.id, missionTree.RUNNING_ICON);
  assert.ok(item('Alpha mission').tooltip?.endsWith('\nRun: going'));
  assert.strictEqual(item('Beta mission').iconPath?.id, keptIcon(item('Beta mission')), "another mission's row stays steady");
  assert.ok(closeTerminal !== undefined);
  closeTerminal(terminals[terminals.length - 1]);
  assert.strictEqual(redraws, before + 2, "the run's end redraws the tree");
  assert.strictEqual(item('Alpha mission').iconPath?.id, keptIcon(item('Alpha mission')));
  await until(() => redraws >= before + 3, "the re-read after the run's end redraws the tree");
});

test("while a run goes the mission's row names the step its recipe declares, and the step its documents and review commits choose once it ends", async () => {
  assert.strictEqual(item('Alpha mission').description, 'Review · 2 Q · 0 T');
  const before = redraws;
  runs.startChain(context, root, ALPHA, 'Approve picks and review again', ['echo review'], { path: ALPHA });
  assert.strictEqual(redraws, before + 1, "the run's start redraws the tree");
  assert.strictEqual(item('Alpha mission').description, 'Review 2+ · 2 Q · 0 T', "the shipped recipe's stage is the row's step");
  assert.ok(item('Alpha mission').tooltip?.includes('\nNext step: Additional review round\n'));
  assert.strictEqual(item('Beta mission').description, 'Execute · 0 Q · 1 T', "another mission's row keeps its own step");
  assert.ok(closeTerminal !== undefined);
  closeTerminal(terminals[terminals.length - 1]);
  assert.strictEqual(item('Alpha mission').description, 'Review · 2 Q · 0 T', "the run's end gives the step back to the review commit count");
  await until(() => redraws >= before + 3, "the re-read after the run's end redraws the tree");

  runs.startChain(context, root, ALPHA, 'review', ['echo review'], { path: ALPHA });
  assert.strictEqual(item('Alpha mission').description, 'Review · 2 Q · 0 T', 'a run whose recipe declares no step leaves the chosen one');
  closeTerminal(terminals[terminals.length - 1]);
  await until(() => redraws >= before + 6, "the re-read after the second run's end redraws the tree");
});

test('a burst of file events and the refresh command each re-read and redraw the tree', async () => {
  fs.writeFileSync(path.join(root, BETA, 'TASKS_TODO.md'), '# TASKS TODO\n\n## Build it\n\nBuild it.\n\n---\n\n## Test it\n\nTest it.\n\n---\n');
  const before = redraws;
  for (const listener of documentWatchers()[0].listeners.change) {
    listener({ fsPath: path.join(root, BETA, 'TASKS_TODO.md') });
  }
  await until(() => redraws > before && item('Beta mission').description === 'Execute · 0 Q · 2 T', 'the burst redraws the row');
  fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), '<open-questions/>\n');
  const again = redraws;
  const refresh = commands.get(missionTree.REFRESH_COMMAND);
  assert.ok(refresh !== undefined);
  refresh();
  await until(() => redraws > again, 'the refresh redraws the tree');
  assert.strictEqual(item('Alpha mission').description, 'Review · 0 Q · 0 T');
});

test("the session's read holds the project's ideas, and an idea made, changed, or removed, its whole directory too, is re-read and the tree redrawn", async () => {
  const ideas = () => {
    const read = pane.sessionRead();
    assert.ok(read.state === 'read' && read.ideas.state === 'read', JSON.stringify(read));
    return read.ideas.ideas.map((each) => [each.path, each.title, each.state]);
  };
  const ideaWatchers = watchers.filter((each) => each.pattern === IDEAS_WATCHED_PATTERN);
  assert.strictEqual(ideaWatchers.length, documentWatchers().length, 'the ideas are watched beside the mission documents');
  assert.deepStrictEqual(ideas(), [], 'the project holds no idea yet');
  const fire = async (kind: keyof StubWatcher['listeners'], file: string, what: string) => {
    const before = redraws;
    for (const listener of ideaWatchers[ideaWatchers.length - 1].listeners[kind]) {
      listener({ fsPath: path.join(root, file) });
    }
    await until(() => redraws > before, what);
  };
  const guide = 'ideas/guide/';
  const file = path.join(root, guide, 'idea.md');

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '# A guide\n\n## Goal\n\nA goal.\n');
  await fire('create', `${guide}idea.md`, 'an idea made redraws the tree');
  assert.deepStrictEqual(ideas(), [[guide, 'A guide', { state: 'no-review' }]]);

  fs.writeFileSync(file, '## Goal\n\nA goal.\n\n## Open questions\n\n### Who reads it\n\nWho?\n');
  await fire('change', `${guide}idea.md`, 'an idea changed redraws the tree');
  assert.deepStrictEqual(ideas(), [[guide, guide, { state: 'no-review' }]]);

  // A review committed outside the extension's runs is read by the full re-read a commit, or Refresh, asks for.
  commit(root, `Idea-review: ${guide}`, {});
  const before = redraws;
  commands.get(missionTree.REFRESH_COMMAND)?.();
  await until(() => redraws > before, 'the refresh redraws the tree');
  assert.deepStrictEqual(ideas(), [[guide, guide, { state: 'open-questions', count: 1 }]]);

  // The editor tells the removal of a whole directory by that directory alone.
  fs.rmSync(path.join(root, 'ideas'), { recursive: true });
  await fire('delete', 'ideas/guide', 'an idea removed redraws the tree');
  assert.deepStrictEqual(ideas(), []);
  commit(root, 'Remove the idea', {});
});

test("every re-read keeps each live mission's and idea's colour and icon in the project's storage, an idea's own re-read too, dropping them once the idea is gone and leaving all as they stand while the read fails", async () => {
  const colours = () => storedColours(context.workspaceState);
  const icons = () => storedIcons(context.workspaceState);
  const read = pane.sessionRead();
  assert.ok(read.state === 'read');
  const live = read.missions.map((each) => each.mission.path);
  const before = colours();
  assert.deepStrictEqual(Object.keys(before.missions).sort(), [...live].sort(), 'every live mission carries a colour');
  assert.strictEqual(new Set(Object.values(before.missions)).size, live.length, 'and no two the same while one is free');
  assert.deepStrictEqual(before.ideas, {});
  const iconsBefore = icons();
  assert.deepStrictEqual(Object.keys(iconsBefore.missions).sort(), [...live].sort(), 'every live mission carries an icon');
  assert.strictEqual(new Set(Object.values(iconsBefore.missions)).size, live.length, 'and no two the same');
  assert.deepStrictEqual(iconsBefore.ideas, {});

  const fire = async (kind: keyof StubWatcher['listeners'], file: string) => {
    const drawn = redraws;
    const ideaWatchers = watchers.filter((each) => each.pattern === IDEAS_WATCHED_PATTERN);
    for (const listener of ideaWatchers[ideaWatchers.length - 1].listeners[kind]) {
      listener({ fsPath: path.join(root, file) });
    }
    await until(() => redraws > drawn, `the ${kind} event redraws the tree`);
  };
  fs.mkdirSync(path.join(root, 'ideas', 'tint'), { recursive: true });
  fs.writeFileSync(path.join(root, 'ideas', 'tint', 'idea.md'), '# Tint\n\n## Goal\n\nA goal.\n');
  await fire('create', 'ideas/tint/idea.md');
  const made = colours();
  assert.deepStrictEqual(made.missions, before.missions, "the missions' colours hold");
  assert.ok(!Object.values(before.missions).includes(made.ideas['ideas/tint/']), 'the idea gets a colour no mission carries');
  const iconsMade = icons();
  assert.deepStrictEqual(iconsMade.missions, iconsBefore.missions, "the missions' icons hold");
  assert.ok(iconsMade.ideas['ideas/tint/'] !== undefined, 'the idea gets an icon');
  assert.ok(!Object.values(iconsBefore.missions).includes(iconsMade.ideas['ideas/tint/']), 'one no mission carries');

  workspace.folders = undefined;
  let drawn = redraws;
  commands.get(missionTree.REFRESH_COMMAND)?.();
  await until(() => redraws > drawn, 'the failed read redraws the tree');
  assert.deepStrictEqual(colours(), made, 'a failed read drops nothing');
  assert.deepStrictEqual(icons(), iconsMade, 'nor any icon');
  workspace.folders = [{ uri: { fsPath: root } }];
  drawn = redraws;
  commands.get(missionTree.REFRESH_COMMAND)?.();
  await until(() => redraws > drawn && pane.sessionRead().state === 'read', 'the next read redraws the tree');
  assert.deepStrictEqual(colours(), made);
  assert.deepStrictEqual(icons(), iconsMade);

  fs.rmSync(path.join(root, 'ideas'), { recursive: true });
  await fire('delete', 'ideas/tint');
  assert.deepStrictEqual(colours(), before);
  assert.deepStrictEqual(icons(), iconsBefore);
});

test('the view shows no mission live and a failed read through its message with no row, and a read with missions clears it', async () => {
  assert.strictEqual(view.message, undefined, 'a read with missions shows no message');
  const empty = emptyProject();
  const refresh = commands.get(missionTree.REFRESH_COMMAND);
  assert.ok(refresh !== undefined);
  workspace.folders = [{ uri: { fsPath: empty } }];
  refresh();
  await until(() => view.message === missionTree.NO_MISSION_MESSAGE, 'the view shows that no mission is live');
  assert.strictEqual(view.message, 'No mission is live.');
  assert.deepStrictEqual(items().map((each) => each.label), [...STARTING_LABELS, ...GROUP_LABELS], 'no mission row is drawn with no mission live');
  workspace.folders = undefined;
  refresh();
  await until(() => view.message !== missionTree.NO_MISSION_MESSAGE, 'the view shows the failed read');
  assert.strictEqual(view.message, 'The live missions could not be read. No folder is open in this window.');
  assert.deepStrictEqual(items().map((each) => each.label), STARTING_LABELS, 'no mission row is drawn while the read fails');
  workspace.folders = [{ uri: { fsPath: root } }];
  refresh();
  await until(() => view.message === undefined, 'a read with missions clears the message');
  assert.deepStrictEqual(
    items().map((each) => each.label),
    [...STARTING_LABELS, 'Alpha mission', 'Beta mission', 'Gamma mission', 'Delta mission', ...GROUP_LABELS],
  );
});

test("the one starting row, New idea, is described by the remembered variant's model and effort, its hover text naming the harness, model, and effort in full above its lines", () => {
  const starting = items().filter((each) => each.contextValue === missionTree.STARTING_ROW_CONTEXT);
  assert.deepStrictEqual(starting.map((each) => each.label), ['New idea'], 'no other row starts a run of its own');
  const [row] = starting;
  assert.strictEqual(row.collapsibleState, stub.TreeItemCollapsibleState.None);
  assert.strictEqual(row.description, 'fable · xhigh', "the recipe's default stands with nothing remembered");
  assert.strictEqual(row.command?.command, 'gurita.newMission');
  assert.ok(row.tooltip?.startsWith('New idea\nAction: discuss-new-mission-idea\nVariant: fable xhigh\nClaude Code · fable · xhigh\nclaude '), row.tooltip);
  assert.notStrictEqual(item('Alpha mission').contextValue, missionTree.STARTING_ROW_CONTEXT, 'a mission row offers no variant action');
});

test('a click on New idea asks for the idea alone, in the input panel, and runs the variant its row shows, held under nothing, and a panel closed starts nothing', async () => {
  item('New idea');
  const before = terminals.length;
  const panelsBefore = webviewPanels.length;
  inputPrompts.length = 0;
  inputAnswers.push(undefined);
  await commands.get('gurita.newMission')?.();
  assert.strictEqual(terminals.length, before, 'an idea panel closed starts nothing');
  assert.deepStrictEqual(
    webviewPanels.slice(panelsBefore).map((each) => [each.viewType, each.title]),
    [['gurita.input', 'Gurita: Idea']],
    'the idea is asked for in the input panel',
  );
  assert.strictEqual(inputPrompts.length, 1, 'and nothing else is asked for');

  inputAnswers.push('Ship it.');
  await commands.get('gurita.newMission')?.();
  assert.strictEqual(terminals.length, before + 1, 'one run starts');
  const run = terminals[before];
  assert.strictEqual(run.name, 'Gurita: discuss-new-mission-idea', 'the run belongs to no mission and no idea');
  assert.ok(!run.options.shellArgs?.includes('--end-file'), 'and is handed no end file');
  assert.strictEqual(run.options.cwd, root, 'the run starts at the project root');
  assert.ok(run.options.shellArgs?.some((arg) => arg.startsWith('claude "/gurita:discuss-new-mission-idea') && arg.includes('"fable"')), String(run.options.shellArgs));
  assert.strictEqual(run.options.env?.GURITA_IDEA_DESCRIPTION, 'Ship it.');
  closeTerminal?.(run);
});

test("a QuickPick pick changes the remembered variant and the row's description without starting a run, and a dismissed one changes nothing", async () => {
  const row = provider.getChildren().find((each) => provider.getTreeItem(each).label === 'New idea');
  assert.ok(row !== undefined);
  const before = terminals.length;
  const redrawn = redraws;
  nextPick = undefined;
  await commands.get(missionTree.PICK_VARIANT_COMMAND)?.(row);
  assert.strictEqual(quickPicks.length, 1, 'the action opens one QuickPick');
  assert.deepStrictEqual(
    quickPicks[0].items.map((each) => [each.label, each.description, each.detail]),
    [
      ['fable xhigh', 'Claude Code · fable · xhigh', 'Selected'],
      ['quick', 'Antigravity · gemini-4-argon · low', undefined],
    ],
    "the QuickPick offers the recipe's variants, the one selected marked",
  );
  assert.strictEqual(quickPicks[0].options.title, 'discuss-new-mission-idea');
  assert.strictEqual(stored.get(selections.PROJECT_SELECTIONS_KEY), undefined, 'a dismissed QuickPick remembers nothing');
  assert.strictEqual(item('New idea').description, 'fable · xhigh');

  nextPick = 'quick';
  await commands.get(missionTree.PICK_VARIANT_COMMAND)?.(row);
  assert.deepStrictEqual(stored.get(selections.PROJECT_SELECTIONS_KEY), { 'discuss-new-mission-idea': 'quick' }, 'the pick is remembered once per project');
  assert.ok(redraws > redrawn, 'the pick redraws the tree');
  assert.strictEqual(item('New idea').description, 'gemini-4-argon · low');
  assert.ok(item('New idea').tooltip?.endsWith(`\nVariant: quick\nAntigravity · gemini-4-argon · low\n${QUICK_IDEA_LINE}`), item('New idea').tooltip);
  assert.strictEqual(terminals.length, before, 'a pick starts no run');
  nextPick = undefined;
  await commands.get(missionTree.PICK_VARIANT_COMMAND)?.(row);
  assert.deepStrictEqual(quickPicks[2].items.map((each) => each.detail), [undefined, 'Selected'], 'the next QuickPick marks the variant picked');
  stored.delete(selections.PROJECT_SELECTIONS_KEY);
});

test('a row describes a variant whose lines carry neither model nor effort by its name, and one with no variant to run by why', () => {
  const offered = { state: 'offered' as const, recipe: 'r', variants: [{ name: 'plain', lines: ['echo hi'] }], selected: 0 };
  const plain = startingRows.startingRow('discussGoal', 'New idea', offered);
  assert.strictEqual(plain.description, 'plain');
  assert.strictEqual(plain.tooltip, 'New idea\nAction: r\nVariant: plain\necho hi', 'lines carrying none of the three add no line to the hover text');
  const bare = { state: 'offered' as const, recipe: 'r', variants: [{ name: 'bare', lines: ['codex exec "y"'] }], selected: 0 };
  const bareRow = startingRows.startingRow('discussGoal', 'New idea', bare);
  assert.strictEqual(bareRow.description, 'bare', 'a harness alone leaves the row described by the variant name');
  assert.strictEqual(bareRow.tooltip, 'New idea\nAction: r\nVariant: bare\nCodex\ncodex exec "y"', 'while the hover text still names the harness');
  const mixedLines = ['claude -p "x" --model a --effort high;', 'codex exec -m b "y"'];
  assert.strictEqual(startingRows.variantValues(mixedLines), 'Claude Code, Codex · a, b · high');
  assert.strictEqual(startingRows.modelAndEffort(mixedLines), 'a, b · high');
  assert.strictEqual(startingRows.modelAndEffort(['codex exec -m b "y"']), 'b', 'a model alone is the whole description');
  const mixed = startingRows.startingRow('discussGoal', 'New idea', { state: 'offered', recipe: 'r', variants: [{ name: 'mixed', lines: mixedLines }], selected: 0 }, 'A note.');
  assert.strictEqual(mixed.description, 'a, b · high');
  assert.strictEqual(mixed.tooltip, ['New idea', 'A note.', 'Action: r', 'Variant: mixed', 'Claude Code, Codex · a, b · high', ...mixedLines].join('\n'));
  const disabled = startingRows.startingRow('discussGoal', 'New idea', { state: 'disabled', recipe: 'r', cause: 'Every variant is off.' });
  assert.strictEqual(disabled.description, startingRows.DISABLED_DESCRIPTION);
  assert.strictEqual(disabled.tooltip, 'New idea\nEvery variant is off.');
  const refused = startingRows.startingRow('discussGoal', 'New idea', { state: 'refused', cause: 'No action is named r.' });
  assert.strictEqual(refused.description, startingRows.REFUSED_DESCRIPTION);
});

test("the manifest contributes the activity-bar container with the tracked icon, holding the one side-bar view", () => {
  const extensionRoot = path.join(__dirname, '..', '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, 'package.json'), 'utf8'));
  assert.deepStrictEqual(manifest.contributes.viewsContainers, {
    activitybar: [{ id: 'gurita', title: 'Gurita', icon: 'media/activity-bar.svg' }],
  });
  assert.deepStrictEqual(manifest.contributes.views, { gurita: [{ id: missionTree.MISSIONS_VIEW, name: 'Missions' }] });
  assert.ok(manifest.activationEvents.includes(`onView:${missionTree.MISSIONS_VIEW}`));
  assert.ok(fs.statSync(path.join(extensionRoot, 'media', 'activity-bar.svg')).isFile(), 'the container names a tracked icon file');
});

test('the manifest contributes no pane command and offers Refresh Missions, Settings, Queue, New idea, Open Mission…, and Open Idea… alone in the Command Palette, at all times', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const contributed = manifest.contributes.commands.map((each: { command: string }) => each.command);
  assert.ok(contributed.includes(missionTree.OPEN_MISSION_COMMAND), 'the open-mission command is contributed');
  assert.ok(!contributed.includes('gurita.openMissionPane'), 'the pane command is removed');
  assert.ok(!manifest.activationEvents.some((event: string) => event.includes('openMissionPane')), 'and so is its activation event');
  const hidden = new Set(
    manifest.contributes.menus.commandPalette.map((entry: { command: string }) => entry.command),
  );
  assert.ok(manifest.contributes.menus.commandPalette.every((entry: { when: string }) => entry.when === 'false'), 'every Command Palette entry hides its command outright');
  assert.deepStrictEqual(
    manifest.contributes.commands
      .filter((each: { command: string }) => !hidden.has(each.command))
      .map((each: { command: string; category: string; title: string }) => [each.command, `${each.category}: ${each.title}`]),
    [
      [missionTree.REFRESH_COMMAND, 'Gurita: Refresh Missions'],
      [settingsWindow.SETTINGS_COMMAND, 'Gurita: Settings'],
      ['gurita.openQueue', 'Gurita: Queue'],
      [missionTree.STARTING_COMMANDS.discussGoal, 'Gurita: New idea'],
      [missionTree.OPEN_MISSION_COMMAND, 'Gurita: Open Mission…'],
      [ideaWindow.OPEN_IDEA_COMMAND, 'Gurita: Open Idea…'],
    ],
    'exactly these six carry no Command Palette entry, so they are always offered, and every other contributed command is hidden',
  );
});

test("the manifest titles the starting row's command New idea and holds no command that defines a mission, nor does the extension register one", () => {
  const text = fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8');
  const manifest = JSON.parse(text);
  const starting = manifest.contributes.commands.find((each: { command: string }) => each.command === missionTree.STARTING_COMMANDS.discussGoal);
  assert.strictEqual(starting.title, 'New idea');
  assert.ok(!/defineMission|Define Mission|New Mission/i.test(text), 'neither the removed command nor the old title is named anywhere');
  assert.deepStrictEqual(Object.values(missionTree.STARTING_COMMANDS), ['gurita.bootstrapWorkflow', 'gurita.newMission']);
  assert.ok(!commands.has('gurita.defineMission'), 'the removed command is not registered');
});

test("the manifest offers the variant action inline and in the context menu of the starting row, and hides the action and the bootstrap offer's command from the Command Palette", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const hidden = [
    missionTree.STARTING_COMMANDS.bootstrap,
    missionTree.PICK_VARIANT_COMMAND,
  ];
  const contributed = manifest.contributes.commands.map((each: { command: string }) => each.command);
  for (const command of hidden) {
    assert.ok(contributed.includes(command), `${command} is contributed`);
    assert.ok(
      manifest.contributes.menus.commandPalette.some((entry: { command: string; when: string }) => entry.command === command && entry.when === 'false'),
      `${command} is hidden from the Command Palette`,
    );
  }
  const pick = manifest.contributes.commands.find((each: { command: string }) => each.command === missionTree.PICK_VARIANT_COMMAND);
  assert.match(pick.icon, /^\$\([a-z-]+\)$/, 'the action has an icon');
  const entries = manifest.contributes.menus['view/item/context'].filter(
    (entry: { command: string }) => entry.command === missionTree.PICK_VARIANT_COMMAND,
  );
  const when = `view == ${missionTree.MISSIONS_VIEW} && viewItem == ${missionTree.STARTING_ROW_CONTEXT}`;
  assert.ok(entries.some((entry: { when: string; group?: string }) => entry.when === when && entry.group === 'inline'), 'offered inline');
  assert.ok(entries.some((entry: { when: string; group?: string }) => entry.when === when && entry.group !== 'inline'), 'offered in the context menu');
});

/** The row element of the live mission labelled `label`, as the editor hands it to a context-menu command. */
function missionElement(label: string): unknown {
  const found = provider.getChildren().find((row) => provider.getTreeItem(row).label === label);
  assert.ok(found !== undefined, `no row labelled ${label}`);
  return found;
}

test("a mission row carries the context value of its context menu, which the starting row does not", () => {
  for (const label of ['Alpha mission', 'Beta mission', 'Gamma mission', 'Delta mission']) {
    assert.strictEqual(item(label).contextValue, missionTree.MISSION_ROW_CONTEXT);
  }
  for (const label of STARTING_LABELS) {
    assert.strictEqual(item(label).contextValue, missionTree.STARTING_ROW_CONTEXT);
  }
  assert.notStrictEqual(missionTree.MISSION_ROW_CONTEXT, missionTree.STARTING_ROW_CONTEXT);
});

test("the context menu's open entries open the mission's requirements.md and TASKS_TODO.md, a file that cannot be opened told in an error notification", async () => {
  shownDocuments.length = 0;
  await commands.get(missionTree.OPEN_REQUIREMENTS_COMMAND)?.(missionElement('Alpha mission'));
  await commands.get(missionTree.OPEN_TASKS_COMMAND)?.(missionElement('Beta mission'));
  assert.deepStrictEqual(shownDocuments, [path.join(root, ALPHA, 'requirements.md'), path.join(root, BETA, 'TASKS_TODO.md')]);
  fs.renameSync(path.join(root, GAMMA, 'TASKS_TODO.md'), path.join(root, GAMMA, 'moved.md'));
  try {
    const before = errors.length;
    await commands.get(missionTree.OPEN_TASKS_COMMAND)?.(missionElement('Gamma mission'));
    assert.strictEqual(shownDocuments.length, 2, 'a missing file opens nothing');
    assert.deepStrictEqual(errors.slice(before), [
      missionTree.openFailure(`${GAMMA}TASKS_TODO.md`, `cannot open ${path.join(root, GAMMA, 'TASKS_TODO.md')}`),
    ]);
  } finally {
    fs.renameSync(path.join(root, GAMMA, 'moved.md'), path.join(root, GAMMA, 'TASKS_TODO.md'));
  }
  await commands.get(missionTree.OPEN_REQUIREMENTS_COMMAND)?.(missionElement('New idea'));
  await commands.get(missionTree.OPEN_REQUIREMENTS_COMMAND)?.();
  assert.strictEqual(shownDocuments.length, 2, 'run with no mission row, the command opens nothing');
});

test("the context menu's reveal entry selects the mission's directory in the Explorer through the editor's own command", async () => {
  executed.length = 0;
  await commands.get(missionTree.REVEAL_MISSION_COMMAND)?.(missionElement('Alpha mission'));
  assert.deepStrictEqual(executed, [{ id: missionTree.REVEAL_IN_EXPLORER, args: [{ fsPath: path.join(root, 'lib', 'mission_alpha') }] }]);
  await commands.get(missionTree.REVEAL_MISSION_COMMAND)?.(missionElement('New idea'));
  assert.strictEqual(executed.length, 1, 'run with no mission row, the command reveals nothing');
});

test("the context menu's copy entry puts the mission's path on the clipboard as the live read prints it, trailing slash included", async () => {
  clipboardText = undefined;
  await commands.get(missionTree.COPY_MISSION_PATH_COMMAND)?.(missionElement('Alpha mission'));
  assert.strictEqual(clipboardText, ALPHA);
  await commands.get(missionTree.COPY_MISSION_PATH_COMMAND)?.(missionElement('Beta mission'));
  assert.strictEqual(clipboardText, BETA);
  await commands.get(missionTree.COPY_MISSION_PATH_COMMAND)?.(missionElement('New idea'));
  assert.strictEqual(clipboardText, BETA, 'run with no mission row, the command copies nothing');
});

test("the manifest offers the four entries in the mission rows' context menu, in order, and hides their commands from the Command Palette", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const ordered = [
    [missionTree.OPEN_REQUIREMENTS_COMMAND, 'Open requirements.md'],
    [missionTree.OPEN_TASKS_COMMAND, 'Open TASKS_TODO.md'],
    [missionTree.REVEAL_MISSION_COMMAND, 'Reveal in Explorer View'],
    [missionTree.COPY_MISSION_PATH_COMMAND, 'Copy Mission Path'],
  ];
  const when = `view == ${missionTree.MISSIONS_VIEW} && viewItem == ${missionTree.MISSION_ROW_CONTEXT}`;
  const entries: { command: string; when: string; group?: string }[] = manifest.contributes.menus['view/item/context'].filter(
    (entry: { when: string }) => entry.when === when,
  );
  assert.deepStrictEqual(
    entries.map((entry) => entry.command),
    ordered.map(([command]) => command),
    'the mission rows offer exactly the four entries',
  );
  const groups = entries.map((entry) => entry.group ?? '');
  assert.ok(groups.every((group) => group !== '' && group !== 'inline'), 'each stands in the context menu, none inline');
  assert.deepStrictEqual([...groups].sort(), groups, 'in the order open, open, reveal, copy');
  for (const [command, title] of ordered) {
    const contributed = manifest.contributes.commands.find((each: { command: string }) => each.command === command);
    assert.ok(contributed !== undefined, `${command} is contributed`);
    assert.strictEqual(contributed.title, title);
    assert.ok(
      manifest.contributes.menus.commandPalette.some((entry: { command: string; when: string }) => entry.command === command && entry.when === 'false'),
      `${command} is hidden from the Command Palette`,
    );
  }
});

test('the refresh command re-reads the live missions, a mission defined since the last read gaining its row and one finished since losing it', async () => {
  const refresh = commands.get(missionTree.REFRESH_COMMAND);
  assert.ok(refresh !== undefined, 'activation registers the refresh command');
  const EPSILON = 'web/mission_epsilon/';
  commit(root, `Mission-definition: ${EPSILON}`, {
    [`${EPSILON}requirements.md`]: '# Epsilon mission\n\n## Goal\n\nA goal.\n',
    [`${EPSILON}open_questions.xml`]: '<open-questions/>\n',
    [`${EPSILON}TASKS_TODO.md`]: '# TASKS TODO\n',
  });
  const before = redraws;
  refresh();
  await until(() => redraws > before && items().some((each) => each.label === 'Epsilon mission'), 'the refresh draws the new mission');
  assert.deepStrictEqual(
    items().map((each) => each.label),
    [...STARTING_LABELS, 'Alpha mission', 'Beta mission', 'Gamma mission', 'Delta mission', 'Epsilon mission', ...GROUP_LABELS],
    'the fresh read of the live missions is drawn, in the order it prints them',
  );
  git(root, 'rm', '-r', '-q', EPSILON);
  git(root, 'commit', '-q', '-m', `Mission-finish: ${EPSILON}`);
  const again = redraws;
  refresh();
  await until(() => redraws > again && !items().some((each) => each.label === 'Epsilon mission'), 'the refresh drops the finished mission');
  assert.deepStrictEqual(
    items().map((each) => each.label),
    [...STARTING_LABELS, 'Alpha mission', 'Beta mission', 'Gamma mission', 'Delta mission', ...GROUP_LABELS],
  );
});

/** The Finished missions row of the view's root, as the provider holds it. */
function finishedGroup(): unknown {
  const row = provider.getChildren().find((each) => provider.getTreeItem(each).label === FINISHED_LABEL);
  assert.ok(row !== undefined, 'the Finished missions row stands');
  return row;
}

/** The tree items of the Finished missions row's children, as the editor draws them on expanding it. */
async function finishedItems(): Promise<StubTreeItem[]> {
  const children = (await provider.getChildren(finishedGroup())) as unknown[];
  return children.map((row) => provider.getTreeItem(row));
}

test('the Finished missions row stands collapsed beneath the mission rows and expands to every finished mission, newest first, each opening its window', async () => {
  const group = provider.getTreeItem(finishedGroup());
  assert.strictEqual(group.collapsibleState, stub.TreeItemCollapsibleState.Collapsed, 'collapsed by default');
  assert.strictEqual(group.id, missionTree.FINISHED_ID);
  assert.strictEqual(group.iconPath?.id, missionTree.FINISHED_GROUP_ICON);
  assert.strictEqual(group.command, undefined, 'a click only expands it');
  assert.strictEqual(items()[items().length - 1].label, FINISHED_LABEL, 'it stands last, beneath the mission rows');

  const EPSILON = 'web/mission_epsilon/';
  const finished: string[] = [EPSILON];
  for (let index = 1; index <= 12; index++) {
    const mission = `done/mission_zeta${index}/`;
    commit(root, `Mission-definition: ${mission}`, {
      [`${mission}requirements.md`]: `# Zeta ${index}\n\n## Goal\n\nA goal.\n`,
      [`${mission}open_questions.xml`]: '<open-questions/>\n',
      [`${mission}TASKS_TODO.md`]: '# TASKS TODO\n',
    });
    git(root, 'rm', '-r', '-q', mission);
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', `Mission-finish: ${mission}\n\nZeta ${index}\n\n- Done.`],
      { cwd: root, stdio: 'ignore', env: { ...process.env, GIT_AUTHOR_DATE: `2099-01-${String(index).padStart(2, '0')}T10:00:00` } },
    );
    finished.unshift(mission);
  }
  const children = await finishedItems();
  assert.deepStrictEqual(
    children.map((each) => each.label),
    [...Array.from({ length: 12 }, (_, index) => `Zeta ${12 - index}`), EPSILON],
    'every finished mission, newest first with no bound, one whose finish names no title labelled by its path',
  );
  assert.ok(!children.some((each) => MISSION_LABELS.includes(each.label)), 'no live mission is among them');
  const zeta = children[0];
  assert.strictEqual(zeta.collapsibleState, stub.TreeItemCollapsibleState.None);
  assert.strictEqual(zeta.description, '2099-01-12');
  assert.strictEqual(zeta.tooltip, ['Zeta 12', 'done/mission_zeta12/', 'Finished: 2099-01-12'].join('\n'));
  assert.strictEqual(zeta.iconPath?.id, missionTree.FINISHED_ICON);
  assert.deepStrictEqual(zeta.command, {
    command: missionTree.OPEN_FINISHED_COMMAND,
    title: 'Open Finished Mission',
    arguments: ['done/mission_zeta12/', 'Zeta 12'],
  });
  assert.notStrictEqual(zeta.id, item('Alpha mission').id);

  const count = webviewPanels.length;
  const before = terminals.length;
  commands.get(zeta.command.command)?.(...(zeta.command.arguments ?? []));
  assert.deepStrictEqual(
    webviewPanels.slice(count).map((each) => [each.viewType, each.title]),
    [['gurita.finishedMission', 'Zeta 12']],
    "the click opens the finished mission's window, titled with its title",
  );
  commands.get(zeta.command.command)?.(...(zeta.command.arguments ?? []));
  assert.strictEqual(webviewPanels.length, count + 1, 'a second click opens no second window');
  assert.strictEqual(webviewPanels[count].reveals, 1, 'it reveals the open one');
  commands.get(missionTree.OPEN_FINISHED_COMMAND)?.();
  assert.strictEqual(webviewPanels.length, count + 1, 'the command opens nothing without a mission path');
  assert.strictEqual(terminals.length, before, 'and starts no run');
});

test('the Finished missions row expands to one note while no mission is finished or the read fails, and stands not while the live read fails', async () => {
  const refresh = commands.get(missionTree.REFRESH_COMMAND);
  assert.ok(refresh !== undefined);
  const empty = emptyProject();
  workspace.folders = [{ uri: { fsPath: empty } }];
  refresh();
  await until(() => view.message === missionTree.NO_MISSION_MESSAGE, 'the view shows that no mission is live');
  const failed = await finishedItems();
  assert.deepStrictEqual(
    failed.map((each) => [each.label, each.collapsibleState, each.command]),
    [[missionTree.FINISHED_FAILURE_LABEL, 0, undefined]],
    'a repository with no commit yet gives the record no log to read',
  );
  assert.strictEqual(missionTree.FINISHED_FAILURE_LABEL, 'The finished missions could not be read.');
  assert.match(failed[0].tooltip ?? '', /^Error: /, "the tool's Error: line stands as its hover text");

  git(empty, 'add', 'CLAUDE.md');
  git(empty, 'commit', '-q', '-m', 'Workflow-bootstrap: missions');
  const none = await finishedItems();
  assert.deepStrictEqual(none.map((each) => [each.label, each.collapsibleState, each.command]), [[missionTree.NO_FINISHED_LABEL, 0, undefined]]);
  assert.strictEqual(missionTree.NO_FINISHED_LABEL, 'No mission is finished.');

  workspace.folders = undefined;
  refresh();
  await until(() => view.message !== missionTree.NO_MISSION_MESSAGE, 'the view shows the failed read');
  assert.ok(!items().some((each) => each.label === FINISHED_LABEL), 'no Finished missions row while the live read fails');
  workspace.folders = [{ uri: { fsPath: root } }];
  refresh();
  await until(() => view.message === undefined && items().some((each) => each.label === 'Alpha mission'), 'the read with missions is drawn again');
});

test('the manifest contributes the finished-mission command and hides it from the Command Palette', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.ok(manifest.contributes.commands.some((each: { command: string }) => each.command === missionTree.OPEN_FINISHED_COMMAND));
  assert.ok(
    manifest.contributes.menus.commandPalette.some(
      (entry: { command: string; when: string }) => entry.command === missionTree.OPEN_FINISHED_COMMAND && entry.when === 'false',
    ),
  );
});

test('the manifest contributes the refresh command, offered in the Command Palette as Gurita: Refresh Missions, and runs it from an icon action in the view title bar', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const contributed = manifest.contributes.commands.map((each: { command: string }) => each.command);
  assert.ok(!contributed.includes('gurita.refreshMissionPane'), 'the old refresh command id is removed');
  const refresh = manifest.contributes.commands.find((each: { command: string }) => each.command === missionTree.REFRESH_COMMAND);
  assert.ok(refresh !== undefined, 'the refresh command is contributed');
  assert.strictEqual(`${refresh.category}: ${refresh.title}`, 'Gurita: Refresh Missions', 'its title names missions rather than the pane');
  assert.match(refresh.icon, /^\$\([a-z-]+\)$/, 'the action has an icon');
  assert.ok(
    !manifest.contributes.menus.commandPalette.some((entry: { command: string }) => entry.command === missionTree.REFRESH_COMMAND),
    'the refresh command is not hidden from the Command Palette',
  );
  assert.deepStrictEqual(
    manifest.contributes.menus['view/title'].filter((entry: { command: string }) => entry.command === missionTree.REFRESH_COMMAND),
    [{ command: missionTree.REFRESH_COMMAND, when: `view == ${missionTree.MISSIONS_VIEW}`, group: 'navigation@1' }],
    "the view's title bar runs the same command as an icon action, first in its group",
  );
});

/** The Settings window open now, opened by its command when none is. */
function settingsPanel(): StubPanel {
  commands.get(settingsWindow.SETTINGS_COMMAND)?.();
  const found = webviewPanels.filter((each) => each.viewType === settingsWindow.SETTINGS_VIEW_TYPE);
  assert.ok(found.length > 0, 'the Settings command opens the Settings window');
  return found[found.length - 1];
}

/** Runs the harness check afresh as the Settings window's Check again does, and waits until it has finished. */
async function checkAgain(): Promise<void> {
  const before = settingsWindow.sessionHarnessCheck();
  const runsBefore = checkRuns();
  settingsPanel().receive?.({ type: 'checkHarnesses' });
  await until(() => checkRuns() > runsBefore && settingsWindow.sessionHarnessCheck() !== before, 'the check run afresh finishes');
}

/** The plugin notice row's tree item when the tree holds it, its first row, else undefined. */
function noticeRow(): StubTreeItem | undefined {
  const first = items()[0];
  return first?.label === pluginNotice.PLUGIN_NOTICE_LABEL ? first : undefined;
}

const MISSION_LABELS = ['Alpha mission', 'Beta mission', 'Gamma mission', 'Delta mission'];

test("the harness check runs once, in the background from the view's first resolution, a passing check standing no notice row, and neither Refresh nor a re-read runs it again", async () => {
  assert.strictEqual(checkRuns(), 1, 'every re-read and Refresh so far left the one background run');
  assert.strictEqual(settingsWindow.sessionHarnessCheck()?.state, 'checked');
  assert.deepStrictEqual(items().map((each) => each.label), [...STARTING_LABELS, ...MISSION_LABELS, ...GROUP_LABELS], 'a passing check stands no notice row');
  const refresh = commands.get(missionTree.REFRESH_COMMAND);
  assert.ok(refresh !== undefined);
  const before = redraws;
  refresh();
  await until(() => redraws > before, 'the refresh redraws the tree');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(checkRuns(), 1, 'Refresh does not run the check');
});

test('each enabled harness whose CLI is found and whose plugin is not installed, unreadable, disabled, or older stands the notice row at the top, a warning whose click opens the Settings window', async () => {
  const errorsBefore = errors.length;
  const noticesBefore = notices.length;
  const cases: [Partial<Record<'claude' | 'antigravity' | 'codex', PrintedHarness>>, string][] = [
    [{ claude: { found: true, installed: false, version: null } }, 'Claude Code: the Gurita plugin is not installed'],
    [{ antigravity: { found: true, installed: false, version: null, error: 'the listing printed no JSON' } }, 'Antigravity: the plugin listing could not be read (the listing printed no JSON)'],
    [{ codex: { found: true, installed: false, version: null, disabled: true } }, 'Codex: the Gurita plugin is installed but disabled'],
    [{ claude: { found: true, installed: true, version: '1.9.9' } }, 'Claude Code: installed version 1.9.9 is older than the packaged 2.0.0'],
  ];
  for (const [printed, line] of cases) {
    checkPrints(printed);
    await checkAgain();
    await until(() => noticeRow()?.tooltip?.includes(line) === true, `the notice row names ${line}`);
    const row = noticeRow();
    assert.ok(row !== undefined);
    assert.strictEqual(row.tooltip, [pluginNotice.PLUGIN_NOTICE_LABEL, line, pluginNotice.PLUGIN_NOTICE_CLICK].join('\n'));
    assert.strictEqual(row.collapsibleState, stub.TreeItemCollapsibleState.None);
    assert.strictEqual(row.iconPath?.id, missionTree.PLUGIN_NOTICE_ICON);
    assert.strictEqual(row.iconPath?.id, 'warning');
    assert.deepStrictEqual(row.command, { command: settingsWindow.SETTINGS_COMMAND, title: 'Open Settings' });
    assert.deepStrictEqual(
      items().map((each) => each.label),
      [pluginNotice.PLUGIN_NOTICE_LABEL, ...STARTING_LABELS, ...MISSION_LABELS, ...GROUP_LABELS],
      'the notice row stands above New idea',
    );
    assert.strictEqual(view.message, undefined, "the view's message is left to the live read");
  }
  const window = settingsPanel();
  const reveals = window.reveals;
  const click = noticeRow()?.command;
  assert.ok(click !== undefined);
  commands.get(click.command)?.(...(click.arguments ?? []));
  assert.strictEqual(window.reveals, reveals + 1, "the row's click opens the Settings window, revealing it when it is open");
  assert.strictEqual(errors.length, errorsBefore, 'no error notification is shown');
  assert.strictEqual(notices.length, noticesBefore, 'no other notification is shown');
});

test('a harness whose CLI is not found, or one disabled in the Settings window, never counts toward the notice row', async () => {
  checkPrints({ claude: { found: false, installed: false, version: null } });
  await checkAgain();
  await until(() => noticeRow() === undefined, 'a harness whose CLI is not found stands no row');
  checkPrints({ codex: { found: true, installed: true, version: '1.0.0' } });
  await checkAgain();
  await until(() => noticeRow() !== undefined, 'the older Codex copy stands the row');
  const window = settingsPanel();
  let before = redraws;
  window.receive?.({ type: 'setHarnessEnabled', harness: 'codex', enabled: false });
  await until(() => redraws > before && noticeRow() === undefined, "disabling Codex in the Settings window takes the row away");
  checkPrints({ codex: { found: true, installed: false, version: null } });
  await checkAgain();
  assert.strictEqual(noticeRow(), undefined, 'a disabled harness never counts, whatever its check gives');
  before = redraws;
  window.receive?.({ type: 'setHarnessEnabled', harness: 'codex', enabled: true });
  await until(() => redraws > before && noticeRow()?.tooltip?.includes('Codex: the Gurita plugin is not installed') === true, 'enabling Codex again stands the row');
  checkPrints();
  await checkAgain();
  await until(() => noticeRow() === undefined, 'a passing check takes the row away');
});

test("a check that could not be run at all stands the notice row with its cause, the view's message keeping only the live read's lines", async () => {
  const noticesBefore = notices.length;
  const errorsBefore = errors.length;
  fs.writeFileSync(CHECK_FAILS, 'Error: the check broke');
  await checkAgain();
  await until(() => noticeRow() !== undefined, 'a check that could not be run stands the row');
  assert.strictEqual(
    noticeRow()?.tooltip,
    [pluginNotice.PLUGIN_NOTICE_LABEL, `${pluginNotice.CHECK_NOT_RUN} Error: the check broke`, pluginNotice.PLUGIN_NOTICE_CLICK].join('\n'),
  );
  const empty = emptyProject();
  const refresh = commands.get(missionTree.REFRESH_COMMAND);
  assert.ok(refresh !== undefined);
  workspace.folders = [{ uri: { fsPath: empty } }];
  refresh();
  await until(() => view.message === missionTree.NO_MISSION_MESSAGE, 'the view shows that no mission is live');
  assert.deepStrictEqual(items().map((each) => each.label), [pluginNotice.PLUGIN_NOTICE_LABEL, ...STARTING_LABELS, ...GROUP_LABELS]);
  workspace.folders = undefined;
  refresh();
  await until(() => view.message !== missionTree.NO_MISSION_MESSAGE, 'the view shows the failed read');
  assert.strictEqual(view.message, 'The live missions could not be read. No folder is open in this window.');
  assert.deepStrictEqual(items().map((each) => each.label), [pluginNotice.PLUGIN_NOTICE_LABEL, ...STARTING_LABELS]);
  workspace.folders = [{ uri: { fsPath: root } }];
  refresh();
  await until(() => view.message === undefined, 'a read with missions clears the message');
  fs.rmSync(CHECK_FAILS);
  await checkAgain();
  await until(() => noticeRow() === undefined, 'a passing check takes the row away');
  assert.strictEqual(notices.length, noticesBefore, 'no notification is shown');
  assert.strictEqual(errors.length, errorsBefore, 'no error notification is shown');
});

/** The bootstrap offer row's label. */
const BOOTSTRAP_LABEL = 'Bootstrap the workflow';

/** The bootstrap offer row's tree item when the tree holds it, else undefined. */
function bootstrapRow(): StubTreeItem | undefined {
  return items().find((each) => each.label === BOOTSTRAP_LABEL);
}

/** Writes the project's two context files as `files` gives them, an undefined entry removing that file, and refreshes the view. */
async function contextFiles(files: { claude?: string; agents?: string }): Promise<void> {
  for (const [name, text] of [['CLAUDE.md', files.claude], ['AGENTS.md', files.agents]] as const) {
    const file = path.join(root, name);
    if (text === undefined) {
      fs.rmSync(file, { force: true });
    } else {
      fs.writeFileSync(file, text);
    }
  }
  const before = redraws;
  commands.get(missionTree.REFRESH_COMMAND)?.();
  await until(() => redraws > before, 'the refresh redraws the tree');
}

/** A context file holding no workflow section, the older section's heading included. */
const UNBOOTSTRAPPED = '# Project\n\n## Milestone Workflow\n\nOlder guidance.\n\n### Mission Workflow\n\nNot the heading.\n';

test('the bootstrap offer row stands at the top, above New idea, only while neither CLAUDE.md nor AGENTS.md holds the workflow heading', async () => {
  assert.strictEqual(bootstrapRow(), undefined, "a CLAUDE.md holding the heading stands no row");
  const states: [{ claude?: string; agents?: string }, boolean, string][] = [
    [{ claude: UNBOOTSTRAPPED }, true, 'a CLAUDE.md without the heading and no AGENTS.md'],
    [{}, true, 'neither file'],
    [{ agents: UNBOOTSTRAPPED }, true, 'an AGENTS.md without the heading and no CLAUDE.md'],
    [{ claude: UNBOOTSTRAPPED, agents: UNBOOTSTRAPPED }, true, 'both files without the heading'],
    [{ agents: BOOTSTRAPPED }, false, 'an AGENTS.md holding the heading and no CLAUDE.md'],
    [{ claude: UNBOOTSTRAPPED, agents: BOOTSTRAPPED }, false, 'an AGENTS.md holding the heading beside a CLAUDE.md without it'],
    [{ claude: BOOTSTRAPPED, agents: UNBOOTSTRAPPED }, false, 'a CLAUDE.md holding the heading beside an AGENTS.md without it'],
    [{ claude: BOOTSTRAPPED, agents: BOOTSTRAPPED }, false, 'both files holding the heading'],
    [{ claude: BOOTSTRAPPED }, false, 'a CLAUDE.md holding the heading and no AGENTS.md'],
  ];
  for (const [files, stands, what] of states) {
    await contextFiles(files);
    assert.deepStrictEqual(
      items().map((each) => each.label),
      stands ? [BOOTSTRAP_LABEL, ...STARTING_LABELS, ...MISSION_LABELS, ...GROUP_LABELS] : [...STARTING_LABELS, ...MISSION_LABELS, ...GROUP_LABELS],
      `${what}: ${stands ? 'the row stands above the starting row' : 'no row stands'}`,
    );
  }
  assert.strictEqual(view.message, undefined, "the view's message is left to the live read");
});

test("the bootstrap offer row is drawn as the starting row is, from the shipped init-mission-base-workflow recipe, its hover text saying why it stands", async () => {
  await contextFiles({});
  const row = bootstrapRow();
  assert.ok(row !== undefined);
  assert.strictEqual(row.collapsibleState, stub.TreeItemCollapsibleState.None);
  assert.strictEqual(row.description, 'sonnet · medium');
  assert.strictEqual(
    row.tooltip,
    [
      BOOTSTRAP_LABEL,
      bootstrapOffer.BOOTSTRAP_REASON,
      'Action: init-mission-base-workflow',
      'Variant: sonnet medium',
      'Claude Code · sonnet · medium',
      'claude -p "/gurita:init-mission-base-workflow" --dangerously-skip-permissions --model "sonnet" --effort medium;',
    ].join('\n'),
  );
  assert.strictEqual(row.iconPath?.id, missionTree.STARTING_ICONS.bootstrap);
  assert.strictEqual(row.contextValue, missionTree.STARTING_ROW_CONTEXT, 'it offers the variant action as the starting row does');
  assert.deepStrictEqual(row.command, { command: missionTree.STARTING_COMMANDS.bootstrap, title: BOOTSTRAP_LABEL });
  assert.strictEqual(missionTree.STARTING_COMMANDS.bootstrap, 'gurita.bootstrapWorkflow');
});

test('a click on the bootstrap offer row runs init-mission-base-workflow at the project root, asking for nothing, and the row is gone once the run has written the heading', async () => {
  await contextFiles({ claude: UNBOOTSTRAPPED });
  assert.ok(bootstrapRow() !== undefined);
  const before = terminals.length;
  const panels = webviewPanels.length;
  inputPrompts.length = 0;
  const errorsBefore = errors.length;
  await commands.get(missionTree.STARTING_COMMANDS.bootstrap)?.();
  assert.strictEqual(inputPrompts.length, 0, 'no value is asked for');
  assert.strictEqual(webviewPanels.length, panels, 'no input panel opens');
  assert.strictEqual(errors.length, errorsBefore, 'no error notification is shown');
  assert.strictEqual(terminals.length, before + 1, 'one run starts');
  const run = terminals[terminals.length - 1];
  assert.strictEqual(run.name, 'Gurita: init-mission-base-workflow', 'the run belongs to no mission');
  assert.strictEqual(run.options.cwd, root, 'the run starts at the project root');
  assert.ok(
    run.options.shellArgs?.some((arg) => arg.startsWith('claude -p "/gurita:init-mission-base-workflow"') && arg.includes('"sonnet"')),
    String(run.options.shellArgs),
  );
  fs.writeFileSync(path.join(root, 'CLAUDE.md'), `${UNBOOTSTRAPPED}\n## Mission Workflow\n\nThis project uses the mission-driven workflow.\n`);
  git(root, 'add', 'CLAUDE.md');
  git(root, 'commit', '-q', '-m', 'Workflow-bootstrap: missions');
  const redrawn = redraws;
  closeTerminal?.(run);
  assert.ok(redraws > redrawn, "the run's end redraws the tree");
  assert.strictEqual(bootstrapRow(), undefined, 'the offer is gone once CLAUDE.md holds the heading');
  assert.deepStrictEqual(items().map((each) => each.label), [...STARTING_LABELS, ...MISSION_LABELS, ...GROUP_LABELS]);
  await contextFiles({ claude: BOOTSTRAPPED });
});

test('the bootstrap offer row stands beneath the plugin notice row, whatever harnesses are enabled', async () => {
  await contextFiles({ claude: UNBOOTSTRAPPED });
  checkPrints({ claude: { found: true, installed: false, version: null } });
  await checkAgain();
  await until(() => noticeRow() !== undefined, 'the notice row stands');
  assert.deepStrictEqual(
    items().map((each) => each.label),
    [pluginNotice.PLUGIN_NOTICE_LABEL, BOOTSTRAP_LABEL, ...STARTING_LABELS, ...MISSION_LABELS, ...GROUP_LABELS],
    'the notice row first, then the bootstrap offer row, then the starting row',
  );
  checkPrints();
  await checkAgain();
  await until(() => noticeRow() === undefined, 'a passing check takes the notice row away');
  const window = settingsPanel();
  for (const harness of ['claude', 'antigravity', 'codex']) {
    const before = redraws;
    window.receive?.({ type: 'setHarnessEnabled', harness, enabled: false });
    await until(() => redraws > before, `disabling ${harness} redraws the tree`);
  }
  const row = bootstrapRow();
  assert.ok(row !== undefined, 'every harness disabled, the row still stands');
  assert.strictEqual(row.description, 'no variant enabled', 'saying it has no variant to run');
  for (const harness of ['claude', 'antigravity', 'codex']) {
    const before = redraws;
    window.receive?.({ type: 'setHarnessEnabled', harness, enabled: true });
    await until(() => redraws > before, `enabling ${harness} redraws the tree`);
  }
  assert.strictEqual(bootstrapRow()?.description, 'sonnet · medium');
  await contextFiles({ claude: BOOTSTRAPPED });
  assert.strictEqual(bootstrapRow(), undefined);
});

const EPSILON = 'svc/mission_epsilon/';

/** A question document whose one question carries its alternatives and a pick, a recommendation standing to be approved. */
const PICKED =
  '<open-questions>\n' +
  '  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n' +
  '    <recommendation option="Tabs">Familiar.</recommendation>\n' +
  '    <alternative id="Tabs">Tabs.<advantage>Known.</advantage></alternative>\n' +
  '    <alternative id="Split">Split.<drawback>Cramped.</drawback></alternative>\n' +
  '  </open-question>\n</open-questions>\n';

/** Refreshes the view and waits until `condition` holds. */
async function refreshUntil(condition: () => boolean, what: string): Promise<void> {
  commands.get(missionTree.REFRESH_COMMAND)?.();
  await until(condition, what);
}

/** The end file the runner of `terminal` was handed with `--end-file`. */
function endFileOf(terminal: StubTerminal): string {
  const args = terminal.options.shellArgs ?? [];
  const at = args.indexOf('--end-file');
  assert.ok(at >= 0 && at + 1 < args.length, 'the run of a mission is handed its end file');
  return args[at + 1];
}

test("a mission whose recommendations stand to be approved shows the bell and the view's badge counts it, an uncommitted change in its files or a going run making it no longer wait", async () => {
  assert.strictEqual(view.badge, undefined, 'no badge stands while no mission waits');
  for (const label of MISSION_LABELS) {
    assert.strictEqual(item(label).iconPath?.id, keptIcon(item(label)), `${label} is idle`);
  }
  commit(root, `Mission-definition: ${EPSILON}`, {
    [`${EPSILON}requirements.md`]: '# Epsilon mission\n\n## Goal\n\nA goal.\n',
    [`${EPSILON}open_questions.xml`]: PICKED,
    [`${EPSILON}TASKS_TODO.md`]: '# TASKS TODO\n',
  });
  await refreshUntil(() => items().some((each) => each.label === 'Epsilon mission'), "the waiting mission's row is drawn");
  const epsilon = item('Epsilon mission');
  assert.strictEqual(epsilon.description, 'Derive · 1 Q · 0 T', 'every open question picked fills derive tasks with a question still open');
  assert.strictEqual(epsilon.iconPath?.id, missionTree.WAITING_ICON);
  assert.strictEqual(missionTree.WAITING_ICON, 'bell-dot');
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 mission waits on you' });
  for (const label of MISSION_LABELS) {
    assert.strictEqual(item(label).iconPath?.id, keptIcon(item(label)), `${label} stays idle`);
  }

  const requirements = path.join(root, EPSILON, 'requirements.md');
  fs.appendFileSync(requirements, '\nAn edit not yet committed.\n');
  await refreshUntil(() => item('Epsilon mission').iconPath?.id === keptIcon(item('Epsilon mission')), 'an uncommitted change makes the mission idle');
  assert.strictEqual(view.badge, undefined, 'the badge goes with the last waiting mission');
  git(root, 'checkout', '--', `${EPSILON}requirements.md`);
  await refreshUntil(() => item('Epsilon mission').iconPath?.id === missionTree.WAITING_ICON, 'the change undone, the mission waits again');
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 mission waits on you' });

  runs.startChain(context, root, EPSILON, 'review', ['echo review'], { path: EPSILON });
  assert.strictEqual(item('Epsilon mission').iconPath?.id, missionTree.RUNNING_ICON, 'a going run spins the icon in place of the bell');
  assert.strictEqual(view.badge, undefined, 'and the mission is not counted while its run goes');
  assert.ok(closeTerminal !== undefined);
  closeTerminal(terminals[terminals.length - 1]);
  await until(() => item('Epsilon mission').iconPath?.id === missionTree.WAITING_ICON, "the run's end gives the bell back");
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 mission waits on you' });
});

test("a mission's row shows the bell in place of the spinner, counted in the badge, while a task of its going run waits for the user", async () => {
  const before = view.badge?.value ?? 0;
  runs.startTaskRun(context, root, BETA, 'Complete tasks', ['loop', '--mission', BETA, '--default', 'codex', 'gpt-5', 'medium']);
  const terminal = terminals[terminals.length - 1];
  const args = terminal.options.shellArgs ?? [];
  const file = args[args.indexOf('--session-file') + 1];
  assert.strictEqual(item('Beta mission').iconPath?.id, missionTree.RUNNING_ICON);
  const { description, tooltip } = item('Beta mission');
  fs.writeFileSync(file, JSON.stringify({ sessions: [], reopened: { title: 'Build it', harness: 'codex', ended_on: null } }));
  await until(() => item('Beta mission').iconPath?.id === missionTree.WAITING_ICON, 'the bell stands');
  assert.strictEqual(view.badge?.value, before + 1);
  assert.deepStrictEqual([item('Beta mission').description, item('Beta mission').tooltip], [description, tooltip], 'the rest of the row is that of a going run');
  fs.writeFileSync(file, JSON.stringify({ sessions: [] }));
  await until(() => item('Beta mission').iconPath?.id === missionTree.RUNNING_ICON, 'the task ended and the run goes on');
  assert.strictEqual(view.badge?.value ?? 0, before);
  assert.ok(closeTerminal !== undefined);
  closeTerminal(terminal);
});

test('a run that stopped keeps its mission waiting from its end signal until its terminal closes, while a finished run leaves it idle', async () => {
  assert.strictEqual(item('Beta mission').iconPath?.id, keptIcon(item('Beta mission')));
  assert.ok(closeTerminal !== undefined);

  runs.startChain(context, root, BETA, 'review', ['echo review'], { path: BETA });
  const stopped = terminals[terminals.length - 1];
  assert.strictEqual(item('Beta mission').iconPath?.id, missionTree.RUNNING_ICON);
  fs.writeFileSync(endFileOf(stopped), '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}');
  await until(() => item('Beta mission').iconPath?.id === missionTree.WAITING_ICON, 'the stopped run makes its mission wait at its end signal');
  assert.deepStrictEqual(runs.stoppedMissions(), [BETA]);
  assert.deepStrictEqual(view.badge, { value: 2, tooltip: '2 missions wait on you' }, 'the badge counts both waiting missions');
  assert.strictEqual(item('Beta mission').description, 'Execute · 0 Q · 2 T', 'the description is left as it is');
  closeTerminal(stopped);
  assert.strictEqual(item('Beta mission').iconPath?.id, keptIcon(item('Beta mission')), "the terminal's close ends the waiting");
  assert.deepStrictEqual(runs.stoppedMissions(), []);
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 mission waits on you' });

  runs.startChain(context, root, BETA, 'review', ['echo review'], { path: BETA });
  const finished = terminals[terminals.length - 1];
  fs.writeFileSync(endFileOf(finished), '{"outcome": "finished", "line": null, "total": null, "skill": null}');
  await until(() => !runs.runningMissions().includes(BETA), 'the finished run is released at its end signal');
  assert.deepStrictEqual(runs.waitingMissions(), [BETA], 'its terminal still waits for its keypress');
  assert.strictEqual(item('Beta mission').iconPath?.id, keptIcon(item('Beta mission')), 'a finished run leaves its mission idle');
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 mission waits on you' });
  closeTerminal(finished);

  git(root, 'rm', '-q', '-r', EPSILON);
  git(root, 'commit', '-q', '-m', `Mission-finish: ${EPSILON}`);
  await refreshUntil(() => !items().some((each) => each.label === 'Epsilon mission'), "the finished mission's row goes");
  assert.strictEqual(view.badge, undefined);
});

/** The tree items of the Ideas row's children, as the editor draws them while it stands expanded. */
function ideaItems(): StubTreeItem[] {
  const group = provider.getChildren().find((each) => provider.getTreeItem(each).label === IDEAS_LABEL);
  assert.ok(group !== undefined, 'the Ideas row stands');
  return provider.getChildren(group).map((row) => provider.getTreeItem(row));
}

/** Runs Open Idea… as the Command Palette does, picking the idea titled `pick` or dismissing the list, and gives what its one QuickPick offered, undefined with none opened. */
async function openIdeaPicks(pick?: string): Promise<[string, string | undefined][] | undefined> {
  const before = quickPicks.length;
  nextPick = pick;
  await commands.get(ideaWindow.OPEN_IDEA_COMMAND)?.();
  nextPick = undefined;
  assert.ok(quickPicks.length <= before + 1, 'at most one QuickPick opens');
  return quickPicks[before]?.items.map((each) => [each.label, each.description]);
}

/** The title and the path of each idea row the side bar draws, in its order, a row's click naming the path. */
function ideaRowsDrawn(): [string, string | undefined][] {
  return ideaItems().map((each) => [each.label, each.command?.arguments?.[0] as string | undefined]);
}

function ideaItem(label: string): StubTreeItem {
  const found = ideaItems().find((each) => each.label === label);
  assert.ok(found !== undefined, `no idea row labelled ${label}`);
  return found;
}

test('the Ideas row stands expanded between the mission rows and Finished missions, its children one row per found idea with its state', async () => {
  const group = item(IDEAS_LABEL);
  assert.strictEqual(group.collapsibleState, stub.TreeItemCollapsibleState.Expanded, 'expanded by default');
  assert.strictEqual(group.id, missionTree.IDEAS_ID);
  assert.strictEqual(group.iconPath?.id, missionTree.IDEAS_GROUP_ICON);
  assert.strictEqual(group.command, undefined, 'a click only collapses it');
  assert.deepStrictEqual(
    ideaItems().map((each) => [each.label, each.collapsibleState, each.command]),
    [[missionTree.NO_IDEA_LABEL, 0, undefined]],
    'with no idea it holds one note',
  );
  assert.strictEqual(missionTree.NO_IDEA_LABEL, 'No idea waits for promotion.');

  const question = '### Who it is for\n\nWho reads it?\n';
  const document = (title: string, questions: string) => `# ${title}\n\n## Goal\n\nA goal.\n\n## Open questions\n\n${questions}`;
  commit(root, 'Idea-opening: all', {
    'ideas/a-fresh/idea.md': document('Fresh idea', question),
    'ideas/b-open/idea.md': document('Open idea', question),
    'ideas/c-reviewed/idea.md': document('Reviewed idea', ''),
    'ideas/d-handed/idea.md': document('Handed idea', 'Handed over as `lib/mission_gone/`.\n'),
    'ideas/e-broken/idea.md': document('Broken idea', question + '\n' + question),
    'lib/ideas/elsewhere/idea.md': document('Elsewhere', ''),
  });
  for (const idea of ['b-open', 'c-reviewed', 'e-broken']) {
    git(root, 'commit', '-q', '--allow-empty', '-m', `Idea-review: ideas/${idea}/`);
  }
  await refreshUntil(() => ideaItems().length === 5, 'the ideas are drawn');
  assert.deepStrictEqual(
    ideaItems().map((each) => [each.label, each.description]),
    [
      ['Fresh idea', 'No review recorded'],
      ['Open idea', '1 Q'],
      ['Reviewed idea', 'Reviewed'],
      ['Handed idea', 'Handed over'],
      ['Broken idea', '? · ? Q'],
    ],
  );
  assert.ok(ideaItem('Fresh idea').tooltip?.includes('A review pass that found nothing to raise or list leaves no record.'));
  assert.match(ideaItem('Broken idea').tooltip ?? '', /Open questions: not read \(idea\.md: .* stands twice\)/);
  for (const each of ideaItems()) {
    assert.strictEqual(each.collapsibleState, stub.TreeItemCollapsibleState.None);
    assert.strictEqual(each.iconPath?.id, keptIcon(each), `${each.label} is idle, open questions being no wait`);
    assert.strictEqual(each.command?.command, 'gurita.openIdea', `a click on ${each.label} opens its window`);
  }
  assert.strictEqual(view.badge, undefined);
  assert.deepStrictEqual(
    items().map((each) => each.label),
    [...STARTING_LABELS, ...MISSION_LABELS, ...GROUP_LABELS],
    'the mission rows stay ungrouped and no idea stands at the top level',
  );
  const ids = [...items(), ...ideaItems()].map((each) => each.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'every row has an id of its own');
});

test("the Command Palette's Open Idea… lists the ideas that have a row, in the rows' order, and opens or reveals the picked one's window", async () => {
  const windows = () => webviewPanels.filter((each) => each.viewType === ideaWindow.IDEA_VIEW_TYPE);
  const [opened, started, picks] = [windows().length, terminals.length, quickPicks.length];
  assert.deepStrictEqual(
    await openIdeaPicks(),
    [
      ['Fresh idea', 'ideas/a-fresh/'],
      ['Open idea', 'ideas/b-open/'],
      ['Reviewed idea', 'ideas/c-reviewed/'],
      ['Handed idea', 'ideas/d-handed/'],
      ['Broken idea', 'ideas/e-broken/'],
    ],
    'a handed-over idea whose mark names no live mission is offered too',
  );
  assert.deepStrictEqual(await openIdeaPicks(), ideaRowsDrawn(), 'exactly the rows, in their order');
  assert.strictEqual(quickPicks[picks].options.title, missionTree.PICK_IDEA_TITLE);
  assert.strictEqual(windows().length, opened, 'a dismissed QuickPick opens nothing');
  await openIdeaPicks('Reviewed idea');
  assert.deepStrictEqual(windows().slice(opened).map((each) => each.title), ['Idea: Reviewed idea'], "the pick opens the picked idea's window");
  assert.ok(ideaWindow.openIdeaWindows().includes('ideas/c-reviewed/'));
  const { reveals } = windows()[opened];
  await openIdeaPicks('Reviewed idea');
  assert.strictEqual(windows().length, opened + 1, 'picking an idea whose window is open creates no second window');
  assert.strictEqual(windows()[opened].reveals, reveals + 1, 'it reveals the open one');
  assert.strictEqual(terminals.length, started, 'and the command starts no run');
});

test("an idea's row spins while its run goes and shows the bell while its stopped run's terminal is open, the badge counting it beside the missions", async () => {
  const OPEN = 'ideas/b-open/';
  assert.ok(closeTerminal !== undefined);
  runs.startChain(context, root, { idea: OPEN }, 'review-mission-idea', ['echo review'], {});
  const stopped = terminals[terminals.length - 1];
  assert.strictEqual(ideaItem('Open idea').iconPath?.id, missionTree.RUNNING_ICON);
  assert.ok(ideaItem('Open idea').tooltip?.endsWith('\nRun: going'));
  assert.strictEqual(ideaItem('Fresh idea').iconPath?.id, keptIcon(ideaItem('Fresh idea')), "another idea's row stays steady");
  assert.strictEqual(view.badge, undefined, 'a going run is no wait');
  fs.writeFileSync(endFileOf(stopped), '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-idea"}');
  await until(() => ideaItem('Open idea').iconPath?.id === missionTree.WAITING_ICON, 'the stopped run makes its idea wait');
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 idea waits on you' });

  runs.startChain(context, root, BETA, 'review', ['echo review'], { path: BETA });
  const ofMission = terminals[terminals.length - 1];
  fs.writeFileSync(endFileOf(ofMission), '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}');
  await until(() => runs.stoppedMissions().includes(BETA), 'a waiting mission is counted beside the idea');
  assert.deepStrictEqual(view.badge, { value: 2, tooltip: '1 mission and 1 idea wait on you' });
  closeTerminal(ofMission);
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 idea waits on you' });
  closeTerminal(stopped);
  assert.strictEqual(ideaItem('Open idea').iconPath?.id, keptIcon(ideaItem('Open idea')), "the terminal's close ends the waiting");
  assert.strictEqual(view.badge, undefined);

  runs.startChain(context, root, { idea: OPEN }, 'review-mission-idea', ['echo review'], {});
  const finished = terminals[terminals.length - 1];
  fs.writeFileSync(endFileOf(finished), '{"outcome": "finished", "line": null, "total": null, "skill": null}');
  await until(() => ideaItem('Open idea').iconPath?.id === keptIcon(ideaItem('Open idea')), 'a finished run leaves its idea idle');
  assert.strictEqual(view.badge, undefined);
  closeTerminal(finished);
});

test("a mission's and an idea's row shows the bell, counted in the badge with the cause in its hover text, for as long as the queue holds it, also once the stopped run's terminal is closed", async () => {
  const OPEN = 'ideas/b-open/';
  const review = { kind: 'recipe' as const, recipe: 'Review requirements', variant: 'starting state, review, alternatives, picks' };
  const waiting = { id: 'a1', state: 'waiting' as const, run: review, values: {}, waitsFor: [], place: { x: 0, y: 0 }, released: true, subject: { kind: 'mission' as const, path: BETA, title: 'Beta mission' } };
  const lay = (...nodes: import('../canvasQueue').CanvasNode[]) => canvasKeeping.keepCanvas(context, { paused: true, nodes });
  const bell = (row: StubTreeItem) => row.iconPath?.id === missionTree.WAITING_ICON;
  assert.ok(closeTerminal !== undefined);
  assert.strictEqual(view.badge, undefined);
  await lay(waiting);
  assert.deepStrictEqual([bell(item('Beta mission')), view.badge], [false, undefined], 'an action that waits in turn holds nothing');

  runs.startChain(context, root, BETA, 'By hand', ['echo review'], { path: BETA });
  const stopped = terminals[terminals.length - 1];
  fs.writeFileSync(endFileOf(stopped), '{"outcome": "stopped", "line": 1, "total": 2, "skill": "review-mission-requirements"}');
  const cause = 'Held in the queue: By hand · Stopped · On line 1 of 2: review-mission-requirements';
  await until(() => item('Beta mission').tooltip?.includes(cause) === true, 'the stopped run holds the row');
  closeTerminal(stopped);
  assert.deepStrictEqual([bell(item('Beta mission')), runs.stoppedMissions()], [true, []], "the bell outlives the stopped run's terminal");
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 mission waits on you' });

  runs.startChain(context, root, BETA, 'By hand', ['echo again'], { path: BETA });
  assert.deepStrictEqual([bell(item('Beta mission')), view.badge], [true, { value: 1, tooltip: '1 mission waits on you' }], 'and stands while a run by hand leaves the row held');
  closeTerminal(terminals[terminals.length - 1]);

  await lay(...storedCanvasQueue(context.workspaceState).nodes, { ...waiting, id: 'i1', subject: { kind: 'idea', path: OPEN, title: 'Open idea' } });
  assert.strictEqual(bell(ideaItem('Open idea')), false);
  canvasKeeping.showHeld(new Map([['i1', { cause: 'Its idea was not promoted to a mission yet' }]]));
  assert.ok(ideaItem('Open idea').tooltip?.includes('Held in the queue: Review requirements · Its idea was not promoted to a mission yet'));
  assert.deepStrictEqual([bell(ideaItem('Open idea')), view.badge], [true, { value: 2, tooltip: '1 mission and 1 idea wait on you' }]);
  canvasKeeping.showHeld(new Map([['i1', { cause: 'Its scope is held by Alpha', awaited: true }]]));
  assert.deepStrictEqual([bell(ideaItem('Open idea')), view.badge], [false, { value: 1, tooltip: '1 mission waits on you' }], 'one that only waits for another mission is no wait on the user');
  canvasKeeping.showHeld(new Map());

  await lay();
  assert.deepStrictEqual([bell(item('Beta mission')), view.badge], [false, undefined], 'the bell goes with the hold');
  assert.ok(!item('Beta mission').tooltip?.includes('Held in the queue'));
});

test('a handed-over idea has no row while its mission is live, but for the length of its run and of the wait on a stopped one, and is listed while its mark names no live mission', async () => {
  const HANDED = 'ideas/d-handed/';
  const file = path.join(root, HANDED, 'idea.md');
  const before = fs.readFileSync(file, 'utf8');
  const listed = () => ideaItems().some((each) => each.label === 'Handed idea');
  assert.ok(closeTerminal !== undefined);
  assert.ok(listed(), 'its mark names a path with no live mission');

  fs.writeFileSync(file, before.replace('Handed over as `lib/mission_gone/`.', 'Handed over as a mission.'));
  await refreshUntil(() => missionTree.ideaRows().length === 5, 'the pathless mark is read');
  assert.deepStrictEqual([ideaItem('Handed idea').description, ideaItem('Handed idea').contextValue], ['Handed over', missionTree.HANDED_OVER_ROW_CONTEXT], 'a mark naming no path hides nothing');
  const drawnAs = (row: StubTreeItem) => [row.iconPath?.id, row.iconPath?.color?.id];
  const asIdea = drawnAs(ideaItem('Handed idea'));
  assert.notStrictEqual(item('Alpha mission').iconPath?.id, asIdea[0], 'the mission not yet its own carries another icon');

  // The promotion marks its idea while its run goes.
  runs.startChain(context, root, { idea: HANDED }, 'promote-mission-idea-to-delivery', ['echo promote'], {});
  const stopped = terminals[terminals.length - 1];
  fs.writeFileSync(file, before.replace('lib/mission_gone/', ALPHA));
  const marked = () => {
    const read = pane.sessionRead();
    return read.state === 'read' && read.ideas.state === 'read' && read.ideas.ideas.some((idea) => idea.document.handover?.mission === ALPHA);
  };
  await refreshUntil(marked, 'the mark naming the live mission is read');
  assert.strictEqual(ideaItem('Handed idea').iconPath?.id, missionTree.RUNNING_ICON, 'the row stays while the run goes');
  assert.deepStrictEqual(drawnAs(item('Alpha mission')), asIdea, "the promoted mission's row carries its idea's icon and colour");
  assert.ok(ideaRowsDrawn().some(([, idea]) => idea === HANDED));
  assert.deepStrictEqual(await openIdeaPicks(), ideaRowsDrawn(), 'Open Idea… offers it while its promotion goes');
  fs.writeFileSync(endFileOf(stopped), '{"outcome": "stopped", "line": 1, "total": 1, "skill": "promote-mission-idea-to-delivery"}');
  await until(() => runs.stoppedIdeas().includes(HANDED), 'the stopped run waits');
  assert.strictEqual(ideaItem('Handed idea').iconPath?.id, missionTree.WAITING_ICON, 'and while its stopped run waits');
  assert.deepStrictEqual(await openIdeaPicks(), ideaRowsDrawn(), 'Open Idea… offers it while its stopped promotion waits');
  assert.deepStrictEqual(view.badge, { value: 1, tooltip: '1 idea waits on you' });
  closeTerminal(stopped);
  assert.ok(!listed(), "the terminal's close takes the row away");
  assert.strictEqual(view.badge, undefined);
  assert.deepStrictEqual(ideaItems().map((each) => each.label), ['Fresh idea', 'Open idea', 'Reviewed idea', 'Broken idea'], 'every other idea stays');
  assert.deepStrictEqual(await openIdeaPicks(), ideaRowsDrawn(), 'Open Idea… leaves it out with its row');

  // With nothing but the hidden idea in ideas/, the row holds the one line it holds with none.
  const aside = path.join(root, 'ideas-aside');
  fs.renameSync(path.join(root, 'ideas'), aside);
  fs.mkdirSync(path.join(root, 'ideas'));
  fs.cpSync(path.join(aside, 'd-handed'), path.join(root, HANDED), { recursive: true });
  await refreshUntil(() => ideaItems()[0].label === missionTree.NO_IDEA_LABEL, 'only the hidden idea stands');
  assert.ok(marked(), 'the hidden idea is still read');
  assert.strictEqual(ideaItems().length, 1);
  notices.length = 0;
  errors.length = 0;
  assert.strictEqual(await openIdeaPicks(), undefined, 'with only the hidden idea Open Idea… opens no QuickPick');
  assert.deepStrictEqual([notices.splice(0), errors], [[missionTree.NO_IDEA_LABEL], []], 'and says so in an information notification');
  fs.rmSync(path.join(root, 'ideas'), { recursive: true });
  fs.renameSync(aside, path.join(root, 'ideas'));

  fs.writeFileSync(file, before);
  await refreshUntil(() => ideaItems().length === 5 && listed(), 'the idea is listed again');
});

test("a mission's and an idea's row draws the icon kept for it while idle, and the running and the waiting one in its place, all three in the colour kept for it, and no other row's icon is coloured", async () => {
  const OPEN = 'ideas/b-open/';
  const kept = storedColours(context.workspaceState);
  const icons = storedIcons(context.workspaceState);
  const rows = [
    { drawn: () => item('Beta mission'), idle: icons.missions[BETA], colour: kept.missions[BETA], start: () => runs.startChain(context, root, BETA, 'review', ['echo review'], { path: BETA }) },
    { drawn: () => ideaItem('Open idea'), idle: icons.ideas[OPEN], colour: kept.ideas[OPEN], start: () => runs.startChain(context, root, { idea: OPEN }, 'review-mission-idea', ['echo review'], {}) },
  ];
  assert.notStrictEqual(rows[0].colour, rows[1].colour, 'the mission and the idea carry two colours');
  assert.notStrictEqual(rows[0].idle, rows[1].idle, 'and two icons');
  for (const { drawn, idle, colour, start } of rows) {
    assert.ok((COLOUR_PALETTE as readonly string[]).includes(colour), 'a palette colour is kept');
    assert.ok((ICON_SET as readonly string[]).includes(idle), 'an icon of the set is kept');
    const shows = (icon: string, state: string) => {
      const { iconPath, label } = drawn();
      assert.strictEqual(iconPath?.id, icon, `${label} ${state}`);
      assert.ok(iconPath.color instanceof StubThemeColor, `${label} ${state} is coloured through a ThemeColor`);
      assert.strictEqual(iconPath.color.id, colour, `${label} ${state} carries its own colour`);
    };
    shows(idle, 'idle');
    start();
    const terminal = terminals[terminals.length - 1];
    shows(missionTree.RUNNING_ICON, 'running');
    fs.writeFileSync(endFileOf(terminal), '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review"}');
    await until(() => drawn().iconPath?.id === missionTree.WAITING_ICON, 'the stopped run makes the row wait');
    shows(missionTree.WAITING_ICON, 'waiting');
    closeTerminal?.(terminal);
    shows(idle, 'idle again');
  }
  for (const label of [...STARTING_LABELS, ...GROUP_LABELS]) {
    const { iconPath } = item(label);
    assert.ok(iconPath !== undefined && iconPath.color === undefined, `${label} stays uncoloured`);
  }
});

test('the Ideas row holds one failure note while ideas/ cannot be read, and stands not while the live read fails', async () => {
  fs.renameSync(path.join(root, 'ideas'), path.join(root, 'ideas-aside'));
  // A link to itself stands at the path but cannot be read, whoever runs the test.
  fs.symlinkSync('ideas', path.join(root, 'ideas'));
  await refreshUntil(() => ideaItems()[0].label === missionTree.IDEAS_FAILURE_LABEL, 'the failed read is drawn');
  const notes = ideaItems();
  assert.deepStrictEqual(notes.map((each) => [each.label, each.collapsibleState, each.command]), [['The ideas could not be read.', 0, undefined]]);
  assert.match(notes[0].tooltip ?? '', /ELOOP/);
  notices.length = 0;
  errors.length = 0;
  assert.strictEqual(await openIdeaPicks(), undefined, 'Open Idea… opens no QuickPick while the ideas cannot be read');
  assert.deepStrictEqual(errors.splice(0), [`${missionTree.IDEAS_FAILURE_LABEL} ${notes[0].tooltip}`], 'it shows the cause in an error notification');
  assert.ok(items().some((each) => each.label === 'Alpha mission'), 'the mission rows are drawn as usual');
  fs.unlinkSync(path.join(root, 'ideas'));
  fs.renameSync(path.join(root, 'ideas-aside'), path.join(root, 'ideas'));

  workspace.folders = undefined;
  await refreshUntil(() => view.message !== undefined, 'the view shows the failed read');
  assert.ok(!items().some((each) => each.label === IDEAS_LABEL), 'no Ideas row while the live read fails');
  assert.strictEqual(await openIdeaPicks(), undefined, 'nor does it with no folder open');
  assert.deepStrictEqual(errors.splice(0), [`${missionTree.IDEAS_FAILURE_LABEL} No folder is open in this window.`]);
  assert.deepStrictEqual(notices, [], 'neither state is told as there being no idea');
  workspace.folders = [{ uri: { fsPath: root } }];
  await refreshUntil(() => view.message === undefined && ideaItems().length === 5, 'the read is drawn again');
});

test('the ideas are listed in the one side-bar view, no second view being contributed', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.deepStrictEqual(manifest.contributes.views.gurita.map((each: { id: string }) => each.id), [missionTree.MISSIONS_VIEW]);
  assert.strictEqual(treeViews.length, 1);
});

/**
 * The commands the manifest offers on a side-bar row whose `contextValue` is `context`, inline and in its
 * context menu, each in the order drawn, an entry's `when` naming the view and then the row's context
 * by `==` or by a regular expression.
 */
function rowMenu(context: string | undefined): { inline: string[]; menu: string[] } {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const entries: { command: string; when: string; group: string }[] = manifest.contributes.menus['view/item/context'];
  const offered = entries
    .filter(({ command, when }) => {
      const clause = /^view == (\S+) && viewItem (?:== (\S+)|=~ \/(.+)\/)$/.exec(when);
      assert.ok(clause !== null && clause[1] === missionTree.MISSIONS_VIEW, `${command} stands on a row of the view: ${when}`);
      return clause[2] !== undefined ? clause[2] === context : new RegExp(clause[3]).test(context ?? '');
    })
    .sort((one, other) => (one.group < other.group ? -1 : one.group > other.group ? 1 : 0));
  const inline = (entry: { group: string }): boolean => entry.group.startsWith('inline');
  return { inline: offered.filter(inline).map((each) => each.command), menu: offered.filter((each) => !inline(each)).map((each) => each.command) };
}

/** The row element of the idea labelled `label`, as the editor hands it to a row's action. */
function ideaElement(label: string): unknown {
  const group = provider.getChildren().find((each) => provider.getTreeItem(each).label === IDEAS_LABEL);
  return provider.getChildren(group).find((row) => provider.getTreeItem(row).label === label);
}

test("an idea's row promotes the idea at once, asking nothing, on the variant chosen there, held under the idea's path", async () => {
  const FRESH = 'ideas/a-fresh/';
  stored.delete(selections.PROJECT_SELECTIONS_KEY);
  const notice = '1 open question stands: a promotion leaves it unanswered.';
  assert.ok(ideaItem('Fresh idea').tooltip?.includes(`\nPromote to mission: sonnet medium (Claude Code · sonnet · medium)\n${notice}\n`), ideaItem('Fresh idea').tooltip);
  assert.ok(!ideaItem('Reviewed idea').tooltip?.includes('unanswered'), 'with no open question no such line stands');

  const [before, asked, picks] = [terminals.length, inputPrompts.length, quickPicks.length];
  nextPick = 'quick';
  await commands.get(missionTree.PICK_PROMOTION_COMMAND)?.(ideaElement('Fresh idea'));
  nextPick = undefined;
  assert.strictEqual(quickPicks.length, picks + 1);
  assert.deepStrictEqual(quickPicks[picks].items.map((each) => each.label), ['sonnet medium', 'quick']);
  assert.strictEqual(terminals.length, before, 'a pick starts no run');
  assert.ok(ideaItem('Fresh idea').tooltip?.includes('\nPromote to mission: quick (Antigravity · gemini-4-argon · low)\n'));

  notices.length = 0;
  await commands.get(missionTree.PROMOTE_IDEA_COMMAND)?.(ideaElement('Fresh idea'));
  assert.strictEqual(terminals.length, before + 1);
  const run = terminals[before];
  assert.strictEqual(run.name, `Gurita: promote-mission-idea-to-delivery (${FRESH})`);
  assert.strictEqual(run.options.env?.GURITA_IDEA_PATH, FRESH);
  assert.ok(run.options.shellArgs?.some((arg) => arg.startsWith('agy -p "/gurita:promote-mission-idea-to-delivery')));
  assert.deepStrictEqual([inputPrompts.length, quickPicks.length, notices.length], [asked, picks + 1, 0], 'no question is asked');
  assert.strictEqual(ideaItem('Fresh idea').iconPath?.id, missionTree.RUNNING_ICON);

  // Clicked again while that run goes, the promotion is queued directly behind it, on the variant the row stands on by then.
  stored.delete(selections.PROJECT_SELECTIONS_KEY);
  const unqueued = ideaItem('Fresh idea');
  const drawn = redraws;
  await commands.get(missionTree.PROMOTE_IDEA_COMMAND)?.(ideaElement('Fresh idea'));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(redraws > drawn, "a change of the queue redraws the tree, the queue's window never opened");
  assert.strictEqual(ideaItem('Fresh idea').description, `${unqueued.description} · 1 queued`);
  assert.deepStrictEqual(
    storedCanvasQueue(context.workspaceState).nodes.map(({ state, run: queued, subject, released }) => [state, queued, subject, released]),
    // The run by hand is given its node once the click waits behind it.
    ([['waiting', 'sonnet medium'], ['running', 'quick']] as const).map(([state, variant]) => [state, { kind: 'recipe', recipe: 'promote-mission-idea-to-delivery', variant }, { kind: 'idea', path: FRESH, title: 'Fresh idea' }, true]),
  );
  assert.deepStrictEqual([terminals.length, notices.length], [before + 1, 0]);
  stored.delete(CANVAS_QUEUE_KEY);
  closeTerminal?.(run);
});

test("a mission's and an idea's row closes on the count of its waiting actions, listed in its hover text, and a row with none waiting is drawn as with no queue", () => {
  const drawn = () => [...items(), ...ideaItems()].map(({ label, description, tooltip }) => ({ label, description, tooltip }));
  const nodes = (subject: object, ...actions: [string, string, string, object?][]) =>
    actions.map(([id, state, recipe, values = {}], at) => ({
      id,
      state,
      run: { kind: 'recipe', recipe, variant: 'default' },
      values,
      subject,
      waitsFor: at === 0 ? [] : [actions[at - 1][0]],
      place: { x: 0, y: 0 },
      // One only laid out waits as any other.
      released: id !== 'a3',
    }));
  stored.delete(CANVAS_QUEUE_KEY);
  const before = drawn();
  // The queue of rows kept before the canvas shows nowhere.
  stored.set('gurita.queue', { paused: true, rows: [{ id: 'b', kind: 'mission', path: BETA, title: 'Beta mission', actions: [{ id: 'o1', state: 'waiting', run: { kind: 'autoAssign' }, values: {} }] }] });
  stored.set(CANVAS_QUEUE_KEY, {
    paused: true,
    nodes: [
      ...nodes({ kind: 'mission', path: ALPHA, title: 'Alpha mission' }, ['a1', 'done', 'Review requirements'], ['a2', 'waiting', 'answer-open-question', { 'Short Title': 'Scope', 'answer text': 'All' }], ['a3', 'waiting', 'Finish mission']),
      ...nodes({ kind: 'mission', path: BETA, title: 'Beta mission' }, ['b1', 'done', 'Finish mission']),
      ...nodes({ kind: 'idea', path: 'ideas/b-open/', title: 'Open idea' }, ['i1', 'waiting', 'review-mission-idea']),
    ],
  });
  const queued: Record<string, [string, string]> = {
    'Alpha mission': [' · 2 queued', '\nQueued actions: 2\n1. Answer (Scope)\n2. Finish mission'],
    'Open idea': [' · 1 queued', '\nQueued actions: 1\n1. Review idea'],
  };
  assert.deepStrictEqual(
    drawn(),
    before.map((each) => {
      const [count, list] = queued[each.label] ?? [];
      return count === undefined ? each : { ...each, description: `${each.description}${count}`, tooltip: `${each.tooltip}${list}` };
    }),
  );
  stored.delete(CANVAS_QUEUE_KEY);
  stored.delete('gurita.queue');
});

test("a handed-over idea's row holds no control that starts a run, every other idea's row the promotion inline and in its context menu", async () => {
  assert.deepStrictEqual(
    ideaItems().map((each) => [each.label, each.contextValue]),
    [
      ['Fresh idea', missionTree.IDEA_ROW_CONTEXT],
      ['Open idea', missionTree.IDEA_ROW_CONTEXT],
      ['Reviewed idea', missionTree.IDEA_ROW_CONTEXT],
      ['Handed idea', missionTree.HANDED_OVER_ROW_CONTEXT],
      ['Broken idea', missionTree.IDEA_ROW_CONTEXT],
    ],
  );
  const before = terminals.length;
  await commands.get(missionTree.PROMOTE_IDEA_COMMAND)?.(ideaElement('Handed idea'));
  await commands.get(missionTree.PROMOTE_IDEA_COMMAND)?.();
  assert.strictEqual(terminals.length, before);

  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const both = [missionTree.PROMOTE_IDEA_COMMAND, missionTree.PICK_PROMOTION_COMMAND];
  assert.deepStrictEqual(rowMenu(missionTree.IDEA_ROW_CONTEXT).inline, both);
  assert.deepStrictEqual(rowMenu(missionTree.IDEA_ROW_CONTEXT).menu.slice(0, 2), both);
  for (const command of both) {
    const contributed = manifest.contributes.commands.find((each: { command: string }) => each.command === command);
    assert.match(contributed.icon, /^\$\([a-z-]+\)$/);
  }
});

test("the manifest offers the three entries in every idea row's context menu, a handed-over one's holding them alone, and hides their commands from the Command Palette", () => {
  const ordered = [
    [missionTree.OPEN_IDEA_DOCUMENT_COMMAND, 'Open idea.md'],
    [missionTree.REVEAL_IDEA_COMMAND, 'Reveal in Explorer View'],
    [missionTree.COPY_IDEA_PATH_COMMAND, 'Copy Idea Path'],
  ];
  const three = ordered.map(([command]) => command);
  const both = [missionTree.PROMOTE_IDEA_COMMAND, missionTree.PICK_PROMOTION_COMMAND];
  assert.deepStrictEqual(rowMenu(ideaItem('Fresh idea').contextValue), { inline: both, menu: [...both, ...three] });
  assert.deepStrictEqual(rowMenu(ideaItem('Handed idea').contextValue), { inline: [], menu: three });
  for (const context of [missionTree.MISSION_ROW_CONTEXT, missionTree.STARTING_ROW_CONTEXT, undefined]) {
    assert.ok(!rowMenu(context).menu.some((command) => three.includes(command)), `no row of the context ${context} offers one`);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  for (const [command, title] of ordered) {
    assert.strictEqual(manifest.contributes.commands.find((each: { command: string }) => each.command === command)?.title, title);
    assert.ok(
      manifest.contributes.menus.commandPalette.some((entry: { command: string; when: string }) => entry.command === command && entry.when === 'false'),
      `${command} is hidden from the Command Palette`,
    );
  }
});

test("an idea row's context menu opens its idea.md, selects its directory in the Explorer, and copies its path, a handed-over idea's row alike", async () => {
  shownDocuments.length = 0;
  executed.length = 0;
  const ideas = [
    ['Fresh idea', 'ideas/a-fresh/'],
    ['Handed idea', 'ideas/d-handed/'],
  ];
  for (const [label, idea] of ideas) {
    await commands.get(missionTree.OPEN_IDEA_DOCUMENT_COMMAND)?.(ideaElement(label));
    assert.deepStrictEqual(shownDocuments.splice(0), [path.join(root, idea, 'idea.md')]);
    await commands.get(missionTree.REVEAL_IDEA_COMMAND)?.(ideaElement(label));
    assert.deepStrictEqual(executed.splice(0), [{ id: missionTree.REVEAL_IN_EXPLORER, args: [{ fsPath: path.resolve(root, idea) }] }]);
    clipboardText = undefined;
    await commands.get(missionTree.COPY_IDEA_PATH_COMMAND)?.(ideaElement(label));
    assert.strictEqual(clipboardText, idea, 'the path stands as --idea takes it, trailing slash included');
  }

  const [element, file] = [ideaElement('Fresh idea'), path.join(root, 'ideas/a-fresh/idea.md')];
  const before = errors.length;
  fs.renameSync(file, `${file}.moved`);
  try {
    await commands.get(missionTree.OPEN_IDEA_DOCUMENT_COMMAND)?.(element);
  } finally {
    fs.renameSync(`${file}.moved`, file);
  }
  assert.deepStrictEqual(errors.slice(before), [missionTree.openFailure('ideas/a-fresh/idea.md', `cannot open ${file}`)]);

  clipboardText = undefined;
  for (const command of [missionTree.OPEN_IDEA_DOCUMENT_COMMAND, missionTree.REVEAL_IDEA_COMMAND, missionTree.COPY_IDEA_PATH_COMMAND]) {
    await commands.get(command)?.(missionElement('Alpha mission'));
    await commands.get(command)?.();
  }
  await commands.get(missionTree.COPY_MISSION_PATH_COMMAND)?.(ideaElement('Fresh idea'));
  assert.deepStrictEqual([shownDocuments, executed, clipboardText], [[], [], undefined], 'run with no row of its kind, a command does nothing');
});

test('New idea with no folder open shows an error notification and asks for nothing, from its row and from the Command Palette alike', async () => {
  const row = item('New idea').command;
  assert.strictEqual(row?.command, missionTree.STARTING_COMMANDS.discussGoal, "the row's click runs the command the Command Palette offers");
  const [started, opened] = [terminals.length, webviewPanels.length];
  for (const folders of [undefined, []]) {
    workspace.folders = folders;
    await refreshUntil(() => view.message !== undefined, 'the view shows the failed read');
    for (const shown of [true, false]) {
      if (shown) {
        items();
      }
      errors.length = 0;
      inputPrompts.length = 0;
      await commands.get(row.command)?.();
      assert.deepStrictEqual(errors, [pane.NEW_IDEA_NO_FOLDER], 'it says so in one error notification');
      assert.deepStrictEqual(inputPrompts, [], 'and asks for nothing');
      pane.forgetStartingOffers();
    }
    workspace.folders = [{ uri: { fsPath: root } }];
    await refreshUntil(() => view.message === undefined, 'the read is drawn again');
  }
  assert.strictEqual(webviewPanels.length, opened, 'no input panel opens');
  assert.strictEqual(terminals.length, started, 'and no run starts');
  errors.length = 0;
});

test('New idea runs as usual while the ideas cannot be read', async () => {
  const aside = path.join(root, 'ideas-aside');
  const stood = fs.existsSync(path.join(root, 'ideas'));
  if (stood) {
    fs.renameSync(path.join(root, 'ideas'), aside);
  }
  fs.symlinkSync('ideas', path.join(root, 'ideas'));
  await refreshUntil(() => ideaItems()[0].label === missionTree.IDEAS_FAILURE_LABEL, 'the failed read is drawn');
  const started = terminals.length;
  errors.length = 0;
  inputPrompts.length = 0;
  inputAnswers.push('Ship it.');
  await commands.get(missionTree.STARTING_COMMANDS.discussGoal)?.();
  assert.deepStrictEqual(errors, [], 'nothing is refused');
  assert.strictEqual(inputPrompts.length, 1, 'the idea is asked for');
  assert.deepStrictEqual(terminals.slice(started).map((each) => [each.name, each.options.cwd, each.options.env?.GURITA_IDEA_DESCRIPTION]), [
    ['Gurita: discuss-new-mission-idea', root, 'Ship it.'],
  ]);
  closeTerminal?.(terminals[started]);
  fs.unlinkSync(path.join(root, 'ideas'));
  if (stood) {
    fs.renameSync(aside, path.join(root, 'ideas'));
  }
  await refreshUntil(() => ideaItems()[0].label !== missionTree.IDEAS_FAILURE_LABEL, 'the read is drawn again');
});

test('New idea run from the Command Palette while the view is not shown runs the variant remembered now, not the one the row last drew', async () => {
  const row = provider.getChildren().find((each) => provider.getTreeItem(each).label === 'New idea');
  nextPick = 'quick';
  await commands.get(missionTree.PICK_VARIANT_COMMAND)?.(row);
  nextPick = undefined;
  // The redraw the pick asked for resolves no row, as the editor resolves none of a view not shown.
  const started = terminals.length;
  inputAnswers.push('Ship it.');
  await commands.get(missionTree.STARTING_COMMANDS.discussGoal)?.();
  assert.strictEqual(terminals.length, started + 1);
  assert.ok(terminals[started].options.shellArgs?.some((arg) => arg.startsWith('agy -i "/gurita:discuss-new-mission-idea')), String(terminals[started].options.shellArgs));
  closeTerminal?.(terminals[started]);
  stored.delete(selections.PROJECT_SELECTIONS_KEY);
});

test("New idea and Settings run from the Command Palette in a session whose view was never shown, New idea on the variant remembered of the project's own recipe file", async () => {
  for (const each of context.subscriptions.splice(0) as { dispose(): void }[]) {
    each.dispose();
  }
  pane.forgetStartingOffers();
  assert.ok(!pane.liveReadStarted(), "the earlier session's read is released");
  const own = emptyProject();
  fs.writeFileSync(
    path.join(own, 'gurita_recipes.md'),
    '### discuss-new-mission-idea\n\n#### ours\n```\nclaude "/gurita:discuss-new-mission-idea <idea description>" --model "opus" --effort low; # interactive\n```\n',
  );
  workspace.folders = [{ uri: { fsPath: own } }];
  stored.set(selections.PROJECT_SELECTIONS_KEY, { 'discuss-new-mission-idea': 'ours' });
  extension.activate(context);
  const started = terminals.length;
  errors.length = 0;
  inputAnswers.push('Ship it.');
  await commands.get(missionTree.STARTING_COMMANDS.discussGoal)?.();
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(terminals.length, started + 1, 'the run starts with no row ever drawn');
  assert.strictEqual(terminals[started].options.cwd, own);
  assert.ok(terminals[started].options.shellArgs?.some((arg) => arg.includes('"opus"')), String(terminals[started].options.shellArgs));
  assert.deepStrictEqual(stored.get(selections.PROJECT_SELECTIONS_KEY), { 'discuss-new-mission-idea': 'ours' }, 'and the remembered variant is kept');
  closeTerminal?.(terminals[started]);

  // An earlier test may have left the one Settings window open, which the command then brings forward.
  const shown = () => webviewPanels.filter((each) => each.viewType === settingsWindow.SETTINGS_VIEW_TYPE).reduce((count, each) => count + 1 + each.reveals, 0);
  const before = shown();
  await commands.get(settingsWindow.SETTINGS_COMMAND)?.();
  assert.strictEqual(shown(), before + 1, 'Settings opens its window or brings it forward');
  stored.delete(selections.PROJECT_SELECTIONS_KEY);
});

test('Open Idea… run in a session whose view was never shown starts the live read and waits for it to settle', async () => {
  for (const each of context.subscriptions.splice(0) as { dispose(): void }[]) {
    each.dispose();
  }
  assert.ok(!pane.liveReadStarted(), "the earlier session's read is released");
  const own = emptyProject();
  fs.mkdirSync(path.join(own, 'ideas', 'only'), { recursive: true });
  fs.writeFileSync(path.join(own, 'ideas', 'only', 'idea.md'), '# Only idea\n\n## Goal\n\nA goal.\n');
  workspace.folders = [{ uri: { fsPath: own } }];
  extension.activate(context);
  errors.length = 0;
  notices.length = 0;
  assert.deepStrictEqual(await openIdeaPicks(), [['Only idea', 'ideas/only/']]);
  assert.deepStrictEqual([errors, notices], [[], []], 'the pending read is told as neither a failure nor an empty list');
});
