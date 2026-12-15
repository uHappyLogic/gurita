// Where the Discord bridge meets the extension. While this project is connected to Discord, what
// stands there for its missions and ideas is kept (`keepLayout` in `discordLayout.ts`): a message in
// `needs-you` per open wait, a post in `active-missions` per live mission, a post in
// `finished-missions` per mission finished since its post was made, and a post in
// `development-ideas` per idea. A project not connected, its
// token, its server, or its category's id missing, a Disconnect marking it, or an earlier layout
// standing in its category, sends nothing, and neither does a read still pending or failed. The last,
// a project at rest until its rebuild, is told in one notification as the window activates
// (`tellLayoutChanged`, called by `extension.ts`), whose action opens the Settings window as a fault's
// does. A keeping running as Disconnect is clicked sends
// nothing further: each request it still makes is refused unsent, so nothing of it is remembered as
// done, and none of its refusals is told.
//
// **When.** A keeping is made after every re-read the session's live read keeps (`onSessionRead` in
// `pane.ts`), every time the running missions are posted afresh (`onRunningPosted`), a run's start,
// which no re-read follows, its end, and a pause requested or withdrawn, each time what is held of a
// mission's or an idea's run changes, at the end of every **Set up Discord** that passed, and in every
// rebuild once the new channels stand, as a setup's (`settingsWindow.ts`). They run one at a time, those asked for
// meanwhile made as one (`SerialKeeper` in `discordKeeping.ts`), none beside a rebuild's removal
// (`aloneFromKeepings`), and each takes what it draws at the moment it starts, all at once: the live
// read, the runs going and stopped, and what is held of each run. A post's counts and the link to its
// goal are read after that, from the project root the read reads (`readDoneText`, `readWholeGoal`), as
// are the finished missions where a mission whose post is kept is gone from the read
// (`readFinishedMissions` and `readFinishedSummary` in `finishedMissions.ts`).
//
// **What a run tells** is held by `MissionRuns` in `discordRunFacts.ts` and sent nowhere by itself:
// `missionRunReports`, handed to `registerRuns` by `extension.ts`, hands it every report, and each
// change it tells makes a keeping, which draws the run on its mission's post and what it waits on in
// `needs-you`. A run started on an idea is held apart, in a `MissionRuns` of the ideas' own: its open
// sessions are drawn on the idea's post, and its stop, while its terminal is open (`stoppedIdeas`), in
// `needs-you`. A run of either is handed a progress file, and `--remote-control` with it, only while
// this project is connected as it starts (`connectedNow`), read without waiting from the bridge
// standing open, which only a connected project's activation or setup opens and Disconnect closes, and
// the store holding the server's and the category's ids with no Disconnect's mark and no earlier
// layout.
//
// **What is refused.** What a refused post or edit shows gone is made again by the keeping itself
// (`discordFaults.ts` names where). What it cannot repair is a fault, a bot removed from the server, a
// withdrawn permission, a deleted category, or a repair itself refused, sorted from the refusals the
// keeping's request layer meets (`FaultWatch`), and each is shown in one error notification naming it,
// with the first refusal met of it, whose **Open Discord settings** opens the Settings window at its
// Discord section, where the check and **Set up Discord** stand (`openSettings` in
// `settingsWindow.ts`): once, until a keeping that lands a request meets none of it, and again at every
// setup. A refusal sorted into a fault is told by it alone. Each other refusal is shown in an error
// notification naming the mission or the idea and Discord's refusal, a setup telling every one and any other
// keeping only those the keeping before it did not meet (`RefusalTeller`). The mission page's notices
// stay those of what would stop a run: no fault is drawn on it.
//
// **The one click.** While the bridge stands, each interaction its Gateway connection receives is
// answered here (`answerInteraction` in `discordInteractions.ts`), under the token held for the project
// at the click and against the list of who may act as the store holds it then. The one button the
// bridge draws is **End session**, on the `needs-you` message of a task reopened on Claude Code, and a
// click resolves against those of the sessions open now (`drawnButtons`), writing the task run's
// end-session request file, so the runner ends the session and goes on as when it is left at the
// machine. A button that outlived its session starts nothing, and a keeping made then removes the
// message it stood on.

import * as vscode from 'vscode';
import { bridgeClient, onBridgeDispatch } from './discordBridge';
import { type Fault, FaultTeller, FaultWatch, OPEN_DISCORD_SETTINGS, RefusalTeller, faultMessage, faultsOf } from './discordFaults';
import type { FinishedRecord } from './discordFinishedPosts';
import { readWholeFile, readWholeGoal, requirementsPath } from './discordGoal';
import type { IdeaRefusal, IdeaRun } from './discordIdeaPosts';
import { endSessionButtons } from './discordInbox';
import { type DrawnButton, INTERACTION_CREATE, answerInteraction } from './discordInteractions';
import { SerialKeeper } from './discordKeeping';
import { keepLayout } from './discordLayout';
import type { PostRefusal } from './discordPosts';
import { DiscordRest, type RequestFunction, defaultRequest } from './discordRest';
import { MissionRuns, readDoneText } from './discordRunFacts';
import { restFor } from './discordSettings';
import { connected, maySend, storedBridgeState, storedToken } from './discordStore';
import { readFinishedMissions, readFinishedSummary } from './finishedMissions';
import { IDEA_NAME } from './ideaDocument';
import { onRunningPosted, onSessionRead, sessionRead, sessionRoot } from './pane';
import { type ReportedRun, type RunReporting, endableSessions, requestEndSession, runningIdeas, runningMissions, stoppedIdeas, stoppedMissions } from './runs';
import { DISCORD_SECTION, openSettings } from './settingsWindow';

/** Where the missions tool the extension bundles stands in it. */
const MISSIONS_TOOL = 'bundled/missions.py';

/** What is held of each mission's run, once the runs are registered with what reports them (`missionRunReports`). */
let missionRuns: MissionRuns | undefined;

/** What is held of each idea's run, by the idea's path, from the same moment. */
let ideaRuns: MissionRuns | undefined;

/** The watch the request layer of every keeping is handed. */
const keepingWatch = new FaultWatch();

/** Which faults to tell, each once until a keeping meets none of it. */
const faultTeller = new FaultTeller();

/** Which other refusals to tell, each once until a keeping meets it no more. */
const refusalTeller = new RefusalTeller();

/** The bot's token held for this project while it is connected, undefined otherwise; a store that cannot be read counts as not connected. */
async function connectedToken(context: vscode.ExtensionContext): Promise<string | undefined> {
  try {
    const token = await storedToken({ secrets: context.secrets, workspaceState: context.workspaceState });
    return connected(token, storedBridgeState(context.workspaceState)) ? token : undefined;
  } catch {
    return undefined;
  }
}

/** Opens the Settings window at its Discord section once the notification `shown` is answered with the action that does. */
function openOnPick(context: vscode.ExtensionContext, shown: Thenable<string | undefined>): void {
  void Promise.resolve(shown).then(
    (picked) => {
      if (picked === OPEN_DISCORD_SETTINGS) {
        openSettings(context, DISCORD_SECTION);
      }
    },
    () => undefined,
  );
}

/**
 * Shows the fault `fault` in one error notification naming it, whose action opens the Settings
 * window at its Discord section, where the check and **Set up Discord** stand.
 */
function tellFault(context: vscode.ExtensionContext, fault: Fault): void {
  openOnPick(context, vscode.window.showErrorMessage(faultMessage(fault), OPEN_DISCORD_SETTINGS));
}

/** The notification of a project at rest, holding an earlier layout in Discord until its rebuild. */
export const LAYOUT_CHANGED_MESSAGE =
  'The layout Gurita keeps in Discord has changed and a rebuild is needed: nothing is sent to Discord for this project until you click Rebuild in the Settings window.';

/** Tells, in one notification opening the Settings window at its Discord section, that this project is at rest until its rebuild. */
export function tellLayoutChanged(context: vscode.ExtensionContext): void {
  openOnPick(context, vscode.window.showWarningMessage(LAYOUT_CHANGED_MESSAGE, OPEN_DISCORD_SETTINGS));
}

/** The notification telling that something standing in Discord for the mission at `mission` could not be kept, with Discord's refusal. */
export function missionRefusedMessage(mission: string, text: string): string {
  return `Gurita could not keep what stands in Discord for the mission ${mission}. ${text}`;
}

/** The notification telling that the post of the idea at `idea` could not be kept, with Discord's refusal. */
export function ideaRefusedMessage(idea: string, text: string): string {
  return `Gurita could not keep what stands in Discord for the idea ${idea}. ${text}`;
}

/**
 * Tells what one keeping under `token` was refused, `atSetup` for the one **Set up Discord** makes:
 * each fault the refusals its request layer met show (`faultsOf`), where the teller says to, and
 * each refusal of `refused` sorted into none.
 */
async function tellRefusals(context: vscode.ExtensionContext, token: string, refused: readonly (PostRefusal | IdeaRefusal)[], atSetup: boolean): Promise<void> {
  const met = keepingWatch.drain();
  const sorted = await faultsOf(met.refused, storedBridgeState(context.workspaceState), restFor(token));
  for (const fault of faultTeller.take(sorted.faults, met.landed, atSetup)) {
    tellFault(context, fault);
  }
  for (const refusal of refusalTeller.take(refused.filter((each) => !sorted.texts.has(each.text)), atSetup)) {
    void vscode.window.showErrorMessage('idea' in refusal ? ideaRefusedMessage(refusal.idea, refusal.text) : missionRefusedMessage(refusal.mission, refusal.text));
  }
}

/** Sends a keeping's requests for as long as the project is not disconnected, each one after that refused unsent. */
function sendWhileConnected(context: vscode.ExtensionContext): RequestFunction {
  return (url, init) =>
    maySend(storedBridgeState(context.workspaceState)) ? defaultRequest(url, init) : Promise.reject(new Error('the project was disconnected'));
}

/** What the run of each idea with one going or stopped leaves to be drawn now, by the idea's path. */
function ideaRunsNow(): Map<string, IdeaRun> {
  const stopped = new Set(stoppedIdeas());
  return new Map([...runningIdeas(), ...stopped].map((idea) => [idea, { stopped: stopped.has(idea), facts: ideaRuns?.facts(idea) ?? { sessions: [] } }]));
}

/** One keeping, drawn from what stands as it starts; nothing is sent while the project is not connected or no read stands. */
async function keepOnce({ context, atSetup }: { context: vscode.ExtensionContext; atSetup?: boolean }): Promise<void> {
  const token = await connectedToken(context);
  const read = sessionRead();
  const root = sessionRoot();
  if (token === undefined || read.state !== 'read' || root === undefined) {
    return;
  }
  const running = new Set(runningMissions());
  const stopped = new Set(stoppedMissions());
  const tool = context.asAbsolutePath(MISSIONS_TOOL);
  const refused = await keepLayout({
    rest: new DiscordRest({ token, request: sendWhileConnected(context), watch: keepingWatch }),
    workspaceState: context.workspaceState,
    missions: read.missions.map(({ mission, documents, workflow, stops }) => ({
      mission,
      documents,
      workflow,
      run: { running: running.has(mission.path), stopped: stopped.has(mission.path), changed: (stops?.changes?.length ?? 0) > 0 },
      facts: missionRuns?.facts(mission.path) ?? { sessions: [] },
    })),
    done: (mission) => readDoneText(root, tool, mission),
    whole: (mission) => readWholeGoal(root, mission).catch(() => ({ path: requirementsPath(mission) })),
    finishes: { read: (gone) => readFinishedRecords(root, tool, gone), busy: running },
    ...(read.ideas.state === 'read'
      ? { ideas: { ideas: read.ideas.ideas, whole: (idea) => readWholeFile(root, `${idea}${IDEA_NAME}`).catch(() => ({ path: `${idea}${IDEA_NAME}` })) } }
      : {}),
    ideaRuns: ideaRunsNow(),
    ...(atSetup === true ? { atSetup } : {}),
  });
  if (!maySend(storedBridgeState(context.workspaceState))) {
    // Disconnected meanwhile: what was refused unsent is no fault, and nothing more is sent to sort it.
    keepingWatch.drain();
    return;
  }
  await tellRefusals(context, token, refused, atSetup === true);
}

/** The one keeper of the window's keepings. */
const keeper = new SerialKeeper(keepOnce);

/**
 * Keeps what stands in Discord for this project's missions and ideas, once any keeping running has ended,
 * `atSetup` for the keeping **Set up Discord** or a rebuild makes, and tells what was refused; resolves once the
 * keeping ended.
 */
export function keepMissionsNow(context: vscode.ExtensionContext, atSetup = false): Promise<void> {
  return keeper.keep({ context, atSetup });
}

/** Runs `work`, a rebuild's removal and making of the channels, once any keeping running has ended, none starting until it ended too. */
export function aloneFromKeepings<T>(work: () => Promise<T>): Promise<T> {
  return keeper.alone(work);
}

/**
 * Which of the missions at `gone` the record lists finished, each with its title, its finish's day,
 * and its summary, read with the missions tool at `tool` from the project root `root`, the newest
 * finish of a path taken; undefined while the list does not read, and a mission whose summary does
 * not read, or reads as live again, left out until it does.
 */
async function readFinishedRecords(root: string, tool: string, gone: readonly string[]): Promise<FinishedRecord[] | undefined> {
  const listed = await readFinishedMissions(root, tool);
  if (listed.state !== 'read') {
    return undefined;
  }
  const records: FinishedRecord[] = [];
  for (const path of gone) {
    const finish = listed.missions.find((each) => each.path === path);
    if (finish === undefined) {
      continue;
    }
    const summary = await readFinishedSummary(root, tool, path);
    if (summary.state !== 'read' || summary.summary.date === 'live') {
      continue;
    }
    records.push({ path, title: finish.title, date: finish.date, summary: summary.summary.summary });
  }
  return records;
}

/**
 * Makes a keeping after every re-read the session keeps and every time the running missions are
 * posted afresh, a run's start or end and a pause requested or withdrawn, for as long as the
 * extension runs.
 */
export function registerMissionKeeping(context: vscode.ExtensionContext): void {
  context.subscriptions.push(onSessionRead(() => void keepMissionsNow(context)));
  context.subscriptions.push(onRunningPosted(() => void keepMissionsNow(context)));
}

/**
 * The buttons a click resolves against: **End session** of each reopened task's session open now
 * (`endSessionButtons` in `discordInbox.ts`, over `endableSessions` in `runs.ts`), the one button
 * the bridge draws, each with the key its `needs-you` message carries.
 */
export function drawnButtons(): DrawnButton[] {
  return endSessionButtons(endableSessions(), requestEndSession);
}

/**
 * Whether this project is connected to Discord now, read without waiting: the bridge stands open,
 * which only a connected project's activation or **Set up Discord** opens and **Disconnect**
 * closes, and the store holds the server's and the category's ids with no Disconnect's mark and no
 * earlier layout (`maySend`).
 */
export function connectedNow(context: vscode.ExtensionContext): boolean {
  return bridgeClient() !== undefined && maySend(storedBridgeState(context.workspaceState));
}

/**
 * What decides, for `registerRuns`, whether a mission's or an idea's run is handed a progress file,
 * this project being connected to Discord as it starts (`connectedNow`), and what holds each report of
 * a run so handed for its post and its message in `needs-you` (`MissionRuns`), the missions' runs and
 * the ideas' each in one of their own, a keeping made each time what is held changed.
 */
export function missionRunReports(context: vscode.ExtensionContext): RunReporting {
  const runs = new MissionRuns({
    done: (mission) => {
      const root = sessionRoot();
      return root === undefined ? Promise.resolve(undefined) : readDoneText(root, context.asAbsolutePath(MISSIONS_TOOL), mission);
    },
    changed: () => void keepMissionsNow(context),
  });
  // An idea has no tasks, so nothing is counted for its run.
  const ofIdeas = new MissionRuns({ done: () => Promise.resolve(undefined), changed: () => void keepMissionsNow(context) });
  missionRuns = runs;
  ideaRuns = ofIdeas;
  const holder = (run: ReportedRun): MissionRuns => (run.idea === true ? ofIdeas : runs);
  return {
    connected: () => connectedNow(context),
    started: (run) => void holder(run).started(run),
    progressed: (run, progress) => holder(run).progressed(run, progress),
    ended: (run, ending) => holder(run).ended(run, ending),
    taskStarted: (run, task) => void runs.taskStarted(run, task),
    taskReopened: (run, reopened) => runs.taskReopened(run, reopened),
    partStarted: (run, part) => void runs.partStarted(run, part),
    sessionOpened: (run, session) => holder(run).sessionOpened(run, session),
    sessionLinked: (run, session, id) => holder(run).sessionLinked(run, session, id),
    sessionLeft: (run, session) => holder(run).sessionLeft(run, session),
  };
}

/**
 * Answers the interaction `data` under the bot's token held for the project, against the list of
 * who may act as the store holds it now; nothing is answered while no token is held.
 */
export async function takeInteraction(context: vscode.ExtensionContext, data: unknown): Promise<void> {
  let token: string | undefined;
  try {
    token = await storedToken({ secrets: context.secrets, workspaceState: context.workspaceState });
  } catch {
    return;
  }
  if (token === undefined) {
    return;
  }
  await answerInteraction(data, {
    rest: restFor(token),
    actingUsers: storedBridgeState(context.workspaceState).actingUsers,
    buttons: drawnButtons,
    redraw: () => void keepMissionsNow(context),
  });
}

/** Answers every interaction the bridge's Gateway connection receives, for as long as the extension runs. */
export function registerInteractions(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    onBridgeDispatch((type, data) => {
      if (type === INTERACTION_CREATE) {
        void takeInteraction(context, data);
      }
    }),
  );
}
