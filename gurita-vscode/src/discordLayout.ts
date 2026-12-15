// One keeping of everything the Discord bridge has standing for a project's missions and ideas,
// importing nothing from `vscode`: the waits of `needs-you` (`discordInbox.ts`), the posts of the
// missions finished since (`discordFinishedPosts.ts`), the post of every live mission
// (`discordPosts.ts`), and the post of every idea (`discordIdeaPosts.ts`), all drawn from the one
// snapshot of them its caller hands it, so the inbox and a mission's post never disagree. An idea's
// wait (`ideaWait`) stands for a listed idea alone. While the ideas do not read, none is known to be
// gone, so the wait of each stopped run stands, the idea named as its post is or, with none, by its path.
//
// The inbox is kept first: it is the one place anybody is notified, and it needs nothing beyond the
// snapshot, while a post's counts and its goal's link are read from git and the tasks' record here,
// once the inbox is kept. Because those reads take as long as they take, a keeping reads and sends as
// one piece: its caller runs one at a time (`SerialKeeper` in `discordKeeping.ts`), so no reading made
// earlier is ever drawn over a later one, no two keepings post one wait or make one mission's post
// twice, and none draws a mission as live just after its finish removed its post.

import type { WorkspaceStorage } from './assignmentStores';
import { type Finishes, keepAllPosts } from './discordFinishedPosts';
import type { WholeGoal } from './discordGoal';
import { type IdeaPostsInput, type IdeaRefusal, type IdeaRun, keepIdeaPosts } from './discordIdeaPosts';
import { type InboxWait, ideaWait, inboxWait, keepInbox } from './discordInbox';
import type { PostFace, PostRefusal } from './discordPosts';
import type { DiscordRest } from './discordRest';
import type { RunFacts } from './discordRunFacts';
import { missionStatus } from './discordStatus';
import { ideaPost, storedBridgeState } from './discordStore';
import type { MissionDocuments } from './documents';
import type { RowRun } from './missionRows';
import type { MissionWorkflow } from './workflow';

/** One live mission as a keeping draws it: what the session's read and the runs say of it at one moment. */
export interface LayoutMission {
  mission: { path: string; title: string };
  documents: MissionDocuments;
  workflow: MissionWorkflow;
  run: RowRun;
  facts: RunFacts;
}

/** What one keeping is handed. */
export interface LayoutInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** Every live mission, in the read's order. */
  missions: readonly LayoutMission[];
  /** How many of the tasks of the mission at `mission` are done of all (`readDoneText`), undefined where it cannot be read. */
  done: (mission: string) => Promise<string | undefined>;
  /** Where the whole goal of the mission at `mission` is read (`readWholeGoal`). */
  whole: (mission: string) => Promise<WholeGoal>;
  finishes: Finishes;
  /** The project's ideas and where the whole goal of each is read; left out while they do not read, every idea's post then left as it stands. */
  ideas?: Pick<IdeaPostsInput, 'ideas' | 'whole'>;
  /** What each idea's run leaves to be drawn, by the idea's path, whether or not the ideas read; left out for none. */
  ideaRuns?: ReadonlyMap<string, IdeaRun>;
  /** Whether the keeping is the one **Set up Discord** makes, which edits everything standing afresh. */
  atSetup?: boolean;
}

/** What the post of `each` shows, its counts and its goal's link read here. */
async function postFace(each: LayoutMission, input: Pick<LayoutInput, 'done' | 'whole'>): Promise<PostFace> {
  const { mission, documents } = each;
  const [done, whole] = await Promise.all([input.done(mission.path), input.whole(mission.path)]);
  return {
    path: mission.path,
    title: mission.title,
    status: missionStatus({ documents, workflow: each.workflow, run: each.run, facts: each.facts, ...(done === undefined ? {} : { done }) }),
    ...(documents.introduction.state === 'read' ? { goal: { text: documents.introduction.goal, whole } } : {}),
  };
}

/** The wait open for each idea, in the read's order or, while the ideas do not read, the order of the runs. */
function ideaWaits({ ideas, ideaRuns, workspaceState }: LayoutInput): InboxWait[] {
  if (ideaRuns === undefined) {
    return [];
  }
  const state = storedBridgeState(workspaceState);
  const named = ideas?.ideas ?? [...ideaRuns.keys()].map((path) => ({ path, title: ideaPost(state, path)?.name ?? path }));
  return named.flatMap((idea) => {
    const run = ideaRuns.get(idea.path);
    const wait = run === undefined ? undefined : ideaWait(idea, run);
    return wait === undefined ? [] : [wait];
  });
}

/** Keeps the inbox, the finished posts, every live mission's post, and every idea's, as the module's header states, answering with every refusal met. */
export async function keepLayout(input: LayoutInput): Promise<(PostRefusal | IdeaRefusal)[]> {
  const { rest, workspaceState, missions, finishes } = input;
  const atSetup = input.atSetup === true;
  const waits = [...missions.map((each) => inboxWait(each.mission, each)).filter((each): each is InboxWait => each !== undefined), ...ideaWaits(input)];
  const refused = await keepInbox({ rest, workspaceState, waits, atSetup });
  const live = await Promise.all(missions.map((each) => postFace(each, input)));
  const posts = await keepAllPosts({ rest, workspaceState, live, finishes, atSetup });
  const ideas = input.ideas === undefined ? [] : await keepIdeaPosts({ rest, workspaceState, ...input.ideas, ...(input.ideaRuns === undefined ? {} : { runs: input.ideaRuns }), atSetup });
  return [...refused, ...posts, ...ideas];
}
