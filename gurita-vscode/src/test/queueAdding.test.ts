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
/** The input boxes shown, and the names the next ones are answered with, none left dismissing them. */
const boxes: { title?: string; validateInput?: (value: string) => unknown }[] = [];
let names: string[] = [];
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
/** The texts put on the clipboard. */
const copied: string[] = [];
/** The finished missions' windows opened, by title. */
const finishedWindows: string[] = [];
const notices: string[] = [];

const stub = {
  env: {
    remoteName: undefined,
    clipboard: {
      writeText: (text: string) => {
        copied.push(text);
        return Promise.resolve();
      },
    },
  },
  Uri: {
    joinPath: (base: { fsPath: string }, ...parts: string[]) => ({ fsPath: [base.fsPath, ...parts].join('/') }),
    file: (fsPath: string) => ({ fsPath }),
  },
  ViewColumn: { Active: -1 },
  InputBoxValidationSeverity: { Info: 1, Warning: 2, Error: 3 },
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
      if (viewType === 'gurita.finishedMission') {
        finishedWindows.push(title);
      }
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
    showInputBox: (options: (typeof boxes)[number]) => {
      boxes.push(options);
      return Promise.resolve(names.shift());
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
const { IS_CONDITION, NO_SUBJECT_MESSAGE, ON_MADE_MISSION, askAction, askSubject } = require('../queueAdding') as typeof import('../queueAdding');
const { NOTHING_TO_ORDER, NOTHING_TO_WAIT_FOR, REMOVED_NODE, WAITED_FOR, againRefusal, askOrder, askOtherText, askWait } = require('../queueArranging') as typeof import('../queueArranging');
const { ADDED_ALONE, ADDED_OFF_WAY, openQueue, registerQueueWindow } = require('../queueWindow') as typeof import('../queueWindow');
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
    'Discuss', 'New task', 'Ask in mission context', 'Answer', 'Answer with this alternative', 'Sent away', 'Auto-assign', 'Open questions left?',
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
  assert.deepStrictEqual(own.map((each) => each.label), ['Review idea', 'Give input', 'Ask in idea context', 'Give input', 'Promote to mission', 'Open questions left?']);
  assert.notStrictEqual(own[1].description, own[3].description, 'the two inputs are told apart');
  assert.strictEqual(await added(ON_ALPHA, ['Answer', 'Which name']), undefined);
  assert.strictEqual(inputs.length, 1, 'a panel closed adds nothing');
  assert.strictEqual(await added(ON_ALPHA, ['Answer with this alternative', 'Which name']), undefined);
  assert.deepStrictEqual(errors, ['Which name has no alternative to pick.']);
});

test('a text an earlier action kept is there to be typed on from', async () => {
  assert.deepStrictEqual((await added(ON_ALPHA, ['Answer', 'Which cache'], ['A2 — On disk, always.'], 'A2 — On disk.'))?.values, { 'Short Title': 'Which cache', 'answer text': 'A2 — On disk, always.' });
  assert.deepStrictEqual([inputs, opened.map((each) => each.start)], [['Gurita: Answer'], ['A2 — On disk.']]);
  assert.ok(shown[0].items.every((each) => each.label !== 'Open questions left?'), 'a condition takes no text');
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

test('the order of a node is picked against the others of its mission or idea alone, after each still to be done and before each still waiting', async () => {
  const queue = laid('a1:done a2:running a3 b1 a4>a3 a5:stopped', { a4: { values: { 'Short Title': 'Which cache' } } });
  const order = (id: string, answers: (string | undefined)[] = [], of = queue) => asked(() => askOrder(of, nodeOf(of, id)), answers);
  assert.deepStrictEqual(await order('a3', ['After Recipe a2']), { from: 'a2', to: 'a3' });
  assert.strictEqual(shown[0].title, 'When Recipe a3 of Mission a runs');
  assert.deepStrictEqual(shown[0].items.map(({ label, detail }) => [label, detail]), [
    ['After Recipe a2', 'Action 2 of 5 added there · Running'],
    ['After Recipe a4', 'Action 4 of 5 added there · Waiting · Which cache'],
    ['After Recipe a5', 'Action 5 of 5 added there · Stopped'],
  ], 'the line to a4 stands already');
  assert.deepStrictEqual(await order('a4', ['Before Recipe a3']), { from: 'a4', to: 'a3' });
  assert.strictEqual(await order('a4', [undefined]), undefined);
  assert.strictEqual(await order('b1'), undefined);
  assert.deepStrictEqual([shown, notices], [[], [NOTHING_TO_ORDER]]);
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

/** Checks that the page's `message` is refused with `text`, the stored queue staying as it was and the page drawn from it. */
async function refusedWith(message: object, text: string): Promise<void> {
  const before = queueNow();
  assert.deepStrictEqual(await sent(message), before);
  assert.deepStrictEqual([errors, shown, queuePosts.length], [[text], [], 1]);
}

test('a wait of a focused node is set and taken away from the list, on a node of another mission and on one removed too, as a line drawn and cut does', async () => {
  const start = laid('a1:running a2 b1 b2>b1,z9');
  keep(start);
  const waits = async (id: string, answers: (string | undefined)[]): Promise<readonly string[]> => nodeOf(await sent({ type: 'pickWait', id }, answers), id).waitsFor;
  assert.deepStrictEqual(await waits('b2', ['Recipe a2']), ['b1', 'z9', 'a2']);
  assert.deepStrictEqual(queuePosts.at(-1)?.queue.lines.at(-1), { from: 'a2', to: 'b2', progress: 'waiting' });
  assert.deepStrictEqual(await waits('b2', [REMOVED_NODE]), ['b1', 'a2']);
  assert.deepStrictEqual(await waits('b2', ['Recipe b1']), ['a2']);
  assert.deepStrictEqual(await waits('b2', [undefined]), ['a2'], 'a pick dismissed changes nothing');
  const { nodes } = queueNow();
  assert.deepStrictEqual(nodes, start.nodes.map((node) => (node.id === 'b2' ? { ...node, waitsFor: ['a2'] } : node)), 'nothing else changes');
  assert.deepStrictEqual(errors, []);
});

test('the order of a focused node is fixed either way by the line between the two, and in the stored queue as it stands by then', async () => {
  const start = laid('a1 a2 a3 b1');
  keep(start);
  assert.deepStrictEqual((await sent({ type: 'fixOrder', id: 'a2' }, ['After Recipe a3'])).nodes.map(({ waitsFor }) => waitsFor), [[], ['a3'], [], []]);
  assert.deepStrictEqual((await sent({ type: 'fixOrder', id: 'a2' }, ['Before Recipe a1'])).nodes.map(({ waitsFor }) => waitsFor), [['a2'], ['a3'], [], []]);
  assert.deepStrictEqual([errors, queuePosts.at(-1)?.queue.lines], [[], [{ from: 'a2', to: 'a1', progress: 'waiting' }, { from: 'a3', to: 'a2', progress: 'waiting' }]]);
  for (const [type, answer] of [['pickWait', 'Recipe a3'], ['fixOrder', 'After Recipe a3']]) {
    keep(start);
    queuePosts.length = 0;
    await asked(async () => {
      fromPage({ type, id: 'a2' });
      // The list stands open as the node starts.
      keep(laid('a1 a2:running a3 b1'));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }, [answer]);
    assert.deepStrictEqual([queueNow(), errors], [laid('a1 a2:running a3 b1'), ['The line was not drawn: the action is not waiting any more.']]);
  }
});

test('a wait or an order that would close a circle is refused with its nodes named, and one asked of a node that waits no more is asked nothing for', async () => {
  const start = laid('a1:running a2 a3>a2');
  keep(start);
  const circle = 'The line was not drawn: the line would lead back. Recipe a3 of Mission a waits for Recipe a2 of Mission a, and Recipe a2 of Mission a would wait for Recipe a3 of Mission a.';
  for (const [type, id, answer] of [['pickWait', 'a2', 'Recipe a3'], ['fixOrder', 'a2', 'After Recipe a3'], ['fixOrder', 'a3', 'Before Recipe a2']]) {
    assert.deepStrictEqual(await sent({ type, id }, [answer]), start);
    assert.deepStrictEqual([errors, queuePosts.length], [[circle], 1]);
  }
  await refusedWith({ type: 'pickWait', id: 'a1' }, 'What the action waits for was not changed: the action is not waiting any more.');
  await refusedWith({ type: 'fixOrder', id: 'a9' }, 'The order was not changed: the action is no longer in the queue.');
});

const ASKS = { kind: 'condition' as const, asks: 'openQuestions' as const };

test('a condition is added by itself and by the `+` of a node like an action, asked nothing more, waiting and only laid out', async () => {
  keep(laid('a1:done', { a1: { subject: ON_ALPHA } }));
  const added = { subject: ON_ALPHA, state: 'waiting', run: ASKS, values: {}, released: false };
  const alone = (await sent({ type: 'addNode' }, ['Alpha', 'Open questions left?'])).nodes[1];
  assert.deepStrictEqual(shown.map(({ title }) => title), ['Queue on a Mission or an Idea', 'Queue on Alpha']);
  assert.strictEqual(shown[1].items.at(-1)?.description, IS_CONDITION);
  assert.deepStrictEqual(alone, { ...added, id: alone.id, waitsFor: [], place: alone.place });
  const { nodes } = await sent({ type: 'addBehind', id: 'a1' }, ['Open questions left?']);
  const { id, place } = nodes[2];
  assert.deepStrictEqual(nodes[2], { ...added, id, waitsFor: ['a1'], place });
  assert.deepStrictEqual([queuePosts.at(-1)?.show, queuePosts.at(-1)?.queue.nodes[2].exits?.map(({ words }) => words)], [id, ['Yes', 'No']]);
  const { nodes: ofIdea } = await sent({ type: 'addNode' }, ['Beta', 'Open questions left?']);
  assert.deepStrictEqual([ofIdea[3].subject, ofIdea[3].run, errors], [ON_BETA, ASKS, []]);
});

test('the next node is added on either exit of a condition by its `+`, by itself where the condition went the other way meanwhile, which is told', async () => {
  const start = laid('a1*', { a1: { subject: ON_ALPHA } });
  for (const exit of ['yes', 'no'] as const) {
    keep(start);
    const { nodes } = await sent({ type: 'addBehind', id: 'a1', exit }, ['Finish mission', 'on codex']);
    assert.deepStrictEqual([nodes[1].waitsFor, nodes[1].exits, nodes[1].released, notices], [['a1'], { a1: exit }, false, []]);
    assert.deepStrictEqual(queuePosts.at(-1)?.queue.lines, [{ from: 'a1', to: nodes[1].id, exit, progress: 'waiting' }]);
  }
  keep(start);
  whileTyping = () => keep(laid('a1*:done=no', { a1: { subject: ON_ALPHA } }));
  const { nodes } = await sent({ type: 'addBehind', id: 'a1', exit: 'yes' }, ['Answer', 'Which name'], ['Gurita']);
  whileTyping = undefined;
  assert.deepStrictEqual([nodes[1].waitsFor, nodes[1].exits, nodes[1].values['answer text']], [[], undefined, 'Gurita']);
  assert.deepStrictEqual([errors, notices], [[], [ADDED_OFF_WAY]]);
});

test('a line drawn on the page from an exit of a condition has the node follow on that outcome, and one the condition does not take is told and draws nothing', async () => {
  const start = laid('a1* a2 a3 b1 a4');
  keep(start);
  const follows = ({ nodes }: CanvasQueue) => nodes.flatMap(({ id, waitsFor, exits }) => waitsFor.map((from) => `${from}>${id}.${exits?.[from]}`));
  await sent({ type: 'drawLine', from: 'a1', to: 'a2', exit: 'yes' });
  await sent({ type: 'drawLine', from: 'a1', to: 'b1', exit: 'yes' });
  assert.deepStrictEqual(follows(await sent({ type: 'drawLine', from: 'a1', to: 'a3', exit: 'no' })), ['a1>a2.yes', 'a1>a3.no', 'a1>b1.yes']);
  assert.deepStrictEqual(errors, []);
  await refusedWith({ type: 'drawLine', from: 'a1', to: 'a2', exit: 'no' }, 'The line was not drawn: the action follows on the other outcome of that condition already.');
  const noExit = 'The line was not drawn: a line from a condition leaves the exit of one of its outcomes, and a line from an action has none to name.';
  await refusedWith({ type: 'drawLine', from: 'a1', to: 'a4' }, noExit);
  await refusedWith({ type: 'drawLine', from: 'a1', to: 'a4', exit: 'perhaps' }, noExit);
  keep(laid('a1*:done=yes a2'));
  await refusedWith({ type: 'drawLine', from: 'a1', to: 'a2', exit: 'no' }, 'The line was not drawn: the condition did not go that way, so nothing can follow there any more.');
});

test('by keyboard a focused node is put on either exit of a condition, of its own mission or another, and taken from it, as a line drawn from it does', async () => {
  const start = laid('a1* a2 b1');
  const [yes, no] = ['Open questions left? Yes', 'Open questions left? No'];
  for (const [answer, exit] of [[yes, 'yes'], [no, 'no']]) {
    for (const id of ['a2', 'b1']) {
      keep(start);
      const drawn = nodeOf(await sent({ type: 'pickWait', id }, [answer]), id);
      assert.deepStrictEqual([drawn.waitsFor, drawn.exits], [['a1'], { a1: exit }]);
    }
    keep(start);
    const after = nodeOf(await sent({ type: 'fixOrder', id: 'a2' }, [`After ${answer}`]), 'a2');
    assert.deepStrictEqual([after.waitsFor, after.exits], [['a1'], { a1: exit }]);
    keep(start);
    const before = nodeOf(await sent({ type: 'fixOrder', id: 'a1' }, [`Before Recipe a2, on ${exit === 'yes' ? 'Yes' : 'No'}`]), 'a2');
    assert.deepStrictEqual([before.waitsFor, before.exits, errors], [['a1'], { a1: exit }, []]);
  }
  const joined = laid('a1* a2>a1.yes b1');
  keep(joined);
  await sent({ type: 'pickWait', id: 'a2' }, [undefined]);
  assert.deepStrictEqual(shown[0].items.map(({ label, detail }) => [label, detail?.includes(WAITED_FOR)]), [[yes, true], [no, false], ['Recipe b1', false]]);
  assert.deepStrictEqual(await sent({ type: 'pickWait', id: 'a2' }, [no]), joined);
  assert.deepStrictEqual(errors, ['The line was not drawn: the action follows on the other outcome of that condition already.']);
  assert.deepStrictEqual(await sent({ type: 'pickWait', id: 'a2' }, [yes]), laid('a1* a2 b1'));
  keep(laid('a1*:done=yes a2>a1.yes a3 b1'));
  await sent({ type: 'pickWait', id: 'a2' }, [undefined]);
  assert.deepStrictEqual(shown[0].items.map(({ label }) => label), [yes, 'Recipe a3', 'Recipe b1'], 'one decided is listed only by the exit waited for');
});

test('what a waiting condition asks is picked in its settings, and anything it cannot ask, one decided, and an action are refused', async () => {
  const start = laid('a1* a2>a1.yes a3*:done=yes');
  keep(start);
  assert.deepStrictEqual(await sent({ type: 'changeCondition', id: 'a1', value: 'openQuestions' }), start);
  assert.deepStrictEqual(errors, []);
  await refusedWith({ type: 'changeCondition', id: 'a1', value: 'tasksLeft' }, 'The condition was not changed: there is no such condition to ask.');
  await refusedWith({ type: 'changeCondition', id: 'a2', value: 'openQuestions' }, 'The condition was not changed: there is no such condition to ask.');
  await refusedWith({ type: 'changeCondition', id: 'a3', value: 'openQuestions' }, 'The condition was not changed: the action is not waiting any more.');
});

test('a stopped node is run again, counted as done, or removed, and once it is not stopped any more each is told and changes nothing', async () => {
  const run = recipe('Finish mission', 'opus high');
  const start = laid('a1:stopped a2>a1', { a1: { run, end: { line: 1, total: 2 }, told: true } });
  keep(start);
  const { end, told, ...first } = start.nodes[0];
  assert.deepStrictEqual((await sent({ type: 'runAgain', id: 'a1' })).nodes, [{ ...first, state: 'waiting', released: true }, start.nodes[1]]);
  await refusedWith({ type: 'runAgain', id: 'a1' }, 'The action was not run again: the action is not stopped any more.');
  await refusedWith({ type: 'countAsDone', id: 'a1' }, 'The action was not counted as done: the action is not stopped any more.');
  keep(start);
  assert.deepStrictEqual((await sent({ type: 'countAsDone', id: 'a1' })).nodes, [{ ...first, state: 'done' }, start.nodes[1]]);
  await refusedWith({ type: 'removeNode', id: 'a1' }, 'The action was not removed: the action is not waiting any more.');
  keep(start);
  assert.deepStrictEqual((await sent({ type: 'removeNode', id: 'a1' })).nodes, [start.nodes[1]], 'what waited for it stays held');
  for (const [type, failed] of [['runAgain', 'run again'], ['countAsDone', 'counted as done'], ['removeNode', 'removed']]) {
    await refusedWith({ type, id: 'a1' }, `The action was not ${failed}: the action is no longer in the queue.`);
  }
});

test('a stopped run by hand in a variant the queue does not take is not run again, which is told with the reason', async () => {
  keep(laid('a1:stopped', { a1: { run: recipe('Finish mission', 'by hand') } }));
  const before = queueNow();
  assert.deepStrictEqual(await sent({ type: 'runAgain', id: 'a1' }), before);
  assert.match(errors.join(), /^The action was not run again: Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  assert.strictEqual(errors.length, 1);
});

/** The settings of the node of the id `id` as the page was posted them last, by their labels. */
const settingsOf = (id: string) => Object.fromEntries((queuePosts.at(-1)?.queue.nodes.find((node) => node.id === id)?.settings ?? []).map(({ label, ...field }) => [label, field]));

test('the variant of a waiting node is changed from its settings to any the queue takes, and nothing else of it', async () => {
  const start = laid('a1:done a2>a1', { a1: { run: recipe('Finish mission', 'opus high') }, a2: { subject: ON_ALPHA, run: recipe('Finish mission', 'on codex') } });
  keep(start);
  await sent({ type: 'ready' });
  assert.deepStrictEqual(settingsOf('a2').Variant.change?.choices.map(({ label, chosen }) => [label, chosen]), [['opus high', undefined], ['on codex', true], ['by hand', undefined]], 'none for Claude Desktop');
  const { nodes } = await sent({ type: 'changeVariant', id: 'a2', value: 'opus high' });
  assert.deepStrictEqual([nodes, errors], [[start.nodes[0], { ...start.nodes[1], run: recipe('Finish mission', 'opus high') }], []]);
  assert.strictEqual(settingsOf('a2').Variant.text, 'opus high');
  const failed = 'The variant was not changed';
  const before = queueNow();
  assert.deepStrictEqual(await sent({ type: 'changeVariant', id: 'a2', value: 'by hand' }), before);
  assert.match(errors.join(), /^The variant was not changed: Finish mission cannot be queued in its variant by hand: it holds an interactive line/);
  assert.strictEqual(queuePosts.length, 1);
  await refusedWith({ type: 'changeVariant', id: 'a2', value: 'gone' }, `${failed}: the action has no such variant any more.`);
  await refusedWith({ type: 'changeVariant', id: 'a1', value: 'on codex' }, `${failed}: the action is not waiting any more.`);
  await refusedWith({ type: 'changeVariant', id: 'z9', value: 'on codex' }, `${failed}: the action is no longer in the queue.`);
  assert.deepStrictEqual([await sent({ type: 'changeVariant', id: 'a2' }), errors, queuePosts], [before, [], []], 'a message not in form is passed over');
});

test('what a waiting node is queued on is changed from its settings to what stands open then, with what the alternative says', async () => {
  const start = laid('a1 a2 a3:running', {
    a1: { subject: ON_ALPHA, run: recipe('answer-open-question-with-alternative', 'opus high'), values: { 'Short Title': 'Which cache', 'Alternative Id': 'A1' }, alternative: 'In memory.' },
    a2: { subject: ON_ALPHA, run: recipe('answer-open-question', 'opus high'), values: { 'Short Title': 'Which cache', 'answer text': ' Mine ' } },
    a3: { subject: ON_ALPHA, values: { 'Short Title': 'Which cache' } },
  });
  keep(start);
  await sent({ type: 'ready' });
  const choices = (id: string, label: string) => settingsOf(id)[label].change?.choices.map((each) => each.label);
  assert.deepStrictEqual(choices('a1', 'Alternative'), ['A1: In memory.', 'A2: On disk. (recommended)']);
  assert.deepStrictEqual(choices('a2', 'Question'), ['Which cache', 'Which name']);
  assert.deepStrictEqual(settingsOf('a3').Question, { text: 'Which cache' });
  const value = { 'Short Title': 'Which cache', 'Alternative Id': 'A2' };
  assert.deepStrictEqual((await sent({ type: 'changeSelected', id: 'a1', value })).nodes[0], { ...start.nodes[0], values: value, alternative: 'On disk.' });
  assert.deepStrictEqual((await sent({ type: 'changeSelected', id: 'a2', value: { 'Short Title': 'Which name' } })).nodes[1].values, { 'Short Title': 'Which name', 'answer text': ' Mine ' }, 'the typed text stays');
  assert.deepStrictEqual(errors, []);
  const failed = 'What the action is queued on was not changed';
  await refusedWith({ type: 'changeSelected', id: 'a2', value: { 'Short Title': 'Which door' } }, `${failed}: what was picked does not stand open any more.`);
  await refusedWith({ type: 'changeSelected', id: 'a1', value: { 'Short Title': 'Which name' } }, `${failed}: what was picked does not stand open any more.`);
  await refusedWith({ type: 'changeSelected', id: 'a3', value: { 'Short Title': 'Which name' } }, `${failed}: the action is not waiting any more.`);
  await refusedWith({ type: 'changeSelected', id: 'z9', value }, `${failed}: the action is no longer in the queue.`);
});

test('an action on the idea its mission was made of is put on what stands on that idea', async () => {
  keep(laid('a1', { a1: { subject: { ...ON_ALPHA, idea: BETA }, run: recipe('discuss-in-mission-idea-context-on-decision', 'opus high'), values: { 'Decision Identifier': 'Gone', 'idea input': 'x' } } }));
  await sent({ type: 'ready' });
  assert.deepStrictEqual(settingsOf('a1').Decision.change?.choices.map(({ label, chosen }) => [label, chosen]), [['Gone', true], ['Page order', undefined]]);
  assert.strictEqual((await sent({ type: 'changeSelected', id: 'a1', value: { 'Decision Identifier': 'Page order' } })).nodes[0].values['Decision Identifier'], 'Page order');
});

test("a waiting node's text is opened in the input panel from its settings and kept exactly as typed, a panel closed or a node started meanwhile changing nothing", async () => {
  const text = ' On disk,\n\n  "always"\n';
  const start = laid('a1 a2', { a1: { subject: ON_ALPHA, values: { 'Short Title': 'Which name', 'answer text': text } } });
  keep(start);
  const { nodes } = await sent({ type: 'editText', id: 'a1' }, [], [`${text}twice `]);
  assert.deepStrictEqual([inputs, opened.map((each) => each.start)], [['Gurita: Answer'], [text]]);
  assert.deepStrictEqual(nodes, [{ ...start.nodes[0], values: { 'Short Title': 'Which name', 'answer text': `${text}twice ` } }, start.nodes[1]]);
  assert.deepStrictEqual([settingsOf('a1').Text, errors], [{ text: `${text}twice `, edits: true }, []]);
  const before = queueNow();
  assert.deepStrictEqual([await sent({ type: 'editText', id: 'a1' }), inputs.length, errors], [before, 1, []]);
  const started = { ...before, nodes: before.nodes.map((node) => ({ ...node, state: 'running' as const })) };
  whileTyping = () => keep(started);
  assert.deepStrictEqual(await sent({ type: 'editText', id: 'a1' }, [], ['late']), started);
  whileTyping = undefined;
  assert.deepStrictEqual(errors, ['The text was not changed: the action is not waiting any more.']);
  await refusedWith({ type: 'editText', id: 'a1' }, 'The text was not changed: the action is not waiting any more.');
  assert.deepStrictEqual(inputs, [], 'one that started is asked for no text');
  await refusedWith({ type: 'editText', id: 'z9' }, 'The text was not changed: the action is no longer in the queue.');
});

test('what a node did not record is copied, used for a new action in its place, and kept until it is dismissed', async () => {
  const text = ' On disk,\n\n  "always"\n';
  const lost = (name: string, values: Record<string, string>, more: Partial<CanvasNode> = {}): Partial<CanvasNode> =>
    ({ subject: ON_ALPHA, run: recipe(name, 'fable high'), values: { 'Short Title': 'Which door', ...values }, note: 'Its question is not open any more', ...more });
  const start = laid('a1:notRecorded a2:notRecorded>a1 a3>a2 b1>a1', {
    a1: lost('answer-open-question', { 'answer text': text }),
    a2: lost('answer-open-question-with-alternative', { 'Alternative Id': 'A2' }, { alternative: 'The left one.' }),
    a3: { subject: ON_ALPHA },
  });
  keep(start);
  assert.deepStrictEqual([await sent({ type: 'copyText', id: 'a1' }), await sent({ type: 'copyText', id: 'a2' })], [start, start]);
  assert.deepStrictEqual([copied, errors], [[text, 'A2 — The left one.'], []]);

  const { nodes } = await sent({ type: 'useAgain', id: 'a1' }, ['Answer', 'Which name'], [`${text}too`]);
  assert.deepStrictEqual(opened.map((each) => each.start), [text], 'its text is there to be typed on from');
  const { id, place, run, ...added } = nodes[4];
  assert.deepStrictEqual(added, { subject: ON_ALPHA, state: 'waiting', values: { 'Short Title': 'Which name', 'answer text': `${text}too` }, waitsFor: ['a1'], released: false });
  assert.deepStrictEqual(nodes.slice(0, 4), start.nodes.map((node) => (node.id === 'a3' ? { ...node, waitsFor: ['a2', id] } : node)), 'what still waits there waits for it, and both kept texts stand');
  assert.strictEqual(queuePosts.at(-1)?.show, id);
  await sent({ type: 'useAgain', id: 'a2' }, ['Answer', 'Which cache'], ['The left one.']);
  assert.deepStrictEqual(opened.map((each) => each.start), ['A2 — The left one.']);
  const before = queueNow();
  assert.deepStrictEqual(await sent({ type: 'useAgain', id: 'a1' }, [undefined]), before, 'a pick dismissed adds nothing');

  keep(start);
  const left = await sent({ type: 'dismissNode', id: 'a1' });
  assert.deepStrictEqual(left.nodes.map((node) => [node.id, node.waitsFor]), [['a2', []], ['a3', ['a2']], ['b1', []]]);
  for (const [type, failed] of [['copyText', 'The text was not copied'], ['useAgain', 'The action was not added'], ['dismissNode', 'The action was not dismissed']]) {
    await refusedWith({ type, id: 'a1' }, `${failed}: the action is no longer in the queue.`);
    await refusedWith({ type, id: 'a3' }, `${failed}: the action is not marked as not recorded.`);
  }
  assert.strictEqual(copied.length, 2);
});

test('what is done of one idea or mission is cleared from any of its nodes, all else staying, and with nothing done there any more it is told', async () => {
  const start = laid('a1:done a2:skipped>a1 a3:notRecorded>a2 a4>a2 b1:done b2>b1,a1');
  keep(start);
  const { nodes } = await sent({ type: 'clearSubject', id: 'a2' });
  assert.deepStrictEqual(nodes.map((node) => [node.id, node.waitsFor]), [['a3', []], ['a4', []], ['b1', []], ['b2', ['b1']]]);
  await refusedWith({ type: 'clearSubject', id: 'a4' }, 'What is done was not cleared: nothing there is done.');
  await refusedWith({ type: 'clearSubject', id: 'a2' }, 'What is done was not cleared: the action is no longer in the queue.');
});

/** Commits what stands under `message` and waits until the live read took it in. */
async function committed(message: string): Promise<void> {
  git('add', '-A');
  git('commit', '-q', '-m', message);
  await new Promise<void>((resolve) => {
    const reading = pane.onSessionRead(() => {
      reading.dispose();
      resolve();
    });
    pane.refreshMissions(context);
  });
}

test("each node of a finished mission opens that mission's window, under the title it noted, and one of a mission removed without its finish or still live does not", async () => {
  const [DONE, DROPPED] = ['mission_done/', 'mission_dropped/'];
  for (const at of [DONE, DROPPED]) {
    fs.mkdirSync(path.join(root, at));
    fs.writeFileSync(path.join(root, at, 'requirements.md'), '# Any\n\n## Goal\n\nA goal.\n');
  }
  await committed(`Mission-definition: ${DONE}`);
  const on = (at: string, title: string) => ({ subject: { kind: 'mission' as const, path: at, title } });
  keep({ ...laid('a1:done a2:stopped b1:done c1:done', { a1: on(DONE, 'Done One'), a2: on(DONE, 'Done One'), b1: on(DROPPED, 'Dropped'), c1: on(ALPHA, 'Alpha') }), paused: true });
  const finished = () => queuePosts.at(-1)?.queue.nodes.filter((node) => node.finished).map((node) => node.id);
  await sent({ type: 'ready' });
  assert.deepStrictEqual(finished(), []);
  await refusedWith({ type: 'openFinished', id: 'a1' }, 'The finished mission was not opened: the mission does not stand as finished any more.');

  fs.rmSync(path.join(root, DROPPED), { recursive: true });
  await committed('Drop it');
  fs.rmSync(path.join(root, DONE), { recursive: true });
  await committed(`Mission-finish: ${DONE}\n\nDone One\n\n- It is done.`);
  for (let turn = 0; turn < 200 && finished()?.length !== 2; turn++) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.deepStrictEqual(finished(), ['a1', 'a2'], 'found as the mission left the live read');
  const before = queueNow();
  assert.deepStrictEqual(await sent({ type: 'openFinished', id: 'a2' }), before);
  assert.deepStrictEqual([finishedWindows, errors], [['Done One'], []]);
  for (const id of ['b1', 'c1']) {
    await refusedWith({ type: 'openFinished', id }, 'The finished mission was not opened: the mission does not stand as finished any more.');
  }
  await refusedWith({ type: 'openFinished', id: 'z9' }, 'The finished mission was not opened: the action is no longer in the queue.');
  assert.strictEqual(finishedWindows.length, 1);
});

const FLOWS = path.join(home, '.gurita', 'flows.json');
const flowsNow = (): unknown => JSON.parse(fs.readFileSync(FLOWS, 'utf8')).flows;

/** Has the nodes of the ids `marked` saved, the picks answered with `answers` and the input box with `name`, and has the queue stand as it was. */
async function savedAs(marked: unknown[], answers: (string | undefined)[], name?: string): Promise<void> {
  const before = queueNow();
  boxes.length = 0;
  names = name === undefined ? [] : [name];
  assert.deepStrictEqual(await sent({ type: 'saveFlow', nodes: marked }, answers), before);
  assert.deepStrictEqual(names, []);
  const saved = notices.some((notice) => notice.includes(' was saved with '));
  assert.deepStrictEqual(queuePosts.map((post) => post.saved.flows.map(({ name: each }) => each)), saved ? [(flowsNow() as { name: string }[]).map(({ name: each }) => each)] : [], 'a flow saved stands in the palette at once');
}

test('the marked nodes of one mission are saved under a name typed, a line to another mission and a node holding typed text left out, which is told', async () => {
  const alpha = { subject: ON_ALPHA };
  keep(laid('a1:done a2:stopped>a1,b1 a3*>a2 a4?>a3.no a5>a3.yes a6>a5 b1 b2>a4', {
    a1: { ...alpha, run: recipe('Review requirements', 'claude'), place: { x: 10, y: 20 } },
    a2: { ...alpha, run: { kind: 'autoAssign' } },
    a3: alpha,
    a4: { ...alpha, run: recipe('Finish mission', 'on codex'), place: { x: 700, y: -30 } },
    a5: { ...alpha, run: recipe('answer-open-question', 'claude'), values: { 'Short Title': 'Which cache', 'answer text': 'On disk, always.' } },
    a6: alpha,
  }));
  assert.ok(!fs.existsSync(FLOWS));
  // The order they were marked in tells nothing.
  await savedAs(['a5', 'a4', 'a3', 'a2', 'a1'], [], '  Normal ');
  assert.deepStrictEqual(flowsNow(), [{
    name: 'Normal',
    nodes: [
      { run: recipe('Review requirements', 'claude'), place: { x: 10, y: 20 } },
      { run: { kind: 'autoAssign' }, place: nodeOf(queueNow(), 'a2').place },
      { run: { kind: 'condition', asks: 'openQuestions' }, place: nodeOf(queueNow(), 'a3').place },
      { run: recipe('Finish mission', 'on codex'), place: { x: 700, y: -30 } },
    ],
    lines: [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 3, exit: 'no' }],
  }]);
  assert.doesNotMatch(fs.readFileSync(FLOWS, 'utf8'), /Alpha|mission_|On disk|Which cache/);
  assert.deepStrictEqual([shown, errors], [[], []]);
  assert.match(notices.join(), /^The flow Normal was saved with 4 actions\. Left out, needing a typed or picked value: .*\(Which cache\)\.$/);
});

test('a flow saved again under its name, picked or typed, takes the place of the one kept, and one of another name stands beside it', async () => {
  const names = () => (flowsNow() as { name: string; nodes: unknown[] }[]).map(({ name, nodes }) => [name, nodes.length]);
  await savedAs(['a1'], ['New flow…'], 'Other');
  assert.deepStrictEqual([names(), notices], [[['Normal', 4], ['Other', 1]], ['The flow Other was saved with 1 action.']]);
  assert.deepStrictEqual(shown[0].items.map(({ label }) => label), ['New flow…', 'Normal']);
  await savedAs(['a1', 'a2'], ['Normal']);
  assert.deepStrictEqual([names(), boxes], [[['Normal', 2], ['Other', 1]], []]);
  await savedAs(['a1', 'a2', 'a4'], ['New flow…'], 'Other');
  assert.deepStrictEqual(names(), [['Normal', 2], ['Other', 3]]);
  const validate = boxes[0].validateInput as (value: string) => unknown;
  assert.deepStrictEqual([validate('Third'), validate(' Other ')], [undefined, { message: 'Takes the place of the saved flow Other.', severity: 2 }]);
  assert.match(String(validate('  ')), /^Type a name/);
});

test('a name dismissed saves nothing, and marked nodes that make no flow and a file that cannot be read or written are told and leave it as it was', async () => {
  const before = flowsNow();
  await savedAs(['a1'], [undefined]);
  await savedAs(['a1'], ['New flow…']);
  assert.deepStrictEqual([errors, notices], [[], []]);
  for (const [marked, why] of [
    [['z9', 7], 'none of the marked actions is in the queue any more.'],
    [['a1', 'b1'], 'the marked actions belong to more than one mission or idea.'],
    [['a5'], 'every marked action needs a typed or picked value, which no flow holds.'],
  ] as const) {
    await savedAs([...marked], []);
    assert.deepStrictEqual([errors, shown, boxes], [[`The flow was not saved: ${why}`], [], []]);
  }
  assert.deepStrictEqual(flowsNow(), before);
  fs.rmSync(FLOWS);
  fs.mkdirSync(FLOWS);
  await savedAs(['a1'], []);
  assert.match(errors.join(), /^The flow was not saved: EISDIR/);
  assert.deepStrictEqual([boxes, fs.readdirSync(path.dirname(FLOWS))], [[], ['flows.json']]);
  fs.rmdirSync(FLOWS);
});

/** What the page's `message` for the saved flow `name` adds to the stored queue, all that stood there staying as it was. */
async function placed(name: string, message: object, answers: (string | undefined)[] = []): Promise<CanvasNode[]> {
  const before = queueNow().nodes;
  const { nodes } = await sent({ type: 'placeFlow', name, ...message }, answers);
  assert.deepStrictEqual(nodes.slice(0, before.length), before);
  return nodes.slice(before.length);
}
/** The nodes `nodes` with their ids written as their places among them, and with no place. */
const inPlaces = (nodes: readonly CanvasNode[]): unknown[] =>
  nodes.map(({ id: _, place: __, waitsFor, exits, ...node }) => {
    const at = (id: string) => nodes.findIndex((each) => each.id === id);
    return { ...node, waitsFor: waitsFor.map(at), exits: Object.entries(exits ?? {}).map(([id, exit]) => [at(id), exit]) };
  });
const NORMAL = [recipe('Promote to mission', 'opus high'), recipe('Review requirements', 'claude'), recipe('Gone recipe', 'claude'), { kind: 'condition' as const, asks: 'openQuestions' as const }, recipe('Finish mission', 'on codex')];
/** The nodes of the flow Normal as they are to stand on `subject`. */
const normalOn = (subject: NodeSubject): unknown[] =>
  NORMAL.map((run, at) => ({ subject, state: 'waiting', run, values: {}, waitsFor: at === 0 ? [] : [at - 1], exits: at === 4 ? [[3, 'no']] : [], released: false }));
const STEP = 260;

test('a flow dropped on a node, or among the nodes, of an idea or a mission is added to that one exactly as saved, nothing asked, each node only laid out', async () => {
  fs.writeFileSync(FLOWS, JSON.stringify({ flows: [{ name: 'Normal', nodes: NORMAL.map((run, at) => ({ run, place: { x: 100 + at * STEP, y: 40 } })), lines: [0, 1, 2, 3].map((from) => ({ from, to: from + 1, ...(from === 3 ? { exit: 'no' } : {}) })) }] }));
  keep(laid('a1:done a2:running>a1 b1:done', { a1: { subject: ON_ALPHA, place: { x: 0, y: 0 } }, a2: { subject: ON_ALPHA, place: { x: STEP, y: 0 } }, b1: { subject: ON_BETA, place: { x: 0, y: 5000 } } }));
  const onIdea = await placed('Normal', { on: 'b1', place: { x: 0, y: 5200 } });
  assert.deepStrictEqual(inPlaces(onIdea), normalOn(ON_BETA));
  assert.deepStrictEqual(onIdea.map(({ place }) => place), NORMAL.map((_, at) => ({ x: at * STEP, y: 5200 })), 'where it was dropped');
  assert.deepStrictEqual([shown, errors, notices, queuePosts.at(-1)?.show], [[], [], [], onIdea[0].id]);
  // On a mission reviewed and under way, on top of a node of it.
  const onMission = await placed('Normal', { on: 'a2', place: { x: STEP, y: 0 } });
  assert.deepStrictEqual(inPlaces(onMission), normalOn(ON_ALPHA));
  const { nodes } = queueNow();
  assert.ok(nodes.every(({ id, place }) => nodes.every((other) => other.id === id || Math.abs(other.place.x - place.x) >= STEP || Math.abs(other.place.y - place.y) >= 140)), 'it covers no node');
  assert.ok(nodes.length === 13 && new Set(nodes.map(({ id }) => id)).size === 13);
});

test('a flow dropped on empty canvas asks for the mission or idea and lands where it was dropped, and by keyboard it is asked for the same and placed by the extension', async () => {
  keep({ paused: false, nodes: [] });
  const dropped = await placed('Normal', { place: { x: -700.5, y: 31 } }, ['Beta']);
  assert.deepStrictEqual(shown.map(({ items }) => items.map((each) => each.label)), [['Alpha', 'Beta']], 'the live missions and the ideas not handed over');
  assert.deepStrictEqual([inPlaces(dropped), dropped[0].place, queuePosts.at(-1)?.show], [normalOn(ON_BETA), { x: -700.5, y: 31 }, dropped[0].id]);
  const byKey = await placed('Normal', {}, ['Alpha']);
  assert.deepStrictEqual(inPlaces(byKey), normalOn(ON_ALPHA));
  assert.deepStrictEqual(byKey.map(({ place }) => place), NORMAL.map((_, at) => ({ x: -700.5 + at * STEP, y: 31 + 140 })), 'beneath everything');
  const gone = await placed('Normal', { on: 'z9', place: { x: 0, y: 9000 } }, ['Alpha']);
  assert.deepStrictEqual([gone.length, shown.length], [5, 1], 'dropped on a node gone meanwhile it asks too');
  assert.deepStrictEqual(errors, []);
});

test('nothing is kept of where the nodes came from: a later change of the saved flow leaves them as they are and counts from the next time on', async () => {
  const before = queueNow();
  assert.doesNotMatch(JSON.stringify(before), /Normal/);
  fs.writeFileSync(FLOWS, JSON.stringify({ flows: [{ name: 'Normal', nodes: [{ run: { kind: 'autoAssign' }, place: { x: 0, y: 0 } }], lines: [] }] }));
  fromPage({ type: 'ready' });
  assert.deepStrictEqual(queueNow(), before);
  assert.deepStrictEqual(queuePosts.at(-1)?.saved.flows.map(({ hover }) => hover), ['1 action: Auto-assign']);
  assert.deepStrictEqual((await placed('Normal', {}, ['Alpha'])).map(({ run }) => run), [{ kind: 'autoAssign' }]);
});

test('a pick dismissed adds nothing, and a flow gone meanwhile, a file that cannot be read, and a write that fails are told and leave the queue as it was', async () => {
  const none = async (name: string, answers: (string | undefined)[], told: RegExp | undefined) => {
    assert.deepStrictEqual(await placed(name, { place: { x: 0, y: 0 } }, answers), []);
    assert.match(errors.join(), told ?? /^$/);
  };
  await none('Normal', [undefined], undefined);
  await none('Other', [], /^The flow was not put on the canvas: no flow is saved as Other any more\.$/);
  assert.strictEqual(queuePosts.length, 1, 'the palette is drawn from what stands');
  failing = true;
  await none('Normal', ['Alpha'], /^The flow was not put on the canvas: the disk is full$/);
  failing = false;
  fs.rmSync(FLOWS);
  fs.mkdirSync(FLOWS);
  await none('Normal', [], /^The flow was not put on the canvas: EISDIR/);
  const saved = queuePosts.at(-1)?.saved;
  assert.deepStrictEqual(saved?.flows, []);
  assert.match(saved?.failed ?? '', /^EISDIR/);
  fs.rmdirSync(FLOWS);
});

test('with no mission or idea standing there is nothing to pick, which is told', async () => {
  for (const at of [ALPHA, BETA, HANDED]) {
    fs.rmSync(path.join(root, at), { recursive: true });
  }
  await committed('Drop them');
  assert.strictEqual(await asked(() => askSubject(context)), undefined);
  assert.deepStrictEqual([shown, errors, notices], [[], [], [NO_SUBJECT_MESSAGE]]);
});
