import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { assignmentRows, context, git, inputBoxes, inputPanels, notifications, openWindow, packaged, pageAfter, pane, project, send, sendFrom, SHIPPED_TEXT, showSettings, typedValues, windowPosted, workspace, workspaceState, writeTasks } from './paneEditor';
import { KEPT_RESULTS_KEY, SAVED_PICKS_KEY, keepResult, makeKeptResult, makeSavedPick, removeSavedPick, savePick } from '../assignmentStores';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the remaining
// tasks' assignments and the picks made on them.

/** The mission whose remaining tasks' assignments the assignment tests read. */
const ASSIGN_MISSION = 'pkg/mission_assigned/';

test("a mission's page is posted each remaining task's assignment as it reads now, its pick, else its kept auto-assign result, else the default, and again whenever a pick, a kept result, the default, a harness switch, or a list changes", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(ASSIGN_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const briefs = {
      'Picked Task': 'Picked on its live brief.',
      'Earlier Brief Task': 'The brief as it now reads.',
      'Auto Task': 'Auto-assigned on its live brief.',
      'Changed Brief Task': 'The brief changed since its result.',
      'Followed Task': 'Completed once since its pick.',
      'Default Task': 'Neither picked nor auto-assigned.',
    };
    writeTasks(root, ASSIGN_MISSION, briefs);
    // A completion of Followed Task committed after the moment its pick was made, so that pick no longer applies.
    fs.appendFileSync(path.join(root, ASSIGN_MISSION, 'requirements.md'), '\nA later line.\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Task-completion: Followed Task\n\n- A criterion');

    const storage = context.workspaceState;
    const replaced = { harness: 'claude', model: 'opus', effort: 'high', source: 'default' } as const;
    await savePick(storage, ASSIGN_MISSION, makeSavedPick({ title: 'Picked Task', brief: briefs['Picked Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date()));
    await savePick(
      storage,
      ASSIGN_MISSION,
      makeSavedPick({ title: 'Earlier Brief Task', brief: 'The brief as it stood when picked.' }, { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, replaced, new Date()),
    );
    await savePick(
      storage,
      ASSIGN_MISSION,
      makeSavedPick({ title: 'Followed Task', brief: briefs['Followed Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date('2020-01-01T00:00:00Z')),
    );
    await savePick(storage, 'pkg/mission_other/', makeSavedPick({ title: 'Default Task', brief: briefs['Default Task'] }, { harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, replaced, new Date()));
    await keepResult(storage, ASSIGN_MISSION, 'Auto Task', makeKeptResult({ harness: 'claude', model: 'fable', effort: 'medium' }, briefs['Auto Task']));
    await keepResult(storage, ASSIGN_MISSION, 'Changed Brief Task', makeKeptResult({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, 'The brief it was named for.'));

    const first = await pageAfter({ type: 'refresh' }, ASSIGN_MISSION);
    assert.deepStrictEqual(
      assignmentRows(first),
      [
        'Picked Task: codex gpt-6-luna high by pick',
        'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
        'Auto Task: claude fable medium by auto-assign',
        'Changed Brief Task: claude opus high by default',
        'Followed Task: claude opus high by default',
        'Default Task: claude opus high by default',
      ],
      "each task takes its pick, else its kept result on its live brief, else the shipped default; a pick a completion commit follows, a result named for another brief, and another mission's pick give nothing",
    );
    assert.deepStrictEqual(
      (first.tasks as { remaining: { title: string }[] }).remaining.map((task) => task.title),
      Object.keys(briefs),
      'the assignments stand in the order of the remaining tasks',
    );
    assert.ok(
      (workspaceState.get(SAVED_PICKS_KEY) as Record<string, Record<string, unknown>>)[ASSIGN_MISSION]['Followed Task'] !== undefined,
      'the pick a commit follows stays stored',
    );

    await showSettings();
    /** Waits until the window is posted its page again after `act`, and returns its assignment rows. */
    const rowsAfter = async (act: () => unknown): Promise<string[]> => {
      const from = openWindow(ASSIGN_MISSION).posts.length;
      await act();
      return assignmentRows((await windowPosted(ASSIGN_MISSION, 'page', from)).mission as Record<string, unknown>);
    };

    // A pick saved: the writer tells the windows, and the task takes it at once.
    let rows = await rowsAfter(async () => {
      await savePick(storage, ASSIGN_MISSION, makeSavedPick({ title: 'Default Task', brief: briefs['Default Task'] }, { harness: 'claude', model: 'sonnet', effort: 'xhigh' }, replaced, new Date()));
      await pane.assignmentsChanged(context);
    });
    assert.strictEqual(rows[5], 'Default Task: claude sonnet xhigh by pick', 'a pick saved shows at once');

    // A result kept on the live brief.
    rows = await rowsAfter(async () => {
      await keepResult(storage, ASSIGN_MISSION, 'Changed Brief Task', makeKeptResult({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, briefs['Changed Brief Task']));
      await pane.assignmentsChanged(context);
    });
    assert.strictEqual(rows[3], 'Changed Brief Task: codex gpt-6-luna high by auto-assign', 'a result kept shows at once, with no mark');

    // The pick removed: the task falls back to the default.
    rows = await rowsAfter(async () => {
      await removeSavedPick(storage, ASSIGN_MISSION, 'Default Task');
      await pane.assignmentsChanged(context);
    });
    assert.strictEqual(rows[5], 'Default Task: claude opus high by default', 'a pick removed leaves the task to the default');

    // The default picked in the Settings window.
    rows = await rowsAfter(() => send({ type: 'pickDefaultAssignment', kind: 'effort', value: 'xhigh' }));
    assert.deepStrictEqual(
      rows,
      [
        'Picked Task: codex gpt-6-luna high by pick',
        'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
        'Auto Task: claude fable medium by auto-assign',
        'Changed Brief Task: codex gpt-6-luna high by auto-assign',
        'Followed Task: claude opus xhigh by default',
        'Default Task: claude opus xhigh by default',
      ],
      'every task on the default takes the one picked',
    );

    // Codex disabled: its pick and its result are passed over for the default, and stay stored.
    const storedPicks = JSON.stringify(workspaceState.get(SAVED_PICKS_KEY));
    const storedResults = JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY));
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'codex', enabled: false }));
    assert.deepStrictEqual(rows.slice(0, 4), [
      'Picked Task: claude opus xhigh by default',
      'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
      'Auto Task: claude fable medium by auto-assign',
      'Changed Brief Task: claude opus xhigh by default',
    ]);
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), storedPicks, 'the pick passed over is not deleted');
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), storedResults, 'nor the result');
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'codex', enabled: true }));
    assert.deepStrictEqual(rows.slice(0, 4), [
      'Picked Task: codex gpt-6-luna high by pick',
      'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
      'Auto Task: claude fable medium by auto-assign',
      'Changed Brief Task: codex gpt-6-luna high by auto-assign',
    ], 'enabled again, the stored pick and result apply again');

    // A model removed from its list: the result naming it falls to the default, and comes back with it.
    rows = await rowsAfter(() => send({ type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'fable' }));
    assert.strictEqual(rows[2], 'Auto Task: claude opus xhigh by default', 'a result naming a model its list no longer holds is passed over');
    typedValues.push('fable');
    rows = await rowsAfter(() => send({ type: 'addHarnessValue', harness: 'claude', kind: 'model' }));
    assert.strictEqual(rows[2], 'Auto Task: claude fable medium by auto-assign', 'the model back in the list, the result applies again');
    rows = await rowsAfter(() => send({ type: 'removeHarnessValue', harness: 'antigravity', kind: 'effort', value: 'high' }));
    assert.strictEqual(rows[1], 'Earlier Brief Task: claude opus xhigh by default', 'a pick naming an effort its list no longer holds is passed over');
    typedValues.push('high');
    rows = await rowsAfter(() => send({ type: 'addHarnessValue', harness: 'antigravity', kind: 'effort' }));
    assert.strictEqual(rows[1], 'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief');

    // The default's harness disabled: a task with no pick or result left to apply has nothing to fall to.
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'claude', enabled: false }));
    assert.deepStrictEqual(rows, [
      'Picked Task: codex gpt-6-luna high by pick',
      'Earlier Brief Task: antigravity claude-opus-5-5 high by pick, earlier brief',
      'Auto Task: unassigned',
      'Changed Brief Task: codex gpt-6-luna high by auto-assign',
      'Followed Task: unassigned',
      'Default Task: unassigned',
    ]);
    rows = await rowsAfter(() => send({ type: 'setHarnessEnabled', harness: 'claude', enabled: true }));
    assert.strictEqual(rows[4], 'Followed Task: claude opus xhigh by default');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});

test("a mission's page is posted the cause its assignments could not be read, and none while its task list does not read", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(ASSIGN_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    writeTasks(root, ASSIGN_MISSION, { 'One Task': 'Its brief.' });
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({ defaultAssignment: { harness: 'claude-desktop', model: 'opus', effort: 'high' } }));
    const failed = (await pageAfter({ type: 'refresh' }, ASSIGN_MISSION)).assignments as { state: string; cause: string };
    assert.strictEqual(failed.state, 'failed', 'a default not in its form is not read');
    assert.match(failed.cause, /"harness" is not claude, antigravity, or codex/);

    fs.rmSync(store);
    assert.deepStrictEqual(assignmentRows(await pageAfter({ type: 'refresh' }, ASSIGN_MISSION)), ['One Task: claude opus high by default'], 'the store read again, the assignments read');
    fs.writeFileSync(path.join(root, ASSIGN_MISSION, 'TASKS_TODO.md'), '# TASKS TODO\n\n<<<<<<< ours\n## One Task\n=======\n## Two Task\n>>>>>>> theirs\n');
    const unread = await pageAfter({ type: 'refresh' }, ASSIGN_MISSION);
    assert.strictEqual((unread.tasks as { state: string }).state, 'failed');
    assert.ok(!('assignments' in unread), 'a task list that does not read is posted no assignments');
  } finally {
    process.env.HOME = home;
  }
});

/** A saved pick as `workspaceState` holds it. */
interface StoredPick {
  title: string;
  brief: string;
  harness: string;
  model: string;
  effort: string;
  replaced: { harness: string; model: string; effort: string; source: string };
  pickedAt: string;
}

/** The picks `workspaceState` holds for the mission at `mission`, by title. */
function storedPicksOf(mission: string): Record<string, StoredPick> {
  return ((workspaceState.get(SAVED_PICKS_KEY) ?? {}) as Record<string, Record<string, StoredPick>>)[mission] ?? {};
}

/** The titles of the remaining tasks the page `page` is posted as carrying a pick. */
function carrying(page: Record<string, unknown>): string[] {
  const part = page.assignments as { tasks: { title: string; carriesPick: boolean }[] };
  return part.tasks.filter((each) => each.carriesPick).map((each) => each.title);
}

test("a pick in a remaining task's pick control is saved at once as its pick, holding everything a saved pick holds, and stands over its kept result and the default; a second pick replaces it, keeping the assignment the first replaced; and a removal deletes that one pick, the task falling to its kept result or the default", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(ASSIGN_MISSION, 'pkg/mission_other/');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const briefs = {
      'Auto Task': 'Auto-assigned on its live brief.',
      'Default Task': 'Neither picked nor auto-assigned.',
      'Kept Task': 'Auto-assigned too.',
    };
    writeTasks(root, ASSIGN_MISSION, briefs);
    const storage = context.workspaceState;
    await keepResult(storage, ASSIGN_MISSION, 'Auto Task', makeKeptResult({ harness: 'claude', model: 'fable', effort: 'medium' }, briefs['Auto Task']));
    await keepResult(storage, ASSIGN_MISSION, 'Kept Task', makeKeptResult({ harness: 'antigravity', model: 'gemini-4-argon', effort: 'medium' }, briefs['Kept Task']));
    const results = JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY));

    const first = await pageAfter({ type: 'refresh' }, ASSIGN_MISSION);
    assert.deepStrictEqual(assignmentRows(first), [
      'Auto Task: claude fable medium by auto-assign',
      'Default Task: claude opus high by default',
      'Kept Task: antigravity gemini-4-argon medium by auto-assign',
    ]);
    const part = first.assignments as { offer: { harness: string; models: string[]; efforts: string[] }[]; defaultAssignment: unknown };
    assert.deepStrictEqual(
      part.offer,
      [
        { harness: 'claude', models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
        { harness: 'antigravity', models: ['claude-opus-5-5', 'gemini-4-argon'], efforts: ['high', 'medium'] },
        { harness: 'codex', models: ['gpt-6-luna'], efforts: ['high'] },
      ],
      'each pick control offers the enabled Claude Code, Antigravity, and Codex, never Claude Desktop, with their whole lists',
    );
    assert.deepStrictEqual(part.defaultAssignment, { harness: 'claude', model: 'opus', effort: 'high' }, 'and the default standing, which an unassigned row stands on');
    assert.deepStrictEqual(carrying(first), [], 'no task carries a pick yet');

    // A harness picked on a row standing on its kept result: saved at once, asking nothing.
    const boxes = inputBoxes.length;
    const panelsAnswered = inputPanels.length;
    notifications.length = 0;
    const before = Date.now();
    const picked = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'harness', value: 'codex' }, ASSIGN_MISSION);
    const after = Date.now();
    assert.deepStrictEqual(
      assignmentRows(picked),
      ['Auto Task: codex gpt-6-luna high by pick', 'Default Task: claude opus high by default', 'Kept Task: antigravity gemini-4-argon medium by auto-assign'],
      "the pick stands over the task's kept result at once, Codex's first model taken and its effort kept where listed, otherwise its first",
    );
    assert.deepStrictEqual(carrying(picked), ['Auto Task'], 'the task now carries a pick');
    const saved = storedPicksOf(ASSIGN_MISSION)['Auto Task'];
    assert.deepStrictEqual(
      { ...saved, pickedAt: undefined },
      {
        title: 'Auto Task',
        brief: briefs['Auto Task'],
        harness: 'codex',
        model: 'gpt-6-luna',
        effort: 'high',
        replaced: { harness: 'claude', model: 'fable', effort: 'medium', source: 'auto-assign' },
        pickedAt: undefined,
      },
      'the saved pick holds the title and the live brief, the values picked, and the kept result it replaced with its source',
    );
    assert.match(saved.pickedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'and the moment it was made, as an ISO 8601 UTC timestamp');
    assert.ok(Date.parse(saved.pickedAt) >= before && Date.parse(saved.pickedAt) <= after, 'taken when the pick was made');
    assert.strictEqual(inputBoxes.length, boxes, 'no input box asks anything');
    assert.strictEqual(inputPanels.length, panelsAnswered, 'nor any input panel');
    assert.deepStrictEqual(notifications, [], 'nor any notification');
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), results, 'the kept result stays as it was');

    // A second pick replaces the first, keeping the assignment the first replaced.
    await new Promise((resolve) => setTimeout(resolve, 5));
    let page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'harness', value: 'claude' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[0], 'Auto Task: claude fable high by pick');
    const second = storedPicksOf(ASSIGN_MISSION)['Auto Task'];
    assert.deepStrictEqual(
      second.replaced,
      { harness: 'claude', model: 'fable', effort: 'medium', source: 'auto-assign' },
      'the second pick records the assignment the first replaced, not the first pick',
    );
    assert.ok(Date.parse(second.pickedAt) > Date.parse(saved.pickedAt), 'with the moment of the second pick');
    assert.deepStrictEqual(Object.keys(storedPicksOf(ASSIGN_MISSION)), ['Auto Task'], 'it replaces the first in its place');
    page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'model', value: 'sonnet' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[0], 'Auto Task: claude sonnet high by pick', 'a model pick changes the model alone');
    page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Auto Task', kind: 'effort', value: 'medium' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[0], 'Auto Task: claude sonnet medium by pick', 'an effort pick the effort alone, any combination the lists hold taken');
    assert.deepStrictEqual(storedPicksOf(ASSIGN_MISSION)['Auto Task'].replaced, { harness: 'claude', model: 'fable', effort: 'medium', source: 'auto-assign' });

    // A pick on a row standing on the default records the default it replaced.
    page = await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind: 'effort', value: 'xhigh' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[1], 'Default Task: claude opus xhigh by pick');
    assert.deepStrictEqual(storedPicksOf(ASSIGN_MISSION)['Default Task'].replaced, { harness: 'claude', model: 'opus', effort: 'high', source: 'default' });
    assert.deepStrictEqual(carrying(page), ['Auto Task', 'Default Task']);

    // A pick the row does not offer, or one changing nothing, saves nothing.
    const stored = JSON.stringify(workspaceState.get(SAVED_PICKS_KEY));
    for (const [kind, value] of [
      ['harness', 'claude-desktop'],
      ['harness', 'claude'],
      ['model', 'gpt-6-luna'],
      ['effort', 'low'],
      ['effort', 'xhigh'],
    ]) {
      await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind, value }, ASSIGN_MISSION);
      assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), stored, `a ${kind} pick of ${value} saves nothing`);
    }
    for (const message of [
      { type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind: 'brief', value: 'opus' },
      { type: 'pickTask', mission: ASSIGN_MISSION, title: 'No Such Task', kind: 'model', value: 'opus' },
      { type: 'pickTask', mission: 'pkg/mission_other/', title: 'Default Task', kind: 'model', value: 'opus' },
      { type: 'removePick', mission: ASSIGN_MISSION, title: 'Kept Task' },
      { type: 'removePick', mission: 'pkg/mission_other/', title: 'Auto Task' },
    ]) {
      sendFrom(ASSIGN_MISSION, message);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), stored, 'another kind, a title not posted, another mission, or a task carrying no pick changes nothing');
    assert.deepStrictEqual(notifications, []);

    // A disabled harness is not offered, and a pick of it saves nothing.
    await showSettings();
    page = await pageAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false }, ASSIGN_MISSION);
    assert.deepStrictEqual(
      (page.assignments as { offer: { harness: string }[] }).offer.map((each) => each.harness),
      ['claude', 'codex'],
      'a disabled harness is left out of the offer',
    );
    await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Default Task', kind: 'harness', value: 'antigravity' }, ASSIGN_MISSION);
    assert.strictEqual(JSON.stringify(workspaceState.get(SAVED_PICKS_KEY)), stored, 'a pick of a disabled harness saves nothing');
    await pageAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true }, ASSIGN_MISSION);

    // A removal deletes that one pick: the task falls to its kept result, another keeps its pick.
    page = await pageAfter({ type: 'removePick', mission: ASSIGN_MISSION, title: 'Auto Task' }, ASSIGN_MISSION);
    assert.deepStrictEqual(assignmentRows(page), [
      'Auto Task: claude fable medium by auto-assign',
      'Default Task: claude opus xhigh by pick',
      'Kept Task: antigravity gemini-4-argon medium by auto-assign',
    ], 'the task falls at once to its kept result, every other task as it stood');
    assert.deepStrictEqual(Object.keys(storedPicksOf(ASSIGN_MISSION)), ['Default Task'], 'that one pick is deleted, leaving no trace');
    assert.deepStrictEqual(carrying(page), ['Default Task']);
    page = await pageAfter({ type: 'removePick', mission: ASSIGN_MISSION, title: 'Default Task' }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[1], 'Default Task: claude opus high by default', 'with no kept result the task falls to the default');
    assert.deepStrictEqual(workspaceState.get(SAVED_PICKS_KEY), {}, 'no pick is left stored');
    assert.deepStrictEqual(carrying(page), []);
    assert.strictEqual(JSON.stringify(workspaceState.get(KEPT_RESULTS_KEY)), results, 'the kept results stay as they were');

    // A pick passed over for a disabled harness is still carried, and can be removed.
    await pageAfter({ type: 'pickTask', mission: ASSIGN_MISSION, title: 'Kept Task', kind: 'harness', value: 'codex' }, ASSIGN_MISSION);
    page = await pageAfter({ type: 'setHarnessEnabled', harness: 'codex', enabled: false }, ASSIGN_MISSION);
    assert.strictEqual(assignmentRows(page)[2], 'Kept Task: antigravity gemini-4-argon medium by auto-assign', 'the pick is passed over');
    assert.deepStrictEqual(carrying(page), ['Kept Task'], 'but still carried');
    page = await pageAfter({ type: 'removePick', mission: ASSIGN_MISSION, title: 'Kept Task' }, ASSIGN_MISSION);
    assert.deepStrictEqual(workspaceState.get(SAVED_PICKS_KEY), {});
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    workspaceState.delete(SAVED_PICKS_KEY);
    workspaceState.delete(KEPT_RESULTS_KEY);
    process.env.HOME = home;
  }
});
