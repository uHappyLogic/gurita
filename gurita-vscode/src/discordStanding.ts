// The four channels standing in a connected project's Discord category whatever its missions and its
// ideas, importing nothing from `vscode`:
//
// - `active-missions`, a forum holding a post per live mission: its list shown as a list by default,
//   its posts archived after a week of quiet, the longest Discord takes, and one tag per state a
//   mission can show (`STATE_TAG_NAMES`), each an ordinary tag and never one only moderators may
//   set, since the bot is never given Manage Threads, which setting a moderated tag needs.
// - `needs-you`, a text channel holding a message per open wait.
// - `finished-missions`, a forum holding a post per finished mission.
// - `development-ideas`, the forum of the project's ideas, made as `active-missions` is, with one tag
//   per state an idea's document can be in (`IDEA_TAG_NAMES`), ordinary ones too.
//
// `takeStandingChannels` is what the setup calls: it takes each channel where one stands and creates
// it where none does, answering with the ids for its caller to remember, or with the line of the
// first thing refused. A channel whose id is held is read by it and stands wherever it was moved and
// whatever it was renamed to, missing only where Discord answers that it is gone; one whose id is
// not held, or whose id names a channel of another kind, is looked for in the category by its name
// and its kind, so a text channel named as a forum is never taken for it. A taken channel keeps its
// overwrites, its layout, and its archive time, the one thing put right being a state's tag
// `active-missions` or `development-ideas` lacks, which is added beside those it has: a post could
// show that state by no tag otherwise. A state's tag is known by its held id while the forum has it,
// whatever it was renamed to, and by its name otherwise.
//
// `remakeStanding` is what a repair calls: one channel found gone between setups, a post into it
// answered 404, is created again as here, through the request layer's repair view, its new ids
// remembered in place of the gone ones. The category is never made there: one Discord answers is gone
// is a refusal answered, Set up Discord being what makes it afresh.
//
// Each creating request carries the category's permission overwrites, read afresh from the category
// just before. `finished-missions` is given them verbatim. The three others are made closed to what
// people would write there, a post of their own and a message: Send Messages is added as denied to
// everyone and allowed to the bot, in the overwrites the category already has for the
// two where it has them, Discord taking one per target. Writing beneath a post is Send Messages in
// Threads, which stays as the category has it. The bot never holds Manage Roles, so the overwrites
// of a channel are set only as it is created, and Discord may refuse the added ones there: the
// channel is then created under the category's overwrites alone and stays open. That refusal is
// answered here, so the closed request goes out through the layer's unwatched view and shows as no
// fault, the open one being watched as any other. Only a refusal Discord gave for the request (a 4xx)
// is followed by the open one: a request that failed otherwise may have made the channel.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordRest } from './discordRest';
import { type BridgeIds, type IdeaDocumentState, type MissionState, rememberIds, storedBridgeState } from './discordStore';

/** The standing channels' names, as the bridge gives them. */
export const ACTIVE_MISSIONS_CHANNEL = 'active-missions';
export const NEEDS_YOU_CHANNEL = 'needs-you';
export const FINISHED_MISSIONS_CHANNEL = 'finished-missions';
export const DEVELOPMENT_IDEAS_CHANNEL = 'development-ideas';

/** Discord's channel types the bridge reads and creates. */
export const TEXT_CHANNEL = 0;
export const CATEGORY_CHANNEL = 4;
export const FORUM_CHANNEL = 15;
/** An overwrite's target type: a role or a member. */
export const ROLE_OVERWRITE = 0;
export const MEMBER_OVERWRITE = 1;
/** Send Messages' bit, which posts a message in a text channel and starts a post in a forum. */
export const SEND_MESSAGES = 1n << 11n;
/** The forum layout that shows its posts as a list. */
export const LIST_LAYOUT = 1;
/** The minutes of quiet after which a post is archived: a week, the longest Discord takes. */
export const ARCHIVE_MINUTES = 7 * 24 * 60;

/** Each state's tag of `active-missions`, by its name in the forum's list, in the order they are made. */
export const STATE_TAG_NAMES: Record<MissionState, string> = {
  waiting: 'waiting on you',
  running: 'running',
  stopped: 'stopped',
  idle: 'idle',
  absent: 'not checked out',
};

/** Each state's tag of `development-ideas`, by its name in the forum's list, at most the 20 characters Discord takes, in the order they are made. */
export const IDEA_TAG_NAMES: Record<IdeaDocumentState, string> = {
  'open-questions': 'open questions',
  'no-open-question': 'no open question',
  'handed-over': 'handed over',
};

/** The field each standing channel's id is kept under. */
type ChannelField = 'activeMissionsChannelId' | 'needsYouChannelId' | 'finishedMissionsChannelId' | 'developmentIdeasChannelId';

/** The ids the bridge remembers of the standing channels: each channel's, and the state tags' of the two forums carrying them. */
export type StandingIds = Pick<BridgeIds, ChannelField | 'stateTags' | 'ideaTags'>;

/** The tags a forum carries, one per state: where their ids are kept, and each one's name by its state. */
interface ForumTags {
  field: 'stateTags' | 'ideaTags';
  names: Readonly<Record<string, string>>;
}

/** The ids of a forum's tags, by the state each shows. */
type TagIds = Record<string, string>;

/** One standing channel: its kind, where its id is kept, and what its creating request adds. */
export interface Standing {
  name: string;
  type: number;
  field: ChannelField;
  /** Whether it is made denying Send Messages to everyone and allowing it to the bot. */
  closed: boolean;
  /** The tag per state it carries, left out where it carries none. */
  tags?: ForumTags;
  /** The creating request's further fields. */
  settings: Record<string, unknown>;
}

/** The creating request's further fields of a forum carrying the tags named in `names`: its posts shown as a list, archived as late as Discord takes. */
function taggedForum(names: Readonly<Record<string, string>>): Record<string, unknown> {
  return {
    default_forum_layout: LIST_LAYOUT,
    default_auto_archive_duration: ARCHIVE_MINUTES,
    available_tags: Object.values(names).map(newTag),
  };
}

/** The standing channels by their names. */
const STANDING = {
  [ACTIVE_MISSIONS_CHANNEL]: {
    name: ACTIVE_MISSIONS_CHANNEL,
    type: FORUM_CHANNEL,
    field: 'activeMissionsChannelId',
    closed: true,
    tags: { field: 'stateTags', names: STATE_TAG_NAMES },
    settings: taggedForum(STATE_TAG_NAMES),
  },
  [NEEDS_YOU_CHANNEL]: { name: NEEDS_YOU_CHANNEL, type: TEXT_CHANNEL, field: 'needsYouChannelId', closed: true, settings: {} },
  [FINISHED_MISSIONS_CHANNEL]: { name: FINISHED_MISSIONS_CHANNEL, type: FORUM_CHANNEL, field: 'finishedMissionsChannelId', closed: false, settings: {} },
  [DEVELOPMENT_IDEAS_CHANNEL]: {
    name: DEVELOPMENT_IDEAS_CHANNEL,
    type: FORUM_CHANNEL,
    field: 'developmentIdeasChannelId',
    closed: true,
    tags: { field: 'ideaTags', names: IDEA_TAG_NAMES },
    settings: taggedForum(IDEA_TAG_NAMES),
  },
} as const satisfies Record<string, Standing>;

export type StandingName = keyof typeof STANDING;

/** The standing channels, in the order they are taken or created. */
export const STANDING_CHANNELS: readonly Standing[] = Object.values<Standing>(STANDING);

/** What a step here came to: its value, or the line of what was refused. */
export type Answer<T> = { ok: true; value: T } | { ok: false; text: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A permission bit field Discord gives as a string of decimal digits, 0 where it is not one. */
export function bits(value: unknown): bigint {
  return typeof value === 'string' && /^[0-9]+$/.test(value) ? BigInt(value) : 0n;
}

/** A channel as Discord gives it, the fields the bridge reads. */
export interface ServerChannel {
  id: string;
  type: number;
  name: string;
  parentId: string | null;
  guildId?: string;
  overwrites: unknown[];
  /** The tags a forum's posts can carry, none for any other channel. */
  tags: unknown[];
}

/** The channel `value` holds, undefined where it is none. */
export function readChannel(value: unknown): ServerChannel | undefined {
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
    tags: Array.isArray(value.available_tags) ? value.available_tags : [],
  };
}

/** The user id of the bot the layer's token belongs to, read from its application. */
export async function readBotId(rest: DiscordRest): Promise<Answer<string>> {
  const application = await rest.read('/applications/@me', 'read the application the token belongs to');
  if (!application.ok) {
    return { ok: false, text: application.refusal.text };
  }
  const data = application.data;
  if (!isRecord(data) || typeof data.id !== 'string') {
    return { ok: false, text: 'Discord gave no application for the token.' };
  }
  return { ok: true, value: isRecord(data.bot) && typeof data.bot.id === 'string' ? data.bot.id : data.id };
}

/** The tag named `name` as a request makes it, an ordinary one. */
function newTag(name: string): Record<string, unknown> {
  return { name, moderated: false };
}

/** The ids of the state tags named in `names` among the forum's tags `tags`, each by its held id while that stands, else by its name. */
function findStateTags(tags: readonly unknown[], names: ForumTags['names'], held: Partial<TagIds> = {}): TagIds {
  const standing = tags.filter(isRecord);
  const found: TagIds = {};
  for (const [state, name] of Object.entries(names)) {
    const tag = standing.find((each) => each.id !== undefined && each.id === held[state]) ?? standing.find((each) => each.name === name);
    if (typeof tag?.id === 'string') {
      found[state] = tag.id;
    }
  }
  return found;
}

/** The ids of the state tags named in `names` of the forum `forum`, the standing channel `channel`, each tag it lacks added beside those it has. */
async function keepStateTags(rest: DiscordRest, channel: string, names: ForumTags['names'], forum: ServerChannel, held?: Partial<TagIds>): Promise<Answer<TagIds>> {
  const found = findStateTags(forum.tags, names, held);
  const lacking = Object.keys(names).filter((state) => found[state] === undefined);
  if (lacking.length === 0) {
    return { ok: true, value: found };
  }
  const added = await rest.edit(
    `/channels/${forum.id}`,
    { available_tags: [...forum.tags, ...lacking.map((state) => newTag(names[state]))] },
    `add the state tags the ${channel} channel lacks`,
  );
  if (!added.ok) {
    return { ok: false, text: added.refusal.text };
  }
  const tags = findStateTags(readChannel(added.data)?.tags ?? [], names, found);
  return Object.keys(names).every((state) => tags[state] !== undefined)
    ? { ok: true, value: tags }
    : { ok: false, text: `Discord gave no tag for a state it added to the ${channel} channel.` };
}

/** `overwrites` with Send Messages set to `effect` for one target, in the overwrite it has or in one added. */
function withSendMessages(overwrites: readonly unknown[], type: number, id: string, effect: 'allow' | 'deny'): unknown[] {
  const standing = overwrites.find((each): each is Record<string, unknown> => isRecord(each) && each.type === type && each.id === id);
  const from = standing ?? { id, type };
  const set = {
    ...from,
    allow: (effect === 'allow' ? bits(from.allow) | SEND_MESSAGES : bits(from.allow) & ~SEND_MESSAGES).toString(),
    deny: (effect === 'deny' ? bits(from.deny) | SEND_MESSAGES : bits(from.deny) & ~SEND_MESSAGES).toString(),
  };
  return standing === undefined ? [...overwrites, set] : overwrites.map((each) => (each === standing ? set : each));
}

/** Where the standing channels stand: the server, the project's category in it, and the bot. */
export interface StandingPlace {
  serverId: string;
  categoryId: string;
  botId: string;
}

/** Creates the standing channel `standing` in the category, closed where it is made so and Discord takes that. */
async function createStanding(rest: DiscordRest, standing: Standing, place: StandingPlace): Promise<Answer<ServerChannel>> {
  const category = await rest.read(`/channels/${place.categoryId}`, "read the category's permission overwrites");
  if (!category.ok) {
    return { ok: false, text: category.refusal.text };
  }
  const overwrites = isRecord(category.data) && Array.isArray(category.data.permission_overwrites) ? category.data.permission_overwrites : [];
  const create = (layer: DiscordRest, permissionOverwrites: unknown[]) =>
    layer.post(
      `/guilds/${place.serverId}/channels`,
      { name: standing.name, type: standing.type, parent_id: place.categoryId, permission_overwrites: permissionOverwrites, ...standing.settings },
      `create the ${standing.name} channel`,
    );
  let created = standing.closed
    ? await create(
        rest.unwatched(),
        withSendMessages(withSendMessages(overwrites, ROLE_OVERWRITE, place.serverId, 'deny'), MEMBER_OVERWRITE, place.botId, 'allow'),
      )
    : await create(rest, overwrites);
  if (standing.closed && !created.ok && created.refusal.status >= 400 && created.refusal.status < 500) {
    created = await create(rest, overwrites);
  }
  if (!created.ok) {
    return { ok: false, text: created.refusal.text };
  }
  const made = readChannel(created.data);
  return made === undefined ? { ok: false, text: `Discord gave no channel for the ${standing.name} channel it created.` } : { ok: true, value: made };
}

/** Where a channel is taken or created: the request layer, its place, and the ids held for it. */
export interface TakeInput extends StandingPlace {
  rest: DiscordRest;
  /** The ids held for the standing channels of this category, none on a first click or where the category is another. */
  held: StandingIds;
}

/**
 * Takes each standing channel where it stands and creates it where it does not, in their order,
 * answering with the ids of all four and of the state tags, or with the line of the first refusal.
 * It remembers nothing: its caller does, through `rememberIds`.
 */
export async function takeStandingChannels(input: TakeInput): Promise<Answer<Required<StandingIds>>> {
  const { rest, held } = input;
  const ids: StandingIds = {};
  let serverChannels: ServerChannel[] | undefined;
  for (const standing of STANDING_CHANNELS) {
    const heldId = held[standing.field];
    let channel: ServerChannel | undefined;
    let byName = heldId === undefined;
    if (heldId !== undefined) {
      const reply = await rest.read(`/channels/${heldId}`, `read the ${standing.name} channel`);
      if (reply.ok) {
        const read = readChannel(reply.data);
        if (read?.type === standing.type) {
          channel = read;
        } else {
          byName = true;
        }
      } else if (!reply.refusal.missing) {
        return { ok: false, text: reply.refusal.text };
      }
    }
    if (byName) {
      if (serverChannels === undefined) {
        const reply = await rest.read(`/guilds/${input.serverId}/channels`, "list the server's channels");
        if (!reply.ok) {
          return { ok: false, text: reply.refusal.text };
        }
        serverChannels = (Array.isArray(reply.data) ? reply.data : []).map(readChannel).filter((each): each is ServerChannel => each !== undefined);
      }
      channel = serverChannels.find((each) => each.type === standing.type && each.parentId === input.categoryId && each.name === standing.name);
    }
    if (channel === undefined) {
      const created = await createStanding(rest, standing, input);
      if (!created.ok) {
        return created;
      }
      channel = created.value;
    }
    ids[standing.field] = channel.id;
    if (standing.tags !== undefined) {
      const { field, names } = standing.tags;
      const tags = await keepStateTags(rest, standing.name, names, channel, held[field]);
      if (!tags.ok) {
        return tags;
      }
      ids[field] = tags.value;
    }
  }
  return { ok: true, value: ids as Required<StandingIds> };
}

/**
 * Creates the standing channel `name` again in the project's category, found gone in Discord between
 * setups, through the repair view of `rest`, and remembers its id, with the state tags' of a forum
 * that carries them, in place of the gone one's. Answers with its id, or with the refusal's line
 * where Discord refused a step; nothing is made while no server or category is remembered.
 */
export async function remakeStanding(rest: DiscordRest, workspaceState: WorkspaceStorage, name: StandingName): Promise<{ ok: true; id: string } | { ok: false; text?: string }> {
  const { serverId, categoryId } = storedBridgeState(workspaceState);
  if (serverId === undefined || categoryId === undefined) {
    return { ok: false };
  }
  const standing: Standing = STANDING[name];
  const repair = rest.forRepair();
  const bot = await readBotId(repair);
  if (!bot.ok) {
    return bot;
  }
  const created = await createStanding(repair, standing, { serverId, categoryId, botId: bot.value });
  if (!created.ok) {
    return created;
  }
  const { id, tags } = created.value;
  if (standing.tags === undefined) {
    await rememberIds(workspaceState, { [standing.field]: id });
    return { ok: true, id };
  }
  const { field, names } = standing.tags;
  const kept = await keepStateTags(repair, name, names, created.value);
  // The channel is remembered even where a tag was refused, so no second one is ever made for it.
  await rememberIds(workspaceState, { [standing.field]: id, [field]: kept.ok ? kept.value : findStateTags(tags, names) });
  return kept.ok ? { ok: true, id } : kept;
}
