// What **Set up Discord** does, importing nothing from `vscode`: the steps of the one click that
// connects a project to its Discord server, run in order and stopping at the first that fails,
// which is named with the cause, every step before it named as passed.
//
// 1. Read the application the token belongs to, `GET /applications/@me`, for its bot's user id.
// 2. Check the bot is in the target server holding its permissions: its member in the server,
//    `GET /guilds/<server>/members/<bot>`, a refusal saying it is not in the server, and the
//    server's roles, `GET /guilds/<server>/roles`, the permissions of `@everyone` and of the bot's
//    roles summed, Administrator or ownership of the server holding every one, each permission the
//    authorization link asks for (`BOT_PERMISSIONS`) that the sum lacks named.
// 3. Take the category. While no id is held for it, on the first click and after a Disconnect, the
//    server's channels are listed, `GET /guilds/<server>/channels`, and the first category standing
//    under the configured name is taken as the project's; where none stands it is created, private:
//    its request denies View Channels to `@everyone`, whose role id is the server's, and allows it
//    to the bot. While an id is held the category is read by it, `GET /channels/<id>`, renamed in
//    place, `PATCH`, where the configured name changed since, created afresh where Discord answers
//    that it is gone (404), and looked for by its name, as with none held, where the id names no
//    category of the server set.
// 4. Create `new-mission` and `finished-missions` in the category where missing: a channel whose id
//    is held is read by it and stands wherever it was moved and whatever it was renamed to, missing
//    only where Discord answers that it is gone; one whose id is not held, or every one when the
//    category was created afresh, is looked for among the category's text channels by its name
//    and created when none stands. Each creating request passes the category's permission
//    overwrites verbatim, as they stand at that moment, read afresh from the category by its id.
// 5. Remember the category's and the two channels' ids for the project, which makes it connected.
// 6. Open the Gateway connection, handed in as `connect`, and wait for it to come up; a connection
//    refused, or not up within the wait, fails the step.
//
// Every request goes out through the bridge's request layer (`DiscordRest`), so the tests hand it
// a fake request function with scripted replies; nothing in Discord is deleted, and a refusal is
// never masked or retried beyond the 429s the request layer waits out.
//
// Between setups, a standing channel found gone, a post into it answered 404, is made again by
// itself (`remakeStandingChannel`), as step 4 makes it: in the category kept, with the category's
// overwrites read afresh by its id and passed verbatim, through the request layer's repair view, and
// its new id kept in place of the gone one. The category is never made there: one Discord answers
// is gone is a refusal answered, Set up Discord being what makes it afresh.

import type { WorkspaceStorage } from './assignmentStores';
import { DiscordRest } from './discordRest';
import { BOT_PERMISSIONS } from './discordSettings';
import { rememberIds, storedBridgeState } from './discordStore';

/** The standing channels' names, as the bridge gives them. */
export const NEW_MISSION_CHANNEL = 'new-mission';
export const FINISHED_MISSIONS_CHANNEL = 'finished-missions';
export type StandingChannel = typeof NEW_MISSION_CHANNEL | typeof FINISHED_MISSIONS_CHANNEL;

/** Discord's channel types the setup reads and creates. */
export const TEXT_CHANNEL = 0;
export const CATEGORY_CHANNEL = 4;
/** An overwrite's target type: a role or a member. */
export const ROLE_OVERWRITE = 0;
export const MEMBER_OVERWRITE = 1;
/** View Channels' bit, denied to everyone and allowed to the bot on a category the setup creates. */
export const VIEW_CHANNEL = 1n << 10n;
/** Administrator's bit, which holds every permission. */
export const ADMINISTRATOR = 1n << 3n;

/** The steps of the setup, in the order they run. */
export const SETUP_STEPS = ['application', 'server', 'category', 'channels', 'remember', 'connection'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** Each step, by what it does, as the Settings window names it. */
export const SETUP_STEP_NAMES: Record<SetupStep, string> = {
  application: 'Read the application the token belongs to',
  server: 'Check the bot is in the server, holding its permissions',
  category: 'Take or create the category',
  channels: 'Create new-mission and finished-missions where missing',
  remember: 'Remember the ids',
  connection: 'Open the Gateway connection',
};

/** What the setup is handed: the project's values, its storage, its request layer, and the connection to open. */
export interface SetupInput {
  /** The bot's token held for the project, undefined while none is. */
  token: string | undefined;
  /** The target server's id, undefined while none is set. */
  serverId: string | undefined;
  /** The category's name standing, set or the folder's, undefined while none stands. */
  categoryName: string | undefined;
  /** The `workspaceState` the bridge's ids are kept in. */
  workspaceState: WorkspaceStorage;
  /** The request layer under the token. */
  rest: DiscordRest;
  /** Opens the Gateway connection and answers how it settled. */
  connect: () => Promise<'up' | 'refused' | 'timeout'>;
}

/** How a setup ended: every step passed, with the category's name, or the steps passed and the first that failed, with its cause. */
export type SetupOutcome =
  | { ok: true; passed: SetupStep[]; categoryName: string }
  | { ok: false; passed: SetupStep[]; failed: SetupStep; cause: string };

/** A step that failed, with its cause, thrown inside the setup and caught at its end. */
class StepFailed extends Error {
  constructor(readonly step: SetupStep, cause: string) {
    super(cause);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A channel as Discord gives it, the fields the setup reads. */
interface Channel {
  id: string;
  type: number;
  name: string;
  parentId: string | null;
  guildId?: string;
  overwrites: unknown[];
}

function readChannel(value: unknown): Channel | undefined {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.type !== 'number') {
    return undefined;
  }
  return {
    id: value.id,
    type: value.type,
    name: typeof value.name === 'string' ? value.name : '',
    parentId: typeof value.parent_id === 'string' ? value.parent_id : null,
    ...(typeof value.guild_id === 'string' ? { guildId: value.guild_id } : {}),
    overwrites: Array.isArray(value.permission_overwrites) ? value.permission_overwrites : [],
  };
}

/** A permission bit field Discord gives as a string of decimal digits, 0 where it is not one. */
function bits(value: unknown): bigint {
  return typeof value === 'string' && /^[0-9]+$/.test(value) ? BigInt(value) : 0n;
}

/** Joins names as a sentence lists them: `a`, `a and b`, `a, b, and c`. */
function listed(names: string[]): string {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/** Runs the setup's steps in order, stopping at the first that fails. */
export async function setUpDiscord(input: SetupInput): Promise<SetupOutcome> {
  const passed: SetupStep[] = [];
  const { rest } = input;
  try {
    // 1. The application the token belongs to, and its bot's user id.
    if (input.token === undefined) {
      throw new StepFailed('application', "No bot's token is held for this project.");
    }
    const application = await rest.read('/applications/@me', 'read the application the token belongs to');
    if (!application.ok) {
      throw new StepFailed('application', application.refusal.text);
    }
    const data = application.data;
    if (!isRecord(data) || typeof data.id !== 'string') {
      throw new StepFailed('application', 'Discord gave no application for the token.');
    }
    const botId = isRecord(data.bot) && typeof data.bot.id === 'string' ? data.bot.id : data.id;
    passed.push('application');

    // 2. The bot in the target server, holding its permissions.
    const serverId = input.serverId;
    if (serverId === undefined) {
      throw new StepFailed('server', 'No server is set for this project.');
    }
    const member = await rest.read(`/guilds/${serverId}/members/${botId}`, 'read the bot as a member of the server');
    if (!member.ok) {
      throw new StepFailed(
        'server',
        member.refusal.forbidden || member.refusal.missing
          ? `The bot is not in the server ${serverId}: add it through Add the bot to a server. (${member.refusal.text})`
          : member.refusal.text,
      );
    }
    const roles = await rest.read(`/guilds/${serverId}/roles`, "read the server's roles");
    if (!roles.ok) {
      throw new StepFailed('server', roles.refusal.text);
    }
    const memberRoles = isRecord(member.data) && Array.isArray(member.data.roles) ? member.data.roles : [];
    let held = 0n;
    for (const role of Array.isArray(roles.data) ? roles.data : []) {
      if (isRecord(role) && (role.id === serverId || memberRoles.includes(role.id))) {
        held |= bits(role.permissions);
      }
    }
    if ((held & ADMINISTRATOR) === 0n) {
      const lacking = BOT_PERMISSIONS.filter(([, bit]) => (held & bit) === 0n).map(([name]) => name);
      if (lacking.length > 0) {
        throw new StepFailed(
          'server',
          `The bot does not hold ${listed(lacking)} in the server ${serverId}: grant ${lacking.length === 1 ? 'it' : 'them'} to its role, or add it again through Add the bot to a server.`,
        );
      }
    }
    passed.push('server');

    // 3. The category.
    const name = input.categoryName;
    if (name === undefined) {
      throw new StepFailed('category', 'No category name stands: set one under Category.');
    }
    const stored = storedBridgeState(input.workspaceState);
    let category: Channel | undefined;
    let fresh = false;
    let serverChannels: Channel[] | undefined;
    const listChannels = async (step: SetupStep): Promise<Channel[]> => {
      if (serverChannels === undefined) {
        const reply = await rest.read(`/guilds/${serverId}/channels`, "list the server's channels");
        if (!reply.ok) {
          throw new StepFailed(step, reply.refusal.text);
        }
        serverChannels = (Array.isArray(reply.data) ? reply.data : []).map(readChannel).filter((each): each is Channel => each !== undefined);
      }
      return serverChannels;
    };
    // The ids held apply while the category they name stands in the target server; a held id
    // naming a category gone (404) has it created afresh, and one naming a channel that is no
    // category of this server is passed over, the category looked for by its name as with none held.
    let idsApply = false;
    let byName = stored.categoryId === undefined;
    if (stored.categoryId !== undefined) {
      const reply = await rest.read(`/channels/${stored.categoryId}`, 'read the category');
      if (reply.ok) {
        const read = readChannel(reply.data);
        if (read !== undefined && read.type === CATEGORY_CHANNEL && (read.guildId === undefined || read.guildId === serverId)) {
          category = read;
          idsApply = true;
        } else {
          byName = true;
        }
      } else if (!reply.refusal.missing) {
        throw new StepFailed('category', reply.refusal.text);
      }
    }
    if (byName) {
      category = (await listChannels('category')).find((each) => each.type === CATEGORY_CHANNEL && each.name === name);
    }
    if (category === undefined) {
      const created = await rest.post(
        `/guilds/${serverId}/channels`,
        {
          name,
          type: CATEGORY_CHANNEL,
          permission_overwrites: [
            { id: serverId, type: ROLE_OVERWRITE, allow: '0', deny: VIEW_CHANNEL.toString() },
            { id: botId, type: MEMBER_OVERWRITE, allow: VIEW_CHANNEL.toString(), deny: '0' },
          ],
        },
        'create the category',
      );
      if (!created.ok) {
        throw new StepFailed('category', created.refusal.text);
      }
      category = readChannel(created.data);
      if (category === undefined) {
        throw new StepFailed('category', 'Discord gave no channel for the category it created.');
      }
      fresh = true;
    } else if (category.name !== name) {
      const renamed = await rest.edit(`/channels/${category.id}`, { name }, 'rename the category');
      if (!renamed.ok) {
        throw new StepFailed('category', renamed.refusal.text);
      }
    }
    const categoryId = category.id;
    passed.push('category');

    // 4. The two standing channels, where missing.
    const standing: Record<typeof NEW_MISSION_CHANNEL | typeof FINISHED_MISSIONS_CHANNEL, string | undefined> = {
      [NEW_MISSION_CHANNEL]: idsApply ? stored.newMissionChannelId : undefined,
      [FINISHED_MISSIONS_CHANNEL]: idsApply ? stored.finishedMissionsChannelId : undefined,
    };
    const ids: Record<string, string> = {};
    for (const channelName of [NEW_MISSION_CHANNEL, FINISHED_MISSIONS_CHANNEL] as const) {
      const heldId = standing[channelName];
      if (heldId !== undefined) {
        const reply = await rest.read(`/channels/${heldId}`, `read the ${channelName} channel`);
        if (reply.ok) {
          ids[channelName] = heldId;
          continue;
        }
        if (!reply.refusal.missing) {
          throw new StepFailed('channels', reply.refusal.text);
        }
      } else if (!fresh) {
        const found = (await listChannels('channels')).find(
          (each) => each.type === TEXT_CHANNEL && each.parentId === categoryId && each.name === channelName,
        );
        if (found !== undefined) {
          ids[channelName] = found.id;
          continue;
        }
      }
      const current = await rest.read(`/channels/${categoryId}`, "read the category's permission overwrites");
      if (!current.ok) {
        throw new StepFailed('channels', current.refusal.text);
      }
      const overwrites = isRecord(current.data) && Array.isArray(current.data.permission_overwrites) ? current.data.permission_overwrites : [];
      const created = await rest.post(
        `/guilds/${serverId}/channels`,
        { name: channelName, type: TEXT_CHANNEL, parent_id: categoryId, permission_overwrites: overwrites },
        `create the ${channelName} channel`,
      );
      if (!created.ok) {
        throw new StepFailed('channels', created.refusal.text);
      }
      const made = readChannel(created.data);
      if (made === undefined) {
        throw new StepFailed('channels', `Discord gave no channel for the ${channelName} channel it created.`);
      }
      ids[channelName] = made.id;
    }
    passed.push('channels');

    // 5. The ids, remembered for the project.
    try {
      await rememberIds(input.workspaceState, {
        categoryId,
        newMissionChannelId: ids[NEW_MISSION_CHANNEL],
        finishedMissionsChannelId: ids[FINISHED_MISSIONS_CHANNEL],
      });
    } catch (error) {
      throw new StepFailed('remember', error instanceof Error ? error.message : String(error));
    }
    passed.push('remember');

    // 6. The Gateway connection.
    const settled = await input.connect();
    if (settled === 'refused') {
      throw new StepFailed('connection', "Discord refused the Gateway connection: the bot's token or its access was rejected.");
    }
    if (settled === 'timeout') {
      throw new StepFailed('connection', 'The Gateway connection did not come up in time; it keeps retrying by itself.');
    }
    passed.push('connection');
    return { ok: true, passed, categoryName: name };
  } catch (error) {
    if (error instanceof StepFailed) {
      return { ok: false, passed, failed: error.step, cause: error.message };
    }
    throw error;
  }
}

/**
 * Makes the standing channel `channelName` again in the project's category, found gone in Discord
 * between setups, through the repair view of `rest`: the category read afresh by its kept id for its
 * permission overwrites, passed verbatim, and the made channel's id kept in place of the gone one.
 * Answers with its id, or with the refusal's line where Discord refused a step; nothing is made
 * while no server or category is kept, and the category itself never.
 */
export async function remakeStandingChannel(
  rest: DiscordRest,
  workspaceState: WorkspaceStorage,
  channelName: StandingChannel,
): Promise<{ ok: true; id: string } | { ok: false; text?: string }> {
  const { serverId, categoryId } = storedBridgeState(workspaceState);
  if (serverId === undefined || categoryId === undefined) {
    return { ok: false };
  }
  const repair = rest.forRepair();
  const category = await repair.read(`/channels/${categoryId}`, "read the category's permission overwrites");
  if (!category.ok) {
    return { ok: false, text: category.refusal.text };
  }
  const overwrites = isRecord(category.data) && Array.isArray(category.data.permission_overwrites) ? category.data.permission_overwrites : [];
  const created = await repair.post(
    `/guilds/${serverId}/channels`,
    { name: channelName, type: TEXT_CHANNEL, parent_id: categoryId, permission_overwrites: overwrites },
    `create the ${channelName} channel again`,
  );
  if (!created.ok) {
    return { ok: false, text: created.refusal.text };
  }
  const made = readChannel(created.data);
  if (made === undefined) {
    return { ok: false, text: `Discord gave no channel for the ${channelName} channel it created.` };
  }
  await rememberIds(workspaceState, channelName === NEW_MISSION_CHANNEL ? { newMissionChannelId: made.id } : { finishedMissionsChannelId: made.id });
  return { ok: true, id: made.id };
}
