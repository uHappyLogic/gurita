import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BUTTON_LINES, BUTTON_OWN_TEXT, BUTTON_SHIPPED_TEXT, created, entryAfter, git, openWindow, OWN_TEXT, packaged, pageAfter, posted, PostedButton, postedButtons, project, selectedName, SELECTION_OWN_TEXT, SELECTION_QUESTIONS, send, sendFrom, SHIPPED_TEXT, showSettings, typedValues, windowPosted, workspace, workspaceState } from './paneEditor';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the recipes,
// the variants, and the fixed-name buttons a page is posted, and the selections remembered on its
// mission.

const GAMMA = 'pkg/mission_gamma/';

test("a mission window is posted its page's recipes in the shipped file's order, then its own, each with its first variant's lines and the variants its dropdown offers", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-')));
    git(root, 'init', '-q');
    fs.mkdirSync(path.join(root, GAMMA), { recursive: true });
    fs.writeFileSync(path.join(root, GAMMA, 'requirements.md'), '# Gamma mission\n\n## Goal\n\nA goal.\n');
    fs.writeFileSync(path.join(root, GAMMA, 'open_questions.xml'), '<open-questions/>\n');
    fs.writeFileSync(path.join(root, GAMMA, 'TASKS_TODO.md'), '# TASKS TODO\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', `Mission-definition: ${GAMMA}`);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    const page = (await pageAfter({ type: 'refresh' }, GAMMA)) as { path: string; recipes: { state: string; recipes: unknown[] } };
    assert.strictEqual(page.path, GAMMA, "the window is posted its own mission's page");
    const recipes = page.recipes;
    assert.strictEqual(recipes.state, 'read');
    assert.deepStrictEqual(recipes.recipes, [
      {
        kind: 'runnable',
        name: 'Review requirements',
        group: 'shipped',
        lines: [
          'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;',
          'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "opus" --effort high;',
          'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh;',
        ],
        variants: [
          { name: 'Claude Code', own: false, isDefault: true },
          { name: 'Antigravity', own: false },
          { name: 'default', own: true },
        ],
        selected: 0,
      },
      {
        kind: 'runnable',
        name: 'Shell steps',
        group: 'shipped',
        lines: ['echo done'],
        variants: [{ name: 'default', own: false, isDefault: true }],
        selected: 0,
      },
      {
        kind: 'runnable',
        name: 'Mixed review',
        group: 'shipped',
        lines: ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;'],
        variants: [{ name: 'default', own: false, isDefault: true }],
        selected: 0,
      },
      {
        kind: 'runnable',
        name: 'Mine everywhere',
        group: 'own',
        lines: ['echo <path>'],
        variants: [{ name: 'default', own: true, isDefault: true }],
        selected: 0,
      },
    ]);
    const count = created.length;
    send({ type: 'runRecipe', mission: GAMMA, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${GAMMA})`], 'a click runs the listed variant');
  } finally {
    process.env.HOME = home;
  }
});

const DELTA = 'tools/mission_delta/';
const EPSILON = 'mission_epsilon/';

test('a selected variant is remembered per recipe on one mission in workspaceState, wins over the default, and is dropped once gone', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(DELTA, EPSILON);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    fs.mkdirSync(path.join(fakeHome, '.gurita'));
    // The settings view's pick of a default: Antigravity, the second shipped variant.
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: [{ recipe: 'Review requirements', name: 'Antigravity', origin: 'shipped' }] }),
    );
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();

    let entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'Antigravity', 'with nothing remembered the dropdown stands on the default');
    assert.deepStrictEqual(entry.variants, [
      { name: 'Claude Code', own: false },
      { name: 'Antigravity', own: false, isDefault: true },
      { name: 'default', own: true },
    ]);

    entry = await entryAfter({ type: 'selectVariant', mission: DELTA, recipe: 'Review requirements', variant: 'default' }, DELTA, 'Review requirements');
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [DELTA]: { 'Review requirements': 'default' } });
    assert.strictEqual(selectedName(entry), 'default', 'a remembered selection wins over the default');
    assert.deepStrictEqual(entry.variants.map((each) => each.isDefault), [undefined, true, undefined], 'and leaves the mark on the default');
    assert.deepStrictEqual(entry.lines, ['claude -p "/gurita:review-mission-requirements --mission <path>" --model "sonnet";']);

    entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'default', 'the selection is remembered through a re-read');
    entry = await entryAfter({ type: 'refresh' }, EPSILON, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'Antigravity', "another mission's page keeps its own selection, here the default");

    const count = created.length;
    send({ type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'Antigravity' });
    send({ type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'No such variant' });
    send({ type: 'selectVariant', mission: DELTA, recipe: 'Review requirements', variant: 'No such variant' });
    sendFrom(DELTA, { type: 'selectVariant', mission: 'other/mission_zeta/', recipe: 'Review requirements', variant: 'Claude Code' });
    sendFrom(EPSILON, { type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'default' });
    sendFrom(EPSILON, { type: 'selectVariant', mission: DELTA, recipe: 'Review requirements', variant: 'Claude Code' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(created.length, count, "a variant the last posted list does not show selected starts nothing, nor a click naming another window's mission");
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [DELTA]: { 'Review requirements': 'default' } }, 'nor is remembered');
    send({ type: 'runRecipe', mission: DELTA, recipe: 'Review requirements', variant: 'default' });
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${DELTA})`], 'the selected variant runs');

    // A default picked afresh leaves the remembered selection standing.
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: [{ recipe: 'Review requirements', name: 'Claude Code', origin: 'shipped' }] }),
    );
    entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'default');

    // The remembered variant goes from the own file: it is dropped and the button falls back to the current default.
    fs.writeFileSync(path.join(files, 'recipes.md'), '### Mine everywhere\n```\necho <path>\n```\n');
    entry = await entryAfter({ type: 'refresh' }, DELTA, 'Review requirements');
    assert.strictEqual(selectedName(entry), 'Claude Code');
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), {}, 'the remembered variant is dropped');

    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const MU = 'pkg/mission_mu/';

test("every fixed-name button on a mission's page is posted with the variants it can run and the lines of the one selected, following a default picked in the settings view", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(MU);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), BUTTON_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Sends `message` and returns the buttons of the next page message the window of MU is posted after it. */
    const buttonsAfter = async (message: unknown) => {
      const from = openWindow(MU).posts.length;
      send(message);
      return postedButtons(await windowPosted(MU, 'page', from));
    };
    const shipped = (key: string, own?: string): PostedButton => ({
      state: 'offered',
      lines: [BUTTON_LINES[key]],
      variants: own !== undefined ? [{ name: 'default', own: false, isDefault: true }, { name: own, own: true }] : [{ name: 'default', own: false, isDefault: true }],
      selected: 0,
      ...(BUTTON_LINES[key].includes('# interactive') ? { conversation: true as const } : {}),
    });
    const initial: Record<string, PostedButton> = {
      discussQuestion: shipped('discussQuestion', 'default'),
      answerQuestion: shipped('answerQuestion'),
      discussTask: shipped('discussTask'),
      askMission: shipped('askMission', 'Sonnet'),
    };

    const first = await buttonsAfter({ type: 'refresh' });
    assert.deepStrictEqual(
      first,
      initial,
      'with no pick each button stands on its first listed variant, the shipped one, an own variant the button cannot run left out of its dropdown, the answer-with-alternative buttons posted per alternative instead',
    );
    const card = Object.keys(first).filter((key) => key !== 'discussTask' && key !== 'askMission');
    assert.deepStrictEqual(card, ['discussQuestion', 'answerQuestion'], "the card's two head buttons, and no answer-with-recommendation button even with a recipe of its old name standing");
    await showSettings();

    // A pick of a two-line own variant: the button stands on it, carrying both lines.
    let buttons = await buttonsAfter({ type: 'pickDefault', recipe: 'discuss-open-question', variant: { name: 'default', origin: 'own' } });
    assert.deepStrictEqual(buttons.discussQuestion, {
      ...(initial.discussQuestion as object),
      lines: BUTTON_OWN_TEXT.split('\n').slice(2, 4),
      variants: [{ name: 'default', own: false }, { name: 'default', own: true, isDefault: true }],
      selected: 1,
    }, 'the pick alone is marked the default');
    assert.deepStrictEqual({ ...buttons, discussQuestion: undefined }, { ...initial, discussQuestion: undefined }, 'the other buttons stay as they were');

    // A pick of a variant the button cannot run: it stays out of the dropdown, which stands on the first variant offered.
    buttons = await buttonsAfter({ type: 'pickDefault', recipe: 'discuss-new-task', variant: { name: 'default', origin: 'own' } });
    const unmarked = { ...(initial.discussTask as object), variants: [{ name: 'default', own: false }] };
    assert.deepStrictEqual(buttons.discussTask, unmarked, 'no variant offered is marked while the default is none of them');
    assert.deepStrictEqual(buttons.discussQuestion.state === 'offered' && buttons.discussQuestion.selected, 1, 'every earlier pick still stands');

    // Disabling a harness leaves its variants out of the buttons' dropdowns, the default giving way to the first offered.
    buttons = await buttonsAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false });
    assert.deepStrictEqual(buttons.discussQuestion, { ...(shipped('discussQuestion') as object), variants: [{ name: 'default', own: false }] });
    buttons = await buttonsAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true });
    assert.deepStrictEqual(buttons.discussQuestion.state === 'offered' && buttons.discussQuestion.selected, 1, 'enabled again, the default comes back');

    // The failure state is posted with no button, an edit made while it stands posts it again, and the next read draws the buttons again.
    workspace.folders = undefined;
    let from = openWindow(MU).posts.length;
    send({ type: 'refresh' });
    assert.deepStrictEqual(await windowPosted(MU, 'liveFailure', from), { type: 'liveFailure', cause: 'No folder is open in this window.' });
    from = openWindow(MU).posts.length;
    send({ type: 'pickDefault', recipe: 'promote-mission-idea-to-delivery', variant: { name: 'default', origin: 'own' } });
    assert.deepStrictEqual(await windowPosted(MU, 'liveFailure', from), { type: 'liveFailure', cause: 'No folder is open in this window.' }, 'an edit posts the failure state again');
    workspace.folders = [{ uri: { fsPath: root } }];
    buttons = await buttonsAfter({ type: 'refresh' });
    assert.deepStrictEqual(buttons.discussTask, unmarked);

    // A click runs the variant the label shows.
    const count = created.length;
    typedValues.push('An issue');
    send({ type: 'taskButton', mission: MU, variant: 'default' });
    for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.strictEqual(created.length, count + 1);
    assert.match(created[created.length - 1].args.join(' '), / chain --close-when-finished -- claude "\/gurita:discuss-new-task/);
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** Missions no earlier test holds a run for, each starting at most one run in the button-selection test. */
const NU = 'pkg/mission_nu/';
const XI = 'mission_xi/';
const OMICRON = 'mission_omicron/';
const PI = 'pkg/mission_pi/';
const RHO = 'mission_rho/';

test("a fixed-name button's dropdown selection is remembered in workspaceState per recipe on its mission, wins over the default, and is dropped once gone", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const missions = [NU, XI, OMICRON, PI, RHO];
    const root = project(...missions);
    for (const mission of missions) {
      fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), SELECTION_QUESTIONS);
    }
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), SELECTION_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** The page message the window of `mission` was last posted. */
    const latest = (mission: string): Record<string, unknown> => {
      const pages = openWindow(mission).posts.filter((message) => message.type === 'page');
      assert.ok(pages.length > 0, `the window of ${mission} was posted a page`);
      return pages[pages.length - 1];
    };
    /** Sends `message` and waits until the window of `mission`, NU's unless given, is posted its page again. */
    const liveAfter = async (message: unknown, mission = NU) => {
      const from = openWindow(mission).posts.length;
      send(message);
      await windowPosted(mission, 'page', from);
    };
    /** The names a button's dropdown offers and the one it stands on, as the window of `mission` was last posted it. */
    const dropdown = (mission: string, key: string): [string[], string] => {
      const entry = postedButtons(latest(mission))[key];
      assert.ok(entry.state === 'offered', `${key} offers variants`);
      return [entry.variants.map((each) => each.name), entry.variants[entry.selected].name];
    };
    /** The names the answer-with-alternative button of `alternative` on the card of `question` offers and the one it stands on, as the window of `mission` was last posted it. */
    const alternativeDropdown = (mission: string, question: string, alternative: string): [string[], string] => {
      const page = latest(mission).mission as { alternativeButtons: { question: string; alternative: string; entry: PostedButton }[] };
      const entry = page.alternativeButtons.find((each) => each.question === question && each.alternative === alternative)?.entry;
      assert.ok(entry?.state === 'offered', `${alternative} of ${question} offers variants`);
      return [entry.variants.map((each) => each.name), entry.variants[entry.selected].name];
    };
    /** Sends a button's click and returns the runner's arguments of the terminal it starts, or undefined when it starts none. */
    const click = async (message: unknown, values: string[] = []) => {
      const count = created.length;
      typedValues.length = 0;
      typedValues.push(...values);
      send(message);
      for (let attempt = 0; attempt < 30 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      return created.length === count ? undefined : created[created.length - 1].args.join(' ');
    };

    for (const mission of missions) {
      openWindow(mission);
    }
    await liveAfter({ type: 'refresh' });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion'), [['default', 'Gemini'], 'default'], 'with nothing remembered the dropdown stands on the default');
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'keep'), [['default', 'Sonnet'], 'default']);
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'drop'), [['default', 'Sonnet'], 'default']);
    assert.strictEqual(postedButtons(latest(NU)).answerWithAlternative, undefined, 'no one entry is posted for every alternative of the page');
    assert.strictEqual(postedButtons(latest(NU)).discussGoal, undefined, 'no button of the starting row is posted with a page');
    assert.deepStrictEqual(dropdown(NU, 'discussTask'), [['default'], 'default'], 'a variant holding a placeholder the button cannot fill is not offered');

    // A selection on a mission's page is remembered per recipe on that mission, and posted to that mission's window alone.
    const others = missions.filter((mission) => mission !== NU).map((mission) => openWindow(mission).posts.length);
    await liveAfter({ type: 'selectButtonVariant', button: 'discussQuestion', mission: NU, variant: 'Gemini' });
    assert.deepStrictEqual(
      missions.filter((mission) => mission !== NU).map((mission) => openWindow(mission).posts.length),
      others,
      "no other mission's window is posted its page again",
    );
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [NU]: { 'discuss-open-question': 'Gemini' } });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion'), [['default', 'Gemini'], 'Gemini'], 'a remembered selection wins over the default');
    assert.deepStrictEqual(dropdown(XI, 'discussQuestion')[1], 'default', "another mission's page keeps its own selection");
    const entry = postedButtons(latest(NU)).discussQuestion;
    assert.ok(entry.state === 'offered');
    assert.deepStrictEqual(entry.lines, [SELECTION_OWN_TEXT.split('\n')[3]], 'the label and hover text follow the selection');
    // An answer-with-alternative button's selection is remembered per mission, question, and alternative.
    await liveAfter({ type: 'selectAlternativeVariant', mission: NU, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' });
    assert.deepStrictEqual(workspaceState.get('gurita.alternativeVariantSelections'), { [NU]: { 'Pane Layout': { drop: 'Sonnet' } } });
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [NU]: { 'discuss-open-question': 'Gemini' } }, "the other buttons' selections are untouched");
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'drop')[1], 'Sonnet', "the alternative's own dropdown stands on it");
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'keep')[1], 'default', 'every other alternative stays where it stood');
    assert.deepStrictEqual(alternativeDropdown(XI, 'Pane Layout', 'drop')[1], 'default', "another mission's card keeps its own selection");
    const alternativeEntry = (latest(NU).mission as { alternativeButtons: { alternative: string; entry: PostedButton }[] }).alternativeButtons.find(
      (each) => each.alternative === 'drop',
    )?.entry;
    assert.ok(alternativeEntry?.state === 'offered');
    assert.deepStrictEqual(alternativeEntry.lines, [SELECTION_OWN_TEXT.split('\n')[9]], "the button's label and hover text follow its own selection");
    await liveAfter({ type: 'selectAlternativeVariant', mission: OMICRON, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' }, OMICRON);
    await liveAfter({ type: 'selectAlternativeVariant', mission: PI, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' }, PI);
    assert.deepStrictEqual(workspaceState.get('gurita.alternativeVariantSelections'), {
      [NU]: { 'Pane Layout': { drop: 'Sonnet' } },
      [OMICRON]: { 'Pane Layout': { drop: 'Sonnet' } },
      [PI]: { 'Pane Layout': { keep: 'Sonnet' } },
    });
    await liveAfter({ type: 'selectButtonVariant', button: 'discussQuestion', mission: RHO, variant: 'Gemini' }, RHO);
    const remembered = () => workspaceState.get('gurita.variantSelections') as Record<string, Record<string, string>>;
    assert.deepStrictEqual(remembered()[RHO], { 'discuss-open-question': 'Gemini' });
    await liveAfter({ type: 'refresh' });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion')[1], 'Gemini', 'the selection is remembered through a re-read');
    assert.deepStrictEqual(dropdown(XI, 'discussQuestion')[1], 'default');

    // A pick the latest answer did not post is remembered nowhere.
    const before = JSON.stringify([
      workspaceState.get('gurita.variantSelections'),
      workspaceState.get('gurita.projectVariantSelections'),
      workspaceState.get('gurita.alternativeVariantSelections'),
    ]);
    const from = posted.length;
    send({ type: 'selectButtonVariant', button: 'answerWithAlternative', mission: NU, variant: 'Sonnet' });
    send({ type: 'selectAlternativeVariant', mission: NU, question: 'Pane Layout', alternative: 'keep', variant: 'No such variant' });
    send({ type: 'selectAlternativeVariant', mission: NU, question: 'Pane Layout', alternative: 'no such alternative', variant: 'Sonnet' });
    send({ type: 'selectAlternativeVariant', mission: NU, question: 'No Such Question', alternative: 'keep', variant: 'Sonnet' });
    sendFrom(NU, { type: 'selectAlternativeVariant', mission: 'other/mission_zeta/', question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' });
    sendFrom(NU, { type: 'selectAlternativeVariant', mission: XI, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' });
    send({ type: 'selectButtonVariant', button: 'discussQuestion', mission: NU, variant: 'No such variant' });
    send({ type: 'selectButtonVariant', button: 'discussTask', mission: NU, variant: 'Unfillable' });
    sendFrom(NU, { type: 'selectButtonVariant', button: 'discussQuestion', mission: 'other/mission_zeta/', variant: 'Gemini' });
    sendFrom(NU, { type: 'selectButtonVariant', button: 'discussQuestion', mission: XI, variant: 'Gemini' });
    send({ type: 'selectButtonVariant', button: 'noSuchButton', mission: NU, variant: 'Gemini' });
    send({ type: 'selectButtonVariant', button: 'discussGoal', mission: NU, variant: 'Opus' });
    send({ type: 'missionButton', button: 'discussGoal', mission: NU, variant: 'default' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(
      JSON.stringify([
        workspaceState.get('gurita.variantSelections'),
        workspaceState.get('gurita.projectVariantSelections'),
        workspaceState.get('gurita.alternativeVariantSelections'),
      ]),
      before,
    );
    assert.deepStrictEqual(posted.slice(from), [], 'nor posts the pages again');
    assert.deepStrictEqual(workspaceState.get('gurita.projectVariantSelections'), undefined, 'a page selects no variant of the starting row');

    // A click runs the variant selected, and only when the latest answer posted the button standing on it.
    assert.strictEqual(await click({ type: 'questionButton', button: 'discussQuestion', mission: NU, question: 'Pane Layout', variant: 'default' }, ['']), undefined, 'a variant the button was not posted standing on starts nothing');
    assert.strictEqual(await click({ type: 'questionButton', button: 'discussQuestion', mission: NU, question: 'Pane Layout' }, ['']), undefined, 'nor does a click naming none');
    assert.strictEqual(await click({ type: 'taskButton', mission: NU, variant: 'Unfillable' }, ['An issue']), undefined, 'nor one naming a variant the button does not offer');
    assert.strictEqual(
      await click({ type: 'questionButton', button: 'answerWithRecommendation', mission: NU, question: 'Pane Layout', variant: 'default' }),
      undefined,
      'a click posted for the removed answer-with-recommendation button starts nothing',
    );
    assert.match((await click({ type: 'questionButton', button: 'discussQuestion', mission: NU, question: 'Pane Layout', variant: 'Gemini' }, [''])) ?? '', / chain --close-when-finished -- agy -i "\/gurita:discuss-open-question/);
    assert.strictEqual(await click({ type: 'alternativeButton', mission: XI, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' }), undefined, "another mission's page keeps its own selection");
    assert.match((await click({ type: 'questionButton', button: 'discussQuestion', mission: XI, question: 'Pane Layout', variant: 'default' }, [''])) ?? '', / chain --close-when-finished -- claude "\/gurita:discuss-open-question/, 'and runs it');
    assert.strictEqual(await click({ type: 'alternativeButton', mission: OMICRON, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' }), undefined, "a pick on one alternative leaves the card's other buttons where they stood");
    assert.match((await click({ type: 'alternativeButton', mission: OMICRON, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' })) ?? '', /--model "sonnet"/, 'each button runs the variant its own dropdown stands on');
    assert.strictEqual(await click({ type: 'alternativeButton', mission: PI, question: 'Pane Layout', alternative: 'drop', variant: 'Sonnet' }), undefined);
    assert.match((await click({ type: 'alternativeButton', mission: PI, question: 'Pane Layout', alternative: 'keep', variant: 'Sonnet' })) ?? '', /--model "sonnet"/);
    assert.strictEqual(await click({ type: 'missionButton', button: 'discussGoal', mission: NU, variant: 'default' }, ['An idea']), undefined, 'a page runs no starting row');

    // A default picked in the settings view leaves every remembered selection standing.
    await showSettings();
    await liveAfter({ type: 'pickDefault', recipe: 'discuss-open-question', variant: { name: 'default', origin: 'shipped' } });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion')[1], 'Gemini');

    // Disabling the harness of a remembered variant gives way to the default and keeps the selection for when it is enabled again.
    await liveAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false }, RHO);
    assert.deepStrictEqual(dropdown(RHO, 'discussQuestion'), [['default'], 'default']);
    assert.deepStrictEqual(remembered()[RHO], { 'discuss-open-question': 'Gemini' }, 'the remembered selection is kept');
    assert.strictEqual(await click({ type: 'questionButton', button: 'discussQuestion', mission: RHO, question: 'Pane Layout', variant: 'Gemini' }, ['']), undefined, 'a variant left out for a disabled harness starts nothing');
    await liveAfter({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true }, RHO);
    assert.deepStrictEqual(dropdown(RHO, 'discussQuestion')[1], 'Gemini', 'enabled again, the remembered selection comes back');
    assert.match((await click({ type: 'taskButton', mission: RHO, variant: 'default' }, ['An issue'])) ?? '', / chain --close-when-finished -- claude "\/gurita:discuss-new-task/);

    // The remembered variants go from the own file: they are dropped and the buttons fall back to the default.
    fs.writeFileSync(path.join(files, 'recipes.md'), '');
    await liveAfter({ type: 'refresh' });
    assert.deepStrictEqual(dropdown(NU, 'discussQuestion'), [['default'], 'default']);
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), {}, 'the remembered variants are dropped');
    assert.deepStrictEqual(workspaceState.get('gurita.alternativeVariantSelections'), {});
    assert.deepStrictEqual(alternativeDropdown(NU, 'Pane Layout', 'drop'), [['default'], 'default']);

    // While the read fails, no click on a window's page starts anything and no pick is remembered.
    fs.writeFileSync(path.join(files, 'recipes.md'), SELECTION_OWN_TEXT);
    workspace.folders = undefined;
    const at = openWindow(NU).posts.length;
    send({ type: 'refresh' });
    await windowPosted(NU, 'liveFailure', at);
    assert.strictEqual(await click({ type: 'taskButton', mission: NU, variant: 'default' }, ['An issue']), undefined, 'a click against a failed read starts nothing');
    send({ type: 'selectButtonVariant', button: 'discussQuestion', mission: NU, variant: 'Gemini' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), {}, 'nor is a pick remembered');
    workspace.folders = [{ uri: { fsPath: root } }];
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});
