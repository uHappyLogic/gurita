import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ACTION_STATES, EMPTY_QUEUE, QUEUE_KEY, Queue, asRunning, inState, keepQueue, newQueueId, notStarted, passedOver, placeOf, readQueue, storedQueue } from '../queue';

// The run queue's model and its store in `workspaceState`: a kept queue read back whole, and a
// stored value not in form passed over, so that what is lost of it can only hold work back.

/** A queue holding every state, both kinds of row and of run, typed values, and a wait between two rows. */
const QUEUE: Queue = {
  paused: true,
  rows: [
    {
      id: 'row-alpha',
      kind: 'mission',
      path: 'pkg/mission_alpha/',
      title: 'Alpha',
      actions: [
        { id: 'a1', state: 'done', run: { kind: 'recipe', recipe: 'Review requirements', variant: 'claude' }, values: {}, ranIn: 'codex' },
        { id: 'a2', state: 'skipped', run: { kind: 'recipe', recipe: 'Approve picks and review again', variant: 'claude' }, values: {}, note: 'Its mission is already finished' },
        {
          id: 'a5',
          state: 'notRecorded',
          run: { kind: 'recipe', recipe: 'answer-open-question-with-alternative', variant: 'default' },
          values: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' },
          alternative: 'On disk.',
          note: 'Its question is not open any more',
        },
        { id: 'a3', state: 'running', run: { kind: 'autoAssign' }, values: {} },
        { id: 'a4', state: 'waiting', run: { kind: 'recipe', recipe: 'Finish mission', variant: 'codex' }, values: {} },
      ],
    },
    {
      id: 'row-beta',
      kind: 'idea',
      path: 'ideas/beta/',
      title: 'Beta',
      told: true,
      actions: [
        {
          id: 'b1',
          state: 'stopped',
          end: { line: 1, total: 2, skill: 'discuss-mission-idea-open-question' },
          run: { kind: 'recipe', recipe: 'discuss-mission-idea-open-question-with-input', variant: 'default' },
          values: { 'Short Title': "The author's `pick`", 'idea input': 'First line\n\n  "second" $HOME line\n' },
        },
        {
          id: 'b2',
          state: 'waiting',
          run: { kind: 'recipe', recipe: 'promote-mission-idea-to-delivery', variant: 'default' },
          values: { note: '' },
          waitsFor: 'a4',
        },
      ],
    },
    { id: 'row-gamma', kind: 'mission', path: 'mission_gamma/', title: '', idea: 'ideas/gamma/', actions: [] },
  ],
};

/** A `workspaceState` stand-in, keeping what a reload would bring back: the JSON of each value. */
function storage(initial?: unknown): { get(key: string): unknown; update(key: string, value: unknown): Promise<void>; keys(): string[] } {
  const values = new Map<string, string>(initial === undefined ? [] : [[QUEUE_KEY, JSON.stringify(initial)]]);
  return {
    get: (key) => {
      const text = values.get(key);
      return text === undefined ? undefined : JSON.parse(text);
    },
    update: (key, value) => {
      values.set(key, JSON.stringify(value));
      return Promise.resolve();
    },
    keys: () => [...values.keys()],
  };
}

/** `QUEUE` as a stored value, changed by `change` before it is read. */
function changed(change: (stored: any) => void): Queue {
  const stored = JSON.parse(JSON.stringify(QUEUE));
  change(stored);
  return readQueue(stored);
}

const paths = (queue: Queue): string[] => queue.rows.map((row) => row.path);

test('the module imports nothing from vscode and touches no file', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'queue.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
  assert.doesNotMatch(source, /['"](?:node:)?(?:fs|os|child_process)(?:\/promises)?['"]/);
});

test('a kept queue is read back whole, under the one key of its own', async () => {
  const kept = storage();
  await keepQueue(kept, QUEUE);
  assert.deepStrictEqual(kept.keys(), ['gurita.queue']);
  assert.deepStrictEqual(storedQueue(kept), QUEUE);
  assert.deepStrictEqual(new Set(QUEUE.rows.flatMap((row) => row.actions.map((action) => action.state))), new Set(ACTION_STATES));
});

test('a queue kept over another replaces it whole, and stands as soon as the call is made', () => {
  const kept = storage(QUEUE);
  const next: Queue = { paused: false, rows: [QUEUE.rows[1]] };
  void keepQueue(kept, next);
  assert.deepStrictEqual(storedQueue(kept), next);
});

test('with nothing stored, or a value that is no queue, the queue is empty and not paused', () => {
  assert.deepStrictEqual(storedQueue(storage()), { paused: false, rows: [] });
  for (const value of [undefined, null, 'queue', 7, [], [QUEUE], {}, { paused: true }, { paused: false, rows: {} }]) {
    assert.deepStrictEqual(readQueue(value), EMPTY_QUEUE);
  }
});

test('a row not in form is passed over, and every other row is kept as it stands', () => {
  const breaks: ((row: any) => void)[] = [
    (row) => delete row.id,
    (row) => (row.id = ' '),
    (row) => (row.kind = 'task'),
    (row) => (row.path = ''),
    (row) => delete row.title,
    (row) => (row.actions = {}),
    (row) => (row.idea = ''),
    (row) => Object.assign(row, { kind: 'idea', idea: 'ideas/alpha/' }),
  ];
  for (const each of breaks) {
    assert.deepStrictEqual(changed((stored) => each(stored.rows[0])), { paused: true, rows: [QUEUE.rows[1], QUEUE.rows[2]] }, String(each));
  }
  assert.deepStrictEqual(changed((stored) => stored.rows.splice(1, 0, null, 'row', [])), QUEUE);
});

test('a row holding an action not in form is passed over whole, so nothing behind that action moves up', () => {
  const breaks: ((action: any, row: any) => void)[] = [
    (_, row) => (row.actions[0] = null),
    (action) => delete action.id,
    (action) => (action.state = 'paused'),
    (action) => delete action.state,
    (action) => delete action.run,
    (action) => (action.run = { kind: 'chain' }),
    (action) => delete action.run.recipe,
    (action) => (action.run.variant = 3),
    (action) => delete action.values,
    (action) => (action.values = ['text']),
    (action) => (action.values = { 'answer text': 4 }),
    (action) => (action.waitsFor = null),
    (action) => (action.waitsFor = ''),
    (action) => (action.end = 'line 2'),
    (action) => (action.end = { line: 3, total: 2 }),
    (action) => (action.end = { line: 1 }),
    (action) => (action.end = { skill: '' }),
    (action) => (action.note = ''),
    (action) => (action.ranIn = ''),
    (action) => (action.alternative = ''),
  ];
  for (const each of breaks) {
    assert.deepStrictEqual(paths(changed((stored) => each(stored.rows[0].actions[0], stored.rows[0]))), ['ideas/beta/', 'mission_gamma/'], String(each));
  }
});

test('a wait on an action the queue does not hold is kept, whether that action was removed or its row passed over', () => {
  const removed = changed((stored) => stored.rows[0].actions.pop());
  assert.strictEqual(removed.rows[1].actions[1].waitsFor, 'a4');
  const passedOver = changed((stored) => (stored.rows[0].kind = 'task'));
  assert.strictEqual(passedOver.rows[0].actions[1].waitsFor, 'a4');
});

test('a wait on an action of its own row, the action itself included, is not in form', () => {
  assert.deepStrictEqual(paths(changed((stored) => (stored.rows[0].actions[3].waitsFor = 'a1'))), ['ideas/beta/', 'mission_gamma/']);
  assert.deepStrictEqual(paths(changed((stored) => (stored.rows[0].actions[3].waitsFor = 'a4'))), ['ideas/beta/', 'mission_gamma/']);
});

test('of rows sharing an id, an idea or mission, or an action, the first is kept', () => {
  assert.deepStrictEqual(paths(changed((stored) => (stored.rows[2].id = 'row-alpha'))), ['pkg/mission_alpha/', 'ideas/beta/']);
  assert.deepStrictEqual(changed((stored) => (stored.rows[2].path = 'pkg/mission_alpha/')).rows, QUEUE.rows.slice(0, 2));
  assert.deepStrictEqual(paths(changed((stored) => (stored.rows[1].actions[0].id = 'a1'))), ['pkg/mission_alpha/', 'mission_gamma/']);
  assert.deepStrictEqual(paths(changed((stored) => (stored.rows[0].actions[1].id = 'a1'))), ['ideas/beta/', 'mission_gamma/']);
});

test('a pause not in form reads as paused, so nothing starts from it', () => {
  assert.strictEqual(changed((stored) => (stored.paused = false)).paused, false);
  assert.strictEqual(changed((stored) => delete stored.paused).paused, true);
  assert.strictEqual(changed((stored) => (stored.paused = 'no')).paused, true);
});

test('a field the form does not know is left out, and a value named __proto__ is kept as a value', () => {
  assert.deepStrictEqual(
    changed((stored) => {
      stored.version = 9;
      stored.rows[0].colour = 'red';
      stored.rows[0].actions[0].clock = 12;
      stored.rows[0].actions[0].run.lines = ['claude'];
    }),
    QUEUE,
  );
  const values = JSON.parse('{"__proto__": "text"}');
  const read = changed((stored) => (stored.rows[0].actions[0].values = values));
  assert.deepStrictEqual(Object.entries(read.rows[0].actions[0].values), [['__proto__', 'text']]);
});

test('each new id differs from every other', () => {
  const ids = Array.from({ length: 100 }, newQueueId);
  assert.strictEqual(new Set(ids).size, 100);
  assert.ok(ids.every((id) => id.trim() !== ''));
});

test('the variant an action ran in instead of its own is kept through its end, and left behind once it waits again', () => {
  const noted = (queue: Queue) => placeOf(queue, 'a4')?.action.ranIn;
  const running = asRunning(QUEUE, 'a4', 'claude');
  assert.deepStrictEqual([placeOf(running, 'a4')?.action.state, noted(running)], ['running', 'claude']);
  assert.strictEqual(noted(inState(running, 'a4', 'stopped', { line: 1, total: 2 })), 'claude');
  assert.strictEqual(noted(inState(running, 'a4', 'waiting')), undefined);
  assert.strictEqual(placeOf(inState(passedOver(QUEUE, 'a4', 'Gone'), 'a4', 'done'), 'a4')?.action.note, undefined, 'nor does the note of an earlier state stay');
  assert.deepStrictEqual(asRunning(QUEUE, 'a4'), inState(QUEUE, 'a4', 'running'), 'none is noted where its own ran');
});

test('a note of what was told of a row that is not in form is dropped, and its row is read', () => {
  const read = changed((stored) => (stored.rows[1].told = 'yes'));
  assert.deepStrictEqual([paths(read), read.rows[1].told], [paths(QUEUE), undefined]);
});

test('an action no run began for is stopped with the reason as its note', () => {
  const { action } = placeOf(notStarted(QUEUE, 'a3', 'No task remains'), 'a3')!;
  assert.deepStrictEqual([action.state, action.note], ['stopped', 'No task remains']);
});
