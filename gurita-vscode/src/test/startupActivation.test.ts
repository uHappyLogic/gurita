import { test } from 'node:test';
import * as assert from 'node:assert';
import { CANVAS_QUEUE_KEY, CanvasQueue } from '../canvasQueue';
import { QUEUE_KEY } from '../queue';
// Activation at startup against a stub of the `vscode` module standing in for the editor, a fake
// global `WebSocket` standing in for Discord's Gateway, and an in-memory secret storage and
// `workspaceState`: the manifest activates the extension in every window through
// `onStartupFinished`, and activation starts the session's live read and opens the bridge's
// Gateway connection only where the project is connected, its token held, its server id set, and
// its category's id remembered with the number of the layout the extension makes; a project holding an
// earlier layout is told so in one notification and nothing is started for it. No network connection is
// opened and no mission is read from disk.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const disposable = { dispose(): void {} };

/** Every socket the bridge opened, by URL. */
const sockets: { url: string; closedWith?: number }[] = [];

class FakeSocket {
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  private readonly record: { url: string; closedWith?: number };

  constructor(url: string) {
    this.record = { url };
    sockets.push(this.record);
  }

  send(_data: string): void {}

  close(code?: number): void {
    this.record.closedWith = code;
  }
}

(globalThis as { WebSocket: unknown }).WebSocket = FakeSocket;

/** Every warning shown, with its items, the pick that answers one, and how many windows were opened. */
const warnings: { message: string; items: string[] }[] = [];
let warningPick: string | undefined;
let windowsOpened = 0;

/** The window's remote name as the stub's editor reports it: `undefined` in a local window. */
const env = { remoteName: undefined as string | undefined };

const stub = {
  env,
  Uri: {
    joinPath: (...parts: unknown[]) => ({ parts }),
    file: (fsPath: string) => ({ fsPath }),
  },
  ViewColumn: { Active: -1 },
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  TreeItem: class {
    constructor(
      readonly label: string,
      readonly collapsibleState: number,
    ) {}
  },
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
  RelativePattern: class {
    constructor(
      readonly base: unknown,
      readonly pattern: string,
    ) {}
  },
  commands: { registerCommand: () => disposable },
  workspace: {
    workspaceFolders: undefined,
    getConfiguration: () => ({ get: () => undefined }),
    createFileSystemWatcher: () => {
      const on = () => () => disposable;
      return { onDidCreate: on(), onDidChange: on(), onDidDelete: on(), dispose(): void {} };
    },
    registerTextDocumentContentProvider: () => disposable,
  },
  window: {
    registerWebviewPanelSerializer: () => disposable,
    registerTreeDataProvider: () => disposable,
    createTreeView: () => ({ ...disposable, message: undefined }),
    createWebviewPanel: () => {
      assert.ok(warningPick !== undefined, 'activation opens no window by itself');
      windowsOpened++;
      const webview = { html: '', cspSource: '', asWebviewUri: (uri: unknown) => uri, postMessage: () => Promise.resolve(true), onDidReceiveMessage: () => disposable };
      return { webview, visible: true, reveal(): void {}, onDidDispose: () => disposable, onDidChangeViewState: () => disposable, dispose(): void {} };
    },
    createTerminal: () => assert.fail('activation starts no run'),
    onDidCloseTerminal: () => disposable,
    showInformationMessage: () => Promise.resolve(undefined),
    showWarningMessage: (message: string, ...items: string[]) => {
      warnings.push({ message, items });
      return Promise.resolve(warningPick);
    },
    showErrorMessage: () => Promise.resolve(undefined),
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const extension = require('../extension') as typeof import('../extension');
const pane = require('../pane') as typeof import('../pane');
const bridge = require('../discordBridge') as typeof import('../discordBridge');
const store = require('../discordStore') as typeof import('../discordStore');
const gateway = require('../discordGateway') as typeof import('../discordGateway');
const missions = require('../discordMissions') as typeof import('../discordMissions');
const faults = require('../discordFaults') as typeof import('../discordFaults');
Module._load = load;

const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
assert.ok(realPlatform !== undefined);

const SLOT = '0b6f9a52-6d1e-4c1f-9a8e-2f4b5c6d7e8f';
const TOKEN = 'bot-token';

/** What the project's storage holds before activation: the token, if any, and the bridge's values. */
interface Stored {
  token?: string;
  queue?: CanvasQueue;
  /** The queue of rows kept before the canvas. */
  rows?: import('../queue').Queue;
  bridge?: Record<string, unknown>;
}

/** A connected project: its token held, its server id set, and its category's and channels' ids remembered. */
const CONNECTED: Stored = {
  token: TOKEN,
  bridge: { tokenSlot: SLOT, serverId: '111', categoryName: 'gurita', actingUsers: ['222'], layout: store.LAYOUT_NUMBER, categoryId: '333', activeMissionsChannelId: '444', needsYouChannelId: '445', finishedMissionsChannelId: '555' },
};

/**
 * Activates the extension on `platform` in a project whose storage holds `stored`, waits for its
 * check of the Discord connection, and answers what it did, releasing everything it started.
 */
async function activateWith(stored: Stored, platform: NodeJS.Platform = 'linux', secretsFail = false): Promise<{ brought: boolean; liveRead: boolean; sockets: string[]; client: boolean }> {
  sockets.length = 0;
  warnings.length = 0;
  const secrets = new Map<string, string>();
  if (stored.token !== undefined && typeof stored.bridge?.tokenSlot === 'string') {
    secrets.set(store.tokenKey(stored.bridge.tokenSlot), stored.token);
  }
  const state = new Map<string, unknown>(stored.bridge === undefined ? [] : [[store.BRIDGE_KEY, stored.bridge]]);
  if (stored.queue !== undefined) {
    state.set(CANVAS_QUEUE_KEY, stored.queue);
  }
  if (stored.rows !== undefined) {
    state.set(QUEUE_KEY, stored.rows);
  }
  const context = {
    subscriptions: [] as { dispose(): unknown }[],
    extensionUri: { fsPath: '/extension' },
    asAbsolutePath: (file: string) => `/extension/${file}`,
    secrets: {
      get: (key: string) => (secretsFail ? Promise.reject(new Error('the keyring is locked')) : Promise.resolve(secrets.get(key))),
      store: (key: string, value: string) => Promise.resolve(void secrets.set(key, value)),
      delete: (key: string) => Promise.resolve(void secrets.delete(key)),
    },
    workspaceState: {
      keys: () => [...state.keys()],
      get: (key: string) => state.get(key),
      update: (key: string, value: unknown) => Promise.resolve(void state.set(key, value)),
    },
  };
  Object.defineProperty(process, 'platform', { ...realPlatform, value: platform });
  try {
    extension.activate(context as unknown as import('vscode').ExtensionContext);
  } finally {
    Object.defineProperty(process, 'platform', realPlatform!);
  }
  const brought = await extension.connectionAtActivation();
  // Whatever a notification's pick starts has started by now.
  const atActivation = { liveRead: pane.liveReadStarted() };
  await new Promise((resolve) => setImmediate(resolve));
  const seen = { brought, liveRead: atActivation.liveRead, sockets: sockets.map((each) => each.url), client: bridge.bridgeClient() !== undefined };
  for (const each of context.subscriptions) {
    each.dispose();
  }
  return seen;
}

test('the manifest activates the extension in every window at startup, beside its four present events', () => {
  const fs = require('node:fs') as typeof import('node:fs');
  const path = require('node:path') as typeof import('node:path');
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.deepStrictEqual(manifest.activationEvents, ['onView:gurita.missions', 'onWebviewPanel:gurita.mission', 'onWebviewPanel:gurita.idea', 'onWebviewPanel:gurita.settings', 'onStartupFinished']);
});

test('a connected project starts the live read and opens the Gateway connection at activation', async () => {
  const seen = await activateWith(CONNECTED);
  assert.strictEqual(seen.brought, true);
  assert.strictEqual(seen.liveRead, true, 'the live read is started without the view or a command');
  assert.deepStrictEqual(seen.sockets, [gateway.GATEWAY_URL], 'one Gateway connection is opened');
  assert.strictEqual(seen.client, true, 'the bridge holds the client');
  assert.deepStrictEqual(warnings, [], 'the current layout is told nothing');
  assert.strictEqual(pane.liveReadStarted(), false, 'the extension’s disposal releases the live read');
  assert.strictEqual(bridge.bridgeClient(), undefined, 'and closes the connection');
});

test('a project not connected starts neither the live read nor a connection at activation', async () => {
  const cases: [string, Stored][] = [
    ['nothing stored', {}],
    ['no token held', { bridge: { ...CONNECTED.bridge, tokenSlot: undefined } }],
    ['a slot whose token was removed', { bridge: CONNECTED.bridge }],
    ['no server id', { token: TOKEN, bridge: { ...CONNECTED.bridge, serverId: undefined } }],
    ['never set up: no category id', { token: TOKEN, bridge: { ...CONNECTED.bridge, categoryId: undefined, activeMissionsChannelId: undefined, needsYouChannelId: undefined, finishedMissionsChannelId: undefined } }],
    ['disconnected, its ids kept', { token: TOKEN, bridge: { ...CONNECTED.bridge, disconnected: true } }],
    ['disconnected, an earlier layout held', { token: TOKEN, bridge: { ...CONNECTED.bridge, layout: undefined, disconnected: true } }],
    ['an earlier layout held with no token', { bridge: { ...CONNECTED.bridge, layout: undefined } }],
  ];
  for (const [what, stored] of cases) {
    const seen = await activateWith(stored);
    assert.strictEqual(seen.brought, false, what);
    assert.strictEqual(seen.liveRead, false, `${what}: the live read waits for the view or a command`);
    assert.deepStrictEqual(seen.sockets, [], `${what}: no connection is opened`);
    assert.strictEqual(seen.client, false, what);
    assert.deepStrictEqual(warnings, [], `${what}: nothing is told`);
  }
});

test('a queue with nothing due starts no live read at activation, and one with a node due starts it, connected or not', async () => {
  const review = { kind: 'recipe', recipe: 'Review requirements', variant: 'claude' } as const;
  const queue = (paused: boolean, ...states: import('../queue').ActionState[]): CanvasQueue => ({
    paused,
    nodes: states.map((state, at) => ({
      id: `a${at}`,
      state,
      run: review,
      values: {},
      subject: { kind: 'mission', path: 'mission_a/', title: 'A' },
      waitsFor: at === 0 ? [] : [`a${at - 1}`],
      place: { x: at * 260, y: 0 },
      released: true,
    })),
  });
  const laidOut = queue(false, 'done', 'waiting');
  const rows = { paused: false, rows: [{ id: 'r', kind: 'mission', path: 'mission_a/', title: 'A', actions: [{ id: 'o1', state: 'waiting', run: review, values: {} }] }] } as const;
  for (const [what, held, read] of [
    ['everything done', { queue: queue(false, 'done', 'skipped') }, false],
    ['its flow held by a stopped node', { queue: queue(false, 'stopped', 'waiting') }, false],
    ['its flow held by a run cut off', { queue: queue(false, 'running', 'waiting') }, false],
    ['paused', { queue: queue(true, 'done', 'waiting') }, false],
    ['its flow only laid out', { queue: { ...laidOut, nodes: laidOut.nodes.map((node) => ({ ...node, released: false })) } }, false],
    ['an action due in the rows kept before the canvas alone', { rows }, false],
    ['one due', { queue: queue(false, 'done', 'waiting') }, true],
  ] as const) {
    const seen = await activateWith(held);
    assert.deepStrictEqual([seen.brought, seen.liveRead, seen.sockets], [false, read, []], what);
  }
});

test('a secret storage that cannot be read counts as not connected', async () => {
  const seen = await activateWith(CONNECTED, 'linux', true);
  assert.deepStrictEqual(seen, { brought: false, liveRead: false, sockets: [], client: false });
});

test('on native Windows a connected project stays inert: no live read and no connection', async () => {
  const seen = await activateWith(CONNECTED, 'win32');
  assert.deepStrictEqual(seen, { brought: false, liveRead: false, sockets: [], client: false });
});

test('a project holding no layout number, or another one, opens no connection and starts no live read, and one notification says a rebuild is needed', async () => {
  for (const layout of [undefined, store.LAYOUT_NUMBER - 1, store.LAYOUT_NUMBER + 1]) {
    const seen = await activateWith({ token: TOKEN, bridge: { ...CONNECTED.bridge, layout } });
    assert.deepStrictEqual(seen, { brought: false, liveRead: false, sockets: [], client: false }, `layout ${layout}`);
    assert.deepStrictEqual(warnings, [{ message: missions.LAYOUT_CHANGED_MESSAGE, items: [faults.OPEN_DISCORD_SETTINGS] }]);
  }
  assert.match(missions.LAYOUT_CHANGED_MESSAGE, /layout .* has changed and a rebuild is needed/);
  assert.strictEqual(windowsOpened, 0, 'a notification dismissed opens nothing');

  await activateWith({ token: TOKEN, bridge: { ...CONNECTED.bridge, layout: undefined } }, 'win32');
  assert.deepStrictEqual(warnings, [], 'native Windows stays inert');

  warningPick = faults.OPEN_DISCORD_SETTINGS;
  try {
    const seen = await activateWith({ token: TOKEN, bridge: { ...CONNECTED.bridge, layout: undefined } });
    assert.strictEqual(windowsOpened, 1, 'its action opens the Settings window');
    assert.deepStrictEqual(seen.sockets, [], 'and still no connection');
  } finally {
    warningPick = undefined;
  }
});
