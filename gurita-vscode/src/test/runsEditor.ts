import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseShippedRecipes } from '../recipes';
import { FakeServer, SERVER_ID } from './fakeServer';
import { takeStepSessionFile } from './stepSessionFile';

// What the tests of the run path, the `runs*.test.ts` files, share: a stub of the `vscode` module
// standing in for the editor, with the terminals it creates, the terminal-close event, the
// notifications, and the `gurita` settings, a stub of `node:child_process` standing in for `open`,
// the opener a send to Claude Desktop calls, the run path loaded over both with its listeners
// registered, and the helpers and texts more than one of the files use. Each test file is a process
// of its own, so each has a stub and runs of its own, made as this module is loaded; it is imported
// ahead of any module of the extension that needs the editor. It holds no test.

export const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

export interface StubTerminal {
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

export class StubThemeColor {
  constructor(readonly id: string) {}
}

export class StubThemeIcon {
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
export const settings: Record<string, unknown> = {};

export const created: StubTerminal[] = [];
export const notifications: string[] = [];
/** The buttons each information notification offered, in the order of `notifications`. */
export const notificationItems: string[][] = [];
/**
 * What the stub's editor stands for beside the terminals for a run's end notification: whether its
 * window is focused, the button the person clicks on the next information notification, none
 * dismissing it, and, through the `notice` listener, the live missions' titles by path, the
 * missions whose window is the active editor, and every mission whose window was opened.
 */
export const editor: { focused: boolean; choose: string | undefined; titles: Record<string, string>; active: Set<string>; opened: string[] } = {
  focused: true,
  choose: undefined,
  titles: {},
  active: new Set(),
  opened: [],
};
/** The same, through the `ideaNotice` listener, for the ideas: their titles by path, those whose window is active, and those whose window was opened. */
export const ideaEditor: { titles: Record<string, string>; active: Set<string>; opened: string[] } = { titles: {}, active: new Set(), opened: [] };
export const errors: string[] = [];

/** Every call the stubbed opener received, and the error and standard error its next call fails with, or none. */
export const opened: { file: string; args: string[] }[] = [];
/** What a test sets to steer the stub: the error and standard error the opener's next call fails with, or none. */
export const hooks: { failOpen: { error: Error; stderr: string } | undefined } = { failOpen: undefined };
const childProcess = {
  execFile(file: string, args: string[], callback: (error: Error | null, stdout: string, stderr: string) => void): void {
    opened.push({ file, args: [...args] });
    const failure = hooks.failOpen;
    setImmediate(() => (failure === undefined ? callback(null, '', '') : callback(failure.error, '', failure.stderr)));
  },
};
let closeListener: ((terminal: StubTerminal) => void) | undefined;

/** The editor's reasons for a terminal's close. */
export const EXIT_REASONS = { Unknown: 0, Shutdown: 1, Process: 2, User: 3, Extension: 4 };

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
export const runs = require('../runs') as typeof import('../runs');
Module._load = load;
const { FINISHED_POLL_MS } = require('../desktop') as typeof import('../desktop');

/** The project's `workspaceState`, by key, read by every run for the colour kept for what it runs under. */
export const storage = new Map<string, unknown>();

export const context = {
  subscriptions: [] as unknown[],
  workspaceState: {
    get: (key: string) => storage.get(key),
    update: (key: string, value: unknown) => (storage.set(key, value), Promise.resolve()),
  },
  asAbsolutePath: (file: string) => `/extension/${file}`,
} as unknown as import('vscode').ExtensionContext;

export const events: string[] = [];
/** What each mission's run told as a task of it began to wait for the person or waited no more: the missions with such a task then. */
export const waitsTold: string[][] = [];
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
export const history: {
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
export const reporting: {
  connected: boolean;
  fails: boolean;
  told: string[];
  to?: Omit<import('../runs').RunReporting, 'connected'>;
} = { connected: false, fails: false, told: [] };
/** What the `runs` listener was told, in order, each start and end with the run it was told of. */
export const subjectsTold: { told: 'started' | 'ended'; run: import('../runs').SubjectRun; end?: import('../runs').SubjectRunEnd; running: boolean }[] = [];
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

export function close(terminal: StubTerminal): void {
  assert.ok(closeListener !== undefined);
  closeListener(terminal);
}

/** Closes `terminal` for the reason named, as the editor tells it. */
export function closeFor(terminal: StubTerminal, reason: keyof typeof EXIT_REASONS): void {
  terminal.exitStatus = { code: undefined, reason: EXIT_REASONS[reason] };
  close(terminal);
}

/** Whether a run holds the mission or the idea of `run` now. */
function holdsSubject({ subject }: import('../runs').SubjectRun): boolean {
  return typeof subject === 'string' ? runs.runningMissions().includes(subject) : runs.runningIdeas().includes(subject.idea);
}

/** Waits until `condition` holds, failing with `message` after two seconds. */
export async function until(condition: () => boolean, message: string): Promise<void> {
  const deadline = Date.now() + 2000;
  while (!condition()) {
    if (Date.now() > deadline) {
      assert.fail(message);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** Waits a few of the finished file's poll intervals, for a check that nothing happens. */
export function pollsPass(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 4 * FINISHED_POLL_MS));
}

export const CHAIN_LAST = 'claude-desktop "/gurita:complete-all-tasks --mission <path>"; # interactive';

/** The finished file a chain's runner was told to write, read from its terminal's arguments. */
export function finishedFileOf(terminal: StubTerminal): string {
  const args = terminal.args ?? [];
  const at = args.indexOf('--finished-file');
  assert.ok(at >= 0, 'the runner is told to write a finished file');
  return args[at + 1];
}

/** Writes the end file the runner was handed for the run of `terminal`, as the runner does on its end, finished or stopped. */
export function signal(terminal: StubTerminal, outcome: 'finished' | 'stopped' = 'finished'): void {
  assert.ok(terminal.endFile !== undefined, 'the run was handed an end file');
  fs.writeFileSync(terminal.endFile, JSON.stringify({ outcome, line: null, total: null, skill: null }));
}

/** Writes the end file the runner was handed for the run of `terminal` as the runner does, with a stopped chain's line, total, and skill. */
export function signalEnd(terminal: StubTerminal, document: { outcome: string; line?: number; total?: number; skill?: string }): void {
  assert.ok(terminal.endFile !== undefined, 'the run was handed an end file');
  fs.writeFileSync(terminal.endFile, JSON.stringify({ line: null, total: null, skill: null, ...document }, null, 2));
}

/** Notes the stubbed history's HEAD as `head` and the count it gives as `answered`, its reads cleared. */
export function useHistory(head: string | undefined, answered: number | undefined): void {
  history.head = head;
  history.heads.length = 0;
  history.answered = answered;
  history.reads.length = 0;
}

/** The reports of the missions named, the others' left out, since every test's runs leave theirs. */
export function reportsOf(...missions: string[]): import('../runs').PostedLastRun[] {
  return runs.lastRunReports().filter((report) => missions.includes(report.mission));
}

/** How many questions the stubbed history counts in the tests of a run's report. */
export const ANSWERED = 2;

/** A headless line of the Review requirements chain, and its last line made interactive, as a variant of one's own may hold it. */
export const HEADLESS_LINE = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;';
export const INTERACTIVE_LINE = 'claude "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh; # interactive';

/** Clears the notifications and sets the editor's state for a run's end notification: the live missions' titles, the active windows, and the focus. */
export function useEditor(titles: Record<string, string>, active: string[] = [], focused = true): void {
  notifications.length = 0;
  notificationItems.length = 0;
  editor.titles = titles;
  editor.active = new Set(active);
  editor.focused = focused;
  editor.choose = undefined;
  editor.opened.length = 0;
}

/** Writes the progress file the runner was handed for the chain of `terminal` as the runner does as its line `line` starts, whole and at once. */
export function writeProgress(terminal: StubTerminal, line: number, total: number, skill: string | null): void {
  assert.ok(terminal.progressFile !== undefined, 'the run was handed a progress file');
  const beside = `${terminal.progressFile}.writing`;
  fs.writeFileSync(beside, JSON.stringify({ line, total, skill }));
  fs.renameSync(beside, terminal.progressFile);
}

export const LISTED_USERS = ['3300000000000000003', '3300000000000000004'];
export const LISTED_MENTIONS = LISTED_USERS.map((user) => `<@${user}>`).join(' ');

/**
 * A project connected to Discord whose one live mission, `mission` titled `title`, stands in a
 * scripted server with its one post, each report of a run handed on as `discordMissions.ts` hands it:
 * held by `MissionRuns`, an idea's run in one of its own, a keeping of the whole layout made each time
 * what is held changed. `idea`, when given, stands beside the mission, with its one post.
 */
export async function connectLayout(mission: string, title: string, idea?: import('../ideas').Idea) {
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
export function disconnectLayout(): void {
  reporting.connected = false;
  reporting.to = undefined;
  useHistory(undefined, undefined);
  useEditor({});
  delete settings[runs.AUTO_CLOSE_SETTING];
}

/** Writes the session file the task run of `terminal` was handed as the runner does, whole and at once, one entry per task reached. */
export function writeSessions(terminal: StubTerminal, entries: { title: string; harness: string; started: number }[]): void {
  const args = terminal.args ?? [];
  const file = args[args.indexOf('--session-file') + 1];
  const beside = `${file}.writing`;
  fs.writeFileSync(beside, JSON.stringify({ sessions: entries.map((each, index) => ({ ...each, session_id: `session-${index}` })) }));
  fs.renameSync(beside, file);
}

/** Writes the progress file the task run of `terminal` was handed as the runner does as it reopens a task's session for the person, or removes it, as at that task's end, for `undefined`. */
export function writeReopened(terminal: StubTerminal, reopened: { title: string; harness: string; ended_on: string | null } | undefined): void {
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
export function taskProject(mission: string): { root: string; list: (...titles: string[]) => void; taskContext: import('vscode').ExtensionContext } {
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

/** Writes the id file the run of `terminal` was handed as the runner's hook does, whole at once, holding the remote session's id `id`. */
export function writeRemoteId(terminal: StubTerminal, id: string): void {
  assert.ok(terminal.remoteControl !== undefined, 'the run was handed the Remote Control input');
  const beside = `${terminal.remoteControl.file}.writing`;
  fs.writeFileSync(beside, `${id}\n`);
  fs.renameSync(beside, terminal.remoteControl.file);
}

/** The lines of the shipped recipe `name`, which holds one variant. */
export function shippedLines(name: string): string[] {
  const lines = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES).find((recipe) => recipe.name === name)?.variants[0].lines;
  assert.ok(lines !== undefined && lines.length > 0, `the shipped ${name} has its line`);
  return lines;
}
