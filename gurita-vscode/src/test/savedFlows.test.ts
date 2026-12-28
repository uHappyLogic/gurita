import { test, TestContext } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { SavedFlow, readSavedFlows, savedFlowsFile, writeSavedFlows } from '../savedFlows';
import { variantStoreFile } from '../variantStore';

// The file of the saved flows, written and read in a temporary home: what it holds of a flow, and that
// a missing file and one not in form read as no flow.

const NORMAL: SavedFlow = {
  name: 'The normal flow',
  nodes: [
    { run: { kind: 'recipe', recipe: 'Promote to mission', variant: 'claude' }, place: { x: 0, y: 0 } },
    { run: { kind: 'recipe', recipe: 'Review requirements', variant: 'My "own" variant' }, place: { x: 280, y: -40.5 } },
  ],
  lines: [{ from: 0, to: 1 }],
};

/** A flow with every kind of node, a condition with a node on each exit, and one node waiting for several. */
const BRANCHED: SavedFlow = {
  name: 'Rounds',
  nodes: [
    { run: { kind: 'recipe', recipe: 'Finish mission', variant: 'codex' }, place: { x: 900, y: 0 } },
    { run: { kind: 'recipe', recipe: 'Review requirements', variant: 'claude' }, place: { x: 0, y: 0 } },
    { run: { kind: 'condition', asks: 'openQuestions' }, place: { x: 300, y: 0 } },
    { run: { kind: 'recipe', recipe: 'Approve picks and review again', variant: 'claude' }, place: { x: 600, y: -90 } },
    { run: { kind: 'autoAssign' }, place: { x: 600, y: 90 } },
  ],
  lines: [{ from: 1, to: 2 }, { from: 2, to: 3, exit: 'yes' }, { from: 2, to: 4, exit: 'no' }, { from: 3, to: 0 }, { from: 4, to: 0 }],
};

/** The saved flows' file of a temporary home, which does not hold `~/.gurita/` yet. */
function homeFile(t: TestContext): string {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-saved-flows-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  return savedFlowsFile(home);
}

/** What a file holding `text` reads as. */
function readText(t: TestContext, text: string): SavedFlow[] {
  const file = homeFile(t);
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, text);
  return readSavedFlows(file);
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'savedFlows.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('the saved flows are kept in ~/.gurita/flows.json, beside the variant store', () => {
  assert.strictEqual(savedFlowsFile('/home/someone'), '/home/someone/.gurita/flows.json');
  assert.strictEqual(savedFlowsFile('/home/someone/'), '/home/someone/.gurita/flows.json');
  assert.strictEqual(path.dirname(savedFlowsFile('/home/someone')), path.dirname(variantStoreFile('/home/someone')));
});

test('a missing file holds no flow, and reading it writes nothing', (t) => {
  const file = homeFile(t);
  assert.deepStrictEqual(readSavedFlows(file), []);
  assert.strictEqual(fs.existsSync(path.dirname(file)), false);
});

test('what is written is read back whole, in a home without ~/.gurita/ and over what the file held', (t) => {
  const file = homeFile(t);
  writeSavedFlows(file, [NORMAL, BRANCHED]);
  assert.deepStrictEqual(readSavedFlows(file), [NORMAL, BRANCHED]);
  writeSavedFlows(file, [BRANCHED]);
  assert.deepStrictEqual(readSavedFlows(file), [BRANCHED]);
  writeSavedFlows(file, []);
  assert.deepStrictEqual(readSavedFlows(file), []);
  assert.deepStrictEqual(fs.readdirSync(path.dirname(file)), ['flows.json'], 'nothing else is left beside it');
});

test('a flow is written with its nodes and lines alone, whatever else its nodes carry', (t) => {
  const file = homeFile(t);
  const extra = {
    id: 'a1',
    subject: { kind: 'mission', path: 'mission_alpha/', title: 'Alpha' },
    state: 'done',
    values: { 'answer text': 'typed', 'Short Title': 'picked' },
    alternative: 'On disk.',
    waitsFor: ['b1'],
    released: true,
  };
  const carrying = { ...NORMAL, mission: 'mission_alpha/', nodes: NORMAL.nodes.map((node) => ({ ...node, ...extra, run: { ...node.run, values: extra.values } })) };
  writeSavedFlows(file, [carrying]);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { flows: [NORMAL] });
});

test('what a stored flow holds beyond its form is not read', (t) => {
  const stored: any = JSON.parse(JSON.stringify({ flows: [NORMAL] }));
  stored.flows[0].mission = 'mission_alpha/';
  stored.flows[0].nodes[0].values = { 'answer text': 'typed' };
  stored.flows[0].lines[0].id = 'a1';
  assert.deepStrictEqual(readText(t, JSON.stringify(stored)), [NORMAL]);
});

test('a file not in form reads as no flow', (t) => {
  for (const text of ['', '{', 'null', '3', '"flows"', '[]', '{}', '{"flows":null}', '{"flows":{}}', JSON.stringify([NORMAL])]) {
    assert.deepStrictEqual(readText(t, text), [], text);
  }
});

test('a flow not in form is passed over by itself', (t) => {
  const breaks: ((flow: any) => void)[] = [
    (flow) => delete flow.name,
    (flow) => (flow.name = '  '),
    (flow) => delete flow.nodes,
    (flow) => ((flow.nodes = []), (flow.lines = [])),
    (flow) => (flow.nodes[1] = null),
    (flow) => delete flow.nodes[1].run,
    (flow) => (flow.nodes[1].run.kind = 'other'),
    (flow) => delete flow.nodes[1].run.variant,
    (flow) => (flow.nodes[2].run.asks = 'tasksLeft'),
    (flow) => delete flow.nodes[1].place,
    (flow) => (flow.nodes[1].place.x = '0'),
    (flow) => delete flow.lines,
    (flow) => (flow.lines[0] = null),
    (flow) => (flow.lines[0].from = 5),
    (flow) => (flow.lines[0].from = -1),
    (flow) => (flow.lines[0].to = 1.5),
    (flow) => (flow.lines[0].to = '2'),
    (flow) => (flow.lines[0].exit = 'yes'),
    (flow) => delete flow.lines[1].exit,
    (flow) => (flow.lines[1].exit = 'maybe'),
    // A node on both outcomes of a condition, and a second way into one.
    (flow) => flow.lines.push({ from: 2, to: 3, exit: 'no' }),
    (flow) => (flow.nodes.push(flow.nodes[1]), flow.lines.push({ from: 5, to: 2 })),
    // Two lines joining the same nodes.
    (flow) => flow.lines.push({ from: 1, to: 2 }),
    (flow) => flow.lines.push({ from: 3, to: 0 }),
    // Circles: a node behind itself, and one that nothing else leads into.
    (flow) => flow.lines.push({ from: 0, to: 0 }),
    (flow) => flow.lines.push({ from: 0, to: 1 }),
  ];
  for (const each of breaks) {
    const broken = JSON.parse(JSON.stringify(BRANCHED));
    each(broken);
    assert.deepStrictEqual(readText(t, JSON.stringify({ flows: [broken, NORMAL] })), [NORMAL], String(each));
  }
});

test('of two flows of one name the first is read', (t) => {
  assert.deepStrictEqual(readText(t, JSON.stringify({ flows: [NORMAL, { ...BRANCHED, name: NORMAL.name }] })), [NORMAL]);
});

test('a file that is there but cannot be read is an error, never no flow', (t) => {
  const file = homeFile(t);
  fs.mkdirSync(file, { recursive: true });
  assert.throws(() => readSavedFlows(file), { code: 'EISDIR' });
});
