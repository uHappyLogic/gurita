import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { assignmentRows, AUTO_BRIEFS, AUTO_GUIDELINE, closeListeners, context, created, git, notifications, openWindow, packaged, pageAfter, pageWhere, pane, placedClicks, project, runs, send, StubTerminal, untilStored, withoutPauseFile, workspace, workspaceState, writeTasks } from './paneEditor';
import { KEPT_RESULTS_KEY, SAVED_PICKS_KEY, briefHash, keepResult, makeKeptResult, makeSavedPick, savePick } from '../assignmentStores';
import { enabledHarnesses, fillAssignPrompt, readAssignPrompt } from '../assignPrompt';
import { AUTO_ASSIGN_SKIPPED, NO_RESULT_FILE, autoAssignArguments, autoAssignLine } from '../autoAssign';
import { buildLine } from '../placeholders';
import { parseShippedRecipes } from '../recipes';
import { readHarnessLists, readHarnessStates } from '../harnessSettings';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here Auto-assign,
// and Derive and complete tasks, which runs it between its chain and its task run.

const AUTO_MISSION = 'pkg/mission_auto_assign/';

/** A result file in the form the runner's `assign` writes it: the entries taken, the tasks left with their reasons, and why the line failed, or null. */
function assignResult(taken: [string, string, string, string][], left: [string, string][], lineFailure: string | null = null): string {
  const document = {
    taken: taken.map(([title, harness, model, effort]) => ({ title, harness, model, effort })),
    left: left.map(([title, reason]) => ({ title, reason })),
    refused: [],
    line_failure: lineFailure,
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

/** The kept auto-assign results `workspaceState` holds for the mission at `mission`. */
function keptOf(mission: string): Record<string, unknown> {
  return ((workspaceState.get(KEPT_RESULTS_KEY) ?? {}) as Record<string, Record<string, unknown>>)[mission] ?? {};
}

test("Auto-assign is posted disabled while no task_assignment_guideline.md stands, and once one stands a click starts one runner assign at the project root, handed the composed headless line, every remaining title, the enabled harnesses with their lists, and a result file outside the project; the file read in full, in part, not at all, and never written each keeps every passing entry and shows the tasks left", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  /** Whether each Auto-assign run's end was told as done. */
  const ends: boolean[] = [];
  try {
    const root = project(AUTO_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    const promptFile = path.join(__dirname, '..', '..', 'assign_prompt.md');
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    packaged.set('bundled/assign_prompt.md', promptFile);
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    runs.registerRuns(context, {
      started: () => {},
      ended: () => pane.refreshMissions(context),
      runs: { started: () => {}, ended: ({ subject }, { done }) => void (subject === AUTO_MISSION && ends.push(done)) },
    });
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    // The Auto-assign run's own three values, and Antigravity disabled, so it is handed Claude Code and Codex alone.
    fs.writeFileSync(store, JSON.stringify({ runAssignments: { assign: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' } }, harnesses: { antigravity: { enabled: false } } }));
    writeTasks(root, AUTO_MISSION, AUTO_BRIEFS);
    const titles = Object.keys(AUTO_BRIEFS);
    const RUNNER = context.asAbsolutePath('runner.py');

    // No guideline stands: the button is posted disabled, and a click that still reaches the extension starts nothing.
    let page = await pageAfter({ type: 'refresh' }, AUTO_MISSION);
    assert.deepStrictEqual(page.autoAssign, { guideline: false }, 'posted with no guideline standing and no run kept');
    const count = created.length;
    notifications.length = 0;
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.length, count, 'a click on the button drawn disabled starts nothing');
    assert.deepStrictEqual(notifications, []);

    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    page = await pageAfter({ type: 'refresh' }, AUTO_MISSION);
    assert.deepStrictEqual(page.autoAssign, { guideline: true }, 'posted enabled once the guideline stands');

    // What each task stands on before the first run: a pick, an earlier kept result, and the default.
    const storage = context.workspaceState;
    const replaced = { harness: 'claude', model: 'opus', effort: 'high', source: 'default' } as const;
    await savePick(storage, AUTO_MISSION, makeSavedPick({ title: 'Parse The Input', brief: AUTO_BRIEFS['Parse The Input'] }, { harness: 'claude', model: 'fable', effort: 'xhigh' }, replaced, new Date()));
    await keepResult(storage, AUTO_MISSION, 'Write The Docs', makeKeptResult({ harness: 'claude', model: 'sonnet', effort: 'medium' }, AUTO_BRIEFS['Write The Docs']));
    const picks = JSON.stringify(workspaceState.get(SAVED_PICKS_KEY));

    /** Clicks Auto-assign and returns the run's terminal and the result file it was handed. */
    const click = (): { run: StubTerminal; file: string } => {
      const before = created.length;
      notifications.length = 0;
      send({ type: 'autoAssign', mission: AUTO_MISSION });
      assert.strictEqual(created.length, before + 1, 'a click starts one runner');
      assert.deepStrictEqual(notifications, []);
      const run = created[created.length - 1];
      return { run, file: run.args[run.args.length - 1] };
    };
    /** Closes the run's terminal, as the person or the runner's own exit does. */
    const close = (run: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(run);
      }
    };

    // The first run: the arguments a click builds.
    const first = click();
    assert.strictEqual(first.run.name, `Gurita: Auto-assign (${AUTO_MISSION})`);
    assert.strictEqual(first.run.cwd, root, 'started at the project root, as every run is');
    assert.deepStrictEqual(first.run.env, {}, 'every value reaches the runner on its command line, none in its environment');
    const handed = enabledHarnesses(readHarnessStates(store), readHarnessLists(shipped, path.join(files, 'recipes.md'), store, path.join(root, 'gurita_recipes.md')));
    assert.deepStrictEqual(handed.map((each) => each.harness), ['claude', 'codex'], 'the enabled CLI harnesses alone');
    const prompt = fillAssignPrompt(readAssignPrompt(promptFile), { guideline: AUTO_GUIDELINE, tasks: titles.map((title) => ({ title, brief: AUTO_BRIEFS[title] })), harnesses: handed });
    const line = autoAssignLine({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, prompt);
    assert.ok(line.startsWith("codex exec '") || line.startsWith('codex exec "'), 'the headless form on the Auto-assign run\'s harness');
    assert.ok(line.endsWith('--dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high'), "with the run's own model and effort");
    assert.ok(prompt.includes('- Demands: care over many cases') && prompt.includes('"title": "Ship It"'), 'its prompt filled with the guideline and the remaining tasks');
    assert.deepStrictEqual(
      first.run.args,
      [RUNNER, 'assign', '--close-when-finished', ...autoAssignArguments(line, titles, handed, first.file).slice(1)],
      "the runner's assign is handed the line, every remaining title in order, each enabled harness with its whole lists, and the result file, the auto-close option set as for every run",
    );
    assert.ok(first.run.args.includes('--title') && first.run.args.filter((arg) => arg === '--harness').length === 2);
    assert.strictEqual(path.basename(first.file), 'result.json');
    assert.ok(!first.file.startsWith(root), 'the result file stands outside the project');
    assert.ok(fs.existsSync(path.dirname(first.file)) && !fs.existsSync(first.file), "in a directory of the extension's own, not yet written");
    assert.deepStrictEqual(runs.runningMissions().filter((each) => each === AUTO_MISSION), [AUTO_MISSION], "held as the mission's run");
    placedClicks.length = 0;
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.filter((each) => each.name === first.run.name).length, 1, 'a second click while the run goes starts nothing');
    assert.deepStrictEqual(placedClicks, [{ subject: AUTO_MISSION, run: { kind: 'autoAssign' }, values: {} }], 'and is placed behind it');
    assert.deepStrictEqual(notifications, []);

    // Taken in full, read as soon as the file stands, before the terminal closes: every entry is kept, an earlier result replaced, the pick left standing over its result.
    let from = openWindow(AUTO_MISSION).posts.length;
    fs.writeFileSync(first.file, assignResult([
      ['Parse The Input', 'claude', 'opus', 'xhigh'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high'],
      ['Ship It', 'claude', 'sonnet', 'medium'],
    ], []));
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: unknown }).outcome !== undefined);
    assert.deepStrictEqual(page.autoAssign, { guideline: true, outcome: { taken: 3, total: 3, left: [] } }, 'the page is told the run took every task');
    assert.deepStrictEqual(keptOf(AUTO_MISSION), {
      'Parse The Input': { harness: 'claude', model: 'opus', effort: 'xhigh', briefHash: briefHash(AUTO_BRIEFS['Parse The Input']) },
      'Write The Docs': { harness: 'codex', model: 'gpt-6-luna', effort: 'high', briefHash: briefHash(AUTO_BRIEFS['Write The Docs']) },
      'Ship It': { harness: 'claude', model: 'sonnet', effort: 'medium', briefHash: briefHash(AUTO_BRIEFS['Ship It']) },
    }, "each taken task's entry is kept as its result in workspaceState, hashed against its brief, the earlier result replaced");
    assert.deepStrictEqual(assignmentRows(page), [
      'Parse The Input: claude fable xhigh by pick',
      'Write The Docs: codex gpt-6-luna high by auto-assign',
      'Ship It: claude sonnet medium by auto-assign',
    ], 'the rows follow at once, a pick still standing over its kept result');
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), picks, 'no pick is touched');
    assert.strictEqual(fs.existsSync(path.dirname(first.file)), false, "the result file's directory is removed once read");
    assert.ok(runs.runningMissions().includes(AUTO_MISSION), 'read while the run is still held, its terminal open');
    close(first.run);
    assert.ok(!runs.runningMissions().includes(AUTO_MISSION));

    // Taken in part: the passing entry replaces that task's result, and each task left keeps what it had, the left ones and why shown.
    const second = click();
    assert.notStrictEqual(second.file, first.file, 'each run is handed a result file of its own');
    from = openWindow(AUTO_MISSION).posts.length;
    const leftInPart: [string, string][] = [
      ['Parse The Input', 'its entry names the model "gpt-9", not in the model list of claude'],
      ['Ship It', 'the print holds no entry for it'],
    ];
    fs.writeFileSync(second.file, assignResult([['Write The Docs', 'claude', 'opus', 'high']], leftInPart));
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: { taken: number } }).outcome?.taken === 1);
    assert.deepStrictEqual(page.autoAssign, {
      guideline: true,
      outcome: { taken: 1, total: 3, left: leftInPart.map(([title, reason]) => ({ title, reason })) },
    }, 'the page is told which tasks were left and why');
    assert.deepStrictEqual(keptOf(AUTO_MISSION), {
      'Parse The Input': { harness: 'claude', model: 'opus', effort: 'xhigh', briefHash: briefHash(AUTO_BRIEFS['Parse The Input']) },
      'Write The Docs': { harness: 'claude', model: 'opus', effort: 'high', briefHash: briefHash(AUTO_BRIEFS['Write The Docs']) },
      'Ship It': { harness: 'claude', model: 'sonnet', effort: 'medium', briefHash: briefHash(AUTO_BRIEFS['Ship It']) },
    }, 'the taken task is replaced, each left task keeping its earlier result');
    assert.deepStrictEqual(assignmentRows(page), [
      'Parse The Input: claude fable xhigh by pick',
      'Write The Docs: claude opus high by auto-assign',
      'Ship It: claude sonnet medium by auto-assign',
    ], 'a left task keeps its pick or its earlier kept result');
    close(second.run);

    // Taken not at all: a failed line takes nothing, every task kept as it was, the failure and the tasks shown.
    const kept = JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY));
    const third = click();
    from = openWindow(AUTO_MISSION).posts.length;
    const failure = 'the assigning line exited with status 1';
    fs.writeFileSync(third.file, assignResult([], titles.map((title): [string, string] => [title, failure]), failure));
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: { failure?: string } }).outcome?.failure === failure);
    assert.deepStrictEqual(page.autoAssign, {
      guideline: true,
      outcome: { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: failure })), failure },
    });
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), kept, 'nothing is kept');
    close(third.run);

    // A run whose terminal closed with no file standing took nothing, and says so.
    const fourth = click();
    from = openWindow(AUTO_MISSION).posts.length;
    close(fourth.run);
    page = await pageWhere(AUTO_MISSION, from, (each) => (each.autoAssign as { outcome?: { failure?: string } }).outcome?.failure === NO_RESULT_FILE);
    assert.deepStrictEqual((page.autoAssign as { outcome: unknown }).outcome, { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: NO_RESULT_FILE })), failure: NO_RESULT_FILE });
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), kept, 'nothing is kept');
    assert.strictEqual(fs.existsSync(path.dirname(fourth.file)), false, 'the directory is removed at the close');
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), picks, 'no pick was ever touched');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");

    await untilStored(() => ends.length === 4, 'the end of the last run is told once its outcome is kept');
    assert.deepStrictEqual(ends, [true, true, false, false], 'a run that took every task or some is told as done, and one that took none or wrote no result is not');

    // A guideline gone since the page was posted, and a task list holding no task, start nothing and say why.
    fs.rmSync(path.join(root, 'task_assignment_guideline.md'));
    const before = created.length;
    notifications.length = 0;
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.length, before);
    assert.deepStrictEqual(notifications, [pane.autoAssignNotStarted(AUTO_MISSION, 'no task_assignment_guideline.md stands in the project root.')]);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    writeTasks(root, AUTO_MISSION, {});
    page = await pageAfter({ type: 'refresh' }, AUTO_MISSION);
    assert.deepStrictEqual((page.tasks as { remaining: unknown[] }).remaining, []);
    notifications.length = 0;
    send({ type: 'autoAssign', mission: AUTO_MISSION });
    assert.strictEqual(created.length, before);
    assert.deepStrictEqual(notifications, [pane.autoAssignNotStarted(AUTO_MISSION, 'no task remains.')]);
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

const PREPARE_MISSION = 'pkg/mission_prepare_execute/';

/** The lines of the one variant of `Derive and complete tasks` the shipped file `file` holds, as written. */
function prepareAndExecuteLines(file: string): string[] {
  const recipe = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file).find((each) => each.name === 'Derive and complete tasks');
  assert.ok(recipe !== undefined && recipe.variants.length === 1);
  return recipe.variants[0].lines;
}

/** The values every `--title` option of a runner's argument list hands, in order. */
function titlesHanded(args: readonly string[]): string[] {
  return args.flatMap((arg, index) => (arg === '--title' ? [args[index + 1]] : []));
}

test("Derive and complete tasks runs its two headless lines as a chain with a finished file, then, once it stands, Auto-assign as a further runner and the task run as Complete tasks would, each following the one before: skipped with its notice while no guideline stands, stopping before the task run when the step took nothing, and going on when it took all or some", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(PREPARE_MISSION);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${PREPARE_MISSION}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    packaged.set('bundled/assign_prompt.md', path.join(__dirname, '..', '..', 'assign_prompt.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const RUNNER = context.asAbsolutePath('runner.py');
    const titles = Object.keys(AUTO_BRIEFS);
    const chainLines = prepareAndExecuteLines(shipped).map((line) => buildLine(line, { path: PREPARE_MISSION }));

    /** Closes `terminal`, as the person or the runner's own exit does. */
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    /** Waits until a terminal beyond the first `count` is created, and returns it. */
    const next = async (count: number): Promise<StubTerminal> => {
      for (let attempt = 0; attempt < 400 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.strictEqual(created.length, count + 1, 'one further runner is started');
      return created[count];
    };
    /** Waits long past the finished file's poll, and asserts no terminal beyond the first `count` was created. */
    const none = async (count: number, why: string): Promise<void> => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      assert.strictEqual(created.length, count, why);
    };
    /** The commit the mission stands on before its tasks are derived. */
    const head = (): string => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    let base = head();
    /** The project put back on `base`, as before a derive, and the mission's page drawn filling derive tasks. */
    const reset = async (): Promise<Record<string, unknown>> => {
      git(root, 'reset', '-q', '--hard', base);
      const page = await pageAfter({ type: 'refresh' }, PREPARE_MISSION);
      assert.strictEqual(page.step, 'derive');
      return page;
    };
    /**
     * Clicks Derive and complete tasks and returns the chain's terminal and its finished file, the
     * runner's `chain` handed the two lines after `--finished-file`, then derives the tasks as its
     * lines would, the session's live read left as it was so they are read afresh from disk.
     */
    const click = (): { chain: StubTerminal; file: string } => {
      const before = created.length;
      notifications.length = 0;
      send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'answer, derive, assign, complete' });
      assert.strictEqual(created.length, before + 1, 'a click starts one runner, the chain alone');
      const chain = created[before];
      assert.strictEqual(chain.name, `Gurita: Derive and complete tasks (${PREPARE_MISSION})`);
      assert.strictEqual(chain.cwd, root);
      assert.deepStrictEqual(chain.args.slice(0, 4), [RUNNER, 'chain', '--close-when-finished', '--finished-file']);
      assert.strictEqual(chain.args[5], '--');
      assert.deepStrictEqual(chain.args.slice(6), chainLines, 'the runner is handed the two headless lines alone, as a chain');
      assert.strictEqual(chainLines.length, 2);
      assert.deepStrictEqual(chain.env, { GURITA_PATH: PREPARE_MISSION });
      const file = chain.args[4];
      assert.strictEqual(path.basename(file), 'finished');
      assert.ok(path.basename(path.dirname(file)).startsWith('gurita-chain-') && !file.startsWith(root), 'in a directory of its own outside the project');
      assert.ok(runs.runningMissions().includes(PREPARE_MISSION));
      assert.ok(!runs.taskRunMissions().includes(PREPARE_MISSION), "the chain's lines are no task run, so its page's Pause execution stays disabled");
      writeTasks(root, PREPARE_MISSION, AUTO_BRIEFS);
      return { chain, file };
    };
    const loopArgs = (tasks: string[][], extra: string[] = []): string[] => [
      RUNNER,
      'loop',
      '--close-when-finished',
      '--mission',
      PREPARE_MISSION,
      ...tasks.flatMap((each) => ['--task', ...each]),
      '--default', 'claude', 'opus', 'high',
      ...extra,
    ];
    const outcomeOf = async (from: number, check: (outcome: Record<string, unknown>) => boolean): Promise<unknown> =>
      (await pageWhere(PREPARE_MISSION, from, (page) => {
        const outcome = (page.autoAssign as { outcome?: Record<string, unknown> }).outcome;
        return outcome !== undefined && check(outcome);
      })).autoAssign;

    // The page lists the recipe on its one variant, posted as ending in the task run.
    const page = await reset();
    const listed = (page.recipes as { recipes: { name: string; kind: string; endsInTaskRun?: boolean; variants: unknown[] }[] }).recipes.find(
      (entry) => entry.name === 'Derive and complete tasks',
    );
    assert.deepStrictEqual([listed?.kind, listed?.endsInTaskRun, listed?.variants], ['runnable', true, [{ name: 'answer, derive, assign, complete', own: false, isDefault: true }]]);
    assert.deepStrictEqual(page.autoAssign, { guideline: false });

    // No guideline stands: the step is skipped and the task run starts at once, handed the notice for its end, the page saying so too.
    let from = openWindow(PREPARE_MISSION).posts.length;
    let count = created.length;
    let { chain, file } = click();
    fs.writeFileSync(file, '');
    let loop = await next(count + 1);
    assert.strictEqual(loop.name, `Gurita: Complete tasks (${PREPARE_MISSION})`, 'started as the Complete tasks button starts the task run, with no Auto-assign run before it');
    assert.strictEqual(loop.cwd, root);
    assert.deepStrictEqual(
      withoutPauseFile(loop.args),
      loopArgs(titles.map((title) => [title, 'claude', 'opus', 'high', 'default']), ['--notice', AUTO_ASSIGN_SKIPPED]),
      'each task the chain derived, read afresh, on the default, and the notice the run prints in its end',
    );
    assert.strictEqual(AUTO_ASSIGN_SKIPPED, 'The Auto-assign step was skipped because no task_assignment_guideline.md stands in the project root.');
    assert.deepStrictEqual(loop.env, {}, 'every value on its command line, none in its environment');
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.skipped !== undefined), {
      guideline: false,
      outcome: { taken: 0, total: 3, left: [], skipped: AUTO_ASSIGN_SKIPPED },
    }, 'the mission page says the step was skipped because no guideline stands');
    assert.strictEqual(fs.existsSync(path.dirname(file)), false, "the finished file's directory is removed once read");
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), 'the task run holds the mission');
    assert.ok(runs.taskRunMissions().includes(PREPARE_MISSION), "the task run the chain ends in enables its page's Pause execution");
    close(chain);
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), "the chain's terminal closing later leaves the task run holding it");
    assert.ok(runs.taskRunMissions().includes(PREPARE_MISSION), 'and its pause request with it');
    send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'answer, derive, assign, complete' });
    assert.strictEqual(created.length, count + 2, 'a click while the task run goes starts nothing');
    close(loop);
    assert.ok(!runs.runningMissions().includes(PREPARE_MISSION));
    assert.deepStrictEqual(notifications, []);

    // A chain that stopped, its finished file never written, leads to nothing more.
    await reset();
    count = created.length;
    ({ chain } = click());
    close(chain);
    await none(count + 1, 'a chain that stopped starts no Auto-assign and no task run');

    // The guideline stands and the step takes every task: Auto-assign starts as soon as the finished file stands, while the chain's terminal still stands, then the task run on the results it kept.
    git(root, 'reset', '-q', '--hard', base);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    base = head();
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    let assign = await next(count + 1);
    assert.strictEqual(assign.name, `Gurita: Auto-assign (${PREPARE_MISSION})`);
    assert.strictEqual(assign.cwd, root);
    assert.deepStrictEqual(assign.args.slice(0, 5), [RUNNER, 'assign', '--close-when-finished', '--line', assign.args[4]]);
    assert.ok(assign.args[4].startsWith('claude -p '), "its line composed on the Auto-assign run's values, the default while none is set");
    assert.deepStrictEqual(titlesHanded(assign.args), titles, 'handed the tasks the chain derived, read afresh from the task list');
    assert.deepStrictEqual(assign.env, {});
    const result = assign.args[assign.args.length - 1];
    assert.strictEqual(path.basename(result), 'result.json');
    close(chain);
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), "Auto-assign's run took the mission's note over from the chain");
    assert.ok(!runs.taskRunMissions().includes(PREPARE_MISSION), "the Auto-assign step is no task run, so its page's Pause execution stays disabled");
    from = openWindow(PREPARE_MISSION).posts.length;
    fs.writeFileSync(result, assignResult([
      ['Parse The Input', 'claude', 'fable', 'xhigh'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high'],
      ['Ship It', 'claude', 'sonnet', 'medium'],
    ], []));
    loop = await next(count + 2);
    assert.strictEqual(loop.name, `Gurita: Complete tasks (${PREPARE_MISSION})`);
    assert.deepStrictEqual(withoutPauseFile(loop.args), loopArgs([
      ['Parse The Input', 'claude', 'fable', 'xhigh', 'auto-assign'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high', 'auto-assign'],
      ['Ship It', 'claude', 'sonnet', 'medium', 'auto-assign'],
    ]), 'the task run is handed each kept result, and no notice');
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.taken === 3), { guideline: true, outcome: { taken: 3, total: 3, left: [] } });
    close(assign);
    assert.ok(runs.runningMissions().includes(PREPARE_MISSION), 'the task run holds the mission once the Auto-assign terminal closes');
    close(loop);

    // The step takes some: the chain goes on to the task run, each left task on its pick, an earlier kept result, or the default, the page naming them.
    workspaceState.delete(KEPT_RESULTS_KEY);
    await savePick(
      context.workspaceState,
      PREPARE_MISSION,
      makeSavedPick({ title: 'Write The Docs', brief: AUTO_BRIEFS['Write The Docs'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, { harness: 'claude', model: 'opus', effort: 'high', source: 'default' }, new Date()),
    );
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    assign = await next(count + 1);
    from = openWindow(PREPARE_MISSION).posts.length;
    const leftInPart: [string, string][] = [
      ['Write The Docs', 'its entry names the model "gpt-9", not in the model list of claude'],
      ['Ship It', 'the print holds no entry for it'],
    ];
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([['Parse The Input', 'claude', 'opus', 'xhigh']], leftInPart));
    loop = await next(count + 2);
    assert.deepStrictEqual(withoutPauseFile(loop.args), loopArgs([
      ['Parse The Input', 'claude', 'opus', 'xhigh', 'auto-assign'],
      ['Write The Docs', 'codex', 'gpt-6-luna', 'high', 'pick'],
      ['Ship It', 'claude', 'opus', 'high', 'default'],
    ]), 'the taken task on its result, the left ones on their pick and the default');
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.taken === 1), {
      guideline: true,
      outcome: { taken: 1, total: 3, left: leftInPart.map(([title, reason]) => ({ title, reason })) },
    }, 'the page names the tasks left and why');
    assert.deepStrictEqual(notifications, []);
    close(chain);
    close(assign);
    close(loop);

    // The step takes nothing, its headless line failing: the chain stops before the task run, saying so.
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    assign = await next(count + 1);
    from = openWindow(PREPARE_MISSION).posts.length;
    const failure = 'the assigning line exited with status 1';
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([], titles.map((title): [string, string] => [title, failure]), failure));
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.failure === failure), {
      guideline: true,
      outcome: { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: failure })), failure },
    });
    await none(count + 2, 'a step that took nothing starts no task run');
    assert.deepStrictEqual(notifications, [pane.taskRunNotStarted(PREPARE_MISSION, pane.STEP_TOOK_NOTHING)]);
    close(chain);
    close(assign);
    assert.ok(!runs.runningMissions().includes(PREPARE_MISSION), 'nothing holds the mission once the Auto-assign terminal closes');

    // The step takes nothing, its print holding no readable entry: the chain stops before the task run too.
    await reset();
    count = created.length;
    ({ chain, file } = click());
    fs.writeFileSync(file, '');
    assign = await next(count + 1);
    from = openWindow(PREPARE_MISSION).posts.length;
    const unread = 'the print holds no entry for it';
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([], titles.map((title): [string, string] => [title, unread])));
    assert.deepStrictEqual(await outcomeOf(from, (outcome) => outcome.taken === 0 && outcome.failure === undefined), {
      guideline: true,
      outcome: { taken: 0, total: 3, left: titles.map((title) => ({ title, reason: unread })) },
    });
    await none(count + 2, 'a print holding no readable entry starts no task run');
    assert.deepStrictEqual(notifications, [pane.taskRunNotStarted(PREPARE_MISSION, pane.STEP_TOOK_NOTHING)]);
    close(chain);
    close(assign);
    assert.strictEqual(
      execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }),
      '',
      "nothing is written into the project's tree",
    );
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

test("on a connected project Derive and complete tasks is reported as one run, its report carried from its chain to its Auto-assign step and its task run, its end told once, at its task run, whether the step was skipped or took a part", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const told: string[] = [];
  runs.registerRuns(context, {
    started: () => {},
    ended: () => pane.refreshMissions(context),
    stage: pane.recipeStage,
    report: {
      connected: () => true,
      started: (run) => void told.push(`started ${run.recipe} ${JSON.stringify({ chained: run.chained })}`),
      progressed: () => undefined,
      ended: (run, ending) =>
        void told.push(`ended ${run.recipe} ${JSON.stringify({ part: ending.part, taskRun: ending.taskRun !== undefined })}`),
      partStarted: (run, part) => void told.push(`part ${run.recipe} ${part}`),
    },
  });
  try {
    const root = project(PREPARE_MISSION);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${PREPARE_MISSION}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    packaged.set('bundled/assign_prompt.md', path.join(__dirname, '..', '..', 'assign_prompt.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    const close = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    const next = async (count: number): Promise<StubTerminal> => {
      for (let attempt = 0; attempt < 400 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.strictEqual(created.length, count + 1, 'one further runner is started');
      return created[count];
    };
    const toldCount = async (count: number, why: string): Promise<void> => {
      for (let attempt = 0; attempt < 400 && told.length < count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.strictEqual(told.length, count, why);
    };
    const base = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const click = async (): Promise<{ chain: StubTerminal; file: string }> => {
      git(root, 'reset', '-q', '--hard', base);
      await pageAfter({ type: 'refresh' }, PREPARE_MISSION);
      const before = created.length;
      send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'answer, derive, assign, complete' });
      const chain = created[before];
      writeTasks(root, PREPARE_MISSION, AUTO_BRIEFS);
      return { chain, file: chain.args[4] };
    };

    // No guideline stands: the step is skipped, and the task run carries the chain's report.
    let count = created.length;
    let { chain, file } = await click();
    assert.deepStrictEqual(told, [`started Derive and complete tasks {"chained":true}`], 'told once, as its chain starts');
    fs.writeFileSync(file, '');
    let loop = await next(count + 1);
    assert.deepStrictEqual(told.slice(1), ['part Derive and complete tasks tasks'], 'its task run starts under the same report');
    close(chain);
    close(loop);
    await toldCount(3, 'its end is told once, at its task run');
    assert.strictEqual(told[2], 'ended Derive and complete tasks {"part":"tasks","taskRun":true}');

    // The guideline stands and the step takes one task, leaving two: the report passes through the step to the task run.
    told.length = 0;
    git(root, 'reset', '-q', '--hard', base);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    const guided = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    git(root, 'reset', '-q', '--hard', guided);
    await pageAfter({ type: 'refresh' }, PREPARE_MISSION);
    count = created.length;
    send({ type: 'runRecipe', mission: PREPARE_MISSION, recipe: 'Derive and complete tasks', variant: 'answer, derive, assign, complete' });
    chain = created[count];
    file = chain.args[4];
    writeTasks(root, PREPARE_MISSION, AUTO_BRIEFS);
    fs.writeFileSync(file, '');
    const assign = await next(count + 1);
    assert.deepStrictEqual(told.slice(1), ['part Derive and complete tasks assign'], 'its Auto-assign step starts under the same report');
    const left: [string, string][] = [
      ['Write The Docs', 'the print holds no entry for it'],
      ['Ship It', 'the print holds no entry for it'],
    ];
    fs.writeFileSync(assign.args[assign.args.length - 1], assignResult([['Parse The Input', 'claude', 'opus', 'xhigh']], left));
    loop = await next(count + 2);
    assert.deepStrictEqual(told.slice(2), ['part Derive and complete tasks tasks']);
    close(chain);
    close(assign);
    close(loop);
    await toldCount(4, 'its end is told once, at its task run');
    assert.strictEqual(told[3], 'ended Derive and complete tasks {"part":"tasks","taskRun":true}');
  } finally {
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

test("a variant of the person's own joining Derive and complete tasks by its heading runs its lines as a chain alone, with no finished file, no Auto-assign step, and no task run", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const mission = 'pkg/mission_prepare_own/';
    const root = project(mission);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${mission}`);
    fs.writeFileSync(path.join(root, 'task_assignment_guideline.md'), AUTO_GUIDELINE);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Add the task assignment guideline');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    const shipped = path.join(__dirname, '..', '..', 'shipped_recipes.md');
    const lines = prepareAndExecuteLines(shipped);
    fs.writeFileSync(path.join(files, 'recipes.md'), `### Derive and complete tasks\n#### Mine\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', shipped);
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const RUNNER = context.asAbsolutePath('runner.py');
    await pageAfter({ type: 'refresh' }, mission);
    const selected = await pageAfter({ type: 'selectVariant', mission, recipe: 'Derive and complete tasks', variant: 'Mine' }, mission);
    const entry = (selected.recipes as { recipes: { name: string; kind: string; endsInTaskRun?: boolean; variants: { name: string }[]; selected: number }[] }).recipes.find(
      (each) => each.name === 'Derive and complete tasks',
    );
    assert.deepStrictEqual([entry?.kind, entry?.endsInTaskRun, entry?.variants[entry.selected].name], ['runnable', undefined, 'Mine']);
    const count = created.length;
    send({ type: 'runRecipe', mission, recipe: 'Derive and complete tasks', variant: 'Mine' });
    assert.strictEqual(created.length, count + 1);
    const chain = created[count];
    assert.deepStrictEqual(chain.args.slice(0, 4), [RUNNER, 'chain', '--close-when-finished', '--'], 'run as a chain with no finished file');
    writeTasks(root, mission, AUTO_BRIEFS);
    for (const listener of [...closeListeners]) {
      listener(chain);
    }
    await new Promise((resolve) => setTimeout(resolve, 700));
    assert.strictEqual(created.length, count + 1, 'nothing follows its lines');
  } finally {
    process.env.HOME = home;
  }
});
