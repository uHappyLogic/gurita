import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, begin, BETA, calm, canvas, cause, change, changes, choose, context, define, endRun, errors, FINISH, git, IDEA_HANDED_OVER, IDEA_REMOVED, inLine, lines, MISSION_FINISHED, NO_IDEA_NAMED, nodeOf, NOT_PROMOTED, notes, opened, openIdeaWindow, pane, PLAIN_IDEA, promote, PROMOTE, queue, receivers, removeAt, REVIEW, REVIEW_IDEA, root, row, rowStates, runOf, setPaused, states, stored, terminals, until } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: an idea's actions going on as
// those of the mission made of it.

/** The titles of the mission windows made since `from` windows stood. */
const missionWindows = (from: number): string[] => opened.slice(from).flatMap(([type, title]) => (type === 'gurita.mission' ? [title] : []));

/** Clicks the promotion in the window of the idea at `idea`. */
async function promoteByHand(idea: string): Promise<void> {
  openIdeaWindow(context, idea);
  receivers.get('gurita.idea')?.({ type: 'ready' });
  await calm();
  receivers.get('gurita.idea')?.({ type: 'runButton', idea, button: 'promoteIdea', variant: PROMOTE[1] });
}

test("an idea's row goes on as its mission's once the queued promotion lands, its actions run there, and the mission's window stays closed", async () => {
  const [idea, mission] = ['ideas/journey/', 'mission_journey/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('p', ...PROMOTE), act('r', ...REVIEW), act('f', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'r' })));
  await until(() => states().p === 'running', 'the promotion started');
  const from = opened.length;
  promote(idea, mission, 'The journey');
  pane.refreshMissions(context);
  await calm();
  assert.deepStrictEqual([inLine(idea).length, inLine(mission)], [3, []], "the nodes are the idea's until the run ended");
  endRun(idea);
  await until(() => states().r === 'running', 'the first action on the mission started');
  assert.deepStrictEqual(inLine(mission).map(({ id, subject }) => [id, subject]), ['p', 'r', 'f'].map((id) => [id, { kind: 'mission', path: mission, title: 'The journey', idea }]));
  assert.deepStrictEqual(inLine(idea), [], 'none is left with the idea');
  assert.strictEqual(runOf(mission).env.GURITA_PATH, mission);
  assert.strictEqual(states().b1, 'waiting');
  endRun(mission);
  await until(() => states().f === 'running' && states().b1 === 'running', 'the row waiting for one single action of it started');
  assert.deepStrictEqual([missionWindows(from), errors], [[], []]);
});

test('with no promotion ahead of it an action on the mission holds the row with the cause, until one is put there or it is removed', async () => {
  const [idea, mission] = ['ideas/behind/', 'mission_behind/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('p', ...PROMOTE), act('r', ...REVIEW)), row(BETA, act('b1', ...FINISH, { waitsFor: 'p' })));
  await until(() => states().p === 'running', 'the promotion started');
  await begin(row(idea, act('r', ...REVIEW), act('p', ...PROMOTE), act('f', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'r' })));
  await until(() => cause('r') === NOT_PROMOTED, 'the cause is shown');
  assert.deepStrictEqual([states(), terminals.length], [{ r: 'waiting', p: 'waiting', f: 'waiting', b1: 'waiting' }, 0]);
  change((now) => lines.cutLine(now, 'r', 'p'));
  change((now) => lines.drawLine(now, 'p', 'r'));
  await until(() => states().p === 'running', 'the promotion put ahead of it started');
  promote(idea, mission, 'Behind');
  endRun(idea);
  await until(() => states().r === 'running', 'the action goes on');
  assert.deepStrictEqual(queue().nodes.map(({ subject }) => subject.path), [mission, mission, mission, BETA]);

  const other = 'ideas/unmade/';
  await define(other, PLAIN_IDEA);
  await begin(row(other, act('r', ...REVIEW)), row(other, act('i', ...REVIEW_IDEA)));
  await until(() => cause('r') === NOT_PROMOTED, 'the row is held');
  choose('r', 'remove');
  await until(() => states().i === 'running', 'removing the action lets the row go on');
});

test('a saved flow put on an idea starts nothing until it is started, goes on over the mission its promotion makes, and has an action whose recipe is gone held like any other', async () => {
  const [idea, mission] = ['ideas/laid/', 'mission_laid/'];
  await define(idea, PLAIN_IDEA);
  await begin();
  const runs = [PROMOTE, REVIEW, ['Gone recipe', 'mine']].map(([name, variant]) => ({ kind: 'recipe' as const, recipe: name, variant }));
  const flow = { nodes: runs.map((run, at) => ({ run, place: { x: at * changes.NODE_STEP.x, y: 0 } })), lines: [{ from: 0, to: 1 }, { from: 1, to: 2 }] };
  change((now) => lines.addFlow(now, flow, ['p', 'r', 'g'], { kind: 'idea', path: idea, title: 'Laid' }));
  await calm();
  assert.deepStrictEqual([states(), terminals.length], [{ p: 'waiting', r: 'waiting', g: 'waiting' }, 0]);
  change((now) => lines.startFlow(now, 'p'));
  await until(() => states().p === 'running', 'the promotion started');
  promote(idea, mission, 'Laid');
  endRun(idea);
  await until(() => states().r === 'running', 'the next one started on the mission made');
  assert.ok(queue().nodes.every(({ subject }) => subject.path === mission));
  endRun(mission);
  await until(() => cause('g') !== undefined, 'the last one is held');
  assert.strictEqual(cause('g'), 'The recipes hold no variant of Gone recipe any more');
});

test('an action on an idea that a saved flow put on a mission made of none is held with the cause until it is removed', async () => {
  await begin(row(ALPHA, act('p', ...PROMOTE), act('r', ...REVIEW)));
  await until(() => cause('p') === NO_IDEA_NAMED, 'the cause is shown');
  assert.deepStrictEqual([states(), terminals.length], [{ p: 'waiting', r: 'waiting' }, 0]);
  change((now) => lines.cutLine(now, 'p', 'r'));
  choose('p', 'remove');
  await until(() => states().r === 'running', 'what stood behind it goes on');
});

test('an idea promoted by hand has its held row go on as the mission, whose window opens by itself, and a promotion left behind is passed over', async () => {
  const [idea, mission] = ['ideas/hand/', 'mission_hand/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('r', ...REVIEW), act('p', ...PROMOTE)));
  await until(() => cause('r') === NOT_PROMOTED, 'the row is held');
  await promoteByHand(idea);
  await until(() => rowStates(idea)[0] === 'running', 'the run by hand stands ahead of what waits');
  const from = opened.length;
  promote(idea, mission, 'By hand');
  pane.refreshMissions(context);
  await until(() => missionWindows(from).length === 1, 'the window opens');
  endRun(idea);
  await until(() => states().r === 'running', 'the held action started');
  endRun(mission);
  await until(() => states().p === 'skipped', 'the promotion has nothing left to promote');
  assert.deepStrictEqual([notes(mission)?.at(-1), missionWindows(from).length], [['skipped', IDEA_HANDED_OVER], 1]);
});

test("the window of a mission the queue's promotion made does not open for a promotion by hand going beside it, whose own does", async () => {
  const [queued, byHand] = ['ideas/quiet/', 'ideas/loud/'];
  await define(queued, PLAIN_IDEA);
  await define(byHand, PLAIN_IDEA);
  await begin(row(queued, act('p', ...PROMOTE)));
  await until(() => terminals.length === 1, 'the queued one started');
  await promoteByHand(byHand);
  await until(() => terminals.length === 2, 'the one by hand started');
  const from = opened.length;
  // The definition stands before the mark that tells whose it is.
  fs.cpSync(path.join(root, ALPHA), path.join(root, 'mission_quiet/'), { recursive: true });
  pane.refreshMissions(context);
  await calm();
  promote(queued, 'mission_quiet/', 'Quiet');
  pane.refreshMissions(context);
  await calm();
  assert.deepStrictEqual(missionWindows(from), []);
  promote(byHand, 'mission_loud/', 'Loud');
  pane.refreshMissions(context);
  await until(() => missionWindows(from).length > 0, 'its window opens');
  endRun(queued);
  await until(() => states().p === 'done', 'the queued one is done');
  await calm();
  assert.deepStrictEqual(missionWindows(from), ['Loud']);
});

test("a node the mission got while its promotion still went stands beside those of the idea, also under a pause", async () => {
  const [idea, mission] = ['ideas/joined/', 'mission_joined/'];
  await define(idea, PLAIN_IDEA);
  await begin(row(idea, act('p', ...PROMOTE), act('f', ...FINISH)));
  await until(() => states().p === 'running', 'the promotion started');
  setPaused(true);
  promote(idea, mission, 'Joined');
  stored.set(canvas.CANVAS_QUEUE_KEY, { ...queue(), nodes: [...queue().nodes, ...row(mission, act('r', ...REVIEW))] });
  endRun(idea);
  await until(() => inLine(mission).length === 3, 'all are nodes of the mission');
  assert.deepStrictEqual([inLine(idea), states()], [[], { p: 'done', f: 'waiting', r: 'waiting' }]);
  await calm();
  assert.strictEqual(terminals.length, 1, 'nothing starts under the pause');
});

test('an action on the mission of an idea gone from the tree is passed over where that mission is finished, and held where the idea was dropped', async () => {
  const [idea, mission, dropped] = ['ideas/past/', 'mission_past/', 'ideas/never/'];
  await begin();
  await define(idea, PLAIN_IDEA);
  await define(dropped, PLAIN_IDEA);
  promote(idea, mission, 'Past');
  git('rm', '-r', '-q', mission, idea);
  git('commit', '-q', '-m', `Mission-finish: ${mission}\n\nThe past title\n\n- It was built.`);
  removeAt(dropped, 'Drop the idea');
  await begin(row(idea, act('r', ...REVIEW)), row(dropped, act('d', ...REVIEW)));
  await until(() => states().r === 'skipped' && cause('d') === IDEA_REMOVED, 'the one is passed over and the other held');
  assert.deepStrictEqual([nodeOf('r')?.subject.title, notes(mission), states().d], ['The past title', [['skipped', MISSION_FINISHED]], 'waiting']);
  assert.deepStrictEqual([terminals.length, errors], [0, []]);
});
