import { test } from 'node:test';
import * as assert from 'node:assert';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { MissionChannelKeeper } from '../discordChannels';
import { type MissionFace, statusText } from '../discordMessages';
import {
  ARCHIVED_THREAD,
  PUBLIC_THREAD,
  STAGE_STEPS,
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

// The threads of a mission's channel, one per stage it has reached, against a scripted Discord: a
// fake request function holds one server's channels and the threads started from their messages,
// each one's messages in the order posted, answers the keeping's requests from them, and records
// every request with its body, so a test pins the threads made, the lines posted into the channel's
// timeline and into a thread, the threads renamed, and the status message's link, in order. A thread
// can be archived, and refuses a change that leaves it so as Discord does. A test scripts a refusal
// for any one request. No network connection is opened.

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

/** The face the extension draws for the bridge mission standing at `step`, as `keepMissionChannelsNow` draws it. */
function face(step: WorkflowStep | undefined): MissionFace {
  const row = missionRow(BRIDGE, documents(), step === undefined ? ({} as never) : ({ step } as never), false);
  return { path: BRIDGE.path, goal: GOAL, status: statusText(row.tooltip), ...(step === undefined ? {} : { step }) };
}

interface World {
  discord: FakeDiscord;
  workspaceState: ReturnType<typeof storage>;
  keeper: MissionChannelKeeper;
  /** Keeps the bridge mission standing at `step`, as a re-read or, `atSetup`, a setup does, answering with the refusals to tell. */
  at(step: WorkflowStep | undefined, atSetup?: boolean): Promise<{ mission: string; text: string }[]>;
  channel(): string;
  status(): string;
}

async function world(): Promise<World> {
  const discord = new FakeDiscord();
  const workspaceState = await connectedStorage();
  const keeper = new MissionChannelKeeper();
  return {
    discord,
    workspaceState,
    keeper,
    at: (step, atSetup = false) =>
      keeper.keep({ rest: new DiscordRest({ token: TOKEN, request: discord.request }), workspaceState, live: [BRIDGE], faces: [face(step)] }, atSetup),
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

test('the stage threads are named by their number and the five steps’ full names, the timeline lines and the link read as written', () => {
  assert.deepStrictEqual(STAGE_STEPS.map(stageName), ['First review round', 'Additional review round', 'Derive tasks', 'Execute tasks', 'Finish']);
  assert.deepStrictEqual(STAGE_STEPS.map(stageName), STAGE_STEPS.map((step) => STEP_FULL_NAMES[step]));
  assert.strictEqual(stageThreadName('first-review', 1), '1. First review round');
  assert.strictEqual(stageThreadName('derive', 2), '2. Derive tasks');
  assert.strictEqual(stageThreadName('finish', 12), '12. Finish');
  assert.strictEqual(standingLine('derive'), 'The mission stands at **Derive tasks**.');
  assert.strictEqual(movedLine('execute'), 'Moved to **Execute tasks**.');
  assert.strictEqual(movedBackLine('first-review', '123'), 'Moved back to **First review round**: <#123>');
  assert.strictEqual(roundLine(2), '**Round 2** of the additional review opens here.');
  assert.strictEqual(stageLinkLine('123'), 'Current stage: <#123>');
});

test('a mission walked through its stages and back from execution into a review round has one thread per stage reached, one timeline line per move, the rounds sharing one thread, and its status message linking the current stage', async () => {
  const w = await world();

  // A new channel: the goal, the status message, then the line of the stage it stands at, which starts its thread.
  assert.deepStrictEqual(await w.at('first-review'), []);
  const channel = w.channel();
  const first = w.discord.thread('1. First review round');
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review')]);
  assert.strictEqual(first.id, w.discord.messages.get(channel)?.[2].id, 'the thread is started from the stage line');
  assert.deepStrictEqual([first.parent, first.type, first.autoArchive], [channel, PUBLIC_THREAD, THREAD_ARCHIVE_MINUTES]);
  assert.strictEqual(linkOf(w.status()), stageLinkLine(first.id), 'the status message links the stage thread');
  assert.strictEqual(w.discord.threadList().length, 1, 'no thread is made ahead of its stage');

  // A re-read leaving the stage where it stands sends nothing.
  w.discord.sent.length = 0;
  await w.at('first-review');
  assert.deepStrictEqual(w.discord.writes(), []);

  // Picks stand: the mission moves to Derive tasks.
  await w.at('derive');
  const derive = w.discord.thread('2. Derive tasks');
  const statusId = storedBridgeState(w.workspaceState).missionMessages?.[BRIDGE.path].status;
  const lineId = w.discord.messages.get(channel)?.[3].id;
  assert.deepStrictEqual(w.discord.routes(), [
    `POST /channels/${channel}/messages`,
    `POST /channels/${channel}/messages/${lineId}/threads`,
    `PATCH /channels/${channel}/messages/${statusId}`,
  ], 'the line, its thread, then the status message edited once with its new link');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(derive.id));

  // A round of Approve picks and review again: the running recipe's step is the additional review round.
  await w.at('additional-review');
  const rounds = w.discord.thread('3. Additional review round');
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1)], 'the round is opened in the thread by a line of its own');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(rounds.id));

  // Its picks stand again: back to Derive tasks, whose thread already stands.
  await w.at('derive');
  // Tasks derived: Execute tasks.
  await w.at('execute');
  const execute = w.discord.thread('4. Execute tasks');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(execute.id));

  // A new question raised during execution: back into a review round.
  w.discord.sent.length = 0;
  await w.at('additional-review');
  assert.deepStrictEqual(
    w.discord.writes().filter((each) => each.method === 'POST' && each.route.endsWith('/threads')),
    [],
    'stepping back into a stage makes no thread',
  );
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1), roundLine(2)], 'every further round shares the thread, each opened by a line of its own');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(rounds.id), 'the status message links the thread the stage already has');

  await w.at('execute');
  await w.at('finish');
  const finish = w.discord.thread('5. Finish');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(finish.id));

  assert.deepStrictEqual(
    w.discord.threadList().map((each) => each.name),
    ['1. First review round', '2. Derive tasks', '3. Additional review round', '4. Execute tasks', '5. Finish'],
    'one thread per stage reached, in the order reached, each numbered in that order so that Discord sorts them so',
  );
  assert.ok(w.discord.threadList().every((each) => each.parent === channel));
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [
    standingLine('first-review'),
    movedLine('derive'),
    movedLine('additional-review'),
    movedBackLine('derive', derive.id),
    movedLine('execute'),
    movedBackLine('additional-review', rounds.id),
    movedBackLine('execute', execute.id),
    movedLine('finish'),
  ], 'one line into the timeline for each move, beneath the goal and the status message');
  for (const thread of w.discord.threadList()) {
    assert.ok(
      !w.discord.sent.some((each) => each.method === 'PATCH' && each.route === `/channels/${thread.id}`),
      'no thread is ever renamed, closed, archived, or reopened once made with its name',
    );
  }
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path], {
    stage: 'finish',
    threads: { 'first-review': first.id, 'additional-review': rounds.id, derive: derive.id, execute: execute.id, finish: finish.id },
    numbers: { 'first-review': 1, 'additional-review': 3, derive: 2, execute: 4, finish: 5 },
    names: {
      'first-review': '1. First review round',
      'additional-review': '3. Additional review round',
      derive: '2. Derive tasks',
      execute: '4. Execute tasks',
      finish: '5. Finish',
    },
    rounds: 2,
  });
});

test('Set up Discord makes for a mission only the thread of the stage it stands at, and a repeated setup makes nothing more', async () => {
  const w = await world();
  await w.at('execute', true);
  const channel = w.channel();
  assert.deepStrictEqual(w.discord.threadList().map((each) => each.name), ['1. Execute tasks'], 'the stages passed get no thread afterwards, so the first thread made is numbered 1');
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('execute')]);
  assert.strictEqual(linkOf(w.status()), stageLinkLine(w.discord.thread('1. Execute tasks').id));

  w.discord.sent.length = 0;
  await w.at('execute', true);
  assert.deepStrictEqual(
    w.discord.writes().filter((each) => each.method === 'POST'),
    [],
    'a repeated setup posts no line and starts no thread',
  );
});

test('a mission standing at the additional review round when its channel is made opens round 1 in that thread', async () => {
  const w = await world();
  await w.at('additional-review', true);
  const rounds = w.discord.thread('1. Additional review round');
  assert.deepStrictEqual(w.discord.timeline(w.channel()).slice(2), [standingLine('additional-review')]);
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1)]);
});

test('a step left unchosen, or one the diagram never fills, moves nothing and keeps the link of the stage last announced', async () => {
  const w = await world();
  await w.at(undefined);
  assert.deepStrictEqual(w.discord.threadList(), [], 'no stage, no thread');
  assert.strictEqual(w.discord.timeline(w.channel()).length, 2, 'the goal and the status message alone');
  assert.ok(!w.status().includes('Current stage'), 'and no link');

  await w.at('derive');
  const derive = w.discord.thread('1. Derive tasks');
  w.discord.sent.length = 0;
  await w.at(undefined);
  await w.at('follow-up');
  assert.ok(!w.discord.writes().some((each) => each.method === 'POST'), 'nothing is posted or made');
  assert.ok(w.status().includes(stageLinkLine(derive.id)), 'the status message still links the stage last announced');
});

test('a refused stage line is posted at the next keeping, a refused thread is started from the line already posted, and a refused round line is posted later, nothing posted twice', async () => {
  const w = await world();
  await w.at('first-review');
  const channel = w.channel();

  w.discord.refuse(`POST /channels/${channel}/messages`);
  const told = await w.at('derive');
  assert.deepStrictEqual(told, [
    { mission: BRIDGE.path, text: `Discord refused to post the line of the stage Derive tasks of the mission ${BRIDGE.path}: 403 Missing Permissions (50013).` },
  ]);
  assert.strictEqual(w.discord.threadList().length, 1, 'no thread without its line');
  assert.ok(!w.status().includes('Current stage'), 'the status message links no thread while the current stage has none');
  await w.at('derive');
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review'), movedLine('derive')], 'the line is posted once, at the next keeping');
  const derive = w.discord.thread('2. Derive tasks');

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
  const threadTold = await w.at('execute');
  assert.match(threadTold[0].text, /^Discord refused to start the thread of the stage Execute tasks/);
  const awaiting = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.strictEqual(awaiting?.stage, 'execute');
  assert.strictEqual(awaiting?.opening, w.discord.messages.get(channel)?.at(-1)?.id, 'the line posted awaits its thread');
  await w.at('execute');
  const execute = w.discord.thread('3. Execute tasks');
  assert.strictEqual(execute.id, awaiting?.opening, 'the thread is started from the line already posted');
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review'), movedLine('derive'), movedLine('execute')], 'no second line');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(execute.id));
  assert.strictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].opening, undefined);

  // The round line refused: the round stays due and is opened at the next keeping.
  await w.at('additional-review');
  const rounds = w.discord.thread('4. Additional review round');
  w.discord.refuse(`POST /channels/${rounds.id}/messages`);
  await w.at('derive');
  await w.at('additional-review');
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1)], 'the second round is not opened yet');
  assert.strictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].roundDue, true);
  await w.at('additional-review');
  assert.deepStrictEqual(w.discord.timeline(rounds.id), [roundLine(1), roundLine(2)]);
  assert.strictEqual(derive.parent, channel);
});

test('a stage line deleted before its thread could start is posted anew, the thread started from the new line', async () => {
  const w = await world();
  await w.at('first-review');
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
  await w.at('derive');
  assert.strictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].opening, undefined, 'the gone line is forgotten');
  await w.at('derive');
  const derive = w.discord.thread('2. Derive tasks');
  assert.strictEqual(derive.id, w.discord.messages.get(channel)?.at(-1)?.id);
  assert.deepStrictEqual(w.discord.timeline(channel).slice(2), [standingLine('first-review'), movedLine('derive')], 'the new line stands where the deleted one stood');
});

test('a thread deleted in Discord, found by a round line answered 404, is made again at once beneath a line naming the stage, keeping its number, its due round posted there and the status message relinked, nothing told', async () => {
  const w = await world();
  await w.at('derive');
  await w.at('additional-review');
  const gone = w.discord.thread('2. Additional review round');
  assert.deepStrictEqual(w.discord.timeline(gone.id), [roundLine(1)]);
  await w.at('derive');
  w.discord.threads.delete(gone.id);
  w.discord.messages.delete(gone.id);
  const channel = w.channel();
  const before = w.discord.timeline(channel).length;

  assert.deepStrictEqual(await w.at('additional-review'), [], 'nothing is told');
  const remade = w.discord.thread('2. Additional review round');
  assert.notStrictEqual(remade.id, gone.id, 'the thread is made again, carrying the number of the one it replaces');
  assert.strictEqual(remade.parent, channel);
  assert.deepStrictEqual(w.discord.timeline(channel).slice(before), [movedBackLine('additional-review', gone.id), standingLine('additional-review')], 'started from a new line naming the stage it stands at');
  assert.deepStrictEqual(w.discord.timeline(remade.id), [roundLine(2)], 'the round due is opened in it');
  assert.strictEqual(linkOf(w.status()), stageLinkLine(remade.id), 'the status message links the thread made again');
  assert.strictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].threads['additional-review'], remade.id);

  w.discord.sent.length = 0;
  assert.deepStrictEqual(await w.at('additional-review'), []);
  assert.deepStrictEqual(w.discord.routes(), [], 'a later re-read makes nothing more');

  await w.at('execute');
  assert.deepStrictEqual(
    w.discord.threadList().map((each) => each.name),
    ['1. Derive tasks', '2. Additional review round', '3. Execute tasks'],
    'the thread made next carries the number after the highest, the thread made again not counted twice',
  );
});

test('threads standing with no number, made before threads were numbered, are numbered in the order made and renamed at the next re-read, an archived one archived again, a refused rename tried at the next, and a later re-read renames nothing', async () => {
  const w = await world();
  await w.at('first-review');
  await w.at('derive');
  await w.at('additional-review');
  await w.at('execute');
  const [first, derive, rounds, execute] = w.discord.threadList();
  // As the bridge kept them before threads were numbered: their stage's full name, no number kept.
  for (const thread of [first, derive, rounds, execute]) {
    thread.name = thread.name.replace(/^\d+\. /, '');
  }
  derive.archived = true;
  const before = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.ok(before !== undefined);
  await rememberMissionStages(w.workspaceState, BRIDGE.path, { stage: before.stage, threads: before.threads, rounds: before.rounds });

  w.discord.refuse(`PATCH /channels/${execute.id}`);
  w.discord.sent.length = 0;
  const told = await w.at('execute');
  assert.deepStrictEqual(told, [
    {
      mission: BRIDGE.path,
      text: `Discord refused to rename the thread of the stage Execute tasks of the mission ${BRIDGE.path} to 4. Execute tasks: 403 Missing Permissions (50013).`,
    },
  ]);
  assert.deepStrictEqual(w.discord.writes(), [
    { method: 'PATCH', route: `/channels/${first.id}`, body: { name: '1. First review round' } },
    { method: 'PATCH', route: `/channels/${rounds.id}`, body: { name: '3. Additional review round' } },
    { method: 'PATCH', route: `/channels/${derive.id}`, body: { name: '2. Derive tasks' } },
    { method: 'PATCH', route: `/channels/${derive.id}`, body: { name: '2. Derive tasks', archived: false } },
    { method: 'PATCH', route: `/channels/${derive.id}`, body: { archived: true } },
    { method: 'PATCH', route: `/channels/${execute.id}`, body: { name: '4. Execute tasks' } },
  ], 'each renamed by the name alone, numbered in the order made, the archived one renamed open and archived again at once, and nothing posted');
  assert.deepStrictEqual(
    [first, derive, rounds, execute].map((each) => each.name),
    ['1. First review round', '2. Derive tasks', '3. Additional review round', 'Execute tasks'],
  );
  assert.strictEqual(derive.archived, true, 'the archived thread stands archived as it was');

  w.discord.sent.length = 0;
  assert.deepStrictEqual(await w.at('execute'), []);
  assert.deepStrictEqual(w.discord.writes(), [{ method: 'PATCH', route: `/channels/${execute.id}`, body: { name: '4. Execute tasks' } }], 'the refused rename alone is tried again');
  assert.strictEqual(execute.name, '4. Execute tasks');

  w.discord.sent.length = 0;
  await w.at('execute');
  await w.at('derive');
  assert.ok(!w.discord.writes().some((each) => each.method === 'PATCH' && w.discord.threads.has(each.route.slice('/channels/'.length))), 'a later re-read renames nothing');
  await w.at('finish');
  assert.strictEqual(w.discord.threadList().at(-1)?.name, '5. Finish', 'a stage reached afterwards carries the number after the standing ones');
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path].numbers, {
    'first-review': 1,
    'additional-review': 3,
    derive: 2,
    execute: 4,
    finish: 5,
  });
});

test('a standing thread whose rename Discord answers is gone is made again at once if it is the current stage’s, keeping its number, nothing told', async () => {
  const w = await world();
  await w.at('first-review');
  await w.at('derive');
  const derive = w.discord.thread('2. Derive tasks');
  const before = storedBridgeState(w.workspaceState).missionStages?.[BRIDGE.path];
  assert.ok(before !== undefined);
  await rememberMissionStages(w.workspaceState, BRIDGE.path, { stage: before.stage, threads: before.threads });
  w.discord.threads.delete(derive.id);
  w.discord.messages.delete(derive.id);

  assert.deepStrictEqual(await w.at('derive'), [], 'nothing is told');
  const remade = w.discord.thread('2. Derive tasks');
  assert.notStrictEqual(remade.id, derive.id);
  assert.strictEqual(w.discord.thread('1. First review round').parent, w.channel());
  assert.strictEqual(linkOf(w.status()), stageLinkLine(remade.id));
});

test('the stages are kept in the bridge store, read field by field, and forgotten with the mission channel and by Disconnect', async () => {
  const w = await world();
  await w.at('derive');
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages, {
    [BRIDGE.path]: { stage: 'derive', threads: { derive: w.discord.thread('1. Derive tasks').id }, numbers: { derive: 1 }, names: { derive: '1. Derive tasks' } },
  });

  assert.deepStrictEqual(
    readBridgeState({
      missionStages: {
        a: {
          stage: 'nowhere',
          threads: { derive: 'x', execute: '5' },
          numbers: { derive: 0, execute: 2, finish: 1.5, nowhere: 3 },
          names: { derive: '', execute: '2. Execute tasks', finish: 'x'.repeat(101) },
          opening: 7,
          rounds: -1,
          roundDue: 'yes',
        },
        b: 3,
      },
    }).missionStages,
    { a: { threads: { execute: '5' }, numbers: { execute: 2 }, names: { execute: '2. Execute tasks' } } },
    'a field not in form is passed over',
  );
  assert.throws(() => rememberMissionStages(w.workspaceState, BRIDGE.path, { threads: {}, numbers: { derive: 0 } }), /Not a mission path and its stages/);
  assert.throws(() => rememberMissionStages(w.workspaceState, BRIDGE.path, { threads: {}, names: { derive: '' } }), /Not a mission path and its stages/);

  await forgetMissionChannel(w.workspaceState, BRIDGE.path);
  assert.deepStrictEqual(storedBridgeState(w.workspaceState).missionStages, undefined);

  const v = await world();
  await v.at('execute');
  await disconnect(v.workspaceState);
  assert.strictEqual(storedBridgeState(v.workspaceState).missionStages, undefined);
});
