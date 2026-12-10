// The report of a mission's chain in Discord, importing nothing from `vscode`: on a project
// connected to Discord, every chain of a mission started through `startChain` or `startAction` in
// `runs.ts`, from Discord or from the machine alike, is told here as it starts, as it passes each
// line its progress file names, and as it ends (`RunReporting` in `runs.ts`).
//
// - **Where it reports.** An answer or a discussion fired from a question's card, a run whose values
//   carry the Short Title of a question whose card the bridge keeps open (`QuestionCard` in
//   `discordStore.ts`), reports beneath that card: in the card's thread, each message a reply to
//   the card. Any other run whose recipe declares a step by its `Stage:` line reports in that
//   step's thread, which the keeping its start sets off makes where it does not yet stand
//   (`discordStages.ts`); a mission-wide action, declaring none, reports in the thread the status
//   message links (`stageLink`), the thread of the stage last run, or the last made. Where no such
//   thread stands, it reports in the mission's channel itself, and where no channel is kept, it posts
//   nothing.
// - **The run's message.** One message is posted as the chain starts, naming the action and its
//   variant as the mission page's status area headline does, `Running`, the action in bold, and the
//   variant in parentheses, with the start as Discord's relative timestamp (`<t:UNIX:R>`), written
//   once, which every client draws live. It is edited only as the run passes each line, adding the
//   line it is on of all its lines and that line's skill, and once more at the end file, saying
//   `Finished` or `Stopped`, for a chain that stopped with the line it stopped on, the timestamp
//   replaced by the duration the run took as the page's `shownDuration` gives it.
// - **The end.** Once the message is edited at the end, the bridge posts, in the same place, what
//   the run-end notification says, the questions the run answered as the last run's report lists
//   them, one `Answered: <Short Title> → <answer>` line each, and for a stopped run the line it
//   ended on, `Run ended on: ` and the end file's `ended_on`, continued in further messages where it
//   passes one.
//
// A task run (`ReportedRun.tasks`) reports in the thread of the step its recipe declares, the
// Execute tasks thread for **Complete tasks**, what the mission page's Tasks pane shows of it:
//
// - **The run's message.** Posted as the run starts, as a chain's is, with the Tasks pane's progress
//   line after the start, `3 of 11 done · 1h 42m 0s spent · 1 untimed` as the page sums the
//   mission's completed tasks against the remaining (`progressLine`, read through the link's
//   `progress`), edited as each task ends where that line changed, and once at the end, as a
//   chain's, with the line as it then stands.
// - **One message per task,** posted as the session file names it in flight, with the assignment it
//   takes as its row names one, `Claude Code · opus · high · by pick`, and its start as `<t:UNIX:R>`,
//   and edited once at its end to `Completed`, or, for the task the run stopped at, `Stopped`, the
//   timestamp replaced by the time it took. A task ends, for the report, when the session file names
//   the next one, which the run reaches only once a task completed, at the moment the next was
//   reached, or at the run's end: completed when the run finished, or when the task left the task
//   list, else, where the list could not be read, when the end file names no line it ended on.
// - **A task handed to the person,** as the progress file names one: its message edited to say it
//   waits on you, and a reply to it posted, saying it stopped and waits, with the line its session
//   ended on, every user on the list of who may act mentioned, and, for a task on Antigravity or
//   Codex, that its session waits at the machine; once it completes, its message says it was
//   completed by a person's resume.
// - **A pause,** requested or withdrawn, posted as one line each time.
// - **The end.** What the run-end notification says, the tasks the run completed and the time it
//   took, and where it stopped: no task remaining, at the task it stopped at with the line it ended
//   on, before the task a pause stopped it at, or before the task it stopped ahead of.
//
// A chain declaring the Derive tasks step, `Derive tasks`, follows its end, once it finished, with the
// derived task list by title, as its mission's `TASKS_TODO.md` then holds it (`ReportedEnd.derived`),
// posted where it reports.
//
// An Auto-assign run started on its own (`ReportedRun.assign`) reports in the Derive tasks thread,
// where it stands, as one message: posted as it starts, as a chain's is, and edited at its end to
// say how it ended and what it assigned, each task it took with the harness, model, and effort it
// gave it, and each task it left with the reason, or why it took nothing, continued in further
// messages only where it passes one.
//
// `Derive and complete tasks` (`ReportedRun.chained`) reports in the thread of the step its recipe
// declares, the Derive tasks thread, as one message under its own name throughout its chain, its
// Auto-assign step, and its task run: posted as its chain starts, edited as the chain passes each
// line, as its Auto-assign step starts, as its task run starts and reaches each task, with the
// Tasks pane's progress line, and once at its end, saying the part it ended in. Then one report is
// posted at that end: what the run-end notification says, the derived task list once its chain
// finished, what its Auto-assign step assigned or why it was skipped, the tasks its task run
// completed with the run's time and where it stopped, or the part it stopped in, and the line it
// ended on. A task its task run hands to the person is posted as a reply to the run's message,
// mentioning every listed user, as the task run of **Complete tasks** posts it; no other message is
// posted while it goes, a pause included.
//
// A run handed `--remote-control` (`RemoteSession` in `runs.ts`) has each interactive Claude Code
// session it reaches told here, a chain's interactive `claude` line or a stopped task's session
// reopened for the person on Claude Code, and posts one message for it where the run reports, a
// task's as a reply to that task's message, or to the run's for `Derive and complete tasks`: the
// session's name and the link to the session list, `https://claude.ai/code`, where the person finds
// it under that name, and, once the remote session's id is written, the message is edited to carry
// the link composed from it, `https://claude.ai/code/<id>`, beside them, so it holds both ways in for
// as long as the session lasts; where the id is never written the name and the list link stand
// alone. The message of a chain's closing interactive line, its last, mentions every user on the
// list of who may act. The message of a task's reopened session, its task run handed an end-session
// request file, carries **End session** for as long as the session lasts: its click writes that file
// (`requestEndSession` in `runs.ts`), and the runner ends the session and goes on as when the person
// leaves it. A chain's session, which nothing ends from outside its terminal, carries none. Once the
// session is left the message is edited down to its name
// and that it was left, its button taken away, and at the run's end, after its end is posted, one message says that each session was
// left and what it changed, the subjects of the commits made from its opening to its leaving.
//
// **A run that stopped** and leaves its mission waiting on you, its end signal seen while its terminal
// stays open (`ReportedEnd.waits`), whoever started it, from Discord or at the machine, has one more
// message posted where it reports once its end is: every user on the list of who may act mentioned,
// once, and that the action stopped and the mission waits on you. A run whose terminal closed before
// its end signal, which leaves nothing waiting, posts none, and nothing is posted while the list
// names no one.
//
// Every post and edit allows no mention but the reply handing a task to the person, the message of a
// chain's closing interactive session, and the message saying a run stopped, which mention the listed
// users alone; every other post is posted silently (`silentBody` in `discordRest.ts`). A run's requests are sent one after another in the order its reports came,
// so an edit never overtakes the post it edits; a refused post leaves the run with no message to
// edit, its end still posted, and every refusal is handed to the link's `refused`.
//
// What a refusal shows gone is made again by itself, through the request layer's repair view: a
// message an edit finds gone (404) is posted anew where the run reports, with what the edit was to
// show, and edited under its new id from then on; a post finding where the run reports gone (404),
// its thread or the mission's channel, has that place forgotten (`forgetThread`,
// `forgetMissionChannel` in `discordStore.ts`) and the mission channels kept through the link, which
// makes the channel and the thread of the stage of the run going again, and the post is sent
// once more where the run reports then.

import * as path from 'node:path';
import type { WorkspaceStorage } from './assignmentStores';
import { readCompletedTasks } from './completedTasks';
import { buttonRows } from './discordButtons';
import { type RequestButton, buttonKey } from './discordInteractions';
import { escapeMarkdown, messageParts } from './discordMessages';
import type { DiscordRefusal, DiscordRest } from './discordRest';
import { isStage, stageLink } from './discordStages';
import { type BridgeState, forgetMissionChannel, forgetThread, missionCards, missionStages, storedBridgeState } from './discordStore';
import type { ChainProgress, ReopenedTask } from './lastRun';
import type { ChainedPart, ReportedAssigned, ReportedAssignment, ReportedEnd, ReportedRun, ReportedSession, ReportedTask } from './runs';
import { TASK_LIST_NAME, readTaskList } from './tasks';

/** The word a running chain's message opens with, as the status area's headline says it. */
export const RUNNING_WORD = 'Running';

/** The words an ended chain's message opens with, by how it ended. */
export const ENDED_WORDS = { finished: 'Finished', stopped: 'Stopped' } as const;

/** The word opening each line of the list of what a run answered, as the page's list has it. */
export const ANSWERED_WORD = 'Answered:';

/** The words opening the line a stopped run ended on, as the runner's report prints it. */
export const ENDED_ON_WORDS = 'Run ended on:';

/** The words opening the line the session of a task handed to the person ended on. */
export const SESSION_ENDED_ON_WORDS = 'Its session ended on:';

/** The words opening a task's message while it is in flight, once it waits on the person, and once it ended. */
export const TASK_WORDS = { flying: 'In flight:', waiting: 'Waiting on you:', completed: 'Completed:', stopped: 'Stopped:' } as const;

/** The words a task's message ends on once a person's resume completed it. */
export const BY_RESUME_WORDS = "by a person's resume";

/** The lines posted as a pause of the task run is requested and as it is withdrawn. */
export const PAUSE_LINES = {
  requested: 'Pause requested: the task run ends once the task in flight has finished, before the next one starts.',
  withdrawn: 'Pause withdrawn: the task run goes on with the next task.',
} as const;

/** The words opening the end report's line of what the task run completed. */
export const TASKS_COMPLETED_WORDS = 'Tasks completed:';

/** The words opening the derived task list posted after a Derive tasks run, and what it says when the list holds no task. */
export const DERIVED_WORDS = { list: 'Derived tasks:', none: 'Derived tasks: none, the task list holds no task.' } as const;

/** The words opening the lines of what an Auto-assign run assigned. */
export const ASSIGNED_WORDS = { took: 'Auto-assign took', nothing: 'It took nothing:', left: 'Left as they were:' } as const;

/** What the report of `Derive and complete tasks` says of the part it ended in, before its task run. */
export const CHAINED_PART_WORDS = {
  assignStep: 'Auto-assign step',
  taskRun: 'task run',
  chainFinished: 'Ended after its chain: neither its Auto-assign step nor its task run started.',
  chainStopped: 'Stopped in its chain: neither its Auto-assign step nor its task run started.',
  assignEnded: 'Ended at its Auto-assign step: its task run did not start.',
} as const;

/** The session list of Claude Code's Remote Control, where a session is found under its name. */
export const SESSION_LIST_URL = 'https://claude.ai/code';

/** The words of what is posted of a run's interactive sessions once they were left. */
export const SESSION_WORDS = { left: 'was left.', changed: 'What it changed:', nothing: 'It changed nothing.' } as const;

/** The label of the button ending a reopened task's session from Discord. */
export const END_SESSION_LABEL = 'End session';

/** What a click on **End session** is answered with once its request file was written. */
export const END_SESSION_MADE = 'Ending the session: the run goes on as when the session is left at the machine.';

/**
 * The key **End session** carries on the message of the session `session` of `run`, or undefined
 * where the session is no reopened task's, nothing then ending it from outside its terminal: made
 * from the run's mission, the moment it started, and the task's title, so a click resolves against
 * the button only while that session stays open (`endableSessions` in `runs.ts`).
 */
export function endSessionKey(run: Pick<ReportedRun, 'mission' | 'started'>, session: Pick<ReportedSession, 'task'>): string | undefined {
  if (session.task === undefined) {
    return undefined;
  }
  return buttonKey({ kind: 'endSession', mission: run.mission, started: run.started, task: session.task }, null);
}

/**
 * **End session** on the message of each of `sessions`, the reopened tasks' sessions open now as
 * `endableSessions` in `runs.ts` lists them, with the key that message carries (`endSessionKey`), a
 * click calling `request` with the run's mission, its start, and the task's title, which writes
 * that task run's end-session request file (`requestEndSession` in `runs.ts`).
 */
export function endSessionButtons(
  sessions: readonly { run: Pick<ReportedRun, 'mission' | 'started'>; session: Pick<ReportedSession, 'task'> }[],
  request: (mission: string, started: number, task: string) => string | undefined,
): RequestButton[] {
  return sessions.flatMap(({ run, session }) => {
    const key = endSessionKey(run, session);
    const task = session.task;
    return key === undefined || task === undefined ? [] : [{ key, label: END_SESSION_LABEL, made: END_SESSION_MADE, request: () => request(run.mission, run.started, task) }];
  });
}

/**
 * The components field of the message of the session `session` of `run`: while it lasts, `left`
 * false, **End session** where it can be ended; once it was left, `left` true, no button, taking
 * that one away; and no field at all for a session nothing ends from outside its terminal.
 */
export function sessionComponents(run: Pick<ReportedRun, 'mission' | 'started'>, session: Pick<ReportedSession, 'task'>, left = false): { components?: Record<string, unknown>[] } {
  const key = endSessionKey(run, session);
  if (key === undefined) {
    return {};
  }
  return { components: left ? [] : buttonRows([{ key, label: END_SESSION_LABEL }]) };
}

/** The link to the remote session whose id is `id`, composed as Remote Control's URL holds it, the id after `/code/`. */
export function sessionLink(id: string): string {
  return `${SESSION_LIST_URL}/${encodeURIComponent(id)}`;
}

/** The session `session` as its messages name it: its name in bold and, for a task's session, the task. */
function sessionName(session: ReportedSession): string {
  return `**${escapeMarkdown(session.name)}**${session.task === undefined ? '' : ` of the task **${escapeMarkdown(session.task)}**`}`;
}

/**
 * The message of the interactive session `session` while it lasts: every user of `users` mentioned,
 * the session's name, the link composed from its remote id `id` once that is known, and the link to
 * the session list, where it is found under that name.
 */
export function sessionText(session: ReportedSession, users: readonly string[], id?: string): string {
  const mentions = users.map((user) => `<@${user}>`).join(' ');
  const list = `find it under its name in the session list, <${SESSION_LIST_URL}>`;
  const ways = id === undefined ? `${list}.` : `open it at <${sessionLink(id)}>, or ${list}.`;
  return `${mentions === '' ? '' : `${mentions} `}The session ${sessionName(session)} is open for Remote Control: ${ways}`;
}

/** The message of the interactive session `session` once it was left, its links taken away. */
export function sessionLeftText(session: ReportedSession): string {
  return `The session ${sessionName(session)} ${SESSION_WORDS.left}`;
}

/**
 * What is posted at a run's end of the sessions it left, `left`, in the order they were left: for
 * each, that it was left, then the subjects of the commits made while it was open, oldest first, or
 * that it changed nothing, neither where they could not be read.
 */
export function sessionsLeftText(left: readonly { session: ReportedSession; changed?: readonly string[] }[]): string {
  const lines: string[] = [];
  for (const each of left) {
    lines.push(sessionLeftText(each.session));
    if (each.changed === undefined) {
      continue;
    }
    if (each.changed.length === 0) {
      lines.push(SESSION_WORDS.nothing);
    } else {
      lines.push(SESSION_WORDS.changed, ...each.changed.map((subject) => `- ${escapeMarkdown(subject)}`));
    }
  }
  return lines.join('\n');
}

/** The name each harness a task runs under is shown by, as the page's assignment line shows it. */
export const HARNESS_NAMES: Readonly<Record<string, string>> = { claude: 'Claude Code', antigravity: 'Antigravity', codex: 'Codex' };

/** The words each source that gave an assignment is named by, as the page's assignment line names it. */
const SOURCE_WORDS: Readonly<Record<string, string>> = { pick: 'by pick', 'auto-assign': 'by auto-assign', default: 'by default' };

/** Where a chain reports: the channel or thread its messages are posted into, and the card each replies to, where it was fired from one. */
export interface ReportPlace {
  channel: string;
  reply?: string;
}

/**
 * Where the chain `run` reports, as the bridge's store `state` stands: beneath its question's card
 * while that card is kept open, else in the thread of the step its recipe declares, else, for a run
 * declaring none, in the thread the status message links (`stageLink`), else in the mission's
 * channel; undefined while no channel is kept for the mission.
 */
export function reportPlace(state: BridgeState, run: Pick<ReportedRun, 'mission' | 'stage' | 'question'>): ReportPlace | undefined {
  if (run.question !== undefined) {
    const cards = missionCards(state, run.mission);
    const card = Object.prototype.hasOwnProperty.call(cards, run.question) ? cards[run.question] : undefined;
    if (card !== undefined && card.closed !== true) {
      return { channel: card.channel, reply: card.message };
    }
  }
  const stages = missionStages(state, run.mission);
  const thread = isStage(run.stage) ? stages.threads[run.stage] : run.stage === undefined ? stageLink(stages) : undefined;
  if (thread !== undefined) {
    return { channel: thread };
  }
  const channel = Object.prototype.hasOwnProperty.call(state.missionChannels, run.mission) ? state.missionChannels[run.mission] : undefined;
  return channel === undefined ? undefined : { channel };
}

/**
 * The shown form of a run's time, `seconds` whole seconds, as the page's `shownDuration` gives it:
 * `34s`, `12m 34s`, or `1h 2m 3s`, the larger units left out while they are zero.
 */
export function shownDuration(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m ${rest}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${rest}s`;
  }
  return `${rest}s`;
}

/** The action `run` was started as, in bold, with its variant in parentheses where it ran one. */
function runName(run: Pick<ReportedRun, 'recipe' | 'variant'>): string {
  return `**${escapeMarkdown(run.recipe)}**${run.variant === undefined ? '' : ` (${escapeMarkdown(run.variant)})`}`;
}

/** A line of all a chain's lines, with the skill it invokes where it invokes one: `line 2 of 3 (derive-tasks)`. */
export function lineText(at: { line: number; total: number; skill?: string }): string {
  return `line ${at.line} of ${at.total}${at.skill === undefined ? '' : ` (${escapeMarkdown(at.skill)})`}`;
}

/**
 * The message of the running chain `run`: `Running`, the action and its variant, the start as
 * Discord's relative timestamp, and, once its progress file named one, the line it is on.
 */
export function runningText(run: Pick<ReportedRun, 'recipe' | 'variant' | 'started'>, progress?: ChainProgress): string {
  return `${RUNNING_WORD} ${runName(run)} · started <t:${run.started}:R>${progress === undefined ? '' : ` · ${lineText(progress)}`}`;
}

/**
 * The message of the chain `run` once it ended as `ending` says: `Finished` or `Stopped`, the action
 * and its variant, the duration it took in place of the timestamp, and, for a chain that stopped,
 * the line it stopped on.
 */
export function endedText(run: Pick<ReportedRun, 'recipe' | 'variant' | 'started'>, ending: Pick<ReportedEnd, 'end' | 'ended'>): string {
  const { end } = ending;
  const at = end.outcome === 'stopped' && end.line !== undefined && end.total !== undefined ? ` · ${lineText({ line: end.line, total: end.total, skill: end.skill })}` : '';
  return `${ENDED_WORDS[end.outcome]} ${runName(run)} · took ${shownDuration(ending.ended - run.started)}${at}`;
}

/**
 * What is posted once a chain ended as `ending` says: the run-end notification's words, the
 * questions it answered, one `Answered: <Short Title> → <answer>` line each, oldest first, and, for a
 * stopped run, the line it ended on.
 */
export function endReportText(ending: ReportedEnd): string {
  const lines = [escapeMarkdown(ending.notice)];
  for (const each of ending.answered ?? []) {
    lines.push(`${ANSWERED_WORD} ${escapeMarkdown(each.title)} → ${escapeMarkdown(each.answer)}`);
  }
  if (ending.end.outcome === 'stopped' && ending.endedOn !== undefined) {
    lines.push(`${ENDED_ON_WORDS} ${escapeMarkdown(ending.endedOn)}`);
  }
  return lines.join('\n');
}

/** How many of a mission's tasks are done, `done` of them completed and `remaining` left: `3 of 11 done`. */
export function doneText(remaining: number, done: number): string {
  return `${done} of ${done + remaining} done`;
}

/**
 * The Tasks pane's progress line, as the mission page sums it: `done` completed tasks counted against
 * them and the `remaining` together, then, while at least one of `durations`, one per completed task,
 * is known, those added up with `spent`, and, while some but not all are, how many the sum leaves
 * out with `untimed`, joined by ` · `.
 */
export function progressLine(remaining: number, durations: readonly (number | undefined)[]): string {
  const done = durations.length;
  const times = durations.filter((each): each is number => each !== undefined);
  const parts = [doneText(remaining, done)];
  if (times.length > 0) {
    parts.push(`${shownDuration(times.reduce((sum, each) => sum + each, 0))} spent`);
    if (times.length < done) {
      parts.push(`${done - times.length} untimed`);
    }
  }
  return parts.join(' · ');
}

/** How a mission's tasks stand: how many its `TASKS_TODO.md` holds, and the time each completed one took, undefined for one whose commit names none. */
export interface TaskProgress {
  remaining: number;
  durations: (number | undefined)[];
}

/**
 * How the tasks of the mission at `mission` in the project at `root` stand now: its completed tasks
 * with their times, as the bundled missions tool at `missionsTool` prints them
 * (`readCompletedTasks`), against the tasks its `TASKS_TODO.md` holds; undefined where either cannot
 * be read, as the page then draws no progress line.
 */
export async function readTaskProgress(root: string, missionsTool: string, mission: string): Promise<TaskProgress | undefined> {
  const list = readTaskList(path.join(root, mission, TASK_LIST_NAME));
  if (list.state === 'unreadable') {
    return undefined;
  }
  const completed = await readCompletedTasks(root, missionsTool, mission);
  if (completed.state !== 'read') {
    return undefined;
  }
  return { remaining: list.state === 'read' ? list.tasks.length : 0, durations: completed.tasks.map((task) => task.duration) };
}

/** The Tasks pane's progress line (`progressLine`) of the mission at `mission` as it stands now (`readTaskProgress`), undefined where it cannot be read. */
export async function readProgressLine(root: string, missionsTool: string, mission: string): Promise<string | undefined> {
  const progress = await readTaskProgress(root, missionsTool, mission);
  return progress === undefined ? undefined : progressLine(progress.remaining, progress.durations);
}

/** A task's assignment as the page's assignment line names it: `Claude Code · opus · high · by pick`. */
export function assignmentText(assignment: ReportedAssignment): string {
  const harness = HARNESS_NAMES[assignment.harness] ?? assignment.harness;
  const source = SOURCE_WORDS[assignment.source] ?? assignment.source;
  return [harness, assignment.model, assignment.effort, source].map((each) => escapeMarkdown(each)).join(' · ');
}

/** The opening of a task's message: `words`, the task's title in bold, and its assignment where it takes one. */
function taskHead(words: string, task: Pick<ReportedTask, 'title' | 'assignment'>): string {
  return `${words} **${escapeMarkdown(task.title)}**${task.assignment === undefined ? '' : ` · ${assignmentText(task.assignment)}`}`;
}

/** The message of the task `task` while it is in flight: its assignment and its start as Discord's relative timestamp. */
export function flyingTaskText(task: ReportedTask): string {
  return `${taskHead(TASK_WORDS.flying, task)} · started <t:${task.started}:R>`;
}

/** The message of the task `task` once its session was reopened for the person: it waits on you, from its start. */
export function waitingTaskText(task: ReportedTask): string {
  return `${taskHead(TASK_WORDS.waiting, task)} · stopped, its session reopened for you · started <t:${task.started}:R>`;
}

/**
 * The message of the task `task` once it ended at `ended`: `Completed` or `Stopped`, the time it took
 * in place of its timestamp, and, for one a person's resume completed, that it did.
 */
export function endedTaskText(task: ReportedTask, ended: number, completed: boolean, byResume: boolean): string {
  const words = completed ? TASK_WORDS.completed : TASK_WORDS.stopped;
  return `${taskHead(words, task)} · took ${shownDuration(ended - task.started)}${completed && byResume ? ` · ${BY_RESUME_WORDS}` : ''}`;
}

/**
 * The reply handing the task `reopened` to the person: every user of `users` mentioned, that it
 * stopped and waits on you, the line its session ended on where one was reported, and, for a task on
 * Antigravity or Codex, that its session waits at the machine.
 */
export function handedTaskText(reopened: ReopenedTask, users: readonly string[]): string {
  const mentions = users.map((user) => `<@${user}>`).join(' ');
  const lines = [`${mentions === '' ? '' : `${mentions} `}**${escapeMarkdown(reopened.title)}** stopped and waits on you: its session was reopened for you.`];
  if (reopened.endedOn !== undefined) {
    lines.push(`${SESSION_ENDED_ON_WORDS} ${escapeMarkdown(reopened.endedOn)}`);
  }
  if (reopened.harness !== 'claude') {
    lines.push(`Its session waits at the machine: a session on ${HARNESS_NAMES[reopened.harness] ?? escapeMarkdown(reopened.harness)} is reached only in the run's terminal there.`);
  }
  return lines.join('\n');
}

/** The words of the message saying a run stopped and its mission waits on you, after the mentions and the action's name. */
export const STOPPED_WAIT_WORDS = 'stopped: the mission waits on you.';

/**
 * The message saying the run `run` stopped and its mission waits on you until its terminal is
 * closed: every user of `users` mentioned, then the action and its variant.
 */
export function stoppedWaitText(run: Pick<ReportedRun, 'recipe' | 'variant'>, users: readonly string[]): string {
  return `${users.map((user) => `<@${user}>`).join(' ')} ${runName(run)} ${STOPPED_WAIT_WORDS}`;
}

/**
 * Where the task run ended as `ending` says stopped, its task in flight `flying` completed or not:
 * `No task remains.` for a finished run; for a stopped one the task its list then held first, or the
 * task in flight where the list was not read and that task did not complete, at which it stopped,
 * with the line it ended on, before which a pause stopped it, or before which it stopped; undefined
 * where no such task is known.
 */
export function stoppedWhere(ending: ReportedEnd, flying: string | undefined, flyingCompleted: boolean): string | undefined {
  if (ending.end.outcome === 'finished') {
    return 'No task remains.';
  }
  const at = ending.taskRun?.remaining?.[0] ?? (flying !== undefined && !flyingCompleted ? flying : undefined);
  if (at === undefined) {
    return undefined;
  }
  const task = `**${escapeMarkdown(at)}**`;
  if (ending.endedOn !== undefined) {
    return `Stopped at ${task}.`;
  }
  return ending.taskRun?.paused === true ? `Paused on request before ${task}.` : `Stopped before ${task}.`;
}

/**
 * What is posted once a task run ended as `ending` says, `completed` tasks completed: the run-end
 * notification's words, the tasks it completed and the time it took, where it stopped (`where`), and,
 * for a run stopped at a task, the line it ended on.
 */
export function taskRunEndText(run: Pick<ReportedRun, 'started'>, ending: ReportedEnd, completed: number, where: string | undefined): string {
  const lines = [escapeMarkdown(ending.notice), `${TASKS_COMPLETED_WORDS} ${completed} · the run took ${shownDuration(ending.ended - run.started)}`];
  if (where !== undefined) {
    lines.push(where);
  }
  if (ending.end.outcome === 'stopped' && ending.endedOn !== undefined) {
    lines.push(`${ENDED_ON_WORDS} ${escapeMarkdown(ending.endedOn)}`);
  }
  return lines.join('\n');
}

/**
 * The derived task list, the titles `titles` its `TASKS_TODO.md` holds, in order: `Derived tasks: 3`
 * and one numbered line per title, in bold, or, for a list holding none, that it holds no task.
 */
export function derivedText(titles: readonly string[]): string {
  if (titles.length === 0) {
    return DERIVED_WORDS.none;
  }
  return [`${DERIVED_WORDS.list} ${titles.length}`, ...titles.map((title, index) => `${index + 1}. **${escapeMarkdown(title)}**`)].join('\n');
}

/**
 * What an Auto-assign run gave, `assigned`: the words saying it was skipped, where it was, and
 * otherwise how many of the tasks it took, why it took nothing where its line or its result failed,
 * each task it took with the harness, model, and effort it gave it, and each task it left with the
 * reason, a reason that only repeats why it took nothing left out.
 */
export function assignedText(assigned: ReportedAssigned): string {
  if (assigned.skipped !== undefined) {
    return escapeMarkdown(assigned.skipped);
  }
  const total = assigned.taken.length + assigned.left.length;
  const lines = [`${ASSIGNED_WORDS.took} ${assigned.taken.length} of ${total} ${total === 1 ? 'task' : 'tasks'}`];
  if (assigned.failure !== undefined) {
    lines.push(`${ASSIGNED_WORDS.nothing} ${escapeMarkdown(assigned.failure)}`);
  }
  for (const task of assigned.taken) {
    const harness = HARNESS_NAMES[task.harness] ?? task.harness;
    lines.push(`- **${escapeMarkdown(task.title)}** · ${[harness, task.model, task.effort].map((each) => escapeMarkdown(each)).join(' · ')}`);
  }
  if (assigned.left.length > 0) {
    lines.push(ASSIGNED_WORDS.left);
    for (const task of assigned.left) {
      lines.push(`- **${escapeMarkdown(task.title)}**${task.reason === assigned.failure ? '' : `: ${escapeMarkdown(task.reason)}`}`);
    }
  }
  return lines.join('\n');
}

/** The message of an Auto-assign run once it ended as `ending` says: `Finished` or `Stopped`, the duration it took, and what it assigned, where that was told. */
export function assignEndedText(run: Pick<ReportedRun, 'recipe' | 'variant' | 'started'>, ending: ReportedEnd): string {
  const ended = endedText(run, ending);
  return ending.assigned === undefined ? ended : `${ended}\n${assignedText(ending.assigned)}`;
}

/**
 * The message of `Derive and complete tasks` while it goes past its chain, in its part `part`: its
 * running message, then its Auto-assign step, or its task run with the task in flight `flying`,
 * where one is, and the progress line `progress`, where one was read.
 */
export function chainedRunningText(run: Pick<ReportedRun, 'recipe' | 'variant' | 'started'>, part: Exclude<ChainedPart, 'chain'>, flying?: string, progress?: string): string {
  if (part === 'assign') {
    return `${runningText(run)} · ${CHAINED_PART_WORDS.assignStep}`;
  }
  const on = flying === undefined ? '' : ` on **${escapeMarkdown(flying)}**`;
  return withProgress(`${runningText(run)} · ${CHAINED_PART_WORDS.taskRun}${on}`, progress);
}

/**
 * The message of `Derive and complete tasks` once it ended as `ending` says: as a chain's, the line a
 * chain stopped on included, then, ended at its Auto-assign step, that step, and, ended in its task
 * run, the progress line `progress`, where one was read.
 */
export function chainedEndedText(run: Pick<ReportedRun, 'recipe' | 'variant' | 'started'>, ending: ReportedEnd, progress?: string): string {
  const ended = endedText(run, ending);
  if (ending.part === 'assign') {
    return `${ended} · ${CHAINED_PART_WORDS.assignStep}`;
  }
  return ending.part === 'tasks' ? withProgress(ended, progress) : ended;
}

/**
 * The one report posted at the end of `Derive and complete tasks`, ended as `ending` says, `completed`
 * tasks completed by its task run: the run-end notification's words; the derived task list once its
 * chain finished; what its Auto-assign step assigned, or that it was skipped; then, ended in its task
 * run, the tasks completed with the run's time and where it stopped (`where`), or else the part it
 * ended in; and, for a stopped run, the line it ended on.
 */
export function chainedEndText(run: Pick<ReportedRun, 'started'>, ending: ReportedEnd, completed: number, where: string | undefined): string {
  const lines = [escapeMarkdown(ending.notice)];
  const chainFinished = ending.part !== undefined && ending.part !== 'chain' ? true : ending.end.outcome === 'finished';
  if (chainFinished && ending.derived !== undefined) {
    lines.push(derivedText(ending.derived));
  }
  if (ending.assigned !== undefined && ending.part !== 'chain') {
    lines.push(assignedText(ending.assigned));
  }
  if (ending.part === 'tasks') {
    lines.push(`${TASKS_COMPLETED_WORDS} ${completed} · the run took ${shownDuration(ending.ended - run.started)}`);
    if (where !== undefined) {
      lines.push(where);
    }
  } else if (ending.part === 'assign') {
    lines.push(CHAINED_PART_WORDS.assignEnded);
  } else {
    lines.push(ending.end.outcome === 'finished' ? CHAINED_PART_WORDS.chainFinished : CHAINED_PART_WORDS.chainStopped);
  }
  if (ending.end.outcome === 'stopped' && ending.endedOn !== undefined) {
    lines.push(`${ENDED_ON_WORDS} ${escapeMarkdown(ending.endedOn)}`);
  }
  return lines.join('\n');
}

/** What the reports reach Discord through. */
export interface ReportLink {
  /** The request layer under the bot's token and the store, read afresh, or undefined while the project is not connected. */
  connection(): Promise<{ rest: DiscordRest; workspaceState: WorkspaceStorage } | undefined>;
  /** Keeps the mission channels, so the thread of the stage a run's start reaches stands before its message is posted. */
  keep(): Promise<void>;
  /** Tells that a request for the mission at `mission` was refused, with the refusal's line and the refusal itself. */
  refused(mission: string, text: string, refusal?: DiscordRefusal): void;
  /** The Tasks pane's progress line of the mission at `mission` as it stands now (`progressLine`), undefined where it cannot be read; left out, a task run's messages carry none. */
  progress?(mission: string): Promise<string | undefined>;
}

/** A message's body: its content, no mention allowed, and the reply to `reply` where given. */
function reportBody(content: string, reply?: string): Record<string, unknown> {
  return {
    content,
    allowed_mentions: { parse: [] },
    ...(reply === undefined ? {} : { message_reference: { message_id: reply, fail_if_not_exists: false } }),
  };
}

/** A run's message `text` with the progress line `progress` after it, where there is one. */
function withProgress(text: string, progress: string | undefined): string {
  return progress === undefined ? text : `${text} · ${progress}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One interactive session of a run as the reports hold it: the users its message mentions, the message, and the remote id it was last drawn with. */
interface HeldSession {
  users: readonly string[];
  message?: string;
  id?: string;
}

/** One task of a task run as the reports hold it: as it was told, its message, and the harness its session was reopened on for the person, once it was. */
interface HeldTask extends ReportedTask {
  message?: string;
  reopened?: string;
}

/**
 * What the reports hold of one run while it goes: the end of its queue of requests, where it
 * reports, its message, and the line it was last drawn on; for a task run, too, the progress line
 * its message was last drawn with, its task in flight, and how many tasks it completed; and for
 * `Derive and complete tasks`, the part it is in past its chain.
 */
interface Held {
  queue: Promise<void>;
  part?: Exclude<ChainedPart, 'chain'>;
  place?: ReportPlace;
  message?: string;
  line?: number;
  progress?: string;
  flying?: HeldTask;
  completed?: number;
  /** The interactive sessions open now, by the session as it was told. */
  sessions?: Map<ReportedSession, HeldSession>;
  /** The sessions left, in order, with what each changed where it was read. */
  left?: { session: ReportedSession; changed?: string[] }[];
}

/** The reports of a window's chains, each chain's requests sent one after another. */
export class RunReports {
  private readonly held = new Map<ReportedRun, Held>();

  constructor(private readonly link: ReportLink) {}

  /** Runs `step` for `run` once every request queued before it for that run is done; resolves once it is. */
  private queue(run: ReportedRun, step: (held: Held) => Promise<void>): Promise<void> {
    let held = this.held.get(run);
    if (held === undefined) {
      held = { queue: Promise.resolve() };
      this.held.set(run, held);
    }
    const kept = held;
    kept.queue = kept.queue.then(() => step(kept)).catch(() => undefined);
    return kept.queue;
  }

  /** Posts the running chain's message where `run` reports, once the mission channels were kept. */
  started(run: ReportedRun): Promise<void> {
    return this.queue(run, async (held) => {
      await this.link.keep().catch(() => undefined);
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      const place = reportPlace(storedBridgeState(connection.workspaceState), run);
      if (place === undefined) {
        return;
      }
      held.place = place;
      if (run.tasks === true) {
        held.progress = await this.progressOf(run);
        held.completed = 0;
      }
      const posted = await this.post(
        connection.rest,
        run,
        held,
        reportBody(withProgress(runningText(run), held.progress), place.reply),
        `post the run ${run.recipe} of the mission ${run.mission}`,
      );
      if (posted.id !== undefined) {
        held.message = posted.id;
      }
    });
  }

  /** Edits the chain's message to the line `progress` names, where it changed since it was drawn. */
  progressed(run: ReportedRun, progress: ChainProgress): Promise<void> {
    return this.queue(run, async (held) => {
      if (held.place === undefined || held.message === undefined || held.line === progress.line) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      const edited = await this.edit(
        connection.rest,
        run,
        held,
        held.message,
        { content: runningText(run, progress), allowed_mentions: { parse: [] } },
        `edit the message of the run ${run.recipe} of the mission ${run.mission}`,
      );
      if (!edited.ok) {
        return;
      }
      held.message = edited.id;
      held.line = progress.line;
    });
  }

  /**
   * Edits the chain's message to its end, then posts what its end says and, where it left
   * interactive sessions, that each was left and what it changed, and forgets the run.
   */
  ended(run: ReportedRun, ending: ReportedEnd): Promise<void> {
    return this.queue(run, async (held) => {
      this.held.delete(run);
      if (held.place === undefined) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      const { rest, workspaceState } = connection;
      await this.endRun(rest, run, ending, held);
      if (held.left !== undefined && held.left.length > 0) {
        await this.postParts(rest, run, held, sessionsLeftText(held.left), `post the sessions the run ${run.recipe} of the mission ${run.mission} left`);
      }
      if (ending.waits === true) {
        await this.postStoppedWait(rest, run, held, storedBridgeState(workspaceState).actingUsers);
      }
    });
  }

  /**
   * Posts, where `run` reported, that it stopped and its mission waits on you, every user of `users`
   * mentioned; nothing while the list names no one.
   */
  private async postStoppedWait(rest: DiscordRest, run: ReportedRun, held: Held, users: readonly string[]): Promise<void> {
    if (users.length === 0 || held.place === undefined) {
      return;
    }
    await this.post(
      rest,
      run,
      held,
      { ...reportBody(stoppedWaitText(run, users), held.place.reply), allowed_mentions: { parse: [], users: [...users] } },
      `post that the run ${run.recipe} of the mission ${run.mission} stopped and waits on you`,
    );
  }

  /** Ends `run` as `ending` says, by its kind: a task run, an Auto-assign run, `Derive and complete tasks`, or a chain. */
  private async endRun(rest: DiscordRest, run: ReportedRun, ending: ReportedEnd, held: Held): Promise<void> {
    if (run.tasks === true) {
      await this.endTaskRun(rest, run, ending, held);
      return;
    }
    if (run.assign === true) {
      await this.endAssignRun(rest, run, ending, held);
      return;
    }
    if (run.chained === true) {
      await this.endChainedRun(rest, run, ending, held);
      return;
    }
    await this.editRun(rest, run, held, endedText(run, ending));
    if (!(await this.postParts(rest, run, held, endReportText(ending), `post the end of the run ${run.recipe} of the mission ${run.mission}`))) {
      return;
    }
    if (ending.end.outcome === 'finished' && ending.derived !== undefined) {
      await this.postParts(rest, run, held, derivedText(ending.derived), `post the tasks the run ${run.recipe} of the mission ${run.mission} derived`);
    }
  }

  /**
   * Tells that `run` reached the interactive session `session`: its message is posted where the run
   * reports, a task's as a reply to the task's message, or to the run's where the task holds none,
   * with the session's name and the link to the session list, mentioning every listed user for a
   * chain's closing line.
   */
  sessionOpened(run: ReportedRun, session: ReportedSession): Promise<void> {
    return this.queue(run, async (held) => {
      if (held.place === undefined) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      const users = session.closing ? storedBridgeState(connection.workspaceState).actingUsers : [];
      const open: HeldSession = { users };
      (held.sessions ??= new Map()).set(session, open);
      const taskMessage = session.task !== undefined && held.flying?.title === session.task ? held.flying.message : undefined;
      const replyTo = session.task === undefined ? held.place.reply : (taskMessage ?? held.message);
      const posted = await this.post(
        connection.rest,
        run,
        held,
        {
          content: sessionText(session, users),
          allowed_mentions: { parse: [], users: [...users] },
          ...sessionComponents(run, session),
          ...(replyTo === undefined ? {} : { message_reference: { message_id: replyTo, fail_if_not_exists: false } }),
        },
        `post the session ${session.name} of the mission ${run.mission}`,
      );
      if (posted.id !== undefined) {
        open.message = posted.id;
      }
    });
  }

  /** Tells that the remote id of the open session `session` is `id`: its message is edited to carry the link composed from it beside the name and the list link. */
  sessionLinked(run: ReportedRun, session: ReportedSession, id: string): Promise<void> {
    return this.queue(run, async (held) => {
      const open = held.sessions?.get(session);
      if (held.place === undefined || open === undefined || open.message === undefined || open.id === id) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      const edited = await this.edit(
        connection.rest,
        run,
        held,
        open.message,
        { content: sessionText(session, open.users, id), allowed_mentions: { parse: [], users: [...open.users] }, ...sessionComponents(run, session) },
        `edit the message of the session ${session.name} of the mission ${run.mission}`,
      );
      if (edited.ok) {
        open.message = edited.id;
        open.id = id;
      }
    });
  }

  /**
   * Tells that the session `session` was left: what it changed, once `changed` settles, is held for
   * the run's end, and its message is edited down to its name and that it was left.
   */
  sessionLeft(run: ReportedRun, session: ReportedSession, changed: Promise<string[] | undefined>): Promise<void> {
    return this.queue(run, async (held) => {
      const open = held.sessions?.get(session);
      held.sessions?.delete(session);
      let read: string[] | undefined;
      try {
        read = await changed;
      } catch {
        read = undefined;
      }
      (held.left ??= []).push({ session, ...(read === undefined ? {} : { changed: read }) });
      if (held.place === undefined || open?.message === undefined) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      await this.edit(
        connection.rest,
        run,
        held,
        open.message,
        { content: sessionLeftText(session), allowed_mentions: { parse: [] }, ...sessionComponents(run, session, true) },
        `edit the message of the session ${session.name} of the mission ${run.mission}`,
      );
    });
  }

  /** Posts `text` where `held` reports, continued in further messages where it passes one, telling a refusal; resolves with whether every part landed. */
  private async postParts(rest: DiscordRest, run: ReportedRun, held: Held, text: string, what: string): Promise<boolean> {
    for (const part of messageParts(text)) {
      const posted = await this.post(rest, run, held, reportBody(part, held.place?.reply), what);
      if (!posted.ok) {
        return false;
      }
    }
    return true;
  }

  /**
   * Ends the Auto-assign run `run` as `ending` says: its message edited to its end and what it
   * assigned, or, where it has none, that posted, the rest of a text passing one message posted after it.
   */
  private async endAssignRun(rest: DiscordRest, run: ReportedRun, ending: ReportedEnd, held: Held): Promise<void> {
    const [first, ...more] = messageParts(assignEndedText(run, ending));
    if (held.message !== undefined) {
      await this.editRun(rest, run, held, first);
    } else if (!(await this.postParts(rest, run, held, first, `post the end of the run ${run.recipe} of the mission ${run.mission}`))) {
      return;
    }
    if (more.length > 0) {
      await this.postParts(rest, run, held, more.join('\n'), `post the end of the run ${run.recipe} of the mission ${run.mission}`);
    }
  }

  /**
   * Tells that `Derive and complete tasks`, `run`, started its part `part`: its message is edited to
   * that part, for its task run with the progress line as it stands.
   */
  partStarted(run: ReportedRun, part: Exclude<ChainedPart, 'chain'>): Promise<void> {
    return this.queue(run, async (held) => {
      if (held.place === undefined) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      held.part = part;
      if (part === 'tasks') {
        held.completed = 0;
        held.progress = await this.progressOf(run);
      }
      await this.editRun(connection.rest, run, held, chainedRunningText(run, part, undefined, held.progress));
    });
  }

  /**
   * Ends `Derive and complete tasks`, `run`, as `ending` says: ended in its task run, its task in
   * flight counted where it completed; its message edited to its end; and its one report posted.
   */
  private async endChainedRun(rest: DiscordRest, run: ReportedRun, ending: ReportedEnd, held: Held): Promise<void> {
    const flying = held.flying;
    let flyingCompleted = false;
    let progress: string | undefined;
    if (ending.part === 'tasks') {
      if (flying !== undefined) {
        const remaining = ending.taskRun?.remaining;
        flyingCompleted = ending.end.outcome === 'finished' || (remaining !== undefined ? !remaining.includes(flying.title) : ending.endedOn === undefined);
        await this.endTask(rest, run, held, flying, ending.ended, flyingCompleted);
      }
      progress = await this.progressOf(run);
    }
    await this.editRun(rest, run, held, chainedEndedText(run, ending, progress));
    const where = ending.part === 'tasks' ? stoppedWhere(ending, flying?.title, flyingCompleted) : undefined;
    await this.postParts(rest, run, held, chainedEndText(run, ending, held.completed ?? 0, where), `post the end of the run ${run.recipe} of the mission ${run.mission}`);
  }

  /** The progress line of `run`'s mission as the link reads it now, undefined where it reads none. */
  private async progressOf(run: ReportedRun): Promise<string | undefined> {
    try {
      return await this.link.progress?.(run.mission);
    } catch {
      return undefined;
    }
  }

  /**
   * Posts `body` where `held` reports, telling a refusal; resolves with whether it landed and the
   * message's id Discord gave. A post Discord answers 404 shows the place gone: it is repaired once
   * (`repairPlace`) and `body` posted where the run reports then, through the repair view.
   */
  private async post(rest: DiscordRest, run: ReportedRun, held: Held, body: Record<string, unknown>, what: string, again = false): Promise<{ ok: boolean; id?: string }> {
    if (held.place === undefined) {
      return { ok: false };
    }
    const posted = await rest.post(`/channels/${held.place.channel}/messages`, body, what);
    if (posted.ok) {
      return isRecord(posted.data) && typeof posted.data.id === 'string' ? { ok: true, id: posted.data.id } : { ok: true };
    }
    if (!again && posted.refusal.missing && (await this.repairPlace(run, held))) {
      return this.post(rest.forRepair(), run, held, body, what, true);
    }
    this.link.refused(run.mission, posted.refusal.text, posted.refusal);
    return { ok: false };
  }

  /**
   * Edits the message `message` where `held` reports to `body`, telling a refusal; resolves with
   * whether it landed and the id the message has then. One Discord answers is gone (404) is posted
   * anew where the run reports, through the repair view, and answers with its new id.
   */
  private async edit(rest: DiscordRest, run: ReportedRun, held: Held, message: string, body: Record<string, unknown>, what: string): Promise<{ ok: true; id: string } | { ok: false }> {
    if (held.place === undefined) {
      return { ok: false };
    }
    const edited = await rest.edit(`/channels/${held.place.channel}/messages/${message}`, body, what);
    if (edited.ok) {
      return { ok: true, id: message };
    }
    if (!edited.refusal.missing) {
      this.link.refused(run.mission, edited.refusal.text, edited.refusal);
      return { ok: false };
    }
    const posted = await this.post(rest.forRepair(), run, held, body, what);
    return posted.ok && posted.id !== undefined ? { ok: true, id: posted.id } : { ok: false };
  }

  /**
   * Repairs the place `held` reports in, found gone: a thread forgotten with the cards posted into it,
   * the mission's channel forgotten with every id kept in it, then the mission channels kept, which
   * makes again the channel and the thread of the stage of the run going, and the place read
   * afresh. Resolves whether the run reports somewhere else now.
   */
  private async repairPlace(run: ReportedRun, held: Held): Promise<boolean> {
    const connection = await this.link.connection();
    if (connection === undefined || held.place === undefined) {
      return false;
    }
    const { workspaceState } = connection;
    const gone = held.place.channel;
    const state = storedBridgeState(workspaceState);
    if (Object.prototype.hasOwnProperty.call(state.missionChannels, run.mission) && state.missionChannels[run.mission] === gone) {
      await forgetMissionChannel(workspaceState, run.mission);
    } else {
      await forgetThread(workspaceState, run.mission, gone);
    }
    await this.link.keep().catch(() => undefined);
    const place = reportPlace(storedBridgeState(workspaceState), run);
    if (place === undefined || place.channel === gone) {
      return false;
    }
    held.place = place;
    return true;
  }

  /** Edits the run's message to `content`, where it has one, keeping the id it has then. */
  private async editRun(rest: DiscordRest, run: ReportedRun, held: Held, content: string): Promise<void> {
    if (held.place === undefined || held.message === undefined) {
      return;
    }
    const edited = await this.edit(rest, run, held, held.message, { content, allowed_mentions: { parse: [] } }, `edit the message of the run ${run.recipe} of the mission ${run.mission}`);
    if (edited.ok) {
      held.message = edited.id;
    }
  }

  /** Edits the message of the task `task` to its end at `ended`, completed or not, and counts it when completed. */
  private async endTask(rest: DiscordRest, run: ReportedRun, held: Held, task: HeldTask, ended: number, completed: boolean): Promise<void> {
    if (completed) {
      held.completed = (held.completed ?? 0) + 1;
    }
    if (held.place === undefined || task.message === undefined) {
      return;
    }
    const edited = await this.edit(
      rest,
      run,
      held,
      task.message,
      { content: endedTaskText(task, ended, completed, task.reopened !== undefined), allowed_mentions: { parse: [] } },
      `edit the message of the task ${task.title} of the mission ${run.mission}`,
    );
    if (edited.ok) {
      task.message = edited.id;
    }
  }

  /**
   * Tells that the task run `run` reached the task `task`: the task in flight before it, where it is
   * another, is edited to completed at the moment `task` was reached and the run's message to the
   * progress line where it changed, then `task`'s own message is posted. For `Derive and complete
   * tasks` the task before it is only counted, and the run's message is edited to `task` and the
   * progress line, no message of its own posted.
   */
  taskStarted(run: ReportedRun, task: ReportedTask): Promise<void> {
    return this.queue(run, async (held) => {
      if (held.place === undefined || held.flying?.title === task.title) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      const { rest } = connection;
      const before = held.flying;
      if (run.chained === true) {
        if (before !== undefined) {
          await this.endTask(rest, run, held, before, task.started, true);
        }
        held.flying = { ...task };
        held.progress = await this.progressOf(run);
        await this.editRun(rest, run, held, chainedRunningText(run, 'tasks', task.title, held.progress));
        return;
      }
      if (before !== undefined) {
        await this.endTask(rest, run, held, before, task.started, true);
        const progress = await this.progressOf(run);
        if (progress !== held.progress) {
          held.progress = progress;
          await this.editRun(rest, run, held, withProgress(runningText(run), progress));
        }
      }
      const flying: HeldTask = { ...task };
      held.flying = flying;
      const posted = await this.post(
        rest,
        run,
        held,
        reportBody(flyingTaskText(task)),
        `post the task ${task.title} of the mission ${run.mission}`,
      );
      if (posted.id !== undefined) {
        flying.message = posted.id;
      }
    });
  }

  /**
   * Tells that the task run `run` reopened the session of the task `reopened` for the person: the
   * task's message is edited to say it waits on you, and a reply to it is posted saying so, every
   * listed user mentioned; for `Derive and complete tasks`, whose tasks hold no message, the reply is
   * to the run's message.
   */
  taskReopened(run: ReportedRun, reopened: ReopenedTask): Promise<void> {
    return this.queue(run, async (held) => {
      if (held.place === undefined) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      const { rest, workspaceState } = connection;
      const task = held.flying?.title === reopened.title ? held.flying : undefined;
      if (task !== undefined) {
        task.reopened = reopened.harness;
        if (task.message !== undefined) {
          const edited = await this.edit(
            rest,
            run,
            held,
            task.message,
            { content: waitingTaskText(task), allowed_mentions: { parse: [] } },
            `edit the message of the task ${task.title} of the mission ${run.mission}`,
          );
          if (edited.ok) {
            task.message = edited.id;
          }
        }
      }
      const users = storedBridgeState(workspaceState).actingUsers;
      const replyTo = task?.message ?? (run.chained === true ? held.message : undefined);
      for (const part of messageParts(handedTaskText(reopened, users))) {
        const body: Record<string, unknown> = {
          content: part,
          allowed_mentions: { parse: [], users: [...users] },
          ...(replyTo === undefined ? {} : { message_reference: { message_id: replyTo, fail_if_not_exists: false } }),
        };
        const posted = await this.post(rest, run, held, body, `post that the task ${reopened.title} of the mission ${run.mission} waits on you`);
        if (!posted.ok) {
          return;
        }
      }
    });
  }

  /** Tells that a pause of the task run `run` was requested, `requested` true, or withdrawn: one line posted where it reports, but for `Derive and complete tasks`, which posts none. */
  pauseChanged(run: ReportedRun, requested: boolean): Promise<void> {
    return this.queue(run, async (held) => {
      if (held.place === undefined || run.chained === true) {
        return;
      }
      const connection = await this.link.connection();
      if (connection === undefined) {
        return;
      }
      await this.post(
        connection.rest,
        run,
        held,
        reportBody(requested ? PAUSE_LINES.requested : PAUSE_LINES.withdrawn),
        `post the pause of the run ${run.recipe} of the mission ${run.mission}`,
      );
    });
  }

  /**
   * Ends the task run `run` as `ending` says: its task in flight edited to completed or stopped, its
   * message edited to its end with the progress line as it then stands, and its end report posted.
   */
  private async endTaskRun(rest: DiscordRest, run: ReportedRun, ending: ReportedEnd, held: Held): Promise<void> {
    const flying = held.flying;
    let flyingCompleted = false;
    if (flying !== undefined) {
      const remaining = ending.taskRun?.remaining;
      flyingCompleted = ending.end.outcome === 'finished' || (remaining !== undefined ? !remaining.includes(flying.title) : ending.endedOn === undefined);
      await this.endTask(rest, run, held, flying, ending.ended, flyingCompleted);
    }
    const progress = await this.progressOf(run);
    await this.editRun(rest, run, held, withProgress(endedText(run, ending), progress));
    const text = taskRunEndText(run, ending, held.completed ?? 0, stoppedWhere(ending, flying?.title, flyingCompleted));
    for (const part of messageParts(text)) {
      const posted = await this.post(rest, run, held, reportBody(part), `post the end of the run ${run.recipe} of the mission ${run.mission}`);
      if (!posted.ok) {
        return;
      }
    }
  }
}
