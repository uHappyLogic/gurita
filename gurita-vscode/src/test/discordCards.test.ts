import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse, SUPPRESS_NOTIFICATIONS } from '../discordRest';
import { MissionChannelKeeper } from '../discordChannels';
import {
  ALTERNATIVE_LABEL,
  ALTERNATIVE_ROWS,
  ANSWER_LABEL,
  CUT_MARK,
  type CardButtons,
  DISCUSS_LABEL,
  EMBED_DESCRIPTION_LIMIT,
  NO_LONGER_OPEN,
  PICKS_WAIT_WORDS,
  RATIONALE_LABEL,
  RECOMMENDED,
  SHOW_FULL_CARD_LABEL,
  allCardButtons,
  cardButtons,
  cardComponents,
  cardContent,
  cardDescription,
  closedContent,
  cutToShare,
  fullCardParts,
  fullCardText,
  picksWaitText,
  shares,
} from '../discordCards';
import { BUTTON_STYLE, COMPONENT, ROW_LIMIT, leftOutLine } from '../discordButtons';
import { buttonKey } from '../discordInteractions';
import { MESSAGE_LIMIT, type MissionFace, missionFace, statusText } from '../discordMessages';
import type { CardActions } from '../pane';
import type { MissionDocuments } from '../documents';
import { missionRow } from '../missionRows';
import { BRIDGE_KEY, disconnect, forgetMissionChannel, missionCards, readBridgeState, rememberIds, storedBridgeState } from '../discordStore';
import type { LiveMission } from '../live';
import type { Question } from '../questions';
import type { MissionWorkflow, WorkflowStep } from '../workflow';

// The question cards of a mission's channel, one message per open question, against a scripted
// Discord: a fake request function holds one server's channels and the threads started from their
// messages, each one's messages in the order posted with their embeds and components, answers the
// keeping's requests from them, and records every request with its body, so a test pins which
// thread a card was posted into, what it shows, and how it is edited. Every post and edit is checked
// against Discord's 2,000 characters of content and 4,096 of an embed's description. A test scripts
// a refusal for any one request. No network connection is opened.

const TOKEN = 'bot-token';
const SERVER = '2200000000000000002';
const CATEGORY = '4400000000000000004';
const API = 'https://discord.com/api/v10';

interface Sent {
  method: string;
  route: string;
  body?: any;
}

interface Message {
  id: string;
  content: string;
  embeds: { description?: string }[];
  components: unknown[];
}

interface Thread {
  id: string;
  parent: string;
  name: string;
}

/** A small model of Discord holding channels, the threads started from their messages, and every one's messages. */
class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly messages = new Map<string, Message[]>();
  readonly threads = new Map<string, Thread>();
  readonly refusals = new Map<string, { status: number; body: unknown; once?: boolean }>();
  private next = 9000000000000000000n;

  writes(): Sent[] {
    return this.sent.filter((each) => each.method !== 'GET');
  }

  /** The thread of the stage named `name`, its name that stage's between its number and its mark. */
  thread(name: string): Thread {
    const found = [...this.threads.values()].find((each) => each.name.replace(/^\d+\. /, '').replace(/ \S+$/u, '') === name);
    assert.ok(found !== undefined, `a thread of the stage ${name} stands`);
    return found;
  }

  /** The messages standing in the channel or thread, in order. */
  in(channel: string): Message[] {
    return this.messages.get(channel) ?? [];
  }

  /** The message `id` in the channel or thread `channel`. */
  message(channel: string, id: string): Message {
    const found = this.in(channel).find((each) => each.id === id);
    assert.ok(found !== undefined, `the message ${id} stands`);
    return found;
  }

  refuse(key: string, status = 403, once = true): void {
    this.refusals.set(key, { status, body: { message: status === 404 ? 'Unknown Message' : 'Missing Permissions', code: status === 404 ? 10008 : 50013 }, once });
  }

  readonly request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API), `only Discord's API is reached, not ${url}`);
    const route = url.slice(API.length);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    this.sent.push({ method: init.method, route, ...(body === undefined ? {} : { body }) });
    const key = `${init.method} ${route}`;
    const refused = this.refusals.get(key);
    if (refused?.once) {
      this.refusals.delete(key);
    }
    const [status, reply] = refused !== undefined ? [refused.status, refused.body] : this.answer(init.method, route, body);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(reply === undefined ? '' : JSON.stringify(reply)) };
  };

  private checkLimits(body: any): void {
    assert.ok([...body.content].length <= MESSAGE_LIMIT, 'no message passes 2,000 characters');
    for (const embed of body.embeds ?? []) {
      assert.ok([...(embed.description ?? '')].length <= EMBED_DESCRIPTION_LIMIT, "no embed's description passes 4,096 characters");
    }
    const users: string[] = body.allowed_mentions?.users ?? [];
    assert.deepStrictEqual(body.allowed_mentions, users.length === 0 ? { parse: [] } : { parse: [], users }, 'no post or edit allows a mention but of the users it names');
    assert.ok(users.every((user) => body.content.includes(`<@${user}>`)), 'a user allowed a mention is mentioned');
  }

  private answer(method: string, route: string, body: any): [number, unknown] {
    if (method === 'GET' && route === `/channels/${CATEGORY}`) {
      return [200, { id: CATEGORY, type: 4, guild_id: SERVER, permission_overwrites: [] }];
    }
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      const id = (this.next++).toString();
      this.messages.set(id, []);
      return [201, { id, guild_id: SERVER, ...body }];
    }
    let match = /^\/channels\/(\d+)\/messages$/.exec(route);
    if (match && method === 'POST') {
      const channel = this.messages.get(match[1]);
      if (channel === undefined) {
        return [404, { message: 'Unknown Channel', code: 10003 }];
      }
      this.checkLimits(body);
      const message: Message = { id: (this.next++).toString(), content: body.content, embeds: body.embeds ?? [], components: body.components ?? [] };
      channel.push(message);
      return [200, message];
    }
    match = /^\/channels\/(\d+)\/messages\/(\d+)\/threads$/.exec(route);
    if (match && method === 'POST') {
      if (!this.in(match[1]).some((each) => each.id === match![2])) {
        return [404, { message: 'Unknown Message', code: 10008 }];
      }
      const thread: Thread = { id: match[2], parent: match[1], name: body.name };
      this.threads.set(thread.id, thread);
      this.messages.set(thread.id, []);
      return [201, { id: thread.id, type: 11, parent_id: match[1], name: body.name }];
    }
    match = /^\/channels\/(\d+)\/messages\/(\d+)$/.exec(route);
    if (match && (method === 'PATCH' || method === 'DELETE')) {
      const message = this.in(match[1]).find((each) => each.id === match![2]);
      if (message === undefined) {
        return [404, { message: 'Unknown Message', code: 10008 }];
      }
      if (method === 'DELETE') {
        this.messages.set(match[1], this.in(match[1]).filter((each) => each !== message));
        return [204, undefined];
      }
      this.checkLimits(body);
      message.content = body.content;
      if (body.embeds !== undefined) {
        message.embeds = body.embeds;
      }
      if (body.components !== undefined) {
        message.components = body.components;
      }
      return [200, message];
    }
    match = /^\/channels\/(\d+)\/messages\/pins\/(\d+)$/.exec(route);
    if (match && method === 'PUT') {
      return [204, undefined];
    }
    match = /^\/channels\/(\d+)$/.exec(route);
    const renamed = match === null ? undefined : this.threads.get(match[1]);
    if (renamed !== undefined && method === 'PATCH') {
      renamed.name = body.name;
      return [200, { id: renamed.id, type: 11, name: renamed.name }];
    }
    return [404, { message: 'Unknown Channel', code: 10003 }];
  }
}

/** An in-memory `workspaceState`. */
function storage(): { get(key: string): unknown; update(key: string, value: unknown): Promise<void> } {
  const values = new Map<string, unknown>();
  return {
    get: (key: string) => structuredClone(values.get(key)),
    update: (key: string, value: unknown) => {
      values.set(key, structuredClone(value));
      return Promise.resolve();
    },
  };
}

async function connectedStorage(actingUsers: string[] = []): Promise<ReturnType<typeof storage>> {
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, categoryName: 'Gurita', actingUsers });
  await rememberIds(workspaceState, { categoryId: CATEGORY });
  return workspaceState;
}

const BRIDGE: LiveMission = { path: 'gurita-vscode/mission_discord-bridge/', state: 'started', title: 'Discord bridge' };

/** A question `id` asking `question`, its alternatives `ids` each with a short text, the pick `pick` when given. */
function question(id: string, ids: string[], pick?: string): Question {
  return {
    id,
    question: `What should ${id} be?`,
    principles: ['Keep it small.'],
    dependsOn: [],
    alternatives: ids.map((each) => ({ id: each, text: `${each} is how it would be done.`, advantages: [`${each} is quick.`], drawbacks: [`${each} is narrow.`] })),
    ...(pick === undefined ? {} : { recommendation: { option: pick, rationale: `${pick} fits the goal best.` } }),
  };
}

/**
 * What the read holds at one re-read: the step of the run going, which makes its stage's thread, or,
 * `idle` set, the step the mission stands at with no run going, its questions, and whether its picks
 * stand.
 */
interface Reading {
  step: WorkflowStep;
  idle?: true;
  questions?: Question[];
  picksStand: boolean;
  reviewStep?: WorkflowStep;
  /** Each question's card buttons, by its Short Title, drawn with none where left out. */
  buttons?: ReadonlyMap<string, CardButtons>;
}

function face(reading: Reading): MissionFace {
  return {
    path: BRIDGE.path,
    goal: 'Build the Discord bridge.',
    status: `**${BRIDGE.title}**`,
    step: reading.step,
    run: reading.idle === true ? { going: false, last: 'finished' } : { going: true, stage: reading.step },
    ...(reading.questions === undefined ? {} : { questions: reading.questions }),
    picksStand: reading.picksStand,
    reviewStep: reading.reviewStep ?? 'first-review',
    ...(reading.buttons === undefined ? {} : { cardButtons: reading.buttons }),
  };
}

interface World {
  discord: FakeDiscord;
  workspaceState: ReturnType<typeof storage>;
  /** Keeps the bridge mission as the read `reading` draws it, as a re-read or, `atSetup`, a setup does, answering with the refusals to tell. */
  read(reading: Reading, atSetup?: boolean): Promise<{ mission: string; text: string }[]>;
  /** The card kept for the question `title`, as it stands in Discord. */
  card(title: string): Message;
  /** The id of the mission's channel. */
  channel(): string;
}

async function world(actingUsers: string[] = []): Promise<World> {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage(actingUsers);
  const keeper = new MissionChannelKeeper();
  return {
    discord,
    workspaceState,
    read: (reading, atSetup = false) =>
      keeper.keep({ rest: new DiscordRest({ token: TOKEN, request: discord.request }), workspaceState, live: [BRIDGE], faces: [face(reading)] }, atSetup),
    card: (title) => {
      const kept = missionCards(storedBridgeState(workspaceState), BRIDGE.path)[title];
      assert.ok(kept !== undefined, `a card is kept for ${title}`);
      return discord.message(kept.channel, kept.message);
    },
    channel: () => storedBridgeState(workspaceState).missionChannels[BRIDGE.path],
  };
}

const LISTING = 'Listing';
const SCOPE = 'Scope';

test("a card shows the question, the recommended alternative first with the pick's rationale, and the others' texts, short texts whole and no mark", () => {
  const asked = question(LISTING, ['Full card', 'Listing only', 'Attached file'], 'Listing only');
  const content = cardContent(asked);
  assert.strictEqual(content, `**Open question: ${LISTING}**\nWhat should ${LISTING} be?`);
  const description = cardDescription(asked);
  assert.strictEqual(
    description,
    [
      `**Listing only** · ${RECOMMENDED}\nListing only is how it would be done.\n*${RATIONALE_LABEL}*Listing only fits the goal best.`,
      '**Full card**\nFull card is how it would be done.',
      '**Attached file**\nAttached file is how it would be done.',
    ].join('\n\n'),
  );
  assert.ok(!content.includes(CUT_MARK) && !description.includes(CUT_MARK), 'nothing within its share is cut');
  for (const hidden of ['is quick.', 'is narrow.', 'Keep it small.']) {
    assert.ok(!description.includes(hidden), 'advantages, drawbacks, and principles stay off the listing');
  }
});

test('over-long texts are cut with a mark only where they pass their share, the content within 2,000 characters and the description within 4,096', () => {
  const long = 'word '.repeat(1500).trim();
  const asked: Question = {
    id: SCOPE,
    question: long,
    principles: [],
    dependsOn: [],
    alternatives: [
      { id: 'Short', text: 'A short text.', advantages: [], drawbacks: [] },
      { id: 'Long one', text: long, advantages: [], drawbacks: [] },
      { id: 'Long two', text: `${long} two`, advantages: [], drawbacks: [] },
    ],
    recommendation: { option: 'Long two', rationale: 'A short rationale.' },
  };
  const content = cardContent(asked);
  assert.ok([...content].length <= MESSAGE_LIMIT && [...content].length > MESSAGE_LIMIT - 10, 'the content fills its 2,000 characters');
  assert.ok(content.startsWith(`**Open question: ${SCOPE}**\nword word`), 'the Short Title stands whole, the question cut');
  assert.ok(content.endsWith(CUT_MARK));
  const description = cardDescription(asked);
  assert.ok([...description].length <= EMBED_DESCRIPTION_LIMIT && [...description].length > EMBED_DESCRIPTION_LIMIT - 10, 'the description fills its 4,096 characters');
  const [recommended, short, other] = description.split('\n\n');
  assert.ok(recommended.startsWith(`**Long two** · ${RECOMMENDED}\nword`), 'the recommended alternative stands first');
  assert.ok(recommended.endsWith(`*${RATIONALE_LABEL}*A short rationale.`), 'a rationale within its share stays whole');
  assert.ok(recommended.split('\n')[1].endsWith(CUT_MARK), 'the long recommended text is cut');
  assert.strictEqual(short, '**Short**\nA short text.', 'a short alternative stays whole, unmarked');
  assert.ok(other.startsWith('**Long one**\nword') && other.endsWith(CUT_MARK), 'the other long text is cut');
  const cutLengths = [recommended.split('\n')[1], other.split('\n')[1]].map((text) => [...text].length);
  assert.ok(Math.abs(cutLengths[0] - cutLengths[1]) <= 1, 'the long texts share alike what the short ones leave');
});

test('the shares give a text within its share its whole length and the rest alike to the longer texts', () => {
  assert.deepStrictEqual(shares([3, 4], 10), [3, 4]);
  assert.deepStrictEqual(shares([2, 100, 50], 32), [2, 15, 15]);
  assert.deepStrictEqual(shares([10, 100, 12], 60), [10, 38, 12]);
  assert.strictEqual(cutToShare('abcdef', 6), 'abcdef');
  assert.strictEqual(cutToShare('abc def', 5), `abc${CUT_MARK}`);
});

test("once the recommendations stand each open question is posted as one message into the review round's thread, in order, and a re-read changing nothing sends nothing", async () => {
  const at = await world();
  const asking = [question(LISTING, ['Full card', 'Listing only']), question(SCOPE, ['Narrow', 'Wide'])];
  await at.read({ step: 'first-review', questions: asking, picksStand: false });
  const review = at.discord.thread('First review round');
  assert.deepStrictEqual(at.discord.in(review.id), [], 'no card is posted before the picks stand');
  assert.deepStrictEqual(missionCards(storedBridgeState(at.workspaceState), BRIDGE.path), {});

  const picked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only'), question(SCOPE, ['Narrow', 'Wide'], 'Narrow')];
  assert.deepStrictEqual(await at.read({ step: 'derive', questions: picked, picksStand: true }), []);
  const derive = at.discord.thread('Derive tasks');
  assert.deepStrictEqual(at.discord.in(derive.id), [], 'the cards stay out of the stage the mission moved to');
  const cards = at.discord.in(review.id);
  assert.deepStrictEqual(
    cards.map((each) => each.content),
    [cardContent(picked[0]), cardContent(picked[1])],
  );
  assert.deepStrictEqual(
    cards.map((each) => each.embeds),
    [[{ description: cardDescription(picked[0]) }], [{ description: cardDescription(picked[1]) }]],
  );
  assert.strictEqual(at.card(LISTING).id, cards[0].id);

  const before = at.discord.writes().length;
  await at.read({ step: 'derive', questions: picked, picksStand: true });
  assert.strictEqual(at.discord.writes().length, before, 'a re-read changing nothing sends nothing');
});

const USERS = ['3300000000000000003', '3300000000000000004'];

test("the keeping that finds the recommendations come to stand, whoever's run raised them, mentions every listed user once in the review round's thread beneath the cards, a re-read leaving them standing mentions no one, and they are mentioned again only once they come to stand afresh", async () => {
  const at = await world(USERS);
  const asking = [question(LISTING, ['Full card', 'Listing only']), question(SCOPE, ['Narrow', 'Wide'])];
  const picked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only'), question(SCOPE, ['Narrow', 'Wide'], 'Narrow')];
  // The review run goes, started in Discord or at the machine alike: the keeping is handed the read alone.
  await at.read({ step: 'first-review', questions: asking, picksStand: false });
  const review = at.discord.thread('First review round');
  assert.deepStrictEqual(at.discord.in(review.id), [], 'nothing waits while the review goes');

  // It ends with every question carrying a pick: the cards, then one mention beneath them.
  assert.deepStrictEqual(await at.read({ step: 'derive', questions: picked, picksStand: true }), []);
  const standing = at.discord.in(review.id);
  assert.deepStrictEqual(
    standing.map((each) => each.content),
    [cardContent(picked[0]), cardContent(picked[1]), `<@${USERS[0]}> <@${USERS[1]}> ${PICKS_WAIT_WORDS}`],
  );
  assert.strictEqual(standing[2].content, picksWaitText(USERS));
  const mention = at.discord.writes().find((each) => each.method === 'POST' && each.body?.content === picksWaitText(USERS));
  assert.ok(mention !== undefined);
  assert.strictEqual(mention.route, `/channels/${review.id}/messages`, "in the review round's thread, where the cards wait");
  assert.deepStrictEqual(mention.body.allowed_mentions, { parse: [], users: USERS }, 'every listed user, whoever started the run');
  assert.strictEqual(mention.body.flags, undefined, 'the mention notifies');
  const posts = at.discord.writes().filter((each) => each.method === 'POST' && /^\/channels\/\d+\/messages$/.test(each.route));
  assert.ok(posts.length > 3);
  assert.ok(
    posts.filter((each) => each !== mention).every((each) => each.body.flags === SUPPRESS_NOTIFICATIONS),
    'every other message the keeping posts, the goal, the status message, the stage lines, and the cards, is posted silently',
  );
  assert.ok(at.discord.writes().filter((each) => each.method === 'PATCH').every((each) => each.body.flags === undefined), 'an edit carries no flag');

  // Re-reads leaving the picks standing mention no one.
  const before = at.discord.writes().length;
  await at.read({ step: 'derive', questions: picked, picksStand: true });
  await at.read({ step: 'derive', questions: picked, picksStand: true });
  assert.strictEqual(at.discord.writes().length, before, 'a re-read leaving the state standing sends nothing');

  // A run of the mission goes, a Discuss fired from a card, and ends with the picks standing again: they came to stand afresh.
  await at.read({ step: 'derive', questions: picked, picksStand: false });
  assert.strictEqual(at.discord.in(review.id).length, 3, 'nothing is posted while they do not stand');
  await at.read({ step: 'derive', questions: picked, picksStand: true });
  assert.deepStrictEqual(
    at.discord.in(review.id).map((each) => each.content),
    [cardContent(picked[0]), cardContent(picked[1]), picksWaitText(USERS), picksWaitText(USERS)],
    'mentioned once more, once',
  );
});

test("a window's first keeping finding the recommendations standing mentions no one, a list naming no one posts no mention, and a refused mention is told and posted at the next keeping while they still stand", async () => {
  // A window opened, or a project set up, with the picks already standing.
  const opened = await world(USERS);
  const picked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  await opened.read({ step: 'derive', idle: true, questions: picked, picksStand: true }, true);
  await opened.read({ step: 'derive', idle: true, questions: picked, picksStand: true });
  assert.deepStrictEqual(
    opened.discord.in(opened.channel()).slice(2).map((each) => each.content),
    [cardContent(picked[0])],
    'the card alone, in the channel, no run having made the review round’s thread: whether they just came to stand cannot be told',
  );

  // No user listed: the cards alone.
  const nobody = await world([]);
  await nobody.read({ step: 'first-review', questions: [question(LISTING, ['Full card'])], picksStand: false });
  await nobody.read({ step: 'derive', questions: picked, picksStand: true });
  assert.deepStrictEqual(nobody.discord.in(nobody.discord.thread('First review round').id).map((each) => each.content), [cardContent(picked[0])]);

  // A refused mention is told and tried again at the next keeping, posted once.
  const refused = await world(USERS);
  await refused.read({ step: 'first-review', questions: picked, picksStand: true });
  await refused.read({ step: 'derive', idle: true, questions: picked, picksStand: false });
  const thread = refused.discord.thread('First review round');
  refused.discord.refuse(`POST /channels/${thread.id}/messages`);
  const told = await refused.read({ step: 'derive', questions: picked, picksStand: true });
  assert.strictEqual(told.length, 1, 'the refusal is told');
  assert.match(told[0].text, /^Discord refused to post that the recommendations of the mission gurita-vscode\/mission_discord-bridge\/ stand to be approved: 403/);
  assert.deepStrictEqual(refused.discord.in(thread.id).map((each) => each.content), [cardContent(picked[0])]);
  await refused.read({ step: 'derive', questions: picked, picksStand: true });
  await refused.read({ step: 'derive', questions: picked, picksStand: true });
  assert.deepStrictEqual(refused.discord.in(thread.id).map((each) => each.content), [cardContent(picked[0]), picksWaitText(USERS)], 'posted at the next keeping, and once');
});

test('a changed pick redraws the card in place, the alternative it names moved first', async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const first = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  await at.read({ step: 'derive', questions: first, picksStand: true });
  const id = at.card(LISTING).id;
  assert.ok(at.card(LISTING).embeds[0].description?.startsWith(`**Listing only** · ${RECOMMENDED}`));

  const changed = [question(LISTING, ['Full card', 'Listing only'], 'Full card')];
  await at.read({ step: 'derive', questions: changed, picksStand: true });
  const card = at.card(LISTING);
  assert.strictEqual(card.id, id, 'the card keeps its message');
  assert.strictEqual(card.embeds[0].description, cardDescription(changed[0]));
  assert.ok(card.embeds[0].description?.startsWith(`**Full card** · ${RECOMMENDED}\nFull card is how it would be done.\n*${RATIONALE_LABEL}*Full card fits the goal best.`));
  assert.deepStrictEqual(
    at.discord.writes().filter((each) => each.route.endsWith(`/messages/${id}`)).map((each) => each.method),
    ['PATCH'],
    'one edit, nothing posted again',
  );
});

test('an answered and a pruned question each have their card edited down to the question and the bare line, never deleted, and never touched again', async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const both = [question(LISTING, ['Full card', 'Listing only'], 'Listing only'), question(SCOPE, ['Narrow', 'Wide'], 'Narrow')];
  await at.read({ step: 'derive', questions: both, picksStand: true });
  const listing = at.card(LISTING).id;
  const scope = at.card(SCOPE).id;

  // Listing is answered: it leaves the document, its pick recorded as a decision, Scope's picks still standing.
  await at.read({ step: 'derive', questions: [both[1]], picksStand: true });
  const answered = at.card(LISTING);
  assert.strictEqual(answered.id, listing, 'the card is edited, not deleted');
  assert.strictEqual(answered.content, `**Open question: ${LISTING}**\nWhat should ${LISTING} be?\n${NO_LONGER_OPEN}`);
  assert.strictEqual(answered.content, closedContent(LISTING, both[0].question));
  assert.deepStrictEqual(answered.embeds, [], 'its alternatives are removed');
  assert.deepStrictEqual(answered.components, [], 'its buttons are removed');
  assert.ok(!answered.content.includes('Listing only'), 'it does not say how the question was answered');
  assert.strictEqual(at.card(SCOPE).embeds.length, 1, 'the card still open stays whole');

  // Scope is pruned by the next review round, which raises a question with no pick yet.
  const raised = question('Raised', ['One', 'Two']);
  await at.read({ step: 'additional-review', questions: [raised], picksStand: false, reviewStep: 'additional-review' });
  const pruned = at.card(SCOPE);
  assert.strictEqual(pruned.id, scope);
  assert.strictEqual(pruned.content, closedContent(SCOPE, both[1].question));
  assert.deepStrictEqual([pruned.embeds, pruned.components], [[], []], 'a pruned card reads as an answered one');
  assert.ok(!at.discord.writes().some((each) => each.method === 'DELETE'), 'no card is deleted');
  assert.deepStrictEqual(missionCards(storedBridgeState(at.workspaceState), BRIDGE.path)[SCOPE].closed, true);

  const before = at.discord.writes().length;
  await at.read({ step: 'additional-review', questions: [raised], picksStand: false, reviewStep: 'additional-review' });
  assert.strictEqual(at.discord.writes().length, before, 'a closed card is never edited again');

  // The round's picks stand: the raised question's card goes into the Additional review round's thread.
  const picked = question('Raised', ['One', 'Two'], 'Two');
  await at.read({ step: 'derive', questions: [picked], picksStand: true, reviewStep: 'additional-review' });
  const rounds = at.discord.thread('Additional review round');
  assert.deepStrictEqual(
    at.discord.in(rounds.id).slice(1).map((each) => each.content),
    [cardContent(picked)],
    "the round's card is posted beneath its round line",
  );
});

test('a question coming back into the read has its closed card drawn whole again', async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const asked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  await at.read({ step: 'derive', questions: asked, picksStand: true });
  await at.read({ step: 'execute', questions: [], picksStand: false });
  assert.deepStrictEqual(at.card(LISTING).embeds, []);
  await at.read({ step: 'derive', questions: asked, picksStand: true });
  assert.strictEqual(at.card(LISTING).content, cardContent(asked[0]));
  assert.deepStrictEqual(at.card(LISTING).embeds, [{ description: cardDescription(asked[0]) }]);
  assert.strictEqual(missionCards(storedBridgeState(at.workspaceState), BRIDGE.path)[LISTING].closed, undefined);
});

test("a mission set up after its review, its review round's thread never made by a run, has its cards posted into its channel, and they stay there once a thread is made", async () => {
  const at = await world();
  const asked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  await at.read({ step: 'derive', idle: true, questions: asked, picksStand: true, reviewStep: 'additional-review' }, true);
  assert.deepStrictEqual(at.discord.threads.size, 0, 'no thread while no run goes');
  const channel = at.channel();
  assert.deepStrictEqual(at.discord.in(channel).slice(2).map((each) => each.content), [cardContent(asked[0])], 'beneath the goal and the status message');
  assert.strictEqual(missionCards(storedBridgeState(at.workspaceState), BRIDGE.path)[LISTING].channel, channel);

  await at.read({ step: 'derive', questions: asked, picksStand: false });
  at.discord.thread('Derive tasks');
  await at.read({ step: 'derive', idle: true, questions: asked, picksStand: true, reviewStep: 'additional-review' });
  assert.strictEqual(at.card(LISTING).content, cardContent(asked[0]));
  assert.strictEqual(missionCards(storedBridgeState(at.workspaceState), BRIDGE.path)[LISTING].channel, channel, 'the card stays where it was posted');
});

test('while the picks do not stand no card is posted, a card standing is still redrawn, and an unread document leaves every card as it stands', async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const asked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  await at.read({ step: 'derive', questions: asked, picksStand: true });
  const posted = at.discord.writes().filter((each) => each.method === 'POST').length;

  // A run goes, so the picks do not stand: a second question gets no card, the first is redrawn.
  const running = [question(LISTING, ['Full card', 'Listing only'], 'Full card'), question(SCOPE, ['Narrow', 'Wide'], 'Narrow')];
  await at.read({ step: 'derive', questions: running, picksStand: false });
  assert.strictEqual(at.discord.writes().filter((each) => each.method === 'POST').length, posted, 'no card is posted');
  assert.strictEqual(at.card(LISTING).embeds[0].description, cardDescription(running[0]));

  const before = at.discord.writes().length;
  await at.read({ step: 'derive', picksStand: false });
  assert.strictEqual(at.discord.writes().length, before, 'a document not read touches no card');
});

test('a refused card is told and posted at the next re-read, nothing posted twice, and a closed card gone from Discord is forgotten', async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const review = at.discord.thread('First review round');
  at.discord.refuse(`POST /channels/${review.id}/messages`);
  const asked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  const refused = await at.read({ step: 'derive', questions: asked, picksStand: true });
  assert.strictEqual(refused.length, 1);
  assert.match(refused[0].text, /Missing Permissions/);
  assert.deepStrictEqual(at.discord.in(review.id), []);
  await at.read({ step: 'derive', questions: asked, picksStand: true });
  assert.deepStrictEqual(
    at.discord.in(review.id).map((each) => each.content),
    [cardContent(asked[0])],
  );

  const card = at.card(LISTING);
  at.discord.messages.set(review.id, []);
  assert.deepStrictEqual(await at.read({ step: 'execute', questions: [], picksStand: false }), [], 'a card gone from Discord is not told once its question is gone');
  assert.deepStrictEqual(missionCards(storedBridgeState(at.workspaceState), BRIDGE.path), {});
  assert.ok(at.discord.writes().some((each) => each.method === 'PATCH' && each.route.endsWith(`/messages/${card.id}`)));
});

test('Set up Discord edits every open card afresh and posts anew in its thread one deleted in Discord', async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const asked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  await at.read({ step: 'derive', questions: asked, picksStand: true });
  const review = at.discord.thread('First review round');
  const gone = at.card(LISTING).id;
  at.discord.messages.set(review.id, []);
  const refused = await at.read({ step: 'derive', questions: asked, picksStand: true }, true);
  assert.deepStrictEqual(refused, []);
  const card = at.card(LISTING);
  assert.notStrictEqual(card.id, gone);
  assert.deepStrictEqual(at.discord.in(review.id).map((each) => each.content), [cardContent(asked[0])]);
});

test('the cards are kept in the bridge store by mission path and Short Title, read field by field, and forgotten with the mission channel and by Disconnect', async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const asked = [question('__proto__', ['Full card', 'Listing only'], 'Listing only')];
  await at.read({ step: 'derive', questions: asked, picksStand: true });
  const kept = missionCards(storedBridgeState(at.workspaceState), BRIDGE.path);
  assert.deepStrictEqual(Object.keys(kept), ['__proto__']);
  assert.strictEqual(kept['__proto__'].question, 'What should __proto__ be?');
  assert.strictEqual(kept['__proto__'].channel, at.discord.thread('First review round').id);

  const read = readBridgeState({
    missionCards: {
      [BRIDGE.path]: {
        Good: { channel: '1', message: '2', question: 'Q?', closed: true },
        BadId: { channel: 'x', message: '2', question: 'Q?' },
        NoText: { channel: '1', message: '2' },
      },
      'other/': 'not a record',
    },
  });
  assert.deepStrictEqual(read.missionCards, { [BRIDGE.path]: { Good: { channel: '1', message: '2', question: 'Q?', closed: true } } });

  const channel = storedBridgeState(at.workspaceState).missionChannels[BRIDGE.path];
  await forgetMissionChannel(at.workspaceState, BRIDGE.path);
  assert.deepStrictEqual(missionCards(storedBridgeState(at.workspaceState), BRIDGE.path), {});
  await rememberIds(at.workspaceState, { missionChannels: { [BRIDGE.path]: channel } });
  await at.read({ step: 'derive', questions: [question(LISTING, ['A', 'B'], 'A')], picksStand: true });
  assert.ok(storedBridgeState(at.workspaceState).missionCards !== undefined);
  await disconnect(at.workspaceState);
  assert.strictEqual(storedBridgeState(at.workspaceState).missionCards, undefined);
});

test("the face a mission is drawn with holds its open questions, says its picks stand only as its row reads that state, a stopped run aside, and names the review round that raised them", () => {
  const asked = [question(LISTING, ['Full card', 'Listing only'], 'Listing only')];
  const documents = (questions: Question[] | undefined): MissionDocuments =>
    ({
      introduction: { state: 'read', title: BRIDGE.title, goal: 'Build the Discord bridge.' },
      questions: questions === undefined ? { state: 'failed', notice: { file: 'open_questions.xml', cause: 'missing' } } : { state: 'read', questions },
      tasks: { state: 'read', remaining: [] },
      facts: {},
    }) as unknown as MissionDocuments;
  const derive: MissionWorkflow = { step: 'derive', defaultPane: 'questions' };
  const idle = { running: false, stopped: false };

  const standing = missionFace({ mission: BRIDGE, documents: documents(asked), workflow: derive, stops: { changes: [] } }, idle);
  assert.deepStrictEqual(standing, {
    path: BRIDGE.path,
    goal: 'Build the Discord bridge.',
    status: statusText(missionRow(BRIDGE, documents(asked), derive, { running: false, stopped: false, changed: false }).tooltip),
    step: 'derive',
    run: { going: false },
    questions: asked,
    picksStand: true,
    reviewStep: 'first-review',
  });
  assert.deepStrictEqual(
    missionFace({ mission: BRIDGE, documents: documents(asked), workflow: derive }, { running: true, stopped: false, stage: 'derive', last: 'stopped' }).run,
    { going: true, stage: 'derive', last: 'stopped' },
    'the run as its stage threads read it: going, the step its recipe declares, and how the last run ended',
  );
  assert.deepStrictEqual(
    missionFace({ mission: BRIDGE, documents: documents(asked), workflow: derive }, { running: false, stopped: false, stage: 'derive', last: 'finished' }).run,
    { going: false, last: 'finished' },
    'no stage while no run goes',
  );
  assert.strictEqual(missionFace({ mission: BRIDGE, documents: documents(asked), workflow: { ...derive, additionalRounds: 2 } }, idle).reviewStep, 'additional-review');
  assert.strictEqual(missionFace({ mission: BRIDGE, documents: documents(asked), workflow: derive }, { running: true, stopped: false }).picksStand, false, 'not while a run goes');
  assert.strictEqual(missionFace({ mission: BRIDGE, documents: documents(asked), workflow: derive, stops: { changes: [' M open_questions.xml'] } }, idle).picksStand, false, 'not while a file holds a change');
  assert.strictEqual(
    missionFace({ mission: BRIDGE, documents: documents(asked), workflow: { step: 'first-review', defaultPane: 'questions' } }, { running: false, stopped: true }).picksStand,
    false,
    'a stopped run is not picks standing',
  );
  assert.strictEqual(missionFace({ mission: BRIDGE, documents: documents([]), workflow: derive }, idle).picksStand, false, 'not with no question open');
  const unread = missionFace({ mission: BRIDGE, documents: documents(undefined), workflow: derive }, idle);
  assert.ok(!('questions' in unread) && unread.picksStand === false, 'an unread document gives no questions');
});

/** What a card's page draws of its buttons: Answer on one variant, Discuss on `discuss` of two, and each of `ids` on its variant of `alternative`. */
function actionsFor(ids: string[], discuss = 'opus', alternative: Record<string, string> = {}): CardActions {
  return {
    answer: { variant: 'default', variants: 1 },
    discuss: { variant: discuss, variants: 2 },
    alternatives: new Map(ids.map((id) => [id, { variant: alternative[id] ?? 'default', variants: alternative[id] === undefined ? 1 : 2 }])),
  };
}

test("a card draws Answer with this alternative once per alternative, in the listing's order, then Answer, Discuss, and Show full card on a row of their own, each starting the page's action with the Short Title and the Alternative Id", () => {
  const ids = ['Full card', 'Listing only', 'Attached file'];
  const asked = question(LISTING, ids, 'Listing only');
  const buttons = cardButtons(BRIDGE.path, asked, actionsFor(ids, 'opus', { 'Attached file': 'sonnet' }));
  assert.deepStrictEqual(allCardButtons(buttons).map((button) => button.label), [
    `${ALTERNATIVE_LABEL}: Listing only`,
    `${ALTERNATIVE_LABEL}: Full card`,
    `${ALTERNATIVE_LABEL}: Attached file (sonnet)`,
    ANSWER_LABEL,
    `${DISCUSS_LABEL} (opus)`,
    SHOW_FULL_CARD_LABEL,
  ], 'the recommended alternative first, as the listing; a variant named only where its recipe offers more than one');
  assert.deepStrictEqual(
    buttons.alternatives.map((button) => button.action),
    ['Listing only', 'Full card', 'Attached file'].map((alternative) => ({ kind: 'alternativeButton', mission: BRIDGE.path, question: LISTING, alternative })),
    'each alternative starts Answer with this alternative with its Short Title and Alternative Id',
  );
  assert.ok(buttons.alternatives.every((button) => button.asks === undefined), 'an alternative asks for nothing');
  const [answer, discuss, show] = buttons.rest;
  assert.ok('action' in answer && 'action' in discuss && 'shows' in show);
  assert.deepStrictEqual(answer.action, { kind: 'questionButton', button: 'answerQuestion', mission: BRIDGE.path, question: LISTING, values: {} });
  assert.deepStrictEqual(answer.asks, ['answer text'], "Answer opens the answer's modal");
  assert.deepStrictEqual(discuss.action, { kind: 'questionButton', button: 'discussQuestion', mission: BRIDGE.path, question: LISTING, values: {} });
  assert.deepStrictEqual(discuss.asks, ['note'], "Discuss opens the optional note's modal");
  assert.deepStrictEqual(show.shows, fullCardParts(asked), 'Show full card shows the whole card');
  assert.strictEqual(buttons.leftOut, 0);

  assert.deepStrictEqual(cardComponents(buttons), [
    {
      type: COMPONENT.row,
      components: buttons.alternatives.map((button) => ({ type: COMPONENT.button, style: BUTTON_STYLE.secondary, label: button.label, custom_id: button.key })),
    },
    {
      type: COMPONENT.row,
      components: buttons.rest.map((button) => ({ type: COMPONENT.button, style: BUTTON_STYLE.secondary, label: button.label, custom_id: button.key })),
    },
  ]);
  const keys = allCardButtons(buttons).map((button) => button.key);
  assert.strictEqual(new Set(keys).size, keys.length, 'every button carries a key of its own');
  assert.strictEqual(buttons.alternatives[2].key, buttonKey(buttons.alternatives[2].action, { message: 'card', variant: 'sonnet' }), 'a key is drawn for the card and the variant selected');

  const reselected = cardButtons(BRIDGE.path, asked, actionsFor(ids, 'sonnet', { 'Attached file': 'opus' }));
  assert.notStrictEqual(reselected.rest[1].key, discuss.key, 'another variant selected for Discuss makes the button drawn before stale');
  assert.notStrictEqual(reselected.alternatives[2].key, buttons.alternatives[2].key, 'and for an alternative');
  assert.strictEqual(reselected.alternatives[0].key, buttons.alternatives[0].key, 'a button whose variant stands keeps its key');
  assert.strictEqual(reselected.rest[0].key, answer.key);
  assert.strictEqual(reselected.rest[2].key, show.key);

  assert.deepStrictEqual(cardButtons(BRIDGE.path, asked, undefined), { alternatives: [], rest: [], leftOut: 0 }, 'a mission the read does not list draws none');
  const none = cardButtons(BRIDGE.path, question(SCOPE, []), actionsFor([]));
  assert.deepStrictEqual(allCardButtons(none).map((button) => button.label), [ANSWER_LABEL, `${DISCUSS_LABEL} (opus)`, SHOW_FULL_CARD_LABEL], 'a question with no alternative draws the three alone');
});

test("the alternatives past four rows of buttons are left out, the last row kept for Answer, Discuss, and Show full card, and the card says how many stand on the mission page only", () => {
  const ids = Array.from({ length: ALTERNATIVE_ROWS * ROW_LIMIT + 3 }, (_, index) => `Alternative ${index + 1}`);
  const asked = question(SCOPE, ids);
  const buttons = cardButtons(BRIDGE.path, asked, actionsFor(ids));
  assert.strictEqual(buttons.alternatives.length, 20);
  assert.strictEqual(buttons.leftOut, 3);
  const rows = cardComponents(buttons) as { components: { label: string }[] }[];
  assert.deepStrictEqual(rows.map((row) => row.components.length), [5, 5, 5, 5, 3], "within Discord's five rows of five");
  assert.deepStrictEqual(rows[4].components.map((each) => each.label), [ANSWER_LABEL, `${DISCUSS_LABEL} (opus)`, SHOW_FULL_CARD_LABEL]);
  assert.strictEqual(cardContent(asked, buttons.leftOut), `**Open question: ${SCOPE}**\nWhat should ${SCOPE} be?\n${leftOutLine(3)}`);
  assert.strictEqual(leftOutLine(3), '3 more actions stand on the mission page only.');

  const long = cardButtons(BRIDGE.path, question(SCOPE, ['x'.repeat(120)]), actionsFor(['x'.repeat(120)]));
  assert.strictEqual([...long.alternatives[0].label].length, 80, "a label past Discord's 80 characters is cut");
  assert.ok(long.alternatives[0].label.endsWith('…'));
});

test("Show full card's card holds the question, every alternative whole with its advantages and drawbacks, the pick's rationale, the dependencies, and the applied principles, a card past one message continued in further parts", () => {
  const asked: Question = {
    ...question(LISTING, ['Full card', 'Listing only'], 'Listing only'),
    dependsOn: [{ question: SCOPE, option: 'Narrow' }],
    principles: ['Keep it small.', 'Say it once.'],
  };
  assert.strictEqual(
    fullCardText(asked),
    [
      `**Open question: ${LISTING}**\nWhat should ${LISTING} be?`,
      '**Alternatives**',
      `**Listing only** · ${RECOMMENDED}\nListing only is how it would be done.\n*${RATIONALE_LABEL}*Listing only fits the goal best.\n- **Advantage:** Listing only is quick.\n- **Drawback:** Listing only is narrow.`,
      '**Full card**\nFull card is how it would be done.\n- **Advantage:** Full card is quick.\n- **Drawback:** Full card is narrow.',
      `**Depends on**\n- ${SCOPE} assuming Narrow`,
      '**Principles applied**\n- Keep it small.\n- Say it once.',
    ].join('\n\n'),
  );
  assert.deepStrictEqual(fullCardParts(asked), [fullCardText(asked)], 'a card within one message is one reply');
  assert.ok(fullCardText(question(SCOPE, ['Narrow'])).includes('No pick yet.'));
  assert.ok(fullCardText({ ...question(SCOPE, ['Narrow']), recommendation: { option: 'Wide', rationale: 'Wide is best.' } }).includes('**Pick:** Wide (names no alternative of this question)\nWide is best.'));
  assert.ok(fullCardText(question(SCOPE, [])).includes('No alternatives yet.'));

  const sentence = 'This alternative is argued at length so the card passes one message. ';
  const long: Question = {
    ...asked,
    alternatives: asked.alternatives.map((alternative) => ({ ...alternative, text: sentence.repeat(25).trim(), advantages: [sentence.repeat(10).trim()], drawbacks: [sentence.repeat(10).trim()] })),
  };
  const parts = fullCardParts(long);
  assert.ok(parts.length > 1, 'a card past one message is continued');
  for (const part of parts) {
    assert.ok([...part].length <= MESSAGE_LIMIT, 'each reply within 2,000 characters');
    assert.ok(!part.endsWith(CUT_MARK), 'nothing is cut with a mark');
  }
  const squeezed = (text: string) => text.replace(/\s+/g, ' ');
  assert.strictEqual(squeezed(parts.join(' ')), squeezed(fullCardText(long)), 'the replies together hold the whole card, every text whole');
  assert.ok(parts.join(' ').includes('**Principles applied**'), 'down to the applied principles');
});

test("a card is posted with its buttons and redrawn where a selection changes them, and a card no longer open is edited down with its buttons removed", async () => {
  const at = await world();
  await at.read({ step: 'first-review', questions: [], picksStand: false });
  const ids = ['Full card', 'Listing only'];
  const asked = [question(LISTING, ids, 'Listing only')];
  const drawnWith = (discuss: string) => new Map([[LISTING, cardButtons(BRIDGE.path, asked[0], actionsFor(ids, discuss))]]);
  await at.read({ step: 'derive', questions: asked, picksStand: true, buttons: drawnWith('opus') });
  const posted = at.card(LISTING);
  assert.deepStrictEqual(posted.components, cardComponents(drawnWith('opus').get(LISTING) as CardButtons));

  const before = at.discord.writes().length;
  await at.read({ step: 'derive', questions: asked, picksStand: true, buttons: drawnWith('opus') });
  assert.strictEqual(at.discord.writes().length, before, 'a re-read drawing the same buttons sends nothing');
  await at.read({ step: 'derive', questions: asked, picksStand: true, buttons: drawnWith('sonnet') });
  const edits = at.discord.writes().slice(before);
  assert.deepStrictEqual(edits.map((each) => `${each.method} ${each.route}`), [`PATCH /channels/${at.discord.thread('First review round').id}/messages/${posted.id}`], 'the card is edited in place');
  assert.deepStrictEqual(at.card(LISTING).components, cardComponents(drawnWith('sonnet').get(LISTING) as CardButtons));

  await at.read({ step: 'derive', questions: [], picksStand: false, buttons: new Map() });
  assert.deepStrictEqual(at.card(LISTING).components, [], 'a card no longer open carries no button');
  assert.ok(at.card(LISTING).content.endsWith(NO_LONGER_OPEN));
});
