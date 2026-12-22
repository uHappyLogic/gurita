import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { COLOURS_KEY } from '../colours';
import { ICON_SET } from '../icons';
import { antigravityEntries, antigravityJoin, codexEntries, linesEntries } from '../sessionTranscript';
// A Show thinking window, against a stub of the `vscode` module standing in for the editor: the
// webview panel it opens for a task's session, the session its page's ready message is answered
// with, read from a sample transcript in Claude Code's real form, from a sample rollout file in
// Codex's real form, and from a sample kept print in Antigravity's real `stream-json` form, its redraw by itself whenever the transcript changes, its reveal, and the end of
// its watch once it closes; its tab's icon and colour; and the same window on the session of a running step, the runs started as
// the extension starts them and their session files written as the runner writes them.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const disposable = { dispose(): void {} };

/** A webview panel the stub's editor created: its view type, title, icon, page shell, reveals, posts, and the listener its page's messages reach. */
interface StubPanel {
  viewType: string;
  title: string;
  iconPath?: { id: string; color?: { id: string } };
  html: string;
  reveals: number;
  posted: Record<string, unknown>[];
  receive?: (message: unknown) => void;
  dispose(): void;
}
const panels: StubPanel[] = [];

/** A terminal a run of the stub's editor was created as: the runner's arguments. */
interface StubTerminal {
  name: string;
  shellArgs: string[];
  show(): void;
}
const terminals: StubTerminal[] = [];
let terminalClosed: ((terminal: StubTerminal) => void) | undefined;

const stub = {
  Uri: {
    joinPath: (base: { path: string }, ...segments: string[]) => ({ path: [base.path, ...segments].join('/') }),
  },
  ViewColumn: { Active: -1 },
  ThemeIcon: class {
    constructor(
      readonly id: string,
      readonly color?: { id: string },
    ) {}
  },
  ThemeColor: class {
    constructor(readonly id: string) {}
  },
  workspace: {
    getConfiguration: () => ({ get: (_key: string, fallback?: unknown) => fallback }),
  },
  window: {
    createTerminal(options: { name: string; shellArgs: string[] }): StubTerminal {
      const terminal = { name: options.name, shellArgs: options.shellArgs, show: () => undefined };
      terminals.push(terminal);
      return terminal;
    },
    onDidCloseTerminal: (listener: (terminal: StubTerminal) => void) => {
      terminalClosed = listener;
      return disposable;
    },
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
      return {
        get iconPath(): { id: string; color?: { id: string } } | undefined {
          return record.iconPath;
        },
        set iconPath(icon: { id: string; color?: { id: string } } | undefined) {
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
            record.posted.push(JSON.parse(JSON.stringify(message)));
            return Promise.resolve(true);
          },
        },
        onDidDispose: (listener: () => void) => {
          disposed = listener;
          return disposable;
        },
      };
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const thinkingWindow = require('../thinkingWindow') as typeof import('../thinkingWindow');
const runs = require('../runs') as typeof import('../runs');
const { UNASSIGNED_IDEA_ICON, UNASSIGNED_MISSION_ICON } = require('../tints') as typeof import('../tints');
Module._load = load;

/** What the stub's `workspaceState` holds, by key. */
const workspaceState = new Map<string, unknown>();

const context = {
  subscriptions: [] as unknown[],
  extensionUri: { path: '/extension' },
  asAbsolutePath: (file: string) => `/extension/${file}`,
  workspaceState: { get: (key: string) => workspaceState.get(key), update: () => Promise.resolve() },
} as unknown as import('vscode').ExtensionContext;

/** The sample transcript in Claude Code's real form. */
const SAMPLE = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl');

/**
 * Waits long enough for a just-opened window's watch to have taken the file's first size and
 * modification time, which it takes in the background, as a page's ready message arriving after its
 * load gives it time to: a change made before then is part of what the watch starts from, so it
 * would post nothing.
 */
async function watchStarted(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, thinkingWindow.TRANSCRIPT_WATCH_MS * 2));
}

/** Waits until `panel` has been posted more than `count` messages, and returns the last; fails after five seconds. */
async function postedBeyond(panel: StubPanel, count: number): Promise<Record<string, unknown>> {
  const deadline = Date.now() + 5000;
  while (panel.posted.length <= count) {
    assert.ok(Date.now() < deadline, 'the window was posted afresh');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return panel.posted[panel.posted.length - 1];
}

test("a Show thinking window opens in the editor area for a task's session, is answered on its page's ready message with the whole session as its transcript stands, and is revealed rather than opened twice", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-thinking-'));
  const file = path.join(directory, '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl');
  fs.copyFileSync(SAMPLE, file);
  const source = { mission: 'pkg/mission_alpha/', title: 'Parse The Input', harness: 'claude' as const, sessionId: '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21', file };
  thinkingWindow.openThinkingWindow(context, source);
  const panel = panels[panels.length - 1];
  assert.strictEqual(panel.viewType, thinkingWindow.THINKING_VIEW_TYPE);
  assert.strictEqual(panel.title, 'Thinking: Parse The Input');
  assert.strictEqual(panel.iconPath?.id, thinkingWindow.THINKING_WINDOW_ICON);
  assert.match(panel.html, /webview:\/extension\/out\/webview\/text\.js[\s\S]*webview:\/extension\/out\/webview\/thinking\.js/, 'the page shell loads the text renderer, then the page script');
  assert.deepStrictEqual(panel.posted, [], 'nothing is posted before the page is ready');
  panel.receive?.({ type: 'ready' });
  assert.deepStrictEqual(panel.posted, [{ type: 'thinking', session: source, read: { state: 'read', entries: linesEntries(fs.readFileSync(SAMPLE, 'utf8')) } }]);

  thinkingWindow.openThinkingWindow(context, source);
  assert.strictEqual(panels[panels.length - 1], panel, 'a second open opens no second window');
  assert.strictEqual(panel.reveals, 1);
  panel.receive?.({ type: 'other' });
  assert.strictEqual(panel.posted.length, 1, 'the page posts nothing else the window answers');
  panel.dispose();
  assert.deepStrictEqual(thinkingWindow.openThinkingWindows(), []);
});

/** The codicon and the colour of the editor tab of `panel`. */
function tabOf(panel: StubPanel): (string | undefined)[] {
  return [panel.iconPath?.id, panel.iconPath?.color?.id];
}

test("a Show thinking window's tab carries the eye, neither a mission's window's codicon nor an idea's, in the colour kept for the mission or the idea its session belongs to, following that colour and keeping it once its owner is gone", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-thinking-tint-'));
  const mission = 'pkg/mission_alpha/';
  const idea = 'ideas/alpha/';
  const open = (owner: { mission: string } | { idea: string }, title: string, step?: import('../thinkingWindow').ThinkingStep): StubPanel => {
    const file = path.join(directory, `${title}.jsonl`);
    fs.copyFileSync(SAMPLE, file);
    thinkingWindow.openThinkingWindow(context, { ...owner, title, ...(step === undefined ? {} : { step }), harness: 'claude', sessionId: title, file });
    return panels[panels.length - 1];
  };
  const opened: StubPanel[] = [];
  try {
    assert.strictEqual(thinkingWindow.THINKING_WINDOW_ICON, 'eye');
    assert.ok(![UNASSIGNED_MISSION_ICON, UNASSIGNED_IDEA_ICON, ...ICON_SET].includes(thinkingWindow.THINKING_WINDOW_ICON));
    const early = open({ mission }, 'early');
    opened.push(early);
    assert.deepStrictEqual(tabOf(early), ['eye', undefined], 'uncoloured while no colour is kept');

    workspaceState.set(COLOURS_KEY, { missions: { [mission]: 'terminal.ansiBlue' }, ideas: { [idea]: 'terminal.ansiCyan' } });
    const task = open({ mission }, 'Parse The Input');
    const missionStep = open({ mission }, 'derive-tasks', { recipe: 'Derive tasks', line: 2, total: 2, skill: 'derive-tasks' });
    const ideaStep = open({ idea }, 'review-mission-idea', { recipe: 'Review idea', line: 1, total: 1, skill: 'review-mission-idea' });
    opened.push(task, missionStep, ideaStep);
    assert.deepStrictEqual(tabOf(task), ['eye', 'terminal.ansiBlue'], "a task's session");
    assert.deepStrictEqual(tabOf(missionStep), ['eye', 'terminal.ansiBlue'], "a mission step's");
    assert.deepStrictEqual(tabOf(ideaStep), ['eye', 'terminal.ansiCyan'], "an idea step's");

    workspaceState.set(COLOURS_KEY, { missions: { [mission]: 'terminal.ansiRed' }, ideas: { [idea]: 'terminal.ansiGreen' } });
    thinkingWindow.tintThinkingWindows(context);
    const changed = ['terminal.ansiRed', 'terminal.ansiRed', 'terminal.ansiRed', 'terminal.ansiGreen'].map((colour) => ['eye', colour]);
    assert.deepStrictEqual(opened.map(tabOf), changed, 'each follows the colour kept, the one opened before any was kept included');
    workspaceState.set(COLOURS_KEY, { missions: {}, ideas: {} });
    thinkingWindow.tintThinkingWindows(context);
    assert.deepStrictEqual(opened.map(tabOf), changed, 'and keeps it once its mission or idea is gone');
  } finally {
    workspaceState.clear();
    opened.forEach((panel) => panel.dispose());
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('a Show thinking window redraws by itself whenever its transcript changes, so a running session is followed live, until it closes', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-thinking-'));
  const file = path.join(directory, 'session-live.jsonl');
  const lines = fs.readFileSync(SAMPLE, 'utf8').split('\n').filter((line) => line !== '');
  fs.writeFileSync(file, `${lines.slice(0, 8).join('\n')}\n`);
  thinkingWindow.openThinkingWindow(context, { mission: 'pkg/mission_alpha/', title: 'Live Task', harness: 'claude', sessionId: 'session-live', file });
  const panel = panels[panels.length - 1];
  panel.receive?.({ type: 'ready' });
  const first = panel.posted[0] as { read: { entries: { kind: string }[] } };
  assert.deepStrictEqual(
    first.read.entries.map((entry) => entry.kind),
    ['prompt', 'context', 'thinking'],
    'the session as it stands at the opening',
  );

  // The session goes on: a change to the file posts the whole session afresh, with no ready message.
  await watchStarted();
  fs.appendFileSync(file, `${lines.slice(8, 12).join('\n')}\n`);
  const second = (await postedBeyond(panel, 1)) as { read: { entries: { kind: string }[] } };
  assert.deepStrictEqual(second.read.entries.map((entry) => entry.kind), ['prompt', 'context', 'thinking', 'thinking', 'message', 'toolCall', 'toolResult']);
  fs.appendFileSync(file, `${lines.slice(12).join('\n')}\n`);
  const third = (await postedBeyond(panel, panel.posted.length)) as { read: { entries: unknown[] } };
  assert.deepStrictEqual(third.read.entries, linesEntries(fs.readFileSync(SAMPLE, 'utf8')), 'the whole session once it is all written');

  // A transcript taken away posts its cause; once the window is closed, a change posts nothing.
  fs.rmSync(file);
  const gone = (await postedBeyond(panel, panel.posted.length)) as { read: { state: string } };
  assert.strictEqual(gone.read.state, 'failed');
  panel.dispose();
  const count = panel.posted.length;
  fs.writeFileSync(file, `${lines.join('\n')}\n`);
  await new Promise((resolve) => setTimeout(resolve, thinkingWindow.TRANSCRIPT_WATCH_MS * 4));
  assert.strictEqual(panel.posted.length, count, 'a closed window is watched no longer');
});

test("a Codex session's Show thinking window is answered with the session read from its rollout file in Codex's form, and redraws by itself as the rollout file grows", async () => {
  const thread = '01a21cf5-84a8-7a40-b6fe-c840488f7b36';
  const sample = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'codex', `rollout-2026-11-27T13-23-02-${thread}.jsonl`);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-thinking-codex-'));
  const file = path.join(directory, `rollout-2026-11-27T13-23-02-${thread}.jsonl`);
  const lines = fs.readFileSync(sample, 'utf8').split('\n').filter((line) => line !== '');
  fs.writeFileSync(file, `${lines.slice(0, 20).join('\n')}\n`);
  const source = { mission: 'pkg/mission_alpha/', title: 'Codex Task', harness: 'codex' as const, sessionId: thread, file };
  thinkingWindow.openThinkingWindow(context, source);
  const panel = panels[panels.length - 1];
  assert.strictEqual(panel.title, 'Thinking: Codex Task');
  panel.receive?.({ type: 'ready' });
  const first = panel.posted[0] as { session: unknown; read: { entries: unknown[] } };
  assert.deepStrictEqual(first.session, source);
  assert.deepStrictEqual(first.read.entries, linesEntries(`${lines.slice(0, 20).join('\n')}\n`, codexEntries), "the session as it stands, in Codex's form");
  assert.ok(first.read.entries.length > 0);

  await watchStarted();
  fs.appendFileSync(file, `${lines.slice(20).join('\n')}\n`);
  const whole = (await postedBeyond(panel, 1)) as { read: { entries: { kind: string; text?: string }[] } };
  assert.deepStrictEqual(whole.read.entries, linesEntries(fs.readFileSync(sample, 'utf8'), codexEntries), 'the whole session once it is all written');
  assert.deepStrictEqual(whole.read.entries[whole.read.entries.length - 1], { kind: 'message', text: 'Task completed.' });
  panel.dispose();
  assert.deepStrictEqual(thinkingWindow.openThinkingWindows(), []);
});

test("an Antigravity session's Show thinking window is answered with the session read from the print the task run kept in Antigravity's form, and redraws by itself as the print grows, its deltas joined", async () => {
  const conversation = '59ffce63-7bf6-4432-8e83-d7c9797d1430';
  const sample = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'antigravity', `${conversation}.jsonl`);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-thinking-agy-'));
  const file = path.join(directory, `${conversation}.jsonl`);
  const lines = fs.readFileSync(sample, 'utf8').split('\n').filter((line) => line !== '');
  const firstPrint = lines.findIndex((line, index) => index > 0 && line.startsWith('{"event":"init"'));
  fs.writeFileSync(file, `${lines.slice(0, firstPrint).join('\n')}\n`);
  const source = { mission: 'pkg/mission_alpha/', title: 'Antigravity Task', harness: 'antigravity' as const, sessionId: conversation, file };
  thinkingWindow.openThinkingWindow(context, source);
  const panel = panels[panels.length - 1];
  assert.strictEqual(panel.title, 'Thinking: Antigravity Task');
  panel.receive?.({ type: 'ready' });
  const first = panel.posted[0] as { session: unknown; read: { entries: { kind: string }[] } };
  assert.deepStrictEqual(first.session, source);
  const firstEntries = linesEntries(`${lines.slice(0, firstPrint).join('\n')}\n`, antigravityEntries, antigravityJoin);
  assert.deepStrictEqual(first.read.entries, firstEntries, "the first session's print, in Antigravity's form");
  assert.strictEqual(first.read.entries.filter((entry) => entry.kind === 'message').length, 1, "its answer's deltas joined into one message");

  await watchStarted();
  fs.appendFileSync(file, `${lines.slice(firstPrint).join('\n')}\n`);
  const whole = (await postedBeyond(panel, 1)) as { read: { entries: { kind: string; text?: string }[] } };
  assert.deepStrictEqual(whole.read.entries, linesEntries(fs.readFileSync(sample, 'utf8'), antigravityEntries, antigravityJoin), "the retry's print appended beneath it");
  assert.deepStrictEqual(whole.read.entries[whole.read.entries.length - 1], { kind: 'message', text: 'Task completed.\n' });
  panel.dispose();
  assert.deepStrictEqual(thinkingWindow.openThinkingWindows(), []);
});

/** Writes the session file the run of `terminal` was handed as the runner does as its line `line` starts. */
function writeStep(terminal: StubTerminal, line: number, ...sessions: Record<string, unknown>[]): void {
  const file = terminal.shellArgs[terminal.shellArgs.indexOf('--session-file') + 1];
  fs.writeFileSync(`${file}.writing`, JSON.stringify({ line, sessions }));
  fs.renameSync(`${file}.writing`, file);
}

/** Waits until `holds` gives true; fails after five seconds. */
async function until(holds: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 5000;
  while (!holds()) {
    assert.ok(Date.now() < deadline, what);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test("a Show thinking window opens on the session of a chain's running step, an Auto-assign run, and a run on an idea, titled by the step's skill or the run's name, one per transcript, each staying on its session beside a task's", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-thinking-steps-'));
  const projects = path.join(home, '.claude', 'projects', '-project');
  fs.mkdirSync(projects, { recursive: true });
  const transcript = (id: string): string => path.join(projects, `${id}.jsonl`);
  const entry = (line: number, total: number, skill: string | null, id: string, harness = 'claude'): Record<string, unknown> => ({ line, total, skill, harness, session_id: id, started: 1795791005 });
  const before = process.env.HOME;
  process.env.HOME = home;
  const openedHere: StubPanel[] = [];
  const open = (source: import('../thinkingWindow').ThinkingSource): StubPanel => {
    thinkingWindow.openThinkingWindow(context, source);
    const panel = panels[panels.length - 1];
    openedHere.push(panel);
    return panel;
  };
  const close = (terminal: StubTerminal): void => terminalClosed?.(terminal);
  const last = (): StubTerminal => terminals[terminals.length - 1];
  const mission = 'pkg/mission_alpha/';
  const source = (): import('../thinkingWindow').ThinkingSource | undefined => thinkingWindow.runningStepSource('/project', mission);
  /** Waits until the source of the running step is the session `id`. */
  const reported = (id: string): Promise<void> => until(() => source()?.sessionId === id, `the session ${id} is the running step's`);
  try {
    runs.registerRuns(context, { started: () => undefined, ended: () => undefined });
    fs.copyFileSync(SAMPLE, transcript('task-1'));
    const task = open({ mission, title: 'Parse The Input', harness: 'claude', sessionId: 'task-1', file: transcript('task-1') });

    // A chain's step: no source before its session is reported, nor before its transcript stands.
    assert.strictEqual(source(), undefined);
    let assign: StubTerminal | undefined;
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo one', 'echo two'], {}, (chain) => {
      assign = runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined, chain) as unknown as StubTerminal;
    });
    const chain = last();
    const first = entry(1, 2, 'derive-tasks', 'step-1');
    writeStep(chain, 1, first);
    await until(() => runs.runningStepSession(mission) !== undefined, 'the first step is reported');
    assert.strictEqual(source(), undefined, 'none while its transcript does not stand');
    fs.copyFileSync(SAMPLE, transcript('step-1'));
    const step = source();
    assert.deepStrictEqual(step, {
      mission,
      title: 'derive-tasks',
      step: { recipe: 'Derive and complete tasks', line: 1, total: 2, skill: 'derive-tasks' },
      harness: 'claude',
      sessionId: 'step-1',
      file: transcript('step-1'),
    });
    const opened = open(step as import('../thinkingWindow').ThinkingSource);
    assert.notStrictEqual(opened, task, "a window of its own beside the task's");
    assert.deepStrictEqual([task.title, opened.title], ['Thinking: Parse The Input', 'Thinking: derive-tasks']);
    opened.receive?.({ type: 'ready' });
    assert.deepStrictEqual(opened.posted, [{ type: 'thinking', session: step, read: { state: 'read', entries: linesEntries(fs.readFileSync(SAMPLE, 'utf8')) } }]);
    assert.strictEqual(open(step as import('../thinkingWindow').ThinkingSource), opened, 'a second open opens no second window');
    assert.strictEqual(opened.reveals, 1);

    // A retry's session opens in a window of its own; the window opened before stays on its session.
    fs.copyFileSync(SAMPLE, transcript('step-1-retry'));
    writeStep(chain, 1, entry(1, 2, 'derive-tasks', 'step-1-retry'));
    await reported('step-1-retry');
    const retry = open(source() as import('../thinkingWindow').ThinkingSource);
    assert.notStrictEqual(retry, opened);
    opened.receive?.({ type: 'ready' });
    assert.strictEqual((opened.posted[opened.posted.length - 1].session as { sessionId: string }).sessionId, 'step-1');

    // A step on another harness has none, even once a transcript of its id stands.
    fs.copyFileSync(SAMPLE, transcript('step-2'));
    writeStep(chain, 2, first, entry(2, 2, 'complete-task', 'step-2', 'codex'));
    await until(() => runs.runningStepSession(mission)?.sessionId === 'step-2', 'the Codex step is reported');
    assert.strictEqual(source(), undefined);

    // The Auto-assign run following the chain goes by its own name, its line invoking no skill.
    fs.writeFileSync(chain.shellArgs[chain.shellArgs.indexOf('--finished-file') + 1], '');
    await until(() => assign !== undefined, 'the Auto-assign run starts');
    fs.copyFileSync(SAMPLE, transcript('assign-1'));
    writeStep(assign as StubTerminal, 1, entry(1, 1, null, 'assign-1'));
    await reported('assign-1');
    const assigning = source();
    assert.deepStrictEqual([assigning?.title, assigning?.step], ['Auto-assign', { recipe: 'Auto-assign', line: 1, total: 1 }]);
    assert.strictEqual(open(assigning as import('../thinkingWindow').ThinkingSource).title, 'Thinking: Auto-assign');
    close(chain);
    close(assign as StubTerminal);
    assert.strictEqual(source(), undefined, 'none once the run ended');

    // A run on an idea, under the idea.
    const idea = { idea: 'ideas/alpha/' };
    runs.startChain(context, '/project', idea, 'review-mission-idea', ['echo review'], {});
    assert.deepStrictEqual(thinkingWindow.runningStepThinking('/project', idea), { state: 'none', cause: thinkingWindow.SHELL_STEP_CAUSE }, "a one-line run's line is known from its start");
    fs.copyFileSync(SAMPLE, transcript('idea-1'));
    writeStep(last(), 1, entry(1, 1, 'review-mission-idea', 'idea-1'));
    await until(() => thinkingWindow.runningStepSource('/project', idea) !== undefined, "the idea's step is reported");
    const review = thinkingWindow.runningStepSource('/project', idea);
    assert.deepStrictEqual(review, {
      idea: idea.idea,
      title: 'review-mission-idea',
      step: { recipe: 'review-mission-idea', line: 1, total: 1, skill: 'review-mission-idea' },
      harness: 'claude',
      sessionId: 'idea-1',
      file: transcript('idea-1'),
    });
    assert.strictEqual(thinkingWindow.runningStepSource('/project', idea.idea), undefined, 'and no mission');
    assert.strictEqual(open(review as import('../thinkingWindow').ThinkingSource).title, 'Thinking: review-mission-idea');
    assert.deepStrictEqual(thinkingWindow.runningStepThinking('/project', idea), { state: 'ready', source: review });
    close(last());
    for (const [line, cause] of [
      ['claude -p "Assign the tasks" --model "opus"', thinkingWindow.sessionNotReported('step')],
      ['codex exec "Assign the tasks"', thinkingWindow.otherHarnessCause('Codex')],
      ['agy -p "Assign the tasks"', thinkingWindow.otherHarnessCause('Antigravity')],
    ]) {
      runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', line], () => false, () => undefined);
      assert.deepStrictEqual(thinkingWindow.runningStepThinking('/project', mission), { state: 'none', cause }, line);
      close(last());
    }
    assert.deepStrictEqual(
      thinkingWindow.openThinkingWindows().map((file) => path.basename(file, '.jsonl')),
      ['task-1', 'step-1', 'step-1-retry', 'assign-1', 'idea-1'],
      'every window stays open past its step and its run',
    );
  } finally {
    process.env.HOME = before;
    openedHere.forEach((panel) => panel.dispose());
    fs.rmSync(home, { recursive: true, force: true });
  }
});
