import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { queueOf } from './shortQueue';
// Adding rows and actions in the queue's window and changing its waiting actions there, against a stub of the `vscode` module standing in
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
/** What each input panel opened on, as its page is answered. */
const opened: { start?: string; optional?: boolean }[] = [];
let typed: string[] = [];
/** What happens while an input panel is open, before it is answered. */
let meanwhile: (() => void) | undefined;
const errors: string[] = [];
/** The texts put on the clipboard, in order. */
const copied: string[] = [];
const notices: string[] = [];
let receiveQueue: ((message: unknown) => void) | undefined;
let posted: import('../queueBoxes').PostedQueue | undefined;

const stub = {
  env: { remoteName: undefined, clipboard: { writeText: (text: string) => Promise.resolve(void copied.push(text)) } },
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
          receive?.({ type: 'ready' });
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
          postMessage: (message: { type: string; start?: string; optional?: boolean; queue?: import('../queueBoxes').PostedQueue }) => {
            if (message.type === 'input') {
              opened.push(message);
            }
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
const { NO_ROW_MESSAGE, ON_MADE_MISSION, SERIES_DONE, SERIES_TITLE } = require('../queueAdding') as typeof import('../queueAdding');
const { NOTHING_TO_WAIT_FOR, NO_WAIT } = require('../queueArranging') as typeof import('../queueArranging');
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
  assert.strictEqual(rowOf(ALPHA).actions.at(-1)?.alternative, 'In memory.', 'what it says is kept with it');
  const beta = rowOf(BETA).id;
  await send({ type: 'addAction', row: beta }, ['Give input', 'Who reads it'], ['Newcomers']);
  const own = shown[0].items.filter((each) => !each.description?.startsWith(ON_MADE_MISSION));
  assert.deepStrictEqual(own.map((each) => each.label), ['Review idea', 'Give input', 'Ask in idea context', 'Give input', 'Promote to mission']);
  assert.notStrictEqual(own[1].description, own[3].description, 'the two inputs are told apart');
  assert.deepStrictEqual(rowOf(BETA).actions.at(-1)?.values, { 'Short Title': 'Who reads it', 'idea input': 'Newcomers' });
  const before = queue();
  await send({ type: 'addAction', row: alpha }, ['Answer', 'Which name']);
  assert.deepStrictEqual([inputs.length, queue()], [1, before], 'a panel closed adds nothing');
  await send({ type: 'addAction', row: alpha }, ['Answer with this alternative', 'Which name']);
  assert.deepStrictEqual([errors, queue()], [['Which name has no alternative to pick.'], before]);
});

test("the actions on the mission an idea's promotion is still to make are added behind it in the idea's row, those on a question of it refused", async () => {
  const beta = rowOf(BETA);
  const count = beta.actions.length;
  await send({ type: 'addAction', row: beta.id }, ['Finish mission', 'opus high']);
  assert.strictEqual(shown[0].items.find((each) => each.label === 'Finish mission')?.description, ON_MADE_MISSION);
  assert.deepStrictEqual(shown[1].items.map((each) => each.detail), ['Selected', undefined, undefined], "the recipe's default, none being remembered for a mission not made");
  await send({ type: 'addAction', row: beta.id }, ['Auto-assign']);
  assert.deepStrictEqual(recipesOf(BETA).slice(count), ['Finish mission', 'autoAssign']);
  assert.deepStrictEqual([rowOf(BETA).kind, rowOf(BETA).title], ['idea', 'Beta']);
  const before = queue();
  await send({ type: 'addAction', row: beta.id }, ['Answer']);
  assert.deepStrictEqual([errors, queue()], [['Answer cannot be queued on Beta yet: its mission is not made, so it has no open question to pick.'], before]);
  stored.set(model.QUEUE_KEY, { ...before, rows: before.rows.map((row) => (row.id === beta.id ? beta : row)) });
});

test('a mission whose idea still has its row is not offered a second one', async () => {
  const before = queue();
  const handed = { id: 'handed', kind: 'idea' as const, path: HANDED, title: 'Handed', actions: [] };
  stored.set(model.QUEUE_KEY, { ...before, rows: [handed] });
  await send({ type: 'addRow' }, [undefined]);
  assert.deepStrictEqual(shown[0].items.map((each) => each.label), ['Beta']);
  stored.set(model.QUEUE_KEY, before);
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

/** Stores a queue of a mission's and an idea's row, in the short form of `shortQueue.ts`, every action in the runs and values `changes` gives by its id. */
function store(alpha: string, beta: string, changes: Record<string, Partial<import('../queue').QueuedAction>> = {}): import('../queue').Queue {
  const short = queueOf(alpha, beta);
  const subjects = [
    { kind: 'mission' as const, path: ALPHA, title: 'Alpha' },
    { kind: 'idea' as const, path: BETA, title: 'Beta' },
  ];
  const rows = short.rows.map((row, at) => ({ ...row, ...subjects[at], actions: row.actions.map((each) => ({ ...each, ...changes[each.id] })) }));
  stored.set(model.QUEUE_KEY, { ...short, rows });
  return queue();
}

/** The stored actions of both rows, in the short form. */
const kept = () => queue().rows.map((row) => row.actions.map(({ id, waitsFor }) => (waitsFor === undefined ? id : `${id}>${waitsFor}`)).join(' '));

/** Clicks the button of the action `action`'s box for `change`, and waits until every answer was given and the queue drawn anew or, where nothing is to change, left. */
async function change(action: string, name: string, answers: (string | number | undefined)[] = [], texts: string[] = []): Promise<void> {
  shown.length = inputs.length = errors.length = notices.length = opened.length = 0;
  picks = answers;
  typed = texts;
  receiveQueue?.({ type: 'changeAction', action, change: name });
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.deepStrictEqual([picks, typed], [[], []], 'every answer was asked for');
}

test('a waiting action is moved earlier and later in its row and removed, asking for nothing', async () => {
  store('a1:done a2 a3 a4>b1', 'b1');
  await change('a4', 'earlier');
  assert.deepStrictEqual(kept(), ['a1 a2 a4>b1 a3', 'b1']);
  assert.deepStrictEqual(posted?.lanes[0].boxes.map((box) => box.id), ['a1', 'a2', 'a4', 'a3'], 'the window is drawn afresh');
  await change('a2', 'later');
  assert.deepStrictEqual(kept(), ['a1 a4>b1 a2 a3', 'b1']);
  await change('b1', 'remove');
  assert.deepStrictEqual([kept(), shown, inputs, errors], [['a1 a4>b1 a2 a3', ''], [], [], []], 'the wait on the removed action stays');
  await change('a4', 'earlier');
  assert.deepStrictEqual([kept()[0], errors], ['a1 a4>b1 a2 a3', ['The action was not moved: its row has no such place for it.']]);
});

test("a waiting action's variant is picked from those the queue offers and changed in place, one it cannot take refused", async () => {
  const run = (recipe: string, variant: string) => ({ run: { kind: 'recipe' as const, recipe, variant } });
  store('a1 a2', 'b1', { a1: run('Finish mission', 'on codex'), a2: run('No such recipe', 'gone') });
  await change('a1', 'variant', ['opus high']);
  assert.deepStrictEqual(shown[0].items.map((each) => [each.label, each.detail]), [['opus high', undefined], ['on codex', 'Kept now'], ['by hand', undefined]]);
  assert.deepStrictEqual(rowOf(ALPHA).actions.map((each) => each.id), ['a1', 'a2'], 'it keeps its place');
  assert.deepStrictEqual(rowOf(ALPHA).actions[0].run, run('Finish mission', 'opus high').run);
  const before = queue();
  await change('a1', 'variant', ['by hand']);
  assert.match(errors.join(), /^Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  await change('a1', 'variant', [undefined]);
  await change('a2', 'variant');
  assert.deepStrictEqual([notices, queue()], [['No such recipe has no other variant to be queued in.'], before]);
});

test('a typed text is changed in the input panel, opened on the text the action holds, and kept exactly as typed', async () => {
  const text = ' On disk,\n\n  "always"\n';
  store('a1 a2', 'b1', { a1: { values: { 'Short Title': 'Which name', 'answer text': text } }, a2: { values: { 'Short Title': 'Which name', note: 'why' } } });
  await change('a1', 'text', [], [`${text}twice `]);
  assert.deepStrictEqual([inputs, opened.map((each) => [each.start, each.optional])], [['Gurita: Answer'], [[text, undefined]]]);
  assert.deepStrictEqual(rowOf(ALPHA).actions[0].values, { 'Short Title': 'Which name', 'answer text': `${text}twice ` });
  const before = queue();
  await change('a1', 'text');
  assert.deepStrictEqual([inputs.length, queue()], [1, before], 'a panel closed changes nothing');
  await change('a2', 'text', [], ['']);
  assert.deepStrictEqual(opened.map((each) => [each.start, each.optional]), [['why', true]]);
  assert.strictEqual(rowOf(ALPHA).actions[1].values.note, '', 'a note can be emptied, as it can be left empty');
});

test('a wait is set, changed, and removed from a list naming the mission or the idea beside each action not done yet', async () => {
  store('a1:done a2:running a3', 'b1 b2', { a3: { values: { 'Short Title': 'Which cache' } } });
  await change('b2', 'wait', ['Recipe a3']);
  assert.deepStrictEqual(shown[0].items, [
    { label: 'Recipe a2', description: 'Mission · Alpha', detail: 'Action 2 of 3 · Running', value: { waitsFor: 'a2' } },
    { label: 'Recipe a3', description: 'Mission · Alpha', detail: 'Action 3 of 3 · Waiting · Which cache', value: { waitsFor: 'a3' } },
  ]);
  assert.deepStrictEqual(kept(), ['a1 a2 a3', 'b1 b2>a3']);
  assert.strictEqual(posted?.lanes[1].boxes[1].wait?.text, 'Waits for Recipe a3 of Alpha');
  await change('b2', 'wait', ['Recipe a2']);
  assert.deepStrictEqual([shown[0].items.map((each) => each.label), shown[0].items[2].detail], [[NO_WAIT, 'Recipe a2', 'Recipe a3'], 'Action 3 of 3 · Waiting · Which cache · Waited for now']);
  assert.deepStrictEqual(kept(), ['a1 a2 a3', 'b1 b2>a2']);
  await change('b2', 'wait', [undefined]);
  assert.deepStrictEqual(kept(), ['a1 a2 a3', 'b1 b2>a2'], 'a pick dismissed changes nothing');
  await change('b2', 'wait', [NO_WAIT]);
  assert.deepStrictEqual(kept(), ['a1 a2 a3', 'b1 b2']);
  store('a1:done', 'b1');
  await change('b1', 'wait');
  assert.deepStrictEqual([shown, notices], [[], [NOTHING_TO_WAIT_FOR]]);
});

test('a wait and a move that would make rows wait for each other are refused, telling which rows and actions would', async () => {
  const before = store('a1>b1 a2', 'b1 b2>a2');
  await change('b1', 'wait', ['Recipe a2']);
  const circle = 'rows would wait for each other. Recipe b1 of Beta would wait for Recipe a2 of Alpha, Recipe a2 of Alpha for Recipe a1 of Alpha, and Recipe a1 of Alpha for Recipe b1 of Beta.';
  assert.deepStrictEqual([errors, queue()], [[`The wait was not changed: ${circle}`], before]);
  await change('b2', 'earlier');
  assert.match(errors.join(), /^The action was not moved: rows would wait for each other\. Recipe b2 of Beta would wait for Recipe a2 of Alpha, .* for Recipe b2 of Beta\.$/);
  assert.deepStrictEqual(queue(), before);
});

test('an action that has started or gone is changed no more, also where it does so while its change is asked for', async () => {
  const before = store('a1:running a2', 'b1', { a2: { values: { 'answer text': 'one' } } });
  for (const name of ['earlier', 'later', 'remove', 'variant', 'text', 'wait']) {
    await change('a1', name);
    assert.deepStrictEqual([shown, inputs, errors], [[], [], ['The action was not changed: the action is not waiting any more.']], name);
  }
  for (const name of ['runAgain', 'countAsDone']) {
    await change('a1', name);
    assert.deepStrictEqual(errors, ['The action was not changed: the action is not stopped any more.'], name);
  }
  await change('nowhere', 'remove');
  assert.deepStrictEqual(errors, ['The action was not changed: the action is no longer in the queue.']);
  await change('a2', 'constructor');
  assert.deepStrictEqual([errors, queue()], [[], before]);
  meanwhile = () => store('a1:done a2:running', 'b1', { a2: { values: { 'answer text': 'one' } } });
  await change('a2', 'text', [], ['two']);
  meanwhile = undefined;
  assert.deepStrictEqual(errors, ['The text was not changed: the action is not waiting any more.']);
  assert.strictEqual(rowOf(ALPHA).actions[1].values['answer text'], 'one');
});

test('what an action did not record is copied, used for a new action in its place, and kept until it is dismissed', async () => {
  const text = ' On disk,\n\n  "always"\n';
  const lost = (recipe: string, values: Record<string, string>, more: Partial<import('../queue').QueuedAction> = {}) =>
    ({ run: { kind: 'recipe' as const, recipe, variant: 'fable high' }, values: { 'Short Title': 'Which door', ...values }, note: 'Its question is not open any more', ...more });
  store('a1:notRecorded a2:notRecorded a3:done a4', 'b1>a1', {
    a1: lost('answer-open-question', { 'answer text': text }),
    a2: lost('answer-open-question-with-alternative', { 'Alternative Id': 'A2' }, { alternative: 'The left one.' }),
  });
  const [first, second] = rowOf(ALPHA).actions;
  copied.length = 0;
  await change('a1', 'copy');
  await change('a2', 'copy');
  assert.deepStrictEqual(copied, [text, 'A2 — The left one.']);

  await change('a1', 'useAgain', ['Answer', 'Which name'], [`${text}too`]);
  assert.deepStrictEqual(opened.map((each) => each.start), [text], 'its text is there to be typed on from');
  const [, , , added, last] = rowOf(ALPHA).actions;
  assert.deepStrictEqual([added.state, added.values, last.id], ['waiting', { 'Short Title': 'Which name', 'answer text': `${text}too` }, 'a4'], 'it stands ahead of what still waits');
  await change('a2', 'useAgain', ['Answer', 'Which cache'], ['The left one.']);
  assert.deepStrictEqual([inputs, opened.map((each) => each.start)], [['Gurita: Answer'], ['A2 — The left one.']]);
  assert.deepStrictEqual(rowOf(ALPHA).actions.slice(0, 2), [first, second], 'both stand until they are dismissed');
  const before = queue();
  await change('a1', 'useAgain', [undefined]);
  assert.deepStrictEqual(queue(), before, 'a pick dismissed adds nothing');

  await change('a1', 'dismiss');
  assert.deepStrictEqual([rowOf(ALPHA).actions[0], rowOf(BETA).actions[0].waitsFor, errors], [second, undefined, []]);
  await change('a1', 'dismiss');
  await change('a4', 'dismiss');
  assert.deepStrictEqual(errors, ['The action was not changed: the action is not marked as not recorded.']);
});

test('a series is asked for as its missions and ideas alone, in their order, and added in one change to the rows they have and to new ones', async () => {
  const run = (recipe: string) => ({ run: { kind: 'recipe' as const, recipe, variant: 'any' } });
  const before = store('', 'b1', { b1: run('promote-mission-idea-to-delivery') });
  const beta = before.rows[1];
  stored.set(model.QUEUE_KEY, { ...before, paused: true, rows: [beta] });
  stored.set(SELECTIONS_KEY, { [ALPHA]: { 'Finish mission': 'on codex' } });
  await send({ type: 'addSeries' }, ['Beta', 'Alpha']);
  assert.deepStrictEqual(shown.map(({ title, items }) => [title, items.map((each) => [each.label, each.description, each.detail])]), [
    [SERIES_TITLE, [
      ['Alpha', `Mission · ${ALPHA}`, 'Gets Review requirements, Derive and complete tasks, Finish mission'],
      ['Beta', `Idea · ${BETA}`, 'Gets Review requirements, Derive and complete tasks, Finish mission'],
    ]],
    [SERIES_TITLE, [
      [SERIES_DONE, undefined, 'Beta'],
      ['Alpha', `Mission · ${ALPHA}`, 'Gets Review requirements, Derive and complete tasks, Finish mission'],
    ]],
  ], 'one with a row is offered too, an idea handed over is not, and nothing else is asked');
  assert.deepStrictEqual([inputs, errors, queue().rows.map((row) => row.path)], [[], [], [BETA, ALPHA]]);
  assert.deepStrictEqual(recipesOf(BETA), ['promote-mission-idea-to-delivery', 'Review requirements', 'Derive and complete tasks', 'Finish mission']);
  assert.deepStrictEqual(recipesOf(ALPHA), ['Review requirements', 'Derive and complete tasks', 'Finish mission']);
  assert.deepStrictEqual(rowOf(ALPHA).actions.map((each) => each.waitsFor), [rowOf(BETA).actions[3].id, undefined, undefined]);
  assert.strictEqual(posted?.lanes[1].boxes[0].wait?.text, 'Waits for Finish mission of Beta', 'the window is drawn afresh');
  const variants = (at: string) => rowOf(at).actions.map((each) => (each.run.kind === 'recipe' ? each.run.variant : undefined));
  assert.deepStrictEqual([variants(ALPHA)[2], variants(BETA)[3]], ['on codex', 'opus high'], 'each in the variant its button stands on');
  // What was added is changed as any other action is.
  await change(rowOf(ALPHA).actions[0].id, 'wait', [NO_WAIT]);
  assert.strictEqual(rowOf(ALPHA).actions[0].waitsFor, undefined);
});

test('a series ended early holds what was picked, and one dismissed, refused, or not kept leaves the queue as it was', async () => {
  const empty = { paused: true, rows: [] };
  stored.set(model.QUEUE_KEY, empty);
  await send({ type: 'addSeries' }, ['Beta', undefined]);
  assert.deepStrictEqual(queue(), empty);
  stored.set(SELECTIONS_KEY, { [ALPHA]: { 'Finish mission': 'by hand' } });
  await send({ type: 'addSeries' }, ['Beta', 'Alpha']);
  assert.match(errors.join(), /^The series was not added: Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  assert.deepStrictEqual(queue(), empty, 'nothing of it is added, not the row before either');
  failing = true;
  await send({ type: 'addSeries' }, ['Beta', SERIES_DONE]);
  failing = false;
  assert.deepStrictEqual([errors, queue()], [['The series was not added: the disk is full'], empty]);
  await send({ type: 'addSeries' }, ['Beta', SERIES_DONE]);
  assert.deepStrictEqual(queue().rows.map((row) => row.path), [BETA]);
  const held = queue();
  await send({ type: 'addSeries' }, ['Beta', SERIES_DONE]);
  assert.strictEqual(shown[0].items[1].detail, 'Gets nothing more: its row holds Finish mission already');
  assert.deepStrictEqual([errors, queue()], [['The series was not added: every row of it holds its Finish mission already.'], held]);
});
