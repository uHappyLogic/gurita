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
// 3. Take the category. While no id is held for it, on the first click, the server's channels are
//    listed, `GET /guilds/<server>/channels`, and the first category standing under the configured
//    name is taken as the project's; where none stands it is created, private: its request denies
//    View Channels to `@everyone`, whose role id is the server's, and allows it to the bot. While an
//    id is held, a Disconnect since keeping it, the category is read by it, `GET /channels/<id>`,
//    renamed in place, `PATCH`, where the configured name changed since, created afresh where Discord
//    answers that it is gone (404), and looked for by its name, as with none held, where the id names
//    no category of the server set. One Discord refuses to show (403) is another server's where the
//    server set lists no channel under its id, and fails the step where it lists one. A category
//    standing under the held id with an earlier layout (`holdsEarlierLayout`) fails the step too,
//    nothing in Discord touched: its rebuild alone makes the new layout there, and a Disconnect's
//    mark is cleared, so that rebuild can be started.
// 4. Take or create the four standing channels in the category, `active-missions`, `needs-you`,
//    `finished-missions`, and `development-ideas` (`takeStandingChannels` in `discordStanding.ts`):
//    each is taken by its held id, or by its name and kind in the category, and created where
//    missing. The ids held apply only to the category they were held with, so none does where the
//    category was created afresh or looked for by its name.
// 5. Remember the category's, the standing channels', and the state tags' ids for the project, which
//    makes it connected, a Disconnect's mark cleared with them. The ids of the posts and messages
//    held stay, so the keeping after the setup takes each up where it stands; only where the ids held
//    were another server's, or an earlier layout's whose category is gone, is every one of them
//    forgotten first, none naming anything here. The number of the layout made is stored with them.
// 6. Open the Gateway connection, handed in as `connect`, and wait for it to come up; a connection
//    refused, or not up within the wait, fails the step.
//
// Every request goes out through the bridge's request layer (`DiscordRest`), so the tests hand it
// a fake request function with scripted replies; nothing in Discord is deleted, and a refusal is
// never masked or retried beyond the 429s the request layer waits out.
//
// A setup that passed keeps every live mission's post after it (`settingsWindow.ts`). Its first two
// steps (`checkBot`) are also what a rebuild checks before it removes anything (`discordRebuild.ts`).

import type { WorkspaceStorage } from './assignmentStores';
import { DiscordRest } from './discordRest';
import { BOT_PERMISSIONS } from './discordSettings';
import { CATEGORY_CHANNEL, MEMBER_OVERWRITE, ROLE_OVERWRITE, type ServerChannel, bits, readBotId, readChannel, takeStandingChannels } from './discordStanding';
import { clearDisconnected, forgetIds, holdsEarlierLayout, rememberIds, storedBridgeState } from './discordStore';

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
  channels: 'Take or create the four standing channels',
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

/** Joins names as a sentence lists them: `a`, `a and b`, `a, b, and c`. */
function listed(names: string[]): string {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/** What the setup's first two steps came to: the bot's user id and the server it is in, or the first of them that failed, with its cause. */
export type BotCheck =
  | { ok: true; botId: string; serverId: string }
  | { ok: false; passed: ('application' | 'server')[]; failed: 'application' | 'server'; cause: string };

/**
 * The setup's checks, its first two steps, sending GET requests alone: reads the application the
 * token belongs to and checks its bot is in the target server holding its permissions. The rebuild
 * (`discordRebuild.ts`) runs them before it removes anything.
 */
export async function checkBot(input: Pick<SetupInput, 'token' | 'serverId' | 'rest'>): Promise<BotCheck> {
  const { rest, serverId } = input;

  // The application the token belongs to, and its bot's user id.
  if (input.token === undefined) {
    return { ok: false, passed: [], failed: 'application', cause: "No bot's token is held for this project." };
  }
  const bot = await readBotId(rest);
  if (!bot.ok) {
    return { ok: false, passed: [], failed: 'application', cause: bot.text };
  }
  const botId = bot.value;

  // The bot in the target server, holding its permissions.
  const refused = (cause: string): BotCheck => ({ ok: false, passed: ['application'], failed: 'server', cause });
  if (serverId === undefined) {
    return refused('No server is set for this project.');
  }
  const member = await rest.read(`/guilds/${serverId}/members/${botId}`, 'read the bot as a member of the server');
  if (!member.ok) {
    return refused(
      member.refusal.forbidden || member.refusal.missing
        ? `The bot is not in the server ${serverId}: add it through Add the bot to a server. (${member.refusal.text})`
        : member.refusal.text,
    );
  }
  const roles = await rest.read(`/guilds/${serverId}/roles`, "read the server's roles");
  if (!roles.ok) {
    return refused(roles.refusal.text);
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
      return refused(
        `The bot does not hold ${listed(lacking)} in the server ${serverId}: grant ${lacking.length === 1 ? 'it' : 'them'} to its role, or add it again through Add the bot to a server.`,
      );
    }
  }
  return { ok: true, botId, serverId };
}

/** Why the connection step failed where the Gateway connection settled as `settled`, undefined where it came up. */
export function connectionFailure(settled: 'up' | 'refused' | 'timeout'): string | undefined {
  if (settled === 'refused') {
    return "Discord refused the Gateway connection: the bot's token or its access was rejected.";
  }
  return settled === 'timeout' ? 'The Gateway connection did not come up in time; it keeps retrying by itself.' : undefined;
}

/** Runs the setup's steps in order, stopping at the first that fails. */
export async function setUpDiscord(input: SetupInput): Promise<SetupOutcome> {
  const passed: SetupStep[] = [];
  const { rest } = input;
  try {
    // 1 and 2. The application, and the bot in the target server holding its permissions.
    const bot = await checkBot(input);
    if (!bot.ok) {
      passed.push(...bot.passed);
      throw new StepFailed(bot.failed, bot.cause);
    }
    const { botId, serverId } = bot;
    passed.push('application', 'server');

    // 3. The category.
    const name = input.categoryName;
    if (name === undefined) {
      throw new StepFailed('category', 'No category name stands: set one under Category.');
    }
    const stored = storedBridgeState(input.workspaceState);
    let category: ServerChannel | undefined;
    // The ids held apply while the category they name stands in the target server; a held id
    // naming a category gone (404) has it created afresh, and one naming a channel that is no
    // category of this server is passed over, the category looked for by its name as with none held.
    let idsApply = false;
    let byName = stored.categoryId === undefined;
    // Whether the ids held are another server's, and the refusal of a category not shown to the bot.
    let elsewhere = false;
    let hidden: string | undefined;
    if (stored.categoryId !== undefined) {
      const reply = await rest.read(`/channels/${stored.categoryId}`, 'read the category');
      if (reply.ok) {
        const read = readChannel(reply.data);
        if (read !== undefined && read.type === CATEGORY_CHANNEL && (read.guildId === undefined || read.guildId === serverId)) {
          category = read;
          idsApply = true;
        } else {
          byName = true;
          elsewhere = read?.guildId !== undefined && read.guildId !== serverId;
        }
      } else if (reply.refusal.forbidden) {
        byName = true;
        hidden = reply.refusal.text;
      } else if (!reply.refusal.missing) {
        throw new StepFailed('category', reply.refusal.text);
      }
    }
    if (byName) {
      const reply = await rest.read(`/guilds/${serverId}/channels`, "list the server's channels");
      if (!reply.ok) {
        throw new StepFailed('category', reply.refusal.text);
      }
      const channels = (Array.isArray(reply.data) ? reply.data : []).map(readChannel);
      if (hidden !== undefined) {
        if (channels.some((each) => each?.id === stored.categoryId)) {
          throw new StepFailed('category', hidden);
        }
        elsewhere = true;
      }
      category = channels.find((each) => each?.type === CATEGORY_CHANNEL && each.name === name);
    }
    if (category !== undefined && idsApply && holdsEarlierLayout(stored)) {
      await clearDisconnected(input.workspaceState);
      throw new StepFailed('category', `The category ${category.name} holds an earlier layout, which a rebuild alone replaces: click Rebuild.`);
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
    } else if (category.name !== name) {
      const renamed = await rest.edit(`/channels/${category.id}`, { name }, 'rename the category');
      if (!renamed.ok) {
        throw new StepFailed('category', renamed.refusal.text);
      }
    }
    const categoryId = category.id;
    passed.push('category');

    // 4. The standing channels.
    const standing = await takeStandingChannels({ rest, serverId, categoryId, botId, held: idsApply ? stored : {} });
    if (!standing.ok) {
      throw new StepFailed('channels', standing.text);
    }
    passed.push('channels');

    // 5. The ids, remembered for the project.
    try {
      if (elsewhere || holdsEarlierLayout(stored)) {
        await forgetIds(input.workspaceState);
      }
      await rememberIds(input.workspaceState, { categoryId, ...standing.value });
    } catch (error) {
      throw new StepFailed('remember', error instanceof Error ? error.message : String(error));
    }
    passed.push('remember');

    // 6. The Gateway connection.
    const failure = connectionFailure(await input.connect());
    if (failure !== undefined) {
      throw new StepFailed('connection', failure);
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
