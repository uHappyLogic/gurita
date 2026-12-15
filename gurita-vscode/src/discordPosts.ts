// The post each live mission keeps in `active-missions`, the forum of a connected project's Discord
// category, importing nothing from `vscode`. A keeping is handed every live mission's face, its
// status (`discordStatus.ts`) and its goal (`discordGoal.ts`) as its caller composed them, and
// leaves one post per mission:
//
// - **A post is named by the mission's title**, cut to Discord's 100 characters, and never renamed:
//   no request here but the one that starts a post carries a name. Its first message is the
//   bridge's, holding the status text and the goal embed, with no mention and Discord's silent flag
//   (`silentBody` in `discordRest.ts`), whatever made the post, and it is archived after a week of
//   quiet. The bridge writes nothing beneath the first message and adds nobody to the post.
// - **The first message is edited in place, and only where it changed**: the store holds what each
//   was last drawn with (`MissionPost` in `discordStore.ts`), so a re-read or a window opened again
//   that finds nothing new sends nothing. A keeping made for **Set up Discord** edits each afresh,
//   which is what finds a post or a message somebody deleted while its mission stood still. While
//   `requirements.md` does not read, the goal is left as last drawn.
// - **The tag is set only when the mission's state changes**, in a request of its own, before the
//   message is edited. A tag changed by hand so stands until the next change of state writes over it.
// - **A post found archived** refuses both writes. It is reopened in the request that changes its
//   tag, or, where its state did not change, in one leaving its tags as they are, and its message is
//   edited after it.
// - **A mission gone from the live missions without a finish** keeps its post, open and under the
//   tag `not checked out`, its message saying so (`absentStatus`) above the goal last drawn. It is
//   known by its path, so when it returns the same post is drawn again with its real state. A mission
//   its caller names as finished is left as it stands, its post being the finish's to remove, and a
//   mission never kept gets no post for being gone.
// - **A post gone whole or left without its first message**, a write to it answered 404, is repaired
//   the one way: what is left of it is removed, with whatever people wrote in it, and the mission
//   gets a new post, whose id replaces the old in the store. The repair goes out through the request
//   layer's repair view. A post that cannot be removed is kept, so no mission ever has two, and the
//   next keeping tries again.
// - **The forum gone**, a post into it answered 404, is made again (`remakeStanding` in
//   `discordStanding.ts`). A post is kept with the forum it was made in, so every post of a forum the
//   bridge no longer holds is known gone with it, and the keeping that remade the forum goes over
//   the missions once more and makes each a post in the new one.
//
// Every other refusal is answered for its mission, nothing retried: what was refused is not
// remembered as done, so the next keeping sends it again. Which refusals to tell is the caller's.
// `keepAllPosts` in `discordFinishedPosts.ts` runs the finishes and this as one keeping, and
// `discordLayout.ts` has one made at a time, so no two keepings make a post for one mission.
//
// **An idea's post** in `development-ideas` (`discordIdeaPosts.ts`) is made, edited, tagged, reopened,
// and repaired by the same pass (`PostPass`, run by `keepForumPosts`), the two told apart by their
// `PostKind`. What its message says, and what becomes of it once its idea is gone, is that module's.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordReply, DiscordRest } from './discordRest';
import { STATE_COLOURS, type WholeGoal, describedEmbed, goalDescription } from './discordGoal';
import { ACTIVE_MISSIONS_CHANNEL, ARCHIVE_MINUTES, type StandingName, remakeStanding } from './discordStanding';
import { type MissionStatus, absentStatus } from './discordStatus';
import { type BridgeState, type KeptPost, type MissionState, missionPost, rememberMissionPost, storedBridgeState } from './discordStore';

/** The longest name Discord takes for a post. */
export const POST_NAME_LIMIT = 100;

/** What a live mission's post shows. */
export interface PostFace {
  /** The mission's path, as `missions.py live` prints it. */
  path: string;
  title: string;
  /** Its one state and its status message's text (`missionStatus`). */
  status: MissionStatus;
  /** Its goal and where the whole of it is read, left out while `requirements.md` does not read. */
  goal?: { text: string; whole: WholeGoal };
}

/** What one keeping is handed. */
export interface PostsInput extends PostsKeeping {
  /** Every live mission's face, in the read's order: a mission kept and not among them is gone. */
  live: readonly PostFace[];
  /** The gone missions that left by their finish, by path, whose posts are left as they stand (`keepFinishedPosts` in `discordFinishedPosts.ts`). */
  finished?: ReadonlySet<string>;
}

/** A request refused in keeping a mission's post, by the mission's path and the refusal's line. */
export interface PostRefusal {
  mission: string;
  text: string;
}

/** What the posts of one forum are for, its missions or its ideas, and where they are kept. */
export interface PostKind<State extends string> {
  /** What a post is for, as a request's line names it. */
  noun: 'mission' | 'idea';
  /** The forum they stand in, by its name and, as the store holds it, its id. */
  channel: StandingName;
  forum: (state: BridgeState) => string | undefined;
  /** The id of the forum's tag for a state, as the store holds it. */
  tag: (state: BridgeState, shown: State) => string | undefined;
  /** The post kept for a path, and what remembers one or, given undefined, forgets it. */
  held: (state: BridgeState, path: string) => KeptPost<State> | undefined;
  remember: (workspaceState: WorkspaceStorage, path: string, post: KeptPost<State> | undefined) => Promise<unknown>;
}

/**
 * What one post is drawn with: the state its tag shows, left out where none could be told, which
 * leaves the tag as it stands, its first message's content, its embed's colour, and its embed's
 * description, none while no goal was ever read.
 */
export interface Drawing<State extends string> {
  name: string;
  state?: State;
  content: string;
  colour: number;
  goal?: string;
}

/** A request refused in keeping a post, by the path of what the post is for and the refusal's line. */
export interface PathRefusal {
  path: string;
  text: string;
}

/** The name the post of the mission or the idea titled `title` at `path` is given: its title, cut to Discord's limit, or its path where the title is blank. */
export function postName(title: string, path: string): string {
  return Array.from(title.trim() === '' ? path : title.trim()).slice(0, POST_NAME_LIMIT).join('');
}

/** The first message's body: the status text and the goal embed, no mention allowed; without a goal no embed is named, so an edit leaves the one standing. */
function firstMessage(drawing: Drawing<string>): Record<string, unknown> {
  return {
    content: drawing.content,
    ...(drawing.goal === undefined ? {} : { embeds: [describedEmbed(drawing.goal, drawing.colour)] }),
    allowed_mentions: { parse: [] },
  };
}

function idOf(data: unknown): string | undefined {
  const id = typeof data === 'object' && data !== null ? (data as { id?: unknown }).id : undefined;
  return typeof id === 'string' ? id : undefined;
}

/** What a keeping of one forum's posts sends through and remembers in. */
export interface PostsKeeping {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** Whether the keeping is the one **Set up Discord** makes, which edits every first message afresh. */
  atSetup?: boolean;
}

/** One keeping over every post of one kind, with the forum they are made in. */
export class PostPass<State extends string> {
  readonly refusals: PathRefusal[] = [];
  /** Whether the forum was found gone and made again. */
  remade = false;

  constructor(
    private readonly input: PostsKeeping,
    private readonly kind: PostKind<State>,
    private forum: string,
    private readonly atSetup: boolean,
  ) {}

  /** The post kept for `path`, undefined while none is. */
  held(path: string): KeptPost<State> | undefined {
    return this.kind.held(storedBridgeState(this.input.workspaceState), path);
  }

  private async remember(path: string, post: KeptPost<State> | undefined): Promise<void> {
    await this.kind.remember(this.input.workspaceState, path, post);
  }

  /** The words `what` of a request's line, followed by what the post at `path` is for. */
  private of(what: string, path: string): string {
    return `${what} of the ${this.kind.noun} ${path}`;
  }

  private refuse(path: string, text: string): void {
    this.refusals.push({ path, text });
  }

  /** The tag of the state `state` as a post's tags, undefined where no state is told or the forum's tag for it is not known. */
  private tags(state: State | undefined): string[] | undefined {
    const id = state === undefined ? undefined : this.kind.tag(storedBridgeState(this.input.workspaceState), state);
    return id === undefined ? undefined : [id];
  }

  /** Keeps the post of the mission or the idea at `path` drawn as `drawing`, made where none stands in the forum, and repaired where it is found gone. */
  async keep(path: string, drawing: Drawing<State>): Promise<void> {
    const post = this.held(path);
    if (post === undefined || post.forum !== this.forum) {
      await this.start(this.input.rest, path, drawing);
      return;
    }
    if ((await this.draw(path, post, drawing)) === 'gone') {
      await this.repair(path, post.id, drawing);
    }
  }

  /** Removes the post kept for `path` with whatever people wrote in it, and forgets it; one refused is kept, for the next keeping to remove. */
  async drop(path: string): Promise<void> {
    const post = this.held(path);
    if (post === undefined) {
      return;
    }
    const removed = await this.input.rest.removePost(post.id, this.of('remove the post', path));
    if (!removed.ok && !removed.refusal.missing) {
      this.refuse(path, removed.refusal.text);
      return;
    }
    await this.remember(path, undefined);
  }

  /** Sets the tag and edits the first message of the post `kept`, each only where it changed, reopening the post where it is archived, and answers whether either was found gone. */
  private async draw(path: string, kept: KeptPost<State>, drawing: Drawing<State>): Promise<'kept' | 'gone'> {
    const { rest } = this.input;
    let post = kept;
    const tags = post.state === drawing.state ? undefined : this.tags(drawing.state);
    if (tags !== undefined) {
      let set: DiscordReply = await rest.setTags(post.id, tags, this.of('tag the post', path));
      if (!set.ok && set.refusal.archived) {
        set = await this.reopen(path, post.id, tags);
      }
      if (!set.ok && set.refusal.missing) {
        return 'gone';
      }
      const { state: _, ...untagged } = post;
      post = set.ok ? { ...post, state: drawing.state } : untagged;
      await this.remember(path, post);
      if (!set.ok) {
        this.refuse(path, set.refusal.text);
      }
    }
    if (!this.atSetup && post.content === drawing.content && post.goal === drawing.goal) {
      return 'kept';
    }
    const edit = (): Promise<DiscordReply> => rest.editFirstMessage(post.id, firstMessage(drawing), this.of('edit the status message', path));
    let edited = await edit();
    if (!edited.ok && edited.refusal.archived) {
      // Archived with its tag standing: reopened with its tags left as they are.
      const reopened = await this.reopen(path, post.id, undefined);
      edited = reopened.ok ? await edit() : reopened;
    }
    if (!edited.ok && edited.refusal.missing) {
      return 'gone';
    }
    if (edited.ok) {
      await this.remember(path, { ...post, content: drawing.content, ...(drawing.goal === undefined ? {} : { goal: drawing.goal }) });
      return 'kept';
    }
    this.refuse(path, edited.refusal.text);
    const { content: _, ...undrawn } = post;
    await this.remember(path, undrawn);
    return 'kept';
  }

  private reopen(path: string, id: string, tags: string[] | undefined): Promise<DiscordReply> {
    return this.input.rest.reopenPost(id, tags, this.of('reopen the post', path));
  }

  /** Removes what is left of the post `post`, found gone or without its first message, and makes a new one in its place. */
  private async repair(path: string, id: string, drawing: Drawing<State>): Promise<void> {
    const rest = this.input.rest.forRepair();
    const removed = await rest.removePost(id, this.of('remove what is left of the post', path));
    if (!removed.ok && !removed.refusal.missing) {
      this.refuse(path, removed.refusal.text);
      const kept = this.held(path);
      if (kept !== undefined) {
        delete kept.content;
        await this.remember(path, kept);
      }
      return;
    }
    // Forgotten before the new one is asked for: were that refused, the next keeping makes it.
    await this.remember(path, undefined);
    await this.start(rest, path, drawing);
  }

  /** Makes the mission or the idea at `path` a post drawn as `drawing` through `rest`, the forum made again first where it is found gone. */
  private async start(rest: DiscordRest, path: string, drawing: Drawing<State>): Promise<void> {
    const post = (layer: DiscordRest): Promise<DiscordReply> =>
      layer.startPost(
        this.forum,
        { name: drawing.name, message: firstMessage(drawing), tags: this.tags(drawing.state) ?? [], archiveMinutes: ARCHIVE_MINUTES },
        this.of('make the post', path),
      );
    let started = await post(rest);
    if (!started.ok && started.refusal.missing && !this.remade) {
      const forum = await remakeStanding(rest, this.input.workspaceState, this.kind.channel);
      const held = this.kind.forum(storedBridgeState(this.input.workspaceState));
      if (held !== undefined && held !== this.forum) {
        // Remembered even where one of its tags was refused, so it is the forum from here on.
        this.forum = held;
        this.remade = true;
        started = await post(rest.forRepair());
      }
      if (!forum.ok && forum.text !== undefined) {
        this.refuse(path, forum.text);
        if (!this.remade) {
          return;
        }
      }
    }
    if (!started.ok) {
      this.refuse(path, started.refusal.text);
      return;
    }
    const id = idOf(started.data);
    if (id === undefined) {
      this.refuse(path, `Discord gave no post for the ${this.kind.noun} ${path}.`);
      return;
    }
    await this.remember(path, {
      id,
      forum: this.forum,
      name: drawing.name,
      ...(this.tags(drawing.state) === undefined ? {} : { state: drawing.state }),
      content: drawing.content,
      ...(drawing.goal === undefined ? {} : { goal: drawing.goal }),
    });
  }
}

/**
 * Keeps the posts of the kind `kind` by one pass `over` every one of them, and by a second where the
 * first found the forum gone and made it again, answering with every refusal met that left something
 * undone. A project whose forum is not remembered gets nothing sent.
 */
export async function keepForumPosts<State extends string>(input: PostsKeeping, kind: PostKind<State>, over: (pass: PostPass<State>) => Promise<void>): Promise<PathRefusal[]> {
  const forum = (): string | undefined => kind.forum(storedBridgeState(input.workspaceState));
  const first = forum();
  if (first === undefined) {
    return [];
  }
  const pass = new PostPass(input, kind, first, input.atSetup === true);
  await over(pass);
  const second = forum();
  if (!pass.remade || second === undefined) {
    return pass.refusals;
  }
  // What was gone over before the forum was found gone has its posts in the old one.
  const again = new PostPass(input, kind, second, false);
  await over(again);
  const met = new Set(again.refusals.map((each) => JSON.stringify(each)));
  return [...pass.refusals.filter((each) => !met.has(JSON.stringify(each))), ...again.refusals];
}

/** The missions' posts, in `active-missions`. */
const MISSION_POSTS: PostKind<MissionState> = {
  noun: 'mission',
  channel: ACTIVE_MISSIONS_CHANNEL,
  forum: (state) => state.activeMissionsChannelId,
  tag: (state, shown) => state.stateTags?.[shown],
  held: missionPost,
  remember: rememberMissionPost,
};

/**
 * Keeps one post per mission of `input` in `active-missions`, every live mission's in the read's
 * order and then every one's kept and gone without a finish, as the module's header states,
 * answering with every refusal met that left something undone. A project whose forum is not
 * remembered gets nothing sent.
 */
export async function keepMissionPosts(input: PostsInput): Promise<PostRefusal[]> {
  const live = new Set(input.live.map((face) => face.path));
  const refused = await keepForumPosts(input, MISSION_POSTS, async (pass) => {
    for (const face of input.live) {
      const { state, text } = face.status;
      const goal = face.goal === undefined ? pass.held(face.path)?.goal : goalDescription(face.goal.text, face.goal.whole);
      await pass.keep(face.path, { name: postName(face.title, face.path), state, content: text, colour: STATE_COLOURS[state], ...(goal === undefined ? {} : { goal }) });
    }
    for (const [path, post] of Object.entries(storedBridgeState(input.workspaceState).missionPosts ?? {})) {
      if (live.has(path) || input.finished?.has(path)) {
        continue;
      }
      const { state, text } = absentStatus();
      await pass.keep(path, { name: post.name, state, content: text, colour: STATE_COLOURS[state], ...(post.goal === undefined ? {} : { goal: post.goal }) });
    }
  });
  return refused.map(({ path, text }) => ({ mission: path, text }));
}
