import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CanvasChange, addNode, changeCondition, changeSelected, changeText, changeVariant, clearDone, countAsDone, dismissNode, moveNode, removeNode } from '../canvasChanges';
import { cutLine, drawLine, startFlow } from '../canvasLines';
import { CONDITION_NOTE, CanvasFacts, NOT_OFFERED, NOT_OPEN, PostedNode, StandingValues, canvasRefusalText, postedCanvas, postedSavedFlows } from '../canvasPosted';
import { ACTION_STATES, CanvasNode, CanvasQueue } from '../canvasQueue';
import { SUBJECT_LENGTH } from '../canvasWords';
import { parseShippedRecipes } from '../recipes';
import { canvasOf, node } from './shortCanvas';

// What the canvas's page is posted of a queue: its nodes, its lines, and its flows, and the words of a refused change.

const LINES = ['claude -p "/gurita:review-mission-requirements --mission <path>"', 'claude -p "/gurita:recommend-all-open-questions --mission <path>"'];

const RECIPES = parseShippedRecipes(['## Recipes', '', '### Review requirements', '', '#### quick', '', '```', ...LINES, '```', ''].join('\n'), 'recipes.md');

const FACTS: CanvasFacts = { recipes: RECIPES, run: () => undefined, held: () => undefined, finished: () => false, disabled: [], standing: () => undefined };

const REVIEW: CanvasNode['run'] = { kind: 'recipe', recipe: 'Review requirements', variant: 'quick' };

/** The node of the short form `text` with `changes`, a review where they do not say otherwise, as a canvas holding it alone posts it. */
function posted(text: string, changes: Partial<CanvasNode> = {}, facts: CanvasFacts = FACTS): PostedNode {
  return postedCanvas({ paused: false, nodes: [{ ...node(text), run: REVIEW, ...changes }] }, facts).nodes[0];
}

/** The nodes of the short form `text`, by id, as the canvas posts them. */
function nodesOf(text: string, facts: CanvasFacts = FACTS): Record<string, PostedNode> {
  return Object.fromEntries(postedCanvas(canvasOf(text), facts).nodes.map((each) => [each.id, each]));
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'canvasPosted.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a canvas holding nothing is posted with no node, line, or flow, and its pause is told', () => {
  const empty = { clearable: false, nodes: [], lines: [], flows: [] };
  assert.deepStrictEqual(postedCanvas(canvasOf(''), FACTS), { paused: false, ...empty });
  assert.deepStrictEqual(postedCanvas({ paused: true, nodes: [] }, FACTS), { paused: true, ...empty });
});

test('a node is posted with its place, its idea or mission, its name, its state, its subject, its line, and its hover text', () => {
  const answer = posted('a1', { place: { x: -20, y: 35.5 }, values: { 'Short Title': 'Which cache', 'Alternative Id': 'B' } });
  assert.deepStrictEqual(answer, {
    id: 'a1',
    place: { x: -20, y: 35.5 },
    kind: 'mission',
    path: 'mission_a/',
    title: 'Mission a',
    name: 'Review requirements',
    state: 'waiting',
    subject: 'B: Which cache',
    line: 'quick',
    hover: ['Review requirements\nMission a\nQuestion: Which cache\nAlternative: B', ['Variant: quick', ...LINES].join('\n')].join('\n\n'),
    settings: [
      { label: 'Mission', text: 'Mission a\nmission_a/' },
      { label: 'Variant', text: 'quick' },
      { label: 'Runs', text: LINES.join('\n'), code: true },
      { label: 'Question', text: 'Which cache' },
      { label: 'Alternative', text: 'B' },
    ],
  });
});

/** The fields of the settings of the node of the short form `text` with `changes`, by their labels. */
function fieldsOf(text: string, changes: Partial<CanvasNode> = {}, facts: CanvasFacts = FACTS) {
  return Object.fromEntries(posted(text, changes, facts).settings.map(({ label, ...field }) => [label, field]));
}

test('the settings of a node hold everything it holds, whole, in every state, and only those of a waiting one can be changed', () => {
  const text = ` First  line\n\n${'long '.repeat(40)}end`;
  const says = 'On disk. '.repeat(20);
  const changes: Partial<CanvasNode> = {
    subject: { kind: 'mission', path: 'mission_a/', title: '', idea: 'ideas/a/' },
    run: { kind: 'recipe', recipe: 'answer-open-question', variant: 'quick' },
    values: { 'Short Title': 'Which cache', 'answer text': text },
    alternative: says,
  };
  const standing = () => [{ values: { 'Short Title': 'Which cache' } }, { values: { 'Short Title': 'Which name' } }];
  for (const state of ACTION_STATES) {
    const fields = fieldsOf(`a1:${state}`, { ...changes, ranIn: 'other' }, { ...FACTS, standing });
    assert.deepStrictEqual(Object.entries(fields).map(([label, field]) => [label, field.text]), [
      ['Mission', 'mission_a/'],
      ['Made of the idea', 'ideas/a/'],
      ['Recipe', 'answer-open-question'],
      ['Variant', 'quick'],
      ['Ran in', 'other'],
      ['Runs', 'The recipes hold no such variant now.'],
      ['Question', 'Which cache'],
      ['What it says', says],
      ['Text', text],
    ], state);
    assert.strictEqual(Object.values(fields).some(({ change, edits, note }) => change !== undefined || edits !== undefined || note !== undefined), state === 'waiting', state);
  }
  assert.strictEqual(fieldsOf('a1', { values: { note: '' } }).Text.text, '', 'a text left empty can be edited too');
  assert.deepStrictEqual(Object.keys(fieldsOf('a1', { run: { kind: 'autoAssign' } })), ['Mission'], 'Auto-assign has no variant');
  assert.strictEqual(posted('a1:stopped', { note: 'Cut off' }).told, 'Cut off');
  assert.strictEqual(posted('a1').told, undefined);
  assert.strictEqual(posted('a1', {}, { ...FACTS, held: () => 'Its mission was removed' }).told, 'Its mission was removed');
});

test('the settings of a waiting node tell what it waits for and what it comes after', () => {
  const settings = (of: string, id: string) => Object.fromEntries(nodesOf(of)[id].settings.map(({ label, text }) => [label, text]));
  const waits = settings('a1:done b1:running a2>a1,b1,z9', 'a2');
  assert.deepStrictEqual([waits['Waits for'], waits['Comes after']], ['the running Recipe b1 of Mission b\nan action no longer in the queue', 'Recipe a1 of Mission a']);
  const over = settings('a1:done a2:done>a1', 'a2');
  assert.deepStrictEqual([over['Waits for'], over['Comes after']], [undefined, 'Recipe a1 of Mission a']);
});

test('the variants the queue offers for the recipe now can be picked, those for Claude Desktop and on a disabled harness left out, and a kept one that is none of them is said to be', () => {
  const recipes = parseShippedRecipes(['## Recipes', '', '### Review requirements', '', ...[['quick', LINES[0]], ['codex', "codex exec '$gurita:review-mission-requirements --mission <path>'"], ['desk', 'claude-desktop "/gurita:review-mission-requirements --mission <path>"; # interactive']].flatMap(([name, line]) => [`#### ${name}`, '', '```', line, '```', ''])].join('\n'), 'recipes.md');
  const facts = { ...FACTS, recipes };
  assert.deepStrictEqual(fieldsOf('a1', {}, facts).Variant, { text: 'quick', change: { asks: 'changeVariant', choices: [{ label: 'quick', value: 'quick', chosen: true }, { label: 'codex', value: 'codex' }] } });
  assert.deepStrictEqual(fieldsOf('a1', {}, { ...facts, disabled: ['codex'] }).Variant, { text: 'quick' }, 'with nothing else to pick it is only shown');
  const gone = fieldsOf('a1', { run: { ...REVIEW, variant: 'gone' } as CanvasNode['run'] }, facts).Variant;
  assert.deepStrictEqual([gone.note, gone.change?.choices.map(({ label, chosen }) => [label, chosen])], [NOT_OFFERED, [['gone', true], ['quick', undefined], ['codex', undefined]]]);
  assert.deepStrictEqual(fieldsOf('a1', {}, { ...facts, recipes: undefined }).Variant, { text: 'quick' }, 'recipes that cannot be read offer nothing and blame no variant');
});

test('what a node is queued on can be picked anew among what stands open, an alternative only together with its question', () => {
  const at = (title: string, id: string, more: Partial<StandingValues> = {}): StandingValues => ({ values: { 'Short Title': title, 'Alternative Id': id }, ...more });
  const open = [at('Which cache', 'A1', { says: 'In memory.' }), at('Which cache', 'A2', { says: 'On disk.', recommended: true }), at('Which name', 'A1')];
  const chosen = { values: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' }, alternative: 'On disk.' };
  const { Question, Alternative } = fieldsOf('a1', chosen, { ...FACTS, standing: () => open });
  assert.deepStrictEqual(Question, { text: 'Which cache' });
  assert.deepStrictEqual(Alternative.change, {
    asks: 'changeSelected',
    choices: [
      { label: 'A1: In memory.', group: 'Which cache', value: open[0].values },
      { label: 'A2: On disk. (recommended)', group: 'Which cache', value: open[1].values, chosen: true },
      { label: 'A1', group: 'Which name', value: open[2].values },
    ],
  });
  const gone = fieldsOf('a1', chosen, { ...FACTS, standing: () => [open[2]] }).Alternative;
  assert.deepStrictEqual([gone.note, gone.change?.choices.map((each) => [each.label, each.group, each.chosen])], [NOT_OPEN, [['A2: On disk.', 'Which cache', true], ['A1', 'Which name', undefined]]]);
  assert.deepStrictEqual(fieldsOf('a1', chosen, { ...FACTS, standing: () => [] }).Alternative, { text: 'A2', note: NOT_OPEN });
  assert.deepStrictEqual(fieldsOf('a1', chosen, { ...FACTS, standing: () => 'It could not be read.' }).Alternative, { text: 'A2', note: 'It could not be read.' });
  assert.deepStrictEqual(fieldsOf('a1', { values: { 'Decision Identifier': 'Page order' } }, { ...FACTS, standing: () => [{ values: { 'Decision Identifier': 'Page order' } }] }).Decision, { text: 'Page order' });
});

test('nodes are posted in the order they were added in, each in its state, and only a waiting one the user has not started as laid out', () => {
  const { nodes } = postedCanvas(canvasOf('a1:done a2:running b1? a3 c1:stopped? c2:skipped c3:notRecorded'), FACTS);
  assert.deepStrictEqual(nodes.map(({ id, state }) => `${id}:${state}`), ['a1:done', 'a2:running', 'b1:waiting', 'a3:waiting', 'c1:stopped', 'c2:skipped', 'c3:notRecorded']);
  assert.deepStrictEqual(nodes.filter(({ laidOut }) => laidOut).map(({ id }) => id), ['b1']);
});

test("a node carries the title noted for its idea or mission, or its path with none noted, and its action's name as the buttons do", () => {
  const idea = posted('a1', { subject: { kind: 'idea', path: 'ideas/b/', title: ' ' }, run: { kind: 'recipe', recipe: 'promote-mission-idea-to-delivery', variant: 'default' } });
  assert.deepStrictEqual([idea.kind, idea.path, idea.title, idea.name], ['idea', 'ideas/b/', 'ideas/b/', 'Promote to mission']);
  const long = 'A title far longer than a node is wide '.repeat(5).trim();
  const titled = posted('a1', { subject: { kind: 'mission', path: 'mission_a/', title: long }, run: { kind: 'autoAssign' } });
  assert.deepStrictEqual([titled.title, titled.name, titled.line], [long, 'Auto-assign', undefined]);
  assert.strictEqual(titled.hover, `Auto-assign\n${long}`);
});

test('a typed text is shortened to one line as the subject and stands whole in the hover text', () => {
  const text = ` First  line\n\n${'long '.repeat(40)}end`;
  const typed = posted('a1', { values: { 'issue description': text } });
  assert.ok(typed.subject?.startsWith('First line long') && typed.subject.endsWith('…') && typed.subject.length <= SUBJECT_LENGTH, typed.subject);
  assert.ok(typed.hover.endsWith(`\n\n${text}`), typed.hover);
  assert.strictEqual('subject' in posted('a1'), false);
});

test('the line following the state tells how a node ended, and the variant that ran in place of the chosen one', () => {
  assert.strictEqual(posted('a1:done').line, 'Finished');
  assert.strictEqual(posted('a1:done', { run: { ...REVIEW, variant: 'chosen' } as CanvasNode['run'], ranIn: 'quick' }).line, 'Finished · in quick instead of chosen');
  const stopped = posted('a1:stopped', { end: { line: 2, total: 4, skill: 'derive-tasks' } });
  assert.strictEqual(stopped.line, 'On line 2 of 4: derive-tasks');
  assert.match(stopped.hover, /^Review requirements\nMission a\nOn line 2 of 4: derive-tasks\n\n/);
  assert.strictEqual(posted('a1:stopped', { note: 'Cut off' }).line, 'Cut off');
  assert.strictEqual(posted('a1:skipped', { note: 'Its mission is already finished' }).line, 'Its mission is already finished');
  assert.strictEqual(posted('a1:notRecorded', { note: 'Its question is gone' }).line, 'Its question is gone');
});

test("a running node alone carries its run's start, the task in flight, and that a task waits for the user", () => {
  const facts: CanvasFacts = { ...FACTS, run: ({ path: at }) => (at === 'mission_a/' ? { started: 500, task: 'Build It', waits: true } : undefined) };
  const { a1, a2, b1 } = nodesOf('a1:running a2 b1:running', facts);
  assert.deepStrictEqual([a1.state, a1.started, a1.line, a1.waitsForUser], ['running', 500, 'Build It', true]);
  for (const other of [a2, b1]) {
    assert.deepStrictEqual(['started' in other, 'waitsForUser' in other], [false, false], other.id);
  }
  assert.strictEqual('waitsForUser' in posted('a1:running', {}, { ...FACTS, run: () => ({ started: 500 }) }), false);
});

test('a node whose mission is finished says so, in whatever state it is, and no other one does', () => {
  const nodes = nodesOf('a1:done a2:stopped b1:done', { ...FACTS, finished: ({ path: at }) => at === 'mission_a/' });
  assert.deepStrictEqual(Object.values(nodes).map(({ id, finished }) => [id, finished]), [['a1', true], ['a2', true], ['b1', undefined]]);
});

test('a waiting node tells what keeps it from starting in the place of its variant: the cause the engine holds it for, or a node removed since', () => {
  const facts: CanvasFacts = { ...FACTS, held: () => 'Its mission was removed' };
  const held = posted('a1', {}, facts);
  assert.strictEqual(held.line, 'Its mission was removed');
  assert.match(held.hover, /^Review requirements\nMission a\nIts mission was removed\n\nVariant: quick\n/);
  assert.strictEqual(posted('a1:done', {}, facts).line, 'Finished');
  const behind = posted('a1>b9');
  assert.strictEqual(behind.line, 'An action it waits for is no longer in the queue');
  assert.ok(behind.hover.endsWith('\n\nWaits for an action no longer in the queue'), behind.hover);
  assert.strictEqual(posted('a1:done>b9').line, 'Finished');
});

test('the hover text of a waiting node names everything it still waits for, and no other one names any', () => {
  const wait = ({ hover }: PostedNode) => /Waits for .*$/.exec(hover)?.[0];
  const { a1, a2, a3, a4, c1 } = nodesOf('a1:done a2:running>a1 b1:stopped a3>a1,a2,b1 a4?>a1 c1');
  assert.deepStrictEqual([wait(a1), wait(a2), wait(c1)], [undefined, undefined, undefined]);
  assert.strictEqual(wait(a3), 'Waits for the running Recipe a2 and the stopped Recipe b1 of Mission b');
  assert.strictEqual(wait(a4), 'Waits for the running Recipe a2 and its flow to be started');
  assert.strictEqual(wait(postedCanvas({ ...canvasOf('c1'), paused: true }, FACTS).nodes[0]), 'Waits for the queue to be resumed');
});

test('the hover text says where the recipes hold the variant no more or could not be read', () => {
  assert.match(nodesOf('a1').a1.hover, /Variant: claude\nThe recipes hold no such variant now\./);
  assert.match(posted('a1', {}, { ...FACTS, recipes: undefined }).hover, /Variant: quick\nIts lines could not be read\./);
});

test('every wait is one line between its two nodes, and how far the work has come along it follows from the node it leads from', () => {
  const lines = (text: string) => postedCanvas(canvasOf(text), FACTS).lines.map(({ from, to, progress }) => `${from}>${to}:${progress}`);
  assert.deepStrictEqual(lines('a1:done a2:running>a1 b1>a1,a2'), ['a1>a2:done', 'a1>b1:done', 'a2>b1:running']);
  const progress = ACTION_STATES.map((state) => lines(`a1:${state} a2>a1`)[0].split(':')[1]);
  assert.deepStrictEqual(progress, ['waiting', 'running', 'done', 'stopped', 'passedOver', 'passedOver']);
  assert.deepStrictEqual(lines('a1 a2:skipped>a1'), ['a1>a2:waiting'], 'no work came along it, though the node it leads to is over');
  assert.deepStrictEqual(lines('a1>b9'), ['b9>a1:gone'], 'a wait on a removed node stays a line, since the user has to cut it');
  assert.deepStrictEqual(lines('a1 a2'), []);
});

test('each node stands in one flow, told by its lines in either direction, and a flow says whether it holds a node still to be started', () => {
  const flows = (text: string) => postedCanvas(canvasOf(text), FACTS).flows.map(({ nodes, toStart }) => `${nodes.join(',')}${toStart ? '?' : ''}`);
  assert.deepStrictEqual(flows('a1:done b1? a2>a1 c1 b2?>c1 a3?>a2 d1:running'), ['a1,a2,a3?', 'b1?', 'c1,b2?', 'd1']);
  assert.deepStrictEqual(flows('a1:stopped? a2:done?>a1'), ['a1,a2'], 'only a waiting node is still to be started');
  assert.deepStrictEqual(flows('a1>c9 b1>c9'), ['a1', 'b1'], 'one same removed node joins nothing');
});

test('there is something to clear only where a node is done or was skipped, not where one was not recorded', () => {
  const clearable = (text: string) => postedCanvas(canvasOf(text), FACTS).clearable;
  assert.deepStrictEqual([clearable('a1:done a2'), clearable('a1:skipped')], [true, true]);
  assert.deepStrictEqual([clearable('a1 a2:running'), clearable('a1:stopped'), clearable('a1:notRecorded')], [false, false, false]);
});

/** The words `change` of `queue` is refused with. */
function told(queue: CanvasQueue, change: CanvasChange): string {
  assert.ok('refusal' in change, 'the change was not refused');
  return canvasRefusalText(queue, change.refusal, 'gone');
}

test('each refused change is told in words of its own', () => {
  const queue = canvasOf('a1:running a2>a1 a3');
  const { subject, run, values } = queue.nodes[0];
  const words = [
    [told(queue, removeNode(queue, 'z9')), 'gone'],
    [told(queue, removeNode(queue, 'a1')), 'the action is not waiting any more.'],
    [told(queue, countAsDone(queue, 'a2')), 'the action is not stopped any more.'],
    [told(queue, dismissNode(queue, 'a2')), 'the action is not marked as not recorded.'],
    [told(queue, clearDone(queue)), 'nothing there is done.'],
    [told(queue, moveNode(queue, 'a2', { x: NaN, y: 0 })), 'the canvas has no such place.'],
    [told(queue, addNode(queue, { id: 'a4', subject, run, values }, { x: 0, y: Infinity })), 'the canvas has no such place.'],
    [told(queue, changeVariant(queue, 'a2', ' ')), 'the action runs in no such variant.'],
    [told(queue, changeCondition(queue, 'a2', 'openQuestions')), 'there is no such condition to ask.'],
    [told(queue, changeText(queue, 'a2', 'note', 'text')), 'the action holds no such value.'],
    [told(queue, changeSelected(queue, 'a2', { 'Short Title': 'T' })), 'the action holds no such value.'],
    [told(queue, drawLine(queue, 'a1', 'a2')), 'the line stands already.'],
    [told(queue, cutLine(queue, 'a1', 'a3')), 'the line does not stand any more.'],
    [told(queue, startFlow(queue, 'a3')), 'its flow holds no action still to be started.'],
  ];
  words.forEach(([text, expected]) => assert.strictEqual(text, expected));
  const branch = canvasOf('a1* a2>a1.yes a3*>a2 a4');
  assert.strictEqual(told(branch, drawLine(branch, 'a1', 'a2', 'no')), 'the action follows on the other outcome of that condition already.');
  assert.strictEqual(told(branch, drawLine(branch, 'a1', 'a4')), 'a line from a condition leaves the exit of one of its outcomes, and a line from an action has none to name.');
  assert.strictEqual(told(branch, drawLine(branch, 'a4', 'a3')), 'a condition has one way in, and a line leads to this one already.');
  const over = canvasOf('a1*:done=yes a2');
  assert.strictEqual(told(over, drawLine(over, 'a1', 'a2', 'no')), 'the condition did not go that way, so nothing can follow there any more.');
});

test('a line that would close a circle is refused with every node of it named beside its idea or mission', () => {
  const queue = canvasOf('a1 b1>a1 a2>b1');
  assert.strictEqual(
    told(queue, drawLine(queue, 'a2', 'a1')),
    'the line would lead back. Recipe a2 of Mission a waits for Recipe b1 of Mission b, Recipe b1 of Mission b for Recipe a1 of Mission a, and Recipe a1 of Mission a would wait for Recipe a2 of Mission a.',
  );
  assert.strictEqual(told(queue, drawLine(queue, 'b1', 'b1')), 'the line would lead back. Recipe b1 of Mission b would wait for itself.');
});

test('the nodes of a circle told by the same words are told apart by the order they were added in, and those a subject tells apart are not', () => {
  const plain = canvasOf('a1 a2>a1');
  const alike: CanvasQueue = { ...plain, nodes: plain.nodes.map((each) => ({ ...each, run: REVIEW })) };
  assert.strictEqual(
    told(alike, drawLine(alike, 'a2', 'a1')),
    'the line would lead back. Review requirements (number 2 added) of Mission a waits for Review requirements (number 1 added) of Mission a, ' +
      'and Review requirements (number 1 added) of Mission a would wait for Review requirements (number 2 added) of Mission a.',
  );
  const answers: CanvasQueue = { ...alike, nodes: alike.nodes.map((each) => ({ ...each, values: { 'Short Title': `Question ${each.id}` } })) };
  assert.match(told(answers, drawLine(answers, 'a2', 'a1')), /Review requirements \(Question a2\) of Mission a waits for Review requirements \(Question a1\) of Mission a,/);
});

test('a condition is posted by what it asks, with no variant, and a node following it tells on which outcome', () => {
  const nodes = nodesOf('a1:done a2*>a1 a3>a2.yes a4>a2.no,z9.yes');
  assert.deepStrictEqual([nodes.a2.name, nodes.a2.line, nodes.a2.hover], ['Open questions left?', undefined, 'Open questions left?\nMission a']);
  assert.deepStrictEqual(nodes.a2.settings, [
    { label: 'Mission', text: 'Mission a\nmission_a/' },
    { label: 'Condition', text: 'Open questions left?', change: { asks: 'changeCondition', choices: [{ label: 'Open questions left?', value: 'openQuestions', chosen: true }] }, note: CONDITION_NOTE },
    { label: 'Comes after', text: 'Recipe a1 of Mission a' },
  ]);
  const follows = (id: string) => nodes[id].settings.filter(({ label }) => label === 'Follows on').map(({ text }) => text);
  assert.deepStrictEqual([follows('a1'), follows('a3'), follows('a4')], [[], ['Yes at Open questions left? of Mission a'], ['No at Open questions left? of Mission a']]);
});

test('a condition decided is posted with the outcome it had', () => {
  const nodes = nodesOf('a2*:done=no b2*:done=yes');
  assert.deepStrictEqual([nodes.a2.line, nodes.a2.told, nodes.b2.line], ['No', 'No', 'Yes']);
  assert.deepStrictEqual(nodes.a2.settings[1], { label: 'Condition', text: 'Open questions left?' }, 'nothing else can be asked by it any more');
});

test('a condition alone is posted with its two exits, one closed once no line can leave it, and a line from it with the exit it leaves, work having come by the one taken alone', () => {
  const posted = (text: string) => {
    const { nodes, lines } = postedCanvas(canvasOf(text), FACTS);
    const [action, condition] = nodes;
    assert.strictEqual('exits' in action, false);
    return [condition.exits?.map(({ outcome, words, closed }) => `${outcome}:${words}${closed ? ':closed' : ''}`), lines.map(({ from, to, exit, progress }) => `${from}>${to}${exit === undefined ? '' : `.${exit}`}:${progress}`)];
  };
  const behind = (state: string) => `a1:done a2*${state}>a1 a3>a2.yes a4>a2.no`;
  assert.deepStrictEqual(posted(behind('')), [['yes:Yes', 'no:No'], ['a1>a2:done', 'a2>a3.yes:waiting', 'a2>a4.no:waiting']]);
  assert.deepStrictEqual(posted(behind(':done=yes')), [['yes:Yes', 'no:No:closed'], ['a1>a2:done', 'a2>a3.yes:done', 'a2>a4.no:passedOver']]);
  assert.deepStrictEqual(posted(behind(':done=no')), [['yes:Yes:closed', 'no:No'], ['a1>a2:done', 'a2>a3.yes:passedOver', 'a2>a4.no:done']]);
  assert.deepStrictEqual(posted(behind(':skipped')), [['yes:Yes:closed', 'no:No:closed'], ['a1>a2:done', 'a2>a3.yes:passedOver', 'a2>a4.no:passedOver']]);
});

test('a saved flow is posted with its name, its actions in words, and how its nodes stand to the first one', () => {
  const asks = { kind: 'condition', asks: 'openQuestions' } as const;
  const flow = { name: 'Normal', nodes: [{ run: REVIEW, place: { x: 100, y: 50 } }, { run: asks, place: { x: 360, y: 20 } }], lines: [{ from: 0, to: 1 }] };
  assert.deepStrictEqual(postedSavedFlows([flow, { name: 'One', nodes: [{ run: REVIEW, place: { x: 7, y: 7 } }], lines: [] }]), [
    { name: 'Normal', hover: '2 actions: Review requirements and Open questions left?', nodes: [{ name: 'Review requirements', place: { x: 0, y: 0 } }, { name: 'Open questions left?', place: { x: 260, y: -30 } }] },
    { name: 'One', hover: '1 action: Review requirements', nodes: [{ name: 'Review requirements', place: { x: 0, y: 0 } }] },
  ]);
});
