// The Discord bridge's intake of interactions, importing nothing from `vscode`: a click on the one
// button the bridge draws, **End session** on the `needs-you` message of a task reopened on Claude
// Code (`discordInbox.ts`), reaches the extension over the Gateway, as an `INTERACTION_CREATE`
// dispatch of the one connection the window holds (`discordBridge.ts`), and is answered over HTTPS,
// through the interaction's own callback. Nothing else is taken from Discord: no run is started and
// no value is asked for there.
//
// - **Who may act.** An interaction is taken only from a Discord user id on the project's list of
//   who may act (`actingUsers` in `discordStore.ts`). Any other is refused, whatever the server's
//   roles or permissions say of that user: the member's roles are never read, an administrator not
//   listed is refused like anyone else, and a list holding no one refuses every click.
// - **The key.** The button carries, as its `custom_id`, a short key (`buttonKey`) made from the
//   session it ends, well within Discord's 100 characters, whatever the mission's path or the task's
//   title holds. The key names nothing by itself: a click is resolved against the buttons the bridge
//   would draw now, one per session open. A key among none of them belongs to a button that outlived
//   its session: nothing is requested, the answer says that the message is stale, and a keeping then
//   removes it.
// - **What a click does.** Once the user and the key pass, the button's request is made at once
//   (`request`), which asks the run already going to end the session, and the click is answered with
//   the button's own words, or with the words the request was refused in. Everything up to the
//   answer is done without waiting, so it goes out within the three seconds Discord waits for one.
// - **The token serves the answer alone.** The interaction's token is used for its one callback and
//   is held nowhere after it.
//
// Every answer is seen only by whoever clicked and allows no mention. An interaction of any other
// kind, such as a slash command or a modal's submission, is refused in words; one carrying no id or
// token, which nothing could answer, is passed over. The request layer, the list, the buttons, and
// the redraw are handed in, so the tests drive the whole intake against scripted fakes of Discord's
// transport.

import { createHash } from 'node:crypto';
import type { DiscordRest } from './discordRest';

/** The dispatch an interaction reaches the bot in over the Gateway. */
export const INTERACTION_CREATE = 'INTERACTION_CREATE';
/** The longest `custom_id` Discord takes for a component. */
export const CUSTOM_ID_LIMIT = 100;
/** What every key the bridge draws opens with, so its own buttons are told from any other. */
export const KEY_PREFIX = 'g1.';
/** How many characters of the digest follow the prefix in a key. */
const KEY_DIGEST_LENGTH = 24;

/** The type of the one interaction the bridge takes, a component's click. */
const COMPONENT_CLICK = 3;
/** The callback type the bridge answers with, a message. */
export const MESSAGE_CALLBACK = 4;
/** The message flag that shows an answer only to whoever clicked. */
export const EPHEMERAL = 64;

/** The answer to a click from a user not on the list of who may act. */
export const NOT_LISTED = "You are not on this project's list of who may act, so nothing was done.";
/** The answer to a click on a button that outlived the session it was drawn for. */
export const STALE = 'This message is stale: the session it was drawn for is no longer open, so nothing was done. The message is being removed.';
/** The answer to an interaction of a kind the bridge draws nothing for. */
export const NOT_A_BUTTON = 'Gurita answers only the button it draws, so nothing was done.';

/** The answer telling that what the button `label` requests was refused, with the request's own words. */
export function refusedAnswer(label: string, refusal: string): string {
  return `${label} was refused. ${refusal}`;
}

/** The session **End session** ends, for its key: by its run's mission, the moment that run started, and the reopened task's title. */
export interface EndSessionRequest {
  mission: string;
  started: number;
  task: string;
}

/**
 * A button the bridge draws from what the runs hold now: the key its `custom_id` carries, the label
 * it shows, the request a click makes of the run already going, giving undefined once it was made or
 * the words it was refused in, and the words a click is answered with once it was made.
 */
export interface DrawnButton {
  key: string;
  label: string;
  request: () => string | undefined;
  made: string;
}

/**
 * The key the button ending the session `session` carries as its `custom_id`: `KEY_PREFIX` and a
 * digest of the session's three fields, 27 characters whatever they hold, the same each time the
 * same session is drawn and another for every other session.
 */
export function buttonKey({ mission, started, task }: EndSessionRequest): string {
  const digest = createHash('sha256').update(JSON.stringify([mission, started, task])).digest('base64url');
  return `${KEY_PREFIX}${digest.slice(0, KEY_DIGEST_LENGTH)}`;
}

/** What one interaction is answered with: the request layer, the list of who may act, the buttons drawn now, and the redraw. */
export interface InteractionDesk {
  rest: DiscordRest;
  /** The Discord user ids that may act, as the store holds them at the click. */
  actingUsers: readonly string[];
  /** The buttons the bridge would draw now, read once the user is found listed. */
  buttons: () => readonly DrawnButton[];
  /** Keeps what stands in Discord afresh, so the message a stale button stood on is removed. */
  redraw: () => void;
}

/**
 * What an interaction came to: its button's request made, or refused, from an unlisted user, on a
 * stale button, not a button, or passed over.
 */
export type InteractionOutcome = 'requested' | 'refused' | 'unlisted' | 'stale' | 'not-a-button' | 'passed';

/** The fields of an interaction the intake reads. */
interface Interaction {
  id: string;
  token: string;
  type?: number;
  customId?: string;
  userId?: string;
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
  return {
    id,
    token,
    type: typeof data.type === 'number' ? data.type : undefined,
    customId: text(component?.custom_id),
    userId: text(user?.id),
  };
}

/** Answers the interaction with `words` through its callback, seen only by whoever clicked, no mention allowed. */
async function answer(rest: DiscordRest, interaction: Interaction, words: string): Promise<void> {
  await rest.post(
    `/interactions/${encodeURIComponent(interaction.id)}/${encodeURIComponent(interaction.token)}/callback`,
    { type: MESSAGE_CALLBACK, data: { content: words, flags: EPHEMERAL, allowed_mentions: { parse: [] } } },
    'answer a click',
  );
}

/** Makes the request of `button`, giving the words it was refused in, a request that throws counted as refused with its error. */
function refusalOf(button: DrawnButton): string | undefined {
  try {
    return button.request();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * Answers the interaction `data`, an `INTERACTION_CREATE` dispatch's, as the module's header
 * states: refused from a user not listed, whatever the roles, or on a stale key, what stands in
 * Discord then kept afresh; otherwise its button's request made and the click answered with what came
 * of it. Settles with what it came to, once its one answer was taken or refused.
 */
export async function answerInteraction(data: unknown, desk: InteractionDesk): Promise<InteractionOutcome> {
  const interaction = readInteraction(data);
  if (interaction === undefined) {
    return 'passed';
  }
  if (interaction.type !== COMPONENT_CLICK || interaction.customId === undefined) {
    await answer(desk.rest, interaction, NOT_A_BUTTON);
    return 'not-a-button';
  }
  if (interaction.userId === undefined || !desk.actingUsers.includes(interaction.userId)) {
    await answer(desk.rest, interaction, NOT_LISTED);
    return 'unlisted';
  }
  const button = desk.buttons().find((each) => each.key === interaction.customId);
  if (button === undefined) {
    await answer(desk.rest, interaction, STALE);
    desk.redraw();
    return 'stale';
  }
  const refusal = refusalOf(button);
  await answer(desk.rest, interaction, refusal === undefined ? button.made : refusedAnswer(button.label, refusal));
  return refusal === undefined ? 'requested' : 'refused';
}
