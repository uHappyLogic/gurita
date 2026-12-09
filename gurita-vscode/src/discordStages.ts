// The threads of a mission's channel in a connected project's Discord category, one per stage the
// mission has reached, importing nothing from `vscode`. A mission's stage is the step its workflow
// diagram fills as the session's live read draws it (`sessionRead` in `pane.ts`), so while a run goes
// it is the step the running recipe's `Stage:` line declares, as the page and the side-bar row show
// it. Five steps are stages with a thread: First review round, Additional review round, Derive tasks,
// Execute tasks, and Finish; a step left unchosen, or one of the two the diagram never fills, moves
// nothing.
//
// - Each thread is named by its number and the step's full name (`STEP_FULL_NAMES` in
//   `missionRows.ts`), such as `1. First review round` and `2. Derive tasks`, the number counted from
//   1 in the order the mission's threads were made, so that Discord, which lists threads by name,
//   lists them in that order. A thread made again after it was found gone keeps its stage's number,
//   so it sorts where the thread it replaces stood.
// - A thread standing with no number kept for it, made before threads were numbered, is given one at
//   the next keeping, those standing numbered in the order they were made, which their ids tell, and
//   is renamed to its number there; each standing thread's name last given is kept, so a thread is
//   renamed only while its kept name is not the one it is to carry. A rename sends the name alone;
//   where Discord answers the thread is archived, it is renamed with `archived` false and archived
//   again at once, so it stands archived as it was. A refused rename is told and tried again at the
//   next keeping, and one answered 404 marks the thread gone.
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
// - The bridge never closes, archives, or reopens a thread but for a rename's archiving again what
//   it reopened: Discord archives one nobody writes in, and a message sent into it opens it again by
//   itself.
//
// The stage the timeline last announced, the thread of each stage, its number and the name it was
// last given, a stage line still awaiting its thread, and a round still to be opened are kept in the
// bridge's store (`MissionStages` in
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
import type { DiscordRefusal, DiscordRest } from './discordRest';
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

/** Discord's error code for a change an archived thread refuses. */
export const ARCHIVED_THREAD = 50083;

/** Whether `step` is a stage a thread is kept for. */
export function isStage(step: WorkflowStep | undefined): step is WorkflowStep {
  return step !== undefined && STAGE_STEPS.includes(step);
}

/** The name of the stage `step`: the step's full name. */
export function stageName(step: WorkflowStep): string {
  return STEP_FULL_NAMES[step];
}

/** The name of the thread of the stage `step` carrying the number `number`: the number, then the step's full name. */
export function stageThreadName(step: WorkflowStep, number: number): string {
  return `${number}. ${stageName(step)}`;
}

/** The timeline's first line, naming the stage `step` the mission stands at when its channel is first kept. */
export function standingLine(step: WorkflowStep): string {
  return `The mission stands at **${stageName(step)}**.`;
}

/** The timeline's line for a move to the stage `step`, reached for the first time. */
export function movedLine(step: WorkflowStep): string {
  return `Moved to **${stageName(step)}**.`;
}

/** The timeline's line for a move back into the stage `step`, whose thread `threadId` already stands. */
export function movedBackLine(step: WorkflowStep, threadId: string): string {
  return `Moved back to **${stageName(step)}**: <#${threadId}>`;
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

/** The number the next thread made for a stage holding none carries: one past the highest kept. */
function nextNumber(kept: MissionStages): number {
  return Math.max(0, ...Object.values(kept.numbers ?? {})) + 1;
}

/**
 * `kept` with a number for every standing thread holding none, made before threads were numbered:
 * those numbered after every number kept, in the order they were made, which their ids tell.
 */
export function numberStanding(kept: MissionStages): MissionStages {
  const unnumbered = (Object.entries(kept.threads) as [WorkflowStep, string][])
    .filter(([step]) => kept.numbers?.[step] === undefined)
    .sort(([, one], [, other]) => (BigInt(one) < BigInt(other) ? -1 : BigInt(one) > BigInt(other) ? 1 : 0));
  if (unnumbered.length === 0) {
    return kept;
  }
  const numbers = { ...kept.numbers };
  let number = nextNumber(kept);
  for (const [step] of unnumbered) {
    numbers[step] = number++;
  }
  return { ...kept, threads: { ...kept.threads }, numbers };
}

/**
 * Renames the thread `threadId` to `name`, answering with the refusal that stopped it, undefined once
 * it carries the name: the name sent alone, and where Discord answers the thread is archived, sent
 * again with `archived` false and the thread archived again at once, a refused archiving pushed onto
 * `refused` with the rename standing.
 */
async function renameThread(rest: DiscordRest, threadId: string, name: string, what: string, refused: string[]): Promise<DiscordRefusal | undefined> {
  const route = `/channels/${threadId}`;
  const renamed = await rest.edit(route, { name }, what);
  if (renamed.ok) {
    return undefined;
  }
  if (renamed.refusal.status !== 400 || renamed.refusal.code !== ARCHIVED_THREAD) {
    return renamed.refusal;
  }
  const reopened = await rest.edit(route, { name, archived: false }, what);
  if (!reopened.ok) {
    return reopened.refusal;
  }
  const archived = await rest.edit(route, { archived: true }, `archive again the thread renamed ${name}`);
  if (!archived.ok) {
    refused.push(archived.refusal.text);
  }
  return undefined;
}

/**
 * Renames every standing thread of `kept` whose name last given is not the one its number and stage
 * give it, answering with what it kept: each landed rename's name, a thread answered 404 marked in
 * `gone` and each other refusal pushed onto `refused`, its name left to be tried again.
 */
async function renameStanding(input: StageInput, kept: MissionStages, refused: string[]): Promise<MissionStages> {
  let next = kept;
  for (const [step, threadId] of Object.entries(kept.threads) as [WorkflowStep, string][]) {
    const number = kept.numbers?.[step];
    if (number === undefined) {
      continue;
    }
    const name = stageThreadName(step, number);
    if (kept.names?.[step] === name) {
      continue;
    }
    const refusal = await renameThread(input.rest, threadId, name, `rename the thread of the stage ${stageName(step)} of the mission ${input.path} to ${name}`, refused);
    if (refusal === undefined) {
      next = { ...next, threads: { ...next.threads }, names: { ...next.names, [step]: name } };
    } else if (input.gone !== undefined && refusal.missing) {
      input.gone.threads.add(threadId);
    } else {
      refused.push(refusal.text);
    }
  }
  return next;
}

/**
 * Keeps the threads and timeline lines of one mission for the step it stands at, pushing each
 * refusal's line onto `refused`, and answers with the thread of the stage it stands at, undefined
 * while that stage has none.
 */
export async function keepMissionStage(input: StageInput, refused: string[], again = false): Promise<string | undefined> {
  const { rest, workspaceState, path, channelId, step, gone } = input;
  let kept = missionStages(storedBridgeState(workspaceState), path);
  const remember = async (next: MissionStages): Promise<void> => {
    kept = next;
    await rememberMissionStages(workspaceState, path, next);
  };
  const numbered = numberStanding(kept);
  if (numbered !== kept) {
    await remember(numbered);
  }
  const renamed = await renameStanding(input, kept, refused);
  if (renamed !== kept) {
    await remember(renamed);
  }
  if (!isStage(step)) {
    return currentThread(kept);
  }
  const name = stageName(step);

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
    const next: MissionStages = {
      threads: { ...kept.threads },
      stage: step,
      ...(kept.numbers === undefined ? {} : { numbers: kept.numbers }),
      ...(kept.names === undefined ? {} : { names: kept.names }),
      ...(kept.rounds === undefined ? {} : { rounds: kept.rounds }),
    };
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
    const number = kept.numbers?.[step] ?? nextNumber(kept);
    const threadName = stageThreadName(step, number);
    const started = await rest.post(
      `/channels/${channelId}/messages/${kept.opening}/threads`,
      { name: threadName, auto_archive_duration: THREAD_ARCHIVE_MINUTES },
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
    const next = {
      ...kept,
      threads: { ...kept.threads, [step]: threadId },
      numbers: { ...kept.numbers, [step]: number },
      names: { ...kept.names, [step]: threadName },
    };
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
