import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { MissionRuns, SESSION_ID_WAIT_MS, lastRunLine, readDoneText } from '../discordRunFacts';
import type { ReportedEnd, ReportedRun, ReportedSession } from '../runs';

// What the bridge holds of a mission's run, driven through the callbacks a run is reported by: the
// line of the going run, the line of the last one, the task handed over, and the open sessions. The
// counts come from a scripted read but in the one test reading them from a git repository. Nothing
// is sent anywhere.

const MISSION = 'pkg/mission_alpha/';
const OTHER = 'pkg/mission_beta/';
const STARTED = 1_765_000_000;
const LIST = 'find it under its name in the session list, <https://claude.ai/code>';

function run(about: Partial<ReportedRun> = {}): ReportedRun {
  return { mission: MISSION, title: 'Alpha', recipe: 'Derive tasks', started: STARTED, ...about };
}

function ending(about: Partial<ReportedEnd> = {}): ReportedEnd {
  return { end: { outcome: 'finished' }, notice: 'Alpha: it ended.', ended: STARTED + 60, ...about };
}

/** A holder whose counts are answered from `counts` in turn, every change it tells noted in `changed`. */
function holder(counts: (string | undefined)[] = []): { runs: MissionRuns; changed: string[]; counts: (string | undefined)[] } {
  const changed: string[] = [];
  const runs = new MissionRuns({
    done: () => Promise.resolve(counts.shift()),
    changed: (mission) => void changed.push(mission),
  });
  return { runs, changed, counts };
}

test("a chain's run line names its action and the line it is on with that line's skill, and its last-run line where it stopped, until the mission's next run starts", async () => {
  const { runs, changed } = holder();
  assert.deepStrictEqual(runs.facts(MISSION), { sessions: [] }, 'a mission no run was told of');
  const first = run({ recipe: 'Review_requirements' });
  await runs.started(first);
  assert.deepStrictEqual(runs.facts(MISSION), { running: 'Review\\_requirements', sessions: [] });
  runs.progressed(first, { line: 1, total: 3 });
  assert.strictEqual(runs.facts(MISSION).running, 'Review\\_requirements · line 1 of 3');
  runs.progressed(first, { line: 2, total: 3, skill: 'derive-tasks' });
  assert.strictEqual(runs.facts(MISSION).running, 'Review\\_requirements · line 2 of 3 (derive-tasks)');
  assert.deepStrictEqual(runs.facts(OTHER), { sessions: [] }, "another mission's facts stand apart");
  runs.ended(first, ending({ end: { outcome: 'stopped', line: 2, total: 3, skill: 'derive-tasks' }, endedOn: 'No mission resolved' }));
  const what = 'Review\\_requirements stopped at line 2 of 3 (derive-tasks)';
  assert.deepStrictEqual(runs.facts(MISSION), { last: `Last run: ${what}`, stopped: { started: STARTED, what, endedOn: 'No mission resolved' }, sessions: [] });
  assert.deepStrictEqual(changed, Array(4).fill(MISSION), 'each change told once');

  const second = run();
  await runs.started(second);
  assert.deepStrictEqual(runs.facts(MISSION), { running: 'Derive tasks', sessions: [] });
  runs.ended(second, ending());
  assert.deepStrictEqual(runs.facts(MISSION), { last: 'Last run: Derive tasks finished', sessions: [] }, 'a finished run stopped at nothing');
});

test("a run's reports told once the mission's next run started, or once it ended, change nothing", async () => {
  const { runs, changed } = holder();
  const first = run();
  const second = run({ recipe: 'Finish' });
  await runs.started(first);
  await runs.started(second);
  changed.length = 0;
  runs.ended(first, ending({ end: { outcome: 'stopped' } }));
  runs.progressed(first, { line: 1, total: 1 });
  assert.deepStrictEqual(runs.facts(MISSION), { running: 'Finish', sessions: [] });
  runs.ended(second, ending());
  await runs.taskStarted(second, { title: 'Late', started: STARTED });
  assert.deepStrictEqual(runs.facts(MISSION), { last: 'Last run: Finish finished', sessions: [] });
  assert.deepStrictEqual(changed, [MISSION]);
});

test("a task run's line counts the mission's tasks done and names the one in flight, read afresh at each task, and holds the task handed to a person until its session is left", async () => {
  const { runs, changed } = holder(['3 of 11 done', '3 of 11 done', '4 of 11 done', undefined]);
  const tasks = run({ recipe: 'Complete tasks', tasks: true });
  await runs.started(tasks);
  assert.strictEqual(runs.facts(MISSION).running, 'Complete tasks · 3 of 11 done');
  await runs.taskStarted(tasks, { title: 'Write the parser', started: STARTED + 1 });
  assert.deepStrictEqual(runs.facts(MISSION), { running: 'Complete tasks · 3 of 11 done · on Write the parser', sessions: [] });

  const reopened = { title: 'Write the parser', harness: 'claude', endedOn: 'Which grammar?' };
  const session: ReportedSession = { name: 'Alpha · Complete tasks', closing: false, task: 'Write the parser' };
  runs.taskReopened(tasks, reopened);
  runs.sessionOpened(tasks, session);
  assert.deepStrictEqual(runs.facts(MISSION).handed, { ...reopened, started: STARTED, awaitsId: true });
  assert.deepStrictEqual(runs.facts(MISSION).sessions, [
    { session, text: `The session **Alpha · Complete tasks** of the task **Write the parser** is open for Remote Control: ${LIST}.` },
  ]);
  runs.sessionLinked(tasks, session, 'session_01');
  assert.deepStrictEqual(runs.facts(MISSION).sessions, [
    {
      session,
      id: 'session_01',
      text: `The session **Alpha · Complete tasks** of the task **Write the parser** is open for Remote Control: open it at <https://claude.ai/code/session_01>, or ${LIST}.`,
    },
  ]);
  assert.deepStrictEqual(runs.facts(MISSION).handed, { ...reopened, started: STARTED }, 'its id awaited no more');
  runs.sessionLeft(tasks, session);
  assert.deepStrictEqual(runs.facts(MISSION), { running: 'Complete tasks · 3 of 11 done · on Write the parser', sessions: [] });

  changed.length = 0;
  await runs.taskStarted(tasks, { title: 'Ship it', started: STARTED + 2 });
  assert.strictEqual(runs.facts(MISSION).running, 'Complete tasks · 4 of 11 done · on Ship it');
  assert.deepStrictEqual(changed, [MISSION], 'a task reached is told once, its counts read');
  await runs.taskStarted(tasks, { title: 'Tag it', started: STARTED + 3 });
  assert.strictEqual(runs.facts(MISSION).running, 'Complete tasks · on Tag it', 'counts that cannot be read are left out');
  runs.ended(tasks, ending({ end: { outcome: 'stopped' }, endedOn: 'Which tag?', taskRun: { paused: false, remaining: ['Tag it', 'Rest'] } }));
  assert.deepStrictEqual(runs.facts(MISSION), {
    last: 'Last run: Complete tasks stopped at Tag it',
    stopped: { started: STARTED, what: 'Complete tasks stopped at Tag it', endedOn: 'Which tag?' },
    sessions: [],
  });
});

test('a task handed over with no session told, as on Codex, is let go at the next task or at the end, and the last-run line takes a run stopped there', async () => {
  const { runs } = holder();
  const tasks = run({ recipe: 'Complete tasks', tasks: true });
  await runs.started(tasks);
  const reopened = { title: 'First', harness: 'codex' };
  runs.taskReopened(tasks, reopened);
  await runs.taskStarted(tasks, { title: 'First', started: STARTED });
  assert.deepStrictEqual(runs.facts(MISSION).handed, { ...reopened, started: STARTED }, 'the task named in flight after it was handed over still waits');
  await runs.taskStarted(tasks, { title: 'Second', started: STARTED });
  assert.strictEqual(runs.facts(MISSION).handed, undefined);
  runs.taskReopened(tasks, { title: 'Second', harness: 'codex' });
  runs.ended(tasks, ending());
  assert.deepStrictEqual(runs.facts(MISSION), { last: 'Last run: Complete tasks finished', sessions: [] });
});

test("a task reopened on Claude Code awaits its session's id for 15 seconds at most, the end of the wait told once, and a wait ended by the id or by the task's end is told no more", async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { runs, changed } = holder();
  const tasks = run({ recipe: 'Complete tasks', tasks: true });
  await runs.started(tasks);
  const session: ReportedSession = { name: 'Alpha · Complete tasks', closing: false, task: 'First' };
  const handOver = (): void => {
    runs.taskReopened(tasks, { title: 'First', harness: 'claude' });
    runs.sessionOpened(tasks, session);
    changed.length = 0;
  };
  const waited = { title: 'First', harness: 'claude', started: STARTED };
  handOver();
  context.mock.timers.tick(SESSION_ID_WAIT_MS - 1);
  assert.deepStrictEqual([runs.facts(MISSION).handed, changed], [{ ...waited, awaitsId: true }, []]);
  context.mock.timers.tick(1);
  assert.deepStrictEqual([runs.facts(MISSION).handed, changed], [waited, [MISSION]], 'at the limit');

  handOver();
  runs.sessionLinked(tasks, session, 'session_01');
  assert.deepStrictEqual([runs.facts(MISSION).handed, changed], [waited, [MISSION]], 'at the id');
  const ends: [string, () => unknown][] = [
    ['the id told', () => runs.sessionLinked(tasks, session, 'session_01')],
    ['the session left', () => runs.sessionLeft(tasks, session)],
    ['another task reached', () => runs.taskStarted(tasks, { title: 'Second', started: STARTED })],
    ['the run ended', () => runs.ended(tasks, ending())],
  ];
  for (const [what, end] of ends) {
    handOver();
    await end();
    changed.length = 0;
    context.mock.timers.tick(SESSION_ID_WAIT_MS);
    assert.deepStrictEqual(changed, [], what);
  }
});

test('of two reads of the counts under way, only the newest one is taken, whichever answers last, and a failed read gives none', async () => {
  const answers: { resolve: (done: string) => void; reject: (error: Error) => void }[] = [];
  const runs = new MissionRuns({
    done: () => new Promise((resolve, reject) => void answers.push({ resolve, reject })),
    changed: () => undefined,
  });
  const tasks = run({ recipe: 'Complete tasks', tasks: true });
  const started = runs.started(tasks);
  const reached = runs.taskStarted(tasks, { title: 'First', started: STARTED });
  answers[1].resolve('1 of 2 done');
  await reached;
  answers[0].resolve('0 of 2 done');
  await started;
  assert.strictEqual(runs.facts(MISSION).running, 'Complete tasks · 1 of 2 done · on First');
  const next = runs.taskStarted(tasks, { title: 'Second', started: STARTED });
  answers[2].reject(new Error('git failed'));
  await next;
  assert.strictEqual(runs.facts(MISSION).running, 'Complete tasks · on Second');
});

test("Derive and complete tasks keeps its one name through its chain's lines, its Auto-assign step, and its task run", async () => {
  const { runs, counts } = holder(['0 of 2 done', '0 of 2 done', '1 of 2 done']);
  const chained = run({ recipe: 'Derive and complete tasks', stage: 'derive', chained: true });
  await runs.started(chained);
  assert.strictEqual(counts.length, 3, 'no counts are read for its chain');
  runs.progressed(chained, { line: 1, total: 1, skill: 'derive-tasks' });
  assert.strictEqual(runs.facts(MISSION).running, 'Derive and complete tasks · line 1 of 1 (derive-tasks)');
  await runs.partStarted(chained, 'assign');
  assert.strictEqual(runs.facts(MISSION).running, 'Derive and complete tasks · Auto-assign step');
  await runs.partStarted(chained, 'tasks');
  assert.strictEqual(runs.facts(MISSION).running, 'Derive and complete tasks · task run · 0 of 2 done');
  await runs.taskStarted(chained, { title: 'First', started: STARTED });
  await runs.taskStarted(chained, { title: 'Second', started: STARTED });
  assert.strictEqual(runs.facts(MISSION).running, 'Derive and complete tasks · task run · 1 of 2 done · on Second');
  runs.ended(chained, ending({ end: { outcome: 'stopped' }, part: 'tasks', taskRun: { paused: true, remaining: ['Third'] } }));
  assert.strictEqual(runs.facts(MISSION).last, 'Last run: Derive and complete tasks paused on request before Third');
});

test("a chain's interactive line has its way in held while its session is open, the direct link added once known, and taken away when the chain passes on", async () => {
  const { runs, changed } = holder();
  const chain = run({ recipe: 'Discuss mission goal' });
  await runs.started(chain);
  runs.progressed(chain, { line: 1, total: 2, skill: 'discuss-mission-goal' });
  const session: ReportedSession = { name: 'Alpha · Discuss mission goal', closing: false };
  runs.sessionOpened(chain, session);
  const facts = runs.facts(MISSION);
  assert.strictEqual(facts.running, 'Discuss mission goal · line 1 of 2 (discuss-mission-goal)');
  assert.deepStrictEqual(facts.sessions, [{ session, text: `The session **Alpha · Discuss mission goal** is open for Remote Control: ${LIST}.` }]);
  assert.strictEqual(facts.handed, undefined, 'no interactive line of a chain hands anything over');
  runs.sessionLinked(chain, session, 'session_02');
  assert.deepStrictEqual(
    runs.facts(MISSION).sessions.map((each) => each.text),
    [`The session **Alpha · Discuss mission goal** is open for Remote Control: open it at <https://claude.ai/code/session_02>, or ${LIST}.`],
  );
  changed.length = 0;
  runs.sessionLeft(chain, session);
  assert.deepStrictEqual(runs.facts(MISSION).sessions, []);
  runs.sessionLinked(chain, session, 'session_03');
  assert.deepStrictEqual(runs.facts(MISSION).sessions, [], 'a link told once the session was left opens nothing');

  const closing: ReportedSession = { name: 'Alpha · Discuss mission goal', closing: true };
  runs.sessionOpened(chain, closing);
  runs.ended(chain, ending());
  assert.deepStrictEqual(runs.facts(MISSION), { last: 'Last run: Discuss mission goal finished', sessions: [] }, 'an ended run holds no session');
});

test('the last-run line says where each kind of run stopped', () => {
  const tasks = run({ recipe: 'Complete tasks', tasks: true });
  const stopped = { end: { outcome: 'stopped' as const } };
  const line = (about: ReportedRun, end: Partial<ReportedEnd>, flying?: string): string => lastRunLine(about, ending(end), flying);
  assert.strictEqual(line(tasks, { ...stopped, taskRun: { paused: false, remaining: ['A_b'] } }), 'Last run: Complete tasks stopped before A\\_b');
  assert.strictEqual(line(tasks, { ...stopped, endedOn: 'Why?', taskRun: { paused: false } }, 'A'), 'Last run: Complete tasks stopped at A', 'the list unread, at the task in flight');
  assert.strictEqual(line(tasks, { ...stopped, taskRun: { paused: false } }, 'A'), 'Last run: Complete tasks stopped', 'the list unread and no line it ended on');
  assert.strictEqual(line(tasks, { ...stopped, taskRun: { paused: false, remaining: [] } }, 'A'), 'Last run: Complete tasks stopped');
  assert.strictEqual(line(run(), stopped), 'Last run: Derive tasks stopped', 'a chain whose terminal closed first');
  assert.strictEqual(line(run({ recipe: 'Auto-assign', assign: true }), stopped), 'Last run: Auto-assign stopped');
  const chained = run({ recipe: 'Derive and complete tasks', chained: true });
  assert.strictEqual(line(chained, { part: 'chain' }), 'Last run: Derive and complete tasks finished after its chain');
  assert.strictEqual(line(chained, { end: { outcome: 'stopped', line: 1, total: 2 }, part: 'chain' }), 'Last run: Derive and complete tasks stopped at line 1 of 2');
  assert.strictEqual(line(chained, { ...stopped, part: 'assign' }), 'Last run: Derive and complete tasks stopped at its Auto-assign step');
  assert.strictEqual(line(chained, { part: 'tasks' }), 'Last run: Derive and complete tasks finished');
});

test("the counts are read from the mission's Task-completion: commits against its task list, without the times", async () => {
  const tool = path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py');
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-run-facts-')));
  const git = (...args: string[]): void => void execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, stdio: 'ignore' });
  const list = path.join(root, MISSION, 'TASKS_TODO.md');
  const commit = (titles: string[], message: string): void => {
    fs.writeFileSync(list, `# TASKS TODO\n\n${titles.map((title) => `## ${title}\n\nA brief.\n\n---\n\n`).join('')}`);
    git('add', '-A');
    git('commit', '-q', '-m', message);
  };
  try {
    git('init', '-q');
    fs.mkdirSync(path.join(root, MISSION), { recursive: true });
    fs.writeFileSync(path.join(root, MISSION, 'requirements.md'), '# Alpha\n\n## Goal\n\nA goal.\n');
    fs.writeFileSync(path.join(root, MISSION, 'open_questions.xml'), '<open-questions/>\n');
    commit([], `Mission-definition: ${MISSION}`);
    commit(['First', 'Second'], 'Task-derivation: two');
    commit(['Second'], 'Task-completion: First\n\n- A criterion\n\nGurita-Duration: 754s');
    assert.strictEqual(await readDoneText(root, tool, MISSION), '1 of 2 done');
    fs.writeFileSync(list, '<<<<<<< ours\n');
    assert.strictEqual(await readDoneText(root, tool, MISSION), undefined);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
