import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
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
  iconPath?: { id: string };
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
  show(): void;
  dispose(): void;
}
const terminals: StubTerminal[] = [];

const commands = new Map<string, (...args: unknown[]) => unknown>();
const shownDocuments: string[] = [];
const errors: string[] = [];
/** The information notifications shown, each with its buttons, and the button the next one is answered with. */
const notices: { message: string; items: string[] }[] = [];
let nextButton: string | undefined;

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
    createFileSystemWatcher: () => ({ onDidCreate: () => disposable, onDidChange: () => disposable, onDidDelete: () => disposable, dispose(): void {} }),
    registerTextDocumentContentProvider: () => disposable,
  },
  window: {
    state: windowState,
    createWebviewPanel(viewType: string, title: string): unknown {
      let receive: ((message: unknown) => void) | undefined;
      let disposed: (() => void) | undefined;
      const panel = {
        viewType,
        title,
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
      return panel;
    },
    registerWebviewPanelSerializer: () => disposable,
    createTreeView: () => ({ ...disposable }),
    createTerminal(options: { name: string; shellArgs?: string[] }): StubTerminal {
      const terminal = { name: options.name, args: options.shellArgs ?? [], show(): void {}, dispose(): void {} };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal: () => disposable,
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
const missionTree = require('../missionTree') as typeof import('../missionTree');
const pane = require('../pane') as typeof import('../pane');
const runs = require('../runs') as typeof import('../runs');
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
  const command = row === undefined ? undefined : missionTree.ideaItem(row).command;
  assert.ok(command !== undefined, `the row of ${idea} has a click`);
  commands.get(command.command)?.(...(command.arguments ?? []));
}

function ofIdea(title: string): StubPanel {
  const found = panels.filter((each) => each.viewType === ideaWindow.IDEA_VIEW_TYPE && each.title === title);
  assert.strictEqual(found.length, 1, `one window titled ${title}`);
  return found[0];
}

function last(panel: StubPanel): StubPanel['posted'][number] {
  return panel.posted[panel.posted.length - 1];
}

function missionPanels(): StubPanel[] {
  return panels.filter((each) => each.viewType === pane.MISSION_VIEW_TYPE);
}

test("a window opened before the first read settles is answered once it has, its tab re-titled from the idea's path to its title", async () => {
  ideaWindow.openIdeaWindow(context, GUIDE);
  const panel = ofIdea(GUIDE);
  panel.receive({ type: 'ready' });
  assert.deepStrictEqual(panel.posted, [], 'nothing is answered while the first read is under way');
  await until(() => panel.posted.length > 0, 'the read is posted');
  assert.strictEqual(panel.title, 'A guide');
  panel.dispose();
  panels.length = 0;
  assert.deepStrictEqual(ideaWindow.openIdeaWindows(), []);
});

test("a click on an idea's row opens that idea's own window, and a further one reveals it, one window per idea", () => {
  click(GUIDE);
  const panel = ofIdea('A guide');
  assert.strictEqual(ideaWindow.IDEA_VIEW_TYPE, 'gurita.idea');
  assert.strictEqual(panel.iconPath?.id, missionTree.IDEA_ICON);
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
  assert.deepStrictEqual(last(panel), {
    type: 'idea',
    idea: {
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
  click(HANDED);
  const panel = ofIdea('Handed');
  panel.receive({ type: 'ready' });
  const posted = last(panel).idea as import('../ideaWindow').PostedIdea;
  assert.deepStrictEqual(posted.handover, { mission: MISSION, live: true });
  assert.deepStrictEqual(posted.status, { text: 'Handed over' });
  assert.deepStrictEqual(posted.questions, { state: 'read', content: [{ title: 'Left standing', text: 'What of it?', samples: [] }] });
  panel.receive({ type: 'openMission', idea: HANDED });
  assert.deepStrictEqual(missionPanels().map((each) => each.title), ['The guide mission']);

  ofIdea('A guide').receive({ type: 'openMission', idea: GUIDE });
  assert.strictEqual(missionPanels().length, 1, 'an idea not handed over opens no mission');

  fs.renameSync(path.join(root, MISSION), path.join(root, 'aside'));
  await refresh();
  assert.deepStrictEqual((last(panel).idea as import('../ideaWindow').PostedIdea).handover, { mission: MISSION, live: false });
  panel.receive({ type: 'openMission', idea: HANDED });
  assert.strictEqual(missionPanels()[0].reveals, 0, 'a mission no longer live is not opened');
  fs.renameSync(path.join(root, 'aside'), path.join(root, MISSION));
  await refresh();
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
  assert.strictEqual(guide.title, 'The guide');
  const posted = last(guide).idea as import('../ideaWindow').PostedIdea;
  assert.ok(posted.questions.state === 'failed');
  assert.match(posted.questions.message, /^idea\.md: .* stands twice/);
  assert.deepStrictEqual(posted.status, { text: 'Status not read', detail: posted.questions.message });
  assert.deepStrictEqual([posted.goal.state, posted.decisions.state], ['read', 'read']);
  assert.strictEqual(plain.title, 'Plain', 'a hidden window is re-titled');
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
  assert.strictEqual(panel.title, 'A guide');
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
  await until(() => panels.some((each) => each.viewType === ideaWindow.IDEA_VIEW_TYPE && each.title === 'A guide'), 'the button opens the window');
  nextButton = undefined;
});

test('the manifest contributes the open-idea command and hides it from the Command Palette', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.ok(manifest.contributes.commands.some((each: { command: string }) => each.command === ideaWindow.OPEN_IDEA_COMMAND));
  assert.ok(
    manifest.contributes.menus.commandPalette.some((entry: { command: string; when: string }) => entry.command === ideaWindow.OPEN_IDEA_COMMAND && entry.when === 'false'),
  );
});
