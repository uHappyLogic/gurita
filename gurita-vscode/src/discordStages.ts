// The threads of a mission's channel in a connected project's Discord category, one per stage a run
// of the mission was started for, importing nothing from `vscode`. A run's stage is the step its
// recipe declares by its `Stage:` line (`runningStage` in `runs.ts`), handed to the keeping with the
// mission's face (`StageRun`): the step the mission merely stands at, as its workflow diagram fills
// it with no run going, makes no thread, so a thread shows work that began. Five steps are stages
// with a thread: First review round, Additional review round, Derive tasks, Execute tasks, and
// Finish; a run declaring no step, or one of the two the diagram never fills, moves nothing.
//
// - Each thread is named by its number, the step's full name (`STEP_FULL_NAMES` in
//   `missionRows.ts`), and its status mark, such as `1. First review round ✅` and
//   `2. Derive tasks ⏳`, the number counted from 1 in the order the mission's threads were made, so
//   that Discord, which lists threads by name, lists them in that order. A thread made again after
//   it was found gone keeps its stage's number, so it sorts where the thread it replaces stood.
// - The mark says how the stage's run stands (`STAGE_MARKS`): in progress while a run of the stage
//   goes, from the thread's making on; done once that run ended finished; stopped where it stopped;
//   and in progress again when a later run of the same stage starts. A run of the stage counts as
//   ended once no run of that stage goes: where a run of the mission still goes, as when `Derive and
//   complete tasks` passes from its chain on to its task run, which it does only once the chain
//   finished, it ended finished; else it ended as the mission's last run ended (`lastRunReports` in
//   `runs.ts`), and where that is not known, the run lost with the window that started it, stopped.
//   A thread kept with no mark, made before threads were marked, carries none until its stage's
//   next run.
// - A thread is renamed whenever its kept name is not the one its number, stage, and mark give it,
//   a thread standing with no number kept for it, made before threads were numbered, numbered at the
//   next keeping, those standing in the order they were made, which their ids tell. Discord lets a
//   channel's name change twice in ten minutes (`RENAME_LIMIT`, `RENAME_WINDOW_MS`) and answers a
//   third with a 429 waited out for minutes, so the time of each landed rename is kept by the stage,
//   and a rename the window holds no room for is not sent: the keeping tells its handed `due` when
//   the window opens again, and the keeping then sends the name the thread is to carry by then, so a
//   run that starts and ends within the window renames its thread once. A rename sends the name
//   alone; where Discord answers the thread is archived, it is renamed with `archived` false and
//   archived again at once, so it stands archived as it was. A refused rename is told and tried
//   again at the next keeping, and one answered 404 marks the thread gone.
//
// - A thread is made when a run of its stage starts and the stage has none, never ahead of it, so a
//   channel holds as many threads as its mission has had stages run, and **Set up Discord** makes
//   none for a mission with no run going.
// - Each time a run starts whose stage is not the one the timeline last announced, one line is
//   posted into the channel's timeline: the first naming the stage of the mission's first run kept,
//   each later one the stage it moved to. A stage run for the first time has its thread started from
//   that line, so the thread hangs beneath the line that opened it and Discord posts no line of its
//   own for it; a stage run again after another, such as a review round after execution, has its line
//   link the thread it already has, and nothing is made.
// - Every further review round shares the Additional review round's thread, and each entry into that
//   stage opens a round there with a line of its own, numbered in the order the thread saw them.
// - The bridge never closes, archives, or reopens a thread but for a rename's archiving again what
//   it reopened: Discord archives one nobody writes in, and a message sent into it opens it again by
//   itself.
//
// The keeping answers with the thread the status message links (`discordMessages.ts`,
// `stageLink`): the thread of the stage the timeline last announced, and until that stage has one,
// the last made of those standing; what would be posted into a stage's thread that does not stand
// goes into the mission's channel instead.
//
// The stage the timeline last announced, the thread of each stage, its number, its mark, the name it
// was last given and the times it was renamed, a stage line still awaiting its thread, and a round
// still to be opened are kept in the bridge's store (`MissionStages` in
// `discordStore.ts`) the moment each request lands, so a refused request is tried again at the next
// keeping without posting twice what already stands: a refused stage line leaves the stage
// unannounced, a refused thread leaves its line awaiting it, and a refused round line leaves the
// round due. Every line allows no mention.
//
// What a refusal shows gone is made again by itself (`GoneMarks`): a line answered 404 as its
// channel's post marks the channel gone, which the message keeping makes again, a round line
// answered so marks its thread gone, which the message keeping forgets and makes again at once while
// a run of its stage goes, and a thread whose opening line Discord answers is gone is started from a
// line posted anew in the same keeping. A thread found gone is forgotten from its stage, with its
// mark and renames, and where it was the thread of the stage the timeline last announced, that
// announcement with it (`forgetThread` in `discordStore.ts`), so the thread made again hangs beneath
// a line naming its stage (`standingLine`), and no round is opened for it but one still due, posted
// there.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordRefusal, DiscordRest } from './discordRest';
import { MissionStages, StageMark, missionStages, rememberMissionStages, storedBridgeState } from './discordStore';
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

/** The mark a stage's thread carries after its number and name, by how the stage's run stands. */
export const STAGE_MARKS: Readonly<Record<StageMark, string>> = { running: '⏳', finished: '✅', stopped: '⛔' };

/** The renames Discord lets one channel's name take within `RENAME_WINDOW_MS`. */
export const RENAME_LIMIT = 2;

/** The window Discord counts a channel's renames over: ten minutes. */
export const RENAME_WINDOW_MS = 10 * 60_000;

/** Whether `step` is a stage a thread is kept for. */
export function isStage(step: WorkflowStep | undefined): step is WorkflowStep {
  return step !== undefined && STAGE_STEPS.includes(step);
}

/** The name of the stage `step`: the step's full name. */
export function stageName(step: WorkflowStep): string {
  return STEP_FULL_NAMES[step];
}

/**
 * The name of the thread of the stage `step` carrying the number `number` and the mark `mark`: the
 * number, the step's full name, then the mark, none where the stage holds none.
 */
export function stageThreadName(step: WorkflowStep, number: number, mark?: StageMark): string {
  return `${number}. ${stageName(step)}${mark === undefined ? '' : ` ${STAGE_MARKS[mark]}`}`;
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

/** The status message's line linking the thread `threadId` of the stage last run (`stageLink`). */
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

/**
 * The run of a mission as its stage keeping reads it: whether one goes now, the step the going run's
 * recipe declares (`runningStage` in `runs.ts`), left out while it declares none, and how the
 * mission's last run ended, left out while that is not known or its next run started.
 */
export interface StageRun {
  going: boolean;
  stage?: WorkflowStep;
  last?: 'finished' | 'stopped';
}

/** What one mission's stage keeping is handed. */
export interface StageInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** The mission's path. */
  path: string;
  /** The id of the mission's channel. */
  channelId: string;
  /** The mission's run as it stands now. */
  run: StageRun;
  /** Where what the keeping finds gone is marked; while not given, a 404 is told as any refusal is. */
  gone?: GoneMarks;
  /** Told the moment, in milliseconds since the Unix epoch, a rename the window held no room for can be sent. */
  due?: (at: number) => void;
}

/**
 * The thread the status message links out of `kept`: the thread of the stage the timeline last
 * announced, and while that stage has none, the standing thread carrying the highest number, the
 * last made; undefined while no thread stands.
 */
export function stageLink(kept: MissionStages): string | undefined {
  const announced = kept.stage === undefined ? undefined : kept.threads[kept.stage];
  if (announced !== undefined) {
    return announced;
  }
  let last: { number: number; thread: string } | undefined;
  for (const [step, thread] of Object.entries(kept.threads) as [WorkflowStep, string][]) {
    const number = kept.numbers?.[step] ?? 0;
    if (last === undefined || number > last.number) {
      last = { number, thread };
    }
  }
  return last?.thread;
}

/** The stage of the run `run` while it goes and declares one a thread is kept for. */
function runStage(run: StageRun): WorkflowStep | undefined {
  return run.going && isStage(run.stage) ? run.stage : undefined;
}

/**
 * `kept` with each stage's mark brought to how its run stands: the stage of the run going marked in
 * progress where its thread stands, and every other stage marked in progress marked as its run
 * ended, finished while a run of the mission still goes, else as the mission's last run ended, else
 * stopped.
 */
export function markStages(kept: MissionStages, run: StageRun): MissionStages {
  const going = runStage(run);
  const marks: Partial<Record<WorkflowStep, StageMark>> = { ...kept.marks };
  let changed = false;
  for (const [step, mark] of Object.entries(marks) as [WorkflowStep, StageMark][]) {
    if (mark === 'running' && step !== going) {
      marks[step] = run.going ? 'finished' : (run.last ?? 'stopped');
      changed = true;
    }
  }
  if (going !== undefined && kept.threads[going] !== undefined && marks[going] !== 'running') {
    marks[going] = 'running';
    changed = true;
  }
  return changed ? { ...kept, threads: { ...kept.threads }, marks } : kept;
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
 * Renames every standing thread of `kept` whose name last given is not the one its number, stage,
 * and mark give it, while Discord's window holds room for it, answering with what it kept: each
 * landed rename's name and time, a thread answered 404 marked in `gone` and each other refusal pushed
 * onto `refused`, its name left to be tried again; a rename the window holds no room for is left
 * for the keeping `due` is told of.
 */
async function renameStanding(input: StageInput, kept: MissionStages, refused: string[]): Promise<MissionStages> {
  let next = kept;
  for (const [step, threadId] of Object.entries(kept.threads) as [WorkflowStep, string][]) {
    const number = kept.numbers?.[step];
    if (number === undefined) {
      continue;
    }
    const name = stageThreadName(step, number, kept.marks?.[step]);
    if (kept.names?.[step] === name) {
      continue;
    }
    const now = Date.now();
    const recent = (kept.renamed?.[step] ?? []).filter((at) => at <= now && now - at < RENAME_WINDOW_MS);
    if (recent.length >= RENAME_LIMIT) {
      input.due?.(Math.min(...recent) + RENAME_WINDOW_MS);
      continue;
    }
    const refusal = await renameThread(input.rest, threadId, name, `rename the thread of the stage ${stageName(step)} of the mission ${input.path} to ${name}`, refused);
    if (refusal === undefined) {
      next = {
        ...next,
        threads: { ...next.threads },
        names: { ...next.names, [step]: name },
        renamed: { ...next.renamed, [step]: [...recent, now].slice(-RENAME_LIMIT) },
      };
    } else if (input.gone !== undefined && refusal.missing) {
      input.gone.threads.add(threadId);
    } else {
      refused.push(refusal.text);
    }
  }
  return next;
}

/**
 * Keeps the threads and timeline lines of one mission for its run, pushing each refusal's line onto
 * `refused`: each stage's mark brought to how its run stands, the line and thread of the stage of a
 * run going, a round still due opened, and every standing thread renamed to the name it is to carry.
 * Answers with the thread the status message links (`stageLink`), undefined while none stands.
 */
export async function keepMissionStage(input: StageInput, refused: string[]): Promise<string | undefined> {
  const { workspaceState, path } = input;
  let kept = missionStages(storedBridgeState(workspaceState), path);
  const remember = async (next: MissionStages): Promise<void> => {
    kept = next;
    await rememberMissionStages(workspaceState, path, next);
  };
  const prepared = markStages(numberStanding(kept), input.run);
  if (prepared !== kept) {
    await remember(prepared);
  }
  const step = runStage(input.run);
  if (step !== undefined) {
    await keepRunStage(input, step, () => kept, remember, refused, false);
  }
  const renamed = await renameStanding(input, kept, refused);
  if (renamed !== kept) {
    await remember(renamed);
  }
  return stageLink(kept);
}

/**
 * Keeps the line and thread of the stage `step` of the run going, read through `kept` and written
 * through `remember`: its line posted where the timeline last announced another stage or its thread
 * is still to be started with no line awaiting it, its thread started from that line marked in
 * progress, and a round still due opened in the Additional review round's thread; `again` once a
 * thread's gone line was posted anew.
 */
async function keepRunStage(
  input: StageInput,
  step: WorkflowStep,
  kept: () => MissionStages,
  remember: (next: MissionStages) => Promise<void>,
  refused: string[],
  again: boolean,
): Promise<void> {
  const { rest, path, channelId, gone } = input;
  const name = stageName(step);
  const before = kept();
  if (before.stage !== step || (before.threads[step] === undefined && before.opening === undefined)) {
    const standing = before.threads[step];
    const content = standing !== undefined ? movedBackLine(step, standing) : before.stage === undefined ? standingLine(step) : movedLine(step);
    const remade = before.stage === undefined && Object.keys(before.threads).length > 0;
    const posted = await rest.post(`/channels/${channelId}/messages`, lineBody(content), `post the line of the stage ${name} of the mission ${path}`);
    if (!posted.ok) {
      if (gone !== undefined && posted.refusal.missing) {
        gone.channel = true;
      } else {
        refused.push(posted.refusal.text);
      }
      return;
    }
    const lineId = isRecord(posted.data) && typeof posted.data.id === 'string' ? posted.data.id : undefined;
    const next: MissionStages = { ...before, threads: { ...before.threads }, stage: step };
    delete next.opening;
    delete next.roundDue;
    if (standing === undefined) {
      if (lineId === undefined) {
        refused.push(`Discord gave no message for the line of the stage ${name} of the mission ${path}.`);
        return;
      }
      next.opening = lineId;
    }
    if (step === ROUNDS_STAGE && (!remade || before.roundDue === true)) {
      next.roundDue = true;
    }
    await remember(next);
  }

  const opening = kept();
  if (opening.threads[step] === undefined && opening.opening !== undefined) {
    const number = opening.numbers?.[step] ?? nextNumber(opening);
    const threadName = stageThreadName(step, number, 'running');
    const started = await rest.post(
      `/channels/${channelId}/messages/${opening.opening}/threads`,
      { name: threadName, auto_archive_duration: THREAD_ARCHIVE_MINUTES },
      `start the thread of the stage ${name} of the mission ${path}`,
    );
    if (!started.ok) {
      if (started.refusal.missing) {
        const next = { ...opening, threads: { ...opening.threads } };
        delete next.opening;
        await remember(next);
        if (gone !== undefined && !again) {
          await keepRunStage({ ...input, rest: rest.forRepair() }, step, kept, remember, refused, true);
          return;
        }
      }
      refused.push(started.refusal.text);
      return;
    }
    const threadId = isRecord(started.data) && typeof started.data.id === 'string' ? started.data.id : undefined;
    if (threadId === undefined) {
      refused.push(`Discord gave no thread for the stage ${name} of the mission ${path}.`);
      return;
    }
    const renamed = { ...opening.renamed };
    delete renamed[step];
    const next: MissionStages = {
      ...opening,
      threads: { ...opening.threads, [step]: threadId },
      numbers: { ...opening.numbers, [step]: number },
      marks: { ...opening.marks, [step]: 'running' },
      names: { ...opening.names, [step]: threadName },
      renamed,
    };
    delete next.opening;
    await remember(next);
  }

  const due = kept();
  const threadId = due.threads[step];
  if (threadId !== undefined && step === ROUNDS_STAGE && due.roundDue === true) {
    const round = (due.rounds ?? 0) + 1;
    const opened = await rest.post(`/channels/${threadId}/messages`, lineBody(roundLine(round)), `open round ${round} in the thread of the stage ${name} of the mission ${path}`);
    if (!opened.ok) {
      if (gone !== undefined && opened.refusal.missing) {
        gone.threads.add(threadId);
      } else {
        refused.push(opened.refusal.text);
      }
    } else {
      const next = { ...due, threads: { ...due.threads }, rounds: round };
      delete next.roundDue;
      await remember(next);
    }
  }
}
