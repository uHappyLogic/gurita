import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { close, closeStartingRuns, closeWindow, context, created, entryAfter, inputBoxes, ListedVariant, notifications, openWindow, OWN_TEXT, packaged, pageAfter, pane, panelOf, posted, PostedEntry, postedOf, postedVariants, project, selectedName, send, settingsWindow, SHIPPED_TEXT, showSettings, typedValues, variantRows, windowPosted, workspace, workspaceState } from './paneEditor';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the Settings
// window: its harness check, its harness lists, and the edits of variants and their lines.

/** The harnesses a headless line's harness dropdown offers, by key. */
const ALL_HARNESSES = ['claude', 'antigravity', 'codex'];
/** The harnesses a variant's last line is offered in a local macOS window, a chain's and a one-line variant's alike: the three CLIs and Claude Desktop, headless line or interactive. */
const LAST_LINE_HARNESSES = [...ALL_HARNESSES, 'claude-desktop'];
/** What a headless line's editor under Variants adds: its form, and the forms offered on a variant's last line, both. */
const LAST_LINE = { form: 'headless', forms: ['headless', 'interactive'] };
/** And on an earlier line, headless alone. */
const EARLIER_LINE = { form: 'headless', forms: ['headless'] };

/**
 * A stand-in for the packaged check script: it prints the JSON held in `print`, and appends each
 * run's arguments and working directory to `log` as one JSON line.
 */
function stubCheckScript(dir: string): { script: string; print: string; log: string } {
  const script = path.join(dir, 'harness_check.py');
  const print = path.join(dir, 'print.json');
  const log = path.join(dir, 'runs.log');
  fs.writeFileSync(
    script,
    [
      'import json, os, sys',
      `with open(${JSON.stringify(log)}, "a") as handle:`,
      '    handle.write(json.dumps({"argv": sys.argv[1:], "cwd": os.getcwd()}) + "\\n")',
      `with open(${JSON.stringify(print)}) as handle:`,
      '    sys.stdout.write(handle.read())',
      '',
    ].join('\n'),
  );
  return { script, print, log };
}

/** The runs the stub check script logged, each its arguments and working directory. */
function checkRuns(log: string): { argv: string[]; cwd: string }[] {
  if (!fs.existsSync(log)) {
    return [];
  }
  return fs
    .readFileSync(log, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as { argv: string[]; cwd: string });
}

/** Waits until the extension has posted a harness check of `state` beyond the first `from`, and returns it. */
async function checkPosted(state: string, from: number): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const found = posted
      .slice(from)
      .find((message) => (message as { type?: string }).type === 'harnessCheck' && (message as { check: { state: string } }).check.state === state);
    if (found !== undefined) {
      return (found as { check: Record<string, unknown> }).check;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`no ${state} harness check was posted`);
}

const CHECK_PRINT = {
  claude: { found: true, installed: true, version: '2.0.0' },
  antigravity: { found: true, installed: true, version: '1.9.0' },
  codex: { found: false, installed: false, version: null },
};

/** A mission no earlier test holds a run for. */
const ETA = 'pkg/mission_eta/';

test("the Settings window's first opening runs the check once for the session, every later opening, a close and a reopening, and every re-read posting the result kept without running it", async () => {
  const root = project(ETA);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-check-'));
  const stubbed = stubCheckScript(dir);
  fs.writeFileSync(stubbed.print, JSON.stringify(CHECK_PRINT) + '\n');
  fs.writeFileSync(path.join(dir, 'plugin_version.txt'), '2.0.0\n');
  const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
  fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
  fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
  packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
  packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
  packaged.set('harness_check.py', stubbed.script);
  packaged.set('bundled/plugin_version.txt', path.join(dir, 'plugin_version.txt'));
  workspace.folders = [{ uri: { fsPath: root } }];
  workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
  workspaceState.clear();

  const before = (await entryAfter({ type: 'refresh' }, ETA, 'Review requirements')) as unknown;
  assert.deepStrictEqual(checkRuns(stubbed.log), [], "no answer to a mission window's page runs the check");

  let from = posted.length;
  await showSettings();
  await checkPosted('running', from);
  const checked = await checkPosted('checked', from);
  assert.deepStrictEqual(checkRuns(stubbed.log), [{ argv: ['--project', root], cwd: root }], 'run once, from the project root');
  const desktop = (checked.harnesses as Record<string, unknown>[])[3];
  assert.deepStrictEqual(checked, {
    state: 'checked',
    harnesses: [
      { key: 'claude', name: 'Claude Code', cli: 'claude', packaged: '2.0.0', installed: '2.0.0' },
      { key: 'antigravity', name: 'Antigravity', cli: 'agy', packaged: '2.0.0', installed: '1.9.0', failed: 'version' },
      { key: 'codex', name: 'Codex', cli: 'codex', packaged: '2.0.0', failed: 'cli' },
      desktop,
    ],
  });
  assert.deepStrictEqual(
    [desktop.key, desktop.name, (desktop.application as { bundle: string }).bundle],
    ['claude-desktop', 'Claude Desktop', '/Applications/Claude.app'],
    "Claude Desktop's presence, read from its bundle on this machine, follows the script's three",
  );

  from = posted.length;
  await showSettings();
  assert.deepStrictEqual(await checkPosted('checked', from), checked, 'the window shown again posts the result kept');

  // The window is closed and opened again: a fresh window, the result kept in the session posted to it.
  const first = panelOf(settingsWindow.SETTINGS_VIEW_TYPE);
  close(settingsWindow.SETTINGS_VIEW_TYPE);
  from = posted.length;
  await showSettings();
  assert.notStrictEqual(panelOf(settingsWindow.SETTINGS_VIEW_TYPE), first, 'the reopening creates a window afresh');
  assert.deepStrictEqual(await checkPosted('checked', from), checked, 'the reopened window is posted the result kept');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.strictEqual(checkRuns(stubbed.log).length, 1, 'a close and a reopening run no check');
  assert.ok(
    !posted.slice(from).some((message) => (message as { type?: string; check?: { state: string } }).type === 'harnessCheck' && (message as { check: { state: string } }).check.state === 'running'),
    'the reopened window never shows the check running',
  );

  const after = (await entryAfter({ type: 'refresh' }, ETA, 'Review requirements')) as unknown;
  await entryAfter({ type: 'ready', mission: ETA }, ETA, 'Review requirements');
  assert.strictEqual(checkRuns(stubbed.log).length, 1, 'no later opening, re-read, or Refresh runs the check');
  assert.deepStrictEqual(after, before, "a failed check leaves the mission page's recipes as posted");
  const count = created.length;
  send({ type: 'runRecipe', mission: ETA, recipe: 'Review requirements', variant: 'Claude Code' });
  assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${ETA})`], 'a click runs the lines as written');

  fs.writeFileSync(stubbed.print, JSON.stringify({ ...CHECK_PRINT, antigravity: { found: true, installed: false, version: null } }) + '\n');
  from = posted.length;
  send({ type: 'checkHarnesses' });
  const again = (await checkPosted('checked', from)) as { harnesses: { key: string; failed?: string }[] };
  assert.strictEqual(checkRuns(stubbed.log).length, 2, 'check again runs it afresh');
  assert.deepStrictEqual(
    again.harnesses.slice(0, 3).map((each) => [each.key, each.failed]),
    [
      ['claude', undefined],
      ['antigravity', 'plugin'],
      ['codex', 'cli'],
    ],
  );
  assert.deepStrictEqual(again.harnesses[3], desktop, "Claude Desktop's presence is read again with the check");
  from = posted.length;
  await showSettings();
  assert.deepStrictEqual(await checkPosted('checked', from), again, 'the fresh result is the one kept');

  fs.writeFileSync(stubbed.print, 'not json\n');
  from = posted.length;
  send({ type: 'checkHarnesses' });
  const failed = await checkPosted('failed', from);
  assert.match(String(failed.cause), /the harness check printed no JSON/);

  // Neither a mission window created afresh nor a Settings window created afresh runs the check again: only check again does.
  fs.writeFileSync(stubbed.print, JSON.stringify(CHECK_PRINT) + '\n');
  closeWindow(ETA);
  await entryAfter({ type: 'ready', mission: ETA }, ETA, 'Review requirements');
  close(settingsWindow.SETTINGS_VIEW_TYPE);
  from = posted.length;
  await showSettings();
  assert.deepStrictEqual(await checkPosted('failed', from), failed, 'the last result kept is posted, failed as it was');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.strictEqual(checkRuns(stubbed.log).length, 3, 'no reopening of either window runs the check');
  from = posted.length;
  send({ type: 'checkHarnesses' });
  assert.deepStrictEqual(await checkPosted('checked', from), checked);
  assert.strictEqual(checkRuns(stubbed.log).length, 4);
});

/** The shipped file of the harness test: a recipe on both harnesses, one on Antigravity alone, one of shell steps, and a button recipe. */
const HARNESS_SHIPPED_TEXT = `${SHIPPED_TEXT}
### discuss-new-mission-idea
\`\`\`
agy "/gurita:discuss-new-mission-idea <idea description>" --model "gemini-4-argon";
\`\`\`
`;

/** A mission no earlier test holds a run for. */
const THETA = 'mission_theta/';

test("disabling a harness is stored in the variant store's harness part and leaves its variants out of the posted list alone", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(THETA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const page = async (message: unknown) => ((await pageAfter(message, THETA)) as { recipes: { recipes: PostedEntry[] } }).recipes.recipes;
    const shown = (entries: PostedEntry[]) => entries.map((entry) => [entry.name, entry.variants.map((each) => each.name), selectedName(entry)]);

    let from = posted.length;
    const initial = await page({ type: 'refresh' });
    assert.deepStrictEqual(shown(initial), [
      ['Review requirements', ['Claude Code', 'Antigravity'], 'Claude Code'],
      ['Shell steps', ['default'], 'default'],
      ['Mixed review', ['default'], 'default'],
    ]);
    await page({ type: 'selectVariant', mission: THETA, recipe: 'Review requirements', variant: 'Antigravity' });

    from = posted.length;
    await showSettings();
    assert.deepStrictEqual(await postedOf('harnessSettings', from), {
      type: 'harnessSettings',
      settings: { state: 'read', enabled: { claude: true, antigravity: true, codex: true, 'claude-desktop': true } },
    }, 'every harness starts enabled, whatever its check reports');
    assert.ok(!fs.existsSync(store), 'nothing is written until a harness is disabled');

    from = posted.length;
    let windowFrom = openWindow(THETA).posts.length;
    send({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: false });
    assert.deepStrictEqual(await postedOf('harnessSettings', from), {
      type: 'harnessSettings',
      settings: { state: 'read', enabled: { claude: true, antigravity: false, codex: true, 'claude-desktop': true } },
    });
    const live = (await windowPosted(THETA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
    const narrowed = live.recipes.recipes;
    assert.deepStrictEqual(
      pane.startingOffers(context).discussGoal,
      { state: 'disabled', recipe: 'discuss-new-mission-idea', cause: 'Every variant of discuss-new-mission-idea this button can run has a line on a disabled harness.' },
      'the starting row whose only variant runs on Antigravity offers no variant',
    );
    assert.deepStrictEqual(shown(narrowed), [
      ['Review requirements', ['Claude Code'], 'Claude Code'],
      ['Shell steps', ['default'], 'default'],
    ], 'the Antigravity variant leaves the dropdown, the recipe left with none its button, the remembered one giving way to the first listed');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(store, 'utf8')).harnesses, { antigravity: { enabled: false } });
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [THETA]: { 'Review requirements': 'Antigravity' } }, 'the remembered selection is kept');

    let count = created.length;
    send({ type: 'runRecipe', mission: THETA, recipe: 'Review requirements', variant: 'Antigravity' });
    send({ type: 'runRecipe', mission: THETA, recipe: 'Mixed review', variant: 'default' });
    await page({ type: 'refresh' });
    assert.strictEqual(created.length, count, 'a click on a left-out variant or recipe is refused');
    assert.deepStrictEqual(shown(await page({ type: 'refresh' })), shown(narrowed), 'a re-read keeps the harness disabled');

    // The starting row left with no variant starts nothing.
    const boxes = inputBoxes.length;
    await pane.runStartingRow(context, 'discussGoal');
    assert.strictEqual(created.length, count, 'a click on a starting row left with no variant starts nothing');
    assert.strictEqual(inputBoxes.length, boxes, 'nor asks for its values');

    windowFrom = openWindow(THETA).posts.length;
    send({ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true });
    const again = (await windowPosted(THETA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
    assert.deepStrictEqual(
      shown(again.recipes.recipes)[0],
      ['Review requirements', ['Claude Code', 'Antigravity'], 'Antigravity'],
      'enabled again, the remembered selection comes back',
    );
    assert.strictEqual(pane.startingOffers(context).discussGoal.state, 'offered', 'enabled again, the starting row offers its variant');
    count = created.length;
    typedValues.push('An idea');
    void pane.runStartingRow(context, 'discussGoal');
    for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), ['Gurita: discuss-new-mission-idea']);
    assert.match(created[created.length - 1].args.join(' '), /^\S+ chain --close-when-finished -- agy /);
    closeStartingRuns();

    from = posted.length;
    send({ type: 'setHarnessEnabled', harness: 'agy', enabled: false });
    send({ type: 'setHarnessEnabled', harness: 'codex', enabled: 'no' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(posted.slice(from), [], 'a key naming no harness or a state not true or false writes nothing');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(store, 'utf8')).harnesses, { antigravity: { enabled: true } });
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** Waits until the extension has posted the harness lists beyond the first `from`, and returns them as read. */
async function postedLists(from: number): Promise<Record<string, { models: string[]; efforts: string[] }>> {
  const message = (await postedOf('harnessLists', from)) as { lists: { state: string; lists?: Record<string, { models: string[]; efforts: string[] }> } };
  assert.strictEqual(message.lists.state, 'read', JSON.stringify(message.lists));
  return message.lists.lists as Record<string, { models: string[]; efforts: string[] }>;
}

test("the settings view's model and effort lists merge the shipped lists with the recipe lines' values, and an added or removed entry is stored as an overlay in the harness part", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), `${OWN_TEXT}
### Codex finish
\`\`\`
codex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5 -c model_reasoning_effort=high;
\`\`\`
`);
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store));
    fs.writeFileSync(
      store,
      JSON.stringify({
        variants: [{ recipe: 'Review requirements', name: 'Neon', lines: ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-neon" --effort xhigh;'] }],
        harnesses: { antigravity: { enabled: false } },
      }),
    );

    let from = posted.length;
    const opened = from;
    await showSettings();
    assert.deepStrictEqual(await postedLists(from), {
      claude: { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
      antigravity: { models: ['claude-opus-5-5', 'gemini-4-argon', 'gemini-4-neon'], efforts: ['high', 'medium', 'xhigh'] },
      codex: { models: ['gpt-6-luna', 'gpt-5.5'], efforts: ['high'] },
    }, "the shipped lists first, then the shipped, own, and stored lines' values, Codex's effort read from its override");

    inputBoxes.length = 0;
    typedValues.length = 0;
    typedValues.push(' haiku ');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'claude', kind: 'model' });
    assert.deepStrictEqual((await postedLists(from)).claude.models, ['fable', 'opus', 'sonnet', 'haiku']);
    assert.strictEqual(inputBoxes.length, 1, 'one input box asks for the entry');
    const validate = inputBoxes[0].validateInput;
    assert.ok(validate !== undefined);
    assert.ok(validate('') !== undefined && validate('  ') !== undefined, 'an empty entry is refused');
    assert.ok(validate('opus') !== undefined && validate(' fable') !== undefined, 'an entry the list already offers is refused');
    assert.strictEqual(validate('claude-sonnet-5'), undefined);

    from = posted.length;
    send({ type: 'removeHarnessValue', harness: 'antigravity', kind: 'model', value: 'claude-opus-5-5' });
    assert.deepStrictEqual((await postedLists(from)).antigravity.models, ['gemini-4-argon', 'gemini-4-neon']);
    typedValues.push('low');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'antigravity', kind: 'effort' });
    assert.deepStrictEqual((await postedLists(from)).antigravity.efforts, ['high', 'medium', 'xhigh', 'low']);
    from = posted.length;
    send({ type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'haiku' });
    assert.deepStrictEqual((await postedLists(from)).claude.models, ['fable', 'opus', 'sonnet']);
    typedValues.push('gpt-5.5-codex');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'model' });
    assert.deepStrictEqual(await postedLists(from).then((lists) => lists.codex), { models: ['gpt-6-luna', 'gpt-5.5', 'gpt-5.5-codex'], efforts: ['high'] });
    typedValues.push('low');
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'effort' });
    assert.deepStrictEqual(await postedLists(from).then((lists) => lists.codex), { models: ['gpt-6-luna', 'gpt-5.5', 'gpt-5.5-codex'], efforts: ['high', 'low'] });
    from = posted.length;
    send({ type: 'removeHarnessValue', harness: 'codex', kind: 'effort', value: 'high' });
    assert.deepStrictEqual(await postedLists(from).then((lists) => lists.codex.efforts), ['low'], 'an effort a Codex line carries is taken out of the offer');

    const written = JSON.parse(fs.readFileSync(store, 'utf8'));
    assert.deepStrictEqual(written.harnesses, {
      antigravity: { enabled: false, removedModels: ['claude-opus-5-5'], addedEfforts: ['low'] },
      claude: {},
      codex: { addedModels: ['gpt-5.5-codex'], addedEfforts: ['low'], removedEfforts: ['high'] },
    }, 'the overlay is kept in the harness part beside the enabled state');
    assert.strictEqual(written.variants.length, 1, 'the stored variant is kept');
    assert.ok(!fs.readFileSync(path.join(files, 'recipes.md'), 'utf8').includes('gpt-5.5-codex'), 'the own recipe file is not written');

    const before = fs.readFileSync(store, 'utf8');
    const boxes = inputBoxes.length;
    from = posted.length;
    send({ type: 'addHarnessValue', harness: 'agy', kind: 'model' });
    send({ type: 'addHarnessValue', harness: 'claude', kind: 'models' });
    send({ type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'not-offered' });
    send({ type: 'removeHarnessValue', harness: 'codex', kind: 'effort', value: 'high' });
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'effort' });
    send({ type: 'addHarnessValue', harness: 'claude', kind: 'effort' });
    send({ type: 'addHarnessValue', harness: 'claude-desktop', kind: 'model' });
    send({ type: 'removeHarnessValue', harness: 'claude-desktop', kind: 'effort', value: 'high' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(inputBoxes.length, boxes + 2, "only a known CLI's model or effort list is asked for, Codex's effort list included and Claude Desktop, which has none, not");
    assert.deepStrictEqual(posted.slice(from), [], 'no harness or list named, no entry offered, or a dismissed box writes and posts nothing');
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);

    // A Codex line's effort dropdown offers Codex's effort list, and a pick rewrites the override's level.
    const listedCodex = (await postedVariants(opened)).find((each) => each.name === 'Codex finish');
    assert.ok(listedCodex !== undefined);
    assert.deepStrictEqual((listedCodex.variants as EditedVariant[]).map((each) => each.editors), [[{ harness: 'codex', model: 'gpt-5.5', effort: 'high', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE }]]);
    send({ type: 'replaceLineValue', recipe: 'Codex finish', variant: { name: listedCodex.variants[0].name, origin: 'own' }, line: 0, kind: 'effort', value: 'max' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before, 'an effort the Codex list does not offer writes nothing');
    from = posted.length;
    send({ type: 'replaceLineValue', recipe: 'Codex finish', variant: { name: listedCodex.variants[0].name, origin: 'own' }, line: 0, kind: 'effort', value: 'low' });
    const changedCodex = (await postedVariants(from)).find((each) => each.name === 'Codex finish');
    assert.ok(changedCodex !== undefined);
    const custom = changedCodex.variants[changedCodex.variants.length - 1] as EditedVariant;
    assert.deepStrictEqual(custom.lines, ['codex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5 -c model_reasoning_effort=low;']);
    assert.deepStrictEqual(custom.editors, [{ harness: 'codex', model: 'gpt-5.5', effort: 'low', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE }]);
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const IOTA = 'pkg/mission_iota/';

/** The own file of the variant-edit test: a variant joining a shipped chain, one joining a button recipe, and a recipe of its own. */
const VARIANT_OWN_TEXT = `${OWN_TEXT}
### discuss-new-mission-idea
\`\`\`
claude "/gurita:discuss-new-mission-idea <idea description>" --model "opus"; # interactive
\`\`\`
`;

test('the settings view lists every recipe with its variants and carries out each variant edit through the store, the pages and buttons following', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(IOTA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), VARIANT_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    inputBoxes.length = 0;
    typedValues.length = 0;
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const stored = () => JSON.parse(fs.readFileSync(store, 'utf8'));
    /** Sends `message` and returns the variant list and the Review requirements dropdown on IOTA's page posted after it. */
    const edit = async (message: unknown) => {
      const from = posted.length;
      const windowFrom = openWindow(IOTA).posts.length;
      send(message);
      const recipes = await postedVariants(from);
      const live = (await windowPosted(IOTA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
      const firstRun = live.recipes.recipes.find((each) => each.name === 'Review requirements');
      assert.ok(firstRun !== undefined);
      return { recipes, dropdown: firstRun.variants.map((each) => each.name), selected: selectedName(firstRun) };
    };
    /** Runs the New idea row, on the discuss-new-mission-idea variant it draws, with a typed goal and returns the runner's arguments. */
    const discussGoal = async () => {
      const count = created.length;
      typedValues.push('An idea');
      pane.startingOffers(context);
      void pane.runStartingRow(context, 'discussGoal');
      for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.strictEqual(created.length, count + 1);
      return created[created.length - 1].args.join(' ');
    };

    await entryAfter({ type: 'refresh' }, IOTA, 'Review requirements');
    let from = posted.length;
    await showSettings();
    let recipes = await postedVariants(from);
    assert.deepStrictEqual(variantRows(recipes), [
      ['Review requirements', false, ['Claude Code (shipped) *', 'Antigravity (shipped)', 'default (own)'], []],
      ['Shell steps', false, ['default (shipped) *'], []],
      ['Mixed review', false, ['default (shipped) *'], []],
      ['discuss-new-mission-idea', true, ['default (shipped) *', 'default (own)'], []],
      ['Mine everywhere', false, ['default (own) *'], []],
    ], 'the chains, the fixed-name button recipe, and the own items');
    assert.ok(!fs.existsSync(store), 'opening the view writes nothing');

    // Duplicate: the name is asked for in one input box, which refuses an empty name and one the recipe uses.
    typedValues.push(' Fast ');
    let shown = await edit({ type: 'duplicateVariant', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    assert.strictEqual(inputBoxes.length, 1, 'one input box asks for the name');
    let box = inputBoxes[0];
    assert.strictEqual(box.value, undefined, "a duplicate's box opens empty");
    assert.ok(box.validateInput !== undefined);
    assert.ok(box.validateInput('') !== undefined && box.validateInput('  ') !== undefined, 'an empty name is refused');
    assert.ok(box.validateInput('Antigravity') !== undefined && box.validateInput(' default') !== undefined, 'a name the recipe uses is refused');
    assert.strictEqual(box.validateInput(' default'), 'The action recipe already has a variant named default.', 'the refusal names the action recipe');
    assert.strictEqual(box.validateInput('Fast'), undefined);
    assert.deepStrictEqual(stored().variants, [
      { recipe: 'Review requirements', name: 'Fast', lines: recipes[0].variants[0].lines, from: { name: 'Claude Code', origin: 'shipped' } },
    ], 'a duplicate remembers the variant it was made from');
    assert.deepStrictEqual(variantRows(shown.recipes)[0], ['Review requirements', false, ['Claude Code (shipped) *', 'Antigravity (shipped)', 'default (own)', 'Fast (stored)'], []]);
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Antigravity', 'default', 'Fast'], "the duplicate reaches the mission page's dropdown");

    // Rename: the box opens on the current name; a shipped variant gets a stored copy in its place.
    typedValues.push('Gemini');
    shown = await edit({ type: 'renameVariant', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' } });
    box = inputBoxes[1];
    assert.strictEqual(box.value, 'Antigravity', 'a rename opens with the current name filled in');
    assert.ok(box.validateInput !== undefined);
    assert.ok(box.validateInput('') !== undefined, 'an empty name is refused');
    assert.ok(box.validateInput('Claude Code') !== undefined && box.validateInput('Fast') !== undefined, 'a name the recipe uses is refused');
    assert.strictEqual(box.validateInput('Antigravity'), undefined, 'the current name is no other variant');
    assert.deepStrictEqual(variantRows(shown.recipes)[0][2], ['Claude Code (shipped) *', 'Gemini (stored of Antigravity)', 'default (own)', 'Fast (stored)']);
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default', 'Fast'], 'the renamed variant keeps its place');

    // Default: a pick on the stored copy; with nothing remembered the page's dropdown stands on it.
    shown = await edit({ type: 'pickDefault', recipe: 'Review requirements', variant: { name: 'Gemini', origin: 'stored', copies: { name: 'Antigravity', origin: 'shipped' } } });
    assert.deepStrictEqual(stored().defaults, [{ recipe: 'Review requirements', name: 'Antigravity', origin: 'shipped' }]);
    assert.deepStrictEqual(variantRows(shown.recipes)[0][2], ['Claude Code (shipped)', 'Gemini (stored of Antigravity) *', 'default (own)', 'Fast (stored)']);
    assert.strictEqual(shown.selected, 'Gemini');

    // Reset of a stored variant: each is listed with the variant it was made from; a reset keeps its name and entry.
    assert.deepStrictEqual(shown.recipes[0].variants.map((each) => [each.name, each.from]), [
      ['Claude Code', undefined],
      ['Gemini', { name: 'Antigravity', origin: 'shipped' }],
      ['default', undefined],
      ['Fast', { name: 'Claude Code', origin: 'shipped' }],
    ]);
    shown = await edit({ type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'Gemini', origin: 'stored', copies: { name: 'Antigravity', origin: 'shipped' } } });
    assert.deepStrictEqual(variantRows(shown.recipes)[0][2], ['Claude Code (shipped)', 'Gemini (stored of Antigravity) *', 'default (own)', 'Fast (stored)'], 'the reset copy keeps its name, its place, and the pick');
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default', 'Fast']);

    // Delete: a shipped variant gets a hiding record, listed with its reset; the page's dropdown loses it.
    shown = await edit({ type: 'deleteVariant', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    assert.deepStrictEqual(variantRows(shown.recipes)[0], ['Review requirements', false, ['Gemini (stored of Antigravity) *', 'default (own)', 'Fast (stored)'], ['Claude Code (shipped)']]);
    assert.deepStrictEqual(shown.dropdown, ['Gemini', 'default', 'Fast']);
    shown = await edit({ type: 'resetVariant', recipe: 'Review requirements', original: { name: 'Claude Code', origin: 'shipped' } });
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default', 'Fast'], 'reset, the deleted variant shows again');
    shown = await edit({ type: 'deleteVariant', recipe: 'Review requirements', variant: { name: 'Fast', origin: 'stored' } });
    assert.deepStrictEqual(shown.dropdown, ['Claude Code', 'Gemini', 'default'], 'a deleted duplicate leaves the store');

    // The fixed-name button runs the default picked in the settings view, its pages posted again with every edit.
    assert.match(await discussGoal(), / chain --close-when-finished -- agy /, 'the shipped variant runs first');
    recipes = (await edit({ type: 'pickDefault', recipe: 'discuss-new-mission-idea', variant: { name: 'default', origin: 'own' } })).recipes;
    assert.deepStrictEqual(variantRows(recipes)[3][2], ['default (shipped)', 'default (own) *']);
    assert.match(await discussGoal(), / chain --close-when-finished -- claude /, 'the picked own variant runs');
    recipes = (await edit({ type: 'deleteVariant', recipe: 'discuss-new-mission-idea', variant: { name: 'default', origin: 'own' } })).recipes;
    assert.deepStrictEqual(variantRows(recipes)[3], ['discuss-new-mission-idea', true, ['default (shipped) *'], ['default (own)']]);
    assert.deepStrictEqual(stored().defaults, [{ recipe: 'Review requirements', name: 'Antigravity', origin: 'shipped' }], 'deleting the picked default drops its pick');
    assert.match(await discussGoal(), / chain --close-when-finished -- agy /, 'the button falls back to the first listed variant');
    closeStartingRuns();

    // A dismissed box, a message naming no listed variant, or no variant in form writes and posts nothing.
    const before = fs.readFileSync(store, 'utf8');
    const boxes = inputBoxes.length;
    from = posted.length;
    send({ type: 'renameVariant', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    send({ type: 'duplicateVariant', recipe: 'Review requirements', variant: { name: 'No such variant', origin: 'shipped' } });
    send({ type: 'deleteVariant', recipe: 'No such recipe', variant: { name: 'Claude Code', origin: 'shipped' } });
    send({ type: 'pickDefault', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'elsewhere' } });
    send({ type: 'resetVariant', recipe: 'Review requirements', original: { name: 'Antigravity', origin: 'shipped' } });
    send({ type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'No such variant', origin: 'shipped' } });
    send({ type: 'deleteVariant', recipe: 'Review requirements' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(inputBoxes.length, boxes + 1, 'only the rename of a listed variant asks for a name');
    assert.deepStrictEqual(posted.slice(from), []);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);

    assert.strictEqual(fs.readFileSync(path.join(files, 'recipes.md'), 'utf8'), VARIANT_OWN_TEXT, 'the own recipe file is never written');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const KAPPA = 'pkg/mission_kappa/';

/** The row a line running a `gurita:` skill is posted with. */
type PostedRow = { skill: string; interactive: boolean; harness: string } | null;

interface EditedVariant extends ListedVariant {
  editors: ({ harness: string; model: string; effort?: string; harnesses?: string[] } | null)[];
  rows: PostedRow[];
}

test("a pick in a line's dropdown on a shipped variant changes the line in place, the page's button following, a stored variant changed in the store, and the reset of each restoring its lines", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(KAPPA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    inputBoxes.length = 0;
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const stored = () => JSON.parse(fs.readFileSync(store, 'utf8'));
    /** Sends `message` and returns the variants of `recipe` listed and its entry on KAPPA's page posted after it. */
    const pick = async (message: unknown, recipe = 'Review requirements') => {
      const from = posted.length;
      const windowFrom = openWindow(KAPPA).posts.length;
      send(message);
      const recipes = await postedVariants(from);
      const live = (await windowPosted(KAPPA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
      const entry = live.recipes.recipes.find((each) => each.name === recipe);
      const listed = recipes.find((each) => each.name === recipe);
      assert.ok(entry !== undefined && listed !== undefined);
      return { variants: listed.variants as EditedVariant[], entry };
    };

    await entryAfter({ type: 'refresh' }, KAPPA, 'Review requirements');
    const from = posted.length;
    await showSettings();
    const listed = (await postedVariants(from))[0].variants as EditedVariant[];
    const shippedLines = listed[0].lines;
    assert.deepStrictEqual(listed.map((each) => [each.name, each.origin, each.editors]), [
      ['Claude Code', 'shipped', [
        { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: ALL_HARNESSES, ...EARLIER_LINE },
        { harness: 'claude', model: 'opus', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE },
        { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE },
      ]],
      ['Antigravity', 'shipped', [{ harness: 'antigravity', model: 'gemini-4-argon', effort: 'medium', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE }]],
      ['default', 'own', [null]],
    ], 'each line with both flags gets its editor, the own line carrying --model alone none');
    assert.deepStrictEqual(listed.map((each) => [each.name, each.rows]), [
      ['Claude Code', [
        { skill: 'review-mission-requirements', interactive: false, harness: 'claude' },
        { skill: 'provide-alternatives-to-all-open-questions', interactive: false, harness: 'claude' },
        { skill: 'recommend-all-open-questions', interactive: false, harness: 'claude' },
      ]],
      ['Antigravity', [{ skill: 'review-mission-requirements', interactive: false, harness: 'antigravity' }]],
      ['default', [{ skill: 'review-mission-requirements', interactive: false, harness: 'claude' }]],
    ], 'each line running a gurita: skill is posted with its row, the own line without an editor included');

    // A model pick on a shipped variant's line changes it in place, the pick alone kept, none added.
    let shown = await pick({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 1, kind: 'model', value: 'fable' });
    const changed = shippedLines[1].replace('--model "opus"', '--model "fable"');
    const names = [['Claude Code', 'shipped', true], ['Antigravity', 'shipped', false], ['default', 'own', false]];
    assert.deepStrictEqual(stored().variants, []);
    assert.deepStrictEqual(stored().changes, [
      { recipe: 'Review requirements', name: 'Claude Code', origin: 'shipped', lines: [{ skill: 'provide-alternatives-to-all-open-questions', model: 'fable', on: 'claude' }] },
    ]);
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.isDefault]), names, 'no variant is added');
    assert.deepStrictEqual(shown.variants[0].lines, [shippedLines[0], changed, shippedLines[2]]);
    assert.deepStrictEqual(shown.variants[0].editors[1], { harness: 'claude', model: 'fable', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE });
    assert.deepStrictEqual(shown.entry.variants.map((each) => each.name), ['Claude Code', 'Antigravity', 'default']);
    assert.strictEqual(selectedName(shown.entry), 'Claude Code');
    assert.deepStrictEqual(shown.entry.lines, [shippedLines[0], changed, shippedLines[2]], "the page's button runs the changed line");

    // An effort pick, from the harness's whole effort list, joins the model picked on the line.
    shown = await pick({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 1, kind: 'effort', value: 'xhigh' });
    assert.strictEqual(shown.variants[0].lines[1], changed.replace('--effort high', '--effort xhigh'));

    // An Antigravity line takes its own harness's effort list.
    shown = await pick({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' }, line: 0, kind: 'effort', value: 'high' });
    assert.match(shown.variants[1].lines[0], /--model "gemini-4-argon" --effort high;$/);
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.isDefault]), names);

    // A stored custom N an earlier version made is listed as any stored variant, a pick changing it in the store and its reset restoring its source's lines.
    const mixed = ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;'];
    const kept = { recipe: 'Mixed review', name: 'custom 1', lines: mixed, from: { name: 'default', origin: 'shipped' } };
    fs.writeFileSync(store, JSON.stringify({ ...stored(), variants: [kept] }));
    shown = await pick({ type: 'replaceLineValue', recipe: 'Mixed review', variant: { name: 'custom 1', origin: 'stored' }, line: 0, kind: 'model', value: 'claude-opus-5-5' }, 'Mixed review');
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.isDefault]), [['default', 'shipped', true], ['custom 1', 'stored', false]]);
    assert.deepStrictEqual(shown.variants.map((each) => each.lines), [mixed, ['agy -p "/gurita:review-mission-requirements --mission <path>" --model "claude-opus-5-5" --effort medium;']]);
    assert.strictEqual(selectedName(shown.entry), 'default');
    shown = await pick({ type: 'resetVariantLines', recipe: 'Mixed review', variant: { name: 'custom 1', origin: 'stored' } }, 'Mixed review');
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.lines]), [['default', 'shipped', mixed], ['custom 1', 'stored', mixed]], 'the reset restores the lines under the same name');
    assert.deepStrictEqual(stored().variants, [kept], 'its entry stays in the store');
    assert.deepStrictEqual(shown.entry.variants.map((each) => each.name), ['default', 'custom 1']);

    // A reset of the changed shipped variant returns its lines alone to its file's, the page's button following.
    shown = await pick({ type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' } });
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin, each.isDefault]), names, 'the variant keeps its name and its place');
    assert.deepStrictEqual(shown.variants[0].lines, shippedLines);
    assert.deepStrictEqual(shown.entry.lines, shippedLines, "the page's button runs the shipped lines again");
    assert.match(shown.variants[1].lines[0], /--effort high;$/, 'the other changed variant is untouched');
    assert.deepStrictEqual((stored().changes as { name: string }[]).map((each) => each.name), ['Antigravity']);

    // A value the list does not offer, the value the line carries, a line without a control, a reset of a stored variant with no source held, or a message not in form writes and posts nothing.
    fs.writeFileSync(store, JSON.stringify({ ...stored(), variants: [kept, { recipe: 'Mixed review', name: 'Alone', lines: mixed }] }));
    const before = fs.readFileSync(store, 'utf8');
    const quiet = posted.length;
    const copy = { name: 'Claude Code', origin: 'shipped' };
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'effort', value: 'max' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'model', value: 'gemini-4-argon' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'model', value: 'fable' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' }, line: 0, kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' }, line: 0, kind: 'effort', value: 'high' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 3, kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: '0', kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: copy, line: 0, kind: 'models', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Shell steps', variant: { name: 'default', origin: 'shipped' }, line: 0, kind: 'model', value: 'opus' });
    send({ type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'custom 1', origin: 'shipped' }, line: 0, kind: 'model', value: 'opus' });
    send({ type: 'resetVariantLines', recipe: 'Mixed review', variant: { name: 'Alone', origin: 'stored' } });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(posted.slice(quiet), []);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);
    assert.strictEqual(inputBoxes.length, 0, 'a pick asks for nothing in an input box');

    assert.strictEqual(fs.readFileSync(path.join(files, 'recipes.md'), 'utf8'), OWN_TEXT, 'the own recipe file is never written');
    assert.strictEqual(fs.readFileSync(path.join(files, 'shipped_recipes.md'), 'utf8'), HARNESS_SHIPPED_TEXT, 'the shipped file is never written');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** A mission no earlier test holds a run for. */
const SIGMA = 'pkg/mission_sigma/';

test("a pick in a line's harness dropdown rewrites the line onto the picked harness through the store's edit, the redrawn row and the page's button following", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(SIGMA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), HARNESS_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    inputBoxes.length = 0;
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    const stored = () => JSON.parse(fs.readFileSync(store, 'utf8'));
    /** Sends `message` and returns the Review requirements variants listed and the Review requirements entry on SIGMA's page posted after it. */
    const pick = async (message: unknown) => {
      const from = posted.length;
      const windowFrom = openWindow(SIGMA).posts.length;
      send(message);
      const recipes = await postedVariants(from);
      const live = (await windowPosted(SIGMA, 'page', windowFrom)).mission as { recipes: { recipes: PostedEntry[] } };
      const entry = live.recipes.recipes.find((each) => each.name === 'Review requirements');
      assert.ok(entry !== undefined);
      return { variants: recipes[0].variants as EditedVariant[], entry };
    };

    await entryAfter({ type: 'refresh' }, SIGMA, 'Review requirements');
    const from = posted.length;
    await showSettings();
    const shippedLines = ((await postedVariants(from))[0].variants as EditedVariant[])[0].lines;

    // Claude Code to Antigravity: the prompt and form kept, the first listed model, an effort not offered becoming the first listed,
    // Antigravity's lists starting from its shipped claude-opus-5-5 and high.
    let shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 0, harness: 'antigravity' });
    const onAgy = 'agy -p "/gurita:review-mission-requirements --mission <path>" --model "claude-opus-5-5" --effort high;';
    assert.deepStrictEqual(stored().changes, [
      { recipe: 'Review requirements', name: 'Claude Code', origin: 'shipped', lines: [{ skill: 'review-mission-requirements', harness: 'agy', form: 'headless', model: 'claude-opus-5-5', effort: 'high' }] },
    ], 'the harness is kept with its form and the model and effort it set');
    assert.deepStrictEqual(shown.variants.map((each) => [each.name, each.origin]), [['Claude Code', 'shipped'], ['Antigravity', 'shipped'], ['default', 'own']], 'no variant is added');
    assert.deepStrictEqual(shown.variants[0].editors[0], { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE }, "the redrawn row's dropdowns stand on Antigravity");
    assert.deepStrictEqual(shown.variants[0].rows[0], { skill: 'review-mission-requirements', interactive: false, harness: 'antigravity' });
    assert.deepStrictEqual(shown.entry.lines, [onAgy, shippedLines[1], shippedLines[2]], "the page's button runs the rewritten line");

    // An offered effort is kept.
    const copy = { name: 'Claude Code', origin: 'shipped' };
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 1, harness: 'antigravity' });
    assert.deepStrictEqual(stored().variants, []);
    assert.strictEqual(shown.variants[0].lines[1], 'agy -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "claude-opus-5-5" --effort high;');

    // Antigravity to Claude Code, its medium kept since Claude Code's shipped list offers it, and the first line back again.
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' }, line: 0, harness: 'claude' });
    assert.strictEqual(shown.variants.length, 3);
    assert.strictEqual(shown.variants[1].lines[0], 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort medium;');
    assert.deepStrictEqual(shown.variants[1].editors[0], { harness: 'claude', model: 'fable', effort: 'medium', harnesses: LAST_LINE_HARNESSES, ...LAST_LINE });
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'claude' });
    const backOnClaude = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort high;';
    assert.strictEqual(shown.variants[0].lines[0], backOnClaude, 'the way back takes the first listed model and keeps the offered effort');

    // Claude Code to Codex: with Codex's shipped model and effort removed, no Codex model is listed, and the switch is refused
    // in today's error notification, nothing written.
    for (const [kind, value] of [['model', 'gpt-6-luna'], ['effort', 'high']]) {
      const removedFrom = posted.length;
      send({ type: 'removeHarnessValue', harness: 'codex', kind, value });
      await postedLists(removedFrom);
    }
    let before = fs.readFileSync(store, 'utf8');
    assert.deepStrictEqual(JSON.parse(before).harnesses, { codex: { removedModels: ['gpt-6-luna'], removedEfforts: ['high'] } });
    notifications.length = 0;
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'codex' });
    assert.deepStrictEqual(notifications, ['The harness could not be changed: The codex model list offers no model to rewrite a line with.']);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before, 'a refused switch writes nothing');
    assert.strictEqual(shown.variants[0].lines[0], backOnClaude);

    // With a Codex model and no Codex effort listed, the switch goes ahead and writes no effort override.
    typedValues.push('gpt-5.5');
    const listsFrom = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'model' });
    assert.deepStrictEqual((await postedLists(listsFrom)).codex, { models: ['gpt-5.5'], efforts: [] });
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'codex' });
    const onCodex = "codex exec '$gurita:review-mission-requirements --mission <path>' -m \"gpt-5.5\";";
    assert.strictEqual(shown.variants[0].lines[0], onCodex);
    assert.deepStrictEqual(shown.variants[0].editors[0], { harness: 'codex', model: 'gpt-5.5', harnesses: ALL_HARNESSES, ...EARLIER_LINE }, 'a Codex line without the override gets no effort dropdown');
    assert.deepStrictEqual(shown.variants[0].rows[0], { skill: 'review-mission-requirements', interactive: false, harness: 'codex' });
    inputBoxes.length = 0;

    // With a Codex effort listed, an effort Codex offers is kept, written as the override.
    typedValues.push('high');
    const effortsFrom = posted.length;
    send({ type: 'addHarnessValue', harness: 'codex', kind: 'effort' });
    assert.deepStrictEqual((await postedLists(effortsFrom)).codex, { models: ['gpt-5.5'], efforts: ['high'] });
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 1, harness: 'codex' });
    assert.strictEqual(shown.variants[0].lines[1], "codex exec '$gurita:provide-alternatives-to-all-open-questions --mission <path>' -m \"gpt-5.5\" -c model_reasoning_effort=high;");
    assert.deepStrictEqual(shown.variants[0].editors[1], { harness: 'codex', model: 'gpt-5.5', effort: 'high', harnesses: ALL_HARNESSES, ...EARLIER_LINE });
    inputBoxes.length = 0;

    // Codex back to Claude Code: a line without the override takes the first listed effort, the shipped line given back.
    shown = await pick({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'claude' });
    assert.strictEqual(shown.variants[0].lines[0], shippedLines[0], 'the round trip gives the shipped line');

    // The harness the line runs on, a harness not named, a line without both flags, or a message not in form writes and posts nothing.
    before = fs.readFileSync(store, 'utf8');
    const quiet = posted.length;
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'claude' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 1, harness: 'codex' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 0, harness: 'agy' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' }, line: 0, harness: 'antigravity' });
    send({ type: 'replaceLineHarness', recipe: 'discuss-new-mission-idea', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'claude' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: 3, harness: 'antigravity' });
    send({ type: 'replaceLineHarness', recipe: 'Review requirements', variant: copy, line: '0', harness: 'antigravity' });
    send({ type: 'replaceLineHarness', recipe: 'Shell steps', variant: { name: 'default', origin: 'shipped' }, line: 0, harness: 'antigravity' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepStrictEqual(posted.slice(quiet), []);
    assert.strictEqual(fs.readFileSync(store, 'utf8'), before);
    assert.strictEqual(inputBoxes.length, 0, 'a pick asks for nothing in an input box');

    assert.strictEqual(fs.readFileSync(path.join(files, 'recipes.md'), 'utf8'), OWN_TEXT, 'the own recipe file is never written');
    assert.strictEqual(fs.readFileSync(path.join(files, 'shipped_recipes.md'), 'utf8'), HARNESS_SHIPPED_TEXT, 'the shipped file is never written');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});
