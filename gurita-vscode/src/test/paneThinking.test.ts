import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { closeListeners, context, created, git, packaged, pageAfter, pageWhere, pane, panels, project, runs, send, sendFrom, sessionFileText, StubTerminal, StubThemeIcon, untilStored, windowOf, withoutPauseFile, workspace, workspaceState, writeTasks } from './paneEditor';
import { COLOURS_KEY, storedColours } from '../colours';
import { TASK_SESSIONS_KEY, storedTaskSessions, taskSession } from '../taskSessions';
import { antigravityEntries, antigravityJoin, codexEntries, linesEntries } from '../sessionTranscript';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here the Show
// thinking buttons, of the tasks on each harness and of the status area.

const THINKING_MISSION = 'pkg/mission_thinking/';

/** The sample transcript in Claude Code's real form. */
const SAMPLE_TRANSCRIPT = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl');

test("a mission's page is posted a Show thinking button for each remaining and completed task with a session remembered on Claude Code whose transcript stands on this machine and for no other task, a click opening the session's own window in the editor area, and the task in flight of a running task run getting its button once its transcript is written", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(THINKING_MISSION);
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
    // Six tasks derived, the first then completed, five remaining.
    const remaining = { 'Claude Task': 'One.', 'Elsewhere Task': 'Two.', 'Missing Transcript': 'Three.', 'Codex Task': 'Four.', 'No Session': 'Five.' };
    writeTasks(root, THINKING_MISSION, { 'Done Task': 'Done.', ...remaining });
    writeTasks(root, THINKING_MISSION, remaining);
    fs.appendFileSync(path.join(root, THINKING_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Done Task\n\n- A criterion');
    // The transcripts standing: under the project's own name, one in another project directory, and one named after the Codex session.
    const projects = path.join(fakeHome, '.claude', 'projects');
    const own = path.join(projects, root.replace(/[^A-Za-z0-9]/g, '-'));
    fs.mkdirSync(own, { recursive: true });
    fs.mkdirSync(path.join(projects, '-somewhere-else'), { recursive: true });
    for (const file of [path.join(own, 'session-claude.jsonl'), path.join(own, 'session-done.jsonl'), path.join(own, 'thread-codex.jsonl'), path.join(projects, '-somewhere-else', 'session-elsewhere.jsonl')]) {
      fs.copyFileSync(SAMPLE_TRANSCRIPT, file);
    }
    await context.workspaceState.update(TASK_SESSIONS_KEY, {
      [THINKING_MISSION]: {
        'Claude Task': { harness: 'claude', sessionId: 'session-claude' },
        'Elsewhere Task': { harness: 'claude', sessionId: 'session-elsewhere' },
        'Missing Transcript': { harness: 'claude', sessionId: 'session-missing' },
        'Codex Task': { harness: 'codex', sessionId: 'thread-codex' },
        'Done Task': { harness: 'claude', sessionId: 'session-done' },
        'Dropped Task': { harness: 'claude', sessionId: 'session-claude' },
      },
      'pkg/mission_other/': { 'No Session': { harness: 'claude', sessionId: 'session-claude' } },
    });
    const page = await pageAfter({ type: 'refresh' }, THINKING_MISSION);
    assert.deepStrictEqual(
      (page.completed as { tasks: { title: string }[] }).tasks.map((task) => task.title),
      ['Done Task'],
      'the mission holds a completed task',
    );
    assert.deepStrictEqual(page.thinking, ['Claude Task', 'Elsewhere Task', 'Done Task'], 'the remaining tasks first, then the completed ones, each title once');

    // A click opens the session's own window, answered with the session from its transcript.
    const count = panels.length;
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title: 'Claude Task' });
    assert.strictEqual(panels.length, count + 1, 'the click opens one window');
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.viewType, 'gurita.thinking');
    assert.strictEqual(opened.title, 'Thinking: Claude Task');
    const tab = (): (string | undefined)[] => [(opened.iconPath as StubThemeIcon).id, (opened.iconPath as StubThemeIcon).color?.id];
    const missionColour = storedColours(context.workspaceState).missions[THINKING_MISSION];
    assert.ok(missionColour !== undefined, 'the mission carries a colour');
    assert.deepStrictEqual(tab(), ['eye', missionColour], "its tab carries the eye in the mission's colour");
    const stored = storedColours(context.workspaceState);
    const other = missionColour === 'terminal.ansiCyan' ? 'terminal.ansiBlue' : 'terminal.ansiCyan';
    await context.workspaceState.update(COLOURS_KEY, { ...stored, missions: { ...stored.missions, [THINKING_MISSION]: other } });
    await pageAfter({ type: 'refresh' }, THINKING_MISSION);
    assert.deepStrictEqual(tab(), ['eye', other], 'and follows a colour the next read finds changed');
    opened.receive?.({ type: 'ready' });
    const answered = opened.posts.find((message) => message.type === 'thinking') as { session: Record<string, unknown>; read: { state: string; entries: unknown[] } };
    assert.deepStrictEqual(answered.session, {
      mission: THINKING_MISSION,
      title: 'Claude Task',
      harness: 'claude',
      sessionId: 'session-claude',
      file: path.join(own, 'session-claude.jsonl'),
    });
    assert.strictEqual(answered.read.state, 'read');
    assert.strictEqual(answered.read.entries.length, 14);
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title: 'Claude Task' });
    assert.strictEqual(panels.length, count + 1, 'a second click reveals the window open');
    assert.strictEqual(opened.reveals, 1);
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title: 'Elsewhere Task' });
    assert.strictEqual(panels[panels.length - 1].title, 'Thinking: Elsewhere Task');
    const before = panels.length;
    for (const title of ['Missing Transcript', 'Codex Task', 'No Session', 'Dropped Task', 42]) {
      sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: THINKING_MISSION, title });
    }
    sendFrom(THINKING_MISSION, { type: 'seeThinking', mission: 'pkg/mission_other/', title: 'Claude Task' });
    assert.strictEqual(panels.length, before, 'a title the page drew no button for, or another mission, opens nothing');
    for (const each of panels.slice(count)) {
      each.dispose?.();
    }

    // The task run's task in flight: reported before its transcript stands, it gets its button once the transcript is written.
    const run = (() => {
      const created0 = created.length;
      send({ type: 'runRecipe', mission: THINKING_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
      assert.strictEqual(created.length, created0 + 1, 'the click starts one runner');
      return created[created.length - 1];
    })();
    withoutPauseFile(run.args);
    const sessionFile = run.args[run.args.length - 3];
    // As the extension's run listener does once a run starts.
    pane.postRunning();
    fs.writeFileSync(sessionFile, sessionFileText([['No Session', 'claude', 'session-live']]));
    await untilStored(() => taskSession(storedTaskSessions(context.workspaceState), THINKING_MISSION, 'No Session')?.sessionId === 'session-live', 'the session is remembered');
    const from = windowOf.get(THINKING_MISSION)?.posts.length ?? 0;
    await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
    const latest = windowOf
      .get(THINKING_MISSION)
      ?.posts.filter((message) => message.type === 'page')
      .map((message) => (message.mission as { thinking: string[] }).thinking)
      .pop();
    assert.ok(!(latest ?? []).includes('No Session'), 'no button while its transcript does not stand');
    fs.copyFileSync(SAMPLE_TRANSCRIPT, path.join(own, 'session-live.jsonl'));
    const live = await pageWhere(THINKING_MISSION, from, (each) => (each.thinking as string[]).includes('No Session'));
    assert.deepStrictEqual(live.thinking, ['Claude Task', 'Elsewhere Task', 'No Session', 'Done Task']);
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

const BANNER_MISSION = 'pkg/mission_thinking_banner/';

/** A chain of every kind of line the status area's Show thinking button tells apart. */
const BANNER_OWN_TEXT = `### Banner chain
\`\`\`
claude -p "/gurita:derive-tasks --mission <path>" --model "opus";
echo checked
claude "/gurita:discuss-in-mission-context --mission <path>" --model "opus"; # interactive
codex exec '$gurita:review-mission-requirements --mission <path>' -m "gpt-5.5";
agy -p "/gurita:review-mission-requirements --mission <path>" --model "gemini-4-argon";
claude -p "/gurita:finish-mission --mission <path>" --model "opus";
\`\`\`
`;

test("the status area's Show thinking button is posted disabled with its cause while the running step has no transcript here, and once it has one a click opens the step's window, a later click the next step's or a retry's, the task run's its running task's, and none is posted once the run ended", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  const firstPanel = panels.length;
  try {
    const root = project(BANNER_MISSION);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(__dirname, '..', '..', 'shipped_recipes.md'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    fs.writeFileSync(path.join(files, 'recipes.md'), BANNER_OWN_TEXT);
    workspaceState.clear();
    if (closeListeners.length === 0) {
      runs.registerRuns(context, { started: () => {}, ended: () => pane.refreshMissions(context) });
    }
    const store = path.join(fakeHome, '.gurita', 'variants.json');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({}));
    writeTasks(root, BANNER_MISSION, { 'First Task': 'One.', 'Second Task': 'Two.' });
    const transcripts = path.join(fakeHome, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
    fs.mkdirSync(transcripts, { recursive: true });
    const write = (id: string): void => fs.copyFileSync(SAMPLE_TRANSCRIPT, path.join(transcripts, `${id}.jsonl`));
    const posts = (): Record<string, unknown>[] => windowOf.get(BANNER_MISSION)?.posts ?? [];
    /** The state the button was last posted in, with a page or with the running missions. */
    const button = (): unknown => posts().filter((message) => message.type === 'page' || message.type === 'running').pop()?.runThinking;
    const none = (cause: string): unknown => ({ state: 'none', cause });
    const ready = { state: 'ready' };
    /** Waits until the button was last posted as `expected`. */
    const follows = async (expected: unknown, what: string): Promise<void> => {
      for (let attempt = 0; attempt < 400 && !isDeepStrictEqual(button(), expected); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.deepStrictEqual(button(), expected, what);
    };
    const click = (mission: unknown = BANNER_MISSION): void => sendFrom(BANNER_MISSION, { type: 'showThinking', mission });
    const thinkingTabs = (): string[] => panels.slice(firstPanel).filter((each) => each.viewType === 'gurita.thinking').map((each) => each.title);
    const closeRun = (terminal: StubTerminal): void => {
      for (const listener of [...closeListeners]) {
        listener(terminal);
      }
    };
    await pageAfter({ type: 'refresh' }, BANNER_MISSION);
    assert.strictEqual(button(), undefined, 'no button is posted while no run goes');
    click();
    assert.deepStrictEqual(thinkingTabs(), []);

    // A chain, its session file written as the runner writes it as each line starts.
    const count = created.length;
    send({ type: 'runRecipe', mission: BANNER_MISSION, recipe: 'Banner chain', variant: 'default' });
    assert.strictEqual(created.length, count + 1, 'the click starts the chain');
    const chain = created[count];
    pane.postRunning();
    assert.deepStrictEqual(button(), none('No session of the running step has been reported.'), 'posted with the running missions as the run starts');
    const entries: Record<string, unknown>[] = [];
    const step = (line: number, skill?: string, id?: string): void => {
      if (id !== undefined) {
        const at = entries.findIndex((each) => each.line === line);
        entries.splice(at < 0 ? entries.length : at, 1, { line, total: 6, skill, harness: 'claude', session_id: id, started: 1795791005 });
      }
      fs.writeFileSync(`${chain.stepSessionFile}.writing`, JSON.stringify({ line, sessions: entries }));
      fs.renameSync(`${chain.stepSessionFile}.writing`, chain.stepSessionFile as string);
    };
    step(1, 'derive-tasks', 'step-1');
    await follows(none("The transcript of the running step's session has not been written on this machine yet."), 'reported, its transcript not written');
    click();
    assert.deepStrictEqual(thinkingTabs(), [], 'a click reaching the extension opens nothing then');
    write('step-1');
    await follows(ready, 'enabled once the transcript stands');
    click('pkg/mission_other/');
    assert.deepStrictEqual(thinkingTabs(), [], 'a click naming another mission opens nothing');
    click();
    assert.deepStrictEqual(thinkingTabs(), ['Thinking: derive-tasks']);
    click();
    assert.deepStrictEqual(thinkingTabs(), ['Thinking: derive-tasks'], 'a second click reveals it');

    // The step is run once more: a window of its own.
    write('step-1-retry');
    step(1, 'derive-tasks', 'step-1-retry');
    await untilStored(() => runs.runningStepSession(BANNER_MISSION)?.sessionId === 'step-1-retry', "the retry's session is reported");
    click();
    assert.deepStrictEqual(thinkingTabs(), ['Thinking: derive-tasks', 'Thinking: derive-tasks'], 'the click opens the session running as it arrives');

    step(2);
    await follows(none('The running step is a shell step, which has no thinking to show.'), 'a shell step');
    step(3);
    await follows(none("The running step's session is open in the run's terminal."), 'an interactive line');
    step(4);
    await follows(none("The running step runs on Codex; only a Claude Code step's thinking can be shown here."), 'a Codex step');
    step(5);
    await follows(none("The running step runs on Antigravity; only a Claude Code step's thinking can be shown here."), 'an Antigravity step');
    write('step-6');
    step(6, 'finish-mission', 'step-6');
    await follows(ready, 'the next Claude Code step');
    click();
    assert.deepStrictEqual(thinkingTabs(), ['Thinking: derive-tasks', 'Thinking: derive-tasks', 'Thinking: finish-mission']);
    closeRun(chain);
    pane.postRunning();
    assert.strictEqual(button(), undefined, 'no button is posted once the run ended');
    click();
    assert.strictEqual(thinkingTabs().length, 3, 'and a click then opens nothing');

    // The task run: the running task's session, as its row's own button opens it.
    send({ type: 'runRecipe', mission: BANNER_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
    assert.strictEqual(created.length, count + 2, 'the click starts the task run');
    const run = created[count + 1];
    withoutPauseFile(run.args);
    const sessions = run.args[run.args.length - 3];
    const report = (...reported: [string, string, string][]): void =>
      fs.writeFileSync(sessions, JSON.stringify({ sessions: reported.map(([title, harness, id], index) => ({ title, harness, session_id: id, started: 1795791005 + index })) }));
    pane.postRunning();
    assert.deepStrictEqual(button(), none('No session of the running task has been reported.'));
    report(['First Task', 'claude', 'task-1']);
    await follows(none("The transcript of the running task's session has not been written on this machine yet."), 'the task is reported, its transcript not written');
    write('task-1');
    await follows(ready, 'the running task has one');
    click();
    assert.strictEqual(thinkingTabs().pop(), 'Thinking: First Task');
    sendFrom(BANNER_MISSION, { type: 'seeThinking', mission: BANNER_MISSION, title: 'First Task' });
    assert.strictEqual(thinkingTabs().length, 4, "the task row's own button reveals the same window");
    // A task reopened interactively keeps the session id the run reported, so its button stays.
    report(['First Task', 'claude', 'task-1']);
    await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
    assert.deepStrictEqual(button(), ready);
    write('task-2');
    report(['First Task', 'claude', 'task-1'], ['Second Task', 'claude', 'task-2']);
    await untilStored(() => runs.missionTaskInFlight(BANNER_MISSION)?.title === 'Second Task', 'the run moves on to the second task');
    click();
    assert.strictEqual(thinkingTabs().pop(), 'Thinking: Second Task');
    closeRun(run);
    pane.postRunning();
    assert.strictEqual(button(), undefined);
  } finally {
    for (const each of panels.slice(firstPanel).filter((panel) => panel.viewType === 'gurita.thinking')) {
      each.dispose?.();
    }
    process.env.HOME = home;
  }
});

const CODEX_THINKING_MISSION = 'pkg/mission_thinking_codex/';

/** The thread id of the sample rollout file in Codex's real form, and the file. */
const SAMPLE_THREAD = '01a21cf5-84a8-7a40-b6fe-c840488f7b36';
const SAMPLE_ROLLOUT = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'codex', `rollout-2026-11-27T13-23-02-${SAMPLE_THREAD}.jsonl`);

test("a mission's page is posted a Show thinking button for each task with a session remembered on Codex whose rollout file stands on this machine, a click opening the session's window read from the rollout file in Codex's form, and the Codex task in flight of a running task run getting its button once its rollout file is written", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(CODEX_THINKING_MISSION);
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
    const remaining = { 'Codex Task': 'One.', 'Missing Rollout': 'Two.', 'Antigravity Task': 'Three.', 'Codex Live': 'Four.' };
    writeTasks(root, CODEX_THINKING_MISSION, { 'Done Codex': 'Done.', ...remaining });
    writeTasks(root, CODEX_THINKING_MISSION, remaining);
    fs.appendFileSync(path.join(root, CODEX_THINKING_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Done Codex\n\n- A criterion');
    // The rollout files standing under Codex's sessions directory, each in a day directory of its own.
    const sessions = path.join(fakeHome, '.codex', 'sessions');
    const day = path.join(sessions, '2026', '11', '27');
    const earlier = path.join(sessions, '2026', '11', '20');
    fs.mkdirSync(day, { recursive: true });
    fs.mkdirSync(earlier, { recursive: true });
    const rollout = path.join(day, `rollout-2026-11-27T13-23-02-${SAMPLE_THREAD}.jsonl`);
    fs.copyFileSync(SAMPLE_ROLLOUT, rollout);
    fs.copyFileSync(SAMPLE_ROLLOUT, path.join(earlier, 'rollout-2026-11-20T09-00-00-thread-done.jsonl'));
    // A Claude Code transcript named after the Antigravity conversation gives that task no button.
    const own = path.join(fakeHome, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
    fs.mkdirSync(own, { recursive: true });
    fs.copyFileSync(SAMPLE_TRANSCRIPT, path.join(own, 'conversation-agy.jsonl'));
    await context.workspaceState.update(TASK_SESSIONS_KEY, {
      [CODEX_THINKING_MISSION]: {
        'Codex Task': { harness: 'codex', sessionId: SAMPLE_THREAD },
        'Missing Rollout': { harness: 'codex', sessionId: 'thread-missing' },
        'Antigravity Task': { harness: 'antigravity', sessionId: 'conversation-agy' },
        'Done Codex': { harness: 'codex', sessionId: 'thread-done' },
      },
    });
    const page = await pageAfter({ type: 'refresh' }, CODEX_THINKING_MISSION);
    assert.deepStrictEqual(page.thinking, ['Codex Task', 'Done Codex'], 'a Codex task whose rollout file stands, remaining or completed, and no other');

    const count = panels.length;
    sendFrom(CODEX_THINKING_MISSION, { type: 'seeThinking', mission: CODEX_THINKING_MISSION, title: 'Codex Task' });
    assert.strictEqual(panels.length, count + 1, 'the click opens one window');
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.title, 'Thinking: Codex Task');
    opened.receive?.({ type: 'ready' });
    const answered = opened.posts.find((message) => message.type === 'thinking') as { session: Record<string, unknown>; read: { state: string; entries: { kind: string; text?: string }[] } };
    assert.deepStrictEqual(answered.session, { mission: CODEX_THINKING_MISSION, title: 'Codex Task', harness: 'codex', sessionId: SAMPLE_THREAD, file: rollout });
    assert.strictEqual(answered.read.state, 'read');
    assert.deepStrictEqual(answered.read.entries, linesEntries(fs.readFileSync(SAMPLE_ROLLOUT, 'utf8'), codexEntries), "the session read in Codex's form");
    assert.deepStrictEqual(answered.read.entries[5], { kind: 'prompt', text: '$gurita:complete-task --mission pkg/mission_alpha/ Parse The Input' });
    const before = panels.length;
    for (const title of ['Missing Rollout', 'Antigravity Task', 'Codex Live']) {
      sendFrom(CODEX_THINKING_MISSION, { type: 'seeThinking', mission: CODEX_THINKING_MISSION, title });
    }
    assert.strictEqual(panels.length, before, 'a title the page drew no button for opens nothing');
    for (const each of panels.slice(count)) {
      each.dispose?.();
    }

    // The task run's Codex task in flight: reported before its rollout file stands, it gets its button once the file is written.
    const run = (() => {
      const created0 = created.length;
      send({ type: 'runRecipe', mission: CODEX_THINKING_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
      assert.strictEqual(created.length, created0 + 1, 'the click starts one runner');
      return created[created.length - 1];
    })();
    withoutPauseFile(run.args);
    const sessionFile = run.args[run.args.length - 3];
    pane.postRunning();
    fs.writeFileSync(sessionFile, sessionFileText([['Codex Live', 'codex', 'thread-live']]));
    await untilStored(() => taskSession(storedTaskSessions(context.workspaceState), CODEX_THINKING_MISSION, 'Codex Live')?.sessionId === 'thread-live', 'the session is remembered');
    const from = windowOf.get(CODEX_THINKING_MISSION)?.posts.length ?? 0;
    await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
    const latest = windowOf
      .get(CODEX_THINKING_MISSION)
      ?.posts.filter((message) => message.type === 'page')
      .map((message) => (message.mission as { thinking: string[] }).thinking)
      .pop();
    assert.ok(!(latest ?? []).includes('Codex Live'), 'no button while its rollout file does not stand');
    fs.writeFileSync(path.join(day, 'rollout-2026-11-27T14-00-00-thread-live.jsonl'), fs.readFileSync(SAMPLE_ROLLOUT, 'utf8').split('\n').slice(0, 3).join('\n'));
    const live = await pageWhere(CODEX_THINKING_MISSION, from, (each) => (each.thinking as string[]).includes('Codex Live'));
    assert.deepStrictEqual(live.thinking, ['Codex Task', 'Codex Live', 'Done Codex']);
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

const AGY_THINKING_MISSION = 'pkg/mission_thinking_antigravity/';

/** The conversation id of the sample kept print in Antigravity's real `stream-json` form, and the file. */
const SAMPLE_CONVERSATION = '59ffce63-7bf6-4432-8e83-d7c9797d1430';
const SAMPLE_AGY_PRINT = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'antigravity', `${SAMPLE_CONVERSATION}.jsonl`);

test("a mission's page is posted a Show thinking button for each task with a session remembered on Antigravity whose print the task run kept stands on this machine, a click opening the session's window read from that print in Antigravity's form, and the Antigravity task in flight getting its button once its print is kept in the directory the run was handed", async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(AGY_THINKING_MISSION);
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
    const remaining = { 'Antigravity Task': 'One.', 'Missing Print': 'Two.', 'Antigravity Live': 'Three.' };
    writeTasks(root, AGY_THINKING_MISSION, { 'Done Antigravity': 'Done.', ...remaining });
    writeTasks(root, AGY_THINKING_MISSION, remaining);
    fs.appendFileSync(path.join(root, AGY_THINKING_MISSION, 'requirements.md'), '\n');
    git(root, 'commit', '-q', '-am', 'Task-completion: Done Antigravity\n\n- A criterion');
    // The prints the task run kept, under the home directory, outside the project.
    const prints = path.join(fakeHome, '.gurita', 'antigravity-prints');
    fs.mkdirSync(prints, { recursive: true });
    const kept = path.join(prints, `${SAMPLE_CONVERSATION}.jsonl`);
    fs.copyFileSync(SAMPLE_AGY_PRINT, kept);
    fs.copyFileSync(SAMPLE_AGY_PRINT, path.join(prints, 'conversation-done.jsonl'));
    // A print still under the fresh name it takes before its id is known finds nothing.
    fs.copyFileSync(SAMPLE_AGY_PRINT, path.join(prints, '.gurita-print-x1.jsonl'));
    await context.workspaceState.update(TASK_SESSIONS_KEY, {
      [AGY_THINKING_MISSION]: {
        'Antigravity Task': { harness: 'antigravity', sessionId: SAMPLE_CONVERSATION },
        'Missing Print': { harness: 'antigravity', sessionId: '.gurita-print-x1' },
        'Done Antigravity': { harness: 'antigravity', sessionId: 'conversation-done' },
      },
    });
    const page = await pageAfter({ type: 'refresh' }, AGY_THINKING_MISSION);
    assert.deepStrictEqual(page.thinking, ['Antigravity Task', 'Done Antigravity'], 'an Antigravity task whose kept print stands, remaining or completed, and no other');

    const count = panels.length;
    sendFrom(AGY_THINKING_MISSION, { type: 'seeThinking', mission: AGY_THINKING_MISSION, title: 'Antigravity Task' });
    assert.strictEqual(panels.length, count + 1, 'the click opens one window');
    const opened = panels[panels.length - 1];
    assert.strictEqual(opened.title, 'Thinking: Antigravity Task');
    opened.receive?.({ type: 'ready' });
    const answered = opened.posts.find((message) => message.type === 'thinking') as { session: Record<string, unknown>; read: { state: string; entries: { kind: string; text?: string }[] } };
    assert.deepStrictEqual(answered.session, { mission: AGY_THINKING_MISSION, title: 'Antigravity Task', harness: 'antigravity', sessionId: SAMPLE_CONVERSATION, file: kept });
    assert.strictEqual(answered.read.state, 'read');
    assert.deepStrictEqual(answered.read.entries, linesEntries(fs.readFileSync(SAMPLE_AGY_PRINT, 'utf8'), antigravityEntries, antigravityJoin), "the session read in Antigravity's form");
    assert.deepStrictEqual(answered.read.entries[answered.read.entries.length - 1], { kind: 'message', text: 'Task completed.\n' });
    const before = panels.length;
    for (const title of ['Missing Print', 'Antigravity Live']) {
      sendFrom(AGY_THINKING_MISSION, { type: 'seeThinking', mission: AGY_THINKING_MISSION, title });
    }
    assert.strictEqual(panels.length, before, 'a title the page drew no button for opens nothing');
    for (const each of panels.slice(count)) {
      each.dispose?.();
    }

    // The task run's Antigravity task in flight: reported before its print is kept, it gets its button once the print stands in the directory the run was handed.
    const run = (() => {
      const created0 = created.length;
      send({ type: 'runRecipe', mission: AGY_THINKING_MISSION, recipe: 'Complete tasks', variant: 'per-task assignment' });
      assert.strictEqual(created.length, created0 + 1, 'the click starts one runner');
      return created[created.length - 1];
    })();
    withoutPauseFile(run.args);
    const handedPrints = run.args[run.args.length - 5];
    assert.strictEqual(handedPrints, prints, 'the run keeps its prints where the buttons look for them');
    const sessionFile = run.args[run.args.length - 3];
    pane.postRunning();
    fs.writeFileSync(sessionFile, sessionFileText([['Antigravity Live', 'antigravity', 'conversation-live']]));
    await untilStored(() => taskSession(storedTaskSessions(context.workspaceState), AGY_THINKING_MISSION, 'Antigravity Live')?.sessionId === 'conversation-live', 'the session is remembered');
    const from = windowOf.get(AGY_THINKING_MISSION)?.posts.length ?? 0;
    await new Promise((resolve) => setTimeout(resolve, pane.THINKING_POLL_MS * 1.5));
    const latest = windowOf
      .get(AGY_THINKING_MISSION)
      ?.posts.filter((message) => message.type === 'page')
      .map((message) => (message.mission as { thinking: string[] }).thinking)
      .pop();
    assert.ok(!(latest ?? []).includes('Antigravity Live'), 'no button while its print is not kept');
    fs.writeFileSync(path.join(handedPrints, 'conversation-live.jsonl'), fs.readFileSync(SAMPLE_AGY_PRINT, 'utf8').split('\n').slice(0, 3).join('\n'));
    const live = await pageWhere(AGY_THINKING_MISSION, from, (each) => (each.thinking as string[]).includes('Antigravity Live'));
    assert.deepStrictEqual(live.thinking, ['Antigravity Task', 'Antigravity Live', 'Done Antigravity']);
    for (const listener of [...closeListeners]) {
      listener(run);
    }
    assert.ok(fs.existsSync(path.join(handedPrints, 'conversation-live.jsonl')), "the kept print outlives the run's close");
    assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});
