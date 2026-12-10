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
// `needs-you`, and `finished-missions`, the state tags' of the `active-missions` forum by the state
// each shows (`StateTags`),
// each mission's channel's by the mission path it belongs to, and the
// ids of the messages pinned in a mission's channel, its goal's (one per part, in order) and its
// status message's, by the same path, written only once one is posted, and each mission's stages
// (`MissionStages`), by the same path: the stage its channel's timeline last announced, the id of
// the thread kept for each stage a run was started for, the number each stage's thread carries, the
// mark saying how its run stands, the name it was last given and the times it was last renamed, the
// stage line still awaiting its thread, and the rounds opened in the additional review round's
// thread, and each mission's question cards
// (`QuestionCard`), by the same path and each question's Short Title: the thread a card was posted
// into, its message's id, the question's text it was last drawn with, and whether it was edited down
// once its question was gone, and the description of each mission finished since the project was
// connected posted into `finished-missions` (`FinishedPost`), by its path: the id of the mission's
// channel it was posted for, the id of the `finished-missions` channel it stands in, its messages'
// ids, one per part in order, and whether every part stands, kept after the mission's channel is
// removed so its **Capture principles** button is still resolved, and the post each mission keeps in
// `active-missions` (`MissionPost`), by its path: its id, the id of the forum it stands in, the name
// it was given, the state its tag was last set to, and what its first message was last drawn with,
// so a window opened again edits no message and sets no tag that stands as it is, and the messages
// standing in `needs-you` (`InboxMessage`), one per open wait: each one's id, the id of the channel it
// stands in, the mission and the wait it is for, and what it last said, so a window opened again
// posts no wait twice and removes the message of one settled since, and the posts made in the
// `finished-missions` forum (`FinishedMissionPost`), one per finished mission, in the order they were
// made: each one's id, the id of the forum it stands in, the mission's path, and the id of the post in
// `active-missions` it took the place of, so a finish whose removal of that post was refused is
// posted once. A project is connected when its token is
// held, its server id is set, and the category's id is remembered (`connected`). A disconnect (`disconnect`) clears those ids from that same entry and
// nothing else: the token, the slot, and the three settings stay, so a second setup takes them up
// again. Forgetting a mission's channel forgets its messages' ids, its stages, and its cards with it, and
// forgetting a thread found gone forgets it, its mark, the name it was given, and the times it was
// renamed from its stage, the stage keeping its number, and the cards posted into it.
//
// A Discord id is a snowflake, written as decimal digits; a category's name is text of 1 to 100
// characters, as Discord takes a channel's name. A stored value is read field by field, a field not
// in form passed over and never refused, and a write refuses a value not in form with a
// `DiscordStoreError`, so what is written reads back whole. Mission paths and Short Titles are kept
// as own properties whatever text they hold, `__proto__` included. This module imports nothing from `vscode`: the
// extension hands it its `ExtensionContext` as a `BridgeStorage`.

import { randomUUID } from 'node:crypto';
import type { WorkspaceStorage } from './assignmentStores';
import { WORKFLOW_STEPS, type WorkflowStep } from './workflow';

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

/** The states a mission shows, one at a time: waiting on a person, a run going, a run stopped, idle, and absent, not in the checked-out tree. */
export const MISSION_STATES = ['waiting', 'running', 'stopped', 'idle', 'absent'] as const;
export type MissionState = (typeof MISSION_STATES)[number];

/** The ids of the tags of the `active-missions` forum, by the state each shows. */
export type StateTags = Partial<Record<MissionState, string>>;

/** The fields an id of the category or of a standing channel is kept under, in the order they are written. */
const CHANNEL_FIELDS = ['categoryId', 'activeMissionsChannelId', 'needsYouChannelId', 'finishedMissionsChannelId'] as const;

/** The ids the bridge remembers once the project is set up: the category's, its standing channels', the state tags', and each mission's channel's. */
export interface BridgeIds {
  categoryId?: string;
  activeMissionsChannelId?: string;
  needsYouChannelId?: string;
  finishedMissionsChannelId?: string;
  /** The state tags of the `active-missions` forum, left out while none is kept. */
  stateTags?: StateTags;
  /** Each mission's channel's id, by the mission path it belongs to. */
  missionChannels: Record<string, string>;
}

/** The ids of the messages pinned in a mission's channel: its goal's, one per part in order, and its status message's. */
export interface MissionMessages {
  goal: string[];
  status?: string;
}

/** How the run of a stage stands, as its thread's mark says it: going, ended finished, or ended stopped. */
export type StageMark = 'running' | 'finished' | 'stopped';

/** The marks a stage's thread can carry. */
const STAGE_MARK_NAMES: readonly StageMark[] = ['running', 'finished', 'stopped'];

/**
 * What the bridge keeps of a mission's stages: the stage its channel's timeline last announced, the
 * thread kept for each stage a run was started for, by its step, the number each stage's thread
 * carries in its name, counted from 1 in the order the mission's threads were made and kept by the
 * stage when its thread is found gone, the mark saying how each standing thread's run stands, the
 * name each standing thread was last given in Discord, the times, in milliseconds since the Unix
 * epoch, of its last renames, the id of the stage line posted for `stage` whose thread is still to
 * be started from it, whether a round is still to be opened in the additional review round's thread,
 * and how many rounds were opened there.
 */
export interface MissionStages {
  stage?: WorkflowStep;
  threads: Partial<Record<WorkflowStep, string>>;
  numbers?: Partial<Record<WorkflowStep, number>>;
  marks?: Partial<Record<WorkflowStep, StageMark>>;
  names?: Partial<Record<WorkflowStep, string>>;
  renamed?: Partial<Record<WorkflowStep, number[]>>;
  opening?: string;
  roundDue?: true;
  rounds?: number;
}

/**
 * What the bridge keeps of one question's card in a mission's channel: the id of the thread it was
 * posted into, its message's id, the question's text it was last drawn with, and whether it was
 * edited down to say the question is no longer open.
 */
export interface QuestionCard {
  channel: string;
  message: string;
  question: string;
  closed?: true;
}

/**
 * The description of a finished mission posted into `finished-missions`: the id of the mission's
 * channel it was posted for, the id of the `finished-missions` channel it stands in, the ids of its
 * messages, one per part in order, and whether every part stands.
 */
export interface FinishedPost {
  for: string;
  channel: string;
  messages: string[];
  complete?: true;
}

/**
 * The post a mission keeps in `active-missions`: its id, which names its first message too, the id
 * of the forum it was made in, the name it was given, the state its tag was last set to, left out
 * where none is known to be set, and its first message's content and its embed's description as last
 * drawn, the content left out where an edit of it was refused, the description where none was drawn.
 */
export interface MissionPost {
  id: string;
  forum: string;
  name: string;
  state?: MissionState;
  content?: string;
  goal?: string;
}

/**
 * A message standing in `needs-you`: its id, the id of the channel it was posted into, the path of
 * the mission that waits, the key telling the wait from every other of that mission, and its content
 * as last drawn, left out where an edit of it was refused.
 */
export interface InboxMessage {
  id: string;
  channel: string;
  mission: string;
  wait: string;
  content?: string;
}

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
  /** The ids of each mission's pinned messages, by its path, left out while none is kept. */
  missionMessages?: Record<string, MissionMessages>;
  /** Each mission's stages, by its path, left out while none is kept. */
  missionStages?: Record<string, MissionStages>;
  /** Each mission's question cards, by its path and then by the question's Short Title, left out while none is kept. */
  missionCards?: Record<string, Record<string, QuestionCard>>;
  /** The description of each finished mission posted into `finished-missions`, by its path, left out while none is kept. */
  finishedPosts?: Record<string, FinishedPost>;
  /** The post each mission keeps in `active-missions`, by its path, left out while none is kept. */
  missionPosts?: Record<string, MissionPost>;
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
  for (const field of CHANNEL_FIELDS) {
    if (isDiscordId(value[field])) {
      state[field] = value[field];
    }
  }
  const tags = readStateTags(value.stateTags);
  if (tags !== undefined) {
    state.stateTags = tags;
  }
  if (isRecord(value.missionChannels)) {
    for (const [mission, id] of Object.entries(value.missionChannels)) {
      if (mission !== '' && isDiscordId(id)) {
        put(state.missionChannels, mission, id);
      }
    }
  }
  if (isRecord(value.missionMessages)) {
    const messages: Record<string, MissionMessages> = {};
    for (const [mission, kept] of Object.entries(value.missionMessages)) {
      const read = readMissionMessages(kept);
      if (mission !== '' && read !== undefined) {
        put(messages, mission, read);
      }
    }
    if (Object.keys(messages).length > 0) {
      state.missionMessages = messages;
    }
  }
  if (isRecord(value.missionStages)) {
    const stages: Record<string, MissionStages> = {};
    for (const [mission, kept] of Object.entries(value.missionStages)) {
      const read = readMissionStages(kept);
      if (mission !== '' && read !== undefined) {
        put(stages, mission, read);
      }
    }
    if (Object.keys(stages).length > 0) {
      state.missionStages = stages;
    }
  }
  if (isRecord(value.finishedPosts)) {
    const posts: Record<string, FinishedPost> = {};
    for (const [mission, kept] of Object.entries(value.finishedPosts)) {
      const read = readFinishedPost(kept);
      if (mission !== '' && read !== undefined) {
        put(posts, mission, read);
      }
    }
    if (Object.keys(posts).length > 0) {
      state.finishedPosts = posts;
    }
  }
  if (isRecord(value.missionPosts)) {
    const posts: Record<string, MissionPost> = {};
    for (const [mission, kept] of Object.entries(value.missionPosts)) {
      const read = readMissionPost(kept);
      if (mission !== '' && read !== undefined) {
        put(posts, mission, read);
      }
    }
    if (Object.keys(posts).length > 0) {
      state.missionPosts = posts;
    }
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
  if (isRecord(value.missionCards)) {
    const cards: Record<string, Record<string, QuestionCard>> = {};
    for (const [mission, kept] of Object.entries(value.missionCards)) {
      const read = readMissionCards(kept);
      if (mission !== '' && read !== undefined) {
        put(cards, mission, read);
      }
    }
    if (Object.keys(cards).length > 0) {
      state.missionCards = cards;
    }
  }
  return state;
}

/** The state tags a stored value holds, in the states' order, each not in form passed over, undefined when it holds none. */
function readStateTags(value: unknown): StateTags | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const tags: StateTags = {};
  for (const state of MISSION_STATES) {
    const id = value[state];
    if (isDiscordId(id)) {
      tags[state] = id;
    }
  }
  return Object.keys(tags).length > 0 ? tags : undefined;
}

/** One finished mission's description a stored value holds, undefined when it is not in form. */
function readFinishedPost(value: unknown): FinishedPost | undefined {
  if (!isRecord(value) || !isDiscordId(value.for) || !isDiscordId(value.channel) || !Array.isArray(value.messages) || !value.messages.every(isDiscordId)) {
    return undefined;
  }
  return writtenPost({ for: value.for, channel: value.channel, messages: value.messages, ...(value.complete === true ? { complete: true as const } : {}) });
}

/** A copy of `post`, its fields in a fixed order. */
function writtenPost(post: FinishedPost): FinishedPost {
  return { for: post.for, channel: post.channel, messages: [...post.messages], ...(post.complete === true ? { complete: true as const } : {}) };
}

/** The description posted for the finished mission at `mission`, undefined while none is kept. */
export function finishedPost(state: BridgeState, mission: string): FinishedPost | undefined {
  const kept = state.finishedPosts !== undefined && Object.prototype.hasOwnProperty.call(state.finishedPosts, mission) ? state.finishedPosts[mission] : undefined;
  return kept === undefined ? undefined : writtenPost(kept);
}

/** One mission's post a stored value holds, its further fields not in form passed over, undefined when its ids or its name are not in form. */
function readMissionPost(value: unknown): MissionPost | undefined {
  if (!isRecord(value) || !isDiscordId(value.id) || !isDiscordId(value.forum) || typeof value.name !== 'string' || value.name === '') {
    return undefined;
  }
  const state = MISSION_STATES.find((each) => each === value.state);
  return {
    id: value.id,
    forum: value.forum,
    name: value.name,
    ...(state === undefined ? {} : { state }),
    ...(typeof value.content === 'string' ? { content: value.content } : {}),
    ...(typeof value.goal === 'string' ? { goal: value.goal } : {}),
  };
}

/** The post kept for the mission at `mission`, undefined while none is. */
export function missionPost(state: BridgeState, mission: string): MissionPost | undefined {
  return state.missionPosts !== undefined && Object.prototype.hasOwnProperty.call(state.missionPosts, mission) ? { ...state.missionPosts[mission] } : undefined;
}

/** One message of `needs-you` a stored value holds, its content passed over where not in form, undefined when anything else is not in form. */
function readInboxMessage(value: unknown): InboxMessage | undefined {
  if (!isRecord(value) || !isDiscordId(value.id) || !isDiscordId(value.channel)) {
    return undefined;
  }
  if (typeof value.mission !== 'string' || value.mission === '' || typeof value.wait !== 'string' || value.wait === '') {
    return undefined;
  }
  return { id: value.id, channel: value.channel, mission: value.mission, wait: value.wait, ...(typeof value.content === 'string' ? { content: value.content } : {}) };
}

/** One post of the `finished-missions` forum a stored value holds, undefined when it is not in form. */
function readFinishedMissionPost(value: unknown): FinishedMissionPost | undefined {
  if (!isRecord(value) || !isDiscordId(value.id) || !isDiscordId(value.forum) || typeof value.mission !== 'string' || value.mission === '' || !isDiscordId(value.for)) {
    return undefined;
  }
  return { id: value.id, forum: value.forum, mission: value.mission, for: value.for };
}

/** One card a stored value holds, undefined when it is not in form. */
function readQuestionCard(value: unknown): QuestionCard | undefined {
  if (!isRecord(value) || !isDiscordId(value.channel) || !isDiscordId(value.message) || typeof value.question !== 'string') {
    return undefined;
  }
  return { channel: value.channel, message: value.message, question: value.question, ...(value.closed === true ? { closed: true as const } : {}) };
}

/** The cards a stored value holds for one mission, by Short Title, each not in form passed over, undefined when it holds none. */
function readMissionCards(value: unknown): Record<string, QuestionCard> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const cards: Record<string, QuestionCard> = {};
  for (const [title, kept] of Object.entries(value)) {
    const card = readQuestionCard(kept);
    if (title !== '' && card !== undefined) {
      put(cards, title, card);
    }
  }
  return Object.keys(cards).length > 0 ? cards : undefined;
}

/** A copy of `card`, its fields in a fixed order. */
function writtenCard(card: QuestionCard): QuestionCard {
  return { channel: card.channel, message: card.message, question: card.question, ...(card.closed === true ? { closed: true as const } : {}) };
}

/** The cards kept for the mission at `mission`, by the question's Short Title, none when none are kept. */
export function missionCards(state: BridgeState, mission: string): Record<string, QuestionCard> {
  const kept = state.missionCards !== undefined && Object.prototype.hasOwnProperty.call(state.missionCards, mission) ? state.missionCards[mission] : undefined;
  const cards: Record<string, QuestionCard> = {};
  for (const [title, card] of Object.entries(kept ?? {})) {
    put(cards, title, writtenCard(card));
  }
  return cards;
}

function isStep(value: unknown): value is WorkflowStep {
  return typeof value === 'string' && (WORKFLOW_STEPS as readonly string[]).includes(value);
}

/** Whether `value` is a stage thread's number: a whole number from 1. */
function isThreadNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

/** Whether `value` is a stage's mark. */
function isStageMark(value: unknown): value is StageMark {
  return typeof value === 'string' && (STAGE_MARK_NAMES as readonly string[]).includes(value);
}

/** Whether `value` is the times of a thread's renames: whole milliseconds since the Unix epoch, at least one. */
function isRenameTimes(value: unknown): value is number[] {
  return Array.isArray(value) && value.length > 0 && value.every((at) => typeof at === 'number' && Number.isSafeInteger(at) && at >= 0);
}

/** Whether `value` is a thread's name Discord takes: 1 to 100 characters. */
function isThreadName(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 100;
}

/** Whether `stages` holds anything worth keeping. */
function holdsStages(stages: MissionStages): boolean {
  return (
    stages.stage !== undefined ||
    Object.keys(stages.threads).length > 0 ||
    Object.keys(stages.numbers ?? {}).length > 0 ||
    Object.keys(stages.marks ?? {}).length > 0 ||
    Object.keys(stages.names ?? {}).length > 0 ||
    Object.keys(stages.renamed ?? {}).length > 0 ||
    stages.opening !== undefined ||
    stages.roundDue === true ||
    stages.rounds !== undefined
  );
}

/** `byStep` with its steps in the flow's order, undefined where it holds none. */
function inStepOrder<T>(byStep: Partial<Record<WorkflowStep, T>> | undefined): Partial<Record<WorkflowStep, T>> | undefined {
  const ordered: Partial<Record<WorkflowStep, T>> = {};
  for (const step of WORKFLOW_STEPS) {
    const value = byStep?.[step];
    if (value !== undefined) {
      ordered[step] = value;
    }
  }
  return Object.keys(ordered).length > 0 ? ordered : undefined;
}

/** `stages` as it is written: its fields in a fixed order, an unset or empty one left out. */
function writtenStages(stages: MissionStages): MissionStages {
  const numbers = inStepOrder(stages.numbers);
  const marks = inStepOrder(stages.marks);
  const names = inStepOrder(stages.names);
  const renamed = inStepOrder(stages.renamed);
  return {
    ...(stages.stage === undefined ? {} : { stage: stages.stage }),
    threads: inStepOrder(stages.threads) ?? {},
    ...(numbers === undefined ? {} : { numbers }),
    ...(marks === undefined ? {} : { marks }),
    ...(names === undefined ? {} : { names }),
    ...(renamed === undefined ? {} : { renamed: Object.fromEntries(Object.entries(renamed).map(([step, times]) => [step, [...times]])) }),
    ...(stages.opening === undefined ? {} : { opening: stages.opening }),
    ...(stages.roundDue === true ? { roundDue: true as const } : {}),
    ...(stages.rounds === undefined ? {} : { rounds: stages.rounds }),
  };
}

/** The stages a stored value holds for one mission, its fields not in form passed over, undefined when it holds none. */
function readMissionStages(value: unknown): MissionStages | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const stages: MissionStages = { threads: {} };
  if (isStep(value.stage)) {
    stages.stage = value.stage;
  }
  if (isRecord(value.threads)) {
    for (const step of WORKFLOW_STEPS) {
      if (isDiscordId(value.threads[step])) {
        stages.threads[step] = value.threads[step];
      }
    }
  }
  if (isRecord(value.numbers)) {
    for (const step of WORKFLOW_STEPS) {
      const number = value.numbers[step];
      if (isThreadNumber(number)) {
        stages.numbers = { ...stages.numbers, [step]: number };
      }
    }
  }
  if (isRecord(value.marks)) {
    for (const step of WORKFLOW_STEPS) {
      const mark = value.marks[step];
      if (isStageMark(mark)) {
        stages.marks = { ...stages.marks, [step]: mark };
      }
    }
  }
  if (isRecord(value.names)) {
    for (const step of WORKFLOW_STEPS) {
      const name = value.names[step];
      if (isThreadName(name)) {
        stages.names = { ...stages.names, [step]: name };
      }
    }
  }
  if (isRecord(value.renamed)) {
    for (const step of WORKFLOW_STEPS) {
      const times = value.renamed[step];
      if (isRenameTimes(times)) {
        stages.renamed = { ...stages.renamed, [step]: [...times] };
      }
    }
  }
  if (isDiscordId(value.opening)) {
    stages.opening = value.opening;
  }
  if (value.roundDue === true) {
    stages.roundDue = true;
  }
  if (typeof value.rounds === 'number' && Number.isSafeInteger(value.rounds) && value.rounds >= 0) {
    stages.rounds = value.rounds;
  }
  return holdsStages(stages) ? stages : undefined;
}

/** The stages kept for the mission at `mission`, none when none are kept. */
export function missionStages(state: BridgeState, mission: string): MissionStages {
  const kept = state.missionStages !== undefined && Object.prototype.hasOwnProperty.call(state.missionStages, mission) ? state.missionStages[mission] : undefined;
  return kept === undefined ? { threads: {} } : writtenStages(kept);
}

/** The message ids a stored value holds for one mission, its fields not in form passed over, undefined when it holds none. */
function readMissionMessages(value: unknown): MissionMessages | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const messages: MissionMessages = { goal: Array.isArray(value.goal) ? value.goal.filter(isDiscordId) : [] };
  if (isDiscordId(value.status)) {
    messages.status = value.status;
  }
  return messages.goal.length > 0 || messages.status !== undefined ? messages : undefined;
}

/** The message ids kept for the mission at `mission`, none when none are kept. */
export function missionMessages(state: BridgeState, mission: string): MissionMessages {
  const kept = state.missionMessages !== undefined && Object.prototype.hasOwnProperty.call(state.missionMessages, mission) ? state.missionMessages[mission] : undefined;
  return kept === undefined ? { goal: [] } : { goal: [...kept.goal], ...(kept.status === undefined ? {} : { status: kept.status }) };
}

/**
 * The path of the mission whose channel, one of its stages' threads, or the thread one of its
 * question cards was posted into is `channelId`, undefined when the bridge keeps it for none.
 */
export function missionOfChannel(state: BridgeState, channelId: string): string | undefined {
  for (const [mission, id] of Object.entries(state.missionChannels)) {
    if (id === channelId) {
      return mission;
    }
  }
  for (const [mission, stages] of Object.entries(state.missionStages ?? {})) {
    if (Object.values(stages.threads).includes(channelId)) {
      return mission;
    }
  }
  for (const [mission, cards] of Object.entries(state.missionCards ?? {})) {
    if (Object.values(cards).some((card) => card.channel === channelId)) {
      return mission;
    }
  }
  return undefined;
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
  for (const field of CHANNEL_FIELDS) {
    if (state[field] !== undefined) {
      value[field] = state[field];
    }
  }
  const tags = readStateTags(state.stateTags);
  if (tags !== undefined) {
    value.stateTags = tags;
  }
  const channels: Record<string, string> = {};
  for (const [mission, id] of Object.entries(state.missionChannels)) {
    put(channels, mission, id);
  }
  value.missionChannels = channels;
  const messages: Record<string, MissionMessages> = {};
  for (const [mission, kept] of Object.entries(state.missionMessages ?? {})) {
    if (kept.goal.length > 0 || kept.status !== undefined) {
      put(messages, mission, { goal: [...kept.goal], ...(kept.status === undefined ? {} : { status: kept.status }) });
    }
  }
  if (Object.keys(messages).length > 0) {
    value.missionMessages = messages;
  }
  const stages: Record<string, MissionStages> = {};
  for (const [mission, kept] of Object.entries(state.missionStages ?? {})) {
    if (holdsStages(kept)) {
      put(stages, mission, writtenStages(kept));
    }
  }
  if (Object.keys(stages).length > 0) {
    value.missionStages = stages;
  }
  const cards: Record<string, Record<string, QuestionCard>> = {};
  for (const [mission, kept] of Object.entries(state.missionCards ?? {})) {
    const each: Record<string, QuestionCard> = {};
    for (const [title, card] of Object.entries(kept)) {
      put(each, title, writtenCard(card));
    }
    if (Object.keys(each).length > 0) {
      put(cards, mission, each);
    }
  }
  if (Object.keys(cards).length > 0) {
    value.missionCards = cards;
  }
  const posts: Record<string, FinishedPost> = {};
  for (const [mission, kept] of Object.entries(state.finishedPosts ?? {})) {
    put(posts, mission, writtenPost(kept));
  }
  if (Object.keys(posts).length > 0) {
    value.finishedPosts = posts;
  }
  const kept: Record<string, MissionPost> = {};
  for (const [mission, post] of Object.entries(state.missionPosts ?? {})) {
    put(kept, mission, post);
  }
  if (Object.keys(kept).length > 0) {
    value.missionPosts = kept;
  }
  if (state.inboxMessages !== undefined && state.inboxMessages.length > 0) {
    value.inboxMessages = state.inboxMessages.map((each) => ({ ...each }));
  }
  if (state.finishedMissionPosts !== undefined && state.finishedMissionPosts.length > 0) {
    value.finishedMissionPosts = state.finishedMissionPosts.map((each) => ({ ...each }));
  }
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
  for (const [mission, id] of Object.entries(ids.missionChannels ?? {})) {
    if (mission === '' || !isDiscordId(id)) {
      throw new DiscordStoreError(`Not a mission path and channel id: ${JSON.stringify(mission)}, ${JSON.stringify(id)}.`);
    }
  }
}

/**
 * Remembers the ids `ids` gives, each replacing the one before, the ids it does not give kept; the
 * state tags, which belong to one forum, replace those kept whole;
 * each mission channel it gives is set by its mission path beside those already remembered.
 */
export function rememberIds(workspaceState: WorkspaceStorage, ids: Partial<BridgeIds>): Promise<BridgeState> {
  checkedIds(ids);
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state, missionChannels: { ...state.missionChannels } };
    for (const field of CHANNEL_FIELDS) {
      if (ids[field] !== undefined) {
        next[field] = ids[field];
      }
    }
    if (ids.stateTags !== undefined) {
      next.stateTags = { ...ids.stateTags };
    }
    for (const [mission, id] of Object.entries(ids.missionChannels ?? {})) {
      put(next.missionChannels, mission, id);
    }
    return next;
  });
}

/**
 * Remembers the ids of the messages pinned in the channel of the mission at `mission`, replacing
 * those kept for it before; ids that are none, an empty goal and no status, forget its entry.
 */
export function rememberMissionMessages(workspaceState: WorkspaceStorage, mission: string, messages: MissionMessages): Promise<BridgeState> {
  if (mission === '' || !messages.goal.every(isDiscordId) || (messages.status !== undefined && !isDiscordId(messages.status))) {
    throw new DiscordStoreError(`Not a mission path and message ids: ${JSON.stringify(mission)}, ${JSON.stringify(messages)}.`);
  }
  return updateState(workspaceState, (state) => {
    const kept: Record<string, MissionMessages> = {};
    for (const [each, ids] of Object.entries(state.missionMessages ?? {})) {
      if (each !== mission) {
        put(kept, each, ids);
      }
    }
    if (messages.goal.length > 0 || messages.status !== undefined) {
      put(kept, mission, { goal: [...messages.goal], ...(messages.status === undefined ? {} : { status: messages.status }) });
    }
    return { ...state, missionMessages: kept };
  });
}

/**
 * Remembers the stages of the mission at `mission`, replacing those kept for it before; stages
 * holding nothing forget its entry.
 */
export function rememberMissionStages(workspaceState: WorkspaceStorage, mission: string, stages: MissionStages): Promise<BridgeState> {
  const ids = [...Object.values(stages.threads), ...(stages.opening === undefined ? [] : [stages.opening])];
  const steps = [
    ...Object.keys(stages.threads),
    ...Object.keys(stages.numbers ?? {}),
    ...Object.keys(stages.marks ?? {}),
    ...Object.keys(stages.names ?? {}),
    ...Object.keys(stages.renamed ?? {}),
    ...(stages.stage === undefined ? [] : [stages.stage]),
  ];
  if (
    mission === '' ||
    !ids.every(isDiscordId) ||
    !steps.every(isStep) ||
    !Object.values(stages.numbers ?? {}).every(isThreadNumber) ||
    !Object.values(stages.marks ?? {}).every(isStageMark) ||
    !Object.values(stages.names ?? {}).every(isThreadName) ||
    !Object.values(stages.renamed ?? {}).every(isRenameTimes) ||
    (stages.rounds !== undefined && !(Number.isSafeInteger(stages.rounds) && stages.rounds >= 0))
  ) {
    throw new DiscordStoreError(`Not a mission path and its stages: ${JSON.stringify(mission)}, ${JSON.stringify(stages)}.`);
  }
  return updateState(workspaceState, (state) => {
    const kept: Record<string, MissionStages> = {};
    for (const [each, held] of Object.entries(state.missionStages ?? {})) {
      if (each !== mission) {
        put(kept, each, held);
      }
    }
    if (holdsStages(stages)) {
      put(kept, mission, writtenStages(stages));
    }
    return { ...state, missionStages: kept };
  });
}

/**
 * Remembers the card of the question `title` in the channel of the mission at `mission`, replacing
 * the one kept for it before, or forgets it when given undefined, every other card kept.
 */
export function rememberQuestionCard(workspaceState: WorkspaceStorage, mission: string, title: string, card: QuestionCard | undefined): Promise<BridgeState> {
  if (mission === '' || title === '' || (card !== undefined && readQuestionCard(card) === undefined)) {
    throw new DiscordStoreError(`Not a mission path, a Short Title, and a card: ${JSON.stringify(mission)}, ${JSON.stringify(title)}, ${JSON.stringify(card)}.`);
  }
  return updateState(workspaceState, (state) => {
    const kept: Record<string, Record<string, QuestionCard>> = {};
    for (const [each, held] of Object.entries(state.missionCards ?? {})) {
      if (each !== mission) {
        put(kept, each, held);
      }
    }
    const cards = missionCards(state, mission);
    if (card === undefined) {
      delete cards[title];
    } else {
      put(cards, title, writtenCard(card));
    }
    if (Object.keys(cards).length > 0) {
      put(kept, mission, cards);
    }
    return { ...state, missionCards: kept };
  });
}

/**
 * Remembers the description posted for the finished mission at `mission`, replacing the one kept
 * for it before, or forgets it when given undefined, every other kept.
 */
export function rememberFinishedPost(workspaceState: WorkspaceStorage, mission: string, post: FinishedPost | undefined): Promise<BridgeState> {
  if (mission === '' || (post !== undefined && readFinishedPost(post) === undefined)) {
    throw new DiscordStoreError(`Not a mission path and a finished mission's description: ${JSON.stringify(mission)}, ${JSON.stringify(post)}.`);
  }
  return updateState(workspaceState, (state) => {
    const kept: Record<string, FinishedPost> = {};
    for (const [each, held] of Object.entries(state.finishedPosts ?? {})) {
      if (each !== mission) {
        put(kept, each, held);
      }
    }
    if (post !== undefined) {
      put(kept, mission, writtenPost(post));
    }
    return { ...state, finishedPosts: kept };
  });
}

/**
 * Remembers the post the mission at `mission` keeps in `active-missions`, replacing the one kept for
 * it before, or forgets it when given undefined, every other kept.
 */
export function rememberMissionPost(workspaceState: WorkspaceStorage, mission: string, post: MissionPost | undefined): Promise<BridgeState> {
  const read = readMissionPost(post);
  if (mission === '' || (post !== undefined && read === undefined)) {
    throw new DiscordStoreError(`Not a mission path and its post: ${JSON.stringify(mission)}, ${JSON.stringify(post)}.`);
  }
  return updateState(workspaceState, (state) => {
    const kept: Record<string, MissionPost> = {};
    for (const [each, held] of Object.entries(state.missionPosts ?? {})) {
      if (each !== mission) {
        put(kept, each, held);
      }
    }
    if (read !== undefined) {
      put(kept, mission, read);
    }
    return { ...state, missionPosts: kept };
  });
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

/** Forgets the channel remembered for the mission at `mission`, its messages' ids, its stages, and its cards, every other id kept. */
export function forgetMissionChannel(workspaceState: WorkspaceStorage, mission: string): Promise<BridgeState> {
  return updateState(workspaceState, (state) => {
    const missionChannels: Record<string, string> = {};
    for (const [each, id] of Object.entries(state.missionChannels)) {
      if (each !== mission) {
        put(missionChannels, each, id);
      }
    }
    const kept: Record<string, MissionMessages> = {};
    for (const [each, ids] of Object.entries(state.missionMessages ?? {})) {
      if (each !== mission) {
        put(kept, each, ids);
      }
    }
    const stages: Record<string, MissionStages> = {};
    for (const [each, held] of Object.entries(state.missionStages ?? {})) {
      if (each !== mission) {
        put(stages, each, held);
      }
    }
    const cards: Record<string, Record<string, QuestionCard>> = {};
    for (const [each, held] of Object.entries(state.missionCards ?? {})) {
      if (each !== mission) {
        put(cards, each, held);
      }
    }
    return { ...state, missionChannels, missionMessages: kept, missionStages: stages, missionCards: cards };
  });
}

/**
 * Forgets the thread `threadId` of the mission at `mission`, found gone in Discord: the stage whose
 * thread it was keeps no thread, no mark, no name given it, and no rename's time, but keeps its number, and where it is the stage the timeline last announced, that
 * announcement is forgotten too, and each question card posted into it is forgotten with it, so the
 * next keeping makes the thread again beneath a line naming the stage and posts the cards anew.
 */
export function forgetThread(workspaceState: WorkspaceStorage, mission: string, threadId: string): Promise<BridgeState> {
  return updateState(workspaceState, (state) => {
    const stages: Record<string, MissionStages> = {};
    for (const [each, held] of Object.entries(state.missionStages ?? {})) {
      if (each !== mission) {
        put(stages, each, held);
        continue;
      }
      const threads: Partial<Record<WorkflowStep, string>> = {};
      const marks: Partial<Record<WorkflowStep, StageMark>> = { ...held.marks };
      const names: Partial<Record<WorkflowStep, string>> = { ...held.names };
      const renamed: Partial<Record<WorkflowStep, number[]>> = { ...held.renamed };
      for (const [step, id] of Object.entries(held.threads) as [WorkflowStep, string][]) {
        if (id !== threadId) {
          threads[step] = id;
        } else {
          delete marks[step];
          delete names[step];
          delete renamed[step];
        }
      }
      const kept = writtenStages({ ...held, threads, marks, names, renamed });
      if (held.stage !== undefined && held.threads[held.stage] === threadId) {
        delete kept.stage;
      }
      if (holdsStages(kept)) {
        put(stages, each, kept);
      }
    }
    const cards: Record<string, Record<string, QuestionCard>> = {};
    for (const [each, held] of Object.entries(state.missionCards ?? {})) {
      if (each !== mission) {
        put(cards, each, held);
        continue;
      }
      const left: Record<string, QuestionCard> = {};
      for (const [title, card] of Object.entries(held)) {
        if (card.channel !== threadId) {
          put(left, title, card);
        }
      }
      if (Object.keys(left).length > 0) {
        put(cards, each, left);
      }
    }
    return { ...state, missionStages: stages, missionCards: cards };
  });
}

/** Clears every id the bridge remembers, the category's, every channel's, every tag's, every message's, and every post's, and nothing else. */
export function disconnect(workspaceState: WorkspaceStorage): Promise<BridgeState> {
  return updateState(workspaceState, (state) => {
    const next: BridgeState = { ...state, missionChannels: {} };
    delete next.missionMessages;
    delete next.missionStages;
    delete next.missionCards;
    delete next.finishedPosts;
    delete next.missionPosts;
    delete next.inboxMessages;
    delete next.finishedMissionPosts;
    for (const field of CHANNEL_FIELDS) {
      delete next[field];
    }
    delete next.stateTags;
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
