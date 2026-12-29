import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { COLOUR_PALETTE, storedColours } from '../colours';
import { ICON_SET, storedIcons } from '../icons';
// The ideas' windows, against a stub of the `vscode` module standing in for the editor, the
// extension activated whole: the panel a click on an idea's row opens or reveals, the answer its
// page's ready message gets and every kept re-read posts afresh, drawn from a git fixture, the two
// clicks its page posts, and the notification an idea run's end shows, whose button opens the window.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const disposable = { dispose(): void {} };

/** A webview panel the stub's editor created, with what the test reads of it and drives it by. */
interface StubPanel {
  viewType: string;
  title: string;
  /** Where the panel was asked to be shown, and whether without taking the keyboard focus. */
  show: unknown;
  iconPath?: { id: string; color?: { id: string } };
  visible: boolean;
  active: boolean;
  html: string;
  reveals: number;
  posted: { type: string; [key: string]: unknown }[];
  receive(message: unknown): void;
  dispose(): void;
}
const panels: StubPanel[] = [];

interface StubTerminal {
  name: string;
  args: string[];
  env: Record<string, string>;
  shown: number;
  show(): void;
  dispose(): void;
}
const terminals: StubTerminal[] = [];
/** What is called as a terminal closes. */
const closeListeners: ((terminal: unknown) => void)[] = [];
/** What is called as a file the watcher over each glob covers is created. */
const createdListeners = new Map<string, (uri: { fsPath: string }) => void>();

const commands = new Map<string, (...args: unknown[]) => unknown>();
/** The serializers the extension registered, by view type. */
const serializers = new Map<string, { deserializeWebviewPanel(panel: unknown, state: unknown): Thenable<void> }>();
const shownDocuments: string[] = [];
const errors: string[] = [];
/** The information notifications shown, each with its buttons, and the button the next one is answered with. */
const notices: { message: string; items: string[] }[] = [];
let nextButton: string | undefined;
/** What the next input panels are answered with, in order, and the title of every one opened. */
const typed: string[] = [];
const inputTitles: string[] = [];
/** What each input panel opened was answered on its page's ready message. */
const inputAnswers: unknown[] = [];

const workspace = { folders: undefined as { uri: { fsPath: string } }[] | undefined };
const windowState = { focused: true };

const stub = {
  env: { remoteName: undefined },
  Uri: {
    joinPath: (base: { fsPath: string }, ...parts: string[]) => ({ fsPath: [base.fsPath, ...parts].join('/') }),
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
    constructor(
      readonly id: string,
      readonly color?: unknown,
    ) {}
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
    createFileSystemWatcher: ({ pattern }: { pattern: string }) => ({
      onDidCreate: (listener: (uri: { fsPath: string }) => void) => {
        createdListeners.set(pattern, listener);
        return disposable;
      },
      onDidChange: () => disposable, onDidDelete: () => disposable,
      dispose(): void {},
    }),
    registerTextDocumentContentProvider: () => disposable,
  },
  window: {
    state: windowState,
    createWebviewPanel(viewType: string, title: string, show?: unknown): unknown {
      let receive: ((message: unknown) => void) | undefined;
      let disposed: (() => void) | undefined;
      const panel = {
        viewType,
        title,
        show,
        visible: true,
        active: true,
        html: '',
        reveals: 0,
        posted: [] as StubPanel['posted'],
        receive: (message: unknown) => receive?.(message),
        reveal(): void {
          panel.reveals++;
        },
        webview: {
          set html(html: string) {
            panel.html = html;
          },
          cspSource: 'stub-csp',
          asWebviewUri: (uri: { fsPath: string }) => ({ toString: () => `webview:${uri.fsPath}` }),
          onDidReceiveMessage: (listener: (message: unknown) => void) => {
            receive = listener;
            return disposable;
          },
          postMessage: (message: StubPanel['posted'][number]) => {
            // Cloned, as a message posted to a webview is.
            panel.posted.push(JSON.parse(JSON.stringify(message)));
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
      panels.push(panel as unknown as StubPanel);
      // An input panel is answered as its page and the person do: Run with the next of `typed`, or,
      // none left, its tab closed.
      if (viewType === 'gurita.input') {
        inputTitles.push(title);
        setTimeout(() => {
          receive?.({ type: 'ready' });
          inputAnswers.push(...panel.posted);
          const value = typed.shift();
          if (value === undefined) {
            panel.dispose();
          } else {
            receive?.({ type: 'run', value });
          }
        }, 0);
      }
      return panel;
    },
    registerWebviewPanelSerializer(viewType: string, serializer: { deserializeWebviewPanel(panel: unknown, state: unknown): Thenable<void> }) {
      serializers.set(viewType, serializer);
      return disposable;
    },
    createTreeView: () => ({ ...disposable }),
    createTerminal(options: { name: string; shellArgs?: string[]; env?: Record<string, string> }): StubTerminal {
      const terminal: StubTerminal = {
        name: options.name,
        args: options.shellArgs ?? [],
        env: options.env ?? {},
        shown: 0,
        show(): void {
          terminal.shown++;
        },
        dispose(): void {},
      };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal: (listener: (terminal: unknown) => void) => {
      closeListeners.push(listener);
      return disposable;
    },
    showInformationMessage: (message: string, ...items: string[]) => {
      notices.push({ message, items });
      return Promise.resolve(items.find((each) => each === nextButton));
    },
    showWarningMessage: () => Promise.resolve(undefined),
    showErrorMessage: (message: string) => {
      errors.push(message);
      return Promise.resolve(undefined);
    },
    showTextDocument: (uri: { fsPath: string }) => {
      if (!fs.existsSync(uri.fsPath)) {
        return Promise.reject(new Error('no such file'));
      }
      shownDocuments.push(uri.fsPath);
      return Promise.resolve({});
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const extension = require('../extension') as typeof import('../extension');
const ideaWindow = require('../ideaWindow') as typeof import('../ideaWindow');
const { ideaLook, storedLooks } = require('../tints') as typeof import('../tints');
const missionTree = require('../missionTree') as typeof import('../missionTree');
const { IDEAS_WATCHED_PATTERN } = require('../refresh') as typeof import('../refresh');
const pane = require('../pane') as typeof import('../pane');
const runs = require('../runs') as typeof import('../runs');
const thinkingWindow = require('../thinkingWindow') as typeof import('../thinkingWindow');
Module._load = load;

process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-idea-home-'));
const PACKAGED: Record<string, string> = {
  'bundled/missions.py': path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'),
  'bundled/shipped_recipes.md': path.join(__dirname, '..', '..', 'shipped_recipes.md'),
};
const stored = new Map<string, unknown>();
const context = {
  subscriptions: [] as unknown[],
  extensionUri: { fsPath: '/extension' },
  asAbsolutePath: (file: string) => PACKAGED[file] ?? `/extension/${file}`,
  secrets: { get: () => Promise.resolve(undefined), onDidChange: () => disposable },
  workspaceState: {
    keys: () => [...stored.keys()],
    get: (key: string) => stored.get(key),
    update: (key: string, value: unknown) => {
      stored.set(key, value);
      return Promise.resolve();
    },
  },
} as unknown as import('vscode').ExtensionContext;

const GUIDE = 'ideas/guide/';
const HANDED = 'ideas/handed/';
const PLAIN = 'ideas/plain/';
const MISSION = 'docs/mission_guide/';

const GUIDE_TEXT = `# A guide

## Goal

Write a \`guide\`.

- For newcomers

## What it is for

Prose the page never shows.

## Open questions

### Who it is for

Who reads it?

Samples:

- A newcomer
- A maintainer

### How long it is

How many pages?

## Decisions to be made during delivery

Only these are left.

- **Page order** Which page comes first.
- **File format** What each page is written in.
`;

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-idea-window-')));

function git(...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, stdio: 'ignore' });
}

/** Writes `files`, each path under the project root with its text, undefined removing it. */
function write(files: Record<string, string | undefined>): void {
  for (const [file, text] of Object.entries(files)) {
    const at = path.join(root, file);
    if (text === undefined) {
      fs.rmSync(at, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, text);
    }
  }
}

git('init', '-q');
write({
  [`${GUIDE}idea.md`]: GUIDE_TEXT,
  [`${HANDED}idea.md`]: `# Handed\n\n## Goal\n\nA goal.\n\n## Open questions\n\nHanded over as \`${MISSION}\`. Every further decision is made there.\n\n### Left standing\n\nWhat of it?\n`,
  [`${PLAIN}idea.md`]: '## Goal\n\nA goal.\n',
  [`${MISSION}requirements.md`]: '# The guide mission\n\n## Goal\n\nA goal.\n',
  [`${MISSION}open_questions.xml`]: '<open-questions/>\n',
  [`${MISSION}TASKS_TODO.md`]: '# TASKS TODO\n',
});
git('add', '-A');
git('commit', '-q', '-m', `Mission-definition: ${MISSION}`);
git('commit', '-q', '--allow-empty', '-m', `Idea-review: ${GUIDE}`);
workspace.folders = [{ uri: { fsPath: root } }];
extension.activate(context);

async function until(condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt++) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`timed out waiting until ${what}`);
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

/** Runs the command a click on the row of the idea at `idea` runs. */
function click(idea: string): void {
  const row = missionTree.ideaRows().find((each) => each.path === idea);
  const command = row === undefined ? undefined : missionTree.ideaItem(row, ideaLook(storedLooks(context.workspaceState), idea)).command;
  assert.ok(command !== undefined, `the row of ${idea} has a click`);
  commands.get(command.command)?.(...(command.arguments ?? []));
}

/** The one window of the idea titled `title`, or at that path while no title is read, its tab saying its kind in front. */
function ofIdea(title: string): StubPanel {
  const found = panels.filter((each) => each.viewType === ideaWindow.IDEA_VIEW_TYPE && each.title === `Idea: ${title}`);
  assert.strictEqual(found.length, 1, `one window titled Idea: ${title}`);
  return found[0];
}

function last(panel: StubPanel): StubPanel['posted'][number] {
  return panel.posted[panel.posted.length - 1];
}

function missionPanels(): StubPanel[] {
  return panels.filter((each) => each.viewType === pane.MISSION_VIEW_TYPE);
}

test("a window restored or opened before the first read settles is answered once it has, its tab re-titled from the idea's path to its title", async () => {
  assert.strictEqual(pane.liveReadStarted(), false);
  const restored = stub.window.createWebviewPanel(ideaWindow.IDEA_VIEW_TYPE, 'An earlier title') as StubPanel;
  void serializers.get(ideaWindow.IDEA_VIEW_TYPE)?.deserializeWebviewPanel(restored, { idea: HANDED });
  assert.strictEqual(pane.liveReadStarted(), true, "a restore starts the session's read");
  restored.receive({ type: 'ready' });
  ideaWindow.openIdeaWindow(context, GUIDE);
  const panel = ofIdea(GUIDE);
  panel.receive({ type: 'ready' });
  assert.deepStrictEqual([restored.posted, panel.posted], [[], []], 'nothing is answered while the first read is under way');
  assert.deepStrictEqual([restored.iconPath, panel.iconPath].map((icon) => [icon?.id, icon?.color]), [['lightbulb', undefined], ['lightbulb', undefined]], 'no icon and no colour is kept yet');
  await until(() => panel.posted.length > 0, 'the read is posted');
  assert.strictEqual(panel.title, 'Idea: A guide');
  assert.strictEqual(last(restored).type, 'idea');
  assert.strictEqual(restored.title, 'Idea: Handed');
  const [colours, icons] = [storedColours(context.workspaceState).ideas, storedIcons(context.workspaceState).ideas];
  assert.ok(icons[HANDED] !== undefined && icons[GUIDE] !== undefined, 'the first read keeps an icon for each');
  assert.deepStrictEqual(
    [restored.iconPath, panel.iconPath].map((icon) => [icon?.id, icon?.color?.id]),
    [[icons[HANDED], colours[HANDED]], [icons[GUIDE], colours[GUIDE]]],
    'and draws the open tabs with their own icons and colours',
  );
  restored.dispose();
  panel.dispose();
  panels.length = 0;
  assert.deepStrictEqual(ideaWindow.openIdeaWindows(), []);
});

test("a click on an idea's row opens that idea's own window, and a further one reveals it, one window per idea", () => {
  click(GUIDE);
  const panel = ofIdea('A guide');
  assert.strictEqual(ideaWindow.IDEA_VIEW_TYPE, 'gurita.idea');
  const look = [storedIcons(context.workspaceState).ideas[GUIDE], storedColours(context.workspaceState).ideas[GUIDE]];
  assert.deepStrictEqual([panel.iconPath?.id, panel.iconPath?.color?.id], look, "the tab opens with the idea's icon and colour");
  const scripts = [...panel.html.matchAll(/src="webview:([^"]+)"/g)].map((each) => each[1]);
  assert.deepStrictEqual(scripts, ['/extension/out/webview/text.js', '/extension/out/webview/idea.js']);
  click(GUIDE);
  assert.strictEqual(panel.reveals, 1);
  click(PLAIN);
  assert.strictEqual(panels.length, 2, 'another idea has a window beside it');
  assert.ok(ofIdea(PLAIN), 'an idea with no title is titled with its path');
  assert.deepStrictEqual(ideaWindow.openIdeaWindows(), [GUIDE, PLAIN]);
});

test("the ready message is answered with the idea's title, path, status, and three parts, no free prose posted", () => {
  const panel = ofIdea('A guide');
  panel.receive({ type: 'ready' });
  const { buttons, ...idea } = last(panel).idea as import('../ideaWindow').PostedIdea;
  assert.deepStrictEqual(Object.keys(buttons ?? {}).sort(), ['askIdea', 'inputIdeaDecision', 'inputIdeaQuestion', 'promoteIdea', 'reviewIdea']);
  assert.strictEqual(last(panel).type, 'idea');
  assert.deepStrictEqual(idea, {
    promotionNotice: '2 open questions stand: a promotion leaves them unanswered.',
    path: GUIDE,
    title: 'A guide',
    file: `${GUIDE}idea.md`,
    status: { text: '2 open questions standing' },
    goal: { state: 'read', content: 'Write a `guide`.\n\n- For newcomers' },
    questions: {
      state: 'read',
      content: [
        { title: 'Who it is for', text: 'Who reads it?', samples: ['A newcomer', 'A maintainer'] },
        { title: 'How long it is', text: 'How many pages?', samples: [] },
      ],
    },
    decisions: {
      state: 'read',
      content: [
        { identifier: 'Page order', text: 'Which page comes first.' },
        { identifier: 'File format', text: 'What each page is written in.' },
      ],
    },
  });
  assert.ok(!JSON.stringify(panel.posted).includes('Prose the page never shows'));
});

test("Open idea.md opens the document in a native editor, for the window's own idea alone, and a failed open is told", async () => {
  const panel = ofIdea('A guide');
  panel.receive({ type: 'openDocument', idea: PLAIN });
  panel.receive({ type: 'openDocument' });
  assert.deepStrictEqual(shownDocuments, []);
  panel.receive({ type: 'openDocument', idea: GUIDE });
  await until(() => shownDocuments.length === 1, 'the document opens');
  assert.deepStrictEqual(shownDocuments, [path.join(root, GUIDE, 'idea.md')]);
  write({ [`${GUIDE}idea.md`]: undefined });
  panel.receive({ type: 'openDocument', idea: GUIDE });
  await until(() => errors.length === 1, 'the failure is told');
  assert.deepStrictEqual(errors.splice(0), [`${GUIDE}idea.md could not be opened: no such file`]);
  write({ [`${GUIDE}idea.md`]: GUIDE_TEXT });
});

test("a handed-over idea's window names its mission, lists what is left standing, and opens that mission's window only while it is live", async () => {
  assert.ok(!missionTree.ideaRows().some((each) => each.path === HANDED), 'handed over to a live mission, it has no row to click');
  commands.get(ideaWindow.OPEN_IDEA_COMMAND)?.(HANDED);
  const panel = ofIdea('Handed');
  panel.receive({ type: 'ready' });
  const posted = last(panel).idea as import('../ideaWindow').PostedIdea;
  assert.deepStrictEqual(posted.handover, { mission: MISSION, live: true });
  assert.deepStrictEqual(posted.status, { text: 'Handed over' });
  assert.deepStrictEqual([posted.buttons, posted.promotionNotice], [undefined, undefined]);
  assert.deepStrictEqual(posted.questions, { state: 'read', content: [{ title: 'Left standing', text: 'What of it?', samples: [] }] });
  panel.receive({ type: 'openMission', idea: HANDED });
  assert.deepStrictEqual(missionPanels().map((each) => each.title), ['The guide mission']);

  ofIdea('A guide').receive({ type: 'openMission', idea: GUIDE });
  assert.strictEqual(missionPanels().length, 1, 'an idea not handed over opens no mission');

  const icons = [panel, missionPanels()[0]].map((each) => each.iconPath?.id);
  assert.ok((ICON_SET as readonly (string | undefined)[]).includes(icons[0]), "the idea's tab carries an icon of the set");
  assert.strictEqual(icons[0], icons[1], "a promoted mission's tab carries its idea's icon");
  assert.notStrictEqual(ofIdea('A guide').iconPath?.id, icons[0], "another idea's tab carries another");
  const colours = [panel, missionPanels()[0]].map((each) => each.iconPath?.color?.id);
  assert.ok((COLOUR_PALETTE as readonly (string | undefined)[]).includes(colours[0]), "the idea's tab is coloured");
  assert.strictEqual(colours[0], colours[1], "a promoted mission's tab shows its idea's colour");
  assert.notStrictEqual(ofIdea('A guide').iconPath?.color?.id, colours[0], "another idea's tab shows another");

  fs.renameSync(path.join(root, MISSION), path.join(root, 'aside'));
  await refresh();
  assert.strictEqual(missionPanels()[0].iconPath?.color?.id, colours[1], "a window whose mission is no longer live keeps its tab's colour");
  assert.strictEqual(missionPanels()[0].iconPath?.id, icons[1], 'and its icon');
  assert.deepStrictEqual((last(panel).idea as import('../ideaWindow').PostedIdea).handover, { mission: MISSION, live: false });
  panel.receive({ type: 'openMission', idea: HANDED });
  assert.strictEqual(missionPanels()[0].reveals, 0, 'a mission no longer live is not opened');
  fs.renameSync(path.join(root, 'aside'), path.join(root, MISSION));
  await refresh();
});

test("the Open idea control of a mission's page reveals its idea's window, and opens it afresh once closed", async () => {
  const [mission] = missionPanels();
  mission.receive({ type: 'ready' });
  assert.strictEqual((last(mission).mission as { idea?: string }).idea, HANDED);
  const open = ofIdea('Handed');
  const reveals = open.reveals;
  mission.receive({ type: 'openIdea', mission: MISSION });
  assert.deepStrictEqual([ofIdea('Handed'), open.reveals], [open, reveals + 1], 'the open window is revealed');

  open.dispose();
  panels.splice(panels.indexOf(open), 1);
  assert.ok(!ideaWindow.openIdeaWindows().includes(HANDED));
  mission.receive({ type: 'openIdea', mission: MISSION });
  const afresh = ofIdea('Handed');
  assert.notStrictEqual(afresh, open);
  assert.ok(ideaWindow.openIdeaWindows().includes(HANDED));
  afresh.receive({ type: 'ready' });
  assert.deepStrictEqual(postedIdea(afresh).handover, { mission: MISSION, live: true });
  assert.strictEqual(postedIdea(afresh).buttons, undefined, 'with no run button');
});

test('every re-read re-titles the open windows and answers those shown, a part that departs failing alone', async () => {
  const [guide, plain] = [ofIdea('A guide'), ofIdea(PLAIN)];
  plain.visible = false;
  const before = plain.posted.length;
  write({
    [`${GUIDE}idea.md`]: GUIDE_TEXT.replace('# A guide', '# The guide').replace('How long it is', 'Who it is for'),
    [`${PLAIN}idea.md`]: '# Plain\n\n## Goal\n\nA goal.\n',
  });
  await refresh();
  assert.strictEqual(guide.title, 'Idea: The guide');
  const posted = last(guide).idea as import('../ideaWindow').PostedIdea;
  assert.ok(posted.questions.state === 'failed');
  assert.match(posted.questions.message, /^idea\.md: .* stands twice/);
  assert.deepStrictEqual(posted.status, { text: 'Status not read', detail: posted.questions.message });
  assert.deepStrictEqual([posted.goal.state, posted.decisions.state], ['read', 'read']);
  assert.strictEqual(plain.title, 'Idea: Plain', 'a hidden window is re-titled');
  assert.strictEqual(plain.posted.length, before, 'and answered only once it is shown');
  plain.visible = true;
  write({ [`${GUIDE}idea.md`]: GUIDE_TEXT });
  await refresh();
});

test('a window stays open on a notice while no idea stands at its path, and on the cause while the ideas or the missions cannot be read', async () => {
  const panel = ofIdea('A guide');
  fs.renameSync(path.join(root, GUIDE), path.join(root, 'aside'));
  await refresh();
  assert.deepStrictEqual(last(panel), { type: 'ideaNotFound', path: GUIDE });
  assert.strictEqual(panel.title, 'Idea: A guide');
  panel.receive({ type: 'openDocument', idea: GUIDE });
  assert.deepStrictEqual(errors, [], 'no click is taken from a window drawing no idea');
  fs.renameSync(path.join(root, 'aside'), path.join(root, GUIDE));

  fs.renameSync(path.join(root, 'ideas'), path.join(root, 'ideas-aside'));
  // A link to itself stands at the path but cannot be read, whoever runs the test.
  fs.symlinkSync('ideas', path.join(root, 'ideas'));
  await refresh();
  assert.strictEqual(last(panel).type, 'ideasFailure');
  assert.match(String(last(panel).cause), /ELOOP/);
  fs.unlinkSync(path.join(root, 'ideas'));
  fs.renameSync(path.join(root, 'ideas-aside'), path.join(root, 'ideas'));

  workspace.folders = undefined;
  await refresh();
  assert.strictEqual(last(panel).type, 'ideasFailure');
  workspace.folders = [{ uri: { fsPath: root } }];
  await refresh();
  assert.strictEqual(last(panel).type, 'idea', 'the next read that lists the idea draws it again');
});

test("a headless idea run's end is notified unless the idea's window is the active editor, and Open idea opens that window", async () => {
  /** Starts a run of the idea at `idea` and ends it, answering once the idea is released. */
  async function run(idea: string): Promise<void> {
    runs.startChain(context, root, { idea }, 'review-mission-idea', ['claude -p "/gurita:review-mission-idea"'], {});
    const { args } = terminals[terminals.length - 1];
    fs.writeFileSync(args[args.indexOf('--end-file') + 1], '{"outcome": "finished", "line": null, "total": null, "skill": null}');
    await until(() => !runs.runningIdeas().includes(idea), 'the run ends');
  }
  const guide = ofIdea('A guide');
  notices.length = 0;
  guide.active = true;
  await run(GUIDE);
  assert.deepStrictEqual(notices, [], 'the active window is notified nothing');

  guide.active = false;
  nextButton = runs.OPEN_IDEA_ACTION;
  const reveals = guide.reveals;
  await run(GUIDE);
  assert.deepStrictEqual(notices.splice(0), [{ message: 'A guide: review-mission-idea finished.', items: ['Open idea'] }]);
  await until(() => guide.reveals === reveals + 1, 'the button reveals the open window');

  guide.dispose();
  panels.splice(panels.indexOf(guide), 1);
  await run(GUIDE);
  await until(() => panels.some((each) => each.viewType === ideaWindow.IDEA_VIEW_TYPE && each.title === 'Idea: A guide'), 'the button opens the window');
  nextButton = undefined;
});

test('the manifest contributes the open-idea command, offered in the Command Palette as Gurita: Open Idea…', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const open = manifest.contributes.commands.find((each: { command: string }) => each.command === ideaWindow.OPEN_IDEA_COMMAND);
  assert.strictEqual(`${open?.category}: ${open?.title}`, 'Gurita: Open Idea…');
  assert.ok(
    !manifest.contributes.menus.commandPalette.some((entry: { command: string }) => entry.command === ideaWindow.OPEN_IDEA_COMMAND),
    'no Command Palette entry hides the open-idea command or limits when it is offered',
  );
});

/** The line handed to the runner by the terminal `terminal`, the one after its `--`. */
function lineOf(terminal: StubTerminal): string {
  return terminal.args[terminal.args.length - 1];
}

/** Ends the run of `terminal` as `outcome`, as the runner's end file does, answering once the idea at `idea` is released. */
async function end(terminal: StubTerminal, idea: string, outcome: 'finished' | 'stopped'): Promise<void> {
  const at = outcome === 'stopped' ? '"line": 1, "total": 1, "skill": "review-mission-idea"' : '"line": null, "total": null, "skill": null';
  fs.writeFileSync(terminal.args[terminal.args.indexOf('--end-file') + 1], `{"outcome": "${outcome}", ${at}}`);
  await until(() => !runs.runningIdeas().includes(idea), 'the run ends');
}

/** The name of the one variant each idea button's shipped recipe holds, which a click on it posts. */
const SHIPPED_VARIANTS: Record<string, string> = {
  reviewIdea: 'fable xhigh',
  askIdea: 'fable high',
  inputIdeaQuestion: 'fable high',
  inputIdeaDecision: 'fable high',
  promoteIdea: 'sonnet medium',
};

/** Clicks the button of the window `panel` and answers the terminal its run starts in. */
async function clicked(panel: StubPanel, message: Record<string, unknown>): Promise<StubTerminal> {
  const before = terminals.length;
  panel.receive({ type: 'runButton', idea: GUIDE, variant: SHIPPED_VARIANTS[String(message.button)], ...message });
  await until(() => terminals.length > before, `${String(message.button)} starts a run`);
  assert.strictEqual(terminals.length, before + 1);
  return terminals[before];
}

function postedIdea(panel: StubPanel): import('../ideaWindow').PostedIdea {
  return last(panel).idea as import('../ideaWindow').PostedIdea;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

test("each button runs its recipe by its fixed name with the idea's path filled in, only the input typed, an uncommitted idea.md refusing nothing", async () => {
  const panel = ofIdea('A guide');
  // The edit stands in prose no part is read from: a re-read a run's end sets off may post it before the later clicks.
  const edited = GUIDE_TEXT.replace('Prose the page never shows.', 'Prose the page never shows, edited and not committed.');
  assert.notStrictEqual(edited, GUIDE_TEXT);
  write({ [`${GUIDE}idea.md`]: edited });
  panel.receive({ type: 'ready' });
  notices.length = 0;
  const cases: { message: Record<string, unknown>; recipe: string; prompt: string; typed?: [string, string]; env: Record<string, string> }[] = [
    { message: { button: 'reviewIdea' }, recipe: 'review-mission-idea', prompt: 'claude -p "/gurita:review-mission-idea --idea ', env: {} },
    { message: { button: 'askIdea' }, recipe: 'discuss-in-mission-idea-context', prompt: 'claude "/gurita:discuss-in-mission-idea-context --idea ', typed: ['Gurita: Ask', 'It is for newcomers.'], env: { GURITA_IDEA_QUESTION: 'It is for newcomers.' } },
    {
      message: { button: 'inputIdeaQuestion', on: 'How long it is' },
      recipe: 'discuss-mission-idea-open-question-with-input',
      prompt: 'claude -p "/gurita:discuss-mission-idea-open-question --idea ',
      typed: ['Gurita: Input', 'Three pages.'],
      env: { GURITA_SHORT_TITLE: 'How long it is', GURITA_IDEA_INPUT: 'Three pages.' },
    },
    {
      message: { button: 'inputIdeaDecision', on: 'File format' },
      recipe: 'discuss-in-mission-idea-context-on-decision',
      prompt: 'claude "/gurita:discuss-in-mission-idea-context --idea ',
      typed: ['Gurita: Input', 'Markdown.'],
      env: { GURITA_DECISION_IDENTIFIER: 'File format', GURITA_IDEA_INPUT: 'Markdown.' },
    },
    { message: { button: 'promoteIdea' }, recipe: 'promote-mission-idea-to-delivery', prompt: 'claude -p "/gurita:promote-mission-idea-to-delivery --idea ', env: {} },
  ];
  for (const each of cases) {
    inputTitles.length = 0;
    if (each.typed !== undefined) {
      typed.push(each.typed[1]);
    }
    const terminal = await clicked(panel, each.message);
    assert.strictEqual(terminal.name, `Gurita: ${each.recipe} (${GUIDE})`, "held under the idea's path");
    assert.ok(lineOf(terminal).startsWith(each.prompt), lineOf(terminal));
    assert.deepStrictEqual(inputTitles, each.typed === undefined ? [] : [each.typed[0]], 'nothing but the input is typed');
    for (const [name, value] of Object.entries({ GURITA_IDEA_PATH: GUIDE, ...each.env })) {
      assert.strictEqual(terminal.env[name], value);
    }
    await end(terminal, GUIDE, 'finished');
  }
  assert.deepStrictEqual(errors, []);
  write({ [`${GUIDE}idea.md`]: GUIDE_TEXT });
});

test("a click beneath a sample opens the input panel on that sample's text, and the run starts with the text as edited, every other click's panel opening empty", async () => {
  const panel = ofIdea('A guide');
  panel.receive({ type: 'ready' });
  const prompt = "Your input, what you hold on it, written into the idea's document";
  inputTitles.length = 0;
  inputAnswers.length = 0;
  typed.push('A maintainer, new to it.');
  const terminal = await clicked(panel, { button: 'inputIdeaQuestion', on: 'Who it is for', sample: 'A maintainer' });
  assert.deepStrictEqual(inputTitles, ['Gurita: Input']);
  assert.deepStrictEqual(inputAnswers, [{ type: 'input', prompt, start: 'A maintainer' }]);
  assert.strictEqual(terminal.name, `Gurita: discuss-mission-idea-open-question-with-input (${GUIDE})`);
  assert.deepStrictEqual([terminal.env.GURITA_SHORT_TITLE, terminal.env.GURITA_IDEA_INPUT], ['Who it is for', 'A maintainer, new to it.']);
  await end(terminal, GUIDE, 'finished');

  inputAnswers.length = 0;
  typed.push('Mine.');
  await end(await clicked(panel, { button: 'inputIdeaQuestion', on: 'Who it is for' }), GUIDE, 'finished');
  assert.deepStrictEqual(inputAnswers, [{ type: 'input', prompt }], 'Give input itself opens empty');
});

test('a click naming a question, a sample, a decision, a variant, or a button not posted starts nothing, nor does an input panel closed', async () => {
  const panel = ofIdea('A guide');
  panel.receive({ type: 'ready' });
  const before = terminals.length;
  inputTitles.length = 0;
  for (const message of [
    { button: 'inputIdeaQuestion', on: 'Page order' },
    { button: 'inputIdeaQuestion' },
    { button: 'inputIdeaQuestion', on: 'Who it is for', sample: 'A stranger' },
    { button: 'inputIdeaQuestion', on: 'How long it is', sample: 'A newcomer' },
    { button: 'inputIdeaQuestion', on: 'Who it is for', sample: 1 },
    { button: 'inputIdeaDecision', on: 'File format', sample: 'A newcomer' },
    { button: 'discussIdeaQuestion', on: 'Who it is for', variant: 'fable xhigh' },
    { button: 'inputIdeaDecision', on: 'Who it is for' },
    { button: 'reviewIdea', variant: 'absent' },
    { button: 'discussGoal' },
    { button: 'toString' },
    { button: 'reviewIdea', idea: PLAIN },
  ]) {
    panel.receive({ type: 'runButton', idea: GUIDE, variant: SHIPPED_VARIANTS[String(message.button)], ...message });
  }
  await settle();
  assert.deepStrictEqual(inputTitles, []);
  panel.receive({ type: 'runButton', idea: GUIDE, button: 'askIdea', variant: SHIPPED_VARIANTS.askIdea });
  await until(() => inputTitles.length === 1, 'the input panel opens');
  await settle();
  assert.strictEqual(terminals.length, before);
});

test('the window is posted its run as it starts and how it ended, a click on a conversation while it goes asking and starting nothing and showing its terminal', async () => {
  const panel = ofIdea('A guide');
  const terminal = await clicked(panel, { button: 'reviewIdea' });
  const { run } = postedIdea(panel);
  assert.deepStrictEqual([run?.recipe, run?.variant], ['review-mission-idea', SHIPPED_VARIANTS.reviewIdea]);
  const tab = { id: storedIcons(context.workspaceState).ideas[GUIDE], color: { id: storedColours(context.workspaceState).ideas[GUIDE] } };
  const drawnTab = () => JSON.parse(JSON.stringify(panel.iconPath));
  assert.deepStrictEqual(drawnTab(), tab, 'the tab keeps its coloured idle icon while the run goes');
  assert.strictEqual(postedIdea(panel).lastRun, undefined);

  const [before, shown] = [terminals.length, terminal.shown];
  notices.length = 0;
  inputTitles.length = 0;
  panel.receive({ type: 'runButton', idea: GUIDE, button: 'askIdea', variant: SHIPPED_VARIANTS.askIdea });
  await settle();
  assert.deepStrictEqual([terminals.length, terminal.shown, inputTitles.length], [before, shown + 1, 0]);
  assert.deepStrictEqual(notices.map((each) => each.message), ['A run is already going for this idea.']);
  panel.receive({ type: 'showTerminal', idea: GUIDE });
  assert.strictEqual(terminal.shown, shown + 2);

  await end(terminal, GUIDE, 'stopped');
  await until(() => postedIdea(panel).run === undefined, 'the end is posted');
  assert.deepStrictEqual(postedIdea(panel).lastRun, { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' });
  assert.deepStrictEqual(drawnTab(), tab, 'and once it stopped');
});

const SAMPLE_TRANSCRIPT = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl');

/** Reports `id` as the session of the one step of the idea run of `terminal`, as the runner writes its session file. */
function reportStep(terminal: StubTerminal, id: string): void {
  const file = terminal.args[terminal.args.indexOf('--session-file') + 1];
  const entry = { line: 1, total: 1, skill: 'review-mission-idea', harness: 'claude', session_id: id, started: 1795791005 };
  fs.writeFileSync(`${file}.writing`, JSON.stringify({ line: 1, sessions: [entry] }));
  fs.renameSync(`${file}.writing`, file);
}

test("Show thinking is posted disabled with its cause until the running step's transcript stands, and then a click opens the session running in a window of its own, until the run ends", async () => {
  const transcripts = path.join(process.env.HOME as string, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
  fs.mkdirSync(transcripts, { recursive: true });
  const transcribe = (id: string): void => fs.copyFileSync(SAMPLE_TRANSCRIPT, path.join(transcripts, `${id}.jsonl`));
  const opened = () => panels.filter((each) => each.viewType === thinkingWindow.THINKING_VIEW_TYPE);
  const none = (cause: string) => ({ state: 'none', cause });
  const panel = ofIdea('A guide');
  panel.receive({ type: 'ready' });
  const show = (idea: unknown = GUIDE): void => panel.receive({ type: 'showThinking', idea });
  assert.strictEqual(postedIdea(panel).runThinking, undefined, 'nothing is posted for it while no run goes');
  show();
  assert.deepStrictEqual(opened(), []);

  const terminal = await clicked(panel, { button: 'reviewIdea' });
  assert.deepStrictEqual(postedIdea(panel).runThinking, none(thinkingWindow.sessionNotReported('step')), 'posted as the run starts');
  reportStep(terminal, 'idea-step');
  await until(() => JSON.stringify(postedIdea(panel).runThinking) === JSON.stringify(none(thinkingWindow.transcriptNotWritten('step'))), 'the session is reported, its transcript not written');
  show();
  assert.deepStrictEqual(opened(), [], 'a click reaching the extension opens nothing then');
  transcribe('idea-step');
  await until(() => postedIdea(panel).runThinking?.state === 'ready', 'the transcript stands');
  assert.deepStrictEqual(postedIdea(panel).runThinking, { state: 'ready' });
  const answers = panel.posted.length;
  await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
  assert.strictEqual(panel.posted.length, answers, 'a look that finds nothing new posts nothing');

  show(PLAIN);
  assert.deepStrictEqual(opened(), [], "a click naming another idea's path opens nothing");
  show();
  assert.deepStrictEqual(opened().map((each) => each.title), ['Thinking: review-mission-idea']);
  opened()[0].receive({ type: 'ready' });
  const { session } = last(opened()[0]) as unknown as import('../thinkingWindow').ThinkingMessage;
  assert.deepStrictEqual(['idea' in session && session.idea, session.sessionId], [GUIDE, 'idea-step'], "the session is kept under the idea's path");
  show();
  assert.deepStrictEqual([opened().length, opened()[0].reveals], [1, 1], 'a second click reveals it');

  // The step is run once more, in a session of its own.
  transcribe('idea-retry');
  reportStep(terminal, 'idea-retry');
  await until(() => runs.runningStepSession({ idea: GUIDE })?.sessionId === 'idea-retry', "the retry's session is reported");
  show();
  assert.strictEqual(opened().length, 2, 'the click opens the session running as it arrives');

  await end(terminal, GUIDE, 'finished');
  await until(() => postedIdea(panel).run === undefined, 'the end is posted');
  assert.strictEqual(postedIdea(panel).runThinking, undefined, 'the button leaves with the run');
  show();
  assert.deepStrictEqual(opened().map((each) => each.reveals), [1, 0], 'and a click then opens and reveals nothing');
  for (const each of opened()) {
    each.dispose();
    panels.splice(panels.indexOf(each), 1);
  }
});

test('a click while a run of the idea goes asks for its values and is queued directly behind that run, a promotion from its row too, opening no window', async () => {
  const { CANVAS_QUEUE_KEY, storedCanvasQueue } = require('../canvasQueue') as typeof import('../canvasQueue');
  const { promoteIdea } = require('../ideaWindow') as typeof import('../ideaWindow');
  const { promotionOffer } = require('../pane') as typeof import('../pane');
  const panel = ofIdea('A guide');
  const terminal = await clicked(panel, { button: 'reviewIdea' });
  const before = terminals.length;
  notices.length = 0;
  const nodes = () => storedCanvasQueue(context.workspaceState).nodes;
  const count = () => nodes().length;

  typed.push('A maintainer,\nnew to it.');
  panel.receive({ type: 'runButton', idea: GUIDE, button: 'inputIdeaQuestion', variant: SHIPPED_VARIANTS.inputIdeaQuestion, on: 'Who it is for', sample: 'A maintainer' });
  await until(() => count() === 2, 'the input is queued behind the run');
  panel.receive({ type: 'runButton', idea: GUIDE, button: 'reviewIdea', variant: SHIPPED_VARIANTS.reviewIdea });
  await until(() => count() === 3, 'the review is queued');
  await promoteIdea(context, GUIDE, promotionOffer(context));
  await until(() => count() === 4, 'the promotion is queued');
  // The run stands first, and each click behind the one before it.
  const inLine = [...nodes()].sort((a, b) => a.place.x - b.place.x);
  assert.deepStrictEqual(
    inLine.map(({ state, run, values }) => [state, run.kind === 'recipe' ? [run.recipe, run.variant] : run.kind, values]),
    [
      ['running', ['review-mission-idea', SHIPPED_VARIANTS.reviewIdea], {}],
      ['waiting', ['discuss-mission-idea-open-question-with-input', SHIPPED_VARIANTS.inputIdeaQuestion], { 'Short Title': 'Who it is for', 'idea input': 'A maintainer,\nnew to it.' }],
      ['waiting', ['review-mission-idea', SHIPPED_VARIANTS.reviewIdea], {}],
      ['waiting', ['promote-mission-idea-to-delivery', SHIPPED_VARIANTS.promoteIdea], {}],
    ],
  );
  assert.deepStrictEqual(inLine.map(({ waitsFor }) => waitsFor), [[], ...inLine.slice(0, -1).map(({ id }) => [id])]);
  assert.ok(inLine.every(({ released, subject }) => released && subject.kind === 'idea' && subject.path === GUIDE && subject.title === 'A guide'), 'each is a released node of the idea');
  assert.deepStrictEqual([terminals.length, notices.length], [before, 0], 'nothing is started and nothing told');
  // Emptied before the run ends, so the later tests find no queue going on.
  await context.workspaceState.update(CANVAS_QUEUE_KEY, undefined);
  await end(terminal, GUIDE, 'finished');
});

test("every button's run is posted as going, with what Show thinking does, an interactive one saying its session is open in the terminal", async () => {
  const panel = ofIdea('A guide');
  const headless = thinkingWindow.sessionNotReported('step');
  const cases: [Record<string, unknown>, string][] = [
    [{ button: 'reviewIdea' }, headless],
    [{ button: 'inputIdeaQuestion', on: 'How long it is' }, headless],
    [{ button: 'promoteIdea' }, headless],
    [{ button: 'inputIdeaDecision', on: 'File format' }, thinkingWindow.INTERACTIVE_STEP_CAUSE],
    [{ button: 'askIdea' }, thinkingWindow.INTERACTIVE_STEP_CAUSE],
  ];
  for (const [message, cause] of cases) {
    if (['inputIdeaQuestion', 'inputIdeaDecision', 'askIdea'].includes(String(message.button))) {
      typed.push('Something.');
    }
    const terminal = await clicked(panel, message);
    assert.notStrictEqual(postedIdea(panel).run, undefined, String(message.button));
    assert.deepStrictEqual(postedIdea(panel).runThinking, { state: 'none', cause }, String(message.button));
    await end(terminal, GUIDE, 'finished');
    await until(() => postedIdea(panel).run === undefined, 'the end is posted');
    assert.strictEqual(postedIdea(panel).runThinking, undefined);
  }
});

test("a recipe of the user's own file only adds a variant, and one picked is remembered for every idea's window", async () => {
  const own = path.join(process.env.HOME as string, '.gurita', 'recipes.md');
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.writeFileSync(
    own,
    '# Own\n\n## Recipes\n\n### review-mission-idea\n\n#### quick\n```\nclaude -p "/gurita:review-mission-idea --idea <idea path>" --model "haiku";\n```\n\n### My idea action\n```\nclaude -p "look at <idea path>";\n```\n',
  );
  const [guide, plain] = [ofIdea('A guide'), ofIdea('Plain')];
  const choices = (panel: StubPanel) => {
    const entry = postedIdea(panel).buttons?.reviewIdea;
    assert.ok(entry?.state === 'offered');
    return [entry.variants.map((each) => each.name), entry.selected];
  };
  guide.receive({ type: 'ready' });
  assert.deepStrictEqual(choices(guide), [[SHIPPED_VARIANTS.reviewIdea, 'quick'], 0]);
  assert.strictEqual(Object.keys(postedIdea(guide).buttons ?? {}).length, 5, 'the own action is no action of its own');
  guide.receive({ type: 'selectVariant', idea: GUIDE, button: 'reviewIdea', variant: 'absent' });
  guide.receive({ type: 'selectVariant', idea: GUIDE, button: 'reviewIdea', variant: 'quick' });
  await until(() => choices(guide)[1] === 1 && choices(plain)[1] === 1, 'both windows stand on the pick');
  const terminal = await clicked(guide, { button: 'reviewIdea', variant: 'quick' });
  assert.match(lineOf(terminal), /--model "haiku"/);
  await end(terminal, GUIDE, 'finished');
  fs.rmSync(own);
});

test("a settings jump's click opens the Settings window on its button's recipe, a run of the idea going or not, and only for a button the page draws", async () => {
  const panel = ofIdea('A guide');
  panel.receive({ type: 'ready' });
  const asked: unknown[] = [];
  const listening = pane.onSettingsAsked((target) => asked.push(target));
  const jumps = {
    reviewIdea: 'review-mission-idea',
    askIdea: 'discuss-in-mission-idea-context',
    promoteIdea: 'promote-mission-idea-to-delivery',
    inputIdeaQuestion: 'discuss-mission-idea-open-question-with-input',
    inputIdeaDecision: 'discuss-in-mission-idea-context-on-decision',
  };
  const clickEach = async (): Promise<void> => {
    const before = terminals.length;
    inputTitles.length = 0;
    for (const [button, recipe] of Object.entries(jumps)) {
      asked.length = 0;
      panel.receive({ type: 'openSettings', idea: GUIDE, button });
      assert.deepStrictEqual(asked, [{ recipe }], `the jump of ${button}`);
    }
    await settle();
    assert.deepStrictEqual([terminals.length, inputTitles.length], [before, 0], 'nothing is asked and nothing starts');
  };
  try {
    await clickEach();
    const settings = panels.filter((each) => each.viewType === 'gurita.settings');
    assert.strictEqual(settings.length, 1, 'the one Settings window is opened');
    settings[0].receive({ type: 'ready' });
    const opened = () => settings[0].posted.filter((each) => each.type === 'openSection');
    assert.deepStrictEqual(opened().slice(-1), [{ type: 'openSection', section: 'variant-edits', recipe: jumps.inputIdeaDecision }]);
    const terminal = await clicked(panel, { button: 'reviewIdea' });
    await clickEach();
    await end(terminal, GUIDE, 'finished');

    asked.length = 0;
    panel.receive({ type: 'openSettings', idea: PLAIN, button: 'reviewIdea' });
    for (const button of ['discussGoal', 'toString', 'askMission', undefined]) {
      panel.receive({ type: 'openSettings', idea: GUIDE, button });
    }
    const handed = ofIdea('Handed');
    handed.receive({ type: 'ready' });
    handed.receive({ type: 'openSettings', idea: HANDED, button: 'reviewIdea' });
    assert.deepStrictEqual(asked, [], "another idea's click, one for no button of the page, and a handed-over idea's open nothing");
  } finally {
    listening.dispose();
    panels.find((each) => each.viewType === 'gurita.settings')?.dispose();
  }
});

test("a handed-over idea's window starts no run whatever its page posts", async () => {
  const panel = ofIdea('Handed');
  panel.receive({ type: 'ready' });
  const before = terminals.length;
  panel.receive({ type: 'runButton', idea: HANDED, button: 'reviewIdea', variant: SHIPPED_VARIANTS.reviewIdea });
  panel.receive({ type: 'runButton', idea: HANDED, button: 'inputIdeaQuestion', variant: SHIPPED_VARIANTS.inputIdeaQuestion, on: 'Left standing' });
  await settle();
  assert.strictEqual(terminals.length, before);
});

/** Runs `act`, which starts one run, and answers the terminal it starts in. */
async function started(act: () => unknown): Promise<StubTerminal> {
  const before = terminals.length;
  void act();
  await until(() => terminals.length > before, 'the run starts');
  await settle();
  assert.strictEqual(terminals.length, before + 1);
  return terminals[before];
}

/** Starts a New idea run from its row in the side-bar view. */
function newIdea(): Promise<StubTerminal> {
  pane.startingOffers(context);
  typed.push('Something new.');
  return started(() => commands.get(missionTree.STARTING_COMMANDS.discussGoal)?.());
}

/** Closes `terminal`, as the editor tells it, and waits for the re-read the close starts. */
async function close(terminal: StubTerminal): Promise<void> {
  let kept = false;
  const listening = pane.onSessionRead(() => {
    kept = true;
  });
  closeListeners.forEach((listener) => listener(terminal));
  await until(() => kept, "the close's re-read is kept");
  listening.dispose();
}

/** The path of the idea named `name`, its `idea.md` written with the name as its title. */
function makeIdea(name: string): string {
  write({ [`ideas/${name}/idea.md`]: `# ${name}\n\n## Goal\n\nA goal.\n` });
  return `ideas/${name}/`;
}

/** The titles of the panels of the type `viewType` created from the one at `from` on. */
const openedFrom = (from: number, viewType: string) => panels.slice(from).filter((each) => each.viewType === viewType).map((each) => each.title);

test("a New idea run's idea opens its window once, without the focus, on the first re-read listing it, and an idea made any other way gets its row alone", async () => {
  // The re-reads the runs ended before asked for settle first: one still under way as the run starts
  // would stand in for the ideas' own re-read.
  await refresh();
  // The ideas' own re-read, the one their watcher asks for, opens it.
  let terminal = await newIdea();
  let from = panels.length;
  const first = makeIdea('first');
  createdListeners.get(IDEAS_WATCHED_PATTERN)?.({ fsPath: path.join(root, first, 'idea.md') });
  await until(() => ideaWindow.openIdeaWindows().includes(first), 'the window opens');
  assert.deepStrictEqual(openedFrom(from, ideaWindow.IDEA_VIEW_TYPE), ['Idea: first']);
  assert.deepStrictEqual(ofIdea('first').show, { viewColumn: -1, preserveFocus: true });
  ofIdea('first').dispose();
  from = panels.length;
  makeIdea('beside');
  await refresh();
  assert.ok(missionTree.ideaRows().some((each) => each.path === 'ideas/beside/'));
  await close(terminal);
  assert.deepStrictEqual(openedFrom(from, ideaWindow.IDEA_VIEW_TYPE), [], 'neither the closed window nor an idea made beside the run opens one');

  // A full re-read opens it too; one started after the terminal closed, or with no run going, opens nothing.
  terminal = await newIdea();
  from = panels.length;
  makeIdea('second');
  await refresh();
  assert.deepStrictEqual(openedFrom(from, ideaWindow.IDEA_VIEW_TYPE), ['Idea: second']);
  await close(terminal);
  terminal = await newIdea();
  await close(terminal);
  from = panels.length;
  makeIdea('late');
  await refresh();
  assert.deepStrictEqual(openedFrom(from, ideaWindow.IDEA_VIEW_TYPE), []);

  // A re-read under way at the close counts as made while the terminal was open.
  terminal = await newIdea();
  const raced = makeIdea('raced');
  pane.refreshMissions(context);
  await close(terminal);
  await until(() => ideaWindow.openIdeaWindows().includes(raced), 'the re-read kept in its place opens the window');

  // Two runs going at once open one window each.
  const both = [await newIdea(), await newIdea()];
  from = panels.length;
  makeIdea('one');
  await refresh();
  assert.deepStrictEqual(openedFrom(from, ideaWindow.IDEA_VIEW_TYPE), ['Idea: one']);
  makeIdea('two');
  await refresh();
  assert.deepStrictEqual(openedFrom(from, ideaWindow.IDEA_VIEW_TYPE), ['Idea: one', 'Idea: two']);
  for (const each of both) {
    await close(each);
  }
  for (const each of panels.filter((panel) => ['second', 'raced', 'one', 'two'].some((name) => panel.title === `Idea: ${name}`))) {
    each.dispose();
  }
});

test("a promotion from the idea's row and one from its window alike open the new mission's window once, as the active editor, while the run's terminal is open", async () => {
  /** Makes the mission named `name` and commits its definition, as a promotion does. */
  const makeMission = (name: string): void => {
    write({
      [`docs/mission_${name}/requirements.md`]: `# ${name}\n\n## Goal\n\nA goal.\n`,
      [`docs/mission_${name}/open_questions.xml`]: '<open-questions/>\n',
      [`docs/mission_${name}/TASKS_TODO.md`]: '# TASKS TODO\n',
    });
    git('add', 'docs');
    git('commit', '-q', '-m', `Mission-definition: docs/mission_${name}/`);
  };
  const guide = ofIdea('A guide');
  guide.receive({ type: 'ready' });
  const starts: [string, () => unknown][] = [
    ['row', () => commands.get(missionTree.PROMOTE_IDEA_COMMAND)?.(missionTree.ideasChildren(context).find((each) => each.kind === 'idea' && each.row.path === GUIDE))],
    ['window', () => guide.receive({ type: 'runButton', idea: GUIDE, button: 'promoteIdea', variant: SHIPPED_VARIANTS.promoteIdea })],
  ];
  for (const [place, start] of starts) {
    const terminal = await started(start);
    assert.strictEqual(terminal.name, `Gurita: promote-mission-idea-to-delivery (${GUIDE})`);
    let from = panels.length;
    await refresh();
    assert.deepStrictEqual(openedFrom(from, pane.MISSION_VIEW_TYPE), [], 'a mission live at the start opens nothing');
    makeMission(place);
    await refresh();
    assert.deepStrictEqual(openedFrom(from, pane.MISSION_VIEW_TYPE), [place]);
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.show, -1, 'in the active column, taking the focus');
    opened.dispose();
    from = panels.length;
    await refresh();
    await close(terminal);
    makeMission(`${place}-late`);
    await refresh();
    assert.deepStrictEqual(openedFrom(from, pane.MISSION_VIEW_TYPE), [], 'neither the closed window nor a mission made after the close opens one');
  }
});
