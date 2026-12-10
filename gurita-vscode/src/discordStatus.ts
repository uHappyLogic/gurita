// A mission's one state and the text of its status message, the first message of its post in
// `active-missions`, importing nothing from `vscode`. Everything here is composed from what its
// caller read: nothing is read from disk or git, and nothing is sent to Discord.
//
// - **The state** is the first that holds in one fixed order (`missionState`): waiting on you in a
//   run, running, stopped, waiting on you for picks, idle. A going run that has handed a task to a
//   person is waiting on you; any other going run is running, picks standing meanwhile not counting
//   as a wait. With no run going, a run that stopped and whose terminal is still open is stopped,
//   even when picks stand, and picks wait once that terminal is closed or where no run stopped.
//   Picks stand as the mission's side-bar row reads them (`missionWaits` in `missionRows.ts`). The
//   two are one state, `waiting`, so a post carries one tag for both. What a mission waits on a
//   person for (`missionWait`), one of the two or the stopped run, is read from the same order, and
//   is what the inbox holds a message for (`discordInbox.ts`).
// - **The text** (`missionStatus`) opens with the state in words, the words of the post's tag
//   (`STATE_TAG_NAMES` in `discordStanding.ts`) set in bold, so the tag and the opening show the same
//   one, a wait followed by what waits. Beneath it stand the step under its full name, the count of
//   open questions, how many tasks are done of all, the line of the run going or, once it ended, the
//   line saying how the last run ended (`RunFacts` in `discordRunFacts.ts`), and one line per session
//   open, holding its way in. A step or count that could not be read says so, with its cause as the
//   row's hover text names it, and a mission no run was told of has no run line. It carries no
//   button, and the mission's title is the name of its post.
// - **A mission gone from the live missions without a finish** (`absentStatus`) shows a state of its
//   own, `absent`, worded `Not checked out`, and its text says that it is not in the checked-out
//   tree.

import { escapeMarkdown } from './discordMarkdown';
import type { RunFacts } from './discordRunFacts';
import { STATE_TAG_NAMES } from './discordStanding';
import type { MissionState } from './discordStore';
import type { MissionDocuments } from './documents';
import { type RowRun, STEP_FULL_NAMES, missionWaits, noticeCause, stepCause } from './missionRows';
import type { MissionWorkflow } from './workflow';

/** What the status message of a mission gone from the live missions without a finish says beneath its state. */
export const NOT_IN_TREE =
  'This mission is not in the checked-out tree: its directory left the live missions without a finish, after a branch switch, a pull, or a reset. This message is drawn again when the mission returns.';

/** What a mission's state is read from. */
export interface StateFacts {
  /** Whether a run of the mission is going. */
  going: boolean;
  /** Whether the going run has handed a task to a person. */
  handed: boolean;
  /** Whether the mission's last run stopped and its terminal is still open. */
  stopped: boolean;
  /** Whether the mission's recommendations stand to be approved. */
  picks: boolean;
}

/** What a mission waits on a person for: a task its run handed over, a run that stopped, or picks standing to be approved. */
export type MissionWait = 'task' | 'stopped' | 'picks';

/** The states a live mission shows, in the order they are tried, each with what makes it hold. */
const ORDER: readonly { state: Exclude<MissionState, 'absent'>; wait?: MissionWait; holds: (facts: StateFacts) => boolean }[] = [
  { state: 'waiting', wait: 'task', holds: (facts) => facts.going && facts.handed },
  { state: 'running', holds: (facts) => facts.going },
  { state: 'stopped', wait: 'stopped', holds: (facts) => facts.stopped },
  { state: 'waiting', wait: 'picks', holds: (facts) => facts.picks },
  { state: 'idle', holds: () => true },
];

/** Where a live mission stands by `facts`: the first of the order that holds. */
function standing(facts: StateFacts): { state: Exclude<MissionState, 'absent'>; wait?: MissionWait } {
  return ORDER.find((each) => each.holds(facts)) ?? { state: 'idle' };
}

/**
 * The one state a live mission shows by `facts`, the first that holds of waiting on you in a run,
 * running, stopped, waiting on you for picks, and idle.
 */
export function missionState(facts: StateFacts): Exclude<MissionState, 'absent'> {
  return standing(facts).state;
}

/** What a live mission waits on a person for by `facts`, as the one state it shows says it, undefined while it waits for nothing. */
export function missionWait(facts: StateFacts): MissionWait | undefined {
  return standing(facts).wait;
}

/** How many open questions the mission of `documents` has, each carrying a pick where they stand to be approved, and the words saying they carry one, `3 open questions carry`. */
export function pickedWords(documents: MissionDocuments): { count: number; words: string } {
  const count = documents.questions.state === 'read' ? documents.questions.questions.length : 0;
  return { count, words: count === 1 ? '1 open question carries' : `${count} open questions carry` };
}

/** What a live mission's status is composed from, each part as its caller read it. */
export interface StatusInput {
  documents: MissionDocuments;
  /** What the mission's page draws of its workflow, its step the going run's where that run declares one. */
  workflow: MissionWorkflow;
  /** Whether a run of the mission is going, whether its last run stopped with its terminal still open, and whether its mission files hold an uncommitted change. */
  run: RowRun;
  /** What is held of the mission's run (`MissionRuns.facts`). */
  facts: RunFacts;
  /** How many of the mission's tasks are done of all, `3 of 11 done` (`readDoneText`), left out where it could not be read. */
  done?: string;
}

/** A mission's status: its one state, which its post's tag shows, and its status message's text. */
export interface MissionStatus {
  state: MissionState;
  text: string;
}

/** What `input` gives a mission's state to be read from, its picks standing as its row reads them, whatever its run. */
export function stateFacts(input: Pick<StatusInput, 'documents' | 'workflow' | 'run' | 'facts'>): StateFacts {
  return {
    going: input.run.running,
    handed: input.facts.handed !== undefined,
    stopped: input.run.stopped === true,
    picks: missionWaits(input.documents, input.workflow, { ...input.run, running: false, stopped: false }),
  };
}

/** The state `state` in words, those of its tag with a capital, set in bold. */
export function stateWords(state: MissionState): string {
  const words = STATE_TAG_NAMES[state];
  return `**${words.charAt(0).toUpperCase()}${words.slice(1)}**`;
}

/** The status message's opening line: the state in words and, for a wait, what waits. */
function openingLine(input: StatusInput, at: { state: Exclude<MissionState, 'absent'>; wait?: MissionWait }): string {
  const words = stateWords(at.state);
  if (at.wait === 'task') {
    return `${words}: the task **${escapeMarkdown(input.facts.handed?.title ?? '')}** was handed to you.`;
  }
  if (at.wait === 'picks') {
    return `${words}: ${pickedWords(input.documents).words} a pick to be approved at the machine.`;
  }
  if (at.wait === 'stopped') {
    return `${words}: its last run stopped and waits to be settled at the machine.`;
  }
  return at.state === 'idle' ? `${words} at its next step.` : words;
}

/**
 * The status of the live mission `input` describes: its state, and its status message's text, the
 * state in words first, then the step, the open questions, the tasks done of all, the run line or
 * the last-run line, and the way into each session open.
 */
export function missionStatus(input: StatusInput): MissionStatus {
  const { documents, workflow, facts } = input;
  const at = standing(stateFacts(input));
  const step = workflow.step === undefined ? `not read (${escapeMarkdown(stepCause(documents))})` : STEP_FULL_NAMES[workflow.step];
  const questions = documents.questions.state === 'read' ? `${documents.questions.questions.length}` : `not read (${escapeMarkdown(noticeCause(documents.questions.notice))})`;
  const lines = [openingLine(input, at), `Step: ${step}`, `Open questions: ${questions}`, `Tasks: ${input.done ?? 'not read'}`];
  if (facts.running !== undefined) {
    lines.push(`Run: ${facts.running}`);
  } else if (facts.last !== undefined) {
    lines.push(facts.last);
  }
  lines.push(...facts.sessions.map((open) => open.text));
  return { state: at.state, text: lines.join('\n') };
}

/** The status of a mission gone from the live missions without a finish: not checked out, its text saying it is not in the checked-out tree. */
export function absentStatus(): MissionStatus {
  return { state: 'absent', text: `${stateWords('absent')}\n${NOT_IN_TREE}` };
}
