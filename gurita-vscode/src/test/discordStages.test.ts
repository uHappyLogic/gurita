import { type TestContext, test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { MissionChannelKeeper } from '../discordChannels';
import { type MissionFace, statusText } from '../discordMessages';
import {
  ARCHIVED_THREAD,
  PUBLIC_THREAD,
  RENAME_LIMIT,
  RENAME_WINDOW_MS,
  STAGE_MARKS,
  STAGE_STEPS,
  type StageRun,
  THREAD_ARCHIVE_MINUTES,
  movedBackLine,
  movedLine,
  roundLine,
  stageLinkLine,
  stageName,
  stageThreadName,
  standingLine,
} from '../discordStages';
import { BRIDGE_KEY, disconnect, forgetMissionChannel, readBridgeState, rememberIds, rememberMissionStages, storedBridgeState } from '../discordStore';
import type { LiveMission } from '../live';
import type { MissionDocuments } from '../documents';
import { STEP_FULL_NAMES, missionRow } from '../missionRows';
import type { WorkflowStep } from '../workflow';

// The threads of a mission's channel, one per stage a run was started for, against a scripted
// Discord: a fake request function holds one server's channels and the threads started from their
// messages, each one's messages in the order posted, answers the keeping's requests from them, and
// records every request with its body, so a test pins the threads made, the lines posted into the
// channel's timeline and into a thread, the threads renamed with their marks, and the status
// message's link, in order. A thread can be archived, and refuses a change that leaves it so as
// Discord does. A test scripts a refusal for any one request. `Date` is mocked, and each keeping a
// test makes moves it on by Discord's rename window unless the test moves it itself, so only the
// test of that window meets it. No network connection is opened.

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
}

interface Thread {
  id: string;
  parent: string;
  name: string;
  type: number;
  autoArchive: number;
  archived?: boolean;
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

  routes(): string[] {
    return this.writes().map(({ method, route }) => `${method} ${route}`);
  }

  /** The content of each message standing in the channel or thread, in order. */
  timeline(channel: string): string[] {
    return (this.messages.get(channel) ?? []).map((each) => each.content);
  }

  /** The threads made, in the order made. */
  threadList(): Thread[] {
    return [...this.threads.values()];
  }

  /** The thread named `name`. */
  thread(name: string): Thread {
    const found = this.threadList().find((each) => each.name === name);
    assert.ok(found !== undefined, `a thread named ${name} stands`);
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
      assert.deepStrictEqual(body.allowed_mentions, { parse: [] }, 'no post allows a mention');
      const message: Message = { id: (this.next++).toString(), content: body.content };
      channel.push(message);
      return [200, message];
    }
    match = /^\/channels\/(\d+)\/messages\/(\d+)\/threads$/.exec(route);
    if (match && method === 'POST') {
      assert.ok(!this.threads.has(match[1]), 'a thread is started from a message of a channel, never of a thread');
      if (!(this.messages.get(match[1]) ?? []).some((each) => each.id === match![2])) {
        return [404, { message: 'Unknown Message', code: 10008 }];
      }
      assert.ok(!this.threads.has(match[2]), 'a message starts one thread at most');
      const thread: Thread = { id: match[2], parent: match[1], name: body.name, type: PUBLIC_THREAD, autoArchive: body.auto_archive_duration };
      this.threads.set(thread.id, thread);
      this.messages.set(thread.id, []);
      return [201, { id: thread.id, type: PUBLIC_THREAD, parent_id: match[1], name: body.name }];
    }
    match = /^\/channels\/(\d+)\/messages\/(\d+)$/.exec(route);
    if (match && method === 'PATCH') {
      const message = (this.messages.get(match[1]) ?? []).find((each) => each.id === match![2]);
      if (message === undefined) {
        return [404, { message: 'Unknown Message', code: 10008 }];
      }
      message.content = body.content;
      return [200, message];
    }
    match = /^\/channels\/(\d+)\/messages\/pins\/(\d+)$/.exec(route);
    if (match && method === 'PUT') {
      return [204, undefined];
    }
    match = /^\/channels\/(\d+)$/.exec(route);
    if (match && method === 'PATCH') {
      const thread = this.threads.get(match[1]);
      if (thread === undefined) {
        return [404, { message: 'Unknown Channel', code: 10003 }];
      }
      if (thread.archived === true && body.archived !== false) {
        return [400, { message: 'Thread is archived', code: ARCHIVED_THREAD }];
      }
      if (body.name !== undefined) {
        thread.name = body.name;
      }
      if (body.archived !== undefined) {
        thread.archived = body.archived;
      }
      return [200, { id: thread.id, type: PUBLIC_THREAD, name: thread.name, thread_metadata: { archived: thread.archived === true } }];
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

async function connectedStorage(): Promise<ReturnType<typeof storage>> {
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, categoryName: 'Gurita', actingUsers: [] });
  await rememberIds(workspaceState, { categoryId: CATEGORY });
  return workspaceState;
}

const BRIDGE: LiveMission = { path: 'gurita-vscode/mission_discord-bridge/', state: 'started', title: 'Discord bridge' };
const GOAL = 'Build the Discord bridge.';

function documents(): MissionDocuments {
  return {
    introduction: { state: 'read', title: BRIDGE.title, goal: GOAL },
    questions: { state: 'read', questions: [] },
    tasks: { state: 'read', remaining: [] },
    facts: { questionsEmpty: true, tasksRemain: false },
  } as unknown as MissionDocuments;
}

/** The face the extension draws for the bridge mission standing at `step`, its run as `run` says, as `keepMissionChannelsNow` draws it. */
function face(step: WorkflowStep | undefined, run: StageRun): MissionFace {
  const row = missionRow(BRIDGE, documents(), step === undefined ? ({} as never) : ({ step } as never), false);
  return { path: BRIDGE.path, goal: GOAL, status: statusText(row.tooltip), ...(step === undefined ? {} : { step }), run };
}

type Told = { mission: string; text: string }[];

interface World {
  discord: FakeDiscord;
  workspaceState: ReturnType<typeof storage>;
  keeper: MissionChannelKeeper;
  /**
   * Keeps the bridge mission while a run whose recipe declares `step` goes, none where undefined, the
   * diagram filling that step, as the keeping a run's start sets off does or, `atSetup`, a setup;
   * answers with the refusals to tell.
   */
  run(step: WorkflowStep | undefined, atSetup?: boolean): Promise<Told>;
  /** Keeps the bridge mission standing at `step` with no run going, its last run ended as `last` says, as a re-read or, `atSetup`, a setup does. */
  idle(step: WorkflowStep | undefined, last?: 'finished' | 'stopped', atSetup?: boolean): Promise<Told>;
  /** Each moment a keeping told a rename could be sent. */
  due: number[];
  channel(): string;
  status(): string;
}

/** The moment the mocked clock starts at. */
const NOW = 1_765_000_000_000;

/** The tests whose `Date` is mocked already. */
const mocked = new WeakSet<TestContext>();

/** A connected world, `Date` mocked from `NOW` and moved on by the rename window before each keeping unless `ticking` is false. */
async function world(t: TestContext, ticking = true): Promise<World> {
  if (!mocked.has(t)) {
    t.mock.timers.enable({ apis: ['Date'], now: NOW });
    mocked.add(t);
  }
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  const due: number[] = [];
  const keep = (step: WorkflowStep | undefined, run: StageRun, atSetup: boolean): Promise<Told> => {
    if (ticking) {
      t.mock.timers.tick(RENAME_WINDOW_MS);
    }
    return keeper.keep(
      { rest: new DiscordRest({ token: TOKEN, request: discord.request }), workspaceState, live: [BRIDGE], faces: [face(step, run)], renameDue: (at) => void due.push(at) },
      atSetup,
    );
  };
  return {
    discord,
    workspaceState,
    keeper,
    run: (step, atSetup = false) => keep(step, { going: true, ...(step === undefined ? {} : { stage: step }) }, atSetup),
    idle: (step, last, atSetup = false) => keep(step, { going: false, ...(last === undefined ? {} : { last }) }, atSetup),
    due,
    channel: () => storedBridgeState(workspaceState).missionChannels[BRIDGE.path],
    status: () => {
      const id = storedBridgeState(workspaceState).missionMessages?.[BRIDGE.path].status;
      const found = (discord.messages.get(storedBridgeState(workspaceState).missionChannels[BRIDGE.path]) ?? []).find((each) => each.id === id);
      assert.ok(found !== undefined, 'the status message stands');
      return found.content;
    },
  };
}

/** The status message's last line. */
function linkOf(status: string): string {
  return status.split('\n').pop() ?? '';
}

/** The renames sent to the thread `threadId`, by the name each sent. */
function renamesOf(discord: FakeDiscord, threadId: string): string[] {
  return discord
    .writes()
    .filter((each) => each.method === 'PATCH' && each.route === `/channels/${threadId}` && each.body?.name !== undefined)
    .map((each) => each.body.name);
}

test('the stage threads are named by their number, the five steps’ full names, and their mark, the timeline lines and the link read as written', () => {
  assert.deepStrictEqual(STAGE_STEPS.map(stageName), ['First review round', 'Additional review round', 'Derive tasks', 'Execute tasks', 'Finish']);
  assert.deepStrictEqual(STAGE_STEPS.map(stageName), STAGE_STEPS.map((step) => STEP_FULL_NAMES[step]));
  assert.deepStrictEqual(STAGE_MARKS, { running: '⏳', finished: '✅', stopped: '⛔' });
  assert.strictEqual(stageThreadName('first-review', 1), '1. First review round', 'a thread kept with no mark carries none');
  assert.strictEqual(stageThreadName('derive', 2, 'running'), '2. Derive tasks ⏳');
  assert.strictEqual(stageThreadName('execute', 4, 'finished'), '4. Execute tasks ✅');
  assert.strictEqual(stageThreadName('finish', 12, 'stopped'), '12. Finish ⛔');
  assert.deepStrictEqual([RENAME_LIMIT, RENAME_WINDOW_MS], [2, 600_000], "Discord's limit: two renames of a channel in ten minutes");
  assert.strictEqual(standingLine('derive'), 'The mission stands at **Derive tasks**.');
  assert.strictEqual(movedLine('execute'), 'Moved to **Execute tasks**.');
  assert.strictEqual(movedBackLine('first-review', '123'), 'Moved back to **First review round**: <#123>');
  assert.strictEqual(roundLine(2), '**Round 2** of the additional review opens here.');
  assert.strictEqual(stageLinkLine('123'), 'Current stage: <#123>');
});

test('a mission walked through its runs has a thread made only as a run of its stage starts, never for a stage only stood at, each marked in progress, done, or stopped as its run stands, and its status message linking the last stage that has one', async (t) => {
  const w = await world(t);

  // Defined and standing at its first review round, no run yet: no line, no thread, no link.
  assert.deepStrictEqual(await w.idle('first-review'), []);
  const channel = w.channel();
  assert.strictEqual(w.discord.timeline(channel).length, 2, 'the goal and the status message alone');
  assert.deepStrictEqual(w.discord.threadList(), [], 'no thread for a stage only stood at');
  assert.ok(!w.status().includes('Current stage'), 'and no link');

  // Review requirements starts: its line, then its thread started from it, marked in progress, then the link.
  w.discord.sent.length = 0;
  await w.run('first-review');
  const first = w.discord.thread('1. First review round ⏳');
  const statusId = storedBridgeState(w.workspaceState).missionMessages?.[BRIDGE.path].status;
  /** What was sent beyond the status message's edits, which follow the facts its row spells out. */
  const beyondStatus = () => w.discord.writes().filter((each) => each.route !== `/channels/${channel}/messages/${statusId}`);
  assert.deepStrictEqual(
    w.discord.routes(),
    [`POST /channels/${channel}/messages`, `POST /channels/${channel}/messages/${first.id}/threads`, `PATCH /channels/${channel}/messages/${statusId}`],
    'made at the run’s start: the line, its thread, then the status message edited once with its link',
  );
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review')]);
  assert.deepStrictEqual([first.parent, first.type, first.autoArchive], [channel, PUBLIC_THREAD, THREAD_ARCHIVE_MINUTES]);
  assert.strictEqual(linkOf(w.status()), stageLinkLine(first.id));

  // A re-read while it goes sends nothing.
  w.discord.sent.length = 0;
  await w.run('first-review');
  assert.deepStrictEqual(w.discord.writes(), []);

  // It ends finished, its picks standing: the mission stands at Derive tasks, which gets no thread, and the review's is marked done.
  w.discord.sent.length = 0;
  await w.idle('derive', 'finished');
  assert.deepStrictEqual(
    beyondStatus(),
    [{ method: 'PATCH', route: `/channels/${first.id}`, body: { name: '1. First review round ✅' } }],
    'the rename alone: no line and no thread',
  );
  assert.strictEqual(linkOf(w.status()), stageLinkLine(first.id), 'the status message links the last stage that has a thread');

  // Approve picks and review again: a run of the additional review round, its round opened in its thread.
  await w.run('additional-review');
  const rounds = w.discord.thread('2. Additional review round ⏳');
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1)], 'the round is opened in the thread by a line of its own');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(rounds.id));
  await w.idle('derive', 'finished');
  assert.strictEqual(rounds.name, '2. Additional review round ✅');

  // Derive tasks runs, then Complete tasks, whose task run stops.
  await w.run('derive');
  const derive = w.discord.thread('3. Derive tasks ⏳');
  await w.idle('execute', 'finished');
  assert.strictEqual(derive.name, '3. Derive tasks ✅');
  await w.run('execute');
  const execute = w.discord.thread('4. Execute tasks ⏳');
  await w.idle('execute', 'stopped');
  assert.strictEqual(execute.name, '4. Execute tasks ⛔', 'marked stopped where its run stopped');

  // Complete tasks again: back to in progress, with no line and no thread.
  w.discord.sent.length = 0;
  await w.run('execute');
  assert.deepStrictEqual(
    beyondStatus(),
    [{ method: 'PATCH', route: `/channels/${execute.id}`, body: { name: '4. Execute tasks ⏳' } }],
    'a later run of the same stage marks its thread in progress again, posting nothing',
  );
  await w.idle('finish', 'finished');
  assert.strictEqual(execute.name, '4. Execute tasks ✅');

  // A new question raised during execution: a review round's run steps back into the rounds thread.
  w.discord.sent.length = 0;
  await w.run('additional-review');
  assert.deepStrictEqual(
    w.discord.writes().filter((each) => each.method === 'POST' && each.route.endsWith('/threads')),
    [],
    'stepping back into a stage makes no thread',
  );
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1), roundLine(2)], 'every further round shares the thread, each opened by a line of its own');
  assert.strictEqual(rounds.name, '2. Additional review round ⏳');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(rounds.id), 'the status message links the thread the stage already has');

  await w.idle('execute', 'finished');
  await w.run('execute');
  await w.idle('finish', 'finished');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(execute.id), 'standing at Finish with no run of it, the link stays on the last stage run');
  await w.run('finish');
  const finish = w.discord.thread('5. Finish ⏳');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(finish.id));
  await w.idle('finish', 'finished');

  assert.deepStrictEqual(
    w.discord.threadList().map((each) => each.name),
    ['1. First review round ✅', '2. Additional review round ✅', '3. Derive tasks ✅', '4. Execute tasks ✅', '5. Finish ✅'],
    'one thread per stage run, in the order first run, each numbered in that order and marked done',
  );
  assert.ok(w.discord.threadList().every((each) => each.parent === channel));
  assert.deepStrictEqual(
    w.discord.timeline(channel).slice(2),
    [
      standingLine('first-review'),
      movedLine('additional-review'),
      movedLine('derive'),
      movedLine('execute'),
      movedBackLine('additional-review', rounds.id),
      movedBackLine('execute', execute.id),
      movedLine('finish'),
    ],
    'one line into the timeline for each run starting in another stage than the last',
  );
  const kept = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.ok(kept !== undefined);
  const { renamed, ...rest } = kept;
  assert.deepStrictEqual(rest, {
    stage: 'finish',
    threads: { 'first-review': first.id, 'additional-review': rounds.id, derive: derive.id, execute: execute.id, finish: finish.id },
    numbers: { 'first-review': 1, 'additional-review': 2, derive: 3, execute: 4, finish: 5 },
    marks: { 'first-review': 'finished', 'additional-review': 'finished', derive: 'finished', execute: 'finished', finish: 'finished' },
    names: {
      'first-review': '1. First review round ✅',
      'additional-review': '2. Additional review round ✅',
      derive: '3. Derive tasks ✅',
      execute: '4. Execute tasks ✅',
      finish: '5. Finish ✅',
    },
    rounds: 2,
  });
  assert.deepStrictEqual(renamed?.finish, [Date.now()], "each thread's renames kept by their times");
  assert.ok(Object.values(renamed ?? {}).every((times) => times.length <= RENAME_LIMIT), 'at most two each');
});

test('a run passing from one stage on to another, as Derive and complete tasks from its chain to its task run, marks the stage it left done and makes the next stage’s thread as that part starts; a run lost with its window is marked stopped', async (t) => {
  const w = await world(t);
  await w.run('derive');
  const derive = w.discord.thread('1. Derive tasks ⏳');
  await w.run(undefined);
  assert.strictEqual(derive.name, '1. Derive tasks ✅', 'its chain finished, the only way it passes on to its Auto-assign step');
  assert.strictEqual(w.discord.threadList().length, 1, 'a part declaring no stage makes no thread');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(derive.id));
  await w.run('execute');
  const execute = w.discord.thread('2. Execute tasks ⏳');
  assert.deepStrictEqual(w.discord.timeline(w.channel()).slice(2), [standingLine('derive'), movedLine('execute')]);
  await w.idle('execute', 'stopped');
  assert.strictEqual(execute.name, '2. Execute tasks ⛔');

  const lost = await world(t);
  await lost.run('first-review');
  await lost.idle('first-review');
  assert.deepStrictEqual(
    lost.discord.threadList().map((each) => each.name),
    ['1. First review round ⛔'],
    'no last run known: the run was lost with the window that started it',
  );
});

test('a thread is renamed at most twice in ten minutes, a rename past that sent by the keeping told of the moment the window opens, carrying the name the thread is to carry by then', async (t) => {
  const w = await world(t, false);
  await w.run('execute');
  const execute = w.discord.thread('1. Execute tasks ⏳');
  t.mock.timers.tick(60_000);
  await w.idle('execute', 'stopped');
  t.mock.timers.tick(60_000);
  await w.run('execute');
  assert.deepStrictEqual(renamesOf(w.discord, execute.id), ['1. Execute tasks ⛔', '1. Execute tasks ⏳'], 'two renames within the window, the making not counted');
  assert.deepStrictEqual(w.due, []);

  t.mock.timers.tick(60_000);
  w.discord.sent.length = 0;
  assert.deepStrictEqual(await w.idle('execute', 'stopped'), [], 'nothing is told');
  assert.deepStrictEqual(w.discord.writes(), [], 'no third rename within ten minutes, which Discord would answer with a 429 held for minutes');
  assert.strictEqual(execute.name, '1. Execute tasks ⏳');
  const opens = NOW + 60_000 + RENAME_WINDOW_MS;
  assert.deepStrictEqual(w.due, [opens], 'the keeping is told when the window opens: the first rename’s time and ten minutes');

  // A later run of the stage starting and ending within the window: the name it is to carry when it opens is sent, once.
  t.mock.timers.tick(60_000);
  await w.run('execute');
  assert.deepStrictEqual(w.discord.writes(), [], 'its thread already carries the in-progress mark');
  t.mock.timers.tick(60_000);
  await w.idle('execute', 'finished');
  assert.deepStrictEqual(w.discord.writes(), []);
  assert.deepStrictEqual(w.due, [opens, opens]);

  t.mock.timers.tick(opens - Date.now() - 1);
  await w.idle('execute', 'finished');
  assert.deepStrictEqual(w.discord.writes(), [], 'not a moment before it opens');
  t.mock.timers.tick(1);
  await w.idle('execute', 'finished');
  assert.deepStrictEqual(
    w.discord.writes(),
    [{ method: 'PATCH', route: `/channels/${execute.id}`, body: { name: '1. Execute tasks ✅' } }],
    'one rename, to the mark the stage carries then',
  );
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].renamed, { execute: [NOW + 120_000, opens] }, 'the last two renames kept');
});

test('Set up Discord makes no thread for a mission with no run going, the thread of the stage of a run going, and a repeated setup makes nothing more', async (t) => {
  const w = await world(t);
  await w.idle('execute', undefined, true);
  const channel = w.channel();
  assert.deepStrictEqual(w.discord.threadList(), [], 'a stage only stood at gets no thread at setup either');
  assert.strictEqual(w.discord.timeline(channel).length, 2);

  await w.run('execute', true);
  assert.deepStrictEqual(w.discord.threadList().map((each) => each.name), ['1. Execute tasks ⏳'], 'the stages passed get no thread afterwards, so the first thread made is numbered 1');
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('execute')]);
  assert.strictEqual(linkOf(w.status()), stageLinkLine(w.discord.thread('1. Execute tasks ⏳').id));

  w.discord.sent.length = 0;
  await w.run('execute', true);
  assert.deepStrictEqual(w.discord.writes().filter((each) => each.method === 'POST'), [], 'a repeated setup posts no line and starts no thread');
});

test('a run of the additional review round when its channel is made opens round 1 in that thread', async (t) => {
  const w = await world(t);
  await w.run('additional-review', true);
  const rounds = w.discord.thread('1. Additional review round ⏳');
  assert.deepStrictEqual(w.discord.timeline(w.channel()).slice(2), [standingLine('additional-review')]);
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1)]);
});

test('a run declaring no stage, a step the diagram never fills, or a mission standing at no step moves nothing and keeps the link of the last stage run', async (t) => {
  const w = await world(t);
  await w.idle(undefined);
  assert.deepStrictEqual(w.discord.threadList(), [], 'no stage, no thread');
  assert.strictEqual(w.discord.timeline(w.channel()).length, 2, 'the goal and the status message alone');
  assert.ok(!w.status().includes('Current stage'), 'and no link');

  await w.run('derive');
  const derive = w.discord.thread('1. Derive tasks ⏳');
  w.discord.sent.length = 0;
  await w.idle('derive', 'finished');
  await w.run(undefined);
  await w.run('follow-up');
  await w.idle(undefined, 'finished');
  assert.ok(!w.discord.writes().some((each) => each.method === 'POST'), 'nothing is posted or made');
  assert.ok(w.status().includes(stageLinkLine(derive.id)), 'the status message still links the stage last run');
});

test('a refused stage line is posted at the next keeping, a refused thread is started from the line already posted, and a refused round line is posted later, nothing posted twice', async (t) => {
  const w = await world(t);
  await w.run('first-review');
  const channel = w.channel();
  const first = w.discord.thread('1. First review round ⏳');

  w.discord.refuse(`POST /channels/${channel}/messages`);
  const told = await w.run('derive');
  assert.deepStrictEqual(told, [
    { mission: BRIDGE.path, text: `Discord refused to post the line of the stage Derive tasks of the mission ${BRIDGE.path}: 403 Missing Permissions (50013).` },
  ]);
  assert.strictEqual(w.discord.threadList().length, 1, 'no thread without its line');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(first.id), 'until the stage run has its thread, the status message links the last that has one');
  await w.run('derive');
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review'), movedLine('derive')], 'the line is posted once, at the next keeping');
  const derive = w.discord.thread('2. Derive tasks ⏳');

  // The thread refused: the line stays awaiting it, and the next keeping starts it from that same line.
  const original = w.discord.request;
  let refuseThreads = true;
  (w.discord as { request: typeof original }).request = async (url, init) => {
    if (refuseThreads && init.method === 'POST' && url.endsWith('/threads')) {
      refuseThreads = false;
      w.discord.sent.push({ method: init.method, route: url.slice(API.length) });
      return { status: 403, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ message: 'Missing Permissions', code: 50013 })) };
    }
    return original(url, init);
  };
  const threadTold = await w.run('execute');
  assert.match(threadTold[0].text, /^Discord refused to start the thread of the stage Execute tasks/);
  const awaiting = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.strictEqual(awaiting?.stage, 'execute');
  assert.strictEqual(awaiting?.opening, w.discord.messages.get(channel)?.at(-1)?.id, 'the line posted awaits its thread');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(derive.id), 'the link stays on the last stage that has a thread');
  await w.run('execute');
  const execute = w.discord.thread('3. Execute tasks ⏳');
  assert.strictEqual(execute.id, awaiting?.opening, 'the thread is started from the line already posted');
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review'), movedLine('derive'), movedLine('execute')], 'no second line');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(execute.id));
  assert.strictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].opening, undefined);

  // The round line refused: the round stays due and is opened at the next keeping.
  await w.run('additional-review');
  const rounds = w.discord.thread('4. Additional review round ⏳');
  w.discord.refuse(`POST /channels/${rounds.id}/messages`);
  await w.run('derive');
  await w.run('additional-review');
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1)], 'the second round is not opened yet');
  assert.strictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].roundDue, true);
  await w.run('additional-review');
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1), roundLine(2)]);
  assert.strictEqual(derive.parent, channel);
});

test('a stage line deleted before its thread could start is posted anew, the thread started from the new line', async (t) => {
  const w = await world(t);
  await w.run('first-review');
  const channel = w.channel();
  const original = w.discord.request;
  let refuse = true;
  (w.discord as { request: typeof original }).request = async (url, init) => {
    if (refuse && init.method === 'POST' && url.endsWith('/threads')) {
      refuse = false;
      const line = /\/messages\/(\d+)\/threads$/.exec(url)?.[1];
      w.discord.messages.set(channel, (w.discord.messages.get(channel) ?? []).filter((each) => each.id !== line));
      w.discord.sent.push({ method: init.method, route: url.slice(API.length) });
      return { status: 404, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify({ message: 'Unknown Message', code: 10008 })) };
    }
    return original(url, init);
  };
  await w.run('derive');
  assert.strictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].opening, undefined, 'the gone line is forgotten');
  await w.run('derive');
  const derive = w.discord.thread('2. Derive tasks ⏳');
  assert.strictEqual(derive.id, w.discord.messages.get(channel)?.at(-1)?.id);
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review'), movedLine('derive')], 'the new line stands where the deleted one stood');
});

test('a thread deleted in Discord, found by a round line answered 404 while a run of its stage goes, is made again at once beneath a line naming the stage, keeping its number, its due round posted there and the status message relinked, nothing told', async (t) => {
  const w = await world(t);
  await w.run('derive');
  await w.run('additional-review');
  const gone = w.discord.thread('2. Additional review round ⏳');
  assert.deepStrictEqual(w.discord.timeline(gone.id), [roundLine(1)]);
  await w.run('derive');
  w.discord.threads.delete(gone.id);
  w.discord.messages.delete(gone.id);
  const channel = w.channel();
  const before = w.discord.timeline(channel).length;

  assert.deepStrictEqual(await w.run('additional-review'), [], 'nothing is told');
  const remade = w.discord.thread('2. Additional review round ⏳');
  assert.notStrictEqual(remade.id, gone.id, 'the thread is made again, carrying the number of the one it replaces');
  assert.strictEqual(remade.parent, channel);
  assert.deepStrictEqual(
    w.discord.timeline(channel).slice(before),
    [movedBackLine('additional-review', gone.id), standingLine('additional-review')],
    'started from a new line naming its stage',
  );
  assert.deepStrictEqual(w.discord.timeline(remade.id), [roundLine(2)], 'the round due is opened in it');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(remade.id), 'the status message links the thread made again');
  const kept = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.strictEqual(kept?.threads['additional-review'], remade.id);
  assert.strictEqual(kept?.marks?.['additional-review'], 'running');
  assert.strictEqual(kept?.renamed?.['additional-review'], undefined, 'the renames of the thread gone are forgotten with it');

  w.discord.sent.length = 0;
  assert.deepStrictEqual(await w.run('additional-review'), []);
  assert.deepStrictEqual(w.discord.routes(), [], 'a later re-read makes nothing more');

  await w.run('execute');
  assert.deepStrictEqual(
    w.discord.threadList().map((each) => each.name),
    ['1. Derive tasks ✅', '2. Additional review round ✅', '3. Execute tasks ⏳'],
    'the thread made next carries the number after the highest, the thread made again not counted twice',
  );
});

test('threads standing with no number, made before threads were numbered, are numbered in the order made and renamed at the next re-read, an archived one archived again, a refused rename tried at the next, and a later re-read renames nothing', async (t) => {
  const w = await world(t);
  await w.run('first-review');
  await w.run('derive');
  await w.run('additional-review');
  await w.run('execute');
  const [first, derive, rounds, execute] = w.discord.threadList();
  // As the bridge kept them before threads were numbered: their stage's full name, no number or mark kept.
  for (const [thread, step] of [
    [first, 'first-review'],
    [derive, 'derive'],
    [rounds, 'additional-review'],
    [execute, 'execute'],
  ] as const) {
    thread.name = stageName(step);
  }
  derive.archived = true;
  const before = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.ok(before !== undefined);
  await rememberMissionStages(w.workspaceState, BRIDGE.path, { stage: before.stage, threads: before.threads, rounds: before.rounds });

  w.discord.refuse(`PATCH /channels/${execute.id}`);
  w.discord.sent.length = 0;
  const told = await w.idle('execute');
  assert.deepStrictEqual(told, [
    {
      mission: BRIDGE.path,
      text: `Discord refused to rename the thread of the stage Execute tasks of the mission ${BRIDGE.path} to 4. Execute tasks: 403 Missing Permissions (50013).`,
    },
  ]);
  assert.deepStrictEqual(
    w.discord.writes(),
    [
      { method: 'PATCH', route: `/channels/${first.id}`, body: { name: '1. First review round' } },
      { method: 'PATCH', route: `/channels/${rounds.id}`, body: { name: '3. Additional review round' } },
      { method: 'PATCH', route: `/channels/${derive.id}`, body: { name: '2. Derive tasks' } },
      { method: 'PATCH', route: `/channels/${derive.id}`, body: { name: '2. Derive tasks', archived: false } },
      { method: 'PATCH', route: `/channels/${derive.id}`, body: { archived: true } },
      { method: 'PATCH', route: `/channels/${execute.id}`, body: { name: '4. Execute tasks' } },
    ],
    'each renamed by the name alone, numbered in the order made and carrying no mark, the archived one renamed open and archived again at once, and nothing posted',
  );
  assert.deepStrictEqual(
    [first, derive, rounds, execute].map((each) => each.name),
    ['1. First review round', '2. Derive tasks', '3. Additional review round', 'Execute tasks'],
  );
  assert.strictEqual(derive.archived, true, 'the archived thread stands archived as it was');

  w.discord.sent.length = 0;
  assert.deepStrictEqual(await w.idle('execute'), []);
  assert.deepStrictEqual(w.discord.writes(), [{ method: 'PATCH', route: `/channels/${execute.id}`, body: { name: '4. Execute tasks' } }], 'the refused rename alone is tried again');
  assert.strictEqual(execute.name, '4. Execute tasks');

  w.discord.sent.length = 0;
  await w.idle('execute');
  await w.idle('derive');
  assert.ok(
    !w.discord.writes().some((each) => each.method === 'PATCH' && w.discord.threads.has(each.route.slice('/channels/'.length))),
    'a later re-read renames nothing',
  );
  await w.run('execute');
  assert.strictEqual(execute.name, '4. Execute tasks ⏳', 'its next run gives it a mark');
  await w.run('finish');
  assert.strictEqual(w.discord.threadList().at(-1)?.name, '5. Finish ⏳', 'a stage run afterwards carries the number after the standing ones');
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].numbers, {
    'first-review': 1,
    'additional-review': 3,
    derive: 2,
    execute: 4,
    finish: 5,
  });
});

test('a standing thread whose rename Discord answers is gone is made again at once while a run of its stage goes, keeping its number, and otherwise left to that stage’s next run, the link falling back to the last made, nothing told', async (t) => {
  const w = await world(t);
  await w.run('first-review');
  await w.run('derive');
  const derive = w.discord.thread('2. Derive tasks ⏳');
  const before = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.ok(before !== undefined);
  await rememberMissionStages(w.workspaceState, BRIDGE.path, { stage: before.stage, threads: before.threads });
  w.discord.threads.delete(derive.id);
  w.discord.messages.delete(derive.id);

  assert.deepStrictEqual(await w.run('derive'), [], 'nothing is told');
  const remade = w.discord.thread('2. Derive tasks ⏳');
  assert.notStrictEqual(remade.id, derive.id);
  assert.strictEqual(w.discord.thread('1. First review round').parent, w.channel());
  assert.strictEqual(linkOf(w.status()), stageLinkLine(remade.id));

  const idle = await world(t);
  await idle.run('first-review');
  await idle.run('derive');
  await idle.idle('execute', 'finished');
  const first = idle.discord.thread('1. First review round ✅');
  const goneDerive = idle.discord.thread('2. Derive tasks ✅');
  const held = storedBridgeState(idle.workspaceState).missionStages?.[BRIDGE.path];
  assert.ok(held !== undefined);
  await rememberMissionStages(idle.workspaceState, BRIDGE.path, { ...held, names: { 'first-review': '1. First review round ✅' } });
  idle.discord.threads.delete(goneDerive.id);
  idle.discord.messages.delete(goneDerive.id);
  assert.deepStrictEqual(await idle.idle('execute', 'finished'), [], 'nothing is told');
  assert.strictEqual(idle.discord.threadList().length, 1, 'no run of its stage goes, so no thread is made again');
  assert.strictEqual(linkOf(idle.status()), stageLinkLine(first.id), 'the status message links the last made of those standing');
  await idle.run('derive');
  assert.strictEqual(idle.discord.threadList().at(-1)?.name, '2. Derive tasks ⏳', 'its next run makes it again with its number');
});

test('the stages are kept in the bridge store, read field by field, and forgotten with the mission channel and by Disconnect', async (t) => {
  const w = await world(t);
  await w.run('derive');
  const derive = w.discord.thread('1. Derive tasks ⏳').id;
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages, {
    [BRIDGE.path]: { stage: 'derive', threads: { derive }, numbers: { derive: 1 }, marks: { derive: 'running' }, names: { derive: '1. Derive tasks ⏳' } },
  });

  assert.deepStrictEqual(
    readBridgeState({
      missionStages: {
        a: {
          stage: 'nowhere',
          threads: { derive: 'x', execute: '5' },
          numbers: { derive: 0, execute: 2, finish: 1.5, nowhere: 3 },
          marks: { derive: 'done', execute: 'finished', finish: 1 },
          names: { derive: '', execute: '2. Execute tasks', finish: 'x'.repeat(101) },
          renamed: { derive: [], execute: [1, 2], finish: [-1], 'first-review': 'now' },
          opening: 7,
          rounds: -1,
          roundDue: 'yes',
        },
        b: 3,
      },
    }).missionStages,
    { a: { threads: { execute: '5' }, numbers: { execute: 2 }, marks: { execute: 'finished' }, names: { execute: '2. Execute tasks' }, renamed: { execute: [1, 2] } } },
    'a field not in form is passed over',
  );
  assert.throws(() => rememberMissionStages(w.workspaceState, BRIDGE.path, { threads: {}, numbers: { derive: 0 } }), /Not a mission path and its stages/);
  assert.throws(() => rememberMissionStages(w.workspaceState, BRIDGE.path, { threads: {}, names: { derive: '' } }), /Not a mission path and its stages/);
  assert.throws(() => rememberMissionStages(w.workspaceState, BRIDGE.path, { threads: {}, marks: { derive: 'done' as never } }), /Not a mission path and its stages/);
  assert.throws(() => rememberMissionStages(w.workspaceState, BRIDGE.path, { threads: {}, renamed: { derive: [] } }), /Not a mission path and its stages/);

  await forgetMissionChannel(w.workspaceState, BRIDGE.path);
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages, undefined);

  const v = await world(t);
  await v.run('execute');
  await disconnect(v.workspaceState);
  assert.strictEqual(storedBridgeState(v.workspaceState).missionStages, undefined);
});
