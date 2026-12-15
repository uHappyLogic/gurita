// What the bridge holds of each mission's run for the mission's status message, importing nothing
// from `vscode`: told through the callbacks of `RunReporting` in `runs.ts`, which `MissionRuns`
// answers, it sends nothing to Discord itself. Everything here is held in memory, by the mission's
// path, for the extension's session. The runs started on ideas are held the same way, by the idea's
// path, in a `MissionRuns` of their own (`discordMissions.ts`), so an idea and a mission never share
// what is held; of theirs the open sessions and what stopped alone are drawn.
//
// - **The run line,** while a run goes: the action it was started as, then where it is, joined by
//   ` · `. A chain names the line its progress file names, with that line's skill, `Derive tasks ·
//   line 2 of 3 (derive-tasks)`. A task run names how many of the mission's tasks are done and the
//   task in flight, `Complete tasks · 3 of 11 done · on Write the parser`. `Derive and complete tasks`
//   names its chain's line as a chain does, then its Auto-assign step, then its task run as a task
//   run does, `Derive and complete tasks · task run · 3 of 11 done · on Write the parser`. What is not
//   known yet, or could not be read, is left out.
// - **The last-run line,** once the run ended and until the mission's next one starts: the action,
//   and whether it finished or where it stopped, the line a chain stopped on, the task a task run
//   stopped at, before which a pause stopped it, or ahead of which it stopped, and the part `Derive
//   and complete tasks` ended in where it never reached its task run.
// - **What stopped,** beside that line and for as long, where the run did not finish: the same words
//   without the opening, the moment the run started, and the line the runner reports it ended on,
//   which the mission's message in `needs-you` says (`discordInbox.ts`).
// - **The task handed to a person,** from the moment its session is reopened until that session is
//   left, another task is reached, or the run ends. One reopened on Claude Code awaits its remote
//   session's id at first (`HandedTask.awaitsId`), until the id is told or `SESSION_ID_WAIT_MS` have
//   passed since the reopening, whichever comes first, and the end of that wait is told as a change:
//   its message in `needs-you` is held back so long, so that the notification carries the link. One
//   reopened on another harness awaits nothing.
// - **Each open session,** from its opening until it is left, with the text of its way in: its name
//   and the session list's link, and, once the remote session's id is known, the direct link too
//   (`sessionText`).
//
// The runner writes nothing for any of it beyond its reports: the counts come from neither of its
// files but from the mission's `Task-completion:` commits against the tasks its `TASKS_TODO.md`
// holds (`readDoneText`), read as a task run starts and again at each task it reaches, the moment the
// one before it completed. Counts still being read are drawn as last read, and the holder tells the
// change once they are, so a task reached is one change and not two.
//
// A run's end is told only after git was read for it, so it can come once the mission's next run
// started: whatever is told of a run other than the one the mission holds changes nothing.

import * as path from 'node:path';
import { readCompletedTasks } from './completedTasks';
import { escapeMarkdown } from './discordMarkdown';
import type { ChainProgress, ReopenedTask } from './lastRun';
import type { ChainedPart, ReportedEnd, ReportedRun, ReportedSession, ReportedTask, RunReporting } from './runs';
import { TASK_LIST_NAME, readTaskList } from './tasks';

/** The words opening the line saying how a mission's last run ended. */
export const LAST_RUN_WORDS = 'Last run:';

/** What the run line and the last-run line call the two parts of `Derive and complete tasks` that follow its chain. */
export const CHAINED_PART_WORDS = { assignStep: 'Auto-assign step', taskRun: 'task run' } as const;

/** The session list of Claude Code's Remote Control, where a session is found under its name. */
export const SESSION_LIST_URL = 'https://claude.ai/code';

/** The link to the remote session whose id is `id`, composed as Remote Control's URL holds it, the id after `/code/`. */
export function sessionLink(id: string): string {
  return `${SESSION_LIST_URL}/${encodeURIComponent(id)}`;
}

/**
 * The way into the interactive session `session` while it lasts: its name in bold and, for a task's
 * session, the task, the link composed from its remote id `id` once that is known, and the link to
 * the session list, where it is found under that name.
 */
export function sessionText(session: ReportedSession, id?: string): string {
  const named = `**${escapeMarkdown(session.name)}**${session.task === undefined ? '' : ` of the task **${escapeMarkdown(session.task)}**`}`;
  const list = `find it under its name in the session list, <${SESSION_LIST_URL}>`;
  const ways = id === undefined ? `${list}.` : `open it at <${sessionLink(id)}>, or ${list}.`;
  return `The session ${named} is open for Remote Control: ${ways}`;
}

/** A line of all a chain's lines, with the skill it invokes where it invokes one: `line 2 of 3 (derive-tasks)`. */
export function lineText(at: { line: number; total: number; skill?: string }): string {
  return `line ${at.line} of ${at.total}${at.skill === undefined ? '' : ` (${escapeMarkdown(at.skill)})`}`;
}

/** One interactive session of a mission's run open now: the session as it was told, the remote id once known, and the text of its way in. */
export interface OpenSession {
  session: ReportedSession;
  id?: string;
  text: string;
}

/** A run that stopped: the moment it started, in whole seconds since the Unix epoch, its action and where it stopped, and the line it ended on where the runner reports one. */
export interface StoppedRun {
  started: number;
  what: string;
  endedOn?: string;
}

/** How long the id of the remote session of a task reopened on Claude Code is awaited, from its reopening. */
export const SESSION_ID_WAIT_MS = 15_000;

/** The harness whose reopened session has a remote id, as a task run's progress file names it. */
const REMOTE_HARNESS = 'claude';

/** A task a run handed to a person, with the moment that run started, in whole seconds since the Unix epoch. */
export interface HandedTask extends ReopenedTask {
  started: number;
  /** Set while the id of its remote session is still awaited. */
  awaitsId?: true;
}

/** What a mission's status message, and its message in `needs-you`, say of its run. */
export interface RunFacts {
  /** The line of the run going now, left out while none is. */
  running?: string;
  /** The line saying how the last run ended, left out while one goes and until one ended. */
  last?: string;
  /** What the last run stopped at, beside `last`, left out where it finished. */
  stopped?: StoppedRun;
  /** The task the run handed to a person, left out while it waits on none. */
  handed?: HandedTask;
  /** The sessions open now, in the order they were opened. */
  sessions: OpenSession[];
}

/** Where a going run stands, as its reports told it: what `runLine` draws. */
export interface RunPlace {
  progress?: ChainProgress;
  part?: Exclude<ChainedPart, 'chain'>;
  /** How many of the mission's tasks are done, as `doneText` says it. */
  done?: string;
  /** The title of the task in flight. */
  flying?: string;
}

/** The line of the going run `run`, standing at `place`: its action, then each part of where it is that is known. */
export function runLine(run: Pick<ReportedRun, 'recipe'>, place: RunPlace): string {
  const parts = [escapeMarkdown(run.recipe)];
  if (place.part === 'assign') {
    parts.push(CHAINED_PART_WORDS.assignStep);
  } else if (place.part === 'tasks') {
    parts.push(CHAINED_PART_WORDS.taskRun);
  } else if (place.progress !== undefined) {
    parts.push(lineText(place.progress));
  }
  if (place.done !== undefined) {
    parts.push(place.done);
  }
  if (place.flying !== undefined) {
    parts.push(`on ${escapeMarkdown(place.flying)}`);
  }
  return parts.join(' · ');
}

/** The line saying how `run` ended as `ending` says, the task in flight then titled `flying`, where one was. */
export function lastRunLine(run: Pick<ReportedRun, 'recipe' | 'tasks'>, ending: ReportedEnd, flying?: string): string {
  return `${LAST_RUN_WORDS} ${endingText(run, ending, flying)}`;
}

/** The action of `run`, then whether it finished or where it stopped. */
function endingText(run: Pick<ReportedRun, 'recipe' | 'tasks'>, ending: ReportedEnd, flying: string | undefined): string {
  return `${escapeMarkdown(run.recipe)} ${endedWords(run, ending, flying)}`;
}

/** Whether the run finished or where it stopped, in the words ending its last-run line. */
function endedWords(run: Pick<ReportedRun, 'tasks'>, ending: ReportedEnd, flying: string | undefined): string {
  const { end } = ending;
  if (ending.part === 'assign') {
    return `${end.outcome} at its ${CHAINED_PART_WORDS.assignStep}`;
  }
  if (end.outcome === 'finished') {
    return ending.part === 'chain' ? 'finished after its chain' : 'finished';
  }
  if (run.tasks !== true && ending.part !== 'tasks') {
    return end.line !== undefined && end.total !== undefined ? `stopped at ${lineText({ line: end.line, total: end.total, skill: end.skill })}` : 'stopped';
  }
  // The run takes the list's first task each time, so the first one left is where it stopped; with
  // the list unread, a line it ended on says the task in flight is.
  const remaining = ending.taskRun?.remaining;
  const at = remaining === undefined ? (ending.endedOn === undefined ? undefined : flying) : remaining[0];
  if (at === undefined) {
    return 'stopped';
  }
  if (ending.endedOn !== undefined) {
    return `stopped at ${escapeMarkdown(at)}`;
  }
  return `${ending.taskRun?.paused === true ? 'paused on request' : 'stopped'} before ${escapeMarkdown(at)}`;
}

/**
 * How many tasks of the mission at `mission` in the project at `root` are done of all, `3 of 11 done`,
 * as the Tasks pane counts them: its completed tasks, as the bundled missions tool at `missionsTool`
 * prints them (`readCompletedTasks`), against them and the tasks its `TASKS_TODO.md` holds together;
 * undefined where either cannot be read.
 */
export async function readDoneText(root: string, missionsTool: string, mission: string): Promise<string | undefined> {
  const list = readTaskList(path.join(root, mission, TASK_LIST_NAME));
  if (list.state === 'unreadable') {
    return undefined;
  }
  const completed = await readCompletedTasks(root, missionsTool, mission);
  if (completed.state !== 'read') {
    return undefined;
  }
  const done = completed.tasks.length;
  return `${done} of ${done + (list.state === 'read' ? list.tasks.length : 0)} done`;
}

/** What the holder reads and whom it tells. */
export interface RunFactsLink {
  /** How many of the tasks of the mission at `mission` are done as it stands now (`readDoneText`), undefined where it cannot be read. */
  done(mission: string): Promise<string | undefined>;
  /** Called each time what is held of the mission at `mission` changed. */
  changed(mission: string): void;
}

/** What is held of one mission's run, the last one told to have started. */
interface HeldRun {
  run: ReportedRun;
  place: RunPlace;
  handed?: HandedTask;
  /** Ends the wait for the remote session's id of the task handed over, set only while it is awaited. */
  awaiting?: ReturnType<typeof setTimeout>;
  sessions: Map<ReportedSession, string | undefined>;
  /** How many reads of the counts were begun, so only the newest one's answer is taken. */
  reads: number;
  /** The last-run line, once the run ended, and what stopped, where it stopped. */
  last?: string;
  stopped?: StoppedRun;
}

/** Ends the wait for the id of the remote session of the task `held` handed over, where one is awaited. */
function awaitNoMore(held: HeldRun): void {
  clearTimeout(held.awaiting);
  held.awaiting = undefined;
}

/** Lets the task `held` handed over go, with the wait for its session's id. */
function takeBack(held: HeldRun): void {
  awaitNoMore(held);
  held.handed = undefined;
}

/** What the bridge holds of each mission's run, told through the callbacks of `RunReporting`. */
export class MissionRuns implements Omit<RunReporting, 'connected'> {
  private readonly held = new Map<string, HeldRun>();

  constructor(private readonly link: RunFactsLink) {}

  /** What the status message of the mission at `mission` says of its run now. */
  facts(mission: string): RunFacts {
    const held = this.held.get(mission);
    if (held === undefined) {
      return { sessions: [] };
    }
    if (held.last !== undefined) {
      return { last: held.last, ...(held.stopped === undefined ? {} : { stopped: held.stopped }), sessions: [] };
    }
    return {
      running: runLine(held.run, held.place),
      ...(held.handed === undefined ? {} : { handed: { ...held.handed, ...(held.awaiting === undefined ? {} : { awaitsId: true as const }) } }),
      sessions: [...held.sessions].map(([session, id]) => ({ session, ...(id === undefined ? {} : { id }), text: sessionText(session, id) })),
    };
  }

  /** Holds `run` as its mission's going run, in place of whatever was held of the one before it. */
  async started(run: ReportedRun): Promise<void> {
    const before = this.held.get(run.mission);
    if (before !== undefined) {
      takeBack(before);
    }
    const held: HeldRun = { run, place: {}, sessions: new Map(), reads: 0 };
    this.held.set(run.mission, held);
    if (run.tasks === true) {
      await this.count(held);
    }
    this.tell(held);
  }

  progressed(run: ReportedRun, progress: ChainProgress): void {
    this.change(run, (held) => {
      held.place.progress = progress;
    });
  }

  async partStarted(run: ReportedRun, part: Exclude<ChainedPart, 'chain'>): Promise<void> {
    const held = this.going(run);
    if (held === undefined) {
      return;
    }
    held.place = { part };
    if (part === 'tasks') {
      await this.count(held);
    }
    this.tell(held);
  }

  async taskStarted(run: ReportedRun, task: ReportedTask): Promise<void> {
    const held = this.going(run);
    if (held === undefined) {
      return;
    }
    held.place.flying = task.title;
    if (held.handed?.title !== task.title) {
      takeBack(held);
    }
    await this.count(held);
    this.tell(held);
  }

  taskReopened(run: ReportedRun, reopened: ReopenedTask): void {
    this.change(run, (held) => {
      takeBack(held);
      held.handed = { ...reopened, started: run.started };
      if (reopened.harness === REMOTE_HARNESS) {
        held.awaiting = setTimeout(() => {
          awaitNoMore(held);
          this.link.changed(run.mission);
        }, SESSION_ID_WAIT_MS);
        held.awaiting.unref?.();
      }
    });
  }

  sessionOpened(run: ReportedRun, session: ReportedSession): void {
    this.change(run, (held) => {
      held.sessions.set(session, undefined);
    });
  }

  sessionLinked(run: ReportedRun, session: ReportedSession, id: string): void {
    this.change(run, (held) => {
      if (held.sessions.has(session)) {
        held.sessions.set(session, id);
        if (session.task !== undefined && held.handed?.title === session.task) {
          awaitNoMore(held);
        }
      }
    });
  }

  sessionLeft(run: ReportedRun, session: ReportedSession): void {
    this.change(run, (held) => {
      held.sessions.delete(session);
      if (session.task !== undefined && held.handed?.title === session.task) {
        takeBack(held);
      }
    });
  }

  ended(run: ReportedRun, ending: ReportedEnd): void {
    this.change(run, (held) => {
      takeBack(held);
      held.last = lastRunLine(run, ending, held.place.flying);
      if (ending.end.outcome === 'stopped') {
        held.stopped = { started: run.started, what: endingText(run, ending, held.place.flying), ...(ending.endedOn === undefined ? {} : { endedOn: ending.endedOn }) };
      }
    });
  }

  /** What is held of `run` while it is its mission's going run, undefined once it ended or another started. */
  private going(run: ReportedRun): HeldRun | undefined {
    const held = this.held.get(run.mission);
    return held?.run === run && held.last === undefined ? held : undefined;
  }

  /** Changes what is held of `run` by `change` and tells it, while `run` is its mission's going run. */
  private change(run: ReportedRun, change: (held: HeldRun) => void): void {
    const held = this.going(run);
    if (held !== undefined) {
      change(held);
      this.link.changed(run.mission);
    }
  }

  /** Reads the counts of the mission of `held` afresh, taking the answer unless a newer read was begun meanwhile. */
  private async count(held: HeldRun): Promise<void> {
    held.reads += 1;
    const read = held.reads;
    let done: string | undefined;
    try {
      done = await this.link.done(held.run.mission);
    } catch {
      done = undefined;
    }
    if (held.reads === read) {
      held.place.done = done;
    }
  }

  /** Tells that what `held` holds changed, unless its run ended, which told it, or another started while the counts were read. */
  private tell(held: HeldRun): void {
    if (this.going(held.run) === held) {
      this.link.changed(held.run.mission);
    }
  }
}
