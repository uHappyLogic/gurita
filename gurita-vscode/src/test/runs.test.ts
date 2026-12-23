import { test } from 'node:test';
import * as assert from 'node:assert';
// The run path against a stub of the `vscode` module, standing in for the editor: the terminals it
// creates, the terminal-close event, the notifications, and the `gurita` settings, and a stub of
// `node:child_process` standing in for `open`, the opener a send to Claude Desktop calls.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { COLOURS_KEY } from '../colours';
import { ICONS_KEY } from '../icons';
import { rewriteHarness } from '../lineValues';
import { isHeadless, parseShippedRecipes } from '../recipes';
import { FakeServer, SERVER_ID } from './fakeServer';
import { takeStepSessionFile } from './stepSessionFile';

const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

interface StubTerminal {
  name: string;
  shown: number;
  args?: string[];
  env?: Record<string, string>;
  /** The end file the runner was handed, taken out of `args`, for a run of a mission. */
  endFile?: string;
  /** The progress file the runner was handed directly after its end file, taken out of `args`, for a run of a connected project's mission. */
  progressFile?: string;
  /** The session name and id file the runner was handed as `--remote-control` directly after its progress file, taken out of `args`, for a connected project's chain or task run. */
  remoteControl?: { name: string; file: string };
  /** The end-session request file the runner was handed as `--end-session-file` directly after the Remote Control input, taken out of `args`, for a connected project's task run. */
  endSessionFile?: string;
  /** Why the terminal closed, set as it closes (`closeFor`). */
  exitStatus?: { code: number | undefined; reason: number };
  /** The session file the runner was handed as `--session-file` after those, taken out of `args`, for a chain or an Auto-assign run of a mission or an idea. */
  stepSessionFile?: string;
  /** How many times the terminal was disposed of. */
  disposed?: number;
  /** The icon options the terminal was created with, each left out where none was given. */
  icon: { iconPath?: StubThemeIcon; color?: StubThemeColor };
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

/**
 * The runner arguments `args` the stub's editor was handed without the `--end-file` the extension
 * hands every run of a mission directly after the command and its `--close-when-finished`, and that
 * file, asserting it is `end` in a directory of its own opening `gurita-end-` under the system's
 * temporary directory, not yet written as the run starts; `args` unchanged and no file when there is none.
 */
function takeEndFile(args: readonly string[]): { args: string[]; endFile?: string; progressFile?: string; remoteControl?: { name: string; file: string }; endSessionFile?: string } {
  const at = args.indexOf('--end-file');
  if (args.indexOf('--end-session-file') >= 0) {
    assert.strictEqual(args.indexOf('--end-session-file'), at + 7, 'the end-session request file is handed only directly after the Remote Control input');
  }
  if (at < 0) {
    assert.strictEqual(args.indexOf('--progress-file'), -1, 'no progress file is handed without an end file');
    assert.strictEqual(args.indexOf('--remote-control'), -1, 'no Remote Control input is handed without an end file');
    return { args: [...args] };
  }
  assert.ok(at === 2 || (at === 3 && args[2] === '--close-when-finished'), 'the end file is handed directly after the command');
  const file = args[at + 1];
  assert.strictEqual(path.basename(file), 'end');
  assert.ok(path.basename(path.dirname(file)).startsWith('gurita-end-'), `${file} stands in a directory of its own`);
  assert.strictEqual(path.dirname(path.dirname(file)), os.tmpdir(), `${file} stands under the temporary directory`);
  assert.strictEqual(fs.existsSync(file), false, 'the run has not ended as it starts');
  if (args[at + 2] === '--progress-file') {
    const progress = args[at + 3];
    assert.strictEqual(progress, path.join(path.dirname(file), 'progress'), 'the progress file stands beside the end file');
    assert.strictEqual(fs.existsSync(progress), false);
    if (args[at + 4] === '--remote-control') {
      const remoteControl = { name: args[at + 5], file: args[at + 6] };
      assert.strictEqual(remoteControl.file, path.join(path.dirname(file), 'remote-id'), 'the id file stands beside the end file');
      assert.strictEqual(fs.existsSync(remoteControl.file), false);
      assert.ok(['chain', 'loop'].includes(args[1]), 'only a chain and the task run take the Remote Control input');
      if (args[at + 7] === '--end-session-file') {
        const endSessionFile = args[at + 8];
        assert.strictEqual(args[1], 'loop', 'only the task run takes the end-session request file');
        assert.strictEqual(endSessionFile, path.join(path.dirname(file), 'end-session'), 'the end-session request file stands beside the end file');
        assert.strictEqual(fs.existsSync(endSessionFile), false, 'no request stands as the run starts');
        return { args: [...args.slice(0, at), ...args.slice(at + 9)], endFile: file, progressFile: progress, remoteControl, endSessionFile };
      }
      return { args: [...args.slice(0, at), ...args.slice(at + 7)], endFile: file, progressFile: progress, remoteControl };
    }
    assert.strictEqual(args.indexOf('--remote-control'), -1, 'the Remote Control input is handed only directly after the progress file');
    return { args: [...args.slice(0, at), ...args.slice(at + 4)], endFile: file, progressFile: progress };
  }
  assert.strictEqual(args.indexOf('--progress-file'), -1, 'a progress file is handed only directly after the end file');
  assert.strictEqual(args.indexOf('--remote-control'), -1, 'no Remote Control input is handed without a progress file');
  return { args: [...args.slice(0, at), ...args.slice(at + 2)], endFile: file };
}

/** The `gurita` settings the stub answers with, a key absent standing for a setting left unset. */
const settings: Record<string, unknown> = {};

const created: StubTerminal[] = [];
const notifications: string[] = [];
/** The buttons each information notification offered, in the order of `notifications`. */
const notificationItems: string[][] = [];
/**
 * What the stub's editor stands for beside the terminals for a run's end notification: whether its
 * window is focused, the button the person clicks on the next information notification, none
 * dismissing it, and, through the `notice` listener, the live missions' titles by path, the
 * missions whose window is the active editor, and every mission whose window was opened.
 */
const editor: { focused: boolean; choose: string | undefined; titles: Record<string, string>; active: Set<string>; opened: string[] } = {
  focused: true,
  choose: undefined,
  titles: {},
  active: new Set(),
  opened: [],
};
/** The same, through the `ideaNotice` listener, for the ideas: their titles by path, those whose window is active, and those whose window was opened. */
const ideaEditor: { titles: Record<string, string>; active: Set<string>; opened: string[] } = { titles: {}, active: new Set(), opened: [] };
const errors: string[] = [];

/** Every call the stubbed opener received, and the error and standard error its next call fails with, or none. */
const opened: { file: string; args: string[] }[] = [];
let failOpen: { error: Error; stderr: string } | undefined;
const childProcess = {
  execFile(file: string, args: string[], callback: (error: Error | null, stdout: string, stderr: string) => void): void {
    opened.push({ file, args: [...args] });
    const failure = failOpen;
    setImmediate(() => (failure === undefined ? callback(null, '', '') : callback(failure.error, '', failure.stderr)));
  },
};
let closeListener: ((terminal: StubTerminal) => void) | undefined;

/** The editor's reasons for a terminal's close. */
const EXIT_REASONS = { Unknown: 0, Shutdown: 1, Process: 2, User: 3, Extension: 4 };

const stub = {
  TerminalExitReason: EXIT_REASONS,
  ThemeIcon: StubThemeIcon,
  ThemeColor: StubThemeColor,
  window: {
    createTerminal(options: { name: string; shellArgs?: string[]; env?: Record<string, string>; iconPath?: StubThemeIcon; color?: StubThemeColor }): StubTerminal {
      const handed = takeEndFile(options.shellArgs ?? []);
      const stepped = takeStepSessionFile(handed.args, handed.endFile !== undefined);
      const terminal = { name: options.name, shown: 0, args: stepped.args, stepSessionFile: stepped.stepSessionFile, endFile: handed.endFile, progressFile: handed.progressFile, remoteControl: handed.remoteControl, endSessionFile: handed.endSessionFile, env: { ...(options.env ?? {}) }, icon: { ...('iconPath' in options ? { iconPath: options.iconPath } : {}), ...('color' in options ? { color: options.color } : {}) }, disposed: 0, show(): void {}, dispose(): void {} };
      terminal.show = () => {
        terminal.shown += 1;
      };
      terminal.dispose = () => {
        terminal.disposed += 1;
      };
      created.push(terminal);
      return terminal;
    },
    onDidCloseTerminal(listener: (terminal: StubTerminal) => void): { dispose(): void } {
      closeListener = listener;
      return { dispose(): void {} };
    },
    showInformationMessage(message: string, ...items: string[]): Promise<string | undefined> {
      notifications.push(message);
      notificationItems.push(items);
      const chosen = editor.choose;
      editor.choose = undefined;
      return Promise.resolve(chosen);
    },
    state: {
      get focused(): boolean {
        return editor.focused;
      },
    },
    showErrorMessage(message: string): Promise<undefined> {
      errors.push(message);
      return Promise.resolve(undefined);
    },
  },
  workspace: {
    getConfiguration(section: string): { get(key: string, fallback?: unknown): unknown } {
      assert.strictEqual(section, 'gurita');
      return { get: (key: string, fallback?: unknown) => (key in settings ? settings[key] : fallback) };
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) =>
  request === 'vscode' ? stub : request === 'node:child_process' ? childProcess : load(request, parent, isMain);
const runs = require('../runs') as typeof import('../runs');
Module._load = load;
const { FINISHED_POLL_MS } = require('../desktop') as typeof import('../desktop');

/** The project's `workspaceState`, by key, read by every run for the colour kept for what it runs under. */
const storage = new Map<string, unknown>();

const context = {
  subscriptions: [] as unknown[],
  workspaceState: {
    get: (key: string) => storage.get(key),
    update: (key: string, value: unknown) => (storage.set(key, value), Promise.resolve()),
  },
  asAbsolutePath: (file: string) => `/extension/${file}`,
} as unknown as import('vscode').ExtensionContext;

const events: string[] = [];
/** What each mission's run told as a task of it began to wait for the person or waited no more: the missions with such a task then. */
const waitsTold: string[][] = [];
/** The steps the recipes the stage listener knows declare, by name; any other declares none. */
const STAGES: Record<string, import('../workflow').WorkflowStep> = {
  'Review requirements': 'first-review',
  'Derive tasks': 'derive',
  'Derive and complete tasks': 'derive',
  'Complete tasks': 'execute',
};
/**
 * The git the stubbed history reads: the HEAD it names as a run starts, undefined, as for every test
 * not about a run's report, reading as git not read, and how many questions each read of the
 * answers since a HEAD counts, with every read of it noted.
 */
const history: {
  head: string | undefined;
  heads: string[];
  answered: number | undefined;
  reads: { root: string; mission: string; since: string }[];
} = { head: undefined, heads: [], answered: undefined, reads: [] };
/**
 * What the stubbed `report` listener answers and is told: whether the project is connected to
 * Discord, a check that throws when `fails` holds, and each report, or, when `to` is set, the
 * listener every report is handed on to instead.
 */
const reporting: {
  connected: boolean;
  fails: boolean;
  told: string[];
  to?: Omit<import('../runs').RunReporting, 'connected'>;
} = { connected: false, fails: false, told: [] };
/** What the `runs` listener was told, in order, each start and end with the run it was told of. */
const subjectsTold: { told: 'started' | 'ended'; run: import('../runs').SubjectRun; end?: import('../runs').SubjectRunEnd; running: boolean }[] = [];
runs.registerRuns(context, {
  runs: {
    started: (run) => void subjectsTold.push({ told: 'started', run, running: holdsSubject(run) }),
    ended: (run, end) => void subjectsTold.push({ told: 'ended', run, end, running: holdsSubject(run) }),
  },
  report: {
    connected: () => {
      if (reporting.fails) {
        throw new Error('the store could not be read');
      }
      return reporting.connected;
    },
    started: (run) => (reporting.to === undefined ? void reporting.told.push(`started ${JSON.stringify(run)}`) : reporting.to.started(run)),
    progressed: (run, progress) =>
      reporting.to === undefined ? void reporting.told.push(`progressed ${run.recipe} ${JSON.stringify(progress)}`) : reporting.to.progressed(run, progress),
    ended: (run, ending) =>
      reporting.to === undefined ? void reporting.told.push(`ended ${run.recipe} ${JSON.stringify(ending)}`) : reporting.to.ended(run, ending),
    taskStarted: (run, task) =>
      reporting.to === undefined ? void reporting.told.push(`task ${run.recipe} ${JSON.stringify(task)}`) : reporting.to.taskStarted?.(run, task),
    taskReopened: (run, reopened) =>
      reporting.to === undefined ? void reporting.told.push(`reopened ${run.recipe} ${JSON.stringify(reopened)}`) : reporting.to.taskReopened?.(run, reopened),
    partStarted: (run, part) => (reporting.to === undefined ? void reporting.told.push(`part ${run.recipe} ${part}`) : reporting.to.partStarted?.(run, part)),
    sessionOpened: (run, session) =>
      reporting.to === undefined ? void reporting.told.push(`session opened ${run.recipe} ${JSON.stringify(session)}`) : reporting.to.sessionOpened?.(run, session),
    sessionLinked: (run, session, id) =>
      reporting.to === undefined ? void reporting.told.push(`session linked ${run.recipe} ${session.name} ${id}`) : reporting.to.sessionLinked?.(run, session, id),
    sessionLeft: (run, session) =>
      reporting.to === undefined ? void reporting.told.push(`session left ${run.recipe} ${session.name}`) : reporting.to.sessionLeft?.(run, session),
  },
  started: () => events.push(`started ${runs.runningMissions().join(',')}`),
  ended: () => events.push(`ended ${runs.runningMissions().join(',')}`),
  waiting: () => void waitsTold.push(runs.missionsWithWaitingTask()),
  stage: (recipe) => STAGES[recipe],
  history: {
    head: (root) => {
      history.heads.push(root);
      return Promise.resolve(history.head);
    },
    answers: (root, mission, since) => {
      history.reads.push({ root, mission, since });
      return Promise.resolve(history.answered);
    },
  },
  notice: {
    title: (mission) => editor.titles[mission],
    active: (mission) => editor.active.has(mission),
    open: (mission) => void editor.opened.push(mission),
  },
  ideaNotice: {
    title: (idea) => ideaEditor.titles[idea],
    active: (idea) => ideaEditor.active.has(idea),
    open: (idea) => void ideaEditor.opened.push(idea),
  },
});

function close(terminal: StubTerminal): void {
  assert.ok(closeListener !== undefined);
  closeListener(terminal);
}

/** Closes `terminal` for the reason named, as the editor tells it. */
function closeFor(terminal: StubTerminal, reason: keyof typeof EXIT_REASONS): void {
  terminal.exitStatus = { code: undefined, reason: EXIT_REASONS[reason] };
  close(terminal);
}

/** Whether a run holds the mission or the idea of `run` now. */
function holdsSubject({ subject }: import('../runs').SubjectRun): boolean {
  return typeof subject === 'string' ? runs.runningMissions().includes(subject) : runs.runningIdeas().includes(subject.idea);
}

test("a mission's run is posted as held when it starts and as cleared when its terminal closes", () => {
  events.length = 0;
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  assert.deepStrictEqual(events, ['started lib/mission_alpha/']);
  assert.deepStrictEqual(runs.runningMissions(), ['lib/mission_alpha/']);

  runs.startChain(context, '/project', 'mission_beta/', 'review', ['echo review'], { path: 'mission_beta/' });
  const beta = created[created.length - 1];
  assert.deepStrictEqual(runs.runningMissions(), ['lib/mission_alpha/', 'mission_beta/']);

  close(alpha);
  assert.deepStrictEqual(events, ['started lib/mission_alpha/', 'started lib/mission_alpha/,mission_beta/', 'ended mission_beta/']);
  assert.deepStrictEqual(runs.runningMissions(), ['mission_beta/']);
  close(beta);
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test("a mission's run is noted, from its start until its terminal closes, with the step the stage listener gives for the action it is started as", () => {
  const seen: (string | undefined)[] = [];
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'Review requirements', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  seen.push(runs.runningStage('lib/mission_alpha/'));
  runs.startChain(context, '/project', 'mission_beta/', 'review', ['echo review'], { path: 'mission_beta/' });
  const beta = created[created.length - 1];
  assert.strictEqual(runs.runningStage('mission_beta/'), undefined, 'an action whose recipe declares no step is noted with none');
  runs.startChain(context, '/project', undefined, 'Review requirements', ['echo define'], { 'idea path': 'ideas/alpha/' });
  const starting = created[created.length - 1];
  assert.deepStrictEqual(seen, ['first-review']);
  close(alpha);
  assert.strictEqual(runs.runningStage('lib/mission_alpha/'), undefined, 'the step goes once the terminal closes');
  close(beta);
  close(starting);
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test("a mission's run is noted beside its terminal with the action it is started as, the variant the click ran, and the moment it started, until its terminal closes", () => {
  const before = Math.floor(Date.now() / 1000);
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'Review requirements', ['echo review'], { path: 'lib/mission_alpha/' }, undefined, 'Opus deep');
  const alpha = created[created.length - 1];
  runs.startChain(context, '/project', 'mission_beta/', 'review', ['echo review'], { path: 'mission_beta/' });
  const beta = created[created.length - 1];
  runs.startChain(context, '/project', undefined, 'New idea', ['echo open'], { 'idea description': 'An idea' });
  const starting = created[created.length - 1];
  const after = Math.floor(Date.now() / 1000);
  const notes = runs.runNotes();
  assert.deepStrictEqual(
    notes.map(({ started, ...rest }) => rest),
    [
      { mission: 'lib/mission_alpha/', recipe: 'Review requirements', variant: 'Opus deep' },
      { mission: 'mission_beta/', recipe: 'review' },
    ],
    'each mission run is noted with its action and the variant the click ran, a run of no mission with none',
  );
  for (const note of notes) {
    assert.ok(note.started >= before && note.started <= after, 'the start is the moment the run started, in whole seconds');
  }
  close(alpha);
  assert.deepStrictEqual(runs.runNotes().map((note) => note.mission), ['mission_beta/'], 'the note goes once its terminal closes');
  close(beta);
  close(starting);
  assert.deepStrictEqual(runs.runNotes(), []);
});

test("a run following another keeps that run's note, its action, variant, and start, even once the terminal it follows has closed", () => {
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'Derive and complete tasks', ['echo derive'], { path: 'lib/mission_alpha/' }, undefined, 'default');
  const chain = created[created.length - 1];
  const [noted] = runs.runNotes();
  close(chain);
  const assign = runs.startAssignRun(context, '/project', 'lib/mission_alpha/', 'Auto-assign', ['assign'], () => false, () => undefined, chain as unknown as import('vscode').Terminal);
  assert.ok(assign !== undefined);
  assert.deepStrictEqual(runs.runNotes(), [noted], "the Auto-assign step keeps the chain's note");
  assert.strictEqual(runs.startTaskRun(context, '/project', 'lib/mission_alpha/', 'Complete tasks', ['loop', 'lib/mission_alpha/'], assign), true);
  const task = created[created.length - 1];
  assert.deepStrictEqual(runs.runNotes(), [noted], "the task run keeps it too, so the action's clock runs on");
  close(assign as unknown as StubTerminal);
  close(task);
  runs.startAssignRun(context, '/project', 'lib/mission_alpha/', 'Auto-assign', ['assign'], () => false, () => undefined);
  const alone = created[created.length - 1];
  assert.deepStrictEqual(
    runs.runNotes().map(({ started, ...rest }) => rest),
    [{ mission: 'lib/mission_alpha/', recipe: 'Auto-assign' }],
    'a run following none is noted afresh, with no variant where the click ran none',
  );
  close(alone);
});

test("the Show terminal control's call brings the mission's run terminal forward, and does nothing for a mission with no run", () => {
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  const shown = alpha.shown;
  assert.strictEqual(runs.bringRunTerminal('lib/mission_alpha/'), true);
  assert.strictEqual(alpha.shown, shown + 1, 'the terminal is shown');
  assert.strictEqual(runs.bringRunTerminal('mission_beta/'), false, 'a mission with no run has no terminal to bring forward');
  close(alpha);
  assert.strictEqual(runs.bringRunTerminal('lib/mission_alpha/'), false, 'nor once its terminal closed');
});

test('a click that reaches the extension while its mission runs is refused, as the fallback', () => {
  notifications.length = 0;
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  const alpha = created[created.length - 1];
  const count = created.length;
  const shown = alpha.shown;
  events.length = 0;
  runs.startChain(context, '/project', 'lib/mission_alpha/', 'review', ['echo review'], { path: 'lib/mission_alpha/' });
  assert.strictEqual(created.length, count);
  assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);
  assert.strictEqual(alpha.shown, shown + 1);
  assert.deepStrictEqual(events, []);
  close(alpha);
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test("a starting row's run holds no mission and is still posted", () => {
  events.length = 0;
  runs.startChain(context, '/project', undefined, 'open', ['echo open'], { 'idea description': 'Talk one through.' });
  const starting = created[created.length - 1];
  assert.deepStrictEqual(events, ['started ']);
  assert.deepStrictEqual(runs.runningMissions(), []);
  close(starting);
  assert.deepStrictEqual(events, ['started ', 'ended ']);
});

test("a closed terminal the extension never started is not the end of a run", () => {
  events.length = 0;
  close({ name: 'another', shown: 0, icon: {} });
  assert.deepStrictEqual(events, []);
});

const DESKTOP_LINE = 'claude-desktop "/gurita:discuss-open-question --mission <path> <Short Title>. <note>"; # interactive';

test('an action of one claude-desktop line is sent to Claude Desktop through open, with its values written in, and no run is tracked', async () => {
  events.length = 0;
  opened.length = 0;
  errors.length = 0;
  notifications.length = 0;
  const count = created.length;
  let closedCalls = 0;
  await runs.startAction(
    context,
    '/my project',
    'lib/mission_alpha/',
    'discuss-open-question',
    [DESKTOP_LINE],
    { path: 'lib/mission_alpha/', 'Short Title': 'Pane Layout', note: 'Keep it short' },
    () => closedCalls++,
  );
  assert.deepStrictEqual(opened, [
    {
      file: 'open',
      args: ['claude://code/new?q=%2Fgurita%3Adiscuss-open-question%20--mission%20lib%2Fmission_alpha%2F%20Pane%20Layout.%20Keep%20it%20short&folder=%2Fmy%20project'],
    },
  ], 'one open child, the link carrying the prompt with its values written in and the root as folder');
  assert.strictEqual(created.length, count, 'no terminal is created, so the runner never sees the line');
  assert.deepStrictEqual(runs.runningMissions(), [], 'no run is held for the mission');
  assert.deepStrictEqual(events, [], 'no run is posted as started');
  assert.deepStrictEqual(errors, [], 'a send that went out shows nothing');
  assert.deepStrictEqual(notifications, []);
  assert.strictEqual(closedCalls, 0);

  // Nothing is held, so a second send for the same mission goes out too.
  await runs.startAction(context, '/my project', 'lib/mission_alpha/', 'discuss-open-question', [DESKTOP_LINE], { path: 'lib/mission_alpha/', 'Short Title': 'Pane Layout', note: '' });
  assert.strictEqual(opened.length, 2);
  assert.strictEqual(
    new URL(opened[1].args[0]).searchParams.get('q'),
    '/gurita:discuss-open-question --mission lib/mission_alpha/ Pane Layout',
    'an empty note is dropped from the prompt',
  );
  assert.strictEqual(created.length, count);
});

test("Finish mission's headless line, picked onto Claude Desktop, is sent to it with the finish prompt and the project root, and no run is tracked", async () => {
  events.length = 0;
  opened.length = 0;
  errors.length = 0;
  notifications.length = 0;
  const count = created.length;
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const finish = shipped.find((recipe) => recipe.name === 'Finish mission')?.variants[0].lines[0] as string;
  assert.ok(isHeadless(finish), 'the shipped Finish mission line is headless');
  const line = rewriteHarness(finish, 'claude-desktop', { models: [], efforts: [] }) as string;
  assert.strictEqual(line, 'claude-desktop "/gurita:finish-mission --mission <path>"; # interactive');
  await runs.startAction(context, '/my project', 'lib/mission_alpha/', 'Finish mission', [line], { path: 'lib/mission_alpha/' });
  assert.deepStrictEqual(opened, [
    { file: 'open', args: ['claude://code/new?q=%2Fgurita%3Afinish-mission%20--mission%20lib%2Fmission_alpha%2F&folder=%2Fmy%20project'] },
  ]);
  assert.strictEqual(new URL(opened[0].args[0]).searchParams.get('q'), '/gurita:finish-mission --mission lib/mission_alpha/');
  assert.strictEqual(created.length, count, 'no terminal is created');
  assert.deepStrictEqual(runs.runningMissions(), []);
  assert.deepStrictEqual(events, []);
  assert.deepStrictEqual(errors, []);
  assert.deepStrictEqual(notifications, []);
});

test('a failed send is shown as one error notification carrying the cause the opener reported, and nothing is checked beforehand', async () => {
  opened.length = 0;
  errors.length = 0;
  const count = created.length;
  failOpen = { error: new Error('Command failed: open claude://code/new'), stderr: 'No application knows how to open URL claude://code/new?q=x.\n' };
  try {
    await runs.startAction(context, '/project', 'mission_beta/', 'Complete tasks', ['claude-desktop "/gurita:complete-all-tasks --mission <path>"; # interactive'], { path: 'mission_beta/' });
  } finally {
    failOpen = undefined;
  }
  assert.strictEqual(opened.length, 1, 'the send is the one call made');
  assert.deepStrictEqual(errors, [
    'The action "Complete tasks" could not be sent to Claude Desktop: No application knows how to open URL claude://code/new?q=x.',
  ]);
  assert.strictEqual(errors[0], runs.desktopSendFailed('Complete tasks', 'No application knows how to open URL claude://code/new?q=x.'));
  assert.strictEqual(created.length, count, 'a failed send starts no run in its place');
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test('every other action starts its chain as before, a Desktop line in a chain of several lines included, and a send for a mission whose run is going is refused', async () => {
  opened.length = 0;
  notifications.length = 0;
  await runs.startAction(context, '/project', 'mission_gamma/', 'review', ['echo review'], { path: 'mission_gamma/' });
  const chain = created[created.length - 1];
  assert.deepStrictEqual(chain.args?.slice(-2), ['--', 'echo review']);
  assert.deepStrictEqual(runs.runningMissions(), ['mission_gamma/']);
  await runs.startAction(context, '/project', 'mission_gamma/', 'discuss-open-question', [DESKTOP_LINE], { path: 'mission_gamma/', 'Short Title': 'x', note: '' });
  assert.deepStrictEqual(opened, [], 'nothing is sent while the mission runs');
  assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);
  close(chain);
  await runs.startAction(context, '/project', 'mission_gamma/', 'two', [DESKTOP_LINE, 'echo after'], { path: 'mission_gamma/', 'Short Title': 'x', note: '' });
  assert.deepStrictEqual(opened, []);
  const two = created[created.length - 1];
  assert.strictEqual(two.args?.[two.args.length - 1], 'echo after');
  close(two);
});

/** The `discuss-open-question` values whose prompt, sent from `DESKTOP_LINE`, is exactly `length` characters long. */
function valuesOfPromptLength(length: number): Record<string, string> {
  const base = '/gurita:discuss-open-question --mission mission_delta/ Pane Layout. ';
  return { path: 'mission_delta/', 'Short Title': 'Pane Layout', note: 'n'.repeat(length - base.length) };
}

test('a prompt at the 14,336 characters Claude Desktop accepts is sent to it as usual, with no notice', async () => {
  opened.length = 0;
  notifications.length = 0;
  errors.length = 0;
  events.length = 0;
  const count = created.length;
  const values = valuesOfPromptLength(14336);
  await runs.startAction(context, '/project', 'mission_delta/', 'discuss-open-question', [DESKTOP_LINE], values);
  assert.strictEqual(opened.length, 1, 'the prompt at the limit goes to Claude Desktop');
  const sent = new URL(opened[0].args[0]).searchParams.get('q');
  assert.strictEqual(sent?.length, 14336);
  assert.strictEqual(sent, `/gurita:discuss-open-question --mission mission_delta/ Pane Layout. ${values.note}`);
  assert.strictEqual(created.length, count, 'no terminal is created');
  assert.deepStrictEqual(runs.runningMissions(), []);
  assert.deepStrictEqual(events, []);
  assert.deepStrictEqual(notifications, [], 'no notice');
  assert.deepStrictEqual(errors, []);
});

test('a prompt past the limit is not sent: the one-line claude chain starts as a tracked run with its values typed, and one notice says it was too long', async () => {
  opened.length = 0;
  notifications.length = 0;
  errors.length = 0;
  events.length = 0;
  const count = created.length;
  const values = valuesOfPromptLength(14337);
  let closedCalls = 0;
  await runs.startAction(context, '/project', 'mission_delta/', 'discuss-open-question', [DESKTOP_LINE], values, () => closedCalls++);
  assert.deepStrictEqual(opened, [], 'nothing is sent to Claude Desktop');
  assert.strictEqual(created.length, count + 1, 'one terminal is created, without asking');
  const terminal = created[created.length - 1];
  assert.deepStrictEqual(terminal.args, [
    '/extension/runner.py',
    'chain',
    '--close-when-finished',
    '--',
    'claude "/gurita:discuss-open-question --mission ${GURITA_PATH} ${GURITA_SHORT_TITLE}. ${GURITA_NOTE}"; # interactive',
  ], 'an ordinary one-line chain of the Desktop line opening with claude, built as every run line is');
  assert.deepStrictEqual(terminal.env, {
    GURITA_PATH: 'mission_delta/',
    GURITA_SHORT_TITLE: 'Pane Layout',
    GURITA_NOTE: values.note,
  }, 'the values are typed, set in the terminal environment');
  assert.strictEqual(terminal.name, 'Gurita: discuss-open-question (mission_delta/)');
  assert.deepStrictEqual(runs.runningMissions(), ['mission_delta/'], 'the run is tracked for its mission');
  assert.deepStrictEqual(events, ['started mission_delta/']);
  assert.deepStrictEqual(notifications, [runs.desktopPromptTooLong('discuss-open-question', 14337)], 'one notice');
  assert.strictEqual(
    notifications[0],
    'The prompt of the action "discuss-open-question" is too long for Claude Desktop (14,337 characters, past its limit of 14,336), so it runs in a terminal instead.',
  );
  assert.deepStrictEqual(errors, []);
  close(terminal);
  assert.strictEqual(closedCalls, 1, "the starter's close callback is called as for any run");
  assert.deepStrictEqual(runs.runningMissions(), []);
});

/** Waits until `condition` holds, failing with `message` after two seconds. */
async function until(condition: () => boolean, message: string): Promise<void> {
  const deadline = Date.now() + 2000;
  while (!condition()) {
    if (Date.now() > deadline) {
      assert.fail(message);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** Waits a few of the finished file's poll intervals, for a check that nothing happens. */
function pollsPass(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 4 * FINISHED_POLL_MS));
}

const EARLIER = 'claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --model "fable" --effort high;';
const CHAIN_LAST = 'claude-desktop "/gurita:complete-all-tasks --mission <path>"; # interactive';

/** The finished file a chain's runner was told to write, read from its terminal's arguments. */
function finishedFileOf(terminal: StubTerminal): string {
  const args = terminal.args ?? [];
  const at = args.indexOf('--finished-file');
  assert.ok(at >= 0, 'the runner is told to write a finished file');
  return args[at + 1];
}

test("a chain ending in a claude-desktop line runs its earlier lines as a tracked run and sends the last line as soon as they finished, before the terminal closes", async () => {
  opened.length = 0;
  errors.length = 0;
  notifications.length = 0;
  events.length = 0;
  let closedCalls = 0;
  const count = created.length;
  await runs.startAction(context, '/my project', 'lib/mission_alpha/', 'Derive and complete tasks', [EARLIER, EARLIER, CHAIN_LAST], { path: 'lib/mission_alpha/' }, () => closedCalls++);
  assert.strictEqual(created.length, count + 1, 'one terminal runs the earlier lines');
  const terminal = created[created.length - 1];
  const file = finishedFileOf(terminal);
  assert.deepStrictEqual(terminal.args, [
    '/extension/runner.py',
    'chain',
    '--close-when-finished',
    '--finished-file',
    file,
    '--',
    'claude -p "/gurita:answer-all-open-questions-with-recommendation --mission ${GURITA_PATH}" --model "fable" --effort high;',
    'claude -p "/gurita:answer-all-open-questions-with-recommendation --mission ${GURITA_PATH}" --model "fable" --effort high;',
  ], 'the earlier lines alone, built as every run line is; the runner never sees the Desktop word');
  assert.ok(!(terminal.args ?? []).some((arg) => arg.includes('claude-desktop')));
  assert.deepStrictEqual(terminal.env, { GURITA_PATH: 'lib/mission_alpha/' });
  assert.strictEqual(terminal.name, 'Gurita: Derive and complete tasks (lib/mission_alpha/)');
  assert.deepStrictEqual(runs.runningMissions(), ['lib/mission_alpha/'], 'an ordinary tracked run');
  assert.deepStrictEqual(events, ['started lib/mission_alpha/']);
  assert.ok(fs.existsSync(path.dirname(file)) && !fs.existsSync(file), 'the finished file is not written yet');
  await pollsPass();
  assert.deepStrictEqual(opened, [], 'nothing is sent while the earlier lines run');

  // The runner writes the file once the earlier lines all finished; the terminal stays open.
  fs.writeFileSync(file, '');
  await until(() => opened.length === 1, 'the last line is sent once the earlier lines finished');
  assert.deepStrictEqual(opened, [
    { file: 'open', args: ['claude://code/new?q=%2Fgurita%3Acomplete-all-tasks%20--mission%20lib%2Fmission_alpha%2F&folder=%2Fmy%20project'] },
  ], 'the prompt with its values written in and the project root as folder');
  assert.deepStrictEqual(runs.runningMissions(), ['lib/mission_alpha/'], 'sent without waiting for the terminal to close');
  assert.strictEqual(closedCalls, 0);
  await until(() => !fs.existsSync(path.dirname(file)), "the signal's directory is taken away once read");
  assert.deepStrictEqual(errors, [], 'a send that went out shows nothing');
  assert.deepStrictEqual(notifications, []);

  close(terminal);
  await pollsPass();
  assert.strictEqual(opened.length, 1, 'the close sends nothing more');
  assert.strictEqual(closedCalls, 1, "the starter's close callback is called as for any run");
  assert.deepStrictEqual(runs.runningMissions(), []);
  assert.deepStrictEqual(events, ['started lib/mission_alpha/', 'ended ']);
});

test('a chain whose earlier lines stopped writes no finished file and sends nothing, its terminal closing as any run does', async () => {
  opened.length = 0;
  errors.length = 0;
  let closedCalls = 0;
  await runs.startAction(context, '/project', 'mission_beta/', 'Derive tasks', [EARLIER, CHAIN_LAST], { path: 'mission_beta/' }, () => closedCalls++);
  const terminal = created[created.length - 1];
  const file = finishedFileOf(terminal);
  assert.deepStrictEqual(terminal.args?.slice(-2), ['--', 'claude -p "/gurita:answer-all-open-questions-with-recommendation --mission ${GURITA_PATH}" --model "fable" --effort high;']);
  await pollsPass();
  close(terminal);
  await pollsPass();
  assert.deepStrictEqual(opened, [], 'nothing is sent to Claude Desktop');
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(closedCalls, 1);
  assert.strictEqual(fs.existsSync(path.dirname(file)), false, "the signal's directory is taken away at the close");
  assert.deepStrictEqual(runs.runningMissions(), []);
});

test('a chain that finished and closed its terminal by itself before the file was looked for is sent once, at the close', async () => {
  opened.length = 0;
  await runs.startAction(context, '/project', 'mission_beta/', 'Derive tasks', [EARLIER, CHAIN_LAST], { path: 'mission_beta/' });
  const terminal = created[created.length - 1];
  fs.writeFileSync(finishedFileOf(terminal), '');
  close(terminal);
  await until(() => opened.length === 1, 'the close finds the finished file and sends');
  await pollsPass();
  assert.strictEqual(opened.length, 1, 'sent exactly once');
  assert.strictEqual(new URL(opened[0].args[0]).searchParams.get('q'), '/gurita:complete-all-tasks --mission mission_beta/');
});

test("a chain's failed send is shown as the one error notification, and its run is left as it stands", async () => {
  opened.length = 0;
  errors.length = 0;
  failOpen = { error: new Error('Command failed: open'), stderr: 'No application knows how to open URL claude://code/new.\n' };
  try {
    await runs.startAction(context, '/project', 'mission_beta/', 'Derive tasks', [EARLIER, CHAIN_LAST], { path: 'mission_beta/' });
    const terminal = created[created.length - 1];
    fs.writeFileSync(finishedFileOf(terminal), '');
    await until(() => errors.length === 1, 'the failed send is shown');
    assert.deepStrictEqual(errors, [runs.desktopSendFailed('Derive tasks', 'No application knows how to open URL claude://code/new.')]);
    assert.strictEqual(opened.length, 1, 'the send is the one call made');
    assert.deepStrictEqual(runs.runningMissions(), ['mission_beta/'], 'the earlier lines\' run is still tracked until its terminal closes');
    close(terminal);
  } finally {
    failOpen = undefined;
  }
});

test("a chain whose last-line prompt is past the limit runs whole in the terminal, its last line as an interactive claude line, with one notice and no finished file", async () => {
  opened.length = 0;
  notifications.length = 0;
  const values = valuesOfPromptLength(14337);
  await runs.startAction(context, '/project', 'mission_delta/', 'two', ['echo first', DESKTOP_LINE], values);
  const terminal = created[created.length - 1];
  assert.deepStrictEqual(terminal.args, [
    '/extension/runner.py',
    'chain',
    '--close-when-finished',
    '--',
    'echo first',
    'claude "/gurita:discuss-open-question --mission ${GURITA_PATH} ${GURITA_SHORT_TITLE}. ${GURITA_NOTE}"; # interactive',
  ]);
  assert.deepStrictEqual(notifications, [runs.desktopPromptTooLong('two', 14337)]);
  assert.deepStrictEqual(runs.runningMissions(), ['mission_delta/']);
  close(terminal);
  await pollsPass();
  assert.deepStrictEqual(opened, [], 'nothing is sent to Claude Desktop');
});

test('a chain ending in a claude-desktop line is refused while its mission runs, as a click is', async () => {
  opened.length = 0;
  notifications.length = 0;
  runs.startChain(context, '/project', 'mission_gamma/', 'review', ['echo review'], { path: 'mission_gamma/' });
  const going = created[created.length - 1];
  const count = created.length;
  await runs.startAction(context, '/project', 'mission_gamma/', 'Derive tasks', [EARLIER, CHAIN_LAST], { path: 'mission_gamma/' });
  assert.strictEqual(created.length, count, 'no terminal is created');
  assert.deepStrictEqual(notifications, [runs.ALREADY_RUNNING]);
  close(going);
  await pollsPass();
  assert.deepStrictEqual(opened, []);
});

test('the runner is told to close a finished run by itself while the auto-close setting is unset or on', () => {
  for (const value of [undefined, true]) {
    if (value === undefined) {
      delete settings[runs.AUTO_CLOSE_SETTING];
    } else {
      settings[runs.AUTO_CLOSE_SETTING] = value;
    }
    runs.startChain(context, '/project', 'mission_gamma/', 'review', ['echo review'], { path: 'mission_gamma/' });
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args, ['/extension/runner.py', 'chain', '--close-when-finished', '--', 'echo review']);
    close(chain);
  }
});

test('with the auto-close setting off the runner is started without the option, so every run waits for a keypress', () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    runs.startChain(context, '/project', undefined, 'open', ['echo open'], { 'idea description': 'Talk one through.' });
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args, ['/extension/runner.py', 'chain', '--', 'echo open']);
    close(chain);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test('the option is written directly after the runner command, the rest of the arguments unchanged', () => {
  assert.deepStrictEqual(runs.runnerArguments(['r.py', 'chain', '--', 'a'], true), ['r.py', 'chain', '--close-when-finished', '--', 'a']);
  assert.deepStrictEqual(runs.runnerArguments(['r.py', 'chain', '--', 'a'], false), ['r.py', 'chain', '--', 'a']);
});

test('the manifest contributes the auto-close setting as a boolean, shipped on', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8')) as {
    contributes: { configuration: { properties: Record<string, { type: string; default: unknown }> } };
  };
  const setting = manifest.contributes.configuration.properties[`gurita.${runs.AUTO_CLOSE_SETTING}`];
  assert.ok(setting !== undefined);
  assert.strictEqual(setting.type, 'boolean');
  assert.strictEqual(setting.default, true);
});

/** Writes the end file the runner was handed for the run of `terminal`, as the runner does on its end, finished or stopped. */
function signal(terminal: StubTerminal, outcome: 'finished' | 'stopped' = 'finished'): void {
  assert.ok(terminal.endFile !== undefined, 'the run was handed an end file');
  fs.writeFileSync(terminal.endFile, JSON.stringify({ outcome, line: null, total: null, skill: null }));
}

test('every run of a mission is handed an end file directly after its command, a chain, a task run, and an assigning run alike, and a run of no mission none', () => {
  assert.deepStrictEqual(runs.withEndFile(['r.py', 'chain', '--', 'a'], 'F'), ['r.py', 'chain', '--end-file', 'F', '--', 'a']);
  assert.deepStrictEqual(
    runs.runnerArguments(runs.withEndFile(['r.py', 'loop', '--mission', 'm/'], 'F'), true),
    ['r.py', 'loop', '--close-when-finished', '--end-file', 'F', '--mission', 'm/'],
  );
  runs.startChain(context, '/project', 'mission_eta/', 'review', ['echo review'], { path: 'mission_eta/' });
  const chain = created[created.length - 1];
  assert.ok(chain.endFile !== undefined, 'a chain of a mission is handed one');
  assert.deepStrictEqual(chain.args, ['/extension/runner.py', 'chain', '--close-when-finished', '--', 'echo review'], 'the rest of its arguments unchanged');
  close(chain);
  assert.strictEqual(fs.existsSync(path.dirname(chain.endFile)), false, "a run closed before its end file stood has the file's directory taken away at the close");
  runs.startTaskRun(context, '/project', 'mission_eta/', 'Complete tasks', ['loop', '--mission', 'mission_eta/']);
  const task = created[created.length - 1];
  assert.ok(task.endFile !== undefined, 'a task run is handed one');
  close(task);
  const assign = runs.startAssignRun(context, '/project', 'mission_eta/', 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
  assert.ok((assign as unknown as StubTerminal).endFile !== undefined, 'an assigning run is handed one');
  close(assign as unknown as StubTerminal);
  runs.startChain(context, '/project', undefined, 'open', ['echo open'], { 'idea description': 'Talk one through.' });
  const starting = created[created.length - 1];
  assert.strictEqual(starting.endFile, undefined, 'a run of no mission is handed none');
  close(starting);
});

test("the moment a run's end file stands its mission is released, its step and note going and `ended` told, while its terminal, still open, is noted as waiting until it closes", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    events.length = 0;
    notifications.length = 0;
    runs.startChain(context, '/project', 'mission_theta/', 'Review requirements', ['echo review'], { path: 'mission_theta/' }, undefined, 'Opus deep');
    const terminal = created[created.length - 1];
    assert.strictEqual(runs.runningStage('mission_theta/'), 'first-review');
    await pollsPass();
    assert.deepStrictEqual(runs.runningMissions(), ['mission_theta/'], 'held while no end file stands');

    signal(terminal, 'stopped');
    await until(() => runs.runningMissions().length === 0, 'the mission is released at the signal');
    assert.deepStrictEqual(events, ['started mission_theta/', 'ended '], '`ended` is told at the signal, the mission already released');
    assert.strictEqual(runs.runningStage('mission_theta/'), undefined, 'its step goes');
    assert.deepStrictEqual(runs.runNotes(), [], 'and its note');
    assert.deepStrictEqual(runs.waitingMissions(), ['mission_theta/'], 'its terminal is noted as waiting');
    assert.strictEqual(terminal.disposed, 0, 'and left open');
    assert.strictEqual(runs.bringRunTerminal('mission_theta/'), false, 'no run goes for the Show terminal control to bring forward');
    assert.strictEqual(runs.refuseWhileRunning('mission_theta/'), false, 'a click is refused no longer');
    assert.deepStrictEqual(notifications, []);
    await until(() => !fs.existsSync(path.dirname(terminal.endFile as string)), "the end file's directory is taken away once read");
    await pollsPass();
    assert.deepStrictEqual(events, ['started mission_theta/', 'ended '], 'the signal is told once');

    close(terminal);
    assert.deepStrictEqual(events, ['started mission_theta/', 'ended ', 'ended '], "the terminal's close is told too");
    assert.deepStrictEqual(runs.waitingMissions(), [], 'ending the waiting');
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test("a task run released at its end file is a task run no longer, its pause request and session file let go then rather than at its terminal's close", async () => {
  runs.startTaskRun(context, '/project', 'mission_iota/', 'Complete tasks', ['loop', '--mission', 'mission_iota/']);
  const task = created[created.length - 1];
  const args = task.args ?? [];
  const pause = args[args.length - 1];
  const sessions = args[args.indexOf('--session-file') + 1];
  assert.deepStrictEqual(runs.taskRunMissions(), ['mission_iota/']);
  assert.strictEqual(runs.setPause('mission_iota/', true), true);
  assert.deepStrictEqual(runs.pausingMissions(), ['mission_iota/']);
  signal(task);
  await until(() => runs.runningMissions().length === 0, 'the task run is released at the signal');
  assert.deepStrictEqual(runs.taskRunMissions(), []);
  assert.deepStrictEqual(runs.pausingMissions(), []);
  assert.strictEqual(fs.existsSync(path.dirname(pause)), false, 'the pause request is taken away');
  assert.strictEqual(fs.existsSync(path.dirname(sessions)), false, 'the session file is taken away after its last read');
  assert.strictEqual(runs.missionTaskInFlight('mission_iota/'), undefined);
  assert.strictEqual(runs.setPause('mission_iota/', true), false, 'a pause has no run left to ask of');
  close(task);
  assert.deepStrictEqual(runs.waitingMissions(), []);
});

test("a new run of a mission whose terminal waits after its end file disposes of that terminal first, ending its run as its close would, and the editor's later close of it changes nothing", async () => {
  runs.startChain(context, '/project', 'mission_kappa/', 'review', ['echo review'], { path: 'mission_kappa/' });
  const waiting = created[created.length - 1];
  runs.startChain(context, '/project', 'mission_lambda/', 'review', ['echo review'], { path: 'mission_lambda/' });
  const other = created[created.length - 1];
  signal(waiting, 'stopped');
  signal(other);
  await until(() => runs.waitingMissions().length === 2, 'both runs are released at their signals');

  events.length = 0;
  notifications.length = 0;
  runs.startChain(context, '/project', 'mission_kappa/', 'review', ['echo again'], { path: 'mission_kappa/' });
  const again = created[created.length - 1];
  assert.notStrictEqual(again, waiting, 'the new run starts, nothing refusing it');
  assert.deepStrictEqual(notifications, []);
  assert.strictEqual(waiting.disposed, 1, "the mission's waiting terminal is disposed of");
  assert.strictEqual(other.disposed, 0, "another mission's is left as it stands");
  assert.deepStrictEqual(events, ['ended ', 'started mission_kappa/'], 'the waiting run ends before the new one starts');
  assert.deepStrictEqual(runs.waitingMissions(), ['mission_lambda/']);
  assert.deepStrictEqual(runs.runningMissions(), ['mission_kappa/']);

  close(waiting);
  assert.deepStrictEqual(events, ['ended ', 'started mission_kappa/'], "the editor's close of the disposed terminal is told nothing more");
  assert.deepStrictEqual(runs.runningMissions(), ['mission_kappa/'], 'and leaves the new run held');
  close(again);
  close(other);
  assert.deepStrictEqual(runs.waitingMissions(), []);
});

test('a run that follows one at its finished or result file takes the note over before that run is released, so its mission is held unbroken from the chain to the task run, and released only at the last end file', async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    events.length = 0;
    let assign: StubTerminal | undefined;
    let keeping = false;
    const held: boolean[] = [];
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    const started = runs.startChainThen(context, '/project', 'mission_mu/', 'Derive and complete tasks', ['echo derive'], { path: 'mission_mu/' }, (chain) => {
      assign = runs.startAssignRun(
        context,
        '/project',
        'mission_mu/',
        'Auto-assign',
        ['assign', '--line', 'x'],
        () => fs.existsSync(result),
        // As Auto-assign's own does: the results are kept, which takes a while, before the task run starts.
        () => {
          keeping = true;
          return pollsPass().then(() => {
            held.push(runs.runningMissions().includes('mission_mu/'));
            keeping = false;
            return runs.startTaskRun(context, '/project', 'mission_mu/', 'Complete tasks', ['loop', '--mission', 'mission_mu/'], assign as unknown as import('vscode').Terminal);
          });
        },
        chain,
      ) as unknown as StubTerminal;
    });
    assert.strictEqual(started, true);
    const chain = created[created.length - 1];
    // The runner writes the finished file and then, at once, its end file.
    fs.writeFileSync(finishedFileOf(chain), '');
    signal(chain);
    await until(() => assign !== undefined, 'the run following the chain starts');
    await pollsPass();
    assert.deepStrictEqual(runs.runningMissions(), ['mission_mu/'], 'the chain is never released, the following run holding the note');
    assert.deepStrictEqual(runs.waitingMissions(), [], 'nor is its terminal noted as waiting');

    const followed = assign as StubTerminal;
    fs.writeFileSync(result, '');
    signal(followed);
    await until(() => keeping, 'the result file is read');
    await until(() => created[created.length - 1] !== followed, 'the task run starts once the results are kept');
    assert.deepStrictEqual(held, [true], 'the mission is still held while the results are kept');
    const task = created[created.length - 1];
    assert.deepStrictEqual(runs.runningMissions(), ['mission_mu/']);
    assert.ok(!events.includes('ended '), 'no end is told between the chain and the task run');

    signal(task);
    await until(() => runs.runningMissions().length === 0, 'the task run is released at its own end file');
    assert.deepStrictEqual(runs.waitingMissions(), ['mission_mu/']);
    for (const terminal of [chain, followed, task]) {
      close(terminal);
    }
    assert.deepStrictEqual(runs.waitingMissions(), []);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

/** Writes the end file the runner was handed for the run of `terminal` as the runner does, with a stopped chain's line, total, and skill. */
function signalEnd(terminal: StubTerminal, document: { outcome: string; line?: number; total?: number; skill?: string }): void {
  assert.ok(terminal.endFile !== undefined, 'the run was handed an end file');
  fs.writeFileSync(terminal.endFile, JSON.stringify({ line: null, total: null, skill: null, ...document }, null, 2));
}

/** Notes the stubbed history's HEAD as `head` and the count it gives as `answered`, its reads cleared. */
function useHistory(head: string | undefined, answered: number | undefined): void {
  history.head = head;
  history.heads.length = 0;
  history.answered = answered;
  history.reads.length = 0;
}

/** The reports of the missions named, the others' left out, since every test's runs leave theirs. */
function reportsOf(...missions: string[]): import('../runs').PostedLastRun[] {
  return runs.lastRunReports().filter((report) => missions.includes(report.mission));
}

/** How many questions the stubbed history counts in the tests of a run's report. */
const ANSWERED = 2;

test("a run ended at its end file is noted as its mission's last run, as its end file says, with the count of the questions answered since the HEAD noted at its start, until the mission's next run starts", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useHistory('1111111111111111111111111111111111111111', ANSWERED);
    runs.startChain(context, '/project', 'mission_nu/', 'Review requirements', ['echo review'], { path: 'mission_nu/' });
    const terminal = created[created.length - 1];
    assert.deepStrictEqual(history.heads, ['/project'], 'HEAD is read from the project root as the run starts');
    history.head = '2222222222222222222222222222222222222222';
    assert.deepStrictEqual(reportsOf('mission_nu/'), [], 'a run going is no last run');
    events.length = 0;
    signalEnd(terminal, { outcome: 'stopped', line: 2, total: 3, skill: 'provide-alternatives-to-all-open-questions' });
    await until(() => runs.runningMissions().length === 0, 'the run is released at its signal');
    assert.deepStrictEqual(history.reads, [{ root: '/project', mission: 'mission_nu/', since: '1111111111111111111111111111111111111111' }], 'the answers are read since the HEAD noted at the start');
    assert.deepStrictEqual(reportsOf('mission_nu/'), [
      { mission: 'mission_nu/', outcome: 'stopped', line: 2, total: 3, skill: 'provide-alternatives-to-all-open-questions', answered: ANSWERED },
    ]);
    assert.deepStrictEqual(events, ['ended '], 'the end is told once, the report already noted');

    close(terminal);
    assert.strictEqual(reportsOf('mission_nu/').length, 1, "the report outlives the terminal's close");
    await pollsPass();
    assert.deepStrictEqual(history.reads.length, 1, 'and the answers are not read again');

    useHistory('3333333333333333333333333333333333333333', 0);
    runs.startChain(context, '/project', 'mission_xi/', 'Review requirements', ['echo review'], { path: 'mission_xi/' });
    const other = created[created.length - 1];
    signalEnd(other, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, "another mission's run is released");
    assert.deepStrictEqual(
      reportsOf('mission_nu/', 'mission_xi/').map((report) => [report.mission, report.outcome, report.answered]),
      [
        ['mission_nu/', 'stopped', ANSWERED],
        ['mission_xi/', 'finished', 0],
      ],
      'each mission keeps its own, a run that answered nothing counting none',
    );
    runs.startChain(context, '/project', 'mission_nu/', 'Review requirements', ['echo again'], { path: 'mission_nu/' });
    const again = created[created.length - 1];
    assert.deepStrictEqual(reportsOf('mission_nu/', 'mission_xi/').map((report) => report.mission), ['mission_xi/'], "the mission's next run clears its report, and only its");
    close(again);
    close(other);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test("a run whose terminal closed before its end file was seen is noted as its file says, and one closed with none standing as stopped, the count of its answers added once read", async () => {
  useHistory('4444444444444444444444444444444444444444', 1);
  runs.startChain(context, '/project', 'mission_omicron/', 'Review requirements', ['echo review'], { path: 'mission_omicron/' });
  const finished = created[created.length - 1];
  events.length = 0;
  // A finished run started with `--close-when-finished` writes its end file and exits at once.
  signalEnd(finished, { outcome: 'finished' });
  close(finished);
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'finished' }], 'noted at the close as its end file says');
  await until(() => reportsOf('mission_omicron/')[0]?.answered !== undefined, 'its answers are added once read');
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'finished', answered: 1 }]);
  assert.deepStrictEqual(events, ['ended ', 'ended '], 'the close is told, then the answers read');
  await pollsPass();
  assert.deepStrictEqual(events, ['ended ', 'ended '], 'and nothing more, the end file not reporting it twice');

  runs.startChain(context, '/project', 'mission_omicron/', 'Review requirements', ['echo review'], { path: 'mission_omicron/' });
  const killed = created[created.length - 1];
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [], 'the next run clears the report');
  close(killed);
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'stopped' }], 'a run killed before its end file stood is noted stopped');
  await until(() => reportsOf('mission_omicron/')[0]?.answered !== undefined, 'its answers are added once read');

  useHistory(undefined, ANSWERED);
  runs.startChain(context, '/project', 'mission_omicron/', 'Review requirements', ['echo review'], { path: 'mission_omicron/' });
  const unread = created[created.length - 1];
  events.length = 0;
  close(unread);
  await pollsPass();
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'stopped' }], 'a HEAD git could not read leaves the answers out');
  assert.deepStrictEqual(history.reads, [], 'and reads none');
  assert.deepStrictEqual(events, ['ended '], 'nothing is told beyond the close');
  useHistory(undefined, undefined);
});

test("the report of Derive and complete tasks is noted once, at the task run's end, with the answers counted since the HEAD noted at its chain's start", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useHistory('5555555555555555555555555555555555555555', ANSWERED);
    let assign: StubTerminal | undefined;
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    runs.startChainThen(context, '/project', 'mission_pi/', 'Derive and complete tasks', ['echo derive'], { path: 'mission_pi/' }, (chain) => {
      assign = runs.startAssignRun(
        context,
        '/project',
        'mission_pi/',
        'Auto-assign',
        ['assign', '--line', 'x'],
        () => fs.existsSync(result),
        () => {
          runs.startTaskRun(context, '/project', 'mission_pi/', 'Complete tasks', ['loop', '--mission', 'mission_pi/'], assign as unknown as import('vscode').Terminal);
        },
        chain,
      ) as unknown as StubTerminal;
    });
    const chain = created[created.length - 1];
    history.head = '6666666666666666666666666666666666666666';
    fs.writeFileSync(finishedFileOf(chain), '');
    signalEnd(chain, { outcome: 'finished' });
    await until(() => assign !== undefined, 'Auto-assign starts');
    fs.writeFileSync(result, '');
    signalEnd(assign as StubTerminal, { outcome: 'finished' });
    await until(() => created[created.length - 1] !== assign, 'the task run starts');
    const task = created[created.length - 1];
    await pollsPass();
    assert.deepStrictEqual(reportsOf('mission_pi/'), [], 'no report is noted between the steps');
    assert.deepStrictEqual(history.heads, ['/project'], 'HEAD is read once, at the chain start');
    signalEnd(task, { outcome: 'stopped' });
    await until(() => reportsOf('mission_pi/').length === 1, "the task run's end notes the report");
    assert.deepStrictEqual(reportsOf('mission_pi/'), [{ mission: 'mission_pi/', outcome: 'stopped', answered: ANSWERED }]);
    assert.deepStrictEqual(history.reads, [{ root: '/project', mission: 'mission_pi/', since: '5555555555555555555555555555555555555555' }]);
    for (const terminal of [chain, assign as StubTerminal, task]) {
      close(terminal);
    }
    assert.strictEqual(reportsOf('mission_pi/').length, 1, 'the closes of its terminals change nothing');
    useHistory(undefined, undefined);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

/** A headless line of the Review requirements chain, and its last line made interactive, as a variant of one's own may hold it. */
const HEADLESS_LINE = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;';
const INTERACTIVE_LINE = 'claude "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh; # interactive';

/** Clears the notifications and sets the editor's state for a run's end notification: the live missions' titles, the active windows, and the focus. */
function useEditor(titles: Record<string, string>, active: string[] = [], focused = true): void {
  notifications.length = 0;
  notificationItems.length = 0;
  editor.titles = titles;
  editor.active = new Set(active);
  editor.focused = focused;
  editor.choose = undefined;
  editor.opened.length = 0;
}

test("a run-end notification's text names the mission, the action, and whether it finished or stopped, for a stopped chain the recipe line of all its lines and that line's skill", () => {
  assert.strictEqual(runs.runEndMessage('Alpha', 'Review requirements', { outcome: 'finished' }), 'Alpha: Review requirements finished.');
  assert.strictEqual(runs.runEndMessage('Alpha', 'Complete tasks', { outcome: 'stopped' }), 'Alpha: Complete tasks stopped.');
  assert.strictEqual(
    runs.runEndMessage('Alpha', 'Review requirements', { outcome: 'stopped', line: 3, total: 4, skill: 'provide-alternatives-to-all-open-questions' }),
    'Alpha: Review requirements stopped at line 3 of 4 (provide-alternatives-to-all-open-questions).',
  );
  assert.strictEqual(runs.runEndMessage('Alpha', 'Shell chain', { outcome: 'stopped', line: 1, total: 2 }), 'Alpha: Shell chain stopped at line 1 of 2.', 'a line invoking no skill names none');
  assert.strictEqual(runs.OPEN_MISSION_ACTION, 'Open mission');
});

test("a run of a live mission holding a headless line notifies its end the moment its end file stands, offering Open mission, whenever the mission's window is not the active editor or VS Code is not focused, and its terminal's later close adds nothing", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    // The window of another mission is active: the run's end is notified, its button opening the mission's window.
    useEditor({ 'mission_rho/': 'Rho mission' }, ['mission_sigma/']);
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE, INTERACTIVE_LINE], { path: 'mission_rho/' }, undefined, 'default');
    const stopped = created[created.length - 1];
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'nothing is notified while the run goes');
    editor.choose = runs.OPEN_MISSION_ACTION;
    signalEnd(stopped, { outcome: 'stopped', line: 2, total: 4, skill: 'review-mission-requirements' });
    await until(() => notifications.length > 0, 'the end is notified at the end file');
    assert.deepStrictEqual(notifications, ['Rho mission: Review requirements stopped at line 2 of 4 (review-mission-requirements).']);
    assert.deepStrictEqual(notificationItems, [[runs.OPEN_MISSION_ACTION]], 'its one button is Open mission');
    assert.deepStrictEqual(stopped.disposed, 0, 'the terminal still waits on its keypress');
    await until(() => editor.opened.length > 0, 'the click opens the window');
    assert.deepStrictEqual(editor.opened, ['mission_rho/'], "Open mission opens the run's mission's window");
    close(stopped);
    await pollsPass();
    assert.strictEqual(notifications.length, 1, "the terminal's later close adds no second notification");

    // The mission's own window active in a focused VS Code: nothing is notified.
    useEditor({ 'mission_rho/': 'Rho mission' }, ['mission_rho/']);
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_rho/' });
    const watched = created[created.length - 1];
    signalEnd(watched, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, 'the run ends at its signal');
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'the person is plausibly looking at the mission page');
    close(watched);

    // The mission's own window active while VS Code is not focused: notified.
    useEditor({ 'mission_rho/': 'Rho mission' }, ['mission_rho/'], false);
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_rho/' });
    const unfocused = created[created.length - 1];
    signalEnd(unfocused, { outcome: 'finished' });
    await until(() => notifications.length > 0, 'the end is notified while VS Code is not focused');
    assert.deepStrictEqual(notifications, ['Rho mission: Review requirements finished.']);
    close(unfocused);
    assert.deepStrictEqual(editor.opened, [], 'a notification dismissed opens nothing');

    // No mission window active at all in a focused VS Code: notified.
    useEditor({ 'mission_rho/': 'Rho mission' });
    runs.startChain(context, '/project', 'mission_rho/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_rho/' });
    const unwatched = created[created.length - 1];
    signalEnd(unwatched, { outcome: 'finished' });
    await until(() => notifications.length > 0, 'the end is notified while no window of the mission is active');
    assert.deepStrictEqual(notifications, ['Rho mission: Review requirements finished.']);
    close(unwatched);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
    useEditor({});
  }
});

test('a task run and an Auto-assign run notify their end, while a run of one interactive line alone, of shell steps, of a mission no longer live, or of no mission notifies nothing', async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useEditor({ 'mission_tau/': 'Tau mission' });
    runs.startTaskRun(context, '/project', 'mission_tau/', 'Complete tasks', ['loop', '--mission', 'mission_tau/']);
    const task = created[created.length - 1];
    signalEnd(task, { outcome: 'finished' });
    await until(() => notifications.length === 1, 'the task run notifies its end');
    close(task);
    const assign = runs.startAssignRun(context, '/project', 'mission_tau/', 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined) as unknown as StubTerminal;
    signalEnd(assign, { outcome: 'stopped' });
    await until(() => notifications.length === 2, 'the Auto-assign run notifies its end');
    close(assign);
    assert.deepStrictEqual(notifications, ['Tau mission: Complete tasks finished.', 'Tau mission: Auto-assign stopped.']);

    // The question card's typed answer and answer with an alternative are one headless line each.
    const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
    for (const name of ['answer-open-question', 'answer-open-question-with-alternative']) {
      const lines = recipes.find((recipe) => recipe.name === name)?.variants[0].lines ?? [];
      assert.ok(lines.length > 0, `the shipped ${name} has its line`);
      useEditor({ 'mission_tau/': 'Tau mission' });
      runs.startChain(context, '/project', 'mission_tau/', name, lines, { path: 'mission_tau/', 'Short Title': 'Naming', 'Alternative Id': 'keep', 'answer text': 'csv' });
      const answer = created[created.length - 1];
      signalEnd(answer, { outcome: 'finished' });
      await until(() => notifications.length === 1, `the ${name} run notifies its end`);
      assert.deepStrictEqual(notifications, [`Tau mission: ${name} finished.`]);
      close(answer);
    }

    // The runs of one interactive line alone: the card's discussion, New task, Ask in mission context.
    useEditor({ 'mission_tau/': 'Tau mission' });
    for (const name of ['discuss-open-question', 'discuss-new-task', 'discuss-in-mission-context']) {
      const lines = recipes.find((recipe) => recipe.name === name)?.variants[0].lines ?? [];
      assert.ok(lines.length === 1 && !isHeadless(lines[0]), `the shipped ${name} is one interactive line`);
      runs.startChain(context, '/project', 'mission_tau/', name, lines, { path: 'mission_tau/' });
      const interactive = created[created.length - 1];
      signalEnd(interactive, { outcome: 'finished' });
      await until(() => runs.runningMissions().length === 0, `the ${name} run ends at its signal`);
      close(interactive);
    }
    runs.startChain(context, '/project', 'mission_tau/', 'shell', ['echo review'], { path: 'mission_tau/' });
    const shell = created[created.length - 1];
    signalEnd(shell, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, 'a chain of shell steps ends at its signal');
    close(shell);

    // A run of a mission no live mission stands at, as one held under a finished mission's path.
    runs.startChain(context, '/project', 'mission_finished/', 'finished', [HEADLESS_LINE], { path: 'mission_finished/' });
    const finished = created[created.length - 1];
    signalEnd(finished, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, "a finished mission's run ends at its signal");
    close(finished);

    // A run of no mission and no idea, as New idea: handed no end file, it ends at its close.
    runs.startChain(context, '/project', undefined, 'New idea', [HEADLESS_LINE], { 'idea description': 'Talk one through.' });
    close(created[created.length - 1]);
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'none of them notifies anything');
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
    useEditor({});
  }
});

test('a run whose terminal closed before its end file stood notifies nothing, and one whose terminal closed by itself once its end file stood notifies once', async () => {
  useEditor({ 'mission_upsilon/': 'Upsilon mission' });
  runs.startChain(context, '/project', 'mission_upsilon/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_upsilon/' });
  const killed = created[created.length - 1];
  close(killed);
  await pollsPass();
  assert.deepStrictEqual(notifications, [], 'a run killed mid-run notifies nothing');

  runs.startChain(context, '/project', 'mission_upsilon/', 'Review requirements', [HEADLESS_LINE], { path: 'mission_upsilon/' });
  const finished = created[created.length - 1];
  // A finished run started with `--close-when-finished` writes its end file and exits at once.
  signalEnd(finished, { outcome: 'finished' });
  close(finished);
  await until(() => notifications.length > 0, 'the end file read at the close is notified');
  await pollsPass();
  assert.deepStrictEqual(notifications, ['Upsilon mission: Review requirements finished.'], 'once');
  useEditor({});
});

test('Derive and complete tasks notifies once, at the task run that ends it, or at the step that stopped, named by its own action', async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    useEditor({ 'mission_phi/': 'Phi mission' });
    const derive = (result: string, holder: { assign?: StubTerminal }) =>
      runs.startChainThen(context, '/project', 'mission_phi/', 'Derive and complete tasks', [HEADLESS_LINE], { path: 'mission_phi/' }, (chain) => {
        holder.assign = runs.startAssignRun(
          context,
          '/project',
          'mission_phi/',
          'Auto-assign',
          ['assign', '--line', 'x'],
          () => fs.existsSync(result),
          (stood) => {
            if (stood) {
              runs.startTaskRun(context, '/project', 'mission_phi/', 'Complete tasks', ['loop', '--mission', 'mission_phi/'], holder.assign as unknown as import('vscode').Terminal);
            }
          },
          chain,
        ) as unknown as StubTerminal;
      });

    // Every step runs: one notification, at the task run's end.
    const whole: { assign?: StubTerminal } = {};
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    derive(result, whole);
    const chain = created[created.length - 1];
    fs.writeFileSync(finishedFileOf(chain), '');
    signalEnd(chain, { outcome: 'finished' });
    await until(() => whole.assign !== undefined, 'Auto-assign starts');
    fs.writeFileSync(result, '');
    signalEnd(whole.assign as StubTerminal, { outcome: 'finished' });
    await until(() => created[created.length - 1] !== whole.assign, 'the task run starts');
    const task = created[created.length - 1];
    await pollsPass();
    assert.deepStrictEqual(notifications, [], 'no step before the task run notifies');
    signalEnd(task, { outcome: 'finished' });
    await until(() => notifications.length > 0, "the task run's end is notified");
    for (const terminal of [chain, whole.assign as StubTerminal, task]) {
      close(terminal);
    }
    await pollsPass();
    assert.deepStrictEqual(notifications, ['Phi mission: Derive and complete tasks finished.'], 'once, named by the action');

    // Its chain stops: one notification, at the chain's step.
    useEditor({ 'mission_phi/': 'Phi mission' });
    const stopping: { assign?: StubTerminal } = {};
    derive(result, stopping);
    const stopped = created[created.length - 1];
    signalEnd(stopped, { outcome: 'stopped', line: 2, total: 2, skill: 'derive-tasks' });
    await until(() => notifications.length > 0, "the chain's stop is notified");
    close(stopped);
    await pollsPass();
    assert.strictEqual(stopping.assign, undefined, 'nothing follows a stopped chain');
    assert.deepStrictEqual(notifications, ['Phi mission: Derive and complete tasks stopped at line 2 of 2 (derive-tasks).']);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
    useEditor({});
  }
});

test('a run of no mission started through startAction is handed no end file and no progress file, on a project connected to Discord as on any other, and ends at its terminal\'s close', async () => {
  const lines = ['claude -p "/gurita:promote-mission-idea-to-delivery --idea <idea path>"'];
  const start = async (): Promise<StubTerminal> => {
    assert.strictEqual(await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', lines, { 'idea path': 'ideas/alpha/' }, () => void (closedTold += 1), 'default'), true);
    return created[created.length - 1];
  };
  let closedTold = 0;
  try {
    const unconnected = await start();
    reporting.connected = true;
    reporting.told.length = 0;
    const connected = await start();
    for (const terminal of [unconnected, connected]) {
      assert.deepStrictEqual([terminal.endFile, terminal.progressFile], [undefined, undefined]);
    }
    assert.deepStrictEqual(connected.args, unconnected.args, 'a connected project starts it with the same arguments');
    assert.strictEqual(closedTold, 0);
    close(unconnected);
    close(connected);
    assert.strictEqual(closedTold, 2, 'each ends at its close');
    assert.deepStrictEqual(reporting.told, [], 'and nothing of it is reported');
  } finally {
    reporting.connected = false;
  }
});

/** Writes the progress file the runner was handed for the chain of `terminal` as the runner does as its line `line` starts, whole and at once. */
function writeProgress(terminal: StubTerminal, line: number, total: number, skill: string | null): void {
  assert.ok(terminal.progressFile !== undefined, 'the run was handed a progress file');
  const beside = `${terminal.progressFile}.writing`;
  fs.writeFileSync(beside, JSON.stringify({ line, total, skill }));
  fs.renameSync(beside, terminal.progressFile);
}

test("on a project connected to Discord every run of a mission, a chain, the task run, and Auto-assign alike, is handed a progress file directly after its end file, its other arguments as an unconnected run's, while an unconnected project's, one whose check throws, and every run of no mission are handed none", async () => {
  const mission = 'lib/mission_progress/';
  const startAll = async (): Promise<StubTerminal[]> => {
    const count = created.length;
    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo review'], { path: mission }, undefined, 'default');
    close(created[created.length - 1]);
    runs.startChain(context, '/project', mission, 'Review requirements', ['echo review'], { path: mission });
    close(created[created.length - 1]);
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, () => undefined, 'default');
    close(created[created.length - 1]);
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission]);
    close(created[created.length - 1]);
    runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
    close(created[created.length - 1]);
    return created.slice(count);
  };
  /** A run's arguments with the session's own temporary files, which differ from run to run, written as their option alone. */
  const shape = (terminal: StubTerminal): string[] =>
    (terminal.args ?? []).map((arg, index, all) => (['--finished-file', '--pause-file', '--session-file'].includes(all[index - 1] ?? '') ? '<file>' : arg));
  try {
    reporting.connected = false;
    const unconnected = await startAll();
    assert.deepStrictEqual(unconnected.map((terminal) => terminal.progressFile), [undefined, undefined, undefined, undefined, undefined], 'an unconnected project hands none');
    assert.ok(unconnected.every((terminal) => terminal.endFile !== undefined), 'each still handed its end file');

    reporting.connected = true;
    const connected = await startAll();
    for (const terminal of connected) {
      assert.ok(terminal.progressFile !== undefined, `${terminal.name} is handed a progress file`);
    }
    assert.deepStrictEqual(connected.map(shape), unconnected.map(shape), 'every other argument as the unconnected run has it');
    assert.deepStrictEqual(connected.map((terminal) => terminal.env), unconnected.map((terminal) => terminal.env));
    assert.strictEqual(fs.existsSync(path.dirname(connected[0].progressFile as string)), false, "the progress file's directory is taken away with the end file's");

    reporting.fails = true;
    const failing = await startAll();
    assert.deepStrictEqual(failing.map((terminal) => terminal.progressFile), [undefined, undefined, undefined, undefined, undefined], 'a check that throws counts as not connected');
    reporting.fails = false;

    await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', ['echo define'], { 'idea path': 'ideas/alpha/' });
    const noMission = created[created.length - 1];
    assert.strictEqual(noMission.progressFile, undefined, 'a run of no mission is handed none');
    close(noMission);
  } finally {
    reporting.connected = false;
    reporting.fails = false;
    reporting.told.length = 0;
  }
});

test("a connected project's chain is reported as it starts, as each line its progress file names starts, and once at its end file with how it ended and for a stopped one the line it ended on, while the page's last run holds none of it", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const finishedMission = 'lib/mission_reported/';
  const stoppedMission = 'lib/mission_halted/';
  try {
    reporting.connected = true;
    reporting.told.length = 0;
    useEditor({ [finishedMission]: 'Reported', [stoppedMission]: 'Halted' });
    useHistory('abc1234', ANSWERED);

    // A finished chain.
    await runs.startAction(context, '/project', finishedMission, 'Review requirements', ['echo one', 'echo two'], { path: finishedMission }, undefined, 'Opus deep');
    const finished = created[created.length - 1];
    const started = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.ok(Math.abs(started.started - Date.now() / 1000) < 5, "the start is the run note's moment");
    assert.deepStrictEqual(started, { mission: finishedMission, recipe: 'Review requirements', started: started.started });
    assert.deepStrictEqual(runs.runNotes().find((note) => note.mission === finishedMission)?.started, started.started);
    writeProgress(finished, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => reporting.told.length === 2, 'the first line is reported');
    await pollsPass();
    assert.strictEqual(reporting.told.length, 2, 'a line read again is not told twice');
    writeProgress(finished, 2, 2, null);
    await until(() => reporting.told.length === 3, 'the second line is reported');
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => reporting.told.length === 4, 'the end is reported at the end file');
    assert.deepStrictEqual(reporting.told.slice(1), [
      'progressed Review requirements {"line":1,"total":2,"skill":"answer-all-open-questions-with-recommendation"}',
      'progressed Review requirements {"line":2,"total":2}',
      `ended Review requirements ${JSON.stringify({ end: { outcome: 'finished' } })}`,
    ]);
    close(finished);
    await pollsPass();
    assert.strictEqual(reporting.told.length, 4, "its terminal's close reports nothing more");

    // A stopped chain fired from a question's control: the line it ended on is told, the page's report holding none of it.
    reporting.told.length = 0;
    useHistory('abc1234', 0);
    await runs.startAction(context, '/project', stoppedMission, 'answer-open-question', ['echo answer'], { path: stoppedMission, 'Short Title': 'Data file format', 'answer text': 'csv' });
    const stopped = created[created.length - 1];
    assert.deepStrictEqual(JSON.parse(reporting.told[0].slice('started '.length)), {
      mission: stoppedMission,
      recipe: 'answer-open-question',
      started: (JSON.parse(reporting.told[0].slice('started '.length)) as { started: number }).started,
    });
    writeProgress(stopped, 1, 1, 'answer-open-question');
    await until(() => reporting.told.length === 2, 'its line is reported');
    signalEnd(stopped, { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question', ended_on: '(the line printed nothing)' } as never);
    await until(() => reporting.told.length === 3, 'the end is reported at the end file');
    assert.strictEqual(
      reporting.told[2],
      `ended answer-open-question ${JSON.stringify({
        end: { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question' },
        endedOn: '(the line printed nothing)',
      })}`,
    );
    assert.deepStrictEqual(reportsOf(stoppedMission), [{ mission: stoppedMission, outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question', answered: 0 }], "the page's last run holds no line it ended on");
    close(stopped);

    // A chain whose terminal closed before its end file stood is reported stopped at the close.
    reporting.told.length = 0;
    runs.startChain(context, '/project', finishedMission, 'discuss-in-mission-context', ['echo ask'], { path: finishedMission });
    close(created[created.length - 1]);
    assert.deepStrictEqual(reporting.told.slice(1), ['ended discuss-in-mission-context {"end":{"outcome":"stopped"}}'], 'reported at the close');

    // Derive and complete tasks is one run whose report its task run carries on, told once at the end it reaches.
    reporting.told.length = 0;
    runs.startChainThen(context, '/project', finishedMission, 'Derive and complete tasks', ['echo derive'], { path: finishedMission }, () => undefined);
    const derive = created[created.length - 1];
    const chained = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(chained, { mission: finishedMission, recipe: 'Derive and complete tasks', started: chained.started, chained: true });
    runs.startTaskRun(context, '/project', finishedMission, 'Complete tasks', ['loop', '--mission', finishedMission], derive as never);
    assert.deepStrictEqual(reporting.told.slice(1), ['part Derive and complete tasks tasks']);
    close(derive);
    await pollsPass();
    assert.strictEqual(reporting.told.length, 2, "the chain's close ends nothing, its report carried on");
    close(created[created.length - 1]);
    await until(() => reporting.told.length === 3, 'its end is told at its task run');
    assert.match(reporting.told[2], /^ended Derive and complete tasks .*"taskRun":\{"paused":false,"remaining":\[\]\},"part":"tasks"\}$/, 'its end told with the part it ended in');

    // An Auto-assign run started on its own is reported at its start and its end.
    reporting.told.length = 0;
    const assignRun = runs.startAssignRun(context, '/project', finishedMission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined) as unknown as StubTerminal;
    const assigning = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(assigning, { mission: finishedMission, recipe: 'Auto-assign', started: assigning.started });
    close(assignRun);
    assert.deepStrictEqual(reporting.told.slice(1), ['ended Auto-assign {"end":{"outcome":"stopped"}}'], 'its end is told at its close');
    reporting.told.length = 0;

    // The task run of Complete tasks is reported as a task run.
    runs.startTaskRun(context, '/project', finishedMission, 'Complete tasks', ['loop', '--mission', finishedMission]);
    const tasks = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(tasks, { mission: finishedMission, recipe: 'Complete tasks', started: tasks.started, tasks: true });
    close(created[created.length - 1]);
    await until(() => reporting.told.length === 2, 'its end is reported at the close');
    assert.match(reporting.told[1], /^ended Complete tasks .*"taskRun":\{"paused":false,"remaining":\[\]\}\}$/);
    reporting.told.length = 0;

    // An unconnected project's chain is reported nowhere.
    reporting.connected = false;
    runs.startChain(context, '/project', finishedMission, 'Review requirements', ['echo review'], { path: finishedMission });
    const quiet = created[created.length - 1];
    assert.strictEqual(quiet.progressFile, undefined);
    signalEnd(quiet, { outcome: 'finished' });
    await pollsPass();
    close(quiet);
    assert.deepStrictEqual(reporting.told, []);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useHistory(undefined, undefined);
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

const LISTED_USERS = ['3300000000000000003', '3300000000000000004'];
const LISTED_MENTIONS = LISTED_USERS.map((user) => `<@${user}>`).join(' ');

/**
 * A project connected to Discord whose one live mission, `mission` titled `title`, stands in a
 * scripted server with its one post, each report of a run handed on as `discordMissions.ts` hands it:
 * held by `MissionRuns`, an idea's run in one of its own, a keeping of the whole layout made each time
 * what is held changed. `idea`, when given, stands beside the mission, with its one post.
 */
async function connectLayout(mission: string, title: string, idea?: import('../ideas').Idea) {
  const { MissionRuns } = require('../discordRunFacts') as typeof import('../discordRunFacts');
  const { keepLayout } = require('../discordLayout') as typeof import('../discordLayout');
  const { SerialKeeper } = require('../discordKeeping') as typeof import('../discordKeeping');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const store = require('../discordStore') as typeof import('../discordStore');
  const server = new FakeServer();
  const rest = new DiscordRest({ token: 'bot-token', request: server.request });
  const values = new Map<string, unknown>();
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (values.has(key) ? values.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (values.set(key, value), Promise.resolve()),
    keys: () => [...values.keys()],
  };
  const ids = server.setUp();
  await store.setServerId(workspaceState, SERVER_ID);
  await store.setActingUsers(workspaceState, LISTED_USERS);
  await store.rememberIds(workspaceState, ids);
  const counts = { done: '0 of 0 done' };
  const held = new MissionRuns({ done: () => Promise.resolve(counts.done), changed: () => void keep() });
  const heldIdeas = new MissionRuns({ done: () => Promise.resolve(undefined), changed: () => void keep() });
  const of = (run: import('../runs').ReportedRun): typeof held => (run.idea === true ? heldIdeas : held);
  const keeper = new SerialKeeper(async (_: { atSetup?: boolean }) => {
    const refused = await keepLayout({
      rest,
      workspaceState,
      missions: [
        {
          mission: { path: mission, title },
          documents: {
            introduction: { state: 'read', title, goal: 'A goal.' },
            questions: { state: 'read', questions: [] },
            tasks: { state: 'read', remaining: [] },
            facts: {},
          },
          workflow: { step: 'execute', defaultPane: 'tasks' },
          run: { running: runs.runningMissions().includes(mission), stopped: runs.stoppedMissions().includes(mission) },
          facts: held.facts(mission),
        },
      ],
      done: () => Promise.resolve(counts.done),
      whole: (each) => Promise.resolve({ path: `${each}requirements.md` }),
      finishes: { read: () => Promise.resolve([]), busy: new Set() },
      ...(idea === undefined
        ? {}
        : {
            ideas: { ideas: [idea], whole: (each) => Promise.resolve({ path: `${each}idea.md` }) },
            ideaRuns: new Map([[idea.path, { stopped: runs.stoppedIdeas().includes(idea.path), facts: heldIdeas.facts(idea.path) }]]),
          }),
    });
    assert.deepStrictEqual(refused, []);
  });
  const keep = (): Promise<void> => keeper.keep({});
  reporting.connected = true;
  reporting.to = {
    started: (run) => void of(run).started(run),
    progressed: (run, progress) => of(run).progressed(run, progress),
    ended: (run, ending) => of(run).ended(run, ending),
    taskStarted: (run, task) => void held.taskStarted(run, task),
    taskReopened: (run, reopened) => held.taskReopened(run, reopened),
    partStarted: (run, part) => void held.partStarted(run, part),
    sessionOpened: (run, session) => of(run).sessionOpened(run, session),
    sessionLinked: (run, session, id) => of(run).sessionLinked(run, session, id),
    sessionLeft: (run, session) => of(run).sessionLeft(run, session),
  };
  useEditor({ [mission]: title });
  await keep();
  const post = (): import('./fakeServer').FakePost => {
    const posts = server.postsIn('active-missions');
    assert.strictEqual(posts.length, 1, 'the mission has its one post');
    return posts[0];
  };
  return {
    server,
    rest,
    counts,
    keep,
    /** The state the post's tag shows. */
    state: (): string | undefined => Object.entries(ids.stateTags).find(([, id]) => post().tags.includes(id))?.[0],
    /** The lines of the post's status message. */
    lines: (): string[] => post().message.content.split('\n'),
    /** The line of the run going, or the one saying how the last one ended. */
    runLine: (): string | undefined => post().message.content.split('\n').find((line: string) => line.startsWith('Run: ') || line.startsWith('Last run: ')),
    /** Every message posted in `needs-you` from the request numbered `from` on, as its body. */
    posted: (from = 0): any[] => server.sent.slice(from).filter(({ method, route }) => method === 'POST' && route === `/channels/${ids.needsYouChannelId}/messages`).map(({ body }) => body),
    /** Asserts that everything sent was the layout's own, silent but for `needs-you`, and leaves the project unconnected. */
    async end(): Promise<void> {
      await keep();
      server.assertNoOldLayout();
      for (const { method, route, body } of server.sent) {
        if (method === 'POST' && /\/(?:messages|threads)$/.test(route)) {
          const message = body.message ?? body;
          const inbox = route === `/channels/${ids.needsYouChannelId}/messages`;
          assert.deepStrictEqual(message.allowed_mentions, inbox ? { parse: [], users: LISTED_USERS } : { parse: [] }, 'a message in needs-you alone mentions who may act');
        }
      }
    },
  };
}

/** Leaves the project unconnected and the stubs as every other test expects them. */
function disconnectLayout(): void {
  reporting.connected = false;
  reporting.to = undefined;
  useHistory(undefined, undefined);
  useEditor({});
  delete settings[runs.AUTO_CLOSE_SETTING];
}

test("a connected chain driven through scripted progress and end files is drawn on its mission's one post, at each line it passes and then how it ended, finished and stopped alike, a stopped one waiting in needs-you until its terminal is closed, while a finished run, and one whose terminal closed before its end signal, leave nothing waiting", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_threaded/';
  try {
    const layout = await connectLayout(mission, 'Threaded');
    const { server, state, runLine } = layout;
    assert.deepStrictEqual([state(), runLine()], ['idle', undefined], 'before any run');
    useHistory('abc1234', 1);

    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo one', 'echo two'], { path: mission }, undefined, 'Opus deep');
    const finished = created[created.length - 1];
    await until(() => runLine() === 'Run: Review requirements', 'the run is drawn as it starts');
    assert.strictEqual(state(), 'running');
    writeProgress(finished, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => runLine() === 'Run: Review requirements · line 1 of 2 (answer-all-open-questions-with-recommendation)', 'at its first line');
    writeProgress(finished, 2, 2, 'review-mission-requirements');
    await until(() => runLine() === 'Run: Review requirements · line 2 of 2 (review-mission-requirements)', 'at its second line');
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Review requirements finished', 'how it ended, at the end file');
    await until(() => state() === 'idle', 'nothing waits on a finished run');
    close(finished);
    await layout.keep();
    assert.deepStrictEqual(layout.posted(), [], 'and nothing is posted in needs-you');

    // A chain started from a question's control, stopped at its end signal with its terminal left open.
    useHistory('abc1234', 0);
    await runs.startAction(context, '/project', mission, 'answer-open-question', ['echo one', 'false', 'echo three'], { path: mission, 'Short Title': 'Data file format', 'answer text': 'csv' });
    const stopped = created[created.length - 1];
    writeProgress(stopped, 2, 3, null);
    await until(() => runLine() === 'Run: answer-open-question · line 2 of 3', 'drawn at line 2');
    signalEnd(stopped, { outcome: 'stopped', line: 2, total: 3, ended_on: '(the line printed nothing)' } as never);
    await until(() => server.inbox().length === 1, 'its stop waits in needs-you');
    assert.strictEqual(server.inbox()[0].content, `${LISTED_MENTIONS} **Threaded**: answer-open-question stopped at line 2 of 3. It is settled at the machine.\nRun ended on: (the line printed nothing)`);
    assert.strictEqual(server.inbox()[0].components?.length ?? 0, 0, 'with no button');
    await until(() => state() === 'stopped', 'and the post shows it stopped');
    assert.strictEqual(runLine(), 'Last run: answer-open-question stopped at line 2 of 3');
    await layout.keep();
    assert.strictEqual(layout.posted().length, 1, 'told once');
    close(stopped);
    await layout.keep();
    assert.deepStrictEqual(server.inbox(), [], 'its terminal closed, the wait is settled and its message removed');
    assert.deepStrictEqual([state(), runLine()], ['idle', 'Last run: answer-open-question stopped at line 2 of 3']);

    // A chain whose terminal closed before its end signal leaves nothing waiting.
    runs.startChain(context, '/project', mission, 'Review requirements', ['echo one'], { path: mission });
    close(created[created.length - 1]);
    await until(() => runLine() === 'Last run: Review requirements stopped', 'reported stopped at the close');
    await layout.keep();
    assert.strictEqual(state(), 'idle');
    assert.strictEqual(layout.posted().length, 1);
    await layout.end();
  } finally {
    disconnectLayout();
  }
});

/** Writes the session file the task run of `terminal` was handed as the runner does, whole and at once, one entry per task reached. */
function writeSessions(terminal: StubTerminal, entries: { title: string; harness: string; started: number }[]): void {
  const args = terminal.args ?? [];
  const file = args[args.indexOf('--session-file') + 1];
  const beside = `${file}.writing`;
  fs.writeFileSync(beside, JSON.stringify({ sessions: entries.map((each, index) => ({ ...each, session_id: `session-${index}` })) }));
  fs.renameSync(beside, file);
}

/** Writes the session file the task run of `terminal` was handed as the runner does while the session of the task `reopened` is open for the person, or without one for `undefined`. */
function writeWaiting(terminal: StubTerminal, reopened: string | undefined): void {
  const args = terminal.args ?? [];
  const file = args[args.indexOf('--session-file') + 1];
  const task = reopened === undefined ? {} : { reopened: { title: reopened, harness: 'claude', ended_on: null } };
  fs.writeFileSync(`${file}.writing`, JSON.stringify({ sessions: [{ title: 'Add The Parser', harness: 'claude', session_id: 'session-0', started: 1764251405 }], ...task }));
  fs.renameSync(`${file}.writing`, file);
}

/** Writes the progress file the task run of `terminal` was handed as the runner does as it reopens a task's session for the person, or removes it, as at that task's end, for `undefined`. */
function writeReopened(terminal: StubTerminal, reopened: { title: string; harness: string; ended_on: string | null } | undefined): void {
  assert.ok(terminal.progressFile !== undefined, 'the run was handed a progress file');
  if (reopened === undefined) {
    fs.rmSync(terminal.progressFile, { force: true });
    return;
  }
  const beside = `${terminal.progressFile}.writing`;
  fs.writeFileSync(beside, JSON.stringify(reopened));
  fs.renameSync(beside, terminal.progressFile);
}

/** A project root of its own holding the mission at `mission`, with what writes its task list and the context its task runs are started under. */
function taskProject(mission: string): { root: string; list: (...titles: string[]) => void; taskContext: import('vscode').ExtensionContext } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-task-run-'));
  fs.mkdirSync(path.join(root, mission), { recursive: true });
  const values = new Map<string, unknown>();
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (values.has(key) ? values.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (values.set(key, value), Promise.resolve()),
  };
  return {
    root,
    list: (...titles) => fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), `# TASKS TODO\n\n${titles.map((title) => `## ${title}\n\nA brief.\n\n---\n\n`).join('')}`),
    taskContext: { ...context, workspaceState } as unknown as import('vscode').ExtensionContext,
  };
}

test('on a project connected to Discord or not, each task a task run reopens for the person is notified once with the mission, the task, and a button to its terminal, and waits until it ends', async () => {
  const mission = 'lib/mission_waiting/';
  const { root, taskContext } = taskProject(mission);
  const args = ['loop', '--mission', mission, '--default', 'codex', 'gpt-5', 'medium'];
  const waits = () => runs.runNotes().find((each) => each.mission === mission)?.waits;
  // The person looks at the mission's own page, which holds back a run's end notification alone.
  useEditor({ [mission]: 'Waiting' }, [mission]);
  try {
    for (const connected of [false, true]) {
      reporting.connected = connected;
      notifications.length = notificationItems.length = waitsTold.length = 0;
      runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
      const terminal = created[created.length - 1];
      assert.strictEqual(terminal.remoteControl !== undefined, connected, 'Remote Control is asked for on a connected project alone');
      assert.strictEqual(terminal.progressFile !== undefined, connected);
      const shown = terminal.shown;

      writeWaiting(terminal, undefined);
      await until(() => runs.missionTaskInFlight(mission) !== undefined, 'the task in flight');
      assert.deepStrictEqual([waits(), notifications, waitsTold], [undefined, [], []], 'a headless task waits for nobody');

      editor.choose = runs.SHOW_TERMINAL_ACTION;
      writeWaiting(terminal, 'Add The Parser');
      await until(() => waits() === 'Add The Parser', 'the task waits');
      await until(() => terminal.shown === shown + 1, 'the button brings the terminal forward');
      assert.deepStrictEqual(notifications, ['Waiting: the task "Add The Parser" waits for you in its terminal.']);
      assert.deepStrictEqual(notificationItems, [['Show terminal']]);
      assert.deepStrictEqual(runs.runningMissions(), [mission], 'the run still goes');
      await pollsPass();
      assert.strictEqual(notifications.length, 1, 'it is told once');

      writeWaiting(terminal, undefined);
      await until(() => waits() === undefined, 'the task ended');
      writeWaiting(terminal, 'Ship It');
      await until(() => waits() === 'Ship It', 'a later one waits');
      assert.strictEqual(notifications.length, 2);
      assert.deepStrictEqual(waitsTold, [[mission], [], [mission]]);
      close(terminal);
      assert.deepStrictEqual(runs.missionsWithWaitingTask(), [], 'nothing waits once the run is over');
      assert.strictEqual(notifications.length, 2, 'the end begins no wait');
    }
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
  }
});

test('a task reopened in the task run that follows another run waits too, and one named only as the run ends is not told', async () => {
  const mission = 'lib/mission_followed/';
  const { root, taskContext } = taskProject(mission);
  const args = ['loop', '--mission', mission, '--default', 'codex', 'gpt-5', 'medium'];
  notifications.length = 0;
  runs.startChain(context, root, mission, 'Derive and complete tasks', ['echo derive'], { path: mission });
  const chain = created[created.length - 1];
  runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args, chain as unknown as import('vscode').Terminal);
  const terminal = created[created.length - 1];
  writeWaiting(terminal, 'Add The Parser');
  await until(() => notifications.length === 1, 'the task is told');
  assert.deepStrictEqual(notifications, [`${mission}: the task "Add The Parser" waits for you in its terminal.`], 'a mission with no title known is named by its path');
  assert.deepStrictEqual(runs.runNotes().map(({ recipe, waits }) => [recipe, waits]), [['Derive and complete tasks', 'Add The Parser']]);
  close(terminal);
  close(chain);

  runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
  const cut = created[created.length - 1];
  writeWaiting(cut, 'Ship It');
  close(cut);
  await pollsPass();
  assert.strictEqual(notifications.length, 1);
  assert.deepStrictEqual(runs.missionsWithWaitingTask(), []);
});

test("a connected task run driven through scripted session, progress, and end files is drawn on its mission's post task by task, a task handed to the person waiting in needs-you until it ended, a pause drawn nowhere until the run ended at it, and a stopped run waiting there in its place", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_tasked/';
  const { root, list, taskContext } = taskProject(mission);
  const args = ['loop', '--mission', mission, '--default', 'codex', 'gpt-5', 'medium'];
  try {
    const layout = await connectLayout(mission, 'Tasked');
    const { server, counts, state, runLine } = layout;

    // A run handing its first task to the person, then completing the next headless, paused on request before the third.
    list('Add The Parser', 'Write The Docs', 'Ship It');
    counts.done = '0 of 3 done';
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args, undefined, 'default');
    const paused = created[created.length - 1];
    await until(() => runLine() === 'Run: Complete tasks · 0 of 3 done', 'the run is drawn as it starts');
    const now = Math.floor(Date.now() / 1000);
    writeSessions(paused, [{ title: 'Add The Parser', harness: 'codex', started: now - 754 }]);
    await until(() => runLine() === 'Run: Complete tasks · 0 of 3 done · on Add The Parser', 'the task in flight');
    assert.strictEqual(state(), 'running');
    writeReopened(paused, { title: 'Add The Parser', harness: 'codex', ended_on: 'No task matches the given name.' });
    await until(() => server.inbox().length === 1, 'the hand-over waits in needs-you');
    assert.strictEqual(
      server.inbox()[0].content,
      `${LISTED_MENTIONS} **Tasked**: the task **Add The Parser** was handed to you. Its session on Codex waits at the machine, where it is both entered and left.\nIts session ended on: No task matches the given name.`,
    );
    await until(() => state() === 'waiting', 'and the post shows the mission waiting on you');
    assert.strictEqual(layout.lines()[0], '**Waiting on you**: the task **Add The Parser** was handed to you.');
    await pollsPass();
    assert.strictEqual(layout.posted().length, 1, 'a hand-over read again is not posted twice');
    writeReopened(paused, undefined);
    list('Write The Docs', 'Ship It');
    counts.done = '1 of 3 done';
    writeSessions(paused, [
      { title: 'Add The Parser', harness: 'codex', started: now - 754 },
      { title: 'Write The Docs', harness: 'codex', started: now - 60 },
    ]);
    await until(() => runLine() === 'Run: Complete tasks · 1 of 3 done · on Write The Docs', 'the next task');
    await until(() => server.inbox().length === 0 && state() === 'running', 'the task ended, its message removed');
    const before = server.sent.length;
    assert.strictEqual(runs.setPause(mission, true), true);
    await pollsPass();
    assert.strictEqual(server.sent.length, before, 'a pause sends nothing');
    list('Ship It');
    counts.done = '2 of 3 done';
    signalEnd(paused, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Complete tasks paused on request before Ship It', 'where it paused');
    await until(() => state() === 'stopped', 'its terminal still open, it waits');
    assert.deepStrictEqual(server.inbox().map((each) => each.content), [`${LISTED_MENTIONS} **Tasked**: Complete tasks paused on request before Ship It. It is settled at the machine.`]);
    assert.strictEqual(layout.posted().length, 2);
    close(paused);

    // A run handing its task to the person, who leaves it without its commit: the run stops there.
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
    const stopped = created[created.length - 1];
    writeSessions(stopped, [{ title: 'Ship It', harness: 'antigravity', started: now }]);
    writeReopened(stopped, { title: 'Ship It', harness: 'antigravity', ended_on: null });
    await until(() => server.inbox().some((each) => each.content.includes('the task **Ship It** was handed to you. Its session on Antigravity waits')), 'handed to the person');
    assert.strictEqual(server.inbox().length, 1, "the run before it settled, its message is gone");
    writeReopened(stopped, undefined);
    signalEnd(stopped, { outcome: 'stopped', ended_on: 'Task session ended on: (no fixed line)' } as never);
    await until(() => runLine() === 'Last run: Complete tasks stopped at Ship It', 'where it stopped');
    await layout.keep();
    assert.deepStrictEqual(
      server.inbox().map((each) => each.content),
      [`${LISTED_MENTIONS} **Tasked**: Complete tasks stopped at Ship It. It is settled at the machine.\nRun ended on: Task session ended on: (no fixed line)`],
      "the run's stop waits in the hand-over's place",
    );
    close(stopped);

    // A run completing the last task: it finishes, and nothing waits.
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
    const finished = created[created.length - 1];
    writeSessions(finished, [{ title: 'Ship It', harness: 'codex', started: now }]);
    await until(() => runLine() === 'Run: Complete tasks · 2 of 3 done · on Ship It', 'on its task');
    list();
    counts.done = '3 of 3 done';
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Complete tasks finished', 'finished');
    await layout.keep();
    assert.deepStrictEqual([state(), server.inbox().length], ['idle', 0]);
    assert.ok(layout.lines().includes('Tasks: 3 of 3 done'), 'its counts read afresh');
    close(finished);
    await layout.end();

    // An unconnected project's task run is handed no progress file and draws nothing.
    const sent = server.sent.length;
    reporting.connected = false;
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args);
    const quiet = created[created.length - 1];
    writeSessions(quiet, [{ title: 'Ship It', harness: 'claude', started: now }]);
    signal(quiet);
    await pollsPass();
    close(quiet);
    assert.strictEqual(server.sent.length, sent);
  } finally {
    disconnectLayout();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("on a connected project Derive and complete tasks is drawn on its mission's post under its own name through its three parts, finished and stopped at each of them, and an Auto-assign run started alone as any other run", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_derived/';
  const { root, list, taskContext } = taskProject(mission);
  const TITLES = ['Add The Parser', 'Ship It'];
  /**
   * Starts Derive and complete tasks as the page does: its chain, and once the chain's finished file
   * stands, Auto-assign following it, whose result, once it stands, leads to the task run following
   * it where the step `took` a task.
   */
  const startDeriveAndComplete = (took: boolean): { chain: StubTerminal; assign: () => StubTerminal | undefined; result: string } => {
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    let assign: StubTerminal | undefined;
    runs.startChainThen(taskContext, root, mission, 'Derive and complete tasks', ['echo answer', 'echo derive'], { path: mission }, (chain) => {
      assign = runs.startAssignRun(
        taskContext,
        root,
        mission,
        'Auto-assign',
        ['assign', '--line', 'x'],
        () => fs.existsSync(result),
        () => {
          if (took) {
            runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission, '--task', 'Add The Parser', 'claude', 'opus', 'high', 'auto-assign'], assign as never);
          }
        },
        chain,
      ) as unknown as StubTerminal;
    }, 'default');
    return { chain: created[created.length - 1], assign: () => assign, result };
  };
  try {
    const layout = await connectLayout(mission, 'Derived');
    const { server, counts, state, runLine } = layout;
    const NAME = 'Derive and complete tasks';
    /** Runs the chain to its finish, the tasks derived, and returns its Auto-assign run once it started. */
    const finishChain = async (run: ReturnType<typeof startDeriveAndComplete>): Promise<StubTerminal> => {
      writeProgress(run.chain, 2, 2, 'derive-tasks');
      await until(() => runLine() === `Run: ${NAME} · line 2 of 2 (derive-tasks)`, 'at its second line');
      list(...TITLES);
      counts.done = '0 of 2 done';
      fs.writeFileSync(finishedFileOf(run.chain), '');
      signal(run.chain);
      await until(() => run.assign() !== undefined && runLine() === `Run: ${NAME} · Auto-assign step`, 'at its Auto-assign step');
      return run.assign() as StubTerminal;
    };

    // An Auto-assign run started alone, stopped at its end with its terminal left open.
    list(...TITLES);
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    const alone = runs.startAssignRun(taskContext, root, mission, 'Auto-assign', ['assign', '--line', 'x'], () => fs.existsSync(result), () => undefined) as unknown as StubTerminal;
    await until(() => runLine() === 'Run: Auto-assign', 'drawn as it starts');
    fs.writeFileSync(result, '{}');
    signalEnd(alone, { outcome: 'stopped', ended_on: null } as never);
    await until(() => server.inbox().length === 1 && runLine() === 'Last run: Auto-assign stopped', 'its stop waits');
    close(alone);

    // Finished through its three parts.
    list();
    let run = startDeriveAndComplete(true);
    await until(() => runLine() === `Run: ${NAME}`, 'drawn as its chain starts');
    assert.strictEqual(server.inbox().length, 0, 'the run before it settled');
    let assign = await finishChain(run);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === `Run: ${NAME} · task run · 0 of 2 done`, 'at its task run');
    const tasks = created[created.length - 1];
    const now = Math.floor(Date.now() / 1000);
    writeSessions(tasks, [{ title: 'Add The Parser', harness: 'claude', started: now - 30 }]);
    await until(() => runLine() === `Run: ${NAME} · task run · 0 of 2 done · on Add The Parser`, 'on its first task');
    list();
    counts.done = '2 of 2 done';
    signalEnd(tasks, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === `Last run: ${NAME} finished`, 'finished');
    await layout.keep();
    assert.deepStrictEqual([state(), server.inbox().length], ['idle', 0]);
    assert.strictEqual(layout.posted().length, 1, 'nothing waited on the way');
    for (const terminal of [run.chain, assign, tasks]) {
      close(terminal);
    }

    // Stopped in its chain.
    run = startDeriveAndComplete(true);
    writeProgress(run.chain, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => runLine()?.startsWith(`Run: ${NAME} · line 1 of 2`) === true, 'at its first line');
    signalEnd(run.chain, { outcome: 'stopped', line: 1, total: 2, skill: 'answer-all-open-questions-with-recommendation', ended_on: '(the line printed nothing)' } as never);
    const inChain = `${NAME} stopped at line 1 of 2 (answer-all-open-questions-with-recommendation)`;
    await until(() => runLine() === `Last run: ${inChain}`, 'the line it stopped on');
    await layout.keep();
    assert.strictEqual(run.assign(), undefined, 'no Auto-assign step starts');
    assert.deepStrictEqual(server.inbox().map((each) => each.content), [`${LISTED_MENTIONS} **Derived**: ${inChain}. It is settled at the machine.\nRun ended on: (the line printed nothing)`]);
    close(run.chain);

    // Stopped at its Auto-assign step, which took nothing: no task run starts.
    run = startDeriveAndComplete(false);
    assign = await finishChain(run);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === `Last run: ${NAME} stopped at its Auto-assign step`, 'at its Auto-assign step');
    await layout.keep();
    assert.deepStrictEqual([state(), server.inbox().length], ['stopped', 1]);
    close(run.chain);
    close(assign);

    // Stopped in its task run, a task handed to the person and left without its commit.
    run = startDeriveAndComplete(true);
    assign = await finishChain(run);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => runLine() === `Run: ${NAME} · task run · 0 of 2 done`, 'at its task run');
    const stopped = created[created.length - 1];
    writeSessions(stopped, [{ title: 'Add The Parser', harness: 'claude', started: now }]);
    writeReopened(stopped, { title: 'Add The Parser', harness: 'claude', ended_on: 'No task matches the given name.' });
    await until(() => state() === 'waiting', 'handed to the person');
    const [endable] = runs.endableSessions();
    assert.strictEqual(endable?.session.task, 'Add The Parser', 'End session can end the session of a task its task run reopened');
    assert.strictEqual(runs.requestEndSession(mission, endable.run.started, 'Add The Parser'), undefined);
    assert.strictEqual(fs.existsSync(stopped.endSessionFile as string), true, "the task run's own request file is written");
    writeReopened(stopped, undefined);
    signalEnd(stopped, { outcome: 'stopped', ended_on: 'Task session ended on: (no fixed line)' } as never);
    await until(() => runLine() === `Last run: ${NAME} stopped at Add The Parser`, 'the task it stopped at');
    await layout.keep();
    assert.strictEqual(state(), 'stopped');
    for (const terminal of [run.chain, assign, stopped]) {
      close(terminal);
    }
    await layout.end();
  } finally {
    disconnectLayout();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("on a connected project a chain and the task run are handed --remote-control after the progress file, named for the mission's title and the action, with the id file beside the end file, while Auto-assign, an unconnected project's runs, and a run of no mission are handed none, their other arguments unchanged", async () => {
  const mission = 'lib/mission_remote/';
  /** A run's arguments with the session's own temporary files, which differ from run to run, written as their option alone. */
  const shape = (terminal: StubTerminal): string[] =>
    (terminal.args ?? []).map((arg, index, all) => (['--finished-file', '--pause-file', '--session-file'].includes(all[index - 1] ?? '') ? '<file>' : arg));
  const startAll = async (): Promise<StubTerminal[]> => {
    const count = created.length;
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission }, undefined, 'default');
    close(created[created.length - 1]);
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission]);
    close(created[created.length - 1]);
    runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
    close(created[created.length - 1]);
    let chain: StubTerminal | undefined;
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, () => undefined, 'default');
    chain = created[created.length - 1];
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission], chain as never);
    close(chain);
    close(created[created.length - 1]);
    chain = undefined;
    return created.slice(count);
  };
  try {
    useEditor({ [mission]: 'Remote reach' });
    reporting.connected = true;
    const connected = await startAll();
    assert.deepStrictEqual(
      connected.map((terminal) => terminal.remoteControl?.name),
      ['Remote reach · Review requirements', 'Remote reach · Complete tasks', undefined, 'Remote reach · Derive and complete tasks', 'Remote reach · Derive and complete tasks'],
      'a chain and a task run are named for the title and the action, a run following another for the action it follows, and Auto-assign is handed none',
    );
    for (const terminal of connected.filter((each) => each.remoteControl !== undefined)) {
      assert.strictEqual(terminal.remoteControl?.file, path.join(path.dirname(terminal.endFile as string), 'remote-id'));
    }

    reporting.connected = false;
    const unconnected = await startAll();
    assert.deepStrictEqual(unconnected.map((terminal) => terminal.remoteControl), [undefined, undefined, undefined, undefined, undefined], 'an unconnected project passes nothing');
    assert.deepStrictEqual(connected.map(shape), unconnected.map(shape), 'every other argument as the unconnected run has it');
    assert.deepStrictEqual(connected.map((terminal) => terminal.env), unconnected.map((terminal) => terminal.env));

    // A run of a mission no longer live, held under a finished mission's path, is named for that path.
    reporting.connected = true;
    useEditor({});
    await runs.startAction(context, '/project', 'lib/mission_done/', 'Look back', [INTERACTIVE_LINE], { path: 'lib/mission_done/' });
    const done = created[created.length - 1];
    assert.strictEqual(done.remoteControl?.name, 'lib/mission_done/ · Look back');
    close(done);

    await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', [INTERACTIVE_LINE], { 'idea path': 'ideas/alpha/' });
    const noMission = created[created.length - 1];
    assert.strictEqual(noMission.remoteControl, undefined, 'a run of no mission is handed none');
    close(noMission);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
  }
});

/** Writes the id file the run of `terminal` was handed as the runner's hook does, whole at once, holding the remote session's id `id`. */
function writeRemoteId(terminal: StubTerminal, id: string): void {
  assert.ok(terminal.remoteControl !== undefined, 'the run was handed the Remote Control input');
  const beside = `${terminal.remoteControl.file}.writing`;
  fs.writeFileSync(beside, `${id}\n`);
  fs.renameSync(beside, terminal.remoteControl.file);
}

test("a connected chain reaching its closing interactive claude line shows the session's name and the session list's link on its mission's post, the link composed from the id added once it is written, and nothing in needs-you, the way in gone once the run ended", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_reached/';
  const LIST = 'find it under its name in the session list, <https://claude.ai/code>.';
  const OPEN = 'The session **Reached · Review requirements** is open for Remote Control: ';
  try {
    const layout = await connectLayout(mission, 'Reached');
    const { server, state, runLine } = layout;
    const session = (): string | undefined => layout.lines().find((line) => line.startsWith('The session '));
    useHistory('abc1234', 0);

    await runs.startAction(context, '/project', mission, 'Review requirements', [HEADLESS_LINE, INTERACTIVE_LINE], { path: mission });
    const linked = created[created.length - 1];
    writeProgress(linked, 1, 2, 'review-mission-requirements');
    await until(() => runLine()?.includes('line 1 of 2') === true, 'at its headless line');
    assert.strictEqual(session(), undefined, 'a headless line opens no session');
    writeProgress(linked, 2, 2, 'recommend-all-open-questions');
    await until(() => session() !== undefined, 'at its interactive line, the session stands on the post');
    assert.strictEqual(session(), `${OPEN}${LIST}`, 'before the id is written: the name and the list link');
    writeRemoteId(linked, 'session_01AbCdEf');
    await until(() => session() === `${OPEN}open it at <https://claude.ai/code/session_01AbCdEf>, or ${LIST}`, 'after it: the composed link beside them');
    assert.strictEqual(state(), 'running', "a chain's session is no wait");
    const before = server.sent.length;
    await pollsPass();
    assert.strictEqual(server.sent.length, before, 'an id read again sends nothing');
    signalEnd(linked, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Review requirements finished', 'finished');
    assert.strictEqual(session(), undefined, 'the session left, no way into it stands');
    close(linked);
    assert.deepStrictEqual(layout.posted(), [], 'no one was mentioned');
    await layout.end();

    // An unconnected project's chain is handed no Remote Control input and draws nothing.
    const sent = server.sent.length;
    reporting.connected = false;
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission });
    const quiet = created[created.length - 1];
    assert.strictEqual(quiet.remoteControl, undefined);
    signal(quiet);
    await pollsPass();
    close(quiet);
    assert.strictEqual(server.sent.length, sent);
  } finally {
    disconnectLayout();
  }
});

test('on a connected project the task run, of Complete tasks and of Derive and complete tasks alike, is handed --end-session-file after the Remote Control input, named end-session beside the end file, while a chain, one holding an interactive line among them, Auto-assign, a run of no mission, and an unconnected project are handed none', async () => {
  const mission = 'lib/mission_ending/';
  const taskRunArgs = ['loop', '--mission', mission];
  /** The task run's arguments with its own temporary files, which differ from run to run, written as their option alone. */
  const shape = (terminal: StubTerminal): string[] =>
    (terminal.args ?? []).map((arg, index, all) => (['--pause-file', '--session-file'].includes(all[index - 1] ?? '') ? '<file>' : arg));
  try {
    useEditor({ [mission]: 'Ending' });
    reporting.connected = true;
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', taskRunArgs);
    const taskRun = created[created.length - 1];
    assert.strictEqual(taskRun.endSessionFile, path.join(path.dirname(taskRun.endFile as string), 'end-session'), 'the task run is handed one');
    close(taskRun);
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', [HEADLESS_LINE], { path: mission }, () => undefined);
    const chained = created[created.length - 1];
    assert.strictEqual(chained.endSessionFile, undefined, 'the chain of Derive and complete tasks is handed none');
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', taskRunArgs, chained as never);
    const following = created[created.length - 1];
    assert.strictEqual(following.endSessionFile, path.join(path.dirname(following.endFile as string), 'end-session'), 'the task run that follows it is handed one');
    close(chained);
    close(following);
    for (const lines of [[HEADLESS_LINE, INTERACTIVE_LINE], [HEADLESS_LINE]]) {
      await runs.startAction(context, '/project', mission, 'Review requirements', lines, { path: mission });
      const chain = created[created.length - 1];
      assert.ok(chain.remoteControl !== undefined, 'a chain is still handed the Remote Control input');
      assert.strictEqual(chain.endSessionFile, undefined, 'but no end-session request file, whatever its lines');
      close(chain);
    }
    runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
    const assign = created[created.length - 1];
    assert.strictEqual(assign.endSessionFile, undefined, 'Auto-assign is handed none');
    close(assign);
    await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', [INTERACTIVE_LINE], { 'idea path': 'ideas/alpha/' });
    const noMission = created[created.length - 1];
    assert.strictEqual(noMission.endSessionFile, undefined, 'a run of no mission is handed none');
    close(noMission);

    reporting.connected = false;
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', taskRunArgs);
    const unconnected = created[created.length - 1];
    assert.strictEqual(unconnected.endSessionFile, undefined, 'an unconnected project hands none');
    assert.deepStrictEqual(shape(unconnected), shape(taskRun), 'its other arguments as the connected task run has them');
    close(unconnected);
    assert.deepStrictEqual(runs.endableSessions(), [], 'no session is endable once the runs ended');
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
  }
});

test("on a connected project a task reopened on Claude Code waits in needs-you with the way into its session and End session, posted once its session's id is known and removed once the session is left, a click from a listed user writing the task run's end-session request file and typing nothing into its terminal, while a click once it was left is stale, and a task reopened on Codex and a chain's session carry no button", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { END_SESSION_LABEL, END_SESSION_MADE, endSessionButtons, endSessionKey } = require('../discordInbox') as typeof import('../discordInbox');
  const { STALE, NOT_LISTED, answerInteraction } = require('../discordInteractions') as typeof import('../discordInteractions');
  const mission = 'lib/mission_ended/';
  const { root, list, taskContext } = taskProject(mission);
  try {
    const layout = await connectLayout(mission, 'Ended');
    const { server, state, runLine } = layout;
    /** The buttons a click resolves against, as `drawnButtons` in `discordMissions.ts` draws them. */
    const drawn = () => endSessionButtons(runs.endableSessions(), runs.requestEndSession);
    /** Clicks the button whose key is `key` as the user `user`, giving what it came to and the words it was answered with. */
    const click = async (key: string, user = LISTED_USERS[0]): Promise<{ outcome: string; answer?: string }> => {
      const before = server.sent.length;
      const outcome = await answerInteraction(
        { id: '7700000000000000007', application_id: '1100000000000000001', type: 3, token: 'interaction-token', data: { custom_id: key }, member: { user: { id: user } }, message: { id: '1', channel_id: '2' } },
        { rest: layout.rest, actingUsers: LISTED_USERS, buttons: drawn, redraw: () => undefined },
      );
      return { outcome, answer: server.sent.slice(before).find((each) => each.route.startsWith('/interactions/'))?.body.data?.content };
    };
    useHistory('abc1234', 0);

    list('Add The Parser', 'Write The Docs');
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission, '--default', 'claude', 'opus', 'high']);
    const run = created[created.length - 1];
    const request = run.endSessionFile as string;
    assert.ok(request !== undefined, 'the task run is handed its end-session request file as it starts');
    const now = Math.floor(Date.now() / 1000);
    writeSessions(run, [{ title: 'Add The Parser', harness: 'claude', started: now - 60 }]);
    await until(() => runLine()?.endsWith(' · on Add The Parser') === true, 'the task in flight');
    assert.deepStrictEqual(drawn(), [], 'no End session is drawn before the session is reopened');

    writeReopened(run, { title: 'Add The Parser', harness: 'claude', ended_on: null });
    await until(() => drawn().length === 1 && state() === 'waiting', 'the session reopened, the post showing the wait');
    const [button] = drawn();
    const started = (runs.endableSessions()[0] as { run: { started: number } }).run.started;
    assert.deepStrictEqual([button.label, button.key], [END_SESSION_LABEL, endSessionKey({ mission, started }, { task: 'Add The Parser' })]);
    await layout.keep();
    assert.deepStrictEqual(server.inbox(), [], "its message is held while the session's id is awaited");
    writeRemoteId(run, 'session_02XyZ');
    await until(() => server.inbox().length === 1, 'posted once the id is written');
    assert.strictEqual(
      server.inbox()[0].content,
      `${LISTED_MENTIONS} **Ended**: the task **Add The Parser** was handed to you. The session **Ended · Complete tasks** of the task **Add The Parser** is open for Remote Control: open it at <https://claude.ai/code/session_02XyZ>, or find it under its name in the session list, <https://claude.ai/code>.`,
    );
    assert.deepStrictEqual(server.inbox()[0].components, [{ type: 1, components: [{ type: 2, style: 2, label: 'End session', custom_id: button.key }] }]);

    assert.deepStrictEqual(await click(button.key, '3300000000000000009'), { outcome: 'unlisted', answer: NOT_LISTED }, 'a user not listed ends nothing');
    assert.strictEqual(fs.existsSync(request), false);
    assert.strictEqual(runs.requestEndSession(mission, started, 'Write The Docs'), runs.SESSION_NOT_OPEN, 'a request for a task whose session is not open ends nothing');
    assert.strictEqual(fs.existsSync(request), false);
    const terminalArgs = [...(run.args ?? [])];
    assert.deepStrictEqual(await click(button.key), { outcome: 'requested', answer: END_SESSION_MADE });
    assert.strictEqual(fs.existsSync(request), true, "the click writes the task run's end-session request file");
    assert.deepStrictEqual(run.args, terminalArgs, 'nothing about the terminal changes');
    assert.strictEqual(run.disposed, 0, 'and it is not disposed of');

    // The runner takes the request, ends the session, and, its completion commit standing, goes on to the next task.
    fs.rmSync(request);
    fs.rmSync(run.remoteControl?.file as string, { force: true });
    writeReopened(run, undefined);
    await until(() => server.inbox().length === 0, 'the session left, its message is removed');
    assert.deepStrictEqual(drawn(), [], 'no End session is drawn once the session was left');
    assert.deepStrictEqual(await click(button.key), { outcome: 'stale', answer: STALE }, 'a click once it was left is stale');
    assert.strictEqual(fs.existsSync(request), false, 'and writes nothing');

    // The next task, reopened on Codex, waits at the machine: nothing ends it from Discord.
    list('Write The Docs');
    writeSessions(run, [
      { title: 'Add The Parser', harness: 'claude', started: now - 60 },
      { title: 'Write The Docs', harness: 'codex', started: now - 5 },
    ]);
    writeReopened(run, { title: 'Write The Docs', harness: 'codex', ended_on: null });
    await until(() => server.inbox().some((each) => each.content.includes('the task **Write The Docs** was handed to you. Its session on Codex waits')), 'the second task handed over at once');
    assert.strictEqual(server.inbox()[0].components?.length ?? 0, 0, 'with no button');
    assert.deepStrictEqual(drawn(), [], 'a task reopened on Codex carries no End session');
    assert.strictEqual(runs.requestEndSession(mission, started, 'Write The Docs'), runs.SESSION_NOT_OPEN);
    signalEnd(run, { outcome: 'stopped', ended_on: null } as never);
    await until(() => state() === 'stopped', 'the run stopped, as when a session is left at the machine');
    close(run);

    // A chain's session is left at the machine or through Remote Control: no button stands for it.
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission });
    const chain = created[created.length - 1];
    writeProgress(chain, 1, 1, 'recommend-all-open-questions');
    await until(() => layout.lines().some((line) => line.startsWith('The session **Ended · Review requirements** is open')), "the chain's session stands on the post");
    assert.deepStrictEqual(drawn(), []);
    assert.deepStrictEqual(server.inbox(), []);
    signalEnd(chain, { outcome: 'finished' });
    await pollsPass();
    close(chain);
    await layout.end();
  } finally {
    disconnectLayout();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the remote session's id of a task reopened on Claude Code is told once, from that session's own transcript or from the id file, whichever gives it first, a record the transcript held before the reopening and the transcript of a task reopened on Codex naming none", async () => {
  const mission = 'lib/mission_linked/';
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-linked-task-run-'));
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-linked-home-'));
  const projects = path.join(fakeHome, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
  fs.mkdirSync(projects, { recursive: true });
  /** Appends `records` to the transcript of the session `id`, one per line, as Claude Code does. */
  const transcribe = (id: string, ...records: unknown[]): void =>
    fs.appendFileSync(path.join(projects, `${id}.jsonl`), records.map((each) => `${JSON.stringify(each)}\n`).join(''));
  const bridgeSession = (id: string) => ({ type: 'bridge-session', sessionId: 'any', bridgeSessionId: `cse_${id}`, lastSequenceNum: 0 });
  const bridgeStatus = (id: string) => ({
    type: 'system',
    subtype: 'bridge_status',
    content: `/remote-control is active · Continue here, on your phone, or at https://claude.ai/code/session_${id}`,
    url: `https://claude.ai/code/session_${id}`,
  });
  const taskContext = { ...context, workspaceState: { get: () => undefined, update: () => Promise.resolve() } } as unknown as import('vscode').ExtensionContext;
  const linked = (): string[] => reporting.told.filter((each) => each.startsWith('session linked'));
  const opened = (): string[] => reporting.told.filter((each) => each.startsWith('session opened'));
  const NAME = 'Linked · Complete tasks';
  const TITLES = ['Status First', 'Session First', 'File First', 'On Codex'];
  try {
    process.env.HOME = fakeHome;
    reporting.connected = true;
    reporting.told.length = 0;
    useEditor({ [mission]: 'Linked' });
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission]);
    const run = created[created.length - 1];
    /** Reaches the task at `index`, whose session is `session-<index>`, and reopens it for the person. */
    const reopen = async (index: number): Promise<void> => {
      const harness = (at: number): string => (at === 3 ? 'codex' : 'claude');
      writeSessions(run, TITLES.slice(0, index + 1).map((title, at) => ({ title, harness: harness(at), started: 1764251405 + at })));
      writeReopened(run, { title: TITLES[index], harness: harness(index), ended_on: null });
      const told = `reopened Complete tasks ${JSON.stringify({ title: TITLES[index], harness: harness(index) })}`;
      await until(() => reporting.told.includes(told), `${TITLES[index]} reopened`);
    };
    /** Ends the reopened task, the runner taking its progress file and its id file away. */
    const end = async (): Promise<void> => {
      fs.rmSync(run.remoteControl?.file as string, { force: true });
      writeReopened(run, undefined);
      const before = reporting.told.length;
      await until(() => reporting.told.slice(before).some((each) => each.startsWith('session left')), 'the session left');
    };

    // The transcript gives the id first, by its `bridge_status` record; the hook's file then tells nothing more.
    transcribe('session-0', { type: 'user', message: { content: 'Go' } }, bridgeSession('01Earlier'), bridgeStatus('01Earlier'));
    await reopen(0);
    await pollsPass();
    assert.strictEqual(opened().length, 1);
    assert.deepStrictEqual(linked(), [], 'what the transcript held before the reopening names no open session');
    transcribe('session-0', { type: 'user', message: { content: 'https://claude.ai/code/session_01Quoted' } }, bridgeStatus('01Status'));
    await until(() => linked().length === 1, 'the link told from the transcript');
    assert.deepStrictEqual(linked(), [`session linked Complete tasks ${NAME} session_01Status`]);
    transcribe('session-0', bridgeSession('01Status'));
    writeRemoteId(run, 'session_01Status');
    await pollsPass();
    assert.strictEqual(linked().length, 1, 'the id file holding it later tells nothing more');
    await end();

    // The transcript gives it first by its `bridge-session` record, in the form the link takes.
    transcribe('session-1', { type: 'user', message: { content: 'Go' } });
    await reopen(1);
    await pollsPass();
    transcribe('session-1', bridgeSession('02Session'));
    await until(() => linked().length === 2, 'the link told from the transcript');
    assert.strictEqual(linked()[1], `session linked Complete tasks ${NAME} session_02Session`);
    transcribe('session-1', bridgeStatus('02Session'));
    writeRemoteId(run, 'session_02Session');
    await pollsPass();
    assert.strictEqual(linked().length, 2);
    await end();

    // The id file gives it first; the transcript's records then tell nothing more.
    transcribe('session-2', { type: 'user', message: { content: 'Go' } });
    await reopen(2);
    await pollsPass();
    assert.strictEqual(linked().length, 2);
    writeRemoteId(run, 'session_03File');
    await until(() => linked().length === 3, 'the link told from the id file');
    assert.strictEqual(linked()[2], `session linked Complete tasks ${NAME} session_03File`);
    transcribe('session-2', bridgeSession('03File'), bridgeStatus('03File'));
    await pollsPass();
    assert.strictEqual(linked().length, 3, 'the transcript holding it later tells nothing more');
    await end();

    // A task reopened on Codex opens no session, so nothing is read for it.
    await reopen(3);
    transcribe('session-3', bridgeSession('04Codex'), bridgeStatus('04Codex'));
    await pollsPass();
    assert.strictEqual(opened().length, 3);
    assert.strictEqual(linked().length, 3);
    close(run);
  } finally {
    process.env.HOME = home;
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

/** The lines of the shipped recipe `name`, which holds one variant. */
function shippedLines(name: string): string[] {
  const lines = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES).find((recipe) => recipe.name === name)?.variants[0].lines;
  assert.ok(lines !== undefined && lines.length > 0, `the shipped ${name} has its line`);
  return lines;
}

/** Sets what the stub's editor stands for for the ideas' end notifications, clearing every notification seen. */
function useIdeaEditor(titles: Record<string, string>, active: string[] = [], focused = true): void {
  useEditor({}, [], focused);
  ideaEditor.titles = titles;
  ideaEditor.active = new Set(active);
  ideaEditor.opened.length = 0;
}

test("a run started on an existing idea, the promotion included, is held under the idea's path and handed an end file, and a second start while it goes, a send to Claude Desktop included, starts nothing and brings its terminal forward", async () => {
  useIdeaEditor({});
  events.length = 0;
  const idea = { idea: 'ideas/alpha/' };
  assert.strictEqual(await runs.startAction(context, '/project', idea, 'promote-mission-idea-to-delivery', shippedLines('promote-mission-idea-to-delivery'), { 'idea path': 'ideas/alpha/' }, undefined, 'sonnet medium'), true);
  const run = created[created.length - 1];
  assert.strictEqual(run.name, 'Gurita: promote-mission-idea-to-delivery (ideas/alpha/)');
  assert.ok(run.endFile !== undefined, 'it is handed an end file');
  assert.strictEqual(run.env?.GURITA_IDEA_PATH, 'ideas/alpha/');
  assert.deepStrictEqual(runs.runningIdeas(), ['ideas/alpha/']);
  assert.deepStrictEqual(runs.runningMissions(), [], "it is no mission's run");
  assert.deepStrictEqual(runs.runNotes(), [], 'and is posted to no mission page');
  assert.deepStrictEqual(events, ['started '], 'its start is told');
  const note = runs.ideaRunNote('ideas/alpha/');
  assert.deepStrictEqual([note?.recipe, note?.variant, typeof note?.started], ['promote-mission-idea-to-delivery', 'sonnet medium', 'number']);

  const count = created.length;
  const sent = opened.length;
  const shown = run.shown;
  for (const lines of [shippedLines('review-mission-idea'), ['claude-desktop "/gurita:review-mission-idea --idea <idea path>"; # interactive']]) {
    assert.strictEqual(await runs.startAction(context, '/project', idea, 'review-mission-idea', lines, { 'idea path': 'ideas/alpha/' }), false);
  }
  assert.strictEqual(created.length, count, 'a second start starts nothing');
  assert.strictEqual(opened.length, sent, 'and sends nothing');
  assert.deepStrictEqual(notifications, [runs.IDEA_ALREADY_RUNNING, runs.IDEA_ALREADY_RUNNING]);
  assert.strictEqual(run.shown, shown + 2, "each brings the going run's terminal forward");
  assert.strictEqual(runs.bringRunTerminal(idea), true);
  assert.strictEqual(runs.bringRunTerminal('ideas/alpha/'), false, 'no mission at that path has a run');

  // Another idea, and a mission, are held apart.
  assert.strictEqual(await runs.startAction(context, '/project', { idea: 'ideas/beta/' }, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/beta/' }), true);
  const other = created[created.length - 1];
  runs.startChain(context, '/project', 'ideas/mission_gamma/', 'review', ['echo review'], { path: 'ideas/mission_gamma/' });
  const mission = created[created.length - 1];
  assert.deepStrictEqual(runs.runningIdeas(), ['ideas/alpha/', 'ideas/beta/']);
  assert.deepStrictEqual(runs.runningMissions(), ['ideas/mission_gamma/']);
  for (const terminal of [run, other, mission]) {
    close(terminal);
  }
  assert.deepStrictEqual(runs.runningIdeas(), []);

  // A run that opens a new idea belongs to nothing.
  assert.strictEqual(await runs.startAction(context, '/project', undefined, 'discuss-new-mission-idea', shippedLines('discuss-new-mission-idea'), { 'idea description': 'Talk one through.' }), true);
  const opening = created[created.length - 1];
  assert.strictEqual(opening.name, 'Gurita: discuss-new-mission-idea');
  assert.strictEqual(opening.endFile, undefined, 'it is handed no end file');
  assert.deepStrictEqual(runs.runningIdeas(), [], 'and is held for no idea');
  close(opening);
});

test("an idea is released the moment its run's end file stands, its terminal still open, and waits on the user only while a run of it stopped, none is going, and that run's terminal is open", async () => {
  useIdeaEditor({});
  const idea = { idea: 'ideas/alpha/' };
  const start = (): StubTerminal => {
    assert.strictEqual(runs.startChain(context, '/project', idea, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/alpha/' }), true);
    return created[created.length - 1];
  };
  const released = (): Promise<void> => until(() => runs.runningIdeas().length === 0, 'the idea is released at the end file');

  const stopped = start();
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'a run going is no wait');
  events.length = 0;
  signal(stopped, 'stopped');
  await released();
  assert.deepStrictEqual(events, ['ended '], 'the end is told at the end file');
  assert.strictEqual(stopped.disposed, 0, 'the terminal is left open');
  assert.strictEqual(runs.ideaRunNote('ideas/alpha/'), undefined);
  assert.deepStrictEqual(runs.stoppedIdeas(), ['ideas/alpha/'], 'a stopped run whose terminal is open waits');
  assert.deepStrictEqual([runs.stoppedMissions(), runs.waitingMissions()], [[], []], 'no mission does');

  const finished = start();
  assert.strictEqual(stopped.disposed, 1, 'a new run closes the waiting terminal first');
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'and ends the wait');
  signal(finished);
  await released();
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'a finished run whose terminal is open is no wait');
  close(finished);

  const left = start();
  signal(left, 'stopped');
  await released();
  assert.deepStrictEqual(runs.stoppedIdeas(), ['ideas/alpha/']);
  close(left);
  assert.deepStrictEqual(runs.stoppedIdeas(), [], "the terminal's close ends the wait");

  const killed = start();
  close(killed);
  assert.deepStrictEqual(runs.ideaLastRun('ideas/alpha/'), { outcome: 'stopped' }, 'a run closed before its end file stood is reported stopped');
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'and waits on no one');
});

test("an idea's last run is reported by how it ended alone, with a stopped chain's recipe line and skill, no commit read, until its next run starts, and on a connected project it is reported as the idea's run", async () => {
  useIdeaEditor({});
  useHistory('1111111111111111111111111111111111111111', 1);
  reporting.connected = true;
  reporting.told.length = 0;
  try {
    const idea = { idea: 'ideas/alpha/' };
    runs.startChain(context, '/project', idea, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/alpha/' });
    const stopped = created[created.length - 1];
    assert.strictEqual(runs.ideaLastRun('ideas/alpha/'), undefined, "a run's start clears the report before it");
    assert.ok(stopped.progressFile !== undefined);
    const [started] = reporting.told.map((each) => JSON.parse(each.slice('started '.length)));
    assert.deepStrictEqual([started.mission, started.idea, started.recipe], ['ideas/alpha/', true, 'review-mission-idea']);
    signalEnd(stopped, { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' });
    await until(() => runs.runningIdeas().length === 0, 'the run ends');
    assert.deepStrictEqual(runs.ideaLastRun('ideas/alpha/'), { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' });
    close(stopped);
    assert.ok(runs.ideaLastRun('ideas/alpha/') !== undefined, "the report outlives the terminal's close");
    runs.startChain(context, '/project', idea, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/alpha/' });
    const finished = created[created.length - 1];
    signalEnd(finished, { outcome: 'finished' });
    await until(() => runs.runningIdeas().length === 0, 'the next run ends');
    assert.deepStrictEqual(runs.ideaLastRun('ideas/alpha/'), { outcome: 'finished' });
    close(finished);
    assert.deepStrictEqual([history.heads, history.reads], [[], []], 'git is read for neither');
    assert.deepStrictEqual(reporting.told.filter((each) => each.startsWith('ended ')), [
      'ended review-mission-idea {"end":{"outcome":"stopped","line":1,"total":1,"skill":"review-mission-idea"}}',
      'ended review-mission-idea {"end":{"outcome":"finished"}}',
    ]);
    assert.deepStrictEqual(runs.lastRunReports().filter((report) => report.mission.startsWith('ideas/alpha/')), [], "nor noted among the missions' last runs");
  } finally {
    reporting.connected = false;
    useHistory(undefined, undefined);
  }
});

test("an idea's run holding a headless line notifies its end while the idea's window is not in view, Open idea opening that window, and a run of one interactive line alone notifies nothing", async () => {
  const run = async (name: string, document: { outcome: string; line?: number; total?: number; skill?: string }): Promise<void> => {
    runs.startChain(context, '/project', { idea: 'ideas/alpha/' }, name, shippedLines(name), { 'idea path': 'ideas/alpha/' });
    const terminal = created[created.length - 1];
    signalEnd(terminal, document);
    await until(() => runs.runningIdeas().length === 0, `the ${name} run ends`);
    await pollsPass();
    close(terminal);
  };
  try {
    const titles = { 'ideas/alpha/': 'Alpha idea' };
    useIdeaEditor(titles, ['ideas/beta/']);
    editor.choose = runs.OPEN_IDEA_ACTION;
    await run('review-mission-idea', { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' });
    assert.deepStrictEqual(notifications, ['Alpha idea: review-mission-idea stopped at line 1 of 1 (review-mission-idea).'], 'told once');
    assert.deepStrictEqual(notificationItems, [[runs.OPEN_IDEA_ACTION]]);
    assert.deepStrictEqual(ideaEditor.opened, ['ideas/alpha/'], "the button opens the idea's window");
    assert.deepStrictEqual(editor.opened, [], "and no mission's");

    useIdeaEditor(titles, ['ideas/alpha/']);
    await run('promote-mission-idea-to-delivery', { outcome: 'finished' });
    assert.deepStrictEqual(notifications, [], "nothing is told while the idea's window is in view");

    useIdeaEditor(titles, ['ideas/alpha/'], false);
    await run('promote-mission-idea-to-delivery', { outcome: 'finished' });
    assert.deepStrictEqual(notifications, ['Alpha idea: promote-mission-idea-to-delivery finished.'], 'VS Code not focused, it is');

    useIdeaEditor(titles);
    for (const name of ['discuss-in-mission-idea-context', 'discuss-in-mission-idea-context-on-decision']) {
      await run(name, { outcome: 'finished' });
    }
    assert.deepStrictEqual(notifications, [], 'a run of one interactive line alone tells nothing');
  } finally {
    useIdeaEditor({});
  }
});

test("on a connected project every run on an existing idea is handed a progress file and --remote-control, named for the idea's title, or its path, and the action, its other arguments an unconnected run's, while an unconnected project's, and the run that opens a new idea, are handed neither", async () => {
  const names = ['review-mission-idea', 'discuss-mission-idea-open-question-with-input', 'discuss-in-mission-idea-context', 'discuss-in-mission-idea-context-on-decision', 'promote-mission-idea-to-delivery'];
  const startAll = async (): Promise<StubTerminal[]> => {
    const count = created.length;
    for (const name of names) {
      await runs.startAction(context, '/project', { idea: 'ideas/alpha/' }, name, shippedLines(name), { 'idea path': 'ideas/alpha/', 'Short Title': 'Where It Lives' });
      close(created[created.length - 1]);
    }
    return created.slice(count);
  };
  const opening = async (): Promise<StubTerminal> => {
    await runs.startAction(context, '/project', undefined, 'discuss-new-mission-idea', shippedLines('discuss-new-mission-idea'), { 'idea description': 'Talk one through.' });
    const terminal = created[created.length - 1];
    close(terminal);
    return terminal;
  };
  try {
    useIdeaEditor({ 'ideas/alpha/': 'Alpha idea' });
    reporting.connected = true;
    const connected = await startAll();
    assert.deepStrictEqual(connected.map((terminal) => terminal.remoteControl?.name), names.map((name) => `Alpha idea · ${name}`));
    assert.ok(connected.every((terminal) => terminal.progressFile !== undefined && terminal.endSessionFile === undefined));
    reporting.told.length = 0;
    const opened = await opening();
    assert.deepStrictEqual([opened.endFile, opened.progressFile, opened.remoteControl], [undefined, undefined, undefined], 'it has no idea to belong to');
    assert.deepStrictEqual(reporting.told, [], 'and is reported to no one');
    useIdeaEditor({});
    assert.strictEqual((await startAll())[0].remoteControl?.name, 'ideas/alpha/ · review-mission-idea');

    reporting.connected = false;
    reporting.told.length = 0;
    const unconnected = await startAll();
    assert.ok(unconnected.every((terminal) => terminal.endFile !== undefined && terminal.progressFile === undefined && terminal.remoteControl === undefined));
    assert.deepStrictEqual(reporting.told, []);
    assert.deepStrictEqual(connected.map((terminal) => terminal.args), unconnected.map((terminal) => terminal.args));
    assert.deepStrictEqual(connected.map((terminal) => terminal.env), unconnected.map((terminal) => terminal.env));
    assert.deepStrictEqual((await opening()).args, opened.args);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useIdeaEditor({});
  }
});

test("a connected idea's interactive session stands with its way in on the idea's post while it is open and nowhere once it is left, and a stopped run of the idea waits in needs-you until another run starts or its terminal is closed", async () => {
  const { parseIdeaDocument } = require('../ideaDocument') as typeof import('../ideaDocument');
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const path = 'ideas/spark/';
  const document = parseIdeaDocument('# Spark\n\n## Goal\n\nA goal.\n\n## Open questions\n\n### Where It Lives\n\nWhere?\n');
  const LIST = 'find it under its name in the session list, <https://claude.ai/code>.';
  const OPEN = 'The session **Spark · discuss-in-mission-idea-context** is open for Remote Control: ';
  const PLAIN = '**Open questions** standing.\nOpen questions: 1';
  try {
    const layout = await connectLayout('lib/mission_beside/', 'Beside', { path, title: 'Spark', document, state: { state: 'open-questions', count: 1 } });
    useIdeaEditor({ [path]: 'Spark' });
    const { server } = layout;
    const content = (): string => server.postsIn('development-ideas')[0].message.content;
    const start = async (name: string): Promise<StubTerminal> => {
      await runs.startAction(context, '/project', { idea: path }, name, shippedLines(name), { 'idea path': path, 'Short Title': 'Where It Lives' });
      return created[created.length - 1];
    };
    assert.strictEqual(content(), PLAIN);

    const talk = await start('discuss-in-mission-idea-context');
    writeProgress(talk, 1, 1, 'discuss-in-mission-idea-context');
    await until(() => content() === `${PLAIN}\n${OPEN}${LIST}`, 'the way in is drawn');
    writeRemoteId(talk, 'session_01Spark');
    await until(() => content() === `${PLAIN}\n${OPEN}open it at <https://claude.ai/code/session_01Spark>, or ${LIST}`, 'with the direct link once its id is known');
    signalEnd(talk, { outcome: 'finished', ended_on: null } as never);
    await until(() => content() === PLAIN, 'the session left, its way in is taken out');
    await layout.keep();
    assert.deepStrictEqual(layout.posted(), [], 'neither the session, the finished run, nor the open question is a wait');
    close(talk);

    const stop = async (): Promise<StubTerminal> => {
      const run = await start('review-mission-idea');
      writeProgress(run, 1, 1, 'review-mission-idea');
      signalEnd(run, { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea', ended_on: 'No idea resolved' } as never);
      await until(() => server.inbox().length === 1, 'the stop waits');
      return run;
    };
    const first = await stop();
    assert.strictEqual(
      server.inbox()[0].content,
      `${LISTED_MENTIONS} **Spark**: review-mission-idea stopped at line 1 of 1 (review-mission-idea). It is settled at the machine.\nRun ended on: No idea resolved`,
    );
    assert.strictEqual(content(), PLAIN, 'the post says nothing of it');
    const next = await start('review-mission-idea');
    assert.strictEqual(first.disposed, 1);
    await until(() => server.inbox().length === 0, 'another run of the idea ends the wait');
    signalEnd(next, { outcome: 'finished', ended_on: null } as never);
    await until(() => runs.runningIdeas().length === 0, 'it finishes');
    close(next);
    const last = await stop();
    close(last);
    await layout.keep();
    assert.deepStrictEqual(server.inbox(), [], 'so does closing its terminal');
    assert.deepStrictEqual(layout.lines()[0], '**Idle** at its next step.', "the mission beside it is told of none of the idea's runs");
    await layout.end();
  } finally {
    useIdeaEditor({});
    disconnectLayout();
  }
});

test("a run's terminal carries the codicon kept for the mission or the idea it runs under in the colour kept for it, a promotion run and a run of the promoted mission alike the idea's, and a run following another its mission's, and a run under no path the default icon", async () => {
  const mission = 'lib/mission_tinted/';
  const idea = 'ideas/tinted/';
  const promoted = 'lib/mission_promoted/';
  const ofMission = { iconPath: new StubThemeIcon('robot'), color: new StubThemeColor('terminal.ansiBlue') };
  const ofIdea = { iconPath: new StubThemeIcon('gift'), color: new StubThemeColor('terminal.ansiCyan') };
  const last = (): StubTerminal => created[created.length - 1];
  const promote = shippedLines('promote-mission-idea-to-delivery');
  // The stored marks of a mission, an idea, and the mission it was promoted to, as `keptMarks` hands them out.
  storage.set(COLOURS_KEY, { missions: { [mission]: 'terminal.ansiBlue', [promoted]: 'terminal.ansiCyan' }, ideas: { [idea]: 'terminal.ansiCyan' } });
  storage.set(ICONS_KEY, { missions: { [mission]: 'robot', [promoted]: 'gift' }, ideas: { [idea]: 'gift' } });
  try {
    assert.strictEqual(runs.startChain(context, '/project', mission, 'review', ['echo review'], {}), true);
    const chain = last();
    assert.deepStrictEqual(chain.icon, ofMission, "a mission's chain");
    const assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign'], () => false, () => undefined, chain as never);
    assert.ok(assign !== undefined);
    assert.notStrictEqual(last(), chain);
    assert.deepStrictEqual(last().icon, ofMission, 'the Auto-assign run following it');
    const assigned = last();
    assert.strictEqual(runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop'], assigned as never), true);
    assert.notStrictEqual(last(), assigned);
    assert.deepStrictEqual(last().icon, ofMission, 'and the task run following that');
    const tasks = last();
    [chain, assigned, tasks].forEach(close);

    for (const name of ['review-mission-idea', 'promote-mission-idea-to-delivery']) {
      assert.strictEqual(await runs.startAction(context, '/project', { idea }, name, name === 'review-mission-idea' ? shippedLines(name) : promote, { 'idea path': idea }), true);
      assert.deepStrictEqual(last().icon, ofIdea, `${name} on an idea`);
      close(last());
    }
    assert.strictEqual(runs.startChain(context, '/project', promoted, 'review', ['echo review'], {}), true);
    assert.deepStrictEqual(last().icon, ofIdea, "a run of the promoted mission carries its idea's icon and colour");
    close(last());

    assert.strictEqual(runs.startChain(context, '/project', undefined, 'discuss-new-mission-idea', ['echo idea'], {}), true);
    assert.deepStrictEqual(last().icon, {}, 'a run under no path is given neither option');
    close(last());

    storage.clear();
    assert.strictEqual(runs.startChain(context, '/project', mission, 'review', ['echo review'], {}), true);
    assert.deepStrictEqual(last().icon, { iconPath: new StubThemeIcon('rocket') }, 'with no icon and no colour kept a mission carries the uncoloured rocket');
    close(last());
    assert.strictEqual(runs.startChain(context, '/project', { idea }, 'review-mission-idea', ['echo review'], {}), true);
    assert.deepStrictEqual(last().icon, { iconPath: new StubThemeIcon('lightbulb') }, 'and an idea the uncoloured light bulb');
    close(last());
  } finally {
    storage.clear();
  }
});

/** One entry of a step session file, as the runner writes it. */
function stepEntry(line: number, total: number, skill: string | null, id: string): Record<string, unknown> {
  return { line, total, skill, harness: 'claude', session_id: id, started: 1795791005 };
}

/** Writes the session file the chain or the Auto-assign run of `terminal` was handed as the runner does as its line `line` starts, whole and at once. */
function writeStep(terminal: StubTerminal, line: number, ...sessions: Record<string, unknown>[]): void {
  assert.ok(terminal.stepSessionFile !== undefined, 'the run was handed a session file');
  const beside = `${terminal.stepSessionFile}.writing`;
  fs.writeFileSync(beside, JSON.stringify({ line, sessions }));
  fs.renameSync(beside, terminal.stepSessionFile);
}

test("every chain and Auto-assign run of a mission or an idea is handed a session file of its own, on a project connected to Discord or not, its progress file only on a connected one, and a run of neither none", async () => {
  const mission = 'lib/mission_stepped/';
  try {
    for (const connected of [false, true]) {
      reporting.connected = connected;
      const count = created.length;
      const last = (): StubTerminal => created[created.length - 1];
      runs.startChain(context, '/project', mission, 'Review requirements', ['echo review'], { path: mission });
      close(last());
      runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, () => undefined);
      close(last());
      runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
      close(last());
      await runs.startAction(context, '/project', { idea: 'ideas/stepped/' }, 'Review idea', ['echo review'], { 'idea path': 'ideas/stepped/' });
      close(last());
      const started = created.slice(count);
      const files = started.map((terminal) => terminal.stepSessionFile);
      assert.ok(files.every((file) => file !== undefined), 'each is handed one');
      assert.strictEqual(new Set(files).size, 4, 'and each its own');
      assert.ok(files.every((file) => !fs.existsSync(path.dirname(file as string))), 'its directory gone once the terminal closed');
      assert.deepStrictEqual(started.map((terminal) => terminal.progressFile !== undefined), Array(4).fill(connected));
      await runs.startAction(context, '/project', undefined, 'discuss-new-mission-idea', ['echo open'], {});
      assert.strictEqual(last().stepSessionFile, undefined, 'a run of neither is handed none');
      close(last());
    }
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
  }
});

test("a mission chain's running step's session is held under the mission's path with its line, total, and skill, a retry's in place of its step's first, let go at a step reporting none, and gone with the run", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_steps/';
  const session = (): unknown => runs.runningStepSession(mission);
  try {
    assert.strictEqual(session(), undefined);
    runs.startChain(context, '/project', mission, 'Review requirements', ['echo one', 'echo two', 'echo three'], { path: mission });
    const chain = created[created.length - 1];
    await pollsPass();
    assert.strictEqual(session(), undefined, 'none is known before the runner reports one');

    const first = stepEntry(1, 3, 'derive-tasks', 'id-1');
    writeStep(chain, 1, first);
    await until(() => session() !== undefined, 'the first step reported');
    assert.deepStrictEqual(session(), { line: 1, total: 3, skill: 'derive-tasks', harness: 'claude', sessionId: 'id-1' });
    assert.strictEqual(runs.runningStepSession('lib/mission_other/'), undefined, 'of that mission alone');
    assert.strictEqual(runs.runningStepSession({ idea: mission }), undefined, 'and of no idea at the path');

    const retried = stepEntry(1, 3, 'derive-tasks', 'id-2');
    writeStep(chain, 1, retried);
    await until(() => runs.runningStepSession(mission)?.sessionId === 'id-2', "the retry's session takes its place");

    writeStep(chain, 2, retried);
    await until(() => session() === undefined, 'the session is let go once a step reporting none starts');

    writeStep(chain, 3, retried, stepEntry(3, 3, null, 'id-3'));
    await until(() => session() !== undefined, 'the third step reported');
    assert.deepStrictEqual(session(), { line: 3, total: 3, harness: 'claude', sessionId: 'id-3' }, 'a line invoking no skill naming none');

    signal(chain);
    await until(() => runs.runningMissions().length === 0, 'the run ends at its end file');
    assert.strictEqual(session(), undefined, 'nothing is held past the run');
    close(chain);
    assert.strictEqual(fs.existsSync(path.dirname(chain.stepSessionFile as string)), false);

    runs.startChain(context, '/project', mission, 'Review requirements', ['echo one'], { path: mission });
    const killed = created[created.length - 1];
    writeStep(killed, 1, stepEntry(1, 1, null, 'id-4'));
    await until(() => session() !== undefined, 'the next run reports its own');
    close(killed);
    assert.strictEqual(session(), undefined, 'a terminal closed mid-run lets it go too');
    assert.strictEqual(fs.existsSync(path.dirname(killed.stepSessionFile as string)), false);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test("an idea's run and an Auto-assign run hold their running step's session under the idea's and the mission's path", async () => {
  const idea = { idea: 'ideas/steps/' };
  await runs.startAction(context, '/project', idea, 'Review idea', ['echo review'], { 'idea path': idea.idea });
  const review = created[created.length - 1];
  writeStep(review, 1, stepEntry(1, 1, 'review-mission-idea', 'idea-1'));
  await until(() => runs.runningStepSession(idea) !== undefined, "the idea's step reported");
  assert.deepStrictEqual(runs.runningStepSession(idea), { line: 1, total: 1, skill: 'review-mission-idea', harness: 'claude', sessionId: 'idea-1' });
  assert.strictEqual(runs.runningStepSession(idea.idea), undefined, 'under the idea, not a mission');
  close(review);
  assert.strictEqual(runs.runningStepSession(idea), undefined);

  const mission = 'lib/mission_assigned/';
  const assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined) as unknown as StubTerminal;
  writeStep(assign, 1, stepEntry(1, 1, null, 'assign-1'));
  await until(() => runs.runningStepSession(mission) !== undefined, "the assigning line's session reported");
  assert.deepStrictEqual(runs.runningStepSession(mission), { line: 1, total: 1, harness: 'claude', sessionId: 'assign-1' });
  close(assign);
  assert.strictEqual(runs.runningStepSession(mission), undefined);
  assert.strictEqual(fs.existsSync(path.dirname(assign.stepSessionFile as string)), false);
});

test("a run following a chain holds its own step's session alone, and the chain's session file is taken away at the chain's end file while its terminal still waits", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_followed/';
  try {
    let assign: StubTerminal | undefined;
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, (terminal) => {
      assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined, terminal) as unknown as StubTerminal;
    });
    const chain = created[created.length - 1];
    writeStep(chain, 1, stepEntry(1, 1, 'derive-tasks', 'chain-1'));
    await until(() => runs.runningStepSession(mission)?.sessionId === 'chain-1', "the chain's step reported");
    fs.writeFileSync(finishedFileOf(chain), '');
    await until(() => assign !== undefined, 'the run following it starts');
    assert.strictEqual(runs.runningStepSession(mission), undefined, "the chain's session stands for it no longer");
    const followed = assign as StubTerminal;
    writeStep(followed, 1, stepEntry(1, 1, null, 'assign-1'));
    signal(chain);
    await until(() => !fs.existsSync(path.dirname(chain.stepSessionFile as string)), "the chain's session file is taken away");
    await until(() => runs.runningStepSession(mission)?.sessionId === 'assign-1', "the following run's step reported");
    close(chain);
    assert.strictEqual(runs.runningStepSession(mission)?.sessionId, 'assign-1', "the chain's close leaves it");
    close(followed);
  } finally {
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

/** Resolves after a short while, as the keeping of an Auto-assign run's results does. */
function resultsKept(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

/** The ends the `runs` listener was told of, each asserted to follow its own run's start, told with its subject released. */
function endsTold(): import('../runs').SubjectRunEnd[] {
  const ends: import('../runs').SubjectRunEnd[] = [];
  subjectsTold.forEach(({ told, run, end, running }, index) => {
    if (told === 'ended') {
      assert.ok(subjectsTold.slice(0, index).some((each) => each.told === 'started' && each.run === run), 'the run of an end is the one its start told');
      assert.strictEqual(running, false, 'its subject is released by then');
      ends.push(end as import('../runs').SubjectRunEnd);
    } else {
      assert.strictEqual(running, true, 'a start is told once its subject is held');
    }
  });
  return ends;
}

test("each run of a mission or an idea is told by its subject as it starts and once as it ends, a finished one as done and a stopped one not, with the line it stopped on, on a project connected to Discord or not, and a run of neither is not told", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const subjects: import('../runs').RunSubject[] = ['lib/mission_told/', { idea: 'ideas/told/' }];
  try {
    for (const connected of [false, true]) {
      reporting.connected = connected;
      for (const subject of subjects) {
        const start = (): StubTerminal => {
          subjectsTold.length = 0;
          assert.strictEqual(runs.startChain(context, '/project', subject, 'Review', [HEADLESS_LINE, HEADLESS_LINE], { path: 'lib/mission_told/' }), true);
          assert.deepStrictEqual(subjectsTold.map(({ told, run }) => [told, run]), [['started', { subject, action: { name: 'Review', lines: [HEADLESS_LINE, HEADLESS_LINE], values: { path: 'lib/mission_told/' } } }]]);
          return created[created.length - 1];
        };
        const finished = start();
        signalEnd(finished, { outcome: 'finished' });
        await until(() => subjectsTold.length === 2, 'the end is told at the end file, the terminal still open');
        close(finished);
        await resultsKept();
        assert.deepStrictEqual(endsTold(), [{ done: true }], 'and not again as the terminal closes');

        const stopped = start();
        signalEnd(stopped, { outcome: 'stopped', line: 2, total: 2, skill: 'derive-tasks' });
        await until(() => subjectsTold.length === 2, 'the stop is told');
        assert.deepStrictEqual(endsTold(), [{ done: false, line: 2, total: 2, skill: 'derive-tasks' }]);

        // The next run disposes of the stopped one's terminal, which tells nothing more of it.
        const closing = start();
        assert.strictEqual(stopped.disposed, 1);
        signalEnd(closing, { outcome: 'finished' });
        closeFor(closing, 'Process');
        assert.deepStrictEqual(endsTold(), [{ done: true }], 'a run that finished and closed by itself is done');
        const killed = start();
        closeFor(killed, 'User');
        assert.deepStrictEqual(endsTold(), [{ done: false }], 'a terminal closed early is not');
      }
    }
    subjectsTold.length = 0;
    runs.startChain(context, '/project', undefined, 'New idea', [INTERACTIVE_LINE], { 'idea description': 'An idea' });
    closeFor(created[created.length - 1], 'User');
    assert.deepStrictEqual(subjectsTold, []);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test('a run made of one interactive line is done once the user closed its terminal, and not when its process ended with no end file, nor is a run of further lines the user closed', async () => {
  const mission = 'lib/mission_interactive/';
  const ended = async (lines: string[], reason: keyof typeof EXIT_REASONS): Promise<import('../runs').SubjectRunEnd[]> => {
    subjectsTold.length = 0;
    await runs.startAction(context, '/project', mission, 'Discuss', lines, { path: mission });
    closeFor(created[created.length - 1], reason);
    return endsTold();
  };
  assert.deepStrictEqual(await ended([INTERACTIVE_LINE], 'User'), [{ done: true }]);
  assert.deepStrictEqual(await ended([INTERACTIVE_LINE], 'Process'), [{ done: false }]);
  assert.deepStrictEqual(await ended([HEADLESS_LINE], 'User'), [{ done: false }]);
  assert.deepStrictEqual(await ended([HEADLESS_LINE, INTERACTIVE_LINE], 'User'), [{ done: false }]);
  assert.deepStrictEqual(await ended([INTERACTIVE_LINE, CHAIN_LAST], 'User'), [{ done: false }], 'its line for Claude Desktop was never sent');
});

test('a task run is done once it finished, and not when it was paused on request or its terminal closed', async () => {
  const mission = 'lib/mission_tasks_told/';
  const start = (): StubTerminal => {
    subjectsTold.length = 0;
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission]);
    return created[created.length - 1];
  };
  const finished = start();
  signal(finished);
  await until(() => subjectsTold.length === 2, 'the end is told');
  assert.deepStrictEqual(endsTold(), [{ done: true }]);
  const paused = start();
  runs.setPause(mission, true);
  signal(paused, 'stopped');
  await until(() => subjectsTold.length === 2, 'the pause is told');
  assert.deepStrictEqual(endsTold(), [{ done: false }]);
  const killed = start();
  closeFor(killed, 'User');
  assert.deepStrictEqual(endsTold(), [{ done: false }]);
});

test('an Auto-assign run is done once it took a task, though its end file says it left others, and not when it took nothing, at its end file and at its close alike', async () => {
  const mission = 'lib/mission_assign_told/';
  const cases: [taken: boolean | 'fails' | undefined, stands: boolean, done: boolean][] = [
    [true, true, true],
    [false, true, false],
    ['fails', true, false],
    [undefined, false, false],
  ];
  for (const byClose of [false, true]) {
    for (const [taken, stands, done] of cases) {
      subjectsTold.length = 0;
      const settle = (): Promise<boolean> | undefined =>
        taken === undefined ? undefined : resultsKept().then(() => (taken === 'fails' ? Promise.reject(new Error('not kept')) : taken));
      const assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => stands, settle) as unknown as StubTerminal;
      if (byClose) {
        closeFor(assign, 'User');
      } else {
        signal(assign, 'stopped');
      }
      await until(() => subjectsTold.length === 2, 'the end is told once what the run took is known');
      assert.deepStrictEqual(endsTold(), [{ done }], `took ${String(taken)}, ${byClose ? 'closed' : 'ended'}`);
    }
  }
});

test('Derive and complete tasks is told as one run, done only at the end of its finished task run, and not where it ended in its chain or its Auto-assign step, nothing following', async () => {
  const mission = 'lib/mission_whole_told/';
  /** Runs the action up to the part named, that part ending as `outcome` says and, but for the task run, followed by nothing. */
  const run = async (last: 'chain' | 'assign' | 'tasks', outcome: 'finished' | 'stopped', closing = false): Promise<import('../runs').SubjectRunEnd[]> => {
    subjectsTold.length = 0;
    let assign: StubTerminal | undefined;
    let task: StubTerminal | undefined;
    let assigned = false;
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', [HEADLESS_LINE], { path: mission }, (chain) => {
      if (last === 'chain') {
        return;
      }
      const settle = async (): Promise<boolean> => {
        await resultsKept();
        if (last === 'tasks') {
          runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission], assign as never);
          task = created[created.length - 1];
        }
        return true;
      };
      assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => assigned, settle, chain) as unknown as StubTerminal;
    });
    const chain = created[created.length - 1];
    if (outcome === 'finished' || last !== 'chain') {
      fs.writeFileSync(finishedFileOf(chain), '');
    }
    signal(chain, last === 'chain' ? outcome : 'finished');
    if (last !== 'chain') {
      await until(() => assign !== undefined, 'Auto-assign follows the chain');
      assert.deepStrictEqual(subjectsTold.map(({ told }) => told), ['started'], 'the step is told as no run of its own');
      assigned = true;
      if (closing) {
        closeFor(assign as unknown as StubTerminal, 'Process');
      } else {
        signal(assign as unknown as StubTerminal, last === 'assign' ? outcome : 'finished');
      }
    }
    if (last === 'tasks') {
      await until(() => task !== undefined, 'the task run follows the step');
      await resultsKept();
      assert.deepStrictEqual(subjectsTold.map(({ told }) => told), ['started'], 'nor is the task run, no end told before it');
      signal(task as unknown as StubTerminal, outcome);
    }
    await until(() => subjectsTold.length === 2, 'the end is told');
    await resultsKept();
    return endsTold();
  };
  assert.deepStrictEqual(await run('tasks', 'finished'), [{ done: true }]);
  assert.deepStrictEqual(await run('tasks', 'finished', true), [{ done: true }], "the step's terminal closed by itself while its results were kept");
  assert.deepStrictEqual(await run('tasks', 'stopped'), [{ done: false }]);
  assert.deepStrictEqual(await run('assign', 'finished'), [{ done: false }], 'its tasks were not completed, though the step took one');
  assert.deepStrictEqual(await run('chain', 'finished'), [{ done: false }], 'nor where nothing could follow the chain');
  assert.deepStrictEqual(await run('chain', 'stopped'), [{ done: false }]);
});

test("a subject's next run can start from the telling of its last one's end", async () => {
  const mission = 'lib/mission_next/';
  subjectsTold.length = 0;
  const push = subjectsTold.push;
  let next = 0;
  subjectsTold.push = (...told) => {
    const length = push.apply(subjectsTold, told);
    if (told[0].told === 'ended' && next++ === 0) {
      assert.strictEqual(runs.startChain(context, '/project', mission, 'Review', [HEADLESS_LINE], { path: mission }), true);
    }
    return length;
  };
  try {
    runs.startChain(context, '/project', mission, 'Review', [HEADLESS_LINE], { path: mission });
    signal(created[created.length - 1]);
    await until(() => subjectsTold.length === 3, 'the next run starts');
    closeFor(created[created.length - 1], 'User');
  } finally {
    subjectsTold.push = push;
  }
  assert.deepStrictEqual(subjectsTold.map(({ told }) => told), ['started', 'ended', 'started', 'ended']);
  assert.notStrictEqual(subjectsTold[2].run, subjectsTold[0].run);
  assert.deepStrictEqual(subjectsTold.map(({ run }) => run.subject), [mission, mission, mission, mission]);
});
