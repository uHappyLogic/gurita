import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { closeTerminal, created, documentWatcher, git, openWindow, packaged, pageAfter, pane, project, runs, send, sendFrom, settingsWindow, SHIPPED_TEXT, watchers, windowPosted, workspace } from './paneEditor';
import { IDEAS_WATCHED_PATTERN } from '../refresh';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here what a page is
// posted of its mission beside its recipes and tasks: the idea it came from, the jumps to the
// settings, and what would stop a run.

/** Two missions of the idea test, the first of which an idea is handed over as. */
const PROMOTED = 'pkg/mission_promoted/';
const UNPROMOTED = 'mission_unpromoted/';

test("a mission's page is posted the idea whose handover mark names its path, following the mark alone, and its Open idea click asks for that idea's window, a run going or not", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  const asked: string[] = [];
  const listening = pane.onIdeaAsked((idea) => asked.push(idea));
  try {
    const root = project(PROMOTED, UNPROMOTED);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    const file = path.join(root, 'ideas', 'spark', 'idea.md');
    const writeIdea = (questions: string): void => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `# Spark\n\n## Goal\n\nA goal.\n\n## Open questions\n\n${questions}\n`);
    };
    // A goal naming the idea makes no link.
    fs.writeFileSync(path.join(root, UNPROMOTED, 'requirements.md'), '# A mission\n\n## Goal\n\nDeliver `ideas/spark/idea.md`.\n');
    writeIdea('### Where It Lives\n\nWhere?');
    assert.ok(!('idea' in (await pageAfter({ type: 'refresh' }, PROMOTED))), 'an idea not handed over is no mission\'s');
    assert.ok(!('idea' in (await pageAfter({ type: 'refresh' }, UNPROMOTED))));
    sendFrom(PROMOTED, { type: 'openIdea', mission: PROMOTED });
    assert.deepStrictEqual(asked, [], 'a click on a page posted no idea opens nothing');

    // The mark written, then taken out, is read with the ideas alone, and only its mission's page is posted.
    const ideaChanged = (): void => {
      const watcher = [...watchers].reverse().find((each) => each.pattern === IDEAS_WATCHED_PATTERN);
      assert.ok(watcher !== undefined, 'the ideas are watched');
      for (const listener of watcher.listeners.change) {
        listener({ fsPath: file });
      }
    };
    const other = openWindow(UNPROMOTED).posts.length;
    let from = openWindow(PROMOTED).posts.length;
    writeIdea(`Handed over as \`${PROMOTED}\`. Every further decision is made there.`);
    ideaChanged();
    assert.strictEqual(((await windowPosted(PROMOTED, 'page', from)).mission as { idea?: string }).idea, 'ideas/spark/');
    assert.deepStrictEqual(openWindow(UNPROMOTED).posts.slice(other), [], "another mission's page is not posted");

    sendFrom(PROMOTED, { type: 'openIdea', mission: UNPROMOTED });
    assert.deepStrictEqual(asked, [], 'a click naming another mission opens nothing');
    sendFrom(PROMOTED, { type: 'openIdea', mission: PROMOTED });
    assert.deepStrictEqual(asked, ['ideas/spark/']);

    send({ type: 'runRecipe', mission: PROMOTED, recipe: 'Review requirements', variant: 'Claude Code' });
    const run = created[created.length - 1];
    assert.ok(runs.runningMissions().includes(PROMOTED), 'a run of the mission goes');
    sendFrom(PROMOTED, { type: 'openIdea', mission: PROMOTED });
    assert.deepStrictEqual(asked, ['ideas/spark/', 'ideas/spark/'], 'the click opens it while a run goes');
    closeTerminal(run);

    await pageAfter({ type: 'refresh' }, PROMOTED);
    from = openWindow(PROMOTED).posts.length;
    writeIdea('### Where It Lives\n\nWhere?');
    ideaChanged();
    await windowPosted(PROMOTED, 'page', from, (message) => !('idea' in (message.mission as object)));
  } finally {
    listening.dispose();
    process.env.HOME = home;
  }
});

/** The mission of the settings jump test, and another, whose page its clicks must not reach. */
const JUMPING = 'pkg/mission_jumping/';
const JUMPING_OTHER = 'mission_jumping_other/';

test("a settings jump's click on a mission's page asks for the Settings window at its action, a run going or not, and only for a button the page draws", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  const asked: unknown[] = [];
  const listening = pane.onSettingsAsked((target) => asked.push(target));
  try {
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: project(JUMPING, JUMPING_OTHER) } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    await pageAfter({ type: 'refresh' }, JUMPING);

    const jumps: [Record<string, unknown>, unknown][] = [
      [{ recipe: 'Review requirements' }, { recipe: 'Review requirements' }],
      [{ button: 'discussQuestion' }, { recipe: 'discuss-open-question' }],
      [{ button: 'answerQuestion' }, { recipe: 'answer-open-question' }],
      [{ button: 'answerWithAlternative' }, { recipe: 'answer-open-question-with-alternative' }],
      [{ button: 'discussTask' }, { recipe: 'discuss-new-task' }],
      [{ button: 'askMission' }, { recipe: 'discuss-in-mission-context' }],
      [{ button: 'autoAssign' }, settingsWindow.RUNS_SECTION],
    ];
    const clickEach = (): void => {
      for (const [jump, target] of jumps) {
        asked.length = 0;
        const terminals = created.length;
        sendFrom(JUMPING, { type: 'openSettings', mission: JUMPING, ...jump });
        assert.deepStrictEqual(asked, [target], `${JSON.stringify(jump)} opens its action's settings`);
        assert.strictEqual(created.length, terminals, 'and starts nothing');
      }
    };
    clickEach();
    send({ type: 'runRecipe', mission: JUMPING, recipe: 'Review requirements', variant: 'Claude Code' });
    const run = created[created.length - 1];
    assert.ok(runs.runningMissions().includes(JUMPING), 'a run of the mission goes');
    clickEach();
    closeTerminal(run);

    asked.length = 0;
    for (const other of [
      { mission: JUMPING_OTHER, button: 'askMission' },
      { mission: JUMPING, recipe: 'No such recipe' },
      { mission: JUMPING, button: 'pauseExecution' },
      { mission: JUMPING, button: 'reviewIdea' },
      { mission: JUMPING },
    ]) {
      sendFrom(JUMPING, { type: 'openSettings', ...other });
    }
    assert.deepStrictEqual(asked, [], "another mission's click, and one for no button of the page, open nothing");
  } finally {
    listening.dispose();
    process.env.HOME = home;
  }
});

/** Two missions in one scope, whose notices of what would stop a run the stops test reads. */
const STOP_HOLDER = 'pkg/mission_stop_holder/';
const STOP_WAITER = 'pkg/mission_stop_waiter/';

test("a mission's page is posted what would stop a run of it, read afresh with its other facts on every re-read: its mission files' changes on a document event, the scope gate on a commit", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(STOP_HOLDER, STOP_WAITER);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; stops?: unknown; hold?: string };
    const first = (await pageAfter({ type: 'refresh' }, STOP_WAITER)) as unknown as Page;
    assert.deepStrictEqual(first.stops, { gate: { state: 'free' }, changes: [] }, 'nothing would stop a run of a fresh mission');
    assert.strictEqual(first.hold, 'Will hold pkg/ once started', 'a defined mission is posted the directory it will hold, the parent of its path');
    const unstarted = (await pageAfter({ type: 'ready', mission: STOP_HOLDER }, STOP_HOLDER)) as unknown as Page;
    assert.strictEqual(unstarted.hold, 'Will hold pkg/ once started');

    const gitDir = path.join(root, '.git');
    const deadline = Date.now() + 5000;
    while (!watchers.some((each) => each.base === gitDir && !each.disposed) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const gitWatcher = watchers.filter((each) => each.base === gitDir && !each.disposed)[0];
    assert.ok(gitWatcher !== undefined, 'the git state is watched');
    const window = openWindow(STOP_WAITER);

    // A hand edit of the waiting mission's requirements: the document event re-reads its changes.
    fs.writeFileSync(path.join(root, STOP_WAITER, 'requirements.md'), '# A mission\n\n## Goal\n\nAn edited goal.\n');
    let from = window.posts.length;
    for (const listener of documentWatcher().listeners.change) {
      listener({ fsPath: path.join(root, STOP_WAITER, 'requirements.md') });
    }
    const dirty = (await windowPosted(STOP_WAITER, 'page', from)).mission as Page;
    assert.deepStrictEqual(dirty.stops, { gate: { state: 'free' }, changes: [` M ${STOP_WAITER}requirements.md`] }, 'the uncommitted change is read with the documents');

    // The edit committed and the sibling started by hand: the commit's full re-read reads the gate held and the files clean.
    git(root, 'add', `${STOP_WAITER}requirements.md`);
    git(root, 'commit', '-q', '-m', 'Goal-revision: by hand');
    fs.writeFileSync(path.join(root, STOP_HOLDER, 'TASKS_TODO.md'), '# TASKS TODO\n\n## A task\n\nA brief.\n\n---\n');
    git(root, 'add', `${STOP_HOLDER}TASKS_TODO.md`);
    git(root, 'commit', '-q', '-m', `Task-derivation: ${STOP_HOLDER}`);
    from = window.posts.length;
    for (const listener of gitWatcher.listeners.change) {
      listener({ fsPath: path.join(gitDir, 'HEAD') });
    }
    const held = (await windowPosted(STOP_WAITER, 'page', from)).mission as Page;
    assert.deepStrictEqual(held.stops, { gate: { state: 'held', holders: [STOP_HOLDER] }, changes: [] }, 'the started sibling holds the scope and the committed files hold no change');
    const holder = (await pageAfter({ type: 'ready', mission: STOP_HOLDER }, STOP_HOLDER)) as unknown as Page;
    assert.deepStrictEqual(holder.stops, { gate: { state: 'free' }, changes: [] }, 'the holder itself is not held by a defined sibling');
    assert.strictEqual(held.hold, 'Will hold pkg/ once started', 'the waiter, still defined, keeps the future hold');
    assert.strictEqual(holder.hold, 'Holds pkg/', 'the statement switches to the hold in force once the live read reads the mission started');
  } finally {
    process.env.HOME = home;
  }
});
