// What the side-bar view's row of one live mission shows, out of the session's live read: its
// label, the mission's title; its description, the next workflow step's short name followed by the
// counts of its open questions and its remaining tasks in a compact form such as
// `Derive · 3 Q · 2 T`, kept short enough to fit a side bar of normal width, the count of its one-way
// doors standing behind that of its open questions while at least one is marked, as in
// `Derive · 3 Q · 1 D · 2 T`; its state, which its
// icon shows: waiting while it waits on the user (`missionWaits`), also for a task in the middle of
// its run, running while its run is going otherwise, and idle with neither; and its tooltip, the mission's title and path, then the
// directory it holds (`holdStatement` in `live.ts`: `Holds <dir>` once started, `Will hold <dir> once
// started` while defined), with all five facts spelled out in full beneath them, the step under its
// full name, giving whatever the description shortens, and the number of one-way doors on a line of
// its own while there is one. Each
// step or count that could not be read is replaced, on its own, by the one fixed placeholder in
// its slot, never by a zero count, the facts that did read drawn as usual, and the tooltip names
// the cause of each: the file that is missing or does not parse, with its path, or for the step a
// failed git read. While actions of the mission wait in the queue, the description closes on their
// count, such as `2 queued`, and the tooltip on their list (`canvasWork.ts`). While something
// holds it in the queue the mission waits on the user too, also while a run of it goes, and the tooltip names what
// holds it. This module imports nothing from `vscode`.

import { DocumentNotice, MissionDocuments } from './documents';
import { LiveMission, holdStatement } from './live';
import type { QueuedWork } from './canvasWork';
import { MissionWorkflow, WorkflowStep } from './workflow';

/**
 * What a mission's row shows of its state: `waiting` while it waits on the user, also in the middle
 * of its run, `running` while its run is going otherwise, and `idle` with neither.
 */
export type RowState = 'idle' | 'running' | 'waiting';

/** What the extension's in-memory note of a mission's run, and its last read stops, say of it. */
export interface RowRun {
  /** Whether the mission's run is going. */
  running: boolean;
  /** Whether a task of the going run waits for the user, its session reopened for them. */
  taskWaits?: boolean;
  /** Whether the mission's last run stopped and its terminal is still open. */
  stopped?: boolean;
  /** Whether git shows an uncommitted change in the mission's `open_questions.xml` or `requirements.md`. */
  changed?: boolean;
}

/**
 * Whether the mission waits on the user, out of its documents `documents` as read, the workflow its
 * row draws `workflow`, and its run `run`. While a run of it is going it waits only as long as a task
 * of that run waits for the user. With none going it waits in exactly two states: a run that stopped, from the moment it stops until its terminal is closed; and
 * recommendations standing to be approved, every open question carrying a pick, the step being
 * `derive` with questions still open, while every one of its documents reads and none of its
 * mission files holds an uncommitted change, a mission no run can start for being merely idle.
 * Every other state is idle.
 */
export function missionWaits(documents: MissionDocuments, workflow: MissionWorkflow, run: RowRun): boolean {
  if (run.running) {
    return run.taskWaits === true;
  }
  if (run.stopped === true) {
    return true;
  }
  return (
    workflow.step === 'derive' &&
    documents.introduction.state === 'read' &&
    documents.questions.state === 'read' &&
    documents.questions.questions.length > 0 &&
    documents.tasks.state === 'read' &&
    run.changed !== true
  );
}

/** The one placeholder standing in the slot of a step or count that could not be read. */
export const UNREAD = '?';

/** The separator between the description's slots. */
export const SLOT_SEPARATOR = ' · ';

/** The short name each workflow step is shown under in a row's description. */
export const STEP_NAMES: Readonly<Record<WorkflowStep, string>> = {
  define: 'Define',
  'first-review': 'Review',
  'additional-review': 'Review 2+',
  derive: 'Derive',
  execute: 'Execute',
  'follow-up': 'Follow up',
  finish: 'Finish',
};

/** The full name each workflow step is spelled out under in a row's tooltip. */
export const STEP_FULL_NAMES: Readonly<Record<WorkflowStep, string>> = {
  define: 'Define',
  'first-review': 'First review round',
  'additional-review': 'Additional review round',
  derive: 'Derive tasks',
  execute: 'Execute tasks',
  'follow-up': 'Follow up tasks',
  finish: 'Finish',
};

/** The letter the count of open questions carries in a row's description. */
export const QUESTIONS_MARK = 'Q';

/** The letter the count of one-way doors among the open questions carries in a row's description. */
export const ONE_WAY_DOORS_MARK = 'D';

/** The letter the count of remaining tasks carries in a row's description. */
export const TASKS_MARK = 'T';

/** The cause the tooltip names for a step left unchosen by a failed git read. */
export const GIT_READ_FAILED = 'the git read of its review commits failed';

/** One live mission's row in the side-bar view. */
export interface MissionRow {
  /** The mission's path as `missions.py live` prints it, trailing slash included. */
  path: string;
  /** The mission's title. */
  label: string;
  /** The step's short name and the two counts with their letters, each slot unread shown as the placeholder, the count of one-way doors between them while any is marked, and the count of the queued actions while any wait. */
  description: string;
  /** The title, the path, the directory it holds, and the five facts spelled out in full, each unread one with its cause, the number of one-way doors while any is marked, what holds its actions in the queue while one does, and the queued actions while any wait. */
  tooltip: string;
  /** Whether the mission's run is going. */
  running: boolean;
  /** What its icon shows: running, waiting on the user, or idle. */
  state: RowState;
}

/** The line of a row's tooltip naming what holds its actions in the queue. */
export function heldLine(held: string): string {
  return `Held in the queue: ${held}`;
}

/** The cause a notice names: the file with its path, and whether it is missing or does not parse. */
export function noticeCause(notice: DocumentNotice): string {
  if (notice.reason === 'missing') {
    return `${notice.file} is missing`;
  }
  return notice.message === undefined || notice.message === '' ? `${notice.file} does not parse` : `${notice.file} does not parse: ${notice.message}`;
}

/**
 * The cause the step of a mission could not be chosen, out of its documents as read: the question
 * document when it did not read, the task list when no question is open and it did not read, and
 * otherwise the git read of the review commits, the only other read the choice needs.
 */
export function stepCause(documents: MissionDocuments): string {
  if (documents.questions.state === 'failed') {
    return noticeCause(documents.questions.notice);
  }
  if (documents.facts.questionsEmpty === true && documents.tasks.state === 'failed') {
    return noticeCause(documents.tasks.notice);
  }
  return GIT_READ_FAILED;
}

/**
 * The row of the live mission `mission`, its documents `documents` and what its workflow draws
 * `workflow` as the session's live read holds them, and `run` whether its run is going, as a bare
 * boolean, or that with whether a task of it waits for the user, whether its last run stopped, and whether its mission files hold an
 * uncommitted change, from which its state follows (`missionWaits`); `queued` is what the queue holds
 * waiting for it, if anything, and `held` what holds its row there, for as long as which it waits on
 * the user whatever else is true of it.
 */
export function missionRow(mission: LiveMission, documents: MissionDocuments, workflow: MissionWorkflow, run: boolean | RowRun, queued?: QueuedWork, held?: string): MissionRow {
  const facts: RowRun = typeof run === 'boolean' ? { running: run } : run;
  const running = facts.running;
  const state: RowState = held !== undefined || missionWaits(documents, workflow, facts) ? 'waiting' : running ? 'running' : 'idle';
  const step = workflow.step === undefined ? undefined : STEP_NAMES[workflow.step];
  const fullStep = workflow.step === undefined ? undefined : STEP_FULL_NAMES[workflow.step];
  const questions = documents.questions.state === 'read' ? documents.questions.questions.length : undefined;
  const oneWayDoors = documents.questions.state === 'read' ? documents.questions.questions.filter((each) => each.oneWayDoor !== undefined).length : 0;
  const tasks = documents.tasks.state === 'read' ? documents.tasks.remaining.length : undefined;

  const description = [
    step ?? UNREAD,
    `${questions ?? UNREAD} ${QUESTIONS_MARK}`,
    ...(oneWayDoors === 0 ? [] : [`${oneWayDoors} ${ONE_WAY_DOORS_MARK}`]),
    `${tasks ?? UNREAD} ${TASKS_MARK}`,
    ...(queued === undefined ? [] : [queued.count]),
  ].join(SLOT_SEPARATOR);

  const tooltip = [
    mission.title,
    mission.path,
    holdStatement(mission),
    `Next step: ${fullStep ?? `not read (${stepCause(documents)})`}`,
    `Open questions: ${documents.questions.state === 'read' ? questions : `not read (${noticeCause(documents.questions.notice)})`}`,
    ...(oneWayDoors === 0 ? [] : [`One-way doors: ${oneWayDoors}`]),
    `Remaining tasks: ${documents.tasks.state === 'read' ? tasks : `not read (${noticeCause(documents.tasks.notice)})`}`,
    `Run: ${running ? 'going' : 'not going'}`,
    ...(held === undefined ? [] : [heldLine(held)]),
    ...(queued?.list ?? []),
  ].join('\n');

  return { path: mission.path, label: mission.title, description, tooltip, running, state };
}
