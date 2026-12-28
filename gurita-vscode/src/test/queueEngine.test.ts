import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
// The queue's engine against a stub of the `vscode` module standing in for the editor and a git
// fixture holding missions and ideas: the activated extension starts the nodes of the stored canvas's
// queue as they fall due, each a terminal of the stub's, and marks them from the end files the tests
// write as the runner does.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-queue-engine-home-'));
process.env.HOME = home;
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-queue-engine-')));
process.on('exit', () => [home, root].forEach((each) => fs.rmSync(each, { recursive: true, force: true })));

const disposable = { dispose(): void {} };

interface StubTerminal {
  name: string;
  args: string[];
  env: Record<string, string>;
  exitStatus?: { code: number | undefined; reason: number };
  /** What it was created with beside its name, arguments, and environment. */
  options: { iconPath?: { id: string }; color?: { id: string }; hideFromUser?: boolean };
  /** The `preserveFocus` argument of every `show` call, in order. */
  shows: (boolean | undefined)[];
  disposed: number;
  show(preserveFocus?: boolean): void;
  dispose(): void;
}
/** The terminals created since the last test began, in order. */
const terminals: StubTerminal[] = [];
let closeTerminal: ((terminal: StubTerminal) => void) | undefined;
/** What each window's page posts to the extension, by the window's view type. */
const receivers = new Map<string, (message: unknown) => void>();
/** What was posted to each window's page last, by the window's view type. */
const posts = new Map<string, any>();
/** The view type and the title of every window made, in order. */
const opened: [string, string][] = [];
/** Tells each window that it became the active editor, by the window's view type. */
const activations = new Map<string, () => void>();
const errors: string[] = [];
const notices: string[] = [];
/** The button the information notifications are answered with, and the view type of every window brought forward. */
let pressed: string | undefined;
const revealed: string[] = [];

const stub = {
  env: { remoteName: undefined },
  TerminalExitReason: { Unknown: 0, Shutdown: 1, Process: 2, User: 3, Extension: 4 },
  Uri: {
    joinPath: (base: { fsPath: string }, ...parts: string[]) => ({ fsPath: [base.fsPath, ...parts].join('/') }),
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
  commands: { registerCommand: () => disposable },
  workspace: {
    workspaceFolders: [{ uri: { fsPath: root } }],
    getConfiguration: () => ({ get: (_: string, fallback?: unknown) => fallback }),
    createFileSystemWatcher: () => ({ onDidCreate: () => disposable, onDidChange: () => disposable, onDidDelete: () => disposable, dispose(): void {} }),
    registerTextDocumentContentProvider: () => disposable,
  },
  window: {
    state: { focused: true },
    activeTerminal: undefined as StubTerminal | undefined,
    createWebviewPanel(viewType: string, title: string): unknown {
      opened.push([viewType, title]);
      const panel = {
        visible: true,
        active: true,
        reveal: () => void revealed.push(viewType),
        webview: {
          html: '',
          cspSource: 'stub-csp',
          asWebviewUri: (uri: { fsPath: string }) => ({ toString: () => uri.fsPath }),
          onDidReceiveMessage: (listener: (message: unknown) => void) => {
            receivers.set(viewType, listener);
            return disposable;
          },
          postMessage: (message: unknown) => {
            posts.set(viewType, message);
            return Promise.resolve(true);
          },
        },
        onDidChangeViewState: (listener: (event: unknown) => void) => {
          activations.set(viewType, () => listener({ webviewPanel: panel }));
          return disposable;
        },
        onDidDispose: () => disposable,
        dispose(): void {},
      };
      return panel;
    },
    registerWebviewPanelSerializer: () => disposable,
    createTreeView: () => ({ ...disposable, message: undefined }),
    createTerminal({ name, shellArgs, env, ...options }: { name: string; shellArgs?: string[]; env?: Record<string, string> }): StubTerminal {
      const terminal: StubTerminal = {
        name,
        args: shellArgs ?? [],
        env: env ?? {},
        options,
        shows: [],
        disposed: 0,
        show: (preserveFocus) => void terminal.shows.push(preserveFocus),
        dispose: () => void (terminal.disposed += 1),
      };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal: (listener: (terminal: StubTerminal) => void) => {
      closeTerminal = listener;
      return disposable;
    },
    showInformationMessage: (message: string, ...items: string[]) => {
      notices.push(message);
      return Promise.resolve(items.find((each) => each === pressed));
    },
    showWarningMessage: () => Promise.resolve(undefined),
    showQuickPick: () => Promise.resolve(undefined),
    showErrorMessage: (message: string) => {
      errors.push(message);
      return Promise.resolve(undefined);
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const extension = require('../extension') as typeof import('../extension');
const { openQueue } = require('../queueWindow') as typeof import('../queueWindow');
const { openIdeaWindow } = require('../ideaWindow') as typeof import('../ideaWindow');
const pane = require('../pane') as typeof import('../pane');
const runs = require('../runs') as typeof import('../runs');
const canvas = require('../canvasQueue') as typeof import('../canvasQueue');
const changes = require('../canvasChanges') as typeof import('../canvasChanges');
const lines = require('../canvasLines') as typeof import('../canvasLines');
const { readRecipes } = require('../recipes') as typeof import('../recipes');
const { setHarnessEnabled } = require('../harnessSettings') as typeof import('../harnessSettings');
const { deleteVariant, pickDefault, replaceLineValue } = require('../variantEdits') as typeof import('../variantEdits');
Module._load = load;

const PACKAGE = path.join(__dirname, '..', '..');
const SHIPPED = path.join(PACKAGE, 'shipped_recipes.md');
const PACKAGED: Record<string, string> = {
  'bundled/missions.py': path.join(PACKAGE, '..', 'core', 'tools', 'missions.py'),
  'bundled/shipped_recipes.md': SHIPPED,
  'bundled/assign_prompt.md': path.join(PACKAGE, 'assign_prompt.md'),
};
const STORE = path.join(home, '.gurita', 'variants.json');
const stored = new Map<string, unknown>();
/** Whether the queue's writes fail. */
let failing = false;
/** Called once, right after the queue's next write is made and before whoever made it goes on. */
let afterWrite: (() => void) | undefined;
const context = {
  subscriptions: [],
  extensionUri: { fsPath: '/extension' },
  asAbsolutePath: (file: string) => PACKAGED[file] ?? `/extension/${file}`,
  secrets: { get: () => Promise.resolve(undefined) },
  workspaceState: {
    keys: () => [...stored.keys()],
    get: (key: string) => stored.get(key),
    update: (key: string, value: unknown) => {
      if (failing && key === canvas.CANVAS_QUEUE_KEY) {
        return Promise.reject(new Error('the disk is full'));
      }
      stored.set(key, value);
      if (key === canvas.CANVAS_QUEUE_KEY) {
        const call = afterWrite;
        afterWrite = undefined;
        call?.();
      }
      return Promise.resolve();
    },
  },
} as unknown as import('vscode').ExtensionContext;

const ALPHA = 'mission_alpha/';
const BETA = 'mission_beta/';
const IDEAS = ['ideas/one/', 'ideas/two/', 'ideas/three/', 'ideas/four/'];

const GUIDELINE = path.join(root, 'task_assignment_guideline.md');
const RECIPES = path.join(root, 'gurita_recipes.md');
const NIGHTLY = `### Nightly

#### first
\`\`\`
claude -p "/gurita:finish-mission --mission <path>" --model "opus" --effort high;
\`\`\`

#### second
\`\`\`
claude -p "/gurita:finish-mission --mission <path>" --model "sonnet" --effort low;
\`\`\`
`;

/** A task list of the tasks titled `titles`. */
const taskList = (...titles: string[]): string => `# TASKS TODO\n${titles.map((title) => `\n## ${title}\n\nDo it.\n\n---\n`).join('')}`;

for (const [file, text] of [
  ['gurita_recipes.md', NIGHTLY],
  ...[ALPHA, BETA].flatMap((mission) => [
    [`${mission}requirements.md`, `# ${mission}\n\n## Goal\n\nA goal.\n`],
    [`${mission}open_questions.xml`, '<open-questions>\n</open-questions>\n'],
    [`${mission}TASKS_TODO.md`, taskList()],
  ]),
  ...IDEAS.map((idea) => [`${idea}idea.md`, `# ${idea}\n\n## Goal\n\nA goal.\n\n## Open questions\n\nNone.\n`]),
]) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}
const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, stdio: 'ignore' });
git('init', '-q');
git('add', '-A');
git('commit', '-q', '-m', `Mission-definition: ${ALPHA}`);

extension.activate(context);
openQueue(context);

type Node = import('../canvasQueue').CanvasNode;
type Change = import('../canvasChanges').CanvasChange;

/** An action to lay out: a released waiting node still to be given its mission or idea, its line, and its place, `waitsFor` one it waits for beside the one ahead of it. */
type Action = Omit<Node, 'subject' | 'place' | 'waitsFor'> & { readonly waitsFor?: string };

/** A released waiting action running the recipe `recipe` in the variant `variant`, with `more` laid over it. */
const act = (id: string, recipe: string, variant: string, more: Partial<Action> = {}): Action => ({ id, state: 'waiting', run: { kind: 'recipe', recipe, variant }, values: {}, released: true, ...more });
const REVIEW = ['Review requirements', 'starting state, review, alternatives, picks'] as const;
const FINISH = ['Finish mission', 'opus high'] as const;
const REVIEW_IDEA = ['review-mission-idea', 'fable xhigh'] as const;
/** How many flows were laid out, each beneath the one before it. */
let laid = 0;
/** The flow of `actions` on the mission or idea at `at`, each joined by a line to the one ahead of it. */
const row = (at: string, ...actions: Action[]): Node[] => {
  const y = laid++ * changes.NODE_STEP.y;
  return actions.map(({ waitsFor, ...action }, place) => ({
    ...action,
    subject: { kind: at.startsWith('ideas/') ? 'idea' : 'mission', path: at, title: at },
    waitsFor: [...(place === 0 ? [] : [actions[place - 1].id]), ...(waitsFor === undefined ? [] : [waitsFor])],
    place: { x: place * changes.NODE_STEP.x, y },
  }));
};

const queue = () => canvas.storedCanvasQueue(context.workspaceState);
/** Lays `rows` as the whole stored queue, paused, with nothing told of it. */
const lay = (...rows: Node[][]): void => void stored.set(canvas.CANVAS_QUEUE_KEY, { paused: true, nodes: rows.flat() });
/** The node of the stored queue of the id `id`. */
const nodeOf = (id: string): Node | undefined => queue().nodes.find((each) => each.id === id);
/** The state of every node of the stored queue, by id. */
const states = (): Record<string, string> => Object.fromEntries(queue().nodes.map(({ id, state }) => [id, state]));
/** Why the engine holds the node of the id `id`, as every view of the queue tells it. */
const cause = (id: string): string | undefined => (require('../canvasWork') as typeof import('../canvasWork')).engineHold(id)?.cause;

/** The nodes of the mission or idea at `at`, none ahead of one of them it waits for, and else in their turns. */
function inLine(at: string): Node[] {
  let left = queue().nodes.filter(({ subject }) => subject.path === at);
  const order: Node[] = [];
  while (left.length > 0) {
    const next = left.find(({ waitsFor }) => !left.some(({ id }) => waitsFor.includes(id)));
    assert.ok(next !== undefined, 'no circle is closed');
    order.push(next);
    left = left.filter((each) => each !== next);
  }
  return order;
}

/** The states of the nodes of `at`, in their order. */
const rowStates = (at: string): string[] => inLine(at).map(({ state }) => state);

/** Waits until `condition` holds, failing with `what` after a few seconds. */
async function until(condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt++) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail(`timed out waiting until ${what}: ${JSON.stringify([states(), terminals.map((each) => each.name), errors])}`);
}

/** Waits long enough for a start the engine would make to have been made. */
async function calm(): Promise<void> {
  await pane.untilReadSettled(context);
  await new Promise((resolve) => setTimeout(resolve, 60));
}

/** Makes `make` to the queue as a change of the user's, a refusal noted among the errors. */
const change = (make: (queue: import('../canvasQueue').CanvasQueue) => Change): void =>
  void (require('../canvasKeeping') as typeof import('../canvasKeeping')).changeCanvas(context, 'The queue was not changed', make).then((refusal) => {
    if (refusal !== undefined) {
      errors.push(refusal.reason);
    }
  });

/** Pauses the queue, or resumes it. */
const setPaused = (paused: boolean) => change((now) => ({ queue: { ...now, paused } }));

/** Lays `rows` as the whole stored queue, paused, and resumes it, every run of an earlier test closed. */
async function begin(...rows: Node[][]): Promise<void> {
  // Emptied first, so that nothing an earlier test left waiting starts as its runs close.
  lay();
  terminals.splice(0).forEach((terminal) => closeTerminal?.(terminal));
  await calm();
  terminals.length = errors.length = notices.length = 0;
  stub.window.activeTerminal = undefined;
  lay(...rows);
  setPaused(false);
}

/** The run started for `at`, the latest one. */
function runOf(at: string): StubTerminal {
  const found = terminals.filter((each) => each.name.endsWith(`(${at})`)).at(-1);
  assert.ok(found !== undefined, `a run of ${at} was started`);
  return found;
}
const option = (terminal: StubTerminal, name: string) => terminal.args[terminal.args.indexOf(name) + 1];
/** The runner's command and what it was handed, without the files made afresh for each run. */
const handed = ({ name, args, env }: StubTerminal) => ({ name, env, args: args.filter((each) => !each.startsWith(os.tmpdir())) });
const linesOf = ({ args }: StubTerminal) => args.slice(args.indexOf('--') + 1);

/** Ends the run of `at` as the runner does, its end file saying `end`. */
function endRun(at: string, end: object = { outcome: 'finished' }): void {
  fs.writeFileSync(option(runOf(at), '--end-file'), JSON.stringify(end));
}

const QUESTIONS = `<open-questions>
  <open-question id="Which cache">
    <question>Where is it kept?</question>
    <recommendation option="A2">It lasts.</recommendation>
    <alternative id="A1">In memory.<advantage>Fast.</advantage><drawback>Lost.</drawback></alternative>
    <alternative id="A2">On disk.<advantage>Lasts.</advantage><drawback>Slow.</drawback></alternative>
  </open-question>
</open-questions>
`;

/** Runs `check` with `text` standing as ALPHA's question document, none at all where it is undefined. */
async function withQuestions(text: string | undefined, check: () => Promise<void>): Promise<void> {
  const file = path.join(root, ALPHA, 'open_questions.xml');
  if (text === undefined) {
    fs.rmSync(file);
  } else {
    fs.writeFileSync(file, text);
  }
  try {
    await check();
  } finally {
    fs.writeFileSync(file, '<open-questions>\n</open-questions>\n');
  }
}

test('two rows with no wait between them start together, each as the run its button starts, and are marked running', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)));
  await until(() => terminals.length === 2, 'both rows started');
  assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', b1: 'running' });
  assert.deepStrictEqual(runs.runningMissions(), [ALPHA, BETA]);
  const queued = handed(runOf(ALPHA));
  assert.strictEqual(linesOf(runOf(ALPHA)).length, 4);
  assert.strictEqual(queued.env.GURITA_PATH, ALPHA);
  await calm();
  assert.strictEqual(terminals.length, 2, 'nothing is started twice');

  await begin();
  pane.openMissionWindow(context, ALPHA);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  await calm();
  receivers.get('gurita.mission')?.({ type: 'runRecipe', mission: ALPHA, recipe: REVIEW[0], variant: REVIEW[1] });
  await until(() => terminals.length === 1, 'the button started its run');
  assert.deepStrictEqual(handed(terminals[0]), queued);
});

test('the actions of a row follow one another, the next taking what the one before it left', async () => {
  await begin(row(ALPHA, act('a1', 'Derive tasks', 'answer, derive'), act('a2', 'Complete tasks', 'per-task assignment'), act('a3', ...FINISH)));
  await until(() => terminals.length === 1, 'the first one started');
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the second one started');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'running', a3: 'waiting' });
  assert.strictEqual(terminals[1].args[1], 'loop');
  assert.ok(terminals[1].args.some((each) => each.includes('Build It')), 'the task just derived is handed over');
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the third one started');
  endRun(ALPHA);
  await until(() => states().a3 === 'done', 'the row is done');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'done', a3: 'done' });
  assert.deepStrictEqual(errors, []);
});

test('a stopped run holds its row and the rows waiting for it, with where it stopped, while others go on', async () => {
  await begin(
    row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)),
    row(BETA, act('b1', ...FINISH, { waitsFor: 'a2' })),
    row(IDEAS[0], act('i1', ...REVIEW_IDEA), act('i2', ...REVIEW_IDEA)),
  );
  await until(() => terminals.length === 2, 'the mission and the idea started');
  endRun(ALPHA, { outcome: 'stopped', line: 2, total: 4, skill: 'review-mission-requirements' });
  await until(() => states().a1 === 'stopped', 'the stop is marked');
  assert.deepStrictEqual(nodeOf('a1')?.end, { line: 2, total: 4, skill: 'review-mission-requirements' });
  endRun(IDEAS[0]);
  await until(() => states().i2 === 'running', 'the idea goes on');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'stopped', a2: 'waiting', b1: 'waiting', i1: 'done', i2: 'running' });
  assert.strictEqual(terminals.length, 3);
});

test('an action starts once the action of another row it waits for is done', async () => {
  await begin(row(ALPHA, act('a1', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
  await until(() => terminals.length === 1, 'the first row started');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'running', b1: 'waiting' });
  endRun(ALPHA);
  await until(() => states().b1 === 'running', 'the waiting row started');
});

test('four queued idea reviews start together, with no limit and no setting for one', async () => {
  await begin(...IDEAS.map((idea, at) => row(idea, act(`i${at}`, ...REVIEW_IDEA))));
  await until(() => terminals.length === 4, 'all four started');
  assert.deepStrictEqual(runs.runningIdeas(), [...IDEAS].sort());
  assert.deepStrictEqual(new Set(Object.values(states())), new Set(['running']));
  assert.deepStrictEqual(terminals.map((each) => each.env.GURITA_IDEA_PATH), IDEAS);
  const manifest = JSON.parse(fs.readFileSync(path.join(PACKAGE, 'package.json'), 'utf8'));
  assert.ok(!Object.keys(manifest.contributes.configuration.properties).some((each) => /queue/i.test(each)));
});

test('a flow only laid out starts nothing until the user starts it, each flow by itself, and a node added to it later waits for a further start', async () => {
  const laidOut = { released: false } as const;
  await begin(row(ALPHA, act('a1', ...REVIEW, laidOut), act('a2', ...FINISH, laidOut)), row(BETA, act('b1', ...REVIEW, laidOut)));
  pane.refreshMissions(context);
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting', a2: 'waiting', b1: 'waiting' }, 0]);

  change((now) => lines.startFlow(now, 'a2'));
  await until(() => states().a1 === 'running', 'the started flow went off');
  const run = { kind: 'recipe', recipe: REVIEW[0], variant: REVIEW[1] } as const;
  change((now) => changes.addNode(now, { id: 'a3', subject: { kind: 'mission', path: ALPHA, title: ALPHA }, run, values: {} }));
  change((now) => lines.drawLine(now, 'a2', 'a3'));
  endRun(ALPHA);
  await until(() => states().a2 === 'running', 'the second node of the flow started');
  endRun(ALPHA);
  await until(() => states().a2 === 'done', 'what was started is done');
  await calm();
  assert.deepStrictEqual([states(), terminals.length, notices], [{ a1: 'done', a2: 'done', a3: 'waiting', b1: 'waiting' }, 2, []], 'neither the other flow nor the added node started, and the queue is not told done');

  change((now) => lines.startFlow(now, 'a1'));
  await until(() => states().a3 === 'running', 'the added node started once its flow was started again');
  assert.deepStrictEqual([states().b1, errors], ['waiting', []]);
});

test("the window's control starts a flow only laid out, at once or, under a pause, once the queue is resumed, and resuming alone starts none", async () => {
  const laidOut = { released: false } as const;
  const post = (message: object) => receivers.get('gurita.queue')?.(message);
  await begin(row(ALPHA, act('a1', ...REVIEW, laidOut)), row(BETA, act('b1', ...REVIEW, laidOut)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, laidOut)));
  await calm();
  assert.strictEqual(terminals.length, 0);
  post({ type: 'startFlow', id: 'a1' });
  await until(() => states().a1 === 'running', 'the started flow went off');
  post({ type: 'setPaused', paused: true });
  await until(() => queue().paused, 'the queue is paused');
  post({ type: 'startFlow', id: 'b1' });
  await until(() => nodeOf('b1')?.released === true, 'the flow is released');
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ a1: 'running', b1: 'waiting', i1: 'waiting' }, 1], 'the pause holds it');
  post({ type: 'setPaused', paused: false });
  await until(() => states().b1 === 'running', 'it started once the queue was resumed');
  await calm();
  assert.deepStrictEqual([states().i1, terminals.length, errors], ['waiting', 2, []], 'the flow not started stays laid out');
});

test('of the nodes of one mission free at once one runs at a time, the one added first going first, past an earlier one that still waits', async () => {
  await begin(row(ALPHA, act('a1', ...FINISH, { waitsFor: 'i1' })), row(ALPHA, act('a2', ...REVIEW)), row(ALPHA, act('a3', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 2, 'the first free node and the idea started');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'waiting', a2: 'running', a3: 'waiting', i1: 'running' });
  endRun(IDEAS[0]);
  await until(() => states().i1 === 'done', 'the wait is over');
  await calm();
  assert.deepStrictEqual([states().a1, terminals.length], ['waiting', 2], 'no node starts beside the run of its mission');
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'the one added first goes first');
  assert.strictEqual(states().a3, 'waiting');
});

test('a node that waits for several starts once the last of them is done, whichever missions and ideas they are of', async () => {
  const joined = row(BETA, act('b1', ...FINISH)).map((each) => ({ ...each, waitsFor: ['a1', 'i1'] }));
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)), joined);
  await until(() => terminals.length === 2, 'the two it waits for started');
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the first one is done');
  await calm();
  assert.deepStrictEqual([states().b1, terminals.length], ['waiting', 2]);
  endRun(IDEAS[0]);
  await until(() => states().b1 === 'running', 'it started');
});

test('under a pause the runs going end as they do, nothing new starts, and resuming goes on', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)));
  await until(() => terminals.length === 2, 'both rows started');
  setPaused(true);
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the end is marked under the pause');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'waiting', b1: 'running' });
  assert.strictEqual(terminals.length, 2);
  setPaused(false);
  await until(() => states().a2 === 'running', 'the row went on');
});

test('a run is filled with the values the action was queued with, exactly as typed', async () => {
  const values = { 'Short Title': 'Which cache', 'answer text': 'On disk.\n\nIt "lasts".' };
  await withQuestions(QUESTIONS, async () => {
    await begin(row(ALPHA, act('a1', 'answer-open-question', 'fable high', { values })));
    await until(() => terminals.length === 1, 'the answer started');
    assert.deepStrictEqual(terminals[0].env, { GURITA_PATH: ALPHA, GURITA_SHORT_TITLE: 'Which cache', GURITA_ANSWER_TEXT: 'On disk.\n\nIt "lasts".' });
  });
});

test("the kept variant's lines are read as the action starts, and one deleted or renamed gives way to the recipe's default", async () => {
  const base = () => readRecipes(SHIPPED, undefined, undefined, RECIPES);
  const second = { name: 'second', origin: 'project' as const };
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', 'Nightly', 'second'), act('a3', 'Nightly', 'second')));
  await until(() => terminals.length === 1, 'the row started');
  replaceLineValue(STORE, base(), 'Nightly', second, 0, 'model', 'haiku');
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the edited variant started');
  assert.match(linesOf(terminals[1])[0], /--model "haiku" --effort low/);
  deleteVariant(STORE, base(), 'Nightly', second);
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the default started');
  assert.match(linesOf(terminals[2])[0], /--model "opus" --effort high/);
  fs.rmSync(STORE);
});

test('Auto-assign and the chain ending in the task run start as their buttons start them, and are done at their own ends', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  await begin(row(ALPHA, act('a1', '', '', { run: { kind: 'autoAssign' } }), act('a2', 'Derive and complete tasks', 'answer, derive, assign, complete')));
  await until(() => terminals.length === 1, 'Auto-assign started');
  assert.strictEqual(terminals[0].args[1], 'assign');
  endRun(ALPHA);
  await until(() => states().a1 === 'stopped', 'a run that took nothing holds the row');
  await calm();
  assert.strictEqual(terminals.length, 1);

  fs.rmSync(GUIDELINE);
  await begin(row(ALPHA, act('a2', 'Derive and complete tasks', 'answer, derive, assign, complete'), act('a3', ...FINISH)));
  await until(() => terminals.length === 1, 'the chain started');
  fs.writeFileSync(option(terminals[0], '--finished-file'), '');
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the task run followed');
  assert.strictEqual(terminals[1].args[1], 'loop');
  assert.deepStrictEqual(states(), { a2: 'running', a3: 'waiting' }, 'the action still runs');
  endRun(ALPHA);
  await until(() => states().a3 === 'running', 'the next one started at the end of the task run');
  assert.strictEqual(states().a2, 'done');
});

test('an action whose run could not be started is stopped, its held row told of once with the words its button tells it in', async () => {
  await begin(row(ALPHA, act('a1', '', '', { run: { kind: 'autoAssign' } }), act('a2', ...FINISH)));
  await until(() => states().a1 === 'stopped', 'the refusal is marked');
  await calm();
  const refusal = `Auto-assign of ${ALPHA} was not started: no task_assignment_guideline.md stands in the project root.`;
  assert.deepStrictEqual([notices, errors], [[`${ALPHA} is held in the queue: Auto-assign · ${refusal}`], []]);
  assert.strictEqual(nodeOf('a1')?.note, refusal, 'its node keeps it too');
  assert.deepStrictEqual([terminals.length, states().a2], [0, 'waiting']);
});

test('an action never starts beside a run already going on its mission, nor is refused for it', async () => {
  await begin();
  runs.startChain(context, root, ALPHA, 'By hand', ['echo one'], {});
  lay(row(ALPHA, act('a1', ...FINISH)));
  setPaused(false);
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length, notices], [['running', 'waiting'], 1, []]);
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'it started once the run ended');
});

/** A recipe `Weekly` of the variants `variants`, each a name with the one line it holds. */
const weekly = (...variants: [string, string][]): string => `${NIGHTLY}\n### Weekly\n${variants.map(([name, line]) => `\n#### ${name}\n\`\`\`\n${line}\n\`\`\`\n`).join('')}`;
const headless = (model: string): string => `claude -p "/gurita:finish-mission --mission <path>" --model "${model}" --effort high;`;
const TALK = 'claude "/gurita:finish-mission --mission <path>" --model "opus" --effort high; # interactive';
const DESK = 'claude-desktop "/gurita:finish-mission --mission <path>"; # interactive';
const CODEX = "codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high;";
/** Runs `check` with `text` as the project's recipe file and `disabled` as the harnesses the Settings window disabled, both taken back after it. */
async function withRecipes(text: string, disabled: ('claude' | 'codex')[], check: () => Promise<void>): Promise<void> {
  fs.writeFileSync(RECIPES, text);
  disabled.forEach((each) => setHarnessEnabled(STORE, each, false));
  try {
    await check();
  } finally {
    // Emptied first, so that nothing starts from what is put back.
    await begin();
    fs.writeFileSync(RECIPES, NIGHTLY);
    fs.rmSync(STORE, { force: true });
  }
}

test('an action whose kept variant can no longer be queued starts in the default where that fits, else in the first that does, both being noted on its node', async () => {
  const cases: [string, string, ('claude' | 'codex')[], string, string][] = [
    ['made interactive', weekly(['plain', headless('opus')], ['kept', TALK]), [], 'plain', 'opus'],
    ['sent to Claude Desktop', weekly(['plain', headless('opus')], ['kept', DESK]), [], 'plain', 'opus'],
    ['deleted or renamed', weekly(['plain', headless('opus')], ['renamed', headless('haiku')]), [], 'plain', 'opus'],
    ['on a disabled harness', weekly(['plain', headless('opus')], ['kept', CODEX]), ['codex'], 'plain', 'opus'],
    ['with an interactive default', weekly(['talk', TALK], ['kept', DESK], ['third', headless('sonnet')], ['fourth', headless('haiku')]), [], 'third', 'sonnet'],
    ['with a default on a disabled harness', weekly(['other', CODEX], ['third', headless('sonnet')]), ['codex'], 'third', 'sonnet'],
  ];
  for (const [what, recipes, disabled, ran, model] of cases) {
    await withRecipes(recipes, disabled, async () => {
      await begin(row(ALPHA, act('a1', 'Weekly', 'kept')));
      await until(() => terminals.length === 1, `${what}: another variant started`);
      assert.match(linesOf(terminals[0])[0], new RegExp(`--model "${model}"`), what);
      const node = nodeOf('a1');
      assert.deepStrictEqual([node?.state, node?.ranIn, node?.run], ['running', ran, { kind: 'recipe', recipe: 'Weekly', variant: 'kept' }], what);
      endRun(ALPHA);
      await until(() => states().a1 === 'done', `${what}: it is done`);
      assert.strictEqual(nodeOf('a1')?.ranIn, ran, what);
      assert.deepStrictEqual(errors, [], what);
    });
  }
});

test("the default picked in the Settings window is the one an action falls back on, on an idea's action too, and one whose kept variant fits names no other", async () => {
  await withRecipes(weekly(['plain', headless('opus')], ['picked', headless('sonnet')], ['kept', TALK]), [], async () => {
    pickDefault(STORE, readRecipes(SHIPPED, undefined, undefined, RECIPES), 'Weekly', { name: 'picked', origin: 'project' });
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept')), row(BETA, act('b1', 'Weekly', 'plain')), row(IDEAS[0], act('i1', 'review-mission-idea', 'gone')));
    await until(() => terminals.length === 3, 'all three started');
    assert.match(linesOf(runOf(ALPHA))[0], /--model "sonnet"/);
    assert.match(linesOf(runOf(BETA))[0], /--model "opus"/);
    assert.deepStrictEqual(queue().nodes.map((each) => each.ranIn), ['picked', undefined, REVIEW_IDEA[1]]);
  });
});

test('where no variant of the recipe can be queued the action waits in its place with the cause shown, and starts by itself once one can', async () => {
  await withRecipes(weekly(['talk', TALK], ['desk', DESK], ['kept', CODEX]), ['codex'], async () => {
    pane.openMissionWindow(context, ALPHA);
    receivers.get('gurita.mission')?.({ type: 'ready' });
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept'), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
    const unfit = 'No variant of it can be queued now: talk holds an interactive line; desk ends in Claude Desktop; kept has a line on a disabled harness';
    await until(() => cause('a1') === unfit, 'the cause is shown');
    await calm();
    assert.deepStrictEqual([states(), terminals.length, errors, notices], [{ a1: 'waiting', a2: 'waiting', b1: 'waiting' }, 0, [], []]);
    assert.strictEqual(posts.get('gurita.mission')?.queued, `Next in the queue: Weekly · 1 behind it · ${unfit}`);
    setHarnessEnabled(STORE, 'codex', true);
    await pane.recipesChanged(context);
    await until(() => states().a1 === 'running', 'it started once its harness was enabled');
    assert.match(linesOf(terminals[0])[0], /^codex exec/);
    assert.strictEqual(nodeOf('a1')?.ranIn, undefined, 'the chosen variant itself ran');
  });
});

test('an action whose recipe is gone waits with that cause, and starts by itself once the recipe file holds it again, with nothing else telling of it', async () => {
  await withRecipes(NIGHTLY, [], async () => {
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept')));
    await until(() => cause('a1') === 'The recipes hold no variant of Weekly any more', 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length, errors], [{ a1: 'waiting' }, 0, []]);
    fs.writeFileSync(RECIPES, weekly(['back', headless('opus')]));
    await until(() => states().a1 === 'running', 'it started once the recipe came back');
    assert.strictEqual(nodeOf('a1')?.ranIn, 'back');
  });
});

test('an action that stopped in another variant than the chosen one is run again, in the chosen one where that fits by then', async () => {
  await withRecipes(weekly(['plain', headless('opus')], ['kept', TALK]), [], async () => {
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept')));
    await until(() => terminals.length === 1, 'the default started');
    endRun(ALPHA, { outcome: 'stopped', line: 1, total: 1 });
    await until(() => states().a1 === 'stopped', 'it stopped');
    assert.deepStrictEqual([nodeOf('a1')?.end, nodeOf('a1')?.ranIn], [{ line: 1, total: 1 }, 'plain']);
    choose('a1', 'runAgain');
    await until(() => terminals.length === 2, 'it is run again in the default');
    endRun(ALPHA, { outcome: 'stopped', line: 1, total: 1 });
    await until(() => states().a1 === 'stopped', 'it stopped again');
    fs.writeFileSync(RECIPES, weekly(['plain', headless('opus')], ['kept', headless('haiku')]));
    choose('a1', 'runAgain');
    await until(() => terminals.length === 3, 'it is run again in the chosen one');
    assert.match(linesOf(terminals[2])[0], /--model "haiku"/);
    assert.deepStrictEqual([nodeOf('a1')?.ranIn, errors], [undefined, []]);
  });
});

test('nothing starts while the queue cannot be kept', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
  await until(() => terminals.length === 1, 'the row started');
  endRun(ALPHA);
  await until(() => states().a1 === 'done' && states().a2 === 'running' && states().b1 === 'running', 'both went on');
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: row(IDEAS[0], act('i1', ...REVIEW_IDEA)) });
  failing = true;
  pane.refreshMissions(context);
  await until(() => errors.length > 0, 'the failure is told');
  failing = false;
  assert.deepStrictEqual([errors[0], states().i1, terminals.length], ['The queue could not be kept: the disk is full', 'waiting', 3]);
});

/** How often each terminal created since the test began was shown. */
const shown = () => terminals.map((each) => each.shows.length);

test('no run the queue starts shows its terminal, which is listed as one started by hand is, while one started by hand is shown', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  await begin(row(ALPHA, act('a1', 'Complete tasks', 'per-task assignment')), row(BETA, act('b1', ...REVIEW), act('b2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 3, 'the three rows started');
  endRun(BETA);
  await until(() => states().b2 === 'running', 'the second action started');
  const queued = [...terminals];
  assert.deepStrictEqual(shown(), [0, 0, 0, 0]);

  runs.startChain(context, root, { idea: IDEAS[1] }, 'By hand', ['echo one'], {});
  assert.deepStrictEqual(terminals.at(-1)?.shows, [undefined], 'a run started by hand meanwhile is shown, with the focus');
  endRun(BETA);
  await until(() => states().b2 === 'done', 'the row is done');
  runs.startChain(context, root, BETA, 'Finish mission', ['echo one'], {});
  const byHand = runOf(BETA);
  assert.deepStrictEqual(byHand.shows, [undefined], 'and so is one following a queued run on the same mission');
  assert.strictEqual(byHand.name, queued[3].name);
  assert.deepStrictEqual(queued[3].options, byHand.options, 'both are created alike');
  assert.ok(byHand.options.iconPath !== undefined && byHand.options.color !== undefined);
  assert.ok(queued.every((each) => each.options.hideFromUser === undefined && each.shows.length === 0));
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('the Auto-assign step and the task run of a queued action show no terminal either, and those of a click do', async () => {
  const chain = ['Derive and complete tasks', 'answer, derive, assign, complete'] as const;
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  /** Lets the chain of `ALPHA` finish, and then its Auto-assign step with a task taken. */
  const goOn = async (): Promise<void> => {
    fs.writeFileSync(option(terminals[0], '--finished-file'), '');
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the Auto-assign step followed');
    const [, assign] = terminals;
    const [harness, model] = assign.args.slice(assign.args.indexOf('--model') + 1);
    const effort = assign.args[assign.args.findIndex((each, at) => each === '--effort' && assign.args[at + 1] === harness) + 2];
    fs.writeFileSync(option(assign, '--result-file'), JSON.stringify({ taken: [{ title: 'Build It', harness, model, effort }], left: [], refused: [], line_failure: null }));
    endRun(ALPHA);
    await until(() => terminals.length === 3, 'the task run followed');
    assert.deepStrictEqual(terminals.map((each) => each.args[1]), ['chain', 'assign', 'loop']);
  };
  await begin(row(ALPHA, act('a1', ...chain)));
  await until(() => terminals.length === 1, 'the chain started');
  await goOn();
  assert.deepStrictEqual(shown(), [0, 0, 0]);

  await begin();
  pane.openMissionWindow(context, ALPHA);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  await calm();
  const entry: Parameters<typeof pane.runListed>[3] = { kind: 'runnable', name: chain[0], group: 'shipped', lines: ['echo one'], endsInTaskRun: true };
  assert.strictEqual(pane.runListed(context, root, ALPHA, entry, chain[1]), undefined);
  await goOn();
  assert.deepStrictEqual(shown(), [1, 1, 1]);
  fs.rmSync(GUIDELINE);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test("a queued run's terminal comes forward on Show terminal, and a mission's without the focus as its window becomes the active editor", async () => {
  await begin();
  pane.openMissionWindow(context, ALPHA);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  openIdeaWindow(context, IDEAS[0]);
  receivers.get('gurita.idea')?.({ type: 'ready' });
  await calm();
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 2, 'both rows started');
  await calm();
  assert.deepStrictEqual(shown(), [0, 0], 'the open windows bring nothing forward by themselves');
  activations.get('gurita.mission')?.();
  assert.deepStrictEqual(runOf(ALPHA).shows, [true]);
  receivers.get('gurita.mission')?.({ type: 'showTerminal', mission: ALPHA });
  assert.deepStrictEqual(runOf(ALPHA).shows, [true, undefined]);
  receivers.get('gurita.idea')?.({ type: 'showTerminal', idea: IDEAS[0] });
  assert.deepStrictEqual(runOf(IDEAS[0]).shows, [undefined]);
});

test("a queued run leaves the ended run's terminal open where the panel shows it, and takes any other away as a click does", async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH), act('a3', ...FINISH)));
  await until(() => terminals.length === 1, 'the row started');
  const [read] = terminals;
  stub.window.activeTerminal = read;
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the second one started');
  assert.deepStrictEqual([read.disposed, runs.waitingMissions()], [0, []], 'left open, and no longer waiting');
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the third one started');
  assert.deepStrictEqual(terminals.map((each) => each.disposed), [0, 1, 0]);
  closeTerminal?.(read);
  await calm();
  assert.deepStrictEqual([states(), runs.runningMissions()], [{ a1: 'done', a2: 'done', a3: 'running' }, [ALPHA]], 'its later close ends nothing');
  endRun(ALPHA);
  await until(() => states().a3 === 'done', 'the row is done');
  stub.window.activeTerminal = terminals[2];
  runs.startChain(context, root, ALPHA, 'By hand', ['echo one'], {});
  assert.strictEqual(terminals[2].disposed, 1, 'a run started by hand takes the shown one away as before');
});

/** Starts a run by hand on the mission or idea at `at`, as a click does. */
const byHand = (at: string, lines = ['echo one']) => runs.startChain(context, root, at.startsWith('ideas/') ? { idea: at } : at, 'By hand', lines, {}, undefined, 'mine');

test('a run started by hand stands in its row from its start, ahead of what waits there, and the row goes on once it finished', async () => {
  for (const at of [ALPHA, IDEAS[0]]) {
    const next: readonly [string, string] = at === ALPHA ? FINISH : REVIEW_IDEA;
    await begin(row(BETA, act('b1', ...REVIEW)), row(at, act('a0', ...next, { state: 'done' }), act('a1', ...next, { waitsFor: 'b1' }), act('a2', ...next)));
    await until(() => states().b1 === 'running', 'the other row started');
    byHand(at);
    assert.deepStrictEqual(rowStates(at), ['done', 'running', 'waiting', 'waiting']);
    endRun(BETA);
    await until(() => states().b1 === 'done', 'the wait is over');
    await calm();
    assert.deepStrictEqual([rowStates(at), terminals.length], [['done', 'running', 'waiting', 'waiting'], 2], 'the run by hand keeps the row back');
    endRun(at);
    await until(() => states().a1 === 'running', 'the row went on');
    assert.deepStrictEqual(rowStates(at), ['done', 'done', 'running', 'waiting']);
  }
});

test('a run by hand going as the first action is queued behind it is part of the row too, finished or stopped', async () => {
  for (const outcome of ['finished', 'stopped']) {
    await begin();
    byHand(ALPHA);
    assert.deepStrictEqual(queue().nodes, [], 'nothing is queued by the run itself');
    change((now) => ({ queue: { ...now, nodes: row(ALPHA, act('a1', ...FINISH)) } }));
    await until(() => rowStates(ALPHA).length === 2, 'the run was taken in');
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['running', 'waiting'], 1]);
    endRun(ALPHA, { outcome });
    const after = outcome === 'finished' ? ['done', 'running'] : ['stopped', 'waiting'];
    await until(() => rowStates(ALPHA)[0] === after[0], 'the end is marked');
    await calm();
    assert.deepStrictEqual(rowStates(ALPHA), after);
  }
});

test('an end that would hold the row for a queued run holds it for one by hand, and the rows waiting for it', async () => {
  const conversation = ['claude "/gurita:discuss-new-task --mission <path>" # interactive'];
  const ends: [string, string[] | undefined, () => void, string][] = [
    ['stopped', undefined, () => endRun(ALPHA, { outcome: 'stopped', line: 1, total: 2, skill: 'derive-tasks' }), 'stopped'],
    ['closed', undefined, () => closeByUser(ALPHA), 'stopped'],
    ['a conversation left', conversation, () => closeByUser(ALPHA), 'done'],
  ];
  for (const [what, lines, end, state] of ends) {
    await begin(row(IDEAS[1], act('i1', ...REVIEW_IDEA)), row(ALPHA, act('a1', ...FINISH, { waitsFor: 'i1' })), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
    await until(() => states().i1 === 'running', 'the idea started');
    byHand(ALPHA, lines);
    endRun(IDEAS[1]);
    await until(() => states().i1 === 'done', 'the wait is over');
    end();
    await until(() => rowStates(ALPHA)[0] === state, `${what}: the end is marked`);
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), states().b1], [[state, state === 'done' ? 'running' : 'waiting'], 'waiting'], what);
    if (what === 'stopped') {
      assert.deepStrictEqual(inLine(ALPHA)[0].end, { line: 1, total: 2, skill: 'derive-tasks' });
    }
  }
});

/** Closes the terminal of the run of `at` as the user does. */
function closeByUser(at: string): void {
  const terminal = runOf(at);
  terminal.exitStatus = { code: undefined, reason: stub.TerminalExitReason.User };
  closeTerminal?.(terminal);
}

test('a click on a page is kept in the row as the action it started, Auto-assign and one with values included', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  /** What the run by hand that `start` makes on `at` stands in its row as. */
  const taken = async (at: string, start: () => void): Promise<unknown> => {
    await begin(row(BETA, act('b1', ...REVIEW)), row(at, act('a1', ...FINISH, { waitsFor: 'b1' })));
    await until(() => states().b1 === 'running', 'the other row started');
    pane.openMissionWindow(context, ALPHA);
    receivers.get('gurita.mission')?.({ type: 'ready' });
    await calm();
    start();
    await until(() => rowStates(at)[0] === 'running', 'the click is in the row');
    const { run, values } = inLine(at)[0];
    return { run, values };
  };
  const post = (message: object) => () => receivers.get('gurita.mission')?.({ mission: ALPHA, ...message });
  assert.deepStrictEqual(await taken(ALPHA, post({ type: 'runRecipe', recipe: 'Complete tasks', variant: 'per-task assignment' })), {
    run: { kind: 'recipe', recipe: 'Complete tasks', variant: 'per-task assignment' },
    values: {},
  });
  assert.deepStrictEqual(await taken(ALPHA, () => pane.missionAutoAssign(context, root, ALPHA)), { run: { kind: 'autoAssign' }, values: {} });
  endRun(ALPHA);
  await until(() => rowStates(ALPHA)[0] === 'stopped', 'an Auto-assign run that took nothing holds the row');
  const line = 'claude -p "/gurita:input --idea <idea path> <Short Title>. <idea input>"';
  const typed = { 'Short Title': 'Which cache', 'idea input': 'On disk.\n\nIt lasts.' };
  const input = { name: 'input-mission-idea-question', variant: 'fable xhigh', lines: [line] };
  const { startOnIdea } = require('../ideaWindow') as typeof import('../ideaWindow');
  assert.deepStrictEqual(await taken(IDEAS[2], () => void startOnIdea(context, root, IDEAS[2], input, typed)), {
    run: { kind: 'recipe', recipe: input.name, variant: input.variant },
    values: typed,
  });
  fs.rmSync(GUIDELINE);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('a run by hand leaves a row held by a stopped action as it is, however it ends', async () => {
  for (const outcome of ['finished', 'stopped']) {
    const rows = [row(ALPHA, act('a1', ...REVIEW, { state: 'stopped', end: { line: 1, total: 4 }, told: true }), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a2' }))];
    await begin(...rows);
    byHand(ALPHA);
    await calm();
    assert.deepStrictEqual(queue().nodes, rows.flat());
    endRun(ALPHA, { outcome });
    await until(() => runs.runningMissions().length === 0, 'the run ended');
    await calm();
    assert.deepStrictEqual([queue().nodes, terminals.length], [rows.flat(), 1], outcome);
  }
});

const CHOICES = { runAgain: changes.runAgain, countAsDone: changes.countAsDone, remove: changes.removeNode, dismiss: changes.dismissNode };
/** Makes the choice `choice` on the node of the id `id`, as the user does on the canvas. */
const choose = (id: string, choice: keyof typeof CHOICES) => change((now) => CHOICES[choice](now, id));

/** Lays a row whose first action stops on its second line, one more waiting in it, and a row waiting for the stopped one, and lets it stop. */
async function stopFirst(): Promise<void> {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
  await until(() => terminals.length === 1, 'the row started');
  endRun(ALPHA, { outcome: 'stopped', line: 2, total: 4, skill: 'review-mission-requirements' });
  await until(() => states().a1 === 'stopped', 'the stop is marked');
  pane.refreshMissions(context);
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ a1: 'stopped', a2: 'waiting', b1: 'waiting' }, 1], 'nothing runs it again by itself');
}

test('Run again starts a stopped action anew from its first line, and what it held goes on once it finished', async () => {
  await stopFirst();
  const first = handed(terminals[0]);
  choose('a1', 'runAgain');
  await until(() => terminals.length === 2, 'it started again');
  assert.deepStrictEqual(handed(terminals[1]), first, 'as the whole run it was');
  assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', b1: 'waiting' });
  assert.strictEqual(nodeOf('a1')?.end, undefined, 'where it stopped before is forgotten');
  endRun(ALPHA);
  await until(() => states().a2 === 'running' && states().b1 === 'running', 'its row and the one waiting for it went on');
  assert.deepStrictEqual([states().a1, errors], ['done', []]);
});

test('Count as done lets the row of a stopped action go on and ends the wait another row has on it, with no run', async () => {
  await stopFirst();
  choose('a1', 'countAsDone');
  await until(() => states().a2 === 'running' && states().b1 === 'running', 'both rows went on');
  assert.deepStrictEqual([states().a1, terminals.length, errors], ['done', 3, []]);
});

test('Remove takes a stopped node out, and what waited for it stays held until its line is cut', async () => {
  await stopFirst();
  choose('a1', 'remove');
  await until(() => states().a1 === undefined, 'it is removed');
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ a2: 'waiting', b1: 'waiting' }, 1]);
  change((now) => lines.cutLine(now, 'a1', 'b1'));
  await until(() => states().b1 === 'running', 'the one started once its line was cut');
  assert.strictEqual(states().a2, 'waiting');
  change((now) => lines.cutLine(now, 'a1', 'a2'));
  await until(() => states().a2 === 'running', 'and then the other');
  assert.deepStrictEqual(errors, []);
});

test('under a pause an action to run again waits for the queue to be resumed, and behind a run by hand for its end', async () => {
  await stopFirst();
  setPaused(true);
  choose('a1', 'runAgain');
  await until(() => states().a1 === 'waiting', 'it waits');
  await calm();
  assert.strictEqual(terminals.length, 1);
  setPaused(false);
  await until(() => terminals.length === 2, 'it started');

  await stopFirst();
  byHand(ALPHA);
  choose('a1', 'runAgain');
  await until(() => rowStates(ALPHA).length === 3, 'the run by hand is taken in');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['running', 'waiting', 'waiting'], 2]);
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'it started behind it');
});

test("the window's control pauses the queue and resumes it, which starts what is due", async () => {
  await begin();
  lay(row(ALPHA, act('a1', ...REVIEW)));
  const press = (paused: boolean) => receivers.get('gurita.queue')?.({ type: 'setPaused', paused });
  press(true);
  await calm();
  assert.deepStrictEqual([queue().paused, terminals.length], [true, 0]);
  press(false);
  await until(() => states().a1 === 'running', 'the action started');
  assert.deepStrictEqual([terminals.length, errors], [1, []]);
});

test('the queue kept before the canvas is not read: nothing of it starts, shows in the window, or takes in a run', async () => {
  await begin();
  const old = { paused: false, rows: [{ id: 'r', kind: 'mission', path: ALPHA, title: ALPHA, actions: [{ id: 'o1', state: 'waiting', run: { kind: 'recipe', recipe: REVIEW[0], variant: REVIEW[1] }, values: {} }] }] };
  stored.set('gurita.queue', structuredClone(old));
  receivers.get('gurita.queue')?.({ type: 'ready' });
  assert.deepStrictEqual((posts.get('gurita.queue') as import('../queueWindow').QueueMessage).queue.nodes, []);
  setPaused(true);
  setPaused(false);
  pane.refreshMissions(context);
  await calm();
  assert.strictEqual(terminals.length, 0);
  byHand(ALPHA);
  endRun(ALPHA);
  await until(() => runs.runningMissions().length === 0, 'a run by hand ended');
  await calm();
  assert.deepStrictEqual([terminals.length, queue().nodes, notices, errors], [1, [], [], []]);
  assert.deepStrictEqual(stored.get('gurita.queue'), old);
  stored.delete('gurita.queue');
});

test('a run by hand still going once the stopped action holds the row no more is part of the row from then on', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW, { state: 'stopped' }), act('a2', ...FINISH)));
  byHand(ALPHA);
  await calm();
  choose('a1', 'countAsDone');
  await until(() => rowStates(ALPHA).length === 3, 'the run was taken in');
  endRun(ALPHA, { outcome: 'stopped' });
  await until(() => rowStates(ALPHA)[1] === 'stopped', 'the stop is marked');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'stopped', 'waiting'], 1]);
});

test('under a paused queue a run by hand starts at once, and the row waits on until the queue is resumed', async () => {
  await begin();
  setPaused(true);
  lay(row(ALPHA, act('a1', ...FINISH)));
  assert.strictEqual(byHand(ALPHA), true);
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['running', 'waiting'], 1]);
  endRun(ALPHA);
  await until(() => rowStates(ALPHA)[0] === 'done', 'the end is marked under the pause');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'waiting'], 1]);
  setPaused(false);
  await until(() => states().a1 === 'running', 'the row went on');
});

test('a run by hand on a mission with nothing waiting changes nothing in the queue', async () => {
  const rows = [row(ALPHA, act('a1', ...REVIEW, { state: 'done' }))];
  await begin(...rows);
  byHand(ALPHA);
  byHand(BETA);
  endRun(ALPHA, { outcome: 'stopped' });
  await until(() => !runs.runningMissions().includes(ALPHA), 'the run ended');
  await calm();
  assert.deepStrictEqual(queue().nodes, rows.flat());
});

test('a run by hand and an action clicked during it go ahead of a flow only laid out, the clicked one released and the flow not', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW, { released: false }), act('a2', ...FINISH, { released: false })));
  await withPage(async (post) => {
    byHand(ALPHA);
    assert.deepStrictEqual(rowStates(ALPHA), ['running', 'waiting', 'waiting']);
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => rowStates(ALPHA).length === 4, 'the click is placed');
    assert.deepStrictEqual(inLine(ALPHA).map(({ released }) => released), [true, true, false, false]);
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the clicked action started');
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[1] === 'done', 'and finished');
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), terminals.length, errors], [['done', 'done', 'waiting', 'waiting'], 2, []]);
  });
});

test('a run by hand that gets ahead of an action just being started goes ahead of it in the row', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)));
  // The resuming is written already; the next write marks the first action running.
  afterWrite = () => void byHand(ALPHA);
  await until(() => rowStates(ALPHA).length === 3, 'the run was taken in');
  await calm();
  assert.deepStrictEqual([rowStates(ALPHA), states().a1, terminals.length, notices], [['running', 'waiting', 'waiting'], 'waiting', 1, []]);
  endRun(ALPHA);
  await until(() => states().a1 === 'running', 'the row went on');
  assert.deepStrictEqual(rowStates(ALPHA), ['done', 'running', 'waiting']);
});

test("a queued run's task that waits for the user is told, marked on the page, and holds its own row and what waits for it alone", async () => {
  const COMPLETE = ['Complete tasks', 'per-task assignment'] as const;
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  try {
    await begin(row(ALPHA, act('a1', ...COMPLETE), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW), act('b2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, { waitsFor: 'a1' })));
    await until(() => terminals.length === 2, 'both rows started');
    pane.openMissionWindow(context, ALPHA);
    receivers.get('gurita.mission')?.({ type: 'ready' });
    await calm();
    const waits = () => posts.get('gurita.mission').runs.find((each: { mission: string }) => each.mission === ALPHA)?.waits;
    const file = option(runOf(ALPHA), '--session-file');
    const reopened = { title: 'Build It', harness: 'claude', ended_on: null };
    fs.writeFileSync(file, JSON.stringify({ sessions: [], reopened }));
    await until(() => waits() === 'Build It', 'the page is told');
    assert.strictEqual(states().a1, 'running');
    assert.strictEqual(notices.length, 1);
    assert.match(notices[0], /the task "Build It" waits for you/);
    assert.deepStrictEqual(runOf(ALPHA).shows, [], "the queue's run still shows no terminal by itself");

    endRun(BETA);
    await until(() => states().b2 === 'running', 'another row goes on beside it');
    await calm();
    assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', b1: 'done', b2: 'running', i1: 'waiting' });

    fs.writeFileSync(file, JSON.stringify({ sessions: [] }));
    await until(() => waits() === undefined, 'the mark goes as the task ends');
    fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
    endRun(ALPHA);
    await until(() => states().a2 === 'running' && states().i1 === 'running', 'its row and the one waiting for it go on');
  } finally {
    fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  }
});

const ANSWER = ['answer-open-question', 'fable high'] as const;
const CHOOSE = ['answer-open-question-with-alternative', 'fable high'] as const;
const NIGHTLY_FIRST = ['Nightly', 'first'] as const;

/** Runs `check` with one question open and one task remaining on ALPHA, a guideline standing, and its window's page posted. */
async function withPage(check: (post: (message: object) => void) => Promise<void>): Promise<void> {
  const write = (file: string, text: string) => fs.writeFileSync(path.join(root, ALPHA, file), text);
  write('open_questions.xml', QUESTIONS);
  write('TASKS_TODO.md', taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  try {
    pane.openMissionWindow(context, ALPHA);
    pane.refreshMissions(context);
    await calm();
    receivers.get('gurita.mission')?.({ type: 'ready' });
    await calm();
    await check((message) => receivers.get('gurita.mission')?.({ mission: ALPHA, ...message }));
  } finally {
    write('open_questions.xml', '<open-questions>\n</open-questions>\n');
    write('TASKS_TODO.md', taskList());
    fs.rmSync(GUIDELINE);
  }
}

/** What stands in the row of `at`: each action's state with its recipe, or Auto-assign, and its values. */
const standing = (at: string) =>
  inLine(at).map(({ state, run, values }) => [state, run.kind === 'recipe' ? run.recipe : run.kind, values]);

test('clicks on a page while a run goes are placed directly behind it in their order, ahead of what waits, and run in turn', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)));
  await until(() => terminals.length === 1, 'the row started');
  await withPage(async (post) => {
    // The answer is clicked first and typed last.
    receivers.delete('gurita.input');
    post({ type: 'questionButton', button: 'answerQuestion', question: 'Which cache', variant: ANSWER[1] });
    await until(() => receivers.has('gurita.input'), 'the answer is asked for');
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    post({ type: 'alternativeButton', question: 'Which cache', alternative: 'A1', variant: CHOOSE[1] });
    post({ type: 'autoAssign' });
    await until(() => rowStates(ALPHA).length === 5, 'three are placed');
    receivers.get('gurita.input')?.({ type: 'run', value: 'On disk.\n\nIt "lasts".' });
    await until(() => rowStates(ALPHA).length === 6, 'the answer is placed too');
    await calm();
    assert.deepStrictEqual(inLine(ALPHA).map((each) => each.alternative), [undefined, undefined, undefined, 'In memory.', undefined, undefined], 'what the chosen one says is kept');
    assert.deepStrictEqual(standing(ALPHA), [
      ['running', REVIEW[0], {}],
      ['waiting', ANSWER[0], { 'Short Title': 'Which cache', 'answer text': 'On disk.\n\nIt "lasts".' }],
      ['waiting', NIGHTLY_FIRST[0], {}],
      ['waiting', CHOOSE[0], { 'Short Title': 'Which cache', 'Alternative Id': 'A1' }],
      ['waiting', 'autoAssign', {}],
      ['waiting', FINISH[0], {}],
    ]);
    assert.deepStrictEqual([terminals.length, notices, errors], [1, [], []], 'nothing is started, refused, or told');

    // During the next run a click goes ahead of those of the run before.
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the answer started');
    assert.deepStrictEqual(terminals[1].env, { GURITA_PATH: ALPHA, GURITA_SHORT_TITLE: 'Which cache', GURITA_ANSWER_TEXT: 'On disk.\n\nIt "lasts".' });
    receivers.get('gurita.mission')?.({ type: 'ready' });
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => rowStates(ALPHA).length === 7, 'it is placed');
    assert.deepStrictEqual(standing(ALPHA).map(([, name]) => name), [REVIEW[0], ANSWER[0], NIGHTLY_FIRST[0], NIGHTLY_FIRST[0], CHOOSE[0], 'autoAssign', FINISH[0]]);
    assert.deepStrictEqual(rowStates(ALPHA).slice(0, 3), ['done', 'running', 'waiting']);
  });
});

test('a click during a run by hand makes the row, the run standing ahead of it, and one with nothing going starts at once ahead of what is queued', async () => {
  await begin();
  await withPage(async (post) => {
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => terminals.length === 1, 'the first click started its run');
    assert.deepStrictEqual(queue().nodes, []);
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: 'first' });
    await until(() => rowStates(ALPHA).length === 2, 'the second is queued behind it');
    assert.deepStrictEqual([rowStates(ALPHA), queue().nodes[0].subject.title, terminals.length], [['running', 'waiting'], ALPHA, 1]);
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'and starts once it finished');

    setPaused(true);
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[1] === 'done', 'it is done');
    lay(row(ALPHA, act('a1', ...FINISH)));
    await calm();
    receivers.get('gurita.mission')?.({ type: 'ready' });
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => terminals.length === 3, 'a click under a pause starts at once');
    assert.deepStrictEqual(standing(ALPHA).map(([state, name]) => [state, name]), [['running', NIGHTLY_FIRST[0]], ['waiting', FINISH[0]]]);
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => rowStates(ALPHA).length === 3, 'and one more is placed behind it');
    assert.deepStrictEqual(standing(ALPHA).map(([, name]) => name), [NIGHTLY_FIRST[0], NIGHTLY_FIRST[0], FINISH[0]]);
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[0] === 'done', 'its end is marked');
    await calm();
    assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'waiting', 'waiting'], 3], 'the pause holds back what stands in the queue');
  });
});

test('a value typed while a run started meanwhile is queued behind that run, and a conversation is refused before anything is asked', async () => {
  await begin();
  await withPage(async (post) => {
    receivers.delete('gurita.input');
    post({ type: 'questionButton', button: 'answerQuestion', question: 'Which cache', variant: ANSWER[1] });
    await until(() => receivers.has('gurita.input'), 'the answer is asked for');
    byHand(ALPHA);
    receivers.get('gurita.input')?.({ type: 'run', value: 'On disk.' });
    await until(() => rowStates(ALPHA).length === 2, 'the answer is queued');
    assert.deepStrictEqual(standing(ALPHA)[1], ['waiting', ANSWER[0], { 'Short Title': 'Which cache', 'answer text': 'On disk.' }]);
    assert.deepStrictEqual([terminals.length, notices], [1, []]);

    receivers.delete('gurita.input');
    const before = queue();
    post({ type: 'taskButton', variant: 'fable high' });
    await until(() => notices.length === 1, 'the conversation is refused');
    await calm();
    assert.deepStrictEqual([notices, receivers.has('gurita.input'), queue(), terminals.length], [[runs.ALREADY_RUNNING], false, before, 1]);
  });
});

test('a click that cannot be kept is told, and the queue stays as it was', async () => {
  await begin();
  await withPage(async (post) => {
    byHand(ALPHA);
    failing = true;
    post({ type: 'runRecipe', recipe: NIGHTLY_FIRST[0], variant: NIGHTLY_FIRST[1] });
    await until(() => errors.length > 0, 'the failure is told');
    failing = false;
    assert.deepStrictEqual([errors, queue().nodes], [['The action was not queued: the disk is full'], []]);
  });
});

test('a click during a run on an action ending in Claude Desktop, no conversation, is refused in the words of the queue', async () => {
  const lines = ['claude-desktop "/gurita:finish-mission --mission <path>"'];
  const run = { kind: 'recipe', recipe: 'Nightly', variant: 'desk' } as const;
  await begin();
  const idle = pane.clickAction(ALPHA, run, lines);
  assert.ok(idle !== undefined && !pane.placedBehindRun(idle), 'with nothing going it is started as ever');
  byHand(ALPHA);
  assert.strictEqual(pane.clickAction(ALPHA, run, lines), undefined);
  assert.strictEqual(pane.placedBehindRun(idle), true, 'nor is it placed behind a run that started since the click');
  assert.deepStrictEqual([errors.length, notices, queue().nodes], [2, [], []]);
  assert.match(errors[0], /^Nightly cannot be queued in its variant desk: its last line goes to Claude Desktop/);
});

test("the open pages of a mission and an idea are posted what waits for them at every change of the queue, the engine's own marks included, and nothing once none waits", async () => {
  const mission = () => posts.get('gurita.mission')?.queued;
  const idea = () => posts.get('gurita.idea')?.idea?.queued;
  await begin();
  pane.openMissionWindow(context, ALPHA);
  openIdeaWindow(context, IDEAS[0]);
  receivers.get('gurita.mission')?.({ type: 'ready' });
  receivers.get('gurita.idea')?.({ type: 'ready' });
  await calm();
  assert.strictEqual(posts.get('gurita.mission')?.type, 'page');
  assert.strictEqual(posts.get('gurita.idea')?.type, 'idea');
  assert.deepStrictEqual(['queued' in posts.get('gurita.mission'), 'queued' in posts.get('gurita.idea').idea], [false, false]);

  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, { waitsFor: 'a2' })));
  await until(() => terminals.length === 1, 'the first action started');
  await calm();
  assert.strictEqual(mission(), 'Next in the queue: Finish mission · none behind it · waits for the running Review requirements');
  assert.strictEqual(idea(), `Next in the queue: Review idea · none behind it · waits for Finish mission of ${ALPHA}`);

  setPaused(true);
  await calm();
  assert.ok(mission().endsWith(' · waits for the running Review requirements and the queue to be resumed'), mission());
  setPaused(false);
  endRun(ALPHA);
  await until(() => states().a2 === 'running', 'the second action started');
  await calm();
  assert.strictEqual(mission(), undefined, 'nothing waits for the mission any more');
  assert.strictEqual(idea(), `Next in the queue: Review idea · none behind it · waits for the running Finish mission of ${ALPHA}`);
  await begin();
});

test('a finished node stays until it is cleared, and one that waited for it goes on past the clearing', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(BETA, act('b1', ...REVIEW), act('b2', ...FINISH, { waitsFor: 'a1' })));
  await until(() => terminals.length === 2, 'both flows started');
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the first one is done');
  await calm();
  assert.strictEqual(states().a1, 'done', 'nothing done leaves by itself');
  change((now) => changes.clearDone(now, { kind: 'mission', path: ALPHA }));
  await until(() => states().a1 === undefined, 'it is cleared');
  assert.deepStrictEqual(states(), { b1: 'running', b2: 'waiting' });
  endRun(BETA);
  await until(() => terminals.length === 3, 'the node that waited for the cleared one started');
  change((now) => changes.clearDone(now));
  await until(() => states().b1 === undefined, 'the finished node is cleared, the running one kept');
  assert.deepStrictEqual(states(), { b2: 'running' });
  endRun(BETA);
  await until(() => states().b2 === 'done', 'its end is marked all the same');
});

const HANDED_OVER = '# An idea\n\n## Goal\n\nA goal.\n\n## Open questions\n\nHanded over as `mission_made/`.\n';
const { MISSION_FINISHED, MISSION_REMOVED, IDEA_HANDED_OVER, IDEA_REMOVED } = require('../queueSubject') as typeof import('../queueSubject');

/** Defines a mission at `at`, as ALPHA stands, or an idea, and has the live read hold it. */
async function define(at: string, idea?: string): Promise<void> {
  if (idea === undefined) {
    fs.cpSync(path.join(root, ALPHA), path.join(root, at), { recursive: true });
  } else {
    fs.mkdirSync(path.join(root, at), { recursive: true });
    fs.writeFileSync(path.join(root, at, 'idea.md'), idea);
  }
  git('add', at);
  git('commit', '-q', '-m', `Define ${at}`);
  pane.refreshMissions(context);
  await calm();
}

/** Removes the mission or idea at `at` in a commit of the message `message`, which the live read is not told of. */
function removeAt(at: string, message: string): void {
  git('rm', '-r', '-q', at);
  git('commit', '-q', '-m', message);
}

/** The state and the note of each node of `at`, in their order. */
const notes = (at: string) => inLine(at).map(({ state, note }) => [state, note]);

test('the actions on a mission finished meanwhile are passed over with a note, whatever their variant, and what waits for them goes on', async () => {
  const at = 'mission_epsilon/';
  // The runs of the test before are closed first, since the end of one has the missions read again.
  await begin();
  await define(at);
  removeAt(at, `Mission-finish: ${at}\n\nEpsilon\n\n- It was built.`);
  await begin(row(at, act('e1', ...REVIEW), act('e2', 'Weekly', 'gone'), act('e3', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'e2' })));
  assert.ok((pane.sessionRead() as { missions: { mission: { path: string } }[] }).missions.some(({ mission }) => mission.path === at), 'the live read still holds the mission');
  await until(() => states().b1 === 'running', 'the row waiting for a skipped action started');
  await until(() => states().e3 === 'skipped', 'the whole row is passed over');
  assert.deepStrictEqual(notes(at), Array(3).fill(['skipped', MISSION_FINISHED]));
  assert.deepStrictEqual([terminals.map((each) => each.name), errors], [[`Gurita: Finish mission (${BETA})`], []]);
});

test('the actions on an idea handed over are passed over with a note, while its document stands and once the finish of its mission removed it', async () => {
  const [standing, removed] = ['ideas/handed/', 'ideas/finished/'];
  await define(standing, HANDED_OVER);
  await define(removed, HANDED_OVER);
  removeAt(removed, 'Mission-finish: mission_made/');
  await begin(row(standing, act('h1', ...REVIEW_IDEA)), row(removed, act('f1', ...REVIEW_IDEA), act('f2', ...REVIEW_IDEA)), row(BETA, act('b1', ...REVIEW, { waitsFor: 'f2' })));
  await until(() => states().b1 === 'running', 'the row waiting for one of them started');
  assert.deepStrictEqual([notes(standing), notes(removed)], [[['skipped', IDEA_HANDED_OVER]], Array(2).fill(['skipped', IDEA_HANDED_OVER])]);
  assert.strictEqual(terminals.length, 1);
  removeAt(standing, 'Tidy up');
});

test('a mission or an idea removed without its finish or a handover holds its row and what waits for it, with the cause, until it stands again or the action is removed', async () => {
  const [mission, idea] = ['mission_zeta/', 'ideas/dropped/'];
  await define(mission);
  await define(idea, '# Dropped\n\n## Goal\n\nA goal.\n');
  removeAt(mission, 'Drop the mission');
  removeAt(idea, 'Drop the idea');
  await begin(row(mission, act('z1', ...REVIEW), act('z2', ...FINISH)), row(idea, act('d1', ...REVIEW_IDEA)), row(BETA, act('b1', ...FINISH, { waitsFor: 'z2' })), row(ALPHA, act('a1', ...REVIEW)));
  await until(() => cause('z1') === MISSION_REMOVED && cause('d1') === IDEA_REMOVED, 'both causes are shown');
  await until(() => states().a1 === 'running', 'a row that depends on neither starts');
  await calm();
  assert.deepStrictEqual(states(), { z1: 'waiting', z2: 'waiting', d1: 'waiting', b1: 'waiting', a1: 'running' });
  assert.strictEqual(cause('z2'), undefined, 'the first node alone tells the cause');
  assert.deepStrictEqual([terminals.length, errors], [1, []]);

  git('revert', '--no-edit', 'HEAD~1');
  pane.refreshMissions(context);
  await until(() => states().z1 === 'running', 'the mission stands again, and its row goes on');
  await until(() => cause('z1') === undefined, 'and is held for nothing');
  choose('d1', 'remove');
  await until(() => states().d1 === undefined, 'the action on the idea is removed');
  await begin();
  removeAt(mission, 'Drop the mission again');
});

test("an action whose mission is gone, and whose finish cannot be read, stays waiting with the tool's word on it", async () => {
  const at = 'mission_eta/';
  await begin();
  const tool = PACKAGED['bundled/missions.py'];
  await define(at);
  removeAt(at, `Mission-finish: ${at}\n\nEta\n\n- It was built.`);
  PACKAGED['bundled/missions.py'] = path.join(root, 'no-tool.py');
  try {
    // Nothing is re-read here, so the live read stands as the working tool gave it.
    await begin(row(at, act('t1', ...REVIEW)));
    await until(() => cause('t1')?.startsWith('Its mission is gone, and whether it was finished could not be read: ') === true, 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length], [{ t1: 'waiting' }, 0]);
  } finally {
    PACKAGED['bundled/missions.py'] = tool;
  }
  pane.refreshMissions(context);
  await until(() => states().t1 === 'skipped', 'it is passed over once the finish could be read');
});

test('on a mission that stands an action starts whatever step the mission has reached', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), QUESTIONS);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  pane.refreshMissions(context);
  await begin(row(ALPHA, act('a1', ...FINISH), act('a2', 'Derive tasks', 'answer, derive'), act('a3', ...REVIEW)));
  for (const id of ['a1', 'a2', 'a3']) {
    await until(() => states()[id] === 'running', `${id} started`);
    endRun(ALPHA);
  }
  await until(() => states().a3 === 'done', 'the row is done');
  fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), '<open-questions>\n</open-questions>\n');
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

const PROMOTE = ['promote-mission-idea-to-delivery', 'sonnet medium'] as const;
const { NOT_PROMOTED, NO_IDEA_NAMED } = require('../queueSubject') as typeof import('../queueSubject');
const PLAIN_IDEA = '# An idea\n\n## Goal\n\nA goal.\n\n## Open questions\n';

/** Makes the mission at `mission`, titled `title`, of the idea at `idea` in one commit, as the promotion does. */
function promote(idea: string, mission: string, title: string): void {
  fs.cpSync(path.join(root, ALPHA), path.join(root, mission), { recursive: true });
  fs.writeFileSync(path.join(root, mission, 'requirements.md'), `# ${title}\n\n## Goal\n\nA goal.\n`);
  fs.writeFileSync(path.join(root, idea, 'idea.md'), `${PLAIN_IDEA}\nHanded over as \`${mission}\`.\n`);
  git('add', mission, idea);
  git('commit', '-q', '-m', `Mission-definition: ${mission}`);
}

/** The titles of the mission windows made since `from` windows stood. */
const missionWindows = (from: number): string[] => opened.slice(from).flatMap(([type, title]) => (type === 'gurita.mission' ? [title] : []));

/** Clicks the promotion in the window of the idea at `idea`. */
async function promoteByHand(idea: string): Promise<void> {
  openIdeaWindow(context, idea);
  receivers.get('gurita.idea')?.({ type: 'ready' });
  await calm();
  receivers.get('gurita.idea')?.({ type: 'runButton', idea, button: 'promoteIdea', variant: PROMOTE[1] });
}

test("an idea's row goes on as its mission's once the queued promotion lands, its actions run there, and the mission's window stays closed", async () => {
  const [idea, mission] = ['ideas/journey/', 'mission_journey/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('p', ...PROMOTE), act('r', ...REVIEW), act('f', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'r' })));
  await until(() => states().p === 'running', 'the promotion started');
  const from = opened.length;
  promote(idea, mission, 'The journey');
  pane.refreshMissions(context);
  await calm();
  assert.deepStrictEqual([inLine(idea).length, inLine(mission)], [3, []], "the nodes are the idea's until the run ended");
  endRun(idea);
  await until(() => states().r === 'running', 'the first action on the mission started');
  assert.deepStrictEqual(inLine(mission).map(({ id, subject }) => [id, subject]), ['p', 'r', 'f'].map((id) => [id, { kind: 'mission', path: mission, title: 'The journey', idea }]));
  assert.deepStrictEqual(inLine(idea), [], 'none is left with the idea');
  assert.strictEqual(runOf(mission).env.GURITA_PATH, mission);
  assert.strictEqual(states().b1, 'waiting');
  endRun(mission);
  await until(() => states().f === 'running' && states().b1 === 'running', 'the row waiting for one single action of it started');
  assert.deepStrictEqual([missionWindows(from), errors], [[], []]);
});

test('with no promotion ahead of it an action on the mission holds the row with the cause, until one is put there or it is removed', async () => {
  const [idea, mission] = ['ideas/behind/', 'mission_behind/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('p', ...PROMOTE), act('r', ...REVIEW)), row(BETA, act('b1', ...FINISH, { waitsFor: 'p' })));
  await until(() => states().p === 'running', 'the promotion started');
  await begin(row(idea, act('r', ...REVIEW), act('p', ...PROMOTE), act('f', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'r' })));
  await until(() => cause('r') === NOT_PROMOTED, 'the cause is shown');
  assert.deepStrictEqual([states(), terminals.length], [{ r: 'waiting', p: 'waiting', f: 'waiting', b1: 'waiting' }, 0]);
  change((now) => lines.cutLine(now, 'r', 'p'));
  change((now) => lines.drawLine(now, 'p', 'r'));
  await until(() => states().p === 'running', 'the promotion put ahead of it started');
  promote(idea, mission, 'Behind');
  endRun(idea);
  await until(() => states().r === 'running', 'the action goes on');
  assert.deepStrictEqual(queue().nodes.map(({ subject }) => subject.path), [mission, mission, mission, BETA]);

  const other = 'ideas/unmade/';
  await define(other, PLAIN_IDEA);
  await begin(row(other, act('r', ...REVIEW)), row(other, act('i', ...REVIEW_IDEA)));
  await until(() => cause('r') === NOT_PROMOTED, 'the row is held');
  choose('r', 'remove');
  await until(() => states().i === 'running', 'removing the action lets the row go on');
});

test('a saved flow put on an idea starts nothing until it is started, goes on over the mission its promotion makes, and has an action whose recipe is gone held like any other', async () => {
  const [idea, mission] = ['ideas/laid/', 'mission_laid/'];
  await define(idea, PLAIN_IDEA);
  await begin();
  const runs = [PROMOTE, REVIEW, ['Gone recipe', 'mine']].map(([name, variant]) => ({ kind: 'recipe' as const, recipe: name, variant }));
  const flow = { nodes: runs.map((run, at) => ({ run, place: { x: at * changes.NODE_STEP.x, y: 0 } })), lines: [{ from: 0, to: 1 }, { from: 1, to: 2 }] };
  change((now) => lines.addFlow(now, flow, ['p', 'r', 'g'], { kind: 'idea', path: idea, title: 'Laid' }));
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ p: 'waiting', r: 'waiting', g: 'waiting' }, 0]);
  change((now) => lines.startFlow(now, 'p'));
  await until(() => states().p === 'running', 'the promotion started');
  promote(idea, mission, 'Laid');
  endRun(idea);
  await until(() => states().r === 'running', 'the next one started on the mission made');
  assert.ok(queue().nodes.every(({ subject }) => subject.path === mission));
  endRun(mission);
  await until(() => cause('g') !== undefined, 'the last one is held');
  assert.strictEqual(cause('g'), 'The recipes hold no variant of Gone recipe any more');
});

test('an action on an idea that a saved flow put on a mission made of none is held with the cause until it is removed', async () => {
  await begin(row(ALPHA, act('p', ...PROMOTE), act('r', ...REVIEW)));
  await until(() => cause('p') === NO_IDEA_NAMED, 'the cause is shown');
  assert.deepStrictEqual([states(), terminals.length], [{ p: 'waiting', r: 'waiting' }, 0]);
  change((now) => lines.cutLine(now, 'p', 'r'));
  choose('p', 'remove');
  await until(() => states().r === 'running', 'what stood behind it goes on');
});

test('an idea promoted by hand has its held row go on as the mission, whose window opens by itself, and a promotion left behind is passed over', async () => {
  const [idea, mission] = ['ideas/hand/', 'mission_hand/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('r', ...REVIEW), act('p', ...PROMOTE)));
  await until(() => cause('r') === NOT_PROMOTED, 'the row is held');
  await promoteByHand(idea);
  await until(() => rowStates(idea)[0] === 'running', 'the run by hand stands ahead of what waits');
  const from = opened.length;
  promote(idea, mission, 'By hand');
  pane.refreshMissions(context);
  await until(() => missionWindows(from).length === 1, 'the window opens');
  endRun(idea);
  await until(() => states().r === 'running', 'the held action started');
  endRun(mission);
  await until(() => states().p === 'skipped', 'the promotion has nothing left to promote');
  assert.deepStrictEqual([notes(mission)?.at(-1), missionWindows(from).length], [['skipped', IDEA_HANDED_OVER], 1]);
});

test("the window of a mission the queue's promotion made does not open for a promotion by hand going beside it, whose own does", async () => {
  const [queued, byHand] = ['ideas/quiet/', 'ideas/loud/'];
  await define(queued, PLAIN_IDEA);
  await define(byHand, PLAIN_IDEA);
  await begin(row(queued, act('p', ...PROMOTE)));
  await until(() => terminals.length === 1, 'the queued one started');
  await promoteByHand(byHand);
  await until(() => terminals.length === 2, 'the one by hand started');
  const from = opened.length;
  // The definition stands before the mark that tells whose it is.
  fs.cpSync(path.join(root, ALPHA), path.join(root, 'mission_quiet/'), { recursive: true });
  pane.refreshMissions(context);
  await calm();
  promote(queued, 'mission_quiet/', 'Quiet');
  pane.refreshMissions(context);
  await calm();
  assert.deepStrictEqual(missionWindows(from), []);
  promote(byHand, 'mission_loud/', 'Loud');
  pane.refreshMissions(context);
  await until(() => missionWindows(from).length > 0, 'its window opens');
  endRun(queued);
  await until(() => states().p === 'done', 'the queued one is done');
  await calm();
  assert.deepStrictEqual(missionWindows(from), ['Loud']);
});

test("a node the mission got while its promotion still went stands beside those of the idea, also under a pause", async () => {
  const [idea, mission] = ['ideas/joined/', 'mission_joined/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('p', ...PROMOTE), act('f', ...FINISH)));
  await until(() => states().p === 'running', 'the promotion started');
  setPaused(true);
  promote(idea, mission, 'Joined');
  stored.set(canvas.CANVAS_QUEUE_KEY, { ...queue(), nodes: [...queue().nodes, ...row(mission, act('r', ...REVIEW))] });
  endRun(idea);
  await until(() => inLine(mission).length === 3, 'all are nodes of the mission');
  assert.deepStrictEqual([inLine(idea), states()], [[], { p: 'done', f: 'waiting', r: 'waiting' }]);
  await calm();
  assert.strictEqual(terminals.length, 1, 'nothing starts under the pause');
});

test('an action on the mission of an idea gone from the tree is passed over where that mission is finished, and held where the idea was dropped', async () => {
  const [idea, mission, dropped] = ['ideas/past/', 'mission_past/', 'ideas/never/'];
  await begin();
  await define(idea, PLAIN_IDEA);
  await define(dropped, PLAIN_IDEA);
  promote(idea, mission, 'Past');
  git('rm', '-r', '-q', mission, idea);
  git('commit', '-q', '-m', `Mission-finish: ${mission}\n\nThe past title\n\n- It was built.`);
  removeAt(dropped, 'Drop the idea');
  await begin(row(idea, act('r', ...REVIEW)), row(dropped, act('d', ...REVIEW)));
  await until(() => states().r === 'skipped' && cause('d') === IDEA_REMOVED, 'the one is passed over and the other held');
  assert.deepStrictEqual([nodeOf('r')?.subject.title, notes(mission), states().d], ['The past title', [['skipped', MISSION_FINISHED]], 'waiting']);
  assert.deepStrictEqual([terminals.length, errors], [0, []]);
});

const { QUESTION_GONE, ALTERNATIVE_GONE } = require('../queueSubject') as typeof import('../queueSubject');
const INPUT = ['discuss-mission-idea-open-question-with-input', 'fable high'] as const;

test('an answer, a chosen alternative, and an input whose question or alternative is gone are passed over as not recorded, their text kept, and what stands behind goes on', async () => {
  const idea = 'ideas/asking/';
  await begin();
  await define(idea, '# Asking\n\n## Goal\n\nA goal.\n\n## Open questions\n\n### Who reads it\n\nWho?\n');
  await withQuestions(QUESTIONS, async () => {
    const lost = [
      act('a1', ...ANSWER, { values: { 'Short Title': 'Which name', 'answer text': 'Gurita.\n\nAs it is.' } }),
      act('a2', ...CHOOSE, { values: { 'Short Title': 'Which name', 'Alternative Id': 'A1' }, alternative: 'A long one.' }),
      act('a3', ...CHOOSE, { values: { 'Short Title': 'Which cache', 'Alternative Id': 'A3' }, alternative: 'Nowhere.' }),
    ];
    const gone = act('i1', ...INPUT, { values: { 'Short Title': 'Who writes it', 'idea input': 'The author' } });
    await begin(row(ALPHA, ...lost, act('a4', ...FINISH)), row(idea, gone, act('i2', ...INPUT, { values: { 'Short Title': 'Who reads it', 'idea input': 'Newcomers' } })), row(BETA, act('b1', ...REVIEW, { waitsFor: 'a3' })));
    await until(() => terminals.length === 3, 'both rows and the one waiting for a passed over action went on');
    assert.deepStrictEqual(states(), { a1: 'notRecorded', a2: 'notRecorded', a3: 'notRecorded', a4: 'running', i1: 'notRecorded', i2: 'running', b1: 'running' });
    const kept = ({ id, run, values, alternative }: Action, note: string) => [id, 'notRecorded', run, values, alternative, note];
    const held = (...ids: string[]) => ids.map(nodeOf).map((node) => [node?.id, node?.state, node?.run, node?.values, node?.alternative, node?.note]);
    assert.deepStrictEqual(held('a1', 'a2', 'a3', 'i1'), [kept(lost[0], QUESTION_GONE), kept(lost[1], QUESTION_GONE), kept(lost[2], ALTERNATIVE_GONE), kept(gone, QUESTION_GONE)]);
    assert.deepStrictEqual([errors, notices], [[], []]);

    endRun(ALPHA);
    endRun(idea);
    await until(() => states().a4 === 'done' && states().i2 === 'done', 'their runs ended');
    change((now) => changes.clearDone(now));
    await until(() => states().a4 === undefined, 'what is done is cleared');
    assert.deepStrictEqual([rowStates(ALPHA), rowStates(idea)], [Array(3).fill('notRecorded'), ['notRecorded']], 'what was not recorded stays');
    ['a1', 'a2', 'a3', 'i1'].forEach((id) => choose(id, 'dismiss'));
    await until(() => queue().nodes.every(({ subject }) => subject.path === BETA), 'each goes as it is dismissed');
  });
  await begin();
  removeAt(idea, 'Tidy up');
});

test('an answer and a chosen alternative start on a question that stands, matched as the skills match it, also one asked since the last re-read', async () => {
  await begin();
  await calm();
  await withQuestions(QUESTIONS, async () => {
    await begin(row(ALPHA, act('a1', ...CHOOSE, { values: { 'Short Title': 'which  CACHE', 'Alternative Id': 'a2' } })));
    await until(() => states().a1 === 'running', 'the alternative is recorded');
    assert.strictEqual(terminals[0].env.GURITA_ALTERNATIVE_ID, 'a2');
  });
});

test('an answer whose question document cannot be read stays waiting with the cause, and starts once it can', async () => {
  const answer = act('a1', ...ANSWER, { values: { 'Short Title': 'Which cache', 'answer text': 'On disk.' } });
  for (const [text, words] of [[undefined, /^The open questions could not be read: open_questions.xml is missing$/], ['<<<<<<< ours\n', /^The open questions could not be read: open_questions.xml holds a merge-conflict marker/]] as const) {
    await withQuestions(text, async () => {
      await begin(row(ALPHA, answer, act('a2', ...FINISH)));
      await until(() => words.test(cause('a1') ?? ''), 'the cause is shown');
      await calm();
      assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting', a2: 'waiting' }, 0]);
      fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), QUESTIONS);
      pane.refreshMissions(context);
      await until(() => states().a1 === 'running', 'it starts once they can be read');
    });
  }
  await begin();
});

const GATE = path.join(home, 'gate.json');
const GATE_STUB = path.join(home, 'gate_stub.py');
/** Stands while a gate told to `ask` is being read, which lasts until the test removes it. */
const ASKED = path.join(home, 'gate_asked');

const OVERLAPS = path.join(home, 'overlaps.json');

/**
 * Runs `check` with the scope gate's read stubbed, and that of the missions overlapping one, every
 * other read of the missions tool being its own: `gate` has it print `held` for `mission`, ALPHA where
 * none is given, on stderr with a failure where it opens on `Error:`, and undefined frees it; for every
 * other mission it is free. One told to `ask` reads free once `ASKED` is removed, or after a few
 * seconds. `overlaps` has `live <mission>` print `print` the same way, and none is printed before.
 */
async function withGate(check: (gate: (held: string | undefined, mission?: string) => void, overlaps: (mission: string, print: string) => void) => Promise<void>): Promise<void> {
  const tool = PACKAGED['bundled/missions.py'];
  fs.writeFileSync(
    GATE_STUB,
    `import json, os, sys, time
if sys.argv[1] != "gate" and (sys.argv[1] != "live" or len(sys.argv) < 3):
    os.execv(sys.executable, [sys.executable, ${JSON.stringify(tool)}] + sys.argv[1:])
prints = json.load(open(${JSON.stringify(GATE)} if sys.argv[1] == "gate" else ${JSON.stringify(OVERLAPS)}))
held = prints.get(sys.argv[2], "")
if held.startswith("Error:"):
    sys.exit(held)
if held == "ask":
    open(${JSON.stringify(ASKED)}, "w").close()
    until = time.monotonic() + 5
    while os.path.exists(${JSON.stringify(ASKED)}) and time.monotonic() < until:
        time.sleep(0.01)
else:
    sys.stdout.write(held)
`,
  );
  /** Has the prints kept at `file` give `print` for `mission`. */
  const setPrint = (file: string, mission: string, print: string): void =>
    fs.writeFileSync(file, JSON.stringify({ ...(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}), [mission]: print }));
  const gate = (held: string | undefined, mission = ALPHA): void => setPrint(GATE, mission, held ?? '');
  const free = (): void => [GATE, OVERLAPS].forEach((file) => fs.writeFileSync(file, '{}'));
  free();
  await begin();
  PACKAGED['bundled/missions.py'] = GATE_STUB;
  try {
    await check(gate, (mission, print) => setPrint(OVERLAPS, mission, print));
  } finally {
    free();
    fs.rmSync(ASKED, { force: true });
    await begin();
    PACKAGED['bundled/missions.py'] = tool;
  }
}

const DERIVE = ['Derive tasks', 'answer, derive'] as const;
const EXECUTE = ['Complete tasks', 'per-task assignment'] as const;
const PREPARE = ['Derive and complete tasks', 'answer, derive, assign, complete'] as const;

test("task work whose scope another started mission holds stays waiting, its cause naming the holder, and starts by itself once the holder's finish landed", async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(RECIPES, `${NIGHTLY}\n### Add one\n\n#### only\n\`\`\`\nclaude -p "/gurita:submit-task --mission <path> Tidy up" --model "opus" --effort high;\n\`\`\`\n`);
  await withGate(async (gate) => {
    for (const [at, [recipe, variant]] of [DERIVE, PREPARE, EXECUTE, ['Add one', 'only'] as const].entries()) {
      const holder = `mission_holder-${at}/`;
      await define(holder);
      fs.writeFileSync(path.join(root, holder, 'requirements.md'), `# The holder ${at}\n\n## Goal\n\nA goal.\n`);
      git('commit', '-q', '-a', '-m', 'Name it');
      gate(`${holder}\n`);
      pane.refreshMissions(context);
      await calm();
      // The holder's own Finish mission is queued nowhere.
      await begin(row(ALPHA, act('a1', recipe, variant), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
      const heldBy = `Its scope is held by The holder ${at}`;
      await until(() => cause('a1') === heldBy, `the holder ${recipe} waits for is named`);
      await until(() => states().i1 === 'running', 'a row that does not depend on it goes on');
      pane.refreshMissions(context);
      await calm();
      assert.deepStrictEqual(states(), { a1: 'waiting', a2: 'waiting', b1: 'waiting', i1: 'running' }, 'it holds its place for as long as the hold lasts');
      assert.deepStrictEqual([terminals.length, errors, notices], [1, [], []]);

      gate(undefined);
      removeAt(holder, `Mission-finish: ${holder}\n\nThe holder\n\n- It was built.`);
      pane.refreshMissions(context);
      await until(() => states().a1 === 'running', `${recipe} started once the scope is free`);
      await until(() => cause('a1') === undefined, 'and is held for nothing');
    }
  });
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  fs.writeFileSync(RECIPES, NIGHTLY);
});

test('reviews, picks, answers, Auto-assign, and Finish mission start under a held scope', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  await withGate(async (gate) => {
    gate(`${BETA}\n`);
    await withQuestions(QUESTIONS, async () => {
      const free = [
        act('a1', ...REVIEW),
        act('a2', 'Approve picks and review again', 'answer, review, alternatives, picks'),
        act('a3', ...ANSWER, { values: { 'Short Title': 'Which cache', 'answer text': 'On disk.' } }),
        act('a4', ...CHOOSE, { values: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' } }),
        act('a5', ...FINISH),
        act('a6', '', '', { run: { kind: 'autoAssign' } }),
      ];
      await begin(row(ALPHA, ...free));
      for (const { id } of free) {
        await until(() => states()[id] === 'running', `${id} started`);
        endRun(ALPHA);
      }
    });
  });
  fs.rmSync(GUIDELINE);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('task work whose scope gate cannot be checked stays waiting with the cause, and starts once the gate reads free', async () => {
  await withGate(async (gate) => {
    gate('Error: the repository is a shallow clone');
    await begin(row(ALPHA, act('a1', ...DERIVE)));
    await until(() => cause('a1') === 'Whether its scope is held could not be checked: Error: the repository is a shallow clone', 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 0]);
    gate(undefined);
    pane.refreshMissions(context);
    await until(() => states().a1 === 'running', 'it starts');
  });
});

test('the gate is read once ahead of the whole action, so a scope held since keeps back none of the runs that follow its chain', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  await withGate(async (gate) => {
    await begin(row(ALPHA, act('a1', ...PREPARE), act('a2', ...EXECUTE)));
    await until(() => terminals.length === 1, 'the chain started');
    gate(`${BETA}\n`);
    fs.writeFileSync(option(terminals[0], '--finished-file'), '');
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the task run followed');
    assert.deepStrictEqual([terminals[1].args[1], states()], ['loop', { a1: 'running', a2: 'waiting' }]);
    endRun(ALPHA);
    await until(() => cause('a2') === `Its scope is held by ${BETA}`, 'the next action reads it afresh');
    assert.deepStrictEqual([terminals.length, states()], [2, { a1: 'done', a2: 'waiting' }]);
  });
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('an action changed while its gate is read starts as it is by then, and one removed meanwhile does not start', async () => {
  await withGate(async (gate) => {
    for (const actions of [[act('a1', ...PREPARE)], []]) {
      await begin();
      gate('ask');
      await begin(row(ALPHA, act('a1', ...DERIVE)));
      await until(() => fs.existsSync(ASKED), 'the gate is being read');
      stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: row(ALPHA, ...actions) });
      gate(undefined);
      fs.rmSync(ASKED);
      if (actions.length > 0) {
        await until(() => states().a1 === 'running', 'it started');
      } else {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      assert.deepStrictEqual([terminals.map(({ name }) => name), errors], [actions.map(() => `Gurita: Derive and complete tasks (${ALPHA})`), []]);
    }
  });
});

const DEFINED = (mission: string): string => `${mission}\tdefined\tA title\n`;
const STARTED = (mission: string): string => `${mission}\tstarted\tA title\n`;
const entering = (mission: string): string => `Tasks are being entered into ${mission}, whose scope overlaps`;
/** A line entering tasks, as each skill that does is run. */
const enterLine = (skill: string): string => `claude -p "/gurita:${skill} --mission <path>" --model "opus" --effort high;`;

test('of two derivations of overlapping missions whose turns come at once the upper one starts, and the lower one waits, the gate holding it on once the tasks are committed', async () => {
  await withGate(async (gate, overlaps) => {
    for (const [upper, lower] of [[ALPHA, BETA], [BETA, ALPHA]]) {
      overlaps(lower, DEFINED(upper));
      overlaps(upper, DEFINED(lower));
      gate(undefined, lower);
      await begin(row(upper, act('u1', ...DERIVE), act('u2', ...REVIEW)), row(lower, act('l1', ...PREPARE), act('l2', ...FINISH)), row(IDEAS[0], act('i1', ...REVIEW_IDEA, { waitsFor: 'l1' })), row(IDEAS[1], act('i2', ...REVIEW_IDEA)));
      await until(() => cause('l1') === entering(upper), 'the lower one names the upper mission');
      await until(() => states().i2 === 'running', 'a row that does not depend on it goes on');
      pane.refreshMissions(context);
      await calm();
      assert.deepStrictEqual(states(), { u1: 'running', u2: 'waiting', l1: 'waiting', l2: 'waiting', i1: 'waiting', i2: 'running' }, 'it holds its place while the run goes');
      assert.deepStrictEqual([terminals.length, errors, notices], [2, [], []]);

      overlaps(lower, STARTED(upper));
      gate(`${upper}\n`, lower);
      pane.refreshMissions(context);
      await until(() => cause('l1') === `Its scope is held by ${upper}`, 'the gate holds it on after the commit, the run still going');
      endRun(upper);
      await until(() => states().u2 === 'running', 'the upper row goes on');
      await calm();
      assert.strictEqual(states().l1, 'waiting');
      gate(undefined, lower);
      pane.refreshMissions(context);
      await until(() => states().l1 === 'running', 'it starts once the upper mission is finished');
    }
  });
});

test('a run started by hand that enters tasks keeps every kind of task work of an overlapping mission waiting, which starts once it ends without tasks', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  await withGate(async (_, overlaps) => {
    overlaps(ALPHA, DEFINED(BETA));
    for (const [[recipe, variant], skill, end] of [
      [DERIVE, 'derive-tasks', { outcome: 'finished' }],
      [PREPARE, 'submit-task', { outcome: 'stopped', line: 1, total: 1, skill: 'submit-task' }],
      [EXECUTE, 'discuss-new-task', undefined],
    ] as const) {
      await begin();
      byHand(BETA, ['echo one', enterLine(skill)]);
      lay(row(ALPHA, act('a1', recipe, variant)));
      setPaused(false);
      await until(() => cause('a1') === entering(BETA), `${recipe} waits for the run of ${skill}`);
      assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 1]);
      if (end === undefined) {
        closeTerminal?.(terminals[0]);
      } else {
        endRun(BETA, end);
      }
      await until(() => states().a1 === 'running', `${recipe} started after the end`);
    }
  });
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('task work is kept back by no run that enters no tasks, on no overlapping mission, or on a mission that holds its scope already, and no other action is kept back', async () => {
  await withGate(async (_, overlaps) => {
    for (const [print, line, action] of [
      [DEFINED(BETA), enterLine('review-mission-requirements'), DERIVE],
      [DEFINED(BETA), enterLine('complete-task'), DERIVE],
      ['', enterLine('derive-tasks'), DERIVE],
      [DEFINED('mission_other/'), enterLine('derive-tasks'), DERIVE],
      [STARTED(BETA), enterLine('derive-tasks'), DERIVE],
      [DEFINED(BETA), enterLine('derive-tasks'), REVIEW],
      [DEFINED(BETA), enterLine('derive-tasks'), FINISH],
    ] as const) {
      overlaps(ALPHA, print);
      await begin();
      byHand(BETA, [line]);
      lay(row(ALPHA, act('a1', action[0], action[1])));
      setPaused(false);
      await until(() => states().a1 === 'running', `${action[0]} started beside ${line} with ${JSON.stringify(print)}`);
    }
  });
});

test('a run started by hand is not kept back by tasks being entered beside it', async () => {
  await withGate(async (_, overlaps) => {
    overlaps(BETA, DEFINED(ALPHA));
    await begin(row(ALPHA, act('a1', ...DERIVE)));
    await until(() => states().a1 === 'running', 'the queued derivation started');
    assert.strictEqual(byHand(BETA, [enterLine('derive-tasks')]), true);
    assert.deepStrictEqual(runs.runningMissions(), [ALPHA, BETA]);
  });
});

test('task work waits too for a run entering tasks that was started by hand while the gate was read', async () => {
  await withGate(async (gate, overlaps) => {
    overlaps(ALPHA, DEFINED(BETA));
    gate('ask');
    await begin(row(ALPHA, act('a1', ...DERIVE)));
    await until(() => fs.existsSync(ASKED), 'the gate is being read');
    byHand(BETA, [enterLine('derive-tasks')]);
    gate(undefined);
    fs.rmSync(ASKED);
    await until(() => cause('a1') === entering(BETA), 'the run is found');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 1]);
  });
});

test('task work stays waiting with the cause where the overlapping missions cannot be read while a run enters tasks', async () => {
  await withGate(async (_, overlaps) => {
    overlaps(ALPHA, 'Error: not a git work tree');
    await begin();
    byHand(BETA, [enterLine('derive-tasks')]);
    lay(row(ALPHA, act('a1', ...DERIVE)));
    setPaused(false);
    await until(() => cause('a1') === 'Whether tasks are being entered in an overlapping scope could not be checked: Error: not a git work tree', 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 1]);
    endRun(BETA);
    await until(() => states().a1 === 'running', 'it starts once the run ended');
  });
});

const { CONVERGED } = require('../queueSubject') as typeof import('../queueSubject');
const ROUND = ['Approve picks and review again', 'answer, review, alternatives, picks'] as const;
const NO_QUESTIONS = '<open-questions>\n</open-questions>\n';

test('a round that leaves no open question has the rounds directly behind it skipped, up to the next different action, and a round behind that one runs all the same', async () => {
  await begin(
    row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND), act('a3', ...ROUND), act('a4', ...FINISH), act('a5', ...ROUND), act('a6', ...ROUND)),
    row(BETA, act('b1', ...REVIEW, { waitsFor: 'a3' })),
  );
  await until(() => terminals.length === 1, 'the first round started, with no question open');
  await calm();
  assert.deepStrictEqual(states(), { a1: 'running', a2: 'waiting', a3: 'waiting', a4: 'waiting', a5: 'waiting', a6: 'waiting', b1: 'waiting' });
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the different action and the one waiting for a skipped round started');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'skipped', a3: 'skipped', a4: 'running', a5: 'waiting', a6: 'waiting', b1: 'running' });
  assert.deepStrictEqual([nodeOf('a2')?.note, nodeOf('a3')?.note], [CONVERGED, CONVERGED]);
  endRun(ALPHA);
  await until(() => states().a5 === 'running', 'the round behind the different action runs');
  endRun(ALPHA);
  await until(() => states().a6 === 'skipped', 'and the one behind it is skipped');
  assert.deepStrictEqual([terminals.length, errors, notices], [4, [], []]);
});

test('a round that leaves a question open has the next one run, and the rounds left are skipped once one leaves none', async () => {
  await withQuestions(QUESTIONS, async () => {
    await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND), act('a3', ...ROUND)));
    await until(() => states().a1 === 'running', 'the first round started');
    endRun(ALPHA);
    await until(() => states().a2 === 'running', 'the second round started');
    assert.strictEqual(states().a3, 'waiting');
    fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), NO_QUESTIONS);
    endRun(ALPHA);
    await until(() => states().a3 === 'skipped', 'the third round is skipped');
    assert.deepStrictEqual([states().a2, terminals.length], ['done', 2]);
  });
});

test('a round is judged by the document as its run ends, also under a pause, and a question asked since brings no skipped round back', async () => {
  await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND)));
  await until(() => states().a1 === 'running', 'the first round started');
  setPaused(true);
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the end is marked');
  assert.strictEqual(states().a2, 'skipped', 'in the one write that marks the end');
  await withQuestions(QUESTIONS, async () => {
    setPaused(false);
    await calm();
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'done', a2: 'skipped' }, 1]);
  });
});

test('no round is skipped behind one that stopped, behind another action, or where the question document cannot be read', async () => {
  await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND)), row(BETA, act('b1', ...REVIEW), act('b2', ...ROUND)));
  await until(() => terminals.length === 2, 'both rows started');
  endRun(ALPHA, { outcome: 'stopped' });
  endRun(BETA);
  await until(() => states().a1 === 'stopped' && states().b2 === 'running', 'the round behind the review runs');
  assert.strictEqual(states().a2, 'waiting');
  choose('a1', 'countAsDone');
  await until(() => states().a2 === 'running', 'the round behind one counted as done runs');

  for (const text of [undefined, '<<<<<<< ours\n']) {
    await withQuestions(text, async () => {
      await begin(row(ALPHA, act('a1', ...ROUND), act('a2', ...ROUND)));
      await until(() => states().a1 === 'running', 'the first round started');
      endRun(ALPHA);
      await until(() => states().a2 === 'running', 'the second round started too');
    });
  }
});

test('a round started by hand counts as the round of its row, the ones waiting directly behind it skipped once it leaves no open question', async () => {
  await begin();
  runs.startChain(context, root, ALPHA, ROUND[0], ['echo one'], {}, undefined, ROUND[1]);
  lay(row(ALPHA, act('a1', ...ROUND), act('a2', ...FINISH)));
  setPaused(false);
  await until(() => rowStates(ALPHA).length === 3, 'the run was taken in');
  endRun(ALPHA);
  await until(() => states().a2 === 'running', 'the row went on');
  assert.deepStrictEqual([rowStates(ALPHA), terminals.length], [['done', 'skipped', 'running'], 2]);
});

/** A condition asking for open questions. */
const ask = (id: string): Action => act(id, '', '', { run: { kind: 'condition', asks: 'openQuestions' } });
/** `nodes` with the waits of those `lines` names in place of their own, a condition's written with the exit the line leaves, such as `c.yes`. */
const joined = (nodes: Node[], waits: Record<string, string[]>): Node[] =>
  nodes.map((node) => {
    if (waits[node.id] === undefined) {
      return node;
    }
    const split = waits[node.id].map((each) => each.split('.'));
    const exits = Object.fromEntries(split.filter(([, exit]) => exit !== undefined)) as Node['exits'];
    return { ...node, waitsFor: split.map(([id]) => id), ...(Object.keys(exits!).length === 0 ? {} : { exits }) };
  });
/** On ALPHA `first`, the condition c behind it, y and n on its two ways, and m where they meet. */
const branch = (first: readonly [string, string]): Node[] =>
  joined(row(ALPHA, act('a1', ...first), ask('c'), act('y', ...REVIEW), act('n', ...ROUND), act('m', ...FINISH)), { y: ['c.yes'], n: ['c.no'], m: ['y', 'n'] });
const LEFT = { yes: 'Not on the way taken: Open questions left? Yes', no: 'Not on the way taken: Open questions left? No' };
/** Writes `text` as ALPHA's question document. */
const asks = (text: string): void => fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), text);

test('a branch goes the way its mission stands as the run before it ends, passes the other way over with a note, and goes on where both meet', async () => {
  await withQuestions(NO_QUESTIONS, async () => {
    for (const [text, outcome, taken, left] of [[QUESTIONS, 'yes', 'y', 'n'], [NO_QUESTIONS, 'no', 'n', 'y']] as const) {
      // The document stands the other way until the run changes it.
      asks(text === QUESTIONS ? NO_QUESTIONS : QUESTIONS);
      await begin(branch(REVIEW), joined(row(BETA, act('b1', ...REVIEW)), { b1: [left] }));
      await until(() => states().a1 === 'running', 'the run before the branch started');
      await calm();
      assert.deepStrictEqual(states(), { a1: 'running', c: 'waiting', y: 'waiting', n: 'waiting', m: 'waiting', b1: 'waiting' });
      asks(text);
      endRun(ALPHA);
      await until(() => states()[taken] === 'running' && states().b1 === 'running', 'the way taken went on, and the other mission waiting for the one passed over');
      assert.deepStrictEqual([states().c, nodeOf('c')?.outcome, states()[left], nodeOf(left)?.note, states().m], ['done', outcome, 'skipped', LEFT[outcome], 'waiting']);
      endRun(ALPHA);
      await until(() => states().m === 'running', 'the node where both ways meet started');
      assert.deepStrictEqual([terminals.length, errors, notices], [4, [], []]);
    }
  });
});

test('a branch is decided in the one write that marks the end, also under a pause, and a question asked since changes nothing', async () => {
  await begin(branch(REVIEW));
  await until(() => states().a1 === 'running', 'the run before the branch started');
  setPaused(true);
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the end is marked');
  assert.deepStrictEqual(states(), { a1: 'done', c: 'done', y: 'skipped', n: 'waiting', m: 'waiting' });
  await withQuestions(QUESTIONS, async () => {
    setPaused(false);
    await until(() => states().n === 'running', 'the way taken went on');
    assert.deepStrictEqual([states().y, terminals.length], ['skipped', 2]);
  });
});

test('a branch behind a stopped run takes no way until the user sets that one going or counts it as done', async () => {
  await withQuestions(QUESTIONS, async () => {
    await begin(branch(REVIEW));
    await until(() => states().a1 === 'running', 'the run before the branch started');
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'stopped', 'the stop is marked');
    await calm();
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'stopped', c: 'waiting', y: 'waiting', n: 'waiting', m: 'waiting' }, 1]);
    choose('a1', 'runAgain');
    await until(() => terminals.length === 2, 'it runs again');
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'stopped', 'and stopped again');
    choose('a1', 'countAsDone');
    await until(() => states().y === 'running', 'the way taken went on');
    assert.deepStrictEqual([states().c, states().n], ['done', 'skipped']);
  });
});

test('a branch behind a round that leaves no open question ends the rounds skipped, a round on the way taken running', async () => {
  const rounds = [act('a1', ...ROUND), act('a2', ...ROUND), ask('c'), act('y', ...ROUND), act('n', ...ROUND), act('n2', ...ROUND)];
  await begin(joined(row(ALPHA, ...rounds), { y: ['c.yes'], n: ['c.no'], n2: ['n'] }));
  await until(() => states().a1 === 'running', 'the first round started');
  endRun(ALPHA);
  await until(() => states().n === 'running', 'the round on the way taken runs');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'skipped', c: 'done', y: 'skipped', n: 'running', n2: 'waiting' });
  assert.deepStrictEqual([nodeOf('a2')?.note, nodeOf('y')?.note], [CONVERGED, LEFT.no]);
  endRun(ALPHA);
  await until(() => states().n2 === 'skipped', 'and the one behind it is skipped as behind any round');

  await withQuestions(QUESTIONS, async () => {
    await begin(joined(row(ALPHA, act('a1', ...ROUND), ask('c'), act('y', ...ROUND), act('n', ...ROUND)), { y: ['c.yes'], n: ['c.no'] }));
    await until(() => states().a1 === 'running', 'the round started');
    endRun(ALPHA);
    await until(() => states().y === 'running', 'a question left leads the other way');
    assert.strictEqual(nodeOf('n')?.note, LEFT.yes);
  });
});

test('a branch whose question document cannot be read holds both its ways with the cause, and is decided once it can', async () => {
  await withQuestions(undefined, async () => {
    await begin(branch(REVIEW));
    await until(() => states().a1 === 'running', 'the run before the branch started');
    endRun(ALPHA);
    await until(() => cause('c') !== undefined, 'the condition is held');
    assert.strictEqual(cause('c'), 'The open questions could not be read: open_questions.xml is missing');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'done', c: 'waiting', y: 'waiting', n: 'waiting', m: 'waiting' }, 1]);
    await until(() => notices.length === 1, 'the hold is told of');
    asks(QUESTIONS);
    pane.refreshMissions(context);
    await until(() => states().y === 'running', 'the way taken went on');
    assert.deepStrictEqual([states().n, cause('c')], ['skipped', undefined]);
  });
});

test('a branch laid out behind what was done before is decided as its flow is started, and tells the queue done where it leaves nothing', async () => {
  await begin(joined(row(ALPHA, act('a1', ...REVIEW, { state: 'done' }), { ...ask('c'), released: false }, act('y', ...REVIEW, { released: false })), { y: ['c.yes'] }));
  await calm();
  assert.deepStrictEqual([states(), notices], [{ a1: 'done', c: 'waiting', y: 'waiting' }, []]);
  change((now) => lines.startFlow(now, 'c'));
  await until(() => states().y === 'skipped', 'the branch is decided');
  await until(() => notices.length > 0, 'the queue is told done');
  assert.deepStrictEqual([states().c, notices, terminals.length], ['done', ['The whole queue is done.'], 0]);
});

test('a branch behind a promotion asks the mission made, and one on a mission finished meanwhile is passed over', async () => {
  const [idea, mission] = ['ideas/fork/', 'mission_fork/'];
  await define(idea, PLAIN_IDEA);
  await begin(joined(row(idea, act('p', ...PROMOTE), ask('c'), act('y', ...REVIEW), act('n', ...FINISH)), { y: ['c.yes'], n: ['c.no'] }));
  await until(() => states().p === 'running', 'the promotion started');
  promote(idea, mission, 'The fork');
  fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), QUESTIONS);
  endRun(idea);
  await until(() => states().y === 'running', 'the way taken went on');
  assert.deepStrictEqual([states().n, nodeOf('c')?.subject.path, runOf(mission).env.GURITA_PATH], ['skipped', mission, mission]);

  await begin(joined(row(mission, act('f', ...FINISH), ask('c'), act('y', ...REVIEW)), { y: ['c.yes'] }), row(BETA, act('b1', ...REVIEW, { waitsFor: 'c' })).map((node) => ({ ...node, exits: { c: 'yes' as const } })));
  await until(() => states().f === 'running', 'the finish started');
  git('rm', '-r', '-q', '-f', mission);
  git('commit', '-q', '-m', `Mission-finish: ${mission}`);
  endRun(mission);
  await until(() => states().b1 === 'running', "another mission's wait on it is over");
  assert.deepStrictEqual([states().c, nodeOf('c')?.note, states().y], ['skipped', 'Its mission is already finished', 'skipped']);
});

const { OPEN_QUEUE_ACTION, QUEUE_DONE_MESSAGE } = require('../queueEngine') as typeof import('../queueEngine');

test('of queued runs that finish none is notified, and one notification tells that the whole queue is done, its button bringing the window forward', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 3, 'all three rows started');
  endRun(BETA);
  endRun(ALPHA);
  await until(() => states().a2 === 'running' && states().b1 === 'done', 'one row is done, another goes on');
  await calm();
  assert.deepStrictEqual(notices, [], 'neither a run that finished nor the end of a single row is told');
  pressed = OPEN_QUEUE_ACTION;
  revealed.length = 0;
  try {
    endRun(ALPHA);
    endRun(IDEAS[0]);
    await until(() => notices.length > 0, 'the end of the queue is told');
    await calm();
  } finally {
    pressed = undefined;
  }
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'done', b1: 'done', i1: 'done' });
  assert.deepStrictEqual([notices, revealed], [[QUEUE_DONE_MESSAGE], ['gurita.queue']], 'once, though two runs ended together');
  change((now) => changes.clearDone(now));
  await until(() => queue().nodes.length === 0, 'what is done is cleared');
  await calm();
  assert.strictEqual(notices.length, 1, 'clearing tells nothing');
});

test('each queued run that stopped is notified once, also while its window is the active editor, and the queue is told done only once a run leaves none stopped', async () => {
  pane.openMissionWindow(context, ALPHA);
  await begin(row(ALPHA, act('a1', ...REVIEW)), row(BETA, act('b1', ...REVIEW)), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
  await until(() => terminals.length === 3, 'all three rows started');
  endRun(ALPHA, { outcome: 'stopped', line: 2, total: 4, skill: 'review-mission-requirements' });
  await until(() => states().a1 === 'stopped', 'the first one stopped');
  closeByUser(BETA);
  await until(() => states().b1 === 'stopped', 'the second one stopped as its terminal was closed');
  const stops = [`${ALPHA}: Review requirements stopped at line 2 of 4 (review-mission-requirements).`, `${BETA}: Review requirements stopped.`];
  assert.deepStrictEqual(notices, stops);
  closeByUser(ALPHA);
  endRun(IDEAS[0]);
  await until(() => states().i1 === 'done', 'the last one finished');
  await calm();
  assert.deepStrictEqual(notices, stops, 'a queue holding a stopped action is not done, and a later close tells nothing');

  choose('b1', 'countAsDone');
  await until(() => states().b1 === 'done', 'the user counts one as done');
  choose('a1', 'runAgain');
  await until(() => states().a1 === 'running', 'and runs the other again');
  endRun(ALPHA);
  await until(() => notices.length === 3, 'the queue is told done');
  assert.deepStrictEqual(notices, [...stops, QUEUE_DONE_MESSAGE]);
});

test('what the user counts as done or removes tells nothing of the queue', async () => {
  for (const choice of ['countAsDone', 'remove'] as const) {
    await begin(row(ALPHA, act('a1', ...REVIEW)), row(BETA, act('b1', ...REVIEW)));
    await until(() => terminals.length === 2, 'both rows started');
    endRun(ALPHA);
    endRun(BETA, { outcome: 'stopped' });
    await until(() => states().a1 === 'done' && states().b1 === 'stopped', 'one finished and one stopped');
    choose('b1', choice);
    await until(() => states().b1 !== 'stopped', `${choice} was made`);
    await calm();
    assert.deepStrictEqual(notices, [`${BETA}: Review requirements stopped.`], choice);
  }
});

test('whether a queued run is told as stopped follows whether its end counts as done: Auto-assign by what it took, and a chain by the runs following it', async () => {
  const chain = ['Derive and complete tasks', 'answer, derive, assign, complete'] as const;
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It', 'Test It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  try {
    await begin(row(ALPHA, act('a1', '', '', { run: { kind: 'autoAssign' } })));
    await until(() => terminals.length === 1, 'Auto-assign started');
    const [assign] = terminals;
    const [harness, model] = assign.args.slice(assign.args.indexOf('--model') + 1);
    const effort = assign.args[assign.args.findIndex((each, at) => each === '--effort' && assign.args[at + 1] === harness) + 2];
    const outcome = { taken: [{ title: 'Build It', harness, model, effort }], left: [{ title: 'Test It', reason: 'no entry' }], refused: [], line_failure: null };
    fs.writeFileSync(option(assign, '--result-file'), JSON.stringify(outcome));
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'done', 'it counts as done for the one task taken');
    await calm();
    assert.deepStrictEqual(notices, [QUEUE_DONE_MESSAGE], 'its end file says stopped, and it is not told so');

    await begin(row(ALPHA, act('a2', ...chain)));
    await until(() => terminals.length === 1, 'the chain started');
    fs.writeFileSync(option(terminals[0], '--finished-file'), '');
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'its Auto-assign step followed');
    await calm();
    assert.deepStrictEqual(notices, [], 'the chain another run followed is not told');
    endRun(ALPHA);
    await until(() => states().a2 === 'stopped', 'a step that took nothing stops the action');
    assert.deepStrictEqual(notices, [`${ALPHA}: Derive and complete tasks stopped.`]);
  } finally {
    fs.rmSync(GUIDELINE);
    fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  }
});

test('the queue is told done too where what was left behind its last run is passed over, and not where nothing ran', async () => {
  const lost = (id: string) => act(id, ...ANSWER, { values: { 'Short Title': 'Which name', 'answer text': 'Gurita.' } });
  await begin(row(ALPHA, lost('a1')));
  await until(() => states().a1 === 'notRecorded', 'the only action is passed over');
  await calm();
  assert.deepStrictEqual(notices, []);
  await begin(row(ALPHA, act('a1', ...REVIEW), lost('a2'), lost('a3')));
  await until(() => terminals.length === 1, 'the row started');
  endRun(ALPHA);
  await until(() => states().a3 === 'notRecorded', 'what was left is passed over');
  await calm();
  assert.deepStrictEqual([notices, terminals.length], [[QUEUE_DONE_MESSAGE], 1]);
});

test('a run by hand in a row notifies its end as one outside the queue does, also where it stands among queued ones', async () => {
  const headlessLine = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "opus" --effort high;';
  pane.openMissionWindow(context, ALPHA);
  await begin(row(BETA, act('b1', ...REVIEW)), row(ALPHA, act('a1', ...FINISH, { waitsFor: 'b1' })));
  await until(() => states().b1 === 'running', 'the other row started');
  try {
    stub.window.state.focused = false;
    byHand(ALPHA, [headlessLine]);
    endRun(ALPHA);
    await until(() => rowStates(ALPHA)[0] === 'done', 'the run by hand finished');
    assert.deepStrictEqual(notices, [`${ALPHA}: By hand finished.`]);
    stub.window.state.focused = true;
    byHand(ALPHA, [headlessLine]);
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => rowStates(ALPHA)[1] === 'stopped', 'the next one stopped');
    await calm();
    assert.strictEqual(notices.length, 1, 'not told while its window is the active editor of a focused editor');
  } finally {
    stub.window.state.focused = true;
  }
});

test('each mission or idea that becomes held with no run stopping is told of once, with its cause and a button opening the window, and anew only once it was held no more', async () => {
  const [mission, unmade] = ['mission_theta/', 'ideas/unmade-yet/'];
  await define(mission);
  await define(unmade, PLAIN_IDEA);
  removeAt(mission, 'Drop the mission');
  pressed = OPEN_QUEUE_ACTION;
  revealed.length = 0;
  const gone = `${mission} is held in the queue: Review requirements · ${MISSION_REMOVED}.`;
  const notMade = `${unmade} is held in the queue: Finish mission · ${NOT_PROMOTED}.`;
  try {
    await begin(row(mission, act('z1', ...REVIEW), act('z2', ...FINISH)), row(unmade, act('u1', ...FINISH), act('u2', ...REVIEW_IDEA)), row(BETA, act('b1', ...FINISH, { waitsFor: 'z2' })));
    await until(() => notices.length === 2, 'both rows are told of');
    await calm();
    assert.deepStrictEqual([notices, revealed], [[gone, notMade], ['gurita.queue', 'gurita.queue']], 'one each, and none for what waits for a held node');
  } finally {
    pressed = undefined;
  }
  pane.refreshMissions(context);
  await calm();
  assert.strictEqual(notices.length, 2, 'a further look tells of neither again');

  git('revert', '--no-edit', 'HEAD');
  pane.refreshMissions(context);
  for (const id of ['z1', 'z2']) {
    await until(() => states()[id] === 'running', `the mission stands again, and ${id} started`);
    endRun(mission);
  }
  await until(() => states().z2 === 'done' && states().b1 === 'running', 'what it held is over');
  await calm();
  removeAt(mission, 'Drop the mission again');
  stored.set(canvas.CANVAS_QUEUE_KEY, { ...queue(), nodes: [...queue().nodes, ...row(mission, act('z3', ...REVIEW))] });
  pane.refreshMissions(context);
  await until(() => notices.length === 3, 'held anew it is told of anew');
  assert.deepStrictEqual([notices[2], errors], [gone, []]);
});

test("a hold that began with a stopped run keeps that run's one notification, and one that comes after the user set the row going is told", async () => {
  await stopFirst();
  const stops = [`${ALPHA}: Review requirements stopped at line 2 of 4 (review-mission-requirements).`];
  assert.deepStrictEqual(notices, stops, 'the run alone tells of it');
  choose('a1', 'remove');
  await until(() => notices.length === 3, 'what waited for the removed node is told of');
  assert.deepStrictEqual(notices.slice(1), [ALPHA, BETA].map((at) => `${at} is held in the queue: Finish mission · An action it waits for is no longer in the queue.`));
  await withQuestions(undefined, async () => {
    await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...ANSWER, { values: { 'Short Title': 'Which cache', 'answer text': 'On disk.' } })));
    await until(() => terminals.length === 1, 'the row started');
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'stopped', 'its run stopped');
    await calm();
    assert.deepStrictEqual(notices, [`${ALPHA}: Review requirements stopped.`]);
    choose('a1', 'countAsDone');
    await until(() => notices.length === 2, 'the hold that follows the counted one is a new one');
    assert.strictEqual(notices[1], `${ALPHA} is held in the queue: Answer (Which cache) · The open questions could not be read: open_questions.xml is missing.`);
  });
  await begin();
});

const OUT = path.join(__dirname, '..');
const { CUT_OFF } = require('../canvasUpkeep') as typeof import('../canvasUpkeep');

/**
 * Closes the editor and opens the project again over what `workspaceState` holds: the extension is
 * deactivated, its modules are loaded afresh, so that nothing kept in memory is left, and it is
 * activated. The runs going end with the editor, no close of their terminals told and no end file
 * written. `opening` is called with the fresh live read's module just before the activation.
 */
function reopen(opening?: (fresh: typeof import('../pane')) => void): typeof import('../pane') {
  (context.subscriptions as { dispose(): unknown }[]).splice(0).forEach((each) => each.dispose());
  terminals.length = errors.length = notices.length = 0;
  receivers.clear();
  posts.clear();
  for (const file of Object.keys(require.cache)) {
    if (file.startsWith(OUT + path.sep) && !file.startsWith(__dirname + path.sep)) {
      delete require.cache[file];
    }
  }
  Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
  try {
    const fresh = require('../pane') as typeof import('../pane');
    const activated = require('../extension') as typeof import('../extension');
    opening?.(fresh);
    activated.activate(context);
    return fresh;
  } finally {
    Module._load = load;
  }
}

/** Waits long enough for a start the engine of the reopened extension `fresh` would make to have been made. */
async function calmAgain(fresh: typeof import('../pane')): Promise<void> {
  await fresh.untilReadSettled(context);
  await new Promise((resolve) => setTimeout(resolve, 60));
}

test('on the next opening a run cut off counts as stopped and holds its row and those waiting for it, while what is due starts by itself once the project was read', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW, { waitsFor: 'a1' }), act('b2', ...FINISH)));
  await until(() => terminals.length === 1, 'the first action started');
  const { paused, nodes } = queue();
  const [done, waiting] = [act('i1', ...REVIEW_IDEA, { state: 'done' }), act('i2', ...REVIEW_IDEA)];
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused, nodes: [...nodes, ...row(IDEAS[0], done, waiting), ...row(IDEAS[1], act('j1', ...REVIEW_IDEA, { waitsFor: 'i1' }))] });

  const reads: string[] = [];
  const { createTerminal } = stub.window;
  let fresh: typeof import('../pane') | undefined;
  stub.window.createTerminal = (options) => {
    reads.push(fresh?.sessionRead().state ?? 'none');
    return createTerminal(options);
  };
  try {
    fresh = reopen();
    assert.deepStrictEqual(states(), { a1: 'stopped', a2: 'waiting', b1: 'waiting', b2: 'waiting', i1: 'done', i2: 'waiting', j1: 'waiting' }, 'the run is marked by the activation itself');
    assert.deepStrictEqual([terminals.length, fresh.sessionRead().state], [0, 'pending'], 'nothing starts before the project was read');
    await until(() => terminals.length === 2, 'both due actions started, with no view shown and no command run');
    await calmAgain(fresh);
  } finally {
    stub.window.createTerminal = createTerminal;
  }
  assert.deepStrictEqual(reads, ['read', 'read']);
  assert.deepStrictEqual(states(), { a1: 'stopped', a2: 'waiting', b1: 'waiting', b2: 'waiting', i1: 'done', i2: 'running', j1: 'running' });
  assert.deepStrictEqual([receivers.has('gurita.queue'), errors], [false, []], 'the window stays closed');

  assert.strictEqual(nodeOf('a1')?.note, CUT_OFF);
  choose('a1', 'runAgain');
  await until(() => states().a1 === 'running', 'the user set it going again');
  endRun(ALPHA);
  await until(() => states().a2 === 'running' && states().b1 === 'running', 'what it held goes on');
  assert.strictEqual(nodeOf('a1')?.note, undefined);
});

test('a run cut off after its work had landed is not judged by its commits, and counting it as done lets its row go on', async () => {
  const finished = 'mission_cut-off/';
  fs.cpSync(path.join(root, ALPHA), path.join(root, finished), { recursive: true });
  git('add', finished);
  git('commit', '-q', '-m', `Define ${finished}`);
  removeAt(finished, `Mission-finish: ${finished}\n\nCut off\n\n- It was built.`);
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: [row(finished, act('f1', ...FINISH, { state: 'running' })), row(ALPHA, act('a1', ...REVIEW, { waitsFor: 'f1' }))].flat() });
  for (let opening = 0; opening < 2; opening++) {
    const fresh = reopen();
    await calmAgain(fresh);
    assert.deepStrictEqual([states(), terminals.length], [{ f1: 'stopped', a1: 'waiting' }, 0], 'nor is it run again by itself, however often the project is opened');
  }
  choose('f1', 'countAsDone');
  await until(() => states().a1 === 'running', 'the row that waited for it started');
  assert.deepStrictEqual([states().f1, errors], ['done', []]);
});

test('a queue left paused stays paused on the next opening, its runs cut off marked, and goes on once it is resumed', async () => {
  lay(row(ALPHA, act('a1', ...REVIEW, { state: 'running' }), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)));
  const fresh = reopen();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.strictEqual(fresh.liveReadStarted(), false, 'with nothing to start the project is not read for it');
  await calmAgain(fresh);
  assert.deepStrictEqual([queue().paused, states(), terminals.length], [true, { a1: 'stopped', a2: 'waiting', b1: 'waiting' }, 0]);
  setPaused(false);
  await until(() => states().b1 === 'running', 'the row not cut off went on');
  assert.deepStrictEqual([states().a1, states().a2, errors], ['stopped', 'waiting', []]);
});

test('a run cut off whose mark cannot be kept is told, and its row stays held all the same', async () => {
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: [row(ALPHA, act('a1', ...REVIEW, { state: 'running' }), act('a2', ...FINISH))].flat() });
  failing = true;
  try {
    const fresh = reopen();
    await calmAgain(fresh);
  } finally {
    failing = false;
  }
  assert.deepStrictEqual([errors, states(), terminals.length], [['The queue could not be kept: the disk is full'], { a1: 'running', a2: 'waiting' }, 0]);
});

test('rows found held together as the project is opened share one notification, and no later opening repeats it, also from under a pause', async () => {
  const gone = 'mission_iota/';
  fs.cpSync(path.join(root, ALPHA), path.join(root, gone), { recursive: true });
  git('add', gone);
  git('commit', '-q', '-m', `Define ${gone}`);
  removeAt(gone, 'Drop the mission');
  const rows = [
    row(ALPHA, act('a1', ...REVIEW, { state: 'running' }), act('a2', ...FINISH)),
    row(gone, act('g1', ...REVIEW)),
    row(BETA, act('b1', ...FINISH, { waitsFor: 'removed' })),
    // A run that stopped before the editor closed told of itself.
    row(IDEAS[0], act('i1', ...REVIEW_IDEA, { state: 'stopped', told: true })),
    row(IDEAS[1], act('j1', ...REVIEW_IDEA, { waitsFor: 'a2' })),
  ];
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: rows.flat() });
  await calmAgain(reopen());
  await until(() => notices.length > 0, 'the held rows are told of');
  const held = [`${ALPHA}: Review requirements · ${CUT_OFF}`, `${gone}: Review requirements · ${MISSION_REMOVED}`, `${BETA}: Finish mission · An action it waits for is no longer in the queue`];
  assert.deepStrictEqual([notices, errors], [[`3 missions or ideas are held in the queue. ${held.join('; ')}.`], []]);
  assert.deepStrictEqual(queue().nodes.map((each) => each.told), [true, undefined, true, true, true, undefined]);

  await calmAgain(reopen());
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.deepStrictEqual(notices, [], 'the next opening repeats nothing');

  stored.set(canvas.CANVAS_QUEUE_KEY, { ...queue(), paused: true });
  const fresh = reopen();
  await calmAgain(fresh);
  setPaused(false);
  await until(() => cause('g1') === MISSION_REMOVED, 'the cause is found again as the queue is resumed');
  await calmAgain(fresh);
  assert.deepStrictEqual([notices, terminals.length], [[], 0], 'nor does resuming a queue opened under a pause');

  choose('a1', 'runAgain');
  await until(() => states().a1 === 'running', 'the user set the row cut off going');
  await calmAgain(reopen());
  await until(() => notices.length > 0, 'its run cut off again is a new hold');
  assert.deepStrictEqual(notices, [`${ALPHA} is held in the queue: Review requirements · ${CUT_OFF}.`]);
});
