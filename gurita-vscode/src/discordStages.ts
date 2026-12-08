// The threads of a mission's channel in a connected project's Discord category, one per stage the
// mission has reached, importing nothing from `vscode`. A mission's stage is the step its workflow
// diagram fills as the session's live read draws it (`sessionRead` in `pane.ts`), so while a run goes
// it is the step the running recipe's `Stage:` line declares, as the page and the side-bar row show
// it. Five steps are stages with a thread: First review round, Additional review round, Derive tasks,
// Execute tasks, and Finish, each thread named by the step's full name (`STEP_FULL_NAMES` in
// `missionRows.ts`); a step left unchosen, or one of the two the diagram never fills, moves nothing.
//
// - A thread is made when the mission first reaches its stage, never ahead of it, so a channel holds
//   as many threads as its mission has seen stages, and **Set up Discord** makes for a mission only
//   the thread of the stage it stands at.
// - Each time the mission moves to another stage, one line is posted into the channel's timeline:
//   the first naming the stage the mission stands at when its channel is first kept, each later one
//   the stage it moved to. A stage reached for the first time has its thread started from that line,
//   so the thread hangs beneath the line that opened it and Discord posts no line of its own for it;
//   a stage the mission steps back into, such as from execution back into a review round, has its
//   line link the thread it already has, and nothing is made.
// - Every further review round shares the Additional review round's thread, and each entry into that
//   stage opens a round there with a line of its own, numbered in the order the thread saw them.
// - The bridge never closes, archives, or reopens a thread: Discord archives one nobody writes in,
//   and a message sent into it opens it again by itself.
//
// The stage the timeline last announced, the thread of each stage, a stage line still awaiting its
// thread, and a round still to be opened are kept in the bridge's store (`MissionStages` in
// `discordStore.ts`) the moment each request lands, so a refused request is tried again at the next
// keeping without posting twice what already stands: a refused stage line leaves the stage
// unannounced, a refused thread leaves its line awaiting it, and a refused round line leaves the
// round due. Every line allows no mention. The keeping answers with the thread of the stage the
// mission stands at, which the status message links (`discordMessages.ts`).
//
// What a refusal shows gone is made again by itself (`GoneMarks`): a line answered 404 as its
// channel's post marks the channel gone, which the message keeping makes again, a round line
// answered so marks its thread gone, which the message keeping forgets and makes again at once, and
// a thread whose opening line Discord answers is gone is started from a line posted anew in the same
// keeping. A thread found gone is forgotten from its stage, and where it was the thread of the stage
// the timeline last announced, that announcement with it (`forgetThread` in `discordStore.ts`), so
// the thread made again hangs beneath a line naming the stage the mission stands at
// (`standingLine`), and no round is opened for it but one still due, posted there.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordRest } from './discordRest';
import { MissionStages, missionStages, rememberMissionStages, storedBridgeState } from './discordStore';
import { STEP_FULL_NAMES } from './missionRows';
import type { WorkflowStep } from './workflow';

/** The steps a thread is kept for, in the order the flow runs through them. */
export const STAGE_STEPS: readonly WorkflowStep[] = ['first-review', 'additional-review', 'derive', 'execute', 'finish'];

/** The stage whose thread every further review round shares. */
export const ROUNDS_STAGE: WorkflowStep = 'additional-review';

/** The minutes of quiet after which Discord archives a stage's thread by itself: a week. */
export const THREAD_ARCHIVE_MINUTES = 10080;

/** Discord's type of a public thread. */
export const PUBLIC_THREAD = 11;

/** Whether `step` is a stage a thread is kept for. */
export function isStage(step: WorkflowStep | undefined): step is WorkflowStep {
  return step !== undefined && STAGE_STEPS.includes(step);
}

/** The name of the thread of the stage `step`: the step's full name. */
export function stageThreadName(step: WorkflowStep): string {
  return STEP_FULL_NAMES[step];
}

/** The timeline's first line, naming the stage `step` the mission stands at when its channel is first kept. */
export function standingLine(step: WorkflowStep): string {
  return `The mission stands at **${stageThreadName(step)}**.`;
}

/** The timeline's line for a move to the stage `step`, reached for the first time. */
export function movedLine(step: WorkflowStep): string {
  return `Moved to **${stageThreadName(step)}**.`;
}

/** The timeline's line for a move back into the stage `step`, whose thread `threadId` already stands. */
export function movedBackLine(step: WorkflowStep, threadId: string): string {
  return `Moved back to **${stageThreadName(step)}**: <#${threadId}>`;
}

/** The line opening the round `round`, counted from 1, in the Additional review round's thread. */
export function roundLine(round: number): string {
  return `**Round ${round}** of the additional review opens here.`;
}

/** The status message's line linking the thread `threadId` of the stage the mission stands at. */
export function stageLinkLine(threadId: string): string {
  return `Current stage: <#${threadId}>`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A line's body: its content, and no mention allowed. */
function lineBody(content: string): Record<string, unknown> {
  return { content, allowed_mentions: { parse: [] } };
}

/**
 * What one mission's keeping found gone in Discord, each found by a request answered 404: its
 * channel, a post into it refused so, or threads of it, by id, a post into one refused so. The
 * keeping that holds it repairs each (`keepMissionMessages` in `discordMessages.ts`).
 */
export interface GoneMarks {
  channel?: boolean;
  threads: Set<string>;
}

/** What one mission's stage keeping is handed. */
export interface StageInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** The mission's path. */
  path: string;
  /** The id of the mission's channel. */
  channelId: string;
  /** The step the mission stands at as the live read draws it, undefined while none is chosen. */
  step: WorkflowStep | undefined;
  /** Where what the keeping finds gone is marked; while not given, a 404 is told as any refusal is. */
  gone?: GoneMarks;
}

/** The thread linked as the current stage's out of `kept`: the thread of the stage last announced. */
function currentThread(kept: MissionStages): string | undefined {
  return kept.stage === undefined ? undefined : kept.threads[kept.stage];
}

/**
 * Keeps the threads and timeline lines of one mission for the step it stands at, pushing each
 * refusal's line onto `refused`, and answers with the thread of the stage it stands at, undefined
 * while that stage has none.
 */
export async function keepMissionStage(input: StageInput, refused: string[], again = false): Promise<string | undefined> {
  const { rest, workspaceState, path, channelId, step, gone } = input;
  let kept = missionStages(storedBridgeState(workspaceState), path);
  if (!isStage(step)) {
    return currentThread(kept);
  }
  const remember = async (next: MissionStages): Promise<void> => {
    kept = next;
    await rememberMissionStages(workspaceState, path, next);
  };
  const name = stageThreadName(step);

  if (kept.stage !== step || (kept.threads[step] === undefined && kept.opening === undefined)) {
    const standing = kept.threads[step];
    const content = standing !== undefined ? movedBackLine(step, standing) : kept.stage === undefined ? standingLine(step) : movedLine(step);
    const remade = kept.stage === undefined && Object.keys(kept.threads).length > 0;
    const posted = await rest.post(`/channels/${channelId}/messages`, lineBody(content), `post the line of the stage ${name} of the mission ${path}`);
    if (!posted.ok) {
      if (gone !== undefined && posted.refusal.missing) {
        gone.channel = true;
      } else {
        refused.push(posted.refusal.text);
      }
      return standing;
    }
    const lineId = isRecord(posted.data) && typeof posted.data.id === 'string' ? posted.data.id : undefined;
    const next: MissionStages = { threads: { ...kept.threads }, stage: step, ...(kept.rounds === undefined ? {} : { rounds: kept.rounds }) };
    if (standing === undefined) {
      if (lineId === undefined) {
        refused.push(`Discord gave no message for the line of the stage ${name} of the mission ${path}.`);
        return undefined;
      }
      next.opening = lineId;
    }
    if (step === ROUNDS_STAGE && (!remade || kept.roundDue === true)) {
      next.roundDue = true;
    }
    await remember(next);
  }

  if (kept.threads[step] === undefined && kept.opening !== undefined) {
    const started = await rest.post(
      `/channels/${channelId}/messages/${kept.opening}/threads`,
      { name, auto_archive_duration: THREAD_ARCHIVE_MINUTES },
      `start the thread of the stage ${name} of the mission ${path}`,
    );
    if (!started.ok) {
      if (started.refusal.missing) {
        const next = { ...kept, threads: { ...kept.threads } };
        delete next.opening;
        await remember(next);
        if (gone !== undefined && !again) {
          return keepMissionStage({ ...input, rest: rest.forRepair() }, refused, true);
        }
      }
      refused.push(started.refusal.text);
      return undefined;
    }
    const threadId = isRecord(started.data) && typeof started.data.id === 'string' ? started.data.id : undefined;
    if (threadId === undefined) {
      refused.push(`Discord gave no thread for the stage ${name} of the mission ${path}.`);
      return undefined;
    }
    const next = { ...kept, threads: { ...kept.threads, [step]: threadId } };
    delete next.opening;
    await remember(next);
  }

  const threadId = kept.threads[step];
  if (threadId !== undefined && step === ROUNDS_STAGE && kept.roundDue === true) {
    const round = (kept.rounds ?? 0) + 1;
    const opened = await rest.post(`/channels/${threadId}/messages`, lineBody(roundLine(round)), `open round ${round} in the thread of the stage ${name} of the mission ${path}`);
    if (!opened.ok) {
      if (gone !== undefined && opened.refusal.missing) {
        gone.threads.add(threadId);
      } else {
        refused.push(opened.refusal.text);
      }
    } else {
      const next = { ...kept, threads: { ...kept.threads }, rounds: round };
      delete next.roundDue;
      await remember(next);
    }
  }
  return threadId;
}
