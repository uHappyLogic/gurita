import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, begin, BETA, canvas, cause, choose, context, endRun, errors, FINISH, git, hooks, IDEAS, lay, load, MISSION_REMOVED, Module, nodeOf, notices, posts, queue, receivers, removeAt, REVIEW, REVIEW_IDEA, root, row, setPaused, states, stored, stub, terminals, until } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: what becomes of the queue as the
// project is opened again.

const OUT = path.join(__dirname, '..');

const { CUT_OFF } = require('../canvasUpkeep') as typeof import('../canvasUpkeep');

/**
 * Closes the editor and opens the project again over what `workspaceState` holds: the extension is
 * deactivated, its modules are loaded afresh, so that nothing kept in memory is left, and it is
 * activated. The runs going end with the editor, no close of their terminals told and no end file
 * written. `opening` is called with the fresh live read's module just before the activation.
 */
function reopen(opening?: (fresh: typeof import('../pane')) => void): typeof import('../pane') {
  (context.subscriptions as { dispose(): unknown }[]).splice(0).forEach((each) => each.dispose());
  terminals.length = errors.length = notices.length = 0;
  receivers.clear();
  posts.clear();
  for (const file of Object.keys(require.cache)) {
    if (file.startsWith(OUT + path.sep) && !file.startsWith(__dirname + path.sep)) {
      delete require.cache[file];
    }
  }
  Module._load = (request, parent, isMain) => (request === 'vscode' ? stub : load(request, parent, isMain));
  try {
    const fresh = require('../pane') as typeof import('../pane');
    const activated = require('../extension') as typeof import('../extension');
    opening?.(fresh);
    activated.activate(context);
    return fresh;
  } finally {
    Module._load = load;
  }
}

/** Waits long enough for a start the engine of the reopened extension `fresh` would make to have been made. */
async function calmAgain(fresh: typeof import('../pane')): Promise<void> {
  await fresh.untilReadSettled(context);
  await new Promise((resolve) => setTimeout(resolve, 60));
}

test('on the next opening a run cut off counts as stopped and holds its row and those waiting for it, while what is due starts by itself once the project was read', async () => {
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW, { waitsFor: 'a1' }), act('b2', ...FINISH)));
  await until(() => terminals.length === 1, 'the first action started');
  const { paused, nodes } = queue();
  const [done, waiting] = [act('i1', ...REVIEW_IDEA, { state: 'done' }), act('i2', ...REVIEW_IDEA)];
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused, nodes: [...nodes, ...row(IDEAS[0], done, waiting), ...row(IDEAS[1], act('j1', ...REVIEW_IDEA, { waitsFor: 'i1' }))] });

  const reads: string[] = [];
  const { createTerminal } = stub.window;
  let fresh: typeof import('../pane') | undefined;
  stub.window.createTerminal = (options) => {
    reads.push(fresh?.sessionRead().state ?? 'none');
    return createTerminal(options);
  };
  try {
    fresh = reopen();
    assert.deepStrictEqual(states(), { a1: 'stopped', a2: 'waiting', b1: 'waiting', b2: 'waiting', i1: 'done', i2: 'waiting', j1: 'waiting' }, 'the run is marked by the activation itself');
    assert.deepStrictEqual([terminals.length, fresh.sessionRead().state], [0, 'pending'], 'nothing starts before the project was read');
    await until(() => terminals.length === 2, 'both due actions started, with no view shown and no command run');
    await calmAgain(fresh);
  } finally {
    stub.window.createTerminal = createTerminal;
  }
  assert.deepStrictEqual(reads, ['read', 'read']);
  assert.deepStrictEqual(states(), { a1: 'stopped', a2: 'waiting', b1: 'waiting', b2: 'waiting', i1: 'done', i2: 'running', j1: 'running' });
  assert.deepStrictEqual([receivers.has('gurita.queue'), errors], [false, []], 'the window stays closed');

  assert.strictEqual(nodeOf('a1')?.note, CUT_OFF);
  choose('a1', 'runAgain');
  await until(() => states().a1 === 'running', 'the user set it going again');
  endRun(ALPHA);
  await until(() => states().a2 === 'running' && states().b1 === 'running', 'what it held goes on');
  assert.strictEqual(nodeOf('a1')?.note, undefined);
});

test('a run cut off after its work had landed is not judged by its commits, and counting it as done lets its row go on', async () => {
  const finished = 'mission_cut-off/';
  fs.cpSync(path.join(root, ALPHA), path.join(root, finished), { recursive: true });
  git('add', finished);
  git('commit', '-q', '-m', `Define ${finished}`);
  removeAt(finished, `Mission-finish: ${finished}\n\nCut off\n\n- It was built.`);
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: [row(finished, act('f1', ...FINISH, { state: 'running' })), row(ALPHA, act('a1', ...REVIEW, { waitsFor: 'f1' }))].flat() });
  for (let opening = 0; opening < 2; opening++) {
    const fresh = reopen();
    await calmAgain(fresh);
    assert.deepStrictEqual([states(), terminals.length], [{ f1: 'stopped', a1: 'waiting' }, 0], 'nor is it run again by itself, however often the project is opened');
  }
  choose('f1', 'countAsDone');
  await until(() => states().a1 === 'running', 'the row that waited for it started');
  assert.deepStrictEqual([states().f1, errors], ['done', []]);
});

test('a queue left paused stays paused on the next opening, its runs cut off marked, and goes on once it is resumed', async () => {
  lay(row(ALPHA, act('a1', ...REVIEW, { state: 'running' }), act('a2', ...FINISH)), row(BETA, act('b1', ...REVIEW)));
  const fresh = reopen();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.strictEqual(fresh.liveReadStarted(), false, 'with nothing to start the project is not read for it');
  await calmAgain(fresh);
  assert.deepStrictEqual([queue().paused, states(), terminals.length], [true, { a1: 'stopped', a2: 'waiting', b1: 'waiting' }, 0]);
  setPaused(false);
  await until(() => states().b1 === 'running', 'the row not cut off went on');
  assert.deepStrictEqual([states().a1, states().a2, errors], ['stopped', 'waiting', []]);
});

test('a run cut off whose mark cannot be kept is told, and its row stays held all the same', async () => {
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: [row(ALPHA, act('a1', ...REVIEW, { state: 'running' }), act('a2', ...FINISH))].flat() });
  hooks.failing = true;
  try {
    const fresh = reopen();
    await calmAgain(fresh);
  } finally {
    hooks.failing = false;
  }
  assert.deepStrictEqual([errors, states(), terminals.length], [['The queue could not be kept: the disk is full'], { a1: 'running', a2: 'waiting' }, 0]);
});

test('rows found held together as the project is opened share one notification, and no later opening repeats it, also from under a pause', async () => {
  const gone = 'mission_iota/';
  fs.cpSync(path.join(root, ALPHA), path.join(root, gone), { recursive: true });
  git('add', gone);
  git('commit', '-q', '-m', `Define ${gone}`);
  removeAt(gone, 'Drop the mission');
  const rows = [
    row(ALPHA, act('a1', ...REVIEW, { state: 'running' }), act('a2', ...FINISH)),
    row(gone, act('g1', ...REVIEW)),
    row(BETA, act('b1', ...FINISH, { waitsFor: 'removed' })),
    // A run that stopped before the editor closed told of itself.
    row(IDEAS[0], act('i1', ...REVIEW_IDEA, { state: 'stopped', told: true })),
    row(IDEAS[1], act('j1', ...REVIEW_IDEA, { waitsFor: 'a2' })),
  ];
  stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: rows.flat() });
  await calmAgain(reopen());
  await until(() => notices.length > 0, 'the held rows are told of');
  const held = [`${ALPHA}: Review requirements · ${CUT_OFF}`, `${gone}: Review requirements · ${MISSION_REMOVED}`, `${BETA}: Finish mission · An action it waits for is no longer in the queue`];
  assert.deepStrictEqual([notices, errors], [[`3 missions or ideas are held in the queue. ${held.join('; ')}.`], []]);
  assert.deepStrictEqual(queue().nodes.map((each) => each.told), [true, undefined, true, true, true, undefined]);

  await calmAgain(reopen());
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.deepStrictEqual(notices, [], 'the next opening repeats nothing');

  stored.set(canvas.CANVAS_QUEUE_KEY, { ...queue(), paused: true });
  const fresh = reopen();
  await calmAgain(fresh);
  setPaused(false);
  await until(() => cause('g1') === MISSION_REMOVED, 'the cause is found again as the queue is resumed');
  await calmAgain(fresh);
  assert.deepStrictEqual([notices, terminals.length], [[], 0], 'nor does resuming a queue opened under a pause');

  choose('a1', 'runAgain');
  await until(() => states().a1 === 'running', 'the user set the row cut off going');
  await calmAgain(reopen());
  await until(() => notices.length > 0, 'its run cut off again is a new hold');
  assert.deepStrictEqual(notices, [`${ALPHA} is held in the queue: Review requirements · ${CUT_OFF}.`]);
});
