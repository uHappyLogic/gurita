import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { assignmentRows, closeListeners, context, created, notifications, openWindow, packaged, pageAfter, pane, placedClicks, project, runs, send, sendFrom, sessionFileText, StubTerminal, untilStored, windowPosted, withoutPauseFile, workspace, workspaceState, writeTasks } from './paneEditor';
import { keepResult, makeKeptResult, makeSavedPick, savePick } from '../assignmentStores';
import { TASK_SESSIONS_KEY, storedTaskSessions, taskSession } from '../taskSessions';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the task run:
// its start, its pause, and its session file.

const TASK_RUN_MISSION = 'pkg/mission_task_run/';

test("a click on Complete tasks starts the task run: one runner loop for the mission at the project root, handed every remaining task's assignment, its pick, else its kept result, else the default, and the default, on its command line alone", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(TASK_RUN_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      // The extension's activation registers the listener that clears a run's note once its terminal closes.
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({ defaultAssignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' } }));
    const briefs = {
      'Picked Task': 'Picked by hand.',
      'Auto Task': 'Auto-assigned on its live brief.',
      'Picked Over Kept Task': 'Picked and auto-assigned both.',
      'Changed Brief Task': 'The brief changed since its result.',
      'Default Task': 'Neither picked nor auto-assigned.',
    };
    writeTasks(root, TASK_RUN_MISSION, briefs);
    const storage = context.workspaceState;
    const replaced = { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high', source: 'default' } as const;
    await savePick(storage, TASK_RUN_MISSION, makeSavedPick({ title: 'Picked Task', brief: briefs['Picked Task'] }, { harness: 'claude', model: 'fable', effort: 'xhigh' }, replaced, new Date()));
    await savePick(
      storage,
      TASK_RUN_MISSION,
      makeSavedPick({ title: 'Picked Over Kept Task', brief: briefs['Picked Over Kept Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date()),
    );
    await keepResult(storage, TASK_RUN_MISSION, 'Picked Over Kept Task', makeKeptResult({ harness: 'claude', model: 'sonnet', effort: 'medium' }, briefs['Picked Over Kept Task']));
    await keepResult(storage, TASK_RUN_MISSION, 'Auto Task', makeKeptResult({ harness: 'claude', model: 'opus', effort: 'xhigh' }, briefs['Auto Task']));
    await keepResult(storage, TASK_RUN_MISSION, 'Changed Brief Task', makeKeptResult({ harness: 'claude', model: 'fable', effort: 'medium' }, 'The brief it was named for.'));

    /** The runner as the stub's extension package holds it, which every run's terminal starts. */
    const RUNNER = context.asAbsolutePath('runner.py');
    const page = await pageAfter({ type: 'refresh' }, TASK_RUN_MISSION);
    assert.strictEqual(page.step, 'execute');
    const description = 'Complete every remaining task one by one, each in a session of its own under its assignment, committing each with its verified bar.';
    assert.deepStrictEqual(
      (page.recipes as { recipes: unknown[] }).recipes,
      [{ kind: 'taskRun', name: 'Complete tasks', group: 'shipped', description, variants: [{ name: 'per-task assignment', own: false, isDefault: true }], selected: 0, primary: true }],
      'the page filling execute tasks draws Complete tasks as the task run, with its description and no variant of its own to pick, marked as the one primary button',
    );
    const rows = [
      'Picked Task: claude fable xhigh by pick',
      'Auto Task: claude opus xhigh by auto-assign',
      'Picked Over Kept Task: codex gpt-6-luna high by pick',
      'Changed Brief Task: antigravity claude-opus-5-5 high by default',
      'Default Task: antigravity claude-opus-5-5 high by default',
    ];
    assert.deepStrictEqual(assignmentRows(page), rows);

    const count = created.length;
    notifications.length = 0;
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
    const started = created.slice(count);
    assert.strictEqual(started.length, 1, 'a click starts one runner for the mission, and no auto-assign beside it');
    const [run] = started;
    assert.strictEqual(run.name, `Gurita: Complete tasks (${TASK_RUN_MISSION})`);
    assert.strictEqual(run.cwd, root, 'started at the project root, as every run is');
    const handed = [
      '--mission',
      TASK_RUN_MISSION,
      '--task', 'Picked Task', 'claude', 'fable', 'xhigh', 'pick',
      '--task', 'Auto Task', 'claude', 'opus', 'xhigh', 'auto-assign',
      '--task', 'Picked Over Kept Task', 'codex', 'gpt-6-luna', 'high', 'pick',
      '--task', 'Changed Brief Task', 'antigravity', 'claude-opus-5-5', 'high', 'default',
      '--task', 'Default Task', 'antigravity', 'claude-opus-5-5', 'high', 'default',
      '--default', 'antigravity', 'claude-opus-5-5', 'high',
    ];
    assert.deepStrictEqual(
      withoutPauseFile(run.args),
      [RUNNER, 'loop', '--close-when-finished', ...handed],
      "the runner's loop is handed each task's assignment as its row reads it, in the list's order, with its source, and the default, the auto-close option set as for every run",
    );
    assert.deepStrictEqual(run.env, {}, 'every value reaches the runner on its command line, none in its environment');
    assert.deepStrictEqual(notifications, []);

    // A pick changed while the run is on counts for no running run: nothing more is read or started.
    const from = openWindow(TASK_RUN_MISSION).posts.length;
    await savePick(storage, TASK_RUN_MISSION, makeSavedPick({ title: 'Default Task', brief: briefs['Default Task'] }, { harness: 'claude', model: 'sonnet', effort: 'medium' }, replaced, new Date()));
    await pane.assignmentsChanged(context);
    await windowPosted(TASK_RUN_MISSION, 'page', from);
    assert.strictEqual(created.length, count + 1, 'nothing is started for the changed pick');
    assert.deepStrictEqual(withoutPauseFile(run.args), [RUNNER, 'loop', '--close-when-finished', ...handed], 'and the run keeps what it was handed');
    placedClicks.length = 0;
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
    assert.strictEqual(created.length, count + 1, 'a second click while the run is going starts nothing');
    assert.deepStrictEqual(placedClicks, [{ subject: TASK_RUN_MISSION, run: { kind: 'recipe', recipe: 'Complete tasks', variant: 'per-task assignment' }, values: {} }], 'and is placed behind it');
    assert.deepStrictEqual(notifications, []);
    for (const listener of [...closeListeners]) {
      listener(run);
    }

    // With auto-close off and the default's harness disabled: the default is not handed, and the tasks falling to it get no group.
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    fs.writeFileSync(
      store,
      JSON.stringify({ defaultAssignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, harnesses: { antigravity: { enabled: false } } }),
    );
    const disabled = await pageAfter({ type: 'refresh' }, TASK_RUN_MISSION);
    assert.deepStrictEqual(assignmentRows(disabled), [
      'Picked Task: claude fable xhigh by pick',
      'Auto Task: claude opus xhigh by auto-assign',
      'Picked Over Kept Task: codex gpt-6-luna high by pick',
      'Changed Brief Task: unassigned',
      'Default Task: claude sonnet medium by pick',
    ]);
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
    assert.strictEqual(created.length, count + 2);
    const second = created[created.length - 1];
    assert.deepStrictEqual(
      withoutPauseFile(second.args),
      [
        RUNNER,
        'loop',
        '--mission',
        TASK_RUN_MISSION,
        '--task', 'Picked Task', 'claude', 'fable', 'xhigh', 'pick',
        '--task', 'Auto Task', 'claude', 'opus', 'xhigh', 'auto-assign',
        '--task', 'Picked Over Kept Task', 'codex', 'gpt-6-luna', 'high', 'pick',
        '--task', 'Default Task', 'claude', 'sonnet', 'medium', 'pick',
      ],
      'an unassigned task and the default passed over are handed nothing, so the run stops before that task',
    );
    for (const listener of [...closeListeners]) {
      listener(second);
    }

    // A project variant joining Complete tasks by its heading is no task run: selected, it runs its lines as a chain.
    fs.writeFileSync(store, JSON.stringify({}));
    fs.writeFileSync(path.join(root, 'gurita_recipes.md'), '### Complete tasks\n#### Project chain\n```\necho project <path>\n```\n');
    const joined = await pageAfter({ type: 'refresh' }, TASK_RUN_MISSION);
    assert.deepStrictEqual(
      ((joined.recipes as { recipes: { kind: string; variants: unknown[] }[] }).recipes).map((entry) => [entry.kind, entry.variants]),
      [['taskRun', [{ name: 'per-task assignment', own: false, isDefault: true }, { name: 'Project chain', own: false, project: true }]]],
    );
    const selected = await pageAfter({ type: 'selectVariant', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'Project chain' }, TASK_RUN_MISSION);
    assert.strictEqual((selected.recipes as { recipes: { kind: string }[] }).recipes[0].kind, 'runnable');
    send({ type: 'runRecipe', mission: TASK_RUN_MISSION, recipe: 'Complete tasks', variant: 'Project chain' });
    assert.strictEqual(created.length, count + 3);
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args.slice(0, 3), [RUNNER, 'chain', '--'], 'the project variant runs as a chain');
    assert.deepStrictEqual(chain.env, { GURITA_PATH: TASK_RUN_MISSION });
    for (const listener of [...closeListeners]) {
      listener(chain);
    }
  } finally {
    process.env.HOME = home;
  }
});

test("a click on Complete tasks starts nothing and says why while the mission's task list does not read", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const mission = 'pkg/mission_task_run_unread/';
    const root = project(mission);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(fakeHome, 'recipes.md') };
    workspaceState.clear();
    fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), '# TASKS TODO\n\n<<<<<<< HEAD\n## A Task\n\nOurs.\n=======\n## Another Task\n\nTheirs.\n>>>>>>> branch\n');
    const page = await pageAfter({ type: 'refresh' }, mission);
    assert.notStrictEqual((page.tasks as { state: string }).state, 'read', 'the task list holds a merge-conflict marker');
    const listed = (page.recipes as { recipes: { name: string; kind: string }[] }).recipes.find((entry) => entry.name === 'Complete tasks');
    assert.strictEqual(listed?.kind, 'taskRun', 'with no step chosen the page lists every recipe, the task run among them');
    const count = created.length;
    notifications.length = 0;
    send({ type: 'runRecipe', mission, recipe: 'Complete tasks', variant: 'per-task assignment' });
    assert.strictEqual(created.length, count, 'no run starts');
    assert.deepStrictEqual(notifications, [pane.taskRunNotStarted(mission, 'its task list could not be read.')]);
  } finally {
    process.env.HOME = home;
  }
});

const PAUSE_MISSION = 'pkg/mission_pause/';

test("Pause execution writes the task run's pause-request file and Cancel pause removes it, each click posting every window the task runs and the pending pause afresh, while a click with no task run going, for another mission, or of no boolean changes nothing, and the file's directory goes once the run's terminal closes", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(PAUSE_MISSION);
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
    writeTasks(root, PAUSE_MISSION, { 'First Task': 'Do the first.', 'Second Task': 'Do the second.' });
    const window = openWindow(PAUSE_MISSION);
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    /** The task runs and the pending pauses the latest message of `type` posted to the window beyond its first `from` carries. */
    const carried = async (type: string, from: number): Promise<[boolean, boolean]> => {
      const message = await windowPosted(PAUSE_MISSION, type, from);
      return [(message.taskRuns as string[]).includes(PAUSE_MISSION), (message.pausing as string[]).includes(PAUSE_MISSION)];
    };
    /** Sends `message` from the window and returns whether it posted a running message. */
    const posts = (message: unknown): boolean => {
      const from = window.posts.length;
      sendFrom(PAUSE_MISSION, message);
      return window.posts.slice(from).some((each) => each.type === 'running');
    };

    // No run going: the page is posted no task run and no pause, and a click changes nothing.
    let from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [false, false], 'the page is posted no task run and no pending pause');
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), false, 'a click with no run going posts nothing');

    // The task run Complete tasks starts is handed its pause-request file and enables the button.
    send({ type: 'runRecipe', mission: PAUSE_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
    const run = created[created.length - 1];
    assert.strictEqual(run.name, `Gurita: Complete tasks (${PAUSE_MISSION})`);
    withoutPauseFile(run.args);
    const file = run.args[run.args.length - 1];
    assert.deepStrictEqual([runs.taskRunMissions().includes(PAUSE_MISSION), runs.pausingMissions().includes(PAUSE_MISSION)], [true, false]);
    from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [true, false], 'a page answered while the task run goes is posted it, with no pause pending');

    // Pause execution writes the file, the page posted the pause pending; Cancel pause removes it.
    from = window.posts.length;
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), true);
    assert.strictEqual(fs.existsSync(file), true, "the click writes the file the run's runner was handed");
    assert.deepStrictEqual(await carried('running', from), [true, true], 'every window is posted the pause pending');
    from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [true, true], 'and a page answered meanwhile shows it too');
    from = window.posts.length;
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: false }), true);
    assert.strictEqual(fs.existsSync(file), false, 'Cancel pause removes the file, withdrawing the request');
    assert.strictEqual(fs.existsSync(path.dirname(file)), true, 'its directory stays while the run goes');
    assert.deepStrictEqual(await carried('running', from), [true, false], 'every window is posted the pause withdrawn');

    // A click naming another mission, or carrying no boolean, changes nothing.
    assert.strictEqual(posts({ type: 'pauseExecution', mission: 'pkg/mission_elsewhere/', pause: true }), false);
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: 'yes' }), false);
    assert.strictEqual(fs.existsSync(file), false, 'neither writes the file');

    // A pause pending stays shown until the run's terminal closes, which takes the file's directory away.
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), true);
    assert.strictEqual(runs.pausingMissions().includes(PAUSE_MISSION), true);
    close(run);
    assert.strictEqual(fs.existsSync(path.dirname(file)), false, "the run's terminal closing takes the file's directory away");
    assert.deepStrictEqual([runs.taskRunMissions().includes(PAUSE_MISSION), runs.pausingMissions().includes(PAUSE_MISSION)], [false, false]);
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: false }), false, 'a click once the run ended changes nothing');

    // A chain is no task run: its page is posted none, and a click writes nothing and posts nothing.
    fs.writeFileSync(path.join(root, 'gurita_recipes.md'), '### Complete tasks\n#### Project chain\n```\necho project <path>\n```\n');
    await pageAfter({ type: 'refresh' }, PAUSE_MISSION);
    await pageAfter({ type: 'selectVariant', mission: PAUSE_MISSION, recipe: 'Complete tasks', variant: 'Project chain' }, PAUSE_MISSION);
    const count = created.length;
    send({ type: 'runRecipe', mission: PAUSE_MISSION, recipe: 'Complete tasks', variant: 'Project chain' });
    assert.strictEqual(created.length, count + 1);
    const chain = created[created.length - 1];
    assert.deepStrictEqual(chain.args.slice(0, 3), [context.asAbsolutePath('runner.py'), 'chain', '--close-when-finished']);
    assert.ok(!chain.args.includes('--pause-file'), 'a chain is handed no pause-request file');
    assert.ok(runs.runningMissions().includes(PAUSE_MISSION));
    assert.strictEqual(runs.taskRunMissions().includes(PAUSE_MISSION), false);
    from = window.posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await carried('page', from), [false, false], 'a page answered while the chain goes is posted no task run');
    assert.strictEqual(posts({ type: 'pauseExecution', mission: PAUSE_MISSION, pause: true }), false, 'a click while a chain goes posts nothing');
    close(chain);
  } finally {
    process.env.HOME = home;
  }
});

const SESSIONS_MISSION = 'pkg/mission_sessions/';

test("a task run's session file is read while the run goes and at its terminal's close, the latest session per mission path and task title kept in workspaceState through the run's end, a task started again keeping only its newest session, and nothing written into the project's tree", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(SESSIONS_MISSION);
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
    writeTasks(root, SESSIONS_MISSION, { 'First Task': 'Do the first.', 'Second Task': 'Do the second.' });
    await pageAfter({ type: 'refresh' }, SESSIONS_MISSION);
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    const stored = (): unknown => workspaceState.get(TASK_SESSIONS_KEY);
    /** Starts the task run as Complete tasks does and returns its terminal and the session file it was handed. */
    const start = (): { run: StubTerminal; file: string } => {
      const count = created.length;
      send({ type: 'runRecipe', mission: SESSIONS_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
      assert.strictEqual(created.length, count + 1, 'the click starts one runner');
      const run = created[created.length - 1];
      assert.strictEqual(run.name, `Gurita: Complete tasks (${SESSIONS_MISSION})`);
      withoutPauseFile(run.args);
      return { run, file: run.args[run.args.length - 3] };
    };

    // The first run: a Claude Code session reported as soon as the runner chose its id, then a Codex one.
    const first = start();
    assert.strictEqual(stored(), undefined, 'nothing is remembered before the runner reports a session');
    fs.writeFileSync(first.file, sessionFileText([['First Task', 'claude', 'session-a']]));
    await untilStored(
      () => JSON.stringify(stored()) === JSON.stringify({ [SESSIONS_MISSION]: { 'First Task': { harness: 'claude', sessionId: 'session-a' } } }),
      'the session is remembered while the run goes',
    );
    fs.writeFileSync(first.file, sessionFileText([['First Task', 'claude', 'session-a'], ['Second Task', 'codex', 'thread-b']]));
    close(first.run);
    assert.deepStrictEqual(
      stored(),
      { [SESSIONS_MISSION]: { 'First Task': { harness: 'claude', sessionId: 'session-a' }, 'Second Task': { harness: 'codex', sessionId: 'thread-b' } } },
      "a session written just before the terminal closed is read at the close",
    );
    assert.strictEqual(fs.existsSync(path.dirname(first.file)), false, "the terminal's close takes the session file's directory away");
    assert.deepStrictEqual(
      ['First Task', 'Second Task'].map((title) => taskSession(storedTaskSessions(context.workspaceState), SESSIONS_MISSION, title)),
      [{ harness: 'claude', sessionId: 'session-a' }, { harness: 'codex', sessionId: 'thread-b' }],
      "the run's sessions are kept through its end",
    );

    // A second run, the first stopped: the task started again keeps only its newest session, the other kept as it stood.
    const second = start();
    assert.notStrictEqual(second.file, first.file, 'each run is handed a session file of its own');
    fs.writeFileSync(second.file, sessionFileText([['Second Task', 'antigravity', 'conversation-c']]));
    await untilStored(
      () => (stored() as Record<string, Record<string, { sessionId: string }>>)[SESSIONS_MISSION]['Second Task'].sessionId === 'conversation-c',
      "the newer run's session replaces the earlier one",
    );
    close(second.run);
    assert.deepStrictEqual(stored(), {
      [SESSIONS_MISSION]: { 'First Task': { harness: 'claude', sessionId: 'session-a' }, 'Second Task': { harness: 'antigravity', sessionId: 'conversation-c' } },
    });

    // A run whose runner reported nothing leaves what was remembered as it stood.
    const third = start();
    close(third.run);
    assert.deepStrictEqual(Object.keys(stored() as object), [SESSIONS_MISSION]);
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});
