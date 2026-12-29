import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BUTTON_SHIPPED_TEXT, context, created, desktopOpens, env, git, hooks, notifications, openWindow, packaged, pageAfter, pane, postedButtons, PostedEntry, project, realPlatform, runs, SELECTION_QUESTIONS, send, typedValues, windowPosted, workspace, workspaceState } from './paneEditor';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the variants
// of one claude-desktop line, sent to Claude Desktop and left out where it cannot run.

/** The mission of the Claude Desktop test, holding one open question with two alternatives. */
const DESK = 'pkg/mission_desk/';

/** The own file of the Claude Desktop test: a page recipe and a `Desktop` variant of every fixed-name button recipe it fires, each one claude-desktop line. */
const DESKTOP_OWN_TEXT = `### Desktop review
\`\`\`
claude-desktop "/gurita:review-mission-requirements --mission <path>"; # interactive
\`\`\`

### discuss-open-question
#### Desktop
\`\`\`
claude-desktop "/gurita:discuss-open-question --mission <path> <Short Title>. <note>"; # interactive
\`\`\`

### answer-open-question-with-alternative
#### Desktop
\`\`\`
claude-desktop "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>"; # interactive
\`\`\`

### discuss-new-task
#### Desktop
\`\`\`
claude-desktop "/gurita:discuss-new-task --mission <path> <issue description>"; # interactive
\`\`\`

### discuss-in-mission-context
#### Desktop
\`\`\`
claude-desktop "/gurita:discuss-in-mission-context --mission <path> <question>"; # interactive
\`\`\`

### discuss-new-mission-idea
#### Desktop
\`\`\`
claude-desktop "/gurita:discuss-new-mission-idea <idea description>"; # interactive
\`\`\`
`;

test("every action of a mission's page and the New idea row whose variant is one claude-desktop line sends it to Claude Desktop through open, with its typed values written in and the project root as folder, starting no run", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(DESK);
    fs.writeFileSync(path.join(root, DESK, 'open_questions.xml'), SELECTION_QUESTIONS);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), DESKTOP_OWN_TEXT);
    fs.mkdirSync(path.join(fakeHome, '.gurita'));
    // The Settings window's pick of the Desktop variant as the default of every fixed-name button recipe.
    const fixed = ['discuss-open-question', 'answer-open-question-with-alternative', 'discuss-new-task', 'discuss-in-mission-context', 'discuss-new-mission-idea'];
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: fixed.map((recipe) => ({ recipe, name: 'Desktop', origin: 'own' })) }),
    );
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    await pageAfter({ type: 'refresh' }, DESK);
    pane.startingOffers(context);
    const folder = `folder=${encodeURIComponent(root)}`;
    /** The runs earlier tests left held, none of them for this test's mission. */
    const held = runs.runningMissions();
    assert.ok(!held.includes(DESK));

    /** Fires `click` with `values` queued for its boxes and panels, and returns the prompt and folder of the one link it passed to open. */
    const sent = async (click: () => void, values: string[] = []): Promise<{ prompt: string | null; folder: string | null }> => {
      const terminals = created.length;
      const from = desktopOpens.length;
      typedValues.length = 0;
      typedValues.push(...values);
      click();
      for (let attempt = 0; attempt < 200 && desktopOpens.length === from; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      assert.strictEqual(desktopOpens.length, from + 1, 'the click passes one link to open');
      const call = desktopOpens[from];
      assert.strictEqual(call.file, 'open');
      assert.strictEqual(call.args.length, 1);
      assert.ok(call.args[0].startsWith('claude://code/new?q=') && call.args[0].endsWith(`&${folder}`), call.args[0]);
      assert.strictEqual(created.length, terminals, 'no terminal is created');
      assert.deepStrictEqual(runs.runningMissions(), held, 'no run is held');
      const link = new URL(call.args[0]);
      return { prompt: link.searchParams.get('q'), folder: link.searchParams.get('folder') };
    };

    notifications.length = 0;
    assert.deepStrictEqual(await sent(() => send({ type: 'runRecipe', mission: DESK, recipe: 'Desktop review', variant: 'default' })), {
      prompt: `/gurita:review-mission-requirements --mission ${DESK}`,
      folder: root,
    }, "a recipe button's variant is sent with the mission's path written in");
    assert.deepStrictEqual(
      await sent(() => send({ type: 'questionButton', button: 'discussQuestion', mission: DESK, question: 'Pane Layout', variant: 'Desktop' }), ['Keep it short']),
      { prompt: `/gurita:discuss-open-question --mission ${DESK} Pane Layout. Keep it short`, folder: root },
      'the discuss button with its note typed',
    );
    assert.deepStrictEqual(
      await sent(() => send({ type: 'alternativeButton', mission: DESK, question: 'Pane Layout', alternative: 'keep', variant: 'Desktop' })),
      { prompt: `/gurita:answer-open-question-with-alternative --mission ${DESK} Pane Layout. keep`, folder: root },
      'the answer-with-alternative button with the Short Title and the Alternative Id from the card',
    );
    assert.deepStrictEqual(
      await sent(() => send({ type: 'taskButton', mission: DESK, variant: 'Desktop' }), ['An issue, "quoted"']),
      { prompt: `/gurita:discuss-new-task --mission ${DESK} An issue, "quoted"`, folder: root },
      'the New task button with its issue typed into the input panel',
    );
    assert.deepStrictEqual(
      await sent(() => send({ type: 'askButton', mission: DESK, variant: 'Desktop' }), ['Why $HOME?']),
      { prompt: `/gurita:discuss-in-mission-context --mission ${DESK} Why $HOME?`, folder: root },
      'the Ask in mission context button with its question typed',
    );
    assert.deepStrictEqual(
      await sent(() => void pane.runStartingRow(context, 'discussGoal'), ['An idea']),
      { prompt: '/gurita:discuss-new-mission-idea An idea', folder: root },
      'the New idea row with its idea typed, at the project root',
    );
    assert.deepStrictEqual(notifications, [], 'a send that went out shows nothing');

    // A failed send is shown in one error notification carrying the cause open reported, and starts nothing in its place.
    hooks.failDesktopOpen = { error: new Error('Command failed: open'), stderr: 'No application knows how to open URL claude://code/new.\n' };
    try {
      await sent(() => send({ type: 'runRecipe', mission: DESK, recipe: 'Desktop review', variant: 'default' }));
      for (let attempt = 0; attempt < 200 && notifications.length === 0; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    } finally {
      hooks.failDesktopOpen = undefined;
    }
    assert.deepStrictEqual(notifications, ['The action "Desktop review" could not be sent to Claude Desktop: No application knows how to open URL claude://code/new.']);
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

test('outside a local macOS window no variant whose line opens with claude-desktop is listed or selectable for an action, on the page, its buttons, or the New idea row', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(DESK);
    fs.writeFileSync(path.join(root, DESK, 'open_questions.xml'), SELECTION_QUESTIONS);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), DESKTOP_OWN_TEXT);
    fs.mkdirSync(path.join(fakeHome, '.gurita'));
    // The Desktop variant picked as the default of every fixed-name button recipe and enabled, as in a local macOS window.
    const fixed = ['discuss-open-question', 'answer-open-question-with-alternative', 'discuss-new-task', 'discuss-in-mission-context', 'discuss-new-mission-idea'];
    fs.writeFileSync(
      path.join(fakeHome, '.gurita', 'variants.json'),
      JSON.stringify({ defaults: fixed.map((recipe) => ({ recipe, name: 'Desktop', origin: 'own' })), harnesses: { 'claude-desktop': { enabled: true } } }),
    );
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();

    /** The page's recipe names, the variants each fixed-name button and the New idea row offer, and the one each stands on. */
    const offers = async () => {
      const from = openWindow(DESK).posts.length;
      send({ type: 'refresh' });
      const message = await windowPosted(DESK, 'page', from);
      const mission = message.mission as { recipes: { recipes: PostedEntry[] } };
      const buttons = postedButtons(message);
      const offered = (key: string) => {
        const button = buttons[key];
        return button.state === 'offered' ? [button.variants.map((each) => each.name), button.variants[button.selected].name] : button.state;
      };
      const goal = pane.startingOffers(context).discussGoal;
      return {
        recipes: mission.recipes.recipes.map((entry) => entry.name),
        discussQuestion: offered('discussQuestion'),
        discussTask: offered('discussTask'),
        askMission: offered('askMission'),
        discussGoal: goal.state === 'offered' ? [goal.variants.map((each) => each.name), goal.variants[goal.selected].name] : goal.state,
      };
    };
    const local = await offers();
    assert.ok(local.recipes.includes('Desktop review'), 'in a local macOS window the Desktop variant is listed');
    assert.deepStrictEqual(local.discussTask, [['default', 'Desktop'], 'Desktop'], 'and selectable on a fixed-name button');
    assert.deepStrictEqual(local.discussGoal, [['default', 'Desktop'], 'Desktop'], 'and on the New idea row');

    for (const [platform, remoteName] of [
      ['linux', undefined],
      ['linux', 'wsl'],
      ['darwin', 'ssh-remote'],
    ] as const) {
      Object.defineProperty(process, 'platform', { ...realPlatform, value: platform });
      env.remoteName = remoteName;
      const where = `on ${platform}${remoteName === undefined ? ' in a local window' : ` in a ${remoteName} window`}`;
      try {
        const elsewhere = await offers();
        assert.ok(!elsewhere.recipes.includes('Desktop review'), `${where} the page lists no Desktop variant, though Claude Desktop is enabled`);
        assert.deepStrictEqual(elsewhere.recipes, local.recipes.filter((name) => name !== 'Desktop review'), 'every other recipe stays listed');
        for (const key of ['discussQuestion', 'discussTask', 'askMission', 'discussGoal'] as const) {
          assert.deepStrictEqual(elsewhere[key], [['default'], 'default'], `${where} ${key} offers no Desktop variant, its pick giving way to the default`);
        }
        const opens = desktopOpens.length;
        const terminals = created.length;
        send({ type: 'runRecipe', mission: DESK, recipe: 'Desktop review', variant: 'default' });
        send({ type: 'taskButton', mission: DESK, variant: 'Desktop' });
        await new Promise((resolve) => setTimeout(resolve, 200));
        assert.strictEqual(desktopOpens.length, opens, `${where} a click naming a Desktop variant sends nothing to Claude Desktop`);
        assert.strictEqual(created.length, terminals, 'and starts no run');
      } finally {
        Object.defineProperty(process, 'platform', { ...realPlatform, value: 'darwin' });
        env.remoteName = undefined;
      }
    }
    assert.deepStrictEqual(await offers(), local, 'back in a local macOS window the Desktop variants are listed and selected again');
  } finally {
    process.env.HOME = home;
  }
});
