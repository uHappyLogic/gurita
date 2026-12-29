import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FakeElement, Measure, Page, loadScript, stylesheetRules } from './fakePage';
import { markPrimary, pageRecipes, parseShippedRecipes, stageRecipes } from '../recipes';
import { WORKFLOW_STEPS, WorkflowStep } from '../workflow';

// A mission window's page script, compiled as each mission window loads it, run against the small
// stand-in for the DOM in `fakePage.ts`, so the drawn page can be walked.

/**
 * Loads the compiled page script into a fresh page, as a mission window does each time it is shown,
 * its elements laid out to the sizes `measure` gives.
 */
function loadPage(measure?: Measure): Page {
  return loadScript('page.js', measure);
}

const ALPHA = 'lib/mission_alpha/';
const BETA = 'mission_beta/';

/** A live mission as the extension posts it, with `RECIPES` as its page's recipe list unless `workflow` gives another. */
function mission(missionPath: string, title: string, workflow: Record<string, unknown> = { step: 'derive' }): unknown {
  return {
    path: missionPath,
    state: 'started',
    title,
    recipes: RECIPES,
    ...workflow,
    questions: {
      state: 'read',
      questions: ['Pane Layout', 'Tab Order'].map((id) => ({
        id,
        question: `What should ${id} be?`,
        principles: [],
        dependsOn: [],
        recommendation: { option: 'keep', rationale: 'It works.' },
        alternatives: [{ id: 'keep', text: 'Keep it.', advantages: [], drawbacks: [] }],
      })),
    },
    tasks: { state: 'read', remaining: [{ title: 'First Task', brief: 'Build the `first` part.' }] },
    autoAssign: { guideline: true },
  };
}

const RECIPES = {
  state: 'read',
  recipes: [
    {
      kind: 'runnable',
      name: 'review',
      group: 'shipped',
      lines: ['claude "/gurita:review-mission-requirements --mission <path>"'],
      variants: [{ name: 'review', own: false }],
      selected: 0,
    },
    {
      kind: 'runnable',
      name: 'complete',
      group: 'shipped',
      lines: ['claude "/gurita:complete-all-tasks --mission <path>"'],
      variants: [{ name: 'complete', own: false }],
      selected: 0,
    },
  ],
};

/** The message posting a mission window's page: its one mission `built`, with the paths of the missions with a running runner. */
function pageOf(built: unknown, running: string[] = []): unknown {
  return { type: 'page', mission: built, running };
}

/** The message posting Alpha's window its page, `running` the paths of the missions with a running runner. */
function alphaPage(running: string[]): unknown {
  return pageOf(mission(ALPHA, 'Alpha'), running);
}

function buttons(page: Page): FakeElement[] {
  return page.root.all().filter((each) => each.tagName === 'button');
}

/** The texts a recipe button draws, in order: its name and, when it runs a variant, what the variant's line holds, that variant's name and its project mark. */
function recipeParts(each: FakeElement): string[] {
  const elements = (node: FakeElement) => node.children.filter((child): child is FakeElement => child instanceof FakeElement);
  return elements(each).flatMap((child) => (child.has('recipe-variant-line') ? elements(child) : [child])).map((child) => child.textContent);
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

/** Whether `each` is a settings jump, the gear beside a button that opens the Settings window at its action. */
function isJump(each: FakeElement): boolean {
  return each.has('settings-jump');
}

type PaneName = 'questions' | 'tasks';

/** The header of one pane, found by the pane it selects rather than by its text, which carries the pane's count. */
function paneHeader(page: Page, pane: PaneName): FakeElement {
  const found = paneHeaders(page).find((each) => each.dataset.focus === `pane-${pane}`);
  assert.ok(found !== undefined, `no ${pane} pane header`);
  return found;
}

/** The page's action buttons with each pane shown: its recipe buttons, its question card's buttons, New task, Ask in mission context, and Auto-assign. */
const ACTIONS: Record<PaneName, string[]> = {
  questions: ['review', 'complete', 'New task', 'Ask in mission context', 'Auto-assign', 'Discuss', 'Answer', 'Answer with this alternative'],
  tasks: ['review', 'complete', 'New task', 'Ask in mission context', 'Auto-assign'],
};

/** The buttons that stay enabled whatever runs, with each pane shown. */
const STAYING: Record<PaneName, string[]> = {
  questions: ['Next'],
  tasks: ['Show completed tasks'],
};

/** Shows the Tasks pane, then the Open questions pane, running `check` with each shown. */
function eachPane(page: Page, check: (pane: PaneName) => void): void {
  paneHeader(page, 'tasks').click();
  check('tasks');
  paneHeader(page, 'questions').click();
  check('questions');
}

function filledBlock(page: Page): FakeElement {
  const found = page.root.all().filter((each) => each.has('block') && each.has('next'));
  assert.strictEqual(found.length, 1);
  return found[0];
}

/** Checks that the page is drawn running, its action buttons enabled but for those labelled in `conversations`. */
function assertRunning(page: Page, conversations: string[] = []): void {
  eachPane(page, (pane) => {
    for (const text of ACTIONS[pane]) {
      assert.strictEqual(named(page, text).disabled, conversations.includes(text), `${text} is ${conversations.includes(text) ? 'disabled' : 'enabled'}`);
    }
    for (const text of STAYING[pane]) {
      assert.strictEqual(named(page, text).disabled, false, `${text} stays enabled`);
    }
    for (const header of paneHeaders(page)) {
      assert.strictEqual(header.disabled, false, `${header.textContent} stays enabled`);
    }
    assert.strictEqual(filledBlock(page).has('running'), true);
  });
}

function assertIdle(page: Page): void {
  eachPane(page, (pane) => {
    for (const text of [...ACTIONS[pane], ...STAYING[pane]]) {
      assert.strictEqual(named(page, text).disabled, false, `${text} is enabled`);
    }
    for (const header of paneHeaders(page)) {
      assert.strictEqual(header.disabled, false, `${header.textContent} is enabled`);
    }
    assert.strictEqual(filledBlock(page).has('running'), false);
  });
}

test('the page posts a ready message on load', () => {
  const page = loadPage();
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }]);
});

test("a running mission's page keeps its action buttons enabled, a click posting as with none going, and pulses its filled block", () => {
  const page = loadPage();
  page.send(liveButtons(fixedButtons('opus', 'high')));
  /** What a click on every action button posts, each on the pane it is first drawn with. */
  const posts = (): unknown[] => {
    const from = page.posted.length;
    paneHeader(page, 'questions').click();
    ACTIONS.questions.forEach((label) => named(page, label).click());
    return page.posted.slice(from);
  };
  const idle = posts();
  assert.strictEqual(idle.length, ACTIONS.questions.length);
  page.send(liveButtons(fixedButtons('opus', 'high'), [ALPHA]));
  assertRunning(page);
  assert.deepStrictEqual(posts(), idle);
});

test('the button of a conversation alone is disabled while a run of its mission goes, following the variant selected, its dropdown staying enabled', () => {
  const page = loadPage();
  const conversation = (entries: Record<string, unknown>, ...keys: string[]) =>
    Object.fromEntries(Object.entries(entries).map(([key, entry]) => [key, keys.includes(key) ? { ...(entry as object), conversation: true } : entry]));
  const all = fixedButtons('opus', 'high');
  const some = conversation(all, 'discussTask', 'askMission', 'discussQuestion', 'answerWithAlternative');
  page.send(liveButtons(some));
  assertIdle(page);
  page.send(liveButtons(some, [ALPHA]));
  assertRunning(page, ['New task', 'Ask in mission context', 'Discuss', 'Answer with this alternative']);
  assert.ok(page.root.all().filter((each) => each.tagName === 'select').every((each) => !each.disabled));
  page.send(liveButtons(all, [ALPHA]));
  assertRunning(page);
  page.send(liveButtons(some, [BETA]));
  assertIdle(page);

  const own = (more: object, running: string[]) =>
    pageOf(mission(ALPHA, 'Alpha', { recipes: { state: 'read', recipes: [{ ...(runnable('Talk', 'own', ['claude "x"; # interactive'], [{ name: 'default', own: true }]) as object), ...more }] } }), running);
  for (const [more, running, disabled] of [
    [{ conversation: true }, [ALPHA], true],
    [{ conversation: true }, [], false],
    [{}, [ALPHA], false],
  ] as const) {
    page.send(own(more, [...running]));
    assert.strictEqual(named(page, 'Talk').disabled, disabled);
  }
});

test('a page draws its one mission with no tab row, no refresh control, and no button of a starting row', () => {
  const page = loadPage();
  page.send(alphaPage([]));
  assert.deepStrictEqual(page.root.all().filter((each) => each.getAttribute('role') === 'tab' && !each.has('pane-tab')), [], 'no mission tab is drawn');
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('tabs') || each.has('tab-list') || each.has('ends')), [], 'and no tab row');
  for (const text of ['Alpha', 'Refresh', 'New idea', 'Settings']) {
    assert.ok(!buttons(page).some((each) => shownName(each) === text), `no ${text} button is drawn`);
  }
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('page')).map((each) => each.getAttribute('aria-label')), ['Alpha'], "the mission's page is drawn alone");
  assert.ok(page.root.all().some((each) => each.has('workflow')) && page.root.all().some((each) => each.has('panes')));
});

test("another mission's window is unaffected by a run it does not hold", () => {
  const page = loadPage();
  page.send(pageOf(mission(BETA, 'Beta'), [ALPHA]));
  assertIdle(page);
  named(page, 'review').click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'runRecipe', mission: BETA, recipe: 'review', variant: 'review' });
});

test('the failure state replaces the whole page with the failure line and the cause, and the next page posted draws the page again', () => {
  const page = loadPage();
  page.send(alphaPage([]));
  paneHeader(page, 'tasks').click();
  page.send({ type: 'liveFailure', cause: 'Error: not a git repository' });
  assert.deepStrictEqual(
    page.root.children.map((each) => (each as FakeElement).className),
    ['failure'],
    'one failure section stands in place of the whole page',
  );
  assert.deepStrictEqual(
    page.root.all().filter((each) => each.tagName === 'p' || each.tagName === 'pre').map((each) => each.textContent),
    ['The live missions could not be read.', 'Error: not a git repository'],
  );
  assert.deepStrictEqual(buttons(page), [], 'no button is drawn, so nothing can be clicked against a failed read');
  assert.ok(!page.root.all().some((each) => each.has('workflow') || each.has('recipes') || each.has('panes')), 'no diagram, recipe, or pane is drawn');
  page.send({ type: 'running', missions: [ALPHA] });
  assert.deepStrictEqual(buttons(page), [], 'a running message leaves the failure state as drawn');
  page.send(alphaPage([]));
  assert.strictEqual(shownPane(page), 'tasks', 'the page is drawn again, on the pane clicked');
  assertIdle(page);
});

test('a window whose mission is no longer live draws one fixed notice alone, and its page again once it is posted', () => {
  const page = loadPage();
  page.send(alphaPage([]));
  paneHeader(page, 'tasks').click();
  page.send({ type: 'notLive', path: ALPHA });
  assert.deepStrictEqual(page.root.children.map((each) => (each as FakeElement).className), ['not-live']);
  assert.deepStrictEqual(texts(page).filter((text) => text !== ''), ['This mission is no longer live.'], 'the one fixed notice is all that is drawn');
  assert.deepStrictEqual(buttons(page), [], 'no action button is drawn');
  assert.ok(!page.root.all().some((each) => each.has('workflow') || each.has('recipes') || each.has('panes')), 'no diagram, recipe, or pane');
  page.send({ type: 'running', missions: [ALPHA] });
  assert.deepStrictEqual(buttons(page), [], 'a running message leaves the notice as drawn');
  page.send(alphaPage([]));
  assert.strictEqual(shownPane(page), 'tasks', "the mission's page is drawn again, on the pane clicked");
  assertIdle(page);
});

/** The names of the recipe entries drawn on the page shown, buttons and non-runnable entries alike, in the order drawn. */
function recipeNames(page: Page): string[] {
  const section = page.root.all().find((each) => each.has('recipes'));
  assert.ok(section !== undefined, 'no recipe section');
  return section.all().filter((each) => each.has('recipe') || each.has('recipe-unknown')).map(shownName);
}

/** The group headings drawn above the recipes on the page shown, in the order drawn. */
function recipeGroups(page: Page): string[] {
  const section = page.root.all().find((each) => each.has('recipes'));
  assert.ok(section !== undefined, 'no recipe section');
  return section.all().filter((each) => each.tagName === 'h4').map((each) => each.textContent);
}

/** Whether `row` of the Actions list is one of the four mission-wide actions' rows rather than a recipe's. */
function isMissionRow(row: FakeElement): boolean {
  return row.has('run-controls') || row.has('mission-action');
}

/** The rows of a list of the Actions list that are a recipe's, the mission-wide actions' rows left out. */
function recipeRowsOf(list: FakeElement): FakeElement[] {
  return (list.children as FakeElement[]).filter((row) => !isMissionRow(row));
}

/** One variant a recipe's dropdown offers, as the extension posts it. */
interface Choice {
  name: string;
  own: boolean;
  project?: true;
  isDefault?: true;
}

/**
 * A runnable page recipe as the extension posts it, its dropdown offering `variants`, one variant
 * named `default` unless given, and standing on `selected`.
 */
function runnable(
  name: string,
  group: string,
  lines: string[],
  variants: Choice[] = [{ name: 'default', own: group === 'own' }],
  selected = 0,
): unknown {
  return { kind: 'runnable', name, group, lines, variants, selected };
}

/** The pane's stylesheet rule for the variant dropdowns, read from the page shell in `src/pane.ts`. */
function variantDropdownRule(): string {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'pane.ts'), 'utf8');
  const rule = /^\s*select\.recipe-variant \{([^}]*)\}/m.exec(source);
  assert.ok(rule !== null, 'the stylesheet holds a rule for the variant dropdowns');
  return rule[1];
}

/**
 * Asserts `dropdown` is drawn as its arrow alone: a variant dropdown, holding no text but its
 * options', its own look replaced by the stylesheet's arrow, its selected name kept out of sight,
 * and its options drawn in the dropdown's colours.
 */
function assertArrowOnly(dropdown: FakeElement): void {
  assert.ok(dropdown.has('recipe-variant'), 'a variant dropdown');
  assert.ok(dropdown.children.every((child) => child instanceof FakeElement && child.tagName === 'option'), 'it holds its options alone');
  const rule = variantDropdownRule();
  for (const declaration of ['appearance: none', 'color: transparent', 'width: 1.8em', 'background-image: linear-gradient(']) {
    assert.ok(rule.includes(declaration), `the dropdown's rule holds ${declaration}`);
  }
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'pane.ts'), 'utf8');
  assert.match(source, /select\.recipe-variant option \{ color: var\(--vscode-dropdown-foreground\);/, 'the opened list shows its options');
}

test("each mission's page draws its shipped recipes under Actions with no heading of their own, then its own under Your actions", () => {
  const derive = {
    state: 'read',
    recipes: [
      runnable('Approve picks and review again', 'shipped', ['claude -p "/gurita:review-mission-requirements --mission <path>"']),
      runnable('Derive tasks', 'shipped', ['claude -p "/gurita:derive-tasks --mission <path>"']),
      runnable('Derive tasks (Antigravity)', 'shipped', ['agy -p "/gurita:derive-tasks --mission <path>"']),
      runnable('Mine everywhere', 'own', ['echo <path>']),
    ],
  };
  const finish = {
    state: 'read',
    recipes: [
      runnable('Finish mission', 'shipped', ['claude -p "/gurita:finish-mission --mission <path>"']),
      {
        kind: 'unknown',
        name: 'Odd follow up',
        group: 'own',
        lines: ['echo <odd>'],
        placeholders: ['odd'],
        file: '/home/someone/.gurita/recipes.md',
        variants: [{ name: 'default', own: true }],
        selected: 0,
      },
    ],
  };
  const page = loadPage();
  page.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: derive })));
  assert.deepStrictEqual(recipeNames(page), ['Approve picks and review again', 'Derive tasks', 'Derive tasks (Antigravity)', 'Mine everywhere']);
  assert.deepStrictEqual(recipeGroups(page), ['Your actions']);
  const section = page.root.all().find((each) => each.has('recipes')) as FakeElement;
  assert.deepStrictEqual(
    section.children.filter((child): child is FakeElement => child instanceof FakeElement).map((child) =>
      child.has('recipe-list')
        ? recipeRowsOf(child).map((row) => shownName((row.children[0] as FakeElement).children[0] as FakeElement))
        : child.textContent,
    ),
    ['Actions', ['Approve picks and review again', 'Derive tasks', 'Derive tasks (Antigravity)'], 'Your actions', ['Mine everywhere']],
    'the shipped recipes stand directly under Actions, in the order posted, and the own group below them',
  );
  assert.ok(!recipeGroups(page).includes('Claude Code') && !recipeGroups(page).includes('Antigravity'));
  named(page, 'Derive tasks').click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'runRecipe', mission: ALPHA, recipe: 'Derive tasks', variant: 'default' });
  const beta = loadPage();
  beta.send(pageOf(mission(BETA, 'Beta', { step: 'finish', recipes: finish })));
  assert.deepStrictEqual(recipeNames(beta), [
    'Finish mission',
    'Odd follow up: unknown placeholder <odd> in /home/someone/.gurita/recipes.md',
  ]);
  assert.deepStrictEqual(recipeGroups(beta), ['Your actions']);
  named(beta, 'Finish mission').click();
  assert.deepStrictEqual(beta.posted[beta.posted.length - 1], { type: 'runRecipe', mission: BETA, recipe: 'Finish mission', variant: 'default' });
});

test('the project recipes stand under Project actions, directly below the shipped recipes and above Your actions, drawn only when one is posted', () => {
  const page = loadPage();
  page.send(
    pageOf(
      mission(ALPHA, 'Alpha', {
        step: 'derive',
        recipes: {
          state: 'read',
          recipes: [
            runnable('Derive tasks', 'shipped', ['echo shipped <path>']),
            runnable('Project review', 'project', ['echo project <path>'], [{ name: 'default', own: false, project: true }]),
            runnable('Mine', 'own', ['echo own <path>']),
          ],
        },
      }),
    ),
  );
  const section = page.root.all().find((each) => each.has('recipes')) as FakeElement;
  assert.deepStrictEqual(
    section.children.filter((child): child is FakeElement => child instanceof FakeElement).map((child) =>
      child.has('recipe-list')
        ? recipeRowsOf(child).map((row) => shownName((row.children[0] as FakeElement).children[0] as FakeElement))
        : child.textContent,
    ),
    ['Actions', ['Derive tasks'], 'Project actions', ['Project review'], 'Your actions', ['Mine']],
    'the shipped recipes, then the project group, then the own group',
  );
  named(page, 'Project review').click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'runRecipe', mission: ALPHA, recipe: 'Project review', variant: 'default' });
  const none = loadPage();
  none.send(
    pageOf(
      mission(BETA, 'Beta', {
        step: 'derive',
        recipes: { state: 'read', recipes: [runnable('Derive tasks', 'shipped', ['echo <path>']), runnable('Mine', 'own', ['echo <path>'])] },
      }),
    ),
  );
  assert.deepStrictEqual(recipeGroups(none), ['Your actions'], 'no project heading while no project recipe is posted');
  const only = loadPage();
  only.send(pageOf(mission(BETA, 'Beta', { step: 'derive', recipes: { state: 'read', recipes: [runnable('Project review', 'project', ['echo <path>'])] } })));
  assert.deepStrictEqual(recipeGroups(only), ['Project actions']);
  assert.deepStrictEqual(recipeNames(only), ['Project review']);
});

test("a project variant is marked as the project's on its button and in its dropdown, every other variant drawn by its bare name", () => {
  const page = loadPage();
  const variants: Choice[] = [
    { name: 'default', own: false },
    { name: 'default', own: false, project: true },
    { name: 'default', own: true },
  ];
  const send = (selected: number) =>
    page.send(
      pageOf(
        mission(ALPHA, 'Alpha', {
          step: 'derive',
          recipes: { state: 'read', recipes: [runnable('Derive tasks', 'shipped', ['echo <path>'], variants, selected)] },
        }),
      ),
    );
  send(1);
  const shown = named(page, 'Derive tasks');
  assert.deepStrictEqual(recipeParts(shown), ['Derive tasks', 'default', 'project'], 'the selected project variant carries its mark beside its name');
  const dropdown = page.root.querySelector('[data-focus="variant-Derive tasks"]') as FakeElement;
  assert.deepStrictEqual(
    dropdown.children.map((child) => (child as FakeElement).textContent),
    ['default', 'default (project)', 'default'],
    "only the project's variant is marked in the dropdown",
  );
  send(0);
  assert.deepStrictEqual(recipeParts(named(page, 'Derive tasks')), ['Derive tasks', 'default'], 'a shipped variant carries no mark');
  send(2);
  assert.deepStrictEqual(recipeParts(named(page, 'Derive tasks')), ['Derive tasks', 'default'], 'an own variant carries no project mark');
});

test("a recipe's default is marked (default) in its dropdown alone, whichever variant is selected, the button reading the bare name", () => {
  const page = loadPage();
  /** Alpha's page, its recipe offering three variants, the one at `standing` the default, its button on the one at `selected`. */
  const send = (standing: number | undefined, selected: number) => {
    const names: Choice[] = [
      { name: 'answer, derive', own: false },
      { name: 'team', own: false, project: true },
      { name: 'custom 1', own: true },
    ];
    const variants = names.map((each, index): Choice => (index === standing ? { ...each, isDefault: true } : each));
    const recipe = runnable('Derive tasks', 'shipped', ['echo <path>'], variants, selected);
    page.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: { state: 'read', recipes: [recipe] } })));
  };
  const listed = () => options(page.root.querySelector('[data-focus="variant-Derive tasks"]') as FakeElement).map(([text]) => text);
  send(0, 0);
  assert.deepStrictEqual(listed(), ['answer, derive (default)', 'team (project)', 'custom 1']);
  assert.deepStrictEqual(recipeParts(named(page, 'Derive tasks')), ['Derive tasks', 'answer, derive'], 'the button shows the bare name');
  send(0, 2);
  assert.deepStrictEqual(listed(), ['answer, derive (default)', 'team (project)', 'custom 1'], 'a selection moves no mark');
  assert.deepStrictEqual(recipeParts(named(page, 'Derive tasks')), ['Derive tasks', 'custom 1']);
  send(2, 2);
  assert.deepStrictEqual(listed(), ['answer, derive', 'team (project)', 'custom 1 (default)'], 'a default picked in the Settings window');
  assert.deepStrictEqual(recipeParts(named(page, 'Derive tasks')), ['Derive tasks', 'custom 1']);
  send(1, 1);
  assert.deepStrictEqual(listed(), ['answer, derive', 'team (project) (default)', 'custom 1'], "the project's default carries both marks");
  assert.deepStrictEqual(recipeParts(named(page, 'Derive tasks')), ['Derive tasks', 'team', 'project']);
  send(undefined, 0);
  assert.deepStrictEqual(listed(), ['answer, derive', 'team (project)', 'custom 1'], 'none is marked while the default is not offered');
  (page.root.querySelector('[data-focus="variant-Derive tasks"]') as FakeElement).change('2');
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'selectVariant', mission: ALPHA, recipe: 'Derive tasks', variant: 'custom 1' });
});

test("a page with no own recipe draws no Your actions heading, and one with only own recipes no shipped list", () => {
  const page = loadPage();
  page.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: { state: 'read', recipes: [runnable('Derive tasks', 'shipped', ['echo <path>'])] } })));
  assert.deepStrictEqual(recipeGroups(page), []);
  assert.deepStrictEqual(recipeNames(page), ['Derive tasks']);
  const beta = loadPage();
  beta.send(pageOf(mission(BETA, 'Beta', { step: 'derive', recipes: { state: 'read', recipes: [runnable('Mine', 'own', ['echo <path>'])] } })));
  assert.deepStrictEqual(recipeGroups(beta), ['Your actions']);
  assert.deepStrictEqual(recipeNames(beta), ['Mine']);
});

test('each action is drawn on a row of its own, its one line of description to the right of its button and dropdown', () => {
  const described = (entry: unknown, description: string): unknown => ({ ...(entry as object), description });
  const page = loadPage();
  page.send(
    pageOf(
      mission(ALPHA, 'Alpha', {
        step: 'derive',
        recipes: {
          state: 'read',
          recipes: [
            described(runnable('Derive tasks', 'shipped', ['echo <path>']), 'Derive the task list.'),
            runnable('Derive tasks (Antigravity)', 'shipped', ['agy -p "/gurita:derive-tasks --mission <path>"']),
            described(
              {
                kind: 'unknown',
                name: 'Odd',
                group: 'own',
                lines: ['echo <odd>'],
                placeholders: ['odd'],
                file: '/home/someone/.gurita/recipes.md',
                variants: [{ name: 'default', own: true }],
                selected: 0,
              },
              'Something of my own, with `code` kept as typed.',
            ),
          ],
        },
      }),
    ),
  );
  const section = page.root.all().find((each) => each.has('recipes')) as FakeElement;
  const lists = section.children.filter((child): child is FakeElement => child instanceof FakeElement && child.has('recipe-list'));
  const rows = lists.flatMap(recipeRowsOf);
  assert.strictEqual(rows.length, 3, 'one row per action');
  assert.ok(rows.every((row) => row.tagName === 'div' && row.has('recipe-row')), 'every action stands on a row of its own');
  const shape = rows.map((row) =>
    (row.children as FakeElement[]).map((child) =>
      child.has('recipe-entry')
        ? [
            'entry',
            (child.children as FakeElement[]).map((part) =>
              part.has('recipe') ? `button ${shownName(part)}` : part.has('recipe-unknown') ? 'unknown' : part.has('recipe-variant') ? 'dropdown' : isJump(part) ? 'jump' : part.tagName,
            ),
          ]
        : [child.has('recipe-description') ? 'description' : child.tagName, child.textContent],
    ),
  );
  assert.deepStrictEqual(shape, [
    [['entry', ['button Derive tasks', 'dropdown', 'jump']], ['description', 'Derive the task list.']],
    [['entry', ['button Derive tasks (Antigravity)', 'dropdown', 'jump']]],
    [['entry', ['unknown', 'dropdown']], ['description', 'Something of my own, with `code` kept as typed.']],
  ]);
  assert.deepStrictEqual(recipeNames(page).slice(0, 2), ['Derive tasks', 'Derive tasks (Antigravity)'], 'the buttons keep their names');
  assert.strictEqual(named(page, 'Derive tasks').title, 'Derive tasks\ndefault\necho <path>', "the hover text still shows the variant's lines, beneath both names");
  const rules = stylesheetRules();
  const rule = (selector: string): Map<string, string> => {
    const found = rules.find((each) => each.selectors.includes(selector));
    assert.ok(found !== undefined, `the stylesheet holds a rule for ${selector}`);
    return found.declarations;
  };
  assert.strictEqual(rule('.recipe-list').get('flex-direction'), 'column', 'the rows stack, one beneath the other');
  assert.ok(!rule('.recipe-list').has('flex-wrap'), 'the list no longer wraps its buttons side by side');
  assert.strictEqual(rule('.recipe-row').get('display'), 'flex', 'each row lays its description to the right of its button');
  assert.ok(rule('.recipe-description') !== undefined);
});

test("each recipe button shows its name with the selected variant's name beneath it, exactly as named and never the values its lines carry, and its lines in its hover text", () => {
  const firstRun = [
    'claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable" --effort xhigh;',
    'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "opus" --effort high;',
    'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh;',
  ];
  const mixed = [
    'agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon" --effort medium;',
    'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --model "opus" --effort high;',
    'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "fable" --effort xhigh;',
  ];
  const shell = ['echo done'];
  const page = loadPage();
  page.send(
    pageOf(
      mission(ALPHA, 'Alpha', {
        step: 'first-review',
        recipes: {
          state: 'read',
          recipes: [
            runnable('Review requirements', 'shipped', firstRun, [{ name: 'Claude Code', own: false }]),
            runnable('Mixed', 'shipped', mixed),
            runnable('Partly read', 'own', ['agy -p "/gurita:finish-mission --mission <path>" --effort low;'], [{ name: 'Mine at low effort', own: true }]),
            runnable('Shell steps', 'shipped', shell),
          ],
        },
      }),
    ),
  );
  assert.deepStrictEqual(recipeParts(named(page, 'Review requirements')), ['Review requirements', 'Claude Code']);
  assert.deepStrictEqual(recipeParts(named(page, 'Mixed')), ['Mixed', 'default']);
  assert.deepStrictEqual(recipeParts(named(page, 'Partly read')), ['Partly read', 'Mine at low effort'], 'the name exactly as the variant is named, with no own mark');
  assert.deepStrictEqual(recipeParts(named(page, 'Shell steps')), ['Shell steps', 'default'], 'a variant of no readable line shows its name too');
  for (const name of ['Review requirements', 'Mixed', 'Partly read', 'Shell steps']) {
    const shown = named(page, name);
    assert.ok(!shown.all().some((each) => each.has('recipe-values')), `${name} draws no values line`);
    assert.ok(!recipeParts(shown).some((part) => part.includes(' · ')), `${name} lists no harnesses, models, or efforts`);
    assert.ok(shown.all().some((each) => each.has('recipe-variant-name')), `${name} draws the variant's name`);
  }
  assert.strictEqual(named(page, 'Review requirements').title, ['Review requirements', 'Claude Code', ...firstRun].join('\n'));
  assert.strictEqual(named(page, 'Mixed').title, ['Mixed', 'default', ...mixed].join('\n'));
  assert.strictEqual(named(page, 'Shell steps').title, ['Shell steps', 'default', ...shell].join('\n'));
});

test('every button under Actions takes the one width and the height of two lines from one stylesheet rule, whatever its texts, the card buttons none', () => {
  const rules = stylesheetRules();
  const sized = rules.filter((rule) => rule.selectors.some((selector) => /button\.(recipe|action)\b[^ ]*$/.test(selector)) && ['width', 'min-width', 'height'].some((name) => rule.declarations.has(name)));
  assert.strictEqual(sized.length, 1, 'one rule sizes the action buttons');
  assert.deepStrictEqual(sized[0].selectors, ['.recipe-list button.recipe', '.recipe-list button.action'], 'on the Actions lists alone');
  assert.deepStrictEqual(
    ['box-sizing', 'width', 'min-width', 'height', 'line-height'].map((name) => sized[0].declarations.get(name)),
    ['border-box', '20em', '20em', '3.2em', '1.3'],
  );
  const rule = (selector: string) => rules.filter((each) => each.selectors.includes(selector)).map((each) => Object.fromEntries(each.declarations));
  const cut = [{ display: 'block', 'white-space': 'nowrap', overflow: 'hidden', 'text-overflow': 'ellipsis' }];
  assert.deepStrictEqual(rule('.recipe-list .recipe-name'), cut, "the action's name takes one line, cut with an ellipsis");
  assert.deepStrictEqual(rule('.recipe-list .recipe-variant-name'), cut, "and so does the variant's name");
  assert.strictEqual(rule('.recipe-list .recipe-variant-line')[0].display, 'flex', "the mark stands on the variant's line");
  assert.deepStrictEqual(rule('.recipe-list .recipe-variant-origin'), [{ flex: 'none' }], 'and is never cut itself');

  const page = loadPage();
  const recipes = [
    runnable('Review requirements', 'shipped', ['echo <path>'], [{ name: 'starting state, review, alternatives, picks', own: false }]),
    runnable('A project recipe', 'project', ['echo <path>'], [{ name: 'team', own: false, project: true }]),
    runnable('A recipe of my own with a name far longer than the shared width', 'own', ['echo <path>']),
  ];
  page.send(liveButtons(fixedButtons('opus', 'high'), [], (missionPath, title) => mission(missionPath, title, { recipes: { state: 'read', recipes } })));
  const listed = page.root.all().filter((each) => each.has('recipe-list')).flatMap((list) => list.all().filter((each) => each.tagName === 'button' && !isJump(each)));
  assert.deepStrictEqual(listed.map(shownName), [
    'Review requirements',
    'Pause execution',
    'New task',
    'Ask in mission context',
    'Auto-assign',
    'A project recipe',
    'A recipe of my own with a name far longer than the shared width',
  ]);
  for (const each of listed) {
    assert.ok(each.has('recipe') || each.has('action'), `the rule reaches ${shownName(each)}`);
    assert.ok(each.style.width === undefined && each.style.height === undefined, 'and the page sets no size of its own');
  }
  const card = page.root.all().find((each) => each.has('card')) as FakeElement;
  const onCard = card.all().filter((each) => each.tagName === 'button' && !isJump(each));
  assert.deepStrictEqual([...new Set(onCard.map(shownName))], ['Discuss', 'Answer', 'Answer with this alternative']);
  assert.ok(onCard.every((each) => !listed.includes(each)), 'a card button stands in no Actions list');
});

test("a button under Actions holds the project mark at the end of its variant's line, and opens its hover text on both names in full", () => {
  const page = loadPage();
  const name = 'A recipe of the project with a name far longer than the shared width';
  const variant = 'a variant of the project with a name far longer than the shared width';
  const variants: Choice[] = [{ name: variant, own: false, project: true }, { name: 'short', own: false }];
  const send = (selected: number) => {
    const entry = { state: 'offered', lines: ['echo card'], variants, selected };
    page.send(
      liveButtons({ discussTask: entry, discussQuestion: entry }, [], (missionPath, title) =>
        mission(missionPath, title, { recipes: { state: 'read', recipes: [runnable(name, 'project', ['echo one', 'echo two'], variants, selected)] } }),
      ),
    );
  };
  const lines = (label: string) =>
    (named(page, label).children as FakeElement[]).map((line) => (line.has('recipe-variant-line') ? (line.children as FakeElement[]).map((each) => [each.className, each.textContent]) : line.textContent));
  send(0);
  const marked = [['recipe-variant-name', variant], ['recipe-variant-origin', 'project']];
  assert.deepStrictEqual(lines(name), [name, marked], 'two lines, the mark after the name on the second');
  assert.deepStrictEqual(lines('New task'), ['New task', marked]);
  assert.strictEqual(named(page, name).title, `${name}\n${variant}\necho one\necho two`);
  assert.strictEqual(named(page, 'New task').title, `New task\n${variant}\necho card`);
  assert.strictEqual(named(page, 'Discuss').title, 'echo card', 'a card button, never cut, shows its lines alone');
  send(1);
  assert.deepStrictEqual(lines(name), [name, [['recipe-variant-name', 'short']]], 'no mark on a variant that is not the project\'s');
  assert.strictEqual(named(page, name).title, `${name}\nshort\necho one\necho two`);
});

/** The recipe entries drawn on the page shown, each the entry's button or non-runnable entry with the dropdown beside it. */
function recipeEntries(page: Page): { shown: FakeElement; dropdown: FakeElement | undefined }[] {
  const section = page.root.all().find((each) => each.has('recipes'));
  assert.ok(section !== undefined, 'no recipe section');
  return section
    .all()
    .filter((each) => each.has('recipe-row') && !isMissionRow(each))
    .flatMap((row) => (row.children as FakeElement[]).filter((each) => each.has('recipe-entry')))
    .map((entry) => {
      const children = entry.children.filter((child): child is FakeElement => child instanceof FakeElement);
      return { shown: children[0], dropdown: children.find((child) => child.tagName === 'select') };
    });
}

/** A dropdown's options, each as its text, value, and whether it is the one selected. */
function options(dropdown: FakeElement): [string, string, boolean][] {
  return dropdown.children
    .filter((child): child is FakeElement => child instanceof FakeElement)
    .map((option) => [option.textContent, option.value, option.selected]);
}

/** The Complete tasks recipe as the extension posts it, its dropdown standing on the variant at `selected`. */
function executeTasks(selected: number): unknown {
  const lines = [
    ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;'],
    ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high;'],
    ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "sonnet" --effort medium;'],
  ][selected];
  const variants = [
    { name: 'Claude Code', own: false },
    { name: 'Antigravity', own: false },
    { name: 'Mine', own: true },
  ];
  return runnable('Complete tasks', 'shipped', lines, variants, selected);
}

test('every recipe entry has an arrow-only dropdown beside it offering its variants in order by their bare names, on the one selected', () => {
  const page = loadPage();
  page.send(
    pageOf(
      mission(ALPHA, 'Alpha', {
        step: 'execute',
        recipes: {
          state: 'read',
          recipes: [
            executeTasks(1),
            runnable('Shell steps', 'shipped', ['echo done']),
            {
              kind: 'unknown',
              name: 'Odd',
              group: 'own',
              lines: ['echo <odd>'],
              placeholders: ['odd'],
              file: '/home/someone/.gurita/recipes.md',
              variants: [
                { name: 'Plain', own: true },
                { name: 'Odd one', own: true },
              ],
              selected: 1,
            },
          ],
        },
      }),
    ),
  );
  const entries = recipeEntries(page);
  assert.deepStrictEqual(entries.map((entry) => shownName(entry.shown)), [
    'Complete tasks',
    'Shell steps',
    'Odd: unknown placeholder <odd> in /home/someone/.gurita/recipes.md',
  ]);
  for (const entry of entries) {
    assert.ok(entry.dropdown !== undefined, `a dropdown beside ${shownName(entry.shown)}`);
    assertArrowOnly(entry.dropdown);
  }
  assert.deepStrictEqual(options(entries[0].dropdown as FakeElement), [
    ['Claude Code', '0', false],
    ['Antigravity', '1', true],
    ['Mine', '2', false],
  ]);
  assert.deepStrictEqual(options(entries[1].dropdown as FakeElement), [['default', '0', true]]);
  assert.deepStrictEqual(options(entries[2].dropdown as FakeElement), [
    ['Plain', '0', false],
    ['Odd one', '1', true],
  ]);
  assert.ok(
    entries.every((entry) => options(entry.dropdown as FakeElement).every(([text]) => !text.includes('(yours)'))),
    'no option carries an own mark',
  );
  assert.strictEqual((entries[0].dropdown as FakeElement).getAttribute('aria-label'), 'The variant of Complete tasks');
  assert.strictEqual((entries[0].dropdown as FakeElement).title, 'The variant of Complete tasks');
});

test("the button's label and hover text follow the selected variant, and a click runs that variant", () => {
  const page = loadPage();
  const live = (selected: number) => pageOf(mission(ALPHA, 'Alpha', { step: 'execute', recipes: { state: 'read', recipes: [executeTasks(selected)] } }));
  page.send(live(0));
  assert.deepStrictEqual(recipeParts(named(page, 'Complete tasks')), ['Complete tasks', 'Claude Code']);
  assert.strictEqual(named(page, 'Complete tasks').title, 'Complete tasks\nClaude Code\nclaude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;');
  const before = page.posted.length;
  (recipeEntries(page)[0].dropdown as FakeElement).change('2');
  assert.deepStrictEqual(
    page.posted.slice(before),
    [{ type: 'selectVariant', mission: ALPHA, recipe: 'Complete tasks', variant: 'Mine' }],
    'picking a variant posts its name for the recipe on this mission, and nothing runs',
  );
  page.send(live(2));
  assert.deepStrictEqual(recipeParts(named(page, 'Complete tasks')), ['Complete tasks', 'Mine']);
  assert.strictEqual(named(page, 'Complete tasks').title, 'Complete tasks\nMine\nclaude -p "/gurita:complete-all-tasks --mission <path>" --model "sonnet" --effort medium;');
  assert.deepStrictEqual(options(recipeEntries(page)[0].dropdown as FakeElement).map(([, , picked]) => picked), [false, false, true]);
  named(page, 'Complete tasks').click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'runRecipe', mission: ALPHA, recipe: 'Complete tasks', variant: 'Mine' });
  page.send(live(1));
  assert.deepStrictEqual(recipeParts(named(page, 'Complete tasks')), ['Complete tasks', 'Antigravity']);
  named(page, 'Complete tasks').click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'runRecipe', mission: ALPHA, recipe: 'Complete tasks', variant: 'Antigravity' });
});

test('Complete tasks posted as the task run is drawn as a recipe button on per-task assignment with its description beside it, a hover text saying what it starts, and a click posting its variant, enabled while a run goes too', () => {
  const page = loadPage();
  const description = 'Complete every remaining task one by one, each in a session of its own under its assignment, committing each with its verified bar.';
  const taskRun = (variants: Choice[] = [{ name: 'per-task assignment', own: false }], selected = 0): unknown => ({
    kind: 'taskRun',
    name: 'Complete tasks',
    group: 'shipped',
    description,
    variants,
    selected,
  });
  const live = (entry: unknown, running: string[] = []) => pageOf(mission(ALPHA, 'Alpha', { step: 'execute', recipes: { state: 'read', recipes: [entry] } }), running);
  page.send(live(taskRun()));
  const button = named(page, 'Complete tasks');
  assert.deepStrictEqual(recipeParts(button), ['Complete tasks', 'per-task assignment'], "the button reads its name and its one variant's name, as any recipe of one variant does");
  assert.ok(button.has('recipe'), 'it takes the recipe buttons\' look');
  assert.strictEqual(
    button.title,
    'Complete tasks\nper-task assignment\nStart the task run: every remaining task in a session of its own, one at a time, under the harness, model, and effort its row in Remaining tasks shows now',
    'it runs no line of its own, so its hover text says what it starts',
  );
  assert.strictEqual(button.disabled, false);
  const row = (page.root.all().find((each) => each.has('recipe-row')) as FakeElement).children as FakeElement[];
  assert.deepStrictEqual(
    row.map((child) => (child.has('recipe-description') ? ['description', child.textContent] : ['entry'])),
    [['entry'], ['description', description]],
    'its description stands to the right of the button',
  );
  const [entry] = recipeEntries(page);
  assert.ok(entry.dropdown !== undefined, 'its dropdown stands beside it');
  assert.deepStrictEqual(options(entry.dropdown), [['per-task assignment', '0', true]], 'offering its one variant, no variant of its own to pick');
  const before = page.posted.length;
  button.click();
  assert.deepStrictEqual(page.posted.slice(before), [{ type: 'runRecipe', mission: ALPHA, recipe: 'Complete tasks', variant: 'per-task assignment' }]);

  // A variant joining it, selected, is drawn as the runnable entry the extension posts, its lines in its hover text.
  page.send(
    live({
      ...(runnable('Complete tasks', 'shipped', ['echo project <path>'], [{ name: 'per-task assignment', own: false }, { name: 'Project chain', own: false, project: true }], 1) as object),
      description,
    }),
  );
  assert.deepStrictEqual(recipeParts(named(page, 'Complete tasks')), ['Complete tasks', 'Project chain', 'project']);
  assert.strictEqual(named(page, 'Complete tasks').title, 'Complete tasks\nProject chain\necho project <path>');
  page.send(live(taskRun([{ name: 'per-task assignment', own: false }, { name: 'Project chain', own: false, project: true }])));
  assert.deepStrictEqual(options(recipeEntries(page)[0].dropdown as FakeElement), [['per-task assignment', '0', true], ['Project chain (project)', '1', false]]);

  page.send(live(taskRun(), [ALPHA]));
  assert.strictEqual(named(page, 'Complete tasks').disabled, false, 'enabled while a run of the mission goes, as every action but a conversation is');
});

test('Derive and complete tasks posted as ending in the task run is drawn as any recipe button, its hover text its lines followed by what follows them, and a click posting its variant', () => {
  const page = loadPage();
  const lines = [
    'claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;',
    'claude -p "/gurita:derive-tasks --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;',
  ];
  const description = "Record every standing recommendation as its question's answer, derive the task list, auto-assign the tasks where the project has an assignment guideline, then complete every task one by one.";
  const entry = (marked: boolean, running: string[] = []) =>
    pageOf(
      mission(ALPHA, 'Alpha', {
        step: 'derive',
        recipes: {
          state: 'read',
          recipes: [{ ...(runnable('Derive and complete tasks', 'shipped', lines, [{ name: 'answer, derive, assign, complete', own: false }]) as object), description, ...(marked ? { endsInTaskRun: true } : {}) }],
        },
      }),
      running,
    );
  page.send(entry(true));
  const button = named(page, 'Derive and complete tasks');
  assert.deepStrictEqual(recipeParts(button), ['Derive and complete tasks', 'answer, derive, assign, complete']);
  assert.ok(button.has('recipe'));
  assert.strictEqual(
    button.title,
    `Derive and complete tasks\nanswer, derive, assign, complete\n${lines.join('\n')}\nThen, once these lines all finished: Auto-assign, skipped while no task_assignment_guideline.md stands, and the task run, every remaining task in a session of its own, one at a time, under the harness, model, and effort its row in Remaining tasks then shows`,
    'its hover text shows its lines and says what follows them',
  );
  const before = page.posted.length;
  button.click();
  assert.deepStrictEqual(page.posted.slice(before), [{ type: 'runRecipe', mission: ALPHA, recipe: 'Derive and complete tasks', variant: 'answer, derive, assign, complete' }], 'a click posts its variant as any button does');
  page.send(entry(false));
  assert.strictEqual(named(page, 'Derive and complete tasks').title, ['Derive and complete tasks', 'answer, derive, assign, complete', ...lines].join('\n'), 'a variant posted with no mark shows nothing after its lines');
  page.send(entry(true, [ALPHA]));
  assert.strictEqual(named(page, 'Derive and complete tasks').disabled, false, 'enabled while a run of the mission goes');
});

test('no dropdown stands beside a fixed-name button posted with nothing, and the recipe dropdowns stay enabled while a run goes', () => {
  const page = loadPage();
  page.send(alphaPage([ALPHA]));
  eachPane(page, () => {
    const selects = page.root.all().filter((each) => each.tagName === 'select');
    const section = page.root.all().find((each) => each.has('recipes')) as FakeElement;
    const inRecipes = section.all().filter((each) => each.tagName === 'select');
    assert.strictEqual(selects.length, 2, 'one dropdown per recipe entry, none elsewhere');
    assert.deepStrictEqual(inRecipes, selects, 'every dropdown stands in the recipe list');
    for (const select of selects) {
      assert.strictEqual(select.disabled, false);
    }
    for (const text of ['Discuss', 'Answer', 'Answer with this alternative']) {
      if (buttons(page).some((each) => shownName(each) === text)) {
        assert.ok(!section.all().includes(named(page, text)), `${text} stands outside the recipe list`);
      }
    }
    for (const text of ['New task', 'Ask in mission context']) {
      assert.strictEqual(dropdownBeside(page, text), undefined, `no dropdown stands beside ${text}, posted with nothing`);
    }
  });
});

/** The settings jumps drawn beside the buttons labelled `label`, each asserted to stand last in the button's entry, directly after the dropdown, or after the button where it has none. */
function jumpsBeside(page: Page, label: string): FakeElement[] {
  return buttons(page)
    .filter((each) => shownName(each) === label)
    .map((drawn) => {
      const parts = entryOf(page, drawn).children as FakeElement[];
      assert.strictEqual(parts[0], drawn);
      assert.deepStrictEqual(
        parts.slice(1).map((part) => (isJump(part) ? 'jump' : part.tagName)),
        parts.some((part) => part.tagName === 'select') ? ['select', 'jump'] : ['jump'],
        `the jump of ${label} stands after its dropdown, or after the button where it has none`,
      );
      return parts[parts.length - 1];
    });
}

test("every button that runs a recipe, and Auto-assign, has a settings jump after its dropdown, or after itself, whose click posts its action, and Pause execution has none", () => {
  const page = loadPage();
  const targets: [string, Record<string, unknown>, number][] = [
    ['review', { recipe: 'review' }, 1],
    ['complete', { recipe: 'complete' }, 1],
    ['New task', { button: 'discussTask' }, 1],
    ['Ask in mission context', { button: 'askMission' }, 1],
    ['Auto-assign', { button: 'autoAssign' }, 1],
    ['Discuss', { button: 'discussQuestion' }, 1],
    ['Answer', { button: 'answerQuestion' }, 1],
    ['Answer with this alternative', { button: 'answerWithAlternative' }, 2],
  ];
  const disabled = Object.fromEntries(FIXED_BUTTONS.map(([, key]) => [key, { state: 'disabled', cause: 'A disabled harness.' }]));
  for (const [state, message] of [
    ['idle', liveButtons(fixedButtons('opus', 'high'), [], twoAlternatives)],
    ['while a run goes', liveButtons(fixedButtons('opus', 'high'), [ALPHA], twoAlternatives)],
    ['with every harness disabled', liveButtons(disabled, [], twoAlternatives)],
    ['with nothing posted for the buttons and no guideline', pageOf({ ...(twoAlternatives(ALPHA, 'Alpha') as object), autoAssign: { guideline: false } })],
  ] as const) {
    page.send(message);
    paneHeader(page, 'questions').click();
    for (const [label, target, count] of targets) {
      const jumps = jumpsBeside(page, label);
      assert.strictEqual(jumps.length, count, `${label} has its jump ${state}`);
      for (const jump of jumps) {
        assert.strictEqual(jump.tagName, 'button');
        assert.strictEqual(jump.textContent, '\u2699\uFE0E', 'a gear alone');
        assert.strictEqual(jump.title, `Open the settings of ${label}`);
        assert.strictEqual(jump.getAttribute('aria-label'), jump.title, 'a screen reader is told the same');
        assert.strictEqual(jump.disabled, false, `the jump of ${label} is enabled ${state}`);
        const from = page.posted.length;
        jump.click();
        assert.deepStrictEqual(page.posted.slice(from), [{ type: 'openSettings', mission: ALPHA, ...target }], `the jump of ${label} opens its settings and starts nothing`);
      }
    }
    assert.deepStrictEqual(entryOf(page, named(page, 'Pause execution')).children, [named(page, 'Pause execution')], 'Pause execution has none');
    assert.strictEqual(buttons(page).filter(isJump).length, 9, 'and no other jump stands on the page');
  }
  assert.strictEqual(named(page, 'Auto-assign').disabled, true, 'the button beside an enabled jump is disabled with no guideline');
  page.send(liveButtons(fixedButtons('opus', 'high'), [ALPHA], twoAlternatives));
  assertRunning(page);
});

test('the settings jump is as narrow as the variant arrow, and an entry that cannot run has none', () => {
  const rules = stylesheetRules();
  const rule = (selector: string) => rules.find((each) => each.selectors.includes(selector))?.declarations;
  for (const name of ['width', 'min-width', 'box-sizing', 'padding']) {
    assert.ok(rule('button.settings-jump')?.get(name) !== undefined);
    assert.strictEqual(rule('button.settings-jump')?.get(name), rule('select.recipe-variant')?.get(name), `the jump and the arrow share their ${name}`);
  }
  const page = loadPage();
  const odd = { kind: 'unknown', name: 'Odd', group: 'own', lines: ['echo <odd>'], placeholders: ['odd'], file: '/recipes.md', variants: [{ name: 'default', own: true }], selected: 0 };
  page.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: { state: 'read', recipes: [odd] } })));
  const entry = page.root.all().find((each) => each.has('recipe-entry') && each.all().some((part) => part.has('recipe-unknown'))) as FakeElement;
  assert.deepStrictEqual((entry.children as FakeElement[]).map((part) => part.tagName), ['span', 'select']);
});

/** Each fixed-name button's label, the button's key, and the hover text it shows while its recipe cannot be read. */
const FIXED_BUTTONS: [string, string, string][] = [
  ['New task', 'discussTask', 'Type an issue and open an interactive discussion of it into tasks for this mission'],
  ['Ask in mission context', 'askMission', 'Type a question and open an interactive session answering it in the context of this mission'],
  ['Discuss', 'discussQuestion', 'Type an optional note and open an interactive discussion of this question'],
  ['Answer', 'answerQuestion', 'Record an answer you type as the decision'],
  ['Answer with this alternative', 'answerWithAlternative', 'Record keep as the decision'],
];

/** A mission as `mission` builds it, enough of its questions to post a button per alternative. */
interface BuiltMission {
  questions: { state: string; questions?: { id: string; alternatives: { id: string }[] }[] };
}

/**
 * The message posting Alpha's window its page, built by `build`, its answer-with-alternative entry
 * of `entries` posted once for every alternative of every question, and the other buttons with the
 * mission.
 */
function liveButtons(entries: Record<string, unknown>, running: string[] = [], build: (missionPath: string, title: string) => unknown = mission): unknown {
  const onPage = Object.fromEntries(Object.entries(entries).filter(([key]) => key !== 'answerWithAlternative'));
  const built = build(ALPHA, 'Alpha') as BuiltMission;
  const entry = entries.answerWithAlternative;
  const alternativeButtons =
    entry === undefined
      ? []
      : (built.questions.questions ?? []).flatMap((question) =>
          question.alternatives.map((alternative) => ({ question: question.id, alternative: alternative.id, entry })),
        );
  return pageOf({ ...built, buttons: onPage, alternativeButtons }, running);
}

/** What each fixed-name button runs, as the extension posts it, every button on one line of `model` at `effort`, offering its one variant, `default`. */
function fixedButtons(model: string, effort: string): Record<string, unknown> {
  return Object.fromEntries(
    FIXED_BUTTONS.map(([, key]) => [
      key,
      {
        state: 'offered',
        lines: [`claude -p "/gurita:${key} --mission <path>" --model "${model}" --effort ${effort};`],
        variants: [{ name: 'default', own: false }],
        selected: 0,
      },
    ]),
  );
}

/** Each fixed-name button drawn with the Tasks pane and then the Open questions pane shown, by its label: its spans and its hover text. */
function fixedShown(page: Page): Record<string, [string[], string]> {
  const shown: Record<string, [string[], string]> = {};
  eachPane(page, () => {
    for (const [label] of FIXED_BUTTONS) {
      if (buttons(page).some((each) => shownName(each) === label)) {
        const drawn = named(page, label);
        shown[label] = [recipeParts(drawn), drawn.title];
      }
    }
  });
  return shown;
}

/** The fixed-name buttons standing under Actions, whose hover text opens on both names in full; the question card's show their lines alone. */
const UNDER_ACTIONS = ['New task', 'Ask in mission context'];

test("every fixed-name button shows its name with its selected variant's name beneath it, never the values its lines carry, and its lines in its hover text, following what is posted", () => {
  const page = loadPage();
  page.send(liveButtons(fixedButtons('fable', 'xhigh')));
  const expected = (model: string, effort: string) =>
    Object.fromEntries(
      FIXED_BUTTONS.map(([label, key]) => [
        label,
        [
          [label, 'default'],
          `${UNDER_ACTIONS.includes(label) ? `${label}\ndefault\n` : ''}claude -p "/gurita:${key} --mission <path>" --model "${model}" --effort ${effort};`,
        ],
      ]),
    );
  assert.deepStrictEqual(fixedShown(page), expected('fable', 'xhigh'), 'all five buttons, with either pane shown');

  // A default picked in the settings view reaches every button with the pages posted again.
  page.send(liveButtons(fixedButtons('opus', 'high')));
  assert.deepStrictEqual(fixedShown(page), expected('opus', 'high'));

  // A variant of several lines shows its name alone beneath the button's, and its lines as written.
  const mixed = [
    'agy -i "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "gemini-4-argon" --effort medium; # interactive',
    'claude -p "/gurita:recommend-all-open-questions --mission <path>" --model "opus" --effort high;',
  ];
  const one = (name: string) => ({ variants: [{ name, own: false }], selected: 0 });
  page.send(
    liveButtons({
      ...fixedButtons('opus', 'high'),
      discussQuestion: { state: 'offered', lines: mixed, ...one('Mixed') },
      discussTask: { state: 'offered', lines: ['echo <issue description>'], ...one('Echo') },
      answerQuestion: undefined,
    }),
  );
  const shown = fixedShown(page);
  assert.deepStrictEqual(shown.Discuss, [['Discuss', 'Mixed'], mixed.join('\n')]);
  assert.deepStrictEqual(shown['New task'], [['New task', 'Echo'], 'New task\nEcho\necho <issue description>'], 'a variant of no readable line shows its name too');
  assert.deepStrictEqual(shown.Answer, [['Answer'], 'Record an answer you type as the decision'], 'a recipe that cannot be read shows the name alone');

  // Nothing posted for the buttons: every one shows its name alone.
  page.send(alphaPage([]));
  assert.deepStrictEqual(
    fixedShown(page),
    Object.fromEntries(FIXED_BUTTONS.map(([label, , hover]) => [label, [[label], hover]])),
  );

  // A click posts the variant selected with what it posted before, and a run disables the mission's fixed-name buttons.
  page.send(liveButtons(fixedButtons('fable', 'xhigh')));
  named(page, 'Discuss').click();
  assert.deepStrictEqual(page.posted.slice(-1), [
    { type: 'questionButton', button: 'discussQuestion', mission: ALPHA, question: 'Pane Layout', variant: 'default' },
  ]);
  page.send(liveButtons(fixedButtons('fable', 'xhigh'), [ALPHA]));
  assertRunning(page);
});

test("a question card's head carries exactly two buttons, Discuss and Answer, each with its dropdown, and no Answer with recommendation", () => {
  const page = loadPage();
  for (const message of [alphaPage([]), liveButtons(fixedButtons('fable', 'xhigh'))]) {
    page.send(message);
    paneHeader(page, 'questions').click();
    const heads = page.root.all().filter((each) => each.has('card-head'));
    assert.strictEqual(heads.length, 1, 'one card is drawn, with one head');
    const inHead = heads[0].all().filter((each) => each.tagName === 'button' && !isJump(each)).map(shownName);
    assert.deepStrictEqual(inHead, ['Discuss', 'Answer'], "the card's head buttons, in order");
    assert.ok(!buttons(page).some((each) => shownName(each) === 'Answer with recommendation'), 'no Answer with recommendation button anywhere');
    assert.ok(!texts(page).some((text) => text.includes('Answer with recommendation')), 'and no text naming it');
  }
  const selects = page.root.all().find((each) => each.has('card-head'))?.all().filter((each) => each.tagName === 'select') ?? [];
  assert.deepStrictEqual(
    selects.map((each) => each.getAttribute('aria-label')),
    ['The variant of Discuss', 'The variant of Answer'],
    'one dropdown beside each head button',
  );
  named(page, 'Answer').click();
  assert.deepStrictEqual(page.posted.slice(-1), [
    { type: 'questionButton', button: 'answerQuestion', mission: ALPHA, question: 'Pane Layout', variant: 'default' },
  ]);
});

/** The children of `node` as plain shapes: a text node as its text, a `code` element as `{ code: <its text> }`. */
function inlineShape(node: FakeElement): (string | { code: string })[] {
  return node.children.map((child) => {
    if (child instanceof FakeElement) {
      assert.strictEqual(child.tagName, 'code', 'only code stands inside a card text');
      return { code: child.textContent };
    }
    return child.textContent;
  });
}

/** An advantage or drawback item as plain shapes: its bold label's word, then the shapes of the rest as `inlineShape` gives them. */
function pointShape(node: FakeElement): (string | { code: string })[] {
  const [label, ...rest] = node.children;
  assert.ok(label instanceof FakeElement && label.tagName === 'strong' && label.has('point-label'), 'the item opens on its bold label');
  const after = new FakeElement('li');
  after.append(...rest);
  return [label.textContent, ...inlineShape(after)];
}

test("a card drawn from backticked text shows each backticked stretch as code, in its question, rationale, and alternative's text, advantages, and drawbacks", () => {
  const page = loadPage();
  const built = mission(ALPHA, 'Alpha') as { questions: { questions: Record<string, unknown>[] } };
  built.questions.questions[0].question = 'Should `src/pane.ts` run `git log`?\n\n- not a list';
  built.questions.questions[0].recommendation = { option: 'keep', rationale: 'It keeps `execFile`.' };
  built.questions.questions[0].alternatives = [
    { id: 'keep', text: 'Keep `npm test` as it is.', advantages: ['No `--flag` added.'], drawbacks: ['Stays **slow** and `a'] },
  ];
  page.send(pageOf(built));
  paneHeader(page, 'questions').click();
  const all = page.root.all();
  const question = all.find((each) => each.has('question-text'));
  assert.ok(question !== undefined);
  assert.strictEqual(question.tagName, 'p', 'the question stays one paragraph');
  assert.deepStrictEqual(inlineShape(question), ['Should ', { code: 'src/pane.ts' }, ' run ', { code: 'git log' }, '?\n\n- not a list']);
  const rationale = all.find((each) => each.has('rationale'));
  assert.ok(rationale !== undefined);
  assert.deepStrictEqual(inlineShape(rationale), ['It keeps ', { code: 'execFile' }, '.']);
  const alternative = all.find((each) => each.has('alternative'));
  const text = alternative?.children.find((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'p');
  assert.ok(text !== undefined);
  assert.deepStrictEqual(inlineShape(text), ['Keep ', { code: 'npm test' }, ' as it is.']);
  const advantage = all.find((each) => each.has('advantage'));
  const drawback = all.find((each) => each.has('drawback'));
  assert.ok(advantage !== undefined && drawback !== undefined);
  assert.deepStrictEqual(pointShape(advantage), ['Advantage', ' ', 'No ', { code: '--flag' }, ' added.']);
  assert.deepStrictEqual(pointShape(drawback), ['Drawback', ' ', 'Stays **slow** and `a'], 'every other construct stays as written');
  const codes = all.filter((each) => each.tagName === 'code');
  assert.strictEqual(codes.length, 5);
  assert.ok(stylesheetRules().some((rule) => rule.selectors.includes('.card code')), 'the stylesheet draws code on the card');
});

test("each alternative's advantages and drawbacks are one list in the tool's order, each item a bold Advantage or Drawback label coloured by its kind, and every alternative is drawn in full, set apart from the one above it", () => {
  const page = loadPage();
  const built = mission(ALPHA, 'Alpha') as { questions: { questions: Record<string, unknown>[] } };
  built.questions.questions[0].alternatives = [
    { id: 'keep', text: 'Keep it.', advantages: ['Known.', 'Cheap.'], drawbacks: ['Slow.'] },
    { id: 'drop', text: 'Drop it.', advantages: ['Less code.'], drawbacks: ['Users lose it.', 'Docs change.'] },
    { id: 'bare', text: 'Leave it.', advantages: [], drawbacks: [] },
  ];
  page.send(pageOf(built));
  paneHeader(page, 'questions').click();
  const drawn = page.root.all().filter((each) => each.has('alternative'));
  assert.strictEqual(drawn.length, 3, 'every alternative is drawn');
  const lists = drawn.map((entry) => entry.children.filter((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'ul'));
  assert.deepStrictEqual(lists.map((each) => each.length), [1, 1, 0], 'one list per alternative holding any point, none for an alternative with none');
  const items = lists.map((each) => (each[0]?.children ?? []) as FakeElement[]);
  assert.deepStrictEqual(
    items.map((each) => each.map((item) => [item.tagName, item.className, ...pointShape(item)])),
    [
      [
        ['li', 'advantage', 'Advantage', ' ', 'Known.'],
        ['li', 'advantage', 'Advantage', ' ', 'Cheap.'],
        ['li', 'drawback', 'Drawback', ' ', 'Slow.'],
      ],
      [
        ['li', 'advantage', 'Advantage', ' ', 'Less code.'],
        ['li', 'drawback', 'Drawback', ' ', 'Users lose it.'],
        ['li', 'drawback', 'Drawback', ' ', 'Docs change.'],
      ],
      [],
    ],
    "the items keep the tool's order, every advantage then every drawback, each opening on its bold word",
  );
  for (const entry of drawn) {
    assert.ok(
      !entry.all().some((each) => each.tagName === 'details' || each.tagName === 'summary' || each.getAttribute('aria-expanded') !== undefined),
      'no alternative carries a fold control',
    );
  }
  const rules = stylesheetRules();
  const rule = (selector: string): Map<string, string> => {
    const found = rules.filter((each) => each.selectors.includes(selector));
    assert.ok(found.length > 0, `the stylesheet holds a rule for ${selector}`);
    return new Map(found.flatMap((each) => [...each.declarations]));
  };
  const colour = (value: string | undefined): string => {
    const found = /var\((--vscode-[\w-]+)\)/.exec(value ?? '');
    assert.ok(found !== null, `${value} is a theme colour`);
    return found[1];
  };
  const advantage = colour(rule('.alternative li.advantage').get('border-left-color'));
  const drawback = colour(rule('.alternative li.drawback').get('border-left-color'));
  assert.notStrictEqual(advantage, drawback, 'advantages and drawbacks take two colours');
  assert.strictEqual(colour(rule('.alternative li.advantage .point-label').get('color')), advantage, 'the advantage label takes its border colour');
  assert.strictEqual(colour(rule('.alternative li.drawback .point-label').get('color')), drawback, 'the drawback label takes its border colour');
  assert.match(drawback, /^--vscode-(charts-(orange|yellow)|editorWarning-foreground)$/, 'a drawback takes a warning or chart colour');
  for (const value of [advantage, drawback]) {
    assert.ok(!/error/i.test(value), `${value} is not the error colour`);
  }
  for (const kind of ['advantage', 'drawback']) {
    assert.match(rule(`.alternative li.${kind}`).get('border-left') ?? '', /^3px solid/, `each ${kind} draws a left border`);
  }
  assert.strictEqual(rule('.alternative li .point-label').get('font-weight'), 'bold', 'the label is bold');
  const between = rule('.alternative + .alternative');
  assert.ok(between.has('border-top') && between.has('margin-top') && between.has('padding-top'), 'each alternative is spaced and set apart from the one above it');
});

/** A live mission whose question view's first card carries two alternatives, keep and drop. */
function twoAlternatives(missionPath: string, title: string): unknown {
  const built = mission(missionPath, title) as { questions: { questions: { alternatives: unknown[] }[] } };
  built.questions.questions[0].alternatives = [
    { id: 'keep', text: 'Keep it.', advantages: [], drawbacks: [] },
    { id: 'drop', text: 'Drop it.', advantages: [], drawbacks: [] },
  ];
  return built;
}

/** The entry holding the button `drawn`. */
function entryOf(page: Page, drawn: FakeElement): FakeElement {
  const entry = page.root.all().find((each) => each.has('recipe-entry') && each.children.includes(drawn));
  assert.ok(entry !== undefined, 'the button stands in an entry');
  return entry;
}

/** The dropdown drawn beside the button labelled `label`, in the entry holding it, or undefined when none stands there. */
function dropdownBeside(page: Page, label: string): FakeElement | undefined {
  return entryOf(page, named(page, label)).children.find((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'select');
}

/** The dropdowns drawn beside the answer-with-alternative buttons, in the card's order. */
function alternativeDropdowns(page: Page): FakeElement[] {
  return page.root.all().filter((each) => each.tagName === 'select' && each.getAttribute('aria-label') === 'The variant of Answer with this alternative');
}

test("each alternative's id stands on its head line, the recommended one's beside its badge, with its button and dropdown on a row of their own beneath it, above its text, the label on one line", () => {
  const page = loadPage();
  const offered = {
    state: 'offered',
    lines: ['claude -p "/gurita:answer-open-question-with-alternative" --model "opus" --effort high;'],
    variants: [
      { name: 'Fable', own: false },
      { name: 'Opus', own: true },
    ],
    selected: 1,
  };
  const built = twoAlternatives(ALPHA, 'Alpha') as { questions: { questions: { recommendation?: unknown }[] } };
  built.questions.questions[0].recommendation = { option: 'drop', rationale: 'Less to keep.' };
  page.send(liveButtons({ answerWithAlternative: offered }, [], () => built));
  const drawn = page.root.all().filter((each) => each.has('alternative'));
  assert.strictEqual(drawn.length, 2);
  for (const [index, [id, heading]] of ([['drop', [['h6', 'drop'], ['span', 'Recommended']]], ['keep', [['h6', 'keep']]]] as const).entries()) {
    const entry = drawn[index];
    const parts = entry.children.filter((child): child is FakeElement => child instanceof FakeElement);
    assert.deepStrictEqual(
      parts.map((part) => (part.has('alternative-head') ? 'head' : part.has('alternative-actions') ? 'row' : part.tagName)),
      id === 'drop' ? ['head', 'row', 'p', 'p'] : ['head', 'row', 'p'],
      'the head line, then the button row, then the text, then the rationale on the recommended one',
    );
    const [head, row, text] = parts;
    assert.deepStrictEqual(head.children.map((child) => [(child as FakeElement).tagName, child.textContent]), heading, `${id}'s head line holds its id, and its badge when recommended`);
    assert.strictEqual(text.children.map((child) => child.textContent).join(''), id === 'keep' ? 'Keep it.' : 'Drop it.');
    assert.strictEqual(row.children.length, 1, 'the row holds one entry');
    const item = row.children[0] as FakeElement;
    assert.ok(item.has('recipe-entry'));
    const [node, dropdown] = item.children as FakeElement[];
    assert.deepStrictEqual((item.children as FakeElement[]).slice(2).map(isJump), [true], 'the button, its dropdown beside it, and its settings jump last');
    assert.strictEqual(node.tagName, 'button');
    assert.deepStrictEqual(recipeParts(node), ['Answer with this alternative', 'Opus'], 'the label reads the title, then the variant');
    assert.strictEqual(dropdown, alternativeDropdowns(page)[index]);
    assertArrowOnly(dropdown);
  }
  // The row's button draws the variant's name inline, on the title's line, where every other button draws it beneath.
  const rules = stylesheetRules();
  const inline = rules.find((rule) => rule.selectors.includes('.alternative-actions button.action .recipe-variant-name'));
  assert.ok(inline !== undefined, 'the stylesheet holds a rule for the row');
  assert.strictEqual(inline.declarations.get('display'), 'inline');
  const beneath = rules.findIndex((rule) => rule.selectors.includes('button.action .recipe-variant-name'));
  assert.strictEqual(rules[beneath].declarations.get('display'), 'block');
  assert.ok(rules.indexOf(inline) > beneath, "the row's rule comes after the block rule it overrides");
});

/** The width a character takes and the height a line takes in the stand-in layout of a question area. */
const CHAR_WIDTH = 8;
const LINE_HEIGHT = 18.4;

/** The height the one-way-door slot's badge and spacing take in that layout, its reason's lines apart. */
const BADGE_HEIGHT = 30;

/**
 * A page whose question area is laid out in a pane `pane.width` wide: the question text and a mark's
 * reason each wrap at `CHAR_WIDTH` per character into lines `LINE_HEIGHT` high, a mark adding
 * `BADGE_HEIGHT`, or the area takes the height set on it when one is, as the browser's layout does;
 * every other element takes no size.
 */
function questionPage(pane: { width: number }): Page {
  return loadPage((element) => {
    if (!element.has('question-area')) {
      return 0;
    }
    if (element.style.height !== undefined && element.style.height !== '') {
      return { width: pane.width, height: Number.parseFloat(element.style.height) };
    }
    const wrapped = (text: FakeElement) => Math.max(1, Math.ceil((renderedText(text).length * CHAR_WIDTH) / pane.width)) * LINE_HEIGHT;
    const height = (element.children as FakeElement[])
      .map((part) => (part.has('one-way-door') ? BADGE_HEIGHT + wrapped(part.children[1] as FakeElement) : wrapped(part)))
      .reduce((sum, each) => sum + each, 0);
    return { width: pane.width, height };
  });
}

/** Alpha's page with one open question per text in `texts`, each titled by its place and marked a one-way door where `reasons` holds a reason at that place. */
function questionsPage(texts: string[], reasons: (string | undefined)[] = []): unknown {
  const built = mission(ALPHA, 'Alpha') as { questions: { questions: Record<string, unknown>[] } };
  const [template] = built.questions.questions;
  built.questions.questions = texts.map((question, index) => ({
    ...template,
    id: `Question ${index + 1}`,
    question,
    ...(reasons[index] === undefined ? {} : { oneWayDoor: reasons[index] }),
  }));
  return pageOf(built);
}

/** The question area of the card shown. */
function questionArea(page: Page): FakeElement {
  const found = page.root.all().filter((each) => each.has('question-area'));
  assert.strictEqual(found.length, 1, 'one question area is drawn');
  return found[0];
}

const SHORT_QUESTION = 'Is it `on`?';
const MEDIUM_QUESTION = 'M'.repeat(90);
const LONG_QUESTION = 'L'.repeat(190);

test("the question area takes the height of the mission's longest question at the window's width, on every card", () => {
  const pane = { width: 400 };
  const page = questionPage(pane);
  page.send(questionsPage([SHORT_QUESTION, LONG_QUESTION, MEDIUM_QUESTION]));
  paneHeader(page, 'questions').click();
  // 190 characters at 50 a line wrap to 4 lines of 18.4, 73.6 rounded up.
  for (const [index, text] of [SHORT_QUESTION, LONG_QUESTION, MEDIUM_QUESTION].entries()) {
    const area = questionArea(page);
    assert.strictEqual(area.style.height, '74px', `card ${index + 1} takes the longest question's height`);
    assert.strictEqual(renderedText(area), text.replace(/`/g, ''), `card ${index + 1} shows its own question`);
    if (index === 0) {
      assert.deepStrictEqual(inlineShape(area.children[0] as FakeElement), ['Is it ', { code: 'on' }, '?'], 'the shown question keeps its rendered code');
    }
    page.key('ArrowRight');
  }
});

test('the question area is sized again to the longest question whenever the window is resized', () => {
  const pane = { width: 400 };
  const page = questionPage(pane);
  page.send(questionsPage([SHORT_QUESTION, LONG_QUESTION, MEDIUM_QUESTION]));
  paneHeader(page, 'questions').click();
  for (const [width, height] of [
    [200, '148px'], // 190 characters at 25 a line: 8 lines.
    [1000, '37px'], // at 125 a line: 2 lines.
    [2000, '19px'], // the longest fits one line, as every other does.
    [400, '74px'],
  ] as [number, string][]) {
    pane.width = width;
    page.resize();
    assert.strictEqual(questionArea(page).style.height, height, `at ${width}`);
    assert.strictEqual(renderedText(questionArea(page)), 'Is it on?', `the shown question stays shown at ${width}`);
  }
});

test('the question area is sized again to the longest question whenever the question set changes', () => {
  const pane = { width: 400 };
  const page = questionPage(pane);
  page.send(questionsPage([SHORT_QUESTION, LONG_QUESTION, MEDIUM_QUESTION]));
  paneHeader(page, 'questions').click();
  assert.strictEqual(questionArea(page).style.height, '74px');
  page.send(questionsPage([SHORT_QUESTION, MEDIUM_QUESTION]));
  assert.strictEqual(questionArea(page).style.height, '37px', 'the longest question answered, the area shrinks to the next longest: 2 lines');
  page.send(questionsPage([SHORT_QUESTION, MEDIUM_QUESTION, 'X'.repeat(400)]));
  assert.strictEqual(questionArea(page).style.height, '148px', 'a longer question added, the area grows to it: 8 lines');
  page.send(questionsPage([SHORT_QUESTION]));
  assert.strictEqual(questionArea(page).style.height, '19px', 'one question left, the area takes its height');
  assert.strictEqual(renderedText(questionArea(page)), 'Is it on?');
});

/** What the question area shown holds: its question's text and, where the slot stands, the badge and the reason. */
function areaParts(page: Page): string[] {
  return (questionArea(page).children as FakeElement[]).flatMap((part) => (part.has('one-way-door') ? (part.children as FakeElement[]).map(renderedText) : [renderedText(part)]));
}

test('the question area takes the height of the tallest question with its own one-way-door slot, on marked and unmarked cards alike, at every width', () => {
  const pane = { width: 400 };
  const page = questionPage(pane);
  const texts = ['Plain?', LONG_QUESTION, MEDIUM_QUESTION, 'Short?'];
  const reasons = [undefined, undefined, 'R'.repeat(140), 'Brief.'];
  page.send(questionsPage(texts, reasons));
  paneHeader(page, 'questions').click();
  // The longest text, unmarked, is not the tallest question: a shorter one with its reason is.
  for (const [width, height] of [
    [400, '122px'], // 90 characters in 2 lines, the badge's 30, and 140 in 3 lines; the longest text takes 73.6.
    [200, '214px'], // 4 lines, the badge, and 6 lines.
    [1000, '86px'], // 1 line, the badge, and 2 lines.
    [2000, '67px'], // 1 line, the badge, and 1 line.
  ] as [number, string][]) {
    pane.width = width;
    page.resize();
    for (const [index, text] of texts.entries()) {
      assert.strictEqual(questionArea(page).style.height, height, `card ${index + 1} at ${width}`);
      const reason = reasons[index];
      assert.deepStrictEqual(areaParts(page), reason === undefined ? [text] : [text, 'One-way door', reason], `card ${index + 1} holds its own parts alone`);
      page.key('ArrowRight');
    }
    named(page, 'First').click();
  }
});

test('the question area is sized again as marked questions come and go, and a mission with none marked reserves nothing for a mark', () => {
  const page = questionPage({ width: 400 });
  page.send(questionsPage([SHORT_QUESTION, LONG_QUESTION]));
  paneHeader(page, 'questions').click();
  assert.strictEqual(questionArea(page).style.height, '74px', 'none marked: the longest text alone');
  page.send(questionsPage([SHORT_QUESTION, LONG_QUESTION, SHORT_QUESTION], [undefined, 'It is released.']));
  assert.strictEqual(questionArea(page).style.height, '122px', 'the longest marked: 4 lines, the badge, and 1 line');
  assert.deepStrictEqual(areaParts(page), ['Is it on?'], 'the unmarked card shown holds its text alone');
  page.send(questionsPage([SHORT_QUESTION, SHORT_QUESTION], [undefined, 'It is released.']));
  assert.strictEqual(questionArea(page).style.height, '67px', 'the tallest answered: 1 line, the badge, and 1 line');
  page.send(questionsPage([SHORT_QUESTION, SHORT_QUESTION]));
  assert.strictEqual(questionArea(page).style.height, '19px', 'the mark gone, its space goes with it');
});

test('an area the window has not laid out is given no height, and the stylesheet gives the area none and no scrolling', () => {
  const page = loadPage();
  page.send(questionsPage([SHORT_QUESTION, LONG_QUESTION]));
  paneHeader(page, 'questions').click();
  assert.strictEqual(questionArea(page).style.height, '', 'measured at no height, the area takes its own');
  const rules = stylesheetRules().filter((rule) => rule.selectors.some((selector) => selector.includes('question-')));
  assert.deepStrictEqual(rules.map((rule) => rule.selectors), [['.card .question-text']]);
  for (const property of ['height', 'max-height', 'min-height', 'overflow', 'overflow-y']) {
    assert.ok(!rules[0].declarations.has(property), `.card .question-text sets no ${property}`);
  }
});

/** A card whose question carries three alternatives, first, second, and third, and the pick `recommendation`, drawn on the Open questions pane. */
function threeAlternatives(recommendation: { option: string; rationale: string } | undefined): Page {
  const page = loadPage();
  const built = mission(ALPHA, 'Alpha') as { questions: { questions: Record<string, unknown>[] } };
  built.questions.questions[0].alternatives = [
    { id: 'first', text: 'The first.', advantages: ['Quick.'], drawbacks: ['Thin.'] },
    { id: 'second', text: 'The second.', advantages: ['Solid.'], drawbacks: ['Slow.'] },
    { id: 'third', text: 'The third.', advantages: [], drawbacks: [] },
  ];
  if (recommendation === undefined) {
    delete built.questions.questions[0].recommendation;
  } else {
    built.questions.questions[0].recommendation = recommendation;
  }
  page.send(pageOf(built));
  paneHeader(page, 'questions').click();
  return page;
}

/** The card shown, as the class or tag of each child, its slots named by their heading. */
function cardSlots(page: Page): string[] {
  const card = page.root.all().find((each) => each.has('card'));
  assert.ok(card !== undefined, 'a card is drawn');
  const slots = (card.children as FakeElement[]).flatMap((child) => (child.has('question-area') ? (child.children as FakeElement[]) : [child]));
  return slots.map((child) =>
    child.has('card-head') ? 'head' : child.has('question-text') ? 'question' : `${child.className}: ${(child.children[0] as FakeElement).textContent}`,
  );
}

/** Each alternative drawn, as its id and whether it carries the Recommended badge. */
function alternativeHeads(page: Page): [string, boolean][] {
  return page.root
    .all()
    .filter((each) => each.has('alternative'))
    .map((entry) => {
      const head = entry.children.find((child): child is FakeElement => child instanceof FakeElement && child.has('alternative-head'));
      assert.ok(head !== undefined);
      const badge = head.children.find((child): child is FakeElement => child instanceof FakeElement && child.has('badge'));
      if (badge !== undefined) {
        assert.strictEqual(badge.textContent, 'Recommended', 'the badge reads Recommended');
        assert.ok(entry.has('recommended'), 'the badged alternative carries the class recommended');
      }
      return [(head.children[0] as FakeElement).textContent, badge !== undefined];
    });
}

test('with a pick the recommended alternative is badged and listed first, its rationale beneath its text and above its advantages and drawbacks, and no pick block stands', () => {
  const page = threeAlternatives({ option: 'second', rationale: 'It holds `up`.' });
  assert.deepStrictEqual(cardSlots(page), ['head', 'question', 'slot: Alternatives'], 'no pick block stands between the question and the alternatives');
  assert.deepStrictEqual(alternativeHeads(page), [['second', true], ['first', false], ['third', false]], 'the recommended one first, the others in the document order');
  const entry = page.root.all().find((each) => each.has('recommended'));
  assert.ok(entry !== undefined);
  const parts = (entry.children as FakeElement[]).map((part) =>
    part.has('alternative-head') ? 'head' : part.has('alternative-actions') ? 'row' : part.has('rationale') ? 'rationale' : part.tagName,
  );
  assert.deepStrictEqual(parts, ['head', 'row', 'p', 'rationale', 'ul'], 'the text, then the rationale, then the advantages and drawbacks');
  const rationale = entry.children[3] as FakeElement;
  assert.strictEqual(rationale.tagName, 'p');
  assert.deepStrictEqual(inlineShape(rationale), ['It holds ', { code: 'up' }, '.'], 'the rationale is drawn by the text renderer');
  assert.strictEqual(page.root.all().filter((each) => each.has('rationale')).length, 1, 'only the recommended alternative carries the rationale');
  assert.ok(!texts(page).some((text) => text.includes('(picked)') || text.startsWith('Pick:') || text === 'No pick yet'), 'no other mark of the pick is drawn');
  const rules = stylesheetRules();
  for (const selector of ['.alternative-head .badge', '.alternative p.rationale']) {
    assert.ok(rules.some((rule) => rule.selectors.includes(selector)), `the stylesheet holds a rule for ${selector}`);
  }
});

test('the pick of the first alternative keeps the document order, badged on the first', () => {
  const page = threeAlternatives({ option: 'first', rationale: 'Quick wins.' });
  assert.deepStrictEqual(alternativeHeads(page), [['first', true], ['second', false], ['third', false]]);
});

test('with no pick the card holds a one-line No pick yet slot and the alternatives in the document order, none badged', () => {
  const page = threeAlternatives(undefined);
  assert.deepStrictEqual(cardSlots(page), ['head', 'question', 'slot pick: No pick yet', 'slot: Alternatives']);
  const slot = page.root.all().find((each) => each.has('pick'));
  assert.ok(slot !== undefined);
  assert.strictEqual(slot.children.length, 1, 'the slot holds its one line alone');
  assert.deepStrictEqual(alternativeHeads(page), [['first', false], ['second', false], ['third', false]]);
  assert.strictEqual(page.root.all().filter((each) => each.has('rationale')).length, 0, 'no rationale is drawn');
});

test('with a pick naming no alternative of the question the slot holds the stray-pick warning and its rationale, the alternatives in the document order, none badged', () => {
  const page = threeAlternatives({ option: 'fourth', rationale: 'Gone `away`.' });
  assert.deepStrictEqual(cardSlots(page), ['head', 'question', 'slot pick stray: Pick: fourth (names no alternative of this question)', 'slot: Alternatives']);
  const slot = page.root.all().find((each) => each.has('pick'));
  assert.ok(slot !== undefined);
  const rationale = slot.children[1] as FakeElement;
  assert.strictEqual(rationale.tagName, 'p');
  assert.deepStrictEqual(inlineShape(rationale), ['Gone ', { code: 'away' }, '.'], 'the rationale stands in the warning slot');
  assert.deepStrictEqual(alternativeHeads(page), [['first', false], ['second', false], ['third', false]]);
  assert.strictEqual(page.root.all().filter((each) => each.has('rationale')).length, 0, 'no alternative carries the rationale');
});

test('a dropdown beside each fixed-name button offers its variants and stands on the one selected, its pick, the label, and a click following it', () => {
  const page = loadPage();
  const models = ['fable', 'opus'];
  /** Each button offering a shipped Fable, the default, and an own Opus variant, standing on the one at `selected`. */
  const offered = (selected: number) =>
    Object.fromEntries(
      FIXED_BUTTONS.map(([, key]) => [
        key,
        {
          state: 'offered',
          lines: [`claude -p "/gurita:${key}" --model "${models[selected]}" --effort high;`],
          variants: [
            { name: 'Fable', own: false, isDefault: true },
            { name: 'Opus', own: true },
          ],
          selected,
        },
      ]),
    );
  page.send(liveButtons(offered(1), [], twoAlternatives));
  const besides: Record<string, [string, string, boolean][]> = {};
  eachPane(page, (pane) => {
    for (const [label] of FIXED_BUTTONS) {
      if (pane === 'tasks' && ['Discuss', 'Answer', 'Answer with this alternative'].includes(label)) {
        continue;
      }
      const dropdown = dropdownBeside(page, label);
      assert.ok(dropdown !== undefined, `a dropdown stands beside ${label}`);
      assert.strictEqual(dropdown.getAttribute('aria-label'), `The variant of ${label}`);
      assertArrowOnly(dropdown);
      besides[label] = options(dropdown);
      assert.deepStrictEqual(recipeParts(named(page, label)), [label, 'Opus'], `${label} shows the variant selected by its bare name`);
    }
  });
  const selectedOpus: [string, string, boolean][] = [
    ['Fable (default)', '0', false],
    ['Opus', '1', true],
  ];
  assert.deepStrictEqual(besides, Object.fromEntries(FIXED_BUTTONS.map(([label]) => [label, selectedOpus])));

  // Each answer-with-alternative button has a dropdown of its own beside it, and none is shared beside the Alternatives heading.
  const alternatives = buttons(page).filter((each) => shownName(each) === 'Answer with this alternative');
  assert.strictEqual(alternatives.length, 2);
  const own = alternativeDropdowns(page);
  assert.strictEqual(own.length, 2, 'one dropdown per alternative');
  assert.ok(!page.root.all().some((each) => each.has('alternatives-head')), 'no dropdown stands beside the Alternatives heading');
  for (const [index, each] of alternatives.entries()) {
    assert.ok(entryOf(page, each).children.includes(own[index]), 'each dropdown stands beside its own button');
    assertArrowOnly(own[index]);
    assert.deepStrictEqual(options(own[index]), selectedOpus);
    assert.deepStrictEqual(recipeParts(each), ['Answer with this alternative', 'Opus']);
    assert.strictEqual(each.title, 'claude -p "/gurita:answerWithAlternative" --model "opus" --effort high;');
  }

  // A pick posts the variant with the button, and the mission for a button on a mission's page.
  let count = page.posted.length;
  (dropdownBeside(page, 'Discuss') as FakeElement).change('0');
  own[1].change('0');
  paneHeader(page, 'tasks').click();
  (dropdownBeside(page, 'New task') as FakeElement).change('0');
  (dropdownBeside(page, 'Ask in mission context') as FakeElement).change('0');
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'selectButtonVariant', button: 'discussQuestion', mission: ALPHA, variant: 'Fable' },
    { type: 'selectAlternativeVariant', mission: ALPHA, question: 'Pane Layout', alternative: 'drop', variant: 'Fable' },
    { type: 'selectButtonVariant', button: 'discussTask', mission: ALPHA, variant: 'Fable' },
    { type: 'selectButtonVariant', button: 'askMission', mission: ALPHA, variant: 'Fable' },
  ]);

  // A click posts the variant selected.
  count = page.posted.length;
  named(page, 'New task').click();
  named(page, 'Ask in mission context').click();
  paneHeader(page, 'questions').click();
  named(page, 'Answer').click();
  for (const each of buttons(page).filter((node) => shownName(node) === 'Answer with this alternative')) {
    each.click();
  }
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'taskButton', mission: ALPHA, variant: 'Opus' },
    { type: 'askButton', mission: ALPHA, variant: 'Opus' },
    { type: 'questionButton', button: 'answerQuestion', mission: ALPHA, question: 'Pane Layout', variant: 'Opus' },
    { type: 'alternativeButton', mission: ALPHA, question: 'Pane Layout', alternative: 'keep', variant: 'Opus' },
    { type: 'alternativeButton', mission: ALPHA, question: 'Pane Layout', alternative: 'drop', variant: 'Opus' },
  ]);

  // The pages posted again with another variant selected: the dropdowns, the labels, and a click follow it.
  page.send(liveButtons(offered(0), [], twoAlternatives));
  assert.deepStrictEqual(options(dropdownBeside(page, 'Discuss') as FakeElement).map(([, , picked]) => picked), [true, false]);
  assert.deepStrictEqual(recipeParts(named(page, 'Discuss')), ['Discuss', 'Fable']);
  assert.strictEqual(named(page, 'Discuss').title, 'claude -p "/gurita:discussQuestion" --model "fable" --effort high;');
  count = page.posted.length;
  named(page, 'Discuss').click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'questionButton', button: 'discussQuestion', mission: ALPHA, question: 'Pane Layout', variant: 'Fable' }]);

  // While a run goes the buttons and every dropdown stay enabled.
  page.send(liveButtons(offered(1), [ALPHA], twoAlternatives));
  assertRunning(page);
  eachPane(page, () => {
    for (const select of page.root.all().filter((each) => each.tagName === 'select')) {
      assert.strictEqual(select.disabled, false);
    }
  });
});

test("each answer-with-alternative button draws, picks, and runs the variant its own dropdown stands on, whatever another alternative's stands on", () => {
  const page = loadPage();
  /** The entry of one alternative's button, offering a shipped Fable and an own Opus variant, standing on the one at `selected`. */
  const entry = (selected: number) => ({
    state: 'offered',
    lines: [`claude -p "/gurita:answer-open-question-with-alternative" --model "${['fable', 'opus'][selected]}" --effort high;`],
    variants: [
      { name: 'Fable', own: false },
      { name: 'Opus', own: true },
    ],
    selected,
  });
  /** Alpha's page, its first card's keep and drop buttons standing on the variants at `keep` and `drop`. */
  const send = (keep: unknown, drop: unknown) =>
    page.send(
      pageOf({
        ...(twoAlternatives(ALPHA, 'Alpha') as object),
        buttons: {},
        alternativeButtons: [
          { question: 'Pane Layout', alternative: 'keep', entry: keep },
          { question: 'Pane Layout', alternative: 'drop', entry: drop },
        ],
      }),
    );
  const shown = () => {
    const drawn = buttons(page).filter((each) => shownName(each) === 'Answer with this alternative');
    return drawn.map((each) => [recipeParts(each), each.title, options(entryOf(page, each).children.find((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'select') as FakeElement).map(([, , picked]) => picked)]);
  };

  send(entry(0), entry(1));
  assert.deepStrictEqual(shown(), [
    [['Answer with this alternative', 'Fable'], 'claude -p "/gurita:answer-open-question-with-alternative" --model "fable" --effort high;', [true, false]],
    [['Answer with this alternative', 'Opus'], 'claude -p "/gurita:answer-open-question-with-alternative" --model "opus" --effort high;', [false, true]],
  ], 'each button and its dropdown stand on the variant posted for its own alternative');

  // A pick on one alternative posts that alternative alone, and nothing runs.
  let count = page.posted.length;
  alternativeDropdowns(page)[0].change('1');
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'selectAlternativeVariant', mission: ALPHA, question: 'Pane Layout', alternative: 'keep', variant: 'Opus' }]);

  // Each click posts the variant its own button stands on.
  count = page.posted.length;
  for (const each of buttons(page).filter((node) => shownName(node) === 'Answer with this alternative')) {
    each.click();
  }
  assert.deepStrictEqual(page.posted.slice(count), [
    { type: 'alternativeButton', mission: ALPHA, question: 'Pane Layout', alternative: 'keep', variant: 'Fable' },
    { type: 'alternativeButton', mission: ALPHA, question: 'Pane Layout', alternative: 'drop', variant: 'Opus' },
  ]);

  // Posted again with keep on Opus, keep follows and drop stays where it stood.
  send(entry(1), entry(1));
  assert.deepStrictEqual(shown().map(([parts, , picked]) => [parts, picked]), [
    [['Answer with this alternative', 'Opus'], [false, true]],
    [['Answer with this alternative', 'Opus'], [false, true]],
  ]);

  // A button posted with no variant is drawn disabled with no dropdown; one posted with nothing shows its name alone, with none.
  send({ state: 'disabled', cause: 'Every variant has a line on a disabled harness.' }, entry(0));
  const [keep, drop] = buttons(page).filter((each) => shownName(each) === 'Answer with this alternative');
  assert.strictEqual(keep.disabled, true);
  assert.strictEqual(alternativeDropdowns(page).length, 1);
  assert.ok(entryOf(page, drop).children.includes(alternativeDropdowns(page)[0]), 'the other alternative keeps its own dropdown');
  page.send(pageOf({ ...(twoAlternatives(ALPHA, 'Alpha') as object), buttons: {} }));
  assert.strictEqual(alternativeDropdowns(page).length, 0);
  assert.deepStrictEqual(recipeParts(buttons(page).filter((each) => shownName(each) === 'Answer with this alternative')[1]), ['Answer with this alternative']);
  assert.strictEqual(buttons(page).filter((each) => shownName(each) === 'Answer with this alternative')[1].title, 'Record drop as the decision');
});

test('a fixed-name button posted with no variant, every one left out for a disabled harness, stays drawn but disabled, with no dropdown', () => {
  const page = loadPage();
  const cause = 'Every variant of the recipe this button can run has a line on a disabled harness.';
  const none = Object.fromEntries(FIXED_BUTTONS.map(([, key]) => [key, { state: 'disabled', cause }]));
  page.send(liveButtons(none));
  eachPane(page, () => {
    for (const [label, , hover] of FIXED_BUTTONS) {
      if (buttons(page).some((each) => shownName(each) === label)) {
        const drawn = named(page, label);
        assert.strictEqual(drawn.disabled, true, `${label} is disabled`);
        assert.deepStrictEqual(recipeParts(drawn), [label], `${label} shows its name alone`);
        assert.strictEqual(drawn.title, `${hover}\n${cause}`);
        assert.strictEqual(dropdownBeside(page, label), undefined, `no dropdown stands beside ${label}`);
      }
    }
    const section = page.root.all().find((each) => each.has('recipes')) as FakeElement;
    assert.deepStrictEqual(
      page.root.all().filter((each) => each.tagName === 'select'),
      section.all().filter((each) => each.tagName === 'select'),
      'only the recipe list holds dropdowns',
    );
  });
  assert.strictEqual(named(page, 'review').disabled, false, 'review stays enabled');
});

test("a mission's page draws the recipe failure posted with its mission", () => {
  const page = loadPage();
  page.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: { state: 'failed', cause: 'EACCES: recipes.md' } })));
  const section = page.root.all().find((each) => each.has('recipes'));
  assert.ok(section !== undefined);
  assert.deepStrictEqual(
    section.all().filter((each) => each.tagName === 'p' || each.tagName === 'pre').map((each) => each.textContent),
    ['The actions could not be read.', 'EACCES: recipes.md'],
  );
  assert.deepStrictEqual(recipeNames(page), []);
});

test('a run posted as started draws the page running, and its terminal closing draws it idle again', () => {
  const page = loadPage();
  page.send(alphaPage([]));
  assertIdle(page);
  page.send({ type: 'running', missions: [ALPHA] });
  assertRunning(page);
  page.send({ type: 'running', missions: [] });
  assertIdle(page);
  page.send(alphaPage([ALPHA]));
  assertRunning(page);
  page.send(alphaPage([]));
  assertIdle(page);
});

/** The page's status area, of which exactly one is drawn, its headline, and its place among the page's parts. */
function statusArea(page: Page): { area: FakeElement; headline: FakeElement; place: number; parts: string[] } {
  const found = page.root.all().filter((each) => each.has('status-area'));
  assert.strictEqual(found.length, 1, 'the page draws one status area');
  const headline = found[0].all().find((each) => each.has('status-headline'));
  assert.ok(headline !== undefined, 'the status area holds its headline');
  const drawn = page.root.all().find((each) => each.has('page'));
  assert.ok(drawn !== undefined);
  const parts = drawn.children.filter((child): child is FakeElement => child instanceof FakeElement);
  return { area: found[0], headline, place: parts.indexOf(found[0]), parts: parts.map((each) => each.className) };
}

/** The texts of the headline's parts in order, the control's label among them. */
function headlineParts(headline: FakeElement): string[] {
  return headline.children.filter((child): child is FakeElement => child instanceof FakeElement).map((child) => child.textContent);
}

/** The note of Alpha's running run as the extension posts it. */
function alphaRun(started: number, variant?: string): unknown {
  return { mission: ALPHA, recipe: 'Review requirements', ...(variant === undefined ? {} : { variant }), started };
}

test("a running mission's status area beneath the diagram shows its headline, and an idle one keeps its place out of sight", () => {
  const page = loadPage();
  page.send(alphaPage([]));
  const idle = statusArea(page);
  assert.strictEqual(idle.headline.has('idle'), true, 'the headline is out of sight while no run is going');
  assert.strictEqual(idle.headline.getAttribute('aria-hidden'), 'true');
  assert.ok(!idle.headline.all().some((each) => each.tagName === 'button'), 'an idle headline draws no control');
  assert.ok(idle.parts[idle.place - 1].split(' ').includes('workflow'), 'the status area stands directly beneath the diagram');
  page.send({ type: 'running', missions: [ALPHA], runs: [alphaRun(Math.floor(Date.now() / 1000))] });
  const shown = statusArea(page);
  assert.strictEqual(shown.headline.has('idle'), false, 'the headline shows while the run is going');
  assert.strictEqual(shown.headline.getAttribute('aria-hidden'), 'false');
  assert.strictEqual(shown.headline.getAttribute('role'), 'status');
  assert.strictEqual(shown.place, idle.place, 'the status area stands at the same place in both states');
  assert.deepStrictEqual(shown.parts, idle.parts, 'no part of the page moves');
  page.send({ type: 'running', missions: [] });
  assert.strictEqual(statusArea(page).headline.has('idle'), true, 'the terminal closing hides it again');
  page.send(pageOf(mission(BETA, 'Beta'), [ALPHA]));
  assert.strictEqual(statusArea(page).headline.has('idle'), true, "another mission's run shows nothing on this page");
});

test("the status area's headline names the run's action, its variant, and the clock since the action started, ticking each second", () => {
  let now = 1764251405_000;
  const page = loadScript('page.js', undefined, { now: () => now });
  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: [alphaRun(1764251405 - 75, 'Opus deep')] });
  const { headline } = statusArea(page);
  assert.deepStrictEqual(headlineParts(headline), ['Running', 'Review requirements', 'Opus deep', '1m 15s', 'Show terminal', 'Show thinking']);
  const clock = headline.all().find((each) => each.has('status-clock'));
  assert.ok(clock !== undefined);
  assert.strictEqual(page.intervals(), 1, 'one interval ticks the clock');
  now += 5000;
  page.tick();
  assert.strictEqual(clock.textContent, '1m 20s', 'five seconds later it shows five seconds more');
  page.send({ type: 'running', missions: [ALPHA], runs: [{ mission: ALPHA, recipe: 'Auto-assign', started: 1764251405 }] });
  assert.deepStrictEqual(headlineParts(statusArea(page).headline), ['Running', 'Auto-assign', '5s', 'Show terminal', 'Show thinking'], 'a run whose click ran no variant names none');
  page.send({ type: 'running', missions: [ALPHA], runs: [{ mission: BETA, recipe: 'review', started: 1764251405 }] });
  assert.deepStrictEqual(headlineParts(statusArea(page).headline), ['Running', 'A run', 'Show terminal', 'Show thinking'], 'a run posted with no note of its own is still shown going');
  page.send({ type: 'running', missions: [] });
  assert.strictEqual(page.intervals(), 0, "the run's end stops the ticking");
});

test("during a task run the headline adds the title of the task in flight, the one whose row draws the live timer", () => {
  let now = 1764251405_000;
  const page = loadScript('page.js', undefined, { now: () => now });
  const run = { mission: ALPHA, recipe: 'Derive and complete tasks', variant: 'answer, derive, assign, complete', started: 1764251405 - 3700 };
  page.send({ ...(inFlightPage({ title: 'Second Task', started: 1764251405 - 60 }) as Record<string, unknown>), runs: [run], taskRuns: [ALPHA] });
  assert.deepStrictEqual(headlineParts(statusArea(page).headline), ['Running', 'Derive and complete tasks', 'answer, derive, assign, complete', '1h 1m 40s', 'Task: Second Task', 'Show terminal', 'Show thinking']);
  page.send({ ...(inFlightPage({ title: 'Gone Task', started: 100 }) as Record<string, unknown>), runs: [run] });
  assert.deepStrictEqual(
    headlineParts(statusArea(page).headline),
    ['Running', 'Derive and complete tasks', 'answer, derive, assign, complete', '1h 1m 40s', 'Show terminal', 'Show thinking'],
    'a task in flight not among the remaining tasks is not named',
  );
});

test('while a task of the run waits for the user the headline says so in place of the task in flight, also once that task left the list, and as before once it ended', () => {
  const page = loadPage();
  const run = { mission: ALPHA, recipe: 'Complete tasks', started: 1764251405 };
  const said = () => headlineParts(statusArea(page).headline).filter((each) => each.startsWith('Task'));
  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: [run] });
  assert.deepStrictEqual(said(), []);
  page.send({ type: 'running', missions: [ALPHA], runs: [{ ...run, waits: 'Ship The <b>Parser</b>' }] });
  assert.deepStrictEqual(said(), ['Task waits for you: Ship The <b>Parser</b>'], 'told though no remaining task has that title');
  assert.strictEqual(statusArea(page).headline.has('waits'), true);
  assert.strictEqual(headlineParts(statusArea(page).headline)[0], 'Running', 'the run still goes');
  assert.strictEqual(named(page, 'Show terminal').disabled, false);
  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: [{ ...run, waits: 'Ship It' }] });
  assert.deepStrictEqual(said(), ['Task waits for you: Ship It'], 'a page posted afresh tells it too');
  page.send({ type: 'running', missions: [ALPHA], runs: [run] });
  assert.deepStrictEqual(said(), []);
  assert.strictEqual(statusArea(page).headline.has('waits'), false);
  page.send({ type: 'running', missions: [ALPHA], runs: [{ ...run, mission: BETA, waits: 'Ship It' }] });
  assert.deepStrictEqual(said(), [], "another mission's waiting task shows nothing here");
});

test("the status area's Show terminal control stays enabled while the run goes and posts the mission, so the extension brings its terminal forward", () => {
  const page = loadPage();
  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: [alphaRun(1764251405)] });
  const show = named(page, 'Show terminal');
  assert.strictEqual(show.disabled, false, 'it starts nothing, so it is never disabled');
  show.click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'showTerminal', mission: ALPHA });
});

/** The Show thinking button of the page's status area, or undefined while its headline draws none. */
function bannerThinking(page: Page): FakeElement | undefined {
  return statusArea(page).headline.all().find((each) => each.has('show-thinking'));
}

test("the status area's Show thinking button stands beside Show terminal for the length of the run, disabled with the posted cause until a session is posted to open, posts the mission when clicked, and leaves with the run", () => {
  const page = loadPage();
  const note = { missions: [ALPHA], runs: [alphaRun(1764251405)] };
  page.send(alphaPage([]));
  assert.strictEqual(bannerThinking(page), undefined, 'an idle headline draws none');

  // As the run starts, posted with the running missions and no page of its own.
  page.send({ type: 'running', ...note, runThinking: { state: 'none', cause: 'No session yet.' } });
  const waiting = bannerThinking(page);
  assert.deepStrictEqual([waiting?.textContent, waiting?.disabled, waiting?.title], ['Show thinking', true, 'No session yet.']);
  const controls = statusArea(page).headline.all().filter((each) => each.tagName === 'button').map((each) => each.textContent);
  assert.deepStrictEqual(controls, ['Show terminal', 'Show thinking'], 'the two stand side by side');

  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: note.runs, runThinking: { state: 'none', cause: 'A shell step.' } });
  assert.deepStrictEqual([bannerThinking(page)?.disabled, bannerThinking(page)?.title], [true, 'A shell step.'], 'another cause replaces it');

  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: note.runs, runThinking: { state: 'ready' } });
  const ready = bannerThinking(page);
  assert.strictEqual(ready?.disabled, false);
  assert.match(ready?.title ?? '', /session now running/);
  ready?.click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'showThinking', mission: ALPHA });

  // The run moved on to a step with none, then ended.
  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: note.runs });
  assert.strictEqual(bannerThinking(page)?.disabled, true, 'a page posting no state draws it disabled');
  assert.notStrictEqual(bannerThinking(page)?.title, '');
  for (const outcome of ['finished', 'stopped']) {
    page.send({ type: 'running', ...note, runThinking: { state: 'ready' } });
    assert.strictEqual(bannerThinking(page)?.disabled, false);
    page.send({ type: 'running', missions: [], lastRuns: [alphaLast({ outcome })] });
    assert.ok(!statusArea(page).headline.all().some((each) => each.tagName === 'button'), `a run ${outcome} leaves no control on the headline`);
  }
});

test("the stylesheet sticks the status area to the top edge over an opaque background and reserves its headline's space while it is out of sight", () => {
  const rules = stylesheetRules();
  const area = rules.find((rule) => rule.selectors.includes('.status-area'));
  assert.ok(area !== undefined, 'the stylesheet holds a rule for the status area');
  assert.strictEqual(area.declarations.get('position'), 'sticky');
  assert.strictEqual(area.declarations.get('top'), '0');
  assert.strictEqual(area.declarations.get('background'), 'var(--vscode-editor-background)', 'its background is opaque, the content scrolling beneath it hidden');
  const headline = rules.filter((rule) => rule.selectors.some((selector) => selector.startsWith('.status-headline') && !selector.includes(' ')));
  const idle = headline.find((rule) => rule.selectors.includes('.status-headline.idle'));
  assert.ok(idle !== undefined, 'the stylesheet holds a rule for the idle headline');
  assert.strictEqual(idle.declarations.get('visibility'), 'hidden', 'the idle headline is hidden by visibility, keeping its space');
  for (const rule of [area, ...headline]) {
    assert.ok(rule.declarations.get('display') !== 'none', `${rule.selectors.join(', ')} takes the headline out of no layout`);
    assert.ok(!rule.declarations.has('height') && !rule.declarations.has('max-height'), `${rule.selectors.join(', ')} collapses no space`);
  }
});

test("the line on the queue stands beneath the status area's headline, whole in its hover text, through a run's start and end, and a page posted with none is drawn as ever", () => {
  const LINE = 'Next in the queue: Finish mission · none behind it · waits for the running Review requirements';
  const page = loadPage();
  page.send(alphaPage([]));
  const bare = renderedText(page.root);
  const { parts } = statusArea(page);
  const lines = () => page.root.all().filter((each) => each.has('status-queued'));
  assert.deepStrictEqual(lines(), []);
  page.send({ ...(alphaPage([]) as object), queued: LINE });
  const { area, headline, parts: queued } = statusArea(page);
  assert.deepStrictEqual(area.children, [headline, lines()[0]], 'the line stands in the status area, beneath the headline');
  assert.deepStrictEqual([lines().length, lines()[0].textContent, lines()[0].title], [1, LINE, LINE]);
  assert.strictEqual(headline.has('idle'), true, 'the headline stays as it was');
  assert.deepStrictEqual(queued, parts, 'no other part is added to the page');
  page.send({ type: 'running', missions: [ALPHA] });
  page.send({ type: 'running', missions: [] });
  assert.strictEqual(lines()[0].textContent, LINE, 'a post of the running missions alone keeps it');
  page.send(alphaPage([]));
  assert.strictEqual(renderedText(page.root), bare);
  assert.deepStrictEqual(lines(), []);
});

/** What Alpha's last run did as the extension posts it. */
function alphaLast(report: Record<string, unknown>): unknown {
  return { mission: ALPHA, ...report };
}

/** The texts of the headline's parts in order, its separators left out. */
function endedParts(headline: FakeElement): string[] {
  return headline.children
    .filter((child): child is FakeElement => child instanceof FakeElement && !child.has('status-separator'))
    .map((child) => child.textContent);
}

/** Asserts that the page lists no answer of the last run: none of its text opens an `Answered:` line, and the status area holds its headline alone. */
function assertNoAnswerList(page: Page): void {
  assert.ok(!renderedText(page.root).includes('Answered:'), 'no Answered: line is drawn');
  const area = page.root.all().find((each) => each.has('status-area'));
  assert.ok(area !== undefined);
  assert.strictEqual(area.children.filter((child) => child instanceof FakeElement).length, 1, 'the status area holds its headline alone');
}

test("once a run has ended the status area's headline says whether it finished or stopped and counts the questions it answered, after an answer sweep and after a single answer alike, no list of them drawn", () => {
  const page = loadPage();
  page.send(alphaPage([]));
  const { parts: idle } = statusArea(page);
  page.send({ ...(alphaPage([]) as Record<string, unknown>), lastRuns: [alphaLast({ outcome: 'finished', answered: 12 })] });
  const { headline, parts } = statusArea(page);
  assert.strictEqual(headline.has('idle'), false, 'the headline shows');
  assert.strictEqual(headline.has('ended'), true);
  assert.strictEqual(headline.getAttribute('aria-hidden'), 'false');
  assert.strictEqual(headline.getAttribute('role'), 'status');
  assert.deepStrictEqual(endedParts(headline), ['Finished', 'answered 12 questions']);
  assert.strictEqual(renderedText(headline), 'Finished·answered 12 questions', 'set apart by a separator');
  assert.ok(!headline.all().some((each) => each.tagName === 'button'), 'an ended headline draws no control');
  assert.deepStrictEqual(parts, idle, 'an answer sweep adds no part to the page');
  assertNoAnswerList(page);

  page.send({ ...(alphaPage([]) as Record<string, unknown>), lastRuns: [alphaLast({ outcome: 'finished', answered: 1 })] });
  const single = statusArea(page);
  assert.deepStrictEqual(endedParts(single.headline), ['Finished', 'answered 1 question']);
  assert.deepStrictEqual(single.parts, idle, 'nor does a single answer');
  assertNoAnswerList(page);
});

test("a stopped chain's headline names the recipe line it stopped on of the total and that line's skill, a run that answered nothing says so, and one whose answers were not read counts none", () => {
  const page = loadPage();
  page.send({
    ...(alphaPage([]) as Record<string, unknown>),
    lastRuns: [alphaLast({ outcome: 'stopped', line: 3, total: 5, skill: 'provide-alternatives-to-all-open-questions', answered: 1 })],
  });
  const { headline } = statusArea(page);
  assert.strictEqual(headline.has('stopped'), true, 'drawn as stopped');
  assert.deepStrictEqual(endedParts(headline), ['Stopped', 'line 3 of 5', 'provide-alternatives-to-all-open-questions', 'answered 1 question']);
  assertNoAnswerList(page);

  page.send({ ...(alphaPage([]) as Record<string, unknown>), lastRuns: [alphaLast({ outcome: 'stopped', line: 2, total: 2, answered: 0 })] });
  assert.deepStrictEqual(endedParts(statusArea(page).headline), ['Stopped', 'line 2 of 2', 'answered no questions'], 'a line invoking no skill names none');

  page.send({ ...(alphaPage([]) as Record<string, unknown>), lastRuns: [alphaLast({ outcome: 'stopped' })] });
  assert.deepStrictEqual(endedParts(statusArea(page).headline), ['Stopped'], 'a stopped task run names no line, and answers git could not read are not counted');
  assert.strictEqual(statusArea(page).headline.has('finished'), false);
});

test("the last run's report stands on every page posted until the next run starts, is replaced by the running headline while that run goes, and shows only on its own mission's page", () => {
  const page = loadPage();
  const report = alphaLast({ outcome: 'finished', answered: 1 });
  page.send({ ...(alphaPage([]) as Record<string, unknown>), lastRuns: [report] });
  const before = statusArea(page);
  page.send({ type: 'running', missions: [], lastRuns: [report] });
  assert.deepStrictEqual(endedParts(statusArea(page).headline), ['Finished', 'answered 1 question'], 'a running post carrying it keeps it');
  page.send({ type: 'running', missions: [ALPHA], runs: [alphaRun(1764251405)] });
  const running = statusArea(page);
  assert.strictEqual(running.headline.has('ended'), false, 'the next run shows its running headline');
  assert.strictEqual(headlineParts(running.headline)[0], 'Running');
  assert.ok(!renderedText(running.headline).includes('answered'), 'and no count');
  assert.strictEqual(running.place, before.place, 'the status area keeps its place');
  page.send({ ...(alphaPage([ALPHA]) as Record<string, unknown>), runs: [alphaRun(1764251405)], lastRuns: [report] });
  assert.strictEqual(headlineParts(statusArea(page).headline)[0], 'Running', 'a run going is shown over any report');
  page.send({ ...(alphaPage([]) as Record<string, unknown>), lastRuns: [] });
  assert.strictEqual(statusArea(page).headline.has('idle'), true, 'a page posted with no report draws the idle headline');
  page.send({ ...(pageOf(mission(BETA, 'Beta'), []) as Record<string, unknown>), lastRuns: [report] });
  assert.strictEqual(statusArea(page).headline.has('idle'), true, "another mission's report shows nothing on this page");
});

test("the stylesheet draws a stopped headline in the warning colour", () => {
  const rules = stylesheetRules();
  const stopped = rules.find((rule) => rule.selectors.includes('.status-headline.ended.stopped .status-state'));
  assert.ok(stopped !== undefined);
  assert.strictEqual(stopped.declarations.get('color'), 'var(--vscode-editorWarning-foreground)', 'a warning colour, never the error colour');
});

const GATE_NOTICE_LINE = 'The scope is held by another started mission or could not be checked, so a run that derives, adds, or completes tasks would stop.';
const CHANGES_NOTICE_LINE = 'requirements.md or open_questions.xml holds an uncommitted change, so the answer sweep would stop.';

/** The message posting Alpha's window its page with `stops` as what would stop a run of it. */
function stoppedPage(stops: unknown): unknown {
  return pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), stops });
}

/** The drawn notices of what would stop a run, by their kind, and the place of their section among the page's parts. */
function stopNotices(page: Page): { gate?: FakeElement; changes?: FakeElement; sections: number; parts: string[]; place: number } {
  const drawn = page.root.all().find((each) => each.has('page'));
  assert.ok(drawn !== undefined);
  const parts = drawn.children.filter((child): child is FakeElement => child instanceof FakeElement);
  const sections = page.root.all().filter((each) => each.has('stops'));
  return {
    gate: page.root.all().find((each) => each.has('gate-notice')),
    changes: page.root.all().find((each) => each.has('changes-notice')),
    sections: sections.length,
    parts: parts.map((each) => each.className),
    place: sections.length > 0 ? parts.indexOf(sections[0]) : -1,
  };
}

/** The texts of a notice's paragraph, list items, and preformatted lines, in order. */
function noticeTexts(notice: FakeElement): string[] {
  return notice.all().filter((each) => ['p', 'li', 'pre'].includes(each.tagName)).map((each) => each.textContent);
}

test('a page draws no notice of what would stop a run while neither condition holds, or when none is posted', () => {
  const page = loadPage();
  page.send(alphaPage([]));
  assert.strictEqual(stopNotices(page).sections, 0, 'a page posted with no stops draws none');
  page.send(stoppedPage({ gate: { state: 'free' }, changes: [] }));
  assert.strictEqual(stopNotices(page).sections, 0, 'a free gate and clean mission files draw none');
  page.send(stoppedPage({ gate: { state: 'free' } }));
  assert.strictEqual(stopNotices(page).sections, 0, 'changes git could not read draw none');
});

test('the scope notice shows while another started mission holds the scope, naming the holders, and is gone once the scope is free', () => {
  const page = loadPage();
  page.send(stoppedPage({ gate: { state: 'held', holders: ['lib/mission_holder/', 'lib/sub/mission_other/'] }, changes: [] }));
  const held = stopNotices(page);
  assert.strictEqual(held.sections, 1);
  assert.ok(held.gate !== undefined, 'the scope notice is drawn');
  assert.strictEqual(held.changes, undefined, 'the changes notice is not');
  assert.deepStrictEqual(noticeTexts(held.gate), [GATE_NOTICE_LINE, 'lib/mission_holder/', 'lib/sub/mission_other/']);
  assert.ok(held.parts[held.place - 1].split(' ').includes('status-area'), 'the notices stand directly beneath the status area, as their own column');
  assert.ok(held.parts[held.place + 1].split(' ').includes('recipes'), 'and above the recipes');
  page.send(stoppedPage({ gate: { state: 'free' }, changes: [] }));
  assert.strictEqual(stopNotices(page).sections, 0, 'the notice is gone once the gate is free');
});

test("the scope notice shows the gate's error line while the gate could not be checked", () => {
  const page = loadPage();
  page.send(stoppedPage({ gate: { state: 'unchecked', cause: 'Error: shallow clone; run git fetch --unshallow' }, changes: [] }));
  const notice = stopNotices(page).gate;
  assert.ok(notice !== undefined);
  assert.deepStrictEqual(noticeTexts(notice), [GATE_NOTICE_LINE, 'Error: shallow clone; run git fetch --unshallow']);
});

test('the changes notice shows while requirements.md or open_questions.xml holds an uncommitted change, its porcelain lines beneath, and is gone once committed', () => {
  const page = loadPage();
  page.send(stoppedPage({ gate: { state: 'free' }, changes: [` M ${ALPHA}requirements.md`, `M  ${ALPHA}open_questions.xml`] }));
  const dirty = stopNotices(page);
  assert.strictEqual(dirty.gate, undefined);
  assert.ok(dirty.changes !== undefined, 'the changes notice is drawn');
  assert.deepStrictEqual(noticeTexts(dirty.changes), [CHANGES_NOTICE_LINE, ` M ${ALPHA}requirements.md\nM  ${ALPHA}open_questions.xml`]);
  page.send(stoppedPage({ gate: { state: 'held', holders: ['mission_holder/'] }, changes: [` M ${ALPHA}requirements.md`] }));
  const both = stopNotices(page);
  assert.strictEqual(both.sections, 1, 'both notices stand in one section');
  assert.ok(both.gate !== undefined && both.changes !== undefined, 'both conditions draw their notice at once');
  page.send(stoppedPage({ gate: { state: 'free' }, changes: [] }));
  assert.strictEqual(stopNotices(page).sections, 0, 'both are gone once neither holds');
});

test('the notices are drawn as text, never as markup, and stay while a run is going', () => {
  const page = loadPage();
  page.send(pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), stops: { gate: { state: 'held', holders: ['<b>x</b>/mission_y/'] }, changes: [] } }, [ALPHA]));
  const notice = stopNotices(page).gate;
  assert.ok(notice !== undefined, 'a running page keeps its notices');
  assert.ok(noticeTexts(notice).includes('<b>x</b>/mission_y/'));
  assert.ok(notice.all().every((each) => each.tagName !== 'b'));
});

test('a page shown again draws a run that started while it was hidden', () => {
  const hidden = loadPage();
  hidden.send(alphaPage([]));
  const shown = loadPage();
  shown.send(alphaPage([ALPHA]));
  assertRunning(shown);
});

/** The workflow diagram's blocks, in the order drawn. */
function blocks(page: Page): FakeElement[] {
  return page.root.all().filter((each) => each.has('block'));
}

/** A page drawn for one mission whose diagram draws `workflow`. */
function diagramPage(workflow: Record<string, unknown>, running: string[] = []): Page {
  const page = loadPage();
  page.send(pageOf(mission(ALPHA, 'Alpha', workflow), running));
  return page;
}

const SEVEN = ['define', 'first review round', 'additional review round', 'derive tasks', 'execute tasks', 'follow up tasks', 'finish'];

test('the diagram is one line of seven blocks joined by arrows, with no frame, loop arrow, or handoff label', () => {
  const page = diagramPage({ step: 'derive' });
  const diagrams = page.root.all().filter((each) => each.has('workflow'));
  assert.strictEqual(diagrams.length, 1);
  const flows = diagrams[0].all().filter((each) => each.has('flow'));
  assert.strictEqual(flows.length, 1);
  const line = flows[0].children as FakeElement[];
  assert.deepStrictEqual(
    line.map((each) => (each.has('block') ? each.textContent : each.has('arrow') ? '→' : each.className)),
    SEVEN.flatMap((name, index) => (index === 0 ? [name] : ['→', name])),
  );
  for (const kind of ['frame', 'frame-heading', 'loop', 'handoff', 'arrow-label']) {
    assert.strictEqual(page.root.all().filter((each) => each.has(kind)).length, 0, `no ${kind}`);
  }
  const texts = page.root.all().map((each) => each.textContent);
  for (const gone of ['Decide upfront', 'Hand execution to agents', 'until no open questions remain', 'handoff']) {
    assert.ok(!texts.includes(gone), `no ${gone}`);
  }
});

test('the two optional blocks are dashed and the five required ones solid', () => {
  const page = diagramPage({ step: 'derive' });
  assert.deepStrictEqual(
    blocks(page).filter((each) => each.has('optional')).map((each) => each.textContent),
    ['additional review round', 'follow up tasks'],
  );
  assert.deepStrictEqual(
    blocks(page).filter((each) => !each.has('optional')).map((each) => each.textContent),
    ['define', 'first review round', 'derive tasks', 'execute tasks', 'finish'],
  );
});

test('each posted step fills exactly its own block, and no step fills none', () => {
  const steps: [string, string][] = [
    ['first-review', 'first review round'],
    ['additional-review', 'additional review round'],
    ['derive', 'derive tasks'],
    ['execute', 'execute tasks'],
    ['finish', 'finish'],
  ];
  for (const [step, name] of steps) {
    const page = diagramPage({ step });
    const filled = filledBlock(page);
    assert.strictEqual(filled.textContent, name);
    assert.strictEqual(filled.getAttribute('aria-current'), 'step');
    assert.strictEqual(filled.has('running'), false);
  }
  const none = diagramPage({});
  assert.strictEqual(blocks(none).length, 7);
  assert.strictEqual(blocks(none).filter((each) => each.has('next')).length, 0);
});

test('the filled block keeps its pulse while a run is held, an optional one keeping its dashed border', () => {
  const page = diagramPage({ step: 'additional-review', additionalRounds: 2 }, [ALPHA]);
  const filled = filledBlock(page);
  assert.strictEqual(filled.textContent, 'additional review round 2');
  assert.strictEqual(filled.has('running'), true);
  assert.strictEqual(filled.has('optional'), true);
});

test('the additional review round reads plain without a count and carries the posted count otherwise', () => {
  assert.strictEqual(blocks(diagramPage({ step: 'execute' }))[2].textContent, 'additional review round');
  for (const rounds of [1, 2, 3, 12]) {
    const drawn = blocks(diagramPage({ step: 'execute', additionalRounds: rounds })).map((each) => each.textContent);
    assert.deepStrictEqual(drawn, [...SEVEN.slice(0, 2), `additional review round ${rounds}`, ...SEVEN.slice(3)]);
  }
});

/** Each block's look, in flow order: `filled`, `passed`, `skipped`, or `to come`. */
function looks(page: Page): string[] {
  return blocks(page).map((each) => {
    const kinds = ['next', 'passed', 'skipped'].filter((kind) => each.has(kind));
    assert.ok(kinds.length <= 1, `${each.textContent} carries one look at most`);
    return kinds[0] === 'next' ? 'filled' : kinds[0] ?? 'to come';
  });
}

test('the blocks before the filled one are drawn as passed, an optional one only once the page no longer offers it', () => {
  const C = 'to come';
  const cases: [Record<string, unknown>, string[]][] = [
    [{ step: 'first-review' }, ['passed', 'filled', C, C, C, C, C]],
    [{ step: 'additional-review' }, ['passed', 'passed', 'filled', C, C, C, C]],
    [{ step: 'additional-review', additionalRounds: 2 }, ['passed', 'passed', 'filled', C, C, C, C]],
    [{ step: 'derive' }, ['passed', 'passed', C, 'filled', C, C, C]],
    [{ step: 'derive', additionalRounds: 1 }, ['passed', 'passed', C, 'filled', C, C, C]],
    [{ step: 'execute' }, ['passed', 'passed', 'skipped', 'passed', 'filled', C, C]],
    [{ step: 'execute', additionalRounds: 1 }, ['passed', 'passed', 'passed', 'passed', 'filled', C, C]],
    [{ step: 'finish' }, ['passed', 'passed', 'skipped', 'passed', 'passed', C, 'filled']],
    [{ step: 'finish', additionalRounds: 3 }, ['passed', 'passed', 'passed', 'passed', 'passed', C, 'filled']],
    [{}, [C, C, C, C, C, C, C]],
    [{ additionalRounds: 2 }, [C, C, C, C, C, C, C]],
  ];
  for (const [workflow, expected] of cases) {
    assert.deepStrictEqual(looks(diagramPage(workflow)), expected, JSON.stringify(workflow));
    assert.deepStrictEqual(looks(diagramPage(workflow, [ALPHA])), expected, `${JSON.stringify(workflow)} while a run goes`);
  }
});

test('a passed block keeps its name, its border, and says it is passed, and a skipped one says it is skipped', () => {
  const drawn = blocks(diagramPage({ step: 'finish' }));
  assert.deepStrictEqual(drawn.map((each) => each.textContent), SEVEN, 'no block changes its name');
  assert.strictEqual(drawn[0].title, 'A step already passed');
  assert.strictEqual(drawn[2].title, 'An optional step skipped. An optional step');
  assert.strictEqual(drawn[2].has('optional'), true, 'the skipped block keeps its dashed border');
  assert.strictEqual(drawn[5].title, 'An optional step', 'follow up tasks says nothing of a passing');
  assert.strictEqual(drawn[0].getAttribute('aria-current'), undefined);
  const counted = blocks(diagramPage({ step: 'execute', additionalRounds: 2 }))[2];
  assert.strictEqual(counted.textContent, 'additional review round 2');
  assert.strictEqual(counted.title, 'A step already passed. An optional step');
});

test('the stylesheet mutes a passed block with a check and a skipped one with none', () => {
  const rules = stylesheetRules();
  const muted = rules.find((rule) => rule.selectors.includes('.workflow .block.passed') && rule.selectors.includes('.workflow .block.skipped'));
  assert.ok(muted !== undefined, 'one rule mutes both looks');
  assert.strictEqual(muted.declarations.get('color'), 'var(--vscode-descriptionForeground)');
  const check = rules.filter((rule) => rule.selectors.some((selector) => selector.startsWith('.workflow') && selector.includes('::before')));
  assert.deepStrictEqual(check.map((rule) => rule.selectors), [['.workflow .block.passed::before']], 'only a passed block draws the check');
  assert.ok((check[0].declarations.get('content') ?? '').includes('2713'), 'the check mark');
});

/** The width the diagram's row takes in the stand-in layout, whatever the pane's width. */
const ROW_WIDTH = 800;

/**
 * A page for one mission whose diagram draws `workflow`, laid out in a pane `pane.width` wide: the
 * diagram's section takes the pane's width and its row of blocks `ROW_WIDTH`.
 */
function laidOutPage(pane: { width: number }, workflow: Record<string, unknown>, running: string[] = []): Page {
  const page = loadPage((element) => (element.has('workflow') ? pane.width : element.has('flow') ? ROW_WIDTH : 0));
  page.send(pageOf(mission(ALPHA, 'Alpha', workflow), running));
  return page;
}

function workflowSection(page: Page): FakeElement {
  const found = page.root.all().filter((each) => each.has('workflow'));
  assert.strictEqual(found.length, 1);
  return found[0];
}

/** The diagram's line as drawn: each block's name, and an arrow between each two. */
function diagramLine(page: Page): string[] {
  const flows = workflowSection(page).all().filter((each) => each.has('flow'));
  assert.strictEqual(flows.length, 1);
  return (flows[0].children as FakeElement[]).map((each) => (each.has('block') ? each.textContent : each.has('arrow') ? '→' : each.className));
}

test('the diagram lies in one row while the row fits the pane and stacks vertically once it would overflow', () => {
  const pane = { width: 1200 };
  const page = laidOutPage(pane, { step: 'derive' });
  const line = SEVEN.flatMap((name, index) => (index === 0 ? [name] : ['→', name]));
  assert.strictEqual(workflowSection(page).has('vertical'), false);
  assert.deepStrictEqual(diagramLine(page), line);
  for (const [width, vertical] of [
    [ROW_WIDTH, false],
    [ROW_WIDTH - 1, true],
    [400, true],
    [ROW_WIDTH, false],
    [1200, false],
    [300, true],
  ] as [number, boolean][]) {
    pane.width = width;
    page.resize();
    assert.strictEqual(workflowSection(page).has('vertical'), vertical, `vertical at ${width}`);
    assert.deepStrictEqual(diagramLine(page), line, `the same blocks and arrows at ${width}`);
    assert.strictEqual(filledBlock(page).textContent, 'derive tasks');
    assert.deepStrictEqual(
      blocks(page).filter((each) => each.has('optional')).map((each) => each.textContent),
      ['additional review round', 'follow up tasks'],
    );
  }
});

test('a redraw lays the diagram out afresh, and the stack keeps the filled block and its pulse', () => {
  const pane = { width: 500 };
  const page = laidOutPage(pane, { step: 'follow-up' }, [ALPHA]);
  assert.strictEqual(workflowSection(page).has('vertical'), true);
  const filled = filledBlock(page);
  assert.strictEqual(filled.textContent, 'follow up tasks');
  assert.strictEqual(filled.has('optional'), true);
  assert.strictEqual(filled.has('running'), true);
  pane.width = 1000;
  page.send({ type: 'running', missions: [] });
  assert.strictEqual(workflowSection(page).has('vertical'), false);
  assert.strictEqual(filledBlock(page).has('running'), false);
  pane.width = 500;
  page.send({ type: 'liveFailure', cause: 'Error: no git' });
  page.resize();
  assert.strictEqual(page.root.all().filter((each) => each.has('workflow')).length, 0);
});

/** The pane header row drawn on the page. */
function paneHeaders(page: Page): FakeElement[] {
  const rows = page.root.all().filter((each) => each.has('pane-tabs'));
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].getAttribute('role'), 'tablist');
  return rows[0].children as FakeElement[];
}

/** The pane shown beneath the headers, read from the header marked selected and the one pane drawn. */
function shownPane(page: Page): PaneName {
  const selected = paneHeaders(page).filter((each) => each.getAttribute('aria-selected') === 'true');
  assert.strictEqual(selected.length, 1);
  const drawn = page.root.all().filter((each) => each.has('pane'));
  assert.strictEqual(drawn.length, 1, 'one pane drawn at a time');
  const pane: PaneName = drawn[0].has('tasks') ? 'tasks' : 'questions';
  assert.strictEqual(selected[0].dataset.focus, `pane-${pane}`);
  return pane;
}

/** Every text drawn on the page. */
function texts(page: Page): string[] {
  return page.root.all().map((each) => each.textContent);
}

/** The message posting Alpha's window its page with the default pane given, `undefined` posting none. */
function liveWith(pane: PaneName | undefined, running: string[] = []): unknown {
  return pageOf(mission(ALPHA, 'Alpha', { step: 'derive', ...(pane === undefined ? {} : { defaultPane: pane }) }), running);
}

test('a mission page draws one row of two pane headers with only the selected pane beneath it', () => {
  const page = loadPage();
  page.send(liveWith('questions'));
  assert.deepStrictEqual(
    paneHeaders(page).map((each) => [each.tagName, each.textContent, each.getAttribute('role')]),
    [
      ['button', 'Open questions (2)', 'tab'],
      ['button', 'Tasks (1 remaining)', 'tab'],
    ],
  );
  assert.strictEqual(shownPane(page), 'questions');
  assert.ok(texts(page).includes('1 / 2'));
  assert.ok(texts(page).includes('Discuss'));
  assert.ok(!texts(page).includes('First Task'));
  paneHeader(page, 'tasks').click();
  assert.strictEqual(shownPane(page), 'tasks');
  assert.ok(texts(page).includes('First Task'));
  assert.ok(!texts(page).includes('1 / 2'));
  assert.ok(!texts(page).includes('Discuss'));
  assert.strictEqual(page.root.all().filter((each) => each.tagName === 'h3' && ['Open questions', 'Tasks'].includes(each.textContent)).length, 0);
});

/** Alpha's page with the open questions and remaining tasks given, each a list of names or a failed read. */
function countedPage(questions: string[] | 'failed', tasks: string[] | 'failed'): unknown {
  return pageOf({
    ...(mission(ALPHA, 'Alpha') as Record<string, unknown>),
    questions:
      questions === 'failed'
        ? { state: 'failed', notice: { file: `${ALPHA}open_questions.xml`, reason: 'not well-formed' } }
        : {
            state: 'read',
            questions: questions.map((id) => ({
              id,
              question: `What should ${id} be?`,
              principles: [],
              dependsOn: [],
              alternatives: [{ id: 'keep', text: 'Keep it.', advantages: [], drawbacks: [] }],
            })),
          },
    tasks:
      tasks === 'failed'
        ? { state: 'failed', notice: { file: `${ALPHA}TASKS_TODO.md`, reason: 'missing' } }
        : { state: 'read', remaining: tasks.map((title) => ({ title, brief: '' })) },
  });
}

/** The two pane headers' texts, the Open questions header first. */
function headerTexts(page: Page): string[] {
  return paneHeaders(page).map((each) => each.textContent);
}

test('each pane header carries its count, whichever pane is shown, and follows the counts as they change', () => {
  const page = loadPage();
  page.send(countedPage(['A', 'B', 'C', 'D'], ['One', 'Two', 'Three']));
  assert.deepStrictEqual(headerTexts(page), ['Open questions (4)', 'Tasks (3 remaining)']);
  paneHeader(page, 'tasks').click();
  assert.strictEqual(shownPane(page), 'tasks');
  assert.deepStrictEqual(headerTexts(page), ['Open questions (4)', 'Tasks (3 remaining)'], 'the Open questions count stands while Tasks is shown');
  page.send(countedPage(['A'], ['One', 'Two', 'Three', 'Four', 'Five']));
  assert.strictEqual(shownPane(page), 'tasks', 'the header clicked stays selected through the redraw');
  assert.deepStrictEqual(headerTexts(page), ['Open questions (1)', 'Tasks (5 remaining)']);
  paneHeader(page, 'questions').click();
  assert.deepStrictEqual(headerTexts(page), ['Open questions (1)', 'Tasks (5 remaining)'], 'the Tasks count stands while Open questions is shown');
  page.send(countedPage([], []));
  assert.deepStrictEqual(headerTexts(page), ['Open questions (0)', 'Tasks (0 remaining)'], 'a count of none is drawn as zero');
});

test('a pane header whose document could not be read carries its bare name, the other keeping its count', () => {
  const page = loadPage();
  page.send(countedPage('failed', ['One', 'Two']));
  assert.deepStrictEqual(headerTexts(page), ['Open questions', 'Tasks (2 remaining)']);
  page.send(countedPage(['A', 'B'], 'failed'));
  assert.deepStrictEqual(headerTexts(page), ['Open questions (2)', 'Tasks']);
});

test("the Tasks pane draws each remaining task's heading with its brief beneath it, the brief drawn by the text renderer", () => {
  const page = loadPage();
  const tasks = {
    state: 'read',
    remaining: [
      { title: 'First Task', brief: 'Build the `first` part.\nOn one paragraph.\n\n- One point\n- Another' },
      { title: 'Bare Task', brief: '' },
      { title: 'Third Task', brief: 'Plain *emphasis* and [a link](x) stay text.' },
    ],
  };
  page.send(pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), tasks }));
  paneHeader(page, 'tasks').click();
  assert.strictEqual(shownPane(page), 'tasks');
  const list = remainingPart(page).children[1] as FakeElement;
  assert.strictEqual(list.tagName, 'ol');
  const items = list.children as FakeElement[];
  assert.deepStrictEqual(
    items.map((item) => (item.children as FakeElement[]).map((each) => [each.tagName, each.className])),
    [
      [['h4', 'task-title'], ['div', 'task-brief']],
      [['h4', 'task-title']],
      [['h4', 'task-title'], ['div', 'task-brief']],
    ],
    'each task is its heading, with its brief beneath it when it has one',
  );
  assert.deepStrictEqual(items.map((item) => item.children[0].textContent), ['First Task', 'Bare Task', 'Third Task']);
  const [paragraph, bullets] = (items[0].children[1] as FakeElement).children as FakeElement[];
  assert.strictEqual(paragraph.tagName, 'p');
  assert.deepStrictEqual(
    paragraph.children.map((child) => (child instanceof FakeElement ? [child.tagName, child.textContent] : ['text', child.textContent])),
    [
      ['text', 'Build the '],
      ['code', 'first'],
      ['text', ' part. On one paragraph.'],
    ],
  );
  assert.strictEqual(bullets.tagName, 'ul');
  assert.deepStrictEqual(bullets.children.map(renderedText), ['One point', 'Another']);
  const third = (items[2].children[1] as FakeElement).children as FakeElement[];
  assert.deepStrictEqual(third.map((each) => [each.tagName, renderedText(each)]), [['p', 'Plain *emphasis* and [a link](x) stay text.']]);
});

/** Five remaining tasks, each standing for one row of the Remaining tasks list's assignments, in `ASSIGNED`'s order. */
const ASSIGNED_TASKS = [
  { title: 'Picked Task', brief: 'Picked on its live brief.' },
  { title: 'Earlier Brief Task', brief: 'Picked on another brief.' },
  { title: 'Auto Task', brief: 'Named by the last auto-assign run.' },
  { title: 'Default Task', brief: 'Neither picked nor auto-assigned.' },
  { title: 'Bare Unassigned Task', brief: '' },
];

/** The assignments the extension posts for `ASSIGNED_TASKS`, in order: a pick, a pick on an earlier brief, an auto-assign result, the default, and nothing left. */
const ASSIGNED = {
  state: 'read',
  tasks: [
    { title: 'Picked Task', state: 'assigned', assignment: { harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'pick' }, earlierBrief: false },
    { title: 'Earlier Brief Task', state: 'assigned', assignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'xhigh', source: 'pick' }, earlierBrief: true },
    { title: 'Auto Task', state: 'assigned', assignment: { harness: 'claude', model: 'fable', effort: 'medium', source: 'auto-assign' }, earlierBrief: false },
    { title: 'Default Task', state: 'assigned', assignment: { harness: 'claude', model: 'opus', effort: 'high', source: 'default' }, earlierBrief: false },
    { title: 'Bare Unassigned Task', state: 'unassigned' },
  ],
};

/** Alpha's page holding the remaining tasks `remaining`, with the assignments `assignments` posted beside them, none when undefined. */
function assignedPage(remaining: unknown[], assignments?: unknown, running: string[] = []): unknown {
  return pageOf(
    { ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), tasks: { state: 'read', remaining }, ...(assignments === undefined ? {} : { assignments }) },
    running,
  );
}

/** The items of the Remaining tasks list drawn on the page, the Tasks pane shown. */
function remainingItems(page: Page): FakeElement[] {
  const part = remainingPart(page);
  const list = part.children.find((each): each is FakeElement => each instanceof FakeElement && each.tagName === 'ol');
  assert.ok(list !== undefined, 'the remaining tasks are listed');
  return list.children as FakeElement[];
}

/** What a remaining task's assignment line draws, span by span, its class and its text; none when the task draws no line. */
function assignmentParts(item: FakeElement): [string, string][] | undefined {
  const line = (item.children as FakeElement[]).find((each) => each.has('task-assignment'));
  return line === undefined ? undefined : (line.children as FakeElement[]).map((each) => [each.className, each.textContent]);
}

test("each remaining task draws its assignment line between its heading and its brief: its harness, model, and effort with the source that gave them, a pick on an earlier brief marked, an auto-assign result unmarked, and a task with nothing left unassigned", () => {
  const page = loadPage();
  page.send(assignedPage(ASSIGNED_TASKS, ASSIGNED));
  paneHeader(page, 'tasks').click();
  const items = remainingItems(page);
  assert.deepStrictEqual(
    items.map((item) => (item.children as FakeElement[]).map((each) => [each.tagName, each.className])),
    [
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment']],
    ],
    'each task keeps its heading with its brief beneath it, its assignment line between them',
  );
  assert.deepStrictEqual(items.map((item) => item.children[0].textContent), ASSIGNED_TASKS.map((task) => task.title));
  assert.deepStrictEqual(
    items.map(assignmentParts),
    [
      [
        ['assignment-values', 'Codex · gpt-6-luna · high'],
        ['assignment-source', 'by pick'],
      ],
      [
        ['assignment-values', 'Antigravity · claude-opus-5-5 · xhigh'],
        ['assignment-source', 'by pick'],
        ['assignment-earlier', 'picked for an earlier brief'],
      ],
      [
        ['assignment-values', 'Claude Code · fable · medium'],
        ['assignment-source', 'by auto-assign'],
      ],
      [
        ['assignment-values', 'Claude Code · opus · high'],
        ['assignment-source', 'by default'],
      ],
      [
        ['assignment-unassigned', 'Unassigned'],
        ['assignment-source', 'nothing left to fall to'],
      ],
    ],
  );
  assert.ok(!texts(page).some((text) => /outdated/i.test(text)), 'no row carries an outdated mark');
  assert.strictEqual(
    page.root.all().filter((each) => each.has('assignment-earlier')).length,
    1,
    'only the pick made for an earlier brief is marked, the auto-assign result carrying no mark',
  );
  const lines = items.map((item) => (item.children as FakeElement[]).find((each) => each.has('task-assignment')) as FakeElement);
  assert.match(lines[2].title, /auto-assign run/, "the auto-assign line's hover text says where it came from");
  assert.match(lines[4].title, /default names a disabled harness/, "the unassigned line's hover text says why nothing is left");
});

test('an assignment fallen back to the next source is drawn as the source it now is, and every redraw follows the assignments posted', () => {
  const page = loadPage();
  const tasks = [{ title: 'Picked Task', brief: 'Picked on its live brief.' }];
  const picked = { state: 'read', tasks: [ASSIGNED.tasks[0]] };
  page.send(assignedPage(tasks, picked));
  paneHeader(page, 'tasks').click();
  assert.deepStrictEqual(assignmentParts(remainingItems(page)[0]), [
    ['assignment-values', 'Codex · gpt-6-luna · high'],
    ['assignment-source', 'by pick'],
  ]);
  // Codex disabled: the extension posts the pick passed over and the default the task fell to.
  const fallen = { state: 'read', tasks: [{ title: 'Picked Task', state: 'assigned', assignment: { harness: 'claude', model: 'opus', effort: 'high', source: 'default' }, earlierBrief: false }] };
  page.send(assignedPage(tasks, fallen));
  assert.strictEqual(shownPane(page), 'tasks', 'the redraw keeps the Tasks pane shown');
  assert.deepStrictEqual(assignmentParts(remainingItems(page)[0]), [
    ['assignment-values', 'Claude Code · opus · high'],
    ['assignment-source', 'by default'],
  ]);
  page.send(assignedPage(tasks, { state: 'read', tasks: [{ title: 'Picked Task', state: 'unassigned' }] }));
  assert.deepStrictEqual(assignmentParts(remainingItems(page)[0]), [
    ['assignment-unassigned', 'Unassigned'],
    ['assignment-source', 'nothing left to fall to'],
  ]);
  page.send(assignedPage(tasks, picked, [ALPHA]));
  assert.deepStrictEqual(
    assignmentParts(remainingItems(page)[0]),
    [
      ['assignment-values', 'Codex · gpt-6-luna · high'],
      ['assignment-source', 'by pick'],
    ],
    'the line is drawn while a run is going too',
  );
});

test('a task the extension posts no assignment for draws no line, and the failed read draws its line with the cause above the tasks', () => {
  const page = loadPage();
  page.send(assignedPage(ASSIGNED_TASKS.slice(0, 2)));
  paneHeader(page, 'tasks').click();
  assert.deepStrictEqual(remainingItems(page).map(assignmentParts), [undefined, undefined], 'no assignments posted, no line drawn');
  page.send(assignedPage(ASSIGNED_TASKS.slice(0, 2), { state: 'read', tasks: [ASSIGNED.tasks[1], ASSIGNED.tasks[0]] }));
  assert.deepStrictEqual(remainingItems(page).map(assignmentParts), [undefined, undefined], "an assignment naming another task's title draws no line");
  page.send(assignedPage(ASSIGNED_TASKS.slice(0, 2), { state: 'failed', cause: 'The variant store ~/.gurita/variants.json holds a "defaultAssignment" part that is not an object.' }));
  const part = remainingPart(page);
  const failure = part.children[1] as FakeElement;
  assert.ok(failure.has('notice') && failure.has('assignment-failure'), 'the failure stands beneath the heading, above the list');
  assert.deepStrictEqual(
    failure.children.map((each) => [(each as FakeElement).tagName, each.textContent]),
    [
      ['p', 'The assignments could not be read.'],
      ['pre', 'The variant store ~/.gurita/variants.json holds a "defaultAssignment" part that is not an object.'],
    ],
  );
  assert.deepStrictEqual(remainingItems(page).map((item) => item.children[0].textContent), ['Picked Task', 'Earlier Brief Task'], 'the tasks still stand');
  assert.deepStrictEqual(remainingItems(page).map(assignmentParts), [undefined, undefined]);
  page.send(assignedPage([], { state: 'failed', cause: 'unread' }));
  assert.ok(!texts(page).includes('The assignments could not be read.'), 'with no task remaining nothing tells of the assignments');
  assert.ok(texts(page).includes('No task remains.'));
});

test('an assignment line draws every value as text, never as markup', () => {
  const page = loadPage();
  const tasks = [{ title: 'Marked Task', brief: '' }];
  page.send(assignedPage(tasks, { state: 'read', tasks: [{ title: 'Marked Task', state: 'assigned', assignment: { harness: 'claude', model: '<b>bold</b>', effort: '`code`', source: 'pick' }, earlierBrief: false }] }));
  paneHeader(page, 'tasks').click();
  const line = (remainingItems(page)[0].children as FakeElement[]).find((each) => each.has('task-assignment')) as FakeElement;
  assert.strictEqual((line.children[0] as FakeElement).textContent, 'Claude Code · <b>bold</b> · `code`');
  assert.deepStrictEqual((line.children[0] as FakeElement).children, [], 'the values are one text, with no element drawn from them');
});

test("a remaining task's assignment line carries its stylesheet rules", () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  for (const selector of ['.task-list .task-assignment', '.task-assignment .assignment-source', '.task-assignment .assignment-earlier', '.task-assignment .assignment-unassigned']) {
    assert.ok(selectors.includes(selector), `the stylesheet holds ${selector}`);
  }
});

/** What each task's pick control offers as the extension posts it: the enabled harnesses with their whole lists. */
const OFFER = [
  { harness: 'claude', models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
  { harness: 'antigravity', models: ['claude-opus-5-5'], efforts: ['high'] },
  { harness: 'codex', models: ['gpt-6-luna'], efforts: ['high'] },
];

/** `OFFER` with Antigravity disabled. */
const OFFER_WITHOUT_ANTIGRAVITY = OFFER.filter((each) => each.harness !== 'antigravity');

/** `ASSIGNED` as the extension posts it with what a pick offers: the first two tasks carrying a pick, the default standing on Claude Code. */
const PICKABLE = {
  ...ASSIGNED,
  tasks: ASSIGNED.tasks.map((each, index) => ({ ...each, carriesPick: index < 2 })),
  offer: OFFER,
  defaultAssignment: { harness: 'claude', model: 'opus', effort: 'high' },
};

/** A remaining task's pick control, none when it draws none. */
function pickControlOf(item: FakeElement): FakeElement | undefined {
  return (item.children as FakeElement[]).find((each) => each.has('task-pick'));
}

/** The harness, model, and effort dropdowns of a pick control, in order. */
function pickDropdowns(control: FakeElement): FakeElement[] {
  return control.children.filter((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'select');
}

test("each remaining task draws its pick control beneath its assignment line: harness, model, and effort dropdowns standing on the values that apply, the enabled harnesses and the standing harness's whole lists offered, and Remove pick only on a task carrying a pick", () => {
  const page = loadPage();
  page.send(assignedPage(ASSIGNED_TASKS, PICKABLE));
  paneHeader(page, 'tasks').click();
  const items = remainingItems(page);
  assert.deepStrictEqual(
    items.map((item) => (item.children as FakeElement[]).map((each) => [each.tagName, each.className])),
    [
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-pick'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-pick'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-pick'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-pick'], ['div', 'task-brief']],
      [['h4', 'task-title'], ['p', 'task-assignment'], ['div', 'task-pick']],
    ],
    "every row draws its pick control between its assignment line and its brief",
  );
  const controls = items.map((item) => pickControlOf(item) as FakeElement);
  assert.deepStrictEqual(
    controls.map((control) => (control.children[0] as FakeElement).textContent),
    ['Pick', 'Pick', 'Pick', 'Pick', 'Pick'],
  );
  const [harness, model, effort] = pickDropdowns(controls[0]);
  assert.deepStrictEqual(options(harness), [
    ['Claude Code', 'claude', false],
    ['Antigravity', 'antigravity', false],
    ['Codex', 'codex', true],
  ], "the harness offers the enabled harnesses, in order, standing on the pick's");
  assert.deepStrictEqual(options(model), [['gpt-6-luna', 'gpt-6-luna', true]]);
  assert.deepStrictEqual(options(effort), [['high', 'high', true]]);
  assert.deepStrictEqual(
    pickDropdowns(controls[2]).map(options),
    [
      [
        ['Claude Code', 'claude', true],
        ['Antigravity', 'antigravity', false],
        ['Codex', 'codex', false],
      ],
      [
        ['fable', 'fable', true],
        ['opus', 'opus', false],
        ['sonnet', 'sonnet', false],
      ],
      [
        ['xhigh', 'xhigh', false],
        ['high', 'high', false],
        ['medium', 'medium', true],
      ],
    ],
    "an auto-assigned row stands on its kept result, offering the harness's whole model and effort lists",
  );
  assert.deepStrictEqual(
    pickDropdowns(controls[4]).map((each) => options(each).filter(([, , selected]) => selected).map(([, value]) => value)),
    [['claude'], ['opus'], ['high']],
    'an unassigned row stands on the default standing',
  );
  assert.ok(
    controls.every((control) => pickDropdowns(control).every((each) => !each.disabled)),
    'every dropdown is enabled while its harness is',
  );
  assert.deepStrictEqual(
    pickDropdowns(controls[0]).map((each) => each.getAttribute('aria-label')),
    ['The harness picked for Picked Task', 'The model picked for Picked Task', 'The effort picked for Picked Task'],
  );
  assert.match(harness.title, /saved at once as its pick/);
  const removes = controls.map((control) => control.children.filter((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'button').map(shownName));
  assert.deepStrictEqual(removes, [['Remove pick'], ['Remove pick'], [], [], []], 'only a task carrying a pick has Remove pick');
  assert.ok(named(page, 'Remove pick').has('control'), 'Remove pick takes the push button look');
  assert.match(named(page, 'Remove pick').title, /falls to its kept auto-assign result/);
  assert.ok(
    !texts(page).some((text) => /remove all|clear (all )?picks/i.test(text)),
    "nothing removes a whole mission's picks",
  );
});

test("a pick control standing on a disabled harness offers it first and draws its model and effort disabled, and one on a value a list lacks offers that value first", () => {
  const page = loadPage();
  const tasks = [{ title: 'Unassigned Task', brief: '' }, { title: 'Earlier Brief Task', brief: '' }];
  page.send(
    assignedPage(tasks, {
      state: 'read',
      tasks: [{ title: 'Unassigned Task', state: 'unassigned', carriesPick: false }, { ...ASSIGNED.tasks[1], assignment: { harness: 'claude', model: 'opus', effort: 'low', source: 'pick' }, carriesPick: true }],
      offer: OFFER_WITHOUT_ANTIGRAVITY,
      defaultAssignment: { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' },
    }),
  );
  paneHeader(page, 'tasks').click();
  const [unassigned, earlier] = remainingItems(page).map((item) => pickDropdowns(pickControlOf(item) as FakeElement));
  assert.deepStrictEqual(options(unassigned[0]), [
    ['Antigravity', 'antigravity', true],
    ['Claude Code', 'claude', false],
    ['Codex', 'codex', false],
  ], 'the disabled harness standing is offered first');
  assert.deepStrictEqual(unassigned.map((each) => each.disabled), [false, true, true], 'its model and effort cannot be picked');
  assert.match(unassigned[1].title, /enabled harness first/);
  assert.deepStrictEqual(options(earlier[2]), [
    ['low', 'low', true],
    ['xhigh', 'xhigh', false],
    ['high', 'high', false],
    ['medium', 'medium', false],
  ], 'a value its list lacks is offered first, standing');
});

test('a pick posts the mission, the title, the kind, and the value, a pick of the value standing posting nothing, and Remove pick posts the mission and the title, both enabled while a run is going', () => {
  const page = loadPage();
  page.send(assignedPage(ASSIGNED_TASKS, PICKABLE, [ALPHA]));
  paneHeader(page, 'tasks').click();
  const items = remainingItems(page);
  const [harness, model, effort] = pickDropdowns(pickControlOf(items[3]) as FakeElement);
  assert.ok([harness, model, effort].every((each) => !each.disabled), 'the dropdowns stay enabled while a run is going');
  assert.ok(!named(page, 'Remove pick').disabled, 'and Remove pick');
  page.posted.length = 0;
  harness.change('codex');
  model.change('sonnet');
  effort.change('xhigh');
  effort.change('high');
  effort.change('none');
  assert.deepStrictEqual(page.posted, [
    { type: 'pickTask', mission: ALPHA, title: 'Default Task', kind: 'harness', value: 'codex' },
    { type: 'pickTask', mission: ALPHA, title: 'Default Task', kind: 'model', value: 'sonnet' },
    { type: 'pickTask', mission: ALPHA, title: 'Default Task', kind: 'effort', value: 'xhigh' },
  ], 'each pick of another offered value posts once; the value standing and one not offered post nothing');
  page.posted.length = 0;
  const removes = page.root.all().filter((each) => each.tagName === 'button' && shownName(each) === 'Remove pick');
  removes[1].click();
  assert.deepStrictEqual(page.posted, [{ type: 'removePick', mission: ALPHA, title: 'Earlier Brief Task' }], "Remove pick posts its one task's title");
  page.send(assignedPage(ASSIGNED_TASKS, { ...PICKABLE, tasks: PICKABLE.tasks.map((each) => ({ ...each, carriesPick: false })) }));
  assert.ok(!texts(page).includes('Remove pick'), 'a page posting no task carrying a pick draws no Remove pick');
});

test("a remaining task's pick control carries its stylesheet rules", () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  for (const selector of ['.task-list .task-pick', '.task-pick .pick-label']) {
    assert.ok(selectors.includes(selector), `the stylesheet holds ${selector}`);
  }
});

/** Two completed tasks as the extension posts them, newest first, the second with no verified bar. */
const COMPLETED = {
  state: 'read',
  tasks: [
    { hash: 'abc1234', date: '2026-11-24', mission: ALPHA, title: 'Done Task', bar: '- The `done` criterion\n- Another criterion' },
    { hash: 'def5678', date: '2026-11-23', mission: ALPHA, title: 'Bare Done Task', bar: '' },
  ],
};

/** Alpha's page with its completed tasks `completed`, left out when undefined. */
function completedPage(completed: unknown, running: string[] = []): unknown {
  return pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), ...(completed === undefined ? {} : { completed }) }, running);
}

/** The Tasks pane drawn on the page. */
function tasksPane(page: Page): FakeElement {
  const found = page.root.all().find((each) => each.has('pane') && each.has('tasks'));
  assert.ok(found !== undefined, 'the Tasks pane is drawn');
  return found;
}

/** The completed tasks' control. */
function completedToggle(page: Page): FakeElement {
  const found = page.root.all().filter((each) => each.has('completed-toggle'));
  assert.strictEqual(found.length, 1);
  return found[0];
}

/** The part of the Tasks pane of the class `name`, drawn once. */
function taskPart(page: Page, name: string): FakeElement {
  const found = tasksPane(page).children.filter((each): each is FakeElement => each instanceof FakeElement && each.has(name));
  assert.strictEqual(found.length, 1, `the Tasks pane draws one ${name}`);
  return found[0];
}

/** The remaining tasks' part of the Tasks pane. */
function remainingPart(page: Page): FakeElement {
  return taskPart(page, 'remaining-tasks');
}

/** The completed tasks' part of the Tasks pane. */
function completedPart(page: Page): FakeElement {
  return taskPart(page, 'completed-tasks');
}

test('the Tasks pane opens on the progress summary, then holds two parts, the remaining tasks under their heading and beneath them the completed tasks behind one control, hidden by default, and no third pane', () => {
  const page = loadPage();
  page.send(completedPage(COMPLETED));
  assert.deepStrictEqual(paneHeaders(page).map((each) => each.dataset.focus), ['pane-questions', 'pane-tasks'], 'the page keeps its two pane headers');
  paneHeader(page, 'tasks').click();
  const pane = tasksPane(page);
  assert.strictEqual(pane.getAttribute('aria-label'), 'Tasks');
  const [progress, ...parts] = pane.children as FakeElement[];
  assert.deepStrictEqual([progress.tagName, progress.className], ['p', 'task-progress'], 'the progress summary opens the pane');
  assert.deepStrictEqual(
    parts.map((each) => each.className),
    ['task-part remaining-tasks', 'task-part completed-tasks'],
    'the remaining tasks beneath it, the completed tasks beneath them',
  );
  const remainingHeading = parts[0].children[0] as FakeElement;
  assert.deepStrictEqual([remainingHeading.tagName, remainingHeading.textContent], ['h3', 'Remaining tasks']);
  assert.ok(parts[0].all().some((each) => each.textContent === 'First Task'), 'the remaining tasks stand in their own part');
  const head = parts[1].children[0] as FakeElement;
  assert.deepStrictEqual(
    head.children.map((each) => [(each as FakeElement).tagName, each.textContent]),
    [
      ['h3', 'Completed tasks'],
      ['button', 'Show completed tasks'],
    ],
    'the completed heading with its control beside it',
  );
  assert.strictEqual(completedToggle(page).getAttribute('aria-expanded'), 'false');
  assert.strictEqual(parts[1].children.length, 1, 'collapsed by default: nothing beneath the heading');
  assert.ok(!texts(page).includes('Done Task'), 'no completed task is drawn while they are hidden');
  assert.strictEqual(page.root.all().filter((each) => each.has('pane')).length, 1, 'one pane drawn at a time');
  paneHeader(page, 'questions').click();
  assert.ok(!page.root.all().some((each) => each.has('completed-toggle')), 'the Open questions pane draws no completed tasks');
});

test('the control shows each completed task, newest first, its title with its verified bar drawn by the text renderer beneath it, and hides them again', () => {
  const page = loadPage();
  page.send(completedPage(COMPLETED));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  assert.strictEqual(completedToggle(page).textContent, 'Hide completed tasks');
  assert.strictEqual(completedToggle(page).getAttribute('aria-expanded'), 'true');
  const list = completedPart(page).children[1] as FakeElement;
  assert.strictEqual(list.tagName, 'ol');
  assert.strictEqual(list.className, 'task-list completed-list');
  const items = list.children as FakeElement[];
  assert.deepStrictEqual(
    items.map((item) => (item.children as FakeElement[]).map((each) => [each.tagName, each.className, each.tagName === 'h4' ? each.textContent : ''])),
    [
      [
        ['h4', 'task-title', 'Done Task'],
        ['p', 'task-commit', ''],
        ['div', 'task-bar', ''],
      ],
      [
        ['h4', 'task-title', 'Bare Done Task'],
        ['p', 'task-commit', ''],
      ],
    ],
    'each completed task is its title, its commit link beneath it, and its bar beneath that when it has one, in the order posted',
  );
  const bar = (items[0].children[2] as FakeElement).children as FakeElement[];
  assert.deepStrictEqual(bar.map((each) => each.tagName), ['ul'], "the bar's bullets are one list");
  const [first, second] = bar[0].children as FakeElement[];
  assert.deepStrictEqual(
    first.children.map((child) => (child instanceof FakeElement ? [child.tagName, child.textContent] : ['text', child.textContent])),
    [
      ['text', 'The '],
      ['code', 'done'],
      ['text', ' criterion'],
    ],
  );
  assert.strictEqual(renderedText(second), 'Another criterion');
  completedToggle(page).click();
  assert.strictEqual(completedToggle(page).textContent, 'Show completed tasks');
  assert.strictEqual(completedToggle(page).getAttribute('aria-expanded'), 'false');
  assert.strictEqual(completedPart(page).children.length, 1, 'hidden again');
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }], 'the control posts nothing to the extension');
});

test("each completed task's commit link names its commit's hash, posts the hash with the page's mission when clicked, and stays enabled while a chain runs", () => {
  const page = loadPage();
  page.send(completedPage(COMPLETED, [ALPHA]));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  const links = page.root.all().filter((each) => each.has('commit-link'));
  assert.deepStrictEqual(
    links.map((each) => [each.tagName, each.className, each.textContent]),
    [
      ['button', 'link commit-link', 'Open commit abc1234'],
      ['button', 'link commit-link', 'Open commit def5678'],
    ],
    'one link per completed task, a bar-less one included, in the order posted',
  );
  for (const link of links) {
    assert.strictEqual(link.disabled, false, 'the link stays enabled while a chain runs');
    assert.match(link.title, /editor tab/);
  }
  links[1].click();
  links[0].click();
  assert.deepStrictEqual(page.posted.slice(1), [
    { type: 'openCommit', mission: ALPHA, hash: 'def5678' },
    { type: 'openCommit', mission: ALPHA, hash: 'abc1234' },
  ]);
});

test("the completed task's commit line carries its stylesheet rule", () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  assert.ok(selectors.includes('.task-list .task-commit'));
  assert.ok(selectors.includes('button.link'), "the link takes the page's link looks");
});

/** Alpha's page with two remaining tasks and the completed tasks `COMPLETED`, the titles `thinking` posted as those whose rows draw a Show thinking button, left out when undefined. */
function thinkingPage(thinking: string[] | undefined, running: string[] = []): unknown {
  return pageOf(
    {
      ...(mission(ALPHA, 'Alpha') as Record<string, unknown>),
      tasks: { state: 'read', remaining: [{ title: 'First Task', brief: 'Build the first part.' }, { title: 'Second Task', brief: 'Build the second part.' }] },
      completed: COMPLETED,
      ...(thinking === undefined ? {} : { thinking }),
    },
    running,
  );
}

/** The titles of the tasks of the Tasks pane whose rows draw a Show thinking button, remaining and completed, in the order drawn. */
function thinkingRows(page: Page): string[] {
  return page.root
    .all()
    .filter((each) => each.tagName === 'li' && each.has('task'))
    .filter((item) => item.all().some((each) => each.has('see-thinking')))
    .map((item) => (item.children[0] as FakeElement).textContent);
}

test('a remaining or a completed task the extension posts among the titles with a session gets a Show thinking button, every other task none, and a page posted none draws none', () => {
  for (const [thinking, expected] of [
    [['Second Task', 'Done Task'], ['Second Task', 'Done Task']],
    [['First Task'], ['First Task']],
    [['Bare Done Task', 'Gone Task'], ['Bare Done Task']],
    [[], []],
    [undefined, []],
  ] as [string[] | undefined, string[]][]) {
    const page = loadPage();
    page.send(thinkingPage(thinking));
    paneHeader(page, 'tasks').click();
    completedToggle(page).click();
    assert.deepStrictEqual(thinkingRows(page), expected, `${JSON.stringify(thinking)} posted`);
  }
  const page = loadPage();
  page.send(thinkingPage(['Second Task', 'Done Task']));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  const items = page.root.all().filter((each) => each.tagName === 'li' && each.has('task'));
  assert.deepStrictEqual(
    (items[1].children as FakeElement[]).map((each) => each.className),
    ['task-title', 'task-thinking', 'task-brief'],
    "a remaining task's button stands on a line of its own beneath its heading, above its brief",
  );
  assert.deepStrictEqual(
    (items[2].children as FakeElement[]).map((each) => each.className),
    ['task-title', 'task-commit', 'task-thinking', 'task-bar'],
    "a completed task's button stands beneath its commit link",
  );
});

test('a Show thinking button posts the page\'s mission and its task\'s title when clicked, and stays enabled while a run is going', () => {
  const page = loadPage();
  page.send(thinkingPage(['Second Task', 'Done Task'], [ALPHA]));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  const seen = page.root.all().filter((each) => each.has('see-thinking'));
  assert.deepStrictEqual(seen.map((each) => [each.tagName, each.textContent, each.disabled]), [
    ['button', 'Show thinking', false],
    ['button', 'Show thinking', false],
  ]);
  assert.match(seen[0].title, /thinking/);
  seen[1].click();
  seen[0].click();
  assert.deepStrictEqual(page.posted.slice(1), [
    { type: 'seeThinking', mission: ALPHA, title: 'Done Task' },
    { type: 'seeThinking', mission: ALPHA, title: 'Second Task' },
  ]);
  assert.ok(stylesheetRules().some((rule) => rule.selectors.includes('.task-list .task-thinking')), "the button's line carries its stylesheet rule");
});

test('shown completed tasks draw the line saying none is completed, or the failure line with the cause, and none when nothing is posted', () => {
  for (const [completed, expected] of [
    [{ state: 'read', tasks: [] }, [['p', 'No task is completed.']]],
    [undefined, [['p', 'No task is completed.']]],
  ] as [unknown, string[][]][]) {
    const page = loadPage();
    page.send(completedPage(completed));
    paneHeader(page, 'tasks').click();
    completedToggle(page).click();
    assert.deepStrictEqual(
      (completedPart(page).children.slice(1) as FakeElement[]).map((each) => [each.tagName, each.textContent]),
      expected,
    );
  }
  const page = loadPage();
  page.send(completedPage({ state: 'failed', cause: 'Error: no such path: lib/mission_alpha/' }));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  const notice = completedPart(page).children[1] as FakeElement;
  assert.ok(notice.has('notice'));
  assert.deepStrictEqual(
    (notice.children as FakeElement[]).map((each) => [each.tagName, each.textContent]),
    [
      ['p', 'The completed tasks could not be read.'],
      ['pre', 'Error: no such path: lib/mission_alpha/'],
    ],
  );
});

/** The page as its window creates it again, its tab shown again or its window restored, given back the state `page` saved last. */
function recreated(page: Page): Page {
  return loadScript('page.js', undefined, { dataset: { mission: ALPHA }, state: page.saved[page.saved.length - 1] });
}

test('shown completed tasks stay shown through every redraw, while a chain runs, and after the failure state or the notice, are kept through a re-created page, and are hidden in a window opened afresh', () => {
  const page = loadPage();
  page.send(completedPage(COMPLETED));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  page.send(completedPage({ state: 'read', tasks: [COMPLETED.tasks[1]] }));
  assert.strictEqual(completedToggle(page).textContent, 'Hide completed tasks');
  assert.deepStrictEqual(
    (completedPart(page).children[1] as FakeElement).children.map((item) => ((item as FakeElement).children[0] as FakeElement).textContent),
    ['Bare Done Task'],
    'the redrawn list is the one posted last',
  );
  page.send({ type: 'running', missions: [ALPHA] });
  assert.strictEqual(completedToggle(page).textContent, 'Hide completed tasks');
  assert.strictEqual(completedToggle(page).disabled, false, 'the control stays enabled while a chain runs');

  const again = recreated(page);
  again.send(completedPage(COMPLETED));
  assert.strictEqual(completedToggle(again).textContent, 'Hide completed tasks', 'a page re-created shows them again');
  completedToggle(again).click();
  const hidden = recreated(again);
  hidden.send(completedPage(COMPLETED));
  assert.strictEqual(completedToggle(hidden).textContent, 'Show completed tasks', 'and hides them again once they were hidden');

  const afresh = loadPage();
  afresh.send(completedPage(COMPLETED));
  paneHeader(afresh, 'tasks').click();
  assert.strictEqual(completedToggle(afresh).textContent, 'Show completed tasks', 'a window opened afresh opens with them hidden');
  for (const between of [{ type: 'liveFailure', cause: 'Error: no' }, { type: 'notLive', path: ALPHA }]) {
    const each = loadPage();
    each.send(completedPage(COMPLETED));
    paneHeader(each, 'tasks').click();
    completedToggle(each).click();
    each.send(between);
    each.send(completedPage(COMPLETED));
    assert.strictEqual(completedToggle(each).textContent, 'Hide completed tasks', `still shown after ${between.type}`);
  }
});

test("the Tasks pane's two part headings and the completed tasks' head line carry their stylesheet rules", () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  for (const selector of ['.task-part + .task-part', '.task-part-heading', '.task-part-head', '.task-list .task-bar p']) {
    assert.ok(selectors.includes(selector), `the stylesheet holds ${selector}`);
  }
});

/** The buttons of the mission-wide actions' rows of the Actions list, in order. */
const MISSION_ROWS = ['Pause execution', 'New task', 'Ask in mission context', 'Auto-assign'];

/** The buttons of the mission-wide actions a run of the mission disables, in order. */
const MISSION_ACTIONS = ['New task', 'Ask in mission context', 'Auto-assign'];

/** The fixed notes drawn to the right of New task, Ask in mission context, and Auto-assign while the guideline stands, and Auto-assign's while none stands. */
const NEW_TASK_NOTE = "Discusses an issue you type in an interactive session and adds the tasks it settles to this mission's list.";
const ASK_MISSION_NOTE = "Answers a question you type in an interactive session, from this mission's goal, decisions, tasks, and work, changing something only once you approve it.";
const AUTO_ASSIGN_NOTE = 'Assigns every remaining task a harness, a model, and an effort in a headless run following task_assignment_guideline.md.';
const AUTO_ASSIGN_NO_GUIDELINE_NOTE =
  'Disabled: no task_assignment_guideline.md stands in the project root to follow; write it from the Settings window first.';

/** The page's Actions section. */
function actionsSection(page: Page): FakeElement {
  const found = page.root.all().filter((each) => each.has('recipes'));
  assert.strictEqual(found.length, 1);
  return found[0];
}

/** The four rows of the mission-wide actions in the Actions list, in order. */
function missionRows(page: Page): FakeElement[] {
  const rows = actionsSection(page).all().filter((each) => each.has('recipe-row') && isMissionRow(each));
  assert.strictEqual(rows.length, 4, 'the Actions list draws four rows of mission-wide actions');
  return rows;
}

/** The row of the mission-wide action whose button is labelled `label`. */
function missionRow(page: Page, label: string): FakeElement {
  const row = missionRows(page).find((each) => each.all().some((child) => child.tagName === 'button' && shownName(child) === label));
  assert.ok(row !== undefined, `a row holds ${label}`);
  return row;
}

/** What a mission-wide action's row holds, in order: its entry's parts, then its note or its pending line with the text. */
function rowShape(row: FakeElement): unknown[] {
  return (row.children as FakeElement[]).map((child) =>
    child.has('recipe-entry')
      ? ['entry', (child.children as FakeElement[]).map((part) => (part.tagName === 'select' ? 'dropdown' : isJump(part) ? 'jump' : `button ${shownName(part)}`))]
      : [child.has('recipe-description') ? 'note' : child.has('pause-pending') ? 'pending' : child.tagName, child.textContent],
  );
}

/**
 * Asserts the four rows of the mission-wide actions stand in the Actions list's un-headed list, in
 * order, directly beneath the shipped recipe rows `shipped` and above any headed group, each a row
 * of the recipe rows' design; that the old row of mission-wide actions and the separate pause row
 * are gone; and that the pane section opens on its headers.
 */
function assertMissionRows(page: Page, shipped: string[]): void {
  const section = actionsSection(page);
  const lists = (section.children as FakeElement[]).filter((child) => child.has('recipe-list'));
  assert.ok(lists.length >= 1);
  const main = lists[0];
  const shown = (main.children as FakeElement[]).map((row) =>
    shownName((row.children[0] as FakeElement).children[0] as FakeElement),
  );
  assert.deepStrictEqual(shown, [...shipped, ...MISSION_ROWS], "the four rows stand beneath the step's shipped recipe rows, in order");
  const headed = (section.children as FakeElement[]).findIndex((child) => child.tagName === 'h4');
  assert.ok(headed === -1 || headed > (section.children as FakeElement[]).indexOf(main), 'and above the project and own groups');
  for (const row of missionRows(page)) {
    assert.ok(main.children.includes(row));
    assert.ok(row.tagName === 'div' && row.has('recipe-row'), 'each in the recipe rows\' design');
    assert.ok(!row.has('controls'));
  }
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('mission-actions')), [], 'the controls mission-actions row is gone');
  const panes = page.root.all().filter((each) => each.has('panes'));
  assert.strictEqual(panes.length, 1);
  assert.ok((panes[0].children[0] as FakeElement).has('pane-tabs'), 'the pane section opens on its headers');
  for (const label of MISSION_ROWS) {
    const node = buttons(page).find((each) => shownName(each) === label || (label === 'Pause execution' && shownName(each) === 'Cancel pause'));
    assert.ok(node !== undefined);
    for (const pane of page.root.all().filter((each) => each.has('pane'))) {
      assert.ok(!pane.all().includes(node), `${label} stands in no pane`);
    }
  }
}

test('the four mission-wide actions each stand on a row of their own in the Actions list, beneath the step\'s recipe rows, at every step with either pane shown, and not inside a pane', () => {
  for (const step of ['define', 'first-review', 'additional-review', 'derive', 'execute', 'follow-up', 'finish', undefined]) {
    const page = loadPage();
    page.send(pageOf(mission(ALPHA, 'Alpha', step === undefined ? {} : { step })));
    const shipped = recipeNames(page);
    assert.strictEqual(shownPane(page), 'questions');
    assertMissionRows(page, shipped);
    for (const label of MISSION_ACTIONS) {
      assert.strictEqual(named(page, label).disabled, false);
    }
    paneHeader(page, 'tasks').click();
    assert.strictEqual(shownPane(page), 'tasks');
    assertMissionRows(page, shipped);
    assert.ok(texts(page).includes('First Task'));
    paneHeader(page, 'questions').click();
    named(page, 'New task').click();
    assert.deepStrictEqual(page.posted.slice(-1), [{ type: 'taskButton', mission: ALPHA }]);
    named(page, 'Ask in mission context').click();
    assert.deepStrictEqual(page.posted.slice(-1), [{ type: 'askButton', mission: ALPHA }]);
    named(page, 'Auto-assign').click();
    assert.deepStrictEqual(page.posted.slice(-1), [{ type: 'autoAssign', mission: ALPHA }]);
  }

  // A run for the mission leaves every button of the rows enabled with either pane shown.
  const page = loadPage();
  page.send(liveWith('questions', [ALPHA]));
  eachPane(page, () => {
    assertMissionRows(page, recipeNames(page));
    for (const label of MISSION_ACTIONS) {
      assert.strictEqual(named(page, label).disabled, false);
    }
  });
  page.send(liveWith('questions'));
  eachPane(page, () => {
    for (const label of MISSION_ACTIONS) {
      assert.strictEqual(named(page, label).disabled, false);
    }
  });
});

test('the mission-wide rows stand beneath the shipped recipe rows and above the project and own groups, with no shipped recipe listed, and beneath the notice when the recipe list could not be read', () => {
  const page = loadPage();
  page.send(
    pageOf(
      mission(ALPHA, 'Alpha', {
        step: 'derive',
        recipes: {
          state: 'read',
          recipes: [
            runnable('Derive tasks', 'shipped', ['echo shipped <path>']),
            runnable('Project review', 'project', ['echo project <path>'], [{ name: 'default', own: false, project: true }]),
            runnable('Mine', 'own', ['echo own <path>']),
          ],
        },
      }),
    ),
  );
  assertMissionRows(page, ['Derive tasks']);
  assert.deepStrictEqual(recipeGroups(page), ['Project actions', 'Your actions']);

  const own = loadPage();
  own.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: { state: 'read', recipes: [runnable('Mine', 'own', ['echo <path>'])] } })));
  assertMissionRows(own, []);

  const failed = loadPage();
  failed.send(pageOf(mission(ALPHA, 'Alpha', { recipes: { state: 'failed', cause: 'Error: bad recipe file' } })));
  const section = actionsSection(failed);
  const parts = section.children as FakeElement[];
  assert.ok(parts[1].has('notice'), 'the notice stands first under Actions');
  assert.ok(parts[2].has('recipe-list'), 'the mission-wide rows beneath it');
  assert.deepStrictEqual(
    (parts[2].children as FakeElement[]).map((row) => shownName((row.children[0] as FakeElement).children[0] as FakeElement)),
    MISSION_ROWS,
  );
});

test('each mission-wide row holds its button, its dropdown where it has one, and its fixed note to the right, Auto-assign\'s note saying why it is disabled while no guideline stands', () => {
  const offered = (name: string): unknown => ({ state: 'offered', lines: [`claude "/gurita:${name}"`], variants: [{ name: 'default', own: false }], selected: 0 });
  const page = loadPage();
  page.send(
    pageOf({
      ...(mission(ALPHA, 'Alpha', { step: 'execute' }) as Record<string, unknown>),
      buttons: { discussTask: offered('discuss-new-task'), askMission: offered('discuss-in-mission-context') },
      autoAssign: { guideline: true },
    }),
  );
  eachPane(page, () => {
    assert.deepStrictEqual(missionRows(page).map(rowShape), [
      [['entry', ['button Pause execution']], ['note', 'Ends the task run once its current task has finished, before the next one starts; the task in flight is never interrupted.']],
      [['entry', ['button New task', 'dropdown', 'jump']], ['note', NEW_TASK_NOTE]],
      [['entry', ['button Ask in mission context', 'dropdown', 'jump']], ['note', ASK_MISSION_NOTE]],
      [['entry', ['button Auto-assign', 'jump']], ['note', AUTO_ASSIGN_NOTE]],
    ]);
    for (const row of missionRows(page)) {
      const note = (row.children as FakeElement[])[1];
      assert.strictEqual(note.tagName, 'span');
      assert.ok(note.has('recipe-description'), "each note is drawn like a recipe's description");
    }
  });

  for (const part of [{ guideline: false }, undefined]) {
    const built = { ...(mission(ALPHA, 'Alpha', { step: 'execute' }) as Record<string, unknown>) };
    delete built.autoAssign;
    page.send(pageOf({ ...built, ...(part === undefined ? {} : { autoAssign: part }) }));
    assert.deepStrictEqual(rowShape(missionRow(page, 'Auto-assign')), [['entry', ['button Auto-assign', 'jump']], ['note', AUTO_ASSIGN_NO_GUIDELINE_NOTE]], 'the note says why it is disabled');
    assert.strictEqual(named(page, 'Auto-assign').disabled, true);
  }

  // A pending pause takes the pause row's note away, its pending line standing in its place.
  page.send(pausePage([ALPHA], [ALPHA], [ALPHA]));
  assert.deepStrictEqual(rowShape(missionRow(page, 'Cancel pause')), [
    ['entry', ['button Cancel pause']],
    ['pending', 'A pause is requested: the task run ends once its current task has finished, before the next one starts.'],
  ]);
  assert.strictEqual(rowShape(missionRow(page, 'New task'))[1] !== undefined, true, 'the other rows keep their notes');
});

/**
 * Alpha's page message, open on its Tasks pane, with `autoAssign` as its Auto-assign part, none
 * when undefined, `running` the paths of the missions with a running runner, and `remaining` its
 * remaining tasks when given.
 */
function autoAssignPage(autoAssign: unknown, running: string[] = [], remaining?: unknown[]): unknown {
  const built = { ...(mission(ALPHA, 'Alpha', { step: 'execute', defaultPane: 'tasks' }) as Record<string, unknown>) };
  delete built.autoAssign;
  return pageOf(
    {
      ...built,
      ...(autoAssign === undefined ? {} : { autoAssign }),
      ...(remaining === undefined ? {} : { tasks: { state: 'read', remaining } }),
    },
    running,
  );
}

test('the Auto-assign button stands on the last of the mission-wide rows, its label alone with no count and no dropdown beside it, enabled while the guideline stands and disabled, its hover saying why, while none stands or none is posted', () => {
  const page = loadPage();
  page.send(autoAssignPage({ guideline: true }));
  const rows = missionRows(page);
  const inRows = rows.flatMap((row) => row.all().filter((each) => each.tagName === 'button' && !isJump(each)));
  assert.deepStrictEqual(inRows.map(shownName), MISSION_ROWS, 'Auto-assign stands on the last row');
  const button = named(page, 'Auto-assign');
  assert.strictEqual(inRows[3], button);
  assert.strictEqual(button.textContent, 'Auto-assign', 'its label alone, carrying no count');
  assert.deepStrictEqual(
    button.children.filter((child): child is FakeElement => child instanceof FakeElement),
    [],
    'no variant name or count is drawn on it',
  );
  assert.strictEqual(PUSH_CLASSES.filter((name) => button.has(name)).join(), 'action', 'it carries the push button look of the action rows');
  assert.strictEqual(dropdownBeside(page, 'Auto-assign'), undefined, 'no dropdown stands beside it');
  assert.deepStrictEqual((entryOf(page, button).children as FakeElement[]).filter((each) => !isJump(each)), [button], 'its entry holds the button and its settings jump alone');
  assert.strictEqual(button.disabled, false, 'enabled while the guideline stands');
  assert.match(button.title, /following task_assignment_guideline\.md/);
  const count = page.posted.length;
  button.click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'autoAssign', mission: ALPHA }], 'a click posts the page\'s mission alone');

  for (const part of [{ guideline: false }, undefined]) {
    page.send(autoAssignPage(part));
    const off = named(page, 'Auto-assign');
    assert.strictEqual(off.disabled, true, `disabled while ${part === undefined ? 'nothing is posted' : 'no guideline stands'}`);
    assert.match(off.title, /^No task_assignment_guideline\.md stands in the project root/, 'its hover says why');
    assert.strictEqual(off.textContent, 'Auto-assign');
    assert.strictEqual(named(page, 'New task').disabled, false, 'New task stays enabled');
    assert.strictEqual(named(page, 'Ask in mission context').disabled, false, 'and Ask in mission context');
  }

  page.send(autoAssignPage({ guideline: true }, [ALPHA]));
  assert.strictEqual(named(page, 'Auto-assign').disabled, false, 'enabled while a run of the mission goes');
  page.send(autoAssignPage({ guideline: false }, [ALPHA]));
  assert.strictEqual(named(page, 'Auto-assign').disabled, true, 'and disabled then too with no guideline');
});

/**
 * Alpha's page message at the execute step, `running` the paths of the missions with a running
 * runner, `taskRuns` those whose run is a task run, and `pausing` those whose task run has a pause
 * pending.
 */
function pausePage(running: string[] = [], taskRuns: string[] = [], pausing: string[] = []): unknown {
  return { type: 'page', mission: mission(ALPHA, 'Alpha', { step: 'execute' }), running, taskRuns, pausing };
}

/** The page's row of the task run's controls. */
function runControls(page: Page): FakeElement {
  const found = page.root.all().filter((each) => each.has('run-controls'));
  assert.strictEqual(found.length, 1, 'the page draws one row of the task run\'s controls');
  return found[0];
}

/** The pause button, the one button of the row of the task run's controls. */
function pauseButton(page: Page): FakeElement {
  const inRow = runControls(page).all().filter((each) => each.tagName === 'button');
  assert.strictEqual(inRow.length, 1, 'the row holds the pause button alone');
  return inRow[0];
}

/** The line the row shows beside the pause button while a pause is pending, or undefined while none is drawn. */
function pendingLine(page: Page): FakeElement | undefined {
  const found = runControls(page).all().filter((each) => each.has('pause-pending'));
  assert.ok(found.length <= 1);
  return found[0];
}

const PAUSE_PENDING_LINE = 'A pause is requested: the task run ends once its current task has finished, before the next one starts.';

/** The line of explanation the row shows beside the pause button while no pause is pending, or undefined while none is drawn. */
function explanationLine(page: Page): FakeElement | undefined {
  const found = runControls(page).all().filter((each) => each.has('pause-explanation'));
  assert.ok(found.length <= 1);
  return found[0];
}

const PAUSE_EXPLANATION = 'Ends the task run once its current task has finished, before the next one starts; the task in flight is never interrupted.';

test("the Pause execution button stands alone, with no dropdown, on the first of the mission-wide rows in the Actions list, directly beneath the step's recipe rows, at every step with either pane shown", () => {
  for (const step of ['define', 'derive', 'execute', 'finish', undefined]) {
    const page = loadPage();
    page.send(pageOf(mission(ALPHA, 'Alpha', step === undefined ? {} : { step })));
    const shipped = recipeNames(page);
    eachPane(page, () => {
      const row = runControls(page);
      assert.strictEqual(missionRows(page)[0], row, 'the pause row is the first of the mission-wide rows');
      assertMissionRows(page, shipped);
      assert.ok(row.has('recipe-row'), "it is drawn in the recipe rows' design");
      const button = pauseButton(page);
      assert.strictEqual(shownName(button), 'Pause execution');
      assert.strictEqual(button.textContent, 'Pause execution', 'its label alone');
      assert.strictEqual(dropdownBeside(page, 'Pause execution'), undefined, 'no dropdown stands beside it');
      assert.strictEqual(PUSH_CLASSES.filter((name) => button.has(name)).join(), 'action', 'it carries the push button look of the action rows');
    });
  }
});

test('the Pause execution button is enabled only while the mission\'s task run goes, and disabled while no run goes, while a chain or an Auto-assign run goes, and while another mission\'s task run goes', () => {
  const page = loadPage();
  const state = (): [boolean, string, string] => {
    const button = pauseButton(page);
    return [button.disabled, shownName(button), button.title];
  };
  const IDLE_HOVER = "Enabled only while this mission's task run is going, the one Complete tasks starts or the one Derive and complete tasks ends in";
  const PAUSE_HOVER = 'Stop the task run once its current task has finished, before it starts the next one; the task in flight is never interrupted';

  page.send(pausePage());
  eachPane(page, () => assert.deepStrictEqual(state(), [true, 'Pause execution', IDLE_HOVER], 'disabled while no run goes, its hover saying when it is enabled'));

  // A chain, the earlier lines of Derive and complete tasks among them, and an Auto-assign run are runs but no task run.
  page.send(pausePage([ALPHA]));
  eachPane(page, () => assert.deepStrictEqual(state(), [true, 'Pause execution', IDLE_HOVER], 'disabled while a chain or an Auto-assign run goes'));
  assertRunning(page);
  page.send({ type: 'running', missions: [ALPHA], taskRuns: [], pausing: [] });
  assert.deepStrictEqual(state(), [true, 'Pause execution', IDLE_HOVER]);

  // The task run, started by Complete tasks or the one Derive and complete tasks ends in.
  page.send({ type: 'running', missions: [ALPHA], taskRuns: [ALPHA], pausing: [] });
  eachPane(page, () => assert.deepStrictEqual(state(), [false, 'Pause execution', PAUSE_HOVER], 'enabled while the task run goes'));
  assertRunning(page);
  assert.strictEqual(pendingLine(page), undefined, 'no pause is shown pending before one is asked for');
  page.send(pausePage([ALPHA], [ALPHA]));
  assert.deepStrictEqual(state(), [false, 'Pause execution', PAUSE_HOVER], 'a page posted while the task run goes draws it enabled too');

  // Its terminal closing disables it again, and another mission's task run leaves it disabled.
  page.send({ type: 'running', missions: [], taskRuns: [], pausing: [] });
  assert.deepStrictEqual(state(), [true, 'Pause execution', IDLE_HOVER]);
  assertIdle(page);
  page.send({ type: 'running', missions: [BETA], taskRuns: [BETA], pausing: [BETA] });
  assert.deepStrictEqual(state(), [true, 'Pause execution', IDLE_HOVER], "another mission's task run leaves it disabled");
  assert.strictEqual(pendingLine(page), undefined, "and another mission's pending pause is not shown");
  page.send(pageOf(mission(ALPHA, 'Alpha'), [ALPHA]));
  assert.deepStrictEqual(state(), [true, 'Pause execution', IDLE_HOVER], 'a page posted with no task runs, as an older answer, draws it disabled');
});

test('a click on Pause execution posts the page\'s mission with pause true, and while a pause is pending the button reads Cancel pause, its click posting pause false, with the pending line beside it until the run\'s terminal closes', () => {
  const page = loadPage();
  page.send(pausePage([ALPHA], [ALPHA]));
  let count = page.posted.length;
  pauseButton(page).click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'pauseExecution', mission: ALPHA, pause: true }], 'the click asks for a pause of the page\'s mission');
  assert.strictEqual(shownName(pauseButton(page)), 'Pause execution', 'the page waits for the extension to post the pause pending');

  // The extension posts the pause pending: the button reads Cancel pause and the line says so.
  page.send({ type: 'running', missions: [ALPHA], taskRuns: [ALPHA], pausing: [ALPHA] });
  eachPane(page, () => {
    const button = pauseButton(page);
    assert.deepStrictEqual([button.disabled, shownName(button)], [false, 'Cancel pause']);
    assert.strictEqual(button.title, 'Withdraw the pause request, so the task run goes on to its next task');
    const line = pendingLine(page);
    assert.ok(line !== undefined, 'the pending pause is shown');
    assert.strictEqual(line.textContent, PAUSE_PENDING_LINE);
    assert.strictEqual(line.getAttribute('role'), 'status');
  });
  count = page.posted.length;
  pauseButton(page).click();
  assert.deepStrictEqual(page.posted.slice(count), [{ type: 'pauseExecution', mission: ALPHA, pause: false }], 'Cancel pause withdraws the request');

  // Withdrawn, the button reads Pause execution again and the line is gone.
  page.send({ type: 'running', missions: [ALPHA], taskRuns: [ALPHA], pausing: [] });
  assert.deepStrictEqual([pauseButton(page).disabled, shownName(pauseButton(page))], [false, 'Pause execution']);
  assert.strictEqual(pendingLine(page), undefined);

  // Asked for again, the pending pause stays through every redraw, a page posted included, until the terminal closes.
  page.send({ type: 'running', missions: [ALPHA], taskRuns: [ALPHA], pausing: [ALPHA] });
  page.send(pausePage([ALPHA], [ALPHA], [ALPHA]));
  assert.strictEqual(shownName(pauseButton(page)), 'Cancel pause');
  assert.ok(pendingLine(page) !== undefined, 'a page posted while the pause is pending shows it');
  page.send({ type: 'running', missions: [], taskRuns: [], pausing: [] });
  assert.deepStrictEqual([pauseButton(page).disabled, shownName(pauseButton(page))], [true, 'Pause execution'], "the run's terminal closing disables the button again");
  assert.strictEqual(pendingLine(page), undefined, 'and the pending pause is no longer shown');
});

test("the row of the task run's controls shows the pause button's one line of explanation to its right, drawn like a recipe's description, at every step while no run goes and while a run goes, and the pending line in its place while a pause is pending, the hover texts unchanged", () => {
  const IDLE_HOVER = "Enabled only while this mission's task run is going, the one Complete tasks starts or the one Derive and complete tasks ends in";
  const PAUSE_HOVER = 'Stop the task run once its current task has finished, before it starts the next one; the task in flight is never interrupted';
  const CANCEL_HOVER = 'Withdraw the pause request, so the task run goes on to its next task';
  const shown = (page: Page): string[] =>
    (runControls(page).children as FakeElement[]).map((child) =>
      child.has('pause-explanation') ? 'explanation' : child.has('pause-pending') ? 'pending' : child.all().some((each) => each.tagName === 'button') ? 'button' : child.tagName,
    );
  const assertExplained = (page: Page, hover: string, message: string): void => {
    const line = explanationLine(page);
    assert.ok(line !== undefined, message);
    assert.strictEqual(line.textContent, PAUSE_EXPLANATION);
    assert.ok(line.has('recipe-description'), "it is drawn like a recipe's description");
    assert.strictEqual(line.tagName, 'span');
    assert.deepStrictEqual(shown(page), ['button', 'explanation'], "it stands to the button's right");
    assert.strictEqual(pendingLine(page), undefined);
    assert.strictEqual(pauseButton(page).title, hover, 'the hover text stays as it was');
  };

  for (const step of ['define', 'derive', 'execute', 'finish', undefined]) {
    const page = loadPage();
    page.send(pageOf(mission(ALPHA, 'Alpha', step === undefined ? {} : { step })));
    eachPane(page, () => assertExplained(page, IDLE_HOVER, `shown at the ${step ?? 'no'} step while no run goes`));
  }

  const page = loadPage();
  page.send(pausePage([ALPHA]));
  eachPane(page, () => assertExplained(page, IDLE_HOVER, 'shown while a chain or an Auto-assign run goes'));
  page.send({ type: 'running', missions: [ALPHA], taskRuns: [ALPHA], pausing: [] });
  eachPane(page, () => assertExplained(page, PAUSE_HOVER, 'shown while the task run goes'));

  page.send({ type: 'running', missions: [ALPHA], taskRuns: [ALPHA], pausing: [ALPHA] });
  eachPane(page, () => {
    assert.strictEqual(explanationLine(page), undefined, 'a pending pause takes the explanation away');
    assert.strictEqual(pendingLine(page)?.textContent, PAUSE_PENDING_LINE, 'and the pending line stands in its place');
    assert.deepStrictEqual(shown(page), ['button', 'pending']);
    assert.strictEqual(pauseButton(page).title, CANCEL_HOVER, 'the hover text stays as it was');
  });
  page.send(pausePage([ALPHA], [ALPHA], [ALPHA]));
  assert.strictEqual(explanationLine(page), undefined, 'a page posted while the pause is pending shows the pending line alone');

  page.send({ type: 'running', missions: [ALPHA], taskRuns: [ALPHA], pausing: [] });
  assertExplained(page, PAUSE_HOVER, 'the pause withdrawn, the explanation is back');
  page.send({ type: 'running', missions: [], taskRuns: [], pausing: [] });
  assertExplained(page, IDLE_HOVER, "the run's terminal closed, the explanation stays");
});

test("the stylesheet lays the mission-wide rows out like the recipe rows and draws the pause row's pending line", () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  for (const selector of ['.recipe-row', '.recipe-description', '.run-controls .pause-pending']) {
    assert.ok(selectors.includes(selector), `the stylesheet holds ${selector}`);
  }
});

const AUTO_REMAINING = [
  { title: 'Parse The Input', brief: 'Read the input.' },
  { title: 'Write The Docs', brief: 'Document it.' },
  { title: 'Ship It', brief: 'Release it.' },
];

/** The notice of the last Auto-assign run's outcome the page draws, if any. */
function outcomeNotice(page: Page): FakeElement | undefined {
  const found = page.root.all().filter((each) => each.has('auto-assign-outcome'));
  assert.ok(found.length <= 1);
  return found[0];
}

/** The lines the outcome notice draws: its paragraphs, then each left task as its title and its reason. */
function outcomeLines(notice: FakeElement): string[] {
  return notice.all().flatMap((each) => {
    if (each.tagName === 'p') {
      return [each.textContent];
    }
    if (each.tagName === 'li') {
      return [each.children.filter((child): child is FakeElement => child instanceof FakeElement).map((child) => child.textContent).join(' | ')];
    }
    return [];
  });
}

test("the notice of the last Auto-assign run's outcome stands beneath the Remaining tasks heading, above the tasks: what it took in full, in part, or not at all, and each task it left with the reason", () => {
  const page = loadPage();
  page.send(autoAssignPage({ guideline: true }, [], AUTO_REMAINING));
  assert.strictEqual(outcomeNotice(page), undefined, 'no notice while no outcome is posted');

  page.send(autoAssignPage({ guideline: true, outcome: { taken: 3, total: 3, left: [] } }, [], AUTO_REMAINING));
  let notice = outcomeNotice(page) as FakeElement;
  assert.ok(notice !== undefined);
  assert.ok(notice.has('notice'), "it carries the notice's look");
  assert.deepStrictEqual(outcomeLines(notice), ['The last Auto-assign run took 3 of 3 remaining tasks.'], 'taken in full: no task is left');
  const part = page.root.all().find((each) => each.has('remaining-tasks')) as FakeElement;
  const shape = (part.children as FakeElement[]).map((each) => (each.has('auto-assign-outcome') ? 'notice' : each.tagName));
  assert.deepStrictEqual(shape, ['h3', 'notice', 'ol'], 'the notice stands beneath the heading and above the tasks');

  const left = [
    { title: 'Write The Docs', reason: 'its entry names the harness "codex", not one of the enabled harnesses (claude)' },
    { title: 'Ship It', reason: 'the print holds no entry for it' },
  ];
  page.send(autoAssignPage({ guideline: true, outcome: { taken: 1, total: 3, left } }, [], AUTO_REMAINING));
  notice = outcomeNotice(page) as FakeElement;
  assert.deepStrictEqual(outcomeLines(notice), [
    'The last Auto-assign run took 1 of 3 remaining tasks.',
    'Left as they were, each keeping its pick, its earlier auto-assign result, or the default:',
    'Write The Docs | its entry names the harness "codex", not one of the enabled harnesses (claude)',
    'Ship It | the print holds no entry for it',
  ], 'taken in part: each task left, with its reason');

  const failed = AUTO_REMAINING.map((task) => ({ title: task.title, reason: 'the assigning line exited with status 1' }));
  page.send(autoAssignPage({ guideline: true, outcome: { taken: 0, total: 3, left: failed, failure: 'the assigning line exited with status 1' } }, [], AUTO_REMAINING));
  assert.deepStrictEqual(outcomeLines(outcomeNotice(page) as FakeElement), [
    'The last Auto-assign run took nothing: the assigning line exited with status 1.',
    'Left as they were, each keeping its pick, its earlier auto-assign result, or the default:',
    'Parse The Input | the assigning line exited with status 1',
    'Write The Docs | the assigning line exited with status 1',
    'Ship It | the assigning line exited with status 1',
  ], 'taken not at all: why, and every task left');

  const unreadable = AUTO_REMAINING.map((task) => ({ title: task.title, reason: 'the print holds no readable entry' }));
  page.send(autoAssignPage({ guideline: true, outcome: { taken: 0, total: 3, left: unreadable } }, [], AUTO_REMAINING));
  assert.strictEqual(outcomeLines(outcomeNotice(page) as FakeElement)[0], 'The last Auto-assign run took 0 of 3 remaining tasks.', 'a print holding no readable entry took none');

  // Every value is drawn as text, and the notice stays while a run goes.
  const marked = [{ title: '<b>Bold</b> Task', reason: '<i>a reason</i>' }];
  page.send(autoAssignPage({ guideline: true, outcome: { taken: 0, total: 1, left: marked } }, [ALPHA], [{ title: '<b>Bold</b> Task', brief: '' }]));
  notice = outcomeNotice(page) as FakeElement;
  assert.deepStrictEqual(outcomeLines(notice), [
    'The last Auto-assign run took 0 of 1 remaining task.',
    'Left as they were, each keeping its pick, its earlier auto-assign result, or the default:',
    '<b>Bold</b> Task | <i>a reason</i>',
  ]);
  assert.ok(!notice.all().some((each) => each.tagName === 'b' || each.tagName === 'i'), 'no markup is drawn');

  // The notice stands under the heading whichever way the tasks read.
  page.send(autoAssignPage({ guideline: true, outcome: { taken: 3, total: 3, left: [] } }, [], []));
  assert.ok(outcomeNotice(page) !== undefined, 'drawn above "No task remains." too');
  paneHeader(page, 'questions').click();
  assert.strictEqual(outcomeNotice(page), undefined, 'the notice belongs to the Tasks pane alone');
});

test("the notice of a chain's Auto-assign step skipped for want of a guideline says so beneath the Remaining tasks heading, with no task left listed", () => {
  const page = loadPage();
  const skipped = 'The Auto-assign step was skipped because no task_assignment_guideline.md stands in the project root.';
  page.send(autoAssignPage({ guideline: false, outcome: { taken: 0, total: 3, left: [], skipped } }, [ALPHA], AUTO_REMAINING));
  const notice = outcomeNotice(page) as FakeElement;
  assert.ok(notice !== undefined && notice.has('notice'));
  assert.deepStrictEqual(outcomeLines(notice), [skipped], 'the notice the extension posts, drawn as text, and no left task');
  const part = page.root.all().find((each) => each.has('remaining-tasks')) as FakeElement;
  assert.deepStrictEqual(
    (part.children as FakeElement[]).map((each) => (each.has('auto-assign-outcome') ? 'notice' : each.tagName)),
    ['h3', 'notice', 'ol'],
    'beneath the heading and above the tasks, while the task run goes too',
  );
  page.send(autoAssignPage({ guideline: false, outcome: { taken: 0, total: 1, left: [], skipped: '<b>Skipped</b>' } }, [], AUTO_REMAINING));
  assert.deepStrictEqual(outcomeLines(outcomeNotice(page) as FakeElement), ['<b>Skipped</b>']);
  assert.ok(!(outcomeNotice(page) as FakeElement).all().some((each) => each.tagName === 'b'), 'no markup is drawn');
});

test("the notice of the last Auto-assign run's outcome carries its stylesheet rules", () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  for (const selector of ['.auto-assign-outcome', '.auto-assign-outcome ul', '.auto-assign-left .left-reason']) {
    assert.ok(selectors.includes(selector), `the stylesheet holds ${selector}`);
  }
});

test('a page opens on the default pane the extension posts, Open questions when none is posted', () => {
  const tasks = loadPage();
  tasks.send(liveWith('tasks'));
  assert.strictEqual(shownPane(tasks), 'tasks');
  const questions = loadPage();
  questions.send(liveWith('questions'));
  assert.strictEqual(shownPane(questions), 'questions');
  const none = loadPage();
  none.send(liveWith(undefined));
  assert.strictEqual(shownPane(none), 'questions');
});

test('with no pane clicked the page follows the default the extension posts with every redraw', () => {
  const page = loadPage();
  page.send(liveWith('questions'));
  assert.strictEqual(shownPane(page), 'questions');
  page.send(liveWith('tasks'));
  assert.strictEqual(shownPane(page), 'tasks');
});

test('a clicked pane stays selected through redraws and file-event refreshes while the page stays shown', () => {
  const page = loadPage();
  page.send(liveWith('questions'));
  paneHeader(page, 'tasks').click();
  assert.strictEqual(shownPane(page), 'tasks');
  page.send(liveWith('questions'));
  assert.strictEqual(shownPane(page), 'tasks');
  page.send({ type: 'running', missions: [ALPHA] });
  assert.strictEqual(shownPane(page), 'tasks');
  page.send({ type: 'running', missions: [] });
  assert.strictEqual(shownPane(page), 'tasks');
  paneHeader(page, 'questions').click();
  page.send(liveWith('tasks'));
  assert.strictEqual(shownPane(page), 'questions', 'a clicked pane outlasts a changed default');
});

test('a clicked pane holds after the failure state and the notice and through a re-created page, a changed default included, and a window opened afresh stands on the default', () => {
  const page = loadPage();
  page.send(liveWith('questions'));
  paneHeader(page, 'tasks').click();
  for (const between of [{ type: 'liveFailure', cause: 'Error: no git' }, { type: 'notLive', path: ALPHA }]) {
    page.send(between);
    page.send(liveWith('questions'));
    assert.strictEqual(shownPane(page), 'tasks', `the clicked pane holds after ${between.type}`);
  }
  const again = recreated(page);
  again.send({ type: 'liveFailure', cause: 'Error: no git' });
  again.send(liveWith('questions'));
  assert.strictEqual(shownPane(again), 'tasks', 'a page re-created stands on the clicked pane, a failed first read included');

  paneHeader(again, 'questions').click();
  const changed = recreated(again);
  changed.send(liveWith('tasks'));
  assert.strictEqual(shownPane(changed), 'questions', 'the kept pane holds against a default changed meanwhile');

  const afresh = loadPage();
  afresh.send(liveWith('tasks'));
  assert.strictEqual(shownPane(afresh), 'tasks', 'a window opened afresh stands on the default');
  const unclicked = recreated(afresh);
  unclicked.send(liveWith('questions'));
  assert.strictEqual(shownPane(unclicked), 'questions', 'and with no header ever clicked a re-created page follows the default posted');
});

test('the arrow keys move the question view only while the Open questions pane is shown', () => {
  const page = loadPage();
  page.send(liveWith('questions'));
  page.key('ArrowRight');
  assert.ok(texts(page).includes('2 / 2'));
  page.key('ArrowLeft');
  assert.ok(texts(page).includes('1 / 2'));
  paneHeader(page, 'tasks').click();
  page.key('ArrowRight');
  assert.strictEqual(shownPane(page), 'tasks');
  paneHeader(page, 'questions').click();
  assert.ok(texts(page).includes('1 / 2'));
});

/** Alpha's page with three open questions, `running` the paths of the missions with a running runner. */
function threeQuestions(running: string[] = []): unknown {
  const built = mission(ALPHA, 'Alpha') as Record<string, unknown>;
  const questions = ['Pane Layout', 'Tab Order', 'Key Map'].map((id) => ({
    id,
    question: `What should ${id} be?`,
    principles: [],
    dependsOn: [],
    recommendation: { option: 'keep', rationale: 'It works.' },
    alternatives: [{ id: 'keep', text: 'Keep it.', advantages: [], drawbacks: [] }],
  }));
  return pageOf({ ...built, questions: { state: 'read', questions } }, running);
}

/** The pager's buttons and counter, in the order drawn. */
function pagerParts(page: Page): string[] {
  const pager = page.root.all().find((each) => each.has('pager'));
  assert.ok(pager !== undefined, 'the pager is drawn');
  return pager.children.filter((child): child is FakeElement => child instanceof FakeElement).map((child) => child.textContent);
}

test('the pager draws First before Previous, disabled on the first card and enabled on every other', () => {
  const page = loadPage();
  page.send(threeQuestions());
  assert.deepStrictEqual(pagerParts(page), ['First', 'Previous', '1 / 3', 'Next']);
  assert.strictEqual(named(page, 'First').disabled, true, 'First is disabled on the first card');
  assert.ok(named(page, 'First').has('control'), 'First is a push button like Previous and Next');
  named(page, 'Next').click();
  assert.strictEqual(named(page, 'First').disabled, false, 'First is enabled on the second card');
  named(page, 'Next').click();
  assert.deepStrictEqual(pagerParts(page), ['First', 'Previous', '3 / 3', 'Next']);
  assert.strictEqual(named(page, 'First').disabled, false, 'First is enabled on the last card');
});

test('First jumps straight back to the first card from any card in one click, saving the position it shows', () => {
  const page = loadPage();
  page.send(threeQuestions());
  named(page, 'Next').click();
  named(page, 'Next').click();
  assert.ok(texts(page).includes('3 / 3'));
  assert.ok(texts(page).includes('Key Map'));
  const before = page.saved.length;
  named(page, 'First').click();
  assert.ok(texts(page).includes('1 / 3'), 'one click shows the first card');
  assert.ok(texts(page).includes('Pane Layout'));
  assert.ok(!texts(page).includes('Key Map'));
  assert.strictEqual(page.saved.length, before + 1, 'the jump saves the position once, with no step through the second card');
  assert.deepStrictEqual((page.saved[page.saved.length - 1] as { positions: unknown }).positions, {
    [ALPHA]: { title: 'Pane Layout', index: 0 },
  });
  named(page, 'Next').click();
  named(page, 'First').click();
  assert.ok(texts(page).includes('1 / 3'), 'it jumps back from the second card too');
});

test('a marked card carries the One-way door badge and the reason, an unmarked one neither, and every card is stepped through in the document order', () => {
  const page = loadPage();
  const built = threeQuestions() as { mission: { questions: { questions: Record<string, unknown>[] } } };
  const questions = built.mission.questions.questions;
  questions[1].oneWayDoor = 'Users keep the `tab` names.';
  questions[2].oneWayDoor = 'The key map is released.';
  delete questions[2].recommendation;
  page.send(built);
  const shown = () => [pagerParts(page)[2], (page.root.all().find((each) => each.has('short-title')) as FakeElement).textContent, cardSlots(page)];
  const plain = ['1 / 3', 'Pane Layout', ['head', 'question', 'slot: Alternatives']];
  const marked = ['2 / 3', 'Tab Order', ['head', 'question', 'slot one-way-door: One-way door', 'slot: Alternatives']];
  assert.deepStrictEqual(shown(), plain, 'the unmarked first card stays first and shows no badge');
  assert.ok(!texts(page).some((text) => /one-way|two-way/i.test(text)), 'nothing on the unmarked card names the mark');
  named(page, 'Next').click();
  assert.deepStrictEqual(shown(), marked);
  const slot = page.root.all().find((each) => each.has('one-way-door'));
  assert.ok(slot !== undefined);
  const [badge, reason] = slot.children as FakeElement[];
  assert.ok(badge.has('badge'));
  assert.strictEqual(slot.children.length, 2, 'the slot holds the badge and the reason alone');
  assert.deepStrictEqual(inlineShape(reason), ['Users keep the ', { code: 'tab' }, ' names.'], 'the reason is drawn by the text renderer');
  named(page, 'Next').click();
  assert.deepStrictEqual(shown(), ['3 / 3', 'Key Map', ['head', 'question', 'slot one-way-door: One-way door', 'slot pick: No pick yet', 'slot: Alternatives']]);
  named(page, 'Previous').click();
  assert.deepStrictEqual(shown(), marked);
  named(page, 'Previous').click();
  assert.deepStrictEqual(shown(), plain, 'the badge is gone again on the unmarked card');
  named(page, 'Next').click();
  named(page, 'First').click();
  assert.deepStrictEqual(shown(), plain);
  assert.ok(stylesheetRules().some((rule) => rule.selectors.includes('.one-way-door .badge')), 'the stylesheet holds a rule for the badge');
});

test('a page reopened on the position First saved shows the first card, and First stays enabled while a run is going', () => {
  const page = loadPage();
  page.send(threeQuestions());
  named(page, 'Next').click();
  named(page, 'Next').click();
  named(page, 'First').click();
  const reopened = loadScript('page.js', undefined, { dataset: { mission: ALPHA }, state: page.saved[page.saved.length - 1] });
  reopened.send(threeQuestions());
  assert.ok(texts(reopened).includes('1 / 3'), 'the saved position comes back on the first card');
  named(reopened, 'Next').click();
  reopened.send(threeQuestions([ALPHA]));
  assert.strictEqual(named(reopened, 'First').disabled, false, 'First stays enabled while a run is going');
  named(reopened, 'First').click();
  assert.ok(texts(reopened).includes('1 / 3'));
});

test('the page draws no Settings or Close settings control and no settings view, in the failure state and the notice neither', () => {
  const page = loadPage();
  page.send(alphaPage([]));
  assert.ok(!buttons(page).some((each) => ['Settings', 'Close settings'].includes(shownName(each))), 'the page draws no Settings or Close settings control');
  assert.deepStrictEqual(page.root.all().filter((each) => each.has('settings')), [], 'and no settings view');
  page.send({ type: 'liveFailure', cause: 'Error: no repository' });
  assert.ok(!buttons(page).some((each) => shownName(each) === 'Settings'));
  page.send({ type: 'notLive', path: ALPHA });
  assert.ok(!buttons(page).some((each) => shownName(each) === 'Settings'));
});

/** The mission page as drawn: every element's tag, text, class, and state, in document order. */
function pageShape(page: Page): string[] {
  return page.root.all().map((each) => `${each.tagName}|${each.textContent}|${each.className}|${each.disabled}|${each.title}`);
}

test('a harness check or settings message posted to a mission window changes nothing it draws, and every click posts as before', () => {
  const plain = loadPage();
  plain.send(alphaPage([]));
  const posted = loadPage();
  posted.send(alphaPage([]));
  const harnesses = [
    { key: 'claude', name: 'Claude Code', cli: 'claude', installed: '2.0.0', packaged: '2.0.0' },
    { key: 'codex', name: 'Codex', cli: 'codex', failed: 'cli', packaged: '2.0.0' },
  ];
  posted.send({ type: 'harnessCheck', check: { state: 'checked', harnesses } });
  posted.send({ type: 'harnessSettings', settings: { state: 'read', enabled: { claude: true, antigravity: false, codex: true } } });
  for (const page of [plain, posted]) {
    paneHeader(page, 'tasks').click();
  }
  assert.deepStrictEqual(pageShape(posted), pageShape(plain), 'the mission page draws every recipe and button alike');
  assert.ok(!texts(posted).some((text) => text.includes('not found') || text.includes('Checking the harnesses')), 'nothing of the check is named on the page');
  for (const page of [plain, posted]) {
    paneHeader(page, 'questions').click();
  }
  assert.deepStrictEqual(pageShape(posted), pageShape(plain));
  const clicks = (page: Page): unknown[] => {
    const count = page.posted.length;
    for (const text of ['review', 'complete', 'Discuss', 'Answer', 'Answer with this alternative', 'New task', 'Ask in mission context']) {
      named(page, text).click();
    }
    return page.posted.slice(count);
  };
  assert.deepStrictEqual(clicks(posted), clicks(plain), 'every click posts as it would with nothing of the settings posted');
});

test("after a harness is disabled in the Settings window the page draws the list the extension posts: the variant gone from its dropdown and a recipe left with none gone", () => {
  const both = runnable(
    'Approve picks and review again',
    'shipped',
    ['claude -p "/gurita:review-mission-requirements --mission <path>"'],
    [
      { name: 'Claude Code', own: false },
      { name: 'Antigravity', own: false },
    ],
  );
  const agyOnly = runnable('Gemini review', 'shipped', ['agy -p "/gurita:review-mission-requirements --mission <path>"']);
  const page = loadPage();
  page.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: { state: 'read', recipes: [both, agyOnly] } })));
  const options = () =>
    page.root
      .all()
      .filter((each) => each.tagName === 'option')
      .map((each) => each.textContent);
  assert.deepStrictEqual(recipeNames(page), ['Approve picks and review again', 'Gemini review']);
  assert.deepStrictEqual(options(), ['Claude Code', 'Antigravity', 'default']);
  const narrowed = runnable('Approve picks and review again', 'shipped', (both as { lines: string[] }).lines, [{ name: 'Claude Code', own: false }]);
  page.send(pageOf(mission(ALPHA, 'Alpha', { step: 'derive', recipes: { state: 'read', recipes: [narrowed] } })));
  assert.deepStrictEqual(recipeNames(page), ['Approve picks and review again']);
  assert.deepStrictEqual(options(), ['Claude Code'], 'the left-out variant is gone from the dropdown, and the recipe left with none with its button');
  assert.ok(texts(page).includes('Discuss'), 'the fixed-name buttons are drawn as before');
});


test("an edit the extension posts reaches the mission page's dropdown", () => {
  const page = loadPage();
  page.send(alphaPage([]));
  const dropdown = () =>
    page.root
      .all()
      .find((each) => each.tagName === 'select' && each.has('recipe-variant'))
      ?.children.filter((child): child is FakeElement => child instanceof FakeElement)
      .map((option) => option.textContent);
  assert.deepStrictEqual(dropdown(), ['review']);
  const duplicated = {
    ...RECIPES,
    recipes: [{ ...RECIPES.recipes[0], variants: [{ name: 'review', own: false }, { name: 'Fast', own: true }] }, RECIPES.recipes[1]],
  };
  page.send(pageOf({ ...(mission(ALPHA, 'Alpha') as object), recipes: duplicated }));
  assert.deepStrictEqual(dropdown(), ['review', 'Fast']);
});

/** The push button classes, every one drawn secondary by one shared rule unless a rank class marks it otherwise. */
const PUSH_CLASSES = ['recipe', 'action', 'control'];

/** A push button's rank, read from its classes: `primary`, `destructive`, or `secondary` when it carries neither. */
function rank(each: FakeElement): string {
  const ranks = ['primary', 'destructive'].filter((name) => each.has(name));
  assert.ok(ranks.length <= 1, `${shownName(each)} carries one rank at most`);
  return ranks[0] ?? 'secondary';
}

/** The rules giving a rank its look over the shared one, by their selector: the primary recipe button's and the destructive action's, each with its hover. */
const RANK_RULES = ['button.recipe.primary', 'button.recipe.primary:hover:not(:disabled)', 'button.action.destructive', 'button.action.destructive:hover:not(:disabled)'];

/** The properties that make a button's look: its fill, text colour, border, and outline. */
const LOOK = ['background', 'background-color', 'color', 'border', 'border-color', 'outline'];

test('every push button a mission window draws carries one push button class and is secondary but the one recipe the extension marks primary, none destructive, the pane headers, dependency links, and settings jumps keeping their own look', () => {
  const page = loadPage();
  const linked = {
    ...(mission(ALPHA, 'Alpha') as Record<string, unknown>),
    recipes: { ...RECIPES, recipes: RECIPES.recipes.map((entry, index) => (index === 0 ? { ...entry, primary: true } : entry)) },
    questions: {
      state: 'read',
      questions: ['Pane Layout', 'Tab Order'].map((id, index) => ({
        id,
        question: `What should ${id} be?`,
        principles: [],
        dependsOn: index === 0 ? [{ question: 'Tab Order', option: 'keep' }] : [],
        recommendation: { option: 'keep', rationale: 'It works.' },
        alternatives: [{ id: 'keep', text: 'Keep it.', advantages: [], drawbacks: [] }],
      })),
    },
  };
  page.send(pageOf(linked));
  const seen = new Map<string, FakeElement>();
  const look = { headers: [] as string[], links: [] as string[] };
  const collect = (): void => {
    for (const each of buttons(page)) {
      const name = shownName(each);
      if (each.has('pane-tab')) {
        look.headers.push(name);
      } else if (each.has('link')) {
        look.links.push(name);
      } else if (isJump(each)) {
        assert.deepStrictEqual(PUSH_CLASSES.filter((name) => each.has(name)), [], `${each.title} is drawn as no push button`);
      } else {
        assert.strictEqual(PUSH_CLASSES.filter((name) => each.has(name)).length, 1, `${name} carries exactly one push button class`);
        assert.strictEqual(rank(each), name === 'review' ? 'primary' : 'secondary', `${name} is drawn ${name === 'review' ? 'primary' : 'secondary'}`);
        seen.set(name, each);
      }
    }
  };
  paneHeader(page, 'questions').click();
  collect();
  named(page, 'Next').click();
  collect();
  paneHeader(page, 'tasks').click();
  collect();
  for (const name of [
    'review',
    'complete',
    'Discuss',
    'Answer',
    'Answer with this alternative',
    'New task',
    'Ask in mission context',
    'Auto-assign',
    'Pause execution',
    'Show completed tasks',
    'First',
    'Previous',
    'Next',
  ]) {
    assert.ok(seen.has(name), `${name} is drawn as a push button`);
  }
  assert.ok(look.headers.some((each) => each.startsWith('Open questions')) && look.links.includes('Tab Order'), 'the headers and links were drawn');

  const rules = stylesheetRules();
  const push = PUSH_CLASSES.map((name) => `button.${name}`);
  const shared = rules.filter((rule) => push.every((selector) => rule.selectors.includes(selector)) && rule.declarations.has('background'));
  assert.strictEqual(shared.length, 1, 'one rule gives every push button class its secondary look');
  const [rule] = shared;
  assert.deepStrictEqual(rule.selectors, push, 'the shared rule selects the push button classes and nothing else');
  assert.strictEqual(rule.declarations.get('background'), 'var(--vscode-button-secondaryBackground)', "the theme's secondary button colour");
  assert.strictEqual(rule.declarations.get('color'), 'var(--vscode-button-secondaryForeground)');
  const border = rule.declarations.get('border') ?? '';
  assert.match(border, /^1px solid var\(--vscode-/, 'a solid outline drawn in a theme colour');
  assert.ok(!/none|transparent|var\(--vscode-button-background\)|var\(--vscode-focusBorder\)/.test(border), 'the outline is not hidden or drawn in the fill colour');
  const hover = rules.filter((each) => push.every((selector) => each.selectors.includes(`${selector}:hover:not(:disabled)`)));
  assert.strictEqual(hover.length, 1, 'one hover rule for every push button class');
  assert.strictEqual(hover[0].declarations.get('background'), 'var(--vscode-button-secondaryHoverBackground)');
  const rankRule = (selector: string) => {
    const found = rules.filter((each) => each.selectors.includes(selector));
    assert.strictEqual(found.length, 1, `one rule for ${selector}`);
    assert.deepStrictEqual(found[0].selectors, [selector], `${selector} stands alone in its rule`);
    return found[0].declarations;
  };
  const primary = rankRule('button.recipe.primary');
  assert.strictEqual(primary.get('background'), 'var(--vscode-button-background)', "the primary button takes the theme's primary button colour");
  assert.strictEqual(primary.get('color'), 'var(--vscode-button-foreground)');
  assert.strictEqual(rankRule('button.recipe.primary:hover:not(:disabled)').get('background'), 'var(--vscode-button-hoverBackground)');
  const destructive = rankRule('button.action.destructive');
  assert.strictEqual(destructive.get('background'), 'none', 'a destructive button is unfilled');
  assert.strictEqual(destructive.get('color'), 'var(--vscode-errorForeground)', 'its text in the error colour');
  assert.strictEqual(destructive.get('border-color'), 'var(--vscode-errorForeground)', 'and its outline');
  assert.ok(rankRule('button.action.destructive:hover:not(:disabled)').has('background'));
  assert.ok(
    rules.some((each) => push.every((selector) => each.selectors.includes(`${selector}:disabled`))),
    'one disabled rule for every push button class',
  );

  for (const each of rules) {
    if (each === rule || each === hover[0] || each.selectors.every((selector) => RANK_RULES.includes(selector))) {
      continue;
    }
    for (const selector of each.selectors) {
      const target = selector.split(/\s+/).pop() ?? '';
      if (push.some((button) => target.startsWith(button))) {
        for (const property of LOOK) {
          assert.ok(!each.declarations.has(property), `${selector} sets no ${property} of its own`);
        }
      }
    }
  }
  assert.ok(!rules.some((each) => each.selectors.some((selector) => /(^|\s|\.)tabs?\b|tab-list|\.ends\b|\.starting\b/.test(selector))), 'the stylesheet holds no tab row rule');
  const headerRule = rules.find((each) => each.selectors.includes('.pane-tabs button'));
  const linkRule = rules.find((each) => each.selectors.includes('button.link'));
  for (const kept of [headerRule, linkRule]) {
    assert.ok(kept !== undefined);
    assert.strictEqual(kept.declarations.get('background'), 'none', 'the headers and links keep their unfilled look');
  }
});

test("at each filled step the page draws the first listed recipe declaring it primary and every other Actions button secondary, none primary where no listed recipe declares the step or the diagram fills no block", () => {
  const file = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const shipped = parseShippedRecipes(fs.readFileSync(file, 'utf8'), file);
  const expected: [WorkflowStep | undefined, string | undefined][] = [
    ['define', undefined],
    ['first-review', 'Review requirements'],
    ['additional-review', 'Approve picks and review again'],
    ['derive', 'Derive tasks'],
    ['execute', 'Complete tasks'],
    ['follow-up', undefined],
    ['finish', 'Finish mission'],
    [undefined, undefined],
  ];
  assert.deepStrictEqual(expected.map(([step]) => step), [...WORKFLOW_STEPS, undefined]);
  for (const [step, primary] of expected) {
    const listed = stageRecipes(shipped, step);
    const recipes = { state: 'read', recipes: markPrimary(pageRecipes(listed, ['path']), listed, step) };
    const workflow = step === undefined ? {} : { step };
    const page = loadPage();
    page.send(pageOf({ ...(mission(ALPHA, 'Alpha', workflow) as Record<string, unknown>), recipes }));
    const drawn = actionsSection(page).all().filter((each) => each.tagName === 'button');
    assert.ok(drawn.length >= MISSION_ROWS.length, `the page filling ${step ?? 'no block'} draws the mission-wide rows`);
    const ranks = drawn.map((each) => [shownName(each), rank(each)]);
    assert.deepStrictEqual(
      ranks,
      drawn.map((each) => [shownName(each), shownName(each) === primary ? 'primary' : 'secondary']),
      `the page filling ${step ?? 'no block'} draws ${primary ?? 'no button'} primary`,
    );
    assert.strictEqual(ranks.filter(([, each]) => each === 'primary').length, primary === undefined ? 0 : 1, 'one primary button at most');
    for (const name of MISSION_ROWS) {
      assert.strictEqual(rank(named(page, name)), 'secondary', `${name} is secondary`);
    }
  }
});

const GOAL = 'Ship the `alpha` page.\n\n- First part\n- Second part';

/** Alpha's page message with `introduction` as its introduction part, `running` the paths of the missions with a running runner. */
function introductionPage(introduction: unknown, running: string[] = []): unknown {
  return pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), introduction }, running);
}

/** The page's one introduction section. */
function introduction(page: Page): FakeElement {
  const found = page.root.all().filter((each) => each.has('introduction'));
  assert.strictEqual(found.length, 1);
  return found[0];
}

/** The introduction's goal control. */
function goalToggle(page: Page): FakeElement {
  const found = introduction(page).all().filter((each) => each.tagName === 'button');
  assert.strictEqual(found.length, 1, 'the introduction holds one control');
  return found[0];
}

/** The text a rendered node holds, its own and its children's, in order. */
function renderedText(node: FakeElement | { textContent: string }): string {
  return node instanceof FakeElement && node.children.length > 0 ? node.children.map(renderedText).join('') : node.textContent;
}

/** The introduction's goal area, while the goal is shown. */
function goalArea(page: Page): FakeElement | undefined {
  return introduction(page).all().find((each) => each.has('goal'));
}

test("the page opens on its introduction above the diagram, the mission's title alone with the goal control beside it", () => {
  const page = loadPage();
  page.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
  const shown = page.root.all().find((each) => each.has('page')) as FakeElement;
  assert.deepStrictEqual(
    (shown.children as FakeElement[]).slice(0, 2).map((each) => each.className),
    ['introduction', 'workflow'],
    'the introduction stands first, directly above the workflow diagram',
  );
  const head = introduction(page).children[0] as FakeElement;
  assert.ok(head.has('introduction-head'));
  assert.deepStrictEqual(
    (head.children as FakeElement[]).map((each) => [each.tagName, each.textContent]),
    [
      ['h2', 'Alpha mission'],
      ['button', 'Show goal'],
    ],
    'the title and the control stand together on the head line',
  );
  assert.strictEqual(goalToggle(page).getAttribute('aria-expanded'), 'false');
  assert.strictEqual(goalArea(page), undefined, 'the goal is hidden by default');
  assert.ok(!texts(page).some((text) => text.includes('First part')), 'no part of the goal is drawn');
});

test('beneath the title stands, always, the directory a started mission holds and the one a defined mission will hold, in looks apart', () => {
  const page = loadPage();
  const read = { state: 'read', title: 'Alpha mission', goal: GOAL };
  page.send(pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), introduction: read, hold: 'Holds lib/' }));
  let hold = introduction(page).children[1] as FakeElement;
  assert.strictEqual(hold.tagName, 'p');
  assert.strictEqual(hold.textContent, 'Holds lib/');
  assert.ok(hold.has('hold') && hold.has('hold-started') && !hold.has('hold-defined'), hold.className);
  goalToggle(page).click();
  assert.strictEqual((introduction(page).children[1] as FakeElement).textContent, 'Holds lib/', 'the line stays while the goal is shown');
  assert.ok((introduction(page).children[2] as FakeElement).has('goal'), 'the goal stands beneath the line');
  goalToggle(page).click();
  page.send(
    pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), state: 'defined', introduction: read, hold: 'Will hold lib/ once started' }),
  );
  hold = introduction(page).children[1] as FakeElement;
  assert.strictEqual(hold.textContent, 'Will hold lib/ once started');
  assert.ok(hold.has('hold') && hold.has('hold-defined') && !hold.has('hold-started'), hold.className);
  assert.strictEqual((introduction(page).children[0] as FakeElement).className, 'introduction-head');
});

test('the control shows the whole goal beneath the title, drawn by the text renderer, and hides it again', () => {
  const page = loadPage();
  page.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
  goalToggle(page).click();
  assert.strictEqual(goalToggle(page).textContent, 'Hide goal');
  assert.strictEqual(goalToggle(page).getAttribute('aria-expanded'), 'true');
  const area = goalArea(page);
  assert.ok(area !== undefined, 'the goal is shown');
  assert.strictEqual(introduction(page).children[1], area, 'the goal stands beneath the head line');
  const [paragraph, list] = area.children as FakeElement[];
  assert.strictEqual(area.children.length, 2);
  assert.strictEqual(paragraph.tagName, 'p');
  assert.deepStrictEqual(
    paragraph.children.map((child) => (child instanceof FakeElement ? [child.tagName, child.textContent] : ['text', child.textContent])),
    [
      ['text', 'Ship the '],
      ['code', 'alpha'],
      ['text', ' page.'],
    ],
  );
  assert.strictEqual(list.tagName, 'ul');
  assert.deepStrictEqual(list.children.map(renderedText), ['First part', 'Second part']);
  goalToggle(page).click();
  assert.strictEqual(goalToggle(page).textContent, 'Show goal');
  assert.strictEqual(goalToggle(page).getAttribute('aria-expanded'), 'false');
  assert.strictEqual(goalArea(page), undefined, 'the goal is hidden again');
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }], 'the control posts nothing to the extension');
});

test('the control is drawn whatever the length of the goal, the whole of a long one shown with no clamp', () => {
  const long = Array.from({ length: 40 }, (_, index) => `Paragraph ${index + 1} of the goal.`).join('\n\n');
  for (const goal of ['Short.', long]) {
    const page = loadPage();
    page.send(introductionPage({ state: 'read', title: 'Alpha mission', goal }));
    assert.strictEqual(goalToggle(page).textContent, 'Show goal');
    goalToggle(page).click();
    const area = goalArea(page) as FakeElement;
    assert.strictEqual(area.children.length, goal === long ? 40 : 1, 'every paragraph of the goal is drawn');
    assert.strictEqual(area.className, 'goal', 'with no clamping class');
  }
  const rules = stylesheetRules().filter((rule) => rule.selectors.some((selector) => selector.startsWith('.introduction')));
  assert.ok(rules.length > 0);
  for (const rule of rules) {
    for (const property of ['max-height', 'height', 'overflow', 'overflow-y', '-webkit-line-clamp', 'line-clamp']) {
      assert.ok(!rule.declarations.has(property), `${rule.selectors.join(', ')} sets no ${property}`);
    }
  }
});

test('a shown goal stays shown through every redraw while the page stays shown', () => {
  const page = loadPage();
  page.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
  goalToggle(page).click();
  page.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: 'A revised goal.' }));
  assert.strictEqual(goalToggle(page).textContent, 'Hide goal');
  assert.deepStrictEqual(goalArea(page)?.children.map(renderedText), ['A revised goal.'], 'the redrawn goal is the one posted last');
  page.send({ type: 'running', missions: [ALPHA] });
  assert.strictEqual(goalToggle(page).textContent, 'Hide goal');
  assert.strictEqual(goalToggle(page).disabled, false, 'the control stays enabled while a chain runs');
});

test('a shown goal is kept through a re-created page and after the failure state or the notice, and is hidden in a window opened afresh', () => {
  const first = loadPage();
  first.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
  goalToggle(first).click();
  const again = recreated(first);
  again.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
  assert.ok(goalArea(again) !== undefined, 'a page re-created shows the goal again');
  goalToggle(again).click();
  const hidden = recreated(again);
  hidden.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
  assert.strictEqual(goalArea(hidden), undefined, 'and hides it again once it was hidden');
  const afresh = loadPage();
  afresh.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
  assert.strictEqual(goalArea(afresh), undefined, 'a window opened afresh opens with the goal hidden');

  for (const between of [{ type: 'liveFailure', cause: 'Error: no' }, { type: 'notLive', path: ALPHA }]) {
    const page = loadPage();
    page.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
    goalToggle(page).click();
    page.send(between);
    page.send(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }));
    assert.ok(goalArea(page) !== undefined, `the goal is still shown after ${between.type}`);
    assert.strictEqual(goalToggle(page).textContent, 'Hide goal');
  }
});

test("the introduction falls back to the live title, and draws a missing goal's line or the requirements file's notice in the goal's place", () => {
  const page = loadPage();
  page.send(pageOf(mission(ALPHA, 'Alpha')));
  assert.strictEqual((introduction(page).all().find((each) => each.tagName === 'h2') as FakeElement).textContent, 'Alpha', 'no introduction posted: the live title');
  goalToggle(page).click();
  assert.deepStrictEqual(goalArea(page)?.children.map((child) => child.textContent), ['requirements.md holds no goal.']);

  page.send(introductionPage({ state: 'read', goal: '' }));
  assert.strictEqual((introduction(page).all().find((each) => each.tagName === 'h2') as FakeElement).textContent, 'Alpha', 'no title read: the live title');
  assert.deepStrictEqual(goalArea(page)?.children.map((child) => child.textContent), ['requirements.md holds no goal.']);

  page.send(introductionPage({ state: 'failed', notice: { file: `${ALPHA}requirements.md`, reason: 'missing' } }));
  assert.strictEqual((introduction(page).all().find((each) => each.tagName === 'h2') as FakeElement).textContent, 'Alpha');
  assert.strictEqual(goalToggle(page).textContent, 'Hide goal');
  const notice = (goalArea(page) as FakeElement).all().find((each) => each.has('notice'));
  assert.ok(notice !== undefined, "the requirements file's notice stands in the goal's place");
  assert.deepStrictEqual(notice.all().filter((each) => each.tagName === 'p').map((each) => each.textContent), [`${ALPHA}requirements.md is missing.`]);
});

test("the title row draws Open idea after Show goal only on a mission whose idea is posted, its click posting the page's mission, enabled while a run goes", () => {
  const posted = (idea?: string, running: string[] = []) => ({
    ...(pageOf({ ...(mission(ALPHA, 'Alpha') as Record<string, unknown>), introduction: { state: 'read', title: 'Alpha mission', goal: GOAL }, ...(idea === undefined ? {} : { idea }) }, running) as Record<string, unknown>),
    discord: 'up',
  });
  const head = (page: Page): string[] => ((introduction(page).children[0] as FakeElement).children as FakeElement[]).map(renderedText);
  const drawn = (page: Page): FakeElement[] => page.root.all().filter((each) => each.tagName === 'button' && each.textContent === 'Open idea');
  const page = loadPage();
  page.send(posted());
  assert.deepStrictEqual(head(page), ['Alpha mission', 'Show goal', 'Connected to Discord']);
  assert.deepStrictEqual(drawn(page), [], 'a mission with no idea found draws no control');

  page.send(posted('ideas/alpha/'));
  assert.deepStrictEqual(head(page), ['Alpha mission', 'Show goal', 'Open idea', 'Connected to Discord']);
  assert.strictEqual(drawn(page).length, 1, 'it stands in the title row alone, the Actions list gaining no row');
  assert.match(drawn(page)[0].title, /idea this mission was promoted from/);
  drawn(page)[0].click();
  assert.deepStrictEqual(page.posted[page.posted.length - 1], { type: 'openIdea', mission: ALPHA });

  page.send({ type: 'running', missions: [ALPHA] });
  assert.strictEqual(drawn(page)[0].disabled, false, 'the control stays enabled');
  page.send(posted('ideas/alpha/', [ALPHA]));
  assert.strictEqual(drawn(page)[0].disabled, false, 'also on a page posted while the run goes');
  const before = page.posted.length;
  drawn(page)[0].click();
  assert.deepStrictEqual(page.posted.slice(before), [{ type: 'openIdea', mission: ALPHA }]);

  page.send(posted());
  assert.deepStrictEqual(drawn(page), [], 'it leaves once the idea is no longer found');
});

/** The title row's Discord connection mark, or undefined while none is drawn. */
function discordMark(page: Page): FakeElement | undefined {
  const head = introduction(page).children[0] as FakeElement;
  const found = (head.children as FakeElement[]).filter((each) => each.has('discord-mark'));
  assert.ok(found.length <= 1, 'the title row holds at most one mark');
  return found[0];
}

/** The words of each state of the bridge the mark draws, a down state's naming its cause. */
const DISCORD_WORDS: Record<string, string> = {
  up: 'Connected to Discord',
  reconnecting: 'Discord: reconnecting',
  refused: 'Discord refused the connection: see Settings › Discord',
};

test("the title row draws the Discord mark after the goal control in each of the bridge's states, and nothing for a project never connected", () => {
  for (const state of [undefined, 'up', 'reconnecting', 'refused']) {
    const page = loadPage();
    const message = introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }) as Record<string, unknown>;
    page.send(state === undefined ? message : { ...message, discord: state });
    const head = introduction(page).children[0] as FakeElement;
    const drawn = (head.children as FakeElement[]).map((each) => [each.tagName, renderedText(each)]);
    if (state === undefined) {
      assert.deepStrictEqual(drawn, [['h2', 'Alpha mission'], ['button', 'Show goal']], 'a project never connected draws its title row as today');
      continue;
    }
    assert.deepStrictEqual(drawn, [['h2', 'Alpha mission'], ['button', 'Show goal'], ['span', DISCORD_WORDS[state]]], `the ${state} mark stands after Show goal`);
    const mark = discordMark(page) as FakeElement;
    assert.ok(mark.has(`discord-${state}`), mark.className);
    assert.strictEqual(mark.getAttribute('role'), 'status', 'a change of the mark is announced');
    assert.ok(mark.title.length > 0, 'its hover text says what it means');
    assert.deepStrictEqual(mark.all().slice(1).map((each) => each.className), ['discord-tag'], 'words in one muted tag, with no icon');
    assert.ok(!mark.all().some((each) => /codicon/.test(each.className)), 'no icon font is needed');
  }
  const refused = loadPage();
  refused.send({ ...(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }) as Record<string, unknown>), discord: 'refused' });
  assert.match(renderedText(discordMark(refused) as FakeElement), /Settings › Discord/, "a refused connection's line points to the Settings window's Discord section");
  assert.match((discordMark(refused) as FakeElement).title, /Settings window's Discord section/);
});

test('each posted state of the bridge is drawn, reworded, and taken away in place, the mark alone replaced and nothing else on the page redrawn', () => {
  const page = loadPage();
  page.send({ ...(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }) as Record<string, unknown>), hold: 'Holds lib/' });
  goalToggle(page).click();
  goalToggle(page).focus();
  const before = page.root.all();
  const kept = (): FakeElement[] => page.root.all().filter((each) => !each.has('discord-mark') && !each.has('discord-tag'));
  for (const state of ['up', 'reconnecting', 'refused', 'up', undefined, 'reconnecting', undefined]) {
    page.send(state === undefined ? { type: 'discord' } : { type: 'discord', state });
    const now = kept();
    assert.ok(now.length === before.length && now.every((node, index) => node === before[index]), `every other node of the page stands as it was, in order, after ${state ?? 'none'}`);
    const mark = discordMark(page);
    assert.strictEqual(mark === undefined ? undefined : renderedText(mark), state === undefined ? undefined : DISCORD_WORDS[state]);
    const head = introduction(page).children[0] as FakeElement;
    assert.strictEqual(head.children.length, state === undefined ? 2 : 3, 'the mark stands last in the title row, once');
    assert.strictEqual(goalToggle(page).focused, true, 'the goal control keeps the focus');
    assert.strictEqual(goalToggle(page).textContent, 'Hide goal', 'the goal stays shown');
  }
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }], 'the mark posts nothing to the extension');
});

test('a state posted while the page shows no mission page draws nothing, and the next page draws the state it carries', () => {
  for (const between of [{ type: 'liveFailure', cause: 'Error: no' }, { type: 'notLive', path: ALPHA }]) {
    const page = loadPage();
    page.send({ ...(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }) as Record<string, unknown>), discord: 'up' });
    page.send(between);
    const shown = page.root.all();
    page.send({ type: 'discord', state: 'refused' });
    const now = page.root.all();
    assert.ok(now.length === shown.length && now.every((node, index) => node === shown[index]), `nothing is drawn over ${between.type}`);
    page.send({ ...(introductionPage({ state: 'read', title: 'Alpha mission', goal: GOAL }) as Record<string, unknown>), discord: 'refused' });
    assert.strictEqual(renderedText(discordMark(page) as FakeElement), DISCORD_WORDS.refused);
    page.send({ type: 'discord' });
    assert.strictEqual(discordMark(page), undefined);
  }
  const fresh = loadPage();
  fresh.send({ type: 'discord', state: 'up' });
  assert.deepStrictEqual(fresh.root.children, [], 'a page not drawn yet draws nothing for a state');
});

test('the mark takes no width of its own in the title row and is clipped to one line, so it wraps and moves nothing else', () => {
  const rule = stylesheetRules().find((each) => each.selectors.includes('.discord-mark'));
  assert.ok(rule !== undefined, 'the stylesheet draws the mark');
  assert.strictEqual(rule.declarations.get('flex'), '1 1 0', 'a zero basis, growing only into the room left');
  assert.strictEqual(rule.declarations.get('min-width'), '0');
  assert.strictEqual(rule.declarations.get('margin-left'), '-0.8em', "its margin takes back the row's gap");
  assert.strictEqual(rule.declarations.get('text-indent'), '0.8em');
  assert.strictEqual(rule.declarations.get('white-space'), 'nowrap');
  assert.strictEqual(rule.declarations.get('overflow'), 'hidden');
  assert.strictEqual(rule.declarations.get('text-overflow'), 'ellipsis');
  const head = stylesheetRules().find((each) => each.selectors.includes('.introduction-head'));
  assert.strictEqual(head?.declarations.get('gap'), '0.8em', "the gap the mark's margin takes back");
  for (const each of stylesheetRules().filter((one) => one.selectors.some((selector) => selector.includes('discord')))) {
    assert.ok(![...each.declarations.keys()].some((property) => property === 'font-family'), 'no icon font is loaded for the mark');
  }
});

test('the workflow diagram carries a heading of its own above its blocks', () => {
  const page = diagramPage({ step: 'derive' });
  const section = page.root.all().find((each) => each.has('workflow')) as FakeElement;
  const [heading, flow] = section.children as FakeElement[];
  assert.deepStrictEqual([heading.tagName, heading.textContent], ['h3', 'Workflow']);
  assert.ok(flow.has('flow'), 'the line of blocks follows the heading');
  assert.strictEqual(section.getAttribute('aria-label'), 'Workflow');
});

/** The time a task's heading shows beside its title, none when it shows none. */
function headingTime(item: FakeElement): string | undefined {
  const heading = item.children[0] as FakeElement;
  assert.strictEqual(heading.tagName, 'h4');
  const times = heading.children.filter((each): each is FakeElement => each instanceof FakeElement && each.has('task-time'));
  assert.ok(times.length <= 1, 'a heading shows at most one time');
  return times[0]?.textContent;
}

test("each completed task posted with the time its commit records shows it beside its title in the task run's form, the bar drawn as before, and one posted none shows no time", () => {
  const page = loadPage();
  page.send(
    completedPage({
      state: 'read',
      tasks: [
        { hash: 'abc1234', date: '2026-11-27', mission: ALPHA, title: 'Timed Task', bar: '- The `timed` criterion', duration: 754 },
        { hash: 'bcd2345', date: '2026-11-26', mission: ALPHA, title: 'Untimed Task', bar: '- A criterion' },
        { hash: 'cde3456', date: '2026-11-25', mission: ALPHA, title: 'Quick Task', bar: '', duration: 34 },
        { hash: 'def4567', date: '2026-11-24', mission: ALPHA, title: 'Long Task', bar: '', duration: 3723 },
        { hash: 'ef05678', date: '2026-11-23', mission: ALPHA, title: 'Odd Task', bar: '', duration: -5 },
      ],
    }),
  );
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  const items = (completedPart(page).children[1] as FakeElement).children as FakeElement[];
  assert.deepStrictEqual(
    items.map((item) => [(item.children[0] as FakeElement).textContent, headingTime(item)]),
    [
      ['Timed Task', '12m 34s'],
      ['Untimed Task', undefined],
      ['Quick Task', '34s'],
      ['Long Task', '1h 2m 3s'],
      ['Odd Task', undefined],
    ],
  );
  assert.deepStrictEqual(
    (items[0].children as FakeElement[]).map((each) => [each.tagName, each.className]),
    [
      ['h4', 'task-title'],
      ['p', 'task-commit'],
      ['div', 'task-bar'],
    ],
    'the time stands in the heading, the commit link and the bar beneath it as before',
  );
  assert.strictEqual(page.intervals(), 0, 'a completed task needs no ticking');
  assert.ok(!page.root.all().some((each) => each.has('task-timer')), 'no completed task draws a live timer');
});

/** Alpha's page with two remaining tasks and the completed tasks `COMPLETED`, the task in flight `inFlight` posted, left out when undefined. */
function inFlightPage(inFlight: unknown, running: string[] = [ALPHA]): unknown {
  return pageOf(
    {
      ...(mission(ALPHA, 'Alpha') as Record<string, unknown>),
      tasks: { state: 'read', remaining: [{ title: 'First Task', brief: 'Build the first part.' }, { title: 'Second Task', brief: 'Build the second part.' }] },
      completed: COMPLETED,
      ...(inFlight === undefined ? {} : { inFlight }),
    },
    running,
  );
}

test('the remaining task posted in flight shows a live timer beside its title, ticking each second from the moment the run reached it, every other task none, and the timer is gone once a page posting none is drawn', () => {
  let now = 1764251405_000;
  const page = loadScript('page.js', undefined, { now: () => now });
  page.send(inFlightPage({ title: 'Second Task', started: 1764251405 - 754 }));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  assert.deepStrictEqual(
    remainingItems(page).map((item) => [(item.children[0] as FakeElement).textContent, headingTime(item)]),
    [
      ['First Task', undefined],
      ['Second Task', '12m 34s'],
    ],
    'only the task in flight shows a time',
  );
  const timers = page.root.all().filter((each) => each.has('task-timer'));
  assert.strictEqual(timers.length, 1, 'one live timer, and none on the completed tasks');
  assert.strictEqual(page.intervals(), 1, 'one interval ticks it');
  now += 1000;
  page.tick();
  assert.strictEqual(timers[0].textContent, '12m 35s', 'a second later it shows a second more');
  now += 25 * 1000;
  page.tick();
  assert.strictEqual(timers[0].textContent, '13m 0s');
  page.send(inFlightPage({ title: 'Second Task', started: 1764251405 }));
  assert.strictEqual(page.intervals(), 1, 'a redraw keeps one interval, never a second');
  page.send(inFlightPage(undefined, []));
  assert.deepStrictEqual(
    remainingItems(page).map((item) => headingTime(item)),
    [undefined, undefined],
    "the run's end, a page posting no task in flight, draws no timer",
  );
  assert.strictEqual(page.intervals(), 0, 'and stops the ticking');
});

test('a task in flight not among the remaining tasks or with a moment not in form draws no timer, and the timer goes with the Tasks pane', () => {
  for (const inFlight of [{ title: 'Gone Task', started: 100 }, { title: 'First Task', started: -1 }, { title: 'First Task', started: 1.5 }, { title: 'First Task' }]) {
    const page = loadPage();
    page.send(inFlightPage(inFlight));
    paneHeader(page, 'tasks').click();
    assert.ok(!page.root.all().some((each) => each.has('task-timer')), `${JSON.stringify(inFlight)} draws no timer`);
    assert.strictEqual(page.intervals(), 0);
  }
  const page = loadScript('page.js', undefined, { now: () => 1000_000 });
  page.send(inFlightPage({ title: 'First Task', started: 1000 + 5 }));
  paneHeader(page, 'tasks').click();
  assert.strictEqual(headingTime(remainingItems(page)[0]), '0s', 'a moment the page clock has not reached shows no time below zero');
  paneHeader(page, 'questions').click();
  assert.strictEqual(page.intervals(), 0, 'the Open questions pane draws no timer and nothing ticks');
  page.send({ type: 'liveFailure', cause: 'boom' });
  assert.strictEqual(page.intervals(), 0);
});

test("a task's time carries its stylesheet rule", () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  assert.ok(selectors.includes('.task-title .task-time'), 'the stylesheet holds .task-title .task-time');
});

/** Alpha's page holding `remaining` remaining tasks, the completed tasks `completed` posted, left out when undefined, and the task in flight `inFlight`, left out when undefined. */
function progressPage(remaining: number, completed: unknown, inFlight?: unknown): unknown {
  return pageOf(
    {
      ...(mission(ALPHA, 'Alpha') as Record<string, unknown>),
      tasks: { state: 'read', remaining: Array.from({ length: remaining }, (_, index) => ({ title: `Task ${index + 1}`, brief: '' })) },
      ...(completed === undefined ? {} : { completed }),
      ...(inFlight === undefined ? {} : { inFlight }),
    },
    inFlight === undefined ? [] : [ALPHA],
  );
}

/** The completed tasks read, one per entry of `durations`, each posted with that time or, when undefined, with none. */
function completedOf(durations: (number | undefined)[]): unknown {
  return {
    state: 'read',
    tasks: durations.map((duration, index) => ({
      hash: `abc${index}`,
      date: '2026-11-30',
      mission: ALPHA,
      title: `Done ${index + 1}`,
      bar: '',
      ...(duration === undefined ? {} : { duration }),
    })),
  };
}

/** The text of the progress summary the Tasks pane opens on, or undefined when it draws none. */
function progressLine(page: Page): string | undefined {
  const found = tasksPane(page).children.filter((each): each is FakeElement => each instanceof FakeElement && each.has('task-progress'));
  assert.ok(found.length <= 1, 'the pane draws at most one summary');
  if (found.length === 1) {
    assert.strictEqual(tasksPane(page).children[0], found[0], 'the summary opens the pane');
  }
  return found[0]?.textContent;
}

test('the Tasks pane opens on the progress summary, the timed completed tasks summed and the untimed counted, the time and the count dropped as none or all are timed, and it follows every page posted', () => {
  const page = loadPage();
  page.send(progressPage(8, completedOf([3600, undefined, 2520])));
  paneHeader(page, 'tasks').click();
  for (const [remaining, completed, expected, why] of [
    [8, completedOf([3600, undefined, 2520]), '3 of 11 done · 1h 42m 0s spent · 1 untimed', 'some timed: the sum of the timed and the count of the untimed'],
    [3, completedOf([3600, undefined, undefined, 2520, -5]), '5 of 8 done · 1h 42m 0s spent · 3 untimed', 'a time not in form counts as untimed'],
    [1, completedOf([754, 34]), '2 of 3 done · 13m 8s spent', 'every completed task timed: the count is dropped'],
    [2, completedOf([undefined, -5]), '2 of 4 done', 'none timed: the time and the count are both dropped'],
    [3, completedOf([]), '0 of 3 done', 'none completed: the time and the count are both dropped'],
    [3, undefined, '0 of 3 done', 'no completed tasks posted counts none'],
    [0, completedOf([60]), '1 of 1 done · 1m 0s spent', 'no task remaining'],
    [0, completedOf([]), '0 of 0 done', 'no task at all'],
  ] as [number, unknown, string, string][]) {
    page.send(progressPage(remaining, completed));
    assert.strictEqual(progressLine(page), expected, why);
  }
  completedToggle(page).click();
  assert.strictEqual(progressLine(page), '0 of 0 done', 'showing the completed tasks leaves the summary as it stands');
});

test('the Tasks pane draws no progress summary while the remaining or the completed tasks could not be read', () => {
  const page = loadPage();
  page.send(progressPage(2, { state: 'failed', cause: 'fatal: not a git repository' }));
  paneHeader(page, 'tasks').click();
  assert.strictEqual(progressLine(page), undefined, 'the completed tasks unread');
  page.send(
    pageOf({
      ...(mission(ALPHA, 'Alpha') as Record<string, unknown>),
      tasks: { state: 'failed', notice: { file: 'lib/mission_alpha/TASKS_TODO.md', reason: 'missing' } },
      completed: completedOf([60]),
    }),
  );
  assert.strictEqual(progressLine(page), undefined, 'the remaining tasks unread');
  page.send(progressPage(2, completedOf([60])));
  assert.strictEqual(progressLine(page), '1 of 3 done · 1m 0s spent', 'drawn again once both are read');
});

/** The titles of the Remaining tasks rows drawn highlighted as the task in flight. */
function highlightedRows(page: Page): string[] {
  return remainingItems(page)
    .filter((item) => item.has('in-flight'))
    .map((item) => {
      assert.strictEqual(item.getAttribute('aria-current'), 'step', 'the highlighted row is marked as the current one');
      return (item.children[0] as FakeElement).textContent;
    });
}

test('the remaining task posted in flight is highlighted as a row beside its timer, every other row and every completed task not, and the highlight goes once a page posting none is drawn', () => {
  const page = loadScript('page.js', undefined, { now: () => 1764251405_000 });
  page.send(inFlightPage({ title: 'Second Task', started: 1764251405 - 754 }));
  paneHeader(page, 'tasks').click();
  completedToggle(page).click();
  assert.deepStrictEqual(highlightedRows(page), ['Second Task']);
  const highlighted = remainingItems(page).find((item) => item.has('in-flight')) as FakeElement;
  assert.strictEqual(highlighted.className, 'task in-flight');
  assert.strictEqual(headingTime(highlighted), '12m 34s', 'the highlighted row keeps its timer');
  for (const item of remainingItems(page).filter((each) => !each.has('in-flight'))) {
    assert.strictEqual(item.getAttribute('aria-current'), undefined, 'no other row is marked current');
  }
  assert.ok(!completedPart(page).all().some((each) => each.has('in-flight')), 'no completed task is highlighted');
  page.send(inFlightPage(undefined, []));
  assert.deepStrictEqual(highlightedRows(page), [], "the run's end, a page posting no task in flight, highlights no row");
  for (const inFlight of [{ title: 'Gone Task', started: 100 }, { title: 'First Task', started: -1 }, { title: 'First Task' }]) {
    page.send(inFlightPage(inFlight));
    assert.deepStrictEqual(highlightedRows(page), [], `${JSON.stringify(inFlight)} highlights no row, as it draws no timer`);
  }
});

test('the progress summary and the highlighted row carry their stylesheet rules', () => {
  const selectors = stylesheetRules().flatMap((rule) => rule.selectors);
  assert.ok(selectors.includes('.task-progress'), 'the stylesheet holds .task-progress');
  assert.ok(selectors.includes('.task-list .task.in-flight'), 'the stylesheet holds .task-list .task.in-flight');
});

test("every shipped chain and the task run show their variant's own name beneath their button, in their dropdown, and in the running headline", () => {
  const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');
  const shipped = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const started = 1764251405;
  const drawn = new Map<string, string>();
  for (const step of WORKFLOW_STEPS) {
    const recipes = pageRecipes(stageRecipes(shipped, step), ['path']);
    for (const { name } of recipes) {
      const page = loadScript('page.js', undefined, { now: () => started * 1000 });
      page.send(pageOf(mission(ALPHA, 'Alpha', { step, recipes: { state: 'read', recipes } })));
      const parts = recipeParts(named(page, name));
      assert.strictEqual(parts.length, 2, `${name} reads its name and its variant's, with no mark`);
      const entry = recipeEntries(page).find((each) => shownName(each.shown) === name);
      assert.deepStrictEqual(options(entry?.dropdown as FakeElement), [[`${parts[1]} (default)`, '0', true]], `the dropdown of ${name} lists that name alone, marked as the default`);
      named(page, name).click();
      const clicked = page.posted[page.posted.length - 1] as { type: string; recipe: string; variant: string };
      assert.deepStrictEqual(clicked, { type: 'runRecipe', mission: ALPHA, recipe: name, variant: parts[1] });
      const run = { mission: ALPHA, recipe: clicked.recipe, variant: clicked.variant, started };
      page.send({ ...(pageOf(mission(ALPHA, 'Alpha', { step, recipes: { state: 'read', recipes } }), [ALPHA]) as Record<string, unknown>), runs: [run] });
      assert.deepStrictEqual(headlineParts(statusArea(page).headline).slice(0, 3), ['Running', name, parts[1]], `the running headline names the variant of ${name}`);
      drawn.set(name, parts[1]);
    }
  }
  assert.deepStrictEqual(Object.fromEntries(drawn), {
    'Review requirements': 'starting state, review, alternatives, picks',
    'Approve picks and review again': 'answer, review, alternatives, picks',
    'Derive tasks': 'answer, derive',
    'Derive and complete tasks': 'answer, derive, assign, complete',
    'Complete tasks': 'per-task assignment',
    'Finish mission': 'opus high',
  });
});
