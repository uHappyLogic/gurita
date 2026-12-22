import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Page, loadScript } from './fakePage';
import { ICON_SET, storedIcons } from '../icons';
import { WATCHED_PATTERN } from '../refresh';
// The mission windows, the ideas' windows, and the Settings window restored after a restart or a window reload, against
// a stub of the `vscode` module standing in for the editor: the serializers the extension's
// activation registers, the panels the editor hands them on a restore and those the extension
// creates itself, the side-bar view's tree stand-in, the commands, the file system watcher, and the
// terminals the activation reaches.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const disposable = { dispose(): void {} };

/** A webview panel of the stub's editor: one it restored or one the extension created, with what was done to it. */
interface StubPanel {
  viewType: string;
  title: string;
  /** Whether the editor restored it rather than the extension creating it. */
  restored: boolean;
  /** The webview options the extension set on it, when it set any after its creation. */
  options?: { enableScripts?: boolean };
  iconPath?: unknown;
  visible: boolean;
  reveals: number;
  html: string;
  posted: Record<string, unknown>[];
  receive?: (message: unknown) => void;
  /** Whether the panel was closed, by the extension disposing it or the person closing it. */
  disposed: boolean;
  /** The listener of its disposal, which the editor calls when it is closed. */
  onDispose?: () => void;
}
const panels: StubPanel[] = [];

/** The serializers the extension registered, by view type. */
const serializers = new Map<string, { deserializeWebviewPanel(panel: unknown, state: unknown): Thenable<void> }>();

/** The commands the extension registered, by id. */
const commands = new Map<string, (...args: unknown[]) => unknown>();

/** The number of file system watchers over the mission documents the stub's editor created, the one over the git state left out. */
let watchers = 0;

class StubTreeItem {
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
  readonly event = () => disposable;
  fire(_value: T): void {}
  dispose(): void {}
}

const workspace = { folders: undefined as { uri: { fsPath: string } }[] | undefined };
const packaged = new Map<string, string>();

/** A panel object as the stub's editor hands it to the extension, recording into `record`. */
function panelObject(record: StubPanel): unknown {
  panels.push(record);
  return {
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
    active: true,
    reveal(): void {
      record.reveals++;
    },
    dispose(): void {
      if (!record.disposed) {
        record.disposed = true;
        record.onDispose?.();
      }
    },
    webview: {
      set options(value: { enableScripts?: boolean }) {
        record.options = value;
      },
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
      record.onDispose = listener;
      return disposable;
    },
  };
}

function newRecord(viewType: string, title: string, restored: boolean): StubPanel {
  return { viewType, title, restored, visible: true, reveals: 0, html: '', posted: [], disposed: false };
}

/** The window's remote name as the stub's editor reports it: `undefined`, a local window, unless a test sets one. */
const env = { remoteName: undefined as string | undefined };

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
  },
  workspace: {
    get workspaceFolders() {
      return workspace.folders;
    },
    getConfiguration: () => ({ get: () => undefined }),
    registerTextDocumentContentProvider: () => disposable,
    createFileSystemWatcher: (glob: { pattern: string }) => {
      if (glob.pattern === WATCHED_PATTERN) {
        watchers++;
      }
      const on = () => () => disposable;
      return { onDidCreate: on(), onDidChange: on(), onDidDelete: on(), dispose(): void {} };
    },
  },
  window: {
    registerWebviewPanelSerializer(viewType: string, serializer: { deserializeWebviewPanel(panel: unknown, state: unknown): Thenable<void> }) {
      serializers.set(viewType, serializer);
      return disposable;
    },
    createTreeView: () => ({ ...disposable, message: undefined }),
    createWebviewPanel(viewType: string, title: string): unknown {
      return panelObject(newRecord(viewType, title, false));
    },
    createTerminal: () => ({ show(): void {} }),
    onDidCloseTerminal: () => disposable,
    showInformationMessage: () => Promise.resolve(undefined),
    showWarningMessage: () => Promise.resolve(undefined),
    showErrorMessage: () => Promise.resolve(undefined),
    showInputBox: () => Promise.resolve(undefined),
    showQuickPick: () => Promise.resolve(undefined),
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const extension = require('../extension') as typeof import('../extension');
const pane = require('../pane') as typeof import('../pane');
const ideaWindow = require('../ideaWindow') as typeof import('../ideaWindow');
const settingsWindow = require('../settingsWindow') as typeof import('../settingsWindow');
const missionTree = require('../missionTree') as typeof import('../missionTree');
const { UNASSIGNED_MISSION_ICON } = require('../tints') as typeof import('../tints');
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
const BETA = 'mission_beta/';
const GUIDE = 'ideas/guide/';
const OTHER = 'ideas/other/';

/** The document of the idea titled `title`, holding two open questions and two decisions to be made during delivery. */
function ideaText(title: string): string {
  return `# ${title}

## Goal

A goal.

## Open questions

### Who it is for

Who reads it?

### How long it is

How many pages?

## Decisions to be made during delivery

- **Page order** Which page comes first.
- **File format** What each page is written in.
`;
}

/** A fresh git project holding two ideas and two live missions, each mission's definition committed. */
function project(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-restore-')));
  git(root, 'init', '-q');
  for (const [mission, title] of [
    [ALPHA, 'Alpha mission'],
    [BETA, 'Beta mission'],
  ]) {
    fs.mkdirSync(path.join(root, mission), { recursive: true });
    fs.writeFileSync(path.join(root, mission, 'requirements.md'), `# ${title}\n\n## Goal\n\nA goal.\n`);
    fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), '<open-questions/>\n');
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Mission-definition: ${mission}`);
  }
  for (const [idea, title] of [
    [GUIDE, 'A guide'],
    [OTHER, 'Another'],
  ]) {
    fs.mkdirSync(path.join(root, idea), { recursive: true });
    fs.writeFileSync(path.join(root, idea, 'idea.md'), ideaText(title));
  }
  return root;
}

process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-restore-home-'));
packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
const root = project();
workspace.folders = [{ uri: { fsPath: root } }];

extension.activate(context);

/**
 * Restores a panel of `viewType` the editor kept across a reload, titled `title` as it was, handing
 * it and its saved webview state `state` to the extension's serializer as the editor does when the
 * panel is first shown, and returns the panel's record.
 */
async function restore(viewType: string, title: string, state: unknown): Promise<StubPanel> {
  const serializer = serializers.get(viewType);
  assert.ok(serializer !== undefined, `a serializer is registered for ${viewType}`);
  const record = newRecord(viewType, title, true);
  await serializer.deserializeWebviewPanel(panelObject(record), state);
  return record;
}

/** The state the mission page of `mission` saves on loading, as the page shell carries its path, with `state` given back by `getState`. */
function missionPageState(mission: string, state?: unknown): unknown {
  const page = loadScript('page.js', undefined, { dataset: { mission }, state });
  assert.ok(page.saved.length > 0, 'the page saves its state on loading');
  return page.saved[page.saved.length - 1];
}

/** The messages of `type` posted to `panel`. */
function postedOf(panel: StubPanel, type: string): Record<string, unknown>[] {
  return panel.posted.filter((message) => message.type === type);
}

test('the manifest activates the extension on a restore of any of its windows, and activation registers a serializer for each view type', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  for (const viewType of [pane.MISSION_VIEW_TYPE, ideaWindow.IDEA_VIEW_TYPE, settingsWindow.SETTINGS_VIEW_TYPE]) {
    assert.ok(manifest.activationEvents.includes(`onWebviewPanel:${viewType}`), `an onWebviewPanel activation event for ${viewType}`);
  }
  assert.ok(manifest.activationEvents.includes(`onView:${missionTree.MISSIONS_VIEW}`), "the view's own activation stays");
  assert.deepStrictEqual([...serializers.keys()].sort(), [pane.MISSION_VIEW_TYPE, ideaWindow.IDEA_VIEW_TYPE, settingsWindow.SETTINGS_VIEW_TYPE].sort());
});

test("a mission page keeps its mission's path in its saved state from its first load, its question view's positions, its goal's and completed tasks' state, and its clicked pane coming back with it", () => {
  assert.deepStrictEqual(missionPageState(ALPHA), { mission: ALPHA, positions: {}, goal: false, completed: false }, 'a window opened afresh starts from the defaults');
  const left = { mission: ALPHA, positions: { [ALPHA]: { title: 'Pane Layout', index: 1 } }, goal: true, completed: true, pane: 'tasks' };
  assert.deepStrictEqual(missionPageState(ALPHA, left), left, 'a restored page saves the view it was given back');
  assert.deepStrictEqual(
    missionPageState(ALPHA, { mission: ALPHA, positions: {}, goal: 'yes', completed: 1, pane: 'other' }),
    { mission: ALPHA, positions: {}, goal: false, completed: false },
    'and takes the default for a value it cannot read',
  );
  const settings = loadScript('settings.js');
  assert.deepStrictEqual(
    settings.saved,
    [{ window: settingsWindow.SAVED_WINDOW, sections: {}, recipes: {} }],
    'the Settings page saves the one state naming its window, no section or recipe toggled from its default',
  );
});

test("a restored mission window starts the session's read, is taken over with its page shell carrying its path, and draws its page from that read", async () => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.strictEqual(watchers, 0, 'nothing is read before the restore');
  assert.deepStrictEqual(pane.openMissionWindows(), []);
  const left = missionPageState(ALPHA, { mission: ALPHA, positions: { [ALPHA]: { title: 'X', index: 0 } }, goal: true, completed: true, pane: 'tasks' });
  const restored = await restore(pane.MISSION_VIEW_TYPE, 'Alpha mission', left);
  assert.strictEqual(restored.disposed, false, 'a window with a readable state is kept');
  assert.deepStrictEqual(pane.openMissionWindows(), [ALPHA], 'and taken over as the window of its mission');
  assert.strictEqual(restored.options?.enableScripts, true, "its webview's scripts are enabled again");
  assert.match(restored.html, /page\.js/, "its page shell loads the mission page's script");
  assert.match(restored.html, /id="root" data-mission="lib\/mission_alpha\/"/, "and carries the mission's path for the page to save");
  assert.ok(restored.iconPath instanceof StubThemeIcon && restored.iconPath.id === UNASSIGNED_MISSION_ICON, 'its tab carries the rocket while no icon is kept for its mission');
  assert.ok(restored.receive !== undefined, "it listens to its page's messages");
  await until(() => watchers === 1, "the restore starts the session's read, which watches the mission documents");
  restored.receive({ type: 'ready' });
  await until(() => postedOf(restored, 'page').length > 0, 'the page is drawn');
  assert.strictEqual((postedOf(restored, 'page')[0].mission as { path: string }).path, ALPHA, 'drawn from the read for its own path');
  assert.ok((ICON_SET as readonly string[]).includes(restored.iconPath.id), 'the read hands its mission an icon of the set');
  assert.strictEqual(restored.iconPath.id, storedIcons(context.workspaceState).missions[ALPHA], 'which its tab then carries');
  const page = loadScript('page.js', undefined, { dataset: { mission: ALPHA }, state: left });
  page.send(postedOf(restored, 'page')[0]);
  const drawn = page.root.all().map((each) => each.textContent);
  assert.ok(drawn.includes('Hide goal') && drawn.includes('Hide completed tasks'), 'its goal, its Tasks pane, and its completed tasks shown as they were left');
  assert.strictEqual(restored.title, 'Alpha mission');

  const before = panels.length;
  const open = commands.get(pane.OPEN_MISSION_COMMAND);
  assert.ok(open !== undefined);
  open(ALPHA);
  assert.strictEqual(panels.length, before, "a click on the mission's row creates no second window");
  assert.strictEqual(restored.reveals, 1, 'it reveals the restored one');
});

test('a restored mission window first shown while its mission already has a window, or with a saved state missing or unreadable, is closed', async () => {
  const duplicate = await restore(pane.MISSION_VIEW_TYPE, 'Alpha mission', missionPageState(ALPHA));
  assert.strictEqual(duplicate.disposed, true, 'a second window for the same mission is closed');
  assert.strictEqual(duplicate.html, '', 'and never drawn');
  assert.deepStrictEqual(pane.openMissionWindows(), [ALPHA], 'the window already open stays');
  for (const state of [undefined, null, 'lib/mission_alpha/', {}, { positions: {} }, { mission: 7 }, { mission: '' }, { mission: 'mission_beta' }]) {
    const unreadable = await restore(pane.MISSION_VIEW_TYPE, 'Beta mission', state);
    assert.strictEqual(unreadable.disposed, true, `a window saved as ${JSON.stringify(state)} is closed`);
    assert.strictEqual(unreadable.html, '', 'rather than drawn');
  }
  assert.deepStrictEqual(pane.openMissionWindows(), [ALPHA]);
  const beta = await restore(pane.MISSION_VIEW_TYPE, 'Beta mission', missionPageState(BETA));
  assert.strictEqual(beta.disposed, false, "another mission's window is restored beside it");
  assert.deepStrictEqual(pane.openMissionWindows(), [ALPHA, BETA]);
  beta.receive?.({ type: 'ready' });
  await until(() => postedOf(beta, 'page').length > 0, "the second window's page is drawn");
  assert.strictEqual((postedOf(beta, 'page')[0].mission as { path: string }).path, BETA);
});

test('a restored Settings window is taken over and drawn from fresh reads, and one first shown while it is open, or with a saved state missing or unreadable, is closed', async () => {
  for (const state of [undefined, null, 'settings', {}, { window: 'mission' }, { mission: ALPHA }]) {
    const unreadable = await restore(settingsWindow.SETTINGS_VIEW_TYPE, settingsWindow.SETTINGS_TITLE, state);
    assert.strictEqual(unreadable.disposed, true, `a Settings window saved as ${JSON.stringify(state)} is closed`);
    assert.strictEqual(unreadable.html, '', 'rather than drawn');
  }
  const settings = loadScript('settings.js');
  const restored = await restore(settingsWindow.SETTINGS_VIEW_TYPE, settingsWindow.SETTINGS_TITLE, settings.saved[settings.saved.length - 1]);
  assert.strictEqual(restored.disposed, false, 'the state its page saves is read');
  assert.strictEqual(restored.options?.enableScripts, true);
  assert.match(restored.html, /settings\.js/, "its page shell loads the Settings window's script");
  assert.doesNotMatch(restored.html, /data-mission/, 'and carries no mission');
  assert.ok(restored.receive !== undefined);
  restored.receive({ type: 'ready' });
  await until(
    () => ['harnessSettings', 'harnessLists', 'variants', 'harnessCheck'].every((type) => postedOf(restored, type).length > 0),
    'its ready message is answered with fresh reads and the harness check',
  );

  const duplicate = await restore(settingsWindow.SETTINGS_VIEW_TYPE, settingsWindow.SETTINGS_TITLE, { window: settingsWindow.SAVED_WINDOW });
  assert.strictEqual(duplicate.disposed, true, 'a second Settings window is closed');
  assert.strictEqual(duplicate.html, '');
  const before = panels.length;
  const run = commands.get(settingsWindow.SETTINGS_COMMAND);
  assert.ok(run !== undefined);
  run();
  assert.strictEqual(panels.length, before, 'the Settings command creates no second window');
  assert.strictEqual(restored.reveals, 1, 'it reveals the restored one');

  restored.disposed = true;
  restored.onDispose?.();
  const reopened = await restore(settingsWindow.SETTINGS_VIEW_TYPE, settingsWindow.SETTINGS_TITLE, { window: settingsWindow.SAVED_WINDOW });
  assert.strictEqual(reopened.disposed, false, 'once it is closed, a restored Settings window is kept again');
});

/** The page of the idea at `idea` as its window loads it, `state` given back by `getState`. */
function ideaPage(idea: string, state?: unknown): Page {
  return loadScript('idea.js', undefined, { dataset: { idea }, state });
}

/** The state `page` saved last. */
function lastSaved(page: Page): unknown {
  return page.saved[page.saved.length - 1];
}

/** The text of the one element of the class `name` drawn on `page`. */
function drawnText(page: Page, name: string): string {
  const found = page.root.all().filter((each) => each.has(name));
  assert.strictEqual(found.length, 1, `one ${name} is drawn`);
  return found[0].textContent;
}

/** Clicks the sub tab of `page` at `index`. */
function pickTab(page: Page, index: number): void {
  page.root.all().filter((each) => each.has('pane-tab'))[index].click();
}

/** Re-reads everything, as Refresh does, and waits for the read to be kept. */
async function refresh(): Promise<void> {
  let kept = false;
  const listening = pane.onSessionRead(() => {
    kept = true;
  });
  pane.refreshMissions(context);
  await until(() => kept, 'the re-read is kept');
  listening.dispose();
}

/** What the window `panel` was posted last, once its page's ready message is answered. */
async function answered(panel: StubPanel): Promise<Record<string, unknown>> {
  const before = panel.posted.length;
  panel.receive?.({ type: 'ready' });
  await until(() => panel.posted.length > before, 'the ready message is answered');
  return panel.posted[panel.posted.length - 1];
}

test("a restored idea window is taken over with its page shell carrying its path and drawn from the idea's document as it stands, with its goal shown and at the sub tab, question, and decision card it was left at", async () => {
  const before = ideaPage(GUIDE);
  assert.deepStrictEqual(lastSaved(before), { idea: GUIDE, goal: false, pane: 'questions', places: {} }, 'the page saves its path on loading, its goal hidden');
  await refresh();
  const opened = await restore(ideaWindow.IDEA_VIEW_TYPE, 'Idea: A guide', lastSaved(before));
  before.send(await answered(opened));
  before.root.all().filter((each) => each.has('goal-toggle'))[0].click();
  before.key('ArrowRight');
  pickTab(before, 1);
  const inputs = before.root.all().filter((each) => each.tagName === 'button' && each.dataset.focus?.startsWith('run-inputIdeaDecision'));
  assert.strictEqual(inputs.length, 2, 'every decision carries its button');
  inputs[1].click();
  const left = lastSaved(before);
  assert.deepStrictEqual(left, {
    idea: GUIDE,
    goal: true,
    pane: 'decisions',
    places: { questions: { name: 'How long it is', index: 1 }, decisions: { name: 'File format', index: 1 } },
  });
  opened.disposed = true;
  opened.onDispose?.();

  // The document changes while the editor is closed: a question added ahead of the one shown.
  fs.writeFileSync(path.join(root, GUIDE, 'idea.md'), ideaText('A better guide').replace('### Who it is for', '### Why it is needed\n\nWhy?\n\n### Who it is for'));
  await refresh();
  const restored = await restore(ideaWindow.IDEA_VIEW_TYPE, 'Idea: A guide', left);
  assert.strictEqual(restored.disposed, false, 'a window with a readable state is kept');
  assert.deepStrictEqual(ideaWindow.openIdeaWindows(), [GUIDE]);
  assert.strictEqual(restored.options?.enableScripts, true, "its webview's scripts are enabled again");
  assert.match(restored.html, /idea\.js/);
  assert.match(restored.html, /id="root" data-idea="ideas\/guide\/"/, "its page shell carries the idea's path for the page to save");
  assert.ok(restored.iconPath instanceof StubThemeIcon && restored.iconPath.id === storedIcons(context.workspaceState).ideas[GUIDE], "its tab carries the idea's icon at once");
  assert.strictEqual(restored.title, 'Idea: A better guide');
  const page = ideaPage(GUIDE, left);
  assert.deepStrictEqual(lastSaved(page), left, 'a restored page saves the place it was given back before anything is drawn');
  page.send(await answered(restored));
  assert.strictEqual(drawnText(page, 'idea-title'), 'A better guide');
  assert.strictEqual(drawnText(page, 'goal-toggle'), 'Hide goal', 'its goal is shown as it was left');
  const cards = page.root.all().filter((each) => each.has('decision'));
  assert.deepStrictEqual(cards.map((each) => each.scrolledTo), [false, true], 'the card last acted on is brought into view');
  pickTab(page, 0);
  assert.strictEqual(drawnText(page, 'short-title'), 'How long it is', 'the question is found again by its name');
  assert.strictEqual(drawnText(page, 'counter'), '3 / 3');

  const count = panels.length;
  ideaWindow.openIdeaWindow(context, GUIDE);
  assert.strictEqual(panels.length, count, 'opening the idea creates no second window');
  assert.strictEqual(restored.reveals, 1, 'it reveals the restored one');
});

test('an idea page whose saved state cannot be read opens on the first open question with its goal hidden', () => {
  for (const state of [{ idea: GUIDE }, { idea: GUIDE, goal: 'yes' }, { idea: GUIDE, pane: 'goal', places: null }, { idea: GUIDE, pane: 7, places: { questions: null, decisions: { name: 'File format' } } }, { idea: GUIDE, places: { questions: { name: 1, index: 1 } } }]) {
    assert.deepStrictEqual(lastSaved(ideaPage(GUIDE, state)), { idea: GUIDE, goal: false, pane: 'questions', places: {} }, JSON.stringify(state));
  }
});

test('a restored idea window first shown while its idea already has a window, or with a saved state missing or unreadable, is closed', async () => {
  const duplicate = await restore(ideaWindow.IDEA_VIEW_TYPE, 'Idea: A guide', { idea: GUIDE, pane: 'questions', places: {} });
  assert.strictEqual(duplicate.disposed, true, 'a second window for the same idea is closed');
  assert.strictEqual(duplicate.html, '', 'and never drawn');
  for (const state of [undefined, null, OTHER, {}, { mission: ALPHA }, { pane: 'questions' }, { idea: 7 }, { idea: '' }, { idea: 'ideas/other' }]) {
    const unreadable = await restore(ideaWindow.IDEA_VIEW_TYPE, 'Idea: Another', state);
    assert.strictEqual(unreadable.disposed, true, `a window saved as ${JSON.stringify(state)} is closed`);
    assert.strictEqual(unreadable.html, '', 'rather than drawn');
  }
  assert.deepStrictEqual(ideaWindow.openIdeaWindows(), [GUIDE], 'the window already open stays');
  const other = await restore(ideaWindow.IDEA_VIEW_TYPE, 'Idea: Another', { idea: OTHER });
  assert.strictEqual(other.disposed, false, "another idea's window is restored beside it");
  assert.deepStrictEqual(ideaWindow.openIdeaWindows(), [GUIDE, OTHER]);
});

test('a restored window whose idea is no longer found stays open on the notice, and draws the idea at its place once it stands again', async () => {
  const gone = 'ideas/gone/';
  const state = { idea: gone, goal: true, pane: 'questions', places: { questions: { name: 'How long it is', index: 1 } } };
  const restored = await restore(ideaWindow.IDEA_VIEW_TYPE, 'Idea: Gone', state);
  assert.strictEqual(restored.disposed, false);
  assert.strictEqual(restored.title, 'Idea: Gone', 'its tab keeps the title it came back with');
  const page = ideaPage(gone, state);
  const notice = await answered(restored);
  assert.deepStrictEqual(notice, { type: 'ideaNotFound', path: gone });
  page.send(notice);
  assert.strictEqual(page.root.all().filter((each) => each.has('not-found')).length, 1);
  assert.deepStrictEqual(lastSaved(page), state, 'the saved state outlives the notice');
  fs.mkdirSync(path.join(root, gone));
  fs.writeFileSync(path.join(root, gone, 'idea.md'), ideaText('Back again'));
  await refresh();
  page.send(restored.posted[restored.posted.length - 1]);
  assert.strictEqual(drawnText(page, 'short-title'), 'How long it is');
  assert.strictEqual(drawnText(page, 'goal-toggle'), 'Hide goal');
  assert.strictEqual(restored.title, 'Idea: Back again');
});
