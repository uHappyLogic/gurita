import { test } from 'node:test';
import * as assert from 'node:assert';
import { close, connectLayout, context, created, disconnectLayout, editor, events, history, ideaEditor, LISTED_MENTIONS, notificationItems, notifications, opened, pollsPass, reporting, runs, settings, shippedLines, signal, signalEnd, StubTerminal, until, useEditor, useHistory, writeProgress, writeRemoteId } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here the runs on an existing idea.

/** Sets what the stub's editor stands for for the ideas' end notifications, clearing every notification seen. */
function useIdeaEditor(titles: Record<string, string>, active: string[] = [], focused = true): void {
  useEditor({}, [], focused);
  ideaEditor.titles = titles;
  ideaEditor.active = new Set(active);
  ideaEditor.opened.length = 0;
}

test("a run started on an existing idea, the promotion included, is held under the idea's path and handed an end file, and a second start while it goes, a send to Claude Desktop included, starts nothing and brings its terminal forward", async () => {
  useIdeaEditor({});
  events.length = 0;
  const idea = { idea: 'ideas/alpha/' };
  assert.strictEqual(await runs.startAction(context, '/project', idea, 'promote-mission-idea-to-delivery', shippedLines('promote-mission-idea-to-delivery'), { 'idea path': 'ideas/alpha/' }, undefined, 'sonnet medium'), true);
  const run = created[created.length - 1];
  assert.strictEqual(run.name, 'Gurita: promote-mission-idea-to-delivery (ideas/alpha/)');
  assert.ok(run.endFile !== undefined, 'it is handed an end file');
  assert.strictEqual(run.env?.GURITA_IDEA_PATH, 'ideas/alpha/');
  assert.deepStrictEqual(runs.runningIdeas(), ['ideas/alpha/']);
  assert.deepStrictEqual(runs.runningMissions(), [], "it is no mission's run");
  assert.deepStrictEqual(runs.runNotes(), [], 'and is posted to no mission page');
  assert.deepStrictEqual(events, ['started '], 'its start is told');
  const note = runs.ideaRunNote('ideas/alpha/');
  assert.deepStrictEqual([note?.recipe, note?.variant, typeof note?.started], ['promote-mission-idea-to-delivery', 'sonnet medium', 'number']);

  const count = created.length;
  const sent = opened.length;
  const shown = run.shown;
  for (const lines of [shippedLines('review-mission-idea'), ['claude-desktop "/gurita:review-mission-idea --idea <idea path>"; # interactive']]) {
    assert.strictEqual(await runs.startAction(context, '/project', idea, 'review-mission-idea', lines, { 'idea path': 'ideas/alpha/' }), false);
  }
  assert.strictEqual(created.length, count, 'a second start starts nothing');
  assert.strictEqual(opened.length, sent, 'and sends nothing');
  assert.deepStrictEqual(notifications, [runs.IDEA_ALREADY_RUNNING, runs.IDEA_ALREADY_RUNNING]);
  assert.strictEqual(run.shown, shown + 2, "each brings the going run's terminal forward");
  assert.strictEqual(runs.bringRunTerminal(idea), true);
  assert.strictEqual(runs.bringRunTerminal('ideas/alpha/'), false, 'no mission at that path has a run');

  // Another idea, and a mission, are held apart.
  assert.strictEqual(await runs.startAction(context, '/project', { idea: 'ideas/beta/' }, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/beta/' }), true);
  const other = created[created.length - 1];
  runs.startChain(context, '/project', 'ideas/mission_gamma/', 'review', ['echo review'], { path: 'ideas/mission_gamma/' });
  const mission = created[created.length - 1];
  assert.deepStrictEqual(runs.runningIdeas(), ['ideas/alpha/', 'ideas/beta/']);
  assert.deepStrictEqual(runs.runningMissions(), ['ideas/mission_gamma/']);
  for (const terminal of [run, other, mission]) {
    close(terminal);
  }
  assert.deepStrictEqual(runs.runningIdeas(), []);

  // A run that opens a new idea belongs to nothing.
  assert.strictEqual(await runs.startAction(context, '/project', undefined, 'discuss-new-mission-idea', shippedLines('discuss-new-mission-idea'), { 'idea description': 'Talk one through.' }), true);
  const opening = created[created.length - 1];
  assert.strictEqual(opening.name, 'Gurita: discuss-new-mission-idea');
  assert.strictEqual(opening.endFile, undefined, 'it is handed no end file');
  assert.deepStrictEqual(runs.runningIdeas(), [], 'and is held for no idea');
  close(opening);
});

test("an idea is released the moment its run's end file stands, its terminal still open, and waits on the user only while a run of it stopped, none is going, and that run's terminal is open", async () => {
  useIdeaEditor({});
  const idea = { idea: 'ideas/alpha/' };
  const start = (): StubTerminal => {
    assert.strictEqual(runs.startChain(context, '/project', idea, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/alpha/' }), true);
    return created[created.length - 1];
  };
  const released = (): Promise<void> => until(() => runs.runningIdeas().length === 0, 'the idea is released at the end file');

  const stopped = start();
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'a run going is no wait');
  events.length = 0;
  signal(stopped, 'stopped');
  await released();
  assert.deepStrictEqual(events, ['ended '], 'the end is told at the end file');
  assert.strictEqual(stopped.disposed, 0, 'the terminal is left open');
  assert.strictEqual(runs.ideaRunNote('ideas/alpha/'), undefined);
  assert.deepStrictEqual(runs.stoppedIdeas(), ['ideas/alpha/'], 'a stopped run whose terminal is open waits');
  assert.deepStrictEqual([runs.stoppedMissions(), runs.waitingMissions()], [[], []], 'no mission does');

  const finished = start();
  assert.strictEqual(stopped.disposed, 1, 'a new run closes the waiting terminal first');
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'and ends the wait');
  signal(finished);
  await released();
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'a finished run whose terminal is open is no wait');
  close(finished);

  const left = start();
  signal(left, 'stopped');
  await released();
  assert.deepStrictEqual(runs.stoppedIdeas(), ['ideas/alpha/']);
  close(left);
  assert.deepStrictEqual(runs.stoppedIdeas(), [], "the terminal's close ends the wait");

  const killed = start();
  close(killed);
  assert.deepStrictEqual(runs.ideaLastRun('ideas/alpha/'), { outcome: 'stopped' }, 'a run closed before its end file stood is reported stopped');
  assert.deepStrictEqual(runs.stoppedIdeas(), [], 'and waits on no one');
});

test("an idea's last run is reported by how it ended alone, with a stopped chain's recipe line and skill, no commit read, until its next run starts, and on a connected project it is reported as the idea's run", async () => {
  useIdeaEditor({});
  useHistory('1111111111111111111111111111111111111111', 1);
  reporting.connected = true;
  reporting.told.length = 0;
  try {
    const idea = { idea: 'ideas/alpha/' };
    runs.startChain(context, '/project', idea, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/alpha/' });
    const stopped = created[created.length - 1];
    assert.strictEqual(runs.ideaLastRun('ideas/alpha/'), undefined, "a run's start clears the report before it");
    assert.ok(stopped.progressFile !== undefined);
    const [started] = reporting.told.map((each) => JSON.parse(each.slice('started '.length)));
    assert.deepStrictEqual([started.mission, started.idea, started.recipe], ['ideas/alpha/', true, 'review-mission-idea']);
    signalEnd(stopped, { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' });
    await until(() => runs.runningIdeas().length === 0, 'the run ends');
    assert.deepStrictEqual(runs.ideaLastRun('ideas/alpha/'), { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' });
    close(stopped);
    assert.ok(runs.ideaLastRun('ideas/alpha/') !== undefined, "the report outlives the terminal's close");
    runs.startChain(context, '/project', idea, 'review-mission-idea', shippedLines('review-mission-idea'), { 'idea path': 'ideas/alpha/' });
    const finished = created[created.length - 1];
    signalEnd(finished, { outcome: 'finished' });
    await until(() => runs.runningIdeas().length === 0, 'the next run ends');
    assert.deepStrictEqual(runs.ideaLastRun('ideas/alpha/'), { outcome: 'finished' });
    close(finished);
    assert.deepStrictEqual([history.heads, history.reads], [[], []], 'git is read for neither');
    assert.deepStrictEqual(reporting.told.filter((each) => each.startsWith('ended ')), [
      'ended review-mission-idea {"end":{"outcome":"stopped","line":1,"total":1,"skill":"review-mission-idea"}}',
      'ended review-mission-idea {"end":{"outcome":"finished"}}',
    ]);
    assert.deepStrictEqual(runs.lastRunReports().filter((report) => report.mission.startsWith('ideas/alpha/')), [], "nor noted among the missions' last runs");
  } finally {
    reporting.connected = false;
    useHistory(undefined, undefined);
  }
});

test("an idea's run holding a headless line notifies its end while the idea's window is not in view, Open idea opening that window, and a run of one interactive line alone notifies nothing", async () => {
  const run = async (name: string, document: { outcome: string; line?: number; total?: number; skill?: string }): Promise<void> => {
    runs.startChain(context, '/project', { idea: 'ideas/alpha/' }, name, shippedLines(name), { 'idea path': 'ideas/alpha/' });
    const terminal = created[created.length - 1];
    signalEnd(terminal, document);
    await until(() => runs.runningIdeas().length === 0, `the ${name} run ends`);
    await pollsPass();
    close(terminal);
  };
  try {
    const titles = { 'ideas/alpha/': 'Alpha idea' };
    useIdeaEditor(titles, ['ideas/beta/']);
    editor.choose = runs.OPEN_IDEA_ACTION;
    await run('review-mission-idea', { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' });
    assert.deepStrictEqual(notifications, ['Alpha idea: review-mission-idea stopped at line 1 of 1 (review-mission-idea).'], 'told once');
    assert.deepStrictEqual(notificationItems, [[runs.OPEN_IDEA_ACTION]]);
    assert.deepStrictEqual(ideaEditor.opened, ['ideas/alpha/'], "the button opens the idea's window");
    assert.deepStrictEqual(editor.opened, [], "and no mission's");

    useIdeaEditor(titles, ['ideas/alpha/']);
    await run('promote-mission-idea-to-delivery', { outcome: 'finished' });
    assert.deepStrictEqual(notifications, [], "nothing is told while the idea's window is in view");

    useIdeaEditor(titles, ['ideas/alpha/'], false);
    await run('promote-mission-idea-to-delivery', { outcome: 'finished' });
    assert.deepStrictEqual(notifications, ['Alpha idea: promote-mission-idea-to-delivery finished.'], 'VS Code not focused, it is');

    useIdeaEditor(titles);
    for (const name of ['discuss-in-mission-idea-context', 'discuss-in-mission-idea-context-on-decision']) {
      await run(name, { outcome: 'finished' });
    }
    assert.deepStrictEqual(notifications, [], 'a run of one interactive line alone tells nothing');
  } finally {
    useIdeaEditor({});
  }
});

test("on a connected project every run on an existing idea is handed a progress file and --remote-control, named for the idea's title, or its path, and the action, its other arguments an unconnected run's, while an unconnected project's, and the run that opens a new idea, are handed neither", async () => {
  const names = ['review-mission-idea', 'discuss-mission-idea-open-question-with-input', 'discuss-in-mission-idea-context', 'discuss-in-mission-idea-context-on-decision', 'promote-mission-idea-to-delivery'];
  const startAll = async (): Promise<StubTerminal[]> => {
    const count = created.length;
    for (const name of names) {
      await runs.startAction(context, '/project', { idea: 'ideas/alpha/' }, name, shippedLines(name), { 'idea path': 'ideas/alpha/', 'Short Title': 'Where It Lives' });
      close(created[created.length - 1]);
    }
    return created.slice(count);
  };
  const opening = async (): Promise<StubTerminal> => {
    await runs.startAction(context, '/project', undefined, 'discuss-new-mission-idea', shippedLines('discuss-new-mission-idea'), { 'idea description': 'Talk one through.' });
    const terminal = created[created.length - 1];
    close(terminal);
    return terminal;
  };
  try {
    useIdeaEditor({ 'ideas/alpha/': 'Alpha idea' });
    reporting.connected = true;
    const connected = await startAll();
    assert.deepStrictEqual(connected.map((terminal) => terminal.remoteControl?.name), names.map((name) => `Alpha idea · ${name}`));
    assert.ok(connected.every((terminal) => terminal.progressFile !== undefined && terminal.endSessionFile === undefined));
    reporting.told.length = 0;
    const opened = await opening();
    assert.deepStrictEqual([opened.endFile, opened.progressFile, opened.remoteControl], [undefined, undefined, undefined], 'it has no idea to belong to');
    assert.deepStrictEqual(reporting.told, [], 'and is reported to no one');
    useIdeaEditor({});
    assert.strictEqual((await startAll())[0].remoteControl?.name, 'ideas/alpha/ · review-mission-idea');

    reporting.connected = false;
    reporting.told.length = 0;
    const unconnected = await startAll();
    assert.ok(unconnected.every((terminal) => terminal.endFile !== undefined && terminal.progressFile === undefined && terminal.remoteControl === undefined));
    assert.deepStrictEqual(reporting.told, []);
    assert.deepStrictEqual(connected.map((terminal) => terminal.args), unconnected.map((terminal) => terminal.args));
    assert.deepStrictEqual(connected.map((terminal) => terminal.env), unconnected.map((terminal) => terminal.env));
    assert.deepStrictEqual((await opening()).args, opened.args);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useIdeaEditor({});
  }
});

test("a connected idea's interactive session stands with its way in on the idea's post while it is open and nowhere once it is left, and a stopped run of the idea waits in needs-you until another run starts or its terminal is closed", async () => {
  const { parseIdeaDocument } = require('../ideaDocument') as typeof import('../ideaDocument');
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const path = 'ideas/spark/';
  const document = parseIdeaDocument('# Spark\n\n## Goal\n\nA goal.\n\n## Open questions\n\n### Where It Lives\n\nWhere?\n');
  const LIST = 'find it under its name in the session list, <https://claude.ai/code>.';
  const OPEN = 'The session **Spark · discuss-in-mission-idea-context** is open for Remote Control: ';
  const PLAIN = '**Open questions** standing.\nOpen questions: 1';
  try {
    const layout = await connectLayout('lib/mission_beside/', 'Beside', { path, title: 'Spark', document, state: { state: 'open-questions', count: 1 } });
    useIdeaEditor({ [path]: 'Spark' });
    const { server } = layout;
    const content = (): string => server.postsIn('development-ideas')[0].message.content;
    const start = async (name: string): Promise<StubTerminal> => {
      await runs.startAction(context, '/project', { idea: path }, name, shippedLines(name), { 'idea path': path, 'Short Title': 'Where It Lives' });
      return created[created.length - 1];
    };
    assert.strictEqual(content(), PLAIN);

    const talk = await start('discuss-in-mission-idea-context');
    writeProgress(talk, 1, 1, 'discuss-in-mission-idea-context');
    await until(() => content() === `${PLAIN}\n${OPEN}${LIST}`, 'the way in is drawn');
    writeRemoteId(talk, 'session_01Spark');
    await until(() => content() === `${PLAIN}\n${OPEN}open it at <https://claude.ai/code/session_01Spark>, or ${LIST}`, 'with the direct link once its id is known');
    signalEnd(talk, { outcome: 'finished', ended_on: null } as never);
    await until(() => content() === PLAIN, 'the session left, its way in is taken out');
    await layout.keep();
    assert.deepStrictEqual(layout.posted(), [], 'neither the session, the finished run, nor the open question is a wait');
    close(talk);

    const stop = async (): Promise<StubTerminal> => {
      const run = await start('review-mission-idea');
      writeProgress(run, 1, 1, 'review-mission-idea');
      signalEnd(run, { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea', ended_on: 'No idea resolved' } as never);
      await until(() => server.inbox().length === 1, 'the stop waits');
      return run;
    };
    const first = await stop();
    assert.strictEqual(
      server.inbox()[0].content,
      `${LISTED_MENTIONS} **Spark**: review-mission-idea stopped at line 1 of 1 (review-mission-idea). It is settled at the machine.\nRun ended on: No idea resolved`,
    );
    assert.strictEqual(content(), PLAIN, 'the post says nothing of it');
    const next = await start('review-mission-idea');
    assert.strictEqual(first.disposed, 1);
    await until(() => server.inbox().length === 0, 'another run of the idea ends the wait');
    signalEnd(next, { outcome: 'finished', ended_on: null } as never);
    await until(() => runs.runningIdeas().length === 0, 'it finishes');
    close(next);
    const last = await stop();
    close(last);
    await layout.keep();
    assert.deepStrictEqual(server.inbox(), [], 'so does closing its terminal');
    assert.deepStrictEqual(layout.lines()[0], '**Idle** at its next step.', "the mission beside it is told of none of the idea's runs");
    await layout.end();
  } finally {
    useIdeaEditor({});
    disconnectLayout();
  }
});
