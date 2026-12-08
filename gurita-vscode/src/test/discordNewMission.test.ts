import { test } from 'node:test';
import * as assert from 'node:assert';
import { BOOTSTRAP_REASON } from '../bootstrapOffer';
import { COMPONENT } from '../discordButtons';
import { COMPONENT as MODAL_COMPONENT } from '../discordModals';
import { CALLBACK_TYPE, INTERACTION_TYPE, answerInteraction, startedAnswer } from '../discordInteractions';
import { GOAL_LABEL, INPUT_LIMIT, MODAL_CALLBACK } from '../discordModals';
import {
  NEW_MISSION_TEXT,
  NOT_BOOTSTRAPPED_TEXT,
  NewMissionKeeper,
  keepNewMissionMessage,
  newMissionBody,
  newMissionButtons,
  newMissionContent,
  noMissionEndText,
  postNoMissionEnd,
  startingLabel,
} from '../discordNewMission';
import { DiscordRest, type DiscordRequestInit, type DiscordResponse } from '../discordRest';
import { BRIDGE_KEY, disconnect, rememberIds, rememberNewMissionMessage, storedBridgeState } from '../discordStore';
import type { PageAction } from '../pane';
import type { StartingButton, StartingOffer } from '../startingRows';

// The `new-mission` channel of a connected project against a scripted Discord: a fake request
// function holds the channel's messages and pins, answers every request from them, and records each
// with its body, so a test pins the standing message posted, pinned, and edited, its buttons and the
// modals they open, and the end of a run of no mission posted there. No network connection is opened.

const TOKEN = 'bot-token';
const SERVER = '2200000000000000002';
const CATEGORY = '4400000000000000004';
const NEW_MISSION = '5500000000000000005';
const OTHER_CHANNEL = '5500000000000000099';
const LISTED = '3300000000000000003';
const API = 'https://discord.com/api/v10';

interface Sent {
  method: string;
  route: string;
  body?: any;
}

/** A small model of Discord holding channels, their messages, and their pins. */
class FakeDiscord {
  readonly sent: Sent[] = [];
  readonly messages = new Map<string, { id: string; content: string; components?: unknown[] }[]>([
    [NEW_MISSION, []],
    [OTHER_CHANNEL, []],
  ]);
  readonly pins = new Map<string, Set<string>>();
  readonly refusals = new Map<string, { status: number; body: unknown }>();
  private next = 9000000000000000000n;

  routes(): string[] {
    return this.sent.map(({ method, route }) => `${method} ${route}`);
  }

  timeline(channel: string): string[] {
    return (this.messages.get(channel) ?? []).map((each) => each.content);
  }

  pinned(channel: string): string[] {
    const pins = this.pins.get(channel) ?? new Set();
    return (this.messages.get(channel) ?? []).filter((each) => pins.has(each.id)).map((each) => each.content);
  }

  deleteMessage(channel: string, id: string): void {
    this.messages.set(channel, (this.messages.get(channel) ?? []).filter((each) => each.id !== id));
    this.pins.get(channel)?.delete(id);
  }

  readonly request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API), `only Discord's API is reached, not ${url}`);
    const route = url.slice(API.length);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    this.sent.push({ method: init.method, route, ...(body === undefined ? {} : { body }) });
    const refused = this.refusals.get(`${init.method} ${route}`);
    const [status, reply] = refused !== undefined ? [refused.status, refused.body] : this.answer(init.method, route, body);
    return { status, headers: { get: () => null }, text: () => Promise.resolve(reply === undefined ? '' : JSON.stringify(reply)) };
  };

  private answer(method: string, route: string, body: any): [number, unknown] {
    if (route.startsWith('/interactions/')) {
      return [204, undefined];
    }
    let match = /^\/channels\/(\d+)\/messages$/.exec(route);
    if (match && method === 'POST') {
      const channel = this.messages.get(match[1]);
      if (channel === undefined) {
        return [404, { message: 'Unknown Channel', code: 10003 }];
      }
      assert.deepStrictEqual(body.allowed_mentions, { parse: [] }, 'no post allows a mention');
      const message = { id: (this.next++).toString(), content: body.content, ...(body.components ? { components: body.components } : {}) };
      channel.push(message);
      return [200, message];
    }
    match = /^\/channels\/(\d+)\/messages\/(\d+)$/.exec(route);
    if (match && method === 'PATCH') {
      const message = (this.messages.get(match[1]) ?? []).find((each) => each.id === match![2]);
      if (message === undefined) {
        return [404, { message: 'Unknown Message', code: 10008 }];
      }
      assert.deepStrictEqual(body.allowed_mentions, { parse: [] }, 'no edit allows a mention');
      message.content = body.content;
      message.components = body.components;
      return [200, message];
    }
    match = /^\/channels\/(\d+)\/messages\/pins\/(\d+)$/.exec(route);
    if (match && method === 'PUT') {
      const pins = this.pins.get(match[1]) ?? new Set<string>();
      pins.add(match[2]);
      this.pins.set(match[1], pins);
      return [204, undefined];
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

/** A connected project's store, its `new-mission` channel remembered. */
async function connectedStorage(): Promise<ReturnType<typeof storage>> {
  const workspaceState = storage();
  await workspaceState.update(BRIDGE_KEY, { serverId: SERVER, categoryName: 'Gurita', actingUsers: [LISTED] });
  await rememberIds(workspaceState, { categoryId: CATEGORY, newMissionChannelId: NEW_MISSION });
  return workspaceState;
}

/** An offer of the recipe `recipe` on its variants `variants`, the one at `selected` selected. */
function offered(recipe: string, variants: string[], selected = 0): StartingOffer {
  return { state: 'offered', recipe, variants: variants.map((name) => ({ name, lines: [`claude -p "/gurita:${recipe}"`] })), selected };
}

const OFFERS: Record<StartingButton, StartingOffer> = {
  bootstrap: offered('init-mission-base-workflow', ['default']),
  discussGoal: offered('discuss-mission-goal', ['default']),
  defineMission: offered('define-mission-goal', ['default', 'Opus deep'], 1),
};

test("the channel's message says what it is for and draws New mission and Define mission, the bootstrap offer above them only while the project is not bootstrapped", () => {
  const bootstrapped = newMissionButtons(OFFERS, false);
  assert.deepStrictEqual(
    bootstrapped.map((button) => button.label),
    ['New mission', 'Define mission (Opus deep)'],
    'the two controls, in the side-bar view\'s order, Define mission naming its variant since its recipe offers two',
  );
  assert.deepStrictEqual(
    bootstrapped.map((button) => button.action),
    [
      { kind: 'startingRow', button: 'discussGoal', values: {} },
      { kind: 'startingRow', button: 'defineMission', values: {} },
    ],
    "each starts the side-bar row's own run",
  );
  assert.deepStrictEqual(
    bootstrapped.map((button) => button.asks),
    [['goal'], ['goal', 'scope']],
    "each asks, in a modal, for what the row's click asks for",
  );
  assert.strictEqual(newMissionContent(false), NEW_MISSION_TEXT);
  const body = newMissionBody(bootstrapped, false);
  assert.deepStrictEqual(body.allowed_mentions, { parse: [] });
  assert.deepStrictEqual(
    (body.components as any[]).map((row) => row.components.map((each: any) => [each.type, each.label, each.custom_id])),
    [bootstrapped.map((button) => [COMPONENT.button, button.label, button.key])],
    'the buttons stand on one row, each carrying its key',
  );

  const offering = newMissionButtons(OFFERS, true);
  assert.deepStrictEqual(offering.map((button) => button.label), ['Bootstrap the workflow', 'New mission', 'Define mission (Opus deep)'], 'the bootstrap offer stands first while it stands');
  assert.deepStrictEqual(offering[0].action, { kind: 'startingRow', button: 'bootstrap', values: {} });
  assert.strictEqual(offering[0].asks, undefined, 'the bootstrap offer asks for nothing');
  assert.deepStrictEqual(offering.slice(1).map((button) => button.key), bootstrapped.map((button) => button.key), 'the two controls keep their keys');
  assert.strictEqual(newMissionContent(true), `${NEW_MISSION_TEXT}\n${NOT_BOOTSTRAPPED_TEXT}`);
  assert.ok(NOT_BOOTSTRAPPED_TEXT.includes('\\#\\# Mission Workflow'), `the reason is shown as written: ${NOT_BOOTSTRAPPED_TEXT}`);
  assert.ok(BOOTSTRAP_REASON.includes('## Mission Workflow'));
});

test("a button's key is drawn for the variant selected, so a selection changed since makes it stale, and a control with no variant to run is drawn by its name alone, its click refused by the start", () => {
  const [, before] = newMissionButtons(OFFERS, false);
  const [, after] = newMissionButtons({ ...OFFERS, defineMission: offered('define-mission-goal', ['default', 'Opus deep'], 0) }, false);
  assert.strictEqual(after.label, 'Define mission (default)');
  assert.notStrictEqual(after.key, before.key, 'another variant selected gives another key');
  const [, again] = newMissionButtons(OFFERS, false);
  assert.strictEqual(again.key, before.key, 'the same selection gives the same key');
  const [refused] = newMissionButtons({ ...OFFERS, discussGoal: { state: 'refused', cause: 'The actions could not be read.' } }, false);
  assert.strictEqual(refused.label, 'New mission');
  const [single] = newMissionButtons(OFFERS, false);
  assert.strictEqual(single.label, 'New mission', 'a recipe of one variant names none');
});

test("a click on New mission or Define mission opens the goal's modal, capped at 4,000 characters, Define mission's asking for the scope too, and the bootstrap offer starts at once; a submission starts the row's run with the values as typed", async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const buttons = newMissionButtons(OFFERS, true);
  const started: PageAction[] = [];
  const desk = {
    rest,
    actingUsers: [LISTED],
    buttons: () => buttons,
    start: (action: PageAction) => (started.push(action), Promise.resolve({ state: 'started' as const })),
    redraw: () => assert.fail('nothing is stale'),
  };
  const interaction = (key: string, type: number = INTERACTION_TYPE.component, data: Record<string, unknown> = {}) => ({
    id: '7700000000000000007',
    application_id: '1100000000000000001',
    type,
    token: 'interaction-token',
    data: { custom_id: key, ...data },
    member: { user: { id: LISTED } },
    message: { id: '6600000000000000006', channel_id: NEW_MISSION },
  });
  const [bootstrap, newMission, defineMission] = buttons;

  assert.strictEqual(await answerInteraction(interaction(newMission.key), desk), 'asked');
  const goalModal = discord.sent[discord.sent.length - 1].body;
  assert.strictEqual(goalModal.type, MODAL_CALLBACK);
  assert.strictEqual(goalModal.data.custom_id, newMission.key);
  assert.deepStrictEqual(
    goalModal.data.components.map((each: any) => [each.label, each.component.custom_id, each.component.max_length]),
    [[GOAL_LABEL, 'goal', INPUT_LIMIT]],
    "New mission's modal holds the goal's one input, capped at Discord's 4,000 characters",
  );
  assert.strictEqual(await answerInteraction(interaction(defineMission.key), desk), 'asked');
  assert.deepStrictEqual(
    discord.sent[discord.sent.length - 1].body.data.components.map((each: any) => each.component.custom_id),
    ['goal', 'scope'],
    "Define mission's asks for the goal, then the scope",
  );
  assert.deepStrictEqual(started, [], 'opening a modal starts nothing');

  const submitted = {
    components: [
      { type: MODAL_COMPONENT.label, component: { type: 4, custom_id: 'goal', value: '  A goal, as typed.\n' } },
      { type: MODAL_COMPONENT.label, component: { type: 4, custom_id: 'scope', value: 'pkg' } },
    ],
  };
  assert.strictEqual(await answerInteraction(interaction(defineMission.key, INTERACTION_TYPE.modalSubmit, submitted), desk), 'started');
  assert.deepStrictEqual(started.pop(), { kind: 'startingRow', button: 'defineMission', values: { goal: '  A goal, as typed.\n', scope: 'pkg' } });
  assert.strictEqual(discord.sent[discord.sent.length - 1].body.data.content, startedAnswer(defineMission.label));

  assert.strictEqual(await answerInteraction(interaction(bootstrap.key), desk), 'started');
  assert.deepStrictEqual(started.pop(), { kind: 'startingRow', button: 'bootstrap', values: {} });
  assert.strictEqual(discord.sent[discord.sent.length - 1].body.type, CALLBACK_TYPE.message, 'the bootstrap offer opens no modal');
});

test('the message is posted and pinned once, its id kept beside the channel, edited only where it changed, and posted anew into a channel made since', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  const drawn: { shown?: string } = {};
  const plain = newMissionBody(newMissionButtons(OFFERS, false), false);

  assert.deepStrictEqual(await keepNewMissionMessage({ rest, workspaceState, body: plain }, drawn, false), []);
  const posted = storedBridgeState(workspaceState).newMissionMessage;
  assert.ok(posted !== undefined && posted.channel === NEW_MISSION, 'its id is kept beside the channel');
  assert.deepStrictEqual(discord.routes(), [`POST /channels/${NEW_MISSION}/messages`, `PUT /channels/${NEW_MISSION}/messages/pins/${posted.message}`]);
  assert.deepStrictEqual(discord.pinned(NEW_MISSION), [NEW_MISSION_TEXT]);

  discord.sent.length = 0;
  await keepNewMissionMessage({ rest, workspaceState, body: plain }, drawn, false);
  assert.deepStrictEqual(discord.routes(), [], 'an unchanged message is left as it stands');

  const offering = newMissionBody(newMissionButtons(OFFERS, true), true);
  await keepNewMissionMessage({ rest, workspaceState, body: offering }, drawn, false);
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${NEW_MISSION}/messages/${posted.message}`], 'a changed one is edited in place');
  assert.deepStrictEqual(discord.timeline(NEW_MISSION), [newMissionContent(true)]);
  assert.deepStrictEqual(
    (discord.messages.get(NEW_MISSION)?.[0].components as any[])[0].components.map((each: any) => each.label),
    ['Bootstrap the workflow', 'New mission', 'Define mission (Opus deep)'],
  );

  // At a setup a message deleted in Discord is posted and pinned anew.
  discord.deleteMessage(NEW_MISSION, posted.message);
  discord.sent.length = 0;
  await keepNewMissionMessage({ rest, workspaceState, body: offering }, drawn, true);
  const restored = storedBridgeState(workspaceState).newMissionMessage;
  assert.ok(restored !== undefined && restored.message !== posted.message);
  assert.deepStrictEqual(discord.pinned(NEW_MISSION), [newMissionContent(true)]);

  // A setup that made the channel afresh: the message kept for the old one is not edited there.
  await rememberIds(workspaceState, { newMissionChannelId: OTHER_CHANNEL });
  discord.sent.length = 0;
  await keepNewMissionMessage({ rest, workspaceState, body: offering }, drawn, false);
  assert.strictEqual(discord.routes()[0], `POST /channels/${OTHER_CHANNEL}/messages`);
  assert.strictEqual(storedBridgeState(workspaceState).newMissionMessage?.channel, OTHER_CHANNEL);
  assert.deepStrictEqual(discord.timeline(OTHER_CHANNEL), [newMissionContent(true)]);

  // A disconnect forgets it, and a project with no channel remembered sends nothing.
  await disconnect(workspaceState);
  assert.strictEqual(storedBridgeState(workspaceState).newMissionMessage, undefined);
  discord.sent.length = 0;
  assert.deepStrictEqual(await keepNewMissionMessage({ rest, workspaceState, body: offering }, {}, false), []);
  assert.deepStrictEqual(discord.routes(), []);
});

test('a refused keeping is answered once until a keeping meets none, and at every setup', async () => {
  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  const keeper = new NewMissionKeeper();
  const body = newMissionBody(newMissionButtons(OFFERS, false), false);
  discord.refusals.set(`POST /channels/${NEW_MISSION}/messages`, { status: 403, body: { message: 'Missing Access', code: 50001 } });
  const first = await keeper.keep({ rest, workspaceState, body });
  assert.strictEqual(first.length, 1);
  assert.ok(first[0].includes('Missing Access'), first[0]);
  assert.deepStrictEqual(await keeper.keep({ rest, workspaceState, body }), [], 'a refusal standing is told once');
  assert.deepStrictEqual(await keeper.keep({ rest, workspaceState, body }, true), first, 'and again at a setup');
  discord.refusals.clear();
  assert.deepStrictEqual(await keeper.keep({ rest, workspaceState, body }), []);
  assert.strictEqual(discord.pinned(NEW_MISSION).length, 1);
  keeper.forget();
  discord.sent.length = 0;
  await keeper.keep({ rest, workspaceState, body });
  assert.deepStrictEqual(discord.routes(), [`PATCH /channels/${NEW_MISSION}/messages/${storedBridgeState(workspaceState).newMissionMessage?.message}`], 'a forgotten drawing is edited afresh');
});

test("the end of a run of no mission is posted into the channel, naming its control and variant, and for a stopped chain the line it stopped on", async () => {
  assert.strictEqual(startingLabel('define-mission-goal'), 'Define mission');
  assert.strictEqual(startingLabel('discuss-mission-goal'), 'New mission');
  assert.strictEqual(startingLabel('init-mission-base-workflow'), 'Bootstrap the workflow');
  assert.strictEqual(startingLabel('own-recipe'), 'own-recipe');
  assert.strictEqual(noMissionEndText({ recipe: 'define-mission-goal', variant: 'Opus deep', end: { outcome: 'finished' } }), '**Define mission** (Opus deep) finished.');
  assert.strictEqual(
    noMissionEndText({ recipe: 'init-mission-base-workflow', end: { outcome: 'stopped', line: 1, total: 1, skill: 'init-mission-base-workflow' } }),
    '**Bootstrap the workflow** stopped at line 1 of 1 (init-mission-base-workflow).',
  );
  assert.strictEqual(noMissionEndText({ recipe: 'discuss-mission-goal', variant: 'default', end: { outcome: 'stopped' } }), '**New mission** (default) stopped.');

  const discord = new FakeDiscord();
  const rest = new DiscordRest({ token: TOKEN, request: discord.request });
  const workspaceState = await connectedStorage();
  await rememberNewMissionMessage(workspaceState, { channel: NEW_MISSION, message: '6600000000000000006' });
  const run = { recipe: 'define-mission-goal', variant: 'default', end: { outcome: 'finished' as const } };
  assert.strictEqual(await postNoMissionEnd(rest, workspaceState, run), undefined);
  assert.deepStrictEqual(discord.routes(), [`POST /channels/${NEW_MISSION}/messages`]);
  assert.deepStrictEqual(discord.timeline(NEW_MISSION), ['**Define mission** (default) finished.']);
  assert.deepStrictEqual(discord.pinned(NEW_MISSION), [], 'the end is not pinned');

  discord.refusals.set(`POST /channels/${NEW_MISSION}/messages`, { status: 403, body: { message: 'Missing Permissions', code: 50013 } });
  const refusal = await postNoMissionEnd(rest, workspaceState, run);
  assert.ok(refusal !== undefined && refusal.includes('Missing Permissions'), refusal);

  await disconnect(workspaceState);
  discord.sent.length = 0;
  assert.strictEqual(await postNoMissionEnd(rest, workspaceState, run), undefined);
  assert.deepStrictEqual(discord.routes(), [], 'no channel remembered, nothing posted');
});
