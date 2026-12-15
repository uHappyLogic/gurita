import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { IDEA_STATE_COLOURS } from '../discordGoal';
import { type IdeaPostsInput, type IdeaRefusal, ideaStatusText, keepIdeaPosts } from '../discordIdeaPosts';
import { DiscordRest, SUPPRESS_NOTIFICATIONS } from '../discordRest';
import { type RunFacts, sessionText } from '../discordRunFacts';
import { IDEA_TAG_NAMES, STATE_TAG_NAMES } from '../discordStanding';
import { type IdeaDocumentState, ideaPost, rememberIds, setServerId, storedBridgeState } from '../discordStore';
import { parseIdeaDocument } from '../ideaDocument';
import { type Idea, ideaState } from '../ideas';
import { FakeServer, SERVER_ID, type Sent } from './fakeServer';

// The keeping of the ideas' posts against one scripted server, each idea parsed from a document
// written out here as the session's live read parses it. No network connection is opened.

const SPARK = 'ideas/spark/';
const OTHER = 'ideas/other/';
const MISSION = 'pkg/mission_spark/';
const MARK = `Handed over as \`${MISSION}\`. Every open question under this line stood open then.`;
const REFUSED = { status: 403, body: { message: 'Missing Permissions', code: 50013 } };
const why = '403 Missing Permissions (50013).';
const goalText = (idea: string, goal = 'A goal.'): string => `${goal}\n\nWhole goal at the machine: ${idea}idea.md`;

/** An idea's document: its title, its goal, and what stands under its open questions. */
function text(questions: string, { title = '# Spark\n\n', goal = '## Goal\n\nA goal.\n\n' } = {}): string {
  return `${title}${goal}## Open questions\n\n${questions}\n`;
}
const asked = (...titles: string[]): string => titles.map((title) => `### ${title}\n\nWhat of it?\n`).join('\n');

/** The idea at `ideaPath` whose document is `document`, git holding a review of it unless `reviewed` says not. */
function idea(document: string, ideaPath = SPARK, reviewed = true): Idea {
  const parsed = parseIdeaDocument(document);
  return { path: ideaPath, title: parsed.title ?? ideaPath, document: parsed, state: ideaState(ideaPath, parsed, { state: 'read', paths: new Set(reviewed ? [ideaPath] : []) }) };
}

interface Project {
  server: FakeServer;
  workspaceState: IdeaPostsInput['workspaceState'];
  tags: Record<string, string>;
  /** One keeping of `ideas`, answering with what it was refused. */
  refused: (ideas: Idea[], atSetup?: boolean) => Promise<IdeaRefusal[]>;
  /** One keeping of `ideas` that is to meet no refusal, answering with what it sent. */
  keep: (ideas: Idea[], atSetup?: boolean) => Promise<Sent[]>;
  id: (ideaPath?: string) => string;
}

async function project(): Promise<Project> {
  const map = new Map<string, unknown>();
  const workspaceState = {
    get: (key: string) => map.get(key),
    update: (key: string, value: unknown) => (map.set(key, JSON.parse(JSON.stringify(value))), Promise.resolve()),
  } as IdeaPostsInput['workspaceState'];
  const server = new FakeServer();
  const ids = server.setUp();
  await setServerId(workspaceState, SERVER_ID);
  await rememberIds(workspaceState, ids);
  const rest = new DiscordRest({ token: 'bot-token', request: server.request });
  const refused: Project['refused'] = (ideas, atSetup = false) => keepIdeaPosts({ rest, workspaceState, ideas, whole: (each) => Promise.resolve({ path: `${each}idea.md` }), atSetup });
  return {
    server,
    workspaceState,
    tags: ids.ideaTags,
    refused,
    keep: async (ideas, atSetup) => {
      server.take();
      assert.deepStrictEqual(await refused(ideas, atSetup), []);
      return server.take();
    },
    id: (ideaPath = SPARK) => {
      const id = ideaPost(storedBridgeState(workspaceState), ideaPath)?.id;
      assert.ok(id !== undefined, `${ideaPath} keeps a post`);
      return id;
    },
  };
}

function edit(id: string, content: string, state: IdeaDocumentState, description = goalText(SPARK)): Sent {
  return { method: 'PATCH', route: `/channels/${id}/messages/${id}`, body: { content, embeds: [{ description, color: IDEA_STATE_COLOURS[state] }], allowed_mentions: { parse: [] } } };
}

test('the module imports nothing from vscode and starts no process, so no git log is read for a post', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'discordIdeaPosts.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"](?:vscode|node:child_process)['"]|require\(/);
});

test("the status text gives the document's state in words, its review, and the number of its open questions, naming none of them, and no step or task", () => {
  const cases: [Idea, string][] = [
    [idea(text(asked('Where It Lives', 'Who Uses It'))), '**Open questions** standing.\nOpen questions: 2'],
    [idea(text(asked('Where It Lives')), SPARK, false), '**Open questions** standing, no review recorded.\nOpen questions: 1'],
    [idea(text('')), '**No open question** standing, reviewed.\nOpen questions: 0'],
    [idea(text(''), SPARK, false), '**No open question** standing, no review recorded.\nOpen questions: 0'],
    [idea(text(`${MARK}\n\n${asked('Where It Lives')}`)), '**Handed over** as the mission pkg/mission\\_spark/\nOpen questions: 1'],
    [
      idea(text(asked('Twice', 'Twice'))),
      '**State not read**\nOpen questions: not read (idea.md: the Short Title "Twice" at line 13 stands twice)',
    ],
  ];
  for (const [each, expected] of cases) {
    assert.strictEqual(ideaStatusText(each), expected);
    assert.doesNotMatch(ideaStatusText(each), /Where It Lives|Who Uses It|Step|Tasks/);
  }
  const unnamed = idea(text('Handed over as a mission.'));
  assert.match(ideaStatusText(unnamed), /^\*\*Handed over\*\* to a mission\.\n/);
});

test('the way into each session open on an idea stands beneath its questions, edited in and, once the session is left, out, the tag and a going run told by nothing', async () => {
  const { server, workspaceState, keep, id } = await project();
  const spark = idea(text(asked('Where It Lives')));
  const plain = ideaStatusText(spark);
  await keep([spark]);
  const rest = new DiscordRest({ token: 'bot-token', request: server.request });
  const keepRun = async (facts: RunFacts): Promise<Sent[]> => {
    server.take();
    const runs = new Map([[SPARK, { stopped: false, facts }]]);
    assert.deepStrictEqual(await keepIdeaPosts({ rest, workspaceState, ideas: [spark], runs, whole: (each) => Promise.resolve({ path: `${each}idea.md` }) }), []);
    return server.take();
  };
  const running = 'discuss-in-mission-idea-context · line 1 of 1';
  const session = { name: 'Spark · discuss-in-mission-idea-context' };
  assert.deepStrictEqual(await keepRun({ running, sessions: [] }), [], 'a run with no session open draws nothing');
  const open = { running, sessions: [{ session, text: sessionText(session) }] };
  assert.deepStrictEqual(await keepRun(open), [edit(id(), `${plain}\n${sessionText(session)}`, 'open-questions')]);
  assert.deepStrictEqual(await keepRun(open), []);
  assert.deepStrictEqual(await keepRun({ last: 'Last run: discuss-in-mission-idea-context finished', sessions: [] }), [edit(id(), plain, 'open-questions')], 'and how the run ended is not said');
});

test('each idea gets one post, named by its title or its path, under its one tag, its first message the status and the goal, silent and mentioning no one, and none twice', async () => {
  const { server, tags, keep } = await project();
  const ideas = [idea(text(asked('Where It Lives'))), idea(text('', { title: '' }), OTHER)];
  const route = `/channels/${server.named('development-ideas').id}/threads`;
  const body = (name: string, state: IdeaDocumentState, content: string, ideaPath: string): object => ({
    name,
    message: { content, embeds: [{ description: goalText(ideaPath), color: IDEA_STATE_COLOURS[state] }], allowed_mentions: { parse: [] }, flags: SUPPRESS_NOTIFICATIONS },
    applied_tags: [tags[state]],
    auto_archive_duration: 10080,
  });
  assert.deepStrictEqual(await keep(ideas), [
    { method: 'POST', route, body: body('Spark', 'open-questions', '**Open questions** standing.\nOpen questions: 1', SPARK) },
    { method: 'POST', route, body: body(OTHER, 'no-open-question', '**No open question** standing, reviewed.\nOpen questions: 0', OTHER) },
  ]);
  assert.deepStrictEqual(await keep(ideas), [], 'nothing changed, so nothing is sent');
  assert.deepStrictEqual((await keep(ideas, true)).map(({ method }) => method), ['PATCH', 'PATCH'], "a setup's keeping edits each afresh and makes none twice");
  assert.deepStrictEqual(server.postsIn('active-missions'), []);
});

test('the tag is set only when the state changes, one changed by hand left until then, and the message edited only where it changed', async () => {
  const { server, tags, keep, id } = await project();
  await keep([idea(text(asked('One', 'Two')))]);
  server.posts.get(id())!.tags = ['77'];
  assert.deepStrictEqual(await keep([idea(text(asked('One')))]), [edit(id(), '**Open questions** standing.\nOpen questions: 1', 'open-questions')]);
  assert.deepStrictEqual(server.posts.get(id())!.tags, ['77'], 'a tag changed by hand stands');
  assert.deepStrictEqual(await keep([idea(text(''))]), [
    { method: 'PATCH', route: `/channels/${id()}`, body: { applied_tags: [tags['no-open-question']] } },
    edit(id(), '**No open question** standing, reviewed.\nOpen questions: 0', 'no-open-question'),
  ]);
  assert.deepStrictEqual(await keep([idea(text('', { title: '# Renamed\n\n', goal: '## Goal\n\nAnother goal.\n\n' }))]), [
    edit(id(), '**No open question** standing, reviewed.\nOpen questions: 0', 'no-open-question', goalText(SPARK, 'Another goal.')),
  ]);
  assert.strictEqual(server.posts.get(id())!.name, 'Spark', 'the post is never renamed');
});

test("the handover is one tag and one edit of the bridge's own first message, naming the mission, and nothing after it", async () => {
  const { tags, keep, id } = await project();
  await keep([idea(text(asked('One')))]);
  const post = id();
  const handed = idea(text(`${MARK}\n\n${asked('One')}`));
  assert.deepStrictEqual(await keep([handed]), [
    { method: 'PATCH', route: `/channels/${post}`, body: { applied_tags: [tags['handed-over']] } },
    edit(post, '**Handed over** as the mission pkg/mission\\_spark/\nOpen questions: 1', 'handed-over'),
  ]);
  assert.deepStrictEqual(await keep([handed]), [], 'the post stands as marked for as long as the idea does');
  assert.strictEqual(id(), post);
});

test('an idea handed over before any post was made gets its post in the marked form at once', async () => {
  const { server, tags, keep } = await project();
  const sent = await keep([idea(text(MARK))], true);
  assert.deepStrictEqual(sent.map(({ method }) => method), ['POST']);
  const [post] = server.postsIn('development-ideas');
  assert.deepStrictEqual([post.tags, post.message.content], [[tags['handed-over']], '**Handed over** as the mission pkg/mission\\_spark/\nOpen questions: 0']);
});

test('an idea gone has its post removed, handed over or not, with no state of its own shown first, and one that returns gets a new post', async () => {
  const { server, workspaceState, keep, id } = await project();
  const spark = idea(text(asked('One')));
  const other = idea(text(MARK), OTHER);
  await keep([spark, other]);
  const [first, second] = [id(), id(OTHER)];
  assert.deepStrictEqual(await keep([]), [
    { method: 'DELETE', route: `/channels/${first}` },
    { method: 'DELETE', route: `/channels/${second}` },
  ]);
  assert.deepStrictEqual(server.postsIn('development-ideas'), []);
  assert.strictEqual(storedBridgeState(workspaceState).ideaPosts, undefined);
  assert.deepStrictEqual(await keep([]), []);
  assert.deepStrictEqual((await keep([spark])).map(({ method }) => method), ['POST']);
  assert.notStrictEqual(id(), first);
  assert.ok(!Object.values(IDEA_TAG_NAMES).includes(STATE_TAG_NAMES.absent));
});

test('a refused removal leaves the post kept and is tried again, and a post gone already counts as removed', async () => {
  const { server, workspaceState, refused, keep, id } = await project();
  await keep([idea(text('')), idea(text(''), OTHER)]);
  const [first, second] = [id(), id(OTHER)];
  server.script = ({ method, route }) => (method === 'DELETE' && route.endsWith(first) ? REFUSED : undefined);
  assert.deepStrictEqual(await refused([]), [{ idea: SPARK, text: `Discord refused to remove the post of the idea ${SPARK}: ${why}` }]);
  assert.deepStrictEqual(Object.keys(storedBridgeState(workspaceState).ideaPosts ?? {}), [SPARK], 'the other is removed');
  assert.ok(!server.posts.has(second));
  server.script = () => undefined;
  server.posts.delete(first);
  assert.deepStrictEqual((await keep([])).map(({ method }) => method), ['DELETE']);
  assert.strictEqual(storedBridgeState(workspaceState).ideaPosts, undefined);
});

test('while the open questions do not read the tag and the colour stay, and while the goal does not read it is left as last drawn', async () => {
  const { server, tags, keep, id } = await project();
  await keep([idea(text(asked('One')))]);
  const broken = idea(text(asked('Twice', 'Twice'), { goal: '' }));
  assert.deepStrictEqual(await keep([broken]), [edit(id(), ideaStatusText(broken), 'open-questions')]);
  assert.deepStrictEqual(server.posts.get(id())!.tags, [tags['open-questions']]);
  await keep([idea(text(asked('One')))]);

  // A post made meanwhile carries no tag and no goal, and takes both once they read.
  const sent = await keep([idea(text(asked('One'))), { ...broken, path: OTHER }]);
  assert.deepStrictEqual([sent[0].body.applied_tags, sent[0].body.message.embeds], [[], undefined]);
  assert.deepStrictEqual((await keep([idea(text(asked('One'))), idea(text(''), OTHER)])).map(({ body }) => body.applied_tags ?? body.embeds[0].description), [
    [tags['no-open-question']],
    goalText(OTHER),
  ]);
});

test('an archived post is reopened to be edited, and one gone in Discord is made anew', async () => {
  const { server, keep, id } = await project();
  await keep([idea(text(asked('One', 'Two')))]);
  const old = id();
  let archived = true;
  server.script = ({ method, body }) => {
    if (method === 'PATCH' && body.archived === false) {
      archived = false;
    }
    return archived && method === 'PATCH' ? { status: 400, body: { message: 'Thread is archived', code: 50083 } } : undefined;
  };
  const changed = edit(old, '**Open questions** standing.\nOpen questions: 1', 'open-questions');
  assert.deepStrictEqual(await keep([idea(text(asked('One')))]), [changed, { method: 'PATCH', route: `/channels/${old}`, body: { archived: false } }, changed]);

  server.posts.delete(old);
  await keep([idea(text(''))]);
  assert.notStrictEqual(id(), old);
  assert.deepStrictEqual(server.postsIn('development-ideas').map((each) => each.id), [id()]);
});

test('the forum found gone is made again, and every idea gets its post in the new one by the same keeping', async () => {
  const { server, workspaceState, keep, id } = await project();
  const spark = idea(text(asked('One')));
  await keep([spark]);
  const old = server.named('development-ideas').id;
  server.handle('DELETE', `/channels/${old}`);
  await keep([spark, idea(text(''), OTHER)]);
  const forum = storedBridgeState(workspaceState).developmentIdeasChannelId;
  assert.notStrictEqual(forum, old);
  assert.deepStrictEqual(server.postsIn('development-ideas').map((each) => [each.forum, each.id]).sort(), [[forum, id()], [forum, id(OTHER)]].sort());
  server.assertNoOldLayout(server.sent.filter(({ method }) => method !== 'DELETE'));
});

test('a refused post is answered for its idea, the others kept, and sent again by the next keeping; a forum not remembered gets nothing', async () => {
  const { server, workspaceState, refused, keep, id } = await project();
  server.script = ({ method, body }) => (method === 'POST' && body.name === 'Spark' ? REFUSED : undefined);
  const ideas = [idea(text('')), idea(text('', { title: '# Other\n\n' }), OTHER)];
  assert.deepStrictEqual(await refused(ideas), [{ idea: SPARK, text: `Discord refused to make the post of the idea ${SPARK}: ${why}` }]);
  id(OTHER);
  server.script = () => undefined;
  assert.deepStrictEqual((await keep(ideas)).map(({ body }) => body.name), ['Spark']);

  const { developmentIdeasChannelId: _, ...without } = storedBridgeState(workspaceState);
  await workspaceState.update('gurita.discordBridge', without);
  assert.deepStrictEqual(await keep([]), []);
});
