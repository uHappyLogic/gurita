import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { closeListeners, context, created, git, openWindow, packaged, pageAfter, pageWhere, pane, project, runs, send, sendFrom, SHIPPED_TEXT, shownDocuments, watchers, windowOf, windowPosted, withoutPauseFile, workspace, workspaceState, writeTasks } from './paneEditor';
import { TASK_SESSIONS_KEY } from '../taskSessions';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here a mission's
// completed tasks: their bars, their commits, and their times.

/** The mission whose completed tasks the completed-tasks test reads. */
const DONE_MISSION = 'pkg/mission_done/';

/** The mission whose completed task's commit link the commit-link test clicks. */
const LINKED_MISSION = 'pkg/mission_linked/';

test("a mission's page is posted its completed tasks, each with its verified bar, as the missions tool's tasks --with-body prints them, read afresh on a commit", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(DONE_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    fs.writeFileSync(path.join(root, DONE_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n\n## A task\n\nA brief.\n\n---\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Task-derivation: ${DONE_MISSION}`);
    type Page = { path: string; completed?: { state: string; tasks?: { hash: string; date: string; mission: string; title: string; bar: string }[] } };
    const first = (await pageAfter({ type: 'refresh' }, DONE_MISSION)) as unknown as Page;
    assert.deepStrictEqual(first.completed, { state: 'read', tasks: [] }, 'no task of a fresh mission is completed');

    const gitDir = path.join(root, '.git');
    const deadline = Date.now() + 5000;
    while (!watchers.some((each) => each.base === gitDir && !each.disposed) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const gitWatcher = watchers.filter((each) => each.base === gitDir && !each.disposed)[0];
    assert.ok(gitWatcher !== undefined, 'the git state is watched');
    const window = openWindow(DONE_MISSION);

    // The task completed and committed with its bar as the body: the commit's re-read posts it completed.
    fs.writeFileSync(path.join(root, DONE_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', `${DONE_MISSION}TASKS_TODO.md`);
    git(root, 'commit', '-q', '-m', 'Task-completion: A task\n\n- The `first` criterion\n- Another criterion');
    const from = window.posts.length;
    for (const listener of gitWatcher.listeners.change) {
      listener({ fsPath: path.join(gitDir, 'HEAD') });
    }
    const done = (await windowPosted(DONE_MISSION, 'page', from)).mission as Page;
    assert.strictEqual(done.completed?.state, 'read');
    assert.deepStrictEqual(
      done.completed?.tasks?.map(({ mission, title, bar }) => ({ mission, title, bar })),
      [{ mission: DONE_MISSION, title: 'A task', bar: '- The `first` criterion\n- Another criterion' }],
    );
    assert.match(done.completed?.tasks?.[0].hash ?? '', /^[0-9a-f]{7,}$/, "the commit's hash is posted with it");
  } finally {
    process.env.HOME = home;
  }
});

test("a click on a completed task's commit link opens that commit, as the extension's commit documents serve it, with the diff language in an editor tab, while a hash the page was not posted opens nothing", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(LINKED_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    fs.writeFileSync(path.join(root, LINKED_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n\n## A task\n\nA brief.\n\n---\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Task-derivation: ${LINKED_MISSION}`);
    fs.writeFileSync(path.join(root, LINKED_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Task-completion: A task\n\n- The criterion');
    type Page = { completed?: { state: string; tasks?: { hash: string }[] } };
    const page = (await pageAfter({ type: 'refresh' }, LINKED_MISSION)) as unknown as Page;
    const hash = page.completed?.tasks?.[0]?.hash;
    assert.ok(hash !== undefined, 'the completed task is posted with its hash');

    shownDocuments.length = 0;
    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: LINKED_MISSION, hash: 'abcdef0' });
    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: 'pkg/mission_other/', hash });
    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: LINKED_MISSION, hash: ['abc'] });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.strictEqual(shownDocuments.length, 0, 'a hash not posted, or another mission, opens nothing');

    sendFrom(LINKED_MISSION, { type: 'openCommit', mission: LINKED_MISSION, hash });
    for (let attempt = 0; attempt < 200 && shownDocuments.length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.strictEqual(shownDocuments.length, 1, 'the commit opens in one editor tab');
    const [{ document, options }] = shownDocuments;
    assert.deepStrictEqual(document, { uri: { scheme: 'gurita-commit', path: `/${hash}.diff`, query: root }, languageId: 'diff' });
    assert.deepStrictEqual(options, { preview: false });
    const commitDocuments = require('../commitDocuments') as typeof import('../commitDocuments');
    const content = await commitDocuments.commitContent(document.uri);
    assert.strictEqual(
      content,
      execFileSync('git', ['show', hash], { cwd: root, encoding: 'utf8' }),
      "the document the link opens holds the commit as git show prints it",
    );
    assert.match(content, /^-## A task$/m, 'the brief among its removed lines');
    assert.match(content, /^    - The criterion$/m, 'the verified bar as its body');
  } finally {
    process.env.HOME = home;
  }
});

const TIMES_MISSION = 'pkg/mission_times/';

test("a mission's page is posted each completed task's time from its commit's Gurita-Duration trailer, its bar without the trailers, and, while its task run goes, the remaining task its session file reported last with the moment the run reached it, posted no longer once the run's terminal closes", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(TIMES_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const remaining = { 'First Task': 'Do the first.', 'Second Task': 'Do the second.' };
    writeTasks(root, TIMES_MISSION, { 'Timed Done': 'Done.', 'Untimed Done': 'Done too.', ...remaining });
    writeTasks(root, TIMES_MISSION, { 'Untimed Done': 'Done too.', ...remaining });
    fs.appendFileSync(path.join(root, TIMES_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Timed Done\n\n- The timed criterion\n\nGurita-Harness: claude\nGurita-Model: opus\nGurita-Effort: high\nGurita-Source: default\nGurita-Duration: 754s');
    writeTasks(root, TIMES_MISSION, remaining);
    fs.appendFileSync(path.join(root, TIMES_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Untimed Done\n\n- The untimed criterion\n\nGurita-Harness: claude');

    const page = await pageAfter({ type: 'refresh' }, TIMES_MISSION);
    const completed = page.completed as { state: string; tasks: Record<string, unknown>[] };
    assert.strictEqual(completed.state, 'read');
    assert.deepStrictEqual(
      completed.tasks.map(({ title, bar, duration }) => ({ title, bar, duration })),
      [
        { title: 'Untimed Done', bar: '- The untimed criterion', duration: undefined },
        { title: 'Timed Done', bar: '- The timed criterion', duration: 754 },
      ],
      "each completed task carries its commit's time, a commit with none no time, and every bar is drawn without its trailers",
    );
    assert.strictEqual('inFlight' in page, false, 'no task is in flight before a run starts');

    const count = created.length;
    send({ type: 'runRecipe', mission: TIMES_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
    assert.strictEqual(created.length, count + 1, 'the click starts one runner');
    const run = created[created.length - 1];
    withoutPauseFile(run.args);
    const sessionFile = run.args[run.args.length - 3];
    // As the extension's run listener does once a run starts.
    pane.postRunning();
    const from = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    const file = (sessions: [string, number][]): string =>
      JSON.stringify({ sessions: sessions.map(([title, started], index) => ({ title, harness: 'claude', session_id: `session-${index}`, started })) }, null, 2) + '\n';
    fs.writeFileSync(sessionFile, file([['First Task', 1764251405]]));
    const flying = await pageWhere(TIMES_MISSION, from, (each) => each.inFlight !== undefined);
    assert.deepStrictEqual(flying.inFlight, { title: 'First Task', started: 1764251405 }, 'the task reported last, with the moment the run reached it');
    const next = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    fs.writeFileSync(sessionFile, file([['First Task', 1764251405], ['Second Task', 1764252159]]));
    const moved = await pageWhere(TIMES_MISSION, next, (each) => (each.inFlight as { title?: string } | undefined)?.title === 'Second Task');
    assert.deepStrictEqual(moved.inFlight, { title: 'Second Task', started: 1764252159 }, 'the next task reached is the one in flight');
    const gone = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    fs.writeFileSync(sessionFile, file([['First Task', 1764251405], ['Second Task', 1764252159], ['Dropped Task', 1764252200]]));
    await pageWhere(TIMES_MISSION, gone, (each) => each.inFlight === undefined);
    assert.strictEqual(runs.missionTaskInFlight(TIMES_MISSION)?.title, 'Dropped Task', 'the run reports a task the list does not hold');

    const closing = windowOf.get(TIMES_MISSION)?.posts.length ?? 0;
    fs.writeFileSync(sessionFile, file([['Second Task', 1764252159]]));
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.strictEqual(runs.missionTaskInFlight(TIMES_MISSION), undefined, "the task in flight is let go at the terminal's close, a last report read at it included");
    const after = await pageWhere(TIMES_MISSION, closing, () => true);
    assert.strictEqual('inFlight' in after, false, "the page posted at the run's end carries no task in flight");
    assert.strictEqual(
      JSON.stringify(workspaceState.get(TASK_SESSIONS_KEY)).includes('started'),
      false,
      'the moment is never stored',
    );
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});
