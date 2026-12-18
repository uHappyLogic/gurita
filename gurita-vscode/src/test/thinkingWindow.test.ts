import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { antigravityEntries, antigravityJoin, codexEntries, linesEntries } from '../sessionTranscript';
// A Show thinking window, against a stub of the `vscode` module standing in for the editor: the
// webview panel it opens for a task's session, the session its page's ready message is answered
// with, read from a sample transcript in Claude Code's real form, from a sample rollout file in
// Codex's real form, and from a sample kept print in Antigravity's real `stream-json` form, its redraw by itself whenever the transcript changes, its reveal, and the end of
// its watch once it closes.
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
  posted: Record<string, unknown>[];
  receive?: (message: unknown) => void;
  dispose(): void;
}
const panels: StubPanel[] = [];

const stub = {
  Uri: {
    joinPath: (base: { path: string }, ...segments: string[]) => ({ path: [base.path, ...segments].join('/') }),
  },
  ViewColumn: { Active: -1 },
  ThemeIcon: class {
    constructor(readonly id: string) {}
  },
  workspace: {
    getConfiguration: () => ({ get: (_key: string, fallback?: unknown) => fallback }),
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
      return {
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
Module._load = load;

const context = {
  subscriptions: [] as unknown[],
  extensionUri: { path: '/extension' },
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
