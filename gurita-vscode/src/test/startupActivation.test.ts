import { test } from 'node:test';
import * as assert from 'node:assert';
// Activation at startup against a stub of the `vscode` module standing in for the editor, a fake
// global `WebSocket` standing in for Discord's Gateway, and an in-memory secret storage and
// `workspaceState`: the manifest activates the extension in every window through
// `onStartupFinished`, and activation starts the session's live read and opens the bridge's
// Gateway connection only where the project is connected, its token held, its server id set, and
// its category's id remembered. No network connection is opened and no mission is read from disk.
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
    createWebviewPanel: () => assert.fail('activation opens no window'),
    createTerminal: () => assert.fail('activation starts no run'),
    onDidCloseTerminal: () => disposable,
    showInformationMessage: () => Promise.resolve(undefined),
    showWarningMessage: () => Promise.resolve(undefined),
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
Module._load = load;

const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
assert.ok(realPlatform !== undefined);

const SLOT = '0b6f9a52-6d1e-4c1f-9a8e-2f4b5c6d7e8f';
const TOKEN = 'bot-token';

/** What the project's storage holds before activation: the token, if any, and the bridge's values. */
interface Stored {
  token?: string;
  bridge?: Record<string, unknown>;
}

/** A connected project: its token held, its server id set, and its category's and channels' ids remembered. */
const CONNECTED: Stored = {
  token: TOKEN,
  bridge: { tokenSlot: SLOT, serverId: '111', categoryName: 'gurita', actingUsers: ['222'], categoryId: '333', activeMissionsChannelId: '444', needsYouChannelId: '445', finishedMissionsChannelId: '555' },
};

/**
 * Activates the extension on `platform` in a project whose storage holds `stored`, waits for its
 * check of the Discord connection, and answers what it did, releasing everything it started.
 */
async function activateWith(stored: Stored, platform: NodeJS.Platform = 'linux', secretsFail = false): Promise<{ brought: boolean; liveRead: boolean; sockets: string[]; client: boolean }> {
  sockets.length = 0;
  const secrets = new Map<string, string>();
  if (stored.token !== undefined && typeof stored.bridge?.tokenSlot === 'string') {
    secrets.set(store.tokenKey(stored.bridge.tokenSlot), stored.token);
  }
  const state = new Map<string, unknown>(stored.bridge === undefined ? [] : [[store.BRIDGE_KEY, stored.bridge]]);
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
  const seen = { brought, liveRead: pane.liveReadStarted(), sockets: sockets.map((each) => each.url), client: bridge.bridgeClient() !== undefined };
  for (const each of context.subscriptions) {
    each.dispose();
  }
  return seen;
}

test('the manifest activates the extension in every window at startup, beside its three present events', () => {
  const fs = require('node:fs') as typeof import('node:fs');
  const path = require('node:path') as typeof import('node:path');
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.deepStrictEqual(manifest.activationEvents, ['onView:gurita.missions', 'onWebviewPanel:gurita.mission', 'onWebviewPanel:gurita.settings', 'onStartupFinished']);
});

test('a connected project starts the live read and opens the Gateway connection at activation', async () => {
  const seen = await activateWith(CONNECTED);
  assert.strictEqual(seen.brought, true);
  assert.strictEqual(seen.liveRead, true, 'the live read is started without the view or a command');
  assert.deepStrictEqual(seen.sockets, [gateway.GATEWAY_URL], 'one Gateway connection is opened');
  assert.strictEqual(seen.client, true, 'the bridge holds the client');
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
  ];
  for (const [what, stored] of cases) {
    const seen = await activateWith(stored);
    assert.strictEqual(seen.brought, false, what);
    assert.strictEqual(seen.liveRead, false, `${what}: the live read waits for the view or a command`);
    assert.deepStrictEqual(seen.sockets, [], `${what}: no connection is opened`);
    assert.strictEqual(seen.client, false, what);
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
