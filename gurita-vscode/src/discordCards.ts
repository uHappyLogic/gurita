// The question cards a mission's channel in a connected project's Discord category holds, one
// message per open question, importing nothing from `vscode`.
//
// - **When a card is posted.** Once the mission's recommendations stand to be approved, every open
//   question carrying a pick while no run of it goes and none of its files holds an uncommitted
//   change (`missionWaits` in `missionRows.ts`, the stopped run left aside), each open question
//   holding no card is posted as one into the review round's thread: the thread of the Additional
//   review round where the mission's review commits number two or more, else the First review
//   round's, and where no run of that round made its thread, as for a mission set up after its
//   review, the mission's channel itself (`discordStages.ts`). Questions are posted in the document's
//   order, and a question is posted once: its card stays where it was posted.
// - **What a card shows.** Its content names the question by its Short Title and holds its text;
//   its one embed's description lists the alternatives, the recommended one first with the pick's
//   rationale beneath its what-it-is text, the others after it in the document's order with their
//   what-it-is texts. Advantages, drawbacks, dependencies, and applied principles are left to the
//   full card.
//   The content stays within Discord's 2,000 characters and the description within its 4,096 by
//   sharing each limit among the texts (`fitParts`): a text within its share is shown whole, and
//   only a text passing it is cut, ending with `…`, the share of the shorter texts left over going
//   to the longer ones.
// - **Its buttons.** Beneath it stand the buttons the question's card on the mission page draws
//   (`cardButtons`): **Answer with this alternative** once per alternative, in the listing's order
//   and naming its Alternative Id, as many as four rows of five hold, the card saying how many more
//   stand on the mission page only, then on a row of their own **Answer**, opening the answer's
//   modal, **Discuss**, opening the optional note's modal (`discordModals.ts`), and **Show full
//   card**. Each starting button stands on the variant its dropdown on the page selects, per mission,
//   question, and alternative for Answer with this alternative and per mission and recipe for Answer
//   and Discuss (`cardActions` in `pane.ts`), named in parentheses where its recipe offers more than
//   one, its key drawn for the card and that variant (`buttonKey` in `discordInteractions.ts`), so a
//   button drawn before the selection changed is stale; a click runs the page's own start
//   (`startPageAction`) with the question's Short Title and, for an alternative, its Alternative Id.
// - **The full card.** **Show full card** starts nothing: a click is answered with the whole card
//   (`fullCardParts`), as the mission page draws it, the question, the pick, every alternative with
//   its text, the pick's rationale, its advantages and drawbacks, the dependencies, and the applied
//   principles, as replies seen only by whoever clicked, the first carrying as much as one message
//   holds and follow-up replies the rest (`messageParts` in `discordMessages.ts`), nothing more being
//   posted into the thread.
// - **Redrawn from the read.** On every re-read each card whose question the read holds is drawn
//   again from it, an edit sent only where what it draws changed since this window last drew it, so
//   a changed pick moves the alternative it names first. Once its question is gone from the read,
//   answered or pruned alike, the card is edited down to its Short Title, the question, and the line
//   `This question is no longer open.`, its embed and its buttons removed: it is never deleted and
//   never says how the question was answered. A card so closed is touched again only when its
//   question comes back into the read, drawn whole once more. While `open_questions.xml` does not
//   read, every card is left as it stands.
//
// Each card's thread, message id, question text, and whether it was closed are kept in the bridge's
// store (`QuestionCard` in `discordStore.ts`) by the mission's path and the question's Short Title the
// moment each request lands, so a refused request is tried again at the next re-read and nothing is
// posted twice. A closed card whose message Discord answers is gone is forgotten. An open card
// Discord answers is gone (404) is posted anew in its thread at any keeping, through the request
// layer's repair view, its new id kept, and at **Set up Discord** every open card is edited afresh. A
// post into a thread Discord answers is gone marks the thread gone (`GoneMarks` in
// `discordStages.ts`), told as no refusal, and the message keeping forgets it with every card
// posted into it and makes it again, the cards posted anew there (`discordMessages.ts`). Every post
// and edit allows no mention.
//
// **The mention when the recommendations come to stand.** On the keeping that first finds the
// mission's recommendations standing to be approved after it found them not standing, whoever's run
// raised them, from Discord or at the machine, one message is posted into the review round's thread,
// or the channel where the cards stand there, beneath the cards, mentioning every user on the list of who may act once and saying the mission
// waits on them to approve the picks (`keepPicksMention`). A keeping that finds them still standing
// posts nothing, and so does the first keeping this window makes of the mission, which cannot tell
// whether they just came to stand. What this window knows of each mission is held in memory alone
// (`PicksMention`), nothing being kept for it in the bridge's store: a mention refused, or due while
// no thread stands, is tried again at the next keeping while they still stand, and none is posted
// while the list names no one.

import type { WorkspaceStorage } from './assignmentStores';
import { ROWS_LIMIT, ROW_LIMIT, buttonRows, fitLabel, leftOutLine, variantLabel } from './discordButtons';
import { type ActionButton, type DrawnButton, type ShowingButton, buttonKey } from './discordInteractions';
import type { DiscordRest } from './discordRest';
import { MESSAGE_LIMIT, messageParts } from './discordMessages';
import { QuestionCard, missionCards, rememberQuestionCard, storedBridgeState } from './discordStore';
import type { GoneMarks } from './discordStages';
import type { CardActions, CardVariant } from './pane';
import type { Question } from './questions';
import { QUESTION_BUTTONS } from './typedValues';

/** The most characters Discord takes in an embed's description. */
export const EMBED_DESCRIPTION_LIMIT = 4096;
/** The mark a text cut at its share ends with. */
export const CUT_MARK = '…';
/** What a card's content opens with, the question's Short Title following it. */
export const CARD_HEADING = 'Open question: ';
/** The line a closed card ends with. */
export const NO_LONGER_OPEN = 'This question is no longer open.';
/** The word beside the recommended alternative's id. */
export const RECOMMENDED = 'Recommended';
/** What opens the line holding the pick's rationale. */
export const RATIONALE_LABEL = "Pick's rationale: ";
/** What a card's description says while the question carries no pick. */
export const NO_PICK = 'No pick yet.';
/** What a card's description says while the question carries no alternative. */
export const NO_ALTERNATIVES = 'No alternatives yet.';
/** The labels of a card's buttons, the page's own; an alternative's names its Alternative Id after its label. */
export const ALTERNATIVE_LABEL = 'Answer with this alternative';
export const ANSWER_LABEL = 'Answer';
export const DISCUSS_LABEL = 'Discuss';
export const SHOW_FULL_CARD_LABEL = 'Show full card';
/** The rows a card's alternatives' buttons may take, the last row kept for Answer, Discuss, and Show full card. */
export const ALTERNATIVE_ROWS = ROWS_LIMIT - 1;

/** One part of a message: fixed text, shown as written, or a text cut to its share where it passes it. */
export type Part = { fixed: string } | { text: string };

function points(text: string): number {
  return [...text].length;
}

/**
 * The share of `budget` characters each text of `lengths` gets: every text within an equal share of
 * what is left is given its whole length, the shortest first, and the texts left are given equal
 * shares of the rest.
 */
export function shares(lengths: readonly number[], budget: number): number[] {
  const given = [...lengths];
  if (lengths.reduce((sum, each) => sum + each, 0) <= budget) {
    return given;
  }
  const order = [...lengths.keys()].sort((a, b) => lengths[a] - lengths[b]);
  let left = Math.max(0, budget);
  for (const [place, index] of order.entries()) {
    const share = Math.floor(left / (order.length - place));
    if (lengths[index] <= share) {
      left -= lengths[index];
      continue;
    }
    for (const rest of order.slice(place)) {
      given[rest] = share;
    }
    break;
  }
  return given;
}

/** `text` cut to `share` characters, ending with the mark, where it passes them; whole otherwise. */
export function cutToShare(text: string, share: number): string {
  const all = [...text];
  if (all.length <= share) {
    return text;
  }
  if (share <= 0) {
    return '';
  }
  return `${all.slice(0, share - 1).join('').trimEnd()}${CUT_MARK}`;
}

/** The parts joined within `limit` characters, the fixed parts whole and the limit left by them shared among the texts. */
export function fitParts(parts: readonly Part[], limit: number): string {
  const fixed = parts.reduce((sum, part) => sum + ('fixed' in part ? points(part.fixed) : 0), 0);
  const texts = parts.filter((part): part is { text: string } => 'text' in part);
  const given = shares(
    texts.map((part) => points(part.text)),
    limit - fixed,
  );
  let next = 0;
  return parts.map((part) => ('fixed' in part ? part.fixed : cutToShare(part.text, given[next++]))).join('');
}

/** The parts naming the question `title` and holding its text `question`, which every card's content opens with. */
function headParts(title: string, question: string): Part[] {
  return [{ fixed: `**${CARD_HEADING}` }, { text: title }, { fixed: '**\n' }, { text: question }];
}

/**
 * A card's content: the question's Short Title and its text, within one message's 2,000 characters,
 * and beneath them, while `leftOut` alternatives' buttons stand on the mission page only, the line
 * saying how many.
 */
export function cardContent(question: Pick<Question, 'id' | 'question'>, leftOut = 0): string {
  const line = leftOutLine(leftOut);
  return fitParts([...headParts(question.id, question.question), ...(line === undefined ? [] : [{ fixed: `\n${line}` }])], MESSAGE_LIMIT);
}

/** A closed card's content: the question's Short Title, its text, and the line saying it is no longer open. */
export function closedContent(title: string, question: string): string {
  return fitParts([...headParts(title, question), { fixed: `\n${NO_LONGER_OPEN}` }], MESSAGE_LIMIT);
}

/**
 * A card's embed description: the alternatives, the recommended one first, its id marked, with the
 * pick's rationale beneath its text, the others after it in the document's order with their texts,
 * within an embed description's 4,096 characters. A pick naming no alternative is said with its
 * rationale above them, and a question with no pick or no alternative says so.
 */
export function cardDescription(question: Pick<Question, 'recommendation' | 'alternatives'>): string {
  const pick = question.recommendation;
  const recommended = pick === undefined ? -1 : question.alternatives.findIndex((alternative) => alternative.id === pick.option);
  const order = [...question.alternatives.entries()];
  if (recommended > 0) {
    order.unshift(...order.splice(recommended, 1));
  }
  const parts: Part[] = [];
  const paragraph = (): void => {
    if (parts.length > 0) {
      parts.push({ fixed: '\n\n' });
    }
  };
  if (pick === undefined) {
    parts.push({ fixed: NO_PICK });
  } else if (recommended === -1) {
    parts.push({ fixed: '**Pick:** ' }, { text: pick.option }, { fixed: ' (names no alternative of this question)\n' }, { text: pick.rationale });
  }
  if (order.length === 0) {
    paragraph();
    parts.push({ fixed: NO_ALTERNATIVES });
  }
  for (const [index, alternative] of order) {
    paragraph();
    parts.push({ fixed: '**' }, { text: alternative.id }, { fixed: index === recommended ? `** · ${RECOMMENDED}` : '**' });
    if (alternative.text !== '') {
      parts.push({ fixed: '\n' }, { text: alternative.text });
    }
    if (index === recommended && pick !== undefined) {
      parts.push({ fixed: `\n*${RATIONALE_LABEL}*` }, { text: pick.rationale });
    }
  }
  return fitParts(parts, EMBED_DESCRIPTION_LIMIT);
}

/** A message's body: its content, and no mention allowed. */
function messageBody(content: string, extra: Record<string, unknown>): Record<string, unknown> {
  return { content, allowed_mentions: { parse: [] }, ...extra };
}

/** The body a card is posted or edited with for the open question `question`, carrying `buttons` where given. */
export function cardBody(question: Question, buttons?: CardButtons): Record<string, unknown> {
  return messageBody(cardContent(question, buttons?.leftOut ?? 0), {
    embeds: [{ description: cardDescription(question) }],
    ...(buttons === undefined ? {} : { components: cardComponents(buttons) }),
  });
}

/** The alternatives of `question` in the order its card lists them: the recommended one first, the others in the document's order. */
function listedAlternatives(question: Pick<Question, 'recommendation' | 'alternatives'>): Question['alternatives'] {
  const pick = question.recommendation;
  const recommended = pick === undefined ? -1 : question.alternatives.findIndex((alternative) => alternative.id === pick.option);
  const order = [...question.alternatives];
  if (recommended > 0) {
    order.unshift(...order.splice(recommended, 1));
  }
  return order;
}

/** The buttons a question's card draws: the alternatives' first, as many as their rows hold, then Answer, Discuss, and Show full card, and how many alternatives' buttons were left out. */
export interface CardButtons {
  alternatives: ActionButton[];
  rest: DrawnButton[];
  leftOut: number;
}

/** The label of a starting button named `name`, its variant `chosen` named where its recipe offers more than one. */
function chosenLabel(name: string, chosen: CardVariant | undefined): string {
  return fitLabel(variantLabel(name, chosen?.variant, chosen?.variants ?? 0));
}

/**
 * The buttons the card of the open question `question` of the mission at `mission` draws, its
 * page's card buttons standing on the variants `actions` gives (`cardActions` in `pane.ts`), none
 * while it is undefined: Answer with this alternative for each alternative in the listing's order,
 * as many as `ALTERNATIVE_ROWS` rows hold, then Answer and Discuss, each asking in a modal for the
 * values the page's click asks for, and Show full card, answered with `fullCardParts`.
 */
export function cardButtons(mission: string, question: Question, actions: CardActions | undefined): CardButtons {
  if (actions === undefined) {
    return { alternatives: [], rest: [], leftOut: 0 };
  }
  const room = ALTERNATIVE_ROWS * ROW_LIMIT;
  const listed = listedAlternatives(question);
  const alternatives = listed.slice(0, room).map((alternative): ActionButton => {
    const chosen = actions.alternatives.get(alternative.id);
    const action = { kind: 'alternativeButton', mission, question: question.id, alternative: alternative.id } as const;
    return {
      key: buttonKey(action, { message: 'card', variant: chosen?.variant }),
      label: chosenLabel(`${ALTERNATIVE_LABEL}: ${alternative.id}`, chosen),
      action,
    };
  });
  const asking = (button: 'answerQuestion' | 'discussQuestion', name: string, chosen: CardVariant): ActionButton => {
    const action = { kind: 'questionButton', button, mission, question: question.id, values: {} } as const;
    return {
      key: buttonKey(action, { message: 'card', variant: chosen.variant }),
      label: chosenLabel(name, chosen),
      action,
      asks: QUESTION_BUTTONS[button].typed,
    };
  };
  const showing: ShowingButton = {
    key: buttonKey({ kind: 'showFullCard', mission, question: question.id }, { message: 'card' }),
    label: SHOW_FULL_CARD_LABEL,
    shows: fullCardParts(question),
  };
  return {
    alternatives,
    rest: [asking('answerQuestion', ANSWER_LABEL, actions.answer), asking('discussQuestion', DISCUSS_LABEL, actions.discuss), showing],
    leftOut: Math.max(0, listed.length - room),
  };
}

/** Every button of `buttons`, the alternatives' first. */
export function allCardButtons(buttons: CardButtons): DrawnButton[] {
  return [...buttons.alternatives, ...buttons.rest];
}

/** A card's components: the alternatives' rows, then the row of Answer, Discuss, and Show full card. */
export function cardComponents(buttons: CardButtons): Record<string, unknown>[] {
  return [...buttonRows(buttons.alternatives), ...buttonRows(buttons.rest)];
}

/**
 * The whole card of the open question `question`, as its card on the mission page draws it: the
 * Short Title and the question; the pick where no alternative can carry it, `No pick yet.` or a pick
 * naming no alternative with its rationale; the alternatives, the recommended one first, marked,
 * each with its text, the recommended one's the pick's rationale, and its advantages and drawbacks;
 * the dependencies; and the applied principles. Every text is shown whole.
 */
export function fullCardText(question: Question): string {
  const pick = question.recommendation;
  const recommended = pick === undefined ? undefined : question.alternatives.find((alternative) => alternative.id === pick.option);
  const blocks: string[] = [`**${CARD_HEADING}${question.id}**\n${question.question}`];
  if (pick === undefined) {
    blocks.push(NO_PICK);
  } else if (recommended === undefined) {
    blocks.push(`**Pick:** ${pick.option} (names no alternative of this question)\n${pick.rationale}`);
  }
  if (question.alternatives.length === 0) {
    blocks.push(NO_ALTERNATIVES);
  } else {
    blocks.push('**Alternatives**');
    for (const alternative of listedAlternatives(question)) {
      const lines = [alternative === recommended ? `**${alternative.id}** · ${RECOMMENDED}` : `**${alternative.id}**`];
      if (alternative.text !== '') {
        lines.push(alternative.text);
      }
      if (alternative === recommended && pick !== undefined) {
        lines.push(`*${RATIONALE_LABEL}*${pick.rationale}`);
      }
      lines.push(...alternative.advantages.map((advantage) => `- **Advantage:** ${advantage}`));
      lines.push(...alternative.drawbacks.map((drawback) => `- **Drawback:** ${drawback}`));
      blocks.push(lines.join('\n'));
    }
  }
  if (question.dependsOn.length > 0) {
    blocks.push(['**Depends on**', ...question.dependsOn.map((dependency) => `- ${dependency.question} assuming ${dependency.option}`)].join('\n'));
  }
  if (question.principles.length > 0) {
    blocks.push(['**Principles applied**', ...question.principles.map((principle) => `- ${principle}`)].join('\n'));
  }
  return blocks.join('\n\n');
}

/** The whole card of `question` as the replies Show full card is answered with, each within one message's 2,000 characters. */
export function fullCardParts(question: Question): string[] {
  return messageParts(fullCardText(question));
}

/** The body a card is edited down with once its question, `title`, whose text was `question`, is gone: its embed and its buttons removed. */
export function closedBody(title: string, question: string): Record<string, unknown> {
  return messageBody(closedContent(title, question), { embeds: [], components: [] });
}

/** The question's text a card keeps, cut to what one message could show of it. */
function keptQuestion(question: string): string {
  return cutToShare(question, MESSAGE_LIMIT);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What one mission's card keeping is handed. */
export interface CardInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** The mission's path. */
  path: string;
  /** The open questions as the read holds them, in the document's order; undefined while the document does not read. */
  questions: readonly Question[] | undefined;
  /** Whether the mission's recommendations stand to be approved, which posts a card for each question holding none. */
  picksStand: boolean;
  /** The thread, or the mission's channel where no thread of the review round stands, a new card is posted into, undefined while neither stands. */
  threadId: string | undefined;
  /** What this window last drew of each card, by the question's Short Title, updated by the keeping. */
  drawn: Map<string, string>;
  /** Whether the keeping is the one **Set up Discord** makes, which edits every open card afresh. */
  atSetup: boolean;
  /** Each open question's card buttons, by its Short Title, a card drawn with none where left out. */
  buttons?: ReadonlyMap<string, CardButtons>;
  /** Where a thread found gone is marked; while not given, a 404 is told as any refusal is. */
  gone?: GoneMarks;
}

/**
 * Posts the card `body` into the channel or thread `channelId`, answering with its message's id,
 * undefined when refused; a post Discord answers 404 marks the thread gone in `gone`, where given,
 * and is told as no refusal.
 */
async function postCard(
  rest: DiscordRest,
  channelId: string,
  body: Record<string, unknown>,
  what: string,
  refused: string[],
  gone?: GoneMarks,
): Promise<string | undefined> {
  const posted = await rest.post(`/channels/${channelId}/messages`, body, `post ${what}`);
  if (!posted.ok) {
    if (gone !== undefined && posted.refusal.missing) {
      gone.threads.add(channelId);
    } else {
      refused.push(posted.refusal.text);
    }
    return undefined;
  }
  const id = isRecord(posted.data) && typeof posted.data.id === 'string' ? posted.data.id : undefined;
  if (id === undefined) {
    refused.push(`Discord gave no message for ${what}.`);
  }
  return id;
}

/** Whether two kept cards are the same. */
function sameCard(a: QuestionCard, b: QuestionCard): boolean {
  return a.channel === b.channel && a.message === b.message && a.question === b.question && a.closed === b.closed;
}

/**
 * Keeps the question cards of one mission: posts a card for each open question holding none while
 * its recommendations stand, redraws each card whose question the read holds, and edits down each
 * open card whose question is gone, pushing each refusal's line onto `refused`.
 */
export async function keepQuestionCards(input: CardInput, refused: string[]): Promise<void> {
  const { rest, workspaceState, path, questions, drawn } = input;
  if (questions === undefined) {
    return;
  }
  const kept = missionCards(storedBridgeState(workspaceState), path);
  const remember = async (title: string, card: QuestionCard | undefined): Promise<void> => {
    const before = Object.prototype.hasOwnProperty.call(kept, title) ? kept[title] : undefined;
    if (card === undefined ? before === undefined : before !== undefined && sameCard(before, card)) {
      return;
    }
    await rememberQuestionCard(workspaceState, path, title, card);
  };
  const listed = new Set<string>();
  for (const question of questions) {
    listed.add(question.id);
    const what = `the card of the question ${question.id} of the mission ${path}`;
    const body = cardBody(question, input.buttons?.get(question.id));
    const shown = JSON.stringify(body);
    const card = Object.prototype.hasOwnProperty.call(kept, question.id) ? kept[question.id] : undefined;
    if (card === undefined) {
      if (!input.picksStand || input.threadId === undefined) {
        continue;
      }
      if (input.gone?.threads.has(input.threadId) === true) {
        continue;
      }
      const message = await postCard(rest, input.threadId, body, what, refused, input.gone);
      if (message !== undefined) {
        await remember(question.id, { channel: input.threadId, message, question: keptQuestion(question.question) });
        drawn.set(question.id, shown);
      }
      continue;
    }
    if (input.gone?.threads.has(card.channel) === true) {
      continue;
    }
    if (card.closed !== true && !input.atSetup && drawn.get(question.id) === shown) {
      continue;
    }
    const edited = await rest.edit(`/channels/${card.channel}/messages/${card.message}`, body, `edit ${what}`);
    if (edited.ok) {
      await remember(question.id, { channel: card.channel, message: card.message, question: keptQuestion(question.question) });
      drawn.set(question.id, shown);
      continue;
    }
    drawn.delete(question.id);
    if (edited.refusal.missing) {
      const message = await postCard(rest.forRepair(), card.channel, body, what, refused, input.gone);
      if (message !== undefined) {
        await remember(question.id, { channel: card.channel, message, question: keptQuestion(question.question) });
        drawn.set(question.id, shown);
      }
      continue;
    }
    refused.push(edited.refusal.text);
  }
  for (const [title, card] of Object.entries(kept)) {
    if (listed.has(title) || card.closed === true) {
      continue;
    }
    drawn.delete(title);
    const closed = await rest.edit(
      `/channels/${card.channel}/messages/${card.message}`,
      closedBody(title, card.question),
      `edit down the card of the question ${title} of the mission ${path}, no longer open`,
    );
    if (closed.ok) {
      await remember(title, { ...card, closed: true });
    } else if (closed.refusal.missing) {
      await remember(title, undefined);
    } else {
      refused.push(closed.refusal.text);
    }
  }
}

/** The words of the message mentioning the listed users once the recommendations stand, after the mentions. */
export const PICKS_WAIT_WORDS = 'The recommendations stand to be approved: every open question carries a pick, and the mission waits on you.';

/** The message mentioning every user of `users` once the mission's recommendations stand to be approved. */
export function picksWaitText(users: readonly string[]): string {
  return `${users.map((user) => `<@${user}>`).join(' ')} ${PICKS_WAIT_WORDS}`;
}

/**
 * What this window knows of whether a mission's recommendations stand: `out` while a keeping found
 * them not standing, `due` from the keeping that found them come to stand until the mention lands,
 * and `told` once it landed, or where they already stood at this window's first keeping of the
 * mission.
 */
export type PicksMention = 'out' | 'due' | 'told';

/** What one mission's mention keeping is handed. */
export interface PicksMentionInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** The mission's path. */
  path: string;
  /** Whether the mission's recommendations stand to be approved. */
  picksStand: boolean;
  /** The review round's thread, or the mission's channel, the cards are posted into, undefined while neither stands. */
  threadId: string | undefined;
  /** What this window knows of each mission, by its path, updated by the keeping. */
  seen: Map<string, PicksMention>;
  /** Where a thread found gone is marked; while not given, a 404 is told as any refusal is. */
  gone?: GoneMarks;
}

/**
 * Posts the mention of every user on the list of who may act into the review round's thread on the
 * keeping that finds the mission's recommendations come to stand, and nothing on one finding them
 * still standing or on this window's first, pushing a refusal's line onto `refused`.
 */
export async function keepPicksMention(input: PicksMentionInput, refused: string[]): Promise<void> {
  const { rest, workspaceState, path, seen } = input;
  if (!input.picksStand) {
    seen.set(path, 'out');
    return;
  }
  const before = seen.get(path);
  if (before === undefined || before === 'told') {
    seen.set(path, 'told');
    return;
  }
  const users = storedBridgeState(workspaceState).actingUsers;
  if (users.length === 0) {
    seen.set(path, 'told');
    return;
  }
  seen.set(path, 'due');
  if (input.threadId === undefined || input.gone?.threads.has(input.threadId) === true) {
    return;
  }
  const posted = await rest.post(
    `/channels/${input.threadId}/messages`,
    { content: picksWaitText(users), allowed_mentions: { parse: [], users: [...users] } },
    `post that the recommendations of the mission ${path} stand to be approved`,
  );
  if (!posted.ok) {
    if (input.gone !== undefined && posted.refusal.missing) {
      input.gone.threads.add(input.threadId);
    } else {
      refused.push(posted.refusal.text);
    }
    return;
  }
  seen.set(path, 'told');
}
