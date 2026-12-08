import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import {
  ANSWERED_WORD,
  ENDED_ON_WORDS,
  RunReports,
  endReportText,
  endedText,
  reportPlace,
  runningText,
  shownDuration,
} from '../discordRunReports';
import { BRIDGE_KEY, type BridgeState, readBridgeState } from '../discordStore';
import type { ReportedEnd, ReportedRun } from '../runs';

// The report of a mission's chain in Discord against a scripted transport: a fake request function
// answers every request, a post with a fresh message id, and records each with its body, so a test
// pins where a chain reports, the message posted as it starts, each edit as it passes a line and at
// its end, and what is posted once it ended. No network connection is opened.

const MISSION = 'pkg/mission_alpha/';
const CHANNEL = '5500000000000000005';
const FIRST_REVIEW = '6600000000000000001';
const DERIVE = '6600000000000000003';
const CARD_THREAD = '6600000000000000002';
const CARD = '7700000000000000001';
const API = 'https://discord.com/api/v10';

/** The bridge's store as a connected project holds it: the mission's channel, its stage threads, and one open and one closed card. */
function bridgeState(): Record<string, unknown> {
  return {
    serverId: '2200000000000000002',
    categoryName: 'Gurita',
    actingUsers: ['3300000000000000003'],
    categoryId: '4400000000000000004',
    missionChannels: { [MISSION]: CHANNEL },
    missionStages: { [MISSION]: { stage: 'first-review', threads: { 'first-review': FIRST_REVIEW, derive: DERIVE } } },
    missionCards: {
      [MISSION]: {
        'Data file format': { channel: CARD_THREAD, message: CARD, question: 'Which format?' },
        Naming: { channel: CARD_THREAD, message: '7700000000000000002', question: 'What name?', closed: true },
      },
    },
  };
}

function state(): BridgeState {
  return readBridgeState(bridgeState());
}

interface Sent {
  method: string;
  route: string;
  body?: any;
}

/** A scripted Discord: each post answered with a fresh id, every request recorded, and a route answered with the refusal set for it. */
class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly refusals = new Map<string, number>();
  private next = 8800000000000000000n;

  request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API));
    const route = url.slice(API.length);
    this.sent.push({ method: init.method, route, ...(init.body === undefined ? {} : { body: JSON.parse(init.body) }) });
    const refused = this.refusals.get(`${init.method} ${route}`);
    if (refused !== undefined) {
      return reply(refused, { message: 'Missing Permissions', code: 50013 });
    }
    if (init.method === 'POST') {
      this.next += 1n;
      return reply(200, { id: String(this.next) });
    }
    return reply(200, {});
  };

  routes(): string[] {
    return this.sent.map(({ method, route }) => `${method} ${route}`);
  }
}

function reply(status: number, body: unknown): DiscordResponse {
  return { status, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify(body)) };
}

/** Reports against `discord`, the store holding `stored`, every keeping and refusal noted in `seen`. */
function reporter(discord: FakeDiscord, stored: Record<string, unknown> = bridgeState(), seen: string[] = []): RunReports {
  const workspaceState = new Map<string, unknown>([[BRIDGE_KEY, stored]]);
  const storage = {
    get: <T>(key: string, fallback?: T) => (workspaceState.has(key) ? workspaceState.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (workspaceState.set(key, value), Promise.resolve()),
  };
  return new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request: discord.request }), workspaceState: storage as never }),
    keep: () => (seen.push('keep'), Promise.resolve()),
    refused: (mission, text) => void seen.push(`refused ${mission}: ${text}`),
  });
}

const STARTED = 1_765_000_000;

function chain(about: Partial<ReportedRun> = {}): ReportedRun {
  return { mission: MISSION, title: 'Alpha', recipe: 'Derive tasks', variant: 'Opus deep', started: STARTED, stage: 'derive', ...about };
}

test('a chain reports beneath the card it was fired from while that card is open, else in the thread of the step its recipe declares, else, declaring none, in the thread of the stage the mission stands at, else in its channel', () => {
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, question: 'Data file format' }), { channel: CARD_THREAD, reply: CARD }, 'an answer fired from an open card');
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, question: 'Naming' }), { channel: FIRST_REVIEW }, "a closed card's question reports as a mission-wide action");
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, stage: 'derive' }), { channel: DERIVE }, 'a recipe declaring a step');
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION }), { channel: FIRST_REVIEW }, 'a mission-wide action, in the thread of the stage the mission stands at');
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, stage: 'finish' }), { channel: CHANNEL }, 'a step whose thread does not stand yet, in the channel');
  assert.deepStrictEqual(reportPlace(state(), { mission: 'pkg/mission_other/' }), undefined, 'a mission with no channel kept reports nowhere');
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, question: '__proto__' }), { channel: FIRST_REVIEW });
});

test("a chain's message names the action and its variant as the status area's headline does, its start as Discord's relative timestamp, the line it is on once its progress file names one, and at its end the duration the page's shownDuration gives", () => {
  assert.strictEqual(runningText(chain()), `Running **Derive tasks** (Opus deep) · started <t:${STARTED}:R>`);
  assert.strictEqual(runningText(chain({ variant: undefined })), `Running **Derive tasks** · started <t:${STARTED}:R>`);
  assert.strictEqual(runningText(chain(), { line: 2, total: 3, skill: 'derive-tasks' }), `Running **Derive tasks** (Opus deep) · started <t:${STARTED}:R> · line 2 of 3 (derive-tasks)`);
  assert.strictEqual(runningText(chain(), { line: 1, total: 3 }), `Running **Derive tasks** (Opus deep) · started <t:${STARTED}:R> · line 1 of 3`);
  assert.strictEqual(endedText(chain(), { end: { outcome: 'finished' }, ended: STARTED + 754 }), 'Finished **Derive tasks** (Opus deep) · took 12m 34s');
  assert.strictEqual(
    endedText(chain(), { end: { outcome: 'stopped', line: 2, total: 3, skill: 'derive-tasks' }, ended: STARTED + 3723 }),
    'Stopped **Derive tasks** (Opus deep) · took 1h 2m 3s · line 2 of 3 (derive-tasks)',
  );
  assert.strictEqual(endedText(chain({ recipe: 'my_*chain*' }), { end: { outcome: 'stopped' }, ended: STARTED + 34 }), 'Stopped **my\\_\\*chain\\*** (Opus deep) · took 34s');
  assert.deepStrictEqual([0, 34, 60, 754, 3600, 3723].map(shownDuration), ['0s', '34s', '1m 0s', '12m 34s', '1h 0m 0s', '1h 2m 3s']);
});

test("what is posted at a chain's end says what the run-end notification says, the questions it answered as the last run's report lists them, and for a stopped run the line it ended on", () => {
  const finished: ReportedEnd = {
    end: { outcome: 'finished' },
    notice: 'Alpha: Review requirements finished.',
    answered: [
      { title: 'Data file format', answer: 'csv' },
      { title: 'Naming', answer: 'Call it gurita.' },
    ],
    ended: STARTED + 60,
  };
  assert.strictEqual(endReportText(finished), `Alpha: Review requirements finished.\n${ANSWERED_WORD} Data file format → csv\n${ANSWERED_WORD} Naming → Call it gurita.`);
  assert.strictEqual(endReportText({ ...finished, answered: [], endedOn: 'ignored' }), 'Alpha: Review requirements finished.', 'a finished run names no line it ended on');
  const stopped: ReportedEnd = {
    end: { outcome: 'stopped', line: 2, total: 3, skill: 'derive-tasks' },
    notice: 'Alpha: Derive tasks stopped at line 2 of 3 (derive-tasks).',
    endedOn: 'No task matches the given name.',
    ended: STARTED + 60,
  };
  assert.strictEqual(endReportText(stopped), `Alpha: Derive tasks stopped at line 2 of 3 (derive-tasks).\n${ENDED_ON_WORDS} No task matches the given name.`);
  assert.strictEqual(endReportText({ ...stopped, endedOn: undefined }), 'Alpha: Derive tasks stopped at line 2 of 3 (derive-tasks).');
});

test("a finished chain posts its message once into its step's thread after the channels were kept, edits it as it passes each line and once at its end, then posts its end there, every request allowing no mention", async () => {
  const discord = new FakeDiscord();
  const seen: string[] = [];
  const reports = reporter(discord, bridgeState(), seen);
  const run = chain();
  void reports.started(run);
  void reports.progressed(run, { line: 1, total: 2, skill: 'derive-tasks' });
  void reports.progressed(run, { line: 1, total: 2, skill: 'derive-tasks' });
  void reports.progressed(run, { line: 2, total: 2 });
  await reports.ended(run, {
    end: { outcome: 'finished' },
    notice: 'Alpha: Derive tasks finished.',
    answered: [],
    ended: STARTED + 95,
  });
  assert.deepStrictEqual(seen, ['keep'], 'the channels are kept before the message is posted, and nothing is refused');
  const message = '8800000000000000001';
  assert.deepStrictEqual(discord.routes(), [
    `POST /channels/${DERIVE}/messages`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `POST /channels/${DERIVE}/messages`,
  ], 'one post, one edit per line passed, the same line twice editing nothing, one edit at the end, and the end posted');
  assert.deepStrictEqual(
    discord.sent.map((each) => each.body.content),
    [
      `Running **Derive tasks** (Opus deep) · started <t:${STARTED}:R>`,
      `Running **Derive tasks** (Opus deep) · started <t:${STARTED}:R> · line 1 of 2 (derive-tasks)`,
      `Running **Derive tasks** (Opus deep) · started <t:${STARTED}:R> · line 2 of 2`,
      'Finished **Derive tasks** (Opus deep) · took 1m 35s',
      'Alpha: Derive tasks finished.',
    ],
  );
  for (const each of discord.sent) {
    assert.deepStrictEqual(each.body.allowed_mentions, { parse: [] });
    assert.strictEqual(each.body.message_reference, undefined, 'nothing replies to a card');
  }
});

test('a stopped chain fired from a card reports beneath that card, its end naming the line it ended on, and a refused post leaves no message to edit while its end is still posted, each refusal told', async () => {
  const discord = new FakeDiscord();
  const run = chain({ recipe: 'answer-open-question', variant: undefined, stage: undefined, question: 'Data file format' });
  await reports(discord).started(run);
  await reports(discord).progressed(run, { line: 1, total: 1, skill: 'answer-open-question' });
  await reports(discord).ended(run, {
    end: { outcome: 'stopped', line: 1, total: 1, skill: 'answer-open-question' },
    notice: 'Alpha: answer-open-question stopped at line 1 of 1 (answer-open-question).',
    endedOn: '(the line printed nothing)',
    ended: STARTED + 5,
  });
  assert.deepStrictEqual(discord.routes(), [
    `POST /channels/${CARD_THREAD}/messages`,
    `PATCH /channels/${CARD_THREAD}/messages/8800000000000000001`,
    `PATCH /channels/${CARD_THREAD}/messages/8800000000000000001`,
    `POST /channels/${CARD_THREAD}/messages`,
  ]);
  assert.deepStrictEqual(
    discord.sent.map((each) => each.body.content),
    [
      `Running **answer-open-question** · started <t:${STARTED}:R>`,
      `Running **answer-open-question** · started <t:${STARTED}:R> · line 1 of 1 (answer-open-question)`,
      'Stopped **answer-open-question** · took 5s · line 1 of 1 (answer-open-question)',
      `Alpha: answer-open-question stopped at line 1 of 1 (answer-open-question).\n${ENDED_ON_WORDS} (the line printed nothing)`,
    ],
  );
  for (const each of discord.sent.filter((sent) => sent.method === 'POST')) {
    assert.deepStrictEqual(each.body.message_reference, { message_id: CARD, fail_if_not_exists: false }, 'each post replies beneath the card');
  }

  // A refused post: no edit follows, the end is still posted, and each refusal is told.
  const refusing = new FakeDiscord();
  refusing.refusals.set(`POST /channels/${FIRST_REVIEW}/messages`, 403);
  const seen: string[] = [];
  const told = reporter(refusing, bridgeState(), seen);
  const wide = chain({ recipe: 'ask-in-mission-context', variant: undefined, stage: undefined });
  await told.started(wide);
  await told.progressed(wide, { line: 1, total: 1 });
  await told.ended(wide, { end: { outcome: 'finished' }, notice: 'Alpha: ask-in-mission-context finished.', ended: STARTED + 1 });
  assert.deepStrictEqual(refusing.routes(), [`POST /channels/${FIRST_REVIEW}/messages`, `POST /channels/${FIRST_REVIEW}/messages`], 'a mission-wide action reports in the thread of the stage the mission stands at');
  assert.deepStrictEqual(seen, [
    'keep',
    `refused ${MISSION}: Discord refused to post the run ask-in-mission-context of the mission ${MISSION}: 403 Missing Permissions (50013).`,
    `refused ${MISSION}: Discord refused to post the end of the run ask-in-mission-context of the mission ${MISSION}: 403 Missing Permissions (50013).`,
  ]);
});

/** One reporter per scripted Discord, so the calls of a test reach the same reports. */
const reporters = new WeakMap<FakeDiscord, RunReports>();
function reports(discord: FakeDiscord): RunReports {
  let held = reporters.get(discord);
  if (held === undefined) {
    held = reporter(discord);
    reporters.set(discord, held);
  }
  return held;
}

test('a run whose project is no longer connected, or whose mission keeps no channel, posts nothing', async () => {
  const discord = new FakeDiscord();
  const gone = new RunReports({
    connection: () => Promise.resolve(undefined),
    keep: () => Promise.resolve(),
    refused: () => assert.fail('nothing is refused'),
  });
  const run = chain();
  await gone.started(run);
  await gone.progressed(run, { line: 1, total: 1 });
  await gone.ended(run, { end: { outcome: 'finished' }, notice: 'Alpha: Derive tasks finished.', ended: STARTED });
  const other = reporter(discord);
  const elsewhere = chain({ mission: 'pkg/mission_other/' });
  await other.started(elsewhere);
  await other.ended(elsewhere, { end: { outcome: 'finished' }, notice: 'x', ended: STARTED });
  assert.deepStrictEqual(discord.sent, []);
});
