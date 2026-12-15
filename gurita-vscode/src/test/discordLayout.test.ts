import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { type LayoutInput, type LayoutMission, keepLayout } from '../discordLayout';
import { DiscordRest } from '../discordRest';
import { rememberIds, setServerId, storedBridgeState } from '../discordStore';
import { type MissionDocuments, documentFacts } from '../documents';
import { parseIdeaDocument } from '../ideaDocument';
import type { Question } from '../questions';
import { FakeServer, SERVER_ID } from './fakeServer';

// One keeping of the inbox, the finished posts, and the mission posts together, against one scripted
// server: what each keeps by itself is tested beside its own module.

const ALPHA = { path: 'pkg/mission_alpha/', title: 'Alpha' };
const BETA = { path: 'mission_beta/', title: 'Beta' };

/** A live mission with `open` questions, each carrying a pick. */
function live(mission: { path: string; title: string }, open = 0): LayoutMission {
  const questions: MissionDocuments['questions'] = {
    state: 'read',
    questions: Array.from({ length: open }, (_, index): Question => ({ id: `Q${index + 1}`, question: 'Why?', principles: [], dependsOn: [], alternatives: [] })),
  };
  const tasks: MissionDocuments['tasks'] = { state: 'read', remaining: [] };
  return {
    mission,
    documents: { introduction: { state: 'read', title: mission.title, goal: 'A goal.' }, questions, tasks, facts: documentFacts(questions, tasks) },
    workflow: { step: 'derive', defaultPane: 'questions' },
    run: { running: false },
    facts: { sessions: [] },
  };
}

async function project(): Promise<{ server: FakeServer; input: Pick<LayoutInput, 'rest' | 'workspaceState' | 'done' | 'whole' | 'finishes'> }> {
  const map = new Map<string, unknown>();
  const workspaceState = {
    get: (key: string) => map.get(key),
    update: (key: string, value: unknown) => (map.set(key, JSON.parse(JSON.stringify(value))), Promise.resolve()),
  } as LayoutInput['workspaceState'];
  const server = new FakeServer();
  await setServerId(workspaceState, SERVER_ID);
  await rememberIds(workspaceState, server.setUp());
  return {
    server,
    input: {
      rest: new DiscordRest({ token: 'bot-token', request: server.request }),
      workspaceState,
      done: () => Promise.resolve('3 of 5'),
      whole: (mission) => Promise.resolve({ path: `${mission}requirements.md` }),
      finishes: { read: () => Promise.resolve([]), busy: new Set() },
    },
  };
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordLayout.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test("one keeping posts the open waits first, then makes every live mission's post, its counts read only once the inbox is kept", async () => {
  const { server, input } = await project();
  const before: number[] = [];
  const done = (): Promise<string> => {
    before.push(server.inbox().length);
    return Promise.resolve('3 of 5');
  };
  assert.deepStrictEqual(await keepLayout({ ...input, done, missions: [live(ALPHA, 2), live(BETA)] }), []);
  assert.deepStrictEqual(before, [1, 1], 'the wait stood already when each count was read');
  const tags = storedBridgeState(input.workspaceState).stateTags;
  assert.deepStrictEqual(server.postsIn('active-missions').map((each) => [each.name, each.tags]), [
    ['Alpha', [tags?.waiting]],
    ['Beta', [tags?.idle]],
  ]);
  assert.ok(JSON.stringify(server.postsIn('active-missions')[0].message).includes('3 of 5'));
  server.assertNoOldLayout();
});

test('a mission finished since has its post moved to finished-missions by the same keeping, its open wait settled', async () => {
  const { server, input } = await project();
  await keepLayout({ ...input, missions: [live(ALPHA, 1), live(BETA)] });
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const finishes: LayoutInput['finishes'] = { read: () => Promise.resolve([{ path: ALPHA.path, title: 'Alpha', date: tomorrow, summary: '- Done.' }]), busy: new Set() };
  assert.deepStrictEqual(await keepLayout({ ...input, finishes, missions: [live(BETA)] }), []);
  assert.deepStrictEqual(server.inbox(), []);
  assert.deepStrictEqual(server.postsIn('active-missions').map((each) => each.name), ['Beta']);
  assert.deepStrictEqual(server.postsIn('finished-missions').map((each) => each.name), ['Alpha']);
  server.assertNoOldLayout();
});

test('the same keeping keeps a post per idea, and ideas that did not read leave every post as it stands', async () => {
  const { server, input } = await project();
  const document = parseIdeaDocument('# Spark\n\n## Goal\n\nA goal.\n');
  const ideas: LayoutInput['ideas'] = {
    ideas: [{ path: 'ideas/spark/', title: 'Spark', document, state: { state: 'no-review' } }],
    whole: (idea) => Promise.resolve({ path: `${idea}idea.md` }),
  };
  assert.deepStrictEqual(await keepLayout({ ...input, missions: [live(BETA)], ideas }), []);
  assert.deepStrictEqual(server.postsIn('development-ideas').map((each) => each.name), ['Spark']);
  assert.deepStrictEqual(server.postsIn('active-missions').map((each) => each.name), ['Beta']);
  server.take();
  assert.deepStrictEqual(await keepLayout({ ...input, missions: [live(BETA)] }), []);
  assert.deepStrictEqual(server.take(), [], 'no idea is taken as gone while they do not read');
  assert.deepStrictEqual(await keepLayout({ ...input, missions: [live(BETA)], ideas: { ...ideas, ideas: [] } }), []);
  assert.deepStrictEqual(server.postsIn('development-ideas'), []);
  server.assertNoOldLayout();
});

test("a listed idea's stopped run waits in the same inbox, its open questions opening no wait, and the wait stands while the ideas do not read and goes once the run no longer waits or the idea is gone", async () => {
  const { server, input } = await project();
  const document = parseIdeaDocument('# Spark\n\n## Goal\n\nA goal.\n\n## Open questions\n\n### Where It Lives\n\nWhere?\n');
  const ideas: LayoutInput['ideas'] = {
    ideas: [{ path: 'ideas/spark/', title: 'Spark', document, state: { state: 'open-questions', count: 1 } }],
    whole: (idea) => Promise.resolve({ path: `${idea}idea.md` }),
  };
  const what = 'review-mission-idea stopped at line 1 of 1 (review-mission-idea)';
  const ideaRuns: LayoutInput['ideaRuns'] = new Map([['ideas/spark/', { stopped: true, facts: { last: `Last run: ${what}`, stopped: { started: 7, what }, sessions: [] } }]]);
  const missions = [live(BETA)];
  await keepLayout({ ...input, missions, ideas });
  assert.deepStrictEqual(server.inbox(), [], 'an open question is no wait');
  assert.deepStrictEqual(await keepLayout({ ...input, missions, ideas, ideaRuns }), []);
  assert.deepStrictEqual(server.inbox().map((each) => each.content), [`**Spark**: ${what}. It is settled at the machine.`]);
  server.take();
  await keepLayout({ ...input, missions, ideaRuns });
  assert.deepStrictEqual(server.take(), [], 'ideas that do not read leave it as it stands');
  await keepLayout({ ...input, missions, ideas, ideaRuns: new Map() });
  assert.deepStrictEqual(server.inbox(), []);
  await keepLayout({ ...input, missions, ideas, ideaRuns });
  assert.strictEqual(server.inbox().length, 1);
  await keepLayout({ ...input, missions, ideas: { ...ideas, ideas: [] }, ideaRuns });
  assert.deepStrictEqual(server.inbox(), [], 'the idea gone');
  server.assertNoOldLayout();
});

test('a refusal met in the inbox leaves the posts kept, both answered', async () => {
  const { server, input } = await project();
  server.script = ({ method, route }) =>
    method === 'POST' && (route.endsWith('/messages') || server.postsIn('active-missions').length === 1) ? { status: 400, body: { message: 'Invalid Form Body', code: 50035 } } : undefined;
  const refused = await keepLayout({ ...input, missions: [live(ALPHA, 1), live(BETA)] });
  assert.deepStrictEqual(refused.map((each) => ('mission' in each ? each.mission : each.idea)), [ALPHA.path, BETA.path]);
  assert.deepStrictEqual(server.postsIn('active-missions').map((each) => each.name), ['Alpha']);
});
