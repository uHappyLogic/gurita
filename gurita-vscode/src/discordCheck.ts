// The Discord section's check, importing nothing from `vscode`: one row per fact the bridge rests
// on, each passed or failed, drawn as the harness check is drawn. The facts, in order:
//
// - `credential`: the bot's token reads, `GET /applications/@me` answering with the application it
//   belongs to and its bot's user id.
// - `server`: the bot is in the target server, `GET /guilds/<server>/members/<bot>`.
// - `permission`, once per permission the authorization link asks for (`BOT_PERMISSIONS`): the bot
//   holds it in the server, the permissions of `@everyone` and of the bot's roles summed from
//   `GET /guilds/<server>/roles`, Administrator holding every one.
// - `category`: the category and its four standing channels, `active-missions`, `needs-you`,
//   `finished-missions`, and `development-ideas`, stand and are open to the bot. They are looked for as Set up Discord looks
//   for them, by the ids remembered while those name a category of the server, a standing channel of
//   its kind for each, else by their names and kinds among the server's channels
//   (`GET /guilds/<server>/channels`), a held id read with `GET /channels/<id>`, a category refused
//   to the bot being another server's where this one lists no channel under its id.
//   Open to the bot means the bot holds View Channels on each, the server's permissions laid under
//   the channel's overwrites as Discord lays them, `@everyone`'s, then its roles', then its own. The
//   row only reports: that they stand, or what is missing or closed, Set up Discord being the way
//   to create what is missing. A category standing under its held id with an earlier layout fails the
//   row whatever else stands in it, Rebuild being the way to the new one.
// - `connection`: the window's Gateway connection is up, read from the state the bridge's client
//   last told, handed in, the check opening no connection of its own.
//
// A fact resting on one that failed is not checked and fails saying which: the server and the
// permissions rest on the token reading, the permissions on the bot being in the server, and the
// category on both. Every failed row says what to do. The check sends GET requests alone, through
// the bridge's request layer (`DiscordRest`), so it takes and creates nothing in Discord, and it
// carries no row for Remote Control.

import type { GatewayState } from './discordGateway';
import { DiscordRefusal, DiscordRest } from './discordRest';
import { BOT_PERMISSIONS } from './discordSettings';
import { ADMINISTRATOR, VIEW_CHANNEL } from './discordSetup';
import { CATEGORY_CHANNEL, MEMBER_OVERWRITE, ROLE_OVERWRITE, STANDING_CHANNELS, type ServerChannel, type StandingIds, bits, readChannel } from './discordStanding';

/** The facts the check holds a row for, in the order the rows stand. */
export type CheckFact = 'credential' | 'server' | 'permission' | 'category' | 'connection';

/** One row of the check: its fact, the permission a permission row is about, whether it passed, and what it says. */
export interface DiscordCheckRow {
  fact: CheckFact;
  /** The permission's name, on a `permission` row alone. */
  permission?: string;
  passed: boolean;
  text: string;
}

/** What the check is handed: the project's values, the ids remembered, its request layer, and the connection's state. */
export interface CheckInput {
  /** The bot's token held for the project, undefined while none is. */
  token: string | undefined;
  /** The target server's id, undefined while none is set. */
  serverId: string | undefined;
  /** The category's name standing, set or the folder's, undefined while none stands. */
  categoryName: string | undefined;
  /** The ids Set up Discord remembered, those not remembered undefined. */
  ids: { categoryId?: string } & Omit<StandingIds, 'stateTags' | 'ideaTags'>;
  /** Whether the ids remembered are of an earlier layout (`holdsEarlierLayout` in `discordStore.ts`). */
  earlierLayout: boolean;
  /** The request layer under the token. */
  rest: DiscordRest;
  /** The state the bridge's Gateway client last told, undefined while no client stands or none was told yet; `client` false while none stands. */
  connection: { client: boolean; state: GatewayState | undefined };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The bot as the server knows it: its user id, its roles, and the permissions they sum to there. */
interface ServerMember {
  botId: string;
  serverId: string;
  roles: string[];
  permissions: bigint;
}

/**
 * Whether `member` holds View Channels on `channel`: Administrator always does; otherwise the
 * server's permissions with `@everyone`'s overwrite, then the bot's roles' overwrites together, then
 * its own, each denying and then allowing, as Discord lays them.
 */
function viewsChannel(member: ServerMember, channel: ServerChannel): boolean {
  if ((member.permissions & ADMINISTRATOR) !== 0n) {
    return true;
  }
  let held = member.permissions;
  const overwrites = channel.overwrites.filter(isRecord);
  const everyone = overwrites.find((each) => each.type === ROLE_OVERWRITE && each.id === member.serverId);
  if (everyone !== undefined) {
    held = (held & ~bits(everyone.deny)) | bits(everyone.allow);
  }
  let allow = 0n;
  let deny = 0n;
  for (const each of overwrites) {
    if (each.type === ROLE_OVERWRITE && each.id !== member.serverId && typeof each.id === 'string' && member.roles.includes(each.id)) {
      allow |= bits(each.allow);
      deny |= bits(each.deny);
    }
  }
  held = (held & ~deny) | allow;
  const own = overwrites.find((each) => each.type === MEMBER_OVERWRITE && each.id === member.botId);
  if (own !== undefined) {
    held = (held & ~bits(own.deny)) | bits(own.allow);
  }
  return (held & VIEW_CHANNEL) !== 0n;
}

/** The standing channels' names, in the order they are made. */
const STANDING_NAMES = STANDING_CHANNELS.map((each) => each.name);

/** Joins names as a sentence lists them: `a`, `a and b`, `a, b, and c`. */
function listed(names: string[]): string {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/** The row of the category and its standing channels, read without taking or creating anything. */
async function categoryRow(input: CheckInput, member: ServerMember, name: string): Promise<DiscordCheckRow> {
  const fail = (text: string): DiscordCheckRow => ({ fact: 'category', passed: false, text });
  const { rest } = input;
  const serverId = member.serverId;
  let serverChannels: ServerChannel[] | undefined;
  const listChannels = async (): Promise<ServerChannel[] | DiscordRefusal> => {
    if (serverChannels === undefined) {
      const reply = await rest.read(`/guilds/${serverId}/channels`, "list the server's channels");
      if (!reply.ok) {
        return reply.refusal;
      }
      serverChannels = (Array.isArray(reply.data) ? reply.data : []).map(readChannel).filter((each): each is ServerChannel => each !== undefined);
    }
    return serverChannels;
  };

  // The category: by its held id while that names a category of the server, else by its name.
  let category: ServerChannel | undefined;
  let idsApply = false;
  let byName = input.ids.categoryId === undefined;
  if (input.ids.categoryId !== undefined) {
    const reply = await rest.read(`/channels/${input.ids.categoryId}`, 'read the category');
    if (reply.ok) {
      const read = readChannel(reply.data);
      if (read !== undefined && read.type === CATEGORY_CHANNEL && (read.guildId === undefined || read.guildId === serverId)) {
        category = read;
        idsApply = true;
      } else {
        byName = true;
      }
    } else if (reply.refusal.forbidden) {
      const channels = await listChannels();
      if (!(channels instanceof DiscordRefusal) && !channels.some((each) => each.id === input.ids.categoryId)) {
        byName = true;
      } else {
        return fail(`The category ${name} stands, but it is not open to the bot: allow View Channels to the bot on it in Discord.`);
      }
    } else if (reply.refusal.missing) {
      return fail(`The category ${name} is missing: it was deleted in Discord, and Set up Discord creates it afresh with ${listed(STANDING_NAMES)}.`);
    } else {
      return fail(`The category could not be read: ${reply.refusal.text} Check again once Discord answers.`);
    }
  }
  if (byName) {
    const channels = await listChannels();
    if (channels instanceof DiscordRefusal) {
      return fail(`The category could not be looked for: ${channels.text} Check again once Discord answers.`);
    }
    category = channels.find((each) => each.type === CATEGORY_CHANNEL && each.name === name);
  }
  if (category === undefined) {
    return fail(`No category stands under ${name}: Set up Discord creates it with ${listed(STANDING_NAMES)}.`);
  }
  if (!viewsChannel(member, category)) {
    return fail(`The category ${category.name} stands, but it is not open to the bot: allow View Channels to the bot on it in Discord.`);
  }

  if (idsApply && input.earlierLayout) {
    return fail(`The category ${category.name} stands, but it holds an earlier layout: Rebuild makes the new one in it.`);
  }

  // The standing channels: by their held ids while the category's applies, else by their names in it.
  const missing: string[] = [];
  const closed: string[] = [];
  for (const standing of STANDING_CHANNELS) {
    const heldId = idsApply ? input.ids[standing.field] : undefined;
    let channel: ServerChannel | undefined;
    let named = heldId === undefined;
    if (heldId !== undefined) {
      const reply = await rest.read(`/channels/${heldId}`, `read the ${standing.name} channel`);
      if (reply.ok) {
        const read = readChannel(reply.data);
        if (read?.type === standing.type) {
          channel = read;
        } else {
          named = true;
        }
      } else if (reply.refusal.forbidden) {
        closed.push(standing.name);
        continue;
      } else if (!reply.refusal.missing) {
        return fail(`The ${standing.name} channel could not be read: ${reply.refusal.text} Check again once Discord answers.`);
      }
    }
    if (named) {
      const channels = await listChannels();
      if (channels instanceof DiscordRefusal) {
        return fail(`The ${standing.name} channel could not be looked for: ${channels.text} Check again once Discord answers.`);
      }
      channel = channels.find((each) => each.type === standing.type && each.parentId === category?.id && each.name === standing.name);
    }
    if (channel === undefined) {
      missing.push(standing.name);
    } else if (!viewsChannel(member, channel)) {
      closed.push(standing.name);
    }
  }
  if (missing.length > 0) {
    return fail(`The category ${category.name} stands, but ${listed(missing)} ${missing.length === 1 ? 'is' : 'are'} missing from it: Set up Discord creates ${missing.length === 1 ? 'it' : 'them'}.`);
  }
  if (closed.length > 0) {
    return fail(`The category ${category.name} stands, but ${listed(closed)} ${closed.length === 1 ? 'is' : 'are'} not open to the bot: allow View Channels to the bot on ${closed.length === 1 ? 'it' : 'them'} in Discord.`);
  }
  if (category.name !== name) {
    return fail(`The category stands as ${category.name}, not under ${name}: Set up Discord renames it.`);
  }
  return { fact: 'category', passed: true, text: `The category ${name} stands, holding ${listed(STANDING_NAMES)}, open to the bot.` };
}

/** The row of the Gateway connection, as the bridge's client last told its state. */
function connectionRow({ connection, earlierLayout }: CheckInput): DiscordCheckRow {
  if (connection.client && connection.state === 'up') {
    return { fact: 'connection', passed: true, text: 'The Gateway connection is up.' };
  }
  const text = !connection.client
    ? earlierLayout
      ? 'No Gateway connection is opened while the category holds an earlier layout.'
      : 'No Gateway connection is open: Set up Discord opens it.'
    : connection.state === 'refused'
      ? "Discord refused the Gateway connection: replace the bot's token under Bot, or add the bot again, then Set up Discord."
      : connection.state === 'reconnecting'
        ? 'The Gateway connection is down and retrying by itself: check the network, then Check again.'
        : 'The Gateway connection is still opening: Check again in a moment.';
  return { fact: 'connection', passed: false, text };
}

/** Runs the check: one row per fact, in order, sending GET requests alone. */
export async function checkDiscord(input: CheckInput): Promise<DiscordCheckRow[]> {
  const rows: DiscordCheckRow[] = [];
  const { rest } = input;
  const permissionRows = (passed: (bit: bigint) => boolean, text: (permission: string, held: boolean) => string): DiscordCheckRow[] =>
    BOT_PERMISSIONS.map(([permission, bit]) => ({ fact: 'permission', permission, passed: passed(bit), text: text(permission, passed(bit)) }));
  const unchecked = (because: string): DiscordCheckRow[] => [
    { fact: 'server', passed: false, text: `Not checked until ${because}.` },
    ...permissionRows(() => false, (permission) => `${permission} is not checked until ${because}.`),
    { fact: 'category', passed: false, text: `The category is not checked until ${because}.` },
  ];

  // The credential.
  let botId: string | undefined;
  if (input.token === undefined) {
    rows.push({ fact: 'credential', passed: false, text: "No bot's token is held: set one under Bot." });
  } else {
    const reply = await rest.read('/applications/@me', 'read the application the token belongs to');
    const data = reply.ok ? reply.data : undefined;
    if (!reply.ok) {
      rows.push({ fact: 'credential', passed: false, text: `The bot's token does not read: ${reply.refusal.text} Replace it under Bot with the token from the application's Bot page.` });
    } else if (!isRecord(data) || typeof data.id !== 'string') {
      rows.push({ fact: 'credential', passed: false, text: "Discord gave no application for the bot's token: replace it under Bot." });
    } else {
      botId = isRecord(data.bot) && typeof data.bot.id === 'string' ? data.bot.id : data.id;
      const name = typeof data.name === 'string' ? data.name : data.id;
      rows.push({ fact: 'credential', passed: true, text: `The bot's token reads: it belongs to the application ${name}.` });
    }
  }
  if (botId === undefined) {
    rows.push(...unchecked("the bot's token reads"), connectionRow(input));
    return rows;
  }

  // The bot in the target server.
  const serverId = input.serverId;
  if (serverId === undefined) {
    rows.push(
      { fact: 'server', passed: false, text: 'No server is set: pick one under Server.' },
      ...permissionRows(() => false, (permission) => `${permission} is not checked until a server is set.`),
      { fact: 'category', passed: false, text: 'The category is not checked until a server is set.' },
      connectionRow(input),
    );
    return rows;
  }
  const member = await rest.read(`/guilds/${serverId}/members/${botId}`, 'read the bot as a member of the server');
  if (!member.ok) {
    const out = member.refusal.forbidden || member.refusal.missing;
    rows.push(
      {
        fact: 'server',
        passed: false,
        text: out
          ? `The bot is not in the server ${serverId}: add it through Add the bot to a server.`
          : `The bot's membership of the server ${serverId} could not be read: ${member.refusal.text} Check again once Discord answers.`,
      },
      ...permissionRows(() => false, (permission) => `${permission} is not checked until the bot is in the server.`),
      { fact: 'category', passed: false, text: 'The category is not checked until the bot is in the server.' },
      connectionRow(input),
    );
    return rows;
  }
  rows.push({ fact: 'server', passed: true, text: `The bot is in the server ${serverId}.` });

  // Each permission.
  const roles = await rest.read(`/guilds/${serverId}/roles`, "read the server's roles");
  if (!roles.ok) {
    rows.push(
      ...permissionRows(() => false, (permission) => `${permission} could not be checked: ${roles.refusal.text} Check again once Discord answers.`),
      { fact: 'category', passed: false, text: "The category is not checked until the server's roles are read." },
      connectionRow(input),
    );
    return rows;
  }
  const memberRoles = isRecord(member.data) && Array.isArray(member.data.roles) ? member.data.roles.filter((each): each is string => typeof each === 'string') : [];
  let held = 0n;
  for (const role of Array.isArray(roles.data) ? roles.data : []) {
    if (isRecord(role) && (role.id === serverId || (typeof role.id === 'string' && memberRoles.includes(role.id)))) {
      held |= bits(role.permissions);
    }
  }
  const administrator = (held & ADMINISTRATOR) !== 0n;
  rows.push(
    ...permissionRows(
      (bit) => administrator || (held & bit) !== 0n,
      (permission, holds) =>
        holds
          ? `The bot holds ${permission}.`
          : `The bot lacks ${permission} in the server: grant it to the bot's role, or add the bot again through Add the bot to a server.`,
    ),
  );

  // The category and its standing channels.
  const name = input.categoryName;
  if (name === undefined) {
    rows.push({ fact: 'category', passed: false, text: 'No category name stands: set one under Category.' });
  } else {
    rows.push(await categoryRow(input, { botId, serverId, roles: memberRoles, permissions: held }, name));
  }

  // The connection.
  rows.push(connectionRow(input));
  return rows;
}
