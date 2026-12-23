import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
// Adding rows and actions in the queue's window, against a stub of the `vscode` module standing in
// for the editor and a git fixture holding missions and ideas: the lists the user picks from, what
// is asked for, and what then stands in the stored queue.
const Module = require('node:module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-queue-adding-home-'));
process.env.HOME = home;
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-queue-adding-')));
process.on('exit', () => [home, root].forEach((each) => fs.rmSync(each, { recursive: true, force: true })));

const disposable = { dispose(): void {} };

interface Item {
  label: string;
  description?: string;
  detail?: string;
}
/** The QuickPicks shown, and what the next ones are answered with, a label, a place, or undefined for one dismissed. */
const shown: { title: string; items: Item[] }[] = [];
let picks: (string | number | undefined)[] = [];
/** The input panels opened, by title, and what the next ones are answered with, none left closing the tab. */
const inputs: string[] = [];
let typed: string[] = [];
/** What happens while an input panel is open, before it is answered. */
let meanwhile: (() => void) | undefined;
const errors: string[] = [];
const notices: string[] = [];
let receiveQueue: ((message: unknown) => void) | undefined;
let posted: import('../queueBoxes').PostedQueue | undefined;

const stub = {
  env: { remoteName: undefined },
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
  ThemeColor: class {},
  EventEmitter: class {
    readonly event = () => disposable;
    fire(): void {}
    dispose(): void {}
  },
  RelativePattern: class {},
  commands: { registerCommand: () => disposable },
  workspace: {
    workspaceFolders: [{ uri: { fsPath: root } }],
    getConfiguration: () => ({ get: () => undefined }),
    createFileSystemWatcher: () => ({ onDidCreate: () => disposable, onDidChange: () => disposable, onDidDelete: () => disposable, dispose(): void {} }),
  },
  window: {
    createWebviewPanel(viewType: string, title: string): unknown {
      let receive: ((message: unknown) => void) | undefined;
      let closed: (() => void) | undefined;
      if (viewType === 'gurita.input') {
        inputs.push(title);
        setTimeout(() => {
          meanwhile?.();
          const value = typed.shift();
          if (value === undefined) {
            closed?.();
          } else {
            receive?.({ type: 'run', value });
          }
        }, 0);
      }
      return {
        visible: true,
        reveal(): void {},
        webview: {
          html: '',
          cspSource: 'stub-csp',
          asWebviewUri: (uri: { fsPath: string }) => ({ toString: () => uri.fsPath }),
          onDidReceiveMessage: (listener: (message: unknown) => void) => {
            receive = listener;
            if (viewType === 'gurita.queue') {
              receiveQueue = listener;
            }
            return disposable;
          },
          postMessage: (message: { queue?: import('../queueBoxes').PostedQueue }) => {
            posted = message.queue ?? posted;
            return Promise.resolve(true);
          },
        },
        onDidChangeViewState: () => disposable,
        onDidDispose: (listener: () => void) => {
          closed = listener;
          return disposable;
        },
        dispose(): void {},
      };
    },
    showQuickPick: (items: Item[], { title }: { title: string }) => {
      shown.push({ title, items });
      const next = picks.shift();
      const found = typeof next === 'number' ? items[next] : items.find((each) => each.label === next);
      assert.ok(next === undefined || found !== undefined, `${title} offers ${next}`);
      return Promise.resolve(found);
    },
    showErrorMessage: (message: string) => {
      errors.push(message);
      return Promise.resolve(undefined);
    },
    showInformationMessage: (message: string) => {
      notices.push(message);
      return Promise.resolve(undefined);
    },
  },
};

const load = Module._load;
Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
const { openQueue } = require('../queueWindow') as typeof import('../queueWindow');
const { NO_ROW_MESSAGE } = require('../queueAdding') as typeof import('../queueAdding');
const model = require('../queue') as typeof import('../queue');
const { SELECTIONS_KEY } = require('../selections') as typeof import('../selections');
Module._load = load;

const PACKAGE = path.join(__dirname, '..', '..');
const PACKAGED: Record<string, string> = {
  'bundled/missions.py': path.join(PACKAGE, '..', 'core', 'tools', 'missions.py'),
  'bundled/shipped_recipes.md': path.join(PACKAGE, 'shipped_recipes.md'),
};
const stored = new Map<string, unknown>();
let failing = false;
const context = {
  subscriptions: [],
  extensionUri: { fsPath: '/extension' },
  asAbsolutePath: (file: string) => PACKAGED[file] ?? `/extension/${file}`,
  workspaceState: {
    keys: () => [...stored.keys()],
    get: (key: string) => stored.get(key),
    update: (key: string, value: unknown) => {
      if (failing) {
        return Promise.reject(new Error('the disk is full'));
      }
      stored.set(key, value);
      return Promise.resolve();
    },
  },
} as unknown as import('vscode').ExtensionContext;

const ALPHA = 'mission_alpha/';
const BETA = 'ideas/beta/';
const HANDED = 'ideas/handed/';

const QUESTIONS = `<open-questions>
  <open-question id="Which cache">
    <question>Where is it kept?</question>
    <recommendation option="A2">It lasts.</recommendation>
    <alternative id="A1">In memory.<advantage>Fast.</advantage><drawback>Lost.</drawback></alternative>
    <alternative id="A2">On disk.<advantage>Lasts.</advantage><drawback>Slow.</drawback></alternative>
  </open-question>
  <open-question id="Which name">
    <question>What is it called?</question>
  </open-question>
</open-questions>
`;

const RECIPES = `### Finish mission

#### on codex
\`\`\`
codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high;
\`\`\`

#### by hand
\`\`\`
claude "/gurita:finish-mission --mission <path>" --model "opus" --effort high; # interactive
\`\`\`

#### on desktop
\`\`\`
claude-desktop "/gurita:finish-mission --mission <path>"; # interactive
\`\`\`

### Sent away
\`\`\`
claude-desktop "/gurita:finish-mission --mission <path>"; # interactive
\`\`\`
`;

const FILES: Record<string, string> = {
  'gurita_recipes.md': RECIPES,
  [`${ALPHA}requirements.md`]: '# Alpha\n\n## Goal\n\nA goal.\n',
  [`${ALPHA}open_questions.xml`]: QUESTIONS,
  [`${ALPHA}TASKS_TODO.md`]: '# TASKS TODO\n',
  [`${BETA}idea.md`]:
    '# Beta\n\n## Goal\n\nA goal.\n\n## Open questions\n\n### Who reads it\n\nWho?\n\n## Decisions to be made during delivery\n\nOnly these are left.\n\n- **Page order** Which comes first.\n',
  [`${HANDED}idea.md`]: `# Handed\n\n## Goal\n\nA goal.\n\n## Open questions\n\nHanded over as \`${ALPHA}\`. Every further decision is made there.\n`,
};
for (const [file, text] of Object.entries(FILES)) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}
const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, stdio: 'ignore' });
git('init', '-q');
git('add', '-A');
git('commit', '-q', '-m', `Mission-definition: ${ALPHA}`);

openQueue(context);

/** Posts `message` from the window's page, the picks and the texts answered as given, and waits until it has settled. */
async function send(message: unknown, answers: (string | number | undefined)[], texts: string[] = []): Promise<void> {
  shown.length = inputs.length = errors.length = notices.length = 0;
  picks = answers;
  typed = texts;
  receiveQueue?.(message);
  let calm = 0;
  for (let attempt = 0; attempt < 400 && calm < 3; attempt++) {
    const before = [shown.length, inputs.length, errors.length, notices.length];
    await new Promise((resolve) => setTimeout(resolve, 15));
    const after = [shown.length, inputs.length, errors.length, notices.length];
    calm = after.some((count) => count > 0) && after.every((count, at) => count === before[at]) ? calm + 1 : 0;
  }
  assert.deepStrictEqual([picks, typed], [[], []], 'every answer was asked for');
}

const queue = () => model.storedQueue(context.workspaceState);
const rowOf = (at: string) => {
  const row = queue().rows.find((each) => each.path === at);
  assert.ok(row !== undefined, `${at} has a row`);
  return row;
};
/** What each action of the row at `at` runs, in its order. */
const recipesOf = (at: string) => rowOf(at).actions.map(({ run }) => (run.kind === 'recipe' ? run.recipe : run.kind));

test('a row is added for a mission or an idea picked from those with none, with its first action', async () => {
  await send({ type: 'addRow' }, ['Alpha', 'Review requirements']);
  assert.deepStrictEqual(shown[0].items.map((each) => [each.label, each.description]), [['Alpha', `Mission · ${ALPHA}`], ['Beta', `Idea · ${BETA}`]], 'an idea handed over is not offered');
  const row = rowOf(ALPHA);
  assert.deepStrictEqual([row.kind, row.title, row.actions.length], ['mission', 'Alpha', 1]);
  const [{ id, ...action }] = row.actions;
  assert.ok(id !== '');
  assert.deepStrictEqual(action, { state: 'waiting', run: { kind: 'recipe', recipe: 'Review requirements', variant: 'starting state, review, alternatives, picks' }, values: {} });
  assert.deepStrictEqual(posted?.lanes.map((lane) => [lane.title, lane.boxes.map((box) => box.name)]), [['Alpha', ['Review requirements']]], 'the window is drawn afresh');
  await send({ type: 'addRow' }, ['Beta', undefined]);
  assert.deepStrictEqual(shown[0].items.map((each) => each.label), ['Beta']);
  assert.deepStrictEqual(queue().rows.map((each) => each.path), [ALPHA], 'a pick dismissed adds no row');
  await send({ type: 'addRow' }, ['Beta', 'Promote to mission']);
  await send({ type: 'addRow' }, []);
  assert.deepStrictEqual([shown, notices], [[], [NO_ROW_MESSAGE]]);
});

test('an action is added at the place clicked, from one plain list that stays the same whatever the row holds', async () => {
  const id = rowOf(ALPHA).id;
  await send({ type: 'addAction', row: id }, ['Approve picks and review again']);
  const list = shown[0].items;
  assert.deepStrictEqual(list.map((each) => each.label), [
    'Review requirements', 'Approve picks and review again', 'Derive tasks', 'Derive and complete tasks', 'Complete tasks', 'Finish mission',
    'Discuss', 'New task', 'Ask in mission context', 'Answer', 'Answer with this alternative', 'Sent away', 'Auto-assign',
  ]);
  await send({ type: 'addAction', row: id, before: rowOf(ALPHA).actions[1].id }, ['Auto-assign']);
  await send({ type: 'addAction', row: id, before: rowOf(ALPHA).actions[0].id }, ['Complete tasks']);
  assert.deepStrictEqual(shown[0].items.map(({ label, description, detail }) => ({ label, description, detail })), list.map(({ label, description, detail }) => ({ label, description, detail })));
  assert.deepStrictEqual(recipesOf(ALPHA), ['Complete tasks', 'Review requirements', 'autoAssign', 'Approve picks and review again']);
  assert.ok(rowOf(ALPHA).actions.every((each) => each.waitsFor === undefined));
  await send({ type: 'addAction', row: id }, [undefined]);
  assert.strictEqual(rowOf(ALPHA).actions.length, 4);
});

test('the action keeps the variant chosen, whatever is selected elsewhere, and one that cannot be queued is refused with the reason', async () => {
  const id = rowOf(ALPHA).id;
  stored.set(SELECTIONS_KEY, { [ALPHA]: { 'Finish mission': 'on codex' } });
  await send({ type: 'addAction', row: id }, ['Finish mission', 'opus high']);
  assert.deepStrictEqual(shown[1].items.map((each) => [each.label, each.detail]), [['opus high', undefined], ['on codex', 'Selected'], ['by hand', undefined]], 'none for Claude Desktop');
  const last = () => rowOf(ALPHA).actions.at(-1)?.run;
  assert.deepStrictEqual(last(), { kind: 'recipe', recipe: 'Finish mission', variant: 'opus high' });
  stored.set(SELECTIONS_KEY, { [ALPHA]: { 'Finish mission': 'by hand' } });
  assert.deepStrictEqual(last(), { kind: 'recipe', recipe: 'Finish mission', variant: 'opus high' });
  const before = queue();
  await send({ type: 'addAction', row: id }, ['Finish mission', 'by hand']);
  assert.match(errors.join(), /^Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  await send({ type: 'addAction', row: id }, ['New task']);
  assert.match(errors.join(), /^New task cannot be queued in its variant fable high: it holds an interactive line/);
  await send({ type: 'addAction', row: id }, ['Sent away']);
  // Off macOS Claude Desktop is a disabled harness too, and its reason stays the first told.
  assert.match(errors.join(), /^Sent away cannot be queued in its variant default: its last line goes to Claude Desktop/);
  assert.deepStrictEqual([inputs, queue()], [[], before], 'nothing was typed or added');
});

test('an answer, a chosen alternative, and an input take their question and their text as they are added', async () => {
  const alpha = rowOf(ALPHA).id;
  const text = ' On disk,\n\n  "always" $HOME\n';
  await send({ type: 'addAction', row: alpha }, ['Answer', 'Which name'], [text]);
  assert.deepStrictEqual(shown[1].items.map((each) => [each.label, each.detail]), [['Which cache', 'Where is it kept?'], ['Which name', 'What is it called?']]);
  assert.deepStrictEqual(rowOf(ALPHA).actions.at(-1)?.values, { 'Short Title': 'Which name', 'answer text': text });
  await send({ type: 'addAction', row: alpha }, ['Answer with this alternative', 'Which cache', 'A1']);
  assert.deepStrictEqual(shown[2].items.map((each) => [each.label, each.description]), [['A1', undefined], ['A2', 'Recommended']]);
  assert.deepStrictEqual(rowOf(ALPHA).actions.at(-1)?.values, { 'Short Title': 'Which cache', 'Alternative Id': 'A1' });
  const beta = rowOf(BETA).id;
  await send({ type: 'addAction', row: beta }, [1, 'Who reads it'], ['Newcomers']);
  assert.deepStrictEqual(shown[0].items.map((each) => each.label), ['Review idea', 'Give input', 'Ask in idea context', 'Give input', 'Promote to mission']);
  assert.notStrictEqual(shown[0].items[1].description, shown[0].items[3].description, 'the two inputs are told apart');
  assert.deepStrictEqual(rowOf(BETA).actions.at(-1)?.values, { 'Short Title': 'Who reads it', 'idea input': 'Newcomers' });
  const before = queue();
  await send({ type: 'addAction', row: alpha }, ['Answer', 'Which name']);
  assert.deepStrictEqual([inputs.length, queue()], [1, before], 'a panel closed adds nothing');
  await send({ type: 'addAction', row: alpha }, ['Answer with this alternative', 'Which name']);
  assert.deepStrictEqual([errors, queue()], [['Which name has no alternative to pick.'], before]);
});

test('what was typed is added to the queue as it stands by then, and a row gone or a write that fails is told', async () => {
  const { id, actions } = rowOf(ALPHA);
  meanwhile = () => {
    const now = queue();
    const start = (row: import('../queue').QueueRow) => ({ ...row, actions: row.actions.map((each, at) => (at === 0 ? { ...each, state: 'running' as const } : each)) });
    stored.set(model.QUEUE_KEY, { ...now, rows: now.rows.map((row) => (row.id === id ? start(row) : row)) });
  };
  await send({ type: 'addAction', row: id, before: actions[0].id }, ['Answer', 'Which name'], ['Cache']);
  assert.deepStrictEqual(recipesOf(ALPHA).slice(0, 3), ['Complete tasks', 'answer-open-question', 'Review requirements'], 'behind the action that has started');
  assert.strictEqual(rowOf(ALPHA).actions[0].state, 'running');
  meanwhile = () => stored.set(model.QUEUE_KEY, { ...queue(), rows: queue().rows.filter((row) => row.id !== id) });
  await send({ type: 'addAction', row: id }, ['Answer', 'Which name'], ['Cache']);
  assert.deepStrictEqual(errors, ['The action was not added: its row is no longer in the queue.']);
  meanwhile = undefined;
  const before = queue();
  failing = true;
  await send({ type: 'addAction', row: rowOf(BETA).id }, ['Promote to mission']);
  failing = false;
  assert.deepStrictEqual([errors, queue()], [['The action was not added: the disk is full'], before]);
});
