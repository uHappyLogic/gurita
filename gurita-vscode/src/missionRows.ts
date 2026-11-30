// What the side-bar view's row of one live mission shows, out of the session's live read: its
// label, the mission's title; its description, the next workflow step's short name followed by the
// counts of its open questions and its remaining tasks in a compact form such as
// `Derive · 3 Q · 2 T`, kept short enough to fit a side bar of normal width; whether its run is
// going, which its icon shows; and its tooltip, the mission's title and path with all five facts
// spelled out in full beneath them, the step under its full name, giving whatever the description
// shortens. Each
// step or count that could not be read is replaced, on its own, by the one fixed placeholder in
// its slot, never by a zero count, the facts that did read drawn as usual, and the tooltip names
// the cause of each: the file that is missing or does not parse, with its path, or for the step a
// failed git read. This module imports nothing from `vscode`.

import { DocumentNotice, MissionDocuments } from './documents';
import { LiveMission } from './live';
import { MissionWorkflow, WorkflowStep } from './workflow';

/** The one placeholder standing in the slot of a step or count that could not be read. */
export const UNREAD = '?';

/** The separator between the description's three slots. */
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
  /** The step's short name and the two counts with their letters, each slot unread shown as the placeholder. */
  description: string;
  /** The title, the path, and the five facts spelled out in full, each unread one with its cause. */
  tooltip: string;
  /** Whether the mission's run is going. */
  running: boolean;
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
 * `workflow` as the session's live read holds them, and `running` whether its run is going.
 */
export function missionRow(mission: LiveMission, documents: MissionDocuments, workflow: MissionWorkflow, running: boolean): MissionRow {
  const step = workflow.step === undefined ? undefined : STEP_NAMES[workflow.step];
  const fullStep = workflow.step === undefined ? undefined : STEP_FULL_NAMES[workflow.step];
  const questions = documents.questions.state === 'read' ? documents.questions.questions.length : undefined;
  const tasks = documents.tasks.state === 'read' ? documents.tasks.remaining.length : undefined;

  const description = [
    step ?? UNREAD,
    `${questions ?? UNREAD} ${QUESTIONS_MARK}`,
    `${tasks ?? UNREAD} ${TASKS_MARK}`,
  ].join(SLOT_SEPARATOR);

  const tooltip = [
    mission.title,
    mission.path,
    `Next step: ${fullStep ?? `not read (${stepCause(documents)})`}`,
    `Open questions: ${documents.questions.state === 'read' ? questions : `not read (${noticeCause(documents.questions.notice)})`}`,
    `Remaining tasks: ${documents.tasks.state === 'read' ? tasks : `not read (${noticeCause(documents.tasks.notice)})`}`,
    `Run: ${running ? 'going' : 'not going'}`,
  ].join('\n');

  return { path: mission.path, label: mission.title, description, tooltip, running };
}
