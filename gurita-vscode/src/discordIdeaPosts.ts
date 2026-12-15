// The post each idea keeps in `development-ideas`, the ideas' forum of a connected project's Discord
// category, importing nothing from `vscode`. A keeping is handed the project's ideas as the session's
// live read holds them (`ideas.ts`) and leaves one post per idea, made, edited in place, tagged,
// reopened, and repaired as a mission's is, by the same pass (`PostPass` in `discordPosts.ts`). What
// is the ideas' own:
//
// - **The state its tag shows** (`ideaDocumentState`) is read from the idea's document alone: handed
//   over where the handover mark stands, else whether an open question stands. While the open
//   questions do not read it is not known, and the tag is left as last set, a post made meanwhile
//   carrying none.
// - **The status text** (`ideaStatusText`) opens with that state in words, those of the tag
//   (`IDEA_TAG_NAMES` in `discordStanding.ts`) set in bold, saying beside it whether git holds a
//   review of the idea, as its side-bar row does, or, once handed over, naming the mission by the
//   path the handover mark holds. Beneath it stands the number of open questions, then one line per
//   interactive session open on the idea, holding its way in (`sessionText` in `discordRunFacts.ts`),
//   gone once the session is left. It names no question, and an idea has no step and no task to show,
//   nor does its post say that a run goes or how one ended.
// - **The goal** stands beneath in an embed, as a mission's does, the line under it leading to the
//   idea's `idea.md`. While the goal does not read it is left as last drawn.
// - **The handover** changes the state for good, so it is one tag and one edit of the bridge's own
//   first message, after which nothing the post shows changes any more but the way to `idea.md`, and
//   the way into the session of the promotion itself where that run is an interactive one.
//   Nothing people wrote beneath is touched, and an idea handed over before its post is made gets it
//   in that form from the start.
// - **An idea gone** from the ideas read has its post removed with whatever people wrote in it. Why it
//   is gone, a mission's finish, a deletion, or a branch switch, is not asked and no git log is read
//   for it, so no post stands for an idea that is not checked out, and one that returns gets a new
//   post. A removal refused is tried again by the next keeping. While the ideas do not read, the
//   caller makes no keeping of them, since none is then known to be gone.

import type { Idea } from './ideas';
import type { IdeaDocument } from './ideaDocument';
import { IDEA_STATE_COLOURS, type WholeGoal, cutWords, goalDescription } from './discordGoal';
import { escapeMarkdown } from './discordMarkdown';
import { type PostKind, type PostsKeeping, keepForumPosts, postName } from './discordPosts';
import type { OpenSession, RunFacts } from './discordRunFacts';
import { DEVELOPMENT_IDEAS_CHANNEL, IDEA_TAG_NAMES } from './discordStanding';
import { type IdeaDocumentState, ideaPost, rememberIdeaPost, storedBridgeState } from './discordStore';

/** The colour of the embed's bar while the idea's state was never read. */
const UNREAD_COLOUR = 0x99aab5;
/** The most characters of the cause the open questions did not read for that a status text holds. */
const CAUSE_CAP = 300;

/** What one idea's run leaves to be drawn: whether its last run stopped with its terminal still open, and what is held of its run (`MissionRuns.facts`). */
export interface IdeaRun {
  stopped: boolean;
  facts: RunFacts;
}

/** The project's ideas, as one keeping draws them. */
export interface IdeaPostsInput extends PostsKeeping {
  /** Every idea of the project: one kept and not among them is gone. */
  ideas: readonly Idea[];
  /** Where the whole goal of the idea at `idea`, its `idea.md`, is read (`readWholeFile`). */
  whole: (idea: string) => Promise<WholeGoal>;
  /** The run of each idea that has one to draw, by the idea's path. */
  runs?: ReadonlyMap<string, IdeaRun>;
}

/** A request refused in keeping an idea's post, by the idea's path and the refusal's line. */
export interface IdeaRefusal {
  idea: string;
  text: string;
}

/** The one state the document `document` is in, undefined while its open questions do not read and it was not handed over. */
export function ideaDocumentState(document: IdeaDocument): IdeaDocumentState | undefined {
  if (document.handover !== undefined) {
    return 'handed-over';
  }
  if (document.questions.state === 'failed') {
    return undefined;
  }
  return document.questions.content.length > 0 ? 'open-questions' : 'no-open-question';
}

/** The status text's opening line: the document's state in words, with its review, or the mission it was handed over as. */
function openingLine(idea: Idea): string {
  const state = ideaDocumentState(idea.document);
  if (state === undefined) {
    return '**State not read**';
  }
  const name = IDEA_TAG_NAMES[state];
  const words = `**${name.charAt(0).toUpperCase()}${name.slice(1)}**`;
  if (state === 'handed-over') {
    const mission = idea.document.handover?.mission;
    return mission === undefined ? `${words} to a mission.` : `${words} as the mission ${escapeMarkdown(mission)}`;
  }
  const review = idea.state.state === 'no-review' ? ', no review recorded' : idea.state.state === 'reviewed' ? ', reviewed' : '';
  return `${words} standing${review}.`;
}

/** The status text of the idea `idea`: its state in words, then the number of its open questions, or why they did not read, then the way into each of `sessions`, those open on it. */
export function ideaStatusText(idea: Idea, sessions: readonly OpenSession[] = []): string {
  const { questions } = idea.document;
  const count = questions.state === 'read' ? `${questions.content.length}` : `not read (${escapeMarkdown(cutWords(questions.message, CAUSE_CAP))})`;
  return [openingLine(idea), `Open questions: ${count}`, ...sessions.map((open) => open.text)].join('\n');
}

/** The ideas' posts, in `development-ideas`. */
const IDEA_POSTS: PostKind<IdeaDocumentState> = {
  noun: 'idea',
  channel: DEVELOPMENT_IDEAS_CHANNEL,
  forum: (state) => state.developmentIdeasChannelId,
  tag: (state, shown) => state.ideaTags?.[shown],
  held: ideaPost,
  remember: rememberIdeaPost,
};

/**
 * Removes the post of every idea kept and gone and keeps one post per idea of `input` in
 * `development-ideas`, as the module's header states, answering with every refusal met that left
 * something undone. A project whose forum is not remembered gets nothing sent.
 */
export async function keepIdeaPosts(input: IdeaPostsInput): Promise<IdeaRefusal[]> {
  const listed = new Set(input.ideas.map((idea) => idea.path));
  const wholes = await Promise.all(input.ideas.map((idea) => input.whole(idea.path)));
  const refused = await keepForumPosts(input, IDEA_POSTS, async (pass) => {
    for (const path of Object.keys(storedBridgeState(input.workspaceState).ideaPosts ?? {})) {
      if (!listed.has(path)) {
        await pass.drop(path);
      }
    }
    for (const [index, idea] of input.ideas.entries()) {
      const held = pass.held(idea.path);
      const state = ideaDocumentState(idea.document) ?? held?.state;
      const goal = idea.document.goal.state === 'read' ? goalDescription(idea.document.goal.content, wholes[index]) : held?.goal;
      await pass.keep(idea.path, {
        name: postName(idea.title, idea.path),
        content: ideaStatusText(idea, input.runs?.get(idea.path)?.facts.sessions),
        colour: state === undefined ? UNREAD_COLOUR : IDEA_STATE_COLOURS[state],
        ...(state === undefined ? {} : { state }),
        ...(goal === undefined ? {} : { goal }),
      });
    }
  });
  return refused.map(({ path, text }) => ({ idea: path, text }));
}
