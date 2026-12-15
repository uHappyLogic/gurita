// The rebuild of a project's Discord layout, importing nothing from `vscode`: it removes everything
// standing in the project's category and makes the layout anew from the live missions and the ideas
// alone, so no code ever converts an earlier layout. What it removes Discord cannot give back, so
// what one would remove is worked out apart from running it.
//
// **What a rebuild removes** is every channel standing in the category, whoever made it and whatever
// the bridge remembers, read from the server's own list (`GET /guilds/<server>/channels`), and any
// standing channel remembered that was moved out of the category. It rests on no record of what was
// made and on no recognition of a layout, so it clears too what an earlier Disconnect or another
// checkout left. The category is never removed, renamed, or written to: it keeps its name, its place,
// and its permission overwrites. A category that is gone, or is none of the server set, leaves
// nothing to rebuild, Set up Discord being what makes one.
//
// **`planRebuild`** works that out and sends GET requests alone: the category by its name, the
// channels by theirs, in the server's order, and how many posts go with them, of live missions, of
// ideas, and of finished missions. The posts are counted as the bridge remembers them, since Discord
// lists a forum's archived posts only to a bot that may read the message history, which this one is
// not asked for. A list that cannot be worked out is answered with its cause. `rebuildQuestion` words a plan as the
// question the Settings window asks before every rebuild, in VS Code's modal warning.
//
// **`rebuildDiscord`** runs the steps in order, stopping at the first that fails, which is named with
// its cause, every step before it named as passed:
//
// 1. and 2. The setup's checks (`checkBot` in `discordSetup.ts`): the application, and the bot in the
//    server holding its permissions.
// 3. Read the category and the server's channels, the category's own read showing it open to the bot,
//    without which no channel could be made in it again. Nothing is removed until this passed.
// 4. Remove every channel found, with all its posts and messages. One Discord answers is gone already
//    counts as removed, and one it refuses to remove stops the rebuild. Each is forgotten as it goes,
//    with what the bridge had standing in it, and once all are gone everything else remembered is
//    forgotten but the category. So a rebuild that stopped leaves the project set up, its bridge
//    sending nothing for a channel it no longer remembers and repairing none, and the next click lists
//    the category afresh and goes on from there.
// 5. Create the four standing channels in the category (`takeStandingChannels`, no id held).
// 6. Remember their ids and the state tags', the number of the layout made stored with them, which is
//    what ends the rest of a project that held an earlier layout (`isResting` in `discordStore.ts`).
// 7. Open the Gateway connection, or keep the one standing, as the setup's last step does.
//
// Steps 3 to 6 are one piece of work no keeping may run beside, handed to `alone`, which is the
// window's keeper's (`SerialKeeper.alone` in `discordKeeping.ts`): a keeping would take a channel just
// removed for one found gone and make it again. Between steps 6 and 7 the live missions and the
// ideas are kept in the new channels by `keep`, one keeping as Set up Discord makes it, which tells
// what it was refused itself and is no step. `finished-missions` stays empty: no post is remembered for any mission, so
// none finished before is taken for one finished since.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordRest } from './discordRest';
import { SETUP_STEP_NAMES, checkBot, connectionFailure } from './discordSetup';
import { type Answer, CATEGORY_CHANNEL, type ServerChannel, readChannel, takeStandingChannels } from './discordStanding';
import { type BridgeState, forgetStanding, rememberIds, storedBridgeState } from './discordStore';

/** The steps of the rebuild, in the order they run. */
export const REBUILD_STEPS = ['application', 'server', 'category', 'removal', 'channels', 'remember', 'connection'] as const;
export type RebuildStep = (typeof REBUILD_STEPS)[number];

/** Each step, by what it does, as the Settings window names it. */
export const REBUILD_STEP_NAMES: Record<RebuildStep, string> = {
  application: SETUP_STEP_NAMES.application,
  server: SETUP_STEP_NAMES.server,
  category: 'Read the category and the channels standing in it',
  removal: 'Remove every channel standing in the category',
  channels: 'Create the four standing channels',
  remember: SETUP_STEP_NAMES.remember,
  connection: SETUP_STEP_NAMES.connection,
};

/** What a rebuild would remove, the category itself staying. */
export interface RebuildPlan {
  /** The category's name in Discord. */
  categoryName: string;
  /** The channels' names, in the server's order. */
  channels: string[];
  /** How many posts of missions in `active-missions`, of ideas, and of finished missions go with them, as the bridge remembers them. */
  missionPosts: number;
  ideaPosts: number;
  finishedPosts: number;
}

/** What working out a plan is handed. */
export interface PlanInput {
  /** The `workspaceState` the server's id and the bridge's ids are kept in. */
  workspaceState: WorkspaceStorage;
  /** The request layer under the bot's token. */
  rest: DiscordRest;
}

/** What the rebuild is handed. */
export interface RebuildInput extends PlanInput {
  /** The bot's token held for the project, undefined while none is. */
  token: string | undefined;
  /** Runs the work once any keeping running has ended, none starting until it ended too (`SerialKeeper.alone`). */
  alone: <T>(work: () => Promise<T>) => Promise<T>;
  /** Makes one keeping of the live missions and the ideas as Set up Discord makes it, telling what it was refused. */
  keep: () => Promise<void>;
  /** Opens the Gateway connection, or keeps the one standing, and answers how it settled. */
  connect: () => Promise<'up' | 'refused' | 'timeout'>;
}

/** How a rebuild ended: every step passed, with the category's name, or the steps passed and the first that failed, with its cause. */
export type RebuildOutcome =
  | { ok: true; passed: RebuildStep[]; categoryName: string }
  | { ok: false; passed: RebuildStep[]; failed: RebuildStep; cause: string };

/** The category of the project's, and every channel a rebuild removes. */
interface Standing {
  serverId: string;
  category: ServerChannel;
  channels: ServerChannel[];
}

/** The category `state` remembers and the channels a rebuild removes with it, read from the server as it stands. */
async function readStanding(rest: DiscordRest, state: BridgeState): Promise<Answer<Standing>> {
  const { serverId, categoryId } = state;
  if (serverId === undefined || categoryId === undefined || state.disconnected === true) {
    return { ok: false, text: 'The project is not set up: Set up Discord first.' };
  }
  const read = await rest.read(`/channels/${categoryId}`, 'read the category');
  if (!read.ok) {
    return { ok: false, text: read.refusal.missing ? 'The category was deleted in Discord: Set up Discord creates it afresh.' : read.refusal.text };
  }
  const category = readChannel(read.data);
  if (category === undefined || category.type !== CATEGORY_CHANNEL || (category.guildId !== undefined && category.guildId !== serverId)) {
    return { ok: false, text: `The category remembered is none of the server ${serverId}: Set up Discord takes or creates one there.` };
  }
  const list = await rest.read(`/guilds/${serverId}/channels`, "list the server's channels");
  if (!list.ok) {
    return { ok: false, text: list.refusal.text };
  }
  if (!Array.isArray(list.data)) {
    return { ok: false, text: "Discord gave no list of the server's channels." };
  }
  const remembered = [state.activeMissionsChannelId, state.needsYouChannelId, state.finishedMissionsChannelId, state.developmentIdeasChannelId];
  const channels = list.data
    .map(readChannel)
    .filter((each): each is ServerChannel => each !== undefined && each.type !== CATEGORY_CHANNEL && (each.parentId === categoryId || remembered.includes(each.id)));
  return { ok: true, value: { serverId, category, channels } };
}

/** Works out what a rebuild would remove now, removing nothing, as the module's header states. */
export async function planRebuild({ rest, workspaceState }: PlanInput): Promise<Answer<RebuildPlan>> {
  const state = storedBridgeState(workspaceState);
  const standing = await readStanding(rest, state);
  if (!standing.ok) {
    return standing;
  }
  const { category, channels } = standing.value;
  const going = new Set(channels.map((each) => each.id));
  const among = (posts: readonly { forum: string }[]): number => posts.filter((each) => going.has(each.forum)).length;
  return {
    ok: true,
    value: {
      categoryName: category.name,
      channels: channels.map((each) => each.name),
      missionPosts: among(Object.values(state.missionPosts ?? {})),
      ideaPosts: among(Object.values(state.ideaPosts ?? {})),
      finishedPosts: among(state.finishedMissionPosts ?? []),
    },
  };
}

/** A rebuild's question, as VS Code's modal warning takes it: its message, and its detail beneath. */
export interface RebuildQuestion {
  message: string;
  detail: string;
}

/** The question whether to rebuild what `plan` names: the category, every channel removed by its name, how many posts go with them, and that Discord cannot undo it. */
export function rebuildQuestion({ categoryName, channels, finishedPosts, ideaPosts, missionPosts }: RebuildPlan): RebuildQuestion {
  const counted = (count: number, what: string): string => `${count} ${what}${count === 1 ? '' : 's'}`;
  const removed =
    channels.length === 0
      ? ['No channel stands in the category to remove.']
      : [
          `Every channel standing in the category is removed, whoever made it: ${channels.join(', ')}.`,
          `${counted(missionPosts, 'mission post')}, ${counted(ideaPosts, 'idea post')}, and ${counted(finishedPosts, 'finished post')} go with them, and everything people wrote there.`,
        ];
  return {
    message: `Rebuild what stands in the Discord category ${categoryName}?`,
    detail: [
      ...removed,
      'Discord cannot undo the removal.',
      'The category itself stays, and the new layout is made in it from the live missions and the ideas alone: no mission finished before is posted again.',
    ].join('\n\n'),
  };
}

/** Removes what stands in the category and makes the standing channels in it anew, each step that passed added to `passed`, answering with the category's name or the step that failed. */
async function remakeChannels({ rest, workspaceState }: PlanInput, botId: string, passed: RebuildStep[]): Promise<RebuildOutcome> {
  const failed = (step: RebuildStep, cause: string): RebuildOutcome => ({ ok: false, passed, failed: step, cause });

  // 3. The category, and what stands in it.
  const standing = await readStanding(rest, storedBridgeState(workspaceState));
  if (!standing.ok) {
    return failed('category', standing.text);
  }
  const { serverId, category, channels } = standing.value;
  passed.push('category');

  // 4. Every channel of it removed, and forgotten as it goes.
  try {
    for (const [index, channel] of channels.entries()) {
      const removed = await rest.remove(`/channels/${channel.id}`, `remove the channel ${channel.name}`);
      if (!removed.ok && !removed.refusal.missing) {
        return failed('removal', `${removed.refusal.text} ${index} of the ${channels.length} channels ${index === 1 ? 'was' : 'were'} removed before it.`);
      }
      await forgetStanding(workspaceState, channel.id);
    }
    await forgetStanding(workspaceState);
  } catch (error) {
    return failed('removal', error instanceof Error ? error.message : String(error));
  }
  passed.push('removal');

  // 5. The standing channels.
  const made = await takeStandingChannels({ rest, serverId, categoryId: category.id, botId, held: {} });
  if (!made.ok) {
    return failed('channels', made.text);
  }
  passed.push('channels');

  // 6. Their ids, remembered for the project.
  try {
    await rememberIds(workspaceState, { categoryId: category.id, ...made.value });
  } catch (error) {
    return failed('remember', error instanceof Error ? error.message : String(error));
  }
  passed.push('remember');
  return { ok: true, passed, categoryName: category.name };
}

/** Runs the rebuild's steps in order, stopping at the first that fails, as the module's header states. */
export async function rebuildDiscord(input: RebuildInput): Promise<RebuildOutcome> {
  const { rest, token, workspaceState } = input;

  // 1 and 2. The setup's checks.
  const bot = await checkBot({ token, serverId: storedBridgeState(workspaceState).serverId, rest });
  if (!bot.ok) {
    return bot;
  }
  const passed: RebuildStep[] = ['application', 'server'];

  // 3 to 6. The channels removed and made anew, no keeping running beside it.
  const remade = await input.alone(() => remakeChannels(input, bot.botId, passed));
  if (!remade.ok) {
    return remade;
  }
  await input.keep();

  // 7. The Gateway connection.
  const failure = connectionFailure(await input.connect());
  if (failure !== undefined) {
    return { ok: false, passed, failed: 'connection', cause: failure };
  }
  passed.push('connection');
  return remade;
}
