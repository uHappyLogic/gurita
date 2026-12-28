import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { CanvasNode, CanvasQueue, NodeSubject } from '../canvasQueue';
import { canvasOf } from './shortCanvas';
// What the user is asked as an action is added to the queue's canvas and as a node there is changed,
// against a stub of the `vscode` module standing in for the editor and a git fixture holding missions and
// ideas: the lists picked from, what is asked for, and what is given back; and what the controls of the
// queue's window add to the stored queue and take out of it.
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
/** Called as each input panel opens, ahead of its answer. */
let whileTyping: (() => void) | undefined;
/** The queue's window: what its page was posted, and what hands on a message of that page. */
const queuePosts: import('../queueWindow').QueueMessage[] = [];
let fromPage: (message: unknown) => void = () => assert.fail('the window is open');
const errors: string[] = [];
const notices: string[] = [];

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
          receive?.({ type: 'ready' });
          whileTyping?.();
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
              fromPage = listener;
            }
            return disposable;
          },
          postMessage: (message: { type: string; start?: string; optional?: boolean }) => {
            if (message.type === 'input') {
              opened.push(message);
            } else if (viewType === 'gurita.queue') {
              queuePosts.push(message as unknown as import('../queueWindow').QueueMessage);
            }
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
const pane = require('../pane') as typeof import('../pane');
const { NO_SUBJECT_MESSAGE, ON_MADE_MISSION, askAction, askSubject } = require('../queueAdding') as typeof import('../queueAdding');
const { NOTHING_TO_WAIT_FOR, REMOVED_NODE, WAITED_FOR, againRefusal, askOtherText, askOtherVariant, askWait } = require('../queueArranging') as typeof import('../queueArranging');
const { ADDED_ALONE, openQueue, registerQueueWindow } = require('../queueWindow') as typeof import('../queueWindow');
const { CANVAS_QUEUE_KEY, storedCanvasQueue } = require('../canvasQueue') as typeof import('../canvasQueue');
const { SELECTIONS_KEY } = require('../selections') as typeof import('../selections');
Module._load = load;

const PACKAGE = path.join(__dirname, '..', '..');
const PACKAGED: Record<string, string> = {
  'bundled/missions.py': path.join(PACKAGE, '..', 'core', 'tools', 'missions.py'),
  'bundled/shipped_recipes.md': path.join(PACKAGE, 'shipped_recipes.md'),
};
const stored = new Map<string, unknown>();
/** Whether each write of `workspaceState` fails. */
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

pane.startLiveRead(context);

const ON_ALPHA: NodeSubject = { kind: 'mission', path: ALPHA, title: 'Alpha' };
const ON_BETA: NodeSubject = { kind: 'idea', path: BETA, title: 'Beta' };

/** What `ask` gives back, the picks answered with `answers` and the input panels with `texts`, all of which are to be asked for. */
async function asked<T>(ask: () => Promise<T>, answers: (string | number | undefined)[] = [], texts: string[] = []): Promise<T> {
  shown.length = inputs.length = opened.length = errors.length = notices.length = 0;
  picks = answers;
  typed = texts;
  const given = await ask();
  assert.deepStrictEqual([picks, typed], [[], []], 'every answer was asked for');
  return given;
}

/** What is asked for an action on `subject`, its id left out. */
async function added(subject: NodeSubject, answers: (string | undefined)[], texts: string[] = [], start?: string) {
  const given = await asked(() => askAction(context, subject, start), answers, texts);
  if (given === undefined) {
    return undefined;
  }
  const { id, ...action } = given;
  assert.ok(id !== '');
  return action;
}

const recipe = (name: string, variant: string) => ({ kind: 'recipe' as const, recipe: name, variant });

test('the mission or idea of a new node is picked from the live missions and the ideas not handed over', async () => {
  assert.deepStrictEqual(await asked(() => askSubject(context), ['Alpha']), ON_ALPHA);
  assert.deepStrictEqual(shown[0].items.map((each) => [each.label, each.description]), [['Alpha', `Mission · ${ALPHA}`], ['Beta', `Idea · ${BETA}`]], 'an idea handed over is not offered');
  assert.deepStrictEqual(await asked(() => askSubject(context), ['Beta']), ON_BETA);
  assert.strictEqual(await asked(() => askSubject(context), [undefined]), undefined);
  assert.deepStrictEqual([errors, notices], [[], []]);
});

test('an action is picked from one plain list, and one that needs nothing more is asked nothing more', async () => {
  assert.deepStrictEqual(await added(ON_ALPHA, ['Review requirements']), { run: recipe('Review requirements', 'starting state, review, alternatives, picks'), values: {} });
  assert.deepStrictEqual(shown.map(({ items }) => items.map((each) => each.label)), [[
    'Review requirements', 'Approve picks and review again', 'Derive tasks', 'Derive and complete tasks', 'Complete tasks', 'Finish mission',
    'Discuss', 'New task', 'Ask in mission context', 'Answer', 'Answer with this alternative', 'Sent away', 'Auto-assign',
  ]]);
  assert.deepStrictEqual(await added(ON_ALPHA, ['Auto-assign']), { run: { kind: 'autoAssign' }, values: {} });
  assert.strictEqual(await added(ON_ALPHA, [undefined]), undefined);
});

test('the variant is picked where the queue offers several, and one that cannot be queued is refused with the reason before anything is typed', async () => {
  stored.set(SELECTIONS_KEY, { [ALPHA]: { 'Finish mission': 'on codex' } });
  assert.deepStrictEqual((await added(ON_ALPHA, ['Finish mission', 'opus high']))?.run, recipe('Finish mission', 'opus high'));
  assert.deepStrictEqual(shown[1].items.map((each) => [each.label, each.detail]), [['opus high', undefined], ['on codex', 'Selected'], ['by hand', undefined]], 'none for Claude Desktop');
  assert.strictEqual(await added(ON_ALPHA, ['Finish mission', 'by hand']), undefined);
  assert.match(errors.join(), /^Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  assert.strictEqual(await added(ON_ALPHA, ['New task']), undefined);
  assert.match(errors.join(), /^New task cannot be queued in its variant fable high: it holds an interactive line/);
  assert.strictEqual(await added(ON_ALPHA, ['Sent away']), undefined);
  // Off macOS Claude Desktop is a disabled harness too, and its reason stays the first told.
  assert.match(errors.join(), /^Sent away cannot be queued in its variant default: its last line goes to Claude Desktop/);
  assert.deepStrictEqual(inputs, []);
});

test('an answer, a chosen alternative, and an input take their question and their text, exactly as typed', async () => {
  const text = ' On disk,\n\n  "always" $HOME\n';
  assert.deepStrictEqual((await added(ON_ALPHA, ['Answer', 'Which name'], [text]))?.values, { 'Short Title': 'Which name', 'answer text': text });
  assert.deepStrictEqual(shown[1].items.map((each) => [each.label, each.detail]), [['Which cache', 'Where is it kept?'], ['Which name', 'What is it called?']]);
  const chosen = await added(ON_ALPHA, ['Answer with this alternative', 'Which cache', 'A1']);
  assert.deepStrictEqual([chosen?.values, chosen?.alternative], [{ 'Short Title': 'Which cache', 'Alternative Id': 'A1' }, 'In memory.'], 'what it says is kept with it');
  assert.deepStrictEqual(shown[2].items.map((each) => [each.label, each.description]), [['A1', undefined], ['A2', 'Recommended']]);
  assert.deepStrictEqual((await added(ON_BETA, ['Give input', 'Who reads it'], ['Newcomers']))?.values, { 'Short Title': 'Who reads it', 'idea input': 'Newcomers' });
  const own = shown[0].items.filter((each) => !each.description?.startsWith(ON_MADE_MISSION));
  assert.deepStrictEqual(own.map((each) => each.label), ['Review idea', 'Give input', 'Ask in idea context', 'Give input', 'Promote to mission']);
  assert.notStrictEqual(own[1].description, own[3].description, 'the two inputs are told apart');
  assert.strictEqual(await added(ON_ALPHA, ['Answer', 'Which name']), undefined);
  assert.strictEqual(inputs.length, 1, 'a panel closed adds nothing');
  assert.strictEqual(await added(ON_ALPHA, ['Answer with this alternative', 'Which name']), undefined);
  assert.deepStrictEqual(errors, ['Which name has no alternative to pick.']);
});

test('a text an earlier action kept is there to be typed on from', async () => {
  assert.deepStrictEqual((await added(ON_ALPHA, ['Answer', 'Which cache'], ['A2 — On disk, always.'], 'A2 — On disk.'))?.values, { 'Short Title': 'Which cache', 'answer text': 'A2 — On disk, always.' });
  assert.deepStrictEqual([inputs, opened.map((each) => each.start)], [['Gurita: Answer'], ['A2 — On disk.']]);
});

test("the actions on the mission an idea's promotion is still to make are offered for the idea, those on a question of it refused", async () => {
  assert.deepStrictEqual((await added(ON_BETA, ['Finish mission', 'opus high']))?.run, recipe('Finish mission', 'opus high'));
  assert.strictEqual(shown[0].items.find((each) => each.label === 'Finish mission')?.description, ON_MADE_MISSION);
  assert.deepStrictEqual(shown[1].items.map((each) => each.detail), ['Selected', undefined, undefined], "the recipe's default, none being remembered for a mission not made");
  assert.strictEqual(await added(ON_BETA, ['Answer']), undefined);
  assert.deepStrictEqual(errors, ['Answer cannot be queued on Beta yet: its mission is not made, so it has no open question to pick.']);
});

/** The queue of the short form `text` (`shortCanvas.ts`), each node changed as `changes` says by its id. */
function laid(text: string, changes: Record<string, Partial<CanvasNode>> = {}): CanvasQueue {
  const queue = canvasOf(text);
  return { ...queue, nodes: queue.nodes.map((each) => ({ ...each, ...changes[each.id] })) };
}
const nodeOf = (queue: CanvasQueue, id: string): CanvasNode => queue.nodes.find((each) => each.id === id) as CanvasNode;

test("a node's other variant is picked from those the queue offers, one it cannot take refused", async () => {
  const queue = laid('a1 a2 a3', { a1: { run: recipe('Finish mission', 'on codex') }, a2: { run: recipe('No such recipe', 'gone') }, a3: { run: { kind: 'autoAssign' } } });
  const other = (id: string, answers: (string | undefined)[] = []) => asked(() => askOtherVariant(context, queue, nodeOf(queue, id)), answers);
  assert.strictEqual(await other('a1', ['opus high']), 'opus high');
  assert.strictEqual(shown[0].title, 'Variant of Finish mission of Mission a');
  assert.deepStrictEqual(shown[0].items.map((each) => [each.label, each.detail]), [['opus high', undefined], ['on codex', 'Kept now'], ['by hand', undefined]]);
  assert.strictEqual(await other('a1', ['on codex']), undefined, 'the kept one is no change');
  assert.strictEqual(await other('a1', ['by hand']), undefined);
  assert.match(errors.join(), /^Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  assert.strictEqual(await other('a1', [undefined]), undefined);
  assert.strictEqual(await other('a2'), undefined);
  assert.deepStrictEqual(notices, ['No such recipe has no other variant to be queued in.']);
  assert.deepStrictEqual([await other('a3'), notices], [undefined, []]);
});

test("a node's typed text is edited in the input panel, opened on the text it holds, and given back exactly as typed", async () => {
  const text = ' On disk,\n\n  "always"\n';
  const queue = laid('a1 a2 a3', { a1: { values: { 'Short Title': 'Which name', 'answer text': text } }, a2: { values: { 'Short Title': 'Which name', note: 'why' } } });
  const other = (id: string, texts: string[] = []) => asked(() => askOtherText(context, nodeOf(queue, id)), [], texts);
  assert.deepStrictEqual(await other('a1', [`${text}twice `]), { name: 'answer text', text: `${text}twice ` });
  assert.deepStrictEqual([inputs, opened.map((each) => [each.start, each.optional])], [['Gurita: Answer'], [[text, undefined]]]);
  assert.deepStrictEqual([await other('a1'), inputs.length], [undefined, 1], 'a panel closed gives nothing');
  assert.deepStrictEqual(await other('a2', ['']), { name: 'note', text: '' }, 'a note can be emptied, as it can be left empty');
  assert.deepStrictEqual(opened.map((each) => [each.start, each.optional]), [['why', true]]);
  assert.deepStrictEqual([await other('a3'), inputs], [undefined, []], 'one with no typed text is asked for none');
});

test('a wait is picked or taken away from a list of the other nodes, each beside its mission or idea, one removed since included', async () => {
  const queue = laid('a1:done a2:running a3 b1:done b2>b1,a2,z9', { a3: { values: { 'Short Title': 'Which cache' } } });
  const wait = (id: string, answers: (string | undefined)[] = [], of = queue) => asked(() => askWait(of, nodeOf(of, id)), answers);
  assert.deepStrictEqual(await wait('b2', ['Recipe a3']), { from: 'a3', waited: false });
  assert.strictEqual(shown[0].title, 'What Recipe b2 of Mission b waits for');
  assert.deepStrictEqual(shown[0].items.map(({ label, description, detail }) => [label, description, detail]), [
    ['Recipe a2', 'Mission · Mission a', `Action 2 of 3 added there · Running · ${WAITED_FOR}`],
    ['Recipe a3', 'Mission · Mission a', 'Action 3 of 3 added there · Waiting · Which cache'],
    ['Recipe b1', 'Mission · Mission b', `Action 1 of 2 added there · Done · ${WAITED_FOR}`],
    [REMOVED_NODE, undefined, WAITED_FOR],
  ], 'what is done is listed only where it is waited for');
  assert.deepStrictEqual(await wait('b2', ['Recipe a2']), { from: 'a2', waited: true });
  assert.deepStrictEqual(await wait('b2', [REMOVED_NODE]), { from: 'z9', waited: true });
  assert.strictEqual(await wait('b2', [undefined]), undefined);
  assert.deepStrictEqual(await wait('a3', ['Recipe a2']), { from: 'a2', waited: false }, 'one of its own mission is offered too');
  assert.strictEqual(await wait('a2', [], laid('a1:done a2')), undefined);
  assert.deepStrictEqual([shown, notices], [[], [NOTHING_TO_WAIT_FOR]]);
});

test('a stopped node in a variant the queue does not take is not to be run again, but one the queue itself ran in another is', () => {
  const run = recipe('discuss-in-mission-context', 'fable high');
  assert.match(againRefusal(context, { run }) ?? '', / cannot be queued in its variant fable high: it holds an interactive line/);
  assert.strictEqual(againRefusal(context, { run, ranIn: 'other' }), undefined);
  assert.strictEqual(againRefusal(context, { run: recipe('Finish mission', 'opus high') }), undefined);
  assert.strictEqual(againRefusal(context, { run: recipe('Finish mission', 'gone') }), undefined, 'one the recipes hold no more is met as it starts');
});

registerQueueWindow(context);
openQueue(context);

const queueNow = (): CanvasQueue => storedCanvasQueue(context.workspaceState);
const keep = (queue: CanvasQueue): void => void stored.set(CANVAS_QUEUE_KEY, queue);

/** What the page's `message` leaves in the stored queue once all it asks for was answered with `answers` and `texts`. */
async function sent(message: object, answers: (string | undefined)[] = [], texts: string[] = []): Promise<CanvasQueue> {
  queuePosts.length = 0;
  await asked(
    async () => {
      fromPage(message);
      // Nothing tells of a change that is not made, so each is given the time every one here takes.
      for (let turn = 0; turn < 40; turn++) {
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
    },
    answers,
    texts,
  );
  return queueNow();
}

test('the control adds a node for the mission or idea picked, waiting, only laid out, joined to none, and shown by the page', async () => {
  keep({ paused: false, nodes: [] });
  const { nodes } = await sent({ type: 'addNode' }, ['Alpha', 'Answer', 'Which name'], [' On disk,\n "always" ']);
  assert.strictEqual(nodes.length, 1);
  const [{ id, ...first }] = nodes;
  assert.deepStrictEqual(first, {
    subject: ON_ALPHA,
    state: 'waiting',
    run: first.run,
    values: { 'Short Title': 'Which name', 'answer text': ' On disk,\n "always" ' },
    waitsFor: [],
    place: { x: 0, y: 0 },
    released: false,
  });
  assert.deepStrictEqual([queuePosts.at(-1)?.show, queuePosts.at(-1)?.queue.nodes.map((node) => [node.id, node.laidOut])], [id, [[id, true]]]);
  const two = (await sent({ type: 'addNode' }, ['Beta', 'Finish mission', 'opus high'])).nodes;
  assert.deepStrictEqual(two[0], nodes[0], 'the one standing is left as it is');
  assert.deepStrictEqual([two[1].subject, two[1].run, two[1].waitsFor, two[1].released], [ON_BETA, recipe('Finish mission', 'opus high'), [], false]);
  assert.ok(two[1].place.y > two[0].place.y, 'it covers none');
  assert.deepStrictEqual([errors, notices], [[], []]);
});

test('a pick dismissed, a panel closed, a variant the queue does not take, and a write that fails add nothing', async () => {
  const before = queueNow();
  for (const answers of [[undefined], ['Alpha', undefined], ['Alpha', 'Answer', undefined], ['Alpha', 'Answer', 'Which name'], ['Alpha', 'Finish mission', undefined]]) {
    assert.deepStrictEqual(await sent({ type: 'addNode' }, answers), before);
    assert.deepStrictEqual([errors, queuePosts], [[], []]);
  }
  assert.deepStrictEqual(await sent({ type: 'addNode' }, ['Alpha', 'Finish mission', 'by hand']), before);
  assert.match(errors.join(), /^Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  failing = true;
  assert.deepStrictEqual(await sent({ type: 'addNode' }, ['Alpha', 'Auto-assign']), before);
  failing = false;
  assert.deepStrictEqual([errors, queuePosts], [['The action was not added: the disk is full'], []]);
});

test("the `+` of a node, whatever its state, adds the next one behind it on its idea or mission, joined to it by a line, only laid out in a started flow too", async () => {
  const start = laid('a1:done a2:running>a1 a3>a2', Object.fromEntries(['a1', 'a2', 'a3'].map((id, at) => [id, { subject: ON_ALPHA, place: { x: at * 260, y: 0 } }])));
  for (const behind of ['a1', 'a2', 'a3']) {
    keep(start);
    const { nodes } = await sent({ type: 'addBehind', id: behind }, ['Finish mission', 'on codex']);
    assert.strictEqual(shown[0].title, 'Queue on Alpha', 'neither a mission nor an idea is asked for');
    assert.ok(['Review requirements', 'Derive tasks', 'Auto-assign'].every((name) => shown[0].items.some((each) => each.label === name)), 'every action is offered');
    assert.deepStrictEqual(nodes.slice(0, 3), start.nodes);
    const { id, place, ...added } = nodes[3];
    assert.deepStrictEqual(added, { subject: ON_ALPHA, state: 'waiting', run: recipe('Finish mission', 'on codex'), values: {}, waitsFor: [behind], released: false });
    const ahead = nodeOf(start, behind).place;
    assert.ok(place.x > ahead.x && start.nodes.every((each) => Math.abs(each.place.x - place.x) >= 260 || Math.abs(each.place.y - place.y) >= 140), `${place.x}, ${place.y} is a free spot after it`);
    assert.strictEqual(queuePosts.at(-1)?.show, id);
    assert.deepStrictEqual(queuePosts.at(-1)?.queue.lines.at(-1), { from: behind, to: id, progress: { a1: 'done', a2: 'running', a3: 'waiting' }[behind] });
  }
  keep(start);
  assert.deepStrictEqual(await sent({ type: 'addBehind', id: 'a3' }, ['Finish mission', undefined]), start);
  assert.deepStrictEqual(await sent({ type: 'addBehind', id: 'a3' }, ['New task']), start);
  assert.match(errors.join(), /^New task cannot be queued in its variant/);
});

test('what changed while a next node was typed is met by it: the idea of the node ahead made a mission, and that node removed', async () => {
  const start = laid('b1', { b1: { subject: ON_BETA } });
  keep(start);
  const made: NodeSubject = { ...ON_ALPHA, idea: BETA };
  whileTyping = () => keep(laid('b1', { b1: { subject: made } }));
  const { nodes } = await sent({ type: 'addBehind', id: 'b1' }, ['Give input', 'Who reads it'], ['Newcomers']);
  assert.deepStrictEqual([nodes[1].subject, nodes[1].waitsFor], [made, ['b1']]);
  keep(start);
  whileTyping = () => keep(laid(''));
  const alone = (await sent({ type: 'addBehind', id: 'b1' }, ['Give input', 'Who reads it'], ['Newcomers'])).nodes;
  assert.deepStrictEqual(alone.map((each) => [each.subject, each.waitsFor, each.values['idea input']]), [[ON_BETA, [], 'Newcomers']], 'the typed text is not lost');
  assert.deepStrictEqual([errors, notices], [[], [ADDED_ALONE]]);
  whileTyping = undefined;
  const before = queueNow();
  assert.deepStrictEqual(await sent({ type: 'addBehind', id: 'b1' }), before);
  assert.deepStrictEqual([shown, errors], [[], ['The action was not added: the action is no longer in the queue.']], 'one gone before the click is asked nothing for');
});

test('a waiting node is removed from the stored queue, a wait on it staying, and one that started or is gone is refused', async () => {
  const start = laid('a1:running a2>a1 a3?>a2');
  keep(start);
  const left = await sent({ type: 'removeNode', id: 'a2' });
  assert.deepStrictEqual(left, { ...start, nodes: [start.nodes[0], start.nodes[2]] });
  assert.deepStrictEqual(queuePosts.at(-1)?.queue.lines, [{ from: 'a2', to: 'a3', progress: 'gone' }]);
  assert.deepStrictEqual(await sent({ type: 'removeNode', id: 'a1' }), left);
  assert.deepStrictEqual(errors, ['The action was not removed: the action is not waiting any more.']);
  assert.deepStrictEqual(await sent({ type: 'removeNode', id: 'a2' }), left);
  assert.deepStrictEqual(errors, ['The action was not removed: the action is no longer in the queue.']);
  assert.deepStrictEqual([await sent({ type: 'removeNode' }), await sent({ type: 'addBehind', id: 7 }), shown, errors], [left, left, [], []], 'a message not in form is passed over');
});

test('with no mission or idea standing there is nothing to pick, which is told', async () => {
  for (const at of [ALPHA, BETA, HANDED]) {
    fs.rmSync(path.join(root, at), { recursive: true });
  }
  git('add', '-A');
  git('commit', '-q', '-m', 'Drop them');
  await new Promise<void>((resolve) => {
    const reading = pane.onSessionRead(() => {
      reading.dispose();
      resolve();
    });
    pane.refreshMissions(context);
  });
  assert.strictEqual(await asked(() => askSubject(context)), undefined);
  assert.deepStrictEqual([shown, errors, notices], [[], [], [NO_SUBJECT_MESSAGE]]);
});
