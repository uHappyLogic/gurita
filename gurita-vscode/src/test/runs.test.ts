import { test } from 'node:test';
import * as assert from 'node:assert';
// The run path against a stub of the `vscode` module, standing in for the editor: the terminals it
// creates, the terminal-close event, the notifications, and the `gurita` settings, and a stub of
// `node:child_process` standing in for `open`, the opener a send to Claude Desktop calls.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { rewriteHarness } from '../lineValues';
import { isHeadless, parseShippedRecipes } from '../recipes';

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
  /** How many times the terminal was disposed of. */
  disposed?: number;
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

const stub = {
  window: {
    createTerminal(options: { name: string; shellArgs?: string[]; env?: Record<string, string> }): StubTerminal {
      const handed = takeEndFile(options.shellArgs ?? []);
      const terminal = { name: options.name, shown: 0, args: handed.args, endFile: handed.endFile, progressFile: handed.progressFile, remoteControl: handed.remoteControl, endSessionFile: handed.endSessionFile, env: { ...(options.env ?? {}) }, disposed: 0, show(): void {}, dispose(): void {} };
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

const context = {
  subscriptions: [] as unknown[],
  asAbsolutePath: (file: string) => `/extension/${file}`,
} as unknown as import('vscode').ExtensionContext;

const events: string[] = [];
/** The steps the recipes the stage listener knows declare, by name; any other declares none. */
const STAGES: Record<string, import('../workflow').WorkflowStep> = {
  'Review requirements': 'first-review',
  'Derive tasks': 'derive',
  'Derive and complete tasks': 'derive',
  'Complete tasks': 'execute',
};
/**
 * The git the stubbed history reads: the HEAD it names as a run starts, undefined, as for every test
 * not about a run's report, reading as git not read, and the questions each read of the answers
 * since a HEAD gives, with every read of it noted.
 */
const history: {
  head: string | undefined;
  heads: string[];
  answered: import('../lastRun').Answered[] | undefined;
  reads: { root: string; mission: string; since: string }[];
  /** The subjects each read of the commits made since a HEAD gives, undefined reading as git not read. */
  commits?: string[];
  commitReads: { root: string; since: string }[];
} = { head: undefined, heads: [], answered: undefined, reads: [], commitReads: [] };
/**
 * What the stubbed `noMissionEnd` listener answers and was told: whether the project is connected to
 * Discord, a check that throws when `fails` holds, how many checks were made, and each end of a run
 * of no mission told to it.
 */
const discord: { connected: boolean; fails: boolean; checks: number; ended: import('../runs').NoMissionRun[] } = {
  connected: false,
  fails: false,
  checks: 0,
  ended: [],
};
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
runs.registerRuns(context, {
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
      reporting.to === undefined ? void reporting.told.push(`ended ${run.recipe} ${JSON.stringify({ ...ending, ended: 'now' })}`) : reporting.to.ended(run, ending),
    taskStarted: (run, task) =>
      reporting.to === undefined ? void reporting.told.push(`task ${run.recipe} ${JSON.stringify(task)}`) : reporting.to.taskStarted?.(run, task),
    taskReopened: (run, reopened) =>
      reporting.to === undefined ? void reporting.told.push(`reopened ${run.recipe} ${JSON.stringify(reopened)}`) : reporting.to.taskReopened?.(run, reopened),
    pauseChanged: (run, requested) =>
      reporting.to === undefined ? void reporting.told.push(`pause ${run.recipe} ${requested}`) : reporting.to.pauseChanged?.(run, requested),
    partStarted: (run, part) => (reporting.to === undefined ? void reporting.told.push(`part ${run.recipe} ${part}`) : reporting.to.partStarted?.(run, part)),
    sessionOpened: (run, session) =>
      reporting.to === undefined ? void reporting.told.push(`session opened ${run.recipe} ${JSON.stringify(session)}`) : reporting.to.sessionOpened?.(run, session),
    sessionLinked: (run, session, id) =>
      reporting.to === undefined ? void reporting.told.push(`session linked ${run.recipe} ${session.name} ${id}`) : reporting.to.sessionLinked?.(run, session, id),
    sessionLeft: (run, session, changed) =>
      reporting.to === undefined ? void reporting.told.push(`session left ${run.recipe} ${session.name}`) : reporting.to.sessionLeft?.(run, session, changed),
  },
  noMissionEnd: {
    connected: () => {
      discord.checks += 1;
      return discord.fails ? Promise.reject(new Error('secret storage unreadable')) : Promise.resolve(discord.connected);
    },
    ended: (run) => void discord.ended.push(run),
  },
  started: () => events.push(`started ${runs.runningMissions().join(',')}`),
  ended: () => events.push(`ended ${runs.runningMissions().join(',')}`),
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
    commits: (root, since) => {
      history.commitReads.push({ root, since });
      return Promise.resolve(history.commits);
    },
  },
  notice: {
    title: (mission) => editor.titles[mission],
    active: (mission) => editor.active.has(mission),
    open: (mission) => void editor.opened.push(mission),
  },
});

function close(terminal: StubTerminal): void {
  assert.ok(closeListener !== undefined);
  closeListener(terminal);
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
  runs.startChain(context, '/project', undefined, 'Review requirements', ['echo define'], { goal: 'A goal', scope: '.' });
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
  runs.startChain(context, '/project', undefined, 'New mission', ['echo define'], { goal: 'A goal' });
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

test('a mission-starting run holds no mission and is still posted', () => {
  events.length = 0;
  runs.startChain(context, '/project', undefined, 'define', ['echo define'], { goal: 'A goal', scope: '.' });
  const starting = created[created.length - 1];
  assert.deepStrictEqual(events, ['started ']);
  assert.deepStrictEqual(runs.runningMissions(), []);
  close(starting);
  assert.deepStrictEqual(events, ['started ', 'ended ']);
});

test("a closed terminal the extension never started is not the end of a run", () => {
  events.length = 0;
  close({ name: 'another', shown: 0 });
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
    runs.startChain(context, '/project', undefined, 'define', ['echo define'], { goal: 'A goal', scope: '.' });
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args, ['/extension/runner.py', 'chain', '--', 'echo define']);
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
  runs.startChain(context, '/project', undefined, 'define', ['echo define'], { goal: 'A goal', scope: '.' });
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
            runs.startTaskRun(context, '/project', 'mission_mu/', 'Complete tasks', ['loop', '--mission', 'mission_mu/'], assign as unknown as import('vscode').Terminal);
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

/** Notes the stubbed history's HEAD as `head` and the questions it gives as `answered`, its reads cleared. */
function useHistory(head: string | undefined, answered: import('../lastRun').Answered[] | undefined): void {
  history.head = head;
  history.heads.length = 0;
  history.answered = answered;
  history.reads.length = 0;
}

/** The reports of the missions named, the others' left out, since every test's runs leave theirs. */
function reportsOf(...missions: string[]): import('../runs').PostedLastRun[] {
  return runs.lastRunReports().filter((report) => missions.includes(report.mission));
}

const ANSWERED = [
  { title: 'Data file format', answer: 'csv' },
  { title: 'Naming', answer: 'Call it gurita.' },
];

test("a run ended at its end file is noted as its mission's last run, as its end file says, with the questions answered since the HEAD noted at its start, until the mission's next run starts", async () => {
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

    useHistory('3333333333333333333333333333333333333333', []);
    runs.startChain(context, '/project', 'mission_xi/', 'Review requirements', ['echo review'], { path: 'mission_xi/' });
    const other = created[created.length - 1];
    signalEnd(other, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, "another mission's run is released");
    assert.deepStrictEqual(
      reportsOf('mission_nu/', 'mission_xi/').map((report) => [report.mission, report.outcome, report.answered]),
      [
        ['mission_nu/', 'stopped', ANSWERED],
        ['mission_xi/', 'finished', []],
      ],
      'each mission keeps its own, a run that answered nothing noting none',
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

test("a run whose terminal closed before its end file was seen is noted as its file says, and one closed with none standing as stopped, its answers added once read", async () => {
  useHistory('4444444444444444444444444444444444444444', [ANSWERED[0]]);
  runs.startChain(context, '/project', 'mission_omicron/', 'Review requirements', ['echo review'], { path: 'mission_omicron/' });
  const finished = created[created.length - 1];
  events.length = 0;
  // A finished run started with `--close-when-finished` writes its end file and exits at once.
  signalEnd(finished, { outcome: 'finished' });
  close(finished);
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'finished' }], 'noted at the close as its end file says');
  await until(() => reportsOf('mission_omicron/')[0]?.answered !== undefined, 'its answers are added once read');
  assert.deepStrictEqual(reportsOf('mission_omicron/'), [{ mission: 'mission_omicron/', outcome: 'finished', answered: [ANSWERED[0]] }]);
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

test("the report of Derive and complete tasks is noted once, at the task run's end, with the answers read since the HEAD noted at its chain's start", async () => {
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
    for (const name of ['discuss-open-question', 'discuss-new-task', 'ask-in-mission-context']) {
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

    // A run of a mission no live mission stands at, as a finished mission's Capture principles run.
    runs.startChain(context, '/project', 'mission_finished/', 'capture', [HEADLESS_LINE], { path: 'mission_finished/' });
    const finished = created[created.length - 1];
    signalEnd(finished, { outcome: 'finished' });
    await until(() => runs.runningMissions().length === 0, "a finished mission's run ends at its signal");
    close(finished);

    // A run of no mission, as New mission and Define mission: handed no end file, it ends at its close.
    runs.startChain(context, '/project', undefined, 'Define mission', [HEADLESS_LINE], { goal: 'A goal', scope: '.' });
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

/** Writes the end file the runner was handed for `terminal` as the runner does, whole and at once. */
function writeEnd(terminal: StubTerminal, end: Record<string, unknown>): void {
  assert.ok(terminal.endFile !== undefined);
  fs.writeFileSync(terminal.endFile, JSON.stringify(end));
}

test("a run of no mission started through startAction is handed an end file only while the project is connected to Discord as it starts, the rest of its arguments as they stand, and a check that fails counts as not connected", async () => {
  const lines = ['claude -p "/gurita:define-mission-goal <goal> --scope <scope>"'];
  try {
    discord.connected = false;
    discord.checks = 0;
    assert.strictEqual(await runs.startAction(context, '/project', undefined, 'define-mission-goal', lines, { goal: 'A goal', scope: '.' }, undefined, 'default'), true);
    const unconnected = created[created.length - 1];
    assert.strictEqual(unconnected.endFile, undefined, 'an unconnected project starts it with no end file');
    assert.strictEqual(discord.checks, 1, 'the connection is checked as the run starts');

    discord.connected = true;
    assert.strictEqual(await runs.startAction(context, '/project', undefined, 'define-mission-goal', lines, { goal: 'A goal', scope: '.' }, undefined, 'default'), true);
    const connected = created[created.length - 1];
    assert.ok(connected.endFile !== undefined, 'a connected project hands it one, directly after the command');
    assert.deepStrictEqual(connected.args, unconnected.args, 'every other argument as an unconnected run has it');
    assert.deepStrictEqual(connected.env, unconnected.env);

    discord.fails = true;
    await runs.startAction(context, '/project', undefined, 'define-mission-goal', lines, { goal: 'A goal', scope: '.' });
    const failing = created[created.length - 1];
    assert.strictEqual(failing.endFile, undefined, 'a check that fails hands none');
    discord.fails = false;

    discord.checks = 0;
    await runs.startAction(context, '/project', 'mission_mu/', 'review', ['echo review'], { path: 'mission_mu/' });
    const missionRun = created[created.length - 1];
    assert.strictEqual(discord.checks, 0, 'a run of a mission asks nothing');
    assert.ok(missionRun.endFile !== undefined, 'and is handed its end file as always');
    runs.startChain(context, '/project', undefined, 'define-mission-goal', ['echo define'], { goal: 'A goal', scope: '.' });
    const direct = created[created.length - 1];
    assert.strictEqual(direct.endFile, undefined, 'a run of no mission started with no listener to tell is handed none');
    for (const terminal of [unconnected, connected, failing, missionRun, direct]) {
      close(terminal);
    }
    assert.strictEqual(fs.existsSync(path.dirname(connected.endFile)), false, "the end file's directory is taken away at the close");
  } finally {
    discord.connected = false;
    discord.fails = false;
  }
});

test("the moment a connected run of no mission's end file stands its end is told, with its action and variant, while the extension still ends the run at its terminal's close, as for a run handed none", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  try {
    discord.connected = true;
    discord.ended.length = 0;
    events.length = 0;
    let closedTold = 0;
    await runs.startAction(context, '/project', undefined, 'define-mission-goal', ['echo define'], { goal: 'A goal', scope: '.' }, () => void (closedTold += 1), 'Opus deep');
    const terminal = created[created.length - 1];
    await pollsPass();
    assert.deepStrictEqual(discord.ended, [], 'nothing is told while no end file stands');

    writeEnd(terminal, { outcome: 'stopped', line: 1, total: 1, skill: 'define-mission-goal' });
    await until(() => discord.ended.length === 1, 'the end is told the moment the file stands');
    assert.deepStrictEqual(discord.ended, [{ recipe: 'define-mission-goal', variant: 'Opus deep', end: { outcome: 'stopped', line: 1, total: 1, skill: 'define-mission-goal' } }]);
    await until(() => !fs.existsSync(path.dirname(terminal.endFile as string)), "the end file's directory is taken away once read");
    await pollsPass();
    assert.deepStrictEqual(events, ['started '], 'no `ended` is told at the file');
    assert.strictEqual(closedTold, 0, "and the starter's close is not called");
    assert.deepStrictEqual(runs.waitingMissions(), []);

    close(terminal);
    assert.deepStrictEqual(events, ['started ', 'ended '], "the run ends for the extension at its terminal's close");
    assert.strictEqual(closedTold, 1);
    assert.strictEqual(discord.ended.length, 1, 'the end is told once');

    // A run whose terminal closed before its end file stood tells nothing.
    await runs.startAction(context, '/project', undefined, 'discuss-mission-goal', ['echo discuss'], { goal: 'A goal' }, undefined, 'default');
    const killed = created[created.length - 1];
    close(killed);
    await pollsPass();
    assert.strictEqual(discord.ended.length, 1, 'a run closed with no end file standing tells nothing');

    // One that finished and closed by itself before the next look is told at its close.
    await runs.startAction(context, '/project', undefined, 'init-mission-base-workflow', ['echo bootstrap'], {}, undefined, 'default');
    const quick = created[created.length - 1];
    writeEnd(quick, { outcome: 'finished', line: null, total: null, skill: null });
    close(quick);
    await until(() => discord.ended.length === 2, 'told at the close');
    assert.deepStrictEqual(discord.ended[1], { recipe: 'init-mission-base-workflow', variant: 'default', end: { outcome: 'finished' } });
  } finally {
    discord.connected = false;
    delete settings[runs.AUTO_CLOSE_SETTING];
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

    await runs.startAction(context, '/project', undefined, 'define-mission-goal', ['echo define'], { goal: 'A goal', scope: '.' });
    const noMission = created[created.length - 1];
    assert.strictEqual(noMission.progressFile, undefined, 'a run of no mission is handed none');
    close(noMission);
  } finally {
    reporting.connected = false;
    reporting.fails = false;
    reporting.told.length = 0;
  }
});

test("a connected project's chain is reported as it starts, as each line its progress file names starts, and once at its end file with the notification's words, the questions it answered, and for a stopped one the line it ended on, while the page's last run holds none of it", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const finishedMission = 'lib/mission_reported/';
  const stoppedMission = 'lib/mission_halted/';
  try {
    reporting.connected = true;
    reporting.told.length = 0;
    useEditor({ [finishedMission]: 'Reported', [stoppedMission]: 'Halted' });
    useHistory('abc1234', ANSWERED);

    // A finished chain declaring its step.
    await runs.startAction(context, '/project', finishedMission, 'Review requirements', ['echo one', 'echo two'], { path: finishedMission }, undefined, 'Opus deep');
    const finished = created[created.length - 1];
    const started = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.ok(Math.abs(started.started - Date.now() / 1000) < 5, "the start is the run note's moment");
    assert.deepStrictEqual(started, { mission: finishedMission, title: 'Reported', recipe: 'Review requirements', variant: 'Opus deep', started: started.started, stage: 'first-review' });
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
      `ended Review requirements ${JSON.stringify({ end: { outcome: 'finished' }, notice: 'Reported: Review requirements finished.', answered: ANSWERED, ended: 'now' })}`,
    ]);
    close(finished);
    await pollsPass();
    assert.strictEqual(reporting.told.length, 4, "its terminal's close reports nothing more");

    // A stopped chain fired from a card, declaring no step: the line it ended on is told, the page's report holding none of it.
    reporting.told.length = 0;
    useHistory('abc1234', []);
    await runs.startAction(context, '/project', stoppedMission, 'answer-open-question', ['echo answer'], { path: stoppedMission, 'Short Title': 'Data file format', 'answer text': 'csv' });
    const stopped = created[created.length - 1];
    assert.deepStrictEqual(JSON.parse(reporting.told[0].slice('started '.length)), {
      mission: stoppedMission,
      title: 'Halted',
      recipe: 'answer-open-question',
      started: (JSON.parse(reporting.told[0].slice('started '.length)) as { started: number }).started,
      question: 'Data file format',
    });
    writeProgress(stopped, 1, 1, 'answer-open-question');
    await until(() => reporting.told.length === 2, 'its line is reported');
    signalEnd(stopped, { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question', ended_on: '(the line printed nothing)' } as never);
    await until(() => reporting.told.length === 3, 'the end is reported at the end file');
    assert.strictEqual(
      reporting.told[2],
      `ended answer-open-question ${JSON.stringify({
        end: { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question' },
        notice: 'Halted: answer-open-question stopped at line 1 of 1 (answer-open-question).',
        endedOn: '(the line printed nothing)',
        answered: [],
        ended: 'now',
        waits: true,
      })}`,
      'stopped at its end signal with its terminal open, it leaves its mission waiting on you',
    );
    assert.deepStrictEqual(reportsOf(stoppedMission), [{ mission: stoppedMission, outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question', answered: [] }], "the page's last run holds no line it ended on");
    close(stopped);

    // A chain whose terminal closed before its end file stood is reported stopped at the close, leaving nothing waiting.
    reporting.told.length = 0;
    runs.startChain(context, '/project', finishedMission, 'ask-in-mission-context', ['echo ask'], { path: finishedMission });
    close(created[created.length - 1]);
    await until(() => reporting.told.length === 2, 'reported at the close');
    assert.match(reporting.told[1], /^ended ask-in-mission-context \{"end":\{"outcome":"stopped"\},"notice":"Reported: ask-in-mission-context stopped\.","answered":\[\],"ended":"now"\}$/);

    // Derive and complete tasks is one run whose report its task run carries on, told once at the end it reaches.
    reporting.told.length = 0;
    runs.startChainThen(context, '/project', finishedMission, 'Derive and complete tasks', ['echo derive'], { path: finishedMission }, () => undefined);
    const derive = created[created.length - 1];
    const chained = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(chained, { mission: finishedMission, title: 'Reported', recipe: 'Derive and complete tasks', started: chained.started, stage: 'derive', chained: true });
    runs.startTaskRun(context, '/project', finishedMission, 'Complete tasks', ['loop', '--mission', finishedMission], derive as never);
    assert.deepStrictEqual(reporting.told.slice(1), ['part Derive and complete tasks tasks']);
    close(derive);
    await pollsPass();
    assert.strictEqual(reporting.told.length, 2, "the chain's close ends nothing, its report carried on");
    close(created[created.length - 1]);
    await until(() => reporting.told.length === 3, 'its end is told at its task run');
    assert.match(reporting.told[2], /^ended Derive and complete tasks .*"taskRun":\{"paused":false,"remaining":\[\]\},"derived":\[\],"part":"tasks"\}$/, 'its end told with the part it ended in and the tasks its chain left');

    // An Auto-assign run started on its own is reported in the Derive tasks step, its end carrying what it gave once noted.
    reporting.told.length = 0;
    const assignRun = runs.startAssignRun(context, '/project', finishedMission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined) as unknown as StubTerminal;
    const assigning = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(assigning, { mission: finishedMission, title: 'Reported', recipe: 'Auto-assign', started: assigning.started, stage: 'derive', assign: true });
    runs.reportAssigned(assignRun as never, { taken: [], left: [{ title: 'Ship It', reason: 'no harness fits' }] });
    close(assignRun);
    await until(() => reporting.told.length === 2, 'its end is told at its close');
    assert.match(reporting.told[1], /^ended Auto-assign .*"assigned":\{"taken":\[\],"left":\[\{"title":"Ship It","reason":"no harness fits"\}\]\}\}$/);
    reporting.told.length = 0;

    // The task run of Complete tasks is reported, as a task run, in the step its recipe declares.
    runs.startTaskRun(context, '/project', finishedMission, 'Complete tasks', ['loop', '--mission', finishedMission]);
    const tasks = JSON.parse(reporting.told[0].slice('started '.length)) as import('../runs').ReportedRun;
    assert.deepStrictEqual(tasks, { mission: finishedMission, title: 'Reported', recipe: 'Complete tasks', started: tasks.started, stage: 'execute', tasks: true });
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

test("a connected chain driven through scripted progress and end files reaches Discord as one message in its step's thread, edited as it passes each line and at its end, then its end posted there, finished and stopped alike", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { RunReports } = require('../discordRunReports') as typeof import('../discordRunReports');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const { BRIDGE_KEY } = require('../discordStore') as typeof import('../discordStore');
  const mission = 'lib/mission_threaded/';
  const THREAD = '6600000000000000001';
  const store = new Map<string, unknown>([
    [
      BRIDGE_KEY,
      {
        serverId: '2200000000000000002',
        categoryName: 'Gurita',
        actingUsers: [],
        categoryId: '4400000000000000004',
        missionChannels: { [mission]: '5500000000000000005' },
        missionStages: { [mission]: { stage: 'first-review', threads: { 'first-review': THREAD } } },
      },
    ],
  ]);
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (store.has(key) ? store.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (store.set(key, value), Promise.resolve()),
  };
  const sent: { route: string; content: string; mentions: unknown }[] = [];
  let next = 8800000000000000000n;
  const request = async (url: string, init: { method: string; body?: string }) => {
    const body = JSON.parse(init.body ?? '{}') as { content: string; allowed_mentions: unknown };
    sent.push({ route: `${init.method} ${url.slice('https://discord.com/api/v10'.length)}`, content: body.content, mentions: body.allowed_mentions });
    next += 1n;
    return { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ id: String(next) })) };
  };
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request }), workspaceState }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
  });
  try {
    reporting.connected = true;
    reporting.to = { started: (run) => void reports.started(run), progressed: (run, progress) => void reports.progressed(run, progress), ended: (run, ending) => void reports.ended(run, ending) };
    useEditor({ [mission]: 'Threaded' });
    useHistory('abc1234', ANSWERED.slice(0, 1));

    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo one', 'echo two'], { path: mission }, undefined, 'Opus deep');
    const finished = created[created.length - 1];
    const started = runs.runNotes().find((note) => note.mission === mission)?.started as number;
    await until(() => sent.length === 1, 'the message is posted as the chain starts');
    writeProgress(finished, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => sent.length === 2, 'edited as the first line starts');
    writeProgress(finished, 2, 2, 'review-mission-requirements');
    await until(() => sent.length === 3, 'edited as the second line starts');
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => sent.length === 5, 'edited at the end file, then its end posted');
    const message = '8800000000000000001';
    assert.deepStrictEqual(sent.map((each) => each.route), [
      `POST /channels/${THREAD}/messages`,
      `PATCH /channels/${THREAD}/messages/${message}`,
      `PATCH /channels/${THREAD}/messages/${message}`,
      `PATCH /channels/${THREAD}/messages/${message}`,
      `POST /channels/${THREAD}/messages`,
    ]);
    assert.deepStrictEqual(sent.slice(0, 3).map((each) => each.content), [
      `Running **Review requirements** (Opus deep) · started <t:${started}:R>`,
      `Running **Review requirements** (Opus deep) · started <t:${started}:R> · line 1 of 2 (answer-all-open-questions-with-recommendation)`,
      `Running **Review requirements** (Opus deep) · started <t:${started}:R> · line 2 of 2 (review-mission-requirements)`,
    ]);
    assert.match(sent[3].content, /^Finished \*\*Review requirements\*\* \(Opus deep\) · took \d+s$/, 'the timestamp replaced by the duration');
    assert.strictEqual(sent[4].content, 'Threaded: Review requirements finished.\nAnswered: Data file format → csv');
    assert.ok(sent.every((each) => JSON.stringify(each.mentions) === '{"parse":[]}'), 'no post or edit mentions anyone');
    close(finished);

    // A stopped chain.
    sent.length = 0;
    useHistory('abc1234', []);
    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo one', 'false', 'echo three'], { path: mission });
    const stopped = created[created.length - 1];
    await until(() => sent.length === 1, 'posted');
    writeProgress(stopped, 2, 3, null);
    await until(() => sent.length === 2, 'edited at line 2');
    signalEnd(stopped, { outcome: 'stopped', line: 2, total: 3, ended_on: '(the line printed nothing)' } as never);
    await until(() => sent.length === 4, 'edited at the end file, then its end posted');
    assert.match(sent[2].content, /^Stopped \*\*Review requirements\*\* · took \d+s · line 2 of 3$/);
    assert.strictEqual(sent[3].content, 'Threaded: Review requirements stopped at line 2 of 3.\nRun ended on: (the line printed nothing)');
    assert.strictEqual(sent[3].route, `POST /channels/${THREAD}/messages`);
    close(stopped);
  } finally {
    reporting.connected = false;
    reporting.to = undefined;
    useHistory(undefined, undefined);
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
  }
});

test("a connected run that stops at its end signal, its terminal left open, mentions every listed user once where it reported, beneath a card's answer started from Discord and in the step's thread for a run started at the machine alike, while a finished run, a run whose terminal closed before its end signal, and the waiting terminal's later close mention no one", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { RunReports } = require('../discordRunReports') as typeof import('../discordRunReports');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const { BRIDGE_KEY } = require('../discordStore') as typeof import('../discordStore');
  const mission = 'lib/mission_waiting/';
  const THREAD = '6600000000000000001';
  const CARD_THREAD = '6600000000000000002';
  const CARD = '6700000000000000001';
  const USERS = ['3300000000000000003', '3300000000000000004'];
  const store = new Map<string, unknown>([
    [
      BRIDGE_KEY,
      {
        serverId: '2200000000000000002',
        categoryName: 'Gurita',
        actingUsers: USERS,
        categoryId: '4400000000000000004',
        missionChannels: { [mission]: '5500000000000000005' },
        missionStages: { [mission]: { stage: 'first-review', threads: { 'first-review': THREAD } } },
        missionCards: { [mission]: { 'Data file format': { channel: CARD_THREAD, message: CARD, question: 'Which format?' } } },
      },
    ],
  ]);
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (store.has(key) ? store.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (store.set(key, value), Promise.resolve()),
  };
  const sent: { route: string; content: string; mentions: unknown; reply?: string; flags?: number }[] = [];
  let next = 8800000000000000000n;
  const request = async (url: string, init: { method: string; body?: string }) => {
    const body = JSON.parse(init.body ?? '{}') as { content: string; allowed_mentions: unknown; message_reference?: { message_id: string }; flags?: number };
    sent.push({
      route: `${init.method} ${url.slice('https://discord.com/api/v10'.length)}`,
      content: body.content,
      mentions: body.allowed_mentions,
      ...(body.message_reference === undefined ? {} : { reply: body.message_reference.message_id }),
      ...(body.flags === undefined ? {} : { flags: body.flags }),
    });
    next += 1n;
    return { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ id: String(next) })) };
  };
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request }), workspaceState }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
  });
  const mentions = (): typeof sent => sent.filter((each) => each.content.endsWith('stopped: the mission waits on you.'));
  try {
    reporting.connected = true;
    reporting.to = { started: (run) => void reports.started(run), progressed: (run, progress) => void reports.progressed(run, progress), ended: (run, ending) => void reports.ended(run, ending) };
    useEditor({ [mission]: 'Waiting' });
    useHistory('abc1234', []);

    // An answer started from a question's card in Discord, as its click starts it, stopped at its end signal.
    await runs.startAction(context, '/project', mission, 'answer-open-question', ['false'], { path: mission, 'Short Title': 'Data file format', 'answer text': 'csv' }, undefined, 'default');
    const fromCard = created[created.length - 1];
    await until(() => sent.length === 1, 'posted beneath the card');
    signalEnd(fromCard, { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question', ended_on: '(the line printed nothing)' } as never);
    await until(() => mentions().length === 1, 'the stop mentioned');
    await pollsPass();
    assert.deepStrictEqual(sent.map((each) => each.route), [
      `POST /channels/${CARD_THREAD}/messages`,
      `PATCH /channels/${CARD_THREAD}/messages/8800000000000000001`,
      `POST /channels/${CARD_THREAD}/messages`,
      `POST /channels/${CARD_THREAD}/messages`,
    ], 'its message, its end, then the mention, all in the card\'s thread');
    assert.deepStrictEqual(sent[3], {
      route: `POST /channels/${CARD_THREAD}/messages`,
      content: `<@${USERS[0]}> <@${USERS[1]}> **answer-open-question** (default) stopped: the mission waits on you.`,
      mentions: { parse: [], users: USERS },
      reply: CARD,
    }, 'every listed user mentioned once, as a reply to the card, the post carrying no flag');
    assert.deepStrictEqual(sent.slice(0, 3).filter((each) => each.route.startsWith('POST')).map((each) => each.flags), [4096, 4096], 'its message and its end posted silently');
    close(fromCard);
    await pollsPass();
    assert.strictEqual(sent.length, 4, "the waiting terminal's close mentions no one again");

    // A chain started at the machine, stopped at its end signal: the same, in its step's thread.
    sent.length = 0;
    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo one', 'false'], { path: mission });
    const fromMachine = created[created.length - 1];
    await until(() => sent.length === 1, 'posted');
    signalEnd(fromMachine, { outcome: 'stopped', line: 2, total: 2, ended_on: '(the line printed nothing)' } as never);
    await until(() => mentions().length === 1, 'the stop mentioned');
    await pollsPass();
    assert.strictEqual(sent.length, 4);
    assert.deepStrictEqual(sent[3], {
      route: `POST /channels/${THREAD}/messages`,
      content: `<@${USERS[0]}> <@${USERS[1]}> **Review requirements** stopped: the mission waits on you.`,
      mentions: { parse: [], users: USERS },
    });
    close(fromMachine);
    await pollsPass();
    assert.strictEqual(mentions().length, 1);

    // A finished chain, and a chain whose terminal closed before its end signal, leave nothing waiting.
    sent.length = 0;
    await runs.startAction(context, '/project', mission, 'Review requirements', ['echo one'], { path: mission });
    const finished = created[created.length - 1];
    await until(() => sent.length === 1, 'posted');
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => sent.length === 3, 'edited at its end, then its end posted');
    close(finished);
    runs.startChain(context, '/project', mission, 'Review requirements', ['echo one'], { path: mission });
    const closedEarly = created[created.length - 1];
    await until(() => sent.length === 4, 'posted');
    close(closedEarly);
    await until(() => sent.length === 6, 'reported stopped at the close');
    await pollsPass();
    assert.match(sent[4].content, /^Stopped \*\*Review requirements\*\* · took \d+s$/);
    assert.deepStrictEqual(mentions(), [], 'no mention: a finished run waits on no one, and a closed terminal leaves nothing waiting');
    assert.ok(sent.every((each) => JSON.stringify(each.mentions) === '{"parse":[]}'));
  } finally {
    reporting.connected = false;
    reporting.to = undefined;
    useHistory(undefined, undefined);
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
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

test("a connected task run driven through scripted session, progress, and end files reaches the Execute tasks thread task by task: a completed task, a task handed to the person on each harness, a pause, and a stopped run", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { RunReports } = require('../discordRunReports') as typeof import('../discordRunReports');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const { BRIDGE_KEY } = require('../discordStore') as typeof import('../discordStore');
  const mission = 'lib/mission_tasked/';
  const EXECUTE = '6600000000000000005';
  const USERS = ['3300000000000000003', '3300000000000000004'];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-task-run-'));
  fs.mkdirSync(path.join(root, mission), { recursive: true });
  const list = (...titles: string[]): void =>
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), `# TASKS TODO\n\n${titles.map((title) => `## ${title}\n\nA brief.\n\n---\n\n`).join('')}`);
  const store = new Map<string, unknown>([
    [
      BRIDGE_KEY,
      {
        serverId: '2200000000000000002',
        categoryName: 'Gurita',
        actingUsers: USERS,
        categoryId: '4400000000000000004',
        missionChannels: { [mission]: '5500000000000000005' },
        missionStages: { [mission]: { stage: 'execute', threads: { execute: EXECUTE } } },
      },
    ],
  ]);
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (store.has(key) ? store.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (store.set(key, value), Promise.resolve()),
  };
  const taskContext = { ...context, workspaceState } as unknown as import('vscode').ExtensionContext;
  const sent: { route: string; content: string; mentions: unknown; reply?: string; flags?: number }[] = [];
  let next = 8800000000000000000n;
  const request = async (url: string, init: { method: string; body?: string }) => {
    const body = JSON.parse(init.body ?? '{}') as { content: string; allowed_mentions: unknown; message_reference?: { message_id: string }; flags?: number };
    sent.push({
      route: `${init.method} ${url.slice('https://discord.com/api/v10'.length)}`,
      content: body.content,
      mentions: body.allowed_mentions,
      ...(body.message_reference === undefined ? {} : { reply: body.message_reference.message_id }),
      ...(body.flags === undefined ? {} : { flags: body.flags }),
    });
    next += 1n;
    return { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ id: String(next) })) };
  };
  let progress = '0 of 3 done';
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request }), workspaceState }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
    progress: () => Promise.resolve(progress),
  });
  const args = (...more: string[]): string[] => ['loop', '--mission', mission, '--task', 'Add The Parser', 'claude', 'opus', 'high', 'pick', ...more, '--default', 'codex', 'gpt-5', 'medium'];
  try {
    reporting.connected = true;
    reporting.to = {
      started: (run) => void reports.started(run),
      progressed: (run, at) => void reports.progressed(run, at),
      ended: (run, ending) => void reports.ended(run, ending),
      taskStarted: (run, task) => void reports.taskStarted(run, task),
      taskReopened: (run, reopened) => void reports.taskReopened(run, reopened),
      pauseChanged: (run, requested) => void reports.pauseChanged(run, requested),
    };
    useEditor({ [mission]: 'Tasked' });

    // A run handing its first task to the person on Claude Code, completing it there, then
    // completing the next headless, paused on request before the third.
    list('Add The Parser', 'Write The Docs', 'Ship It');
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args('--task', 'Ship It', 'antigravity', 'gemini-3', 'low', 'auto-assign'), undefined, 'default');
    const paused = created[created.length - 1];
    const started = runs.runNotes().find((note) => note.mission === mission)?.started as number;
    await until(() => sent.length === 1, 'the run is posted as it starts');
    const now = Math.floor(Date.now() / 1000);
    writeSessions(paused, [{ title: 'Add The Parser', harness: 'claude', started: now - 754 }]);
    await until(() => sent.length === 2, 'the task in flight is posted');
    writeReopened(paused, { title: 'Add The Parser', harness: 'claude', ended_on: 'No task matches the given name.' });
    await until(() => sent.length === 4, "its message edited to wait on you, and the hand-over posted");
    await pollsPass();
    assert.strictEqual(sent.length, 4, 'a hand-over read again is not posted twice');
    writeReopened(paused, undefined);
    list('Write The Docs', 'Ship It');
    progress = '1 of 3 done · 11m 34s spent';
    writeSessions(paused, [
      { title: 'Add The Parser', harness: 'claude', started: now - 754 },
      { title: 'Write The Docs', harness: 'codex', started: now - 60 },
    ]);
    await until(() => sent.length === 7, 'the first task edited to completed, the run to the progress line, and the next posted');
    assert.strictEqual(runs.setPause(mission, true), true);
    await until(() => sent.length === 8, 'a pause requested is posted');
    runs.setPause(mission, false);
    await until(() => sent.length === 9, 'a pause withdrawn is posted');
    runs.setPause(mission, true);
    await until(() => sent.length === 10, 'a pause requested again is posted');
    list('Ship It');
    progress = '2 of 3 done · 12m 34s spent';
    signalEnd(paused, { outcome: 'stopped', ended_on: null } as never);
    await until(() => sent.length === 14, 'the task in flight and the run edited at the end file, then the end posted, then the mention of its stop');
    const run1 = '8800000000000000001';
    const parser = '8800000000000000002';
    const docs = '8800000000000000007';
    assert.deepStrictEqual(sent.map((each) => each.route), [
      `POST /channels/${EXECUTE}/messages`,
      `POST /channels/${EXECUTE}/messages`,
      `PATCH /channels/${EXECUTE}/messages/${parser}`,
      `POST /channels/${EXECUTE}/messages`,
      `PATCH /channels/${EXECUTE}/messages/${parser}`,
      `PATCH /channels/${EXECUTE}/messages/${run1}`,
      `POST /channels/${EXECUTE}/messages`,
      `POST /channels/${EXECUTE}/messages`,
      `POST /channels/${EXECUTE}/messages`,
      `POST /channels/${EXECUTE}/messages`,
      `PATCH /channels/${EXECUTE}/messages/${docs}`,
      `PATCH /channels/${EXECUTE}/messages/${run1}`,
      `POST /channels/${EXECUTE}/messages`,
      `POST /channels/${EXECUTE}/messages`,
    ]);
    assert.deepStrictEqual(sent.slice(0, 10).map((each) => each.content), [
      `Running **Complete tasks** (default) · started <t:${started}:R> · 0 of 3 done`,
      `In flight: **Add The Parser** · Claude Code · opus · high · by pick · started <t:${now - 754}:R>`,
      `Waiting on you: **Add The Parser** · Claude Code · opus · high · by pick · stopped, its session reopened for you · started <t:${now - 754}:R>`,
      `<@${USERS[0]}> <@${USERS[1]}> **Add The Parser** stopped and waits on you: its session was reopened for you.\nIts session ended on: No task matches the given name.`,
      "Completed: **Add The Parser** · Claude Code · opus · high · by pick · took 11m 34s · by a person's resume",
      `Running **Complete tasks** (default) · started <t:${started}:R> · 1 of 3 done · 11m 34s spent`,
      `In flight: **Write The Docs** · Codex · gpt-5 · medium · by default · started <t:${now - 60}:R>`,
      'Pause requested: the task run ends once the task in flight has finished, before the next one starts.',
      'Pause withdrawn: the task run goes on with the next task.',
      'Pause requested: the task run ends once the task in flight has finished, before the next one starts.',
    ]);
    assert.match(sent[10].content, /^Completed: \*\*Write The Docs\*\* · Codex · gpt-5 · medium · by default · took 1m \ds$/, 'completed headless, at the end file');
    assert.match(sent[11].content, /^Stopped \*\*Complete tasks\*\* \(default\) · took \d+s · 2 of 3 done · 12m 34s spent$/);
    assert.match(sent[12].content, /^Tasked: Complete tasks stopped\.\nTasks completed: 2 · the run took \d+s\nPaused on request before \*\*Ship It\*\*\.$/);
    assert.strictEqual(sent[13].content, `<@${USERS[0]}> <@${USERS[1]}> **Complete tasks** (default) stopped: the mission waits on you.`, 'its stop leaves the mission waiting on you, every listed user mentioned once');
    assert.strictEqual(sent[13].reply, undefined, 'in the thread where the run reports');
    assert.deepStrictEqual(sent[3].mentions, { parse: [], users: USERS }, 'the hand-over mentions every listed user');
    assert.deepStrictEqual(sent[13].mentions, { parse: [], users: USERS });
    assert.strictEqual(sent[3].reply, parser, "as a reply to the task's message");
    const mentioning = [3, 13];
    assert.ok(sent.filter((_, index) => !mentioning.includes(index)).every((each) => JSON.stringify(each.mentions) === '{"parse":[]}'), 'every other post and edit mentions no one');
    assert.ok(
      sent.every((each, index) => (each.route.startsWith('POST') && !mentioning.includes(index) ? each.flags === 4096 : each.flags === undefined)),
      'every other post is posted silently, the two mentions and every edit carrying no flag',
    );
    close(paused);
    await pollsPass();
    assert.strictEqual(sent.length, 14, "its terminal's close reports nothing more");

    // A run handing its task to the person on Antigravity, who leaves it without its commit: the run stops there.
    sent.length = 0;
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args('--task', 'Ship It', 'antigravity', 'gemini-3', 'low', 'auto-assign'));
    const stopped = created[created.length - 1];
    await until(() => sent.length === 1, 'posted');
    const later = Math.floor(Date.now() / 1000);
    writeSessions(stopped, [{ title: 'Ship It', harness: 'antigravity', started: later - 30 }]);
    await until(() => sent.length === 2, 'the task in flight is posted');
    writeReopened(stopped, { title: 'Ship It', harness: 'antigravity', ended_on: null });
    await until(() => sent.length === 4, 'handed to the person');
    assert.strictEqual(
      sent[3].content,
      `<@${USERS[0]}> <@${USERS[1]}> **Ship It** stopped and waits on you: its session was reopened for you.\nIts session waits at the machine: a session on Antigravity is reached only in the run's terminal there.`,
    );
    writeReopened(stopped, undefined);
    signalEnd(stopped, { outcome: 'stopped', ended_on: 'Task session ended on: (no fixed line)' } as never);
    await until(() => sent.length === 8, 'the task and the run edited, then the end posted, then the mention of its stop');
    assert.match(sent[4].content, /^Stopped: \*\*Ship It\*\* · Antigravity · gemini-3 · low · by auto-assign · took \d+s$/, "left without its commit, it is stopped, not completed by a person's resume");
    assert.match(sent[6].content, /^Tasked: Complete tasks stopped\.\nTasks completed: 0 · the run took \d+s\nStopped at \*\*Ship It\*\*\.\nRun ended on: Task session ended on: \(no fixed line\)$/);
    assert.strictEqual(sent[7].content, `<@${USERS[0]}> <@${USERS[1]}> **Complete tasks** stopped: the mission waits on you.`);
    assert.deepStrictEqual(sent[7].mentions, { parse: [], users: USERS });
    close(stopped);
    await pollsPass();
    assert.strictEqual(sent.length, 8, 'closing the waiting terminal posts no second mention');

    // A run handing its last task to the person on Codex, who completes it: the run finishes.
    sent.length = 0;
    progress = '3 of 3 done · 13m 34s spent';
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args());
    const finished = created[created.length - 1];
    await until(() => sent.length === 1, 'posted');
    writeSessions(finished, [{ title: 'Ship It', harness: 'codex', started: Math.floor(Date.now() / 1000) - 5 }]);
    await until(() => sent.length === 2, 'the task in flight is posted');
    assert.match(sent[1].content, /^In flight: \*\*Ship It\*\* · Codex · gpt-5 · medium · by default · started <t:\d+:R>$/, 'a title no group names takes the default');
    writeReopened(finished, { title: 'Ship It', harness: 'codex', ended_on: 'Task session ended early, its shell exiting with status 130' });
    await until(() => sent.length === 4, 'handed to the person');
    assert.strictEqual(
      sent[3].content,
      `<@${USERS[0]}> <@${USERS[1]}> **Ship It** stopped and waits on you: its session was reopened for you.\nIts session ended on: Task session ended early, its shell exiting with status 130\nIts session waits at the machine: a session on Codex is reached only in the run's terminal there.`,
    );
    writeReopened(finished, undefined);
    list();
    signalEnd(finished, { outcome: 'finished', ended_on: null } as never);
    await until(() => sent.length === 7, 'the task and the run edited, then the end posted');
    assert.match(sent[4].content, /^Completed: \*\*Ship It\*\* · Codex · gpt-5 · medium · by default · took \d+s · by a person's resume$/);
    assert.match(sent[5].content, /^Finished \*\*Complete tasks\*\* · took \d+s · 3 of 3 done · 13m 34s spent$/);
    assert.match(sent[6].content, /^Tasked: Complete tasks finished\.\nTasks completed: 1 · the run took \d+s\nNo task remains\.$/);
    close(finished);
    await pollsPass();
    assert.strictEqual(sent.length, 7, 'a finished run leaves nothing waiting and mentions no one at its end');

    // An unconnected project's task run reports nothing.
    sent.length = 0;
    reporting.connected = false;
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', args());
    const quiet = created[created.length - 1];
    writeSessions(quiet, [{ title: 'Ship It', harness: 'claude', started: Math.floor(Date.now() / 1000) }]);
    runs.setPause(mission, true);
    signal(quiet);
    await pollsPass();
    close(quiet);
    assert.deepStrictEqual(sent, []);
  } finally {
    reporting.connected = false;
    reporting.to = undefined;
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("on a connected project the Derive tasks thread holds a Derive tasks run followed by the tasks it derived, an Auto-assign run as one message edited at its end to what it took and left, and Derive and complete tasks as one message under its own name with one report at its end, finished and stopped at each of its three parts", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { RunReports, assignedText, derivedText } = require('../discordRunReports') as typeof import('../discordRunReports');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const { BRIDGE_KEY } = require('../discordStore') as typeof import('../discordStore');
  const mission = 'lib/mission_derived/';
  const DERIVE = '6600000000000000003';
  const EXECUTE = '6600000000000000005';
  const USERS = ['3300000000000000003'];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-derive-run-'));
  fs.mkdirSync(path.join(root, mission), { recursive: true });
  const list = (...titles: string[]): void =>
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), `# TASKS TODO\n\n${titles.map((title) => `## ${title}\n\nA brief.\n\n---\n\n`).join('')}`);
  const store = new Map<string, unknown>([
    [
      BRIDGE_KEY,
      {
        serverId: '2200000000000000002',
        categoryName: 'Gurita',
        actingUsers: USERS,
        categoryId: '4400000000000000004',
        missionChannels: { [mission]: '5500000000000000005' },
        missionStages: { [mission]: { stage: 'execute', threads: { derive: DERIVE, execute: EXECUTE } } },
      },
    ],
  ]);
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (store.has(key) ? store.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (store.set(key, value), Promise.resolve()),
  };
  const derivedContext = { ...context, workspaceState } as unknown as import('vscode').ExtensionContext;
  const sent: { route: string; content: string; mentions: unknown; reply?: string; id?: string }[] = [];
  let next = 8800000000000000000n;
  const request = async (url: string, init: { method: string; body?: string }) => {
    const body = JSON.parse(init.body ?? '{}') as { content: string; allowed_mentions: unknown; message_reference?: { message_id: string } };
    const route = `${init.method} ${url.slice('https://discord.com/api/v10'.length)}`;
    next += 1n;
    sent.push({
      route,
      content: body.content,
      mentions: body.allowed_mentions,
      ...(body.message_reference === undefined ? {} : { reply: body.message_reference.message_id }),
      ...(init.method === 'POST' ? { id: String(next) } : {}),
    });
    return { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ id: String(next) })) };
  };
  let progress = '0 of 2 done';
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request }), workspaceState }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
    progress: () => Promise.resolve(progress),
  });
  const TITLES = ['Add The Parser', 'Ship It'];
  const TOOK_SOME = { taken: [{ title: 'Add The Parser', harness: 'claude', model: 'opus', effort: 'high' }], left: [{ title: 'Ship It', reason: 'no harness fits a release' }] };
  const failure = 'the assigning line exited with status 1';
  const TOOK_NOTHING = { taken: [], left: TITLES.map((title) => ({ title, reason: failure })), failure };
  /** Every request sent into a thread other than the Derive tasks thread, which none is. */
  const elsewhere = (): string[] => sent.map((each) => each.route).filter((route) => !route.includes(`/channels/${DERIVE}/`));
  /**
   * Starts Derive and complete tasks as the page does: its chain, and once the chain's finished file
   * stands, Auto-assign following it, whose result, once it stands, is noted for the report as the
   * page notes it and leads to the task run following it where `assigned` took a task.
   */
  const startDeriveAndComplete = (assigned: import('../runs').ReportedAssigned): { chain: StubTerminal; assign: () => StubTerminal | undefined; result: string } => {
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    let assign: StubTerminal | undefined;
    runs.startChainThen(derivedContext, root, mission, 'Derive and complete tasks', ['echo answer', 'echo derive'], { path: mission }, (chain) => {
      assign = runs.startAssignRun(
        derivedContext,
        root,
        mission,
        'Auto-assign',
        ['assign', '--line', 'x'],
        () => fs.existsSync(result),
        () => {
          runs.reportAssigned(assign as never, assigned);
          if (assigned.taken.length > 0) {
            runs.startTaskRun(derivedContext, root, mission, 'Complete tasks', ['loop', '--mission', mission, '--task', 'Add The Parser', 'claude', 'opus', 'high', 'auto-assign'], assign as never);
          }
        },
        chain,
      ) as unknown as StubTerminal;
    }, 'default');
    return { chain: created[created.length - 1], assign: () => assign, result };
  };
  /** Runs Derive and complete tasks' chain to its finish, the tasks derived, and returns its Auto-assign run once it started. */
  const finishChain = async (chain: StubTerminal, assign: () => StubTerminal | undefined): Promise<StubTerminal> => {
    writeProgress(chain, 2, 2, 'derive-tasks');
    await until(() => sent.length === 2, 'edited at its second line');
    list(...TITLES);
    fs.writeFileSync(finishedFileOf(chain), '');
    signal(chain);
    await until(() => assign() !== undefined && sent.length === 3, 'its Auto-assign step starts, the message edited to it');
    return assign() as StubTerminal;
  };
  try {
    reporting.connected = true;
    reporting.to = {
      started: (run) => void reports.started(run),
      progressed: (run, at) => void reports.progressed(run, at),
      ended: (run, ending) => void reports.ended(run, ending),
      taskStarted: (run, task) => void reports.taskStarted(run, task),
      taskReopened: (run, reopened) => void reports.taskReopened(run, reopened),
      pauseChanged: (run, requested) => void reports.pauseChanged(run, requested),
      partStarted: (run, part) => void reports.partStarted(run, part),
    };
    useEditor({ [mission]: 'Derived' });
    useHistory('abc1234', []);

    // A Derive tasks run, followed in its thread by the tasks it derived.
    list();
    await runs.startAction(derivedContext, root, mission, 'Derive tasks', ['echo answer', 'echo derive'], { path: mission }, undefined, 'default');
    const derive = created[created.length - 1];
    const deriveStarted = runs.runNotes().find((note) => note.mission === mission)?.started as number;
    await until(() => sent.length === 1, 'posted as it starts');
    writeProgress(derive, 2, 2, 'derive-tasks');
    await until(() => sent.length === 2, 'edited at its second line');
    list(...TITLES);
    signalEnd(derive, { outcome: 'finished', ended_on: null } as never);
    await until(() => sent.length === 5, 'edited at its end, its end posted, then the tasks it derived');
    assert.deepStrictEqual(sent.map((each) => each.route), [
      `POST /channels/${DERIVE}/messages`,
      `PATCH /channels/${DERIVE}/messages/${sent[0].id}`,
      `PATCH /channels/${DERIVE}/messages/${sent[0].id}`,
      `POST /channels/${DERIVE}/messages`,
      `POST /channels/${DERIVE}/messages`,
    ]);
    assert.strictEqual(sent[0].content, `Running **Derive tasks** (default) · started <t:${deriveStarted}:R>`);
    assert.strictEqual(sent[3].content, 'Derived: Derive tasks finished.');
    assert.strictEqual(sent[4].content, 'Derived tasks: 2\n1. **Add The Parser**\n2. **Ship It**');
    assert.strictEqual(sent[4].content, derivedText(TITLES));
    close(derive);

    // An Auto-assign run that took one task and left the other: one message, edited at its end.
    sent.length = 0;
    const result = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-runs-result-')), 'result');
    let assigning: StubTerminal | undefined;
    assigning = runs.startAssignRun(derivedContext, root, mission, 'Auto-assign', ['assign', '--line', 'x'], () => fs.existsSync(result), () => {
      runs.reportAssigned(assigning as never, TOOK_SOME);
    }) as unknown as StubTerminal;
    const assignStarted = runs.runNotes().find((note) => note.mission === mission)?.started as number;
    await until(() => sent.length === 1, 'posted as it starts');
    fs.writeFileSync(result, '{}');
    signalEnd(assigning, { outcome: 'stopped', ended_on: null } as never);
    await until(() => sent.length === 3, 'edited at its end, then the mention of its stop');
    await pollsPass();
    assert.deepStrictEqual(
      sent.map((each) => each.route),
      [`POST /channels/${DERIVE}/messages`, `PATCH /channels/${DERIVE}/messages/${sent[0].id}`, `POST /channels/${DERIVE}/messages`],
      'one message, in the Derive tasks thread, and the mention beneath it',
    );
    assert.strictEqual(sent[2].content, `<@${USERS[0]}> **Auto-assign** stopped: the mission waits on you.`, 'its end being an edit, the mention is a post of its own');
    assert.deepStrictEqual(sent[2].mentions, { parse: [], users: USERS });
    assert.strictEqual(sent[0].content, `Running **Auto-assign** · started <t:${assignStarted}:R>`);
    assert.match(sent[1].content, /^Stopped \*\*Auto-assign\*\* · took \d+s\n/);
    assert.strictEqual(
      sent[1].content.slice(sent[1].content.indexOf('\n') + 1),
      'Auto-assign took 1 of 2 tasks\n- **Add The Parser** · Claude Code · opus · high\nLeft as they were:\n- **Ship It**: no harness fits a release',
    );
    assert.strictEqual(sent[1].content.slice(sent[1].content.indexOf('\n') + 1), assignedText(TOOK_SOME));
    close(assigning);

    // Derive and complete tasks, finished: one message through its chain, its Auto-assign step, and its task run, then one report.
    sent.length = 0;
    list();
    progress = '0 of 2 done';
    let run = startDeriveAndComplete(TOOK_SOME);
    const started = runs.runNotes().find((note) => note.mission === mission)?.started as number;
    const head = `Running **Derive and complete tasks** (default) · started <t:${started}:R>`;
    await until(() => sent.length === 1, 'posted as its chain starts');
    let assign = await finishChain(run.chain, run.assign);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => sent.length === 4, 'the message edited to its task run');
    const tasks = created[created.length - 1];
    const now = Math.floor(Date.now() / 1000);
    writeSessions(tasks, [{ title: 'Add The Parser', harness: 'claude', started: now - 30 }]);
    await until(() => sent.length === 5, 'the message edited to the task in flight');
    list('Ship It');
    progress = '1 of 2 done · 30s spent';
    writeSessions(tasks, [
      { title: 'Add The Parser', harness: 'claude', started: now - 30 },
      { title: 'Ship It', harness: 'claude', started: now },
    ]);
    await until(() => sent.length === 6, 'the message edited to the next task');
    list();
    progress = '2 of 2 done · 31s spent';
    signalEnd(tasks, { outcome: 'finished', ended_on: null } as never);
    await until(() => sent.length === 8, 'edited at its end, then its one report posted');
    await pollsPass();
    const message = sent[0].id as string;
    assert.deepStrictEqual(sent.map((each) => each.route), [
      `POST /channels/${DERIVE}/messages`,
      ...Array.from({ length: 6 }, () => `PATCH /channels/${DERIVE}/messages/${message}`),
      `POST /channels/${DERIVE}/messages`,
    ], 'one message, edited throughout, and one report, all in the Derive tasks thread');
    assert.deepStrictEqual(sent.slice(0, 6).map((each) => each.content), [
      head,
      `${head} · line 2 of 2 (derive-tasks)`,
      `${head} · Auto-assign step`,
      `${head} · task run · 0 of 2 done`,
      `${head} · task run on **Add The Parser** · 0 of 2 done`,
      `${head} · task run on **Ship It** · 1 of 2 done · 30s spent`,
    ]);
    assert.match(sent[6].content, /^Finished \*\*Derive and complete tasks\*\* \(default\) · took \d+s · 2 of 2 done · 31s spent$/);
    assert.match(
      sent[7].content,
      new RegExp(
        `^Derived: Derive and complete tasks finished\\.\\n${escapeRegExp(derivedText(TITLES))}\\n${escapeRegExp(assignedText(TOOK_SOME))}\\nTasks completed: 2 · the run took \\d+s\\nNo task remains\\.$`,
      ),
    );
    assert.ok(sent.every((each) => JSON.stringify(each.mentions) === '{"parse":[]}'), 'no post or edit mentions anyone');
    assert.deepStrictEqual(elsewhere(), []);
    for (const terminal of [run.chain, assign, tasks]) {
      close(terminal);
    }
    await pollsPass();
    assert.strictEqual(sent.length, 8, 'the closes report nothing more');

    // Stopped in its chain: its message names the line it stopped on, and its report that neither later part started.
    sent.length = 0;
    list();
    run = startDeriveAndComplete(TOOK_SOME);
    await until(() => sent.length === 1, 'posted');
    writeProgress(run.chain, 1, 2, 'answer-all-open-questions-with-recommendation');
    await until(() => sent.length === 2, 'edited at its first line');
    signalEnd(run.chain, { outcome: 'stopped', line: 1, total: 2, skill: 'answer-all-open-questions-with-recommendation', ended_on: '(the line printed nothing)' } as never);
    await until(() => sent.length === 5, 'edited at its end, then its one report posted, then the mention of its stop');
    await pollsPass();
    assert.strictEqual(run.assign(), undefined, 'no Auto-assign step starts');
    assert.strictEqual(sent[4].content, `<@${USERS[0]}> **Derive and complete tasks** (default) stopped: the mission waits on you.`);
    assert.deepStrictEqual(sent[4].mentions, { parse: [], users: USERS });
    assert.match(sent[2].content, /^Stopped \*\*Derive and complete tasks\*\* \(default\) · took \d+s · line 1 of 2 \(answer-all-open-questions-with-recommendation\)$/);
    assert.strictEqual(
      sent[3].content,
      'Derived: Derive and complete tasks stopped at line 1 of 2 (answer-all-open-questions-with-recommendation).\nStopped in its chain: neither its Auto-assign step nor its task run started.\nRun ended on: (the line printed nothing)',
    );
    assert.deepStrictEqual(elsewhere(), []);
    close(run.chain);

    // Stopped at its Auto-assign step, which took nothing: no task run starts, and its report says what the step gave.
    sent.length = 0;
    list();
    run = startDeriveAndComplete(TOOK_NOTHING);
    await until(() => sent.length === 1, 'posted');
    assign = await finishChain(run.chain, run.assign);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => sent.length === 6, 'edited at its end, then its one report posted, then the mention of its stop');
    await pollsPass();
    assert.match(sent[3].content, /^Stopped \*\*Derive and complete tasks\*\* \(default\) · took \d+s · Auto-assign step$/);
    assert.strictEqual(sent[5].content, `<@${USERS[0]}> **Derive and complete tasks** (default) stopped: the mission waits on you.`);
    assert.strictEqual(
      sent[4].content,
      `Derived: Derive and complete tasks stopped.\n${derivedText(TITLES)}\nAuto-assign took 0 of 2 tasks\nIt took nothing: ${failure}\nLeft as they were:\n- **Add The Parser**\n- **Ship It**\nEnded at its Auto-assign step: its task run did not start.`,
    );
    assert.strictEqual(sent.length, 6);
    assert.deepStrictEqual(elsewhere(), []);
    close(run.chain);
    close(assign);

    // Stopped in its task run, a task handed to the person and left without its commit.
    sent.length = 0;
    list();
    progress = '0 of 2 done';
    run = startDeriveAndComplete(TOOK_SOME);
    await until(() => sent.length === 1, 'posted');
    assign = await finishChain(run.chain, run.assign);
    fs.writeFileSync(run.result, '{}');
    signalEnd(assign, { outcome: 'stopped', ended_on: null } as never);
    await until(() => sent.length === 4, 'the message edited to its task run');
    const stopped = created[created.length - 1];
    writeSessions(stopped, [{ title: 'Add The Parser', harness: 'claude', started: Math.floor(Date.now() / 1000) }]);
    await until(() => sent.length === 5, 'the message edited to the task in flight');
    writeReopened(stopped, { title: 'Add The Parser', harness: 'claude', ended_on: 'No task matches the given name.' });
    await until(() => sent.length === 6, 'the hand-over posted as a reply to the run');
    const [endable] = runs.endableSessions();
    assert.strictEqual(endable?.session.task, 'Add The Parser', "End session can end the session of a task its task run reopened");
    assert.strictEqual(runs.requestEndSession(mission, endable.run.started, 'Add The Parser'), undefined);
    assert.strictEqual(fs.existsSync(stopped.endSessionFile as string), true, "the task run's own request file is written");
    assert.strictEqual(runs.setPause(mission, true), true);
    await pollsPass();
    assert.strictEqual(sent.length, 6, 'a pause posts nothing');
    writeReopened(stopped, undefined);
    signalEnd(stopped, { outcome: 'stopped', ended_on: 'Task session ended on: (no fixed line)' } as never);
    await until(() => sent.length === 9, 'edited at its end, then its one report posted, then the mention of its stop');
    await pollsPass();
    assert.strictEqual(sent[8].content, `<@${USERS[0]}> **Derive and complete tasks** (default) stopped: the mission waits on you.`);
    assert.strictEqual(sent[8].reply, undefined);
    assert.strictEqual(sent[5].content, `<@${USERS[0]}> **Add The Parser** stopped and waits on you: its session was reopened for you.\nIts session ended on: No task matches the given name.`);
    assert.strictEqual(sent[5].reply, sent[0].id, "a reply to the run's message");
    assert.deepStrictEqual(sent[5].mentions, { parse: [], users: USERS });
    assert.match(sent[6].content, /^Stopped \*\*Derive and complete tasks\*\* \(default\) · took \d+s · 0 of 2 done$/);
    assert.match(
      sent[7].content,
      new RegExp(
        `^Derived: Derive and complete tasks stopped\\.\\n${escapeRegExp(derivedText(TITLES))}\\n${escapeRegExp(assignedText(TOOK_SOME))}\\nTasks completed: 0 · the run took \\d+s\\nStopped at \\*\\*Add The Parser\\*\\*\\.\\nRun ended on: Task session ended on: \\(no fixed line\\)$`,
      ),
    );
    assert.strictEqual(sent.length, 9);
    assert.deepStrictEqual(elsewhere(), []);
    for (const terminal of [run.chain, assign, stopped]) {
      close(terminal);
    }
  } finally {
    reporting.connected = false;
    reporting.to = undefined;
    useHistory(undefined, undefined);
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/** `text` with every character a regular expression reads as syntax escaped. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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

    // A run of a mission no longer live, Capture principles held under a finished mission's path, is named for that path.
    reporting.connected = true;
    useEditor({});
    await runs.startAction(context, '/project', 'lib/mission_done/', 'Capture principles', [INTERACTIVE_LINE], { path: 'lib/mission_done/' });
    const capture = created[created.length - 1];
    assert.strictEqual(capture.remoteControl?.name, 'lib/mission_done/ · Capture principles');
    close(capture);

    await runs.startAction(context, '/project', undefined, 'define-mission-goal', [INTERACTIVE_LINE], { goal: 'A goal', scope: '.' });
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

test("a connected chain reaching its closing interactive claude line posts the session's name and the session list's link, mentioning every listed user, adds the link composed from the id once it is written, and at its end says the session was left and what it changed, and where the id is never written the name and the list link stand alone", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { RunReports } = require('../discordRunReports') as typeof import('../discordRunReports');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const { BRIDGE_KEY } = require('../discordStore') as typeof import('../discordStore');
  const mission = 'lib/mission_reached/';
  const THREAD = '6600000000000000001';
  const USERS = ['3300000000000000003', '3300000000000000004'];
  const store = new Map<string, unknown>([
    [
      BRIDGE_KEY,
      {
        serverId: '2200000000000000002',
        categoryName: 'Gurita',
        actingUsers: USERS,
        categoryId: '4400000000000000004',
        missionChannels: { [mission]: '5500000000000000005' },
        missionStages: { [mission]: { stage: 'first-review', threads: { 'first-review': THREAD } } },
      },
    ],
  ]);
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (store.has(key) ? store.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (store.set(key, value), Promise.resolve()),
  };
  const sent: { route: string; content: string; mentions: unknown }[] = [];
  let next = 8800000000000000000n;
  const request = async (url: string, init: { method: string; body?: string }) => {
    const body = JSON.parse(init.body ?? '{}') as { content: string; allowed_mentions: unknown };
    sent.push({ route: `${init.method} ${url.slice('https://discord.com/api/v10'.length)}`, content: body.content, mentions: body.allowed_mentions });
    next += 1n;
    return { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ id: String(next) })) };
  };
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request }), workspaceState }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
  });
  const NAME = 'Reached · Review requirements';
  const MENTIONS = '<@3300000000000000003> <@3300000000000000004> ';
  const LIST = 'find it under its name in the session list, <https://claude.ai/code>.';
  try {
    reporting.connected = true;
    reporting.to = {
      started: (run) => void reports.started(run),
      progressed: (run, progress) => void reports.progressed(run, progress),
      ended: (run, ending) => void reports.ended(run, ending),
      sessionOpened: (run, session) => void reports.sessionOpened(run, session),
      sessionLinked: (run, session, id) => void reports.sessionLinked(run, session, id),
      sessionLeft: (run, session, changed) => void reports.sessionLeft(run, session, changed),
    };
    useEditor({ [mission]: 'Reached' });
    useHistory('abc1234', []);
    history.commits = ['Recommendation: Data file format'];
    history.commitReads.length = 0;

    await runs.startAction(context, '/project', mission, 'Review requirements', [HEADLESS_LINE, INTERACTIVE_LINE], { path: mission });
    const linked = created[created.length - 1];
    await until(() => sent.length === 1, 'the run is posted as it starts');
    writeProgress(linked, 1, 2, 'review-mission-requirements');
    await until(() => sent.length === 2, 'edited at its headless line');
    await pollsPass();
    assert.strictEqual(sent.length, 2, 'a headless line opens no session');
    writeProgress(linked, 2, 2, 'recommend-all-open-questions');
    await until(() => sent.length === 4, 'edited at its interactive line, and the session posted');
    const session = '8800000000000000004';
    assert.deepStrictEqual(sent[3], {
      route: `POST /channels/${THREAD}/messages`,
      content: `${MENTIONS}The session **${NAME}** is open for Remote Control: ${LIST}`,
      mentions: { parse: [], users: USERS },
    }, 'before the id is written: the name and the list link, every listed user mentioned at the closing line');
    await pollsPass();
    assert.strictEqual(sent.length, 4, 'nothing more while no id is written');
    writeRemoteId(linked, 'session_01AbCdEf');
    await until(() => sent.length === 5, 'edited once the id is written');
    assert.deepStrictEqual(sent[4], {
      route: `PATCH /channels/${THREAD}/messages/${session}`,
      content: `${MENTIONS}The session **${NAME}** is open for Remote Control: open it at <https://claude.ai/code/session_01AbCdEf>, or ${LIST}`,
      mentions: { parse: [], users: USERS },
    }, 'after it: the composed link beside the name and the list link');
    await pollsPass();
    assert.strictEqual(sent.length, 5, 'an id read again is not told twice');
    signalEnd(linked, { outcome: 'finished', ended_on: null } as never);
    await until(() => sent.length === 9, 'the session edited down, the run edited, its end posted, then the session left');
    assert.deepStrictEqual(sent[5], { route: `PATCH /channels/${THREAD}/messages/${session}`, content: `The session **${NAME}** was left.`, mentions: { parse: [] } });
    assert.match(sent[6].content, /^Finished \*\*Review requirements\*\* · took \d+s$/);
    assert.strictEqual(sent[7].content, 'Reached: Review requirements finished.');
    assert.deepStrictEqual(sent[8], {
      route: `POST /channels/${THREAD}/messages`,
      content: `The session **${NAME}** was left.\nWhat it changed:\n- Recommendation: Data file format`,
      mentions: { parse: [] },
    });
    assert.deepStrictEqual(history.commitReads, [{ root: '/project', since: 'abc1234' }], 'what it changed is read from the HEAD noted as it opened');
    close(linked);

    // A chain whose id is never written: the message stands as the name and the list link alone.
    sent.length = 0;
    history.commits = [];
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission });
    const unlinked = created[created.length - 1];
    await until(() => sent.length === 1, 'posted');
    writeProgress(unlinked, 1, 1, 'recommend-all-open-questions');
    await until(() => sent.length === 3, 'edited, and the session posted');
    assert.strictEqual(sent[2].content, `${MENTIONS}The session **${NAME}** is open for Remote Control: ${LIST}`);
    await pollsPass();
    assert.strictEqual(sent.length, 3, 'no edit while the id is never written');
    signalEnd(unlinked, { outcome: 'finished', ended_on: null } as never);
    await until(() => sent.length === 7, 'the session edited down, the run edited, its end, and the session left posted');
    assert.strictEqual(sent[3].content, `The session **${NAME}** was left.`);
    assert.strictEqual(sent[6].content, `The session **${NAME}** was left.\nIt changed nothing.`);
    assert.ok(!sent.some((each) => each.content.includes('claude.ai/code/')), 'no composed link is ever posted');
    close(unlinked);

    // An unconnected project's chain posts nothing and opens no session.
    sent.length = 0;
    reporting.connected = false;
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission });
    const quiet = created[created.length - 1];
    assert.strictEqual(quiet.remoteControl, undefined);
    signal(quiet);
    await pollsPass();
    close(quiet);
    assert.deepStrictEqual(sent, []);
  } finally {
    reporting.connected = false;
    reporting.to = undefined;
    useHistory(undefined, undefined);
    history.commits = undefined;
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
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
    await runs.startAction(context, '/project', undefined, 'define-mission-goal', [INTERACTIVE_LINE], { goal: 'A goal', scope: '.' });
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

test("on a connected project the message of a task's session reopened on Claude Code carries End session only while the session lasts, its link written or not, a click from a listed user writes the task run's end-session request file and types nothing into its terminal, and the session the runner then ends is said left, while a click once it was left is stale, and a chain's session and a task reopened on Codex carry none", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { RunReports, END_SESSION_LABEL, END_SESSION_MADE, endSessionButtons, endSessionKey } = require('../discordRunReports') as typeof import('../discordRunReports');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const { BRIDGE_KEY } = require('../discordStore') as typeof import('../discordStore');
  const { STALE, NOT_LISTED, answerInteraction } = require('../discordInteractions') as typeof import('../discordInteractions');
  const mission = 'lib/mission_ended/';
  const THREAD = '6600000000000000001';
  const USERS = ['3300000000000000003'];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-end-task-session-'));
  fs.mkdirSync(path.join(root, mission), { recursive: true });
  const list = (...titles: string[]): void =>
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), `# TASKS TODO\n\n${titles.map((title) => `## ${title}\n\nA brief.\n\n---\n\n`).join('')}`);
  const store = new Map<string, unknown>([
    [
      BRIDGE_KEY,
      {
        serverId: '2200000000000000002',
        categoryName: 'Gurita',
        actingUsers: USERS,
        categoryId: '4400000000000000004',
        missionChannels: { [mission]: '5500000000000000005' },
        missionStages: { [mission]: { stage: 'execute', threads: { execute: THREAD, 'first-review': THREAD } } },
      },
    ],
  ]);
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (store.has(key) ? store.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (store.set(key, value), Promise.resolve()),
  };
  const taskContext = { ...context, workspaceState } as unknown as import('vscode').ExtensionContext;
  const sent: { route: string; body: { content?: string; components?: unknown; data?: { content?: string } } }[] = [];
  let next = 8800000000000000000n;
  const request = async (url: string, init: { method: string; body?: string }) => {
    sent.push({ route: `${init.method} ${url.slice('https://discord.com/api/v10'.length)}`, body: JSON.parse(init.body ?? '{}') });
    next += 1n;
    return { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ id: String(next) })) };
  };
  const rest = new DiscordRest({ token: 'bot-token', request });
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest, workspaceState }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
  });
  /** The buttons a click resolves against, as `drawnButtons` in `discordMissions.ts` draws End session. */
  const drawn = () => endSessionButtons(runs.endableSessions(), runs.requestEndSession);
  /** Clicks the button whose key is `key` as the user `user`, giving what it came to and the words it was answered with. */
  const click = async (key: string, user = USERS[0]): Promise<{ outcome: string; answer?: string }> => {
    const before = sent.length;
    const outcome = await answerInteraction(
      { id: '7700000000000000007', application_id: '1100000000000000001', type: 3, token: 'interaction-token', data: { custom_id: key }, member: { user: { id: user } }, message: { id: '1', channel_id: THREAD } },
      { rest, actingUsers: USERS, buttons: drawn, start: () => assert.fail('End session starts no action'), redraw: () => undefined },
    );
    const answered = sent.slice(before).find((each) => each.route.startsWith('POST /interactions/'));
    return { outcome, answer: answered?.body.data?.content };
  };
  /** The messages sent so far of the session opened for Remote Control. */
  const openings = () => sent.filter((each) => (each.body.content ?? '').includes('is open for Remote Control'));
  const NAME = 'Ended · Complete tasks';
  try {
    reporting.connected = true;
    reporting.to = {
      started: (run) => void reports.started(run),
      progressed: (run, progress) => void reports.progressed(run, progress),
      ended: (run, ending) => void reports.ended(run, ending),
      taskStarted: (run, task) => void reports.taskStarted(run, task),
      taskReopened: (run, reopened) => void reports.taskReopened(run, reopened),
      sessionOpened: (run, session) => void reports.sessionOpened(run, session),
      sessionLinked: (run, session, id) => void reports.sessionLinked(run, session, id),
      sessionLeft: (run, session, changed) => void reports.sessionLeft(run, session, changed),
    };
    useEditor({ [mission]: 'Ended' });
    useHistory('abc1234', []);
    history.commits = [];

    list('Add The Parser', 'Write The Docs');
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission, '--default', 'claude', 'opus', 'high']);
    const run = created[created.length - 1];
    const request = run.endSessionFile as string;
    assert.ok(request !== undefined, 'the task run is handed its end-session request file as it starts');
    const now = Math.floor(Date.now() / 1000);
    writeSessions(run, [{ title: 'Add The Parser', harness: 'claude', started: now - 60 }]);
    await until(() => sent.length === 2, 'the run and the task in flight are posted');
    await pollsPass();
    assert.deepStrictEqual(drawn(), [], 'no End session is drawn before the session is reopened');

    writeReopened(run, { title: 'Add The Parser', harness: 'claude', ended_on: null });
    await until(() => openings().length === 1, 'the session posted');
    const [button] = drawn();
    assert.ok(button !== undefined, 'End session is drawn while the session lasts, before its id is written');
    assert.strictEqual(button.label, END_SESSION_LABEL);
    const started = (runs.endableSessions()[0] as { run: { started: number } }).run.started;
    assert.strictEqual(button.key, endSessionKey({ mission, started }, { task: 'Add The Parser' }));
    assert.deepStrictEqual(openings()[0].body.components, [{ type: 1, components: [{ type: 2, style: 2, label: 'End session', custom_id: button.key }] }], "the session's message carries it");
    assert.ok(sent.filter((each) => each.body.components !== undefined).length === 1, 'and no other message does');
    writeRemoteId(run, 'session_01AbCdEf');
    await until(() => openings().length === 2, 'edited once the id is written');
    assert.deepStrictEqual(openings()[1].body.components, openings()[0].body.components, 'the edit adding the composed link keeps it');

    assert.deepStrictEqual(await click(button.key, '3300000000000000009'), { outcome: 'unlisted', answer: NOT_LISTED }, 'a user not listed ends nothing');
    assert.strictEqual(fs.existsSync(request), false);
    assert.strictEqual(runs.requestEndSession(mission, started, 'Write The Docs'), runs.SESSION_NOT_OPEN, 'a request for a task whose session is not open ends nothing');
    assert.strictEqual(fs.existsSync(request), false);
    const terminalArgs = [...(run.args ?? [])];
    assert.deepStrictEqual(await click(button.key), { outcome: 'started', answer: END_SESSION_MADE });
    assert.strictEqual(fs.existsSync(request), true, "the click writes the task run's end-session request file");
    assert.deepStrictEqual(run.args, terminalArgs, 'nothing about the terminal changes');
    assert.strictEqual(run.disposed, 0, 'and it is not disposed of');

    // The runner takes the request, ends the session, and, its completion commit standing, goes on to the next task.
    fs.rmSync(request);
    fs.rmSync(run.remoteControl?.file as string, { force: true });
    writeReopened(run, undefined);
    const left = `The session **${NAME}** of the task **Add The Parser** was left.`;
    await until(() => sent.some((each) => each.body.content === left), 'the session edited down');
    const edited = sent.find((each) => each.body.content === left);
    assert.match(edited?.route ?? '', /^PATCH /);
    assert.deepStrictEqual(edited?.body.components, [], 'its button taken away');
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
    await until(() => sent.some((each) => (each.body.content ?? '').includes('**Write The Docs** stopped and waits on you')), 'the second task handed over');
    await pollsPass();
    assert.deepStrictEqual(drawn(), [], 'a task reopened on Codex carries no End session');
    assert.strictEqual(runs.requestEndSession(mission, started, 'Write The Docs'), runs.SESSION_NOT_OPEN);
    signalEnd(run, { outcome: 'stopped', ended_on: null } as never);
    await until(() => (sent[sent.length - 1].body.content ?? '').endsWith('stopped: the mission waits on you.'), 'the run reported stopped, as when a session is left at the machine');
    close(run);

    // A chain's session is left at the machine or through Remote Control: its message carries no button.
    const before = openings().length;
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission });
    const chain = created[created.length - 1];
    writeProgress(chain, 1, 1, 'recommend-all-open-questions');
    await until(() => openings().length === before + 1, "the chain's session posted");
    assert.strictEqual(openings()[before].body.components, undefined);
    assert.deepStrictEqual(drawn(), []);
    signalEnd(chain, { outcome: 'finished' });
    await pollsPass();
    close(chain);
  } finally {
    reporting.connected = false;
    reporting.to = undefined;
    useHistory(undefined, undefined);
    history.commits = undefined;
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a connected task run reopening a task on Claude Code posts its session as a reply to the task's message, mentioning no one beside the hand-over, adds the composed link once the id is written, edits it down once the task ends, and says it was left at the run's end, while a task reopened on Codex opens none", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { RunReports } = require('../discordRunReports') as typeof import('../discordRunReports');
  const { DiscordRest } = require('../discordRest') as typeof import('../discordRest');
  const { BRIDGE_KEY } = require('../discordStore') as typeof import('../discordStore');
  const mission = 'lib/mission_resumed/';
  const EXECUTE = '6600000000000000005';
  const USERS = ['3300000000000000003'];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-remote-task-run-'));
  fs.mkdirSync(path.join(root, mission), { recursive: true });
  const list = (...titles: string[]): void =>
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), `# TASKS TODO\n\n${titles.map((title) => `## ${title}\n\nA brief.\n\n---\n\n`).join('')}`);
  const store = new Map<string, unknown>([
    [
      BRIDGE_KEY,
      {
        serverId: '2200000000000000002',
        categoryName: 'Gurita',
        actingUsers: USERS,
        categoryId: '4400000000000000004',
        missionChannels: { [mission]: '5500000000000000005' },
        missionStages: { [mission]: { stage: 'execute', threads: { execute: EXECUTE } } },
      },
    ],
  ]);
  const workspaceState = {
    get: <T>(key: string, fallback?: T) => (store.has(key) ? store.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (store.set(key, value), Promise.resolve()),
  };
  const taskContext = { ...context, workspaceState } as unknown as import('vscode').ExtensionContext;
  const sent: { route: string; content: string; mentions: unknown; reply?: string }[] = [];
  let next = 8800000000000000000n;
  const request = async (url: string, init: { method: string; body?: string }) => {
    const body = JSON.parse(init.body ?? '{}') as { content: string; allowed_mentions: unknown; message_reference?: { message_id: string } };
    sent.push({
      route: `${init.method} ${url.slice('https://discord.com/api/v10'.length)}`,
      content: body.content,
      mentions: body.allowed_mentions,
      ...(body.message_reference === undefined ? {} : { reply: body.message_reference.message_id }),
    });
    next += 1n;
    return { status: 200, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ id: String(next) })) };
  };
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request }), workspaceState }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
  });
  const NAME = 'Resumed · Complete tasks';
  const sessionMessages = (): typeof sent => sent.filter((each) => each.content.includes('The session **'));
  try {
    reporting.connected = true;
    reporting.to = {
      started: (run) => void reports.started(run),
      progressed: (run, at) => void reports.progressed(run, at),
      ended: (run, ending) => void reports.ended(run, ending),
      taskStarted: (run, task) => void reports.taskStarted(run, task),
      taskReopened: (run, reopened) => void reports.taskReopened(run, reopened),
      sessionOpened: (run, session) => void reports.sessionOpened(run, session),
      sessionLinked: (run, session, id) => void reports.sessionLinked(run, session, id),
      sessionLeft: (run, session, changed) => void reports.sessionLeft(run, session, changed),
    };
    useEditor({ [mission]: 'Resumed' });
    useHistory('abc1234', []);
    history.commits = ['Task-completion: Add The Parser'];

    list('Add The Parser', 'Write The Docs');
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission, '--default', 'claude', 'opus', 'high']);
    const run = created[created.length - 1];
    assert.strictEqual(run.remoteControl?.name, NAME);
    await until(() => sent.length === 1, 'the run is posted');
    const now = Math.floor(Date.now() / 1000);
    writeSessions(run, [{ title: 'Add The Parser', harness: 'claude', started: now - 60 }]);
    await until(() => sent.length === 2, 'the task in flight is posted');
    const parser = '8800000000000000002';
    writeReopened(run, { title: 'Add The Parser', harness: 'claude', ended_on: null });
    await until(() => sent.length === 5, 'the task edited to wait, the hand-over posted, then the session posted');
    assert.deepStrictEqual(sent[4], {
      route: `POST /channels/${EXECUTE}/messages`,
      content: `The session **${NAME}** of the task **Add The Parser** is open for Remote Control: find it under its name in the session list, <https://claude.ai/code>.`,
      mentions: { parse: [], users: [] },
      reply: parser,
    }, "a reply to the task's message, mentioning no one, the hand-over before it mentioning the listed users");
    assert.deepStrictEqual((sent[3].mentions as { users: string[] }).users, USERS);
    const session = '8800000000000000005';
    writeRemoteId(run, 'session_02XyZ');
    await until(() => sent.length === 6, 'the session edited once the id is written');
    assert.deepStrictEqual(sent[5].route, `PATCH /channels/${EXECUTE}/messages/${session}`);
    assert.match(sent[5].content, /open it at <https:\/\/claude\.ai\/code\/session_02XyZ>, or find it under its name in the session list, <https:\/\/claude\.ai\/code>\.$/);
    // The task ends: the runner takes its progress file and its id file away.
    fs.rmSync(run.remoteControl?.file as string, { force: true });
    writeReopened(run, undefined);
    await until(() => sent.length === 7, 'the session edited down once the task ended');
    assert.deepStrictEqual(sent[6], {
      route: `PATCH /channels/${EXECUTE}/messages/${session}`,
      content: `The session **${NAME}** of the task **Add The Parser** was left.`,
      mentions: { parse: [] },
    });

    // The next task is reopened on Codex: handed over, but no session is posted.
    list('Write The Docs');
    writeSessions(run, [
      { title: 'Add The Parser', harness: 'claude', started: now - 60 },
      { title: 'Write The Docs', harness: 'codex', started: now - 5 },
    ]);
    await until(() => sent.length === 9, 'the first task edited to completed and the next posted');
    const before = sessionMessages().length;
    writeReopened(run, { title: 'Write The Docs', harness: 'codex', ended_on: null });
    await until(() => sent.length === 11, 'the task edited to wait and the hand-over posted');
    await pollsPass();
    assert.strictEqual(sessionMessages().length, before, 'a task reopened on Codex opens no session');

    signalEnd(run, { outcome: 'stopped', ended_on: null } as never);
    await until(() => sent[sent.length - 1].content.endsWith('stopped: the mission waits on you.'), 'the mention of its stop posted last');
    assert.strictEqual(sent[sent.length - 2].route.startsWith('POST'), true);
    assert.strictEqual(sent[sent.length - 2].content, `The session **${NAME}** of the task **Add The Parser** was left.\nWhat it changed:\n- Task-completion: Add The Parser`, 'the session left posted before it');
    assert.deepStrictEqual((sent[sent.length - 1].mentions as { users: string[] }).users, USERS);
    close(run);
  } finally {
    reporting.connected = false;
    reporting.to = undefined;
    useHistory(undefined, undefined);
    history.commits = undefined;
    useEditor({});
    delete settings[runs.AUTO_CLOSE_SETTING];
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
