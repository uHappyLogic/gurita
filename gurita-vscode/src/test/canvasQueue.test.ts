import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { dueNodes } from '../canvasDue';
import { ACTION_STATES, CANVAS_QUEUE_KEY, CanvasNode, CanvasQueue, EMPTY_CANVAS_QUEUE, keepCanvasQueue, readCanvasQueue, storedCanvasQueue } from '../canvasQueue';
import { canvasOf } from './shortCanvas';

// The stored form of the canvas's queue: a kept queue read back whole beside the old value, and a
// stored value not in form read so that what is lost of it can only hold work back.

const ALPHA = { kind: 'mission', path: 'pkg/mission_alpha/', title: 'Alpha' } as const;
const BETA = { kind: 'idea', path: 'ideas/beta/', title: '' } as const;
const GAMMA = { kind: 'mission', path: 'mission_gamma/', title: 'Gamma', idea: 'ideas/gamma/' } as const;

/** A queue holding every state, both kinds of subject and of run, a mission made of an idea, a wait within a mission, and one for several nodes. */
const QUEUE: CanvasQueue = {
  paused: false,
  nodes: [
    { id: 'a1', subject: ALPHA, state: 'done', run: { kind: 'recipe', recipe: 'Review requirements', variant: 'claude' }, values: {}, ranIn: 'codex', waitsFor: [], place: { x: 0, y: 0 }, released: true },
    {
      id: 'b1',
      subject: BETA,
      state: 'stopped',
      run: { kind: 'recipe', recipe: 'discuss-mission-idea-open-question-with-input', variant: 'default' },
      values: { 'Short Title': "The author's `pick`", 'idea input': 'First line\n\n  "second" $HOME line\n' },
      end: { line: 1, total: 2, skill: 'discuss-mission-idea-open-question' },
      waitsFor: [],
      place: { x: -120.5, y: 340 },
      released: true,
    },
    { id: 'a2', subject: ALPHA, state: 'running', run: { kind: 'autoAssign' }, values: {}, waitsFor: ['a1'], place: { x: 240, y: 0 }, released: true },
    { id: 'a3', subject: ALPHA, state: 'skipped', run: { kind: 'recipe', recipe: 'Approve picks and review again', variant: 'claude' }, values: {}, note: 'No question is open', waitsFor: [], place: { x: 0, y: 90 }, released: true },
    {
      id: 'a4',
      subject: ALPHA,
      state: 'notRecorded',
      run: { kind: 'recipe', recipe: 'answer-open-question-with-alternative', variant: 'default' },
      values: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' },
      alternative: 'On disk.',
      note: 'Its question is not open any more',
      waitsFor: [],
      place: { x: 0, y: 180 },
      released: true,
    },
    { id: 'a5', subject: ALPHA, state: 'waiting', run: { kind: 'recipe', recipe: 'Finish mission', variant: 'codex' }, values: {}, waitsFor: ['a2', 'b1'], place: { x: 480, y: 0 }, released: true },
    { id: 'b2', subject: BETA, state: 'waiting', run: { kind: 'recipe', recipe: 'Promote to mission', variant: 'default' }, values: {}, waitsFor: [], place: { x: 480, y: 340 }, released: false },
    { id: 'c1', subject: GAMMA, state: 'waiting', run: { kind: 'autoAssign' }, values: {}, waitsFor: [], place: { x: 480, y: 480 }, released: false },
  ],
};

/** The key the queue of rows was kept under before the canvas. */
const OLD_KEY = 'gurita.queue';

/** A `workspaceState` stand-in, keeping what a reload would bring back: the JSON of each value. */
function storage(initial: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(initial).map(([key, value]) => [key, JSON.stringify(value)]));
  const read: string[] = [];
  return {
    read,
    values,
    get: (key: string): unknown => {
      read.push(key);
      const text = values.get(key);
      return text === undefined ? undefined : JSON.parse(text);
    },
    update: (key: string, value: unknown): Promise<void> => {
      values.set(key, JSON.stringify(value));
      return Promise.resolve();
    },
  };
}

/** `QUEUE` as a stored value, changed by `change` before it is read. */
function changed(change: (stored: any) => void): CanvasQueue {
  const stored = JSON.parse(JSON.stringify(QUEUE));
  change(stored);
  return readCanvasQueue(stored);
}

const without = (...ids: string[]): CanvasNode[] => QUEUE.nodes.filter((node) => !ids.includes(node.id));

test('the module imports nothing from vscode and touches no file', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasQueue.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"](?:vscode|(?:node:)?(?:fs|os|child_process)(?:\/promises)?)['"]|require\(/);
});

test('a kept queue is read back whole, its nodes in the order they were added in', async () => {
  const kept = storage();
  const done = keepCanvasQueue(kept, QUEUE);
  assert.deepStrictEqual(storedCanvasQueue(kept), QUEUE, 'as soon as the call is made');
  await done;
  assert.deepStrictEqual([...kept.values.keys()], [CANVAS_QUEUE_KEY]);
  assert.deepStrictEqual(new Set(QUEUE.nodes.map((node) => node.state)), new Set(ACTION_STATES));
});

test('the old value is neither read nor changed, and the canvas starts empty beside it', async () => {
  const old = { paused: false, rows: [{ id: 'r', kind: 'mission', path: 'mission_old/', title: 'Old', actions: [] }] };
  const kept = storage({ [OLD_KEY]: old });
  assert.notStrictEqual(CANVAS_QUEUE_KEY, OLD_KEY);
  assert.deepStrictEqual(storedCanvasQueue(kept), EMPTY_CANVAS_QUEUE);
  assert.deepStrictEqual(EMPTY_CANVAS_QUEUE, { paused: false, nodes: [] });
  await keepCanvasQueue(kept, QUEUE);
  assert.deepStrictEqual(kept.read, [CANVAS_QUEUE_KEY]);
  assert.strictEqual(kept.values.get(OLD_KEY), JSON.stringify(old));
});

test('a value that is no queue holds no node and reads as paused', () => {
  for (const value of [null, 'queue', 7, [], [QUEUE], {}, { paused: false }, { paused: false, nodes: {} }, { paused: false, rows: [] }]) {
    assert.deepStrictEqual(readCanvasQueue(value), { paused: true, nodes: [] }, JSON.stringify(value));
  }
});

test('a pause not in form reads as paused, and every node stays', () => {
  for (const paused of [undefined, null, 0, '', 'no', 'false', true]) {
    assert.deepStrictEqual(changed((stored) => (stored.paused = paused)), { ...QUEUE, paused: true }, String(paused));
  }
});

test('a node not in form is passed over, what waits for it goes on waiting, and the queue is paused', () => {
  const breaks: ((node: any) => void)[] = [
    (node) => delete node.id,
    (node) => (node.id = ' '),
    (node) => delete node.subject,
    (node) => (node.subject.kind = 'task'),
    (node) => (node.subject.path = ''),
    (node) => delete node.subject.title,
    (node) => (node.subject.idea = ' '),
    (node) => (node.subject = { ...BETA, idea: 'ideas/beta/' }),
    (node) => (node.state = 'paused'),
    (node) => delete node.state,
    (node) => (node.run = { kind: 'chain' }),
    (node) => (node.run.variant = 3),
    (node) => delete node.values,
    (node) => (node.values = { 'answer text': 4 }),
    (node) => delete node.waitsFor,
    (node) => (node.waitsFor = 'b1'),
    (node) => (node.waitsFor = ['b1', null]),
    (node) => (node.waitsFor = ['']),
    (node) => (node.waitsFor = ['b1', 'b1']),
    (node) => (node.waitsFor = ['a1']),
    (node) => delete node.place,
    (node) => (node.place = { x: 1 }),
    (node) => (node.place.y = '4'),
    (node) => (node.end = { line: 3, total: 2 }),
    (node) => (node.note = ''),
    (node) => (node.ranIn = 4),
    (node) => (node.alternative = ''),
  ];
  for (const each of breaks) {
    assert.deepStrictEqual(changed((stored) => each(stored.nodes[0])), { paused: true, nodes: without('a1') }, String(each));
  }
  for (const each of [null, 'a1', []]) {
    assert.deepStrictEqual(changed((stored) => (stored.nodes[0] = each)), { paused: true, nodes: without('a1') });
  }
  assert.deepStrictEqual(without('a1').find((node) => node.id === 'a2')?.waitsFor, ['a1']);
});

test('of nodes sharing an id none is kept, so a wait on it is not over by either', () => {
  assert.deepStrictEqual(changed((stored) => (stored.nodes[3].id = 'a1')), { paused: true, nodes: without('a1', 'a3') });
});

test('a wait on a node the queue does not hold is kept beside the others, and pauses nothing', () => {
  const read = changed((stored) => stored.nodes.splice(1, 1));
  assert.deepStrictEqual(read, { paused: false, nodes: without('b1') });
  assert.deepStrictEqual(read.nodes.find((node) => node.id === 'a5')?.waitsFor, ['a2', 'b1']);
});

test('a release not in form reads as none, and the node stays', () => {
  for (const released of [undefined, null, 1, 'true', {}]) {
    const read = changed((stored) => (stored.nodes[5].released = released));
    assert.deepStrictEqual(read, { ...QUEUE, nodes: QUEUE.nodes.map((node) => (node.id === 'a5' ? { ...node, released: false } : node)) }, String(released));
  }
});

test('a field the form does not know is left out', () => {
  const read = changed((stored) => {
    stored.version = 9;
    stored.nodes[0].colour = 'red';
    stored.nodes[0].subject.icon = 'bug';
    stored.nodes[0].place.z = 1;
  });
  assert.deepStrictEqual(read, QUEUE);
});

/** A condition behind a running node, a node on each of its ways, one of another mission among them, and one where both ways meet. */
const BRANCH = canvasOf('a1:running a2*>a1 a3>a2.yes a4?>a2.no a5>a3,a4 b1>a2.no,z9');

/** What is read of `BRANCH` once `change` was made to its stored node of the id `id`. */
function readBranch(id: string, change: (node: any) => void): CanvasQueue {
  const stored = JSON.parse(JSON.stringify(BRANCH));
  change(stored.nodes.find((node: any) => node.id === id));
  return readCanvasQueue(stored);
}

test('a kept condition is read back whole, with the exit each line from it leaves', async () => {
  const kept = storage();
  await keepCanvasQueue(kept, BRANCH);
  assert.deepStrictEqual(storedCanvasQueue(kept), BRANCH);
  assert.deepStrictEqual(BRANCH.nodes.map(({ exits }) => exits), [undefined, undefined, { a2: 'yes' }, { a2: 'no' }, undefined, { a2: 'no' }]);
});

test('a condition not in form is passed over, and what stands on its ways goes on waiting in a paused queue', () => {
  const breaks: ((node: any) => void)[] = [
    (node) => delete node.run.asks,
    (node) => (node.run.asks = 'tasksLeft'),
    (node) => (node.run.asks = ['openQuestions']),
    (node) => (node.waitsFor = ['a1', 'z9']),
  ];
  for (const each of breaks) {
    const read = readBranch('a2', each);
    assert.deepStrictEqual(read, { paused: true, nodes: BRANCH.nodes.filter(({ id }) => id !== 'a2') }, String(each));
    assert.deepStrictEqual(dueNodes({ ...read, paused: false }), [], 'also once the queue is resumed');
  }
});

test('a node whose exit is not in form is passed over, and only holds work back', () => {
  const breaks: ((node: any) => void)[] = [
    (node) => delete node.exits,
    (node) => (node.exits = {}),
    (node) => (node.exits = null),
    (node) => (node.exits = ['yes']),
    (node) => (node.exits = 'yes'),
    (node) => (node.exits.a2 = 'maybe'),
    (node) => (node.exits.a2 = ['yes', 'no']),
    (node) => (node.exits.z9 = 'yes'),
    (node) => ((node.waitsFor = ['a2', 'a1']), (node.exits.a1 = 'yes')),
  ];
  for (const each of breaks) {
    const read = readBranch('a3', each);
    assert.deepStrictEqual(read, { paused: true, nodes: BRANCH.nodes.filter(({ id }) => id !== 'a3') }, String(each));
    assert.deepStrictEqual(dueNodes({ ...read, paused: false }), [], 'also once the queue is resumed');
  }
});

test('an exit of a condition the queue does not hold is kept with its wait, and pauses nothing', () => {
  const queue = canvasOf('a3>a2.yes b1>a2.no');
  assert.deepStrictEqual(readCanvasQueue(JSON.parse(JSON.stringify(queue))), queue);
});

test('the outcome of a condition decided is kept, and one on any other node or not in form has that node passed over', () => {
  const queue = canvasOf('a1:done a2*:done=no>a1 a3:skipped>a2.yes a4>a2.no');
  const read = (id: string, change: (node: any) => void): CanvasQueue => {
    const stored = JSON.parse(JSON.stringify(queue));
    change(stored.nodes.find((node: any) => node.id === id));
    return readCanvasQueue(stored);
  };
  assert.deepStrictEqual(read('a2', () => {}), queue);
  for (const [id, change] of [['a1', (node: any) => (node.outcome = 'yes')], ['a2', (node: any) => (node.outcome = 'maybe')], ['a2', (node: any) => (node.state = 'waiting')]] as const) {
    assert.deepStrictEqual(read(id, change), { paused: true, nodes: queue.nodes.filter((node) => node.id !== id) }, String(change));
  }
});
