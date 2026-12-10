// The Discord bridge's intake of interactions, importing nothing from `vscode`: every click on a
// button the bridge draws reaches the extension over the Gateway, as an `INTERACTION_CREATE`
// dispatch of the one connection the window holds (`discordBridge.ts`), and is answered over HTTPS,
// through the interaction's own callback, within Discord's three seconds. The answer to a button
// starting an action only acknowledges: it says, seen only by whoever clicked, that the action
// started, or that it was refused and why, and nothing else. A button showing what a message holds
// in full, a question card's **Show full card**, starts nothing: it is answered with what it shows.
//
// - **Who may act.** An interaction is taken only from a Discord user id on the project's list of
//   who may act (`actingUsers` in `discordStore.ts`). Any other is refused, whatever the server's
//   roles or permissions say of that user: the member's roles are never read, an administrator not
//   listed is refused like anyone else, and a list holding no one refuses every click.
// - **The key.** Every button the bridge draws carries, as its `custom_id`, a short key
//   (`buttonKey`) made from the action it starts and the state it was drawn for, well within
//   Discord's 100 characters, whatever the mission's path, a Short Title, or an Alternative Id holds.
//   The key names nothing by itself: a click is resolved against the buttons the bridge would draw
//   from the session's current read, each with the key it would carry now. A key among them starts
//   its action, through the page's own start (`startPageAction` in `pane.ts`), so Discord is a
//   second surface and never a second runner, and that start's refusal, in the page's own words, is
//   the answer's. A key among none of them belongs to a button that outlived the state it was drawn
//   for: it starts nothing, the answer says that the message is stale, and the bridge then redraws
//   the message it stood on from the current read.
// - **Three seconds.** The checks of the user and of the key are made at once, and their refusals
//   are answered at once. An action is started, and its outcome answered, where the start settles
//   within `ANSWER_DEADLINE_MS`; where it does not, the interaction is deferred at that moment, an
//   answer seen only by whoever clicked and still within Discord's three seconds, and that deferred
//   answer is edited to the outcome once the start settles.
// - **Typed values.** A button whose run needs a typed value, an answer, an issue, a goal, a
//   question, a discussion note, or a scope, carries the values it asks for (`asks`): its click,
//   once the user and the key pass, is answered with a modal asking for them (`discordModals.ts`)
//   and starts nothing. The modal's submission comes back as an interaction of its own, carrying
//   the button's key as its `custom_id`, and is checked as a click is, the user against the list
//   and the key against the buttons drawn now, a key no longer among them stale; it then starts the
//   button's action with the values as submitted, exactly as typed, and is answered as a click on a
//   button asking nothing is. Dismissing the modal sends nothing, so nothing starts.
// - **What a button shows.** A button carrying the messages it shows (`shows`), once the user and
//   the key pass, starts nothing and is answered at once with the first of them, seen only by
//   whoever clicked, each further one following as a follow-up reply seen only by that user, so
//   nothing is posted where anyone else sees it.
// - **What a button requests.** A button asking a run already going for something (`request`),
//   **End session** on the message of a reopened task's session, once the user and the key
//   pass, makes its request at once, starting no action, and is answered with its own words once
//   it was made, or with the words it was refused in, seen only by whoever clicked.
// - **The token serves the answer alone.** The interaction's token is used for its callback and,
//   where the answer was deferred, the one edit of that answer, or, for a button that shows, its
//   follow-up replies, and is held nowhere after it: whatever a run reports afterwards is posted as
//   the bot's own message, never through the interaction's token, which Discord lets serve for
//   fifteen minutes only.
//
// Every answer allows no mention. An interaction of a kind the bridge draws nothing for, such as a
// slash command, or a modal's submission for a button asking nothing, is refused in words; one carrying no id or token, which nothing could answer, is
// passed over. The request layer, the list, the buttons, the start, and the redraw are handed in, so
// the tests drive the whole intake against scripted fakes of Discord's transport and `node:test`'s
// mock timers pin the deadline.

import { createHash } from 'node:crypto';
import type { DiscordRest } from './discordRest';
import { escapeMarkdown } from './discordMarkdown';
import { MODAL_CALLBACK, modalData, submittedValues } from './discordModals';
import type { ActionOutcome, PageAction } from './pane';

/** The dispatch an interaction reaches the bot in over the Gateway. */
export const INTERACTION_CREATE = 'INTERACTION_CREATE';
/** The longest `custom_id` Discord takes for a component. */
export const CUSTOM_ID_LIMIT = 100;
/** What every key the bridge draws opens with, so its own buttons are told from any other. */
export const KEY_PREFIX = 'g1.';
/** How many characters of the digest follow the prefix in a key. */
export const KEY_DIGEST_LENGTH = 24;
/** How long Discord waits for an interaction's first answer. */
export const DISCORD_ANSWER_MS = 3000;
/** How long an action's start is waited for before the interaction is deferred, leaving room within Discord's three seconds for the request. */
export const ANSWER_DEADLINE_MS = 2000;

/** The interaction types the bridge reads: a component's click and a modal's submission, and the rest it refuses. */
export const INTERACTION_TYPE = { ping: 1, command: 2, component: 3, autocomplete: 4, modalSubmit: 5 } as const;
/** The callback types the bridge answers with: a message, a message deferred, and a modal. */
export const CALLBACK_TYPE = { message: 4, deferredMessage: 5, modal: MODAL_CALLBACK } as const;
/** The message flag that shows an answer only to whoever clicked. */
export const EPHEMERAL = 64;

/** The answer to a click from a user not on the list of who may act. */
export const NOT_LISTED = "You are not on this project's list of who may act, so nothing was started.";
/** The answer to a click on a button that outlived the state it was drawn for. */
export const STALE =
  'This message is stale: what it was drawn for has changed since, so nothing was started. It is being redrawn as things stand now.';
/** The answer to an interaction of a kind the bridge draws nothing for. */
export const NOT_A_BUTTON = 'Gurita answers only the buttons it draws, so nothing was started.';

/** The answer telling that the action of the button `label` started. */
export function startedAnswer(label: string): string {
  return `Started: ${escapeMarkdown(label)}.`;
}

/** The answer telling that the action of the button `label` was refused, with the start's own words. */
export function refusedAnswer(label: string, refusal: string): string {
  return `${escapeMarkdown(label)} was not started. ${refusal}`;
}

/**
 * A button the bridge draws from the session's current read that starts an action: the key its
 * `custom_id` carries, the label it shows, and the action a click on it starts; for a button whose
 * run needs typed values, the values its modal asks for, in order (`asks`), the action then
 * carrying none until the modal's submission fills them.
 */
export interface ActionButton {
  key: string;
  label: string;
  action: PageAction;
  asks?: readonly string[];
}

/** What a button that shows names, for its key: a question card's **Show full card**, by its mission and Short Title. */
export interface ShownCard {
  kind: 'showFullCard';
  mission: string;
  question: string;
}

/**
 * A button the bridge draws from the session's current read that starts nothing and shows: the key
 * its `custom_id` carries, the label it shows, and the messages a click on it is answered with, in
 * order, each within one message's limit.
 */
export interface ShowingButton {
  key: string;
  label: string;
  shows: readonly string[];
}

/**
 * What a button that requests names, for its key: **End session** on the message of the session of a
 * task reopened for the person, by its run's mission, the moment that run started, and the task's
 * title.
 */
export interface EndSessionRequest {
  kind: 'endSession';
  mission: string;
  started: number;
  task: string;
}

/**
 * A button the bridge draws from what the runs hold now that starts nothing and asks a run already
 * going for something: the key its `custom_id` carries, the label it shows, the request a click
 * makes, giving undefined once it was made or the words it was refused in, and the words a click is
 * answered with once it was made.
 */
export interface RequestButton {
  key: string;
  label: string;
  request: () => string | undefined;
  made: string;
}

/** A button the bridge draws: one starting an action, one that shows, or one that requests. */
export type DrawnButton = ActionButton | ShowingButton | RequestButton;

/** `action` carrying `values` as its typed values, for an action that takes any; any other unchanged. */
export function withValues(action: PageAction, values: Readonly<Record<string, string>>): PageAction {
  return 'values' in action ? { ...action, values } : action;
}

/** `value` as JSON with every object's keys in sorted order, so equal values give equal text. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * The key a button starting `action`, drawn for the state `drawnFor`, carries as its `custom_id`:
 * `KEY_PREFIX` and a digest of both, 27 characters whatever they hold. Equal actions drawn for equal
 * states give equal keys, so a key drawn from one read resolves against a later read that would draw
 * the same button, and against none once what it was drawn for has changed.
 */
export function buttonKey(action: PageAction | ShownCard | EndSessionRequest, drawnFor: unknown): string {
  const digest = createHash('sha256').update(canonical({ action, drawnFor })).digest('base64url');
  return `${KEY_PREFIX}${digest.slice(0, KEY_DIGEST_LENGTH)}`;
}

/** Where the message a click came from stands: its channel or thread, and its id. */
export interface ClickedMessage {
  channelId?: string;
  messageId?: string;
}

/** What one interaction is answered with: the request layer, the list of who may act, the buttons drawn now, the start, and the redraw. */
export interface InteractionDesk {
  rest: DiscordRest;
  /** The Discord user ids that may act, as the store holds them at the click. */
  actingUsers: readonly string[];
  /** The buttons the bridge would draw from the session's read as it stands, read once the user is found listed. */
  buttons: () => readonly DrawnButton[];
  /** Starts the action, as `startPageAction` does, settling with that it started or the words it was refused in. */
  start: (action: PageAction) => Promise<ActionOutcome>;
  /** Redraws the message a stale button stood on, from the current read. */
  redraw: (message: ClickedMessage) => void;
  /** How long the start is waited for before deferring, `ANSWER_DEADLINE_MS` when not given. */
  deadlineMs?: number;
}

/**
 * What an interaction came to: started, refused by the start, a modal opened to ask for typed
 * values, answered with what its button shows, from an unlisted user, on a stale button, not a
 * button, or passed over.
 */
export type InteractionOutcome = 'started' | 'refused' | 'asked' | 'shown' | 'unlisted' | 'stale' | 'not-a-button' | 'passed';

/** The fields of an interaction the intake reads. */
interface Interaction {
  id: string;
  token: string;
  applicationId?: string;
  type?: number;
  customId?: string;
  userId?: string;
  message: ClickedMessage;
  /** The interaction's own `data`, a modal's submission carrying its inputs' values there. */
  data?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** The fields the intake reads from an interaction's data, undefined when it carries no id or token to answer by. */
function readInteraction(data: unknown): Interaction | undefined {
  if (!isRecord(data)) {
    return undefined;
  }
  const id = text(data.id);
  const token = text(data.token);
  if (id === undefined || token === undefined) {
    return undefined;
  }
  const member = isRecord(data.member) ? data.member : undefined;
  const user = isRecord(member?.user) ? member.user : isRecord(data.user) ? data.user : undefined;
  const component = isRecord(data.data) ? data.data : undefined;
  const message = isRecord(data.message) ? data.message : undefined;
  return {
    id,
    token,
    applicationId: text(data.application_id),
    type: typeof data.type === 'number' ? data.type : undefined,
    customId: text(component?.custom_id),
    userId: text(user?.id),
    message: {
      channelId: text(message?.channel_id) ?? text(data.channel_id),
      messageId: text(message?.id),
    },
    data: data.data,
  };
}

/** An answer's message: its words, seen only by whoever clicked, no mention allowed. */
function answerBody(words: string): Record<string, unknown> {
  return { content: words, flags: EPHEMERAL, allowed_mentions: { parse: [] } };
}

/** Answers the interaction with `words` through its callback, settling with whether Discord took it. */
async function answer(rest: DiscordRest, interaction: Interaction, words: string): Promise<boolean> {
  const answered = await rest.post(
    `/interactions/${encodeURIComponent(interaction.id)}/${encodeURIComponent(interaction.token)}/callback`,
    { type: CALLBACK_TYPE.message, data: answerBody(words) },
    'answer a click',
  );
  return answered.ok;
}

/**
 * Answers the interaction with the messages `shows`: the first through its callback, each further one
 * as a follow-up reply, all seen only by whoever clicked; the follow-ups stop at the first refused.
 */
async function show(rest: DiscordRest, interaction: Interaction, shows: readonly string[]): Promise<void> {
  const [first, ...further] = shows.length === 0 ? [''] : shows;
  if (!(await answer(rest, interaction, first)) || interaction.applicationId === undefined) {
    return;
  }
  for (const words of further) {
    const followed = await rest.post(
      `/webhooks/${encodeURIComponent(interaction.applicationId)}/${encodeURIComponent(interaction.token)}`,
      answerBody(words),
      'continue the answer to a click',
    );
    if (!followed.ok) {
      return;
    }
  }
}

/** The words the start's outcome is answered with, for the button labelled `label`. */
function outcomeWords(label: string, outcome: ActionOutcome): string {
  return outcome.state === 'started' ? startedAnswer(label) : refusedAnswer(label, outcome.refusal);
}

/** Starts the action, settling with its outcome, a start that throws counted as refused with its error. */
async function started(desk: InteractionDesk, action: PageAction): Promise<ActionOutcome> {
  try {
    return await desk.start(action);
  } catch (error) {
    return { state: 'refused', refusal: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Answers the interaction `data`, an `INTERACTION_CREATE` dispatch's, as the module's header
 * states: refused at once from a user not listed, whatever the roles, or on a stale key, the
 * message then redrawn; a click on a button that shows answered with what it shows, starting
 * nothing; a click on a button that requests answered once its request was made or refused,
 * `started` or `refused`, starting nothing; a click on a button asking for typed values answered
 * with its modal, starting nothing; otherwise its button's action started, with the values a modal's submission
 * carries, and the outcome answered, within the deadline or through a deferred answer edited once
 * the start settles. Settles with what it came to, once every request it makes has been answered.
 */
export async function answerInteraction(data: unknown, desk: InteractionDesk): Promise<InteractionOutcome> {
  const interaction = readInteraction(data);
  if (interaction === undefined) {
    return 'passed';
  }
  const submitted = interaction.type === INTERACTION_TYPE.modalSubmit;
  if ((interaction.type !== INTERACTION_TYPE.component && !submitted) || interaction.customId === undefined) {
    await answer(desk.rest, interaction, NOT_A_BUTTON);
    return 'not-a-button';
  }
  if (interaction.userId === undefined || !desk.actingUsers.includes(interaction.userId)) {
    await answer(desk.rest, interaction, NOT_LISTED);
    return 'unlisted';
  }
  const button = interaction.customId.startsWith(KEY_PREFIX) ? desk.buttons().find((each) => each.key === interaction.customId) : undefined;
  if (button === undefined) {
    await answer(desk.rest, interaction, STALE);
    desk.redraw(interaction.message);
    return 'stale';
  }
  if ('shows' in button) {
    if (submitted) {
      await answer(desk.rest, interaction, NOT_A_BUTTON);
      return 'not-a-button';
    }
    await show(desk.rest, interaction, button.shows);
    return 'shown';
  }
  if ('request' in button) {
    if (submitted) {
      await answer(desk.rest, interaction, NOT_A_BUTTON);
      return 'not-a-button';
    }
    let refusal: string | undefined;
    try {
      refusal = button.request();
    } catch (error) {
      refusal = error instanceof Error ? error.message : String(error);
    }
    await answer(desk.rest, interaction, refusal === undefined ? button.made : `${escapeMarkdown(button.label)} was refused. ${refusal}`);
    return refusal === undefined ? 'started' : 'refused';
  }
  if (submitted && button.asks === undefined) {
    await answer(desk.rest, interaction, NOT_A_BUTTON);
    return 'not-a-button';
  }
  if (!submitted && button.asks !== undefined) {
    await desk.rest.post(
      `/interactions/${encodeURIComponent(interaction.id)}/${encodeURIComponent(interaction.token)}/callback`,
      { type: CALLBACK_TYPE.modal, data: modalData(button.key, button.label, button.asks) },
      'open the modal of a click',
    );
    return 'asked';
  }
  const action = button.asks === undefined ? button.action : withValues(button.action, submittedValues(interaction.data, button.asks));
  const starting = started(desk, action);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const first = await Promise.race([
    starting,
    new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), desk.deadlineMs ?? ANSWER_DEADLINE_MS);
    }),
  ]);
  clearTimeout(timer);
  if (first !== undefined) {
    await answer(desk.rest, interaction, outcomeWords(button.label, first));
    return first.state;
  }
  await desk.rest.post(
    `/interactions/${encodeURIComponent(interaction.id)}/${encodeURIComponent(interaction.token)}/callback`,
    { type: CALLBACK_TYPE.deferredMessage, data: { flags: EPHEMERAL } },
    'defer the answer to a click',
  );
  const outcome = await starting;
  if (interaction.applicationId !== undefined) {
    await desk.rest.edit(
      `/webhooks/${encodeURIComponent(interaction.applicationId)}/${encodeURIComponent(interaction.token)}/messages/@original`,
      { content: outcomeWords(button.label, outcome), allowed_mentions: { parse: [] } },
      'answer a click',
    );
  }
  return outcome.state;
}
