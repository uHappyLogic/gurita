// What a mission's finish does in a connected project's Discord category, importing nothing from
// `vscode`: a finished mission keeps no channel, its description is posted into the standing
// `finished-missions` channel, and its channel is removed.
//
// - **What tells the bridge.** Only the mission being listed finished, by its `Mission-finish:`
//   commit, as the side-bar view's Finished missions row learns it (`missions.py missions .`,
//   `readFinishedMissions` in `finishedMissions.ts`): nothing else counts as a finish. The finished
//   missions are read only at a keeping that finds a mission whose channel the bridge keeps gone from
//   the live read, since a finish shows first as a path the live read no longer lists, so the re-read
//   that first lists a mission finished is the one that posts it. A mission gone from the live read
//   with no finish listed keeps its channel, and so does one whose run is still going, the finish run
//   itself among them, until that run's end.
// - **Only missions finished since the project was connected.** A mission is posted only while the
//   bridge keeps a channel for it, which it makes only for a mission live while the project is
//   connected, and only when its finish was made no earlier than the day before its channel was
//   (a channel's id carries the moment Discord made it, and the finish's day is the author's own
//   date), so an older finish of a mission path used again never removes the newer mission's channel.
//   The missions finished before the connection stand in the git log and under the Finished missions
//   row alone.
// - **What is posted.** One description per mission: its title in bold, its path, the day it was
//   finished, and the summary its finish commit's body holds beneath the title, as `missions.py
//   summary <path>` prints it, its own Markdown kept, a summary longer than one message continued in
//   the next as a goal is (`messageParts` in `discordMessages.ts`). The last part carries **Capture
//   principles**, whose click starts what a finished mission's window's button starts, on the
//   variant remembered once per project (`capturePrinciples` in `startPageAction`, `pane.ts`). Its
//   key is drawn for the mission and the channel alone, so it stays resolved for as long as the
//   bridge keeps the description, whatever variant is picked. Each part's id is kept the moment it is
//   posted (`rememberFinishedPost` in `discordStore.ts`), beside the id of the mission's channel it was
//   posted for, so a description refused part way is continued from the part refused at the next
//   keeping and never posted twice. The description allows no mention and is posted silently.
// - **What is removed.** The mission's channel, with every thread in it, once every part of its
//   description stands, and never before: a refused post leaves the channel standing, told as a
//   refusal for the mission, and the next keeping tries again. A removal Discord answers is gone
//   already counts as done; any other refusal is told and the removal alone tried again. Once the
//   channel is gone its id, its messages', its stages', and its cards' are forgotten
//   (`forgetMissionChannel`), so a later keeping finds nothing to do for it.
// - **The channel gone.** A post into `finished-missions` Discord answers is gone (404) shows the
//   channel gone: it is made again in the category (`remakeStandingChannel` in `discordSetup.ts`),
//   its new id kept, and the description posted whole into it, through the request layer's repair
//   view, before the mission's channel is removed.

import type { WorkspaceStorage } from './assignmentStores';
import { buttonRows } from './discordButtons';
import type { ChannelRefusal } from './discordChannels';
import { type ActionButton, buttonKey } from './discordInteractions';
import { escapeMarkdown, messageParts } from './discordMessages';
import type { DiscordRest } from './discordRest';
import { remakeStandingChannel } from './discordSetup';
import { FINISHED_MISSIONS_CHANNEL } from './discordStanding';
import { type BridgeState, type FinishedPost, finishedPost, forgetMissionChannel, rememberFinishedPost, storedBridgeState } from './discordStore';
import type { PageAction } from './pane';

/** The label of the button a finished mission's description carries, as a finished mission's window's. */
export const CAPTURE_LABEL = 'Capture principles';

/** The line a description holds where its finish commit's body holds no summary beneath the title. */
export const NO_SUMMARY = 'No summary is written.';

/** The moment Discord's ids count from, 2015-01-01 UTC, in milliseconds. */
export const DISCORD_EPOCH = 1420070400000n;

/** One mission listed finished, with what its description shows. */
export interface FinishedRecord {
  /** The mission path, with its trailing slash. */
  path: string;
  /** The title the finish commit's body opens with, `-` when it holds none. */
  title: string;
  /** The finish commit's author date, as YYYY-MM-DD. */
  date: string;
  /** The finish commit's body beneath the title, its bullets. */
  summary: string;
}

/** What one keeping of the finished missions is handed. */
export interface FinishesInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** The paths of the missions the live read lists. */
  live: readonly string[];
  /** The paths of the missions a run is going for, whose channels are left until it ends. */
  busy?: ReadonlySet<string>;
  /** Reads which of the missions `gone` are listed finished, each with its description; undefined when the read failed. */
  read: (gone: readonly string[]) => Promise<readonly FinishedRecord[] | undefined>;
}

/** What one keeping of the finished missions did: the missions whose channel it removed, and the refusals it met. */
export interface FinishesOutcome {
  removed: string[];
  refused: ChannelRefusal[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The **Capture principles** button the description of the finished mission at `mission` carries. */
export function finishedCaptureButton(mission: string): ActionButton {
  const action: PageAction = { kind: 'capturePrinciples', mission };
  return { key: buttonKey(action, { message: 'finished-missions' }), label: CAPTURE_LABEL, action };
}

/** The **Capture principles** buttons of every description the bridge keeps whole in `finished-missions`. */
export function finishedCaptureButtons(state: BridgeState): ActionButton[] {
  return Object.entries(state.finishedPosts ?? {})
    .filter(([, post]) => post.complete === true)
    .map(([mission]) => finishedCaptureButton(mission));
}

/** The title of `record`, or its path where its finish commit holds none. */
export function finishedTitle(record: FinishedRecord): string {
  return record.title === '-' || record.title.trim() === '' ? record.path : record.title;
}

/** The description of `record`: its title in bold, its path, the day it was finished, and its summary. */
export function finishedDescription(record: FinishedRecord): string {
  const summary = record.summary.trim() === '' ? NO_SUMMARY : record.summary.trim();
  return `**${escapeMarkdown(finishedTitle(record))}**\n${escapeMarkdown(record.path)}\nFinished on ${record.date}.\n\n${summary}`;
}

/** The description of `record` as messages, continued where it passes one message. */
export function finishedParts(record: FinishedRecord): string[] {
  return messageParts(finishedDescription(record));
}

/** The day, YYYY-MM-DD in UTC, Discord made what the id `id` names. */
export function madeOn(id: string): string {
  return new Date(Number((BigInt(id) >> 22n) + DISCORD_EPOCH)).toISOString().slice(0, 10);
}

/** Whether a finish made on `date` was made no earlier than the day before the channel `channelId` was, the slack the author's own time zone takes. */
export function finishedSince(date: string, channelId: string): boolean {
  const made = new Date(`${madeOn(channelId)}T00:00:00Z`);
  made.setUTCDate(made.getUTCDate() - 1);
  return date >= made.toISOString().slice(0, 10);
}

/**
 * Posts every part of `record`'s description not yet standing into the `finished-missions` channel
 * `target`, for the mission's channel `channel`, keeping each part's id as it is posted; answers
 * whether the whole description stands, a refusal pushed onto `refused` otherwise, or `gone` where a
 * post found the channel `target` gone (404), told as no refusal.
 */
async function postDescription(input: FinishesInput, record: FinishedRecord, channel: string, target: string, refused: string[]): Promise<boolean | 'gone'> {
  const kept = finishedPost(storedBridgeState(input.workspaceState), record.path);
  let post: FinishedPost = kept !== undefined && kept.for === channel && kept.channel === target ? kept : { for: channel, channel: target, messages: [] };
  if (post.complete === true) {
    return true;
  }
  const parts = finishedParts(record);
  for (let index = post.messages.length; index < parts.length; index++) {
    const last = index === parts.length - 1;
    const what =
      parts.length > 1
        ? `part ${index + 1} of the description of the finished mission ${record.path} into finished-missions`
        : `the description of the finished mission ${record.path} into finished-missions`;
    const body = {
      content: parts[index],
      allowed_mentions: { parse: [] },
      ...(last ? { components: buttonRows([finishedCaptureButton(record.path)]) } : {}),
    };
    const posted = await input.rest.post(`/channels/${target}/messages`, body, `post ${what}`);
    if (!posted.ok) {
      if (posted.refusal.missing) {
        return 'gone';
      }
      refused.push(posted.refusal.text);
      return false;
    }
    const id = isRecord(posted.data) && typeof posted.data.id === 'string' ? posted.data.id : undefined;
    if (id === undefined) {
      refused.push(`Discord gave no message for ${what}.`);
      return false;
    }
    post = { ...post, messages: [...post.messages, id] };
    await rememberFinishedPost(input.workspaceState, record.path, last ? { ...post, complete: true } : post);
  }
  if (post.messages.length >= parts.length) {
    await rememberFinishedPost(input.workspaceState, record.path, { ...post, complete: true });
  }
  return true;
}

/**
 * For each mission whose channel the bridge keeps, gone from the live read with no run going, listed
 * finished, and finished since its channel was made, posts its description into `finished-missions`
 * and then removes its channel, forgetting its ids, as the module's header states; nothing while no
 * `finished-missions` channel is remembered.
 */
export async function keepFinishedMissions(input: FinishesInput): Promise<FinishesOutcome> {
  const outcome: FinishesOutcome = { removed: [], refused: [] };
  const state = storedBridgeState(input.workspaceState);
  let target = state.finishedMissionsChannelId;
  if (target === undefined) {
    return outcome;
  }
  const live = new Set(input.live);
  const gone = Object.keys(state.missionChannels).filter((mission) => !live.has(mission) && !(input.busy?.has(mission) ?? false));
  if (gone.length === 0) {
    return outcome;
  }
  const records = await input.read(gone);
  if (records === undefined) {
    return outcome;
  }
  for (const mission of gone) {
    const record = records.find((each) => each.path === mission);
    const channel = state.missionChannels[mission];
    if (record === undefined || !finishedSince(record.date, channel)) {
      continue;
    }
    const refused: string[] = [];
    let posted = await postDescription(input, record, channel, target, refused);
    if (posted === 'gone') {
      const remade = await remakeStandingChannel(input.rest, input.workspaceState, FINISHED_MISSIONS_CHANNEL);
      if (remade.ok) {
        target = remade.id;
        posted = await postDescription({ ...input, rest: input.rest.forRepair() }, record, channel, target, refused);
      } else if (remade.text !== undefined) {
        refused.push(remade.text);
      }
    }
    if (posted !== true) {
      outcome.refused.push(...refused.map((text) => ({ mission, text })));
      continue;
    }
    const removed = await input.rest.remove(`/channels/${channel}`, `remove the channel of the finished mission ${mission}`);
    if (!removed.ok && !removed.refusal.missing) {
      outcome.refused.push({ mission, text: removed.refusal.text });
      continue;
    }
    await forgetMissionChannel(input.workspaceState, mission);
    outcome.removed.push(mission);
  }
  return outcome;
}
