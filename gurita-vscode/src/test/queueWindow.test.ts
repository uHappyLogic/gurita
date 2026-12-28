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
const model = require('../canvasQueue') as typeof import('../canvasQueue');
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
const subject = { kind: 'mission', path: ALPHA, title: 'Alpha' } as const;
/** A queue left paused, so that its opening starts nothing, of a node done, one running, and one only laid out. */
const QUEUE: import('../canvasQueue').CanvasQueue = {
  paused: true,
  nodes: [
    { id: 'a0', subject, state: 'done', run: { kind: 'autoAssign' }, values: {}, waitsFor: [], place: { x: 0, y: 0 }, released: true },
    { id: 'a1', subject, state: 'running', run: { kind: 'recipe', recipe: 'Complete tasks', variant: 'per-task assignment' }, values: {}, waitsFor: ['a0'], place: { x: 260, y: 0 }, released: true },
    { id: 'a2', subject, state: 'waiting', run: { kind: 'recipe', recipe: 'Finish mission', variant: 'nowhere' }, values: {}, waitsFor: ['a1'], place: { x: 520, y: 0 }, released: false },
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
function last(panel: StubPanel): import('../canvasPosted').PostedCanvas {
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
  stored.set(model.CANVAS_QUEUE_KEY, QUEUE);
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
  assert.strictEqual(posted.paused, true);
  assert.deepStrictEqual(posted.nodes.map(({ id, title, name, place }) => [id, title, name, place.x]), [['a0', 'Alpha', 'Auto-assign', 0], ['a1', 'Alpha', 'Complete tasks', 260], ['a2', 'Alpha', 'Finish mission', 520]]);
  assert.deepStrictEqual(posted.lines.map(({ from, to, progress }) => [from, to, progress]), [['a0', 'a1', 'done'], ['a1', 'a2', 'running']]);
  assert.match(posted.nodes[2].hover, /The recipes hold no such variant now\./, 'the recipes were read');
});

test("a running node follows its run: its start, and the task in flight as the run reaches it", async () => {
  const [panel] = panels;
  const running = () => last(panel).nodes.find(({ id }) => id === 'a1');
  assert.strictEqual(running()?.started, undefined, 'no run is going yet');
  const before = Math.floor(Date.now() / 1000);
  assert.ok(runs.startTaskRun(context, home, ALPHA, 'Complete tasks', ['loop'], undefined, 'per-task assignment'));
  const started = running()?.started;
  assert.ok(started !== undefined && started >= before, "the run's start is posted at once");
  const { args } = terminals[0];
  fs.writeFileSync(args[args.indexOf('--session-file') + 1], JSON.stringify({ sessions: [{ title: 'Build It', harness: 'claude', session_id: 'one', started: before }] }));
  await until(() => running()?.line === 'Build It', 'the task in flight is posted');
  closeTerminal?.(terminals[0]);
  assert.strictEqual(running()?.started, undefined, 'the clock goes with the run');
});

test('the control pauses the whole queue and resumes it in the stored queue, and nothing else in it changes', async () => {
  const [panel] = panels;
  stored.set(model.CANVAS_QUEUE_KEY, QUEUE);
  panel.receive?.({ type: 'setPaused', paused: 'no' });
  panel.receive?.({ type: 'setPaused', paused: false });
  await until(() => !last(panel).paused, 'the resumption is posted');
  assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), { ...QUEUE, paused: false });
  failing = true;
  panel.receive?.({ type: 'setPaused', paused: true });
  await until(() => errors.length > 0, 'the failure is told');
  failing = false;
  assert.deepStrictEqual(errors, ['The queue was not paused: the disk is full']);
  assert.strictEqual(last(panel).paused, false, 'the window shows what is kept');
  panel.receive?.({ type: 'setPaused', paused: true });
  await until(() => last(panel).paused, 'the pause is posted');
  assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), QUEUE);
});

test('the control clears everything done with the lines from it, and with nothing done any more tells so and changes nothing', async () => {
  const [panel] = panels;
  assert.strictEqual(last(panel).clearable, true);
  panel.receive?.({ type: 'clearDone' });
  await until(() => !last(panel).clearable, 'what is left is posted');
  const left = model.storedCanvasQueue(context.workspaceState);
  assert.deepStrictEqual(left.nodes.map(({ id, waitsFor }) => [id, waitsFor]), [['a1', []], ['a2', ['a1']]]);
  errors.length = 0;
  const posts = panel.posted.length;
  panel.receive?.({ type: 'clearDone' });
  await until(() => errors.length > 0, 'the refusal is told');
  assert.deepStrictEqual(errors, ['What is done was not cleared: nothing there is done.']);
  assert.strictEqual(panel.posted.length, posts + 1, 'the page is drawn from what stands');
  assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), left);
});

test('a change of the queue made anywhere is posted to the open window at once', async () => {
  const [panel] = panels;
  const { changeCanvas } = require('../canvasKeeping') as typeof import('../canvasKeeping');
  const { moveNode } = require('../canvasChanges') as typeof import('../canvasChanges');
  await changeCanvas(context, 'It was not moved', (queue) => moveNode(queue, 'a2', { x: 7, y: 9 }));
  assert.deepStrictEqual(last(panel).nodes.find(({ id }) => id === 'a2')?.place, { x: 7, y: 9 });
});

test('a node dropped on the page is kept there, whatever its state, changing nothing else, and stands there again in a page loaded anew and after a reload', async () => {
  const [panel] = panels;
  const { dueNodes } = require('../canvasDue') as typeof import('../canvasDue');
  const before = model.storedCanvasQueue(context.workspaceState);
  const place = (id: string) => last(panel).nodes.find((node) => node.id === id)?.place;
  const dropped = { a1: { x: -80.25, y: 410 }, a2: { x: 33, y: -12.5 } };
  panel.receive?.({ type: 'moveNode', id: 'a1', place: dropped.a1 });
  panel.receive?.({ type: 'moveNode', id: 'a2', place: dropped.a2 });
  await until(() => place('a2')?.x === 33, 'the drop is posted');
  const kept = model.storedCanvasQueue(context.workspaceState);
  assert.deepStrictEqual(kept, { ...before, nodes: before.nodes.map((node) => ({ ...node, place: dropped[node.id as 'a1' | 'a2'] })) });
  assert.deepStrictEqual(dueNodes({ ...kept, paused: false }), dueNodes({ ...before, paused: false }));
  // A page shown again after its tab was hidden is loaded anew, and a reload reads the queue from what was written.
  stored.set(model.CANVAS_QUEUE_KEY, JSON.parse(JSON.stringify(stored.get(model.CANVAS_QUEUE_KEY))));
  panel.posted.length = 0;
  panel.receive?.({ type: 'ready' });
  assert.deepStrictEqual([place('a1'), place('a2')], [dropped.a1, dropped.a2]);
});

test('a drop that cannot be kept is told, the page drawn from what stands, and one not in form is passed over', async () => {
  const [panel] = panels;
  const before = model.storedCanvasQueue(context.workspaceState);
  const told = async (id: string, message: string) => {
    errors.length = 0;
    const posts = panel.posted.length;
    panel.receive?.({ type: 'moveNode', id, place: { x: 1, y: 1 } });
    await until(() => errors.length > 0 && panel.posted.length > posts, 'the page is posted what stands');
    assert.deepStrictEqual(errors, [message]);
    assert.deepStrictEqual(last(panel).nodes.map((node) => node.place), before.nodes.map((node) => node.place));
  };
  failing = true;
  await told('a2', 'The action was not moved: the disk is full');
  failing = false;
  await told('a9', 'The action was not moved: the action is no longer in the queue.');
  const posts = panel.posted.length;
  for (const wrong of [{ id: 'a2' }, { id: 'a2', place: null }, { id: 'a2', place: { x: 1 } }, { id: 7, place: { x: 1, y: 1 } }]) {
    panel.receive?.({ type: 'moveNode', ...wrong });
  }
  assert.strictEqual(panel.posted.length, posts);
  assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), before);
});

test('lines drawn on the page have a node wait for as many others as lead to it, also from the end of one mission to the start of the next, and one cut ends its wait alone', async () => {
  const [panel] = panels;
  const node = (id: string, path: string, changes: object = {}) =>
    ({ id, subject: { kind: 'mission', path, title: path }, state: 'waiting', run: { kind: 'autoAssign' }, values: {}, waitsFor: [], place: { x: 0, y: 0 }, released: false, ...changes }) as import('../canvasQueue').CanvasNode;
  const queue = { paused: true, nodes: [node('m1', ALPHA), node('m2', ALPHA, { released: true }), node('n1', 'mission_beta/'), node('n2', 'mission_beta/', { waitsFor: ['gone'] })] };
  stored.set(model.CANVAS_QUEUE_KEY, queue);
  const waits = () => model.storedCanvasQueue(context.workspaceState).nodes.map(({ waitsFor }) => waitsFor);
  errors.length = 0;
  for (const [from, to] of [['m1', 'm2'], ['m2', 'n1'], ['m1', 'n1'], ['n1', 'n2']]) {
    panel.receive?.({ type: 'drawLine', from, to });
    await until(() => last(panel).lines.some((line) => line.from === from && line.to === to), 'the line is posted');
  }
  assert.deepStrictEqual(waits(), [[], ['m1'], ['m2', 'm1'], ['gone', 'n1']]);
  for (const [from, to] of [['m1', 'n1'], ['gone', 'n2']]) {
    panel.receive?.({ type: 'cutLine', from, to });
    await until(() => !last(panel).lines.some((line) => line.from === from && line.to === to), 'the cut is posted');
  }
  assert.deepStrictEqual(waits(), [[], ['m1'], ['m2'], ['n1']]);
  const kept = model.storedCanvasQueue(context.workspaceState);
  assert.deepStrictEqual(kept.nodes.map(({ waitsFor, ...rest }) => rest), queue.nodes.map(({ waitsFor, ...rest }) => rest), 'nothing else of a node changes, its release included');
  assert.deepStrictEqual(errors, []);
});

test('a line that would close a circle is refused with its nodes named, as is any other the queue does not take, and the canvas stays as it was', async () => {
  const [panel] = panels;
  const before = model.storedCanvasQueue(context.workspaceState);
  const told = async (message: object, text: string) => {
    errors.length = 0;
    const posts = panel.posted.length;
    panel.receive?.(message);
    await until(() => errors.length > 0 && panel.posted.length > posts, 'the refusal is told and the page drawn from what stands');
    assert.deepStrictEqual(errors, [text]);
    assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), before);
    assert.deepStrictEqual(last(panel).lines.map(({ from, to }) => [from, to]), [['m1', 'm2'], ['m2', 'n1'], ['n1', 'n2']]);
  };
  const [first, second, third] = ['Auto-assign (number 1 added) of mission_alpha/', 'Auto-assign (number 2 added) of mission_alpha/', 'Auto-assign (number 1 added) of mission_beta/'];
  await told({ type: 'drawLine', from: 'n1', to: 'm1' }, `The line was not drawn: the line would lead back. ${third} waits for ${second}, ${second} for ${first}, and ${first} would wait for ${third}.`);
  await told({ type: 'drawLine', from: 'm1', to: 'm2' }, 'The line was not drawn: the line stands already.');
  await told({ type: 'drawLine', from: 'm1', to: 'z9' }, 'The line was not drawn: the action is no longer in the queue.');
  await told({ type: 'cutLine', from: 'm1', to: 'n1' }, 'The line was not cut: the line does not stand any more.');
  failing = true;
  errors.length = 0;
  panel.receive?.({ type: 'cutLine', from: 'm1', to: 'm2' });
  await until(() => errors.length > 0, 'the failure is told');
  failing = false;
  assert.deepStrictEqual(errors, ['The line was not cut: the disk is full']);
  assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), before);
  const posts = panel.posted.length;
  for (const wrong of [{ type: 'drawLine', from: 'm1' }, { type: 'cutLine', from: 7, to: 'm2' }]) {
    panel.receive?.(wrong);
  }
  assert.strictEqual(panel.posted.length, posts);
});

test('the control of a flow releases the nodes that flow holds by then and no other, under a pause too, and one added later is only laid out until the flow is started again', async () => {
  const [panel] = panels;
  const { addBehind } = require('../canvasLines') as typeof import('../canvasLines');
  const { changeCanvas } = require('../canvasKeeping') as typeof import('../canvasKeeping');
  const node = (id: string, waitsFor: string[], released = false) =>
    ({ id, subject, state: 'waiting', run: { kind: 'autoAssign' }, values: {}, waitsFor, place: { x: 0, y: 0 }, released }) as import('../canvasQueue').CanvasNode;
  const queue = { paused: true, nodes: [node('m1', []), node('m2', ['m1']), node('m3', ['m1'], true), node('n1', [])] };
  stored.set(model.CANVAS_QUEUE_KEY, queue);
  const laidOut = () => last(panel).nodes.filter((each) => each.laidOut).map(({ id }) => id);
  const kept = () => model.storedCanvasQueue(context.workspaceState);
  errors.length = 0;
  queueWindow.postQueue(context);
  assert.deepStrictEqual(laidOut(), ['m1', 'm2', 'n1']);
  panel.receive?.({ type: 'startFlow', id: 'm2' });
  await until(() => laidOut().length === 1, 'the start is posted');
  assert.deepStrictEqual(kept(), { ...queue, nodes: queue.nodes.map((each) => ({ ...each, released: each.id !== 'n1' })) }, 'nothing else changes, the pause included');
  await changeCanvas(context, 'It was not added', (now) => addBehind(now, { id: 'm4', subject, run: { kind: 'autoAssign' }, values: {} }, 'm2'));
  assert.deepStrictEqual(laidOut(), ['n1', 'm4']);
  assert.deepStrictEqual(last(panel).flows, [{ nodes: ['m1', 'm2', 'm3', 'm4'], toStart: true }, { nodes: ['n1'], toStart: true }]);
  panel.receive?.({ type: 'startFlow', id: 'm4' });
  await until(() => laidOut().length === 1, 'the further start is posted');
  assert.deepStrictEqual([laidOut(), errors], [['n1'], []]);
});

test('a flow with nothing left to start, one whose node is gone, and a start that cannot be kept are told and change nothing', async () => {
  const [panel] = panels;
  const before = model.storedCanvasQueue(context.workspaceState);
  const told = async (id: string, text: string) => {
    errors.length = 0;
    const posts = panel.posted.length;
    panel.receive?.({ type: 'startFlow', id });
    await until(() => errors.length > 0 && panel.posted.length > posts, 'it is told and the page drawn from what stands');
    assert.deepStrictEqual(errors, [`The flow was not started: ${text}`]);
    assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), before);
  };
  await told('m1', 'its flow holds no action still to be started.');
  await told('z9', 'the action is no longer in the queue.');
  failing = true;
  errors.length = 0;
  panel.receive?.({ type: 'startFlow', id: 'n1' });
  await until(() => errors.length > 0, 'the failure is told');
  failing = false;
  assert.deepStrictEqual(errors, ['The flow was not started: the disk is full']);
  assert.deepStrictEqual(model.storedCanvasQueue(context.workspaceState), before);
  const posts = panel.posted.length;
  panel.receive?.({ type: 'startFlow' });
  assert.strictEqual(panel.posted.length, posts);
});

test('a closed window is posted nothing, and the command opens it afresh', () => {
  const [panel] = panels;
  panel.close?.();
  const count = panel.posted.length;
  queueWindow.postQueue(context);
  panel.receive?.({ type: 'setPaused', paused: false });
  assert.strictEqual(panel.posted.length, count);
  assert.strictEqual(model.storedCanvasQueue(context.workspaceState).paused, true);
  commands.get(queueWindow.QUEUE_COMMAND)?.();
  assert.strictEqual(panels.length, 2);
});
