import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { closeListeners, context, created, git, ONE_QUESTION, openWindow, packaged, pane, project, runs, send, sendFrom, STAGED_SHIPPED_TEXT, StubTerminal, windowOf, windowPosted, workspace } from './paneEditor';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the recipes a
// page lists by the stage its mission stands at, and by the run going.

const FRESH = 'pkg/mission_fresh/';
const OPENED = 'pkg/mission_opened/';
const REVIEWED = 'pkg/mission_reviewed/';

test("a page filling first review round lists the additional review round's recipes beside Review requirements while a question is open and Review requirements alone for a fresh mission with none, and one review commit puts the first round behind", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(FRESH, OPENED, REVIEWED);
    fs.writeFileSync(path.join(root, OPENED, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    fs.writeFileSync(path.join(root, REVIEWED, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Requirements-review: ${REVIEWED}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; step?: string; additionalRounds?: number; recipes: { state: string; recipes: { name: string }[] } };
    const missions = [FRESH, OPENED, REVIEWED];
    const from = missions.map((mission) => openWindow(mission).posts.length);
    send({ type: 'refresh' });
    const pages = new Map<string, Page>();
    for (const [index, mission] of missions.entries()) {
      pages.set(mission, (await windowPosted(mission, 'page', from[index])).mission as Page);
    }
    const page = (mission: string) => pages.get(mission);
    for (const mission of [FRESH, OPENED]) {
      assert.strictEqual(page(mission)?.step, 'first-review', `${mission}, with no review commit, fills first review round`);
    }
    assert.strictEqual(page(REVIEWED)?.step, 'additional-review', 'one review commit puts the first review round behind a mission whose question lacks alternatives');
    for (const mission of missions) {
      assert.strictEqual(page(mission)?.additionalRounds, undefined, `${mission} carries no round count`);
    }
    assert.deepStrictEqual(page(FRESH)?.recipes.recipes.map((entry) => entry.name), ['Review requirements'], 'a fresh mission with no open question lists Review requirements alone');
    assert.deepStrictEqual(
      page(OPENED)?.recipes.recipes.map((entry) => entry.name),
      ['Review requirements', 'Approve picks and review again', 'Mixed review'],
      'an open question lists the additional review round beside Review requirements',
    );
    assert.deepStrictEqual(
      page(REVIEWED)?.recipes.recipes.map((entry) => entry.name),
      ['Approve picks and review again', 'Mixed review'],
      'a mission past its first review round no longer lists Review requirements',
    );
    const count = created.length;
    send({ type: 'runRecipe', mission: REVIEWED, recipe: 'Review requirements', variant: 'default' });
    send({ type: 'runRecipe', mission: REVIEWED, recipe: 'Approve picks and review again', variant: 'default' });
    send({ type: 'runRecipe', mission: FRESH, recipe: 'Approve picks and review again', variant: 'default' });
    sendFrom(FRESH, { type: 'runRecipe', mission: REVIEWED, recipe: 'Approve picks and review again', variant: 'default' });
    assert.deepStrictEqual(
      created.slice(count).map((terminal) => terminal.name),
      [`Gurita: Approve picks and review again (${REVIEWED})`],
      'Approve picks and review again runs from the page listing it, and from no other',
    );
  } finally {
    process.env.HOME = home;
  }
});

/** The missions of the first-run test: one whose starting-state line committed nothing, and two with a `Starting-state:` commit, one with a question open. */
const UNMADE = 'pkg/mission_unmade/';
const MADE = 'pkg/mission_made/';
const MADE_OPEN = 'pkg/mission_made_open/';

test("a page filling first review round lists Review requirements only while git holds no Starting-state commit for the mission, and Approve picks and review again in its place once one stands, whoever made it", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(UNMADE, MADE, MADE_OPEN);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Starting-state: ${MADE}`);
    fs.writeFileSync(path.join(root, MADE_OPEN, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Starting-state: ${MADE_OPEN}`);
    git(root, 'commit', '-q', '--allow-empty', '-m', 'Starting-state: pkg/mission_other/', '-m', `Starting-state: ${UNMADE}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; step?: string; recipes: { state: string; recipes: { name: string }[] } };
    const missions = [UNMADE, MADE, MADE_OPEN];
    const from = missions.map((mission) => openWindow(mission).posts.length);
    send({ type: 'refresh' });
    const pages = new Map<string, Page>();
    for (const [index, mission] of missions.entries()) {
      pages.set(mission, (await windowPosted(mission, 'page', from[index])).mission as Page);
    }
    const listed = (mission: string) => pages.get(mission)?.recipes.recipes.map((entry) => entry.name);
    for (const mission of missions) {
      assert.strictEqual(pages.get(mission)?.step, 'first-review', `${mission}, with no review commit, fills first review round`);
    }
    assert.deepStrictEqual(
      listed(UNMADE),
      ['Review requirements'],
      "with no Starting-state commit of its own, another mission's or a body mention not counting, Review requirements is listed to be run again whole",
    );
    assert.deepStrictEqual(
      listed(MADE),
      ['Approve picks and review again', 'Mixed review'],
      'a Starting-state commit, made here by hand, lists the additional review round in place of Review requirements',
    );
    assert.deepStrictEqual(listed(MADE_OPEN), ['Approve picks and review again', 'Mixed review'], 'and so it does with a question open');
    const count = created.length;
    send({ type: 'runRecipe', mission: MADE, recipe: 'Review requirements', variant: 'default' });
    send({ type: 'runRecipe', mission: UNMADE, recipe: 'Approve picks and review again', variant: 'default' });
    send({ type: 'runRecipe', mission: MADE, recipe: 'Approve picks and review again', variant: 'default' });
    assert.deepStrictEqual(
      created.slice(count).map((terminal) => terminal.name),
      [`Gurita: Approve picks and review again (${MADE})`],
      'a recipe runs only from a page listing it',
    );
    const after = from.map((_, index) => windowOf.get(missions[index])?.posts.length ?? 0);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Starting-state: ${UNMADE}`);
    send({ type: 'refresh' });
    const unmade = (await windowPosted(UNMADE, 'page', after[0])).mission as Page;
    assert.deepStrictEqual(
      unmade.recipes.recipes.map((entry) => entry.name),
      ['Approve picks and review again', 'Mixed review'],
      'once its Starting-state commit lands, Review requirements leaves the list',
    );
  } finally {
    process.env.HOME = home;
  }
});

/** The missions of the running-stage test: one fresh, whose review run lands its first review commit, and one with a question open. */
const STAGED_FRESH = 'pkg/mission_staged_fresh/';
const STAGED_OPEN = 'pkg/mission_staged_open/';

test("while a run the extension started goes, its mission's page fills the block the running recipe declares and lists that step's recipes, a review commit landing meanwhile moving nothing, and once its terminal closes the review commit count alone decides", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them: a run's start and end post the running missions
  // and every shown page afresh, and a mission's run is noted with the step its recipe declares.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
  });
  try {
    const root = project(STAGED_FRESH, STAGED_OPEN);
    fs.writeFileSync(path.join(root, STAGED_OPEN, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { step?: string; recipes: { recipes: { name: string }[] } };
    type Posted = { mission: Page; running: string[] };
    const missions = [STAGED_FRESH, STAGED_OPEN];
    const from = missions.map((mission) => openWindow(mission).posts.length);
    send({ type: 'refresh' });
    for (const [index, mission] of missions.entries()) {
      await windowPosted(mission, 'page', from[index]);
    }
    const next = async (mission: string, act: () => void): Promise<Posted> => {
      const at = openWindow(mission).posts.length;
      act();
      return (await windowPosted(mission, 'page', at)) as unknown as Posted;
    };
    const names = (posted: Posted) => posted.mission.recipes.recipes.map((entry) => entry.name);
    const close = (terminal: StubTerminal) => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    assert.strictEqual(pane.recipeStage('Approve picks and review again'), 'additional-review', "the recipe's Stage: line, from the session's merged list");
    assert.strictEqual(pane.recipeStage('Review requirements'), 'first-review');
    assert.strictEqual(pane.recipeStage('No such recipe'), undefined);

    // A run of the additional review round from a page filling the first: the run's start fills its block at once.
    const approve = await next(STAGED_OPEN, () => send({ type: 'runRecipe', mission: STAGED_OPEN, recipe: 'Approve picks and review again', variant: 'default' }));
    const approveRun = created[created.length - 1];
    assert.strictEqual(approveRun.name, `Gurita: Approve picks and review again (${STAGED_OPEN})`);
    assert.ok(approve.running.includes(STAGED_OPEN), 'the page is posted as running');
    assert.strictEqual(approve.mission.step, 'additional-review', "the diagram fills the running recipe's block");
    assert.deepStrictEqual(names(approve), ['Approve picks and review again', 'Mixed review'], "and the page lists that step's recipes");
    const ended = await next(STAGED_OPEN, () => close(approveRun));
    assert.ok(!ended.running.includes(STAGED_OPEN));
    assert.strictEqual(ended.mission.step, 'first-review', 'once its terminal closes, no review commit standing, the first review round is filled again');
    assert.deepStrictEqual(names(ended), ['Review requirements', 'Approve picks and review again', 'Mixed review']);

    // A first review run that lands the first review commit: the page keeps the first round until the run ends.
    const review = await next(STAGED_FRESH, () => send({ type: 'runRecipe', mission: STAGED_FRESH, recipe: 'Review requirements', variant: 'default' }));
    const reviewRun = created[created.length - 1];
    assert.strictEqual(review.mission.step, 'first-review');
    fs.writeFileSync(path.join(root, STAGED_FRESH, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Requirements-review: ${STAGED_FRESH}`);
    const reviewed = await next(STAGED_FRESH, () => send({ type: 'refresh' }));
    assert.ok(reviewed.running.includes(STAGED_FRESH));
    assert.strictEqual(reviewed.mission.step, 'first-review', 'a review commit landing while the run goes moves nothing');
    assert.deepStrictEqual(names(reviewed), ['Review requirements', 'Approve picks and review again', 'Mixed review']);
    const after = await next(STAGED_FRESH, () => close(reviewRun));
    assert.strictEqual(after.mission.step, 'additional-review', 'once its terminal closes the review commit count decides');
    assert.deepStrictEqual(names(after), ['Approve picks and review again', 'Mixed review']);
    const reread = await next(STAGED_FRESH, () => send({ type: 'refresh' }));
    assert.strictEqual(reread.mission.step, 'additional-review', 'and the re-read keeps it');
  } finally {
    // The listeners the later tests register while none stands, so they run as they would have.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});
