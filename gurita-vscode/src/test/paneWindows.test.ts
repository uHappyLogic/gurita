import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BUTTON_SHIPPED_TEXT, closeListeners, closeWindow, context, created, documentWatcher, git, openWindow, packaged, pageAfter, pane, panels, posted, project, runs, send, sendFrom, SHIPPED_TEXT, StubPanel, StubTerminal, StubThemeColor, StubThemeIcon, StubWatcher, typedValues, watchers, windowOf, windowPosted, workspace, workspaceState } from './paneEditor';
import { COLOURS_KEY, storedColours } from '../colours';
import { ICONS_KEY, storedIcons } from '../icons';
import { GIT_WATCHED_PATTERN, WATCHED_PATTERN } from '../refresh';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the mission
// windows themselves: what each is posted, how its tab is titled, which open by themselves, and the
// live read and the watchers behind them.

/** Two missions of the windows test, the second of which stops being live and comes back. */
const ZETA = 'pkg/mission_zeta/';
const ZETA_TWO = 'mission_zeta_two/';

test("each open mission window is posted its own mission's page from the session's one read, the failure state while the read fails, and the notice while its mission is not live, its page again once it is", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(ZETA, ZETA_TWO);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Refreshes and returns the next message of each window, by mission. */
    const refreshed = async (types: Record<string, string>): Promise<Record<string, Record<string, unknown>>> => {
      const from = Object.fromEntries(Object.keys(types).map((mission) => [mission, openWindow(mission).posts.length]));
      send({ type: 'refresh' });
      const answers: Record<string, Record<string, unknown>> = {};
      for (const [mission, type] of Object.entries(types)) {
        answers[mission] = await windowPosted(mission, type, from[mission]);
      }
      return answers;
    };

    const count = panels.length;
    const [zeta, two] = [openWindow(ZETA), openWindow(ZETA_TWO)];
    assert.strictEqual(panels.length, count + 2, 'each mission gets a window of its own');
    assert.deepStrictEqual([zeta.viewType, two.viewType], [pane.MISSION_VIEW_TYPE, pane.MISSION_VIEW_TYPE]);
    assert.match(zeta.html, /page\.js/, "each window loads the mission page's script");
    assert.match(zeta.html, /<script [^>]*text\.js[^>]*><\/script>\n<script [^>]*page\.js/, 'the text renderer loaded directly ahead of it');
    let answers = await refreshed({ [ZETA]: 'page', [ZETA_TWO]: 'page' });
    assert.strictEqual((answers[ZETA].mission as { path: string }).path, ZETA, 'each window is posted its own mission alone');
    assert.strictEqual((answers[ZETA_TWO].mission as { path: string }).path, ZETA_TWO);
    assert.ok(!('missions' in answers[ZETA]), 'and no other mission beside it');
    const reveals = zeta.reveals;
    assert.strictEqual(openWindow(ZETA), zeta, 'a second opening reveals the open window');
    assert.strictEqual(zeta.reveals, reveals + 1);
    assert.strictEqual(panels.length, count + 2, 'and creates none');
    assert.deepStrictEqual(pane.openMissionWindows().filter((mission) => [ZETA, ZETA_TWO].includes(mission)), [ZETA, ZETA_TWO]);

    // A window opened afresh draws from the session's read, reading nothing of its own.
    closeWindow(ZETA_TWO);
    fs.writeFileSync(path.join(root, ZETA_TWO, 'TASKS_TODO.md'), '# TASKS TODO\n\n## Unread task\n\nA brief.\n\n---\n');
    const reopened = openWindow(ZETA_TWO);
    assert.notStrictEqual(reopened, two, 'a closed window is opened afresh');
    assert.deepStrictEqual(
      ((reopened.posts.find((message) => message.type === 'page')?.mission as { tasks: { remaining: { title: string }[] } }).tasks.remaining.map((each) => each.title)),
      [],
      "its ready message is answered from the session's read",
    );

    // While the live read fails, every window is posted the failure state, and no click starts anything.
    workspace.folders = undefined;
    answers = await refreshed({ [ZETA]: 'liveFailure', [ZETA_TWO]: 'liveFailure' });
    assert.deepStrictEqual(answers[ZETA], { type: 'liveFailure', cause: 'No folder is open in this window.' });
    assert.deepStrictEqual(answers[ZETA_TWO], { type: 'liveFailure', cause: 'No folder is open in this window.' });
    let started = created.length;
    send({ type: 'runRecipe', mission: ZETA, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.strictEqual(created.length, started, 'a click against a failed read starts nothing');
    let from = zeta.posts.length;
    send({ type: 'ready', mission: ZETA });
    assert.deepStrictEqual(zeta.posts.slice(from), [{ type: 'liveFailure', cause: 'No folder is open in this window.' }], 'a ready message is answered with the failure state too');
    workspace.folders = [{ uri: { fsPath: root } }];
    answers = await refreshed({ [ZETA]: 'page', [ZETA_TWO]: 'page' });
    assert.strictEqual((answers[ZETA].mission as { path: string }).path, ZETA, 'each window draws its page again on the next read that succeeds');

    // A mission no longer live: its window stays open with the notice, the other window keeps its page.
    fs.rmSync(path.join(root, ZETA_TWO), { recursive: true });
    answers = await refreshed({ [ZETA]: 'page', [ZETA_TWO]: 'notLive' });
    assert.deepStrictEqual(answers[ZETA_TWO], { type: 'notLive', path: ZETA_TWO });
    assert.ok(pane.openMissionWindows().includes(ZETA_TWO), 'the window stays open');
    started = created.length;
    send({ type: 'runRecipe', mission: ZETA_TWO, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.strictEqual(created.length, started, 'a click reaching the notice starts nothing');
    from = reopened.posts.length;
    send({ type: 'ready', mission: ZETA_TWO });
    assert.deepStrictEqual(reopened.posts.slice(from), [{ type: 'notLive', path: ZETA_TWO }]);
    execFileSync('git', ['checkout', '--', ZETA_TWO], { cwd: root, stdio: 'ignore' });
    answers = await refreshed({ [ZETA_TWO]: 'page' });
    assert.strictEqual((answers[ZETA_TWO].mission as { path: string }).path, ZETA_TWO, 'listed again, the window draws its page again');
    send({ type: 'runRecipe', mission: ZETA_TWO, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.deepStrictEqual(created.slice(started).map((terminal) => terminal.name), [`Gurita: Review requirements (${ZETA_TWO})`], 'and its clicks run again');

    // A click a window posts naming another mission starts nothing.
    started = created.length;
    sendFrom(ZETA, { type: 'runRecipe', mission: ZETA_TWO, recipe: 'Mixed review', variant: 'default' });
    assert.strictEqual(created.length, started);
    send({ type: 'runRecipe', mission: ZETA, recipe: 'Mixed review', variant: 'default' });
    assert.deepStrictEqual(created.slice(started).map((terminal) => terminal.name), [`Gurita: Mixed review (${ZETA})`]);

    // A run's start and end post the running missions to every open window.
    from = zeta.posts.length;
    const twoFrom = reopened.posts.length;
    pane.postRunning();
    assert.deepStrictEqual(zeta.posts.slice(from).map((message) => message.type), ['running']);
    assert.deepStrictEqual(reopened.posts.slice(twoFrom).map((message) => message.type), ['running']);
  } finally {
    process.env.HOME = home;
  }
});

/** Three missions of the tab-title test: two in different scopes that come to share a title, and one whose title no other carries. */
const CHI = 'lib/mission_chi/';
const CHI_ROOT = 'mission_chi/';
const PSI = 'app/mission_psi/';

test("a mission window's tab is titled with its mission's title alone, every colliding tab gaining its scope while another live mission shares the title, re-titled on every live re-read, and carries one fixed codicon", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(CHI, CHI_ROOT, PSI);
    /** Gives the mission at `mission` the title `title` in its `requirements.md`. */
    const retitle = (mission: string, title: string): void => {
      fs.writeFileSync(path.join(root, mission, 'requirements.md'), `# ${title}\n\n## Goal\n\nA goal.\n`);
    };
    retitle(CHI, 'Shared title');
    retitle(CHI_ROOT, 'Another title');
    retitle(PSI, 'Lone title');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Titles');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Refreshes and waits until every window among `missions` is posted its answer. */
    const refreshed = async (...missions: string[]): Promise<void> => {
      const from = missions.map((mission) => openWindow(mission).posts.length);
      send({ type: 'refresh' });
      for (const [index, mission] of missions.entries()) {
        await windowPosted(mission, fs.existsSync(path.join(root, mission)) ? 'page' : 'notLive', from[index]);
      }
    };
    const titles = (): string[] => [CHI, CHI_ROOT, PSI].map((mission) => (windowOf.get(mission) as StubPanel).title);

    // A lone title: each tab carries its mission's title alone.
    const psi = openWindow(PSI);
    await refreshed(PSI);
    assert.strictEqual(psi.title, 'Lone title');
    const [chi, chiRoot] = [openWindow(CHI), openWindow(CHI_ROOT)];
    assert.deepStrictEqual(titles(), ['Shared title', 'Another title', 'Lone title'], "a window opened afresh is titled from the session's read");
    for (const each of [chi, chiRoot, psi]) {
      assert.ok(each.iconPath instanceof StubThemeIcon, 'every mission tab carries a built-in codicon through a ThemeIcon');
    }

    // Each carries its mission's kept icon in its kept colour, the one opened before the first read included, and
    // follows an icon and a colour the next read finds changed.
    const icons = (): string[] => [chi, chiRoot, psi].map((each) => (each.iconPath as StubThemeIcon).id);
    const keptIcons = storedIcons(context.workspaceState).missions;
    assert.deepStrictEqual(icons(), [CHI, CHI_ROOT, PSI].map((mission) => keptIcons[mission]));
    assert.strictEqual(new Set(icons()).size, 3, 'three missions, three icons');
    const drawn = (): (string | undefined)[] => [chi, chiRoot, psi].map((each) => (each.iconPath as StubThemeIcon).color?.id);
    const kept = (): (string | undefined)[] => [CHI, CHI_ROOT, PSI].map((mission) => storedColours(context.workspaceState).missions[mission]);
    assert.deepStrictEqual(drawn(), kept());
    assert.strictEqual(new Set(drawn()).size, 3, 'three missions, three colours');
    assert.ok(chi.iconPath instanceof StubThemeIcon && chi.iconPath.color instanceof StubThemeColor, 'through a ThemeColor');
    workspaceState.set(COLOURS_KEY, { missions: { [CHI]: 'terminal.ansiCyan', [CHI_ROOT]: 'terminal.ansiBlue', [PSI]: 'terminal.ansiMagenta' }, ideas: {} });
    workspaceState.set(ICONS_KEY, { missions: { [CHI]: 'robot', [CHI_ROOT]: 'globe', [PSI]: 'gift' }, ideas: {} });
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.deepStrictEqual(icons(), ['robot', 'globe', 'gift']);
    assert.deepStrictEqual(drawn(), ['terminal.ansiCyan', 'terminal.ansiBlue', 'terminal.ansiMagenta']);

    // Two live missions sharing one title: both colliding tabs gain their scope, the lone one does not.
    retitle(CHI_ROOT, 'Shared title');
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.deepStrictEqual(titles(), ['Shared title — lib', 'Shared title — .', 'Lone title'], 'a re-read re-titles the colliding tabs');
    assert.strictEqual(pane.TAB_SCOPE_SEPARATOR, ' — ');

    // A re-read that ends the collision: the title alone again.
    retitle(CHI_ROOT, 'Another title');
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.deepStrictEqual(titles(), ['Shared title', 'Another title', 'Lone title'], 'the re-read ending the collision drops the scope');

    // The collision ended by a mission no longer live: the other tab drops its scope.
    retitle(CHI_ROOT, 'Shared title');
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.deepStrictEqual(titles(), ['Shared title — lib', 'Shared title — .', 'Lone title']);
    fs.rmSync(path.join(root, CHI_ROOT), { recursive: true });
    await refreshed(CHI, CHI_ROOT, PSI);
    assert.strictEqual(chi.title, 'Shared title', 'a mission that stops being live ends the collision');

    // A failed read re-titles nothing.
    workspace.folders = undefined;
    const from = chi.posts.length;
    send({ type: 'refresh' });
    await windowPosted(CHI, 'liveFailure', from);
    assert.strictEqual(chi.title, 'Shared title');
    workspace.folders = [{ uri: { fsPath: root } }];
  } finally {
    process.env.HOME = home;
  }
});

/** A mission whose task list and question document the watcher test changes. */
const OMEGA = 'pkg/mission_omega/';

test("the live read and its one watcher outlast every mission window, every debounced event re-read whatever is visible and shown in the next ready message's answer, which reads nothing afresh", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(OMEGA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; tasks: { remaining?: { title: string; brief: string }[] }; questions: { questions?: { id: string }[] } };
    const titles = (page: Page): string[] | undefined => page.tasks.remaining?.map((each) => each.title);
    const omegaAfter = async (message: unknown): Promise<Page> => {
      const page = (await pageAfter(message, OMEGA)) as unknown as Page;
      assert.strictEqual(page.path, OMEGA);
      return page;
    };
    const fire = (kind: keyof StubWatcher['listeners'], file: string) => {
      for (const listener of documentWatcher().listeners[kind]) {
        listener({ fsPath: path.join(root, OMEGA, file) });
      }
    };
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const livePosted = (from: number) => posted.slice(from).filter((message) => ['page', 'liveFailure', 'notLive'].includes((message as { type?: string }).type ?? ''));

    assert.deepStrictEqual(titles(await omegaAfter({ type: 'refresh' })), []);
    const watcher = documentWatcher();
    const count = watchers.filter((each) => each.pattern === WATCHED_PATTERN).length;
    assert.strictEqual(watcher.disposed, false);

    // A change no event reports is not shown: a ready message is answered from the current read.
    fs.writeFileSync(path.join(root, OMEGA, 'TASKS_TODO.md'), '# TASKS TODO\n\n## First task\n\nA brief.\n\n---\n');
    assert.deepStrictEqual(titles(await omegaAfter({ type: 'ready', mission: OMEGA })), [], 'a ready message reads nothing afresh');

    // Every mission window is closed: the watcher stays, and its event is re-read with no window to post to.
    for (const mission of [...windowOf.keys()]) {
      closeWindow(mission);
    }
    assert.deepStrictEqual(pane.openMissionWindows(), [], 'no mission window is open');
    assert.strictEqual(watcher.disposed, false, "the watcher survives the windows' disposal");
    assert.deepStrictEqual(
      [watcher.listeners.create.length, watcher.listeners.change.length, watcher.listeners.delete.length],
      [1, 1, 1],
      'its listeners stay registered',
    );
    let from = posted.length;
    fire('change', 'TASKS_TODO.md');
    await wait(1500);
    assert.deepStrictEqual(livePosted(from), [], 'nothing is posted while no window is open');
    assert.deepStrictEqual(titles(await omegaAfter({ type: 'ready', mission: OMEGA })), ['First task'], "the reopened window's ready message is answered with the re-read the event caused");
    assert.strictEqual(watchers.filter((each) => each.pattern === WATCHED_PATTERN).length, count, 'reopening a window creates no second watcher');

    // The window is hidden: an event is re-read all the same, and shown by the ready message the page posts when shown.
    const shownPane = openWindow(OMEGA);
    shownPane.visible = false;
    fs.writeFileSync(
      path.join(root, OMEGA, 'open_questions.xml'),
      '<open-questions>\n  <open-question id="Pane Layout">\n    <question>Which layout?</question>\n  </open-question>\n</open-questions>\n',
    );
    from = posted.length;
    fire('change', 'open_questions.xml');
    await wait(1500);
    assert.deepStrictEqual(livePosted(from), [], 'nothing is posted to a hidden window');
    shownPane.visible = true;
    const shown = await omegaAfter({ type: 'ready', mission: OMEGA });
    assert.deepStrictEqual(shown.questions.questions?.map((each) => each.id), ['Pane Layout'], 'an event during a hidden pane shows in its next ready answer');
    assert.deepStrictEqual(shown.tasks.remaining, [{ title: 'First task', brief: 'A brief.' }]);
    assert.strictEqual(watcher.disposed, false);
  } finally {
    process.env.HOME = home;
  }
});

/** A mission whose review commits the git-state test makes outside the extension's runs. */
const GIT_STATE = 'pkg/mission_git_state/';

test("a commit made outside the extension's runs re-reads everything through the debounce, the git directory watched beside the mission documents for HEAD, packed-refs, and the branch refs only", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(GIT_STATE);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    type Page = { path: string; step?: string; additionalRounds?: number };
    const first = (await pageAfter({ type: 'refresh' }, GIT_STATE)) as unknown as Page;
    assert.strictEqual(first.step, 'first-review', 'no review commit is held yet');

    const gitDir = path.join(root, '.git');
    const deadline = Date.now() + 5000;
    while (!watchers.some((each) => each.base === gitDir && !each.disposed) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const own = watchers.filter((each) => each.base === gitDir && !each.disposed);
    assert.deepStrictEqual(
      own.map((each) => each.pattern),
      [GIT_WATCHED_PATTERN],
      'one watcher over the git directory, covering HEAD, packed-refs, and the branch refs',
    );
    const gitWatcher = own[0];
    assert.deepStrictEqual(
      [gitWatcher.listeners.create.length, gitWatcher.listeners.change.length, gitWatcher.listeners.delete.length],
      [1, 1, 1],
      'it listens to every kind of event',
    );
    assert.strictEqual(documentWatcher().base, root, 'the mission documents stay watched beside it');

    const fire = (kind: keyof StubWatcher['listeners'], ...file: string[]) => {
      for (const listener of gitWatcher.listeners[kind]) {
        listener({ fsPath: path.join(gitDir, ...file) });
      }
    };
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const window = openWindow(GIT_STATE);
    const pagesFrom = (from: number) => window.posts.slice(from).filter((message) => message.type === 'page');

    // A review commit made by hand: no mission document changes, only git state.
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${GIT_STATE}`);
    let from = window.posts.length;
    fire('create', 'refs', 'heads', 'main.lock');
    fire('change', 'index');
    fire('change', 'refs', 'remotes', 'origin', 'main');
    fire('create', 'objects', 'ab', 'cdef');
    await wait(1000);
    assert.deepStrictEqual(pagesFrom(from), [], 'a lock file, the index, a remote ref, or an object re-reads nothing');

    fire('change', 'refs', 'heads', 'main');
    fire('change', 'HEAD');
    fire('change', 'packed-refs');
    const posted = await windowPosted(GIT_STATE, 'page', from);
    assert.strictEqual((posted.mission as Page).step, 'derive', 'the burst re-reads the review count, so the next step moves on');
    await wait(1000);
    assert.strictEqual(pagesFrom(from).length, 1, 'the burst is debounced into one re-read');

    // Two more by hand: the full re-read counts them as additional rounds.
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${GIT_STATE}`);
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${GIT_STATE}`);
    from = window.posts.length;
    fire('delete', 'HEAD');
    const again = await windowPosted(GIT_STATE, 'page', from);
    assert.strictEqual((again.mission as Page).additionalRounds, 2, 'the review-round count is read afresh');
  } finally {
    process.env.HOME = home;
  }
});

/**
 * Missions no earlier test holds: one live before any New idea run, two defined in the
 * conversations of New idea runs, one made with no such run going, one made
 * once such a run's terminal closed, and one listed first by a re-read under way at a close.
 */
const BEFORE_DEFINE = 'pkg/mission_before_define/';
const DEFINED = 'pkg/mission_defined/';
const CONVERSED = 'pkg/mission_conversed/';
const OUTSIDE = 'pkg/mission_outside/';
const AFTER_CLOSE = 'pkg/mission_after_close/';
const RACED = 'pkg/mission_raced/';

test("the window of a mission defined in the conversation of a New idea run opens on the first full re-read listing it while the run's terminal is open, once, and no other mission's window opens by itself", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(BEFORE_DEFINE);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    // The run listeners as activation registers them: a closed run's terminal re-reads the live missions.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    pane.startingOffers(context);

    /** The mission windows the extension created beyond its first `from`. */
    const missionPanelsFrom = (from: number) => panels.slice(from).filter((each) => each.viewType === pane.MISSION_VIEW_TYPE);
    /** Runs the New idea row, typing the idea, and returns its terminal. */
    const start = async (): Promise<StubTerminal> => {
      const count = created.length;
      typedValues.length = 0;
      typedValues.push('Talk one through.');
      void pane.runStartingRow(context, 'discussGoal');
      for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      assert.strictEqual(created.length, count + 1, 'the row starts one run');
      return created[created.length - 1];
    };
    /** Makes the mission `mission` titled `title` and commits its definition, as a defining run does. */
    const make = (mission: string, title: string): void => {
      fs.mkdirSync(path.join(root, mission), { recursive: true });
      fs.writeFileSync(path.join(root, mission, 'requirements.md'), `# ${title}\n\n## Goal\n\nA goal.\n`);
      fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), '<open-questions/>\n');
      fs.writeFileSync(path.join(root, mission, 'TASKS_TODO.md'), '# TASKS TODO\n');
      git(root, 'add', '.');
      git(root, 'commit', '-q', '-m', `Mission-definition: ${mission}`);
    };
    /** Closes `terminal` as the editor does. */
    const closeTerminalOf = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    /** Closes `terminal` and waits until the re-read it starts has posted the window of `BEFORE_DEFINE` its page. */
    const closeAndReread = async (terminal: StubTerminal): Promise<void> => {
      const from = windowOf.get(BEFORE_DEFINE)?.posts.length ?? 0;
      closeTerminalOf(terminal);
      await windowPosted(BEFORE_DEFINE, 'page', from);
    };

    // The mission's window opens on the first re-read listing it, the terminal still open.
    let terminal = await start();
    let panelCount = panels.length;
    make(DEFINED, 'Defined mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    let opened = missionPanelsFrom(panelCount);
    assert.strictEqual(opened.length, 1, 'one mission window opens while the run goes');
    assert.strictEqual(opened[0].title, 'Defined mission', "titled with the new mission's title");
    assert.ok(pane.openMissionWindows().includes(DEFINED), 'and it is the window of the mission the run defined');
    assert.ok(opened[0].active, 'as the active editor');
    // Once only: a window closed is not opened again by a later re-read, while the run goes or at its close.
    const dispose = opened[0].dispose;
    assert.ok(dispose !== undefined);
    opened[0].dispose = undefined;
    opened[0].receive = undefined;
    dispose();
    assert.ok(!pane.openMissionWindows().includes(DEFINED), 'the window is closed');
    panelCount = panels.length;
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    await closeAndReread(terminal);
    assert.deepStrictEqual(missionPanelsFrom(panelCount), [], 'the window opens once');

    // A second run's mission, the first one's live by now, opens its window the same way.
    terminal = await start();
    panelCount = panels.length;
    make(CONVERSED, 'Conversed mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    opened = missionPanelsFrom(panelCount);
    assert.strictEqual(opened.length, 1, "the second run's mission opens its window while the run goes");
    assert.strictEqual(opened[0].title, 'Conversed mission');
    assert.ok(pane.openMissionWindows().includes(CONVERSED));
    await closeAndReread(terminal);

    // A mission no defining run made opens nothing: one made with no run going, and one made once a run's terminal closed.
    panelCount = panels.length;
    make(OUTSIDE, 'Outside mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    terminal = await start();
    await closeAndReread(terminal);
    make(AFTER_CLOSE, 'After close mission');
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    assert.deepStrictEqual(missionPanelsFrom(panelCount), [], 'no window opens for a mission no defining run made');
    assert.ok(!pane.openMissionWindows().includes(OUTSIDE) && !pane.openMissionWindows().includes(AFTER_CLOSE));

    // A defining run that made no mission opens nothing, while it goes or at its close.
    terminal = await start();
    panelCount = panels.length;
    await pageAfter({ type: 'refresh' }, BEFORE_DEFINE);
    await closeAndReread(terminal);
    assert.deepStrictEqual(missionPanelsFrom(panelCount), [], 'a run that created no mission opens no window');

    // A re-read started while the terminal was open and still under way at its close: the re-read kept in its place opens the window.
    terminal = await start();
    panelCount = panels.length;
    make(RACED, 'Raced mission');
    const from = windowOf.get(BEFORE_DEFINE)?.posts.length ?? 0;
    send({ type: 'refresh' });
    closeTerminalOf(terminal);
    await windowPosted(BEFORE_DEFINE, 'page', from);
    for (let attempt = 0; attempt < 200 && !pane.openMissionWindows().includes(RACED); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    opened = missionPanelsFrom(panelCount);
    assert.strictEqual(opened.length, 1, 'the mission the run made opens its window');
    assert.ok(pane.openMissionWindows().includes(RACED));
  } finally {
    process.env.HOME = home;
  }
});
