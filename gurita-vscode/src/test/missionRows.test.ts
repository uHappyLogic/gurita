import { test } from 'node:test';
import * as assert from 'node:assert';
import { MissionDocuments, documentFacts } from '../documents';
import { LiveMission } from '../live';
import { GIT_READ_FAILED, STEP_FULL_NAMES, STEP_NAMES, UNREAD, missionRow, missionWaits } from '../missionRows';
import { Question } from '../questions';
import { RemainingTask } from '../tasks';
import { MissionWorkflow } from '../workflow';

const MISSION: LiveMission = { path: 'lib/mission_alpha/', state: 'started', title: 'Alpha mission' };

function question(id: string): Question {
  return { id, question: `${id}?`, principles: [], dependsOn: [], alternatives: [] };
}

function task(title: string): RemainingTask {
  return { title, brief: `${title}'s brief.` };
}

/** A mission's documents out of its question part and its task part, with the facts that follow. */
function documents(questions: MissionDocuments['questions'], tasks: MissionDocuments['tasks']): MissionDocuments {
  return { introduction: { state: 'read', title: 'Alpha mission', goal: 'A goal.' }, questions, tasks, facts: documentFacts(questions, tasks) };
}

const QUESTIONS_MISSING: MissionDocuments['questions'] = {
  state: 'failed',
  notice: { file: 'lib/mission_alpha/open_questions.xml', reason: 'missing' },
};
const TASKS_UNPARSABLE: MissionDocuments['tasks'] = {
  state: 'failed',
  notice: { file: 'lib/mission_alpha/TASKS_TODO.md', reason: 'unparsable', message: 'TASKS_TODO.md holds a merge-conflict marker at line 3: =======' },
};

test('a row reads its label from the title and its description from the short step name and both counts, in the compact form, its hover text spelling them out in full', () => {
  const read = documents({ state: 'read', questions: [question('A'), question('B'), question('C')] }, { state: 'read', remaining: [task('One'), task('Two')] });
  const workflow: MissionWorkflow = { step: 'derive', defaultPane: 'questions' };
  const row = missionRow(MISSION, read, workflow, false);
  assert.strictEqual(row.path, MISSION.path);
  assert.strictEqual(row.label, 'Alpha mission');
  assert.strictEqual(row.description, 'Derive · 3 Q · 2 T');
  assert.strictEqual(row.running, false);
  assert.strictEqual(
    row.tooltip,
    ['Alpha mission', 'lib/mission_alpha/', 'Holds lib/', 'Next step: Derive tasks', 'Open questions: 3', 'Remaining tasks: 2', 'Run: not going'].join('\n'),
  );
});

test('marked questions are counted behind the open ones in the description and spelled out in the hover text, and a mission with none marked shows neither', () => {
  const marked = (id: string): Question => ({ ...question(id), oneWayDoor: `${id} cannot be undone.` });
  const workflow: MissionWorkflow = { step: 'derive', defaultPane: 'questions' };
  const row = (questions: Question[]) =>
    missionRow(MISSION, documents({ state: 'read', questions }, { state: 'read', remaining: [task('One'), task('Two')] }), workflow, false);
  const plain = row([question('A'), question('B'), question('C')]);
  assert.strictEqual(plain.description, 'Derive · 3 Q · 2 T');
  assert.ok(!/door/i.test(plain.tooltip), plain.tooltip);
  const one = row([marked('A'), question('B'), question('C')]);
  assert.deepStrictEqual(one, {
    ...plain,
    description: 'Derive · 3 Q · 1 D · 2 T',
    tooltip: plain.tooltip.replace('Open questions: 3\n', 'Open questions: 3\nOne-way doors: 1\n'),
  });
  const all = row([marked('A'), marked('B'), marked('C')]);
  assert.strictEqual(all.description, 'Derive · 3 Q · 3 D · 2 T');
  assert.ok(all.tooltip.includes('\nOpen questions: 3\nOne-way doors: 3\nRemaining tasks: 2\n'), all.tooltip);
});

test('what waits in the queue closes the description and the hover text, every slot before it as without', () => {
  const read = documents(QUESTIONS_MISSING, { state: 'read', remaining: [task('One')] });
  const [bare, row] = [undefined, { count: '1 queued', list: ['Queued actions: 1', '1. Finish mission'], line: '' }].map((queued) =>
    missionRow(MISSION, read, { defaultPane: 'questions' }, false, queued),
  );
  assert.deepStrictEqual(row, { ...bare, description: '? · ? Q · 1 T · 1 queued', tooltip: `${bare.tooltip}\nQueued actions: 1\n1. Finish mission` });
});

test('a count of one and a count of none take the same letter, a count of none staying a zero, and a going run is spelled out in the tooltip', () => {
  const read = documents({ state: 'read', questions: [question('A')] }, { state: 'read', remaining: [] });
  const row = missionRow(MISSION, read, { step: 'first-review', defaultPane: 'questions' }, true);
  assert.strictEqual(row.description, 'Review · 1 Q · 0 T');
  assert.strictEqual(row.running, true);
  assert.ok(row.tooltip.endsWith('\nRun: going'));
  assert.ok(row.tooltip.includes('\nNext step: First review round\nOpen questions: 1\nRemaining tasks: 0\n'), row.tooltip);
  const one = missionRow(MISSION, documents({ state: 'read', questions: [] }, { state: 'read', remaining: [task('Only')] }), { step: 'execute', defaultPane: 'tasks' }, false);
  assert.strictEqual(one.description, 'Execute · 0 Q · 1 T');
});

test('a missing question document puts the placeholder in the step and question slots alone, its hover text naming the file', () => {
  const read = documents(QUESTIONS_MISSING, { state: 'read', remaining: [task('One'), task('Two')] });
  const row = missionRow(MISSION, read, { defaultPane: 'questions' }, false);
  assert.strictEqual(row.description, `${UNREAD} · ${UNREAD} Q · 2 T`);
  assert.strictEqual(
    row.tooltip,
    [
      'Alpha mission',
      'lib/mission_alpha/',
      'Holds lib/',
      'Next step: not read (lib/mission_alpha/open_questions.xml is missing)',
      'Open questions: not read (lib/mission_alpha/open_questions.xml is missing)',
      'Remaining tasks: 2',
      'Run: not going',
    ].join('\n'),
  );
});

test('an unparsable task list with no question open puts the placeholder in the step and task slots, its hover text naming the file', () => {
  const read = documents({ state: 'read', questions: [] }, TASKS_UNPARSABLE);
  const row = missionRow(MISSION, read, { defaultPane: 'questions' }, false);
  assert.strictEqual(row.description, `${UNREAD} · 0 Q · ${UNREAD} T`);
  const cause = 'lib/mission_alpha/TASKS_TODO.md does not parse: TASKS_TODO.md holds a merge-conflict marker at line 3: =======';
  assert.ok(row.tooltip.includes(`\nNext step: not read (${cause})\n`), row.tooltip);
  assert.ok(row.tooltip.includes(`\nRemaining tasks: not read (${cause})\n`), row.tooltip);
  assert.ok(row.tooltip.includes('\nOpen questions: 0\n'), row.tooltip);
});

test('an unparsable task list beside an open question leaves the step drawn and only the task slot unread', () => {
  const read = documents({ state: 'read', questions: [question('A'), question('B')] }, TASKS_UNPARSABLE);
  const row = missionRow(MISSION, read, { step: 'first-review', defaultPane: 'questions' }, false);
  assert.strictEqual(row.description, `Review · 2 Q · ${UNREAD} T`);
});

test('a step left unchosen with every document read is a failed git read, named as such, the counts drawn as usual', () => {
  const read = documents({ state: 'read', questions: [question('A')] }, { state: 'read', remaining: [] });
  const row = missionRow(MISSION, read, { defaultPane: 'questions' }, false);
  assert.strictEqual(row.description, `${UNREAD} · 1 Q · 0 T`);
  assert.ok(row.tooltip.includes(`\nNext step: not read (${GIT_READ_FAILED})\n`), row.tooltip);
});

test('the hover text states the directory a started mission holds, and the one a defined mission will hold once started, on its third line', () => {
  const read = documents({ state: 'read', questions: [] }, { state: 'read', remaining: [] });
  const workflow: MissionWorkflow = { step: 'derive', defaultPane: 'questions' };
  const started = missionRow(MISSION, read, workflow, false);
  assert.strictEqual(started.tooltip.split('\n')[2], 'Holds lib/');
  const defined = missionRow({ ...MISSION, state: 'defined' }, read, workflow, false);
  assert.strictEqual(defined.tooltip.split('\n')[2], 'Will hold lib/ once started');
  const root = missionRow({ path: 'mission_top/', state: 'started', title: 'Top' }, read, workflow, false);
  assert.strictEqual(root.tooltip.split('\n')[2], 'Holds the project root');
  assert.strictEqual(defined.label, 'Alpha mission');
  assert.strictEqual(defined.description, started.description);
});

test("every step is described under its short name and spelled out under its full name in the hover text", () => {
  assert.deepStrictEqual(STEP_NAMES, {
    define: 'Define',
    'first-review': 'Review',
    'additional-review': 'Review 2+',
    derive: 'Derive',
    execute: 'Execute',
    'follow-up': 'Follow up',
    finish: 'Finish',
  });
  assert.deepStrictEqual(STEP_FULL_NAMES, {
    define: 'Define',
    'first-review': 'First review round',
    'additional-review': 'Additional review round',
    derive: 'Derive tasks',
    execute: 'Execute tasks',
    'follow-up': 'Follow up tasks',
    finish: 'Finish',
  });
  const read = documents({ state: 'read', questions: [question('A'), question('B')] }, { state: 'read', remaining: [task('One')] });
  const described: [MissionWorkflow['step'], string, string][] = [
    ['first-review', 'Review · 2 Q · 1 T', 'Next step: First review round'],
    ['additional-review', 'Review 2+ · 2 Q · 1 T', 'Next step: Additional review round'],
    ['derive', 'Derive · 2 Q · 1 T', 'Next step: Derive tasks'],
    ['execute', 'Execute · 2 Q · 1 T', 'Next step: Execute tasks'],
    ['finish', 'Finish · 2 Q · 1 T', 'Next step: Finish'],
  ];
  for (const [step, description, line] of described) {
    const row = missionRow(MISSION, read, { step, defaultPane: 'questions' }, false);
    assert.strictEqual(row.description, description);
    assert.strictEqual(row.tooltip.split('\n')[3], line);
  }
});

test('a mission whose every open question carries a pick, at the derive tasks step, waits on the user, unless a run of it goes', () => {
  const read = documents({ state: 'read', questions: [question('A'), question('B')] }, { state: 'read', remaining: [] });
  const derive: MissionWorkflow = { step: 'derive', defaultPane: 'questions' };
  const row = missionRow(MISSION, read, derive, { running: false, stopped: false, changed: false });
  assert.strictEqual(row.state, 'waiting');
  assert.strictEqual(row.running, false);
  assert.strictEqual(row.description, 'Derive · 2 Q · 0 T', 'the description is left as it is');
  assert.strictEqual(missionRow(MISSION, read, derive, false).state, 'waiting', 'a bare running flag reads the same');
  const going = missionRow(MISSION, read, derive, { running: true, stopped: false, changed: false });
  assert.strictEqual(going.state, 'running', 'a going run outranks the waiting');
  assert.strictEqual(missionWaits(read, derive, { running: true }), false);
});

test('a mission whose going run has a task waiting for the user waits, whatever its documents hold, its row otherwise that of a going run', () => {
  const read = documents({ state: 'read', questions: [] }, { state: 'read', remaining: [task('One')] });
  const execute: MissionWorkflow = { step: 'execute', defaultPane: 'tasks' };
  const going = missionRow(MISSION, read, execute, { running: true });
  const waits = missionRow(MISSION, read, execute, { running: true, taskWaits: true });
  assert.strictEqual(going.state, 'running');
  assert.deepStrictEqual(waits, { ...going, state: 'waiting' });
  assert.strictEqual(missionRow(MISSION, documents(QUESTIONS_MISSING, TASKS_UNPARSABLE), { defaultPane: 'questions' }, { running: true, taskWaits: true }).state, 'waiting');
});

test('a mission whose last run stopped while its terminal stays open waits on the user whatever its step, and is idle once a run of it goes', () => {
  const read = documents({ state: 'read', questions: [question('A')] }, { state: 'read', remaining: [task('One')] });
  const steps: MissionWorkflow['step'][] = ['first-review', 'additional-review', 'derive', 'execute', 'finish', undefined];
  for (const step of steps) {
    const workflow: MissionWorkflow = { step, defaultPane: 'questions' };
    assert.strictEqual(missionRow(MISSION, read, workflow, { running: false, stopped: true }).state, 'waiting', `stopped at ${String(step)}`);
    assert.strictEqual(missionRow(MISSION, read, workflow, { running: true, stopped: true }).state, 'running', `running at ${String(step)}`);
  }
  const unread = documents(QUESTIONS_MISSING, TASKS_UNPARSABLE);
  assert.strictEqual(
    missionRow(MISSION, unread, { defaultPane: 'questions' }, { running: false, stopped: true, changed: true }).state,
    'waiting',
    'a stopped run waits however its documents read',
  );
});

test('every other state is merely idle: questions lacking alternatives or a pick, tasks to run, a mission ready to derive with no question open or to finish, and a mission no run can start for', () => {
  const twoQuestions = documents({ state: 'read', questions: [question('A'), question('B')] }, { state: 'read', remaining: [task('One')] });
  const noQuestion = documents({ state: 'read', questions: [] }, { state: 'read', remaining: [] });
  const noQuestionWithTasks = documents({ state: 'read', questions: [] }, { state: 'read', remaining: [task('One')] });
  const idle: [string, MissionDocuments, MissionWorkflow, { running: boolean; stopped?: boolean; changed?: boolean }][] = [
    ['a newly defined mission awaiting its first review', twoQuestions, { step: 'first-review', defaultPane: 'questions' }, { running: false }],
    ['questions lacking alternatives or a pick after a review', twoQuestions, { step: 'additional-review', defaultPane: 'questions' }, { running: false }],
    ['a defined mission ready to derive tasks with no question open', noQuestion, { step: 'derive', defaultPane: 'questions' }, { running: false }],
    ['tasks derived and not yet run', noQuestionWithTasks, { step: 'execute', defaultPane: 'tasks' }, { running: false }],
    ['a mission ready to finish', noQuestion, { step: 'finish', defaultPane: 'tasks' }, { running: false }],
    ['a step that could not be chosen', twoQuestions, { defaultPane: 'questions' }, { running: false }],
    [
      'standing picks beside an uncommitted change in the mission files',
      twoQuestions,
      { step: 'derive', defaultPane: 'questions' },
      { running: false, changed: true },
    ],
    [
      'standing picks beside a task list that does not parse',
      documents({ state: 'read', questions: [question('A')] }, TASKS_UNPARSABLE),
      { step: 'derive', defaultPane: 'questions' },
      { running: false },
    ],
    [
      'standing picks beside a requirements.md that does not read',
      {
        ...twoQuestions,
        introduction: { state: 'failed', notice: { file: 'lib/mission_alpha/requirements.md', reason: 'missing' } },
      },
      { step: 'derive', defaultPane: 'questions' },
      { running: false },
    ],
    ['a run that finished, its terminal still open', twoQuestions, { step: 'execute', defaultPane: 'tasks' }, { running: false, stopped: false }],
  ];
  for (const [what, read, workflow, run] of idle) {
    assert.strictEqual(missionRow(MISSION, read, workflow, run).state, 'idle', what);
    assert.strictEqual(missionWaits(read, workflow, run), false, what);
  }
  const questionsMissing = documents(QUESTIONS_MISSING, { state: 'read', remaining: [] });
  assert.strictEqual(missionRow(MISSION, questionsMissing, { defaultPane: 'questions' }, false).state, 'idle', 'a question document that does not read');
});

test('a mission whose queued work is held waits on the user, also while a run of it goes, its hover text naming what holds it', () => {
  const read = documents({ state: 'read', questions: [] }, { state: 'read', remaining: [task('One')] });
  const execute: MissionWorkflow = { step: 'execute', defaultPane: 'tasks' };
  for (const running of [false, true]) {
    const plain = missionRow(MISSION, read, execute, running);
    const held = missionRow(MISSION, read, execute, running, undefined, 'Finish mission · Gone');
    assert.deepStrictEqual(held, { ...plain, state: 'waiting', tooltip: `${plain.tooltip}\nHeld in the queue: Finish mission · Gone` });
  }
});
