// The question cards a mission's channel in a connected project's Discord category holds, one
// message per open question, importing nothing from `vscode`.
//
// - **When a card is posted.** Once the mission's recommendations stand to be approved, every open
//   question carrying a pick while no run of it goes and none of its files holds an uncommitted
//   change (`missionWaits` in `missionRows.ts`, the stopped run left aside), each open question
//   holding no card is posted as one into the review round's thread: the thread of the Additional
//   review round where the mission's review commits number two or more, else the First review
//   round's, and where that thread was never made, as for a mission set up after its review, the
//   thread of the stage it stands at (`discordStages.ts`). Questions are posted in the document's
//   order, and a question is posted once: its card stays where it was posted.
// - **What a card shows.** Its content names the question by its Short Title and holds its text;
//   its one embed's description lists the alternatives, the recommended one first with the pick's
//   rationale beneath its what-it-is text, the others after it in the document's order with their
//   what-it-is texts. Advantages, drawbacks, dependencies, and applied principles are not shown.
//   The content stays within Discord's 2,000 characters and the description within its 4,096 by
//   sharing each limit among the texts (`fitParts`): a text within its share is shown whole, and
//   only a text passing it is cut, ending with `…`, the share of the shorter texts left over going
//   to the longer ones.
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
// posted twice. A closed card whose message Discord answers is gone is forgotten. At **Set up
// Discord** every open card is edited afresh, and one Discord answers is gone is posted anew in its
// thread. Every post and edit allows no mention.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordRest } from './discordRest';
import { MESSAGE_LIMIT } from './discordMessages';
import { QuestionCard, missionCards, rememberQuestionCard, storedBridgeState } from './discordStore';
import type { Question } from './questions';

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

/** A card's content: the question's Short Title and its text, within one message's 2,000 characters. */
export function cardContent(question: Pick<Question, 'id' | 'question'>): string {
  return fitParts(headParts(question.id, question.question), MESSAGE_LIMIT);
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

/** The body a card is posted or edited with for the open question `question`. */
export function cardBody(question: Question): Record<string, unknown> {
  return messageBody(cardContent(question), { embeds: [{ description: cardDescription(question) }] });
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
  /** The thread a new card is posted into, undefined while none stands. */
  threadId: string | undefined;
  /** What this window last drew of each card, by the question's Short Title, updated by the keeping. */
  drawn: Map<string, string>;
  /** Whether the keeping is the one **Set up Discord** makes, which edits every open card afresh and posts anew one gone. */
  atSetup: boolean;
}

/** Posts the card `body` into the channel or thread `channelId`, answering with its message's id, undefined when refused. */
async function postCard(rest: DiscordRest, channelId: string, body: Record<string, unknown>, what: string, refused: string[]): Promise<string | undefined> {
  const posted = await rest.post(`/channels/${channelId}/messages`, body, `post ${what}`);
  if (!posted.ok) {
    refused.push(posted.refusal.text);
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
    const body = cardBody(question);
    const shown = JSON.stringify(body);
    const card = Object.prototype.hasOwnProperty.call(kept, question.id) ? kept[question.id] : undefined;
    if (card === undefined) {
      if (!input.picksStand || input.threadId === undefined) {
        continue;
      }
      const message = await postCard(rest, input.threadId, body, what, refused);
      if (message !== undefined) {
        await remember(question.id, { channel: input.threadId, message, question: keptQuestion(question.question) });
        drawn.set(question.id, shown);
      }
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
    if (input.atSetup && edited.refusal.missing) {
      const message = await postCard(rest, card.channel, body, what, refused);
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
