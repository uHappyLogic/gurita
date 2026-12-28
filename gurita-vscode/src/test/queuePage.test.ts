import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { NODE_STEP } from '../canvasChanges';
import { FakeElement, FakeText, Page, loadScript, stylesheetRules } from './fakePage';

// The queue's window's page script, run against the small stand-in for the DOM in `fakePage.ts`: the
// canvas it draws, how it is panned and zoomed, how its nodes are dragged, added, and removed, how
// its lines are drawn and cut, what is brought out on it, the settings area at its side, and the saved
// flows dragged onto it from its palette.

const NOW = 1_000_000;

const ALPHA = { kind: 'mission', path: 'mission_alpha/', title: 'Alpha <b>' };
const BETA = { kind: 'idea', path: 'ideas/beta/', title: 'Beta' };

const NODES = [
  { id: 'a1', ...ALPHA, place: { x: 0, y: 0 }, name: 'Review requirements', state: 'done', line: 'Finished', hover: 'one', settings: [] },
  { id: 'a2', ...ALPHA, place: { x: 300, y: 40 }, name: 'Complete tasks', state: 'running', line: 'Build It', started: NOW - 75, hover: 'two', settings: [] },
  { id: 'b1', ...BETA, place: { x: -100.5, y: 300 }, name: 'Give input', state: 'stopped', subject: 'Which cache', line: 'On line 1 of 2', hover: 'three', settings: [] },
  { id: 'a3', ...ALPHA, place: { x: 600, y: 0 }, name: 'Finish mission', state: 'waiting', line: 'claude', hover: 'four', settings: [] },
];
const LINES = [
  { from: 'a1', to: 'a2', progress: 'done' },
  { from: 'a2', to: 'a3', progress: 'running' },
  { from: 'b1', to: 'a3', progress: 'stopped' },
  { from: 'z9', to: 'b1', progress: 'gone' },
];
const CANVAS = { paused: false, clearable: true, nodes: NODES, lines: LINES, flows: [] };

/** The page showing `queue`, its frame 800 pixels wide and 600 high. */
function load(queue: unknown = CANVAS): Page {
  const page = loadScript('queue.js', (element) => (element.has('canvas') ? { width: 800, height: 600 } : 0), { now: () => NOW * 1000 });
  page.send({ type: 'queue', queue });
  return page;
}

const post = (page: Page, changes: object = {}): void => page.send({ type: 'queue', queue: { ...CANVAS, ...changes } });

function parts(page: Page, name: string): FakeElement[] {
  return page.root.all().filter((each) => each.has(name));
}

function text(node: FakeElement | FakeText): string {
  return node instanceof FakeText ? node.textContent : node.children.length > 0 ? node.children.map(text).join('') : node.textContent;
}

const frame = (page: Page): FakeElement => parts(page, 'canvas')[0];
const nodeOf = (page: Page, id: string): FakeElement => parts(page, 'canvas-node').find((each) => each.dataset.node === id) as FakeElement;

/** Where the surface stands: its pan and its zoom, rounded. */
function view(page: Page): number[] {
  const { transform } = parts(page, 'canvas-surface')[0].style;
  const found = /^translate\((.+)px, (.+)px\) scale\((.+)\)$/.exec(transform);
  assert.ok(found !== null, transform);
  return found.slice(1).map((each) => Math.round(Number(each) * 1000) / 1000);
}

/** Where the node of the id `id` stands on the surface, rounded. */
function placeOf(page: Page, id: string): number[] {
  const { transform } = nodeOf(page, id).style;
  const found = /^translate\((.+)px, (.+)px\)$/.exec(transform);
  assert.ok(found !== null, transform);
  return found.slice(1).map((each) => Math.round(Number(each) * 1000) / 1000);
}

/** Every move the page posted, its place rounded. */
const moves = (page: Page): unknown[] =>
  (page.posted as { type: string; id: string; place: { x: number; y: number } }[]).filter(({ type }) => type === 'moveNode').map(({ id, place }) => [id, ...[place.x, place.y].map((each) => Math.round(each * 1000) / 1000)]);

/** The path of each line as drawn. */
const ways = (page: Page): string[] => parts(page, 'canvas-line').map((each) => each.getAttribute('d') as string);

/** The ids of the nodes, and the ends of the lines, that are dimmed. */
const dimmed = (page: Page): string[] => [
  ...parts(page, 'canvas-node').filter((each) => each.has('dimmed')).map((each) => each.dataset.node),
  ...parts(page, 'canvas-line').flatMap((each, at) => (each.has('dimmed') ? [`${LINES[at].from}>${LINES[at].to}`] : [])),
];

test('the page posts ready on loading and draws one reading line until the first answer', () => {
  const page = loadScript('queue.js');
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }]);
  page.send({ type: 'other' });
  page.send({ type: 'queue', queue: null });
  assert.deepStrictEqual(page.root.children.map(text), ['Reading the queue…']);
});

test('each node is an element placed by a transform on the one surface the lines lie on too, all of one size and with the same five lines', () => {
  const page = load();
  const [surface] = parts(page, 'canvas-surface');
  assert.deepStrictEqual(surface.children.map((each) => (each as FakeElement).className), ['canvas-lines', 'canvas-control cutLine', 'canvas-control cutLine', 'canvas-node done', 'canvas-node running', 'canvas-node stopped', 'canvas-node waiting']);
  const nodes = parts(page, 'canvas-node');
  assert.deepStrictEqual(nodes.map((each) => each.style.transform), ['translate(0px, 0px)', 'translate(300px, 40px)', 'translate(-100.5px, 300px)', 'translate(600px, 0px)']);
  assert.deepStrictEqual(nodes.map((each) => each.children.slice(0, 5).map(text)), [
    ['Alpha <b>', 'Review requirements', 'Done', '', 'Finished'],
    ['Alpha <b>', 'Complete tasks', 'Running', '', '1m 15s · Build It'],
    ['Beta', 'Give input', 'Stopped', 'Which cache', 'On line 1 of 2'],
    ['Alpha <b>', 'Finish mission', 'Waiting', '', 'claude'],
  ]);
  assert.deepStrictEqual(nodes.map((each) => each.title), ['one', 'two', 'three', 'four']);
  const [width, height, ...others] = new Set(nodes.flatMap(({ style }) => [style.width, style.height]));
  assert.strictEqual(others.length, 0);
  assert.ok(parseFloat(width) < NODE_STEP.x && parseFloat(height) < NODE_STEP.y, 'nodes a step apart cover no other');
});

test('a running node whose task waits for the user says so, apart from one still to start', () => {
  const page = load({ ...CANVAS, nodes: [{ ...NODES[1], waitsForUser: true }, NODES[3]], lines: [] });
  assert.deepStrictEqual(parts(page, 'canvas-node').map((each) => [each.className, text(each.children[2])]), [['canvas-node running waits-for-user', 'Waiting for you'], ['canvas-node waiting', 'Waiting']]);
});

test('each line is one path of the one SVG layer, from the edge of its first node to that of the second, in the look of its progress', () => {
  const page = load();
  const [layer] = parts(page, 'canvas-lines');
  assert.deepStrictEqual([layer.tagName, layer.children.length], ['svg', LINES.length]);
  const paths = parts(page, 'canvas-line');
  assert.deepStrictEqual(paths.map((each) => [each.tagName, each.className]), ['done', 'running', 'stopped', 'gone'].map((progress) => ['path', `canvas-line ${progress}`]));
  const { width, height } = nodeOf(page, 'a1').style;
  const [right, middle] = [parseFloat(width), parseFloat(height) / 2];
  const way = paths[0].getAttribute('d') as string;
  assert.ok(way.startsWith(`M ${right} ${middle} C `) && way.includes(` 300 ${40 + middle} M `), way);
  const gone = paths[3].getAttribute('d') as string;
  assert.match(gone, /^M -140\.5 356 L -100\.5 356 M /, 'one from a removed node leads to its node from nowhere');
  post(page, { lines: [{ from: 'a1', to: 'z9', progress: 'waiting' }] });
  assert.deepStrictEqual(parts(page, 'canvas-line'), [], 'nothing leads to a node that does not stand');
});

test('the first nodes drawn are brought to the top left corner, and a redraw keeps the pan and the zoom', () => {
  const page = load({ ...CANVAS, nodes: [], lines: [] });
  assert.deepStrictEqual(parts(page, 'queue-empty').map(text), ['Nothing is queued.']);
  post(page);
  assert.deepStrictEqual([view(page), parts(page, 'queue-empty')], [[124.5, 24, 1], []]);
  frame(page).fire('wheel', { deltaX: 10, deltaY: 30 });
  post(page, { nodes: [{ ...NODES[0], place: { x: -900, y: -900 } }, ...NODES.slice(1)] });
  assert.deepStrictEqual(view(page), [114.5, -6, 1]);
});

test('dragging the empty canvas pans it as a whole, through a redraw too, and no node moves on the surface', () => {
  const page = load();
  const [x, y] = view(page);
  const places = parts(page, 'canvas-node').map((each) => each.style.transform);
  frame(page).fire('pointerdown', { clientX: 100, clientY: 100, pointerId: 7 });
  assert.deepStrictEqual(frame(page).captured, [7], 'the drag goes on outside the window');
  frame(page).fire('pointermove', { clientX: 102, clientY: 101, pointerId: 7 });
  assert.deepStrictEqual(view(page), [x, y, 1], 'a press that hardly moves pans nothing');
  frame(page).fire('pointermove', { clientX: 150, clientY: 80, pointerId: 7 });
  frame(page).fire('pointermove', { clientX: 500, clientY: 500, pointerId: 8 });
  assert.deepStrictEqual([view(page), frame(page).has('panning')], [[x + 50, y - 20, 1], true]);
  post(page);
  frame(page).fire('pointermove', { clientX: 160, clientY: 80, pointerId: 7 });
  frame(page).fire('pointerup', { pointerId: 7 });
  frame(page).fire('pointermove', { clientX: 400, clientY: 400, pointerId: 7 });
  assert.deepStrictEqual([view(page), frame(page).has('panning')], [[x + 60, y - 20, 1], false]);
  assert.deepStrictEqual(parts(page, 'canvas-node').map((each) => each.style.transform), places);
  frame(page).fire('pointerdown', { button: 2 });
  frame(page).fire('pointermove', { clientX: 90, clientY: 90 });
  assert.deepStrictEqual(view(page), [x + 60, y - 20, 1], 'another button pans nothing');
});

test('a node is dragged across the surface at every zoom, staying under the pointer, with its lines and nothing else following, and its place is posted as it is dropped', () => {
  for (const notches of [0, 8, -4]) {
    const page = load();
    for (let step = 0; step < Math.abs(notches); step++) {
      frame(page).fire('wheel', { deltaY: Math.sign(notches) * 50, ctrlKey: true, clientX: 300, clientY: 200 });
    }
    const before = view(page);
    const [, , zoom] = before;
    assert.strictEqual(Math.sign(1 - zoom), Math.sign(notches));
    const drawn = ways(page);
    const others = () => ['a1', 'b1', 'a3'].map((id) => placeOf(page, id));
    const stood = others();
    (nodeOf(page, 'a2').children[1] as FakeElement).fire('pointerdown', { clientX: 400, clientY: 100 });
    assert.deepStrictEqual(frame(page).captured, [1], 'the drag goes on outside the window');
    frame(page).fire('pointermove', { clientX: 402, clientY: 101 });
    assert.deepStrictEqual(placeOf(page, 'a2'), [300, 40], 'a press that hardly moves drags nothing');
    frame(page).fire('pointermove', { clientX: 200, clientY: 300 });
    frame(page).fire('pointermove', { clientX: 0, clientY: 350, pointerId: 8 });
    frame(page).fire('pointermove', { clientX: 150, clientY: 350 });
    const [x, y] = placeOf(page, 'a2');
    assert.ok(Math.abs(x - (300 - 250 / zoom)) < 0.5 && Math.abs(y - (40 + 250 / zoom)) < 0.5, `at the zoom ${zoom} it stands at ${x}, ${y}`);
    assert.deepStrictEqual([view(page), others(), frame(page).has('dragging')], [before, stood, true]);
    const moved = ways(page);
    assert.deepStrictEqual(moved.map((way, at) => way !== drawn[at]), [true, true, false, false], 'the lines at both its sides follow, no other');
    assert.deepStrictEqual(moves(page), []);
    frame(page).fire('pointerup', { clientX: 150, clientY: 350 });
    assert.deepStrictEqual([moves(page), frame(page).has('dragging')], [[['a2', x, y]], false]);
    frame(page).fire('pointermove', { clientX: 10, clientY: 10 });
    assert.deepStrictEqual(placeOf(page, 'a2'), [x, y], 'it stays where it was dropped');
    // Drawn anew at the place kept, it and its lines stand the same.
    const [{ place }] = (page.posted as { type: string; place: unknown }[]).filter(({ type }) => type === 'moveNode');
    post(page, { nodes: NODES.map((node) => (node.id === 'a2' ? { ...node, place } : node)) });
    assert.deepStrictEqual([placeOf(page, 'a2'), ways(page)], [[x, y], moved]);
  }
});

test('a drag goes on through a redraw, and the node stays under the pointer as the wheel pans or zooms meanwhile', () => {
  const page = load();
  nodeOf(page, 'a2').fire('pointerdown', { clientX: 400, clientY: 100 });
  frame(page).fire('pointermove', { clientX: 450, clientY: 120 });
  const way = ways(page);
  post(page);
  assert.deepStrictEqual([placeOf(page, 'a2'), ways(page)], [[350, 60], way], 'the canvas posted meanwhile holds its old place');
  frame(page).fire('wheel', { deltaX: 30, deltaY: 10 });
  assert.deepStrictEqual(placeOf(page, 'a2'), [380, 70]);
  /** The point of the window at which the node's corner stands. */
  const corner = () => {
    const [left, top, zoom] = view(page);
    const [x, y] = placeOf(page, 'a2');
    return [450 - (left + x * zoom), 120 - (top + y * zoom)].map((each) => Math.round((each / zoom) * 10) / 10);
  };
  const taken = corner();
  frame(page).fire('wheel', { deltaY: -50, ctrlKey: true, clientX: 10, clientY: 10 });
  assert.ok(view(page)[2] > 1);
  assert.deepStrictEqual(corner(), taken);
  frame(page).fire('pointerup');
  assert.deepStrictEqual(moves(page), [['a2', ...placeOf(page, 'a2')]]);
});

test('a press on a node that drags nothing, a drag broken off, and one whose node is gone move nothing', () => {
  const page = load();
  const drag = () => {
    nodeOf(page, 'a2').fire('pointerdown', { clientX: 400, clientY: 100 });
    frame(page).fire('pointermove', { clientX: 500, clientY: 100 });
  };
  const way = ways(page);
  nodeOf(page, 'a2').fire('pointerdown');
  frame(page).fire('pointermove', { clientX: 2 });
  frame(page).fire('pointerup');
  assert.deepStrictEqual(parts(page, 'selected').map((each) => each.dataset.node), ['a2'], 'it only selects');
  drag();
  frame(page).fire('pointercancel');
  assert.deepStrictEqual([placeOf(page, 'a2'), ways(page), frame(page).has('dragging')], [[300, 40], way, false], 'it stands where it stood');
  drag();
  nodeOf(page, 'a1').fire('pointerdown', { pointerId: 2 });
  frame(page).fire('pointermove', { clientX: 90, clientY: 90, pointerId: 2 });
  assert.deepStrictEqual([placeOf(page, 'a1'), placeOf(page, 'a2')], [[0, 0], [400, 40]], 'a second finger drags nothing beside it');
  post(page, { nodes: NODES.filter(({ id }) => id !== 'a2'), lines: [] });
  frame(page).fire('pointermove', { clientX: 510, clientY: 100 });
  frame(page).fire('pointerup');
  assert.deepStrictEqual([moves(page), frame(page).has('dragging')], [[], false]);
});

test('the wheel pans the canvas, and with Ctrl or Cmd held zooms it about the pointer, within limits', () => {
  const page = load();
  const [x, y] = view(page);
  assert.ok(frame(page).fire('wheel', { deltaX: 5, deltaY: -20 }), 'the page itself does not scroll');
  assert.deepStrictEqual(view(page), [x - 5, y + 20, 1]);
  /** The point of the surface under the pointer. */
  const under = () => {
    const [left, top, zoom] = view(page);
    return [(400 - left) / zoom, (200 - top) / zoom].map(Math.round);
  };
  const before = under();
  nodeOf(page, 'a2').fire('wheel', { deltaY: -100, ctrlKey: true, clientX: 400, clientY: 200 });
  assert.ok(view(page)[2] > 1);
  assert.deepStrictEqual(under(), before);
  for (const [deltaY, limit] of [[100, 0.2], [-100, 2.5]]) {
    for (let step = 0; step < 40; step++) {
      frame(page).fire('wheel', { deltaY, metaKey: true, clientX: 400, clientY: 200 });
    }
    assert.strictEqual(view(page)[2], limit);
  }
});

test('pointing at a node brings out the nodes of its idea or mission with the lines between them and dims the rest, until the pointer leaves', () => {
  const page = load();
  assert.deepStrictEqual(dimmed(page), []);
  (nodeOf(page, 'a1').children[0] as FakeElement).fire('pointerover');
  assert.deepStrictEqual(dimmed(page), ['b1', 'b1>a3', 'z9>b1']);
  post(page);
  assert.deepStrictEqual(dimmed(page), ['b1', 'b1>a3', 'z9>b1'], 'through a redraw too');
  nodeOf(page, 'b1').fire('pointerover');
  assert.deepStrictEqual(dimmed(page), ['a1', 'a2', 'a3', 'a1>a2', 'a2>a3', 'b1>a3']);
  frame(page).fire('pointerover');
  assert.deepStrictEqual(dimmed(page), []);
  nodeOf(page, 'b1').fire('pointerover');
  frame(page).fire('pointerleave');
  assert.deepStrictEqual(dimmed(page), []);
});

test('a mission and an idea are told apart by kind and path, whatever title each node noted', () => {
  const page = load({ ...CANVAS, lines: [], nodes: [NODES[0], { ...NODES[1], title: 'Renamed' }, { ...NODES[2], path: ALPHA.path }] });
  nodeOf(page, 'a1').fire('pointerover');
  assert.deepStrictEqual(dimmed(page), ['b1']);
});

test('a node is selected by a press or by the focus and brings its own out until another one is, a press beside the nodes, or Escape', () => {
  const page = load();
  const selected = () => parts(page, 'selected').map((each) => each.dataset.node);
  const press = (at: FakeElement) => ['pointerdown', 'pointerup'].forEach((type) => at.fire(type));
  press(nodeOf(page, 'b1'));
  assert.deepStrictEqual([selected(), dimmed(page)], [['b1'], ['a1', 'a2', 'a3', 'a1>a2', 'a2>a3', 'b1>a3']]);
  post(page);
  assert.deepStrictEqual(selected(), ['b1'], 'a redraw keeps it');
  nodeOf(page, 'a1').fire('pointerover');
  assert.deepStrictEqual(dimmed(page), ['b1', 'b1>a3', 'z9>b1'], 'the one pointed at goes first');
  frame(page).fire('pointerleave');
  nodeOf(page, 'a3').fire('focusin');
  assert.deepStrictEqual([selected(), dimmed(page)], [['a3'], ['b1', 'b1>a3', 'z9>b1']]);
  frame(page).fire('pointerdown');
  frame(page).fire('pointermove', { clientX: 50 });
  frame(page).fire('pointerup');
  assert.deepStrictEqual(selected(), ['a3'], 'panning lets the selection stand');
  press(frame(page));
  assert.deepStrictEqual([selected(), dimmed(page)], [[], []]);
  press(nodeOf(page, 'a1'));
  nodeOf(page, 'a1').fire('keydown', { key: 'Escape' });
  assert.deepStrictEqual(selected(), []);
  press(nodeOf(page, 'a1'));
  post(page, { nodes: NODES.slice(1), lines: [] });
  assert.deepStrictEqual([selected(), dimmed(page)], [[], []], 'one that is gone brings out nothing');
});

test('a node reached by keyboard outside the frame is panned into it, one pressed or in it already is not', () => {
  const page = load();
  const [x, y] = view(page);
  const reach = (id: string, byKeyboard = true) => {
    const node = nodeOf(page, id);
    node.focusVisible = byKeyboard;
    node.fire('focusin');
    return view(page);
  };
  assert.deepStrictEqual(reach('a2'), [x, y, 1]);
  assert.deepStrictEqual(reach('a3', false), [x, y, 1]);
  const [left, top] = reach('a3');
  assert.deepStrictEqual([left + 600 + parseFloat(nodeOf(page, 'a3').style.width), top], [800 - 24, y], 'by as much as it takes');
  assert.deepStrictEqual(reach('b1'), [124.5, y, 1]);
  assert.ok(parts(page, 'canvas-node').every((each) => each.getAttribute('tabindex') === '0'), 'each is reached by keyboard');
});

test('the focus stays on its node through a redraw, and goes to the control clearing what is done once that one is gone', () => {
  const page = load();
  page.activate(nodeOf(page, 'a1'));
  post(page);
  assert.ok(nodeOf(page, 'a1').focused);
  page.activate(nodeOf(page, 'a1'));
  post(page, { clearable: false, nodes: NODES.slice(1) });
  const [clear] = parts(page, 'queue-clear-done');
  assert.deepStrictEqual([clear.focused, clear.getAttribute('aria-disabled'), clear.disabled], [true, 'true', false]);
  clear.click();
  assert.strictEqual(page.posted.length, 1, 'with nothing done it is idle');
});

test('one control pauses the whole queue and resumes it, and one clears everything done', () => {
  const page = load();
  const pause = () => parts(page, 'queue-pause')[0];
  assert.strictEqual(text(pause()), 'Pause queue');
  assert.match(text(parts(page, 'queue-status')[0]), /^The queue is running/);
  pause().click();
  post(page, { paused: true });
  assert.strictEqual(text(pause()), 'Resume queue');
  assert.match(text(parts(page, 'queue-status')[0]), /^The queue is paused/);
  pause().click();
  const [clear] = parts(page, 'queue-clear-done');
  assert.strictEqual(text(clear), 'Clear everything done');
  clear.click();
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'setPaused', paused: true }, { type: 'setPaused', paused: false }, { type: 'clearDone' }]);
  assert.ok([pause(), clear].every((each) => each.tagName === 'button' && each.type === 'button'));
});

/** The control of the node of the id `id` that asks for `asks`, undefined where it has none. */
const controlOf = (page: Page, id: string, asks: string): FakeElement | undefined => nodeOf(page, id).all().find((each) => each.dataset.asks === asks);

test('one control adds an action for a mission or an idea, every node has a `+` for the next one, and a waiting node and a stopped one alone a control that removes it', () => {
  const page = load({ ...CANVAS, nodes: [...NODES, { ...NODES[0], id: 'a4', state: 'skipped' }, { ...NODES[0], id: 'a5', state: 'notRecorded' }] });
  const [add] = parts(page, 'queue-add');
  assert.strictEqual(text(add), 'Add an action');
  add.click();
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'addNode' }]);
  const ids = ['a1', 'a2', 'b1', 'a3', 'a4', 'a5'];
  assert.deepStrictEqual(ids.filter((id) => controlOf(page, id, 'addBehind') !== undefined), ids);
  assert.deepStrictEqual(ids.filter((id) => controlOf(page, id, 'removeNode') !== undefined), ['b1', 'a3']);
  const [next, remove] = ['addBehind', 'removeNode'].map((asks) => controlOf(page, 'a3', asks) as FakeElement);
  assert.deepStrictEqual([next, remove].map((each) => [each.tagName, each.type, text(each), each.getAttribute('aria-label')]), [
    ['button', 'button', '+', 'Add the next action behind this one: Finish mission of Alpha <b>'],
    ['button', 'button', '✕', 'Remove this action: Finish mission of Alpha <b>'],
  ]);
  post(page, { nodes: [], lines: [] });
  assert.strictEqual(parts(page, 'queue-add').length, 1, 'an empty canvas can be added to');
});

test('a control on a node is pressed by the pointer, through a redraw too, or by a key, and asks once; a press on it that moves drags the node', () => {
  const page = load();
  const asked = () => page.posted.splice(1);
  const at = (id: string, asks: string) => controlOf(page, id, asks) as FakeElement;
  for (const [id, asks] of [['a1', 'addBehind'], ['a3', 'removeNode']]) {
    at(id, asks).fire('pointerdown', { clientX: 50, clientY: 50 });
    assert.deepStrictEqual(asked(), [], 'not before it is let go');
    post(page);
    frame(page).fire('pointerup', { clientX: 50, clientY: 50 });
    // The browser's own click after a press, on whichever of the two it gives it to.
    frame(page).fire('click', { detail: 1 });
    at(id, asks).fire('click', { detail: 1 });
    assert.deepStrictEqual(asked(), [{ type: asks, id }]);
    at(id, asks).fire('click', { detail: 0 });
    assert.deepStrictEqual(asked(), [{ type: asks, id }], 'by a key');
  }
  nodeOf(page, 'a1').fire('click', { detail: 0 });
  at('a1', 'addBehind').fire('pointerdown');
  frame(page).fire('pointercancel');
  at('a1', 'addBehind').fire('pointerdown', { button: 2 });
  frame(page).fire('pointerup', { button: 2 });
  assert.deepStrictEqual(asked(), [], 'neither a press broken off nor another button asks for anything');
  at('a3', 'removeNode').fire('pointerdown', { clientX: 50, clientY: 50 });
  frame(page).fire('pointermove', { clientX: 90, clientY: 60 });
  frame(page).fire('pointerup', { clientX: 90, clientY: 60 });
  assert.deepStrictEqual(asked(), [{ type: 'moveNode', id: 'a3', place: { x: 640, y: 10 } }]);
});

/** One node in each state, all of one mission but the last, a done one of an idea. */
const EACH_STATE = [...['waiting', 'running', 'done', 'stopped', 'skipped', 'notRecorded'].map((state, at) => ({ ...NODES[0], id: `s${at}`, state, place: { x: 260 * at, y: 0 } })), { ...NODES[2], id: 'i1', state: 'done' }];
/** The choices in the row of the node of the id `id`, each by what it asks for and its words. */
const choicesOf = (page: Page, id: string): (string | undefined)[][] =>
  nodeOf(page, id).all().filter((each) => each.parentElement?.has('canvas-choices')).map((each) => [each.dataset.asks, text(each)]);

test('each node offers the choices of its state and no other: the three of a stopped one, the three of one not recorded, and the clearing of its idea or mission on what is done', () => {
  const page = load({ ...CANVAS, nodes: EACH_STATE, lines: [] });
  const clear = [['clearSubject', 'Clear done']];
  assert.deepStrictEqual(EACH_STATE.map(({ id }) => choicesOf(page, id)), [
    [],
    [],
    clear,
    [['runAgain', 'Run again'], ['countAsDone', 'Count as done'], ['removeNode', 'Remove']],
    clear,
    [['copyText', 'Copy'], ['useAgain', 'Use again'], ['dismissNode', 'Dismiss']],
    clear,
  ]);
  const told = (id: string, asks: string) => controlOf(page, id, asks)?.getAttribute('aria-label');
  assert.strictEqual(told('s2', 'clearSubject'), 'Clear everything done of this mission: Review requirements of Alpha <b>');
  assert.strictEqual(told('i1', 'clearSubject'), 'Clear everything done of this idea: Give input of Beta');
  assert.strictEqual(told('s3', 'runAgain'), 'Run this action again from its first line: Review requirements of Alpha <b>');
  assert.ok(parts(page, 'canvas-choices').every(({ tagName }) => tagName === 'span'), 'no row is styled as a line of its node');
});

test('each node of a finished mission, in any state, and no other one opens the window of that mission', () => {
  const page = load({ ...CANVAS, nodes: EACH_STATE.map((node) => (node.id === 'i1' ? node : { ...node, finished: true })), lines: [] });
  const open = EACH_STATE.map(({ id }) => controlOf(page, id, 'openFinished'));
  assert.deepStrictEqual(open.map((each) => each && text(each)), [...Array(6).fill('Open finished mission'), undefined]);
  post(page, { nodes: EACH_STATE, lines: [] });
  assert.deepStrictEqual(parts(page, 'openFinished'), []);
});

test('every choice on a node asks once with its id, by the pointer through a redraw or by a key, and the focus goes on to its node, or to the control clearing what is done', () => {
  const nodes = EACH_STATE.map((node) => ({ ...node, finished: true }));
  const page = load({ ...CANVAS, nodes, lines: [] });
  page.posted.length = 0;
  const choices = [['s3', 'runAgain'], ['s3', 'countAsDone'], ['s3', 'removeNode'], ['s5', 'copyText'], ['s5', 'useAgain'], ['s5', 'dismissNode'], ['s2', 'clearSubject'], ['s4', 'clearSubject'], ['s2', 'openFinished']];
  for (const [id, asks] of choices) {
    const control = () => controlOf(page, id, asks) as FakeElement;
    control().fire('pointerdown', { clientX: 50, clientY: 50 });
    post(page, { nodes, lines: [] });
    frame(page).fire('pointerup', { clientX: 50, clientY: 50 });
    frame(page).fire('click', { detail: 1 });
    assert.deepStrictEqual(page.posted.splice(0), [{ type: asks, id }]);
    control().fire('click', { detail: 0 });
    assert.deepStrictEqual(page.posted.splice(0), [{ type: asks, id }], 'by a key');
  }
  page.activate(controlOf(page, 's3', 'runAgain') as FakeElement);
  post(page, { nodes: nodes.map((node) => (node.id === 's3' ? { ...node, state: 'waiting' } : node)), lines: [] });
  assert.ok(nodeOf(page, 's3').focused);
  page.activate(controlOf(page, 's2', 'clearSubject') as FakeElement);
  post(page, { nodes: nodes.slice(3), lines: [] });
  assert.ok(parts(page, 'queue-clear-done')[0].focused);
});

test('the choices that many nodes have show on the node pointed at, selected, or in focus alone, and those of a node that needs the user always', () => {
  const hidden = stylesheetRules().filter(({ declarations }) => declarations.get('opacity') === '0').flatMap(({ selectors }) => selectors);
  const elsewhere = '.canvas-node:not(:hover):not(:focus-within):not(.selected)';
  assert.deepStrictEqual(hidden.filter((each) => each.includes('.canvas')), [`${elsewhere}:not(.marked) .markNode`, `${elsewhere} .clearSubject`, `${elsewhere} .openFinished`, `${elsewhere} .canvas-arranging`]);
});

/** The nodes `a3`, `a7`, and `a8` laid out behind the running `a2`, `a7` ahead of `a8`, and `b2` by itself, `b1` having no flow to start. */
const LAID_OUT = {
  nodes: [...NODES.slice(0, 3), ...['a8', 'a3', 'a7'].map((id, at) => ({ ...NODES[3], id, laidOut: true, place: { x: 600 + 260 * at, y: 0 } })), { ...NODES[2], id: 'b2', state: 'waiting', laidOut: true, place: { x: 200, y: 300 } }],
  lines: [LINES[0], LINES[1], { from: 'a2', to: 'a7', progress: 'running' }, { from: 'a7', to: 'a8', progress: 'waiting' }],
  flows: [{ nodes: ['a1', 'a2', 'a8', 'a3', 'a7'], toStart: true }, { nodes: ['b1'], toStart: false }, { nodes: ['b2'], toStart: true }],
};
/** The ids of the nodes carrying a control that starts their flow. */
const starts = (page: Page): (string | undefined)[] => parts(page, 'startFlow').map((each) => each.parentElement?.dataset.node);

test('a node only laid out is told apart from a released one by its words and its look, and in nothing else', () => {
  const page = load({ ...CANVAS, nodes: [NODES[3], { ...NODES[3], id: 'a7', laidOut: true }], lines: [] });
  const [released, laidOut] = parts(page, 'canvas-node');
  assert.deepStrictEqual([released, laidOut].map((each) => [each.className, text(each.children[2])]), [['canvas-node waiting', 'Waiting'], ['canvas-node waiting laid-out', 'Not started']]);
  assert.match(laidOut.getAttribute('aria-label') ?? '', /, Not started$/);
  assert.deepStrictEqual([laidOut.style.width, laidOut.style.height], [released.style.width, released.style.height]);
  const own = stylesheetRules().filter(({ selectors }) => selectors.some((each) => each.includes('.laid-out'))).flatMap(({ declarations }) => [...declarations.keys()]);
  assert.deepStrictEqual(own, ['border-style', 'font-style'], 'its colour stays that of its state');
});

test('each flow holding a node only laid out has one control that starts it, on the first of these, and no other flow has one', () => {
  const page = load({ ...CANVAS, ...LAID_OUT });
  assert.deepStrictEqual(starts(page), ['a3', 'b2'], 'not on one behind another only laid out, though added earlier');
  const control = controlOf(page, 'a3', 'startFlow') as FakeElement;
  assert.deepStrictEqual([control.tagName, control.type, text(control)], ['button', 'button', '▶ Start flow']);
  assert.match(control.getAttribute('aria-label') ?? '', /^Start this flow: .+: Finish mission of Alpha <b>$/);
  assert.strictEqual(text(parts(page, 'queue-pause')[0]), 'Pause queue', 'the pause stands beside it');
  post(page, { ...LAID_OUT, paused: true });
  assert.deepStrictEqual([starts(page), text(parts(page, 'queue-pause')[0])], [['a3', 'b2'], 'Resume queue'], 'under a pause too');
  post(page);
  assert.deepStrictEqual(starts(page), [], 'none where every node was started');
});

test('the control of a flow asks for its start once, by the pointer through a redraw or by a key, and the focus goes to its node once the flow is started', () => {
  const page = load({ ...CANVAS, ...LAID_OUT });
  const control = () => controlOf(page, 'b2', 'startFlow') as FakeElement;
  page.posted.length = 0;
  control().fire('pointerdown', { clientX: 50, clientY: 50 });
  post(page, LAID_OUT);
  frame(page).fire('pointerup', { clientX: 50, clientY: 50 });
  frame(page).fire('click', { detail: 1 });
  assert.deepStrictEqual(page.posted.splice(0), [{ type: 'startFlow', id: 'b2' }]);
  control().fire('click', { detail: 0 });
  assert.deepStrictEqual(page.posted.splice(0), [{ type: 'startFlow', id: 'b2' }]);
  control().fire('pointerdown', { clientX: 50, clientY: 50 });
  frame(page).fire('pointermove', { clientX: 70, clientY: 50 });
  frame(page).fire('pointerup', { clientX: 70, clientY: 50 });
  assert.deepStrictEqual(page.posted.splice(0), [{ type: 'moveNode', id: 'b2', place: { x: 220, y: 300 } }], 'a press that moves drags the node');
  page.activate(control());
  post(page, { ...LAID_OUT, nodes: LAID_OUT.nodes.map((node) => (node.id === 'b2' ? { ...node, laidOut: undefined } : node)), flows: [LAID_OUT.flows[0]] });
  assert.deepStrictEqual([starts(page), nodeOf(page, 'b2').focused], [['a3'], true]);
});

const exitOf = (page: Page, id: string): FakeElement => nodeOf(page, id).all().find((each) => each.has('canvas-exit')) as FakeElement;
const cuts = (page: Page): FakeElement[] => parts(page, 'cutLine');
const drawnLine = (page: Page): string | undefined => parts(page, 'canvas-drawn-line')[0]?.getAttribute('d');
/** What the page posted since the last time it was asked, but for its ready message. */
const postedSince = (page: Page): unknown[] => page.posted.splice(0).filter((each) => (each as { type: string }).type !== 'ready');

/** The point of the window at which the middle of the node of the id `id` lies. */
function middleOf(page: Page, id: string): { clientX: number; clientY: number } {
  const [left, top, zoom] = view(page);
  const [x, y] = placeOf(page, id);
  const { width, height } = nodeOf(page, id).style;
  return { clientX: left + (x + parseFloat(width) / 2) * zoom, clientY: top + (y + parseFloat(height) / 2) * zoom };
}

test('a line is drawn from the one exit of a node, in any state, to another node, of its own mission or another, at every zoom, and is posted as it is let go', () => {
  for (const notches of [0, 6, -4]) {
    const page = load();
    for (let step = 0; step < Math.abs(notches); step++) {
      frame(page).fire('wheel', { deltaY: Math.sign(notches) * 50, ctrlKey: true, clientX: 300, clientY: 200 });
    }
    assert.deepStrictEqual(NODES.map(({ id }) => nodeOf(page, id).all().filter((each) => each.has('canvas-exit')).map(({ tagName }) => tagName)), [['span'], ['span'], ['span'], ['span']], 'none is styled as a line of its node');
    postedSince(page);
    const [before, places, drawn] = [view(page), NODES.map(({ id }) => placeOf(page, id)), ways(page)];
    for (const [from, to] of [['a1', 'a3'], ['b1', 'a3'], ['a3', 'b1'], ['a2', 'b1']]) {
      exitOf(page, from).fire('pointerdown', { clientX: 1, clientY: 1 });
      frame(page).fire('pointermove', { clientX: 3, clientY: 2 });
      assert.strictEqual(drawnLine(page), undefined, 'a press that hardly moves draws nothing');
      const at = middleOf(page, to);
      frame(page).fire('pointermove', at);
      const [x, y] = placeOf(page, from);
      const { width, height } = nodeOf(page, from).style;
      const ends = /^M (\S+) (\S+) C \S+ \S+ \S+ \S+ (\S+) (\S+) M /.exec(drawnLine(page) ?? '')?.slice(1).map(Number) ?? [];
      const [left, top, zoom] = before;
      const wanted = [x + parseFloat(width), y + parseFloat(height) / 2, (at.clientX - left) / zoom, (at.clientY - top) / zoom];
      assert.ok(ends.length === 4 && ends.every((each, index) => Math.abs(each - wanted[index]) < 1), `${ends} from the exit to the pointer, ${wanted}`);
      assert.deepStrictEqual([frame(page).has('drawing'), postedSince(page)], [true, []]);
      frame(page).fire('pointerup', at);
      assert.deepStrictEqual(postedSince(page), [{ type: 'drawLine', from, to }]);
      assert.deepStrictEqual([drawnLine(page), frame(page).has('drawing')], [undefined, false]);
    }
    assert.deepStrictEqual([view(page), NODES.map(({ id }) => placeOf(page, id)), ways(page)], [before, places, drawn], 'nothing else moves, and only what is posted next holds the line');
  }
});

const CONDITION = 'Open questions left?';
/** The condition `c1` behind the done `a1`, `a3` following on its Yes and `a4` on its No, as it is posted waiting or, with `went`, decided. */
function branch(went?: 'yes' | 'no') {
  const closed = (outcome: string) => (went === undefined || went === outcome ? {} : { closed: true });
  const progress = (outcome: string) => (went === undefined ? 'waiting' : went === outcome ? 'done' : 'passedOver');
  const follower = (id: string, outcome: string, y: number) => ({ ...NODES[3], id, name: `On ${outcome}`, place: { x: 600, y }, ...(went !== undefined && went !== outcome ? { state: 'skipped', line: `Not on the way taken: ${CONDITION}` } : {}) });
  return {
    nodes: [
      NODES[0],
      { ...NODES[3], id: 'c1', name: CONDITION, place: { x: 300, y: 40 }, line: undefined, exits: [{ outcome: 'yes', words: 'Yes', ...closed('yes') }, { outcome: 'no', words: 'No', ...closed('no') }], ...(went === undefined ? {} : { state: 'done', line: went === 'yes' ? 'Yes' : 'No' }) },
      follower('a3', 'yes', 0),
      follower('a4', 'no', 200),
      NODES[2],
    ],
    lines: [{ from: 'a1', to: 'c1', progress: 'done' }, { from: 'c1', to: 'a3', exit: 'yes', progress: progress('yes') }, { from: 'c1', to: 'a4', exit: 'no', progress: progress('no') }],
  };
}
const exitsOf = (page: Page, id: string): FakeElement[] => nodeOf(page, id).all().filter((each) => each.has('canvas-exit'));
const addsOf = (page: Page, id: string): FakeElement[] => nodeOf(page, id).all().filter((each) => each.dataset.asks === 'addBehind');
/** How far down the node of the id `id` the line drawn as `way` leaves it. */
const leaves = (page: Page, id: string, way: string): number => Number(/^M \S+ (\S+) C /.exec(way)?.[1]) - placeOf(page, id)[1];

test('a condition just added is drawn in the size and the five lines of an action, its condition in words, and told apart by its shape and by two exits with their outcomes beside them', () => {
  const page = load();
  page.send({ type: 'queue', queue: { ...CANVAS, ...branch() }, show: 'c1' });
  const [action, condition] = [nodeOf(page, 'a3'), nodeOf(page, 'c1')];
  assert.ok(condition.focused);
  assert.deepStrictEqual([condition.className, condition.children.slice(0, 5).map((each) => (each as FakeElement).tagName + text(each))], ['canvas-node waiting condition selected', ['divAlpha <b>', `div${CONDITION}`, 'divWaiting', 'div', 'div']]);
  assert.ok(condition.children.slice(5).every((each) => (each as FakeElement).tagName !== 'div'), 'nothing else is styled as a line of the node');
  assert.deepStrictEqual([condition.style.width, condition.style.height, action.has('condition')], [action.style.width, action.style.height, false]);
  assert.strictEqual(condition.getAttribute('aria-label'), `Condition: ${CONDITION} of Alpha <b>, Waiting`);
  assert.deepStrictEqual([exitsOf(page, 'c1').map((each) => each.dataset.exit), exitsOf(page, 'a3').map((each) => each.dataset.exit)], [['yes', 'no'], ['']]);
  const words = condition.all().filter((each) => each.has('canvas-exit-words'));
  assert.deepStrictEqual(words.map((each) => [text(each), each.style.top]), exitsOf(page, 'c1').map((each, at) => [['Yes', 'No'][at], each.style.top]), 'each stands beside its exit');
  assert.strictEqual(controlOf(page, 'c1', 'removeNode')?.title, 'Remove this condition');
  const own = stylesheetRules().filter(({ selectors }) => selectors.some((each) => /\.condition|canvas-exit-words|canvas-exit\.closed/.test(each))).flatMap(({ declarations }) => [...declarations.keys()]);
  assert.ok(own.includes('border-radius') && own.every((each) => !/color|background|^border$|stroke/.test(each)), 'its colour stays that of its state');
});

test('the exits of a condition and the `+` of each stand clear of each other within its edge', () => {
  const page = load({ ...CANVAS, ...branch() });
  const size = (selector: string) => parseFloat(stylesheetRules().find((each) => each.selectors.includes(selector))?.declarations.get('height') ?? '');
  const spans = exitsOf(page, 'c1').flatMap((exit, at) => [[exit, size('.canvas-exit')], [addsOf(page, 'c1')[at], size('.canvas-control')]] as [FakeElement, number][]).map(([{ style }, height]) => [parseFloat(style.top), parseFloat(style.top) + height]);
  spans.forEach(([top], at) => assert.ok(top >= (at === 0 ? 10 : spans[at - 1][1]), `${top} beneath the one above`));
  assert.ok(spans[3][1] <= parseFloat(nodeOf(page, 'c1').style.height) - 8, 'clear of the controls on the bottom edge');
});

test('a line is drawn by the pointer from each exit of a condition, leaving it where that exit stands, and is posted with its outcome', () => {
  const page = load({ ...CANVAS, ...branch() });
  postedSince(page);
  const heights = exitsOf(page, 'c1').map((each) => parseFloat(each.style.top) + 9);
  assert.deepStrictEqual(ways(page).slice(1).map((way) => leaves(page, 'c1', way)), heights, 'the lines standing leave their exits');
  for (const [at, exit] of ['yes', 'no'].entries()) {
    exitsOf(page, 'c1')[at].fire('pointerdown', { clientX: 1, clientY: 1 });
    frame(page).fire('pointermove', middleOf(page, 'b1'));
    assert.strictEqual(leaves(page, 'c1', drawnLine(page) ?? ''), heights[at]);
    post(page, branch());
    assert.strictEqual(leaves(page, 'c1', drawnLine(page) ?? ''), heights[at], 'through a redraw too');
    frame(page).fire('pointerup');
    assert.deepStrictEqual(postedSince(page), [{ type: 'drawLine', from: 'c1', to: 'b1', exit }]);
  }
  exitOf(page, 'a3').fire('pointerdown', { clientX: 1, clientY: 1 });
  frame(page).fire('pointermove', middleOf(page, 'c1'));
  frame(page).fire('pointerup');
  assert.deepStrictEqual(postedSince(page), [{ type: 'drawLine', from: 'a3', to: 'c1' }], 'one from an action names no exit, and a condition takes a line in');
});

test('the control cutting a line from a condition stands at the middle of that line and names its outcome', () => {
  const page = load({ ...CANVAS, ...branch() });
  const [, yes, no] = cuts(page);
  const middle = (at: number, to: string) => `translate(555px, ${(placeOf(page, 'c1')[1] + parseFloat(exitsOf(page, 'c1')[at].style.top) + 9 + placeOf(page, to)[1] + 56) / 2}px)`;
  assert.deepStrictEqual([yes, no].map(({ style }) => style.transform), [middle(0, 'a3'), middle(1, 'a4')]);
  assert.strictEqual(no.getAttribute('aria-label'), `Cut this line: ${CONDITION} of Alpha <b>, on No, to On no of Alpha <b>`);
});

test('by keys alone each exit of a condition is reached: its own `+` adds what follows there, keeping the focus through a redraw, and a node and the condition itself ask for the line between them', () => {
  const page = load({ ...CANVAS, ...branch() });
  postedSince(page);
  for (const [at, exit] of ['yes', 'no'].entries()) {
    const add = () => addsOf(page, 'c1')[at];
    assert.deepStrictEqual([add().tagName, add().getAttribute('tabindex'), add().title], ['button', undefined, `Add the next action on ${['Yes', 'No'][at]} behind this condition`]);
    page.activate(add());
    add().fire('click', { detail: 0 });
    assert.deepStrictEqual(postedSince(page), [{ type: 'addBehind', id: 'c1', exit }]);
    post(page, branch());
    assert.deepStrictEqual(addsOf(page, 'c1').map(({ focused }) => focused), [at === 0, at === 1]);
    add().fire('pointerdown');
    frame(page).fire('pointerup');
    assert.deepStrictEqual(postedSince(page), [{ type: 'addBehind', id: 'c1', exit }], 'by the pointer too');
  }
  for (const [id, key, type] of [['a3', 'w', 'pickWait'], ['a3', 'o', 'fixOrder'], ['c1', 'w', 'pickWait'], ['c1', 'o', 'fixOrder']]) {
    nodeOf(page, id).fire('keydown', { key });
    assert.deepStrictEqual(postedSince(page), [{ type, id }]);
  }
});

test('a condition decided either way shows its outcome and the way the work went: the other exit closed, with no `+`, its line passed over, and the node behind it skipped', () => {
  for (const [went, at] of [['yes', 0], ['no', 1]] as const) {
    const page = load({ ...CANVAS, ...branch(went) });
    const other = 1 - at;
    const condition = nodeOf(page, 'c1');
    assert.deepStrictEqual([condition.className, condition.children.slice(1, 5).map(text)], ['canvas-node done condition', [CONDITION, 'Done', '', ['Yes', 'No'][at]]]);
    for (const name of ['canvas-exit', 'canvas-exit-words']) {
      assert.deepStrictEqual(condition.all().filter((each) => each.has(name)).map((each) => each.has('closed')), [at !== 0, at !== 1], name);
    }
    assert.deepStrictEqual(addsOf(page, 'c1').map(({ dataset }) => dataset.outcome), [went]);
    const drawn = parts(page, 'canvas-line').slice(1).map(({ className }) => className);
    assert.deepStrictEqual([drawn[at], drawn[other]], ['canvas-line done', 'canvas-line passedOver']);
    const states = ['a3', 'a4'].map((id) => text(nodeOf(page, id).children[2]));
    assert.deepStrictEqual([states[at], states[other]], ['Waiting', 'Skipped']);
  }
});

test('what a condition asks is picked in its settings', () => {
  const settings = [{ label: 'Condition', text: CONDITION, change: { asks: 'changeCondition', choices: [{ label: CONDITION, value: 'openQuestions', chosen: true }] }, note: 'It is asked then.' }];
  const { nodes, lines } = branch();
  const page = load({ ...CANVAS, lines, nodes: nodes.map((node) => (node.id === 'c1' ? { ...node, settings } : node)) });
  click(page, 'c1');
  assert.deepStrictEqual(fields(page), [['State', 'Waiting'], ['Condition', CONDITION, 'It is asked then.']]);
  postedSince(page);
  picked(page, 'changeCondition').change('0');
  assert.deepStrictEqual(postedSince(page), [{ type: 'changeCondition', id: 'c1', value: 'openQuestions' }]);
});

test('a line being drawn goes on through a redraw and the wheel, dims nothing, and brings out the waiting node it would lead to', () => {
  const page = load();
  exitOf(page, 'b1').fire('pointerdown');
  assert.ok(dimmed(page).includes('a3'));
  const targets = () => parts(page, 'target').map((each) => each.dataset.node);
  frame(page).fire('pointermove', middleOf(page, 'a3'));
  assert.deepStrictEqual([dimmed(page), targets()], [[], ['a3']]);
  const line = drawnLine(page);
  post(page);
  assert.deepStrictEqual([drawnLine(page), dimmed(page), targets()], [line, [], ['a3']]);
  frame(page).fire('wheel', { deltaX: 300 });
  assert.notStrictEqual(drawnLine(page), line);
  assert.deepStrictEqual(targets(), []);
  frame(page).fire('pointermove', middleOf(page, 'a2'));
  assert.deepStrictEqual(targets(), [], 'one that runs already can wait for nothing');
  frame(page).fire('pointermove', middleOf(page, 'a3'));
  postedSince(page);
  frame(page).fire('pointerup');
  assert.deepStrictEqual([postedSince(page), targets()], [[{ type: 'drawLine', from: 'b1', to: 'a3' }], []]);
});

test('a line let go beside the nodes or on its own node, one broken off, a press on an exit alone, and one whose node is gone post nothing', () => {
  const page = load();
  const own = middleOf(page, 'a1');
  postedSince(page);
  const draw = (at: { clientX: number; clientY: number }, end: string) => {
    exitOf(page, 'a1').fire('pointerdown', { clientX: 1, clientY: 1 });
    frame(page).fire('pointermove', at);
    frame(page).fire(end, at);
    assert.deepStrictEqual([postedSince(page), drawnLine(page), frame(page).has('drawing')], [[], undefined, false]);
  };
  draw({ clientX: 790, clientY: 590 }, 'pointerup');
  draw(own, 'pointerup');
  draw(middleOf(page, 'a3'), 'pointercancel');
  draw({ clientX: 2, clientY: 1 }, 'pointerup');
  exitOf(page, 'a1').fire('pointerdown', { clientX: 1, clientY: 1 });
  frame(page).fire('pointermove', middleOf(page, 'a3'));
  post(page, { nodes: NODES.slice(1), lines: [] });
  assert.strictEqual(drawnLine(page), undefined);
  frame(page).fire('pointerup');
  assert.deepStrictEqual(postedSince(page), []);
});

test('each line to a waiting node, one from a removed node too, has a control at its middle that cuts it, following a node dragged', () => {
  const page = load({ ...CANVAS, lines: [...LINES, { from: 'z9', to: 'a3', progress: 'gone' }] });
  const shown = () => cuts(page).map(({ dataset, style }) => [dataset.from, dataset.to, style.transform]);
  assert.deepStrictEqual(shown(), [['a2', 'a3', 'translate(555px, 76px)'], ['b1', 'a3', 'translate(354.75px, 206px)'], ['z9', 'a3', 'translate(580px, 56px)']]);
  assert.deepStrictEqual(cuts(page).map((each) => each.getAttribute('aria-label')), [
    'Cut this line: Complete tasks of Alpha <b> to Finish mission of Alpha <b>',
    'Cut this line: Give input of Beta to Finish mission of Alpha <b>',
    'Cut this line: a removed action to Finish mission of Alpha <b>',
  ]);
  postedSince(page);
  for (const at of [0, 1, 2]) {
    const { from, to } = cuts(page)[at].dataset;
    cuts(page)[at].fire('pointerdown', { clientX: 50, clientY: 50 });
    post(page, { lines: [...LINES, { from: 'z9', to: 'a3', progress: 'gone' }] });
    frame(page).fire('pointerup', { clientX: 50, clientY: 50 });
    frame(page).fire('click', { detail: 1 });
    assert.deepStrictEqual(postedSince(page), [{ type: 'cutLine', from, to }]);
  }
  cuts(page)[0].fire('pointerdown');
  frame(page).fire('pointermove', { clientX: 60 });
  frame(page).fire('pointerup');
  assert.deepStrictEqual(postedSince(page), [], 'a press that moves cuts nothing');
  nodeOf(page, 'a3').fire('pointerdown');
  frame(page).fire('pointermove', { clientX: 20, clientY: 40 });
  assert.deepStrictEqual(shown().map((each) => each[2]), ['translate(565px, 96px)', 'translate(364.75px, 226px)', 'translate(600px, 96px)']);
});

test('the line whose control is pointed at is brought out, and the focus goes to its waiting node once it is cut', () => {
  const page = load();
  const out = () => parts(page, 'canvas-line').flatMap((each, at) => (each.has('to-cut') ? [at] : []));
  cuts(page)[1].fire('pointerover');
  assert.deepStrictEqual(out(), [2]);
  post(page);
  assert.deepStrictEqual(out(), [2], 'through a redraw too');
  frame(page).fire('pointerleave');
  assert.deepStrictEqual(out(), []);
  page.activate(cuts(page)[1]);
  post(page, { lines: LINES.slice(0, 2) });
  assert.ok(nodeOf(page, 'a3').focused);
  assert.ok(cuts(page).every((each) => each.getAttribute('tabindex') === '-1'), 'no line is a stop between the nodes');
});

test('a node just added is selected, given the focus, and brought into the frame, once', () => {
  const page = load();
  const [, y] = view(page);
  const added = { ...NODES[3], id: 'a6', place: { x: 1500, y: 0 } };
  const queue = { ...CANVAS, nodes: [...NODES, added] };
  page.activate(controlOf(page, 'a3', 'addBehind') as FakeElement);
  page.send({ type: 'queue', queue, show: 'a6' });
  const [left, top] = view(page);
  assert.deepStrictEqual([left + 1500 + parseFloat(nodeOf(page, 'a6').style.width), top], [800 - 24, y]);
  assert.deepStrictEqual([parts(page, 'selected').map((each) => each.dataset.node), nodeOf(page, 'a6').focused], [['a6'], true]);
  assert.deepStrictEqual(page.root.all().filter((each) => each.focused).length, 1);
  frame(page).fire('wheel', { deltaX: -500 });
  page.send({ type: 'queue', queue });
  assert.strictEqual(view(page)[0], left + 500, 'a later redraw leaves the view alone');
  page.send({ type: 'queue', queue, show: 'z9' });
  assert.strictEqual(view(page)[0], left + 500, 'one that does not stand is not looked for');
});

test('the focus stays on a control of a node through a redraw, and goes to its node once that one has no such control any more', () => {
  const page = load();
  page.activate(controlOf(page, 'a3', 'removeNode') as FakeElement);
  post(page);
  assert.ok(controlOf(page, 'a3', 'removeNode')?.focused);
  page.activate(controlOf(page, 'a3', 'removeNode') as FakeElement);
  post(page, { nodes: NODES.map((node) => (node.id === 'a3' ? { ...node, state: 'running' } : node)) });
  assert.ok(nodeOf(page, 'a3').focused);
});

test('by keys alone a focused waiting node asks for a wait and for its order, the focus staying on it through the redraw that follows', () => {
  const page = load();
  page.posted.length = 0;
  const redrawn: [string, string, object[]][] = [
    ['w', 'pickWait', [...LINES, { from: 'a1', to: 'a3', progress: 'done' }]],
    ['W', 'pickWait', LINES.filter(({ to }) => to !== 'a3')],
    ['o', 'fixOrder', [...LINES, { from: 'a1', to: 'a3', progress: 'done' }]],
  ];
  for (const [key, type, lines] of redrawn) {
    page.activate(nodeOf(page, 'a3'));
    nodeOf(page, 'a3').fire('keydown', { key });
    assert.deepStrictEqual(page.posted.splice(0), [{ type, id: 'a3' }]);
    assert.strictEqual(ways(page).length, LINES.length, 'the page changes no line by itself');
    post(page, { lines });
    assert.deepStrictEqual([ways(page).length, nodeOf(page, 'a3').focused], [lines.length, true]);
    post(page);
  }
  // On a control of the node the keys are the node's too, and the focus stays on that control.
  const next = controlOf(page, 'a3', 'addBehind') as FakeElement;
  page.activate(next);
  next.fire('keydown', { key: 'w' });
  assert.deepStrictEqual(page.posted.splice(0), [{ type: 'pickWait', id: 'a3' }]);
  post(page);
  assert.ok(controlOf(page, 'a3', 'addBehind')?.focused);
});

test('the keys ask for nothing on a node that does not wait, on the empty canvas, with Ctrl, Cmd, or Alt held, or as they repeat', () => {
  const page = load({ ...CANVAS, nodes: EACH_STATE, lines: [] });
  page.posted.length = 0;
  for (const { id } of EACH_STATE.slice(1)) {
    ['w', 'o'].forEach((key) => nodeOf(page, id).fire('keydown', { key }));
    assert.strictEqual(nodeOf(page, id).getAttribute('aria-keyshortcuts'), 'M');
  }
  frame(page).fire('keydown', { key: 'w' });
  for (const held of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }]) {
    nodeOf(page, 's0').fire('keydown', { key: 'w', ...held });
  }
  nodeOf(page, 's0').fire('keydown', { key: 'x' });
  assert.deepStrictEqual(page.posted, []);
  assert.strictEqual(nodeOf(page, 's0').getAttribute('aria-keyshortcuts'), 'W O M');
});

test('two controls of a waiting node alone name its keys and ask the same by the pointer, no stop of the Tab key, and give way to the one opening a finished mission', () => {
  const page = load({ ...CANVAS, nodes: EACH_STATE, lines: [] });
  page.posted.length = 0;
  assert.deepStrictEqual(parts(page, 'canvas-arranging').map((each) => [each.tagName, each.parentElement?.dataset.node]), [['span', 's0']]);
  for (const [asks, words] of [['pickWait', 'Waits for (W)'], ['fixOrder', 'Order (O)']]) {
    const control = controlOf(page, 's0', asks) as FakeElement;
    assert.deepStrictEqual([text(control), control.getAttribute('tabindex')], [words, '-1']);
    control.fire('pointerdown');
    frame(page).fire('pointerup');
    assert.deepStrictEqual(page.posted.splice(0), [{ type: asks, id: 's0' }]);
  }
  post(page, { nodes: [{ ...EACH_STATE[0], finished: true }], lines: [] });
  assert.deepStrictEqual([parts(page, 'canvas-arranging').length, parts(page, 'openFinished').length], [0, 1]);
  nodeOf(page, 's0').fire('keydown', { key: 'w' });
  assert.deepStrictEqual(page.posted, [{ type: 'pickWait', id: 's0' }]);
});

test('adding, removing, and starting are done by keys alone too, the focus going to the node added, and staying on the one started', () => {
  const page = load({ ...CANVAS, ...LAID_OUT });
  page.posted.length = 0;
  /** Presses the control that asks for `asks` as Enter or Space does, which is a stop of the Tab key. */
  const press = (id: string, asks: string): void => {
    const control = controlOf(page, id, asks) as FakeElement;
    assert.deepStrictEqual([control.tagName, control.getAttribute('tabindex')], ['button', undefined]);
    page.activate(control);
    control.fire('click', { detail: 0 });
  };
  press('a7', 'addBehind');
  page.send({ type: 'queue', queue: { ...CANVAS, ...LAID_OUT, nodes: [...LAID_OUT.nodes, { ...NODES[3], id: 'a9', laidOut: true, place: { x: 860, y: 140 } }] }, show: 'a9' });
  assert.ok(nodeOf(page, 'a9').focused);
  press('a9', 'removeNode');
  post(page, LAID_OUT);
  press('b2', 'startFlow');
  post(page, { ...LAID_OUT, nodes: LAID_OUT.nodes.map((node) => (node.id === 'b2' ? { ...node, laidOut: undefined } : node)), flows: [] });
  assert.ok(nodeOf(page, 'b2').focused);
  assert.deepStrictEqual(page.posted, [{ type: 'addBehind', id: 'a7' }, { type: 'removeNode', id: 'a9' }, { type: 'startFlow', id: 'b2' }], 'no place is posted, the extension giving it');
});

/** What `a3` holds, of every kind of field. */
const FIELDS = [
  { label: 'Mission', text: 'Alpha <b>\nmission_alpha/' },
  { label: 'Variant', text: 'claude', change: { asks: 'changeVariant', choices: [{ label: 'claude', value: 'claude', chosen: true }, { label: 'codex', value: 'codex' }] } },
  { label: 'Runs', text: 'claude -p "one"\nclaude -p "two"', code: true },
  { label: 'Question', text: 'Which cache' },
  {
    label: 'Alternative',
    text: 'A2',
    change: {
      asks: 'changeSelected',
      choices: [
        { label: 'A1: In memory.', group: 'Which cache', value: { 'Short Title': 'Which cache', 'Alternative Id': 'A1' } },
        { label: 'A2: On disk.', group: 'Which cache', value: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' }, chosen: true },
        { label: 'A1: Gurita.', group: 'Which name', value: { 'Short Title': 'Which name', 'Alternative Id': 'A1' } },
      ],
    },
  },
  { label: 'Text', text: ' On <b>disk</b>,\n\n  always', edits: true },
  { label: 'Decision', text: 'Page order', note: 'It does not stand open any more.' },
];
const WITH_FIELDS = NODES.map((node) => (node.id === 'a3' ? { ...node, told: 'Its scope is held', settings: FIELDS } : node.id === 'b1' ? { ...node, told: 'On line 1 of 2', settings: [{ label: 'Text', text: '' }] } : node));
const area = (page: Page): FakeElement | undefined => parts(page, 'canvas-settings')[0];
/** Each field the settings area shows, its name with the words beneath it. */
const fields = (page: Page): string[][] => {
  const drawn = area(page)?.all() ?? [];
  const names = drawn.filter(({ tagName }) => tagName === 'dt').map(text);
  return drawn.filter(({ tagName }) => tagName === 'dd').map((each, at) => [names[at], ...each.children.map(text)]);
};
const click = (page: Page, id: string, at = nodeOf(page, id)): void => {
  at.fire('pointerdown', { clientX: 50, clientY: 50 });
  frame(page).fire('pointerup', { clientX: 50, clientY: 50 });
};
const picked = (page: Page, asks: string): FakeElement => area(page)?.all().find((each) => each.dataset.focus?.startsWith(`${asks}-`)) as FakeElement;

test('a click on a node opens the settings area beside the canvas, showing its state and everything it holds as text, and it stays open and goes on to each node clicked', () => {
  const page = load({ ...CANVAS, nodes: WITH_FIELDS });
  assert.strictEqual(area(page), undefined);
  click(page, 'a3');
  const [body] = parts(page, 'queue-body');
  assert.ok(body.children.length === 3 && [parts(page, 'canvas-palette')[0], frame(page), area(page)].every((each, at) => each === body.children[at]), 'at the side of the frame, not over it');
  assert.deepStrictEqual([text(parts(page, 'canvas-settings-head')[0].children[0]), area(page)?.getAttribute('aria-label')], ['Finish mission', 'Settings of Finish mission of Alpha <b>']);
  assert.deepStrictEqual(fields(page), [
    ['State', 'Waiting · Its scope is held'],
    ['Mission', 'Alpha <b>\nmission_alpha/'],
    ['Variant', 'claudecodex'],
    ['Runs', 'claude -p "one"\nclaude -p "two"'],
    ['Question', 'Which cache'],
    ['Alternative', 'A1: In memory.A2: On disk.A1: Gurita.'],
    ['Text', ' On <b>disk</b>,\n\n  always', 'Edit text'],
    ['Decision', 'Page order', 'It does not stand open any more.'],
  ]);
  assert.deepStrictEqual(area(page)?.all().filter(({ tagName }) => tagName === 'textarea' || tagName === 'input'), [], 'the text is only shown');
  assert.deepStrictEqual(parts(page, 'shown').map((each) => each.dataset.node), ['a3']);
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }], 'opening it asks for nothing');
  const standing = area(page);
  click(page, 'b1', nodeOf(page, 'b1').children[1] as FakeElement);
  assert.strictEqual(area(page), standing);
  assert.deepStrictEqual(fields(page), [['State', 'Stopped · On line 1 of 2'], ['Text', 'Nothing typed']]);
  click(page, 'a1');
  assert.deepStrictEqual([fields(page), parts(page, 'shown').map((each) => each.dataset.node)], [[['State', 'Done']], ['a1']]);
});

test('neither a drag, a press on a control, an exit, or the empty canvas, nor the focus going on opens the settings area or has it show another node', () => {
  const page = load({ ...CANVAS, nodes: WITH_FIELDS });
  const others = () => {
    nodeOf(page, 'a1').fire('pointerdown', { clientX: 50, clientY: 50 });
    frame(page).fire('pointermove', { clientX: 90, clientY: 90 });
    frame(page).fire('pointerup', { clientX: 90, clientY: 90 });
    nodeOf(page, 'a1').fire('pointerdown');
    frame(page).fire('pointercancel');
    click(page, 'a1', controlOf(page, 'a1', 'addBehind'));
    click(page, 'a1', nodeOf(page, 'a1').all().find((each) => each.has('canvas-exit')));
    click(page, 'a1', frame(page));
    nodeOf(page, 'a1').fire('focusin');
  };
  others();
  assert.strictEqual(area(page), undefined);
  click(page, 'a3');
  others();
  assert.strictEqual(area(page)?.dataset.node, 'a3');
});

test('the variant and what a node is queued on are picked in the settings area, which shows what the node holds until the queue says otherwise, and its text is asked to be edited', () => {
  const page = load({ ...CANVAS, nodes: WITH_FIELDS });
  click(page, 'a3');
  page.posted.length = 0;
  const [variant, selected] = ['changeVariant', 'changeSelected'].map((asks) => picked(page, asks));
  assert.deepStrictEqual([variant, selected].map((each) => [each.tagName, each.value]), [['select', '0'], ['select', '1']]);
  const groups = selected.children as FakeElement[];
  assert.deepStrictEqual(groups.map((each) => [each.tagName, each.getAttribute('label'), each.childElementCount]), [['optgroup', 'Which cache', 2], ['optgroup', 'Which name', 1]]);
  variant.change('1');
  selected.change('2');
  assert.deepStrictEqual(page.posted.splice(0), [
    { type: 'changeVariant', id: 'a3', value: 'codex' },
    { type: 'changeSelected', id: 'a3', value: { 'Short Title': 'Which name', 'Alternative Id': 'A1' } },
  ]);
  assert.deepStrictEqual([variant.value, selected.value], ['0', '1'], 'a refused one leaves nothing wrong standing');
  picked(page, 'editText').click();
  assert.deepStrictEqual(page.posted, [{ type: 'editText', id: 'a3' }]);
});

test('a redraw leaves the settings area alone until something it shows changes, keeps its focus then, and closes it once its node is gone', () => {
  const page = load({ ...CANVAS, nodes: WITH_FIELDS });
  click(page, 'a3');
  const open = picked(page, 'changeVariant');
  post(page, { nodes: WITH_FIELDS.map((node) => ({ ...node, ...(node.id === 'a3' ? { place: { x: 610, y: 5 } } : { line: 'other' }) })) });
  assert.strictEqual(picked(page, 'changeVariant'), open, 'a select standing open is not taken away');
  page.activate(open);
  const change = (changes: object) => post(page, { nodes: WITH_FIELDS.map((node) => (node.id === 'a3' ? { ...node, ...changes } : node)) });
  change({ told: undefined });
  assert.notStrictEqual(picked(page, 'changeVariant'), open);
  assert.ok(picked(page, 'changeVariant').focused);
  assert.deepStrictEqual(fields(page)[0], ['State', 'Waiting']);
  page.activate(picked(page, 'changeVariant'));
  change({ state: 'running', told: 'Build It', settings: [FIELDS[0]] });
  assert.deepStrictEqual(fields(page), [['State', 'Running · Build It'], ['Mission', FIELDS[0].text]]);
  assert.ok(nodeOf(page, 'a3').focused, 'the focus goes to the node where the control is gone');
  post(page, { nodes: WITH_FIELDS.slice(0, 3), lines: [] });
  assert.strictEqual(area(page), undefined);
  post(page, { nodes: WITH_FIELDS });
  assert.strictEqual(area(page), undefined, 'it does not come back by itself');
});

test('the settings area is opened by Enter on a node, the focus going into it, and closed by its control or Escape, the focus going back', () => {
  const page = load({ ...CANVAS, nodes: WITH_FIELDS });
  controlOf(page, 'a3', 'addBehind')?.fire('keydown', { key: 'Enter' });
  assert.strictEqual(area(page), undefined, 'on a control the key is that one\'s');
  for (const close of [() => area(page)?.fire('keydown', { key: 'Escape' }), () => area(page)?.all().find((each) => each.dataset.focus === 'close-settings')?.click()]) {
    const node = nodeOf(page, 'a3');
    node.focused = false;
    node.fire('keydown', { key: 'Enter' });
    assert.deepStrictEqual([area(page)?.dataset.node, area(page)?.focused, node.focused], ['a3', true, false]);
    close();
    assert.deepStrictEqual([area(page), node.focused, parts(page, 'shown')], [undefined, true, []]);
  }
  click(page, 'a3');
  nodeOf(page, 'a3').fire('keydown', { key: 'Escape' });
  assert.strictEqual(area(page), undefined);
});

test('a node the opened area would push out of the frame is panned into it, and a page loaded anew stands open on the node it showed, in view', () => {
  // The area takes 300 of the 800 pixels.
  let page: Page;
  const measure = (element: FakeElement) => (element.has('canvas') ? { width: element.parentElement?.childElementCount === 3 ? 500 : 800, height: 600 } : 0);
  page = loadScript('queue.js', measure);
  post(page, { nodes: WITH_FIELDS });
  const [x, y] = view(page);
  click(page, 'a1');
  assert.deepStrictEqual(view(page), [x, y, 1], 'one still in the frame stays under the pointer');
  nodeOf(page, 'a1').fire('keydown', { key: 'Escape' });
  click(page, 'a2');
  const right = () => view(page)[0] + placeOf(page, 'a2')[0] + parseFloat(nodeOf(page, 'a2').style.width);
  assert.strictEqual(right(), 500 - 24);
  const state = page.saved.at(-1);
  page = loadScript('queue.js', measure, { state });
  post(page, { nodes: WITH_FIELDS });
  assert.deepStrictEqual([area(page)?.dataset.node, right(), parts(page, 'selected').map((each) => each.dataset.node)], ['a2', 500 - 24, ['a2']]);
  page = loadScript('queue.js', measure, { state });
  post(page, { nodes: [WITH_FIELDS[0]], lines: [] });
  assert.deepStrictEqual([area(page), parts(page, 'selected')], [undefined, []], 'not on one gone meanwhile');
});

/** The ids of the marked nodes, each showing it in its box and in its words too. */
const marked = (page: Page): string[] =>
  parts(page, 'canvas-node').flatMap((each) => {
    const box = each.all().find(({ dataset }) => dataset.asks === 'markNode') as FakeElement;
    const [is, words] = [each.has('marked'), (each.getAttribute('aria-label') as string).endsWith(', marked')];
    assert.deepStrictEqual([box.getAttribute('aria-pressed'), text(box), words], [String(is), is ? '✓' : '', is]);
    return is ? [each.dataset.node] : [];
  });
/** Presses the box marking the node of the id `id`. */
function pressMark(page: Page, id: string): void {
  (controlOf(page, id, 'markNode') as FakeElement).fire('pointerdown');
  frame(page).fire('pointerup');
}
const head = (page: Page, name: string): FakeElement => parts(page, name)[0];

test('nodes in any state are marked and unmarked by their box, through a redraw too, and the marked ones alone are posted to be saved', () => {
  const nodes = [...EACH_STATE, { ...EACH_STATE[0], id: 'c1', exits: [{ outcome: 'yes', words: 'Yes' }, { outcome: 'no', words: 'No' }] }].map((node) => ({ ...node, ...ALPHA }));
  const page = load({ ...CANVAS, nodes, lines: [] });
  page.posted.length = 0;
  const save = () => head(page, 'queue-save-flow');
  assert.deepStrictEqual([marked(page), save().getAttribute('aria-disabled'), parts(page, 'queue-marked')], [[], 'true', []]);
  save().click();
  assert.deepStrictEqual(page.posted, [], 'with nothing marked there is nothing to save');
  // Marked last to first, they are posted in the order they were added in.
  [...nodes].reverse().forEach(({ id }) => pressMark(page, id));
  assert.deepStrictEqual(marked(page), nodes.map(({ id }) => id));
  pressMark(page, nodes[1].id);
  const left = nodes.filter((_, at) => at !== 1).map(({ id }) => id);
  post(page, { nodes, lines: [] });
  assert.deepStrictEqual([marked(page), parts(page, 'canvas-settings')], [left, []]);
  assert.strictEqual(text(head(page, 'queue-marked')), `${left.length} of ${nodes.length} marked of Alpha <b>`);
  assert.deepStrictEqual(page.posted, [], 'a mark is the page\'s own');
  save().click();
  assert.deepStrictEqual(page.posted, [{ type: 'saveFlow', nodes: left }]);
  post(page, { nodes: nodes.slice(2), lines: [] });
  assert.deepStrictEqual(marked(page), left.slice(1), 'the mark goes with its node');
});

test('the marked nodes are of one idea or mission: one of another begins anew there, and all of that one are marked, or none, at once', () => {
  const page = load();
  pressMark(page, 'a1');
  pressMark(page, 'a3');
  assert.deepStrictEqual(marked(page), ['a1', 'a3']);
  pressMark(page, 'b1');
  assert.deepStrictEqual([marked(page), text(head(page, 'queue-marked'))], [['b1'], '1 of 1 marked of Beta']);
  pressMark(page, 'a2');
  head(page, 'queue-mark-all').click();
  assert.deepStrictEqual([marked(page), head(page, 'queue-mark-all').getAttribute('aria-disabled')], [['a1', 'a2', 'a3'], 'true']);
  page.activate(head(page, 'queue-unmark-all'));
  head(page, 'queue-unmark-all').click();
  assert.deepStrictEqual([marked(page), parts(page, 'queue-unmark-all')], [[], []]);
  assert.ok(head(page, 'queue-save-flow').focused, 'the focus does not fall off the page');
});

test('by the key M a focused node is marked and unmarked in any state, the focus staying on it, and a press on the box that moves marks nothing', () => {
  const page = load();
  page.posted.length = 0;
  for (const [id, key] of [['a1', 'm'], ['a2', 'M'], ['a3', 'm']]) {
    page.activate(nodeOf(page, id));
    nodeOf(page, id).fire('keydown', { key });
    assert.ok(nodeOf(page, id).focused);
  }
  assert.deepStrictEqual(marked(page), ['a1', 'a2', 'a3']);
  nodeOf(page, 'a2').fire('keydown', { key: 'm' });
  for (const held of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }]) {
    nodeOf(page, 'a2').fire('keydown', { key: 'm', ...held });
  }
  frame(page).fire('keydown', { key: 'm' });
  assert.deepStrictEqual([marked(page), page.posted], [['a1', 'a3'], []]);
  assert.strictEqual(controlOf(page, 'a2', 'markNode')?.getAttribute('tabindex'), '-1');
  controlOf(page, 'a2', 'markNode')?.fire('pointerdown', { clientX: 300, clientY: 60 });
  frame(page).fire('pointermove', { clientX: 340, clientY: 60 });
  frame(page).fire('pointerup');
  assert.deepStrictEqual([marked(page), moves(page).length], [['a1', 'a3'], 1]);
});

const SAVED = {
  flows: [
    { name: 'Normal "one"', hover: '2 actions: Review requirements and Finish mission', nodes: [{ name: 'Review requirements', place: { x: 0, y: 0 } }, { name: 'Finish mission', place: { x: 260, y: -30 } }] },
    { name: 'Other', hover: '1 action: Auto-assign', nodes: [{ name: 'Auto-assign', place: { x: 0, y: 0 } }] },
  ],
};
/** The page showing `queue` beside the saved flows, nothing posted by it yet. */
function withFlows(queue: unknown = CANVAS): Page {
  const page = load(queue);
  page.send({ type: 'queue', queue, saved: SAVED });
  page.posted.length = 0;
  return page;
}
const flowsOf = (page: Page): FakeElement[] => parts(page, 'canvas-flow');
/** The outlines standing on the surface, each its words and where it stands there, rounded. */
const outlined = (page: Page): unknown[] =>
  (parts(page, 'canvas-surface')[0].children as FakeElement[]).filter((each) => each.has('canvas-outlines')).flatMap((group) => {
    const at = (each: FakeElement) => [...each.style.transform.matchAll(/-?[\d.]+(?=px)/g)].map(Number);
    return (group.children as FakeElement[]).map((each) => [text(each), ...at(each).map((value, way) => Math.round(value + at(group)[way]))]);
  });
/** The point of the window over the point `x`, `y` of the surface. */
function over(page: Page, x: number, y: number): { clientX: number; clientY: number } {
  const [left, top, zoom] = view(page);
  return { clientX: left + x * zoom, clientY: top + y * zoom };
}

test('the saved flows stand in a palette beside the canvas, one with none and one whose file cannot be read saying so, and no other redraw touches it', () => {
  const page = load({ ...CANVAS, nodes: [], lines: [] });
  const [palette] = parts(page, 'canvas-palette');
  assert.deepStrictEqual((palette.parentElement as FakeElement).children.map((each) => (each as FakeElement).className), ['canvas-palette', 'canvas']);
  assert.deepStrictEqual([flowsOf(page), text(parts(page, 'canvas-palette-note')[0])], [[], 'No flow is saved yet. Mark actions on the canvas and save them as a flow to use them again here.']);
  page.send({ type: 'queue', queue: CANVAS, saved: SAVED });
  assert.deepStrictEqual(flowsOf(page).map((each) => [each.tagName, each.type, text(each), each.title]), SAVED.flows.map(({ name, hover }) => ['button', 'button', name, `${name}\n${hover}`]));
  const before = flowsOf(page);
  page.send({ type: 'queue', queue: { ...CANVAS, paused: true }, saved: SAVED });
  assert.ok(flowsOf(page).every((each, at) => each === before[at]));
  page.send({ type: 'queue', queue: CANVAS, saved: { flows: [], failed: 'EACCES' } });
  assert.deepStrictEqual([flowsOf(page), text(parts(page, 'canvas-palette-note')[0])], [[], 'The saved flows could not be read: EACCES']);
});

test('a flow is dragged from the palette onto the canvas at every zoom, outlined where it would land, through a redraw too, and is posted with that place as it is let go', () => {
  for (const notches of [0, 6, -3]) {
    const page = withFlows();
    for (let step = 0; step < Math.abs(notches); step++) {
      frame(page).fire('wheel', { deltaY: Math.sign(notches) * 50, ctrlKey: true, clientX: 300, clientY: 200 });
    }
    const before = view(page);
    flowsOf(page)[0].fire('pointerdown', { clientX: -90, clientY: 80 });
    assert.deepStrictEqual(frame(page).captured, [1], 'the drag is the frame\'s from then on');
    frame(page).fire('pointermove', { clientX: -60, clientY: 80 });
    assert.deepStrictEqual([outlined(page), page.posted], [[], []], 'nothing stands while it is off the canvas');
    // Beside every node, beneath those of the mission.
    const at = over(page, 405, 256);
    frame(page).fire('pointermove', at);
    const stands = [['Review requirements', 300, 200], ['Finish mission', 560, 170]];
    assert.deepStrictEqual([outlined(page), dimmed(page), parts(page, 'target')], [stands, [], []]);
    page.send({ type: 'queue', queue: CANVAS, saved: { flows: [] } });
    assert.deepStrictEqual(outlined(page), stands);
    frame(page).fire('pointerup', at);
    const [posted, ...others] = page.posted as { place: { x: number; y: number } }[];
    assert.deepStrictEqual([others, { ...posted, place: [posted.place.x, posted.place.y].map(Math.round) }], [[], { type: 'placeFlow', name: 'Normal "one"', place: [300, 200] }]);
    assert.deepStrictEqual([outlined(page), view(page), moves(page)], [[], before, []], 'the page adds nothing itself');
  }
});

test('a flow let go on a node, or among the nodes, of a mission or an idea goes to that one, which is brought out meanwhile, and one let go beside them to none', () => {
  const page = withFlows();
  const mission = { nodes: ['a1', 'a2', 'a3'], dims: ['b1', 'b1>a3', 'z9>b1'] };
  const idea = { nodes: ['b1'], dims: ['a1', 'a2', 'a3', 'a1>a2', 'a2>a3', 'b1>a3'] };
  for (const [x, y, on, { nodes, dims }] of [
    [10, 10, 'a1', mission],
    [400, 100, 'a2', mission],
    // In the gap between two of its nodes, and beneath one of them, still among them all.
    [250, 60, 'a1', mission],
    [100, 140, 'a1', mission],
    [0, 350, 'b1', idea],
    // Nearest to the idea's one node, which has no others it could stand among.
    [-100, 280, undefined, { nodes: [], dims: [] }],
    [900, 50, undefined, { nodes: [], dims: [] }],
    [400, 400, undefined, { nodes: [], dims: [] }],
  ] as const) {
    // Panned so that the point lies in the middle of the frame.
    frame(page).fire('wheel', { deltaX: view(page)[0] - 400 + x, deltaY: view(page)[1] - 300 + y });
    flowsOf(page)[1].fire('pointerdown', { clientX: -90, clientY: 80 });
    const at = over(page, x, y);
    frame(page).fire('pointermove', at);
    assert.deepStrictEqual([parts(page, 'target').map((each) => each.dataset.node).sort(), dimmed(page)], [[...nodes].sort(), dims], `${x} ${y}`);
    frame(page).fire('pointerup', at);
    const [posted] = page.posted.splice(0) as { name: string; on?: string }[];
    assert.deepStrictEqual([posted.name, posted.on], ['Other', on], `${x} ${y}`);
    assert.deepStrictEqual(parts(page, 'target'), []);
  }
  frame(page).fire('pointerover', {});
  assert.deepStrictEqual(parts(page, 'canvas-settings'), [], 'no node is taken for clicked');
});

test('a flow let go off the canvas, one broken off, and another button on it ask for nothing', () => {
  const page = withFlows();
  const [flow] = flowsOf(page);
  for (const end of [
    () => {
      frame(page).fire('pointermove', { clientX: 300, clientY: 700 });
      frame(page).fire('pointerup', { clientX: 300, clientY: 700 });
    },
    () => frame(page).fire('pointercancel'),
  ]) {
    flow.fire('pointerdown', { clientX: -90, clientY: 80 });
    frame(page).fire('pointermove', { clientX: 300, clientY: 500 });
    assert.strictEqual(outlined(page).length, 2);
    end();
    assert.deepStrictEqual([outlined(page), page.posted, frame(page).has('dragging')], [[], [], false]);
  }
  flow.fire('pointerdown', { button: 2 });
  frame(page).fire('pointerup', { button: 2 });
  parts(page, 'canvas-palette')[0].fire('pointerdown');
  frame(page).fire('pointerup');
  assert.deepStrictEqual(page.posted, []);
});

test('by a key, and by a press that moves nothing, a flow is asked for with no place, once', () => {
  const page = withFlows();
  const [, flow] = flowsOf(page);
  assert.strictEqual(flow.getAttribute('tabindex'), undefined, 'a button is a stop of the Tab key');
  assert.strictEqual(flow.getAttribute('aria-label'), 'Put the flow Other on a mission or an idea. 1 action: Auto-assign');
  flow.fire('click', { detail: 0 });
  assert.deepStrictEqual(page.posted.splice(0), [{ type: 'placeFlow', name: 'Other' }]);
  flow.fire('pointerdown', { clientX: -90, clientY: 80 });
  frame(page).fire('pointerup', { clientX: -90, clientY: 80 });
  flow.fire('click', { detail: 1 });
  assert.deepStrictEqual(page.posted, [{ type: 'placeFlow', name: 'Other' }]);
  page.activate(flow);
  page.send({ type: 'queue', queue: CANVAS, saved: SAVED });
  assert.ok(flow.focused, 'the focus stays on it through a redraw');
});

test('the clocks tick while a node runs and stop with the last one', () => {
  let now = NOW;
  const page = loadScript('queue.js', undefined, { now: () => now * 1000 });
  post(page);
  now += 10;
  page.tick();
  assert.deepStrictEqual(parts(page, 'canvas-node-clock').map(text), ['1m 25s']);
  post(page);
  assert.strictEqual(page.intervals(), 1, 'a redraw stands no second interval');
  post(page, { nodes: [NODES[0]], lines: [] });
  assert.strictEqual(page.intervals(), 0);
});

test('the stylesheet cuts each line of a node to one, colours nodes and lines by their state alone, and leaves panning to the page', () => {
  const rules = stylesheetRules();
  const rule = (selector: string) => rules.find((each) => each.selectors.includes(selector))?.declarations;
  assert.strictEqual(rule('.canvas-node > div')?.get('white-space'), 'nowrap');
  assert.strictEqual(rule('.canvas-node > div')?.get('text-overflow'), 'ellipsis');
  // The five lines, the padding, and the border fill the height the page gives a node.
  const node = rule('.canvas-node');
  const [above] = (node?.get('padding') ?? '').split(' ').map(parseFloat);
  assert.strictEqual(5 * parseFloat(rule('.canvas-node > div')?.get('height') ?? '') + 2 * above + 2, parseFloat(nodeOf(load(), 'a1').style.height));
  assert.strictEqual(rule('.canvas')?.get('overflow'), 'clip', 'a focused node scrolls nothing');
  assert.strictEqual(rule('.canvas-lines')?.get('pointer-events'), 'none');
  assert.strictEqual(rule('.canvas-surface')?.get('transform-origin'), '0 0');
  assert.deepStrictEqual([rule('.queue-body')?.get('display'), rule('.canvas-settings')?.get('position'), rule('.canvas-settings')?.get('overflow-y')], ['flex', undefined, 'auto'], 'the settings stand beside the canvas and scroll by themselves');
  assert.strictEqual(rule('.canvas-settings-text')?.get('white-space'), 'pre-wrap', 'a text shows with its own lines');
  for (const name of ['dimmed', 'selected', 'shown', 'target', 'to-cut']) {
    const own = [rule(`.canvas-node.${name}`), rule(`.canvas-line.${name}`)].flatMap((each) => [...(each?.keys() ?? [])]);
    assert.ok(own.length > 0 && own.every((each) => ['opacity', 'outline', 'outline-offset', 'stroke-width'].includes(each)), `${name} takes no colour from the state`);
  }
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webview', 'queue.ts'), 'utf8');
  assert.doesNotMatch(source, /innerHTML|setAttribute\('style'|^import /m, 'neither markup, nor a style the content policy refuses, nor a library');
});
