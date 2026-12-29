import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { close, connectLayout, context, created, disconnectLayout, HEADLESS_LINE, INTERACTIVE_LINE, LISTED_MENTIONS, LISTED_USERS, pollsPass, reporting, runs, settings, signal, signalEnd, StubTerminal, taskProject, until, useEditor, useHistory, writeProgress, writeRemoteId, writeReopened, writeSessions } from './runsEditor';

// The run path over the stub of `runsEditor.ts`, here the Remote Control input, and the way into a
// session it opens.

test("on a connected project a chain and the task run are handed --remote-control after the progress file, named for the mission's title and the action, with the id file beside the end file, while Auto-assign, an unconnected project's runs, and a run of no mission are handed none, their other arguments unchanged", async () => {
  const mission = 'lib/mission_remote/';
  /** A run's arguments with the session's own temporary files, which differ from run to run, written as their option alone. */
  const shape = (terminal: StubTerminal): string[] =>
    (terminal.args ?? []).map((arg, index, all) => (['--finished-file', '--pause-file', '--session-file'].includes(all[index - 1] ?? '') ? '<file>' : arg));
  const startAll = async (): Promise<StubTerminal[]> => {
    const count = created.length;
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission }, undefined, 'default');
    close(created[created.length - 1]);
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission]);
    close(created[created.length - 1]);
    runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
    close(created[created.length - 1]);
    let chain: StubTerminal | undefined;
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', ['echo derive'], { path: mission }, () => undefined, 'default');
    chain = created[created.length - 1];
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', ['loop', '--mission', mission], chain as never);
    close(chain);
    close(created[created.length - 1]);
    chain = undefined;
    return created.slice(count);
  };
  try {
    useEditor({ [mission]: 'Remote reach' });
    reporting.connected = true;
    const connected = await startAll();
    assert.deepStrictEqual(
      connected.map((terminal) => terminal.remoteControl?.name),
      ['Remote reach · Review requirements', 'Remote reach · Complete tasks', undefined, 'Remote reach · Derive and complete tasks', 'Remote reach · Derive and complete tasks'],
      'a chain and a task run are named for the title and the action, a run following another for the action it follows, and Auto-assign is handed none',
    );
    for (const terminal of connected.filter((each) => each.remoteControl !== undefined)) {
      assert.strictEqual(terminal.remoteControl?.file, path.join(path.dirname(terminal.endFile as string), 'remote-id'));
    }

    reporting.connected = false;
    const unconnected = await startAll();
    assert.deepStrictEqual(unconnected.map((terminal) => terminal.remoteControl), [undefined, undefined, undefined, undefined, undefined], 'an unconnected project passes nothing');
    assert.deepStrictEqual(connected.map(shape), unconnected.map(shape), 'every other argument as the unconnected run has it');
    assert.deepStrictEqual(connected.map((terminal) => terminal.env), unconnected.map((terminal) => terminal.env));

    // A run of a mission no longer live, held under a finished mission's path, is named for that path.
    reporting.connected = true;
    useEditor({});
    await runs.startAction(context, '/project', 'lib/mission_done/', 'Look back', [INTERACTIVE_LINE], { path: 'lib/mission_done/' });
    const done = created[created.length - 1];
    assert.strictEqual(done.remoteControl?.name, 'lib/mission_done/ · Look back');
    close(done);

    await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', [INTERACTIVE_LINE], { 'idea path': 'ideas/alpha/' });
    const noMission = created[created.length - 1];
    assert.strictEqual(noMission.remoteControl, undefined, 'a run of no mission is handed none');
    close(noMission);
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
  }
});

test("a connected chain reaching its closing interactive claude line shows the session's name and the session list's link on its mission's post, the link composed from the id added once it is written, and nothing in needs-you, the way in gone once the run ended", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const mission = 'lib/mission_reached/';
  const LIST = 'find it under its name in the session list, <https://claude.ai/code>.';
  const OPEN = 'The session **Reached · Review requirements** is open for Remote Control: ';
  try {
    const layout = await connectLayout(mission, 'Reached');
    const { server, state, runLine } = layout;
    const session = (): string | undefined => layout.lines().find((line) => line.startsWith('The session '));
    useHistory('abc1234', 0);

    await runs.startAction(context, '/project', mission, 'Review requirements', [HEADLESS_LINE, INTERACTIVE_LINE], { path: mission });
    const linked = created[created.length - 1];
    writeProgress(linked, 1, 2, 'review-mission-requirements');
    await until(() => runLine()?.includes('line 1 of 2') === true, 'at its headless line');
    assert.strictEqual(session(), undefined, 'a headless line opens no session');
    writeProgress(linked, 2, 2, 'recommend-all-open-questions');
    await until(() => session() !== undefined, 'at its interactive line, the session stands on the post');
    assert.strictEqual(session(), `${OPEN}${LIST}`, 'before the id is written: the name and the list link');
    writeRemoteId(linked, 'session_01AbCdEf');
    await until(() => session() === `${OPEN}open it at <https://claude.ai/code/session_01AbCdEf>, or ${LIST}`, 'after it: the composed link beside them');
    assert.strictEqual(state(), 'running', "a chain's session is no wait");
    const before = server.sent.length;
    await pollsPass();
    assert.strictEqual(server.sent.length, before, 'an id read again sends nothing');
    signalEnd(linked, { outcome: 'finished', ended_on: null } as never);
    await until(() => runLine() === 'Last run: Review requirements finished', 'finished');
    assert.strictEqual(session(), undefined, 'the session left, no way into it stands');
    close(linked);
    assert.deepStrictEqual(layout.posted(), [], 'no one was mentioned');
    await layout.end();

    // An unconnected project's chain is handed no Remote Control input and draws nothing.
    const sent = server.sent.length;
    reporting.connected = false;
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission });
    const quiet = created[created.length - 1];
    assert.strictEqual(quiet.remoteControl, undefined);
    signal(quiet);
    await pollsPass();
    close(quiet);
    assert.strictEqual(server.sent.length, sent);
  } finally {
    disconnectLayout();
  }
});

test('on a connected project the task run, of Complete tasks and of Derive and complete tasks alike, is handed --end-session-file after the Remote Control input, named end-session beside the end file, while a chain, one holding an interactive line among them, Auto-assign, a run of no mission, and an unconnected project are handed none', async () => {
  const mission = 'lib/mission_ending/';
  const taskRunArgs = ['loop', '--mission', mission];
  /** The task run's arguments with its own temporary files, which differ from run to run, written as their option alone. */
  const shape = (terminal: StubTerminal): string[] =>
    (terminal.args ?? []).map((arg, index, all) => (['--pause-file', '--session-file'].includes(all[index - 1] ?? '') ? '<file>' : arg));
  try {
    useEditor({ [mission]: 'Ending' });
    reporting.connected = true;
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', taskRunArgs);
    const taskRun = created[created.length - 1];
    assert.strictEqual(taskRun.endSessionFile, path.join(path.dirname(taskRun.endFile as string), 'end-session'), 'the task run is handed one');
    close(taskRun);
    runs.startChainThen(context, '/project', mission, 'Derive and complete tasks', [HEADLESS_LINE], { path: mission }, () => undefined);
    const chained = created[created.length - 1];
    assert.strictEqual(chained.endSessionFile, undefined, 'the chain of Derive and complete tasks is handed none');
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', taskRunArgs, chained as never);
    const following = created[created.length - 1];
    assert.strictEqual(following.endSessionFile, path.join(path.dirname(following.endFile as string), 'end-session'), 'the task run that follows it is handed one');
    close(chained);
    close(following);
    for (const lines of [[HEADLESS_LINE, INTERACTIVE_LINE], [HEADLESS_LINE]]) {
      await runs.startAction(context, '/project', mission, 'Review requirements', lines, { path: mission });
      const chain = created[created.length - 1];
      assert.ok(chain.remoteControl !== undefined, 'a chain is still handed the Remote Control input');
      assert.strictEqual(chain.endSessionFile, undefined, 'but no end-session request file, whatever its lines');
      close(chain);
    }
    runs.startAssignRun(context, '/project', mission, 'Auto-assign', ['assign', '--line', 'x'], () => false, () => undefined);
    const assign = created[created.length - 1];
    assert.strictEqual(assign.endSessionFile, undefined, 'Auto-assign is handed none');
    close(assign);
    await runs.startAction(context, '/project', undefined, 'promote-mission-idea-to-delivery', [INTERACTIVE_LINE], { 'idea path': 'ideas/alpha/' });
    const noMission = created[created.length - 1];
    assert.strictEqual(noMission.endSessionFile, undefined, 'a run of no mission is handed none');
    close(noMission);

    reporting.connected = false;
    runs.startTaskRun(context, '/project', mission, 'Complete tasks', taskRunArgs);
    const unconnected = created[created.length - 1];
    assert.strictEqual(unconnected.endSessionFile, undefined, 'an unconnected project hands none');
    assert.deepStrictEqual(shape(unconnected), shape(taskRun), 'its other arguments as the connected task run has them');
    close(unconnected);
    assert.deepStrictEqual(runs.endableSessions(), [], 'no session is endable once the runs ended');
  } finally {
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
  }
});

test("on a connected project a task reopened on Claude Code waits in needs-you with the way into its session and End session, posted once its session's id is known and removed once the session is left, a click from a listed user writing the task run's end-session request file and typing nothing into its terminal, while a click once it was left is stale, and a task reopened on Codex and a chain's session carry no button", async () => {
  settings[runs.AUTO_CLOSE_SETTING] = false;
  const { END_SESSION_LABEL, END_SESSION_MADE, endSessionButtons, endSessionKey } = require('../discordInbox') as typeof import('../discordInbox');
  const { STALE, NOT_LISTED, answerInteraction } = require('../discordInteractions') as typeof import('../discordInteractions');
  const mission = 'lib/mission_ended/';
  const { root, list, taskContext } = taskProject(mission);
  try {
    const layout = await connectLayout(mission, 'Ended');
    const { server, state, runLine } = layout;
    /** The buttons a click resolves against, as `drawnButtons` in `discordMissions.ts` draws them. */
    const drawn = () => endSessionButtons(runs.endableSessions(), runs.requestEndSession);
    /** Clicks the button whose key is `key` as the user `user`, giving what it came to and the words it was answered with. */
    const click = async (key: string, user = LISTED_USERS[0]): Promise<{ outcome: string; answer?: string }> => {
      const before = server.sent.length;
      const outcome = await answerInteraction(
        { id: '7700000000000000007', application_id: '1100000000000000001', type: 3, token: 'interaction-token', data: { custom_id: key }, member: { user: { id: user } }, message: { id: '1', channel_id: '2' } },
        { rest: layout.rest, actingUsers: LISTED_USERS, buttons: drawn, redraw: () => undefined },
      );
      return { outcome, answer: server.sent.slice(before).find((each) => each.route.startsWith('/interactions/'))?.body.data?.content };
    };
    useHistory('abc1234', 0);

    list('Add The Parser', 'Write The Docs');
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission, '--default', 'claude', 'opus', 'high']);
    const run = created[created.length - 1];
    const request = run.endSessionFile as string;
    assert.ok(request !== undefined, 'the task run is handed its end-session request file as it starts');
    const now = Math.floor(Date.now() / 1000);
    writeSessions(run, [{ title: 'Add The Parser', harness: 'claude', started: now - 60 }]);
    await until(() => runLine()?.endsWith(' · on Add The Parser') === true, 'the task in flight');
    assert.deepStrictEqual(drawn(), [], 'no End session is drawn before the session is reopened');

    writeReopened(run, { title: 'Add The Parser', harness: 'claude', ended_on: null });
    await until(() => drawn().length === 1 && state() === 'waiting', 'the session reopened, the post showing the wait');
    const [button] = drawn();
    const started = (runs.endableSessions()[0] as { run: { started: number } }).run.started;
    assert.deepStrictEqual([button.label, button.key], [END_SESSION_LABEL, endSessionKey({ mission, started }, { task: 'Add The Parser' })]);
    await layout.keep();
    assert.deepStrictEqual(server.inbox(), [], "its message is held while the session's id is awaited");
    writeRemoteId(run, 'session_02XyZ');
    await until(() => server.inbox().length === 1, 'posted once the id is written');
    assert.strictEqual(
      server.inbox()[0].content,
      `${LISTED_MENTIONS} **Ended**: the task **Add The Parser** was handed to you. The session **Ended · Complete tasks** of the task **Add The Parser** is open for Remote Control: open it at <https://claude.ai/code/session_02XyZ>, or find it under its name in the session list, <https://claude.ai/code>.`,
    );
    assert.deepStrictEqual(server.inbox()[0].components, [{ type: 1, components: [{ type: 2, style: 2, label: 'End session', custom_id: button.key }] }]);

    assert.deepStrictEqual(await click(button.key, '3300000000000000009'), { outcome: 'unlisted', answer: NOT_LISTED }, 'a user not listed ends nothing');
    assert.strictEqual(fs.existsSync(request), false);
    assert.strictEqual(runs.requestEndSession(mission, started, 'Write The Docs'), runs.SESSION_NOT_OPEN, 'a request for a task whose session is not open ends nothing');
    assert.strictEqual(fs.existsSync(request), false);
    const terminalArgs = [...(run.args ?? [])];
    assert.deepStrictEqual(await click(button.key), { outcome: 'requested', answer: END_SESSION_MADE });
    assert.strictEqual(fs.existsSync(request), true, "the click writes the task run's end-session request file");
    assert.deepStrictEqual(run.args, terminalArgs, 'nothing about the terminal changes');
    assert.strictEqual(run.disposed, 0, 'and it is not disposed of');

    // The runner takes the request, ends the session, and, its completion commit standing, goes on to the next task.
    fs.rmSync(request);
    fs.rmSync(run.remoteControl?.file as string, { force: true });
    writeReopened(run, undefined);
    await until(() => server.inbox().length === 0, 'the session left, its message is removed');
    assert.deepStrictEqual(drawn(), [], 'no End session is drawn once the session was left');
    assert.deepStrictEqual(await click(button.key), { outcome: 'stale', answer: STALE }, 'a click once it was left is stale');
    assert.strictEqual(fs.existsSync(request), false, 'and writes nothing');

    // The next task, reopened on Codex, waits at the machine: nothing ends it from Discord.
    list('Write The Docs');
    writeSessions(run, [
      { title: 'Add The Parser', harness: 'claude', started: now - 60 },
      { title: 'Write The Docs', harness: 'codex', started: now - 5 },
    ]);
    writeReopened(run, { title: 'Write The Docs', harness: 'codex', ended_on: null });
    await until(() => server.inbox().some((each) => each.content.includes('the task **Write The Docs** was handed to you. Its session on Codex waits')), 'the second task handed over at once');
    assert.strictEqual(server.inbox()[0].components?.length ?? 0, 0, 'with no button');
    assert.deepStrictEqual(drawn(), [], 'a task reopened on Codex carries no End session');
    assert.strictEqual(runs.requestEndSession(mission, started, 'Write The Docs'), runs.SESSION_NOT_OPEN);
    signalEnd(run, { outcome: 'stopped', ended_on: null } as never);
    await until(() => state() === 'stopped', 'the run stopped, as when a session is left at the machine');
    close(run);

    // A chain's session is left at the machine or through Remote Control: no button stands for it.
    await runs.startAction(context, '/project', mission, 'Review requirements', [INTERACTIVE_LINE], { path: mission });
    const chain = created[created.length - 1];
    writeProgress(chain, 1, 1, 'recommend-all-open-questions');
    await until(() => layout.lines().some((line) => line.startsWith('The session **Ended · Review requirements** is open')), "the chain's session stands on the post");
    assert.deepStrictEqual(drawn(), []);
    assert.deepStrictEqual(server.inbox(), []);
    signalEnd(chain, { outcome: 'finished' });
    await pollsPass();
    close(chain);
    await layout.end();
  } finally {
    disconnectLayout();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the remote session's id of a task reopened on Claude Code is told once, from that session's own transcript or from the id file, whichever gives it first, a record the transcript held before the reopening and the transcript of a task reopened on Codex naming none", async () => {
  const mission = 'lib/mission_linked/';
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-linked-task-run-'));
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-linked-home-'));
  const projects = path.join(fakeHome, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
  fs.mkdirSync(projects, { recursive: true });
  /** Appends `records` to the transcript of the session `id`, one per line, as Claude Code does. */
  const transcribe = (id: string, ...records: unknown[]): void =>
    fs.appendFileSync(path.join(projects, `${id}.jsonl`), records.map((each) => `${JSON.stringify(each)}\n`).join(''));
  const bridgeSession = (id: string) => ({ type: 'bridge-session', sessionId: 'any', bridgeSessionId: `cse_${id}`, lastSequenceNum: 0 });
  const bridgeStatus = (id: string) => ({
    type: 'system',
    subtype: 'bridge_status',
    content: `/remote-control is active · Continue here, on your phone, or at https://claude.ai/code/session_${id}`,
    url: `https://claude.ai/code/session_${id}`,
  });
  const taskContext = { ...context, workspaceState: { get: () => undefined, update: () => Promise.resolve() } } as unknown as import('vscode').ExtensionContext;
  const linked = (): string[] => reporting.told.filter((each) => each.startsWith('session linked'));
  const opened = (): string[] => reporting.told.filter((each) => each.startsWith('session opened'));
  const NAME = 'Linked · Complete tasks';
  const TITLES = ['Status First', 'Session First', 'File First', 'On Codex'];
  try {
    process.env.HOME = fakeHome;
    reporting.connected = true;
    reporting.told.length = 0;
    useEditor({ [mission]: 'Linked' });
    runs.startTaskRun(taskContext, root, mission, 'Complete tasks', ['loop', '--mission', mission]);
    const run = created[created.length - 1];
    /** Reaches the task at `index`, whose session is `session-<index>`, and reopens it for the person. */
    const reopen = async (index: number): Promise<void> => {
      const harness = (at: number): string => (at === 3 ? 'codex' : 'claude');
      writeSessions(run, TITLES.slice(0, index + 1).map((title, at) => ({ title, harness: harness(at), started: 1764251405 + at })));
      writeReopened(run, { title: TITLES[index], harness: harness(index), ended_on: null });
      const told = `reopened Complete tasks ${JSON.stringify({ title: TITLES[index], harness: harness(index) })}`;
      await until(() => reporting.told.includes(told), `${TITLES[index]} reopened`);
    };
    /** Ends the reopened task, the runner taking its progress file and its id file away. */
    const end = async (): Promise<void> => {
      fs.rmSync(run.remoteControl?.file as string, { force: true });
      writeReopened(run, undefined);
      const before = reporting.told.length;
      await until(() => reporting.told.slice(before).some((each) => each.startsWith('session left')), 'the session left');
    };

    // The transcript gives the id first, by its `bridge_status` record; the hook's file then tells nothing more.
    transcribe('session-0', { type: 'user', message: { content: 'Go' } }, bridgeSession('01Earlier'), bridgeStatus('01Earlier'));
    await reopen(0);
    await pollsPass();
    assert.strictEqual(opened().length, 1);
    assert.deepStrictEqual(linked(), [], 'what the transcript held before the reopening names no open session');
    transcribe('session-0', { type: 'user', message: { content: 'https://claude.ai/code/session_01Quoted' } }, bridgeStatus('01Status'));
    await until(() => linked().length === 1, 'the link told from the transcript');
    assert.deepStrictEqual(linked(), [`session linked Complete tasks ${NAME} session_01Status`]);
    transcribe('session-0', bridgeSession('01Status'));
    writeRemoteId(run, 'session_01Status');
    await pollsPass();
    assert.strictEqual(linked().length, 1, 'the id file holding it later tells nothing more');
    await end();

    // The transcript gives it first by its `bridge-session` record, in the form the link takes.
    transcribe('session-1', { type: 'user', message: { content: 'Go' } });
    await reopen(1);
    await pollsPass();
    transcribe('session-1', bridgeSession('02Session'));
    await until(() => linked().length === 2, 'the link told from the transcript');
    assert.strictEqual(linked()[1], `session linked Complete tasks ${NAME} session_02Session`);
    transcribe('session-1', bridgeStatus('02Session'));
    writeRemoteId(run, 'session_02Session');
    await pollsPass();
    assert.strictEqual(linked().length, 2);
    await end();

    // The id file gives it first; the transcript's records then tell nothing more.
    transcribe('session-2', { type: 'user', message: { content: 'Go' } });
    await reopen(2);
    await pollsPass();
    assert.strictEqual(linked().length, 2);
    writeRemoteId(run, 'session_03File');
    await until(() => linked().length === 3, 'the link told from the id file');
    assert.strictEqual(linked()[2], `session linked Complete tasks ${NAME} session_03File`);
    transcribe('session-2', bridgeSession('03File'), bridgeStatus('03File'));
    await pollsPass();
    assert.strictEqual(linked().length, 3, 'the transcript holding it later tells nothing more');
    await end();

    // A task reopened on Codex opens no session, so nothing is read for it.
    await reopen(3);
    transcribe('session-3', bridgeSession('04Codex'), bridgeStatus('04Codex'));
    await pollsPass();
    assert.strictEqual(opened().length, 3);
    assert.strictEqual(linked().length, 3);
    close(run);
  } finally {
    process.env.HOME = home;
    reporting.connected = false;
    reporting.told.length = 0;
    useEditor({});
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});
