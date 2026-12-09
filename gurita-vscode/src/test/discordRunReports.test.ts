import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import {
  ANSWERED_WORD,
  ASSIGNED_WORDS,
  BY_RESUME_WORDS,
  CHAINED_PART_WORDS,
  DERIVED_WORDS,
  ENDED_ON_WORDS,
  PAUSE_LINES,
  RunReports,
  SESSION_LIST_URL,
  SESSION_WORDS,
  assignEndedText,
  assignedText,
  assignmentText,
  chainedEndText,
  chainedEndedText,
  chainedRunningText,
  derivedText,
  endReportText,
  endedTaskText,
  endedText,
  flyingTaskText,
  handedTaskText,
  progressLine,
  readProgressLine,
  reportPlace,
  runningText,
  sessionLeftText,
  sessionLink,
  sessionText,
  sessionsLeftText,
  shownDuration,
  stoppedWhere,
  taskRunEndText,
  waitingTaskText,
} from '../discordRunReports';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BRIDGE_KEY, type BridgeState, readBridgeState } from '../discordStore';
import type { ReportedEnd, ReportedRun, ReportedTask } from '../runs';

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

test('a chain reports beneath the card it was fired from while that card is open, else in the thread of the step its recipe declares, else, declaring none, in the thread the status message links, else in its channel', () => {
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, question: 'Data file format' }), { channel: CARD_THREAD, reply: CARD }, 'an answer fired from an open card');
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, question: 'Naming' }), { channel: FIRST_REVIEW }, "a closed card's question reports as a mission-wide action");
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION, stage: 'derive' }), { channel: DERIVE }, 'a recipe declaring a step');
  assert.deepStrictEqual(reportPlace(state(), { mission: MISSION }), { channel: FIRST_REVIEW }, 'a mission-wide action, in the thread of the stage last run');
  const unstarted = bridgeState();
  unstarted.missionStages = {
    [MISSION]: { stage: 'execute', threads: { 'first-review': FIRST_REVIEW, derive: DERIVE }, numbers: { 'first-review': 1, derive: 2 }, opening: '7700000000000000009' },
  };
  assert.deepStrictEqual(
    reportPlace(readBridgeState(unstarted), { mission: MISSION }),
    { channel: DERIVE },
    'until the stage last run has its thread, a mission-wide action reports in the last made, the thread the status message links',
  );
  assert.deepStrictEqual(reportPlace(readBridgeState(unstarted), { mission: MISSION, stage: 'execute' }), { channel: CHANNEL }, 'what its missing thread would hold goes to the channel');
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

// The task run's report: the texts of its run message, its tasks' messages, the reply handing a task
// to the person, its pauses, and its end, then one run driven through the reports end to end.

const PICKED = { harness: 'claude', model: 'opus', effort: 'high', source: 'pick' };

function task(about: Partial<ReportedTask> = {}): ReportedTask {
  return { title: 'Add The Parser', started: STARTED, assignment: PICKED, ...about };
}

function taskRun(about: Partial<ReportedRun> = {}): ReportedRun {
  return { mission: MISSION, title: 'Alpha', recipe: 'Complete tasks', started: STARTED, stage: 'execute', tasks: true, ...about };
}

test("the Tasks pane's progress line counts the completed tasks against all, adds up the known times as spent, and says how many it leaves out, as the page sums them", () => {
  assert.strictEqual(progressLine(11, []), '0 of 11 done');
  assert.strictEqual(progressLine(8, [600, undefined, 3720]), '3 of 11 done · 1h 12m 0s spent · 1 untimed');
  assert.strictEqual(progressLine(1, [454, 334]), '2 of 3 done · 13m 8s spent');
  assert.strictEqual(progressLine(0, [undefined]), '1 of 1 done');
});

test("a task's message names it with its assignment as its row does, its start as Discord's relative timestamp while in flight and waiting, and the time it took once it ended, a person's resume named", () => {
  assert.strictEqual(assignmentText(PICKED), 'Claude Code · opus · high · by pick');
  assert.strictEqual(assignmentText({ harness: 'antigravity', model: 'gemini-3', effort: 'low', source: 'auto-assign' }), 'Antigravity · gemini-3 · low · by auto-assign');
  assert.strictEqual(assignmentText({ harness: 'codex', model: 'gpt-5', effort: 'medium', source: 'default' }), 'Codex · gpt-5 · medium · by default');
  assert.strictEqual(flyingTaskText(task()), `In flight: **Add The Parser** · Claude Code · opus · high · by pick · started <t:${STARTED}:R>`);
  assert.strictEqual(flyingTaskText(task({ title: 'Add *bold*', assignment: undefined })), `In flight: **Add \\*bold\\*** · started <t:${STARTED}:R>`);
  assert.strictEqual(waitingTaskText(task()), `Waiting on you: **Add The Parser** · Claude Code · opus · high · by pick · stopped, its session reopened for you · started <t:${STARTED}:R>`);
  assert.strictEqual(endedTaskText(task(), STARTED + 754, true, false), 'Completed: **Add The Parser** · Claude Code · opus · high · by pick · took 12m 34s');
  assert.strictEqual(endedTaskText(task(), STARTED + 754, true, true), `Completed: **Add The Parser** · Claude Code · opus · high · by pick · took 12m 34s · ${BY_RESUME_WORDS}`);
  assert.strictEqual(endedTaskText(task(), STARTED + 34, false, true), 'Stopped: **Add The Parser** · Claude Code · opus · high · by pick · took 34s', 'a task left without its commit is stopped, whoever had it');
});

test('the reply handing a task to the person mentions every listed user, says it stopped and waits, with the line its session ended on, and for Antigravity and Codex that its session waits at the machine', () => {
  const users = ['3300000000000000003', '3300000000000000004'];
  assert.strictEqual(
    handedTaskText({ title: 'Add The Parser', harness: 'claude', endedOn: 'No task matches the given name.' }, users),
    '<@3300000000000000003> <@3300000000000000004> **Add The Parser** stopped and waits on you: its session was reopened for you.\nIts session ended on: No task matches the given name.',
  );
  assert.strictEqual(
    handedTaskText({ title: 'Add The Parser', harness: 'antigravity' }, users.slice(0, 1)),
    "<@3300000000000000003> **Add The Parser** stopped and waits on you: its session was reopened for you.\nIts session waits at the machine: a session on Antigravity is reached only in the run's terminal there.",
  );
  assert.strictEqual(
    handedTaskText({ title: 'Add The Parser', harness: 'codex', endedOn: 'Task session ended early, its shell exiting with status 130' }, []),
    "**Add The Parser** stopped and waits on you: its session was reopened for you.\nIts session ended on: Task session ended early, its shell exiting with status 130\nIts session waits at the machine: a session on Codex is reached only in the run's terminal there.",
  );
});

test("a task run's end says where it stopped: no task remaining, at the task it stopped at with its line, before the task a pause stopped it at, or before the task it stopped ahead of", () => {
  const end = (about: Partial<ReportedEnd>): ReportedEnd => ({ end: { outcome: 'stopped' }, notice: 'Alpha: Complete tasks stopped.', ended: STARTED + 3723, ...about });
  assert.strictEqual(stoppedWhere(end({ end: { outcome: 'finished' }, taskRun: { paused: false, remaining: [] } }), 'A', true), 'No task remains.');
  assert.strictEqual(stoppedWhere(end({ endedOn: 'x', taskRun: { paused: false, remaining: ['A', 'B'] } }), 'A', false), 'Stopped at **A**.');
  assert.strictEqual(stoppedWhere(end({ taskRun: { paused: true, remaining: ['B'] } }), 'A', true), 'Paused on request before **B**.');
  assert.strictEqual(stoppedWhere(end({ taskRun: { paused: false, remaining: ['B'] } }), 'A', true), 'Stopped before **B**.', 'a task with no assignment');
  assert.strictEqual(stoppedWhere(end({ endedOn: 'x', taskRun: { paused: false } }), 'A', false), 'Stopped at **A**.', 'the task in flight where the list was not read');
  assert.strictEqual(stoppedWhere(end({ taskRun: { paused: false } }), 'A', true), undefined);
  assert.strictEqual(
    taskRunEndText(taskRun(), end({ endedOn: 'No task matches the given name.', taskRun: { paused: false, remaining: ['A'] } }), 2, 'Stopped at **A**.'),
    'Alpha: Complete tasks stopped.\nTasks completed: 2 · the run took 1h 2m 3s\nStopped at **A**.\nRun ended on: No task matches the given name.',
  );
  assert.strictEqual(
    taskRunEndText(taskRun(), end({ end: { outcome: 'finished' }, notice: 'Alpha: Complete tasks finished.', ended: STARTED + 60 }), 3, 'No task remains.'),
    'Alpha: Complete tasks finished.\nTasks completed: 3 · the run took 1m 0s\nNo task remains.',
  );
});

test("a task run reports in the Execute tasks thread: its message with the progress line, one message per task edited at its end, the reply handing a task to the person mentioning the listed users, each pause, and its end", async () => {
  const discord = new FakeDiscord();
  const EXECUTE = '6600000000000000005';
  const stored = { ...bridgeState(), actingUsers: ['3300000000000000003', '3300000000000000004'], missionStages: { [MISSION]: { stage: 'execute', threads: { execute: EXECUTE } } } };
  const workspaceState = new Map<string, unknown>([[BRIDGE_KEY, stored]]);
  const storage = {
    get: <T>(key: string, fallback?: T) => (workspaceState.has(key) ? workspaceState.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (workspaceState.set(key, value), Promise.resolve()),
  };
  const lines = ['0 of 2 done', '1 of 2 done · 11m 34s spent', '2 of 2 done · 12m 34s spent'];
  let line = lines[0];
  const seen: string[] = [];
  const told = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request: discord.request }), workspaceState: storage as never }),
    keep: () => Promise.resolve(),
    refused: (mission, text) => void seen.push(`refused ${mission}: ${text}`),
    progress: () => Promise.resolve(line),
  });
  const run = taskRun();
  await told.started(run);
  await told.taskStarted(run, task({ started: STARTED + 1 }));
  await told.taskReopened(run, { title: 'Add The Parser', harness: 'claude', endedOn: 'No task matches the given name.' });
  line = lines[1];
  await told.taskStarted(run, task({ title: 'Write The Docs', started: STARTED + 695, assignment: { harness: 'codex', model: 'gpt-5', effort: 'medium', source: 'default' } }));
  await told.taskStarted(run, task({ title: 'Write The Docs', started: STARTED + 695 }));
  await told.pauseChanged(run, true);
  await told.pauseChanged(run, false);
  line = lines[2];
  await told.ended(run, { end: { outcome: 'finished' }, notice: 'Alpha: Complete tasks finished.', ended: STARTED + 755, taskRun: { paused: false, remaining: [] } });
  const run1 = '8800000000000000001';
  const parser = '8800000000000000002';
  const docs = '8800000000000000004';
  assert.deepStrictEqual(discord.routes(), [
    `POST /channels/${EXECUTE}/messages`,
    `POST /channels/${EXECUTE}/messages`,
    `PATCH /channels/${EXECUTE}/messages/${parser}`,
    `POST /channels/${EXECUTE}/messages`,
    `PATCH /channels/${EXECUTE}/messages/${parser}`,
    `PATCH /channels/${EXECUTE}/messages/${run1}`,
    `POST /channels/${EXECUTE}/messages`,
    `POST /channels/${EXECUTE}/messages`,
    `POST /channels/${EXECUTE}/messages`,
    `PATCH /channels/${EXECUTE}/messages/${docs}`,
    `PATCH /channels/${EXECUTE}/messages/${run1}`,
    `POST /channels/${EXECUTE}/messages`,
  ], 'a task named again posts nothing');
  assert.deepStrictEqual(discord.sent.map((each) => each.body.content), [
    `Running **Complete tasks** · started <t:${STARTED}:R> · 0 of 2 done`,
    `In flight: **Add The Parser** · Claude Code · opus · high · by pick · started <t:${STARTED + 1}:R>`,
    `Waiting on you: **Add The Parser** · Claude Code · opus · high · by pick · stopped, its session reopened for you · started <t:${STARTED + 1}:R>`,
    '<@3300000000000000003> <@3300000000000000004> **Add The Parser** stopped and waits on you: its session was reopened for you.\nIts session ended on: No task matches the given name.',
    `Completed: **Add The Parser** · Claude Code · opus · high · by pick · took 11m 34s · ${BY_RESUME_WORDS}`,
    `Running **Complete tasks** · started <t:${STARTED}:R> · 1 of 2 done · 11m 34s spent`,
    `In flight: **Write The Docs** · Codex · gpt-5 · medium · by default · started <t:${STARTED + 695}:R>`,
    PAUSE_LINES.requested,
    PAUSE_LINES.withdrawn,
    'Completed: **Write The Docs** · Codex · gpt-5 · medium · by default · took 1m 0s',
    'Finished **Complete tasks** · took 12m 35s · 2 of 2 done · 12m 34s spent',
    'Alpha: Complete tasks finished.\nTasks completed: 2 · the run took 12m 35s\nNo task remains.',
  ]);
  const handed = discord.sent[3].body;
  assert.deepStrictEqual(handed.allowed_mentions, { parse: [], users: ['3300000000000000003', '3300000000000000004'] }, 'the listed users alone are mentioned');
  assert.deepStrictEqual(handed.message_reference, { message_id: parser, fail_if_not_exists: false }, "a reply to the task's message");
  assert.ok(
    discord.sent.filter((_, index) => index !== 3).every((each) => JSON.stringify(each.body.allowed_mentions) === '{"parse":[]}'),
    'every other post and edit mentions no one',
  );
  assert.deepStrictEqual(seen.length, 0);

  // A run stopped at a task whose session was left without its commit, and a refused task post.
  const stopping = new FakeDiscord();
  const quiet = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request: stopping.request }), workspaceState: storage as never }),
    keep: () => Promise.resolve(),
    refused: (mission, text) => void seen.push(`refused ${mission}: ${text}`),
  });
  const halted = taskRun({ variant: 'default' });
  await quiet.started(halted);
  stopping.refusals.set(`POST /channels/${EXECUTE}/messages`, 403);
  await quiet.taskStarted(halted, task({ title: 'Ship', started: STARTED + 5, assignment: { harness: 'antigravity', model: 'gemini-3', effort: 'low', source: 'auto-assign' } }));
  stopping.refusals.clear();
  await quiet.taskReopened(halted, { title: 'Ship', harness: 'antigravity' });
  await quiet.ended(halted, { end: { outcome: 'stopped' }, notice: 'Alpha: Complete tasks stopped.', endedOn: 'Task session ended on: (no line)', ended: STARTED + 65, taskRun: { paused: false, remaining: ['Ship'] } });
  assert.deepStrictEqual(stopping.sent.map((each) => each.body.content), [
    `Running **Complete tasks** (default) · started <t:${STARTED}:R>`,
    `In flight: **Ship** · Antigravity · gemini-3 · low · by auto-assign · started <t:${STARTED + 5}:R>`,
    "<@3300000000000000003> <@3300000000000000004> **Ship** stopped and waits on you: its session was reopened for you.\nIts session waits at the machine: a session on Antigravity is reached only in the run's terminal there.",
    'Stopped **Complete tasks** (default) · took 1m 5s',
    'Alpha: Complete tasks stopped.\nTasks completed: 0 · the run took 1m 5s\nStopped at **Ship**.\nRun ended on: Task session ended on: (no line)',
  ], 'a refused task post leaves nothing to edit, its hand-over posted with no reply');
  assert.deepStrictEqual(seen, [`refused ${MISSION}: Discord refused to post the task Ship of the mission ${MISSION}: 403 Missing Permissions (50013).`]);
});

test("the progress line is read from the mission's completed tasks and their times, as the missions tool prints them, against its task list, and none where either cannot be read", async () => {
  const MISSIONS_TOOL = path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py');
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-progress-')));
  const git = (...args: string[]): void => void execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, stdio: 'ignore' });
  const list = (...titles: string[]): void =>
    fs.writeFileSync(path.join(root, MISSION, 'TASKS_TODO.md'), `# TASKS TODO\n\n${titles.map((title) => `## ${title}\n\nA brief.\n\n---\n\n`).join('')}`);
  try {
    git('init', '-q');
    fs.mkdirSync(path.join(root, MISSION), { recursive: true });
    fs.writeFileSync(path.join(root, MISSION, 'requirements.md'), '# Alpha\n\n## Goal\n\nA goal.\n');
    fs.writeFileSync(path.join(root, MISSION, 'open_questions.xml'), '<open-questions/>\n');
    list();
    git('add', '-A');
    git('commit', '-q', '-m', `Mission-definition: ${MISSION}`);
    list('First', 'Second', 'Third');
    git('add', '-A');
    git('commit', '-q', '-m', 'Task-derivation: three');
    assert.strictEqual(await readProgressLine(root, MISSIONS_TOOL, MISSION), '0 of 3 done');
    list('Second', 'Third');
    git('add', '-A');
    git('commit', '-q', '-m', 'Task-completion: First\n\n- A criterion\n\nGurita-Duration: 754s');
    assert.strictEqual(await readProgressLine(root, MISSIONS_TOOL, MISSION), '1 of 3 done · 12m 34s spent');
    list('Third');
    git('add', '-A');
    git('commit', '-q', '-m', 'Task-completion: Second\n\n- A criterion');
    assert.strictEqual(await readProgressLine(root, MISSIONS_TOOL, MISSION), '2 of 3 done · 12m 34s spent · 1 untimed');
    fs.writeFileSync(path.join(root, MISSION, 'TASKS_TODO.md'), '<<<<<<< ours\n');
    assert.strictEqual(await readProgressLine(root, MISSIONS_TOOL, MISSION), undefined, 'a task list that cannot be read');
    list('Third');
    assert.strictEqual(await readProgressLine(root, MISSIONS_TOOL, 'pkg/mission_typo/'), undefined, 'completed tasks that cannot be read');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/** What an Auto-assign run that took two tasks and left one gave. */
const ASSIGNED = {
  taken: [
    { title: 'Add The Parser', harness: 'claude', model: 'opus', effort: 'high' },
    { title: 'Write The Docs', harness: 'codex', model: 'gpt-5', effort: 'medium' },
  ],
  left: [{ title: 'Ship It', reason: 'the guideline names no harness for a release' }],
};

test('the derived task list names each task by title, numbered in its order, and says so where the list holds none', () => {
  assert.strictEqual(derivedText(['Add The Parser', 'Write *The* Docs']), `${DERIVED_WORDS.list} 2\n1. **Add The Parser**\n2. **Write \\*The\\* Docs**`);
  assert.strictEqual(derivedText([]), DERIVED_WORDS.none);
});

test("what Auto-assign assigned names each task it took with its harness, model, and effort, each task it left with its reason, why it took nothing, or that it was skipped", () => {
  assert.strictEqual(
    assignedText(ASSIGNED),
    [
      `${ASSIGNED_WORDS.took} 2 of 3 tasks`,
      '- **Add The Parser** · Claude Code · opus · high',
      '- **Write The Docs** · Codex · gpt-5 · medium',
      ASSIGNED_WORDS.left,
      '- **Ship It**: the guideline names no harness for a release',
    ].join('\n'),
  );
  const cause = 'its line failed: exit status 1';
  assert.strictEqual(
    assignedText({ taken: [], left: [{ title: 'Ship It', reason: cause }], failure: cause }),
    `${ASSIGNED_WORDS.took} 0 of 1 task\n${ASSIGNED_WORDS.nothing} ${cause}\n${ASSIGNED_WORDS.left}\n- **Ship It**`,
    'a reason only repeating why it took nothing is left out',
  );
  assert.strictEqual(
    assignedText({ taken: [], left: [], skipped: 'The Auto-assign step was skipped because no task_assignment_guideline.md stands in the project root.' }),
    'The Auto-assign step was skipped because no task\\_assignment\\_guideline.md stands in the project root.',
  );
  const run = chain({ recipe: 'Auto-assign', variant: undefined, assign: true });
  assert.strictEqual(
    assignEndedText(run, { end: { outcome: 'stopped' }, notice: 'Alpha: Auto-assign stopped.', ended: STARTED + 34, assigned: ASSIGNED }),
    `Stopped **Auto-assign** · took 34s\n${assignedText(ASSIGNED)}`,
  );
  assert.strictEqual(assignEndedText(run, { end: { outcome: 'stopped' }, notice: 'Alpha: Auto-assign stopped.', ended: STARTED + 34 }), 'Stopped **Auto-assign** · took 34s', 'nothing told, nothing said');
});

test("Derive and complete tasks' message names its part past its chain, its task in flight and progress line in its task run, and its end the part it ended in; its one report says what each part it reached gave", () => {
  const run = chain({ recipe: 'Derive and complete tasks', variant: 'default', chained: true });
  const head = `Running **Derive and complete tasks** (default) · started <t:${STARTED}:R>`;
  assert.strictEqual(chainedRunningText(run, 'assign'), `${head} · ${CHAINED_PART_WORDS.assignStep}`);
  assert.strictEqual(chainedRunningText(run, 'tasks', undefined, '0 of 2 done'), `${head} · task run · 0 of 2 done`);
  assert.strictEqual(chainedRunningText(run, 'tasks', 'Add The Parser', '1 of 2 done · 34s spent'), `${head} · task run on **Add The Parser** · 1 of 2 done · 34s spent`);

  const titles = ['Add The Parser', 'Write The Docs', 'Ship It'];
  const finished: ReportedEnd = {
    end: { outcome: 'finished' },
    notice: 'Alpha: Derive and complete tasks finished.',
    ended: STARTED + 3723,
    part: 'tasks',
    derived: titles,
    assigned: ASSIGNED,
    taskRun: { paused: false, remaining: [] },
  };
  assert.strictEqual(chainedEndedText(run, finished, '3 of 3 done'), 'Finished **Derive and complete tasks** (default) · took 1h 2m 3s · 3 of 3 done');
  assert.strictEqual(
    chainedEndText(run, finished, 3, 'No task remains.'),
    ['Alpha: Derive and complete tasks finished.', derivedText(titles), assignedText(ASSIGNED), 'Tasks completed: 3 · the run took 1h 2m 3s', 'No task remains.'].join('\n'),
  );

  const inChain: ReportedEnd = {
    end: { outcome: 'stopped', line: 2, total: 2, skill: 'derive-tasks' },
    notice: 'Alpha: Derive and complete tasks stopped at line 2 of 2 (derive-tasks).',
    ended: STARTED + 60,
    part: 'chain',
    derived: [],
    endedOn: '(the line printed nothing)',
  };
  assert.strictEqual(chainedEndedText(run, inChain), 'Stopped **Derive and complete tasks** (default) · took 1m 0s · line 2 of 2 (derive-tasks)');
  assert.strictEqual(
    chainedEndText(run, inChain, 0, undefined),
    [inChain.notice, CHAINED_PART_WORDS.chainStopped, `${ENDED_ON_WORDS} (the line printed nothing)`].join('\n'),
    'a stopped chain derived nothing to list',
  );

  const cause = 'its line failed: exit status 1';
  const atAssign: ReportedEnd = {
    end: { outcome: 'stopped' },
    notice: 'Alpha: Derive and complete tasks stopped.',
    ended: STARTED + 90,
    part: 'assign',
    derived: titles,
    assigned: { taken: [], left: titles.map((title) => ({ title, reason: cause })), failure: cause },
  };
  assert.strictEqual(chainedEndedText(run, atAssign), `Stopped **Derive and complete tasks** (default) · took 1m 30s · ${CHAINED_PART_WORDS.assignStep}`);
  assert.strictEqual(chainedEndText(run, atAssign, 0, undefined), [atAssign.notice, derivedText(titles), assignedText(atAssign.assigned as never), CHAINED_PART_WORDS.assignEnded].join('\n'));

  const inTasks: ReportedEnd = {
    end: { outcome: 'stopped' },
    notice: 'Alpha: Derive and complete tasks stopped.',
    ended: STARTED + 754,
    part: 'tasks',
    derived: titles,
    assigned: ASSIGNED,
    endedOn: 'Task session ended on: (no fixed line)',
    taskRun: { paused: false, remaining: ['Write The Docs', 'Ship It'] },
  };
  assert.strictEqual(
    chainedEndText(run, inTasks, 1, 'Stopped at **Write The Docs**.'),
    [inTasks.notice, derivedText(titles), assignedText(ASSIGNED), 'Tasks completed: 1 · the run took 12m 34s', 'Stopped at **Write The Docs**.', `${ENDED_ON_WORDS} Task session ended on: (no fixed line)`].join('\n'),
  );
});

test('a finished Derive tasks run follows its end in its thread with the derived task list, while a stopped one posts none', async () => {
  const discord = new FakeDiscord();
  const reports = reporter(discord);
  const run = chain();
  await reports.started(run);
  await reports.ended(run, { end: { outcome: 'finished' }, notice: 'Alpha: Derive tasks finished.', answered: [], ended: STARTED + 754, derived: ['Add The Parser', 'Ship It'] });
  assert.deepStrictEqual(discord.routes(), [
    `POST /channels/${DERIVE}/messages`,
    `PATCH /channels/${DERIVE}/messages/8800000000000000001`,
    `POST /channels/${DERIVE}/messages`,
    `POST /channels/${DERIVE}/messages`,
  ]);
  assert.strictEqual(discord.sent[2].body.content, 'Alpha: Derive tasks finished.');
  assert.strictEqual(discord.sent[3].body.content, `${DERIVED_WORDS.list} 2\n1. **Add The Parser**\n2. **Ship It**`);
  assert.deepStrictEqual(discord.sent[3].body.allowed_mentions, { parse: [] });

  const stopped = new FakeDiscord();
  const again = reporter(stopped);
  const other = chain();
  await again.started(other);
  await again.ended(other, { end: { outcome: 'stopped', line: 2, total: 2, skill: 'derive-tasks' }, notice: 'Alpha: Derive tasks stopped.', ended: STARTED + 5, derived: [] });
  assert.strictEqual(stopped.sent.length, 3, 'its message, its edit, and its end, no list');
});

test('an Auto-assign run reports in the Derive tasks thread as one message, edited at its end to what it took and left, continued only where it passes one message, and posted whole where its message was refused', async () => {
  const discord = new FakeDiscord();
  const seen: string[] = [];
  const reports = reporter(discord, bridgeState(), seen);
  const run = chain({ recipe: 'Auto-assign', variant: undefined, assign: true });
  await reports.started(run);
  await reports.ended(run, { end: { outcome: 'stopped' }, notice: 'Alpha: Auto-assign stopped.', ended: STARTED + 34, assigned: ASSIGNED });
  assert.deepStrictEqual(discord.routes(), [`POST /channels/${DERIVE}/messages`, `PATCH /channels/${DERIVE}/messages/8800000000000000001`]);
  assert.strictEqual(discord.sent[0].body.content, `Running **Auto-assign** · started <t:${STARTED}:R>`);
  assert.strictEqual(discord.sent[1].body.content, `Stopped **Auto-assign** · took 34s\n${assignedText(ASSIGNED)}`);
  assert.deepStrictEqual(seen, ['keep']);

  const long = new FakeDiscord();
  const many = reporter(long);
  const taken = Array.from({ length: 60 }, (_, index) => ({ title: `A task with a long enough title, number ${index + 1}`, harness: 'claude', model: 'opus', effort: 'high' }));
  await many.started(run);
  await many.ended(run, { end: { outcome: 'finished' }, notice: 'Alpha: Auto-assign finished.', ended: STARTED + 34, assigned: { taken, left: [] } });
  assert.deepStrictEqual(long.routes().slice(0, 2), [`POST /channels/${DERIVE}/messages`, `PATCH /channels/${DERIVE}/messages/8800000000000000001`]);
  assert.ok(long.sent.length > 2 && long.routes().slice(2).every((route) => route === `POST /channels/${DERIVE}/messages`), 'the rest continued in further messages');
  assert.ok(long.sent.every((each) => [...(each.body.content as string)].length <= 2000));
  assert.ok((long.sent.slice(1).map((each) => each.body.content as string).join('\n')).includes('number 60**'), 'every task named');

  const refused = new FakeDiscord();
  refused.refusals.set(`POST /channels/${DERIVE}/messages`, 403);
  const told: string[] = [];
  const blocked = reporter(refused, bridgeState(), told);
  await blocked.started(run);
  refused.refusals.clear();
  await blocked.ended(run, { end: { outcome: 'stopped' }, notice: 'Alpha: Auto-assign stopped.', ended: STARTED + 34, assigned: ASSIGNED });
  assert.deepStrictEqual(refused.routes(), [`POST /channels/${DERIVE}/messages`, `POST /channels/${DERIVE}/messages`]);
  assert.strictEqual(refused.sent[1].body.content, `Stopped **Auto-assign** · took 34s\n${assignedText(ASSIGNED)}`);
  assert.strictEqual(told.filter((each) => each.startsWith('refused')).length, 1);
});

test('Derive and complete tasks reports in the Derive tasks thread as one message under its own name through its chain, its Auto-assign step, and its task run, posting only the hand-over of a task and its one end report', async () => {
  const discord = new FakeDiscord();
  const stored = bridgeState();
  let progress = '0 of 2 done';
  const workspaceState = new Map<string, unknown>([[BRIDGE_KEY, stored]]);
  const storage = {
    get: <T>(key: string, fallback?: T) => (workspaceState.has(key) ? workspaceState.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (workspaceState.set(key, value), Promise.resolve()),
  };
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request: discord.request }), workspaceState: storage as never }),
    keep: () => Promise.resolve(),
    refused: (_mission, text) => assert.fail(text),
    progress: () => Promise.resolve(progress),
  });
  const run = chain({ recipe: 'Derive and complete tasks', variant: 'default', chained: true });
  const head = `Running **Derive and complete tasks** (default) · started <t:${STARTED}:R>`;
  await reports.started(run);
  await reports.progressed(run, { line: 2, total: 2, skill: 'derive-tasks' });
  await reports.partStarted(run, 'assign');
  await reports.partStarted(run, 'tasks');
  await reports.taskStarted(run, { title: 'Add The Parser', started: STARTED + 100, assignment: { harness: 'claude', model: 'opus', effort: 'high', source: 'auto-assign' } });
  await reports.taskReopened(run, { title: 'Add The Parser', harness: 'claude' });
  await reports.pauseChanged(run, true);
  progress = '1 of 2 done · 2m 0s spent';
  await reports.taskStarted(run, { title: 'Ship It', started: STARTED + 220 });
  progress = '2 of 2 done · 3m 0s spent';
  await reports.ended(run, {
    end: { outcome: 'finished' },
    notice: 'Alpha: Derive and complete tasks finished.',
    ended: STARTED + 300,
    part: 'tasks',
    derived: ['Add The Parser', 'Ship It'],
    assigned: { taken: [ASSIGNED.taken[0]], left: [{ title: 'Ship It', reason: 'no harness fits' }] },
    taskRun: { paused: true, remaining: [] },
  });
  const message = '8800000000000000001';
  assert.deepStrictEqual(discord.routes(), [
    `POST /channels/${DERIVE}/messages`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `POST /channels/${DERIVE}/messages`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `PATCH /channels/${DERIVE}/messages/${message}`,
    `POST /channels/${DERIVE}/messages`,
  ]);
  assert.deepStrictEqual(discord.sent.map((each) => each.body.content), [
    head,
    `${head} · line 2 of 2 (derive-tasks)`,
    `${head} · Auto-assign step`,
    `${head} · task run · 0 of 2 done`,
    `${head} · task run on **Add The Parser** · 0 of 2 done`,
    '<@3300000000000000003> **Add The Parser** stopped and waits on you: its session was reopened for you.',
    `${head} · task run on **Ship It** · 1 of 2 done · 2m 0s spent`,
    'Finished **Derive and complete tasks** (default) · took 5m 0s · 2 of 2 done · 3m 0s spent',
    [
      'Alpha: Derive and complete tasks finished.',
      `${DERIVED_WORDS.list} 2\n1. **Add The Parser**\n2. **Ship It**`,
      `${ASSIGNED_WORDS.took} 1 of 2 tasks\n- **Add The Parser** · Claude Code · opus · high\n${ASSIGNED_WORDS.left}\n- **Ship It**: no harness fits`,
      'Tasks completed: 2 · the run took 5m 0s',
      'No task remains.',
    ].join('\n'),
  ]);
  assert.strictEqual(discord.sent[5].body.message_reference.message_id, message, "the hand-over replies to the run's message");
  assert.deepStrictEqual(discord.sent[5].body.allowed_mentions, { parse: [], users: ['3300000000000000003'] });
  assert.ok(discord.sent.filter((_, index) => index !== 5).every((each) => JSON.stringify(each.body.allowed_mentions) === '{"parse":[]}'));
});

test("a session's message carries its name and the session list's link, the link composed from its id once known, and the listed users' mentions where given; left, it keeps only its name", () => {
  const session = { name: 'Alpha · Review requirements', closing: true };
  assert.strictEqual(SESSION_LIST_URL, 'https://claude.ai/code');
  assert.strictEqual(sessionLink('session_01AbC'), 'https://claude.ai/code/session_01AbC', 'the id stands after /code/');
  assert.strictEqual(sessionLink('a/b?c'), 'https://claude.ai/code/a%2Fb%3Fc', 'an id is carried as one path part');
  assert.strictEqual(
    sessionText(session, ['1', '2']),
    '<@1> <@2> The session **Alpha · Review requirements** is open for Remote Control: find it under its name in the session list, <https://claude.ai/code>.',
  );
  assert.strictEqual(
    sessionText(session, [], 'session_01AbC'),
    'The session **Alpha · Review requirements** is open for Remote Control: open it at <https://claude.ai/code/session_01AbC>, or find it under its name in the session list, <https://claude.ai/code>.',
  );
  const task = { name: 'Alpha · Complete tasks', closing: false, task: 'Add *The* Parser' };
  assert.match(sessionText(task, []), /^The session \*\*Alpha · Complete tasks\*\* of the task \*\*Add \\\*The\\\* Parser\*\* is open/, "the task's title escaped");
  assert.strictEqual(sessionLeftText(session), `The session **Alpha · Review requirements** ${SESSION_WORDS.left}`);
  assert.doesNotMatch(sessionLeftText(session), /claude\.ai/, 'left, the links are taken away');
});

test('what a run posts of the sessions it left says each was left and the commits it made, that it changed nothing, or, unread, neither', () => {
  const first = { name: 'Alpha · Complete tasks', closing: false, task: 'Add The Parser' };
  const second = { name: 'Alpha · Complete tasks', closing: false, task: 'Write The Docs' };
  assert.strictEqual(
    sessionsLeftText([
      { session: first, changed: ['Task-completion: Add The Parser', 'Fix *this*'] },
      { session: second, changed: [] },
      { session: { name: 'Alpha · Discuss', closing: true } },
    ]),
    [
      'The session **Alpha · Complete tasks** of the task **Add The Parser** was left.',
      'What it changed:',
      '- Task-completion: Add The Parser',
      '- Fix \\*this\\*',
      'The session **Alpha · Complete tasks** of the task **Write The Docs** was left.',
      'It changed nothing.',
      'The session **Alpha · Discuss** was left.',
    ].join('\n'),
  );
});

test("a chain's message deleted in Discord is posted anew where the run reports when its edit is answered 404, and edited under its new id from then on, nothing refused", async () => {
  const discord = new FakeDiscord();
  const seen: string[] = [];
  const reports = reporter(discord, bridgeState(), seen);
  const run = chain();
  await reports.started(run);
  const first = '8800000000000000001';
  discord.refusals.set(`PATCH /channels/${DERIVE}/messages/${first}`, 404);
  await reports.progressed(run, { line: 1, total: 2, skill: 'derive-tasks' });
  const again = '8800000000000000002';
  await reports.progressed(run, { line: 2, total: 2 });
  assert.deepStrictEqual(discord.routes(), [
    `POST /channels/${DERIVE}/messages`,
    `PATCH /channels/${DERIVE}/messages/${first}`,
    `POST /channels/${DERIVE}/messages`,
    `PATCH /channels/${DERIVE}/messages/${again}`,
  ]);
  assert.strictEqual(discord.sent[2].body.content, runningText(run, { line: 1, total: 2, skill: 'derive-tasks' }), 'posted anew with what the edit was to show');
  assert.deepStrictEqual(seen, ['keep'], 'nothing is refused');
});

test("a thread deleted in Discord that a run's post is answered 404 in is forgotten, the mission channels kept to make it again, and the post sent where the run reports then", async () => {
  const discord = new FakeDiscord();
  const stored = new Map<string, unknown>([[BRIDGE_KEY, bridgeState()]]);
  const storage = {
    get: <T>(key: string, fallback?: T) => (stored.has(key) ? stored.get(key) : fallback) as T,
    update: (key: string, value: unknown) => (stored.set(key, value), Promise.resolve()),
  };
  const REMADE = '6600000000000000009';
  const seen: string[] = [];
  const reports = new RunReports({
    connection: () => Promise.resolve({ rest: new DiscordRest({ token: 'bot-token', request: discord.request }), workspaceState: storage as never }),
    keep: async () => {
      seen.push('keep');
      const now = readBridgeState(stored.get(BRIDGE_KEY));
      const stages = now.missionStages?.[MISSION];
      if (stages !== undefined && stages.threads.derive === undefined) {
        stored.set(BRIDGE_KEY, { ...now, missionStages: { [MISSION]: { ...stages, threads: { ...stages.threads, derive: REMADE } } } });
      }
    },
    refused: (mission, text) => void seen.push(`refused ${mission}: ${text}`),
  });
  discord.refusals.set(`POST /channels/${DERIVE}/messages`, 404);
  const run = chain();
  await reports.started(run);
  await reports.progressed(run, { line: 1, total: 2 });
  assert.deepStrictEqual(discord.routes(), [
    `POST /channels/${DERIVE}/messages`,
    `POST /channels/${REMADE}/messages`,
    `PATCH /channels/${REMADE}/messages/8800000000000000001`,
  ]);
  assert.deepStrictEqual(seen, ['keep', 'keep'], 'the channels are kept at the start and again to make the thread, nothing refused');
  assert.strictEqual(readBridgeState(stored.get(BRIDGE_KEY)).missionStages?.[MISSION].threads.derive, REMADE, 'the gone thread is forgotten for the one made again');
});
