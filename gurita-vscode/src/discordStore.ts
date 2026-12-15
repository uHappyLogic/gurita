// The store of a project's Discord bridge: the bot's token and the bridge's values, kept by VS Code
// for the open workspace alone, so nothing of the bridge is written into a settings file, into
// `~/.gurita/variants.json`, or into the project's tree.
//
// The token is kept in the extension's secret storage (`ExtensionContext.secrets`), which VS Code
// encrypts and never syncs across machines. That storage is one per extension and not per
// workspace, so the token is never kept under one fixed key, which every project opened on the
// machine would share: it is kept under `TOKEN_SECRET_PREFIX` followed by a slot made afresh at
// random (`randomUUID`) the first time a token is set for the project and held in the bridge's
// own `workspaceState` entry, so only the workspace holding that slot reads the token back. A
// replaced token is stored under the same slot; a removed one is deleted from secret storage, the
// slot staying, so the next token set takes the same key.
//
// Everything else stands in `workspaceState` under the one key of the bridge's own (`BRIDGE_KEY`),
// beside the six keys the extension keeps there for variant selections, assignment, and task
// sessions, which this module never reads or writes: the bridge's three settings, the target
// server's id, the category's name, and the list of Discord user ids that may act, and the ids the
// bridge remembers once set up, the category's, its standing channels', `active-missions`,
// `needs-you`, `finished-missions`, and `development-ideas`, the state tags' of the
// `active-missions` forum by the state each shows (`StateTags`), those of the `development-ideas`
// forum alike (`IdeaTags`), the post each mission keeps in `active-missions` (`MissionPost`), by
// its path: its id, the id of the forum it stands in, the name it was given, the state its tag was
// last set to, and what its first message was last drawn with, so a window opened again edits no
// message and sets no tag that stands as it is, the post each idea keeps in `development-ideas`
// (`IdeaPost`), by its path, alike, and the messages standing in `needs-you`
// (`InboxMessage`), one per open wait: each one's id, the id of the channel it stands in, the
// mission or the idea and the wait it is for, and what it last said, so a window opened again posts no wait
// twice and removes the message of one settled since, and the posts made in the `finished-missions`
// forum (`FinishedMissionPost`), one per finished mission, in the order they were made: each one's
// id, the id of the forum it stands in, the mission's path, and the id of the post in
// `active-missions` it took the place of, so a finish whose removal of that post was refused is
// posted once.
//
// A project is connected when its token is held, its server id is set, the category's id is
// remembered, no disconnect marks it, and what stands in the category is the layout this code makes
// (`connected`, whose part read from `workspaceState` alone is `maySend`).
//
// The layout is told by its number (`layout`), written beside the ids as a setup or a rebuild
// remembers the category's (`rememberIds`), always the number of the layout the code makes
// (`LAYOUT_NUMBER`), and by nothing else. A project holding a category's id with another number, or
// with none, as every project connected before a number was stored, holds an earlier layout
// (`holdsEarlierLayout`). Set up and not disconnected, it is at rest (`isResting`): it counts as not
// connected, so no connection is opened, nothing is posted, edited, or removed in Discord, and its
// runs are handed none of the options of a connected project, until its rebuild.
//
// A disconnect (`disconnect`) writes that mark (`disconnected`) into the same entry and
// forgets nothing: every id, the token, the slot, and the three settings stay, so a later setup takes
// up each post and message by its id instead of making a second one beside it. The mark is cleared as
// a setup remembers the category's id (`rememberIds`), and by nothing else, a repair's remembering of
// one channel included, but for a setup that finds an earlier layout standing, which clears the mark
// alone (`clearDisconnected`), so the project is at rest and its rebuild can be started. Every id is forgotten at once only where a setup finds those held belong to
// another server (`forgetIds`). A rebuild forgets each channel it removes with what the bridge had
// standing in it, and then all that is left but the category (`forgetStanding`), so the project stays
// set up throughout.
//
// A Discord id is a snowflake, written as decimal digits; a category's name is text of 1 to 100
// characters, as Discord takes a channel's name. A stored value is read field by field, a field not
// in form passed over and never refused, and a write refuses a value not in form with a
// `DiscordStoreError`, so what is written reads back whole. A mission's or an idea's path is kept as
// an own property whatever text it holds, `__proto__` included. This module imports nothing from `vscode`:
// the extension hands it its `ExtensionContext` as a `BridgeStorage`.

import { randomUUID } from 'node:crypto';
import type { WorkspaceStorage } from './assignmentStores';

/** The `workspaceState` key the bridge's settings, slot, and ids are kept under. */
export const BRIDGE_KEY = 'gurita.discordBridge';

/** What the key the token is kept under in secret storage opens with, the project's slot following it. */
export const TOKEN_SECRET_PREFIX = 'gurita.discordToken.';

/**
 * The number of the layout the bridge makes in the category. It is raised with every change after
 * which what an earlier copy of the extension made there must be rebuilt, so each project holding
 * that rests until its rebuild. 1 is the layout of one channel per mission, which stored no number,
 * and 2 the one of the missions' three standing channels, without `development-ideas`.
 */
export const LAYOUT_NUMBER = 3;

/** The longest name Discord takes for a channel, a category among them. */
export const CATEGORY_NAME_LIMIT = 100;

/** The part of VS Code's `SecretStorage` the token is kept in. */
export interface SecretKeeping {
  get(key: string): PromiseLike<string | undefined>;
  store(key: string, value: string): PromiseLike<void>;
  delete(key: string): PromiseLike<void>;
}

/** The two storages of the extension's `ExtensionContext` the bridge is kept in. */
export interface BridgeStorage {
  secrets: SecretKeeping;
  workspaceState: WorkspaceStorage;
}

/** The states a mission shows, one at a time: waiting on a person, a run going, a run stopped, idle, and absent, not in the checked-out tree. */
export const MISSION_STATES = ['waiting', 'running', 'stopped', 'idle', 'absent'] as const;
export type MissionState = (typeof MISSION_STATES)[number];

/** The ids of the tags of the `active-missions` forum, by the state each shows. */
export type StateTags = Partial<Record<MissionState, string>>;

/** The states an idea's document shows, one at a time: open questions standing in it, none standing, and handed over to a mission. */
export const IDEA_DOCUMENT_STATES = ['open-questions', 'no-open-question', 'handed-over'] as const;
export type IdeaDocumentState = (typeof IDEA_DOCUMENT_STATES)[number];

/** The ids of the tags of the `development-ideas` forum, by the state each shows. */
export type IdeaTags = Partial<Record<IdeaDocumentState, string>>;

/** The fields an id of the category or of a standing channel is kept under, in the order they are written. */
const CHANNEL_FIELDS = ['categoryId', 'activeMissionsChannelId', 'needsYouChannelId', 'finishedMissionsChannelId', 'developmentIdeasChannelId'] as const;

/** The ids the bridge remembers once the project is set up: the category's, its standing channels', and the two forums' state tags'. */
export interface BridgeIds {
  categoryId?: string;
  activeMissionsChannelId?: string;
  needsYouChannelId?: string;
  finishedMissionsChannelId?: string;
  developmentIdeasChannelId?: string;
  /** The state tags of the `active-missions` forum, left out while none is kept. */
  stateTags?: StateTags;
  /** The state tags of the `development-ideas` forum, left out while none is kept. */
  ideaTags?: IdeaTags;
}

/**
 * The post a mission or an idea keeps in its forum: its id, which names its first message too, the id
 * of the forum it was made in, the name it was given, the state its tag was last set to, left out
 * where none is known to be set, and its first message's content and its embed's description as last
 * drawn, the content left out where an edit of it was refused, the description where none was drawn.
 */
export interface KeptPost<State extends string> {
  id: string;
  forum: string;
  name: string;
  state?: State;
  content?: string;
  goal?: string;
}

/** The post a mission keeps in `active-missions`. */
export type MissionPost = KeptPost<MissionState>;

/** The post an idea keeps in `development-ideas`. */
export type IdeaPost = KeptPost<IdeaDocumentState>;

/**
 * What waits on a person, the mission or the idea at a path: one of the two, never both, so an idea
 * and a mission are told apart whatever their paths.
 */
export type WaitOwner = { mission: string; idea?: undefined } | { idea: string; mission?: undefined };

/**
 * A message standing in `needs-you`: its id, the id of the channel it was posted into, the path of
 * the mission or the idea that waits, the key telling the wait from every other of it, and its
 * content as last drawn, left out where an edit of it was refused.
 */
export type InboxMessage = WaitOwner & {
  id: string;
  channel: string;
  wait: string;
  content?: string;
};

/**
 * The post made in the `finished-missions` forum for a finished mission: its id, the id of the forum
 * it was made in, the mission's path, and the id of the post in `active-missions` it was made for,
 * which tells the finish of a mission from an earlier one of the same path.
 */
export interface FinishedMissionPost {
  id: string;
  forum: string;
  mission: string;
  for: string;
}

/** What the bridge keeps in `workspaceState`: its three settings, its token's slot, and its ids. */
export interface BridgeState extends BridgeIds {
  /** The slot the token is kept under in secret storage, once a token was first set. */
  tokenSlot?: string;
  serverId?: string;
  categoryName?: string;
  /** The Discord user ids that may act, each once, in the order they were given. */
  actingUsers: string[];
  /** The mark of a project disconnected since its last setup, its ids all kept; left out otherwise. */
  disconnected?: true;
  /** The number of the layout made in the category (`LAYOUT_NUMBER`), left out where none was stored. */
  layout?: number;
  /** The post each mission keeps in `active-missions`, by its path, left out while none is kept. */
  missionPosts?: Record<string, MissionPost>;
  /** The post each idea keeps in `development-ideas`, by its path, left out while none is kept. */
  ideaPosts?: Record<string, IdeaPost>;
  /** The messages standing in `needs-you`, in the order they were posted, left out while none does. */
  inboxMessages?: InboxMessage[];
  /** The posts made in the `finished-missions` forum, in the order they were made, left out while none is kept. */
  finishedMissionPosts?: FinishedMissionPost[];
}

/** A value a write was handed that is not in the store's form. */
export class DiscordStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiscordStoreError';
  }
}

const SNOWFLAKE = /^[0-9]{1,20}$/;
const SLOT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Sets `key` on `record` as an own property, whatever text the key holds, `__proto__` included. */
function put<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

/** Whether `value` is a Discord id: a snowflake, written as decimal digits. */
export function isDiscordId(value: unknown): value is string {
  return typeof value === 'string' && SNOWFLAKE.test(value);
}

/** Whether `value` is a category's name Discord takes: 1 to 100 characters, not blank. */
export function isCategoryName(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && [...value].length <= CATEGORY_NAME_LIMIT;
}

/** The bridge's state a stored value holds, each field not in form passed over. */
export function readBridgeState(value: unknown): BridgeState {
  const state: BridgeState = { actingUsers: [] };
  if (!isRecord(value)) {
    return state;
  }
  if (typeof value.tokenSlot === 'string' && SLOT.test(value.tokenSlot)) {
    state.tokenSlot = value.tokenSlot;
  }
  if (isDiscordId(value.serverId)) {
    state.serverId = value.serverId;
  }
  if (isCategoryName(value.categoryName)) {
    state.categoryName = value.categoryName;
  }
  if (Array.isArray(value.actingUsers)) {
    state.actingUsers = [...new Set(value.actingUsers.filter(isDiscordId))];
  }
  if (value.disconnected === true) {
    state.disconnected = true;
  }
  if (typeof value.layout === 'number' && Number.isSafeInteger(value.layout) && value.layout > 0) {
    state.layout = value.layout;
  }
  for (const field of CHANNEL_FIELDS) {
    if (isDiscordId(value[field])) {
      state[field] = value[field];
    }
  }
  const tags = readTags(value.stateTags, MISSION_STATES);
  if (tags !== undefined) {
    state.stateTags = tags;
  }
  const ideaTags = readTags(value.ideaTags, IDEA_DOCUMENT_STATES);
  if (ideaTags !== undefined) {
    state.ideaTags = ideaTags;
  }
  const missionPosts = readPosts(value.missionPosts, MISSION_STATES);
  if (missionPosts !== undefined) {
    state.missionPosts = missionPosts;
  }
  const ideaPosts = readPosts(value.ideaPosts, IDEA_DOCUMENT_STATES);
  if (ideaPosts !== undefined) {
    state.ideaPosts = ideaPosts;
  }
  if (Array.isArray(value.inboxMessages)) {
    const messages = value.inboxMessages.map(readInboxMessage).filter((each): each is InboxMessage => each !== undefined);
    if (messages.length > 0) {
      state.inboxMessages = messages;
    }
  }
  if (Array.isArray(value.finishedMissionPosts)) {
    const posts = value.finishedMissionPosts.map(readFinishedMissionPost).filter((each): each is FinishedMissionPost => each !== undefined);
    if (posts.length > 0) {
      state.finishedMissionPosts = posts;
    }
  }
  return state;
}

/** The tags of the states `states` a stored value holds, in the states' order, each not in form passed over, undefined when it holds none. */
function readTags<State extends string>(value: unknown, states: readonly State[]): Partial<Record<State, string>> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const tags: Partial<Record<State, string>> = {};
  for (const state of states) {
    const id = value[state];
    if (isDiscordId(id)) {
      tags[state] = id;
    }
  }
  return Object.keys(tags).length > 0 ? tags : undefined;
}

/** The posts a stored value holds by the path of what each is for, each not in form passed over, undefined when it holds none. */
function readPosts<State extends string>(value: unknown, states: readonly State[]): Record<string, KeptPost<State>> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const posts: Record<string, KeptPost<State>> = {};
  for (const [path, kept] of Object.entries(value)) {
    const read = readPost(kept, states);
    if (path !== '' && read !== undefined) {
      put(posts, path, read);
    }
  }
  return Object.keys(posts).length > 0 ? posts : undefined;
}

/** One post a stored value holds, its state one of `states`, its further fields not in form passed over, undefined when its ids or its name are not in form. */
function readPost<State extends string>(value: unknown, states: readonly State[]): KeptPost<State> | undefined {
  if (!isRecord(value) || !isDiscordId(value.id) || !isDiscordId(value.forum) || typeof value.name !== 'string' || value.name === '') {
    return undefined;
  }
  const state = states.find((each) => each === value.state);
  return {
    id: value.id,
    forum: value.forum,
    name: value.name,
    ...(state === undefined ? {} : { state }),
    ...(typeof value.content === 'string' ? { content: value.content } : {}),
    ...(typeof value.goal === 'string' ? { goal: value.goal } : {}),
  };
}

/** The post `posts` holds under the path `path`, undefined while it holds none. */
function postAt<State extends string>(posts: Record<string, KeptPost<State>> | undefined, path: string): KeptPost<State> | undefined {
  return posts !== undefined && Object.prototype.hasOwnProperty.call(posts, path) ? { ...posts[path] } : undefined;
}

/** The post kept for the mission at `mission`, undefined while none is. */
export function missionPost(state: BridgeState, mission: string): MissionPost | undefined {
  return postAt(state.missionPosts, mission);
}

/** The post kept for the idea at `idea`, undefined while none is. */
export function ideaPost(state: BridgeState, idea: string): IdeaPost | undefined {
  return postAt(state.ideaPosts, idea);
}

/** One message of `needs-you` a stored value holds, its content passed over where not in form, undefined when anything else is not in form. */
function readInboxMessage(value: unknown): InboxMessage | undefined {
  if (!isRecord(value) || !isDiscordId(value.id) || !isDiscordId(value.channel)) {
    return undefined;
  }
  const owner = readWaitOwner(value);
  if (owner === undefined || typeof value.wait !== 'string' || value.wait === '') {
    return undefined;
  }
  return { id: value.id, channel: value.channel, ...owner, wait: value.wait, ...(typeof value.content === 'string' ? { content: value.content } : {}) };
}

/** The mission or the idea a stored message's wait is of, undefined where it names neither or both. */
function readWaitOwner({ mission, idea }: Record<string, unknown>): WaitOwner | undefined {
  if (typeof mission === 'string' && mission !== '' && idea === undefined) {
    return { mission };
  }
  return typeof idea === 'string' && idea !== '' && mission === undefined ? { idea } : undefined;
}

/** One post of the `finished-missions` forum a stored value holds, undefined when it is not in form. */
function readFinishedMissionPost(value: unknown): FinishedMissionPost | undefined {
  if (!isRecord(value) || !isDiscordId(value.id) || !isDiscordId(value.forum) || typeof value.mission !== 'string' || value.mission === '' || !isDiscordId(value.for)) {
    return undefined;
  }
  return { id: value.id, forum: value.forum, mission: value.mission, for: value.for };
}

/** The bridge's state the project's `workspaceState` holds as it stands. */
export function storedBridgeState(workspaceState: WorkspaceStorage): BridgeState {
  return readBridgeState(workspaceState.get(BRIDGE_KEY));
}

/** `state` as it is written: its fields in a fixed order, an unset one left out. */
function written(state: BridgeState): Record<string, unknown> {
  const value: Record<string, unknown> = {};
  for (const field of ['tokenSlot', 'serverId', 'categoryName'] as const) {
    if (state[field] !== undefined) {
      value[field] = state[field];
    }
  }
  value.actingUsers = [...state.actingUsers];
  if (state.disconnected === true) {
    value.disconnected = true;
  }
  if (state.layout !== undefined) {
    value.layout = state.layout;
  }
  for (const field of CHANNEL_FIELDS) {
    if (state[field] !== undefined) {
      value[field] = state[field];
    }
  }
  const tags = readTags(state.stateTags, MISSION_STATES);
  if (tags !== undefined) {
    value.stateTags = tags;
  }
  const ideaTags = readTags(state.ideaTags, IDEA_DOCUMENT_STATES);
  if (ideaTags !== undefined) {
    value.ideaTags = ideaTags;
  }
  for (const field of ['missionPosts', 'ideaPosts'] as const) {
    if (Object.keys(state[field] ?? {}).length > 0) {
      value[field] = postsWhere<string>(state[field], () => true);
    }
  }
  if (state.inboxMessages !== undefined && state.inboxMessages.length > 0) {
    value.inboxMessages = state.inboxMessages.map((each) => ({ ...each }));
  }
  if (state.finishedMissionPosts !== undefined && state.finishedMissionPosts.length > 0) {
    value.finishedMissionPosts = state.finishedMissionPosts.map((each) => ({ ...each }));
  }
  return value;
}

/** The posts of `posts` that `stays` holds for, each kept by its path. */
function postsWhere<State extends string>(posts: Record<string, KeptPost<State>> | undefined, stays: (path: string, post: KeptPost<State>) => boolean): Record<string, KeptPost<State>> {
  const kept: Record<string, KeptPost<State>> = {};
  for (const [path, post] of Object.entries(posts ?? {})) {
    if (stays(path, post)) {
      put(kept, path, post);
    }
  }
  return kept;
}

/** `posts` with `post` kept under `path` after every other, or with none kept there when given undefined. */
function postsWith<State extends string>(posts: Record<string, KeptPost<State>> | undefined, path: string, post: KeptPost<State> | undefined): Record<string, KeptPost<State>> {
  const kept = postsWhere(posts, (each) => each !== path);
  if (post !== undefined) {
    put(kept, path, post);
  }
  return kept;
}

/** Reads the bridge's state, hands it to `change`, and writes back what it returns. */
async function updateState(workspaceState: WorkspaceStorage, change: (state: BridgeState) => BridgeState): Promise<BridgeState> {
  const next = change(storedBridgeState(workspaceState));
  await workspaceState.update(BRIDGE_KEY, written(next));
  return next;
}

/** Sets the target server's id, or clears it when given undefined. */
export function setServerId(workspaceState: WorkspaceStorage, serverId: string | undefined): Promise<BridgeState> {
  if (serverId !== undefined && !isDiscordId(serverId)) {
    throw new DiscordStoreError(`Not a Discord server id: ${JSON.stringify(serverId)}.`);
  }
  return updateState(workspaceState, (state) => {
    const next = { ...state };
    delete next.serverId;
    return serverId === undefined ? next : { ...next, serverId };
  });
}

/** Sets the category's name, or clears it when given undefined, so the project folder's name stands for it. */
export function setCategoryName(workspaceState: WorkspaceStorage, categoryName: string | undefined): Promise<BridgeState> {
  if (categoryName !== undefined && !isCategoryName(categoryName)) {
    throw new DiscordStoreError(`Not a category name Discord takes (1 to ${CATEGORY_NAME_LIMIT} characters): ${JSON.stringify(categoryName)}.`);
  }
  return updateState(workspaceState, (state) => {
    const next = { ...state };
    delete next.categoryName;
    return categoryName === undefined ? next : { ...next, categoryName };
  });
}

/** Sets the list of Discord user ids that may act, replacing the one before, each id kept once. */
export function setActingUsers(workspaceState: WorkspaceStorage, userIds: readonly string[]): Promise<BridgeState> {
  const refused = userIds.find((id) => !isDiscordId(id));
  if (refused !== undefined) {
    throw new DiscordStoreError(`Not a Discord user id: ${JSON.stringify(refused)}.`);
  }
  return updateState(workspaceState, (state) => ({ ...state, actingUsers: [...new Set(userIds)] }));
}

/** The ids `ids` gives, refused whole when one is not a Discord id. */
function checkedIds(ids: Partial<BridgeIds>): void {
  for (const field of CHANNEL_FIELDS) {
    if (ids[field] !== undefined && !isDiscordId(ids[field])) {
      throw new DiscordStoreError(`Not a Discord id for ${field}: ${JSON.stringify(ids[field])}.`);
    }
  }
  for (const [tagged, id] of Object.entries(ids.stateTags ?? {})) {
    if (!(MISSION_STATES as readonly string[]).includes(tagged) || !isDiscordId(id)) {
      throw new DiscordStoreError(`Not a mission's state and its tag's id: ${JSON.stringify(tagged)}, ${JSON.stringify(id)}.`);
    }
  }
  for (const [tagged, id] of Object.entries(ids.ideaTags ?? {})) {
    if (!(IDEA_DOCUMENT_STATES as readonly string[]).includes(tagged) || !isDiscordId(id)) {
      throw new DiscordStoreError(`Not an idea's state and its tag's id: ${JSON.stringify(tagged)}, ${JSON.stringify(id)}.`);
    }
  }
}

/**
 * Remembers the ids `ids` gives, each replacing the one before, the ids it does not give kept; the
 * state tags of a forum, which belong to it alone, replace those kept of it whole. The category's id, which a setup
 * and a rebuild alone give, once the standing channels are made in it, stores the number of the layout
 * made with it and clears the mark of a disconnect, so the project is connected again by that one
 * write.
 */
export function rememberIds(workspaceState: WorkspaceStorage, ids: Partial<BridgeIds>): Promise<BridgeState> {
  checkedIds(ids);
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state };
    for (const field of CHANNEL_FIELDS) {
      if (ids[field] !== undefined) {
        next[field] = ids[field];
      }
    }
    if (ids.stateTags !== undefined) {
      next.stateTags = { ...ids.stateTags };
    }
    if (ids.ideaTags !== undefined) {
      next.ideaTags = { ...ids.ideaTags };
    }
    if (ids.categoryId !== undefined) {
      next.layout = LAYOUT_NUMBER;
      delete next.disconnected;
    }
    return next;
  });
}

/**
 * Remembers the post the mission at `mission` keeps in `active-missions`, replacing the one kept for
 * it before, or forgets it when given undefined, every other kept.
 */
export function rememberMissionPost(workspaceState: WorkspaceStorage, mission: string, post: MissionPost | undefined): Promise<BridgeState> {
  const read = readPost(post, MISSION_STATES);
  if (mission === '' || (post !== undefined && read === undefined)) {
    throw new DiscordStoreError(`Not a mission path and its post: ${JSON.stringify(mission)}, ${JSON.stringify(post)}.`);
  }
  return updateState(workspaceState, (state) => ({ ...state, missionPosts: postsWith(state.missionPosts, mission, read) }));
}

/**
 * Remembers the post the idea at `idea` keeps in `development-ideas`, replacing the one kept for it
 * before, or forgets it when given undefined, every other kept.
 */
export function rememberIdeaPost(workspaceState: WorkspaceStorage, idea: string, post: IdeaPost | undefined): Promise<BridgeState> {
  const read = readPost(post, IDEA_DOCUMENT_STATES);
  if (idea === '' || (post !== undefined && read === undefined)) {
    throw new DiscordStoreError(`Not an idea's path and its post: ${JSON.stringify(idea)}, ${JSON.stringify(post)}.`);
  }
  return updateState(workspaceState, (state) => ({ ...state, ideaPosts: postsWith(state.ideaPosts, idea, read) }));
}

/** Remembers the message `message` standing in `needs-you`, replacing the one kept under its id in its place, or after every other. */
export function rememberInboxMessage(workspaceState: WorkspaceStorage, message: InboxMessage): Promise<BridgeState> {
  const read = readInboxMessage(message);
  if (read === undefined) {
    throw new DiscordStoreError(`Not a needs-you message: ${JSON.stringify(message)}.`);
  }
  return updateState(workspaceState, (state) => {
    const kept = state.inboxMessages ?? [];
    const standing = kept.some((each) => each.id === read.id);
    return { ...state, inboxMessages: standing ? kept.map((each) => (each.id === read.id ? read : each)) : [...kept, read] };
  });
}

/** Forgets the message of `needs-you` whose id is `id`, every other kept. */
export function forgetInboxMessage(workspaceState: WorkspaceStorage, id: string): Promise<BridgeState> {
  return updateState(workspaceState, (state) => ({ ...state, inboxMessages: (state.inboxMessages ?? []).filter((each) => each.id !== id) }));
}

/** Remembers the post `post` made in the `finished-missions` forum, after every other. */
export function rememberFinishedMissionPost(workspaceState: WorkspaceStorage, post: FinishedMissionPost): Promise<BridgeState> {
  const read = readFinishedMissionPost(post);
  if (read === undefined) {
    throw new DiscordStoreError(`Not a finished mission's post: ${JSON.stringify(post)}.`);
  }
  return updateState(workspaceState, (state) => ({ ...state, finishedMissionPosts: [...(state.finishedMissionPosts ?? []), read] }));
}

/** Marks the project disconnected, every id the bridge remembers and every other value kept. */
export function disconnect(workspaceState: WorkspaceStorage): Promise<BridgeState> {
  return updateState(workspaceState, (state) => ({ ...state, disconnected: true }));
}

/** Clears the mark of a disconnect alone, every other value kept. */
export function clearDisconnected(workspaceState: WorkspaceStorage): Promise<BridgeState> {
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state };
    delete next.disconnected;
    return next;
  });
}

/** Clears every id the bridge remembers, the category's, every channel's, every tag's, every message's, and every post's, with the number of the layout they are of, and nothing else. */
export function forgetIds(workspaceState: WorkspaceStorage): Promise<BridgeState> {
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state };
    delete next.missionPosts;
    delete next.ideaPosts;
    delete next.inboxMessages;
    delete next.finishedMissionPosts;
    for (const field of CHANNEL_FIELDS) {
      delete next[field];
    }
    delete next.stateTags;
    delete next.ideaTags;
    delete next.layout;
    return next;
  });
}

/**
 * Forgets what the bridge has standing in the category, the category's own id and every other value
 * kept: the standing channel `channel` with the posts and the messages kept as standing in it, or,
 * where none is given, every standing channel, tag, post, and message.
 */
export function forgetStanding(workspaceState: WorkspaceStorage, channel?: string): Promise<BridgeState> {
  const goes = (id: string | undefined): boolean => channel === undefined || id === channel;
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state };
    if (goes(state.activeMissionsChannelId)) {
      delete next.stateTags;
    }
    if (goes(state.developmentIdeasChannelId)) {
      delete next.ideaTags;
    }
    for (const field of CHANNEL_FIELDS) {
      if (field !== 'categoryId' && goes(state[field])) {
        delete next[field];
      }
    }
    next.missionPosts = postsWhere(state.missionPosts, (_, post) => !goes(post.forum));
    next.ideaPosts = postsWhere(state.ideaPosts, (_, post) => !goes(post.forum));
    next.inboxMessages = (state.inboxMessages ?? []).filter((each) => !goes(each.channel));
    next.finishedMissionPosts = (state.finishedMissionPosts ?? []).filter((each) => !goes(each.forum));
    return next;
  });
}

/** The key the project's token is kept under in secret storage, for the slot `slot`. */
export function tokenKey(slot: string): string {
  return `${TOKEN_SECRET_PREFIX}${slot}`;
}

/** The bot's token held for this project, or undefined when none is. */
export async function storedToken(storage: BridgeStorage): Promise<string | undefined> {
  const slot = storedBridgeState(storage.workspaceState).tokenSlot;
  if (slot === undefined) {
    return undefined;
  }
  const token = await storage.secrets.get(tokenKey(slot));
  return token === undefined || token === '' ? undefined : token;
}

/** Sets the bot's token for this project, replacing the one held, under the project's slot, made the first time. */
export async function storeToken(storage: BridgeStorage, token: string): Promise<void> {
  if (token.trim() === '' || /\s/.test(token)) {
    throw new DiscordStoreError('A bot token is one word of text, not empty.');
  }
  let slot = storedBridgeState(storage.workspaceState).tokenSlot;
  if (slot === undefined) {
    const made = randomUUID();
    await updateState(storage.workspaceState, (state) => ({ ...state, tokenSlot: made }));
    slot = made;
  }
  await storage.secrets.store(tokenKey(slot), token);
}

/** Removes the bot's token held for this project from secret storage, the bridge's other values kept. */
export async function removeToken(storage: BridgeStorage): Promise<void> {
  const slot = storedBridgeState(storage.workspaceState).tokenSlot;
  if (slot !== undefined) {
    await storage.secrets.delete(tokenKey(slot));
  }
}

/** Whether a project holding `state` is set up and not disconnected since: its server id set, the category's id remembered, and no disconnect marking it. */
export function isSetUp(state: BridgeState): boolean {
  return state.serverId !== undefined && state.categoryId !== undefined && state.disconnected !== true;
}

/** Whether what `state` remembers standing in its category is of an earlier layout than the one this code makes: a category's id held with another number, or with none. */
export function holdsEarlierLayout(state: BridgeState): boolean {
  return state.categoryId !== undefined && state.layout !== LAYOUT_NUMBER;
}

/** Whether a project holding `state` is at rest until its rebuild: set up, and holding an earlier layout. */
export function isResting(state: BridgeState): boolean {
  return isSetUp(state) && holdsEarlierLayout(state);
}

/** Whether the bridge may send anything for a project holding `state`: set up, and not at rest. */
export function maySend(state: BridgeState): boolean {
  return isSetUp(state) && !holdsEarlierLayout(state);
}

/** Whether a project holding `token` and `state` is connected: its token held, set up with no disconnect since, and not at rest (`maySend`). */
export function connected(token: string | undefined, state: BridgeState): boolean {
  return token !== undefined && maySend(state);
}

/** Whether this project is connected to Discord, read from its token in secret storage and its values in `workspaceState`. */
export async function isConnected(storage: BridgeStorage): Promise<boolean> {
  return connected(await storedToken(storage), storedBridgeState(storage.workspaceState));
}
