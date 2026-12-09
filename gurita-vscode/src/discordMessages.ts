// The two messages pinned in each mission's channel of a connected project, importing nothing from
// `vscode`: the mission's goal, a message of its own, and the status message beneath it. When the
// bridge makes a mission's channel (`discordChannels.ts`) it posts the goal and then the status
// message into the channel's timeline and pins both, so that the timeline beneath the status
// message holds only what later tasks post there.
//
// - The goal's message opens with `**Goal**` and holds the `## Goal` body of the mission's
//   `requirements.md` as it stands, its own Markdown kept. A goal past Discord's 2,000 characters
//   for one message is continued in the next, each part cut at the last line break, else the last
//   space, in the second half of the limit, and each part is pinned. It is edited in place when a re-read finds the
//   goal changed: each part's message edited, a part the goal grew by posted and pinned, and a part
//   it no longer fills removed. While `requirements.md` does not read, the goal is left as posted,
//   and none is posted until it reads.
// - The status message carries the mission's facts as its side-bar row's hover text spells them out
//   (`missionRow` in `missionRows.ts`): the title, set in bold, the path, the directory it holds,
//   the next step, the counts of open questions and remaining tasks, and whether a run is going,
//   each written so Discord's Markdown shows it as written, and beneath them a line linking the
//   thread of the stage last run, or until that stage has one, the last made, once a thread stands
//   (`stageLink` in `discordStages.ts`). It
//   carries the buttons of the page's actions taking no typed value (`discordActions.ts`), given
//   with the mission's face. It is redrawn on every re-read, an edit sent only where its text or
//   its buttons changed since this window last drew it. The stage's threads and timeline lines are kept between the two: after the status
//   message where it already stands, so a move redraws it once with its new link, and just after it
//   is first posted where it did not, so the timeline beneath it holds only the stage lines, the
//   status message then edited to link the thread just made.
// - The question cards (`discordCards.ts`) are kept last, once the stage's threads stand: a card
//   for each open question once the mission's recommendations stand, posted into the review round's
//   thread, or into the mission's channel where no run of that round made one, each redrawn from the read, with the buttons given with the mission's face, and edited
//   down once its question is gone; beneath them, on the keeping that finds the recommendations come
//   to stand, one message mentioning every user on the list of who may act (`keepPicksMention`).
// - A mission whose channel is kept but which the live read no longer lists, having left it without
//   a finish, has its status message say that it is not in the checked-out tree, with no button on
//   it, and drawn again from the read when the mission returns; its goal's message is left as it
//   stands.
//
// A message whose id is kept is edited in place, and posted again only where Discord answers it is
// gone (404), at any keeping: posted and pinned anew through the request layer's repair view, its new
// id kept, so a status message or a goal's part deleted in Discord is restored by the next re-read.
// At **Set up Discord** every kept message is edited and pinned afresh whatever it shows, so a
// repeated setup restores one unpinned in Discord too. A post into the channel Discord answers is
// gone (404) shows the channel gone: the mission's channel is forgotten with every id kept in it
// (`forgetMissionChannel` in `discordStore.ts`), and a live mission's is made again in the category
// by the same keeping (`MissionChannelKeeper` in `discordChannels.ts`), its messages, stage line,
// and thread posted anew into it; a mission no longer live has its gone channel forgotten alone. A
// thread found gone (`GoneMarks` in `discordStages.ts`) is forgotten with the cards posted into it
// (`forgetThread`) and the mission kept once more at once, so the thread of the stage of a run going
// is made again, the cards posted anew into it or into the channel, and the status message relinked. Any other refused
// request is answered as a refusal for its mission and the next re-read draws it again. Every post and edit
// allows no mention, so nothing in a goal or a title notifies anyone, and every post is silent
// (`silentBody` in `discordRest.ts`), the mention beneath the cards alone notifying. Each posted message's id is
// kept in the bridge's store (`rememberMissionMessages` in `discordStore.ts`) the moment it is
// posted.

import type { WorkspaceStorage } from './assignmentStores';
import { type CardButtons, type PicksMention, keepPicksMention, keepQuestionCards } from './discordCards';
import type { ChannelRefusal } from './discordChannels';
import type { MissionDocuments } from './documents';
import type { LiveMission } from './live';
import { missionRow, missionWaits } from './missionRows';
import type { DiscordRest } from './discordRest';
import { type GoneMarks, type StageRun, keepMissionStage, stageLinkLine } from './discordStages';
import { MissionMessages, forgetMissionChannel, forgetThread, missionMessages, missionStages, rememberMissionMessages, storedBridgeState } from './discordStore';
import type { Question } from './questions';
import type { RunOutcome } from './lastRun';
import type { MissionWorkflow, WorkflowStep } from './workflow';

/** The most characters Discord takes in one message's content. */
export const MESSAGE_LIMIT = 2000;
/** The line the goal's first message opens with. */
export const GOAL_HEADING = '**Goal**';
/** What the goal's message says while the goal is empty. */
export const EMPTY_GOAL = 'No goal is written.';
/** What the status message of a mission gone from the live read without a finish says beneath its path. */
export const NOT_IN_TREE =
  'This mission is not in the checked-out tree: its directory left the live missions without a finish, after a branch switch, a pull, or a reset. This message is drawn again when the mission returns.';

/**
 * What the bridge draws for one live mission: its path, its goal while `requirements.md` reads, its
 * status message's text, the step it stands at as the live read draws it, while one is chosen, and
 * for its question cards the open questions while `open_questions.xml` reads, whether its
 * recommendations stand to be approved, and the review round whose thread a new card is posted
 * into.
 */
export interface MissionFace {
  path: string;
  goal?: string;
  status: string;
  step?: WorkflowStep;
  /** The mission's run as its stage threads read it (`StageRun`), no run going where left out. */
  run?: StageRun;
  questions?: readonly Question[];
  picksStand?: boolean;
  /** The review round that raised the picks: the additional one where the review commits number two or more, else the first. */
  reviewStep?: WorkflowStep;
  /** The status message's buttons as Discord's components (`statusComponents` in `discordActions.ts`), left out where it draws none. */
  components?: readonly Record<string, unknown>[];
  /** Each open question's card buttons (`cardButtons` in `discordCards.ts`), by its Short Title, a card drawn with none where left out. */
  cardButtons?: ReadonlyMap<string, CardButtons>;
}

/** One live mission as the session's live read holds it, with what would stop its runs as last read (`SessionMission` in `pane.ts`). */
export interface ReadMission {
  mission: LiveMission;
  documents: MissionDocuments;
  workflow: MissionWorkflow;
  stops?: { changes?: readonly string[] };
}

/**
 * The face the bridge draws for the live mission `read`, its run going or stopped as `run` says:
 * its status message from its side-bar row's hover text, its goal while `requirements.md` reads, the
 * step its workflow draws, its run as its stage threads read it, the step the run going declares and
 * how its last run ended among it, its open questions while `open_questions.xml` reads, whether its
 * recommendations stand to be approved as its row reads that state (`missionWaits`, a stopped run
 * left aside), and the review round that raised them, the additional one where its review commits
 * number two or more, else the first.
 */
export function missionFace(
  read: ReadMission,
  run: { running: boolean; stopped: boolean; stage?: WorkflowStep; last?: RunOutcome },
): MissionFace {
  const { mission, documents, workflow, stops } = read;
  const facts = { running: run.running, changed: (stops?.changes?.length ?? 0) > 0 };
  const row = missionRow(mission, documents, workflow, { ...facts, stopped: run.stopped });
  const goal = documents.introduction.state === 'read' ? documents.introduction.goal : undefined;
  return {
    path: mission.path,
    ...(goal === undefined ? {} : { goal }),
    status: statusText(row.tooltip),
    ...(workflow.step === undefined ? {} : { step: workflow.step }),
    run: {
      going: run.running,
      ...(run.running && run.stage !== undefined ? { stage: run.stage } : {}),
      ...(run.last === undefined ? {} : { last: run.last }),
    },
    ...(documents.questions.state === 'read' ? { questions: documents.questions.questions } : {}),
    picksStand: missionWaits(documents, workflow, facts),
    reviewStep: workflow.additionalRounds === undefined ? 'first-review' : 'additional-review',
  };
}

/** The status message's content: `status`, and beneath it the line linking the thread `threadId` while one stands (`stageLink`). */
export function statusWithStage(status: string, threadId: string | undefined): string {
  return threadId === undefined ? status : `${status}\n${stageLinkLine(threadId)}`;
}

/** What this window last drew of one mission's messages: its goal's text, its status message's content and buttons, and each question card's, by its Short Title. */
export interface DrawnMessages {
  goal?: string;
  status?: string;
  cards?: Map<string, string>;
}

/**
 * `text`, one line, with every mark Discord's Markdown reads escaped by a backslash, a list's
 * opening dash or plus among them, so it shows as written.
 */
export function escapeMarkdown(text: string): string {
  return text.replace(/[\\*_~`|>#[\]<]/g, (mark) => `\\${mark}`).replace(/^(\s*)([-+])/, '$1\\$2');
}

/** The status message of a live mission out of its row's hover text: its first line, the title, in bold, every line shown as written. */
export function statusText(tooltip: string): string {
  const [title, ...rest] = tooltip.split('\n');
  return [`**${escapeMarkdown(title)}**`, ...rest.map(escapeMarkdown)].join('\n');
}

/** The status message of the mission at `path`, gone from the live read without a finish. */
export function goneStatusText(path: string): string {
  return `**${escapeMarkdown(path)}**\n${NOT_IN_TREE}`;
}

/**
 * The goal's messages for the goal `goal`: the heading and the goal, continued in further parts
 * where they pass 2,000 characters, as `messageParts` cuts them.
 */
export function goalParts(goal: string): string[] {
  const body = goal.trim();
  return messageParts(`${GOAL_HEADING}\n\n${body === '' ? EMPTY_GOAL : body}`);
}

/**
 * `text` as messages: whole where it holds 2,000 characters or fewer, else continued in further
 * parts, each cut at its last line break, else its last space, within the limit and past its half,
 * and hard at the limit where it holds neither there.
 */
export function messageParts(text: string): string[] {
  let rest = [...text];
  const parts: string[] = [];
  while (rest.length > MESSAGE_LIMIT) {
    const window = rest.slice(0, MESSAGE_LIMIT + 1);
    const half = MESSAGE_LIMIT / 2;
    const atLine = window.lastIndexOf('\n');
    const atSpace = window.lastIndexOf(' ');
    const cutAt = atLine > half ? atLine : atSpace > half ? atSpace : MESSAGE_LIMIT;
    parts.push(rest.slice(0, cutAt).join('').trimEnd());
    rest = [...rest.slice(cutAt).join('').replace(/^\s+/, '')];
  }
  parts.push(rest.join(''));
  return parts.filter((part, index) => index === 0 || part !== '');
}

/** What one keeping of the messages is handed: the request layer, the store, the live missions' faces, and this window's last drawing. */
export interface MessagesInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  live: readonly MissionFace[];
  /** What this window last drew of each mission's messages, by its path, updated by the keeping. */
  drawn: Map<string, DrawnMessages>;
  /** Whether the keeping is the one **Set up Discord** makes, which edits and pins every kept message afresh and posts anew one gone. */
  atSetup: boolean;
  /** What this window knows of whether each mission's recommendations stand, by its path, updated by the keeping (`keepPicksMention`); left out, no mention is posted. */
  picks?: Map<string, PicksMention>;
  /** The missions kept, by path, every one holding a channel where left out. */
  only?: ReadonlySet<string>;
  /** Where the keeping lists each live mission whose channel it found gone and forgot, to be made again. */
  gone?: string[];
  /** Told the moment a thread's rename the window held no room for can be sent (`StageInput.due`). */
  renameDue?: (at: number) => void;
}

/** A message's body: its content, and no mention allowed. */
function messageBody(content: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { content, allowed_mentions: { parse: [] }, ...extra };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The refusals one mission's keeping meets, collected in order. */
export type Refused = string[];

/**
 * Posts `body` into the channel and pins it, answering with its id, none when the post was refused,
 * and `gone` where Discord answered the channel is gone (404), which is then told as no refusal.
 */
async function postPinned(rest: DiscordRest, channelId: string, body: Record<string, unknown>, what: string, refused: Refused): Promise<{ id?: string; gone?: true }> {
  const posted = await rest.post(`/channels/${channelId}/messages`, body, `post ${what}`);
  if (!posted.ok) {
    if (posted.refusal.missing) {
      return { gone: true };
    }
    refused.push(posted.refusal.text);
    return {};
  }
  const id = isRecord(posted.data) && typeof posted.data.id === 'string' ? posted.data.id : undefined;
  if (id === undefined) {
    refused.push(`Discord gave no message for ${what}.`);
    return {};
  }
  const pinned = await rest.pin(channelId, id, `pin ${what}`);
  if (!pinned.ok) {
    refused.push(pinned.refusal.text);
  }
  return { id };
}

/**
 * Keeps one message drawn as `body`: posts and pins it where no id is kept, and otherwise edits it
 * in place, posting and pinning it anew through the repair view where Discord answers it is gone,
 * and at a setup pinning it afresh. Answers with the id kept for it afterwards, whether it now shows
 * `body`, and `gone` where a post found the channel itself gone (404). The `new-mission` channel's
 * standing message (`discordNewMission.ts`) is kept through it too.
 */
export async function keepMessage(
  rest: DiscordRest,
  channelId: string,
  id: string | undefined,
  body: Record<string, unknown>,
  atSetup: boolean,
  what: string,
  refused: Refused,
): Promise<{ id: string | undefined; shown: boolean; gone?: true }> {
  if (id === undefined) {
    const posted = await postPinned(rest, channelId, body, what, refused);
    return { id: posted.id, shown: posted.id !== undefined, ...(posted.gone ? { gone: true as const } : {}) };
  }
  const edited = await rest.edit(`/channels/${channelId}/messages/${id}`, body, `edit ${what}`);
  if (!edited.ok) {
    if (edited.refusal.missing) {
      const posted = await postPinned(rest.forRepair(), channelId, body, what, refused);
      return { id: posted.id ?? id, shown: posted.id !== undefined, ...(posted.gone ? { gone: true as const } : {}) };
    }
    refused.push(edited.refusal.text);
    return { id, shown: false };
  }
  if (atSetup) {
    const pinned = await rest.pin(channelId, id, `pin ${what}`);
    if (!pinned.ok) {
      refused.push(pinned.refusal.text);
    }
  }
  return { id, shown: true };
}

/** Keeps the goal's parts for `goal`, answering with the ids kept and whether every part now shows it. */
async function keepGoal(
  input: MessagesInput,
  channelId: string,
  path: string,
  kept: string[],
  goal: string,
  refused: Refused,
): Promise<{ ids: string[]; shown: boolean; gone?: true }> {
  const parts = goalParts(goal);
  const ids: string[] = [];
  let shown = true;
  for (const [index, part] of parts.entries()) {
    const what = parts.length > 1 ? `part ${index + 1} of the goal of the mission ${path}` : `the goal of the mission ${path}`;
    const outcome = await keepMessage(input.rest, channelId, kept[index], messageBody(part), input.atSetup, what, refused);
    if (outcome.gone) {
      return { ids: kept, shown: false, gone: true };
    }
    shown &&= outcome.shown;
    if (outcome.id === undefined) {
      break;
    }
    ids.push(outcome.id);
  }
  for (const surplus of kept.slice(parts.length)) {
    const removed = await input.rest.remove(`/channels/${channelId}/messages/${surplus}`, `remove a part the goal of the mission ${path} no longer fills`);
    if (!removed.ok && !removed.refusal.missing) {
      refused.push(removed.refusal.text);
      ids.push(surplus);
      shown = false;
    }
  }
  return { ids, shown };
}

/**
 * Keeps one mission's messages in the channel `channelId`: its goal where `goal` is given, and its
 * status message drawn as `status`; for a live mission, `run` given, its stage's threads and lines
 * too, the status message linking the thread `stageLink` gives. Answers with what it found gone,
 * stopping at once where that is the channel.
 */
async function keepMission(
  input: MessagesInput,
  path: string,
  channelId: string,
  goal: string | undefined,
  status: Record<string, unknown>,
  refused: Refused,
  run?: StageRun,
  face?: MissionFace,
): Promise<GoneMarks> {
  const gone: GoneMarks = { threads: new Set() };
  const drawn = { ...(input.drawn.get(path) ?? {}) };
  let kept: MissionMessages = missionMessages(storedBridgeState(input.workspaceState), path);
  if (goal !== undefined && (kept.goal.length === 0 || input.atSetup || drawn.goal !== goal)) {
    const outcome = await keepGoal(input, channelId, path, kept.goal, goal, refused);
    if (outcome.gone) {
      gone.channel = true;
      return gone;
    }
    kept = { ...kept, goal: outcome.ids };
    await rememberMissionMessages(input.workspaceState, path, kept);
    if (outcome.shown) {
      drawn.goal = goal;
    } else {
      delete drawn.goal;
    }
  }
  const keepStage = (): Promise<string | undefined> =>
    keepMissionStage(
      { rest: input.rest, workspaceState: input.workspaceState, path, channelId, run: run ?? { going: false }, gone, ...(input.renameDue === undefined ? {} : { due: input.renameDue }) },
      refused,
    );
  const keepStatus = async (threadId: string | undefined, atSetup: boolean): Promise<void> => {
    const content = run === undefined ? (status.content as string) : statusWithStage(status.content as string, threadId);
    const shown = JSON.stringify([content, status.components ?? null]);
    if (kept.status === undefined || atSetup || drawn.status !== shown) {
      const outcome = await keepMessage(input.rest, channelId, kept.status, { ...status, content }, atSetup, `the status message of the mission ${path}`, refused);
      if (outcome.gone) {
        gone.channel = true;
        return;
      }
      kept = { goal: kept.goal, ...(outcome.id === undefined ? {} : { status: outcome.id }) };
      await rememberMissionMessages(input.workspaceState, path, kept);
      if (outcome.shown) {
        drawn.status = shown;
      } else {
        delete drawn.status;
      }
    }
  };
  let stageThread: string | undefined;
  if (run === undefined) {
    await keepStatus(undefined, input.atSetup);
  } else if (kept.status !== undefined) {
    stageThread = await keepStage();
    if (!gone.channel) {
      await keepStatus(stageThread, input.atSetup);
    }
  } else {
    await keepStatus(undefined, input.atSetup);
    if (kept.status !== undefined && !gone.channel) {
      stageThread = await keepStage();
      if (!gone.channel) {
        await keepStatus(stageThread, false);
      }
    }
  }
  if (gone.channel) {
    return gone;
  }
  if (face !== undefined) {
    const threads = missionStages(storedBridgeState(input.workspaceState), path).threads;
    const cards = drawn.cards ?? new Map<string, string>();
    drawn.cards = cards;
    const threadId = (face.reviewStep === undefined ? undefined : threads[face.reviewStep]) ?? channelId;
    await keepQuestionCards(
      {
        rest: input.rest,
        workspaceState: input.workspaceState,
        path,
        questions: face.questions,
        picksStand: face.picksStand === true,
        threadId,
        drawn: cards,
        atSetup: input.atSetup,
        gone,
        ...(face.cardButtons === undefined ? {} : { buttons: face.cardButtons }),
      },
      refused,
    );
    if (input.picks !== undefined) {
      await keepPicksMention(
        { rest: input.rest, workspaceState: input.workspaceState, path, picksStand: face.picksStand === true, threadId, seen: input.picks, gone },
        refused,
      );
    }
    if (gone.threads.delete(channelId)) {
      gone.channel = true;
      return gone;
    }
  }
  input.drawn.set(path, drawn);
  return gone;
}

/**
 * Repairs what one mission's keeping found gone, `gone`: each thread found gone forgotten with its
 * cards and, where the channel stands, the mission kept once more through `again`, the repair
 * view's, which makes again the thread of the stage of a run going; a channel found gone forgotten with
 * every id kept in it. Answers whether the channel was found gone.
 */
async function repairMission(input: MessagesInput, path: string, gone: GoneMarks, again: () => Promise<GoneMarks>): Promise<boolean> {
  let marks = gone;
  for (let pass = 0; !marks.channel && marks.threads.size > 0; pass++) {
    for (const thread of marks.threads) {
      await forgetThread(input.workspaceState, path, thread);
    }
    const drawn = input.drawn.get(path);
    if (drawn !== undefined) {
      delete drawn.status;
      delete drawn.cards;
    }
    if (pass > 0) {
      break;
    }
    marks = await again();
  }
  if (marks.channel) {
    await forgetMissionChannel(input.workspaceState, path);
    input.drawn.delete(path);
    return true;
  }
  return false;
}

/**
 * Keeps the goal and status messages of every mission holding a channel: the live missions' drawn
 * from their faces, and those whose channel is kept but which the live read no longer lists told
 * that they are not in the checked-out tree. Answers with the refusals met, in order, each with the
 * mission it was met for.
 */
export async function keepMissionMessages(input: MessagesInput): Promise<ChannelRefusal[]> {
  const refusals: ChannelRefusal[] = [];
  const channels = storedBridgeState(input.workspaceState).missionChannels;
  const listed = new Set(input.live.map((face) => face.path));
  const kept = (path: string): boolean => input.only === undefined || input.only.has(path);
  for (const face of input.live) {
    const channelId = Object.prototype.hasOwnProperty.call(channels, face.path) ? channels[face.path] : undefined;
    if (channelId === undefined || !kept(face.path)) {
      continue;
    }
    const refused: Refused = [];
    const components = face.components === undefined ? {} : { components: face.components };
    const body = messageBody(face.status, components);
    const run = face.run ?? { going: false };
    const gone = await keepMission(input, face.path, channelId, face.goal, body, refused, run, face);
    const repair = { ...input, rest: input.rest.forRepair() };
    if (await repairMission(input, face.path, gone, () => keepMission(repair, face.path, channelId, face.goal, body, refused, run, face))) {
      input.gone?.push(face.path);
    }
    refusals.push(...refused.map((text) => ({ mission: face.path, text })));
  }
  for (const [path, channelId] of Object.entries(channels)) {
    if (listed.has(path) || !kept(path)) {
      continue;
    }
    const refused: Refused = [];
    const body = messageBody(goneStatusText(path), { components: [] });
    const gone = await keepMission(input, path, channelId, undefined, body, refused);
    await repairMission(input, path, gone, () => keepMission({ ...input, rest: input.rest.forRepair() }, path, channelId, undefined, body, refused));
    refusals.push(...refused.map((text) => ({ mission: path, text })));
  }
  return refusals;
}
