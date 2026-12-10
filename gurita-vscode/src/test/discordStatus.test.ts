import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { NOT_IN_TREE } from '../discordMessages';
import type { RunFacts } from '../discordRunFacts';
import { sessionText } from '../discordRunReports';
import { STATE_TAG_NAMES } from '../discordStanding';
import { MISSION_STATES } from '../discordStore';
import { type StateFacts, type StatusInput, absentStatus, missionState, missionStatus, stateFacts, stateWords } from '../discordStatus';
import { type MissionDocuments, documentFacts } from '../documents';
import type { Question } from '../questions';
import type { ReportedSession } from '../runs';
import type { RemainingTask } from '../tasks';
import type { MissionWorkflow } from '../workflow';

// A mission's one state, walked through the order it is chosen in, and its status message's text in
// each state, composed from documents, a workflow, and run facts written out here. Nothing is read
// and nothing is sent anywhere.

function question(id: string): Question {
  return { id, question: `${id}?`, principles: [], dependsOn: [], alternatives: [] };
}

function task(title: string): RemainingTask {
  return { title, brief: `${title}'s brief.` };
}

/** A mission's documents holding `questions` open questions and `tasks` remaining tasks, every one read. */
function documents(questions: number, tasks: number): MissionDocuments {
  const questionPart: MissionDocuments['questions'] = { state: 'read', questions: Array.from({ length: questions }, (_, index) => question(`Q${index + 1}`)) };
  const taskPart: MissionDocuments['tasks'] = { state: 'read', remaining: Array.from({ length: tasks }, (_, index) => task(`Task ${index + 1}`)) };
  return { introduction: { state: 'read', title: 'Alpha mission', goal: 'A goal.' }, questions: questionPart, tasks: taskPart, facts: documentFacts(questionPart, taskPart) };
}

const NO_RUN: RunFacts = { sessions: [] };
/** A mission whose every open question carries a pick: the `derive` step with questions still open. */
const PICKS: Pick<StatusInput, 'documents' | 'workflow'> = { documents: documents(3, 0), workflow: { step: 'derive', defaultPane: 'questions' } };
/** A mission with tasks to run and no question open. */
const TASKS: Pick<StatusInput, 'documents' | 'workflow'> = { documents: documents(0, 8), workflow: { step: 'execute', defaultPane: 'tasks' } };

test('a mission shows the first state that holds of waiting on you in a run, running, stopped, waiting on you for picks, and idle, whatever else holds beneath it', () => {
  const flags = [false, true];
  for (const going of flags) {
    for (const handed of flags) {
      for (const stopped of flags) {
        for (const picks of flags) {
          const facts: StateFacts = { going, handed, stopped, picks };
          const expected = going ? (handed ? 'waiting' : 'running') : stopped ? 'stopped' : picks ? 'waiting' : 'idle';
          assert.strictEqual(missionState(facts), expected, JSON.stringify(facts));
        }
      }
    }
  }
  const nothing: StateFacts = { going: false, handed: false, stopped: false, picks: false };
  assert.strictEqual(missionState({ ...nothing, going: true, handed: true, stopped: true, picks: true }), 'waiting', 'a going run that handed a task over is waiting on you');
  assert.strictEqual(missionState({ ...nothing, going: true, stopped: true, picks: true }), 'running', 'any other going run is running, picks standing meanwhile not counting');
  assert.strictEqual(missionState({ ...nothing, stopped: true, picks: true }), 'stopped', 'a stopped run whose terminal is open is stopped even when picks stand');
  assert.strictEqual(missionState({ ...nothing, picks: true }), 'waiting', 'picks wait once that terminal is closed or no run stopped');
  assert.strictEqual(missionState({ ...nothing, handed: true }), 'idle', 'a task handed over waits only while its run goes');
  assert.strictEqual(missionState(nothing), 'idle');
});

test("a mission's state facts read its run, the task its run handed over, and its picks as its row reads them, whatever its run", () => {
  const handed: RunFacts = { running: 'Complete tasks', handed: { title: 'Task 1', harness: 'claude', started: 1_765_000_000 }, sessions: [] };
  assert.deepStrictEqual(stateFacts({ ...PICKS, run: { running: false }, facts: NO_RUN }), { going: false, handed: false, stopped: false, picks: true });
  assert.deepStrictEqual(stateFacts({ ...PICKS, run: { running: true, stopped: false }, facts: handed }), { going: true, handed: true, stopped: false, picks: true });
  assert.deepStrictEqual(stateFacts({ ...PICKS, run: { running: false, stopped: true }, facts: NO_RUN }), { going: false, handed: false, stopped: true, picks: true });
  assert.strictEqual(stateFacts({ ...PICKS, run: { running: false, changed: true }, facts: NO_RUN }).picks, false, 'no pick stands beside an uncommitted change in the mission files');
  assert.strictEqual(stateFacts({ ...PICKS, workflow: { step: 'additional-review', defaultPane: 'questions' }, run: { running: false }, facts: NO_RUN }).picks, false, 'questions still lacking a pick');
  assert.strictEqual(stateFacts({ ...TASKS, run: { running: false }, facts: NO_RUN }).picks, false, 'no question open');
  assert.deepStrictEqual(stateFacts({ ...TASKS, run: { running: false, stopped: true }, facts: NO_RUN }), { going: false, handed: false, stopped: true, picks: false }, 'a stopped run is no pick');
});

test("each state's opening is its tag's words with a capital, in bold, so the tag and the opening show the same one", () => {
  assert.deepStrictEqual(
    MISSION_STATES.map((state) => stateWords(state)),
    ['**Waiting on you**', '**Running**', '**Stopped**', '**Idle**', '**Not checked out**'],
  );
  for (const state of MISSION_STATES) {
    assert.strictEqual(stateWords(state).toLowerCase(), `**${STATE_TAG_NAMES[state]}**`);
  }
});

test('a going run that handed a task to a person shows waiting on you with the task, then the step, the counts, the run line, and the way into its open session', () => {
  const session: ReportedSession = { name: 'Alpha · Complete tasks', closing: false, task: 'Write the *parser*' };
  const way = sessionText(session, [], 'session_01');
  const facts: RunFacts = {
    running: 'Complete tasks · 3 of 11 done · on Write the \\*parser\\*',
    handed: { title: 'Write the *parser*', harness: 'claude', started: 1_765_000_000, endedOn: 'Which grammar?' },
    sessions: [{ session, id: 'session_01', text: way }],
  };
  assert.deepStrictEqual(missionStatus({ ...TASKS, run: { running: true }, facts, done: '3 of 11 done' }), {
    state: 'waiting',
    text: [
      '**Waiting on you**: the task **Write the \\*parser\\*** was handed to you.',
      'Step: Execute tasks',
      'Open questions: 0',
      'Tasks: 3 of 11 done',
      'Run: Complete tasks · 3 of 11 done · on Write the \\*parser\\*',
      'The session **Alpha · Complete tasks** of the task **Write the \\*parser\\*** is open for Remote Control: open it at <https://claude.ai/code/session_01>, or find it under its name in the session list, <https://claude.ai/code>.',
    ].join('\n'),
  });
  const atMachine: RunFacts = { running: 'Complete tasks · on Task 1', handed: { title: 'Task 1', harness: 'codex', started: 1_765_000_000 }, sessions: [] };
  const status = missionStatus({ ...TASKS, run: { running: true }, facts: atMachine, done: '0 of 8 done' });
  assert.strictEqual(status.state, 'waiting', 'a task handed over on a harness with no session waits the same');
  assert.strictEqual(status.text.split('\n')[0], '**Waiting on you**: the task **Task 1** was handed to you.');
});

test('any other going run shows running, picks standing meanwhile not counting, with its run line and the link of each session open', () => {
  const closing: ReportedSession = { name: 'Alpha · Review requirements', closing: true };
  const facts: RunFacts = { running: 'Review requirements · line 2 of 3 (recommend-all-open-questions)', sessions: [{ session: closing, text: sessionText(closing, []) }] };
  assert.deepStrictEqual(missionStatus({ ...PICKS, run: { running: true }, facts, done: '0 of 0 done' }), {
    state: 'running',
    text: [
      '**Running**',
      'Step: Derive tasks',
      'Open questions: 3',
      'Tasks: 0 of 0 done',
      'Run: Review requirements · line 2 of 3 (recommend-all-open-questions)',
      'The session **Alpha · Review requirements** is open for Remote Control: find it under its name in the session list, <https://claude.ai/code>.',
    ].join('\n'),
  });
  const plain = missionStatus({ ...TASKS, run: { running: true }, facts: { running: 'Complete tasks · 3 of 11 done · on Task 1', sessions: [] }, done: '3 of 11 done' });
  assert.deepStrictEqual(plain, {
    state: 'running',
    text: ['**Running**', 'Step: Execute tasks', 'Open questions: 0', 'Tasks: 3 of 11 done', 'Run: Complete tasks · 3 of 11 done · on Task 1'].join('\n'),
  });
});

test('with no run going, a stopped run whose terminal is still open shows stopped even when picks stand, with the line saying how the last run ended', () => {
  const facts: RunFacts = { last: 'Last run: Review requirements stopped at line 2 of 3 (recommend-all-open-questions)', sessions: [] };
  assert.deepStrictEqual(missionStatus({ ...PICKS, run: { running: false, stopped: true }, facts, done: '0 of 0 done' }), {
    state: 'stopped',
    text: [
      '**Stopped**: its last run stopped and waits to be settled at the machine.',
      'Step: Derive tasks',
      'Open questions: 3',
      'Tasks: 0 of 0 done',
      'Last run: Review requirements stopped at line 2 of 3 (recommend-all-open-questions)',
    ].join('\n'),
  });
});

test('picks show waiting on you once the stopped terminal is closed or where no run stopped, saying how many open questions carry a pick', () => {
  const last: RunFacts = { last: 'Last run: Review requirements stopped at line 2 of 3', sessions: [] };
  assert.deepStrictEqual(missionStatus({ ...PICKS, run: { running: false, stopped: false }, facts: last, done: '0 of 0 done' }), {
    state: 'waiting',
    text: [
      '**Waiting on you**: 3 open questions carry a pick to be approved at the machine.',
      'Step: Derive tasks',
      'Open questions: 3',
      'Tasks: 0 of 0 done',
      'Last run: Review requirements stopped at line 2 of 3',
    ].join('\n'),
  });
  const one = missionStatus({ documents: documents(1, 0), workflow: PICKS.workflow, run: { running: false }, facts: NO_RUN, done: '0 of 0 done' });
  assert.deepStrictEqual(one, {
    state: 'waiting',
    text: ['**Waiting on you**: 1 open question carries a pick to be approved at the machine.', 'Step: Derive tasks', 'Open questions: 1', 'Tasks: 0 of 0 done'].join('\n'),
  });
});

test('every other mission shows idle at its next step, with no run line until a run was told and the last-run line once one ended', () => {
  assert.deepStrictEqual(missionStatus({ ...TASKS, run: { running: false }, facts: NO_RUN, done: '3 of 11 done' }), {
    state: 'idle',
    text: ['**Idle** at its next step.', 'Step: Execute tasks', 'Open questions: 0', 'Tasks: 3 of 11 done'].join('\n'),
  });
  const finished: RunFacts = { last: 'Last run: Complete tasks finished', sessions: [] };
  const workflow: MissionWorkflow = { step: 'finish', defaultPane: 'tasks' };
  assert.deepStrictEqual(missionStatus({ documents: documents(0, 0), workflow, run: { running: false, stopped: false }, facts: finished, done: '11 of 11 done' }), {
    state: 'idle',
    text: ['**Idle** at its next step.', 'Step: Finish', 'Open questions: 0', 'Tasks: 11 of 11 done', 'Last run: Complete tasks finished'].join('\n'),
  });
  const changed = missionStatus({ ...PICKS, run: { running: false, changed: true }, facts: NO_RUN, done: '0 of 0 done' });
  assert.strictEqual(changed.state, 'idle', 'picks beside an uncommitted change in the mission files do not wait');
});

test('a step or a count that could not be read says so with its cause, shown as written, the rest drawn as usual', () => {
  const read = documents(0, 2);
  const unread: MissionDocuments = {
    ...read,
    questions: { state: 'failed', notice: { file: 'lib/mission_alpha/open_questions.xml', reason: 'unparsable', message: 'an <alternative> is not closed' } },
    facts: {},
  };
  assert.deepStrictEqual(missionStatus({ documents: unread, workflow: { defaultPane: 'questions' }, run: { running: false }, facts: NO_RUN }), {
    state: 'idle',
    text: [
      '**Idle** at its next step.',
      'Step: not read (lib/mission\\_alpha/open\\_questions.xml does not parse: an \\<alternative\\> is not closed)',
      'Open questions: not read (lib/mission\\_alpha/open\\_questions.xml does not parse: an \\<alternative\\> is not closed)',
      'Tasks: not read',
    ].join('\n'),
  });
  const gitFailed = missionStatus({ documents: read, workflow: { defaultPane: 'tasks' }, run: { running: false }, facts: NO_RUN, done: '1 of 3 done' });
  assert.strictEqual(gitFailed.text.split('\n')[1], 'Step: not read (the git read of its review commits failed)');
});

test('a mission gone from the live missions without a finish shows not checked out and says it is not in the checked-out tree', () => {
  const status = absentStatus();
  assert.strictEqual(status.state, 'absent');
  assert.strictEqual(status.text, `**Not checked out**\n${NOT_IN_TREE}`);
  assert.ok(status.text.includes('This mission is not in the checked-out tree'), status.text);
});

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordStatus.ts'), 'utf8');
  assert.ok(!/from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/.test(source));
});
