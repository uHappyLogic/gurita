import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FakeElement, Page, loadScript, stylesheetRules } from './fakePage';
import { BUTTON_ACTIONS, BUTTON_RECIPES, parseShippedRecipes } from '../recipes';
import { settingsRecipes } from '../variantEdits';
import { parseVariantStore } from '../variantStore';

// The Settings window's page script, compiled as the window loads it, run against the small
// stand-in for the DOM in `fakePage.ts`, so the drawn settings can be walked.

/**
 * Loads the compiled script of the Settings window into a fresh page, as the window does each time
 * it is shown, and, unless `desktopOffered` is false, posts it what a ready message in a local
 * macOS window is answered with first: no folder open and Claude Desktop offered.
 */
function loadSettings(desktopOffered = true): Page {
  const page = loadScript('settings.js');
  if (desktopOffered) {
    page.send({ type: 'workspace', folderOpen: false, desktopOffered: true });
  }
  return page;
}

function buttons(page: Page): FakeElement[] {
  return page.root.all().filter((each) => each.tagName === 'button');
}

/** The name a button shows: its own text, or a recipe button's name span. */
function shownName(each: FakeElement): string {
  const name = each.children.find((child): child is FakeElement => child instanceof FakeElement && child.has('recipe-name'));
  return name?.textContent ?? each.textContent;
}

function named(page: Page, text: string): FakeElement {
  const found = buttons(page).find((each) => shownName(each) === text);
  assert.ok(found !== undefined, `no button ${text}`);
  return found;
}

/** Every text drawn on the page. */
function texts(page: Page): string[] {
  return page.root.all().map((each) => each.textContent);
}

/** The settings as the window draws them. */
function settingsView(page: Page): FakeElement | undefined {
  const drawn = page.root.all().filter((each) => each.has('settings'));
  assert.ok(drawn.length <= 1);
  return drawn[0];
}

/** Claude Desktop's outcome as the extension posts it: installed, its bundle reading its version. */
const DESKTOP = {
  key: 'claude-desktop',
  name: 'Claude Desktop',
  cli: 'claude-desktop',
  application: { bundle: '/Applications/Claude.app', version: '6.28899.6' },
};

/** Claude Desktop's row as the window draws it while installed: its key, no failed check, its name and status. */
const DESKTOP_ROW: [string, string | undefined, string[]] = ['claude-desktop', undefined, ['Claude Desktop', 'Installed: Claude Desktop 6.28899.6 at /Applications/Claude.app.']];

/** A harness check as the extension posts it: Claude Code passing, Antigravity on another version, Codex not found, Claude Desktop installed. */
const CHECKED = {
  type: 'harnessCheck',
  check: {
    state: 'checked',
    harnesses: [
      { key: 'claude', name: 'Claude Code', cli: 'claude', installed: '2.0.0', packaged: '2.0.0' },
      { key: 'antigravity', name: 'Antigravity', cli: 'agy', failed: 'version', installed: '1.9.0', packaged: '2.0.0' },
      { key: 'codex', name: 'Codex', cli: 'codex', failed: 'cli', packaged: '2.0.0' },
      DESKTOP,
    ],
  },
};

/** Each harness the window lists: its key, the check that failed when one did, and its two lines of text. */
function harnessRows(page: Page): [string, string | undefined, string[]][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.tagName === 'li' && each.dataset.harness !== undefined)
    .map((each) => [
      each.dataset.harness,
      each.dataset.failed,
      each
        .all()
        .filter((child) => child.has('harness-name') || child.has('harness-status'))
        .map((child) => child.textContent),
    ]);
}

test('the window posts a ready message on load and shows the settings with the check running, check again disabled until a result comes', () => {
  const page = loadSettings();
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }], 'every load posts one ready message, which the extension answers');
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the settings are drawn');
  assert.ok(texts(page).includes('Settings'), 'under their heading');
  assert.ok(texts(page).includes('Checking the harnesses…'));
  assert.strictEqual(named(page, 'Check again').disabled, true);
  page.send({ type: 'harnessCheck', check: { state: 'running' } });
  assert.ok(texts(page).includes('Checking the harnesses…'));
  assert.strictEqual(named(page, 'Check again').disabled, true);
  page.send(CHECKED);
  assert.strictEqual(named(page, 'Check again').disabled, false, 'a result enables check again');
});

test('the window belongs to no mission and draws no close control, no tab, and no mission page, holding text, buttons, and dropdowns only', () => {
  const page = loadSettings();
  page.send(CHECKED);
  page.send(harnessSettings({ claude: true, antigravity: false, codex: true }));
  page.send(harnessListsMessage(LISTS));
  page.send(defaultMessage({ harness: 'claude', model: 'opus', effort: 'high', set: false }));
  page.send(runsMessage(
    { harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
  ));
  page.send(VARIANTS);
  assert.ok(!buttons(page).some((each) => ['Close settings', 'Settings', 'Refresh'].includes(shownName(each))), 'no close, Settings, or Refresh control');
  assert.deepStrictEqual(page.root.all().filter((each) => each.getAttribute('role') === 'tab'), [], 'no tab');
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('page') || each.has('workflow')), [], 'no mission page or diagram');
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(
    view.all().filter((each) => ['input', 'textarea'].includes(each.tagName)).map((each) => each.className),
    ['variant-filter'],
    'nothing is typed on the window but the filter box above the recipes',
  );
  assert.deepStrictEqual(
    [...new Set(view.all().map((each) => each.tagName))].filter(
      (tag) => !['section', 'nav', 'a', 'h3', 'h4', 'h5', 'div', 'p', 'pre', 'ul', 'li', 'span', 'code', 'button', 'select', 'option', 'input'].includes(tag),
    ),
    [],
    'the window holds text, buttons, and dropdowns only, beside the anchors to its sections and the filter box',
  );
  assert.deepStrictEqual(
    view.all().filter((each) => each.tagName === 'h4').map((each) => each.textContent),
    ['Harnesses', 'Models and efforts', 'Default task assignment', 'Auto-assign and guideline runs', 'Task assignment guideline', 'Answer decision principles', 'Variants', 'Discord'],
    'its parts stand under their headings, in that order',
  );
  assert.ok(!view.all().some((each) => each.has('line-edits')), 'no part of named lines stands beneath Variants');
});

test('the window names beside each harness the check that failed, or that every check passed', () => {
  const page = loadSettings();
  page.send(CHECKED);
  assert.deepStrictEqual(harnessRows(page), [
    ['claude', undefined, ['Claude Code', 'Every check passes: Gurita 2.0.0 is installed, the packaged version.']],
    ['antigravity', 'version', ['Antigravity', 'Installed version older than the packaged one: installed 1.9.0, packaged 2.0.0.']],
    ['codex', 'cli', ['Codex', "CLI not found: the runner's shell finds no codex command."]],
    DESKTOP_ROW,
  ]);
  page.send({
    type: 'harnessCheck',
    check: {
      state: 'checked',
      harnesses: [
        { key: 'claude', name: 'Claude Code', cli: 'claude', failed: 'plugin', packaged: '2.0.0' },
        { key: 'antigravity', name: 'Antigravity', cli: 'agy', failed: 'plugin', packaged: '2.0.0', detail: 'the listing exited with status 1: boom' },
        { key: 'codex', name: 'Codex', cli: 'codex', failed: 'version', packaged: '2.0.0' },
        DESKTOP,
      ],
    },
  });
  assert.deepStrictEqual(harnessRows(page), [
    ['claude', 'plugin', ['Claude Code', 'Gurita plugin not installed.']],
    ['antigravity', 'plugin', ['Antigravity', 'Gurita plugin not installed: the listing exited with status 1: boom']],
    ['codex', 'version', ['Codex', 'Installed version older than the packaged one: installed unknown, packaged 2.0.0.']],
    DESKTOP_ROW,
  ]);
  page.send({
    type: 'harnessCheck',
    check: {
      state: 'checked',
      harnesses: [
        { key: 'claude', name: 'Claude Code', cli: 'claude', installed: '2.1.0', packaged: '2.0.0' },
        { key: 'antigravity', name: 'Antigravity', cli: 'agy', installed: '2.0.0', packaged: '2.0.0' },
        { key: 'codex', name: 'Codex', cli: 'codex', failed: 'version', installed: '1.9.0', packaged: '2.0.0' },
        DESKTOP,
      ],
    },
  });
  assert.deepStrictEqual(harnessRows(page), [
    ['claude', undefined, ['Claude Code', 'Every check passes: Gurita 2.1.0 is installed, newer than the packaged 2.0.0.']],
    ['antigravity', undefined, ['Antigravity', 'Every check passes: Gurita 2.0.0 is installed, the packaged version.']],
    ['codex', 'version', ['Codex', 'Installed version older than the packaged one: installed 1.9.0, packaged 2.0.0.']],
    DESKTOP_ROW,
  ]);
});

/** Each harness the window lists: its key, and the scopes line drawn for it, or undefined without one. */
function harnessScopeLines(page: Page): [string, string | undefined][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.tagName === 'li' && each.dataset.harness !== undefined)
    .map((each) => [each.dataset.harness as string, each.all().find((child) => child.has('harness-scopes'))?.textContent]);
}

test("the window names Claude Code's detected scopes, the one in effect first with the winner's version alone, and a disabled winner's scope marked disabled", () => {
  const page = loadSettings();
  const send = (claude: Record<string, unknown>) =>
    page.send({
      type: 'harnessCheck',
      check: {
        state: 'checked',
        harnesses: [
          { key: 'claude', name: 'Claude Code', cli: 'claude', packaged: '2.0.0', ...claude },
          { key: 'antigravity', name: 'Antigravity', cli: 'agy', installed: '2.0.0', packaged: '2.0.0' },
          { key: 'codex', name: 'Codex', cli: 'codex', failed: 'cli', packaged: '2.0.0' },
          DESKTOP,
        ],
      },
    });
  send({ installed: '2.0.0', scopes: ['user'] });
  assert.deepStrictEqual(harnessScopeLines(page), [
    ['claude', 'In effect at user scope.'],
    ['antigravity', undefined],
    ['codex', undefined],
    ['claude-desktop', undefined],
  ]);
  assert.deepStrictEqual(harnessRows(page)[0], ['claude', undefined, ['Claude Code', 'Every check passes: Gurita 2.0.0 is installed, the packaged version.']]);

  send({ installed: '2.1.0', scopes: ['local', 'project', 'user'] });
  assert.deepStrictEqual(harnessScopeLines(page)[0], ['claude', 'In effect at local scope; also installed at project and user scopes.']);
  const drawn = texts(page).join('\n');
  assert.ok(drawn.includes('2.1.0'), "the winner's version is shown");
  assert.strictEqual(drawn.split('2.1.0').length - 1, 1, 'one version is shown, once');
  send({ failed: 'version', installed: '1.9.0', scopes: ['project', 'user'] });
  assert.deepStrictEqual(harnessScopeLines(page)[0], ['claude', 'In effect at project scope; also installed at user scope.']);

  send({ failed: 'plugin', scopes: ['local', 'user'], disabled: true });
  assert.deepStrictEqual(harnessRows(page)[0], [
    'claude',
    'plugin',
    [
      'Claude Code',
      'Gurita plugin disabled: the copy in effect is disabled and must be enabled in Claude Code itself, through its /plugin menu or claude plugin enable.',
    ],
  ]);
  assert.deepStrictEqual(harnessScopeLines(page)[0], ['claude', 'In effect at local scope, disabled; also installed at user scope.']);
  const disabled = settingsView(page)?.all().find((each) => each.has('harness-scopes'));
  assert.ok(disabled?.has('disabled'), 'the scopes line is marked disabled');
  assert.strictEqual(disabled?.dataset.scopes, 'local user');

  send({ failed: 'plugin' });
  assert.deepStrictEqual(harnessScopeLines(page)[0], ['claude', undefined], 'no copy detected, no scope named');
  assert.deepStrictEqual(harnessRows(page)[0], ['claude', 'plugin', ['Claude Code', 'Gurita plugin not installed.']]);
});

test('the window says a disabled Antigravity or Codex copy must be enabled in the harness itself, and draws no control to enable it', () => {
  const page = loadSettings();
  const send = (antigravity: Record<string, unknown>, codex: Record<string, unknown>) =>
    page.send({
      type: 'harnessCheck',
      check: {
        state: 'checked',
        harnesses: [
          { key: 'claude', name: 'Claude Code', cli: 'claude', installed: '2.0.0', packaged: '2.0.0', scopes: ['user'] },
          { key: 'antigravity', name: 'Antigravity', cli: 'agy', packaged: '2.0.0', ...antigravity },
          { key: 'codex', name: 'Codex', cli: 'codex', packaged: '2.0.0', ...codex },
          DESKTOP,
        ],
      },
    });
  const drawnButtons = () => buttons(page).map(shownName);
  send({}, {});
  const before = drawnButtons();
  send({ failed: 'plugin', disabled: true }, { failed: 'plugin', disabled: true });
  assert.deepStrictEqual(harnessRows(page).slice(1), [
    ['antigravity', 'plugin', ['Antigravity', 'Gurita plugin disabled: the copy is disabled and must be enabled in Antigravity itself, with agy plugin enable gurita.']],
    ['codex', 'plugin', ['Codex', 'Gurita plugin disabled: the copy is disabled and must be enabled in Codex itself, through its own plugin settings.']],
    DESKTOP_ROW,
  ]);
  assert.deepStrictEqual(harnessScopeLines(page).slice(1), [
    ['antigravity', undefined],
    ['codex', undefined],
    ['claude-desktop', undefined],
  ], 'no scopes line for a harness with no scopes');
  assert.deepStrictEqual(updateControls(page).map(([harness]) => harness), ['claude'], 'a disabled copy loses its Update control');
  assert.deepStrictEqual(
    drawnButtons().filter((each) => each !== 'Update'),
    before.filter((each) => each !== 'Update'),
    'no enable control of its own is added for a disabled copy',
  );

  send({ failed: 'plugin' }, { failed: 'plugin', detail: 'the listing did not finish' });
  assert.deepStrictEqual(harnessRows(page).slice(1), [
    ['antigravity', 'plugin', ['Antigravity', 'Gurita plugin not installed.']],
    ['codex', 'plugin', ['Codex', 'Gurita plugin not installed: the listing did not finish']],
    DESKTOP_ROW,
  ], 'not installed stays told apart from disabled');
});

/** Each harness the window lists: its key, and the other-source line and commands drawn for it, or undefined without them. */
function harnessSources(page: Page): [string, string | undefined, string | undefined][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.tagName === 'li' && each.dataset.harness !== undefined)
    .map((each) => [
      each.dataset.harness as string,
      each.all().find((child) => child.has('harness-source-line'))?.textContent,
      each.all().find((child) => child.has('harness-source-commands'))?.textContent,
    ]);
}

test('the window states the other source a Claude Code or Codex copy comes from and the commands that switch it to the distribution repository', () => {
  const page = loadSettings();
  const send = (claude: Record<string, unknown>, codex: Record<string, unknown>) =>
    page.send({
      type: 'harnessCheck',
      check: {
        state: 'checked',
        harnesses: [
          { key: 'claude', name: 'Claude Code', cli: 'claude', installed: '2.0.0', packaged: '2.0.0', scopes: ['project', 'user'], ...claude },
          { key: 'antigravity', name: 'Antigravity', cli: 'agy', installed: '2.0.0', packaged: '2.0.0' },
          { key: 'codex', name: 'Codex', cli: 'codex', packaged: '2.0.0', ...codex },
          DESKTOP,
        ],
      },
    });
  const drawnButtons = () => buttons(page).map(shownName);
  send({}, { installed: '2.0.0' });
  assert.deepStrictEqual(harnessSources(page), [
    ['claude', undefined, undefined],
    ['antigravity', undefined, undefined],
    ['codex', undefined, undefined],
    ['claude-desktop', undefined, undefined],
  ], 'the distribution repository, or no source read, draws no source');
  const before = drawnButtons();

  send(
    {
      source: {
        found: 'the directory /work/gurita',
        repository: 'uHappyLogic/gurita-claude',
        commands: [
          'claude plugin marketplace remove gurita',
          'claude plugin marketplace add uHappyLogic/gurita-claude',
          'claude plugin install gurita@gurita --scope user',
          'claude plugin install gurita@gurita --scope project',
        ],
      },
    },
    {
      failed: 'version',
      installed: '1.9.0',
      source: {
        found: 'the local directory /work/gurita/hosts/codex',
        repository: 'uHappyLogic/gurita-codex',
        commands: ['codex plugin marketplace remove gurita', 'codex plugin marketplace add uHappyLogic/gurita-codex', 'codex plugin add gurita@gurita'],
      },
    },
  );
  assert.deepStrictEqual(harnessSources(page), [
    [
      'claude',
      'The Gurita plugin comes from another source: the directory /work/gurita, not the distribution repository uHappyLogic/gurita-claude. To switch Claude Code to its distribution repository, run:',
      'claude plugin marketplace remove gurita\nclaude plugin marketplace add uHappyLogic/gurita-claude\nclaude plugin install gurita@gurita --scope user\nclaude plugin install gurita@gurita --scope project',
    ],
    ['antigravity', undefined, undefined],
    [
      'codex',
      'The Gurita plugin comes from another source: the local directory /work/gurita/hosts/codex, not the distribution repository uHappyLogic/gurita-codex. To switch Codex to its distribution repository, run:',
      'codex plugin marketplace remove gurita\ncodex plugin marketplace add uHappyLogic/gurita-codex\ncodex plugin add gurita@gurita',
    ],
    ['claude-desktop', undefined, undefined],
  ]);
  assert.deepStrictEqual(harnessRows(page)[0], ['claude', undefined, ['Claude Code', 'Every check passes: Gurita 2.0.0 is installed, the packaged version.']], 'the status line is unchanged');
  assert.deepStrictEqual(harnessScopeLines(page)[0], ['claude', 'In effect at project scope; also installed at user scope.'], 'the scopes line is unchanged');
  const drawn = settingsView(page)?.all().filter((each) => each.has('harness-source')) ?? [];
  assert.deepStrictEqual(drawn.map((each) => each.dataset.source), ['the directory /work/gurita', 'the local directory /work/gurita/hosts/codex']);
  assert.deepStrictEqual(
    drawnButtons().filter((each) => each !== 'Update'),
    before.filter((each) => each !== 'Update'),
    'no control is added for another source',
  );
  assert.deepStrictEqual(updateControls(page), [['antigravity', false]], 'a copy from another source gets no Update control');

  const rules = stylesheetRules();
  const source = rules.filter((rule) => rule.selectors.includes('.harness-list .harness-source'));
  assert.strictEqual(source.length, 1, 'one rule lays the source out');
  assert.strictEqual(source[0].declarations.get('flex-basis'), '100%', 'the source stands on a line of its own beneath the row');
});

/** Each Update control the window draws under Harnesses: the harness it stands beside, and whether it is drawn disabled. */
function updateControls(page: Page): [string, boolean][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.tagName === 'li' && each.dataset.harness !== undefined)
    .flatMap((row) =>
      row
        .all()
        .filter((each) => each.tagName === 'button' && each.textContent === 'Update')
        .map((each): [string, boolean] => {
          assert.strictEqual(each.dataset.harness, row.dataset.harness, 'the control names the harness of its row');
          return [row.dataset.harness as string, each.disabled];
        }),
    );
}

/** The Update control drawn beside the harness `key`. */
function updateControl(page: Page, key: string): FakeElement {
  const found = buttons(page).filter((each) => each.textContent === 'Update' && each.dataset.harness === key);
  assert.strictEqual(found.length, 1, `one Update control beside ${key}`);
  return found[0];
}

test('an Update control is drawn for every harness whose check found its CLI and an installed copy, whatever its version, and none for a missing CLI, no copy, a disabled copy, or a copy from another source', () => {
  const page = loadSettings();
  const send = (claude: Record<string, unknown>, antigravity: Record<string, unknown>, codex: Record<string, unknown>) =>
    page.send({
      type: 'harnessCheck',
      check: {
        state: 'checked',
        harnesses: [
          { key: 'claude', name: 'Claude Code', cli: 'claude', packaged: '2.0.0', ...claude },
          { key: 'antigravity', name: 'Antigravity', cli: 'agy', packaged: '2.0.0', ...antigravity },
          { key: 'codex', name: 'Codex', cli: 'codex', packaged: '2.0.0', ...codex },
          DESKTOP,
        ],
      },
    });
  assert.deepStrictEqual(updateControls(page), [], 'none while no check result is posted');
  page.send({ type: 'harnessCheck', check: { state: 'running' } });
  assert.deepStrictEqual(updateControls(page), [], 'none while the check runs');

  send({ installed: '2.0.0', scopes: ['user'] }, { installed: '2.1.0' }, { failed: 'version', installed: '1.9.0' });
  assert.deepStrictEqual(
    updateControls(page),
    [
      ['claude', false],
      ['antigravity', false],
      ['codex', false],
    ],
    'the same enabled control for the packaged version, a newer one, and an older one',
  );
  assert.strictEqual(updateControl(page, 'claude').title, 'Update the Gurita plugin on Claude Code to the latest published release at user scope');
  assert.strictEqual(updateControl(page, 'antigravity').title, 'Update the Gurita plugin on Antigravity to the latest published release');
  assert.ok(updateControl(page, 'codex').has('action'), 'drawn with the shared push button look');
  assert.deepStrictEqual(
    harnessRows(page).map(([, , lines]) => lines[1]),
    [
      'Every check passes: Gurita 2.0.0 is installed, the packaged version.',
      'Every check passes: Gurita 2.1.0 is installed, newer than the packaged 2.0.0.',
      'Installed version older than the packaged one: installed 1.9.0, packaged 2.0.0.',
      DESKTOP_ROW[2][1],
    ],
    'the check line still says whether the versions differ',
  );

  send({ failed: 'cli' }, { failed: 'plugin' }, { failed: 'plugin', detail: 'the listing did not finish' });
  assert.deepStrictEqual(updateControls(page), [], 'none for a CLI not found or no copy installed');

  send({ failed: 'plugin', scopes: ['local', 'user'], disabled: true }, { failed: 'plugin', disabled: true }, { failed: 'plugin', disabled: true });
  assert.deepStrictEqual(updateControls(page), [], 'none for a disabled copy, Claude Code\'s winning one included');

  const other = (repository: string) => ({ found: 'the directory /work/gurita', repository, commands: ['remove', 'add', 'install'] });
  send(
    { installed: '2.0.0', scopes: ['user'], source: other('uHappyLogic/gurita-claude') },
    { installed: '2.0.0' },
    { installed: '2.0.0', source: other('uHappyLogic/gurita-codex') },
  );
  assert.deepStrictEqual(updateControls(page), [['antigravity', false]], 'none for a copy from another source');

  page.send({ type: 'harnessCheck', check: { state: 'failed', cause: 'python3: not found' } });
  assert.deepStrictEqual(updateControls(page), [], 'none when the check could not run');
});

test('a click on Update posts the update at once, on Claude Code over every detected scope, and the control is drawn disabled while an install or update run is going', () => {
  const page = loadSettings();
  page.send({
    type: 'harnessCheck',
    check: {
      state: 'checked',
      harnesses: [
        { key: 'claude', name: 'Claude Code', cli: 'claude', installed: '2.0.0', packaged: '2.0.0', scopes: ['local', 'user', 'project'] },
        { key: 'antigravity', name: 'Antigravity', cli: 'agy', failed: 'version', installed: '1.9.0', packaged: '2.0.0' },
        { key: 'codex', name: 'Codex', cli: 'codex', installed: '2.0.0', packaged: '2.0.0' },
        DESKTOP,
      ],
    },
  });
  assert.strictEqual(
    updateControl(page, 'claude').title,
    'Update the Gurita plugin on Claude Code to the latest published release at user, project and local scopes',
  );
  for (const [key, posted] of [
    ['claude', { type: 'runPlugin', harness: 'claude', action: 'update', scopes: ['user', 'project', 'local'] }],
    ['antigravity', { type: 'runPlugin', harness: 'antigravity', action: 'update' }],
    ['codex', { type: 'runPlugin', harness: 'codex', action: 'update' }],
  ] as const) {
    const count = page.posted.length;
    updateControl(page, key).click();
    assert.deepStrictEqual(page.posted.slice(count), [posted], `one click on ${key}'s Update posts the update, asking nothing first`);
  }

  page.send({ type: 'pluginRun', run: { harness: 'codex', action: 'update', scopes: [] } });
  assert.deepStrictEqual(
    updateControls(page),
    [
      ['claude', true],
      ['antigravity', true],
      ['codex', true],
    ],
    'every Update control is drawn disabled while a run is going',
  );
  page.send({ type: 'pluginRun', run: { harness: 'claude', action: 'install', scopes: ['project'] } });
  assert.ok(updateControls(page).every(([, disabled]) => disabled), 'an install going disables them too');
  page.send({ type: 'pluginRun', run: null });
  assert.ok(updateControls(page).every(([, disabled]) => !disabled), 'enabled again once no run goes');
});

/** The two wordings an Install control reads: alone on its row, and beside the row's Update control. */
const INSTALL_WORDINGS = ['Install', 'Install at another scope…'];

/** Each Install control the window draws under Harnesses, in either wording: the harness it stands beside, and whether it is drawn disabled. */
function installControls(page: Page): [string, boolean][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.tagName === 'li' && each.dataset.harness !== undefined)
    .flatMap((row) =>
      row
        .all()
        .filter((each) => each.tagName === 'button' && INSTALL_WORDINGS.includes(each.textContent))
        .map((each): [string, boolean] => {
          assert.strictEqual(each.dataset.harness, row.dataset.harness, 'the control names the harness of its row');
          return [row.dataset.harness as string, each.disabled];
        }),
    );
}

/** The Install control drawn beside the harness `key`, in either wording. */
function installControl(page: Page, key: string): FakeElement {
  const found = buttons(page).filter((each) => INSTALL_WORDINGS.includes(each.textContent) && each.dataset.harness === key);
  assert.strictEqual(found.length, 1, `one Install control beside ${key}`);
  return found[0];
}

/** Posts a harness check of the three outcomes given, each laid over its harness's key, name, CLI, and the packaged 2.0.0. */
function sendOutcomes(page: Page, claude: Record<string, unknown>, antigravity: Record<string, unknown>, codex: Record<string, unknown>): void {
  page.send({
    type: 'harnessCheck',
    check: {
      state: 'checked',
      harnesses: [
        { key: 'claude', name: 'Claude Code', cli: 'claude', packaged: '2.0.0', ...claude },
        { key: 'antigravity', name: 'Antigravity', cli: 'agy', packaged: '2.0.0', ...antigravity },
        { key: 'codex', name: 'Codex', cli: 'codex', packaged: '2.0.0', ...codex },
        DESKTOP,
      ],
    },
  });
}

/** The scopes Claude Code's Install control posts, read by clicking it. */
function postedInstallScopes(page: Page): unknown {
  const count = page.posted.length;
  installControl(page, 'claude').click();
  const posted = page.posted.slice(count) as { scopes?: unknown }[];
  assert.strictEqual(posted.length, 1);
  return posted[0].scopes;
}

test('an Install control is drawn for Antigravity or Codex holding no copy and for Claude Code while a scope holds no applying copy, and none for a missing CLI, a disabled Antigravity or Codex copy, or a copy from another source', () => {
  const page = loadSettings();
  page.send({ type: 'workspace', folderOpen: true, desktopOffered: true });
  assert.deepStrictEqual(installControls(page), [], 'none while no check result is posted');
  page.send({ type: 'harnessCheck', check: { state: 'running' } });
  assert.deepStrictEqual(installControls(page), [], 'none while the check runs');

  sendOutcomes(page, { failed: 'plugin' }, { failed: 'plugin' }, { failed: 'plugin' });
  assert.deepStrictEqual(
    installControls(page),
    [
      ['claude', false],
      ['antigravity', false],
      ['codex', false],
    ],
    'every harness holding no copy is offered an install',
  );
  assert.deepStrictEqual(postedInstallScopes(page), ['user', 'project', 'local'], 'Claude Code holding no copy offers all three scopes');
  assert.strictEqual(
    installControl(page, 'claude').title,
    'Install the Gurita plugin on Claude Code from the latest published release at the scope you pick of user, project and local',
  );
  assert.strictEqual(installControl(page, 'antigravity').title, 'Install the Gurita plugin on Antigravity from the latest published release');
  assert.ok(installControl(page, 'codex').has('action'), 'drawn with the shared push button look');

  sendOutcomes(page, { installed: '2.0.0', scopes: ['project', 'user'] }, { installed: '2.0.0' }, { failed: 'version', installed: '1.9.0' });
  assert.deepStrictEqual(installControls(page), [['claude', false]], 'an installed Antigravity or Codex copy is offered no install, Claude Code still one at its free scope');
  assert.deepStrictEqual(postedInstallScopes(page), ['local'], 'a scope more specific than the copy in effect is offered');
  assert.strictEqual(installControl(page, 'claude').title, 'Install the Gurita plugin on Claude Code from the latest published release at local scope');

  sendOutcomes(page, { installed: '2.0.0', scopes: ['local'] }, { failed: 'cli' }, { failed: 'cli' });
  assert.deepStrictEqual(postedInstallScopes(page), ['user', 'project'], 'scopes less specific than the copy in effect are offered');
  assert.deepStrictEqual(installControls(page), [['claude', false]], 'none for a CLI not found');

  sendOutcomes(page, { installed: '2.0.0', scopes: ['local', 'project', 'user'] }, { failed: 'plugin', disabled: true }, { failed: 'plugin', disabled: true });
  assert.deepStrictEqual(installControls(page), [], 'none when every Claude Code scope holds a copy, nor for a disabled Antigravity or Codex copy');

  sendOutcomes(page, { failed: 'plugin', scopes: ['project'], disabled: true }, { failed: 'plugin' }, { failed: 'plugin' });
  assert.deepStrictEqual(postedInstallScopes(page), ['user', 'local'], "a disabled Claude Code copy's scope counts as held");

  const other = (repository: string) => ({ found: 'the directory /work/gurita', repository, commands: ['remove', 'add'] });
  sendOutcomes(page, { failed: 'plugin', source: other('uHappyLogic/gurita-claude') }, { failed: 'plugin' }, { failed: 'plugin', source: other('uHappyLogic/gurita-codex') });
  assert.deepStrictEqual(installControls(page), [['antigravity', false]], 'none for a copy or marketplace from another source');

  sendOutcomes(page, { failed: 'plugin', detail: 'the listing did not finish' }, { failed: 'plugin', detail: 'agy failed' }, { failed: 'plugin' });
  assert.deepStrictEqual(installControls(page), [['codex', false]], 'none for a listing that could not be read');

  page.send({ type: 'harnessCheck', check: { state: 'failed', cause: 'python3: not found' } });
  assert.deepStrictEqual(installControls(page), [], 'none when the check could not run');
  assert.ok(!buttons(page).some((each) => /uninstall|remove/i.test(each.textContent)), 'the window draws no uninstall control');
});

test('with no workspace folder open Claude Code is offered an install at user scope alone, and none while user holds a copy', () => {
  const page = loadSettings();
  page.send({ type: 'workspace', folderOpen: false, desktopOffered: true });
  sendOutcomes(page, { failed: 'plugin' }, { failed: 'cli' }, { failed: 'cli' });
  assert.deepStrictEqual(postedInstallScopes(page), ['user'], 'user alone is offered');
  assert.strictEqual(installControl(page, 'claude').title, 'Install the Gurita plugin on Claude Code from the latest published release at user scope');
  assert.ok(!texts(page).some((text) => /project|local/.test(text) && text.includes('scope')), 'nothing on the page names project or local');
  sendOutcomes(page, { installed: '2.0.0', scopes: ['user'] }, { failed: 'cli' }, { failed: 'cli' });
  assert.deepStrictEqual(installControls(page), [], 'none while user holds a copy');
  page.send({ type: 'workspace', folderOpen: true, desktopOffered: true });
  assert.deepStrictEqual(postedInstallScopes(page), ['project', 'local'], 'project and local are offered once a folder is open');
});

test('a click on Install posts the install at once, on Claude Code with the scopes on offer, and the control is drawn disabled while an install or update run is going', () => {
  const page = loadSettings();
  page.send({ type: 'workspace', folderOpen: true, desktopOffered: true });
  sendOutcomes(page, { installed: '2.0.0', scopes: ['user'] }, { failed: 'plugin' }, { failed: 'plugin' });
  for (const [key, posted] of [
    ['claude', { type: 'installPlugin', harness: 'claude', scopes: ['project', 'local'] }],
    ['antigravity', { type: 'installPlugin', harness: 'antigravity' }],
    ['codex', { type: 'installPlugin', harness: 'codex' }],
  ] as const) {
    const count = page.posted.length;
    installControl(page, key).click();
    assert.deepStrictEqual(page.posted.slice(count), [posted], `one click on ${key}'s Install posts the install, asking nothing on the page first`);
  }

  page.send({ type: 'pluginRun', run: { harness: 'codex', action: 'update', scopes: [] } });
  assert.deepStrictEqual(
    installControls(page),
    [
      ['claude', true],
      ['antigravity', true],
      ['codex', true],
    ],
    'every Install control is drawn disabled while a run is going',
  );
  page.send({ type: 'pluginRun', run: { harness: 'claude', action: 'install', scopes: ['project'] } });
  assert.ok(installControls(page).every(([, disabled]) => disabled), 'an install going disables them too');
  page.send({ type: 'pluginRun', run: null });
  assert.ok(installControls(page).every(([, disabled]) => !disabled), 'enabled again once no run goes');
});

test("the window's check again control asks for the check afresh, and a check that could not run shows its cause", () => {
  const page = loadSettings();
  page.send({ type: 'harnessCheck', check: { state: 'failed', cause: 'python3: not found' } });
  assert.ok(texts(page).includes('The harness check could not be run.'));
  assert.ok(texts(page).includes('python3: not found'));
  const again = named(page, 'Check again');
  assert.strictEqual(again.disabled, false);
  const count = page.posted.length;
  again.click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'checkHarnesses' }]);
});

test('while the extension posts an install or update run as going, the window names it and draws check again disabled, until it posts that none is', () => {
  const page = loadSettings();
  page.send(CHECKED);
  assert.strictEqual(named(page, 'Check again').disabled, false);
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('plugin-run')), [], 'no run is named while none goes');
  page.send({ type: 'pluginRun', run: { harness: 'claude', action: 'install', scopes: ['project'] } });
  assert.strictEqual(named(page, 'Check again').disabled, true, 'check again is disabled while the run goes');
  const going = page.root.all().filter((each) => each.has('plugin-run'));
  assert.deepStrictEqual(
    going.map((each) => [each.dataset.harness, each.textContent]),
    [['claude', 'Installing the Gurita plugin on Claude Code… Its terminal shows the run.']],
  );
  page.send({ type: 'harnessCheck', check: { state: 'running' } });
  page.send(CHECKED);
  assert.strictEqual(named(page, 'Check again').disabled, true, 'a check result posted meanwhile leaves it disabled');
  page.send({ type: 'pluginRun', run: { harness: 'codex', action: 'update', scopes: [] } });
  assert.ok(texts(page).includes('Updating the Gurita plugin on Codex… Its terminal shows the run.'));
  page.send({ type: 'pluginRun', run: null });
  assert.strictEqual(named(page, 'Check again').disabled, false, 'check again is enabled once no run goes');
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('plugin-run')), []);
});

/** Each harness's enabled state as the extension posts it. */
function harnessSettings(enabled: Record<string, boolean>): unknown {
  return { type: 'harnessSettings', settings: { state: 'read', enabled } };
}

/** The rows the window lists under Harnesses, one per harness. */
function harnessItems(page: Page): FakeElement[] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view.all().filter((each) => each.tagName === 'li' && each.dataset.harness !== undefined);
}

/** Each harness the window lists: its key and the state its toggle is drawn in, `on` or `off`, or undefined without one. */
function enabledRows(page: Page): [string, string | undefined][] {
  return harnessItems(page).map((each) => {
    const toggles = each.all().filter((child) => child.has('harness-switch'));
    assert.ok(toggles.length <= 1, 'a row draws one toggle at most');
    const checked = toggles[0]?.getAttribute('aria-checked');
    return [each.dataset.harness as string, checked === undefined ? undefined : checked === 'true' ? 'on' : 'off'];
  });
}

/** The toggle of the harness `key` in the window. */
function harnessToggle(page: Page, key: string): FakeElement {
  const found = page.root.querySelector(`[data-focus="harness-${key}"]`);
  assert.ok(found !== null, `no control for ${key}`);
  return found;
}

/** Each harness the window lists: its key and its status icon's kind and mark, or undefined without one. */
function statusIcons(page: Page): [string, [string, string] | undefined][] {
  return harnessItems(page).map((each) => {
    const icons = each.all().filter((child) => child.has('harness-icon'));
    assert.ok(icons.length <= 1, 'a row draws one status icon at most');
    const icon = icons[0];
    return [each.dataset.harness as string, icon === undefined ? undefined : [icon.has('passed') ? 'passed' : icon.has('failed') ? 'failed' : 'neither', icon.textContent]];
  });
}

test('the window shows each harness enabled with its toggle on, whatever its check reports or while it runs', () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': true }));
  assert.ok(texts(page).includes('Checking the harnesses…'));
  const all: [string, string][] = [
    ['claude', 'on'],
    ['antigravity', 'on'],
    ['codex', 'on'],
    ['claude-desktop', 'on'],
  ];
  assert.deepStrictEqual(enabledRows(page), all, 'drawn while the check runs');
  page.send(CHECKED);
  assert.deepStrictEqual(enabledRows(page), all, 'a failed check changes no state');
  assert.deepStrictEqual(harnessRows(page)[2], ['codex', 'cli', ['Codex', "CLI not found: the runner's shell finds no codex command."]]);
  page.send({ type: 'harnessCheck', check: { state: 'failed', cause: 'python3: not found' } });
  assert.deepStrictEqual(enabledRows(page), all, 'drawn when the check could not run');
});

test("a harness's control posts the state it asks for and the view shows only the state the extension posts back", () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: true, antigravity: false, codex: true, 'claude-desktop': true }));
  assert.deepStrictEqual(enabledRows(page), [
    ['claude', 'on'],
    ['antigravity', 'off'],
    ['codex', 'on'],
    ['claude-desktop', 'on'],
  ]);
  assert.strictEqual(harnessToggle(page, 'codex').title, "Leave every variant with a line on Codex out of the mission pages' action lists");
  assert.strictEqual(harnessToggle(page, 'antigravity').title, 'List the variants with a line on Antigravity on the mission pages again');
  const count = page.posted.length;
  harnessToggle(page, 'codex').click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'setHarnessEnabled', harness: 'codex', enabled: false }]);
  assert.deepStrictEqual(enabledRows(page)[2], ['codex', 'on'], 'nothing changes until the extension posts it');
  page.send(harnessSettings({ claude: true, antigravity: false, codex: false }));
  assert.deepStrictEqual(enabledRows(page)[2], ['codex', 'off']);
  harnessToggle(page, 'antigravity').click();
  assert.deepStrictEqual(page.posted.slice(count + 1), [{ type: 'setHarnessEnabled', harness: 'antigravity', enabled: true }]);
});

test('harness settings that could not be read are named in the window, with no control drawn', () => {
  const page = loadSettings();
  page.send({ type: 'harnessSettings', settings: { state: 'failed', cause: 'The variant store /home/x/.gurita/variants.json is not JSON.' } });
  assert.ok(texts(page).includes('The harness settings could not be read.'));
  assert.ok(texts(page).includes('The variant store /home/x/.gurita/variants.json is not JSON.'));
  assert.deepStrictEqual(enabledRows(page), [
    ['claude', undefined],
    ['antigravity', undefined],
    ['codex', undefined],
    ['claude-desktop', undefined],
  ]);
});

test("Claude Desktop's row shows its one presence check, its version as information only, and keeps its enabled state and switch", () => {
  const page = loadSettings();
  page.send(CHECKED);
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': false }));
  assert.deepStrictEqual(harnessRows(page)[3], DESKTOP_ROW, 'listed fourth, after the three CLIs');
  assert.deepStrictEqual(enabledRows(page)[3], ['claude-desktop', 'off']);
  assert.strictEqual(harnessToggle(page, 'claude-desktop').title, 'List the variants with a line on Claude Desktop on the mission pages again');
  const count = page.posted.length;
  harnessToggle(page, 'claude-desktop').click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'setHarnessEnabled', harness: 'claude-desktop', enabled: true }]);

  const desktop = (application: Record<string, unknown>, failed?: string) =>
    page.send({ type: 'harnessCheck', check: { state: 'checked', harnesses: [...CHECKED.check.harnesses.slice(0, 3), { ...DESKTOP, application, ...(failed === undefined ? {} : { failed }) }] } });
  desktop({ bundle: '/Applications/Claude.app', version: '0.0.1' });
  assert.deepStrictEqual(harnessRows(page)[3], ['claude-desktop', undefined, ['Claude Desktop', 'Installed: Claude Desktop 0.0.1 at /Applications/Claude.app.']], 'any version passes');
  desktop({ bundle: '/Applications/Claude.app' });
  assert.deepStrictEqual(harnessRows(page)[3], ['claude-desktop', undefined, ['Claude Desktop', 'Installed: Claude Desktop at /Applications/Claude.app, its version not read.']]);
  desktop({ bundle: '/Applications/Claude.app' }, 'application');
  assert.deepStrictEqual(harnessRows(page)[3], ['claude-desktop', 'application', ['Claude Desktop', 'Application not found: no Claude Desktop at /Applications/Claude.app.']]);
  const row = settingsView(page)?.all().find((each) => each.tagName === 'li' && each.dataset.harness === 'claude-desktop');
  assert.ok(row?.has('failed'), 'a failed presence check is drawn on its row');
  assert.deepStrictEqual(enabledRows(page)[3], ['claude-desktop', 'off'], 'a failed presence check changes no state');
});

test('Claude Desktop gets no scopes, source, Install, or Update, installed or not', () => {
  const page = loadSettings();
  for (const outcome of [DESKTOP, { ...DESKTOP, failed: 'application', application: { bundle: '/Applications/Claude.app' } }]) {
    page.send({ type: 'workspace', folderOpen: true, desktopOffered: true });
    page.send({ type: 'harnessCheck', check: { state: 'checked', harnesses: [...CHECKED.check.harnesses.slice(0, 3), outcome] } });
    page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': true }));
    const row = settingsView(page)?.all().find((each) => each.tagName === 'li' && each.dataset.harness === 'claude-desktop');
    assert.ok(row !== undefined);
    assert.deepStrictEqual(
      row.all().filter((each) => each.tagName === 'button').map((each) => each.className),
      ['harness-switch'],
      'its enabled switch is its one control',
    );
    assert.deepStrictEqual(row.all().filter((each) => each.has('harness-scopes') || each.has('harness-source')), []);
  }
  assert.deepStrictEqual(updateControls(page).map(([harness]) => harness), ['antigravity'], 'a CLI keeps its Update control beside it');
});

test('a harness row carries a status icon for a passing and for a failing check, before its status text, and none while no result is posted', () => {
  const page = loadSettings();
  const none: [string, undefined][] = [
    ['claude', undefined],
    ['antigravity', undefined],
    ['codex', undefined],
    ['claude-desktop', undefined],
  ];
  assert.deepStrictEqual(statusIcons(page), none, 'none before a result is posted');
  page.send({ type: 'harnessCheck', check: { state: 'running' } });
  assert.deepStrictEqual(statusIcons(page), none, 'none while the check runs');
  page.send(CHECKED);
  assert.deepStrictEqual(statusIcons(page), [
    ['claude', ['passed', '✓']],
    ['antigravity', ['failed', '✗']],
    ['codex', ['failed', '✗']],
    ['claude-desktop', ['passed', '✓']],
  ]);
  for (const row of harnessItems(page)) {
    const main = row.children.find((child): child is FakeElement => child instanceof FakeElement && child.has('harness-main'));
    assert.ok(main !== undefined, `${row.dataset.harness} has its main part`);
    const elements = (holder: FakeElement) => holder.children.filter((child): child is FakeElement => child instanceof FakeElement);
    assert.deepStrictEqual(elements(main).slice(0, 2).map((each) => each.className), ['harness-name', 'harness-result'], "the check's result follows the name");
    const result = elements(elements(main)[1]);
    assert.deepStrictEqual(
      result.map((each) => each.className.split(' ')[0]),
      ['harness-icon', 'harness-status'],
      'the icon stands directly before the status text, the two kept together',
    );
    assert.strictEqual(result[0].getAttribute('aria-hidden'), 'true', 'the status text beside it says the same to assistive technology');
    assert.strictEqual(row.has('passed'), result[0].has('passed'), "the icon follows the row's own result");
  }
  page.send({ type: 'harnessCheck', check: { state: 'checked', harnesses: [...CHECKED.check.harnesses.slice(0, 3), { ...DESKTOP, failed: 'application', application: { bundle: '/Applications/Claude.app' } }] } });
  assert.deepStrictEqual(statusIcons(page)[3], ['claude-desktop', ['failed', '✗']], "Claude Desktop's failed presence check carries the failing icon");
  page.send({ type: 'harnessCheck', check: { state: 'failed', cause: 'python3: not found' } });
  assert.deepStrictEqual(statusIcons(page), none, 'none when the check could not run');

  const rules = stylesheetRules();
  const colour = (selector: string) => rules.filter((rule) => rule.selectors.includes(selector)).map((rule) => rule.declarations.get('color'));
  assert.deepStrictEqual(colour('.harness-list .harness-icon.passed'), ['var(--vscode-testing-iconPassed, var(--vscode-charts-green))'], 'the passing icon takes the passed colour');
  assert.deepStrictEqual(colour('.harness-list .harness-icon.failed'), ['var(--vscode-errorForeground)'], 'the failing icon takes the error colour');
});

test('a harness row shows its enabled state as one toggle, a switch with no text, in place of the Enabled or Disabled text and its Disable or Enable button', () => {
  const page = loadSettings();
  page.send(CHECKED);
  page.send(harnessSettings({ claude: true, antigravity: false, codex: true, 'claude-desktop': true }));
  const names: Record<string, string> = { claude: 'Claude Code', antigravity: 'Antigravity', codex: 'Codex', 'claude-desktop': 'Claude Desktop' };
  for (const row of harnessItems(page)) {
    const key = row.dataset.harness as string;
    const toggle = harnessToggle(page, key);
    assert.strictEqual(toggle.tagName, 'button');
    assert.ok(toggle.has('harness-switch'));
    assert.strictEqual(toggle.getAttribute('role'), 'switch');
    assert.strictEqual(toggle.getAttribute('aria-checked'), key === 'antigravity' ? 'false' : 'true');
    assert.strictEqual(toggle.getAttribute('aria-label'), names[key], 'the toggle is named by its harness');
    assert.strictEqual(toggle.textContent, '', 'the toggle carries no text of its own');
    assert.deepStrictEqual(toggle.children, [], 'nor anything drawn inside it');
    assert.strictEqual(toggle.dataset.harness, key);
    assert.strictEqual(toggle.getAttribute('aria-pressed'), undefined, 'a switch, not a pressed button');
  }
  assert.deepStrictEqual(
    texts(page).filter((text) => ['Enabled', 'Disabled', 'Enable', 'Disable'].includes(text)),
    [],
    'neither the state as text nor a Disable or Enable button is drawn',
  );
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('harness-state') || each.has('harness-enabled')), []);

  const rules = stylesheetRules();
  const on = rules.filter((rule) => rule.selectors.includes('.harness-list button.harness-switch[aria-checked="true"]'));
  assert.strictEqual(on.length, 1, 'one rule draws the toggle on');
  assert.strictEqual(on[0].declarations.get('background'), 'var(--vscode-button-background)');
  const knob = (selector: string) => rules.filter((rule) => rule.selectors.includes(selector)).map((rule) => rule.declarations.get('left'));
  assert.deepStrictEqual(knob('.harness-list button.harness-switch::after'), ['0.15em'], 'the knob stands at the left while off');
  assert.deepStrictEqual(knob('.harness-list button.harness-switch[aria-checked="true"]::after'), ['calc(100% - 1.05em)'], 'and at the right while on, so the state reads without colour');
});

test('no harness row wraps its toggle onto a second line: the toggle stands beside the main part, which alone wraps, a source beneath both', () => {
  const page = loadSettings();
  page.send({ type: 'workspace', folderOpen: true, desktopOffered: true });
  const other = { found: 'the directory /work/gurita', repository: 'uHappyLogic/gurita-codex', commands: ['remove', 'add'] };
  sendOutcomes(page, { installed: '2.0.0', scopes: ['project', 'user'] }, { failed: 'version', installed: '1.9.0' }, { installed: '2.0.0', source: other });
  page.send(harnessSettings({ claude: true, antigravity: false, codex: true, 'claude-desktop': true }));
  const parts = (holder: FakeElement) => holder.children.filter((child): child is FakeElement => child instanceof FakeElement).map((child) => child.className.split(' ')[0]);
  const rows = harnessItems(page);
  assert.deepStrictEqual(
    rows.map((row) => [row.dataset.harness, parts(row)]),
    [
      ['claude', ['harness-main', 'harness-switch']],
      ['antigravity', ['harness-main', 'harness-switch']],
      ['codex', ['harness-main', 'harness-switch', 'harness-source']],
      ['claude-desktop', ['harness-main', 'harness-switch']],
    ],
    "each row is its main part, then its toggle, then its source when it has one",
  );
  const mains = rows.map((row) => row.children[0] as FakeElement);
  assert.deepStrictEqual(parts(mains[0]), ['harness-name', 'harness-result', 'harness-scopes', 'harness-actions'], 'everything else of the row stands in its main part');
  assert.deepStrictEqual(parts(mains[1]), ['harness-name', 'harness-result', 'harness-actions']);
  assert.deepStrictEqual(parts(mains[2]), ['harness-name', 'harness-result'], 'no actions part is drawn without a control');
  assert.deepStrictEqual(
    mains.slice(0, 2).map((main) => (main.children[main.children.length - 1] as FakeElement).all().filter((each) => each.tagName === 'button').map((each) => each.textContent)),
    [['Install at another scope…', 'Update'], ['Update']],
    'the Install and Update controls stand together in the actions part',
  );

  const rules = stylesheetRules();
  const rule = (selector: string) => {
    const found = rules.filter((each) => each.selectors.includes(selector));
    assert.strictEqual(found.length, 1, `one rule for ${selector}`);
    return found[0].declarations;
  };
  assert.strictEqual(rule('.harness-list li').get('display'), 'flex');
  assert.strictEqual(rule('.harness-list li').get('flex-wrap'), 'wrap', 'the row wraps only for what asks for a line of its own, the source');
  assert.strictEqual(rule('.harness-list .harness-main').get('flex'), '1 1 0', 'the main part takes the width the toggle leaves, from a base of none');
  assert.strictEqual(rule('.harness-list .harness-main').get('min-width'), '0', 'and shrinks to any width, so the toggle always fits beside it');
  assert.strictEqual(rule('.harness-list .harness-main').get('flex-wrap'), 'wrap', 'wrapping inside itself');
  assert.strictEqual(rule('.harness-list button.harness-switch').get('flex'), 'none', 'the toggle keeps its own width');
  assert.strictEqual(rule('.harness-list .harness-actions').get('margin-left'), 'auto', 'the controls stand at the right of the main part');
});

test("Claude Code's install control reads Install at another scope… beside Update, with the hover text and the scope pick unchanged, and Install where it stands alone, as on Antigravity and Codex", () => {
  const page = loadSettings();
  page.send({ type: 'workspace', folderOpen: true, desktopOffered: true });
  const wording = (key: string) => installControl(page, key).textContent;

  sendOutcomes(page, { installed: '2.0.0', scopes: ['user'] }, { failed: 'plugin' }, { failed: 'plugin' });
  assert.deepStrictEqual(updateControls(page).map(([harness]) => harness), ['claude'], 'Claude Code holding a copy is offered Update');
  assert.strictEqual(wording('claude'), 'Install at another scope…', 'beside Update the control says what it does');
  assert.strictEqual(
    installControl(page, 'claude').title,
    'Install the Gurita plugin on Claude Code from the latest published release at the scope you pick of project and local',
    'its hover text names the free scopes',
  );
  assert.deepStrictEqual(postedInstallScopes(page), ['project', 'local'], 'and a click posts the same scopes for the pick');
  assert.ok(installControl(page, 'claude').has('action'), 'drawn as the push button it was');
  assert.strictEqual(wording('antigravity'), 'Install', 'Antigravity holding no copy reads Install');
  assert.strictEqual(wording('codex'), 'Install', 'and so does Codex');

  sendOutcomes(page, { failed: 'version', installed: '1.9.0', scopes: ['local'] }, { installed: '2.0.0' }, { installed: '2.0.0' });
  assert.strictEqual(wording('claude'), 'Install at another scope…', 'beside Update whatever the version check gave');
  assert.strictEqual(installControl(page, 'claude').title, 'Install the Gurita plugin on Claude Code from the latest published release at the scope you pick of user and project');

  sendOutcomes(page, { installed: '2.0.0', scopes: ['project', 'user'] }, { installed: '2.0.0' }, { installed: '2.0.0' });
  assert.strictEqual(wording('claude'), 'Install at another scope…');
  assert.strictEqual(installControl(page, 'claude').title, 'Install the Gurita plugin on Claude Code from the latest published release at local scope', 'one free scope is named alone');

  sendOutcomes(page, { failed: 'plugin' }, { installed: '2.0.0' }, { installed: '2.0.0' });
  assert.deepStrictEqual(updateControls(page).map(([harness]) => harness), ['antigravity', 'codex']);
  assert.strictEqual(wording('claude'), 'Install', 'with no copy at any scope the control stands alone and reads Install');
  assert.strictEqual(
    installControl(page, 'claude').title,
    'Install the Gurita plugin on Claude Code from the latest published release at the scope you pick of user, project and local',
  );

  sendOutcomes(page, { failed: 'plugin', scopes: ['project'], disabled: true }, { failed: 'cli' }, { failed: 'cli' });
  assert.deepStrictEqual(updateControls(page), [], 'a disabled copy is offered no Update');
  assert.strictEqual(wording('claude'), 'Install', 'so the control beside no Update reads Install');
  assert.ok(!texts(page).includes('Install at another scope…'));
});

/** Each harness's lists as the extension posts them. */
function harnessListsMessage(lists: Record<string, { models: string[]; efforts: string[] }>): unknown {
  return { type: 'harnessLists', lists: { state: 'read', lists } };
}

const LISTS = {
  claude: { models: ['fable', 'opus'], efforts: ['xhigh', 'high'] },
  antigravity: { models: ['gemini-4-argon'], efforts: [] },
  codex: { models: ['gpt-5.5'], efforts: ['high', 'medium'] },
};

/** Each harness's lists the window draws: its key, then each list's kind and its entries, in order. */
function listRows(page: Page): [string, [string, string[]][]][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('harness-lists'))
    .map((each) => [
      each.dataset.harness as string,
      each
        .all()
        .filter((row) => row.has('value-list'))
        .map((row): [string, string[]] => [row.dataset.kind as string, row.all().filter((item) => item.has('value')).map((item) => item.dataset.value as string)]),
    ]);
}

/** The control in the window whose focus key is `key`. */
function focused(page: Page, key: string): FakeElement {
  const found = page.root.querySelector(`[data-focus="${key}"]`);
  assert.ok(found !== null, `no control ${key}`);
  return found;
}

test("the window draws each harness's model list and effort list, Codex's included, each entry with a remove control and each list with an add control", () => {
  const page = loadSettings();
  assert.ok(texts(page).includes('Models and efforts'));
  assert.deepStrictEqual(listRows(page), [], 'nothing is drawn before the extension posts the lists');
  page.send(harnessListsMessage(LISTS));
  assert.deepStrictEqual(listRows(page), [
    ['claude', [['model', ['fable', 'opus']], ['effort', ['xhigh', 'high']]]],
    ['antigravity', [['model', ['gemini-4-argon']], ['effort', []]]],
    ['codex', [['model', ['gpt-5.5']], ['effort', ['high', 'medium']]]],
  ]);
  assert.ok(texts(page).includes('No entry'), 'an empty list says so');
  for (const key of [
    'add-model-claude',
    'add-effort-claude',
    'add-model-antigravity',
    'add-effort-antigravity',
    'add-model-codex',
    'add-effort-codex',
    'remove-effort-claude-high',
    'remove-effort-codex-medium',
  ]) {
    focused(page, key);
  }
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(
    view.all().filter((each) => ['input', 'textarea'].includes(each.tagName) && !each.has('variant-filter')),
    [],
    'nothing is typed on the page but the filter box',
  );
});

test('each model and effort is drawn as a chip with a small remove control, and each list has one add control after its chips', () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  const view = settingsView(page);
  assert.ok(view !== undefined);
  const rows = view.all().filter((each) => each.has('value-list'));
  assert.strictEqual(rows.length, 6, 'two lists for each of the three harnesses');
  for (const row of rows) {
    const chips = row.all().filter((each) => each.has('value'));
    for (const chip of chips) {
      assert.strictEqual(chip.tagName, 'li');
      assert.ok(chip.has('chip'), `${chip.dataset.value} is drawn as a chip`);
      const value = chip.dataset.value as string;
      const controls = chip.all().filter((each) => each.tagName === 'button');
      assert.strictEqual(controls.length, 1, 'a chip holds one control');
      const [remove] = controls;
      assert.ok(remove.has('chip-remove'), 'the chip holds its small remove control');
      assert.strictEqual(remove.textContent, '×');
      assert.strictEqual(remove.getAttribute('aria-label'), `Remove ${value}`);
      assert.ok(!['recipe', 'action', 'control'].some((kind) => remove.has(kind)), 'the remove control is no full-size push button');
      assert.ok(chip.all().some((each) => each.has('value-name') && each.textContent === value), 'the chip shows its value');
    }
    const adds = row.all().filter((each) => each.tagName === 'button' && !each.has('chip-remove'));
    assert.deepStrictEqual(
      adds.map((each) => each.textContent),
      [row.dataset.kind === 'model' ? 'Add model' : 'Add effort'],
      'one add control per list',
    );
    assert.strictEqual(row.children[row.children.length - 1], adds[0], 'the add control follows the chips');
  }
  assert.ok(!buttons(page).some((each) => each.textContent === 'Remove'), 'no full-size Remove button stands beside any value');
  const rules = stylesheetRules();
  assert.ok(rules.some((rule) => rule.selectors.includes('.value-list li.chip') && rule.declarations.has('border-radius')), 'a chip is drawn rounded');
  assert.ok(rules.some((rule) => rule.selectors.includes('.value-list button.chip-remove') && rule.declarations.has('background')), 'the remove control has a look of its own');
});

test('an add or remove control posts its edit and the lists change only when the extension posts them again', () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  const count = page.posted.length;
  focused(page, 'add-model-codex').click();
  focused(page, 'add-effort-antigravity').click();
  focused(page, 'remove-model-claude-opus').click();
  focused(page, 'add-effort-codex').click();
  focused(page, 'remove-effort-codex-high').click();
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'addHarnessValue', harness: 'codex', kind: 'model' },
    { type: 'addHarnessValue', harness: 'antigravity', kind: 'effort' },
    { type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'opus' },
    { type: 'addHarnessValue', harness: 'codex', kind: 'effort' },
    { type: 'removeHarnessValue', harness: 'codex', kind: 'effort', value: 'high' },
  ]);
  assert.deepStrictEqual(listRows(page)[0], ['claude', [['model', ['fable', 'opus']], ['effort', ['xhigh', 'high']]]], 'nothing changes until the extension posts it');
  page.send(harnessListsMessage({ ...LISTS, claude: { models: ['fable', 'haiku'], efforts: ['xhigh', 'high'] } }));
  assert.deepStrictEqual(listRows(page)[0], ['claude', [['model', ['fable', 'haiku']], ['effort', ['xhigh', 'high']]]]);
});

test('lists that could not be read are named in the window, with no list drawn', () => {
  const page = loadSettings();
  page.send({ type: 'harnessLists', lists: { state: 'failed', cause: 'The variant store /home/x/.gurita/variants.json is not JSON.' } });
  assert.ok(texts(page).includes('The model and effort lists could not be read.'));
  assert.ok(texts(page).includes('The variant store /home/x/.gurita/variants.json is not JSON.'));
  assert.deepStrictEqual(listRows(page), []);
});

/** Each models and efforts block the window draws: its key, whether it is dimmed, the causes it names, and its one cannot-run line. */
function dimmedBlocks(page: Page): [string, boolean, string | undefined, string[]][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('harness-lists'))
    .map((each) => [
      each.dataset.harness as string,
      each.has('dimmed'),
      each.dataset.cannotRun,
      each.all().filter((line) => line.has('harness-cannot-run')).map((line) => line.textContent),
    ]);
}

/** The models and efforts block of the harness `key`. */
function listBlock(page: Page, key: string): FakeElement {
  const found = page.root.all().find((each) => each.has('harness-lists') && each.dataset.harness === key);
  assert.ok(found !== undefined, `no block ${key}`);
  return found;
}

test('the models and efforts block of a harness whose CLI the check did not find is dimmed, its one line saying so', () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true }));
  page.send(harnessListsMessage(LISTS));
  sendOutcomes(page, { installed: '2.0.0' }, { failed: 'version', installed: '1.9.0' }, { failed: 'cli' });
  assert.deepStrictEqual(dimmedBlocks(page), [
    ['claude', false, undefined, []],
    ['antigravity', false, undefined, []],
    ['codex', true, 'cli', ["Cannot run: CLI not found, the runner's shell finds no codex command."]],
  ]);
  const block = listBlock(page, 'codex');
  assert.strictEqual(block.children[1].textContent, "Cannot run: CLI not found, the runner's shell finds no codex command.", 'the line stands beneath the name');
});

test("the models and efforts block of a harness the user disabled is dimmed, its one line saying so, both causes named when both hold", () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  page.send(harnessSettings({ claude: false, antigravity: true, codex: true }));
  assert.deepStrictEqual(dimmedBlocks(page), [
    ['claude', true, 'disabled', ['Cannot run: disabled under Harnesses.']],
    ['antigravity', false, undefined, []],
    ['codex', false, undefined, []],
  ], 'before any check is posted, the disabled harness alone is dimmed');
  sendOutcomes(page, { installed: '2.0.0' }, { installed: '2.0.0' }, { failed: 'cli' });
  page.send(harnessSettings({ claude: false, antigravity: true, codex: false }));
  assert.deepStrictEqual(dimmedBlocks(page), [
    ['claude', true, 'disabled', ['Cannot run: disabled under Harnesses.']],
    ['antigravity', false, undefined, []],
    ['codex', true, 'disabled cli', ["Cannot run: disabled under Harnesses, and CLI not found, the runner's shell finds no codex command."]],
  ]);
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true }));
  sendOutcomes(page, { installed: '2.0.0' }, { installed: '2.0.0' }, { installed: '2.0.0' });
  assert.deepStrictEqual(
    dimmedBlocks(page).map(([key, dimmed]) => [key, dimmed]),
    [['claude', false], ['antigravity', false], ['codex', false]],
    'enabling the harness and a check finding its CLI take the dimming away',
  );
});

test('a failing plugin check dims no models and efforts block, a copy not installed, disabled, unreadable, or outdated alike', () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true }));
  page.send(harnessListsMessage(LISTS));
  for (const [claude, antigravity, codex] of [
    [{ failed: 'plugin' }, { failed: 'plugin', disabled: true }, { failed: 'version', installed: '1.9.0' }],
    [{ failed: 'plugin', scopes: ['user'], disabled: true }, { failed: 'plugin', detail: 'the plugin listing could not be read' }, { failed: 'plugin' }],
  ]) {
    sendOutcomes(page, claude, antigravity, codex);
    assert.deepStrictEqual(dimmedBlocks(page), [
      ['claude', false, undefined, []],
      ['antigravity', false, undefined, []],
      ['codex', false, undefined, []],
    ]);
  }
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(view.all().filter((each) => each.has('dimmed')), [], 'nothing on the window is dimmed');
});

test('a dimmed block dims only its labels and values, its remove and add controls at full strength and working', () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  page.send(harnessSettings({ claude: false, antigravity: true, codex: true }));
  const block = listBlock(page, 'claude');
  for (const control of block.all().filter((each) => each.tagName === 'button')) {
    assert.strictEqual(control.disabled, false, `${control.textContent} stays enabled`);
  }
  const count = page.posted.length;
  focused(page, 'remove-model-claude-opus').click();
  focused(page, 'add-effort-claude').click();
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'removeHarnessValue', harness: 'claude', kind: 'model', value: 'opus' },
    { type: 'addHarnessValue', harness: 'claude', kind: 'effort' },
  ]);
  const rules = stylesheetRules();
  const dimming = rules.filter((rule) => rule.selectors.some((selector) => selector.includes('.harness-lists.dimmed')));
  const dimmed = dimming.flatMap((rule) => rule.selectors);
  for (const selector of ['.harness-lists.dimmed h5', '.harness-lists.dimmed .value-label', '.harness-lists.dimmed .value-name']) {
    assert.ok(dimmed.includes(selector), `${selector} is dimmed`);
  }
  assert.ok(dimming.every((rule) => rule.declarations.has('opacity')), 'the dimming is an opacity');
  assert.ok(
    !dimmed.some(
      (selector) =>
        ['button', 'chip-remove', '.action', 'harness-cannot-run'].some((part) => selector.includes(part)) ||
        ['.harness-lists.dimmed', 'li.chip', '.value-list', 'ul'].some((whole) => selector === whole || selector.endsWith(` ${whole}`)),
    ),
    'no dimming rule reaches a control, a whole chip, the whole block, or the line saying why',
  );
});

/** The default task assignment as the extension posts it. */
function defaultMessage(assignment: { harness: string; model: string; effort: string; set: boolean }): unknown {
  return { type: 'defaultAssignment', assignment: { state: 'read', ...assignment } };
}

/** The default task assignment's dropdowns the window draws: each one's kind, its options' labels, the option it stands on, and whether it is disabled. */
function defaultDropdowns(page: Page): [string, string[], string | undefined, boolean][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('default-assignment'))
    .flatMap((part) => part.all().filter((each) => each.tagName === 'select'))
    .map((select) => {
      const options = select.children.filter((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'option');
      return [select.dataset.kind as string, options.map((option) => option.textContent), options.find((option) => option.selected)?.value, select.disabled];
    });
}

/** The notes the default task assignment's part draws above its dropdowns. */
function defaultNotes(page: Page): string[] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('default-assignment'))
    .flatMap((part) => part.all().filter((each) => each.tagName === 'p').map((each) => each.textContent));
}

const DEFAULT_LINE = 'The harness, model, and effort a task runs under when nothing else assigns it, kept for all your projects.';
const SHIPPED_DEFAULT_LINE = 'The default the extension ships stands until you pick another.';

test('the window draws the default task assignment as its harness, model, and effort dropdowns, the shipped one marked while it stands, the harness offering the enabled CLIs alone and never Claude Desktop', () => {
  const page = loadSettings();
  assert.ok(texts(page).includes('Default task assignment'), 'the part stands under its heading');
  assert.deepStrictEqual(defaultDropdowns(page), [], 'nothing is drawn before the extension posts the default');
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(defaultMessage({ harness: 'claude', model: 'opus', effort: 'high', set: false }));
  assert.deepStrictEqual(defaultNotes(page), [DEFAULT_LINE, SHIPPED_DEFAULT_LINE], 'the shipped default is marked as standing');
  assert.deepStrictEqual(defaultDropdowns(page), [
    ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false],
    ['model', ['fable', 'opus'], 'opus', false],
    ['effort', ['xhigh', 'high'], 'high', false],
  ], "Claude Desktop, offered and enabled in this window, is not offered; the model and effort follow Claude Code's lists");
  const labels = settingsView(page)?.all().filter((each) => each.has('assignment-label')).map((each) => each.textContent);
  assert.deepStrictEqual(labels, ['Harness', 'Model', 'Effort']);

  page.send(defaultMessage({ harness: 'codex', model: 'gpt-5.5', effort: 'medium', set: true }));
  assert.deepStrictEqual(defaultNotes(page), [DEFAULT_LINE], 'a default the person set carries no shipped mark');
  assert.deepStrictEqual(defaultDropdowns(page), [
    ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'codex', false],
    ['model', ['gpt-5.5'], 'gpt-5.5', false],
    ['effort', ['high', 'medium'], 'medium', false],
  ], "the model and effort dropdowns offer the default harness's lists");

  page.send(harnessSettings({ claude: true, antigravity: false, codex: true, 'claude-desktop': true }));
  assert.deepStrictEqual(defaultDropdowns(page)[0], ['harness', ['Claude Code', 'Codex'], 'codex', false], 'a disabled harness leaves the harness dropdown');
  page.send(defaultMessage({ harness: 'claude', model: 'haiku', effort: 'max', set: true }));
  assert.deepStrictEqual(defaultDropdowns(page).slice(1), [
    ['model', ['haiku', 'fable', 'opus'], 'haiku', false],
    ['effort', ['max', 'xhigh', 'high'], 'max', false],
  ], "a value the harness's list lacks is offered as the default carries it");
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(
    view.all().filter((each) => ['input', 'textarea'].includes(each.tagName) && !each.has('variant-filter')),
    [],
    'nothing is typed on the page but the filter box',
  );
});

test('outside a local macOS window the default task assignment offers the same enabled CLIs, Claude Desktop never among them', () => {
  const page = loadSettings(false);
  page.send({ type: 'workspace', folderOpen: true, desktopOffered: false });
  page.send(harnessSettings({ claude: true, antigravity: true, codex: false, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(defaultMessage({ harness: 'antigravity', model: 'gemini-4-argon', effort: 'high', set: true }));
  assert.deepStrictEqual(defaultDropdowns(page), [
    ['harness', ['Claude Code', 'Antigravity'], 'antigravity', false],
    ['model', ['gemini-4-argon'], 'gemini-4-argon', false],
    ['effort', ['high'], 'high', false],
  ]);
});

test('a pick in a default dropdown posts its kind and value, a pick of the value standing posts nothing, and the default changes only when the extension posts it again', () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(defaultMessage({ harness: 'claude', model: 'opus', effort: 'high', set: false }));
  const count = page.posted.length;
  focused(page, 'default-harness').change('claude');
  focused(page, 'default-harness').change('codex');
  focused(page, 'default-harness').change('claude-desktop');
  focused(page, 'default-model').change('fable');
  focused(page, 'default-model').change('opus');
  focused(page, 'default-model').change('gpt-5.5');
  focused(page, 'default-effort').change('xhigh');
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'pickDefaultAssignment', kind: 'harness', value: 'codex' },
    { type: 'pickDefaultAssignment', kind: 'model', value: 'fable' },
    { type: 'pickDefaultAssignment', kind: 'effort', value: 'xhigh' },
  ], 'the value standing and a value the dropdown does not offer post nothing');
  assert.deepStrictEqual(defaultDropdowns(page)[0], ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false], 'nothing changes until the extension posts it');
  page.send(defaultMessage({ harness: 'codex', model: 'gpt-5.5', effort: 'high', set: true }));
  assert.deepStrictEqual(defaultDropdowns(page)[0][2], 'codex');
});

test("a default on a disabled harness stands in its dropdown with the model and effort dropdowns disabled, and a default that could not be read is named with its cause", () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: false, antigravity: true, codex: true, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(defaultMessage({ harness: 'claude', model: 'opus', effort: 'high', set: false }));
  assert.deepStrictEqual(defaultNotes(page), [DEFAULT_LINE, SHIPPED_DEFAULT_LINE, 'Claude Code is disabled: pick an enabled harness to change the model or effort.']);
  assert.deepStrictEqual(defaultDropdowns(page), [
    ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false],
    ['model', ['fable', 'opus'], 'opus', true],
    ['effort', ['xhigh', 'high'], 'high', true],
  ], 'the disabled harness the default stands on is drawn in its dropdown alone, its model and effort not picked');
  const count = page.posted.length;
  focused(page, 'default-harness').change('antigravity');
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'pickDefaultAssignment', kind: 'harness', value: 'antigravity' }], 'an enabled harness can still be picked');

  page.send({ type: 'defaultAssignment', assignment: { state: 'failed', cause: 'The variant store /home/x/.gurita/variants.json is not JSON.' } });
  assert.ok(texts(page).includes('The default task assignment could not be read.'));
  assert.ok(texts(page).includes('The variant store /home/x/.gurita/variants.json is not JSON.'));
  assert.deepStrictEqual(defaultDropdowns(page), [], 'no dropdown is drawn');
});

type RunValues = { harness: string; model: string; effort: string; source: string } | { cause: string };

/** The values of the three runs as the extension posts them, the assigning run's first, the training run on the shipped default unless given. */
function runsMessage(assign: RunValues, guideline: RunValues, training: RunValues = { harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' }): unknown {
  const read = (run: string, values: Record<string, string>) => ('cause' in values ? { run, state: 'failed', ...values } : { run, state: 'read', ...values });
  return { type: 'runAssignments', runs: [read('assign', assign), read('guideline', guideline), read('training', training)] };
}

/** Each run's block the window draws: its key, its name, and its dropdowns, each one's kind, its options' labels, the option it stands on, and whether it is disabled. */
function runBlocks(page: Page): [string, string, [string, string[], string | undefined, boolean][]][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('run-assignment'))
    .map((block) => [
      block.dataset.run as string,
      block.all().find((each) => each.tagName === 'h5')?.textContent ?? '',
      block
        .all()
        .filter((each) => each.tagName === 'select')
        .map((select): [string, string[], string | undefined, boolean] => {
          const options = select.children.filter((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'option');
          return [select.dataset.kind as string, options.map((option) => option.textContent), options.find((option) => option.selected)?.value, select.disabled];
        }),
    ]);
}

/** The notes the block of the run `run` draws beneath its name. */
function runNotes(page: Page, run: string): string[] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('run-assignment') && each.dataset.run === run)
    .flatMap((block) => block.all().filter((each) => each.tagName === 'p').map((each) => each.textContent));
}

const RUNS_LINE = 'The harness, model, and effort each run the extension owns starts under, kept for all your projects.';
const ASSIGN_LINE = "The run that assigns a mission's remaining tasks a harness, a model, and an effort.";
const GUIDELINE_LINE = 'The run that writes or updates task_assignment_guideline.md in the project root.';
const TRAINING_LINE = 'The run that trains answer_decision_principles.md in the project root from the missions finished since its last training.';
const FOLLOWS_DEFAULT_LINE = 'Runs under your default task assignment until you pick its own values.';
const FOLLOWS_SHIPPED_LINE = 'Runs under the default the extension ships until you set your default or pick its own values.';

test("the window draws each of the three runs the extension owns with its harness, model, and effort dropdowns, a run following the default marked, the harness offering the enabled CLIs alone and never Claude Desktop", () => {
  const page = loadSettings();
  assert.ok(texts(page).includes('Auto-assign and guideline runs'), 'the part stands under its heading');
  assert.deepStrictEqual(runBlocks(page), [], 'nothing is drawn before the extension posts the runs');
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(runsMessage(
    { harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
    { harness: 'claude', model: 'opus', effort: 'high', source: 'default' },
    { harness: 'claude', model: 'opus', effort: 'high', source: 'default' },
  ));
  assert.ok(texts(page).includes(RUNS_LINE));
  assert.deepStrictEqual(runNotes(page, 'training'), [TRAINING_LINE, FOLLOWS_DEFAULT_LINE], 'the training run on the default says so');
  assert.deepStrictEqual(runNotes(page, 'assign'), [ASSIGN_LINE, FOLLOWS_SHIPPED_LINE], 'a run on the shipped default says so');
  assert.deepStrictEqual(runNotes(page, 'guideline'), [GUIDELINE_LINE, FOLLOWS_DEFAULT_LINE], "a run on the person's default says so");
  assert.deepStrictEqual(runBlocks(page), [
    ['assign', 'Auto-assign', [
      ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false],
      ['model', ['fable', 'opus'], 'opus', false],
      ['effort', ['xhigh', 'high'], 'high', false],
    ]],
    ['guideline', 'Assignment guideline', [
      ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false],
      ['model', ['fable', 'opus'], 'opus', false],
      ['effort', ['xhigh', 'high'], 'high', false],
    ]],
    ['training', 'Principle training', [
      ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false],
      ['model', ['fable', 'opus'], 'opus', false],
      ['effort', ['xhigh', 'high'], 'high', false],
    ]],
  ], "Claude Desktop, offered and enabled in this window, is offered to no run; the model and effort follow Claude Code's lists");
  const labels = settingsView(page)?.all().filter((each) => each.has('run-assignment')).flatMap((block) => block.all().filter((each) => each.has('assignment-label')).map((each) => each.textContent));
  assert.deepStrictEqual(labels, ['Harness', 'Model', 'Effort', 'Harness', 'Model', 'Effort', 'Harness', 'Model', 'Effort']);

  page.send(runsMessage(
    { harness: 'codex', model: 'gpt-5.5', effort: 'medium', source: 'run' },
    { harness: 'claude', model: 'haiku', effort: 'max', source: 'run' },
    { harness: 'antigravity', model: 'gemini-4-argon', effort: 'high', source: 'run' },
  ));
  assert.deepStrictEqual(runNotes(page, 'assign'), [ASSIGN_LINE], 'a run whose values are set follows no default');
  assert.deepStrictEqual(runNotes(page, 'guideline'), [GUIDELINE_LINE]);
  assert.deepStrictEqual(runNotes(page, 'training'), [TRAINING_LINE]);
  assert.deepStrictEqual(runBlocks(page).map(([run, , dropdowns]) => [run, dropdowns]), [
    ['assign', [
      ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'codex', false],
      ['model', ['gpt-5.5'], 'gpt-5.5', false],
      ['effort', ['high', 'medium'], 'medium', false],
    ]],
    ['guideline', [
      ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false],
      ['model', ['haiku', 'fable', 'opus'], 'haiku', false],
      ['effort', ['max', 'xhigh', 'high'], 'max', false],
    ]],
    ['training', [
      ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'antigravity', false],
      ['model', ['gemini-4-argon'], 'gemini-4-argon', false],
      ['effort', ['high'], 'high', false],
    ]],
  ], "each run's model and effort dropdowns offer its own harness's lists, a value the list lacks offered as the run carries it");
  page.send(harnessSettings({ claude: true, antigravity: false, codex: true, 'claude-desktop': true }));
  assert.deepStrictEqual(runBlocks(page).map(([, , dropdowns]) => dropdowns[0]), [
    ['harness', ['Claude Code', 'Codex'], 'codex', false],
    ['harness', ['Claude Code', 'Codex'], 'claude', false],
    ['harness', ['Antigravity', 'Claude Code', 'Codex'], 'antigravity', false],
  ], 'a disabled harness leaves every harness dropdown, a run standing on it still drawn on it alone');
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(
    view.all().filter((each) => ['input', 'textarea'].includes(each.tagName) && !each.has('variant-filter')),
    [],
    'nothing is typed on the page but the filter box',
  );
});

test('outside a local macOS window the three runs offer the same enabled CLIs, Claude Desktop never among them', () => {
  const page = loadSettings(false);
  page.send({ type: 'workspace', folderOpen: true, desktopOffered: false });
  page.send(harnessSettings({ claude: true, antigravity: true, codex: false, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(runsMessage(
    { harness: 'antigravity', model: 'gemini-4-argon', effort: 'high', source: 'default' },
    { harness: 'claude', model: 'fable', effort: 'xhigh', source: 'run' },
  ));
  assert.deepStrictEqual(runBlocks(page).map(([run, , dropdowns]) => [run, dropdowns[0]]), [
    ['assign', ['harness', ['Claude Code', 'Antigravity'], 'antigravity', false]],
    ['guideline', ['harness', ['Claude Code', 'Antigravity'], 'claude', false]],
    ['training', ['harness', ['Claude Code', 'Antigravity'], 'claude', false]],
  ]);
});

test("a pick in a run's dropdown posts the run, its kind, and its value, a pick of the value standing posts nothing, and the run changes only when the extension posts it again", () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(runsMessage(
    { harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
  ));
  const count = page.posted.length;
  focused(page, 'run-assign-harness').change('claude');
  focused(page, 'run-assign-harness').change('codex');
  focused(page, 'run-assign-harness').change('claude-desktop');
  focused(page, 'run-assign-model').change('fable');
  focused(page, 'run-assign-model').change('gpt-5.5');
  focused(page, 'run-guideline-harness').change('antigravity');
  focused(page, 'run-guideline-model').change('gpt-5.5');
  focused(page, 'run-guideline-effort').change('medium');
  focused(page, 'run-guideline-effort').change('xhigh');
  focused(page, 'run-training-harness').change('claude-desktop');
  focused(page, 'run-training-effort').change('xhigh');
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'pickRunAssignment', run: 'assign', kind: 'harness', value: 'codex' },
    { type: 'pickRunAssignment', run: 'assign', kind: 'model', value: 'fable' },
    { type: 'pickRunAssignment', run: 'guideline', kind: 'harness', value: 'antigravity' },
    { type: 'pickRunAssignment', run: 'guideline', kind: 'effort', value: 'medium' },
    { type: 'pickRunAssignment', run: 'training', kind: 'effort', value: 'xhigh' },
  ], 'the value standing, Claude Desktop, and a value the dropdown does not offer post nothing');
  assert.deepStrictEqual(runBlocks(page)[0][2][0], ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false], 'nothing changes until the extension posts it');
  page.send(runsMessage(
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
  ));
  assert.strictEqual(runBlocks(page)[0][2][0][2], 'codex');
});

test("a run on a disabled harness stands in its dropdown with the model and effort dropdowns disabled, and a run whose values could not be read is named with its cause, the other drawn as it reads", () => {
  const page = loadSettings();
  page.send(harnessSettings({ claude: false, antigravity: true, codex: true, 'claude-desktop': true }));
  page.send(harnessListsMessage(LISTS));
  page.send(runsMessage(
    { harness: 'claude', model: 'opus', effort: 'high', source: 'default' },
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
  ));
  assert.deepStrictEqual(runNotes(page, 'assign'), [ASSIGN_LINE, FOLLOWS_DEFAULT_LINE, 'Claude Code is disabled: pick an enabled harness to change the model or effort.']);
  assert.deepStrictEqual(runBlocks(page)[0][2], [
    ['harness', ['Claude Code', 'Antigravity', 'Codex'], 'claude', false],
    ['model', ['fable', 'opus'], 'opus', true],
    ['effort', ['xhigh', 'high'], 'high', true],
  ], 'the disabled harness the run stands on is drawn in its dropdown alone, its model and effort not picked');
  assert.deepStrictEqual(runBlocks(page)[1][2].map(([, , , disabled]) => disabled), [false, false, false], 'the other run, on an enabled harness, is picked as before');
  const count = page.posted.length;
  focused(page, 'run-assign-harness').change('antigravity');
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'pickRunAssignment', run: 'assign', kind: 'harness', value: 'antigravity' }], 'an enabled harness can still be picked');

  page.send(runsMessage(
    { cause: 'The variant store /home/x/.gurita/variants.json holds a "runAssignments" entry "assign" whose "harness" is not claude, antigravity, or codex.' },
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
  ));
  assert.ok(texts(page).includes('The values of the Auto-assign run could not be read.'));
  assert.ok(texts(page).includes('The variant store /home/x/.gurita/variants.json holds a "runAssignments" entry "assign" whose "harness" is not claude, antigravity, or codex.'));
  assert.deepStrictEqual(runBlocks(page).map(([run, , dropdowns]) => [run, dropdowns.length]), [['assign', 0], ['guideline', 3], ['training', 3]], 'no dropdown is drawn for the run not read');
});

const GUIDELINE_PART_LINE =
  "Writes task_assignment_guideline.md, the guideline Auto-assign follows, in the project root with you, in an interactive session in a terminal under the Assignment guideline run's values.";
const GUIDELINE_ABSENT_LINE = 'No task_assignment_guideline.md stands in the project root yet: the run writes it first, from the completed tasks.';
const GUIDELINE_STANDS_LINE = 'task_assignment_guideline.md stands in the project root: the run updates it from the tasks completed since its last commit.';
const GUIDELINE_NO_FOLDER_LINE = 'No folder is open, so there is no project root to write the guideline in.';

/** The window's Task assignment guideline part: its texts, in order, and its buttons, each its label and whether it is disabled. */
function guidelinePart(page: Page): { texts: string[]; buttons: [string, boolean][] } {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  const parts = view.all().filter((each) => each.has('guideline'));
  assert.strictEqual(parts.length, 1, 'the window draws one guideline part');
  return {
    texts: parts[0].all().filter((each) => each.tagName === 'h4' || each.tagName === 'p').map((each) => each.textContent),
    buttons: parts[0]
      .all()
      .filter((each) => each.tagName === 'button' && !each.has('toggle'))
      .map((each): [string, boolean] => [each.textContent, each.disabled]),
  };
}

test('the window draws the task assignment guideline part beneath the two runs: Write the guideline while none stands and Update the guideline once one does, drawn disabled until its state is posted and while no folder is open, a click posting the request', () => {
  const page = loadSettings();
  const view = settingsView(page);
  assert.ok(view !== undefined);
  const headings = view.all().filter((each) => each.tagName === 'h4').map((each) => each.textContent);
  assert.strictEqual(headings.indexOf('Task assignment guideline'), headings.indexOf('Auto-assign and guideline runs') + 1, 'the part stands beneath Auto-assign and guideline runs');
  assert.strictEqual(headings.indexOf('Answer decision principles'), headings.indexOf('Task assignment guideline') + 1, 'and above Answer decision principles');
  assert.deepStrictEqual(guidelinePart(page), {
    texts: ['Task assignment guideline', GUIDELINE_PART_LINE],
    buttons: [['Write the guideline', true]],
  }, 'until the extension posts whether the guideline stands, the control is drawn disabled');

  page.send({ type: 'guideline', guideline: { state: 'read', stands: false } });
  assert.deepStrictEqual(guidelinePart(page), {
    texts: ['Task assignment guideline', GUIDELINE_PART_LINE, GUIDELINE_ABSENT_LINE],
    buttons: [['Write the guideline', false]],
  }, 'while no guideline stands the part says so and offers the first write');
  let count = page.posted.length;
  focused(page, 'write-guideline').click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'writeGuideline' }], 'a click posts the request to the extension, which judges the write itself');
  assert.match(focused(page, 'write-guideline').title, /writes task_assignment_guideline\.md from the completed tasks/);

  page.send({ type: 'guideline', guideline: { state: 'read', stands: true } });
  assert.deepStrictEqual(guidelinePart(page), {
    texts: ['Task assignment guideline', GUIDELINE_PART_LINE, GUIDELINE_STANDS_LINE],
    buttons: [['Update the guideline', false]],
  }, 'once the guideline stands the part offers its update');
  count = page.posted.length;
  named(page, 'Update the guideline').click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'writeGuideline' }]);
  assert.match(named(page, 'Update the guideline').title, /updates task_assignment_guideline\.md from the tasks completed since its last commit/);

  page.send({ type: 'guideline', guideline: { state: 'noFolder' } });
  assert.deepStrictEqual(guidelinePart(page), {
    texts: ['Task assignment guideline', GUIDELINE_PART_LINE, GUIDELINE_NO_FOLDER_LINE],
    buttons: [['Write the guideline', true]],
  }, 'with no folder open there is no project root, and the control is drawn disabled');
  assert.deepStrictEqual(
    view.all().filter((each) => ['input', 'textarea'].includes(each.tagName) && !each.has('variant-filter')),
    [],
    'nothing is typed on the page but the filter box',
  );
});

test('while the extension posts a guideline run as going, the part names the write it makes and draws its control disabled, until it posts that none is, an install or update run leaving it enabled', () => {
  const page = loadSettings();
  page.send(CHECKED);
  page.send({ type: 'guideline', guideline: { state: 'read', stands: false } });
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('guideline-run')), [], 'no run is named while none goes');
  page.send({ type: 'guidelineRun', run: { write: 'first write' } });
  const going = page.root.all().filter((each) => each.has('guideline-run'));
  assert.deepStrictEqual(
    going.map((each) => [each.dataset.write, each.getAttribute('role'), each.textContent]),
    [['first write', 'status', 'Writing the task assignment guideline… Its terminal shows the run.']],
  );
  assert.deepStrictEqual(guidelinePart(page).buttons, [['Write the guideline', true]], 'the control is drawn disabled while the run goes');
  assert.strictEqual(named(page, 'Check again').disabled, false, 'the harness check is not held by the guideline run');

  page.send({ type: 'guideline', guideline: { state: 'read', stands: true } });
  page.send({ type: 'guidelineRun', run: { write: 'update' } });
  assert.ok(texts(page).includes('Updating the task assignment guideline… Its terminal shows the run.'));
  assert.deepStrictEqual(guidelinePart(page).buttons, [['Update the guideline', true]]);

  page.send({ type: 'guidelineRun', run: null });
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('guideline-run')), [], 'once no run goes, none is named');
  assert.deepStrictEqual(guidelinePart(page).buttons, [['Update the guideline', false]], 'and the control is enabled again');

  page.send({ type: 'pluginRun', run: { harness: 'claude', action: 'install', scopes: ['project'] } });
  assert.deepStrictEqual(guidelinePart(page).buttons, [['Update the guideline', false]], 'an install or update run going leaves the guideline control enabled');
});

const PRINCIPLES_PART_LINE =
  "Trains answer_decision_principles.md, the principles recommendations weigh, in the project root from the answers of the missions finished since its last training, with you, in an interactive session in a terminal under the Principle training run's values.";
const PRINCIPLES_ABSENT_LINE = 'No answer_decision_principles.md stands in the project root yet: a training writes it from the new missions.';
const PRINCIPLES_STANDS_LINE = 'answer_decision_principles.md stands in the project root: a training updates it from the new missions.';
const PRINCIPLES_NONE_NEW_LINE = 'No finished mission is new to train from.';
const PRINCIPLES_NO_FOLDER_LINE = 'No folder is open, so there is no project root to train the principles in.';

/** The window's Answer decision principles part: its texts, in order, and its buttons, each its label and whether it is disabled. */
function principlesPart(page: Page): { texts: string[]; buttons: [string, boolean][] } {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  const parts = view.all().filter((each) => each.has('principles') && each.has('settings-section'));
  assert.strictEqual(parts.length, 1, 'the window draws one principles part');
  return {
    texts: parts[0].all().filter((each) => ['h4', 'p', 'pre'].includes(each.tagName)).map((each) => each.textContent),
    buttons: parts[0]
      .all()
      .filter((each) => each.tagName === 'button' && !each.has('toggle'))
      .map((each): [string, boolean] => [each.textContent, each.disabled]),
  };
}

test('the window draws the Answer decision principles part beneath the task assignment guideline: whether the store stands, the count of new missions, and Train the principles, enabled only from a count of one with a folder open, a click posting the request', () => {
  const page = loadSettings();
  const view = settingsView(page);
  assert.ok(view !== undefined);
  const headings = view.all().filter((each) => each.tagName === 'h4').map((each) => each.textContent);
  assert.strictEqual(headings.indexOf('Answer decision principles'), headings.indexOf('Task assignment guideline') + 1, 'the part stands beneath Task assignment guideline');
  assert.strictEqual(headings.indexOf('Variants'), headings.indexOf('Answer decision principles') + 1, 'and above Variants');
  assert.deepStrictEqual(principlesPart(page), {
    texts: ['Answer decision principles', PRINCIPLES_PART_LINE],
    buttons: [['Train the principles', true]],
  }, 'until the extension posts the part, the control is drawn disabled');

  page.send({ type: 'principles', principles: { state: 'read', stands: false, count: 0 } });
  assert.deepStrictEqual(principlesPart(page), {
    texts: ['Answer decision principles', PRINCIPLES_PART_LINE, PRINCIPLES_ABSENT_LINE, PRINCIPLES_NONE_NEW_LINE],
    buttons: [['Train the principles', true]],
  }, 'with no store and no new mission the part says both, the zero line naming no training, and the control is disabled');

  page.send({ type: 'principles', principles: { state: 'read', stands: false, count: 1 } });
  assert.deepStrictEqual(principlesPart(page), {
    texts: ['Answer decision principles', PRINCIPLES_PART_LINE, PRINCIPLES_ABSENT_LINE, '1 finished mission is new to train from.'],
    buttons: [['Train the principles', false]],
  }, 'with no store a count of one enables the first training');
  let count = page.posted.length;
  focused(page, 'train-principles').click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'trainPrinciples' }], 'a click posts the request to the extension');
  assert.match(focused(page, 'train-principles').title, /trains answer_decision_principles\.md/);

  page.send({ type: 'principles', principles: { state: 'read', stands: true, count: 21 } });
  assert.deepStrictEqual(principlesPart(page), {
    texts: ['Answer decision principles', PRINCIPLES_PART_LINE, PRINCIPLES_STANDS_LINE, '21 finished missions are new to train from.'],
    buttons: [['Train the principles', false]],
  }, 'once the store stands the same control, its label unchanged, trains it');
  count = page.posted.length;
  named(page, 'Train the principles').click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'trainPrinciples' }]);

  page.send({ type: 'principles', principles: { state: 'read', stands: true, count: 0 } });
  assert.deepStrictEqual(principlesPart(page), {
    texts: ['Answer decision principles', PRINCIPLES_PART_LINE, PRINCIPLES_STANDS_LINE, PRINCIPLES_NONE_NEW_LINE],
    buttons: [['Train the principles', true]],
  }, 'with a store standing and no new mission the same neutral line stands and the control is disabled');

  page.send({ type: 'principles', principles: { state: 'failed', stands: true, cause: 'Error: not a git repository' } });
  assert.deepStrictEqual(principlesPart(page), {
    texts: ['Answer decision principles', PRINCIPLES_PART_LINE, PRINCIPLES_STANDS_LINE, 'The count of new finished missions could not be read.', 'Error: not a git repository'],
    buttons: [['Train the principles', true]],
  }, 'a count that could not be read is drawn with its cause, the control disabled');

  page.send({ type: 'principles', principles: { state: 'noFolder' } });
  assert.deepStrictEqual(principlesPart(page), {
    texts: ['Answer decision principles', PRINCIPLES_PART_LINE, PRINCIPLES_NO_FOLDER_LINE],
    buttons: [['Train the principles', true]],
  }, 'with no folder open there is no project root, and the control is drawn disabled');
});

test('while the extension posts a training run as going, the part names it and draws Train the principles disabled, until it posts that none is, a guideline run leaving it enabled', () => {
  const page = loadSettings();
  page.send({ type: 'principles', principles: { state: 'read', stands: true, count: 3 } });
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('principles-run')), [], 'no run is named while none goes');
  page.send({ type: 'guidelineRun', run: { write: 'update' } });
  assert.deepStrictEqual(principlesPart(page).buttons, [['Train the principles', false]], 'a guideline run going leaves the training control enabled');
  page.send({ type: 'trainingRun', going: true });
  assert.deepStrictEqual(
    page.root.all().filter((each) => each.has('principles-run')).map((each) => [each.getAttribute('role'), each.textContent]),
    [['status', 'Training the principle store… Its terminal shows the run.']],
  );
  assert.deepStrictEqual(principlesPart(page).buttons, [['Train the principles', true]], 'the control is drawn disabled while the run goes');
  page.send({ type: 'trainingRun', going: false });
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('principles-run')), [], 'once no run goes, none is named');
  assert.deepStrictEqual(principlesPart(page).buttons, [['Train the principles', false]], 'and the control is enabled again');
});

const CLAUDE_LINE = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;';
const AGY_LINE = 'agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;';

/** A variant list as the extension posts it: a chain with a stored copy, a duplicate, and a deleted variant, a button recipe, and an own recipe. */
const VARIANTS = {
  type: 'variants',
  variants: {
    state: 'read',
    recipes: [
      {
        name: 'Review requirements',
        group: 'shipped',
        fixed: false,
        variants: [
          {
            name: 'Gemini',
            origin: 'stored',
            copies: { name: 'Antigravity', origin: 'shipped' },
            lines: [AGY_LINE],
            isDefault: true,
            from: { name: 'Antigravity', origin: 'shipped' },
          },
          { name: 'default', origin: 'own', lines: [CLAUDE_LINE], isDefault: false },
          { name: 'Fast', origin: 'stored', lines: [CLAUDE_LINE, CLAUDE_LINE], isDefault: false },
          { name: 'custom 1', origin: 'stored', lines: [CLAUDE_LINE], isDefault: false, from: { name: 'default', origin: 'own' } },
        ],
        hidden: [{ name: 'Claude Code', origin: 'shipped' }],
      },
      {
        name: 'discuss-new-mission-idea',
        group: 'shipped',
        fixed: true,
        variants: [{ name: 'default', origin: 'shipped', lines: ['claude "/gurita:discuss-new-mission-idea <idea description>"; # interactive'], isDefault: true }],
        hidden: [],
      },
      { name: 'Mine everywhere', group: 'own', fixed: false, variants: [{ name: 'default', origin: 'own', lines: ['echo <path>'], isDefault: true }], hidden: [] },
    ],
  },
};

/** Each recipe the window's Variants part draws: its name, then each variant's texts and its controls' labels. */
function variantEditRows(page: Page): [string, [string[], string[]][]][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('variant-recipe'))
    .map((each) => [
      each.dataset.recipe as string,
      each
        .all()
        .filter((item) => item.has('variant'))
        .map((item): [string[], string[]] => [
          item.all().filter((part) => ['variant-name', 'variant-origin', 'variant-default', 'variant-deleted'].some((name) => part.has(name))).map((part) => part.textContent),
          item.all().filter((part) => part.tagName === 'button').map((part) => part.textContent),
        ]),
    ]);
}

test('the window lists every recipe the extension posts, in alphabetical order, with its variants in the order posted, each with its edit controls, and a deleted one with its reset alone', () => {
  const page = loadSettings();
  assert.ok(texts(page).includes('Variants'));
  assert.deepStrictEqual(variantEditRows(page), [], 'nothing is drawn before the extension posts the variants');
  page.send(VARIANTS);
  const edits = ['Duplicate', 'Rename', 'Delete'];
  assert.deepStrictEqual(variantEditRows(page), [
    ['discuss-new-mission-idea', [[['default', 'shipped', 'Default'], [...edits, 'Reset']]]],
    ['Mine everywhere', [[['default', 'yours', 'Default'], [...edits, 'Reset']]]],
    [
      'Review requirements',
      [
        [['Gemini', 'stored copy of the shipped variant Antigravity', 'Default'], [...edits, 'Reset']],
        [['default', 'yours'], [...edits, 'Make default', 'Reset']],
        [['Fast', 'stored'], [...edits, 'Make default']],
        [['custom 1', 'stored'], [...edits, 'Make default', 'Reset']],
        [['Claude Code', 'shipped', 'Deleted'], ['Reset']],
      ],
    ],
  ]);
  assert.ok(
    texts(page).includes('Run by a button outside the action list, which runs this default until another variant is selected beside it.'),
    'a fixed-name button recipe says its default is what its button runs while no other variant is selected',
  );
  const fast = page.root.all().find((each) => each.has('variant-name') && each.textContent === 'Fast');
  assert.strictEqual(fast?.title, `${CLAUDE_LINE}\n${CLAUDE_LINE}`, "a variant's name carries its lines in its hover text");
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(
    view.all().filter((each) => ['input', 'textarea'].includes(each.tagName) && !each.has('variant-filter')),
    [],
    'nothing is typed on the page but the filter box',
  );
});

test('each variant control posts its edit, naming the variant as listed, and the list changes only when the extension posts it again', () => {
  const page = loadSettings();
  page.send(VARIANTS);
  const count = page.posted.length;
  for (const key of ['duplicate-0-0', 'rename-0-0', 'delete-0-0', 'reset-0-0', 'default-0-1', 'reset-0-1', 'rename-0-2', 'reset-0-2', 'reset-0-3', 'reset-0-hidden-0', 'reset-1-0', 'default-2-0']) {
    const found = page.root.querySelector(`[data-focus="variant-${key}"]`);
    if (key === 'default-2-0') {
      assert.strictEqual(found, null, 'the default carries no Make default control');
      continue;
    }
    if (key === 'reset-0-2') {
      assert.strictEqual(found, null, 'a stored variant posted with no variant it was made from carries no Reset control');
      continue;
    }
    assert.ok(found !== null, `no control ${key}`);
    found.click();
  }
  const copy = { name: 'Gemini', origin: 'stored', copies: { name: 'Antigravity', origin: 'shipped' } };
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'duplicateVariant', recipe: 'Review requirements', variant: copy },
    { type: 'renameVariant', recipe: 'Review requirements', variant: copy },
    { type: 'deleteVariant', recipe: 'Review requirements', variant: copy },
    { type: 'resetVariantLines', recipe: 'Review requirements', variant: copy },
    { type: 'pickDefault', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' } },
    { type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'default', origin: 'own' } },
    { type: 'renameVariant', recipe: 'Review requirements', variant: { name: 'Fast', origin: 'stored' } },
    { type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'custom 1', origin: 'stored' } },
    { type: 'resetVariant', recipe: 'Review requirements', original: { name: 'Claude Code', origin: 'shipped' } },
    { type: 'resetVariantLines', recipe: 'discuss-new-mission-idea', variant: { name: 'default', origin: 'shipped' } },
  ]);
  assert.deepStrictEqual(
    ['0-0', '0-1', '0-3', '1-0'].map((each) => page.root.querySelector(`[data-focus="variant-reset-${each}"]`)?.title),
    [
      'Return the lines of Gemini to those of Antigravity, keeping its name',
      'Return the lines of default to those its file holds now, keeping its name',
      'Return the lines of custom 1 to those of default, keeping its name',
      'Return the lines of default to the default the extension proposes, keeping its name',
    ],
    "each Reset's hover text says what the lines return to",
  );
  assert.strictEqual(variantEditRows(page).find(([name]) => name === 'Review requirements')?.[1].length, 5, 'nothing changes until the extension posts it');
  page.send({
    type: 'variants',
    variants: { state: 'read', recipes: [{ ...VARIANTS.variants.recipes[0], variants: VARIANTS.variants.recipes[0].variants.slice(1), hidden: [] }] },
  });
  assert.deepStrictEqual(variantEditRows(page).map(([name, rows]) => [name, rows.map((row) => row[0][0])]), [['Review requirements', ['default', 'Fast', 'custom 1']]]);
});

test("a project variant is marked as the project's, a stored copy of one and a hidden one too, and its controls name it by the origin project", () => {
  const page = loadSettings();
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          name: 'Review requirements',
          group: 'shipped',
          fixed: false,
          variants: [
            { name: 'default', origin: 'shipped', lines: [CLAUDE_LINE], isDefault: true },
            { name: 'team', origin: 'project', lines: [CLAUDE_LINE], isDefault: false },
            { name: 'Team copy', origin: 'stored', copies: { name: 'fast', origin: 'project' }, lines: [AGY_LINE], isDefault: false, from: { name: 'fast', origin: 'project' } },
            { name: 'default', origin: 'own', lines: [CLAUDE_LINE], isDefault: false },
          ],
          hidden: [{ name: 'slow', origin: 'project' }],
        },
        { name: 'Ours', group: 'project', fixed: false, variants: [{ name: 'default', origin: 'project', lines: ['echo <path>'], isDefault: true }], hidden: [] },
      ],
    },
  });
  const edits = ['Duplicate', 'Rename', 'Delete'];
  assert.deepStrictEqual(variantEditRows(page), [
    ['Ours', [[['default', "the project's", 'Default'], [...edits, 'Reset']]]],
    [
      'Review requirements',
      [
        [['default', 'shipped', 'Default'], [...edits, 'Reset']],
        [['team', "the project's"], [...edits, 'Make default', 'Reset']],
        [['Team copy', "stored copy of the project's variant fast"], [...edits, 'Make default', 'Reset']],
        [['default', 'yours'], [...edits, 'Make default', 'Reset']],
        [['slow', "the project's", 'Deleted'], ['Reset']],
      ],
    ],
  ]);
  const count = page.posted.length;
  for (const key of ['default-0-1', 'delete-0-1', 'reset-0-1', 'reset-0-hidden-0']) {
    const found = page.root.querySelector(`[data-focus="variant-${key}"]`);
    assert.ok(found !== null, `no control ${key}`);
    found.click();
  }
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'pickDefault', recipe: 'Review requirements', variant: { name: 'team', origin: 'project' } },
    { type: 'deleteVariant', recipe: 'Review requirements', variant: { name: 'team', origin: 'project' } },
    { type: 'resetVariantLines', recipe: 'Review requirements', variant: { name: 'team', origin: 'project' } },
    { type: 'resetVariant', recipe: 'Review requirements', original: { name: 'slow', origin: 'project' } },
  ]);
});

test('variants that could not be read are named in the window, with no control drawn', () => {
  const page = loadSettings();
  page.send({ type: 'variants', variants: { state: 'failed', cause: 'The variant store /home/x/.gurita/variants.json is not JSON.' } });
  assert.ok(texts(page).includes('The variants could not be read.'));
  assert.ok(texts(page).includes('The variant store /home/x/.gurita/variants.json is not JSON.'));
  assert.deepStrictEqual(variantEditRows(page), []);
});

const MODEL_ONLY_LINE = 'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "opus";';
/** The harnesses a switchable line's harness dropdown offers, headless or interactive, by key. */
const H3 = ['claude', 'antigravity', 'codex'];
const CODEX_LINE = 'codex exec "/gurita:finish-mission --mission <path>" -m gpt-5.5;';
const CODEX_EFFORT_LINE = "codex exec '$gurita:derive-tasks --mission <path>' -m gpt-5.5 -c model_reasoning_effort=xhigh;";
const BARE_CODEX_LINE = 'codex "/gurita:finish-mission --mission <path>" -m gpt-5.5;';
const INTERACTIVE_LINE = 'claude "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh; # interactive';
const INTERACTIVE_CODEX_LINE = "codex '$gurita:complete-all-tasks --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high; # interactive";

/** A variant list whose variants carry their line editors, as the extension posts them. */
const EDITED_VARIANTS = {
  type: 'variants',
  variants: {
    state: 'read',
    recipes: [
      {
        name: 'Review requirements',
        group: 'shipped',
        fixed: false,
        variants: [
          {
            name: 'Claude Code',
            origin: 'shipped',
            lines: [CLAUDE_LINE, MODEL_ONLY_LINE, 'echo <path>', 'make check'],
            editors: [{ harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3 }, null, null, null],
            rows: [
              { skill: 'review-mission-requirements', interactive: false, harness: 'claude' },
              { skill: 'provide-alternatives-to-all-open-questions', interactive: false, harness: 'claude' },
              null,
              null,
            ],
            isDefault: true,
          },
          {
            name: 'Antigravity',
            origin: 'shipped',
            lines: [AGY_LINE],
            editors: [{ harness: 'antigravity', model: 'gemini-4-argon', effort: 'medium', harnesses: H3 }],
            rows: [{ skill: 'review-mission-requirements', interactive: false, harness: 'antigravity' }],
            isDefault: false,
          },
          {
            name: 'Codex',
            origin: 'own',
            lines: [CODEX_LINE, CODEX_EFFORT_LINE],
            editors: [{ harness: 'codex', model: 'gpt-5.5', harnesses: H3 }, { harness: 'codex', model: 'gpt-5.5', effort: 'xhigh', harnesses: H3 }],
            rows: [
              { skill: 'finish-mission', interactive: false, harness: 'codex' },
              { skill: 'derive-tasks', interactive: false, harness: 'codex' },
            ],
            isDefault: false,
          },
        ],
        hidden: [],
      },
    ],
  },
};

/** The parts a line row draws as text: the line's text, or its skill's name, its interactive mark, and its harness where it is no dropdown. */
const ROW_PARTS = ['line-text', 'line-skill', 'line-interactive', 'line-harness'];

/** Whether `part` is one of the texts a line row draws, a dropdown never being one. */
function rowText(part: FakeElement): boolean {
  return part.tagName !== 'select' && ROW_PARTS.some((name) => part.has(name));
}

/** Each line the window's line editor draws: its texts, then each dropdown's class, its options, and the one it stands on. */
function lineRows(page: Page): [string[], [string, string[], string | undefined][]][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('variant-line'))
    .map((each) => [
      each.all().filter(rowText).map((part) => part.textContent),
      each
        .all()
        .filter((part) => part.tagName === 'select')
        .map((select): [string, string[], string | undefined] => {
          const choices = select.children.filter((child): child is FakeElement => child instanceof FakeElement);
          return [select.className, choices.map((option) => option.textContent), choices.find((option) => option.selected)?.textContent];
        }),
    ]);
}

/** The harness dropdown of a headless line, offering all three harnesses and standing on Claude Code, Antigravity, or Codex. */
const CC_HARNESS: [string, string[], string] = ['line-harness', ['Claude Code', 'Antigravity', 'Codex'], 'Claude Code'];
const AGY_HARNESS: [string, string[], string] = ['line-harness', ['Claude Code', 'Antigravity', 'Codex'], 'Antigravity'];
const CODEX_HARNESS: [string, string[], string] = ['line-harness', ['Claude Code', 'Antigravity', 'Codex'], 'Codex'];

test("the line editor draws each line as its row, a line with both --model and --effort getting the harness's model and whole effort lists, a Codex line its model and, with the effort override, its effort", () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  page.send(EDITED_VARIANTS);
  assert.deepStrictEqual(lineRows(page), [
    [['review-mission-requirements'], [CC_HARNESS, ['line-model', ['fable', 'opus'], 'fable'], ['line-effort', ['xhigh', 'high'], 'xhigh']]],
    [['provide-alternatives-to-all-open-questions', 'Claude Code'], []],
    [['echo <path>'], []],
    [['make check'], []],
    [['review-mission-requirements'], [AGY_HARNESS, ['line-model', ['gemini-4-argon'], 'gemini-4-argon'], ['line-effort', ['medium'], 'medium']]],
    [['finish-mission'], [CODEX_HARNESS, ['line-model', ['gpt-5.5'], 'gpt-5.5']]],
    [['derive-tasks'], [CODEX_HARNESS, ['line-model', ['gpt-5.5'], 'gpt-5.5'], ['line-effort', ['xhigh', 'high', 'medium'], 'xhigh']]],
  ], 'a line without both flags and two shell steps draw no control; a value the list lacks is offered as the line carries it; a Codex line gets no effort dropdown when written without the override');
  page.send(harnessListsMessage({ ...LISTS, antigravity: { models: ['gemini-4-argon', 'claude-opus-5-5'], efforts: ['low', 'medium', 'high'] } }));
  assert.deepStrictEqual(lineRows(page)[4][1], [
    AGY_HARNESS,
    ['line-model', ['gemini-4-argon', 'claude-opus-5-5'], 'gemini-4-argon'],
    ['line-effort', ['low', 'medium', 'high'], 'medium'],
  ], 'the dropdowns follow the lists the extension posts');
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(
    view.all().filter((each) => ['input', 'textarea'].includes(each.tagName) && !each.has('variant-filter')),
    [],
    'nothing is typed on the page but the filter box',
  );
  assert.deepStrictEqual(variantEditRows(page)[0][1].map((row) => row[1]), [
    ['Duplicate', 'Rename', 'Delete', 'Reset'],
    ['Duplicate', 'Rename', 'Delete', 'Make default', 'Reset'],
    ['Duplicate', 'Rename', 'Delete', 'Make default', 'Reset'],
  ], "the line editor adds no button to a variant's controls");
});

test("a pick in a line's dropdown posts the line, the kind, and the value, and the line changes only when the extension posts it again", () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  page.send(EDITED_VARIANTS);
  const count = page.posted.length;
  focused(page, 'line-model-0-0-0').change('opus');
  focused(page, 'line-effort-0-0-0').change('high');
  focused(page, 'line-model-0-2-0').change('gpt-5.5');
  focused(page, 'line-model-0-2-0').change('gpt-5.5');
  focused(page, 'line-effort-0-2-1').change('medium');
  assert.strictEqual(page.root.querySelector('[data-focus="line-effort-0-2-0"]'), null, 'a Codex line written without the override has no effort dropdown');
  assert.strictEqual(page.root.querySelector('[data-focus="line-model-0-0-1"]'), null, 'a line with --model alone has no model dropdown');
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 0, kind: 'model', value: 'opus' },
    { type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 0, kind: 'effort', value: 'high' },
    { type: 'replaceLineValue', recipe: 'Review requirements', variant: { name: 'Codex', origin: 'own' }, line: 1, kind: 'effort', value: 'medium' },
  ], 'a pick of the value the line carries posts nothing');
  assert.strictEqual(lineRows(page)[0][1][1][2], 'fable', 'nothing changes until the extension posts it');
  const copied = { ...EDITED_VARIANTS.variants.recipes[0].variants[0], name: 'Claude Code', origin: 'stored', copies: { name: 'Claude Code', origin: 'shipped' } };
  const opusLine = CLAUDE_LINE.replace('"fable"', '"opus"');
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          ...EDITED_VARIANTS.variants.recipes[0],
          variants: [{ ...copied, lines: [opusLine, ...copied.lines.slice(1)], editors: [{ harness: 'claude', model: 'opus', effort: 'xhigh', harnesses: H3 }, null, null, null] }, ...EDITED_VARIANTS.variants.recipes[0].variants.slice(1)],
        },
      ],
    },
  });
  assert.deepStrictEqual(lineRows(page)[0], [['review-mission-requirements'], [CC_HARNESS, ['line-model', ['fable', 'opus'], 'opus'], ['line-effort', ['xhigh', 'high'], 'xhigh']]]);
  assert.strictEqual(lineHovers(page)[0], opusLine, 'the hover text shows the changed line as written');
  focused(page, 'line-effort-0-0-0').change('high');
  assert.deepStrictEqual(page.posted[page.posted.length - 1], {
    type: 'replaceLineValue',
    recipe: 'Review requirements',
    variant: { name: 'Claude Code', origin: 'stored', copies: { name: 'Claude Code', origin: 'shipped' } },
    line: 0,
    kind: 'effort',
    value: 'high',
  }, 'a stored copy is named as listed');
});

test("a line posted with Claude Desktop among its harnesses draws it last in its harness dropdown, and a pick of it posts the line and claude-desktop", () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  const execute = 'claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive';
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          name: 'Complete tasks',
          group: 'shipped',
          fixed: false,
          variants: [
            {
              name: 'Normal difficulty',
              origin: 'shipped',
              lines: [execute],
              editors: [{ harness: 'claude', model: 'opus', effort: 'high', harnesses: [...H3, 'claude-desktop'] }],
              rows: [{ skill: 'complete-all-tasks', interactive: true, harness: 'claude' }],
              isDefault: true,
            },
            {
              name: 'In a chain',
              origin: 'own',
              lines: [CLAUDE_LINE, execute],
              editors: [{ harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3 }, { harness: 'claude', model: 'opus', effort: 'high', harnesses: H3 }],
              rows: [
                { skill: 'review-mission-requirements', interactive: false, harness: 'claude' },
                { skill: 'complete-all-tasks', interactive: true, harness: 'claude' },
              ],
              isDefault: false,
            },
          ],
          hidden: [],
        },
      ],
    },
  });
  assert.deepStrictEqual(lineRows(page)[0][1][0], ['line-harness', ['Claude Code', 'Antigravity', 'Codex', 'Claude Desktop interactive'], 'Claude Code']);
  assert.deepStrictEqual(lineRows(page)[2][1][0], CC_HARNESS, 'a line posted without Claude Desktop is not offered it');
  const count = page.posted.length;
  focused(page, 'line-harness-0-0-0').change('claude-desktop');
  focused(page, 'line-harness-0-1-1').change('claude-desktop');
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'replaceLineHarness', recipe: 'Complete tasks', variant: { name: 'Normal difficulty', origin: 'shipped' }, line: 0, harness: 'claude-desktop' },
  ], 'a pick not offered posts nothing');
});

test("a line posted with its form lists each harness together with its form, both forms on a variant's last line and headless alone on an earlier one, and a pick posts the harness and the form", () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  const execute = 'claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive';
  const both = ['headless', 'interactive'];
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          name: 'Review requirements',
          group: 'shipped',
          fixed: false,
          variants: [
            {
              name: 'default',
              origin: 'shipped',
              lines: [CLAUDE_LINE, INTERACTIVE_LINE],
              editors: [
                { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3, form: 'headless', forms: ['headless'] },
                { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3, form: 'interactive', forms: both },
              ],
              rows: [
                { skill: 'review-mission-requirements', interactive: false, harness: 'claude' },
                { skill: 'recommend-all-open-questions', interactive: true, harness: 'claude' },
              ],
              isDefault: true,
            },
            {
              name: 'Interactive first',
              origin: 'own',
              lines: [INTERACTIVE_LINE, AGY_LINE],
              editors: [
                { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3, form: 'interactive', forms: ['headless'] },
                { harness: 'antigravity', model: 'gemini-4-argon', effort: 'medium', harnesses: H3, form: 'headless', forms: both },
              ],
              rows: [
                { skill: 'recommend-all-open-questions', interactive: true, harness: 'claude' },
                { skill: 'review-mission-requirements', interactive: false, harness: 'antigravity' },
              ],
              isDefault: false,
            },
          ],
          hidden: [],
        },
        {
          name: 'Complete tasks',
          group: 'shipped',
          fixed: false,
          variants: [
            {
              name: 'Normal difficulty',
              origin: 'shipped',
              lines: [execute],
              editors: [{ harness: 'claude', model: 'opus', effort: 'high', harnesses: [...H3, 'claude-desktop'], form: 'interactive', forms: both }],
              rows: [{ skill: 'complete-all-tasks', interactive: true, harness: 'claude' }],
              isDefault: true,
            },
          ],
          hidden: [],
        },
      ],
    },
  });
  const six = ['Claude Code', 'Claude Code interactive', 'Antigravity', 'Antigravity interactive', 'Codex', 'Codex interactive'];
  assert.deepStrictEqual(lineRows(page).map((row) => row[1][0]), [
    ['line-harness', [...six, 'Claude Desktop interactive'], 'Claude Code interactive'],
    ['line-harness', ['Claude Code', 'Antigravity', 'Codex'], 'Claude Code'],
    ['line-harness', six, 'Claude Code interactive'],
    ['line-harness', ['Claude Code', 'Claude Code interactive', 'Antigravity', 'Codex'], 'Claude Code interactive'],
    ['line-harness', six, 'Antigravity'],
  ], "the six entries on a last line, the three headless ones on an earlier line, an earlier interactive line's own entry drawn in its place, and Claude Desktop last as its one interactive entry, Complete tasks listed first");
  const count = page.posted.length;
  focused(page, 'line-harness-0-0-1').change('antigravity interactive');
  focused(page, 'line-harness-0-0-1').change('claude headless');
  focused(page, 'line-harness-0-0-1').change('claude interactive');
  focused(page, 'line-harness-0-0-0').change('claude interactive');
  focused(page, 'line-harness-0-0-0').change('codex headless');
  focused(page, 'line-harness-0-1-0').change('claude headless');
  focused(page, 'line-harness-0-1-1').change('antigravity interactive');
  focused(page, 'line-harness-1-0-0').change('claude-desktop');
  focused(page, 'line-harness-1-0-0').change('codex');
  const first = { name: 'default', origin: 'shipped' };
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: first, line: 1, harness: 'antigravity', form: 'interactive' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: first, line: 1, harness: 'claude', form: 'headless' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: first, line: 0, harness: 'codex', form: 'headless' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Interactive first', origin: 'own' }, line: 0, harness: 'claude', form: 'headless' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Interactive first', origin: 'own' }, line: 1, harness: 'antigravity', form: 'interactive' },
    { type: 'replaceLineHarness', recipe: 'Complete tasks', variant: { name: 'Normal difficulty', origin: 'shipped' }, line: 0, harness: 'claude-desktop' },
  ], "the entry a line stands on and an interactive entry on an earlier line post nothing, and Claude Desktop is posted with no form");
});

test('outside a local macOS window Claude Desktop gets no row under Harnesses and no harness dropdown offers it, whatever the extension posts', () => {
  const execute = 'claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive';
  const variants = {
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          name: 'Complete tasks',
          group: 'shipped',
          fixed: false,
          variants: [
            {
              name: 'Normal difficulty',
              origin: 'shipped',
              lines: [execute],
              editors: [{ harness: 'claude', model: 'opus', effort: 'high', harnesses: [...H3, 'claude-desktop'] }],
              rows: [{ skill: 'complete-all-tasks', interactive: true, harness: 'claude' }],
              isDefault: true,
            },
          ],
          hidden: [],
        },
      ],
    },
  };
  for (const told of [false, true]) {
    const page = loadSettings(false);
    if (told) {
      page.send({ type: 'workspace', folderOpen: true, desktopOffered: false });
    }
    page.send(CHECKED);
    page.send(harnessSettings({ claude: true, antigravity: true, codex: true, 'claude-desktop': true }));
    page.send(harnessListsMessage(LISTS));
    page.send(variants);
    const when = told ? 'told it is not offered' : 'before the extension tells it is offered';
    assert.deepStrictEqual(harnessRows(page).map(([key]) => key), ['claude', 'antigravity', 'codex'], `${when}, it gets no row though the check carries its outcome`);
    assert.deepStrictEqual(enabledRows(page).map(([key]) => key), ['claude', 'antigravity', 'codex'], 'and no enabled switch');
    assert.deepStrictEqual(lineRows(page)[0][1][0], ['line-harness', ['Claude Code', 'Antigravity', 'Codex'], 'Claude Code'], `${when}, the dropdown offers the three CLIs alone`);
    const count = page.posted.length;
    focused(page, 'line-harness-0-0-0').change('claude-desktop');
    assert.deepStrictEqual(page.posted.slice(count), [], 'a pick of it posts nothing');
    page.send({ type: 'workspace', folderOpen: true, desktopOffered: true });
    assert.deepStrictEqual(harnessRows(page)[3], DESKTOP_ROW, 'told it is offered, its row is drawn');
    assert.deepStrictEqual(lineRows(page)[0][1][0], ['line-harness', ['Claude Code', 'Antigravity', 'Codex', 'Claude Desktop interactive'], 'Claude Code'], 'and the dropdown offers it');
  }
});

test("a pick in a line's harness dropdown posts the line and the harness, Codex offered on a headless line alone, a line without both flags getting none, and the row is redrawn only from what the extension posts", () => {
  const page = loadSettings();
  page.send(harnessListsMessage(LISTS));
  const summarize = 'claude -p "Summarize <path>" --model "opus" --effort high;';
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          ...EDITED_VARIANTS.variants.recipes[0],
          variants: [
            ...EDITED_VARIANTS.variants.recipes[0].variants,
            {
              name: 'Plain',
              origin: 'own',
              lines: [summarize],
              editors: [{ harness: 'claude', model: 'opus', effort: 'high', harnesses: H3 }],
              rows: [null],
              isDefault: false,
            },
            {
              name: 'Other forms',
              origin: 'own',
              lines: [INTERACTIVE_LINE, BARE_CODEX_LINE, INTERACTIVE_CODEX_LINE],
              editors: [
                { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3 },
                { harness: 'codex', model: 'gpt-5.5' },
                { harness: 'codex', model: 'gpt-5.5', effort: 'high', harnesses: H3 },
              ],
              rows: [
                { skill: 'recommend-all-open-questions', interactive: true, harness: 'claude' },
                { skill: 'finish-mission', interactive: false, harness: 'codex' },
                { skill: 'complete-all-tasks', interactive: true, harness: 'codex' },
              ],
              isDefault: false,
            },
          ],
        },
      ],
    },
  });
  assert.deepStrictEqual(lineRows(page)[7], [[summarize], [CC_HARNESS, ['line-model', ['fable', 'opus'], 'opus'], ['line-effort', ['xhigh', 'high'], 'high']]], 'a line drawn as its text gets its harness dropdown before the model dropdown');
  assert.strictEqual(page.root.querySelector('[data-focus="line-harness-0-0-1"]'), null, 'a line with --model alone has no harness dropdown');
  assert.deepStrictEqual(lineRows(page)[5][1][0], CODEX_HARNESS, 'a codex exec line gets a harness dropdown standing on Codex');
  assert.deepStrictEqual(lineRows(page)[6][1][0], CODEX_HARNESS, 'and so does one carrying the effort override');
  assert.deepStrictEqual(
    lineRows(page)[8],
    [['recommend-all-open-questions', 'interactive'], [CC_HARNESS, ['line-model', ['fable', 'opus'], 'fable'], ['line-effort', ['xhigh', 'high'], 'xhigh']]],
    'an interactive line is offered all three harnesses, Codex included',
  );
  assert.deepStrictEqual(lineRows(page)[9], [['finish-mission', 'Codex'], [['line-model', ['gpt-5.5'], 'gpt-5.5']]], 'a Codex line posted with no harnesses keeps its harness as text');
  assert.deepStrictEqual(
    lineRows(page)[10],
    [['complete-all-tasks', 'interactive'], [CODEX_HARNESS, ['line-model', ['gpt-5.5'], 'gpt-5.5'], ['line-effort', ['high', 'medium'], 'high']]],
    'an interactive bare codex line gets a harness dropdown standing on Codex',
  );
  const count = page.posted.length;
  focused(page, 'line-harness-0-0-0').change('antigravity');
  focused(page, 'line-harness-0-1-0').change('antigravity');
  focused(page, 'line-harness-0-1-0').change('claude');
  focused(page, 'line-harness-0-1-0').change('codex');
  focused(page, 'line-harness-0-0-0').change('codex');
  focused(page, 'line-harness-0-2-0').change('codex');
  focused(page, 'line-harness-0-2-0').change('claude');
  focused(page, 'line-harness-0-2-1').change('antigravity');
  focused(page, 'line-harness-0-4-0').change('codex');
  focused(page, 'line-harness-0-4-0').change('antigravity');
  focused(page, 'line-harness-0-4-2').change('codex');
  focused(page, 'line-harness-0-4-2').change('claude');
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 0, harness: 'antigravity' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' }, line: 0, harness: 'claude' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Antigravity', origin: 'shipped' }, line: 0, harness: 'codex' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Claude Code', origin: 'shipped' }, line: 0, harness: 'codex' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Codex', origin: 'own' }, line: 0, harness: 'claude' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Codex', origin: 'own' }, line: 1, harness: 'antigravity' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Other forms', origin: 'own' }, line: 0, harness: 'codex' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Other forms', origin: 'own' }, line: 0, harness: 'antigravity' },
    { type: 'replaceLineHarness', recipe: 'Review requirements', variant: { name: 'Other forms', origin: 'own' }, line: 2, harness: 'claude' },
  ], 'a pick of the harness the line runs on, or of one not offered, posts nothing');
  assert.deepStrictEqual(lineRows(page)[0][1][0], CC_HARNESS, 'nothing changes until the extension posts it');
  const rewritten = 'agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort xhigh;';
  const first = EDITED_VARIANTS.variants.recipes[0].variants[0];
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          ...EDITED_VARIANTS.variants.recipes[0],
          variants: [
            {
              ...first,
              origin: 'stored',
              copies: { name: 'Claude Code', origin: 'shipped' },
              lines: [rewritten, ...first.lines.slice(1)],
              editors: [{ harness: 'antigravity', model: 'gemini-4-argon', effort: 'xhigh', harnesses: H3 }, null, null, null],
              rows: [{ skill: 'review-mission-requirements', interactive: false, harness: 'antigravity' }, ...first.rows.slice(1)],
            },
            ...EDITED_VARIANTS.variants.recipes[0].variants.slice(1),
          ],
        },
      ],
    },
  });
  assert.deepStrictEqual(lineRows(page)[0], [['review-mission-requirements'], [AGY_HARNESS, ['line-model', ['gemini-4-argon'], 'gemini-4-argon'], ['line-effort', ['xhigh'], 'xhigh']]], "the row stands on the posted harness and offers that harness's lists");
  assert.strictEqual(lineHovers(page)[0], rewritten, 'the hover text shows the rewritten line as written');
  focused(page, 'line-harness-0-0-0').change('claude');
  assert.deepStrictEqual(page.posted[page.posted.length - 1], {
    type: 'replaceLineHarness',
    recipe: 'Review requirements',
    variant: { name: 'Claude Code', origin: 'stored', copies: { name: 'Claude Code', origin: 'shipped' } },
    line: 0,
    harness: 'claude',
  }, 'a stored copy is named as listed');
});

/** The hover text of each skill row the window draws, the line as written, or null for a line drawn as its text. */
function lineHovers(page: Page): (string | null)[] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .all()
    .filter((each) => each.has('variant-line'))
    .map((each) => each.all().find((part) => part.has('line-label'))?.title ?? null);
}

const AGY_INTERACTIVE_LINE = 'agy -i "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high; # interactive';

test("a line running a gurita: skill is drawn as the skill's bare name, an interactive mark where it is not headless, the line in its hover text, and its harness and dropdowns on the right", () => {
  const page = loadSettings();
  page.send(harnessListsMessage({ ...LISTS, antigravity: { models: ['claude-opus-5-5'], efforts: ['high'] } }));
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        {
          name: 'Mixed',
          group: 'shipped',
          fixed: false,
          variants: [
            {
              name: 'One',
              origin: 'shipped',
              lines: [CLAUDE_LINE, INTERACTIVE_LINE, AGY_INTERACTIVE_LINE, 'echo <path>', 'gemini -p "/gurita:finish-mission" --model "pro";'],
              editors: [
                { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3 },
                { harness: 'claude', model: 'fable', effort: 'xhigh', harnesses: H3 },
                { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high', harnesses: H3 },
                null,
                null,
              ],
              rows: [
                { skill: 'review-mission-requirements', interactive: false, harness: 'claude' },
                { skill: 'recommend-all-open-questions', interactive: true, harness: 'claude' },
                { skill: 'complete-all-tasks', interactive: true, harness: 'antigravity' },
                null,
                null,
              ],
              isDefault: true,
            },
          ],
          hidden: [],
        },
      ],
    },
  });
  const both = (harness: [string, string[], string], model: string, models: string[], effort: string, efforts: string[]): [string, string[], string][] => [
    harness,
    ['line-model', models, model],
    ['line-effort', efforts, effort],
  ];
  assert.deepStrictEqual(lineRows(page), [
    [['review-mission-requirements'], both(CC_HARNESS, 'fable', ['fable', 'opus'], 'xhigh', ['xhigh', 'high'])],
    [['recommend-all-open-questions', 'interactive'], both(CC_HARNESS, 'fable', ['fable', 'opus'], 'xhigh', ['xhigh', 'high'])],
    [['complete-all-tasks', 'interactive'], both(AGY_HARNESS, 'claude-opus-5-5', ['claude-opus-5-5'], 'high', ['high'])],
    [['echo <path>'], []],
    [['gemini -p "/gurita:finish-mission" --model "pro";'], []],
  ], 'a shell step and a command the extension does not know keep their text and draw no control');
  assert.deepStrictEqual(lineHovers(page), [CLAUDE_LINE, INTERACTIVE_LINE, AGY_INTERACTIVE_LINE, null, null], 'each skill row carries its line as written in its hover text');
  const view = settingsView(page);
  assert.ok(view !== undefined);
  const rows = view.all().filter((each) => each.has('variant-line'));
  assert.ok(rows.slice(0, 3).every((row) => row.has('skill-line')) && rows.slice(3).every((row) => !row.has('skill-line')));
  const order = (row: FakeElement) =>
    row.children
      .filter((child): child is FakeElement => child instanceof FakeElement)
      .map((child) => (child.tagName === 'select' ? child.className : child.className.split(' ')[0]));
  assert.deepStrictEqual(order(rows[1]), ['line-label', 'line-harness', 'line-model', 'line-effort'], 'the harness and the dropdowns follow the skill on the right');
  assert.deepStrictEqual(order(rows[3]), ['line-text'], 'a line drawn as its text keeps it alone');
  assert.strictEqual(texts(page).some((text) => text.includes('claude -p')), false, 'no skill row shows its whole command line');
});

/** The push button classes, every one drawn secondary by one shared rule unless a rank class marks it otherwise. */
const PUSH_CLASSES = ['recipe', 'action', 'control'];

/** The push buttons the window draws destructive, every other one secondary. */
const DESTRUCTIVE = ['Delete', 'Reset'];

test("every push button the window draws carries one push button class and is secondary but Delete and Reset, drawn destructive, none primary, the collapse toggles, the chips' remove controls, and the harness toggles being no push buttons", () => {
  const page = loadSettings();
  page.send(CHECKED);
  page.send(harnessSettings({ claude: true, antigravity: false, codex: true }));
  page.send(harnessListsMessage(LISTS));
  page.send(VARIANTS);
  const seen = new Set<string>();
  for (const each of buttons(page)) {
    if (each.has('toggle') || each.has('chip-remove') || each.has('harness-switch')) {
      assert.strictEqual(PUSH_CLASSES.filter((kind) => each.has(kind)).length, 0, 'a collapse toggle, a chip\'s remove control, or a harness toggle carries no push button class');
      assert.ok(!each.has('primary') && !each.has('destructive'), 'and no rank, a chip\'s remove control keeping its own unfilled look');
      continue;
    }
    const name = shownName(each);
    assert.strictEqual(PUSH_CLASSES.filter((kind) => each.has(kind)).length, 1, `${name} carries exactly one push button class`);
    assert.strictEqual(each.has('primary'), false, `${name} is not primary, the window drawing no primary button`);
    assert.strictEqual(each.has('destructive'), DESTRUCTIVE.includes(name), `${name} is drawn ${DESTRUCTIVE.includes(name) ? 'destructive' : 'secondary'}`);
    if (DESTRUCTIVE.includes(name)) {
      assert.ok(each.has('action'), `${name} is an action, which the destructive rule selects`);
    }
    seen.add(name);
  }
  for (const name of ['Duplicate', 'Rename', 'Delete', 'Make default', 'Reset', 'Add model', 'Add effort', 'Check again', 'Install', 'Update', 'Write the guideline']) {
    assert.ok(seen.has(name), `${name} is drawn as a push button`);
  }
  const rules = stylesheetRules();
  const push = PUSH_CLASSES.map((kind) => `button.${kind}`);
  const shared = rules.filter((rule) => push.every((selector) => rule.selectors.includes(selector)) && rule.declarations.has('background'));
  assert.strictEqual(shared.length, 1, 'one rule gives every push button class its look, the one the pane draws with');
  assert.strictEqual(shared[0].declarations.get('background'), 'var(--vscode-button-secondaryBackground)', 'the secondary look');
  const destructive = rules.filter((rule) => rule.selectors.includes('button.action.destructive'));
  assert.strictEqual(destructive.length, 1);
  assert.strictEqual(destructive[0].declarations.get('color'), 'var(--vscode-errorForeground)', 'Delete and Reset are styled apart, in the error colour');
  const chip = rules.filter((rule) => rule.selectors.includes('.value-list button.chip-remove'));
  assert.strictEqual(chip.length, 1);
  assert.strictEqual(chip[0].declarations.get('background'), 'none', "a chip's remove control keeps its unfilled look");
  assert.ok(!rules.some((rule) => rule.selectors.some((selector) => selector.includes('aria-pressed'))), 'no control is drawn pressed');
});

test('each variant under Variants, the deleted ones included, is drawn as a card of its own, indented under its heading with a line down its left edge and space between cards', () => {
  const page = loadSettings();
  page.send(VARIANTS);
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  const parts = view.all().filter((each) => each.has('variant-edits'));
  assert.strictEqual(parts.length, 1, 'the Variants part is drawn');
  const cards = { listed: 0, deleted: 0 };
  for (const part of parts) {
    const blocks = part.all().filter((each) => each.has('variant-recipe'));
    assert.ok(blocks.length > 0);
    for (const block of blocks) {
      const children = block.children.filter((child): child is FakeElement => child instanceof FakeElement);
      const heading = children.findIndex((child) => child.tagName === 'h5');
      const list = children.findIndex((child) => child.has('variant-list'));
      assert.ok(heading >= 0 && list > heading, 'the variant list stands beneath its recipe heading');
      const items = children[list].children.filter((child): child is FakeElement => child instanceof FakeElement);
      for (const item of items) {
        assert.strictEqual(item.tagName, 'li');
        assert.ok(item.has('variant') && item.has('variant-card'), `${item.dataset.variant} is drawn as a card`);
        if (item.has('deleted')) {
          cards.deleted += 1;
        } else {
          cards.listed += 1;
        }
      }
    }
  }
  assert.ok(cards.listed > 0 && cards.deleted === 1, 'listed and deleted variants alike are cards');
  const cardItems = view.all().filter((each) => each.has('variant-card'));
  assert.ok(cardItems.every((each) => each.has('variant')), 'nothing but a variant is a card');

  const rules = stylesheetRules();
  const ruleOf = (selector: string): Map<string, string> => {
    const found = rules.filter((rule) => rule.selectors.includes(selector));
    assert.strictEqual(found.length, 1, `one rule selects ${selector}`);
    return found[0].declarations;
  };
  const card = ruleOf('.variant-list li.variant-card');
  assert.match(card.get('border-left') ?? '', /^[1-9]\d*px solid var\(--vscode-[a-zA-Z]+\)$/, 'a solid line in a theme colour down the left edge');
  const padding = (card.get('padding') ?? '').split(/\s+/);
  assert.strictEqual(padding.length, 4);
  assert.notStrictEqual(Number.parseFloat(padding[3]), 0, 'the card keeps its content off the line');
  const list = ruleOf('.variant-list');
  const margin = (list.get('margin') ?? '').split(/\s+/);
  assert.strictEqual(margin.length, 4);
  assert.ok(Number.parseFloat(margin[3]) > 0, 'the cards are indented under the heading');
  assert.strictEqual(list.get('display'), 'flex');
  assert.strictEqual(list.get('flex-direction'), 'column');
  assert.ok(Number.parseFloat(list.get('gap') ?? '0') > 0, 'space between one card and the next');
  for (const rule of rules) {
    if (rule.selectors.some((selector) => selector.includes('variant-card'))) {
      assert.deepStrictEqual(rule.selectors, ['.variant-list li.variant-card'], 'the card has one rule of its own');
    }
  }
});

/** One recipe as the extension posts it, named `name` in the group `group`, holding the variants `variants` and the hidden `hidden`. */
function postedRecipe(
  name: string,
  group: string,
  variants: [string, string][] = [['default', group]],
  hidden: { name: string; origin: string }[] = [],
): unknown {
  return {
    name,
    group,
    fixed: false,
    variants: variants.map(([variant, origin], index) => ({ name: variant, origin, lines: ['echo <path>'], isDefault: index === 0 })),
    hidden,
  };
}

test('under Variants every recipe stands in one flat alphabetical list sorted case-insensitively, whatever it comes from and with no grouping by source, its variants in the order posted with the Deleted entries last', () => {
  const page = loadSettings();
  page.send({
    type: 'variants',
    variants: {
      state: 'read',
      recipes: [
        postedRecipe('Review requirements', 'shipped', [['default', 'shipped'], ['team', 'project'], ['mine', 'own'], ['custom 1', 'stored'], ['Antigravity', 'stored']], [
          { name: 'Zed', origin: 'shipped' },
          { name: 'Alpha', origin: 'own' },
        ]),
        postedRecipe('Finish mission', 'shipped'),
        postedRecipe('discuss-new-task', 'shipped'),
        postedRecipe('zebra checks', 'project'),
        postedRecipe('Ask the team', 'project'),
        postedRecipe('my own chain', 'own'),
        postedRecipe('Derive tasks', 'own'),
        postedRecipe('Batch of checks', 'own'),
        postedRecipe('answer-open-question', 'shipped'),
      ],
    },
  });
  assert.deepStrictEqual(
    variantEditRows(page).map(([name]) => name),
    [
      'answer-open-question',
      'Ask the team',
      'Batch of checks',
      'Derive tasks',
      'discuss-new-task',
      'Finish mission',
      'my own chain',
      'Review requirements',
      'zebra checks',
    ],
    'shipped, project, and own recipes stand in one list by name, a capital and its small letter sorting together',
  );
  const view = settingsView(page);
  assert.ok(view !== undefined);
  const part = view.all().filter((each) => each.has('variant-edits'));
  assert.strictEqual(part.length, 1);
  const children = part[0].children.filter((child): child is FakeElement => child instanceof FakeElement);
  assert.deepStrictEqual(
    children.map((child) => (child.has('section-body') ? 'body' : child.tagName)),
    ['h4', 'p', 'body'],
    'the section holds its heading, its line, and its body',
  );
  const body = children[2].children.filter((child): child is FakeElement => child instanceof FakeElement);
  assert.deepStrictEqual(
    body.map((child) => child.className),
    ['variant-filter', 'variant-recipes'],
    'the body holds the filter box, then the list of recipes',
  );
  assert.deepStrictEqual(
    body[1].children.map((child) => (child instanceof FakeElement && child.has('variant-recipe') ? 'recipe' : 'other')),
    Array.from({ length: 9 }, () => 'recipe'),
    'the recipes stand directly in their list beneath the filter box, with no group heading or block between them',
  );
  assert.deepStrictEqual(
    part[0].all().filter((each) => ['h4', 'h5'].includes(each.tagName)).map((each) => each.textContent),
    ['Variants', 'answer-open-question', 'Ask the team', 'Batch of checks', 'Derive tasks', 'discuss-new-task', 'Finish mission', 'my own chain', 'Review requirements', 'zebra checks'],
    'no heading names a source',
  );
  assert.deepStrictEqual(
    variantEditRows(page).find(([name]) => name === 'Review requirements')?.[1].map(([shown]) => shown),
    [
      ['default', 'shipped', 'Default'],
      ['team', "the project's"],
      ['mine', 'yours'],
      ['custom 1', 'stored'],
      ['Antigravity', 'stored'],
      ['Zed', 'shipped', 'Deleted'],
      ['Alpha', 'yours', 'Deleted'],
    ],
    "a recipe's variants keep the order posted, shipped, the project's, your own, then stored, with the Deleted entries last, none of them sorted",
  );

  const count = page.posted.length;
  focused(page, 'variant-rename-1-0').click();
  focused(page, 'variant-rename-8-0').click();
  assert.deepStrictEqual(
    page.posted.slice(count),
    [
      { type: 'renameVariant', recipe: 'Finish mission', variant: { name: 'default', origin: 'shipped' } },
      { type: 'renameVariant', recipe: 'answer-open-question', variant: { name: 'default', origin: 'shipped' } },
    ],
    "a control's focus key names its recipe by its place in what the extension posted, wherever the list draws it",
  );

  page.send({
    type: 'variants',
    variants: { state: 'read', recipes: [postedRecipe('review', 'own'), postedRecipe('Beta', 'shipped'), postedRecipe('Review', 'shipped'), postedRecipe('alpha', 'project')] },
  });
  assert.deepStrictEqual(
    variantEditRows(page).map(([name]) => name),
    ['alpha', 'Beta', 'review', 'Review'],
    'two names differing only in case keep the order posted',
  );
});

/** The Discord section as the extension posts it. */
function discordMessage(discord: unknown): { type: 'discord'; discord: unknown } {
  return { type: 'discord', discord };
}

const DISCORD_LINK = 'https://discord.com/oauth2/authorize?client_id=1100000000000000001&scope=bot&permissions=274877926416';

/** Every value of the Discord section posted: a token held for its application, a server, a category set, and two users who may act. */
const DISCORD_HELD = {
  credential: { state: 'held', application: { id: '1100000000000000001', name: 'Gurita bridge' }, link: DISCORD_LINK },
  serverId: '1300000000000000004',
  category: { name: 'Gurita missions', set: true },
  actingUsers: ['1400000000000000005', '1400000000000000006'],
  setup: { remembered: true },
};

/** No value of the Discord section posted: no token, no server, the folder's name as the category's, and no one who may act. */
const DISCORD_EMPTY = {
  credential: { state: 'none' },
  category: { name: 'gurita', set: false },
  actingUsers: [],
  setup: { remembered: false },
};

/** Each row of the Discord section, by its kind: its texts other than its label and its buttons' names, with whether each is disabled. */
function discordRows(page: Page): Record<string, { texts: string[]; buttons: [string, boolean][] }> {
  const rows: Record<string, { texts: string[]; buttons: [string, boolean][] }> = {};
  for (const row of sectionOf(page, 'discord').all().filter((each) => each.has('discord-value'))) {
    rows[row.dataset.kind] = {
      texts: row
        .all()
        .filter((each) => each !== row && each.tagName !== 'button' && each.tagName !== 'ul' && !each.has('value-label') && !each.has('discord-actions') && each.children.every((child) => !(child instanceof FakeElement)))
        .map((each) => each.textContent),
      buttons: row.all().filter((each) => each.tagName === 'button').map((each) => [each.textContent, each.disabled === true]),
    };
  }
  return rows;
}

test('the Discord section says its values are being read until the extension posts them', () => {
  const page = loadSettings();
  const section = sectionOf(page, 'discord');
  assert.deepStrictEqual(section.all().filter((each) => each.has('discord-reading')).map((each) => each.textContent), ['Reading the Discord settings…']);
  assert.deepStrictEqual(section.all().filter((each) => each.tagName === 'button' && !each.has('toggle')), [], 'no control is drawn before');
});

test('with no value set the Discord section offers Set token, Add the bot to a server disabled, Pick a server, the folder name noted, and no one who may act', () => {
  const page = loadSettings();
  page.send(discordMessage(DISCORD_EMPTY));
  assert.deepStrictEqual(discordRows(page), {
    credential: { texts: ["No bot's token is held."], buttons: [['Set token', false], ['Add the bot to a server', true]] },
    server: { texts: ['No server is set.'], buttons: [['Pick a server', false]] },
    category: { texts: ['gurita', "The project folder's name, until you change it."], buttons: [['Change', false]] },
    users: { texts: ['No one: nothing can be clicked in Discord until a user is listed.'], buttons: [['Add user', false]] },
    setup: { texts: ['Not set up.'], buttons: [['Set up Discord', false], ['Rebuild', true], ['Disconnect', true]] },
  });
  assert.deepStrictEqual(
    sectionOf(page, 'discord').all().filter((each) => each.has('discord-value')).map((each) => each.children[0] instanceof FakeElement ? (each.children[0] as FakeElement).textContent : ''),
    ['Bot', 'Server', 'Category', 'Who may act', 'Connection'],
    'the four values, each under its label, in that order, then the connection',
  );
  page.send(discordMessage({ ...DISCORD_EMPTY, category: { set: false } }));
  assert.deepStrictEqual(discordRows(page).category.texts, ['No folder is open, so no name stands until you set one.'], 'with no folder no name stands');
});

test("with every value set the Discord section shows the application the token belongs to and never the token, Replace and Remove, the server, the category with Use the folder's name, and each user as a chip", () => {
  const page = loadSettings();
  page.send(discordMessage(DISCORD_HELD));
  assert.deepStrictEqual(discordRows(page), {
    credential: {
      texts: ['A token is held for the application Gurita bridge.'],
      buttons: [['Replace', false], ['Remove', false], ['Add the bot to a server', false]],
    },
    server: { texts: ['1300000000000000004'], buttons: [['Pick a server', false]] },
    category: { texts: ['Gurita missions'], buttons: [['Change', false], ["Use the folder's name", false]] },
    users: {
      texts: ['1400000000000000005', '1400000000000000006'],
      buttons: [['×', false], ['×', false], ['Add user', false]],
    },
    setup: { texts: ['Set up: the category and its channels are remembered.'], buttons: [['Set up Discord', false], ['Rebuild', false], ['Disconnect', false]] },
  });
  const section = sectionOf(page, 'discord');
  const remove = section.all().find((each) => each.tagName === 'button' && each.textContent === 'Remove');
  assert.ok(remove !== undefined && remove.has('destructive'), 'Remove is drawn destructive');
  assert.deepStrictEqual(
    section.all().filter((each) => each.has('chip')).map((each) => each.dataset.value),
    ['1400000000000000005', '1400000000000000006'],
  );
  const add = named(page, 'Add the bot to a server');
  assert.strictEqual(
    add.title,
    'Open in the browser the link that adds the bot to a server, asking for View Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage Channels',
  );
  assert.ok(!section.all().some((each) => ['input', 'textarea'].includes(each.tagName)), 'nothing is typed on the section');
});

test("a token whose application could not be read is shown held with the cause, Replace and Remove offered and Add the bot to a server disabled", () => {
  const page = loadSettings();
  const cause = 'Discord refused to read the application the token belongs to: 401 401: Unauthorized (0).';
  page.send(discordMessage({ ...DISCORD_HELD, credential: { state: 'held', cause } }));
  assert.deepStrictEqual(discordRows(page).credential, {
    texts: [`A token is held, but the application it belongs to could not be read: ${cause}`],
    buttons: [['Replace', false], ['Remove', false], ['Add the bot to a server', true]],
  });
  assert.ok(sectionOf(page, 'discord').all().some((each) => each.has('discord-status') && each.has('failed')));
});

test("each Discord control posts its request to the extension, and the section changes only when the extension posts it again", () => {
  const page = loadSettings();
  page.send(discordMessage(DISCORD_HELD));
  const before = page.posted.length;
  for (const label of ['Replace', 'Remove', 'Add the bot to a server', 'Pick a server', 'Change', "Use the folder's name", 'Add user', 'Set up Discord', 'Rebuild', 'Disconnect']) {
    named(page, label).click();
  }
  const chip = sectionOf(page, 'discord').all().find((each) => each.has('chip-remove'));
  assert.ok(chip !== undefined);
  chip.click();
  assert.deepStrictEqual(page.posted.slice(before), [
    { type: 'setDiscordToken' },
    { type: 'removeDiscordToken' },
    { type: 'addDiscordBot' },
    { type: 'pickDiscordServer' },
    { type: 'setDiscordCategory' },
    { type: 'resetDiscordCategory' },
    { type: 'addDiscordUser' },
    { type: 'setUpDiscord' },
    { type: 'rebuildDiscord' },
    { type: 'disconnectDiscord' },
    { type: 'removeDiscordUser', user: '1400000000000000005' },
  ]);
  assert.strictEqual(discordRows(page).credential.texts[0], 'A token is held for the application Gurita bridge.', 'nothing is drawn until the extension posts it');
  page.send(discordMessage(DISCORD_EMPTY));
  named(page, 'Set token').click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'setDiscordToken' }, 'Set token asks for the token as Replace does');
});

test('a disconnected project says so on the Connection row, Set up Discord offered and Disconnect disabled until a setup of this session is there to clear', () => {
  const page = loadSettings();
  page.send(discordMessage({ ...DISCORD_HELD, setup: { remembered: true, disconnected: true } }));
  assert.deepStrictEqual(discordRows(page).setup, {
    texts: ['Disconnected: nothing is sent to Discord until Set up Discord takes up the category, its channels, and their posts again.'],
    buttons: [['Set up Discord', false], ['Rebuild', true], ['Disconnect', true]],
  });
  page.send(discordMessage({ ...DISCORD_HELD, setup: { remembered: true, disconnected: true, run: { state: 'failed', steps: [] } } }));
  assert.deepStrictEqual(discordRows(page).setup.buttons, [['Set up Discord', false], ['Rebuild', true], ['Disconnect', false]]);
});

test('a project holding an earlier layout says on the Connection row that a rebuild is needed, whatever else the row says, with Rebuild offered, until it is rebuilt', () => {
  const page = loadSettings();
  const draw = (setup: object) => {
    page.send(discordMessage({ ...DISCORD_HELD, setup: { remembered: true, ...setup } }));
    return discordRows(page).setup;
  };
  const needed = 'The layout has changed and a rebuild is needed: nothing is sent to Discord until Rebuild makes the new one.';
  const enabled = [['Set up Discord', false], ['Rebuild', false], ['Disconnect', false]];
  const disabled = [['Set up Discord', true], ['Rebuild', true], ['Disconnect', true]];
  assert.deepStrictEqual(draw({ layoutChanged: true }), { texts: [needed], buttons: enabled });
  for (const [run, line, buttons] of [
    [{ state: 'going' }, 'Setting up Discord…', disabled],
    [{ state: 'failed', steps: [] }, 'The setup stopped at a step that failed.', enabled],
    [{ state: 'asking', rebuild: true }, 'Rebuild asks first: nothing is removed until you confirm what it would remove.', disabled],
    [{ state: 'going', rebuild: true }, 'Rebuilding what stands in Discord…', disabled],
    [{ state: 'failed', rebuild: true, steps: [] }, 'The rebuild stopped at a step that failed.', enabled],
  ] as const) {
    assert.deepStrictEqual(draw({ layoutChanged: true, run }), { texts: [`${needed} ${line}`], buttons });
  }
  assert.deepStrictEqual(draw({ layoutChanged: true, disconnected: true }), {
    texts: ['Disconnected, and the layout has changed since, so a rebuild is needed: click Set up Discord, then Rebuild.'],
    buttons: [['Set up Discord', false], ['Rebuild', true], ['Disconnect', true]],
  });
  assert.deepStrictEqual(draw({ run: { state: 'passed', rebuild: true, categoryName: 'Gurita missions', steps: [] } }).texts, ['Rebuilt: the category Gurita missions holds the new layout and is connected.']);
});

/** The rows Set up Discord drew beneath the Connection row: each one's mark, its text, and whether it failed. */
function setupSteps(page: Page): [string, string, boolean][] {
  return sectionOf(page, 'discord')
    .all()
    .filter((each) => each.tagName === 'li' && each.dataset.passed !== undefined)
    .map((each) => [
      (each.children[0] as FakeElement).textContent,
      (each.children[1] as FakeElement).textContent,
      each.has('failed'),
    ]);
}

test('while Set up Discord runs the Connection row says so with all its buttons disabled, and no step is drawn', () => {
  const page = loadSettings();
  page.send(discordMessage({ ...DISCORD_HELD, setup: { remembered: false, run: { state: 'going' } } }));
  assert.deepStrictEqual(discordRows(page).setup, { texts: ['Setting up Discord…'], buttons: [['Set up Discord', true], ['Rebuild', true], ['Disconnect', true]] });
  assert.deepStrictEqual(setupSteps(page), []);
});

test('once every step passed the Connection row names the category and each step is drawn with ✓, Disconnect offered', () => {
  const page = loadSettings();
  const steps = [
    'Read the application the token belongs to',
    'Check the bot is in the server, holding its permissions',
    'Take or create the category',
    'Create finished-missions where missing',
    'Remember the ids',
    'Open the Gateway connection',
  ];
  page.send(discordMessage({ ...DISCORD_HELD, setup: { remembered: true, run: { state: 'passed', categoryName: 'Gurita missions', steps: steps.map((step) => ({ step, passed: true })) } } }));
  assert.deepStrictEqual(discordRows(page).setup, {
    texts: ['Every check passes: the category Gurita missions is set up and connected.'],
    buttons: [['Set up Discord', false], ['Rebuild', false], ['Disconnect', false]],
  });
  assert.deepStrictEqual(setupSteps(page), steps.map((step) => ['✓', step, false]));
});

test('a setup that stopped draws each step passed with ✓ and the one that failed with ✗ and its cause, in the error colour', () => {
  const page = loadSettings();
  page.send(discordMessage({
    ...DISCORD_EMPTY,
    setup: {
      remembered: false,
      run: {
        state: 'failed',
        steps: [
          { step: 'Read the application the token belongs to', passed: true },
          { step: 'Check the bot is in the server, holding its permissions', passed: false, cause: 'The bot is not in the server 1300000000000000004.' },
        ],
      },
    },
  }));
  assert.deepStrictEqual(discordRows(page).setup, {
    texts: ['The setup stopped at a step that failed.'],
    buttons: [['Set up Discord', false], ['Rebuild', true], ['Disconnect', false]],
  });
  assert.deepStrictEqual(setupSteps(page), [
    ['✓', 'Read the application the token belongs to', false],
    ['✗', 'Check the bot is in the server, holding its permissions: The bot is not in the server 1300000000000000004.', true],
  ]);
  assert.ok(sectionOf(page, 'discord').all().some((each) => each.has('discord-connection') && each.has('failed')));
});

test('Rebuild is offered while the token is held, the server set, and the category remembered, whatever the connection, and not before a setup or after a Disconnect', () => {
  const page = loadSettings();
  const offered = (discord: object): boolean => {
    page.send(discordMessage(discord));
    return discordRows(page).setup.buttons.some(([label, disabled]) => label === 'Rebuild' && !disabled);
  };
  const { serverId: _, ...noServer } = DISCORD_HELD;
  const down = { state: 'checked', rows: [{ fact: 'connection', passed: false, text: 'The Gateway connection is not open.' }] };
  page.send({ type: 'discordCheck', check: down });
  assert.strictEqual(offered(DISCORD_HELD), true, 'with the connection down');
  assert.strictEqual(offered({ ...DISCORD_HELD, credential: { state: 'held', cause: 'Discord could not be reached.' } }), true, 'the token held, its application unread');
  assert.strictEqual(offered({ ...DISCORD_HELD, setup: { remembered: true, run: { state: 'failed', rebuild: true, steps: [] } } }), true, 'after a rebuild that stopped');
  assert.strictEqual(offered({ ...DISCORD_HELD, credential: { state: 'none' } }), false, 'with no token');
  assert.strictEqual(offered(noServer), false, 'with no server');
  assert.strictEqual(offered({ ...DISCORD_HELD, setup: { remembered: false } }), false, 'before a setup');
  assert.strictEqual(offered({ ...DISCORD_HELD, setup: { remembered: true, disconnected: true } }), false, 'after a Disconnect');
});

test('a rebuild is drawn on the Connection row as a setup is: a line while it asks and while it runs with every button disabled, then its steps with how it ended', () => {
  const page = loadSettings();
  page.send({ type: 'discordCheck', check: { state: 'checked', rows: [] } });
  const draw = (run: object) => {
    page.send(discordMessage({ ...DISCORD_HELD, setup: { remembered: true, run: { ...run, rebuild: true } } }));
    return discordRows(page).setup;
  };
  const disabled = [['Set up Discord', true], ['Rebuild', true], ['Disconnect', true]];
  for (const [state, line] of [['asking', 'Rebuild asks first: nothing is removed until you confirm what it would remove.'], ['going', 'Rebuilding what stands in Discord…']]) {
    assert.deepStrictEqual(draw({ state }), { texts: [line], buttons: disabled });
    assert.deepStrictEqual(setupSteps(page), []);
    assert.strictEqual(discordCheckDrawn(page).again.disabled, true, 'and Check again with them');
  }
  const enabled = [['Set up Discord', false], ['Rebuild', false], ['Disconnect', false]];
  const step = 'Remove every channel standing in the category';
  assert.deepStrictEqual(draw({ state: 'passed', categoryName: 'Gurita missions', steps: [{ step, passed: true }] }), {
    texts: ['Rebuilt: the category Gurita missions holds the new layout and is connected.'],
    buttons: enabled,
  });
  assert.deepStrictEqual(setupSteps(page), [['✓', step, false]]);
  assert.deepStrictEqual(draw({ state: 'failed', steps: [{ step, passed: false, cause: 'Refused.' }] }), { texts: ['The rebuild stopped at a step that failed.'], buttons: enabled });
  assert.deepStrictEqual(setupSteps(page), [['✗', `${step}: Refused.`, true]]);
});

/** The Discord check as drawn: its state, each row's mark, text, and whether it is in the error colour, its lines, and its Check again. */
function discordCheckDrawn(page: Page): { state: string; rows: [string, string, boolean][]; lines: string[]; again: FakeElement } {
  const block = sectionOf(page, 'discord').all().find((each) => each.has('discord-check'));
  assert.ok(block !== undefined, 'the check is drawn');
  const again = block.all().find((each) => each.tagName === 'button');
  assert.ok(again !== undefined && again.textContent === 'Check again');
  return {
    state: block.dataset.check,
    rows: block
      .all()
      .filter((each) => each.tagName === 'li' && each.dataset.fact !== undefined)
      .map((each) => [(each.children[0] as FakeElement).textContent, (each.children[1] as FakeElement).textContent, each.has('failed')]),
    lines: block.all().filter((each) => each.tagName === 'p').map((each) => each.textContent),
    again,
  };
}

test('the Discord check is drawn beside Set up Discord as the harness check is: a line while it runs, then one row per fact with ✓ or ✗ before its text, the failed rows in the error colour, and Check again', () => {
  const page = loadSettings();
  page.send(discordMessage(DISCORD_HELD));
  const unposted = discordCheckDrawn(page);
  assert.deepStrictEqual([unposted.state, unposted.lines, unposted.rows, unposted.again.disabled], ['none', ['Checking Discord…'], [], true]);

  page.send({ type: 'discordCheck', check: { state: 'running' } });
  const running = discordCheckDrawn(page);
  assert.deepStrictEqual([running.state, running.lines, running.again.disabled], ['running', ['Checking Discord…'], true], 'Check again is disabled while the check runs');

  const rows = [
    { fact: 'credential', passed: true, text: "The bot's token reads: it belongs to the application Gurita bridge." },
    { fact: 'server', passed: true, text: 'The bot is in the server 1300000000000000004.' },
    { fact: 'permission', permission: 'View Channels', passed: true, text: 'The bot holds View Channels.' },
    { fact: 'permission', permission: 'Embed Links', passed: false, text: "The bot lacks Embed Links in the server: grant it to the bot's role, or add the bot again through Add the bot to a server." },
    { fact: 'category', passed: false, text: 'No category stands under Gurita missions: Set up Discord creates it with finished-missions.' },
    { fact: 'connection', passed: true, text: 'The Gateway connection is up.' },
  ];
  page.send({ type: 'discordCheck', check: { state: 'checked', rows } });
  const checked = discordCheckDrawn(page);
  assert.strictEqual(checked.state, 'checked');
  assert.deepStrictEqual(checked.lines, []);
  assert.deepStrictEqual(checked.rows, rows.map((row) => [row.passed ? '✓' : '✗', row.text, !row.passed]));
  assert.strictEqual(checked.again.disabled, false);
  assert.deepStrictEqual(setupSteps(page), [], "the check's rows are not drawn as the setup's steps");
  const count = page.posted.length;
  checked.again.click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'checkDiscord' }], 'Check again asks the extension to check afresh');

  page.send(discordMessage({ ...DISCORD_HELD, setup: { remembered: true, run: { state: 'going' } } }));
  assert.strictEqual(discordCheckDrawn(page).again.disabled, true, 'Check again is disabled while a setup runs');
  assert.deepStrictEqual(discordCheckDrawn(page).rows.length, rows.length, 'the rows kept stay drawn');

  page.send({ type: 'discordCheck', check: { state: 'failed', cause: 'boom' } });
  page.send(discordMessage(DISCORD_HELD));
  const failed = discordCheckDrawn(page);
  assert.deepStrictEqual([failed.state, failed.lines, failed.rows, failed.again.disabled], ['failed', ['The Discord check could not be run.'], [], false]);
});

/** Each of the window's eight sections: its own class, its heading, and the line it opens on. */
const SECTIONS: [string, string, string][] = [
  ['harnesses', 'Harnesses', 'The harnesses a line can run on: what the check found of each, its Gurita plugin, and whether its variants are offered.'],
  ['harness-values', 'Models and efforts', "The models and efforts each harness's dropdowns offer, kept for all your projects."],
  ['default-assignment', 'Default task assignment', 'The harness, model, and effort a task runs under when nothing else assigns it, kept for all your projects.'],
  ['run-assignments', 'Auto-assign and guideline runs', 'The harness, model, and effort each run the extension owns starts under, kept for all your projects.'],
  [
    'guideline',
    'Task assignment guideline',
    "Writes task_assignment_guideline.md, the guideline Auto-assign follows, in the project root with you, in an interactive session in a terminal under the Assignment guideline run's values.",
  ],
  [
    'principles',
    'Answer decision principles',
    "Trains answer_decision_principles.md, the principles recommendations weigh, in the project root from the answers of the missions finished since its last training, with you, in an interactive session in a terminal under the Principle training run's values.",
  ],
  ['variant-edits', 'Variants', 'Every action recipe in alphabetical order, each with its variants: where a variant comes from, which is the default, and its lines.'],
  ['discord', 'Discord', 'Connects this project to a Discord server through a bot of its own: its token, the server, the category, and who may act, kept for this project alone.'],
];

/** Each section the window draws, in its order: its own class, then the tag, class, and text of its first two children. */
function sectionOpenings(page: Page): [string, [string, string, string][]][] {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  return view
    .children.filter((child): child is FakeElement => child instanceof FakeElement && child.has('settings-section'))
    .map((each) => [
      each.className.split(' ').filter((name) => name !== 'settings-section').join(' '),
      each.children
        .filter((child): child is FakeElement => child instanceof FakeElement)
        .slice(0, 2)
        .map((child): [string, string, string] => [child.tagName, child.className, child.textContent]),
    ]);
}

test('every one of the eight sections opens, directly beneath its heading, on a line saying what it holds, before anything is posted, once everything is, and when its read failed', () => {
  const opened: [string, [string, string, string][]][] = SECTIONS.map(([name, heading, line]) => [
    name,
    [
      ['h4', 'collapsible', heading],
      ['p', 'section-line', line],
    ],
  ]);
  const page = loadSettings();
  assert.deepStrictEqual(sectionOpenings(page), opened, 'before the extension posts anything');
  const view = settingsView(page);
  assert.ok(view !== undefined);
  assert.deepStrictEqual(
    view.children.filter((child): child is FakeElement => child instanceof FakeElement).map((child) => (child.has('settings-section') ? 'section' : child.tagName)),
    ['h3', 'nav', 'section', 'section', 'section', 'section', 'section', 'section', 'section', 'section'],
    'the window holds its heading, the row of anchors, and the eight sections, nothing else standing between them',
  );
  assert.strictEqual(view.all().filter((each) => each.has('section-line')).length, 8, 'one such line a section');

  page.send(CHECKED);
  page.send(harnessSettings({ claude: true, antigravity: false, codex: true }));
  page.send(harnessListsMessage(LISTS));
  page.send(defaultMessage({ harness: 'claude', model: 'opus', effort: 'high', set: false }));
  page.send(runsMessage(
    { harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
  ));
  page.send({ type: 'guideline', guideline: { state: 'read', stands: true } });
  page.send({ type: 'principles', principles: { state: 'read', stands: true, count: 2 } });
  page.send(VARIANTS);
  page.send(discordMessage(DISCORD_HELD));
  assert.deepStrictEqual(sectionOpenings(page), opened, 'once every part is posted');
  const drawn = settingsView(page);
  assert.ok(drawn !== undefined);
  assert.strictEqual(drawn.all().filter((each) => each.has('section-line')).length, 8, 'no line is drawn twice');
  for (const [, , line] of SECTIONS) {
    assert.strictEqual(texts(page).filter((text) => text === line).length, 1, `${line} stands once`);
  }

  const cause = 'The variant store /home/x/.gurita/variants.json is not JSON.';
  page.send({ type: 'harnessCheck', check: { state: 'failed', cause } });
  page.send({ type: 'harnessSettings', settings: { state: 'failed', cause } });
  page.send({ type: 'harnessLists', lists: { state: 'failed', cause } });
  page.send({ type: 'defaultAssignment', assignment: { state: 'failed', cause } });
  page.send({ type: 'runAssignments', runs: [{ run: 'assign', state: 'failed', cause }, { run: 'guideline', state: 'failed', cause }, { run: 'training', state: 'failed', cause }] });
  page.send({ type: 'guideline', guideline: { state: 'noFolder' } });
  page.send({ type: 'principles', principles: { state: 'failed', stands: false, cause } });
  page.send({ type: 'variants', variants: { state: 'failed', cause } });
  page.send(discordMessage({ ...DISCORD_HELD, credential: { state: 'held', cause } }));
  assert.deepStrictEqual(sectionOpenings(page), opened, 'when every read failed, the line standing above the cause');
});

test('the eight sections are set apart: each a block of the one shared class, which the stylesheet borders and spaces from the next', () => {
  const page = loadSettings();
  page.send(VARIANTS);
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  const blocks = view.all().filter((each) => each.has('settings-section'));
  assert.deepStrictEqual(
    blocks.map((each) => [each.tagName, each.className]),
    SECTIONS.map(([name]) => ['div', `${name} settings-section`]),
    'each section is one block carrying its own class and the shared one',
  );
  assert.ok(blocks.every((each) => each.all().every((inner) => inner === each || !inner.has('settings-section'))), 'no section stands inside another');

  const rules = stylesheetRules();
  const ruleOf = (selector: string): Map<string, string> => {
    const found = rules.filter((rule) => rule.selectors.includes(selector));
    assert.strictEqual(found.length, 1, `one rule selects ${selector}`);
    return found[0].declarations;
  };
  const section = ruleOf('.settings .settings-section');
  assert.match(section.get('border') ?? '', /^[1-9]\d*px solid var\(--vscode-[a-zA-Z-]+\)$/, 'a solid border in a theme colour around each section');
  const margin = (section.get('margin') ?? '').split(/\s+/);
  assert.ok(Number.parseFloat(margin[0]) > 0, 'space between one section and the next');
  const padding = (section.get('padding') ?? '').split(/\s+/);
  assert.ok(padding.length >= 2 && Number.parseFloat(padding[1]) > 0, 'the section keeps its content off its border');
  for (const rule of rules) {
    if (rule.selectors.some((selector) => selector.includes('settings-section'))) {
      assert.deepStrictEqual(rule.selectors, ['.settings .settings-section'], 'the section block has one rule of its own');
    }
  }
  const line = ruleOf('.settings .section-line');
  assert.ok(Number.parseFloat(line.get('opacity') ?? '1') < 1, "a section's line is muted beneath its heading");
});

/** The section of class `name` as the window draws it. */
function sectionOf(page: Page, name: string): FakeElement {
  const view = settingsView(page);
  assert.ok(view !== undefined, 'the window is drawn');
  const found = view.children.find((child): child is FakeElement => child instanceof FakeElement && child.has('settings-section') && child.has(name));
  assert.ok(found !== undefined, `no section ${name}`);
  return found;
}

/** The collapse toggle in the heading `heading`. */
function toggleOf(heading: FakeElement): FakeElement {
  const found = heading.children.find((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'button' && child.has('toggle'));
  assert.ok(found !== undefined, `no toggle in ${heading.textContent}`);
  return found;
}

/** Each section, by its class: whether it is drawn expanded, its toggle marked so, its body shown, and its heading and line shown either way. */
function sectionStates(page: Page): Record<string, boolean> {
  const states: Record<string, boolean> = {};
  for (const [name] of SECTIONS) {
    const part = sectionOf(page, name);
    const children = part.children.filter((child): child is FakeElement => child instanceof FakeElement);
    const [heading, line, body] = children;
    assert.ok(!heading.hidden && !line.hidden, `${name} keeps its heading and its line in either state`);
    assert.ok(body.has('section-body'));
    const open = toggleOf(heading).getAttribute('aria-expanded') === 'true';
    assert.strictEqual(body.hidden, !open, `${name}'s body is shown exactly while its toggle is marked expanded`);
    assert.strictEqual(part.has('collapsed'), !open);
    states[name] = open;
  }
  return states;
}

/** Each recipe under Variants, by its name: whether it is drawn expanded, its toggle marked so and everything beneath its heading shown. */
function recipeStates(page: Page): Record<string, boolean> {
  const states: Record<string, boolean> = {};
  for (const block of sectionOf(page, 'variant-edits').all().filter((each) => each.has('variant-recipe'))) {
    const children = block.children.filter((child): child is FakeElement => child instanceof FakeElement);
    const [heading, ...rest] = children;
    assert.strictEqual(heading.tagName, 'h5');
    assert.ok(!heading.hidden, 'the recipe keeps its heading in either state');
    const open = toggleOf(heading).getAttribute('aria-expanded') === 'true';
    assert.ok(rest.length > 0 && rest.every((each) => each.hidden === !open), `${block.dataset.recipe}'s note and variants are shown exactly while its toggle is marked expanded`);
    states[block.dataset.recipe] = open;
  }
  return states;
}

const ALL_SECTIONS_OPEN = Object.fromEntries(SECTIONS.map(([name]) => [name, true]));
const ALL_RECIPES_CLOSED = { 'discuss-new-mission-idea': false, 'Mine everywhere': false, 'Review requirements': false };

test('a sticky row of anchors beneath the heading leads to each of the eight sections, in their order, and an anchor opens a collapsed section and scrolls it into view', () => {
  const page = loadSettings();
  page.send(VARIANTS);
  const view = settingsView(page);
  assert.ok(view !== undefined);
  const navs = view.all().filter((each) => each.tagName === 'nav');
  assert.strictEqual(navs.length, 1, 'one row of anchors');
  const nav = navs[0];
  assert.ok(nav.has('settings-nav'));
  assert.strictEqual(nav.getAttribute('aria-label'), 'Settings sections');
  const anchors = nav.children.filter((child): child is FakeElement => child instanceof FakeElement);
  assert.deepStrictEqual(
    anchors.map((each) => [each.tagName, each.textContent, each.href]),
    SECTIONS.map(([name, heading]) => ['a', heading, `#section-${name}`]),
    'one anchor per section, named by its heading, in their order',
  );
  for (const [name] of SECTIONS) {
    assert.strictEqual(sectionOf(page, name).id, `section-${name}`, `the anchor's target is the ${name} section`);
  }

  const rules = stylesheetRules();
  const ruleOf = (selector: string): Map<string, string> => {
    const found = rules.filter((rule) => rule.selectors.includes(selector));
    assert.strictEqual(found.length, 1, `one rule selects ${selector}`);
    return found[0].declarations;
  };
  const sticky = ruleOf('.settings-nav');
  assert.strictEqual(sticky.get('position'), 'sticky');
  assert.strictEqual(sticky.get('top'), '0');
  assert.match(sticky.get('background') ?? '', /^var\(--vscode-editor-background\)$/, 'opaque over what scrolls beneath it');
  assert.ok(Number.parseFloat(ruleOf('.settings .settings-section').get('scroll-margin-top') ?? '0') > 0, 'a section scrolled to stands beneath the row');

  toggleOf(sectionOf(page, 'harness-values').children[0] as FakeElement).click();
  assert.strictEqual(sectionStates(page)['harness-values'], false);
  const count = page.saved.length;
  const anchor = anchors[1];
  anchor.click();
  assert.strictEqual(sectionStates(page)['harness-values'], true, 'the anchor opens its collapsed section');
  assert.strictEqual(sectionOf(page, 'harness-values').scrolledTo, true, 'and scrolls it into view');
  assert.deepStrictEqual(page.saved.slice(count), [{ window: 'settings', sections: { 'harness-values': true }, recipes: {} }], 'the opening is saved');
  anchors[0].click();
  assert.strictEqual(page.saved.length, count + 1, 'an anchor to an expanded section changes nothing saved');
  assert.strictEqual(sectionOf(page, 'harnesses').scrolledTo, true);
  assert.deepStrictEqual(page.posted.filter((each) => (each as { type: string }).type !== 'ready'), [], 'navigating posts nothing to the extension');
});

test("the extension's openSection opens the Discord section as its anchor does, expanding it where collapsed and scrolling it into view, and a name no section has changes nothing", () => {
  const page = loadSettings();
  page.send(VARIANTS);
  toggleOf(sectionOf(page, 'discord').children[0] as FakeElement).click();
  assert.strictEqual(sectionStates(page).discord, false);
  const count = page.saved.length;
  page.send({ type: 'openSection', section: 'discord' });
  assert.strictEqual(sectionStates(page).discord, true, 'the collapsed section is opened');
  assert.strictEqual(sectionOf(page, 'discord').scrolledTo, true, 'and scrolled into view');
  assert.deepStrictEqual(page.saved.slice(count), [{ window: 'settings', sections: { discord: true }, recipes: {} }], 'the opening is saved');
  const saved = page.saved.length;
  page.send({ type: 'openSection', section: 'nowhere' });
  assert.strictEqual(page.saved.length, saved, 'an unknown section opens nothing');
  assert.deepStrictEqual(page.posted.filter((each) => (each as { type: string }).type !== 'ready'), [], 'opening posts nothing to the extension');
});

test('every section opens expanded and every recipe under Variants collapsed by default, a collapsed one keeping its heading and hiding the rest', () => {
  const page = loadSettings();
  page.send(CHECKED);
  page.send(VARIANTS);
  assert.deepStrictEqual(sectionStates(page), ALL_SECTIONS_OPEN);
  assert.deepStrictEqual(recipeStates(page), ALL_RECIPES_CLOSED);
  for (const block of sectionOf(page, 'variant-edits').all().filter((each) => each.has('variant-recipe'))) {
    const heading = block.children[0] as FakeElement;
    assert.ok(heading.has('collapsible'));
    const toggle = toggleOf(heading);
    assert.strictEqual(toggle.getAttribute('aria-label'), `Expand ${block.dataset.recipe}`);
    assert.strictEqual(toggle.textContent, '▸');
  }
  const toggle = toggleOf(sectionOf(page, 'harnesses').children[0] as FakeElement);
  assert.strictEqual(toggle.getAttribute('aria-label'), 'Collapse Harnesses');
  assert.strictEqual(toggle.textContent, '▾');
  assert.deepStrictEqual(page.saved, [{ window: 'settings', sections: {}, recipes: {} }], 'the defaults are saved as no toggle at all');
  const hidden = stylesheetRules().filter((rule) => rule.selectors.includes('.settings [hidden]'));
  assert.strictEqual(hidden.length, 1);
  assert.strictEqual(hidden[0].declarations.get('display'), 'none', 'what a collapsed block hides is taken out of the layout, a flex list included');
});

test("a section's or a recipe's toggle, or a click on its heading, collapses or expands it, saved with setState beside the window's name, and a redraw keeps it", () => {
  const page = loadSettings();
  page.send(VARIANTS);
  const harnesses = sectionOf(page, 'harnesses').children[0] as FakeElement;
  toggleOf(harnesses).click();
  assert.deepStrictEqual(sectionStates(page), { ...ALL_SECTIONS_OPEN, harnesses: false });
  assert.deepStrictEqual(page.saved[page.saved.length - 1], { window: 'settings', sections: { harnesses: false }, recipes: {} });
  const review = sectionOf(page, 'variant-edits')
    .all()
    .find((each) => each.has('variant-recipe') && each.dataset.recipe === 'Review requirements');
  assert.ok(review !== undefined);
  (review.children[0] as FakeElement).click();
  assert.deepStrictEqual(recipeStates(page), { ...ALL_RECIPES_CLOSED, 'Review requirements': true }, 'a click on the heading works the toggle');
  assert.deepStrictEqual(page.saved[page.saved.length - 1], {
    window: 'settings',
    sections: { harnesses: false },
    recipes: { 'Review requirements': true },
  });
  assert.strictEqual(toggleOf(review.children[0] as FakeElement).getAttribute('aria-label'), 'Collapse Review requirements');

  page.send(CHECKED);
  page.send(VARIANTS);
  assert.deepStrictEqual(sectionStates(page), { ...ALL_SECTIONS_OPEN, harnesses: false }, 'a redraw from what the extension posts keeps the sections');
  assert.deepStrictEqual(recipeStates(page), { ...ALL_RECIPES_CLOSED, 'Review requirements': true }, 'and the recipes');
  toggleOf(sectionOf(page, 'harnesses').children[0] as FakeElement).click();
  assert.deepStrictEqual(sectionStates(page), ALL_SECTIONS_OPEN);
  assert.deepStrictEqual(page.saved[page.saved.length - 1], {
    window: 'settings',
    sections: { harnesses: true },
    recipes: { 'Review requirements': true },
  });
  assert.deepStrictEqual(page.posted.filter((each) => (each as { type: string }).type !== 'ready'), [], 'collapsing posts nothing to the extension');
});

test('on every load the page reads the saved state back with getState, drawing each section and recipe as saved and saving it again, and a load with no state starts from the defaults', () => {
  const saved = {
    window: 'settings',
    sections: { harnesses: false, guideline: false, 'variant-edits': true },
    recipes: { 'Mine everywhere': true, 'discuss-new-mission-idea': false, Gone: true },
  };
  const page = loadScript('settings.js', undefined, { state: saved });
  page.send({ type: 'workspace', folderOpen: false, desktopOffered: true });
  page.send(VARIANTS);
  assert.deepStrictEqual(sectionStates(page), { ...ALL_SECTIONS_OPEN, harnesses: false, guideline: false }, 'the sections come back as saved, the tab shown again or the window restored');
  assert.deepStrictEqual(recipeStates(page), { ...ALL_RECIPES_CLOSED, 'Mine everywhere': true }, 'and the recipes');
  assert.deepStrictEqual(page.saved[0], saved, 'the state read back is saved again before anything is posted');

  const junk = loadScript('settings.js', undefined, { state: { window: 'settings', sections: { harnesses: 'no' }, recipes: ['x'] } });
  junk.send(VARIANTS);
  assert.deepStrictEqual(sectionStates(junk), ALL_SECTIONS_OPEN, 'an entry that is not a boolean is not read');
  assert.deepStrictEqual(recipeStates(junk), ALL_RECIPES_CLOSED);
  assert.deepStrictEqual(junk.saved[0], { window: 'settings', sections: {}, recipes: {} });

  const fresh = loadSettings();
  fresh.send(VARIANTS);
  assert.deepStrictEqual(sectionStates(fresh), ALL_SECTIONS_OPEN, 'a window closed and opened again, holding no state, starts from the defaults');
  assert.deepStrictEqual(recipeStates(fresh), ALL_RECIPES_CLOSED);
});

const CODEX_FINISH_LINE = "codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high;";
const OPUS_LINE = 'claude -p "/gurita:finish-mission --mission <path>" --model opus --effort high;';
const SONNET_LINE = 'claude -p "/gurita:review-mission-requirements --mission <path>" --model sonnet;';

/**
 * A variant list the filter box narrows, each line posted with what the filter matches it by: a
 * chain whose variants run on Antigravity, on Claude Code, and on a shell step then Claude Code's
 * sonnet, with a deleted variant; a button recipe on Claude Code's opus and on Codex; and an own
 * recipe of one shell step.
 */
const FILTERABLE = {
  type: 'variants',
  variants: {
    state: 'read',
    recipes: [
      {
        name: 'Review requirements',
        group: 'shipped',
        fixed: false,
        variants: [
          { name: 'Gemini', origin: 'shipped', lines: [AGY_LINE], matches: [{ harness: 'antigravity', model: 'gemini-4-argon' }], isDefault: true },
          { name: 'default', origin: 'shipped', lines: [CLAUDE_LINE], matches: [{ harness: 'claude', model: 'fable' }], isDefault: false },
          { name: 'Two steps', origin: 'stored', lines: ['echo <path>', SONNET_LINE], matches: [null, { harness: 'claude', model: 'sonnet' }], isDefault: false },
        ],
        hidden: [{ name: 'Claude Code', origin: 'shipped' }],
      },
      {
        name: 'Finish mission',
        group: 'shipped',
        fixed: true,
        variants: [
          { name: 'default', origin: 'shipped', lines: [OPUS_LINE], matches: [{ harness: 'claude', model: 'opus' }], isDefault: true },
          { name: 'Codex', origin: 'shipped', lines: [CODEX_FINISH_LINE], matches: [{ harness: 'codex', model: 'gpt-5.5' }], isDefault: false },
        ],
        hidden: [],
      },
      { name: 'Mine everywhere', group: 'own', fixed: false, variants: [{ name: 'default', origin: 'own', lines: ['echo <path>'], matches: [null], isDefault: true }], hidden: [] },
    ],
  },
};

/** The filter box above the recipes under Variants. */
function filterBox(page: Page): FakeElement {
  const found = sectionOf(page, 'variant-edits').all().filter((each) => each.tagName === 'input');
  assert.strictEqual(found.length, 1, 'one filter box');
  return found[0];
}

/** Each recipe listed under Variants: its name, whether it is drawn expanded, and its variants' names, the deleted ones marked. */
function listedRecipes(page: Page): [string, boolean, string[]][] {
  const states = recipeStates(page);
  return sectionOf(page, 'variant-edits')
    .all()
    .filter((each) => each.has('variant-recipe'))
    .map((block) => [
      block.dataset.recipe,
      states[block.dataset.recipe],
      block
        .all()
        .filter((item) => item.has('variant'))
        .map((item) => (item.has('deleted') ? `${item.dataset.variant} (deleted)` : item.dataset.variant)),
    ]);
}

/** Every recipe of `FILTERABLE` as drawn with no filter and nothing toggled: all listed whole, collapsed. */
const UNFILTERED: [string, boolean, string[]][] = [
  ['Finish mission', false, ['default', 'Codex']],
  ['Mine everywhere', false, ['default']],
  ['Review requirements', false, ['Gemini', 'default', 'Two steps', 'Claude Code (deleted)']],
];

test('under Variants a filter box stands above the recipes, empty, listing every recipe whole until text is typed', () => {
  const page = loadSettings();
  page.send(FILTERABLE);
  const box = filterBox(page);
  assert.strictEqual(box.type, 'search');
  assert.strictEqual(box.value, '');
  assert.strictEqual(box.getAttribute('aria-label'), 'Filter the recipes by action name, recipe name, harness, or model');
  assert.strictEqual(box.title, 'Filter the recipes by action name, recipe name, harness, or model');
  assert.strictEqual((box as unknown as { placeholder: string }).placeholder, 'Filter by action, recipe, harness, or model');
  assert.strictEqual(box.dataset.focus, 'variant-filter', 'it keeps the focus through a redraw');
  const body = sectionOf(page, 'variant-edits').all().find((each) => each.has('section-body'));
  assert.ok(body !== undefined);
  assert.strictEqual(body.children[0], box, 'the box stands first in the section, above the recipes');
  assert.deepStrictEqual(listedRecipes(page), UNFILTERED);
  box.input('   ');
  assert.deepStrictEqual(listedRecipes(page), UNFILTERED, 'blanks alone filter nothing');
  assert.deepStrictEqual(page.posted.filter((each) => (each as { type: string }).type !== 'ready'), [], 'filtering posts nothing to the extension');

  const before = loadSettings();
  assert.deepStrictEqual(sectionOf(before, 'variant-edits').all().filter((each) => each.tagName === 'input'), [], 'no box stands before the variants are posted');
  before.send({ type: 'variants', variants: { state: 'failed', cause: 'unreadable' } });
  assert.deepStrictEqual(sectionOf(before, 'variant-edits').all().filter((each) => each.tagName === 'input'), [], 'nor while they could not be read');
});

test("a recipe whose name matches the filter is listed with all its variants, the deleted ones included, expanded, and every recipe with no match is hidden", () => {
  const page = loadSettings();
  page.send(FILTERABLE);
  filterBox(page).input('REVIEW');
  assert.deepStrictEqual(listedRecipes(page), [['Review requirements', true, ['Gemini', 'default', 'Two steps', 'Claude Code (deleted)']]], 'a match ignores case');
  filterBox(page).input('mission');
  assert.deepStrictEqual(listedRecipes(page), [['Finish mission', true, ['default', 'Codex']]], 'a part of the name matches, a recipe matched by name listing every variant');
});

test("a recipe matched only through the harness or model of some of its variants is listed with those variants alone, expanded, any of a variant's lines counting", () => {
  const page = loadSettings();
  page.send(FILTERABLE);
  filterBox(page).input('antigravity');
  assert.deepStrictEqual(listedRecipes(page), [['Review requirements', true, ['Gemini']]], "a harness's name matches the variants with a line on it, no deleted one among them");
  filterBox(page).input('codex');
  assert.deepStrictEqual(listedRecipes(page), [['Finish mission', true, ['Codex']]]);
  filterBox(page).input('Claude code');
  assert.deepStrictEqual(listedRecipes(page), [
    ['Finish mission', true, ['default']],
    ['Review requirements', true, ['default', 'Two steps']],
  ], "the harness's name as the window shows it, a capital and its small letter counting as one");
  filterBox(page).input('sonnet');
  assert.deepStrictEqual(listedRecipes(page), [['Review requirements', true, ['Two steps']]], "a model on a variant's later line counts, a line without an effort included");
  filterBox(page).input('gpt-5');
  assert.deepStrictEqual(listedRecipes(page), [['Finish mission', true, ['Codex']]], 'a part of a model matches');
  filterBox(page).input('opus');
  assert.deepStrictEqual(listedRecipes(page), [['Finish mission', true, ['default']]]);
  filterBox(page).input('codex');
  const focus = sectionOf(page, 'variant-edits')
    .all()
    .filter((each) => each.tagName === 'button' && each.dataset.focus?.startsWith('variant-duplicate-'))
    .map((each) => each.dataset.focus);
  assert.deepStrictEqual(focus, ['variant-duplicate-1-1'], "a listed variant's controls keep the focus key of its place in what was posted");
});

test('a filter matching nothing hides every recipe and says so, and a redraw from what the extension posts keeps the filter', () => {
  const page = loadSettings();
  page.send(FILTERABLE);
  filterBox(page).input('nothing like it');
  assert.deepStrictEqual(listedRecipes(page), []);
  assert.ok(texts(page).includes('No action, recipe, harness, or model matches the filter.'));
  assert.ok(sectionOf(page, 'variant-edits').all().some((each) => each.has('variant-filter-empty')));
  filterBox(page).input('codex');
  assert.ok(!texts(page).includes('No action, recipe, harness, or model matches the filter.'), 'the line goes once a recipe matches');
  page.send(CHECKED);
  page.send(FILTERABLE);
  assert.strictEqual(filterBox(page).value, 'codex', 'the box keeps its text through a redraw');
  assert.deepStrictEqual(listedRecipes(page), [['Finish mission', true, ['Codex']]], 'and the list stays filtered');
});

test('clearing the filter returns every recipe to the collapse state it held before the text was typed, a toggle made while filtering left unsaved', () => {
  const page = loadSettings();
  page.send(FILTERABLE);
  const review = sectionOf(page, 'variant-edits').all().find((each) => each.has('variant-recipe') && each.dataset.recipe === 'Review requirements');
  assert.ok(review !== undefined);
  toggleOf(review.children[0] as FakeElement).click();
  const held = { window: 'settings', sections: {}, recipes: { 'Review requirements': true } };
  assert.deepStrictEqual(page.saved[page.saved.length - 1], held);
  const before = recipeStates(page);
  assert.deepStrictEqual(before, { 'Finish mission': false, 'Mine everywhere': false, 'Review requirements': true });

  filterBox(page).input('e');
  assert.deepStrictEqual(recipeStates(page), { 'Finish mission': true, 'Mine everywhere': true, 'Review requirements': true }, 'every listed recipe is drawn expanded');
  const finish = sectionOf(page, 'variant-edits').all().find((each) => each.has('variant-recipe') && each.dataset.recipe === 'Finish mission');
  assert.ok(finish !== undefined);
  toggleOf(finish.children[0] as FakeElement).click();
  const filteredReview = sectionOf(page, 'variant-edits').all().find((each) => each.has('variant-recipe') && each.dataset.recipe === 'Review requirements');
  assert.ok(filteredReview !== undefined);
  toggleOf(filteredReview.children[0] as FakeElement).click();
  assert.deepStrictEqual(recipeStates(page), { 'Finish mission': false, 'Mine everywhere': true, 'Review requirements': false }, 'a recipe can be toggled while filtering');
  assert.deepStrictEqual(page.saved[page.saved.length - 1], held, 'a toggle made while filtering is not saved');
  page.send(FILTERABLE);
  assert.deepStrictEqual(recipeStates(page), { 'Finish mission': false, 'Mine everywhere': true, 'Review requirements': false }, 'a redraw keeps it while the text stands');
  filterBox(page).input('ex');
  assert.deepStrictEqual(recipeStates(page), { 'Finish mission': true }, 'new text draws every listed recipe expanded again');

  filterBox(page).input('');
  assert.deepStrictEqual(recipeStates(page), before, 'clearing the box returns each recipe to its state before the text was typed');
  assert.deepStrictEqual(listedRecipes(page).map(([name, , variants]) => [name, variants]), UNFILTERED.map(([name, , variants]) => [name, variants]), 'and lists every recipe whole');
  assert.deepStrictEqual(page.saved[page.saved.length - 1], held);
  page.send(FILTERABLE);
  assert.deepStrictEqual(recipeStates(page), before, 'a redraw after clearing keeps it');
});

/** The block of the recipe named `name` as drawn now under Variants. */
function recipeBlock(page: Page, name: string): FakeElement {
  const found = sectionOf(page, 'variant-edits').all().find((each) => each.has('variant-recipe') && each.dataset.recipe === name);
  assert.ok(found !== undefined, `no recipe ${name}`);
  return found;
}

test('opened at a recipe, the page expands it, saved as a click on its heading saves it, and scrolls it into view, every other recipe left as it stood and no variant marked', () => {
  const page = loadSettings();
  page.send(FILTERABLE);
  toggleOf(recipeBlock(page, 'Mine everywhere').children[0] as FakeElement).click();
  toggleOf(sectionOf(page, 'variant-edits').children[0] as FakeElement).click();
  const classes = () => recipeBlock(page, 'Review requirements').all().filter((each) => each.has('variant')).map((each) => each.className);
  const before = classes();
  page.send({ type: 'openSection', section: 'variant-edits', recipe: 'Review requirements' });
  assert.strictEqual(sectionStates(page)['variant-edits'], true, 'the collapsed Variants section is opened');
  assert.deepStrictEqual(recipeStates(page), { 'Finish mission': false, 'Mine everywhere': true, 'Review requirements': true });
  assert.strictEqual(recipeBlock(page, 'Review requirements').scrolledTo, true);
  assert.ok(!recipeBlock(page, 'Finish mission').scrolledTo && !recipeBlock(page, 'Mine everywhere').scrolledTo);
  assert.deepStrictEqual(classes(), before, 'no variant is marked');
  assert.deepStrictEqual(page.saved[page.saved.length - 1], {
    window: 'settings',
    sections: { 'variant-edits': true },
    recipes: { 'Mine everywhere': true, 'Review requirements': true },
  });
  const count = page.saved.length;
  page.send({ type: 'openSection', section: 'variant-edits', recipe: 'Review requirements' });
  assert.strictEqual(recipeStates(page)['Review requirements'], true, 'a recipe already expanded stays so');
  assert.strictEqual(page.saved.length, count, 'and nothing is saved');
  page.send({ type: 'openSection', section: 'variant-edits', recipe: 'No such recipe' });
  assert.strictEqual(sectionOf(page, 'variant-edits').scrolledTo, true, 'a recipe not listed leaves the window at Variants');
  assert.strictEqual(page.saved.length, count);
  assert.deepStrictEqual(page.posted.filter((each) => (each as { type: string }).type !== 'ready'), [], 'opening posts nothing to the extension');
  const margin = stylesheetRules().filter((rule) => rule.selectors.includes('.settings .variant-recipe'));
  assert.strictEqual(margin.length, 1);
  assert.ok(Number.parseFloat(margin[0].declarations.get('scroll-margin-top') ?? '0') > 0, 'a recipe scrolled to stands beneath the row of anchors');
});

test('opened at a recipe before the variants are posted, the page opens it once they are, and keeps it in view through later redraws until the window is scrolled', () => {
  const page = loadSettings();
  page.send({ type: 'openSection', section: 'variant-edits', recipe: 'Finish mission' });
  assert.strictEqual(sectionOf(page, 'variant-edits').scrolledTo, true, 'the window stands at Variants meanwhile');
  page.send(FILTERABLE);
  assert.deepStrictEqual(recipeStates(page), { 'Finish mission': true, 'Mine everywhere': false, 'Review requirements': false });
  assert.strictEqual(recipeBlock(page, 'Finish mission').scrolledTo, true);
  assert.deepStrictEqual(page.saved[page.saved.length - 1], { window: 'settings', sections: {}, recipes: { 'Finish mission': true } });
  page.send(CHECKED);
  assert.strictEqual(recipeBlock(page, 'Finish mission').scrolledTo, true, 'what is drawn above it later does not push it out of view');
  toggleOf(recipeBlock(page, 'Finish mission').children[0] as FakeElement).click();
  page.send(FILTERABLE);
  assert.strictEqual(recipeStates(page)['Finish mission'], false, 'it is opened once, a collapse since then kept');
  page.scroll(120);
  page.send(CHECKED);
  assert.strictEqual(recipeBlock(page, 'Finish mission').scrolledTo, false, 'a window scrolled since stays where it is');
  assert.strictEqual(page.scrolled[page.scrolled.length - 1], 120);
});

test('opened at a recipe, the page empties the filter box when its text hides the recipe or any of its variants, and leaves it otherwise', () => {
  const open = (typed: string, recipe: string): Page => {
    const page = loadSettings();
    page.send(FILTERABLE);
    filterBox(page).input(typed);
    page.send({ type: 'openSection', section: 'variant-edits', recipe });
    assert.strictEqual(recipeStates(page)[recipe], true, `${recipe} is expanded under ${typed}`);
    assert.strictEqual(recipeBlock(page, recipe).scrolledTo, true);
    return page;
  };
  const whole = UNFILTERED.map(([name, , variants]) => [name, variants]);
  for (const [typed, recipe, why] of [
    ['mine', 'Finish mission', 'the text hides the recipe'],
    ['codex', 'Finish mission', 'the text hides one of its variants'],
  ]) {
    const page = open(typed, recipe);
    assert.strictEqual(filterBox(page).value, '', why);
    assert.deepStrictEqual(listedRecipes(page).map(([name, , variants]) => [name, variants]), whole);
    assert.deepStrictEqual(recipeStates(page), { 'Finish mission': true, 'Mine everywhere': false, 'Review requirements': false }, 'the others return to their saved state');
    assert.deepStrictEqual(page.saved[page.saved.length - 1], { window: 'settings', sections: {}, recipes: { 'Finish mission': true } });
  }

  const deleted = loadSettings();
  const [review] = FILTERABLE.variants.recipes;
  deleted.send({ type: 'variants', variants: { state: 'read', recipes: [{ ...review, variants: [review.variants[0]] }] } });
  filterBox(deleted).input('gemini');
  deleted.send({ type: 'openSection', section: 'variant-edits', recipe: 'Review requirements' });
  assert.strictEqual(filterBox(deleted).value, '', 'a text hiding a deleted variant alone is cleared too');

  const kept = open('mission', 'Finish mission');
  assert.strictEqual(filterBox(kept).value, 'mission', 'a text listing the recipe whole is left');
  assert.deepStrictEqual(listedRecipes(kept), [['Finish mission', true, ['default', 'Codex']]]);
  toggleOf(recipeBlock(kept, 'Finish mission').children[0] as FakeElement).click();
  const held = kept.saved[kept.saved.length - 1];
  assert.deepStrictEqual(held, { window: 'settings', sections: {}, recipes: {} });
  kept.send({ type: 'openSection', section: 'variant-edits', recipe: 'Finish mission' });
  assert.strictEqual(recipeStates(kept)['Finish mission'], true, 'a recipe collapsed while filtering is expanded');
  assert.deepStrictEqual(kept.saved[kept.saved.length - 1], held, 'its expansion not saved, as a click on its heading is not while the box holds text');
});

test('opened at Auto-assign and guideline runs, the page opens the section holding the Auto-assign values, kept in view as they are drawn', () => {
  const page = loadSettings();
  toggleOf(sectionOf(page, 'run-assignments').children[0] as FakeElement).click();
  page.send({ type: 'openSection', section: 'run-assignments' });
  assert.strictEqual(sectionStates(page)['run-assignments'], true);
  assert.strictEqual(sectionOf(page, 'run-assignments').scrolledTo, true);
  assert.deepStrictEqual(page.saved[page.saved.length - 1], { window: 'settings', sections: { 'run-assignments': true }, recipes: {} });
  page.send(runsMessage(
    { harness: 'claude', model: 'opus', effort: 'high', source: 'shipped' },
    { harness: 'codex', model: 'gpt-5.5', effort: 'high', source: 'run' },
  ));
  assert.strictEqual(sectionOf(page, 'run-assignments').scrolledTo, true);
  assert.strictEqual(sectionOf(page, 'run-assignments').all().find((each) => each.has('run-assignment'))?.dataset.run, 'assign', 'its values stand first');
});

test('the filter box takes the theme input colours and its no-match line is muted', () => {
  const rules = stylesheetRules();
  const box = rules.filter((rule) => rule.selectors.includes('.settings input.variant-filter'));
  assert.strictEqual(box.length, 1);
  assert.strictEqual(box[0].declarations.get('color'), 'var(--vscode-input-foreground)');
  assert.strictEqual(box[0].declarations.get('background'), 'var(--vscode-input-background)');
  const empty = rules.filter((rule) => rule.selectors.includes('.settings .variant-filter-empty'));
  assert.strictEqual(empty.length, 1);
  assert.strictEqual(empty[0].declarations.get('opacity'), '0.8');
});

test("the Variants section lists every shipped chain and the task run under their variants' own names, none of them called default", () => {
  const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const file = '/home/someone/.gurita/variants.json';
  const fixed: readonly string[] = Object.values(BUTTON_RECIPES);
  const page = loadSettings();
  page.send({ type: 'variants', variants: { state: 'read', recipes: settingsRecipes(shipped, parseVariantStore('{}', file), file, fixed) } });
  const rows = variantEditRows(page).map(([name, variants]): [string, string[][]] => [name, variants.map(([shown]) => shown)]);
  assert.deepStrictEqual(rows.filter(([name]) => !fixed.includes(name)), [
    ['Approve picks and review again', [['answer, review, alternatives, picks', 'shipped', 'Default']]],
    ['Complete tasks', [['per-task assignment', 'shipped', 'Default']]],
    ['Derive and complete tasks', [['answer, derive, assign, complete', 'shipped', 'Default']]],
    ['Derive tasks', [['answer, derive', 'shipped', 'Default']]],
    ['Finish mission', [['opus high', 'shipped', 'Default']]],
    ['Review requirements', [['starting state, review, alternatives, picks', 'shipped', 'Default']]],
  ]);
  assert.ok(rows.every(([, variants]) => variants.every(([name]) => name !== 'default')), 'no shipped variant is called default');
});

/** The Variants part drawn from the shipped recipes as the extension lists them, nothing stored. */
function loadShippedVariants(): Page {
  const file = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const store = '/home/someone/.gurita/variants.json';
  const shipped = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file);
  const page = loadSettings();
  page.send({
    type: 'variants',
    variants: { state: 'read', recipes: settingsRecipes(shipped, parseVariantStore('{}', store), store, Object.values(BUTTON_RECIPES)) },
  });
  return page;
}

/** Each entry under Variants in the order drawn: its heading, and the recipe name beside it, undefined where it shows one name alone. */
function entryHeadings(page: Page): [string, string | undefined][] {
  return sectionOf(page, 'variant-edits')
    .all()
    .filter((each) => each.has('variant-recipe'))
    .map((block) => {
      const heading = block.children[0] as FakeElement;
      const beside = heading.children.filter((child): child is FakeElement => child instanceof FakeElement && child.has('recipe-name'));
      assert.ok(beside.length <= 1);
      assert.strictEqual(block.dataset.recipe, beside[0]?.textContent ?? heading.textContent, 'the entry is known by its recipe name');
      return [heading.textContent, beside[0]?.textContent];
    });
}

test("under Variants a recipe named after its skill is headed by its action's name, its recipe name beside it, and sorted by that name, a recipe carrying its button's name showing it alone", () => {
  const page = loadShippedVariants();
  assert.deepStrictEqual(entryHeadings(page), [
    ['Answer', 'answer-open-question'],
    ['Answer with this alternative', 'answer-open-question-with-alternative'],
    ['Approve picks and review again', undefined],
    ['Ask in idea context', 'discuss-in-mission-idea-context'],
    ['Ask in mission context', 'discuss-in-mission-context'],
    ['Bootstrap the workflow', 'init-mission-base-workflow'],
    ['Complete tasks', undefined],
    ['Derive and complete tasks', undefined],
    ['Derive tasks', undefined],
    ['Discuss', 'discuss-open-question'],
    ['Finish mission', undefined],
    ['Give input', 'discuss-in-mission-idea-context-on-decision'],
    ['Give input', 'discuss-mission-idea-open-question-with-input'],
    ['New idea', 'discuss-new-mission-idea'],
    ['New task', 'discuss-new-task'],
    ['Promote to mission', 'promote-mission-idea-to-delivery'],
    ['Review idea', 'review-mission-idea'],
    ['Review requirements', undefined],
  ]);
  const toggles = sectionOf(page, 'variant-edits')
    .all()
    .filter((each) => each.has('variant-recipe'))
    .map((block) => toggleOf(block.children[0] as FakeElement));
  const inputs = toggles.map((each) => each.getAttribute('aria-label') ?? '').filter((label) => label.includes('Give input'));
  assert.deepStrictEqual(
    inputs,
    ['Expand Give input (discuss-in-mission-idea-context-on-decision)', 'Expand Give input (discuss-mission-idea-open-question-with-input)'],
    'the two Give input entries are told apart by their recipe names on their toggles too',
  );
  const idea = toggles[13];
  idea.click();
  assert.deepStrictEqual(
    page.saved[page.saved.length - 1],
    { window: 'settings', sections: {}, recipes: { 'discuss-new-mission-idea': true } },
    'an expansion is saved under the recipe name',
  );
  const rules = stylesheetRules().filter((rule) => rule.selectors.includes('.variant-recipe h5 .recipe-name'));
  assert.strictEqual(rules.length, 1);
  assert.deepStrictEqual(['font-size', 'font-weight', 'opacity'].map((name) => rules[0].declarations.get(name)), ['0.85em', 'normal', '0.8'], 'the recipe name is smaller and muted');
});

test("the filter matches an entry by its action's name and by its recipe name alike, listing it with all its variants", () => {
  const page = loadShippedVariants();
  const whole = listedRecipes(page).find(([name]) => name === 'discuss-new-mission-idea')?.[2];
  for (const typed of ['New idea', 'new IDEA', 'discuss-new-mission-idea']) {
    filterBox(page).input(typed);
    assert.deepStrictEqual(listedRecipes(page), [['discuss-new-mission-idea', true, whole]], typed);
  }
  filterBox(page).input('give input');
  assert.deepStrictEqual(listedRecipes(page).map(([name]) => name), [BUTTON_RECIPES.inputIdeaDecision, BUTTON_RECIPES.inputIdeaQuestion], 'one name finds both entries');
  filterBox(page).input('Finish mission');
  assert.deepStrictEqual(listedRecipes(page).map(([name]) => name), ['Finish mission'], "a recipe carrying its button's name is found by it");
});

test('the names heading the entries are those the pages draw on the buttons running the recipes', () => {
  const read = (script: string) => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webview', script), 'utf8');
  const [mission, idea] = [read('page.ts'), read('idea.ts')];
  for (const [key, script] of [
    ['discussQuestion', mission],
    ['answerQuestion', mission],
    ['discussTask', mission],
    ['askMission', mission],
    ['reviewIdea', idea],
    ['askIdea', idea],
    ['promoteIdea', idea],
    ['inputIdeaQuestion', idea],
    ['inputIdeaDecision', idea],
  ] as const) {
    assert.ok(script.includes(`['${key}', '${BUTTON_ACTIONS[key]}', `), `${key} is drawn as ${BUTTON_ACTIONS[key]}`);
  }
  assert.ok(mission.includes(`const label = '${BUTTON_ACTIONS.answerWithAlternative}';`));
});
