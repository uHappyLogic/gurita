import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { activate, closeListeners, closeTerminal, closeWindow, context, created, git, hooks, inputBoxes, missionsProject, missionsSetup, notifications, ONE_QUESTION, openWindow, packaged, pageAfter, pane, placedClicks, postedButtons, project, readListing, runs, send, sendFrom, SHIPPED_TEXT, STAGED_SHIPPED_TEXT, StubTerminal, windowOf, windowPosted, workspace, workspaceState } from './paneEditor';
import { gitRunHistory } from '../lastRun';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here a mission's
// runs as its window shows them: the terminal brought forward, the end told, the last run reported,
// and the clicks refused.

/** Two missions of the run-terminal test, the first of which has a run going. */
const UPSILON = 'pkg/mission_upsilon/';
const PHI = 'mission_phi/';

test("a mission's window becoming the active editor while its run is going brings that run's terminal forward without taking the focus, by every route, and its Show terminal control with the focus", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const root = project(UPSILON, PHI);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();

    await pageAfter({ type: 'refresh' }, PHI);
    await pageAfter({ type: 'refresh' }, UPSILON);
    const [upsilon, phi] = [openWindow(UPSILON), openWindow(PHI)];
    assert.ok(phi.active && !upsilon.active, 'the window opened or revealed last is the active editor');

    // A window becoming active while no run of its mission is going brings nothing forward.
    const others = created.map((terminal) => terminal.shows.length);
    activate(upsilon);
    activate(phi);
    assert.deepStrictEqual(created.map((terminal) => terminal.shows.length), others, 'no terminal is shown for a mission with no run going');

    // The run starts from the mission's window, its terminal shown as every run's start shows it.
    const count = created.length;
    const before = Math.floor(Date.now() / 1000);
    const from = windowOf.get(UPSILON)?.posts.length ?? 0;
    const fromPhi = windowOf.get(PHI)?.posts.length ?? 0;
    send({ type: 'runRecipe', mission: UPSILON, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.deepStrictEqual(created.slice(count).map((terminal) => terminal.name), [`Gurita: Review requirements (${UPSILON})`]);
    const run = created[created.length - 1];
    assert.deepStrictEqual(run.shows, [undefined], "the run's start shows its terminal");

    // Every window is posted the run's note with the running missions, the line its status area names.
    const after = Math.floor(Date.now() / 1000);
    pane.postRunning();
    sendFrom(UPSILON, { type: 'ready' });
    for (const mission of [UPSILON, PHI]) {
      const running = await windowPosted(mission, 'running', mission === UPSILON ? from : fromPhi);
      const notes = (running.runs as { mission: string; recipe: string; variant?: string; started: number }[]).filter((note) => note.mission === UPSILON);
      assert.deepStrictEqual(
        notes.map(({ started, ...rest }) => rest),
        [{ mission: UPSILON, recipe: 'Review requirements', variant: 'Claude Code' }],
        'the note names the action and the variant the click ran',
      );
      assert.ok(notes[0].started >= before && notes[0].started <= after, "the note's start is the moment the run started");
    }
    const page = await windowPosted(UPSILON, 'page', from);
    assert.deepStrictEqual(page.runs, (await windowPosted(UPSILON, 'running', from)).runs, 'the page is posted the same note');

    // A click on its editor tab, or keyboard navigation between editors, makes the window active.
    activate(phi);
    assert.deepStrictEqual(run.shows, [undefined], "another mission's window becoming active shows nothing of this run");
    activate(upsilon);
    assert.deepStrictEqual(run.shows, [undefined, true], 'the window becoming active brings the terminal forward, keeping the focus');
    activate(phi);
    activate(upsilon);
    assert.deepStrictEqual(run.shows, [undefined, true, true], 'and again each time it becomes active');

    // A click on its row reveals the window, which becomes active.
    activate(phi);
    openWindow(UPSILON);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true], 'a row click revealing the window brings the terminal forward');
    openWindow(UPSILON);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true], 'a reveal of the window already active changes nothing');

    // A row click opening the window afresh makes it the active editor at once.
    closeWindow(UPSILON);
    const reopened = openWindow(UPSILON);
    assert.notStrictEqual(reopened, upsilon);
    assert.ok(reopened.active);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true], 'a window opened afresh brings the terminal forward');

    // A stray message does nothing; the status area's Show terminal control brings the terminal
    // forward and gives it the focus, and one naming a mission the window does not show does nothing.
    sendFrom(UPSILON, { type: 'missionTab', mission: UPSILON });
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true]);
    sendFrom(UPSILON, { type: 'showTerminal', mission: UPSILON });
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true, undefined], 'the control shows the terminal, the focus going to it');
    sendFrom(UPSILON, { type: 'showTerminal', mission: PHI });
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true, undefined], 'a click naming another mission does nothing');

    // A click for the mission whose run is going is placed behind it, nothing started, told, or shown.
    await windowPosted(UPSILON, 'page', 0);
    notifications.length = placedClicks.length = 0;
    send({ type: 'runRecipe', mission: UPSILON, recipe: 'Review requirements', variant: 'Claude Code' });
    assert.strictEqual(created.length, count + 1, 'the click starts nothing');
    assert.deepStrictEqual(placedClicks, [{ subject: UPSILON, run: { kind: 'recipe', recipe: 'Review requirements', variant: 'Claude Code' }, values: {} }]);
    assert.deepStrictEqual(notifications, []);
    assert.deepStrictEqual(run.shows, [undefined, true, true, true, true, undefined], 'and the terminal stays where it is');
  } finally {
    process.env.HOME = home;
  }
});

/** The mission whose run the end-signal test ends at its signal, a question open and no review commit standing. */
const SIGNALLED = 'pkg/mission_signalled/';

test("a run is shown ended on its page the moment its end file stands, the terminal still open, posted again at the terminal's close, and a new run of the mission over that waiting terminal disposes of it first", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them: a run's start and end post the running missions
  // and every shown page afresh, and a mission's run is noted with the step its recipe declares.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
  });
  try {
    const root = project(SIGNALLED);
    fs.writeFileSync(path.join(root, SIGNALLED, 'open_questions.xml'), ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    type Posted = { mission: { step?: string }; running: string[]; runs: { mission: string }[] };
    await pageAfter({ type: 'refresh' }, SIGNALLED);
    const next = async (act: () => void, fits?: (page: Posted) => boolean): Promise<Posted> => {
      const at = openWindow(SIGNALLED).posts.length;
      act();
      return (await windowPosted(SIGNALLED, 'page', at, fits && ((message) => fits(message as unknown as Posted)))) as unknown as Posted;
    };
    // The page a run's end signal posts, told from one an earlier end's re-read posts while the run still goes.
    const released = (page: Posted) => !page.running.includes(SIGNALLED);
    const closeTerminal = (terminal: StubTerminal) => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };

    // The run starts held: its page drawn running, the running recipe's block filled, its note posted.
    const started = await next(() => send({ type: 'runRecipe', mission: SIGNALLED, recipe: 'Approve picks and review again', variant: 'default' }));
    const first = created[created.length - 1];
    assert.strictEqual(first.name, `Gurita: Approve picks and review again (${SIGNALLED})`);
    assert.ok(first.endFile !== undefined, 'the run of a mission is handed its end file');
    assert.ok(!first.args.includes('--close-when-finished'), 'the auto-close setting is off, so the terminal will wait for a keypress');
    assert.ok(started.running.includes(SIGNALLED));
    assert.strictEqual(started.mission.step, 'additional-review');
    assert.deepStrictEqual(started.runs.filter((note) => note.mission === SIGNALLED).length, 1, 'its note is posted');

    // The runner writes its end file, finished, and waits for a keypress: the page shows the run ended at once.
    const signalled = await next(() => fs.writeFileSync(first.endFile as string, '{"outcome": "finished", "line": null, "total": null, "skill": null}'), released);
    assert.ok(!signalled.running.includes(SIGNALLED), 'the mission is released at the signal, every action button enabled');
    assert.ok(!signalled.runs.some((note) => note.mission === SIGNALLED), "the run's note goes, so the status area's clock stops");
    assert.strictEqual(signalled.mission.step, 'first-review', 'the diagram stops pulsing and falls back to the step the review commit count decides');
    assert.strictEqual(first.disposed, 0, 'the terminal is left open, waiting for its keypress');
    assert.deepStrictEqual(runs.waitingMissions(), [SIGNALLED], 'and noted apart as waiting');
    assert.ok(!runs.runningMissions().includes(SIGNALLED));
    for (let attempt = 0; attempt < 400 && fs.existsSync(path.dirname(first.endFile as string)); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.strictEqual(fs.existsSync(path.dirname(first.endFile as string)), false, "the end file's directory is taken away once read");

    // The keypress closes the terminal: the waiting ends, and the page is posted again, still ended.
    const closed = await next(() => closeTerminal(first));
    assert.ok(!closed.running.includes(SIGNALLED));
    assert.ok(!closed.runs.some((note) => note.mission === SIGNALLED));
    assert.strictEqual(closed.mission.step, 'first-review');
    assert.deepStrictEqual(runs.waitingMissions(), [], 'the terminal is noted no longer');

    // A second run ends at its signal, and a new run is started while its terminal still waits.
    await next(() => send({ type: 'runRecipe', mission: SIGNALLED, recipe: 'Review requirements', variant: 'default' }));
    const second = created[created.length - 1];
    await next(() => fs.writeFileSync(second.endFile as string, '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}'), released);
    assert.deepStrictEqual(runs.waitingMissions(), [SIGNALLED]);
    const at = openWindow(SIGNALLED).posts.length;
    send({ type: 'runRecipe', mission: SIGNALLED, recipe: 'Approve picks and review again', variant: 'default' });
    const third = created[created.length - 1];
    assert.notStrictEqual(third, second, 'the new run starts, not refused');
    assert.strictEqual(second.disposed, 1, 'the waiting terminal is disposed of first');
    assert.deepStrictEqual(runs.waitingMissions(), [], 'ending the waiting');
    const running = (openWindow(SIGNALLED).posts.slice(at) as { type: string; missions?: string[] }[]).filter((message) => message.type === 'running');
    assert.deepStrictEqual(
      running.map((message) => message.missions?.includes(SIGNALLED)),
      [false, true],
      "the running missions are posted at the waiting run's end, the mission released, and then at the new run's start, the mission held",
    );
    const pages = (openWindow(SIGNALLED).posts.slice(at) as unknown as (Posted & { type: string })[]).filter((message) => message.type === 'page');
    assert.deepStrictEqual(
      pages.map((message) => [message.running.includes(SIGNALLED), message.mission.step]),
      [
        [false, 'first-review'],
        [true, 'additional-review'],
      ],
      "and the page likewise: ended with the old terminal, then running the new run's recipe",
    );
    // The editor's own close event for the disposed terminal comes later and changes nothing.
    const after = openWindow(SIGNALLED).posts.length;
    closeTerminal(second);
    assert.ok(runs.runningMissions().includes(SIGNALLED), 'the new run stays held');
    assert.strictEqual(openWindow(SIGNALLED).posts.length, after, 'nothing is posted for a terminal already ended');
    closeTerminal(third);
    assert.ok(!runs.runningMissions().includes(SIGNALLED));
  } finally {
    // The listeners the later tests register while none stands, so they run as they would have.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

/** The missions of the run-end notification test: the one whose runs end, and one whose window stands beside it. */
const NOTIFIED = 'pkg/mission_notified/';
const BYSTANDER = 'pkg/mission_bystander/';

test("a mission run's end is notified with the live mission's title while its window is not the active editor or VS Code is not focused, and Open mission reveals its window", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them, the run-end notice read from the mission windows.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
    notice: pane.runEndNotice(context),
  });
  const closeTerminal = (terminal: StubTerminal) => {
    for (const listener of [...closeListeners]) {
      listener(terminal);
    }
  };
  const until = async (condition: () => boolean, message: string) => {
    for (let attempt = 0; attempt < 400 && !condition(); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.ok(condition(), message);
  };
  try {
    const root = project(NOTIFIED, BYSTANDER);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    await pageAfter({ type: 'refresh' }, NOTIFIED);
    await pageAfter({ type: 'refresh' }, BYSTANDER);
    const notified = openWindow(NOTIFIED);
    const bystander = openWindow(BYSTANDER);

    const notice = pane.runEndNotice(context);
    assert.strictEqual(notice.title(NOTIFIED), 'A mission', "the title the session's live read read");
    assert.strictEqual(notice.title('pkg/mission_gone/'), undefined, 'none for a path no live mission stands at');
    assert.deepStrictEqual([notice.active(NOTIFIED), notice.active(BYSTANDER)], [false, true], 'the window opened last is the active editor');

    // Another mission's window is active: the end is notified, and Open mission reveals the run's mission's window.
    send({ type: 'runRecipe', mission: NOTIFIED, recipe: 'Review requirements', variant: 'default' });
    const first = created[created.length - 1];
    activate(bystander);
    notifications.length = 0;
    hooks.notificationChoice = runs.OPEN_MISSION_ACTION;
    const reveals = notified.reveals;
    fs.writeFileSync(first.endFile as string, '{"outcome": "finished", "line": null, "total": null, "skill": null}');
    await until(() => notifications.length > 0, 'the end is notified');
    assert.deepStrictEqual(notifications, ['A mission: Review requirements finished.']);
    await until(() => notified.active, "Open mission makes the mission's window the active editor");
    assert.strictEqual(notified.reveals, reveals + 1, 'by revealing the window already open');
    closeTerminal(first);

    // Its own window active in a focused VS Code: nothing is notified.
    notifications.length = 0;
    send({ type: 'runRecipe', mission: NOTIFIED, recipe: 'Review requirements', variant: 'default' });
    const watched = created[created.length - 1];
    activate(notified);
    fs.writeFileSync(watched.endFile as string, '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}');
    await until(() => !runs.runningMissions().includes(NOTIFIED), 'the run ends at its signal');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepStrictEqual(notifications, [], 'the person is plausibly looking at the mission page');
    closeTerminal(watched);

    // Its own window active while VS Code is not focused: notified.
    hooks.windowFocused = false;
    send({ type: 'runRecipe', mission: NOTIFIED, recipe: 'Review requirements', variant: 'default' });
    const unfocused = created[created.length - 1];
    fs.writeFileSync(unfocused.endFile as string, '{"outcome": "stopped", "line": 1, "total": 1, "skill": "review-mission-requirements"}');
    await until(() => notifications.length > 0, 'the end is notified while VS Code is not focused');
    assert.deepStrictEqual(notifications, ['A mission: Review requirements stopped at line 1 of 1 (review-mission-requirements).']);
    closeTerminal(unfocused);
  } finally {
    hooks.windowFocused = true;
    hooks.notificationChoice = undefined;
    // The listeners the later tests register while none stands, so they run as they would have.
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

/** The mission of the last-run test, whose runs answer its questions. */
const REPORTED = 'pkg/mission_reported/';

test("what a mission's last run did is posted with every page and with the running missions once the run ended, its answers counted from the commits made since its start, still posted after its window is closed and opened again and its terminal closed, and gone once the mission's next run starts", async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  // As the extension's activation registers them, git read for the runs' reports.
  runs.registerRuns(context, {
    started: () => {
      pane.postRunning();
      pane.postPages(context);
    },
    ended: () => {
      pane.postRunning();
      pane.postPages(context);
      pane.refreshMissions(context);
    },
    stage: pane.recipeStage,
    history: gitRunHistory,
  });
  try {
    const root = project(REPORTED);
    const questions = path.join(root, REPORTED, 'open_questions.xml');
    fs.writeFileSync(questions, ONE_QUESTION);
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Open-question: Pane Layout');
    const answer = (subject: string, body: string) => {
      fs.appendFileSync(questions, '<!-- answered -->\n');
      git(root, 'add', '.');
      git(root, 'commit', '-q', '-m', subject, '-m', body);
    };
    answer('Recommendation-answer: Answered before the run', 'early — made before the run started');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), STAGED_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md'), autoCloseFinishedRuns: false };
    type Report = { mission: string; outcome: string; line?: number; total?: number; skill?: string; answered?: number };
    type Posted = { running: string[]; lastRuns: Report[] };
    const reportIn = (posted: { lastRuns?: Report[] }) => (posted.lastRuns ?? []).filter((report) => report.mission === REPORTED);
    await pageAfter({ type: 'refresh' }, REPORTED);
    const next = async (act: () => void, fits?: (page: Posted) => boolean): Promise<Posted> => {
      const at = openWindow(REPORTED).posts.length;
      act();
      return (await windowPosted(REPORTED, 'page', at, fits && ((message) => fits(message as unknown as Posted)))) as unknown as Posted;
    };
    // The page a run's end signal posts, told from one an earlier end's re-read posts while the run still goes.
    const released = (page: Posted) => !page.running.includes(REPORTED);
    const closeTerminal = (terminal: StubTerminal) => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };

    const started = await next(() => send({ type: 'runRecipe', mission: REPORTED, recipe: 'Approve picks and review again', variant: 'default' }));
    const terminal = created[created.length - 1];
    assert.deepStrictEqual(reportIn(started), [], 'a run going posts no last run');
    // The run answers two questions once HEAD was noted at its start, and commits a review besides.
    await new Promise((resolve) => setTimeout(resolve, 300));
    answer('Recommendation-answer: Pane Layout', 'split — two panes side by side');
    git(root, 'commit', '-q', '--allow-empty', '-m', `Requirements-review: ${REPORTED}`);
    answer('Manual-answer: Data file format', 'Use CSV. JSON was set aside, since nothing reads it.');

    const at = openWindow(REPORTED).posts.length;
    const ended = await next(
      () => fs.writeFileSync(terminal.endFile as string, JSON.stringify({ outcome: 'stopped', line: 2, total: 3, skill: 'provide-alternatives-to-all-open-questions' })),
      released,
    );
    const expected: Report[] = [
      {
        mission: REPORTED,
        outcome: 'stopped',
        line: 2,
        total: 3,
        skill: 'provide-alternatives-to-all-open-questions',
        answered: 2,
      },
    ];
    assert.ok(!ended.running.includes(REPORTED));
    assert.deepStrictEqual(reportIn(ended), expected, "the page is posted how the run ended and how many questions it answered, the one answered before it not counted");
    const running = (openWindow(REPORTED).posts.slice(at) as { type: string; lastRuns?: Report[] }[]).find((message) => message.type === 'running');
    assert.ok(running !== undefined, 'the running missions are posted at the end');
    assert.deepStrictEqual(reportIn(running), expected, 'with the report beside them');

    closeWindow(REPORTED);
    const reopened = (await windowPosted(REPORTED, 'page', (openWindow(REPORTED), 0))) as unknown as Posted;
    assert.deepStrictEqual(reportIn(reopened), expected, 'a window closed and opened again is posted the report');
    const closed = await next(() => closeTerminal(terminal));
    assert.deepStrictEqual(reportIn(closed), expected, "the terminal's close keeps it");

    const again = await next(() => send({ type: 'runRecipe', mission: REPORTED, recipe: 'Approve picks and review again', variant: 'default' }));
    assert.deepStrictEqual(reportIn(again), [], "the mission's next run clears it");
    const second = created[created.length - 1];
    const finished = await next(() => fs.writeFileSync(second.endFile as string, JSON.stringify({ outcome: 'finished', line: null, total: null, skill: null })), released);
    assert.deepStrictEqual(reportIn(finished), [{ mission: REPORTED, outcome: 'finished', answered: 0 }], 'a run that answered nothing counts none');
    closeTerminal(second);
  } finally {
    runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    process.env.HOME = home;
  }
});

/** The live missions of the refusal test, no earlier test holding a run for any of them: open questions, remaining tasks, and a task list that does not read. */
const REFUSED_QUESTIONS = 'pkg/mission_refused_questions/';
const REFUSED_TASKS = 'pkg/mission_refused_tasks/';
const REFUSED_UNREAD = 'pkg/mission_refused_unread/';

test("a click the mission page or the side-bar view refuses starts nothing and is told in a notification: a conversation while a run of the mission goes, the task run of a task list that does not read, Auto-assign once its guideline is gone, and a row whose every variant runs on a disabled harness, for the cause it is drawn disabled for", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = missionsProject(REFUSED_QUESTIONS, REFUSED_TASKS, REFUSED_UNREAD);
    missionsSetup(root, fakeHome);
    await readListing(REFUSED_QUESTIONS, REFUSED_TASKS, REFUSED_UNREAD);

    /** What `click` is told in, starting nothing. */
    const told = async (click: () => void): Promise<string[]> => {
      notifications.length = 0;
      const count = created.length;
      click();
      for (let attempt = 0; attempt < 100 && notifications.length === 0; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.strictEqual(created.length, count, 'the click starts nothing');
      return [...notifications];
    };

    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.writeFileSync(store, JSON.stringify({ harnesses: { claude: { enabled: false } } }));
    const at = openWindow(REFUSED_QUESTIONS).posts.length;
    send({ type: 'refresh' });
    const drawn = postedButtons(await windowPosted(REFUSED_QUESTIONS, 'page', at));
    assert.strictEqual(drawn.discussTask.state, 'disabled', 'the page draws the button disabled');
    const goalRow = pane.startingOffers(context).discussGoal;
    assert.ok(goalRow.state === 'disabled');
    assert.deepStrictEqual(await told(() => void pane.runStartingRow(context, 'discussGoal')), [goalRow.cause], "the row's click tells the cause it is drawn disabled for");
    fs.writeFileSync(store, JSON.stringify({}));

    await pageAfter({ type: 'refresh' }, REFUSED_QUESTIONS);
    const review = { type: 'runRecipe', mission: REFUSED_QUESTIONS, recipe: 'Review requirements', variant: 'starting state, review, alternatives, picks' };
    const going = created.length;
    send(review);
    for (let attempt = 0; attempt < 100 && created.length === going; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const run = created[going];
    assert.ok(run !== undefined, 'the first click starts the run');
    const { askMission } = postedButtons(await windowPosted(REFUSED_QUESTIONS, 'page', 0, (message) => postedButtons(message).askMission?.state === 'offered'));
    assert.ok(askMission.state === 'offered' && askMission.conversation === true);
    const boxes = inputBoxes.length;
    assert.deepStrictEqual(await told(() => send({ type: 'askButton', mission: REFUSED_QUESTIONS, variant: askMission.variants[askMission.selected].name })), [runs.ALREADY_RUNNING]);
    assert.strictEqual(inputBoxes.length, boxes, 'nothing is asked for it');
    closeTerminal(run);

    await pageAfter({ type: 'refresh' }, REFUSED_UNREAD);
    assert.deepStrictEqual(await told(() => send({ type: 'runRecipe', mission: REFUSED_UNREAD, recipe: 'Complete tasks', variant: 'per-task assignment' })), [
      pane.taskRunNotStarted(REFUSED_UNREAD, 'its task list could not be read.'),
    ]);

    const page = await pageAfter({ type: 'refresh' }, REFUSED_TASKS);
    assert.deepStrictEqual(page.autoAssign, { guideline: true }, 'the page draws Auto-assign enabled while the guideline stands');
    fs.renameSync(path.join(root, 'task_assignment_guideline.md'), path.join(fakeHome, 'guideline.md'));
    assert.deepStrictEqual(await told(() => send({ type: 'autoAssign', mission: REFUSED_TASKS })), [
      pane.autoAssignNotStarted(REFUSED_TASKS, 'no task_assignment_guideline.md stands in the project root.'),
    ]);
  } finally {
    process.env.HOME = home;
  }
});
