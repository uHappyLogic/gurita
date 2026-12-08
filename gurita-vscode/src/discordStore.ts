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
// bridge remembers once set up, the category's, those of its two standing channels, `new-mission`
// and `finished-missions`, and each mission's channel's by the mission path it belongs to. A
// project is connected when its token is held, its server id is set, and the category's id is
// remembered (`connected`). A disconnect (`disconnect`) clears those ids from that same entry and
// nothing else: the token, the slot, and the three settings stay, so a second setup takes them up
// again.
//
// A Discord id is a snowflake, written as decimal digits; a category's name is text of 1 to 100
// characters, as Discord takes a channel's name. A stored value is read field by field, a field not
// in form passed over and never refused, and a write refuses a value not in form with a
// `DiscordStoreError`, so what is written reads back whole. Mission paths are kept as own properties
// whatever text they hold, `__proto__` included. This module imports nothing from `vscode`: the
// extension hands it its `ExtensionContext` as a `BridgeStorage`.

import { randomUUID } from 'node:crypto';
import type { WorkspaceStorage } from './assignmentStores';

/** The `workspaceState` key the bridge's settings, slot, and ids are kept under. */
export const BRIDGE_KEY = 'gurita.discordBridge';

/** What the key the token is kept under in secret storage opens with, the project's slot following it. */
export const TOKEN_SECRET_PREFIX = 'gurita.discordToken.';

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

/** The ids the bridge remembers once the project is set up: the category's, its two standing channels', and each mission's channel's. */
export interface BridgeIds {
  categoryId?: string;
  newMissionChannelId?: string;
  finishedMissionsChannelId?: string;
  /** Each mission's channel's id, by the mission path it belongs to. */
  missionChannels: Record<string, string>;
}

/** What the bridge keeps in `workspaceState`: its three settings, its token's slot, and its ids. */
export interface BridgeState extends BridgeIds {
  /** The slot the token is kept under in secret storage, once a token was first set. */
  tokenSlot?: string;
  serverId?: string;
  categoryName?: string;
  /** The Discord user ids that may act, each once, in the order they were given. */
  actingUsers: string[];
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
  const state: BridgeState = { actingUsers: [], missionChannels: {} };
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
  for (const field of ['categoryId', 'newMissionChannelId', 'finishedMissionsChannelId'] as const) {
    if (isDiscordId(value[field])) {
      state[field] = value[field];
    }
  }
  if (isRecord(value.missionChannels)) {
    for (const [mission, id] of Object.entries(value.missionChannels)) {
      if (mission !== '' && isDiscordId(id)) {
        put(state.missionChannels, mission, id);
      }
    }
  }
  return state;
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
  for (const field of ['categoryId', 'newMissionChannelId', 'finishedMissionsChannelId'] as const) {
    if (state[field] !== undefined) {
      value[field] = state[field];
    }
  }
  const channels: Record<string, string> = {};
  for (const [mission, id] of Object.entries(state.missionChannels)) {
    put(channels, mission, id);
  }
  value.missionChannels = channels;
  return value;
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
  for (const field of ['categoryId', 'newMissionChannelId', 'finishedMissionsChannelId'] as const) {
    if (ids[field] !== undefined && !isDiscordId(ids[field])) {
      throw new DiscordStoreError(`Not a Discord id for ${field}: ${JSON.stringify(ids[field])}.`);
    }
  }
  for (const [mission, id] of Object.entries(ids.missionChannels ?? {})) {
    if (mission === '' || !isDiscordId(id)) {
      throw new DiscordStoreError(`Not a mission path and channel id: ${JSON.stringify(mission)}, ${JSON.stringify(id)}.`);
    }
  }
}

/**
 * Remembers the ids `ids` gives, each replacing the one before, the ids it does not give kept;
 * each mission channel it gives is set by its mission path beside those already remembered.
 */
export function rememberIds(workspaceState: WorkspaceStorage, ids: Partial<BridgeIds>): Promise<BridgeState> {
  checkedIds(ids);
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state, missionChannels: { ...state.missionChannels } };
    for (const field of ['categoryId', 'newMissionChannelId', 'finishedMissionsChannelId'] as const) {
      if (ids[field] !== undefined) {
        next[field] = ids[field];
      }
    }
    for (const [mission, id] of Object.entries(ids.missionChannels ?? {})) {
      put(next.missionChannels, mission, id);
    }
    return next;
  });
}

/** Forgets the channel remembered for the mission at `mission`, every other id kept. */
export function forgetMissionChannel(workspaceState: WorkspaceStorage, mission: string): Promise<BridgeState> {
  return updateState(workspaceState, (state) => {
    const missionChannels: Record<string, string> = {};
    for (const [each, id] of Object.entries(state.missionChannels)) {
      if (each !== mission) {
        put(missionChannels, each, id);
      }
    }
    return { ...state, missionChannels };
  });
}

/** Clears every id the bridge remembers, the category's and every channel's, and nothing else. */
export function disconnect(workspaceState: WorkspaceStorage): Promise<BridgeState> {
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state, missionChannels: {} };
    delete next.categoryId;
    delete next.newMissionChannelId;
    delete next.finishedMissionsChannelId;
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

/** Whether a project holding `token` and `state` is connected: its token held, its server id set, and the category's id remembered. */
export function connected(token: string | undefined, state: BridgeState): boolean {
  return token !== undefined && state.serverId !== undefined && state.categoryId !== undefined;
}

/** Whether this project is connected to Discord, read from its token in secret storage and its values in `workspaceState`. */
export async function isConnected(storage: BridgeStorage): Promise<boolean> {
  return connected(await storedToken(storage), storedBridgeState(storage.workspaceState));
}
