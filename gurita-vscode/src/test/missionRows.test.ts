import { test } from 'node:test';
import * as assert from 'node:assert';
import { MissionDocuments, documentFacts } from '../documents';
import { LiveMission } from '../live';
import { GIT_READ_FAILED, STEP_FULL_NAMES, STEP_NAMES, UNREAD, missionRow } from '../missionRows';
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
    ['Alpha mission', 'lib/mission_alpha/', 'Next step: Derive tasks', 'Open questions: 3', 'Remaining tasks: 2', 'Run: not going'].join('\n'),
  );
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
    assert.strictEqual(row.tooltip.split('\n')[2], line);
  }
});
