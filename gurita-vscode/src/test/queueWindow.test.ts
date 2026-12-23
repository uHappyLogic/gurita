import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
// The queue's window against a stub of the `vscode` module standing in for the editor: the manifest's
// command and icon actions, the one panel the activated extension opens, and what its page is posted
// from the stored queue, the recipes, and the runs going.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

// The person's variant store and recipe file are read from the home directory.
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-queue-home-'));
process.env.HOME = home;
process.on('exit', () => fs.rmSync(home, { recursive: true, force: true }));

const disposable = { dispose(): void {} };

/** A webview panel the stub's editor created. */
interface StubPanel {
  viewType: string;
  title: string;
  icon?: string;
  html: string;
  reveals: number;
  posted: import('../queueWindow').QueueMessage[];
  receive?: (message: unknown) => void;
  close?: () => void;
}
const panels: StubPanel[] = [];

/** A terminal the stub's editor created, with its runner arguments. */
interface StubTerminal {
  args: string[];
  show(): void;
  dispose(): void;
}
const terminals: StubTerminal[] = [];
let closeTerminal: ((terminal: StubTerminal) => void) | undefined;

const commands = new Map<string, (...args: unknown[]) => unknown>();
const serialized: string[] = [];
const errors: string[] = [];

const stub = {
  env: { remoteName: undefined as string | undefined },
  Uri: {
    joinPath: (base: { path?: string }, ...segments: string[]) => ({ path: [base.path, ...segments].join('/') }),
    file: (fsPath: string) => ({ fsPath }),
  },
  ViewColumn: { Active: -1 },
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  TreeItem: class {},
  ThemeIcon: class {
    constructor(readonly id: string) {}
  },
  ThemeColor: class {
    constructor(readonly id: string) {}
  },
  EventEmitter: class {
    readonly event = () => disposable;
    fire(): void {}
    dispose(): void {}
  },
  RelativePattern: class {},
  commands: {
    registerCommand: (id: string, run: (...args: unknown[]) => unknown) => {
      commands.set(id, run);
      return disposable;
    },
  },
  workspace: {
    workspaceFolders: undefined,
    getConfiguration: () => ({ get: () => undefined }),
    createFileSystemWatcher: () => ({ onDidCreate: () => disposable, onDidChange: () => disposable, onDidDelete: () => disposable, dispose(): void {} }),
    registerTextDocumentContentProvider: () => disposable,
  },
  window: {
    createWebviewPanel(viewType: string, title: string): unknown {
      const record: StubPanel = { viewType, title, html: '', reveals: 0, posted: [] };
      panels.push(record);
      return {
        visible: true,
        set iconPath(icon: { id: string }) {
          record.icon = icon.id;
        },
        reveal: () => record.reveals++,
        webview: {
          set html(html: string) {
            record.html = html;
          },
          cspSource: 'stub-csp',
          asWebviewUri: (uri: { path: string }) => ({ toString: () => `webview:${uri.path}` }),
          onDidReceiveMessage: (listener: (message: unknown) => void) => {
            record.receive = listener;
            return disposable;
          },
          postMessage: (message: import('../queueWindow').QueueMessage) => {
            record.posted.push(message);
            return Promise.resolve(true);
          },
        },
        onDidDispose: (listener: () => void) => {
          record.close = listener;
          return disposable;
        },
        onDidChangeViewState: () => disposable,
      };
    },
    registerWebviewPanelSerializer: (viewType: string) => {
      serialized.push(viewType);
      return disposable;
    },
    createTreeView: () => ({ ...disposable, message: undefined }),
    createTerminal(options: { shellArgs?: string[] }): StubTerminal {
      const terminal = { args: options.shellArgs ?? [], show(): void {}, dispose(): void {} };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal: (listener: (terminal: StubTerminal) => void) => {
      closeTerminal = listener;
      return disposable;
    },
    showInformationMessage: () => Promise.resolve(undefined),
    showWarningMessage: () => Promise.resolve(undefined),
    showErrorMessage: (message: string) => {
      errors.push(message);
      return Promise.resolve(undefined);
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const extension = require('../extension') as typeof import('../extension');
const queueWindow = require('../queueWindow') as typeof import('../queueWindow');
const settingsWindow = require('../settingsWindow') as typeof import('../settingsWindow');
const pane = require('../pane') as typeof import('../pane');
const ideaWindow = require('../ideaWindow') as typeof import('../ideaWindow');
const missionTree = require('../missionTree') as typeof import('../missionTree');
const runs = require('../runs') as typeof import('../runs');
const model = require('../queue') as typeof import('../queue');
Module._load = load;

const PACKAGE = path.join(__dirname, '..', '..');
const manifest = JSON.parse(fs.readFileSync(path.join(PACKAGE, 'package.json'), 'utf8'));

const stored = new Map<string, unknown>();
/** Whether the next write of `workspaceState` fails. */
let failing = false;
const context = {
  subscriptions: [] as { dispose(): void }[],
  extensionUri: { path: '/extension' },
  asAbsolutePath: (file: string) => (file === 'bundled/shipped_recipes.md' ? path.join(PACKAGE, 'shipped_recipes.md') : `/extension/${file}`),
  secrets: { get: () => Promise.resolve(undefined) },
  workspaceState: {
    keys: () => [...stored.keys()],
    get: (key: string) => stored.get(key),
    update: (key: string, value: unknown) => {
      if (failing) {
        return Promise.reject(new Error('the disk is full'));
      }
      stored.set(key, value);
      return Promise.resolve();
    },
  },
} as unknown as import('vscode').ExtensionContext;

const ALPHA = 'mission_alpha/';
const QUEUE: import('../queue').Queue = {
  paused: false,
  rows: [
    {
      id: 'row-a',
      kind: 'mission',
      path: ALPHA,
      title: 'Alpha',
      actions: [
        { id: 'a1', state: 'running', run: { kind: 'recipe', recipe: 'Complete tasks', variant: 'per-task assignment' }, values: {} },
        { id: 'a2', state: 'waiting', run: { kind: 'recipe', recipe: 'Finish mission', variant: 'nowhere' }, values: {} },
      ],
    },
  ],
};

/** Waits until `condition` holds, failing with `what` after a few seconds. */
async function until(condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`timed out waiting until ${what}`);
}

/** The queue `panel`'s page was posted last. */
function last(panel: StubPanel): import('../queueBoxes').PostedQueue {
  const message = panel.posted.at(-1);
  assert.strictEqual(message?.type, 'queue');
  return message.queue;
}

extension.activate(context);

test('the manifest offers the Queue command in the Command Palette and as an icon beside Settings in every title bar holding the gear', () => {
  const contributed = manifest.contributes.commands.find((each: { command: string }) => each.command === queueWindow.QUEUE_COMMAND);
  assert.deepStrictEqual(contributed, { command: queueWindow.QUEUE_COMMAND, title: 'Queue', category: 'Gurita', icon: `$(${queueWindow.QUEUE_ICON})` });
  assert.ok(!manifest.contributes.menus.commandPalette.some((entry: { command: string }) => entry.command === queueWindow.QUEUE_COMMAND), 'nothing hides it from the Command Palette');
  const entry = (menu: string, command: string) => manifest.contributes.menus[menu].find((each: { command: string }) => each.command === command);
  assert.strictEqual(entry('view/title', queueWindow.QUEUE_COMMAND).when, `view == ${missionTree.MISSIONS_VIEW}`);
  assert.strictEqual(entry('editor/title', queueWindow.QUEUE_COMMAND).when, `activeWebviewPanelId == ${pane.MISSION_VIEW_TYPE} || activeWebviewPanelId == ${ideaWindow.IDEA_VIEW_TYPE}`);
  for (const menu of ['view/title', 'editor/title']) {
    const queue = entry(menu, queueWindow.QUEUE_COMMAND);
    const settings = entry(menu, settingsWindow.SETTINGS_COMMAND);
    assert.strictEqual(queue.when, settings.when, `${menu} shows both together`);
    assert.match(queue.group, /^navigation@\d$/, 'as an icon');
  }
  const codicons = JSON.parse(fs.readFileSync(path.join(PACKAGE, 'src', 'test', 'fixtures', 'codicons-1.107.0.json'), 'utf8'));
  assert.ok(codicons[queueWindow.QUEUE_ICON] !== undefined, 'the icon stands at the engine floor');
});

test('the window never opens by itself: not at activation, at a change of the queue, or after a reload', () => {
  stored.set(model.QUEUE_KEY, QUEUE);
  queueWindow.postQueue(context);
  pane.postRunning();
  assert.deepStrictEqual(panels, []);
  assert.ok(!serialized.includes(queueWindow.QUEUE_VIEW_TYPE), 'no serializer brings it back');
  assert.ok(!manifest.activationEvents.includes(`onWebviewPanel:${queueWindow.QUEUE_VIEW_TYPE}`));
});

test('the command opens the single window, revealing it while it is open, and its page is posted the stored queue', async () => {
  const run = commands.get(queueWindow.QUEUE_COMMAND);
  assert.ok(run !== undefined, 'activation registers the command');
  run();
  run();
  assert.strictEqual(panels.length, 1);
  const [panel] = panels;
  assert.deepStrictEqual([panel.viewType, panel.title, panel.icon, panel.reveals], ['gurita.queue', 'Gurita Queue', queueWindow.QUEUE_ICON, 1]);
  const scripts = [...panel.html.matchAll(/<script nonce="[^"]+" src="webview:([^"]+)"><\/script>/g)].map((match) => match[1]);
  assert.deepStrictEqual(scripts, ['/extension/out/webview/text.js', '/extension/out/webview/queue.js']);
  panel.receive?.({ type: 'ready' });
  const posted = last(panel);
  assert.strictEqual(posted.paused, false);
  assert.deepStrictEqual(posted.lanes.map((lane) => [lane.title, lane.boxes.map((box) => box.name)]), [['Alpha', ['Complete tasks', 'Finish mission']]]);
  assert.match(posted.lanes[0].boxes[1].hover, /The recipes hold no such variant now\./, 'the recipes were read');
});

test("a running action's box follows its run: its start, and the task in flight as the run reaches it", async () => {
  const [panel] = panels;
  assert.strictEqual(last(panel).lanes[0].boxes[0].started, undefined, 'no run is going yet');
  const before = Math.floor(Date.now() / 1000);
  assert.ok(runs.startTaskRun(context, home, ALPHA, 'Complete tasks', ['loop'], undefined, 'per-task assignment'));
  const started = last(panel).lanes[0].boxes[0].started;
  assert.ok(started !== undefined && started >= before, "the run's start is posted at once");
  const { args } = terminals[0];
  fs.writeFileSync(args[args.indexOf('--session-file') + 1], JSON.stringify({ sessions: [{ title: 'Build It', harness: 'claude', session_id: 'one', started: before }] }));
  await until(() => last(panel).lanes[0].boxes[0].line === 'Build It', 'the task in flight is posted');
  closeTerminal?.(terminals[0]);
  assert.strictEqual(last(panel).lanes[0].boxes[0].started, undefined, 'the clock goes with the run');
  // The run stood in for the queued action's own; started by no queue, it was taken into the row as one by hand.
  stored.set(model.QUEUE_KEY, QUEUE);
});

test('the control pauses the whole queue and resumes it in the stored queue, and nothing else in it changes', async () => {
  const [panel] = panels;
  panel.receive?.({ type: 'setPaused', paused: 'yes' });
  panel.receive?.({ type: 'setPaused', paused: true });
  await until(() => last(panel).paused, 'the pause is posted');
  assert.deepStrictEqual(model.storedQueue(context.workspaceState), { ...QUEUE, paused: true });
  failing = true;
  panel.receive?.({ type: 'setPaused', paused: false });
  await until(() => errors.length > 0, 'the failure is told');
  failing = false;
  assert.deepStrictEqual(errors, ['The queue was not resumed: the disk is full']);
  assert.strictEqual(last(panel).paused, true, 'the window shows what is kept');
  panel.receive?.({ type: 'setPaused', paused: false });
  await until(() => !last(panel).paused, 'the resumption is posted');
  assert.deepStrictEqual(model.storedQueue(context.workspaceState), QUEUE);
});

test('a closed window is posted nothing, and the command opens it afresh', () => {
  const [panel] = panels;
  panel.close?.();
  const count = panel.posted.length;
  queueWindow.postQueue(context);
  panel.receive?.({ type: 'setPaused', paused: true });
  assert.strictEqual(panel.posted.length, count);
  assert.strictEqual(model.storedQueue(context.workspaceState).paused, false);
  commands.get(queueWindow.QUEUE_COMMAND)?.();
  assert.strictEqual(panels.length, 2);
});
