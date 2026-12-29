import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, Action, ALPHA, begin, BETA, calm, cause, change, choose, context, CONVERGED, define, endRun, errors, FINISH, git, lines, NO_QUESTIONS, Node, nodeOf, notices, pane, PLAIN_IDEA, promote, PROMOTE, QUESTIONS, REVIEW, root, ROUND, row, runOf, setPaused, states, terminals, until, withQuestions } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: conditions and the ways taken
// behind them.

/** A condition asking for open questions. */
const ask = (id: string): Action => act(id, '', '', { run: { kind: 'condition', asks: 'openQuestions' } });

/** `nodes` with the waits of those `lines` names in place of their own, a condition's written with the exit the line leaves, such as `c.yes`. */
const joined = (nodes: Node[], waits: Record<string, string[]>): Node[] =>
  nodes.map((node) => {
    if (waits[node.id] === undefined) {
      return node;
    }
    const split = waits[node.id].map((each) => each.split('.'));
    const exits = Object.fromEntries(split.filter(([, exit]) => exit !== undefined)) as Node['exits'];
    return { ...node, waitsFor: split.map(([id]) => id), ...(Object.keys(exits!).length === 0 ? {} : { exits }) };
  });

/** On ALPHA `first`, the condition c behind it, y and n on its two ways, and m where they meet. */
const branch = (first: readonly [string, string]): Node[] =>
  joined(row(ALPHA, act('a1', ...first), ask('c'), act('y', ...REVIEW), act('n', ...ROUND), act('m', ...FINISH)), { y: ['c.yes'], n: ['c.no'], m: ['y', 'n'] });

const LEFT = { yes: 'Not on the way taken: Open questions left? Yes', no: 'Not on the way taken: Open questions left? No' };

/** Writes `text` as ALPHA's question document. */
const asks = (text: string): void => fs.writeFileSync(path.join(root, ALPHA, 'open_questions.xml'), text);

test('a branch goes the way its mission stands as the run before it ends, passes the other way over with a note, and goes on where both meet', async () => {
  await withQuestions(NO_QUESTIONS, async () => {
    for (const [text, outcome, taken, left] of [[QUESTIONS, 'yes', 'y', 'n'], [NO_QUESTIONS, 'no', 'n', 'y']] as const) {
      // The document stands the other way until the run changes it.
      asks(text === QUESTIONS ? NO_QUESTIONS : QUESTIONS);
      await begin(branch(REVIEW), joined(row(BETA, act('b1', ...REVIEW)), { b1: [left] }));
      await until(() => states().a1 === 'running', 'the run before the branch started');
      await calm();
      assert.deepStrictEqual(states(), { a1: 'running', c: 'waiting', y: 'waiting', n: 'waiting', m: 'waiting', b1: 'waiting' });
      asks(text);
      endRun(ALPHA);
      await until(() => states()[taken] === 'running' && states().b1 === 'running', 'the way taken went on, and the other mission waiting for the one passed over');
      assert.deepStrictEqual([states().c, nodeOf('c')?.outcome, states()[left], nodeOf(left)?.note, states().m], ['done', outcome, 'skipped', LEFT[outcome], 'waiting']);
      endRun(ALPHA);
      await until(() => states().m === 'running', 'the node where both ways meet started');
      assert.deepStrictEqual([terminals.length, errors, notices], [4, [], []]);
    }
  });
});

test('a branch is decided in the one write that marks the end, also under a pause, and a question asked since changes nothing', async () => {
  await begin(branch(REVIEW));
  await until(() => states().a1 === 'running', 'the run before the branch started');
  setPaused(true);
  endRun(ALPHA);
  await until(() => states().a1 === 'done', 'the end is marked');
  assert.deepStrictEqual(states(), { a1: 'done', c: 'done', y: 'skipped', n: 'waiting', m: 'waiting' });
  await withQuestions(QUESTIONS, async () => {
    setPaused(false);
    await until(() => states().n === 'running', 'the way taken went on');
    assert.deepStrictEqual([states().y, terminals.length], ['skipped', 2]);
  });
});

test('a branch behind a stopped run takes no way until the user sets that one going or counts it as done', async () => {
  await withQuestions(QUESTIONS, async () => {
    await begin(branch(REVIEW));
    await until(() => states().a1 === 'running', 'the run before the branch started');
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'stopped', 'the stop is marked');
    await calm();
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'stopped', c: 'waiting', y: 'waiting', n: 'waiting', m: 'waiting' }, 1]);
    choose('a1', 'runAgain');
    await until(() => terminals.length === 2, 'it runs again');
    endRun(ALPHA, { outcome: 'stopped' });
    await until(() => states().a1 === 'stopped', 'and stopped again');
    choose('a1', 'countAsDone');
    await until(() => states().y === 'running', 'the way taken went on');
    assert.deepStrictEqual([states().c, states().n], ['done', 'skipped']);
  });
});

test('a branch behind a round that leaves no open question ends the rounds skipped, a round on the way taken running', async () => {
  const rounds = [act('a1', ...ROUND), act('a2', ...ROUND), ask('c'), act('y', ...ROUND), act('n', ...ROUND), act('n2', ...ROUND)];
  await begin(joined(row(ALPHA, ...rounds), { y: ['c.yes'], n: ['c.no'], n2: ['n'] }));
  await until(() => states().a1 === 'running', 'the first round started');
  endRun(ALPHA);
  await until(() => states().n === 'running', 'the round on the way taken runs');
  assert.deepStrictEqual(states(), { a1: 'done', a2: 'skipped', c: 'done', y: 'skipped', n: 'running', n2: 'waiting' });
  assert.deepStrictEqual([nodeOf('a2')?.note, nodeOf('y')?.note], [CONVERGED, LEFT.no]);
  endRun(ALPHA);
  await until(() => states().n2 === 'skipped', 'and the one behind it is skipped as behind any round');

  await withQuestions(QUESTIONS, async () => {
    await begin(joined(row(ALPHA, act('a1', ...ROUND), ask('c'), act('y', ...ROUND), act('n', ...ROUND)), { y: ['c.yes'], n: ['c.no'] }));
    await until(() => states().a1 === 'running', 'the round started');
    endRun(ALPHA);
    await until(() => states().y === 'running', 'a question left leads the other way');
    assert.strictEqual(nodeOf('n')?.note, LEFT.yes);
  });
});

test('a branch whose question document cannot be read holds both its ways with the cause, and is decided once it can', async () => {
  await withQuestions(undefined, async () => {
    await begin(branch(REVIEW));
    await until(() => states().a1 === 'running', 'the run before the branch started');
    endRun(ALPHA);
    await until(() => cause('c') !== undefined, 'the condition is held');
    assert.strictEqual(cause('c'), 'The open questions could not be read: open_questions.xml is missing');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'done', c: 'waiting', y: 'waiting', n: 'waiting', m: 'waiting' }, 1]);
    await until(() => notices.length === 1, 'the hold is told of');
    asks(QUESTIONS);
    pane.refreshMissions(context);
    await until(() => states().y === 'running', 'the way taken went on');
    assert.deepStrictEqual([states().n, cause('c')], ['skipped', undefined]);
  });
});

test('a branch laid out behind what was done before is decided as its flow is started, and tells the queue done where it leaves nothing', async () => {
  await begin(joined(row(ALPHA, act('a1', ...REVIEW, { state: 'done' }), { ...ask('c'), released: false }, act('y', ...REVIEW, { released: false })), { y: ['c.yes'] }));
  await calm();
  assert.deepStrictEqual([states(), notices], [{ a1: 'done', c: 'waiting', y: 'waiting' }, []]);
  change((now) => lines.startFlow(now, 'c'));
  await until(() => states().y === 'skipped', 'the branch is decided');
  await until(() => notices.length > 0, 'the queue is told done');
  assert.deepStrictEqual([states().c, notices, terminals.length], ['done', ['The whole queue is done.'], 0]);
});

test('a branch behind a promotion asks the mission made, and one on a mission finished meanwhile is passed over', async () => {
  const [idea, mission] = ['ideas/fork/', 'mission_fork/'];
  await define(idea, PLAIN_IDEA);
  await begin(joined(row(idea, act('p', ...PROMOTE), ask('c'), act('y', ...REVIEW), act('n', ...FINISH)), { y: ['c.yes'], n: ['c.no'] }));
  await until(() => states().p === 'running', 'the promotion started');
  promote(idea, mission, 'The fork');
  fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), QUESTIONS);
  endRun(idea);
  await until(() => states().y === 'running', 'the way taken went on');
  assert.deepStrictEqual([states().n, nodeOf('c')?.subject.path, runOf(mission).env.GURITA_PATH], ['skipped', mission, mission]);

  await begin(joined(row(mission, act('f', ...FINISH), ask('c'), act('y', ...REVIEW)), { y: ['c.yes'] }), row(BETA, act('b1', ...REVIEW, { waitsFor: 'c' })).map((node) => ({ ...node, exits: { c: 'yes' as const } })));
  await until(() => states().f === 'running', 'the finish started');
  git('rm', '-r', '-q', '-f', mission);
  git('commit', '-q', '-m', `Mission-finish: ${mission}`);
  endRun(mission);
  await until(() => states().b1 === 'running', "another mission's wait on it is over");
  assert.deepStrictEqual([states().c, nodeOf('c')?.note, states().y], ['skipped', 'Its mission is already finished', 'skipped']);
});
