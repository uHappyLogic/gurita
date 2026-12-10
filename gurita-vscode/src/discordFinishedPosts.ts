// What a mission's finish does to its post, importing nothing from `vscode`: the mission gets one
// post in `finished-missions`, the forum of a connected project's Discord category, and its post in
// `active-missions` is removed, with whatever people wrote in it.
//
// - **What tells of a finish.** Only the mission being listed finished, by its `Mission-finish:`
//   commit. The finished missions are read only at a keeping that finds a mission whose post is kept
//   gone from the live read, and nothing is done for one whose run is still going, the finish run
//   itself among them, until that run's end.
// - **Only a mission finished while its post was kept is posted**: one the bridge keeps a post for,
//   which it makes for live missions alone, and whose finish was made no earlier than the day before
//   that post was (`finishedSince`), so an older finish of a path used again
//   is none of the newer mission's. No mission finished before the project was connected is posted.
// - **The post** is named by the mission's title, cut to Discord's limit, and carries no tag. Its
//   first message, made silently and mentioning no one, is one embed holding the finished mission's
//   description, its title, path, day, and summary (`finishedDescription`), cut at the last whole
//   word where it would pass the 4,096 characters an embed's description takes and then ended with
//   `(...)`. It carries no button, and the bridge writes nothing beneath it and never edits it.
// - **The removal comes second**, once the finished post stands and is remembered in the store
//   (`FinishedMissionPost`). A refused post leaves the mission's post standing, and the next keeping
//   tries again. A refused removal alone is tried again, the finished post being known by the
//   mission's post it was made for and never made twice. A post Discord answers is gone already
//   counts as removed.
// - **The forum gone**, a post into it answered 404, is made again (`remakeStanding` in
//   `discordStanding.ts`) and the post made in the new one, through the request layer's repair view.
//
// Every other refusal is answered for its mission. A keeping answers too with the gone missions whose
// posts the mission posts' keeping (`discordPosts.ts`) is to leave as they stand: each listed finished
// and not yet done with, and, where the finished missions did not read, each one gone, since none is
// then known to have left without a finish. `keepAllPosts` runs the two as one keeping, the finishes
// first, and its caller one keeping at a time (`discordLayout.ts`): side by side, a keeping still
// holding a mission as live would make it a post again just after its finish removed it.

import type { WorkspaceStorage } from './assignmentStores';
import { CUT_MARK, cutWords } from './discordGoal';
import { escapeMarkdown } from './discordMarkdown';
import { type PostRefusal, type PostsInput, keepMissionPosts, postName } from './discordPosts';
import type { DiscordReply, DiscordRest } from './discordRest';
import { FINISHED_MISSIONS_CHANNEL, remakeStanding } from './discordStanding';
import { type MissionPost, rememberFinishedMissionPost, rememberMissionPost, storedBridgeState } from './discordStore';

/** The most characters Discord takes in an embed's description. */
export const EMBED_DESCRIPTION_LIMIT = 4096;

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

/** The title of `record`, or its path where its finish commit holds none. */
export function finishedTitle(record: FinishedRecord): string {
  return record.title === '-' || record.title.trim() === '' ? record.path : record.title;
}

/** The description of `record`: its title in bold, its path, the day it was finished, and its summary. */
export function finishedDescription(record: FinishedRecord): string {
  const summary = record.summary.trim() === '' ? NO_SUMMARY : record.summary.trim();
  return `**${escapeMarkdown(finishedTitle(record))}**\n${escapeMarkdown(record.path)}\nFinished on ${record.date}.\n\n${summary}`;
}

/** The day, YYYY-MM-DD in UTC, Discord made what the id `id` names. */
export function madeOn(id: string): string {
  return new Date(Number((BigInt(id) >> 22n) + DISCORD_EPOCH)).toISOString().slice(0, 10);
}

/** Whether a finish made on `date` was made no earlier than the day before the post `post` was, the slack the author's own time zone takes. */
export function finishedSince(date: string, post: string): boolean {
  const made = new Date(`${madeOn(post)}T00:00:00Z`);
  made.setUTCDate(made.getUTCDate() - 1);
  return date >= made.toISOString().slice(0, 10);
}

/** How the finishes are learnt. */
export interface Finishes {
  /** The paths of the missions a run is going for, whose posts are left until it ends. */
  busy?: ReadonlySet<string>;
  /** Reads which of the missions `gone` are listed finished, each with its description; undefined when the read failed. */
  read: (gone: readonly string[]) => Promise<readonly FinishedRecord[] | undefined>;
}

/** What one keeping of the finished posts is handed. */
export interface FinishedPostsInput extends Finishes {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** The paths of the missions the live read lists. */
  live: readonly string[];
}

/** What one keeping of the finished posts came to. */
export interface FinishedPostsOutcome {
  /** The gone missions whose posts in `active-missions` are to be left as they stand. */
  left: Set<string>;
  refused: PostRefusal[];
}

/** The embed description the finished mission `record` is posted with, cut where it would pass Discord's limit. */
export function finishedEmbedText(record: FinishedRecord): string {
  const whole = finishedDescription(record);
  return Array.from(whole).length <= EMBED_DESCRIPTION_LIMIT ? whole : cutWords(whole, EMBED_DESCRIPTION_LIMIT - CUT_MARK.length - 1);
}

/** One keeping over every finish, with the forum the finished posts are made in. */
class Pass {
  readonly refused: PostRefusal[] = [];
  /** Whether the forum was found gone and made again. */
  private remade = false;

  constructor(
    private readonly rest: DiscordRest,
    private readonly workspaceState: WorkspaceStorage,
    private forum: string,
  ) {}

  /** Makes the finished mission `record` its post where none stands for `post`, its post in `active-missions`, and then removes that one, answering whether both are done. */
  async finish(record: FinishedRecord, post: MissionPost): Promise<boolean> {
    const made = (storedBridgeState(this.workspaceState).finishedMissionPosts ?? []).some((each) => each.for === post.id && each.forum === this.forum);
    if (!made && !(await this.make(record, post.id))) {
      return false;
    }
    const removed = await this.rest.removePost(post.id, `remove the post of the finished mission ${record.path}`);
    if (!removed.ok && !removed.refusal.missing) {
      return this.refuse(record.path, removed.refusal.text);
    }
    await rememberMissionPost(this.workspaceState, record.path, undefined);
    return true;
  }

  private refuse(mission: string, text: string): false {
    this.refused.push({ mission, text });
    return false;
  }

  /** Makes the post of `record` in `finished-missions` in place of the post `active`, the forum made again first where it is found gone. */
  private async make(record: FinishedRecord, active: string): Promise<boolean> {
    const what = `make the post of the finished mission ${record.path}`;
    const send = (layer: DiscordRest): Promise<DiscordReply> =>
      layer.startPost(
        this.forum,
        { name: postName(finishedTitle(record), record.path), message: { embeds: [{ description: finishedEmbedText(record) }], allowed_mentions: { parse: [] } } },
        what,
      );
    let started = await send(this.rest);
    if (!started.ok && started.refusal.missing && !this.remade) {
      const forum = await remakeStanding(this.rest, this.workspaceState, FINISHED_MISSIONS_CHANNEL);
      if (!forum.ok) {
        return this.refuse(record.path, forum.text ?? started.refusal.text);
      }
      this.forum = forum.id;
      this.remade = true;
      started = await send(this.rest.forRepair());
    }
    if (!started.ok) {
      return this.refuse(record.path, started.refusal.text);
    }
    const id = (started.data as { id?: unknown } | null | undefined)?.id;
    if (typeof id !== 'string') {
      return this.refuse(record.path, `Discord gave no post for the finished mission ${record.path}.`);
    }
    await rememberFinishedMissionPost(this.workspaceState, { id, forum: this.forum, mission: record.path, for: active });
    return true;
  }
}

/**
 * Makes each mission of `input` finished while its post was kept one post in `finished-missions`
 * and then removes its post from `active-missions`, as the module's header states. A project whose
 * `finished-missions` forum is not remembered gets nothing sent.
 */
export async function keepFinishedPosts(input: FinishedPostsInput): Promise<FinishedPostsOutcome> {
  const state = storedBridgeState(input.workspaceState);
  const live = new Set(input.live);
  const gone = Object.entries(state.missionPosts ?? {}).filter(([mission]) => !live.has(mission));
  if (state.finishedMissionsChannelId === undefined || gone.length === 0) {
    return { left: new Set(), refused: [] };
  }
  const records = await input.read(gone.map(([mission]) => mission));
  if (records === undefined) {
    return { left: new Set(gone.map(([mission]) => mission)), refused: [] };
  }
  const left = new Set<string>();
  const pass = new Pass(input.rest, input.workspaceState, state.finishedMissionsChannelId);
  for (const [mission, post] of gone) {
    const record = records.find((each) => each.path === mission);
    if (record === undefined || !finishedSince(record.date, post.id)) {
      continue;
    }
    if (input.busy?.has(mission) === true || !(await pass.finish(record, post))) {
      left.add(mission);
    }
  }
  return { left, refused: pass.refused };
}

/** What one keeping of every mission's post is handed: the live missions' faces and how the finishes are learnt. */
export interface AllPostsInput extends Omit<PostsInput, 'finished'> {
  finishes: Finishes;
}

/** Keeps the finishes (`keepFinishedPosts`) and then every other mission's post (`keepMissionPosts`), answering with every refusal met. */
export async function keepAllPosts(input: AllPostsInput): Promise<PostRefusal[]> {
  const { finishes, ...posts } = input;
  const finished = await keepFinishedPosts({ rest: input.rest, workspaceState: input.workspaceState, live: input.live.map((face) => face.path), ...finishes });
  return [...finished.refused, ...(await keepMissionPosts({ ...posts, finished: finished.left }))];
}
