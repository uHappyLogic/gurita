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
// `MissionPostKeeper` runs one keeping at a time, a call made meanwhile waiting for it and then
// running once with the latest values, so no two keepings make a post for one mission.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordReply, DiscordRest } from './discordRest';
import { type WholeGoal, describedEmbed, goalDescription } from './discordGoal';
import { ACTIVE_MISSIONS_CHANNEL, ARCHIVE_MINUTES, remakeStanding } from './discordStanding';
import { type MissionStatus, absentStatus } from './discordStatus';
import { type MissionPost, type MissionState, missionPost, rememberMissionPost, storedBridgeState } from './discordStore';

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
export interface PostsInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** Every live mission's face, in the read's order: a mission kept and not among them is gone. */
  live: readonly PostFace[];
  /** The gone missions that left by their finish, by path, whose posts are left as they stand. */
  finished?: ReadonlySet<string>;
  /** Whether the keeping is the one **Set up Discord** makes, which edits every first message afresh. */
  atSetup?: boolean;
}

/** A request refused in keeping a mission's post, by the mission's path and the refusal's line. */
export interface PostRefusal {
  mission: string;
  text: string;
}

/** What one post is drawn with: the state its tag shows, its first message's content, and its embed's description, none while no goal was ever read. */
interface Drawing {
  name: string;
  state: MissionState;
  content: string;
  goal?: string;
}

/** The name the post of the mission titled `title` at `path` is given: its title, cut to Discord's limit, or its path where the title is blank. */
export function postName(title: string, path: string): string {
  return Array.from(title.trim() === '' ? path : title.trim()).slice(0, POST_NAME_LIMIT).join('');
}

/** The first message's body: the status text and the goal embed, no mention allowed; without a goal no embed is named, so an edit leaves the one standing. */
function firstMessage(drawing: Drawing): Record<string, unknown> {
  return {
    content: drawing.content,
    ...(drawing.goal === undefined ? {} : { embeds: [describedEmbed(drawing.goal, drawing.state)] }),
    allowed_mentions: { parse: [] },
  };
}

function idOf(data: unknown): string | undefined {
  const id = typeof data === 'object' && data !== null ? (data as { id?: unknown }).id : undefined;
  return typeof id === 'string' ? id : undefined;
}

/** One keeping over every mission, with the forum its posts are made in. */
class Pass {
  readonly refusals: PostRefusal[] = [];
  /** Whether the forum was found gone and made again. */
  remade = false;

  constructor(
    private readonly input: PostsInput,
    private forum: string,
    private readonly atSetup: boolean,
  ) {}

  /** Goes over every live mission in the read's order, then over every mission kept and gone without a finish. */
  async run(): Promise<void> {
    const live = new Set(this.input.live.map((face) => face.path));
    for (const face of this.input.live) {
      const drawing: Drawing = { name: postName(face.title, face.path), state: face.status.state, content: face.status.text };
      const goal = face.goal === undefined ? this.held(face.path)?.goal : goalDescription(face.goal.text, face.goal.whole);
      await this.keep(face.path, goal === undefined ? drawing : { ...drawing, goal });
    }
    for (const [path, post] of Object.entries(storedBridgeState(this.input.workspaceState).missionPosts ?? {})) {
      if (live.has(path) || this.input.finished?.has(path)) {
        continue;
      }
      const { state, text } = absentStatus();
      await this.keep(path, { name: post.name, state, content: text, ...(post.goal === undefined ? {} : { goal: post.goal }) });
    }
  }

  private held(path: string): MissionPost | undefined {
    return missionPost(storedBridgeState(this.input.workspaceState), path);
  }

  private async remember(path: string, post: MissionPost | undefined): Promise<void> {
    await rememberMissionPost(this.input.workspaceState, path, post);
  }

  private refuse(path: string, text: string): void {
    this.refusals.push({ mission: path, text });
  }

  /** The tag of the state `state` as a post's tags, undefined where the forum's tag for it is not known. */
  private tags(state: MissionState): string[] | undefined {
    const id = storedBridgeState(this.input.workspaceState).stateTags?.[state];
    return id === undefined ? undefined : [id];
  }

  /** Keeps the post of the mission at `path` drawn as `drawing`, made where none stands in the forum, and repaired where it is found gone. */
  private async keep(path: string, drawing: Drawing): Promise<void> {
    const post = this.held(path);
    if (post === undefined || post.forum !== this.forum) {
      await this.start(this.input.rest, path, drawing);
      return;
    }
    if ((await this.draw(path, post, drawing)) === 'gone') {
      await this.repair(path, post.id, drawing);
    }
  }

  /** Sets the tag and edits the first message of the post `kept`, each only where it changed, reopening the post where it is archived, and answers whether either was found gone. */
  private async draw(path: string, kept: MissionPost, drawing: Drawing): Promise<'kept' | 'gone'> {
    const { rest } = this.input;
    let post = kept;
    const tags = post.state === drawing.state ? undefined : this.tags(drawing.state);
    if (tags !== undefined) {
      let set: DiscordReply = await rest.setTags(post.id, tags, `tag the post of the mission ${path}`);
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
    const edit = (): Promise<DiscordReply> => rest.editFirstMessage(post.id, firstMessage(drawing), `edit the status message of the mission ${path}`);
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
    return this.input.rest.reopenPost(id, tags, `reopen the post of the mission ${path}`);
  }

  /** Removes what is left of the post `post`, found gone or without its first message, and makes the mission a new one. */
  private async repair(path: string, id: string, drawing: Drawing): Promise<void> {
    const rest = this.input.rest.forRepair();
    const removed = await rest.removePost(id, `remove what is left of the post of the mission ${path}`);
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

  /** Makes the mission at `path` a post drawn as `drawing` through `rest`, the forum made again first where it is found gone. */
  private async start(rest: DiscordRest, path: string, drawing: Drawing): Promise<void> {
    const post = (layer: DiscordRest): Promise<DiscordReply> =>
      layer.startPost(
        this.forum,
        { name: drawing.name, message: firstMessage(drawing), tags: this.tags(drawing.state) ?? [], archiveMinutes: ARCHIVE_MINUTES },
        `make the post of the mission ${path}`,
      );
    let started = await post(rest);
    if (!started.ok && started.refusal.missing && !this.remade) {
      const forum = await remakeStanding(rest, this.input.workspaceState, ACTIVE_MISSIONS_CHANNEL);
      const held = storedBridgeState(this.input.workspaceState).activeMissionsChannelId;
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
      this.refuse(path, `Discord gave no post for the mission ${path}.`);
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
 * Keeps one post per mission of `input` in `active-missions`, as the module's header states,
 * answering with every refusal met that left something undone. A project whose forum is not
 * remembered gets nothing sent.
 */
export async function keepMissionPosts(input: PostsInput): Promise<PostRefusal[]> {
  const forum = (): string | undefined => storedBridgeState(input.workspaceState).activeMissionsChannelId;
  const first = forum();
  if (first === undefined) {
    return [];
  }
  const pass = new Pass(input, first, input.atSetup === true);
  await pass.run();
  const second = forum();
  if (!pass.remade || second === undefined) {
    return pass.refusals;
  }
  // The missions gone over before the forum was found gone have their posts in the old one.
  const again = new Pass(input, second, false);
  await again.run();
  const met = new Set(again.refusals.map((each) => JSON.stringify(each)));
  return [...pass.refusals.filter((each) => !met.has(JSON.stringify(each))), ...again.refusals];
}

/** Runs `keepMissionPosts` one keeping at a time. */
export class MissionPostKeeper {
  private running: Promise<unknown> | undefined;
  private next: { input: PostsInput; kept: Promise<PostRefusal[]> } | undefined;

  /**
   * Keeps the posts of `input` once any keeping running has ended, answering with its refusals. The
   * calls made while one runs are one keeping, of the latest input, made as a setup's where any was.
   */
  keep(input: PostsInput): Promise<PostRefusal[]> {
    if (this.next !== undefined) {
      this.next.input = { ...input, atSetup: input.atSetup === true || this.next.input.atSetup === true };
      return this.next.kept;
    }
    if (this.running === undefined) {
      return this.start(input);
    }
    const next: { input: PostsInput; kept: Promise<PostRefusal[]> } = {
      input,
      kept: this.running.then(() => {
        this.next = undefined;
        return this.start(next.input);
      }),
    };
    this.next = next;
    return next.kept;
  }

  private start(input: PostsInput): Promise<PostRefusal[]> {
    const run = keepMissionPosts(input);
    const ended = run.then(
      () => undefined,
      () => undefined,
    );
    this.running = ended;
    void ended.then(() => {
      if (this.running === ended) {
        this.running = undefined;
      }
    });
    return run;
  }
}
