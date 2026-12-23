import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FakeElement, FakeText, Page, loadScript, stylesheetRules } from './fakePage';

// The queue's window's page script, run against the small stand-in for the DOM in `fakePage.ts`.

const NOW = 1_000_000;

const WAITING = { id: 'a3', name: 'Finish mission', state: 'waiting', line: 'claude', hover: 'Finish mission\n\nVariant: claude' };
const LANES = [
  {
    id: 'row-a',
    kind: 'mission',
    title: 'Alpha <b>',
    path: 'mission_alpha/',
    boxes: [
      { id: 'a1', name: 'Review requirements', state: 'done', line: 'Finished', hover: 'one' },
      { id: 'a2', name: 'Complete tasks', state: 'running', line: 'Build It', started: NOW - 75, hover: 'two' },
      WAITING,
    ],
  },
  {
    id: 'row-b',
    kind: 'idea',
    title: 'Beta',
    path: 'ideas/beta/',
    boxes: [
      { id: 'b1', name: 'Give input', state: 'stopped', subject: 'Which cache', line: 'On line 1 of 2', hover: 'three' },
      { id: 'b2', name: 'Promote to mission', state: 'waiting', line: 'default', hover: 'four', wait: { text: 'Waits for Finish mission of Alpha', direction: 'above', over: false } },
      { id: 'b3', name: 'Answer', state: 'skipped', line: 'Passed over without a run', hover: 'five', wait: { text: 'Waits for an action no longer in the queue', over: true } },
    ],
  },
];

function load(queue: unknown = { paused: false, lanes: LANES }): Page {
  const page = loadScript('queue.js', undefined, { now: () => NOW * 1000 });
  page.send({ type: 'queue', queue });
  return page;
}

function parts(node: FakeElement, name: string): FakeElement[] {
  return node.all().filter((each) => each.has(name));
}

function text(node: FakeElement | FakeText): string {
  return node instanceof FakeText ? node.textContent : node.children.length > 0 ? node.children.map(text).join('') : node.textContent;
}

test('the page posts ready on loading and draws one reading line until the first answer', () => {
  const page = loadScript('queue.js');
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }]);
  page.send({ type: 'other' });
  page.send({ type: 'queue', queue: null });
  assert.deepStrictEqual(page.root.children.map(text), ['Reading the queue…']);
});

test('one lane per row names its mission or idea and holds its actions as boxes in their order', () => {
  const lanes = parts(load().root, 'queue-lane');
  assert.deepStrictEqual(lanes.map((lane) => text(parts(lane, 'queue-lane-head')[0])), ['MissionAlpha <b>mission_alpha/', 'IdeaBetaideas/beta/']);
  assert.deepStrictEqual(
    lanes.map((lane) => parts(lane, 'queue-box-name').map(text)),
    [['Review requirements', 'Complete tasks', 'Finish mission'], ['Give input', 'Promote to mission', 'Answer']],
  );
  const [track] = parts(lanes[0], 'queue-track');
  assert.strictEqual(track.tagName, 'ol', 'the order is told to a screen reader too');
  assert.strictEqual(track.getAttribute('tabindex'), '0', 'the track is reached and scrolled by keyboard');
});

test('every box has the same four lines, whatever it holds, with its hover text, and the window has no details area', () => {
  const page = load();
  const boxes = parts(page.root, 'queue-box');
  assert.deepStrictEqual(
    boxes.map((box) => box.children.map(text)),
    [
      ['Review requirements', 'Done', '', 'Finished'],
      ['Complete tasks', 'Running', '', '1m 15s · Build It'],
      ['Finish mission', 'Waiting', '', 'claude'],
      ['Give input', 'Stopped', 'Which cache', 'On line 1 of 2'],
      ['Promote to mission', 'Waiting', '', 'default'],
      ['Answer', 'Skipped', '', 'Passed over without a run'],
    ],
  );
  assert.deepStrictEqual(boxes.map((box) => box.title), ['one', 'two', WAITING.hover, 'three', 'four', 'five']);
  assert.deepStrictEqual((page.root.children[0] as FakeElement).children.map((each) => (each as FakeElement).className), ['queue-head', 'queue-lane', 'queue-lane']);
});

test('a running action whose task waits for the user is marked as waiting for them, apart from one still to start, in the same four lines', () => {
  const running = { ...LANES[0].boxes[1], waitsForUser: true };
  const page = load({ paused: false, lanes: [{ ...LANES[0], boxes: [running, WAITING] }] });
  const boxes = parts(page.root, 'queue-box');
  assert.deepStrictEqual(boxes.map((box) => box.children.map(text)), [
    ['Complete tasks', 'Waiting for you', '', '1m 15s · Build It'],
    ['Finish mission', 'Waiting', '', 'claude'],
  ]);
  assert.deepStrictEqual(boxes.map((box) => box.className), ['queue-box running waits-for-user', 'queue-box waiting']);
  assert.ok(stylesheetRules().some((rule) => rule.selectors.includes('.queue-box.waits-for-user')), 'the mark has a look of its own');
  page.send({ type: 'queue', queue: { paused: false, lanes: LANES } });
  assert.strictEqual(parts(page.root, 'waits-for-user').length, 0, 'the mark goes with the wait');
});

test('a wait is a mark drawn ahead of the box that waits, with an arrow towards the other row, and takes no input', () => {
  const page = load();
  const marks = parts(page.root, 'queue-wait');
  assert.deepStrictEqual(marks.map(text), ['↑Waits for Finish mission of Alpha', 'Waits for an action no longer in the queue']);
  assert.deepStrictEqual(marks.map((mark) => mark.has('over')), [false, true]);
  const step = marks[0].parentElement as FakeElement;
  assert.deepStrictEqual(step.children.map((each) => (each as FakeElement).className), ['control queue-add', 'queue-wait', 'queue-action']);
  const before = page.posted.length;
  for (const mark of marks) {
    assert.ok(mark.all().every((each) => !['button', 'a', 'input', 'select'].includes(each.tagName) && each.getAttribute('tabindex') === undefined));
    mark.click();
  }
  assert.strictEqual(page.posted.length, before);
});

test('one control pauses the whole queue, and resumes it while it is paused', () => {
  const page = load();
  const buttons = () => parts(page.root, 'queue-pause');
  assert.deepStrictEqual(buttons().map(text), ['Pause queue']);
  assert.match(text(parts(page.root, 'queue-status')[0]), /^The queue is running/);
  buttons()[0].click();
  page.send({ type: 'queue', queue: { paused: true, lanes: LANES } });
  assert.deepStrictEqual(buttons().map(text), ['Resume queue']);
  assert.match(text(parts(page.root, 'queue-status')[0]), /^The queue is paused/);
  buttons()[0].click();
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'setPaused', paused: true }, { type: 'setPaused', paused: false }]);
});

test('a button beside the one adding a row adds a series, asked for by the extension, and keeps the focus over a redraw', () => {
  const page = load();
  const [series] = parts(page.root, 'queue-add-series');
  assert.deepStrictEqual([series.tagName, series.type, text(series), series.disabled], ['button', 'button', 'Add a series', false]);
  series.click();
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'addSeries' }]);
  page.activate(series);
  page.send({ type: 'queue', queue: { paused: false, lanes: LANES } });
  assert.ok(parts(page.root, 'queue-add-series')[0].focused);
});

test('a button adds a row, and one stands at every place of a lane an action can be added at, reached by keyboard', () => {
  const page = load();
  const [addRow] = parts(page.root, 'queue-add-row');
  assert.strictEqual(text(addRow), 'Add a mission or an idea');
  addRow.click();
  const lanes = parts(page.root, 'queue-lane');
  // What stands on each track, in its order: a button by its label, a box by its name.
  const places = lanes.map((lane) =>
    lane
      .all()
      .filter((each) => each.has('queue-add') || each.has('queue-box-name'))
      .map((each) => (each.has('queue-add') ? `+ ${each.getAttribute('aria-label')}` : text(each))),
  );
  assert.deepStrictEqual(places, [
    ['Review requirements', 'Complete tasks', '+ Add an action before Finish mission', 'Finish mission', '+ Add an action at the end of Alpha <b>'],
    ['Give input', '+ Add an action before Promote to mission', 'Promote to mission', 'Answer', '+ Add an action at the end of Beta'],
  ]);
  const adds = parts(page.root, 'queue-add');
  assert.ok([addRow, ...adds].every((each) => each.tagName === 'button' && each.type === 'button' && !each.disabled));
  adds.forEach((each) => each.click());
  assert.deepStrictEqual(page.posted.slice(1), [
    { type: 'addRow' },
    { type: 'addAction', row: 'row-a', before: 'a3' },
    { type: 'addAction', row: 'row-a' },
    { type: 'addAction', row: 'row-b', before: 'b2' },
    { type: 'addAction', row: 'row-b' },
  ]);
  page.activate(adds[0]);
  page.send({ type: 'queue', queue: { paused: false, lanes: LANES } });
  assert.ok(parts(page.root, 'queue-add')[0].focused, 'a redraw keeps the focus on it');
});

/** A lane of waiting boxes, each given the changes the extension posts for its place. */
function waitingLane(...ids: string[]): unknown {
  const boxes = ids.map((id, at) => ({
    id,
    name: `Action ${id}`,
    state: 'waiting',
    hover: id,
    changes: { earlier: at > 0, later: at < ids.length - 1, variant: id !== 'plain', text: id === 'typed' },
  }));
  return { paused: false, lanes: [{ ...LANES[0], boxes }] };
}

test("a waiting action's box has a button for each change it takes, one that runs or is done has none, and nothing can be dragged", () => {
  const page = load(waitingLane('typed', 'plain'));
  const groups = parts(page.root, 'queue-changes');
  const buttons = groups.map((group) => parts(group, 'queue-change'));
  assert.deepStrictEqual(buttons.map((each) => each.map(text)), [['←', '→', 'Variant', 'Text', 'Wait', '✕'], ['←', '→', 'Wait', '✕']]);
  assert.deepStrictEqual(buttons[1].map((each) => each.getAttribute('aria-label')), [
    'Move Action plain earlier in its row',
    'Move Action plain later in its row',
    'Set or remove what Action plain waits for',
    'Remove Action plain from the queue',
  ]);
  assert.ok(buttons.flat().every((each) => each.tagName === 'button' && each.type === 'button' && !each.disabled && each.getAttribute('tabindex') === undefined), 'each is reached by keyboard');
  buttons.flat().forEach((each) => each.click());
  const change = (action: string, ...changes: string[]) => changes.map((each) => ({ type: 'changeAction', action, change: each }));
  assert.deepStrictEqual(page.posted.slice(1), [...change('typed', 'later', 'variant', 'text', 'wait', 'remove'), ...change('plain', 'earlier', 'wait', 'remove')], 'a move past the end of the row posts nothing');

  const started = load();
  assert.strictEqual(parts(started.root, 'queue-changes').length, 6, 'the line keeps its space beneath every box');
  assert.ok(parts(started.root, 'queue-change').every((each) => each.dataset.focus?.endsWith('-b1')), 'the stopped one alone has any');
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webview', 'queue.ts'), 'utf8');
  assert.doesNotMatch(source, /draggable|dragstart|pointerdown|mousedown/);
});

test('the box of a stopped action offers three choices, each posted for it, and the focus goes to its lane as the choice is made', () => {
  const page = load();
  const [group] = parts(page.root, 'queue-changes').filter((each) => parts(each, 'queue-change').length > 0);
  assert.strictEqual(group.getAttribute('aria-label'), 'Go on after Give input stopped');
  const choices = parts(group, 'queue-change');
  assert.deepStrictEqual(choices.map(text), ['Run again', 'Count as done', 'Remove']);
  assert.ok(choices.every((each) => each.tagName === 'button' && !each.disabled && each.getAttribute('aria-disabled') === undefined));
  choices.forEach((each) => each.click());
  assert.deepStrictEqual(page.posted.slice(1), ['runAgain', 'countAsDone', 'remove'].map((change) => ({ type: 'changeAction', action: 'b1', change })));
  page.activate(choices[1]);
  const [input, ...others] = LANES[1].boxes;
  page.send({ type: 'queue', queue: { paused: false, lanes: [LANES[0], { ...LANES[1], boxes: [{ ...input, state: 'done', line: 'Finished' }, ...others] }] } });
  assert.deepStrictEqual(parts(page.root, 'queue-change'), [], 'none is left once it is done');
  assert.strictEqual(page.root.querySelector('[data-focus="track-row-b"]')?.focused, true);
});

test('an action not recorded is marked so with its question and the reason, and has buttons to copy what it kept, use it again, and dismiss it', () => {
  const lost = { id: 'n1', name: 'Answer', state: 'notRecorded', subject: 'Which cache', line: 'Its question is not open any more', hover: 'Answer\nQuestion: Which cache\nIts question is not open any more\n\nOn disk.' };
  const lane = { ...LANES[0], completed: false, clearable: false, boxes: [LANES[0].boxes[0], lost, WAITING] };
  const page = load({ paused: false, clearable: true, lanes: [lane] });
  const box = parts(page.root, 'queue-box')[1];
  assert.deepStrictEqual(box.children.map(text), ['Answer', 'Not recorded', 'Which cache', 'Its question is not open any more']);
  assert.ok(box.has('notRecorded'));
  assert.strictEqual(box.title, lost.hover, 'what the user gave is read whole there');
  assert.deepStrictEqual([parts(page.root, 'queue-lane-done'), parts(page.root, 'queue-lane-control')], [[], []], 'its lane is neither marked done nor cleared');
  const buttons = parts(parts(page.root, 'queue-changes')[1], 'queue-change');
  assert.deepStrictEqual(buttons.map((each) => [text(each), each.getAttribute('aria-label')]), [
    ['Copy', 'Copy what Answer did not record'],
    ['Use again', 'Use what Answer did not record for a new action'],
    ['Dismiss', 'Dismiss Answer from the queue, with what it did not record'],
  ]);
  assert.ok(buttons.every((each) => each.tagName === 'button' && !each.disabled), 'each is reached by keyboard');
  buttons.forEach((each) => each.click());
  assert.deepStrictEqual(page.posted.slice(1), ['copy', 'useAgain', 'dismiss'].map((change) => ({ type: 'changeAction', action: 'n1', change })));
  page.activate(buttons[2]);
  page.send({ type: 'queue', queue: { paused: false, clearable: true, lanes: [{ ...lane, boxes: [lane.boxes[0], WAITING] }] } });
  assert.strictEqual(page.root.querySelector('[data-focus="track-row-a"]')?.focused, true, 'the lane takes the focus of the one dismissed');
});

test('the focus follows an action moved by keyboard, to the end of its row too, and goes to the lane once its action is removed', () => {
  const page = load(waitingLane('a', 'b', 'c'));
  const named = (focus: string) => page.root.querySelector(`[data-focus="${focus}"]`);
  const later = named('later-b') as FakeElement;
  page.activate(later);
  later.click();
  page.send({ type: 'queue', queue: waitingLane('a', 'c', 'b') });
  const drawn = named('later-b') as FakeElement;
  assert.deepStrictEqual([drawn.focused, drawn.scrolledTo, drawn.getAttribute('aria-disabled')], [true, true, 'true']);
  page.activate(drawn);
  page.send({ type: 'queue', queue: waitingLane('a', 'c', 'b') });
  assert.deepStrictEqual([named('later-b')?.focused, named('later-b')?.scrolledTo], [true, false], 'a redraw nobody asked for scrolls to nothing');
  page.activate(named('remove-c') as FakeElement);
  page.send({ type: 'queue', queue: waitingLane('a', 'b') });
  assert.strictEqual(named('track-row-a')?.focused, true);
  page.activate(named('remove-a') as FakeElement);
  page.send({ type: 'queue', queue: waitingLane() });
  assert.strictEqual(named('add-last-row-a')?.focused, true, 'an emptied lane has its add button alone');
});

const DONE_LANE = { ...LANES[0], completed: true, clearable: true, boxes: [LANES[0].boxes[0], { ...LANES[0].boxes[0], id: 'a9', state: 'skipped' }] };

test('a completed row stays in its place at full size, marked done, and a control clears it alone or everything done', () => {
  const page = load({ paused: false, clearable: true, lanes: [DONE_LANE, LANES[1]] });
  const lanes = parts(page.root, 'queue-lane');
  assert.deepStrictEqual(lanes.map((lane) => parts(lane, 'queue-box').length), [2, 3], 'every box stands');
  assert.deepStrictEqual(lanes.map((lane) => parts(lane, 'queue-lane-done').map(text)), [['Done'], []]);
  const [clear, ...others] = parts(page.root, 'queue-lane-control');
  assert.deepStrictEqual([text(clear), clear.getAttribute('aria-label'), others.length], ['Clear row', 'Clear the row of Alpha <b> from the queue', 0]);
  const [all] = parts(page.root, 'queue-clear-done');
  assert.strictEqual(text(all), 'Clear everything done');
  assert.ok([clear, all].every((each) => each.tagName === 'button' && each.type === 'button' && !each.disabled));
  clear.click();
  all.click();
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'clearRow', row: 'row-a' }, { type: 'clearDone' }]);
});

test('with nothing done the control clearing it is idle but keeps the focus, which a cleared row hands on to it', () => {
  const all = (page: Page) => parts(page.root, 'queue-clear-done')[0];
  const page = load({ paused: false, clearable: true, lanes: [DONE_LANE, LANES[1]] });
  page.activate(parts(page.root, 'queue-lane-control')[0]);
  page.send({ type: 'queue', queue: { paused: false, clearable: false, lanes: [LANES[1]] } });
  assert.deepStrictEqual([all(page).focused, all(page).getAttribute('aria-disabled'), all(page).disabled], [true, 'true', false]);
  all(page).click();
  assert.strictEqual(page.posted.length, 1);
  page.activate(all(page));
  page.send({ type: 'queue', queue: { paused: false, clearable: true, lanes: [] } });
  assert.deepStrictEqual([all(page).focused, all(page).getAttribute('aria-disabled')], [true, undefined]);
});

test("a finished mission's row has a button opening its window, and no other row has", () => {
  const page = load({ paused: false, clearable: true, lanes: [{ ...DONE_LANE, finished: true }, DONE_LANE] });
  const lanes = parts(page.root, 'queue-lane').map((lane) => parts(lane, 'queue-lane-control'));
  assert.deepStrictEqual(lanes.map((each) => each.map(text)), [['Open finished mission', 'Clear row'], ['Clear row']]);
  assert.strictEqual(lanes[0][0].getAttribute('aria-label'), 'Open the finished mission Alpha <b>');
  lanes[0][0].click();
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'openFinished', row: 'row-a' }]);
});

test('an empty queue and a row with no action each say so', () => {
  const page = load({ paused: false, lanes: [] });
  assert.deepStrictEqual(parts(page.root, 'queue-empty').map(text), ['Nothing is queued.']);
  page.send({ type: 'queue', queue: { paused: false, lanes: [{ ...LANES[0], boxes: [] }] } });
  assert.deepStrictEqual(parts(page.root, 'queue-lane-empty').map(text), ['No action is queued on it.']);
  parts(page.root, 'queue-add')[0].click();
  assert.deepStrictEqual(page.posted.at(-1), { type: 'addAction', row: 'row-a' });
});

test('the clocks tick while an action runs and stop with the last one', () => {
  let now = NOW;
  const page = loadScript('queue.js', undefined, { now: () => now * 1000 });
  page.send({ type: 'queue', queue: { paused: false, lanes: LANES } });
  assert.strictEqual(page.intervals(), 1);
  now += 10;
  page.tick();
  assert.deepStrictEqual(parts(page.root, 'queue-clock').map(text), ['1m 25s']);
  page.send({ type: 'queue', queue: { paused: false, lanes: LANES } });
  assert.strictEqual(page.intervals(), 1, 'a redraw stands no second interval');
  page.send({ type: 'queue', queue: { paused: false, lanes: [LANES[1]] } });
  assert.strictEqual(page.intervals(), 0);
});

test("a redraw keeps each track's scroll position, the page's, and the focus", () => {
  const page = load();
  const [first, second] = parts(page.root, 'queue-track');
  first.scrollLeft = 120;
  second.scrollLeft = 40;
  page.scroll(30);
  page.activate(second);
  page.send({ type: 'queue', queue: { paused: false, lanes: [LANES[1], LANES[0]] } });
  const tracks = parts(page.root, 'queue-track');
  assert.deepStrictEqual(tracks.map((track) => track.scrollLeft), [40, 120], "each by its row, whatever its place");
  assert.strictEqual(page.scrolled.at(-1), 30);
  assert.deepStrictEqual(tracks.map((track) => track.focused), [true, false]);
});

test('the stylesheet gives every box one fixed size, scrolls a track along its length, and keeps the pointer off a mark', () => {
  const rules = stylesheetRules();
  const rule = (selector: string) => rules.find((each) => each.selectors.includes(selector))?.declarations;
  assert.match(rule('.queue-box')?.get('width') ?? '', /em$/);
  assert.match(rule('.queue-box')?.get('height') ?? '', /em$/);
  assert.strictEqual(rule('.queue-box > div')?.get('text-overflow'), 'ellipsis');
  for (const state of ['waiting', 'running', 'done', 'stopped', 'skipped', 'notRecorded']) {
    const own = rule(`.queue-box.${state}`);
    assert.ok(own === undefined || !['width', 'height', 'padding'].some((name) => own.has(name)), `${state} keeps the size`);
  }
  assert.strictEqual(rule('.queue-track')?.get('flex-wrap'), 'nowrap');
  assert.strictEqual(rule('.queue-track')?.get('overflow-x'), 'auto');
  assert.strictEqual(rule('.queue-step')?.get('flex'), 'none');
  assert.strictEqual(rule('.queue-wait')?.get('pointer-events'), 'none');
});
