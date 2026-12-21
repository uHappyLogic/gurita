import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { takeStepSessionFile } from './stepSessionFile';
// A finished mission's window, against a stub of the `vscode` module standing in for the editor: the
// webview panel it opens, the answer its page's ready message gets, read from a git fixture through
// the plugin's own missions tool, and the commit documents a click on a commit link opens; the window
// is read-only, so no message its page could post starts a run.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const disposable = { dispose(): void {} };

/** A webview panel the stub's editor created: its view type, title, icon, page shell, reveals, posts, and the listener its page's messages reach. */
interface StubPanel {
  viewType: string;
  title: string;
  iconPath?: { id: string };
  html: string;
  reveals: number;
  posted: unknown[];
  receive?: (message: unknown) => void;
  dispose(): void;
}
const panels: StubPanel[] = [];

/** A URI as the stub's editor builds it from its components. */
interface StubUri {
  scheme: string;
  path: string;
  query: string;
}

/** Every text document the stub's editor opened, by URI. */
const opened: StubUri[] = [];
const shown: unknown[] = [];

/** A terminal the stub's editor created: its name, its runner arguments, its environment, and each time it was shown. */
interface StubTerminal {
  name: string;
  cwd?: string;
  args: string[];
  env?: Record<string, string>;
  shows: (boolean | undefined)[];
  show(preserveFocus?: boolean): void;
  /** The end file the runner was handed, taken out of `args`, for a run of a mission. */
  endFile?: string;
}

/**
 * The runner arguments `args` the stub's editor was handed without the `--end-file` the extension
 * hands every run of a mission directly after the command and its `--close-when-finished`, and that
 * file, asserting it is `end` in a directory of its own opening `gurita-end-` under the system's
 * temporary directory, not yet written as the run starts; `args` unchanged and no file when there is none.
 */
function takeEndFile(args: readonly string[]): { args: string[]; endFile?: string } {
  const at = args.indexOf('--end-file');
  if (at < 0) {
    return { args: [...args] };
  }
  assert.ok(at === 2 || (at === 3 && args[2] === '--close-when-finished'), 'the end file is handed directly after the command');
  const file = args[at + 1];
  assert.strictEqual(path.basename(file), 'end');
  assert.ok(path.basename(path.dirname(file)).startsWith('gurita-end-'), `${file} stands in a directory of its own`);
  assert.strictEqual(path.dirname(path.dirname(file)), os.tmpdir(), `${file} stands under the temporary directory`);
  assert.strictEqual(fs.existsSync(file), false, 'the run has not ended as it starts');
  return { args: [...args.slice(0, at), ...args.slice(at + 2)], endFile: file };
}
const terminals: StubTerminal[] = [];
const errors: string[] = [];
const notices: string[] = [];

/** The window's remote name as the stub's editor reports it: a local window. */
const env = { remoteName: undefined as string | undefined };

const stub = {
  env,
  Uri: {
    joinPath: (base: { path: string }, ...segments: string[]) => ({ path: [base.path, ...segments].join('/') }),
    from: (components: StubUri): StubUri => ({ scheme: components.scheme, path: components.path, query: components.query }),
  },
  ViewColumn: { Active: -1 },
  ThemeIcon: class {
    constructor(readonly id: string) {}
  },
  workspace: {
    getConfiguration: () => ({ get: (_key: string, fallback?: unknown) => fallback }),
    openTextDocument: (uri: StubUri) => {
      opened.push(uri);
      return Promise.resolve({ uri, languageId: 'diff' });
    },
  },
  languages: {
    setTextDocumentLanguage: (document: unknown) => Promise.resolve(document),
  },
  window: {
    createWebviewPanel(viewType: string, title: string): unknown {
      let disposed: (() => void) | undefined;
      const record: StubPanel = {
        viewType,
        title,
        html: '',
        reveals: 0,
        posted: [],
        dispose(): void {
          const listener = disposed;
          disposed = undefined;
          listener?.();
        },
      };
      panels.push(record);
      const panel = {
        set iconPath(icon: { id: string }) {
          record.iconPath = icon;
        },
        reveal(): void {
          record.reveals++;
        },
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
          postMessage: (message: unknown) => {
            record.posted.push(message);
            return Promise.resolve(true);
          },
        },
        onDidDispose: (listener: () => void) => {
          disposed = listener;
          return disposable;
        },
        dispose: () => record.dispose(),
      };
      return panel;
    },
    showTextDocument: (document: unknown) => {
      shown.push(document);
      return Promise.resolve(undefined);
    },
    showErrorMessage: (message: string) => {
      errors.push(message);
      return Promise.resolve(undefined);
    },
    showInformationMessage: (message: string) => {
      notices.push(message);
      return Promise.resolve(undefined);
    },
    createTerminal(options: { name: string; cwd?: string; shellArgs?: string[]; env?: Record<string, string> }): StubTerminal {
      const handed = takeEndFile(options.shellArgs ?? []);
      const terminal: StubTerminal = {
        name: options.name,
        cwd: options.cwd,
        args: takeStepSessionFile(handed.args, handed.endFile !== undefined).args,
        endFile: handed.endFile,
        env: options.env === undefined ? undefined : { ...options.env },
        shows: [],
        show(preserveFocus?: boolean): void {
          terminal.shows.push(preserveFocus);
        },
      };
      terminals.push(terminal);
      return terminal;
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const finishedWindow = require('../finishedWindow') as typeof import('../finishedWindow');
Module._load = load;

const MISSIONS_TOOL = path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py');

const context = {
  subscriptions: [] as unknown[],
  extensionUri: { fsPath: '/extension', path: '/extension' },
  asAbsolutePath: (file: string) => (file === 'bundled/missions.py' ? MISSIONS_TOOL : `/extension/${file}`),
} as unknown as import('vscode').ExtensionContext;

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' });
}

const MISSION = 'pkg/mission_done/';

/** A project whose mission `MISSION` completed one task and was finished, returning its root and the task commit's abbreviated hash. */
function project(): { root: string; hash: string } {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-finished-window-')));
  git(root, 'init', '-q');
  const dir = path.join(root, MISSION);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'requirements.md'), '# The done mission\n\n## Goal\n\nA goal.\n');
  fs.writeFileSync(path.join(dir, 'open_questions.xml'), '<open-questions/>\n');
  fs.writeFileSync(path.join(dir, 'TASKS_TODO.md'), '# TASKS TODO\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', `Mission-definition: ${MISSION}`);
  fs.writeFileSync(path.join(dir, 'TASKS_TODO.md'), '# TASKS TODO\n\n## Build It\n\nBuild it.\n\n---\n');
  git(root, 'commit', '-q', '-am', `Task-derivation: ${MISSION}`);
  fs.writeFileSync(path.join(dir, 'TASKS_TODO.md'), '# TASKS TODO\n');
  git(root, 'commit', '-q', '-am', 'Task-completion: Build It\n\n- It is `built`');
  const hash = git(root, 'rev-parse', '--short', 'HEAD').trim();
  git(root, 'rm', '-r', '-q', MISSION);
  git(root, 'commit', '-q', '-m', `Mission-finish: ${MISSION}\n\nThe done mission\n\n- It was built.`);
  return { root, hash };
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

const { root, hash } = project();

test("opening a finished mission's window creates one panel of its own view type, titled with the mission's title, loading the text renderer and its page script", () => {
  finishedWindow.openFinishedWindow(context, root, MISSION, 'The done mission');
  assert.strictEqual(panels.length, 1);
  const [panel] = panels;
  assert.strictEqual(panel.viewType, finishedWindow.FINISHED_VIEW_TYPE);
  assert.strictEqual(panel.title, 'The done mission');
  assert.strictEqual(panel.iconPath?.id, finishedWindow.FINISHED_WINDOW_ICON);
  const scripts = [...panel.html.matchAll(/<script nonce="[^"]+" src="webview:([^"]+)"><\/script>/g)].map((match) => match[1]);
  assert.deepStrictEqual(scripts, ['/extension/out/webview/text.js', '/extension/out/webview/finished.js']);
  assert.deepStrictEqual(finishedWindow.openFinishedWindows(), [MISSION]);
  finishedWindow.openFinishedWindow(context, root, MISSION, 'The done mission');
  assert.strictEqual(panels.length, 1, 'a second open creates no second window');
  assert.strictEqual(panel.reveals, 1, 'it reveals the open one');
});

test("the page's ready message is answered with the mission's summary and its completed tasks, each with its verified bar, read from the record", async () => {
  const [panel] = panels;
  panel.receive?.({ type: 'ready' });
  await until(() => panel.posted.length === 1, 'the answer is posted');
  const posted = panel.posted[0] as import('../finishedWindow').FinishedMessage;
  assert.strictEqual(posted.type, 'finished');
  assert.strictEqual(posted.mission.path, MISSION);
  assert.strictEqual(posted.mission.title, 'The done mission');
  assert.strictEqual(posted.mission.summary.state, 'read');
  assert.deepStrictEqual(posted.mission.summary.state === 'read' ? posted.mission.summary.summary : undefined, {
    date: posted.mission.summary.state === 'read' ? posted.mission.summary.summary.date : '',
    title: 'The done mission',
    summary: '- It was built.',
  });
  assert.match(posted.mission.summary.state === 'read' ? posted.mission.summary.summary.date : '', /^\d{4}-\d{2}-\d{2}$/);
  assert.deepStrictEqual(
    posted.mission.completed.state === 'read' ? posted.mission.completed.tasks.map(({ hash: each, title, bar }) => ({ hash: each, title, bar })) : [],
    [{ hash, title: 'Build It', bar: '- It is `built`' }],
  );
  assert.deepStrictEqual(Object.keys(posted.mission).sort(), ['completed', 'path', 'summary', 'title'], 'nothing is posted for an action, the window being read-only');
});

test('a click on a posted commit link opens that commit as a document of the commit scheme, and any other hash or mission opens nothing', async () => {
  const [panel] = panels;
  panel.receive?.({ type: 'openCommit', mission: MISSION, hash: 'abcdef0' });
  panel.receive?.({ type: 'openCommit', mission: 'pkg/mission_other/', hash });
  panel.receive?.({ type: 'openCommit', mission: MISSION, hash: ['abc'] });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepStrictEqual(opened, [], 'nothing opens for a hash not posted or another mission');
  panel.receive?.({ type: 'openCommit', mission: MISSION, hash });
  await until(() => shown.length === 1, 'the commit is shown');
  assert.deepStrictEqual(opened, [{ scheme: 'gurita-commit', path: `/${hash}.diff`, query: root }]);
});

test('the read-only window starts no run, whatever its page posts, a Capture principles message of an older page included', async () => {
  const [panel] = panels;
  panel.receive?.({ type: 'capturePrinciples', mission: MISSION, variant: 'fable high' });
  panel.receive?.({ type: 'selectCaptureVariant', mission: MISSION, variant: 'fable high' });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.strictEqual(terminals.length, 0, 'no terminal is created');
  assert.deepStrictEqual(errors, [], 'nothing is told');
});

test('a closed window is forgotten, and opening it again creates a fresh one', () => {
  panels[0].dispose();
  assert.deepStrictEqual(finishedWindow.openFinishedWindows(), []);
  finishedWindow.openFinishedWindow(context, root, MISSION, 'The done mission');
  assert.strictEqual(panels.length, 2);
});
