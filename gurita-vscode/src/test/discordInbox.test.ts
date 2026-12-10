import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FaultWatch } from '../discordFaults';
import { InboxKeeper, type InboxInput, type InboxWait, inboxText, inboxWait, keepInbox } from '../discordInbox';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse, SUPPRESS_NOTIFICATIONS } from '../discordRest';
import type { RunFacts } from '../discordRunFacts';
import type { StatusInput } from '../discordStatus';
import { rememberIds, setActingUsers, setServerId, storedBridgeState } from '../discordStore';
import { type MissionDocuments, documentFacts } from '../documents';
import type { Question } from '../questions';

// The inbox against a scripted Discord: a fake request function answers each route from a small
// model of one server's text channels and their messages, answering 404 for what is gone, and a test
// scripts any other refusal. Every request is recorded with its body, so a test pins exactly what
// was sent. No network connection is opened.

const API = 'https://discord.com/api/v10';
const SERVER = '2200000000000000002';
const CATEGORY = '2200000000000000010';
const INBOX = '2200000000000000012';
const USERS = ['400000000000000001', '400000000000000002'];
const MENTIONS = `<@${USERS[0]}> <@${USERS[1]}>`;
const ALPHA = { path: 'pkg/mission_alpha/', title: 'Alpha *mission*' };
const BETA = { path: 'mission_beta/', title: 'Beta' };
const STARTED = 1_765_000_000;

interface Sent {
  method: string;
  route: string;
  body?: any;
}

class FakeDiscord {
  readonly sent: Sent[] = [];
  /** Each standing channel's messages by id, each as its body. */
  readonly channels = new Map<string, Map<string, any>>([[INBOX, new Map()]]);
  category = true;
  /** The reply a test scripts for a request, the model's own where it gives none. */
  script: (sent: Sent) => [number, unknown] | undefined = () => undefined;
  /** Awaited before each reply, while a test holds one back. */
  hold: Promise<void> | undefined;
  readonly watch = new FaultWatch();
  readonly rest = new DiscordRest({ token: 'bot-token', request: (url, init) => this.request(url, init), watch: this.watch });
  private next = 9000000000000000000n;

  take(): Sent[] {
    return this.sent.splice(0);
  }

  /** What stands in the channel `channel`, by its messages' texts. */
  texts(channel = INBOX): string[] {
    return [...(this.channels.get(channel)?.values() ?? [])].map((body) => body.content);
  }

  private async request(url: string, init: DiscordRequestInit): Promise<DiscordResponse> {
    assert.ok(url.startsWith(API));
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    const sent: Sent = { method: init.method, route: url.slice(API.length), ...(body === undefined ? {} : { body }) };
    this.sent.push(sent);
    await this.hold;
    const [status, reply] = this.script(sent) ?? this.answer(sent);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(reply === undefined ? '' : JSON.stringify(reply)) };
  }

  private answer({ method, route, body }: Sent): [number, unknown] {
    const unknownChannel: [number, unknown] = [404, { message: 'Unknown Channel', code: 10003 }];
    if (method === 'GET' && route === '/applications/@me') {
      return [200, { id: '1', bot: { id: '1100000000000000001' } }];
    }
    if (method === 'GET' && route === `/channels/${CATEGORY}`) {
      return this.category ? [200, { id: CATEGORY, type: 4, permission_overwrites: [] }] : unknownChannel;
    }
    if (method === 'POST' && route === `/guilds/${SERVER}/channels`) {
      const id = (this.next++).toString();
      this.channels.set(id, new Map());
      return [201, { ...body, id }];
    }
    const named = /^\/channels\/([0-9]+)\/messages(?:\/([0-9]+))?$/.exec(route);
    assert.ok(named !== null, `${method} ${route}`);
    const messages = this.channels.get(named[1]);
    if (messages === undefined) {
      return unknownChannel;
    }
    if (method === 'POST' && named[2] === undefined) {
      const id = (this.next++).toString();
      messages.set(id, body);
      return [200, { id }];
    }
    if (!messages.has(named[2])) {
      return [404, { message: 'Unknown Message', code: 10008 }];
    }
    if (method === 'DELETE') {
      messages.delete(named[2]);
      return [204, undefined];
    }
    assert.strictEqual(method, 'PATCH');
    messages.set(named[2], { ...messages.get(named[2]), ...body });
    return [200, { id: named[2] }];
  }
}

type Storage = InboxInput['workspaceState'];

function storage(): Storage {
  const map = new Map<string, unknown>();
  return {
    get: (key: string) => map.get(key),
    update: (key: string, value: unknown) => {
      map.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve();
    },
  } as Storage;
}

/** A project set up in the new layout, with `users` who may act. */
async function connectedProject(users = USERS): Promise<Storage> {
  const state = storage();
  await setServerId(state, SERVER);
  await setActingUsers(state, users);
  await rememberIds(state, { categoryId: CATEGORY, needsYouChannelId: INBOX });
  return state;
}

type Facts = Pick<StatusInput, 'documents' | 'workflow' | 'run' | 'facts'>;

const NO_RUN: RunFacts = { sessions: [] };

/** A mission whose every one of `count` open questions carries a pick, with no run. */
function picks(count: number, over: Partial<Facts> = {}): Facts {
  const questions: MissionDocuments['questions'] = {
    state: 'read',
    questions: Array.from({ length: count }, (_, index): Question => ({ id: `Q${index + 1}`, question: 'Why?', principles: [], dependsOn: [], alternatives: [] })),
  };
  const tasks: MissionDocuments['tasks'] = { state: 'read', remaining: [] };
  return {
    documents: { introduction: { state: 'read', title: 'Alpha', goal: 'A goal.' }, questions, tasks, facts: documentFacts(questions, tasks) },
    workflow: { step: 'derive', defaultPane: 'questions' },
    run: { running: false },
    facts: NO_RUN,
    ...over,
  };
}

/** A mission whose last run, started at `started`, stopped with its terminal open. */
function stopped(started = STARTED, endedOn?: string): Facts {
  const what = 'Review requirements stopped at line 2 of 3 (derive-tasks)';
  return picks(0, {
    run: { running: false, stopped: true },
    facts: { last: `Last run: ${what}`, stopped: { started, what, ...(endedOn === undefined ? {} : { endedOn }) }, sessions: [] },
  });
}

function wait(mission: { path: string; title: string }, facts: Facts): InboxWait {
  const open = inboxWait(mission, facts);
  assert.ok(open !== undefined);
  return open;
}

/** A keeping that is to meet no refusal. */
async function keep(discord: FakeDiscord, workspaceState: Storage, waits: InboxWait[], over: Partial<InboxInput> = {}): Promise<Sent[]> {
  assert.deepStrictEqual(await keepInbox({ rest: discord.rest, workspaceState, waits, ...over }), []);
  return discord.take();
}

function posted(content: string, channel = INBOX): Sent {
  return { method: 'POST', route: `/channels/${channel}/messages`, body: { content, allowed_mentions: { parse: [], users: USERS } } };
}

function keptIds(state: Storage): string[] {
  return (storedBridgeState(state).inboxMessages ?? []).map((each) => each.id);
}

const PICKS_TEXT = `${MENTIONS} **Alpha \\*mission\\***: 3 open questions carry a pick to be approved. They are settled at the machine.`;
const STOPPED_TEXT = `${MENTIONS} **Beta**: Review requirements stopped at line 2 of 3 (derive-tasks). It is settled at the machine.`;

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordInbox.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a mission waits for its picks or its stopped run, the one its state shows, and for nothing while a run goes, a session of its chain open or not', () => {
  assert.strictEqual(wait(ALPHA, picks(3)).key, 'picks');
  assert.strictEqual(inboxWait(ALPHA, picks(0)), undefined, 'no question open');
  assert.strictEqual(inboxWait(ALPHA, picks(3, { workflow: { step: 'additional-review', defaultPane: 'questions' } })), undefined, 'questions still lacking a pick');
  const { run, facts } = stopped();
  assert.strictEqual(wait(ALPHA, picks(3, { run, facts })).key, `stopped ${STARTED}`, 'a stopped run stands before the picks');
  const session = { name: 'Alpha · Review requirements', closing: true };
  const open: RunFacts = { running: 'Review requirements · line 3 of 3', sessions: [{ session, id: 'session_01', text: 'The way in.' }] };
  assert.strictEqual(inboxWait(ALPHA, picks(3, { run: { running: true }, facts: open })), undefined, 'a closing session is no wait');
  assert.strictEqual(inboxWait(ALPHA, picks(3, { run: { running: true }, facts: NO_RUN })), undefined);
});

test('standing recommendations say only how many open questions carry a pick and that they are settled at the machine', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  assert.deepStrictEqual(await keep(discord, state, [wait(ALPHA, picks(3))]), [posted(PICKS_TEXT)], 'no list, no button, mentioning who may act, and so not silent');
  assert.strictEqual(inboxText([], wait(BETA, picks(1))), '**Beta**: 1 open question carries a pick to be approved. It is settled at the machine.');
});

test("a stopped run's message says what stopped, that it is settled at the machine, and the line it ended on where the runner reports one", () => {
  assert.strictEqual(inboxText(USERS, wait(BETA, stopped())), STOPPED_TEXT);
  assert.strictEqual(inboxText(USERS, wait(BETA, stopped(STARTED, 'No *mission* resolved'))), `${STOPPED_TEXT}\nRun ended on: No \\*mission\\* resolved`);
  assert.strictEqual(
    inboxText([], wait(BETA, picks(0, { run: { running: false, stopped: true } }))),
    '**Beta**: its last run stopped. It is settled at the machine.',
    'a run the bridge was never told of',
  );
});

test('the line a run ended on is given whole up to 2,000 characters and cut only past them, no mark parted from its backslash', () => {
  const opening = `${STOPPED_TEXT}\nRun ended on: `;
  const room = 2000 - opening.length;
  const text = (line: string): string => inboxText(USERS, wait(BETA, stopped(STARTED, line)));
  assert.strictEqual(text('a'.repeat(room)), opening + 'a'.repeat(room));
  const cut = text('a'.repeat(room + 1));
  assert.strictEqual(cut, `${opening}${'a'.repeat(room - 6)} (...)`);
  assert.strictEqual(cut.length, 2000);
  for (const lead of ['', 'a']) {
    const marks = text(lead + '*'.repeat(3000));
    assert.ok(marks.length <= 2000 && marks.length >= 1998);
    assert.match(marks.slice(opening.length), /^a?(?:\\\*)+ \(\.\.\.\)$/);
  }
  assert.strictEqual([...text('é😀'.repeat(2000))].length, 2000, 'counted and cut by whole characters');
});

test('each wait is posted once and remembered by id, a window opened again sending nothing for it', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const waits = [wait(ALPHA, picks(3)), wait(BETA, stopped())];
  assert.deepStrictEqual(await keep(discord, state, waits), [posted(PICKS_TEXT), posted(STOPPED_TEXT)]);
  assert.deepStrictEqual(keptIds(state), [...discord.channels.get(INBOX)!.keys()]);
  assert.deepStrictEqual(await keep(discord, state, waits), [], 'nothing but the store was held between the two');
});

test('a settled wait has its message removed, never edited, and the channel is empty once nothing waits', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const alpha = wait(ALPHA, picks(3));
  await keep(discord, state, [alpha, wait(BETA, stopped())]);
  const [first, second] = keptIds(state);
  assert.deepStrictEqual(await keep(discord, state, [alpha]), [{ method: 'DELETE', route: `/channels/${INBOX}/messages/${second}` }]);
  assert.deepStrictEqual(discord.texts(), [PICKS_TEXT]);
  assert.deepStrictEqual(await keep(discord, state, []), [{ method: 'DELETE', route: `/channels/${INBOX}/messages/${first}` }]);
  assert.deepStrictEqual([discord.texts(), keptIds(state)], [[], []]);
  assert.deepStrictEqual(await keep(discord, state, []), []);
  assert.deepStrictEqual(await keep(discord, state, [alpha]), [posted(PICKS_TEXT)], 'recommendations standing anew are posted anew');
});

test('a second run stopping the same way is a wait of its own, the message of the first removed and one posted', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  await keep(discord, state, [wait(BETA, stopped())]);
  const [first] = keptIds(state);
  assert.deepStrictEqual(await keep(discord, state, [wait(BETA, stopped(STARTED + 60))]), [{ method: 'DELETE', route: `/channels/${INBOX}/messages/${first}` }, posted(STOPPED_TEXT)]);
  assert.strictEqual(discord.texts().length, 1);
});

test('while a wait is open its message is edited only where what it says changed, and afresh at a setup', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  await keep(discord, state, [wait(ALPHA, picks(3))]);
  const [id] = keptIds(state);
  const edit = { method: 'PATCH', route: `/channels/${INBOX}/messages/${id}`, body: posted(PICKS_TEXT.replace('3 open', '2 open')).body };
  assert.deepStrictEqual(await keep(discord, state, [wait(ALPHA, picks(2))]), [edit]);
  assert.deepStrictEqual(await keep(discord, state, [wait(ALPHA, picks(2))]), []);
  assert.deepStrictEqual(await keep(discord, state, [wait(ALPHA, picks(2))], { atSetup: true }), [edit]);
  assert.deepStrictEqual(keptIds(state), [id]);
});

test('a message deleted by hand is posted anew while its wait is open, and forgotten once it is settled', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const waits = [wait(ALPHA, picks(3))];
  await keep(discord, state, waits);
  const [old] = keptIds(state);
  discord.channels.get(INBOX)!.clear();
  assert.deepStrictEqual((await keep(discord, state, waits, { atSetup: true })).map(({ method }) => method), ['PATCH', 'POST']);
  assert.notStrictEqual(keptIds(state)[0], old);
  assert.strictEqual(keptIds(state).length, 1);
  discord.channels.get(INBOX)!.clear();
  assert.deepStrictEqual((await keep(discord, state, [])).map(({ method }) => method), ['DELETE']);
  assert.deepStrictEqual(keptIds(state), []);
});

test('a refused post, edit, or removal is answered for its mission, the others kept, and sent again by the next keeping', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const why = '403 Missing Permissions (50013).';
  const refuse = (refused: string): void => {
    discord.script = ({ method, body }) => (method === refused && body?.content !== STOPPED_TEXT ? [403, { message: 'Missing Permissions', code: 50013 }] : undefined);
  };
  const at = async (waits: InboxWait[]): Promise<unknown> => {
    const refusals = await keepInbox({ rest: discord.rest, workspaceState: state, waits });
    discord.script = () => undefined;
    discord.take();
    return refusals;
  };
  const beta = wait(BETA, stopped());
  refuse('POST');
  assert.deepStrictEqual(await at([wait(ALPHA, picks(3)), beta]), [{ mission: ALPHA.path, text: `Discord refused to post the needs-you message of the mission ${ALPHA.path}: ${why}` }]);
  assert.deepStrictEqual(discord.texts(), [STOPPED_TEXT]);
  assert.deepStrictEqual(await keep(discord, state, [wait(ALPHA, picks(3)), beta]), [posted(PICKS_TEXT)]);

  refuse('PATCH');
  assert.deepStrictEqual(await at([wait(ALPHA, picks(2)), beta]), [{ mission: ALPHA.path, text: `Discord refused to edit the needs-you message of the mission ${ALPHA.path}: ${why}` }]);
  assert.deepStrictEqual((await keep(discord, state, [wait(ALPHA, picks(2)), beta])).map(({ method }) => method), ['PATCH']);

  refuse('DELETE');
  assert.deepStrictEqual(await at([beta]), [{ mission: ALPHA.path, text: `Discord refused to remove the settled needs-you message of the mission ${ALPHA.path}: ${why}` }]);
  assert.strictEqual(keptIds(state).length, 2, 'kept to be removed later');
  assert.deepStrictEqual((await keep(discord, state, [beta])).map(({ method }) => method), ['DELETE']);
  assert.deepStrictEqual(discord.texts(), [STOPPED_TEXT]);
});

test('the channel found gone is made again and every open wait posted in it by the same keeping', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const alpha = wait(ALPHA, picks(3));
  await keep(discord, state, [alpha]);
  discord.channels.clear();
  // Alpha's message stands unchanged, so only the one Beta is to be given shows that the channel is gone.
  await keep(discord, state, [alpha, wait(BETA, stopped())]);
  const channel = storedBridgeState(state).needsYouChannelId!;
  assert.notStrictEqual(channel, INBOX);
  assert.deepStrictEqual([...discord.channels.keys()], [channel], 'one channel is made');
  assert.deepStrictEqual(discord.texts(channel).sort(), [PICKS_TEXT, STOPPED_TEXT].sort());
  assert.deepStrictEqual(keptIds(state).sort(), [...discord.channels.get(channel)!.keys()].sort());
  assert.deepStrictEqual(await keep(discord, state, [alpha, wait(BETA, stopped())]), []);
});

test('where the category is gone too nothing is made and the refusal is answered', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  discord.channels.clear();
  discord.category = false;
  assert.deepStrictEqual(await keepInbox({ rest: discord.rest, workspaceState: state, waits: [wait(ALPHA, picks(3))] }), [
    { mission: ALPHA.path, text: "Discord refused to read the category's permission overwrites: 404 Unknown Channel (10003)." },
  ]);
  assert.deepStrictEqual(keptIds(state), []);
});

test('while the list of who may act names no one a wait is posted all the same, silently', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject([]);
  const [sent] = await keep(discord, state, [wait(BETA, stopped())]);
  assert.deepStrictEqual(sent.body, { content: STOPPED_TEXT.slice(MENTIONS.length + 1), allowed_mentions: { parse: [] }, flags: SUPPRESS_NOTIFICATIONS });
});

test('a project whose channel is not remembered gets nothing sent', async () => {
  const discord = new FakeDiscord();
  assert.deepStrictEqual(await keep(discord, storage(), [wait(ALPHA, picks(3))]), []);
});

test('the keeper runs one keeping at a time, so a wait told while one runs is posted once, and one settled meanwhile is removed', async () => {
  const discord = new FakeDiscord();
  const state = await connectedProject();
  const keeper = new InboxKeeper();
  let release: () => void = () => undefined;
  discord.hold = new Promise((resolve) => {
    release = resolve;
  });
  const alpha = wait(ALPHA, picks(3));
  const at = (waits: InboxWait[]) => keeper.keep({ rest: discord.rest, workspaceState: state, waits });
  const calls = [at([alpha]), at([alpha]), at([alpha, wait(BETA, stopped())]), at([wait(BETA, stopped())])];
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(discord.sent.length, 1, 'the others wait for the first');
  release();
  assert.deepStrictEqual(await Promise.all(calls), [[], [], [], []]);
  assert.deepStrictEqual(discord.take().map(({ method }) => method), ['POST', 'DELETE', 'POST']);
  assert.deepStrictEqual(discord.texts(), [STOPPED_TEXT]);
});
