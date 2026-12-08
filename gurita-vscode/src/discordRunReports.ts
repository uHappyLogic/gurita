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
//   (`discordStages.ts`); a mission-wide action, declaring none, reports in the thread of the stage
//   the mission's timeline last announced. Where no such thread stands, it reports in the mission's
//   channel itself, and where no channel is kept, it posts nothing.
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
// Every post and edit allows no mention. A run's requests are sent one after another in the order
// its reports came, so an edit never overtakes the post it edits; a refused post leaves the run with
// no message to edit, its end still posted, and every refusal is handed to the link's `refused`.

import type { WorkspaceStorage } from './assignmentStores';
import { escapeMarkdown, messageParts } from './discordMessages';
import type { DiscordRest } from './discordRest';
import { isStage } from './discordStages';
import { type BridgeState, missionCards, missionStages, storedBridgeState } from './discordStore';
import type { ChainProgress } from './lastRun';
import type { ReportedEnd, ReportedRun } from './runs';

/** The word a running chain's message opens with, as the status area's headline says it. */
export const RUNNING_WORD = 'Running';

/** The words an ended chain's message opens with, by how it ended. */
export const ENDED_WORDS = { finished: 'Finished', stopped: 'Stopped' } as const;

/** The word opening each line of the list of what a run answered, as the page's list has it. */
export const ANSWERED_WORD = 'Answered:';

/** The words opening the line a stopped run ended on, as the runner's report prints it. */
export const ENDED_ON_WORDS = 'Run ended on:';

/** Where a chain reports: the channel or thread its messages are posted into, and the card each replies to, where it was fired from one. */
export interface ReportPlace {
  channel: string;
  reply?: string;
}

/**
 * Where the chain `run` reports, as the bridge's store `state` stands: beneath its question's card
 * while that card is kept open, else in the thread of the step its recipe declares, else, for a run
 * declaring none, in the thread of the stage the mission's timeline last announced, else in the
 * mission's channel; undefined while no channel is kept for the mission.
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
  const step = isStage(run.stage) ? run.stage : run.stage === undefined ? stages.stage : undefined;
  const thread = step === undefined ? undefined : stages.threads[step];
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
function lineText(at: { line: number; total: number; skill?: string }): string {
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

/** What the reports reach Discord through. */
export interface ReportLink {
  /** The request layer under the bot's token and the store, read afresh, or undefined while the project is not connected. */
  connection(): Promise<{ rest: DiscordRest; workspaceState: WorkspaceStorage } | undefined>;
  /** Keeps the mission channels, so the thread of the stage a run's start reaches stands before its message is posted. */
  keep(): Promise<void>;
  /** Tells that a request for the mission at `mission` was refused, with the refusal's line. */
  refused(mission: string, text: string): void;
}

/** A message's body: its content, no mention allowed, and the reply to `reply` where given. */
function reportBody(content: string, reply?: string): Record<string, unknown> {
  return {
    content,
    allowed_mentions: { parse: [] },
    ...(reply === undefined ? {} : { message_reference: { message_id: reply, fail_if_not_exists: false } }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What the reports hold of one chain while it goes: the end of its queue of requests, where it reports, its message, and the line it was last drawn on. */
interface Held {
  queue: Promise<void>;
  place?: ReportPlace;
  message?: string;
  line?: number;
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
      const posted = await connection.rest.post(
        `/channels/${place.channel}/messages`,
        reportBody(runningText(run), place.reply),
        `post the run ${run.recipe} of the mission ${run.mission}`,
      );
      if (!posted.ok) {
        this.link.refused(run.mission, posted.refusal.text);
        return;
      }
      if (isRecord(posted.data) && typeof posted.data.id === 'string') {
        held.message = posted.data.id;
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
      const edited = await connection.rest.edit(
        `/channels/${held.place.channel}/messages/${held.message}`,
        { content: runningText(run, progress), allowed_mentions: { parse: [] } },
        `edit the message of the run ${run.recipe} of the mission ${run.mission}`,
      );
      if (!edited.ok) {
        this.link.refused(run.mission, edited.refusal.text);
        return;
      }
      held.line = progress.line;
    });
  }

  /** Edits the chain's message to its end, then posts what its end says, and forgets the run. */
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
      const { rest } = connection;
      if (held.message !== undefined) {
        const edited = await rest.edit(
          `/channels/${held.place.channel}/messages/${held.message}`,
          { content: endedText(run, ending), allowed_mentions: { parse: [] } },
          `edit the message of the run ${run.recipe} of the mission ${run.mission}`,
        );
        if (!edited.ok) {
          this.link.refused(run.mission, edited.refusal.text);
        }
      }
      for (const part of messageParts(endReportText(ending))) {
        const posted = await rest.post(
          `/channels/${held.place.channel}/messages`,
          reportBody(part, held.place.reply),
          `post the end of the run ${run.recipe} of the mission ${run.mission}`,
        );
        if (!posted.ok) {
          this.link.refused(run.mission, posted.refusal.text);
          return;
        }
      }
    });
  }
}
