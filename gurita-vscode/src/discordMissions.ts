// Where the bridge's mission channels (`discordChannels.ts`) meet the extension: while this
// project is connected to Discord, after every re-read the session's live read keeps
// (`onSessionRead` in `pane.ts`) and at the end of every **Set up Discord** that passed
// (`settingsWindow.ts`), the channels of the live missions the read lists are kept, one keeping at
// a time, under the bot's token held for the project, and with them the goal and status messages
// pinned in each (`discordMessages.ts`), drawn from the same read: the goal from the mission's
// `requirements.md` as the read holds it, and the status message from the mission's side-bar row
// (`missionRow` in `missionRows.ts`, given the run facts the tree gives it), so it says whether a
// run is going exactly as the row's hover text does, and the threads of the stages its runs were
// started for (`discordStages.ts`), each made as a run whose recipe declares its stage starts
// (`runningStage` in `runs.ts`) and marked by how that run ended (`lastRunReports`), a rename
// Discord's window held no room for sent by a keeping set for the moment it opens, and its question cards (`discordCards.ts`), drawn from the open questions the read holds
// once its recommendations stand to be approved (`missionFace` in `discordMessages.ts`), the
// status message's buttons (`discordActions.ts`), drawn from what the mission's page lists
// (`statusActions` in `pane.ts`), and each card's buttons (`cardButtons` in `discordCards.ts`), drawn
// from what the question's card on the page draws (`cardActions` in `pane.ts`). Every time the running missions are posted afresh, a run's start,
// which no re-read follows, its end, and a pause requested or withdrawn, keeps them too. A project not connected, its token, its server,
// or its category's id missing, sends nothing, and neither does a read still pending or failed.
//
// What a refused post or edit shows gone between clicks is made again by the keeping and the
// reports themselves (`discordFaults.ts` names where). What they cannot repair is a fault, a bot
// removed from the server, a withdrawn permission, a deleted category, or a repair itself refused,
// sorted from the refusals the keepings' request layers meet (`FaultWatch`) and those a run's report
// meets, and each is shown in one error notification naming it, with the first refusal met of it,
// whose **Open Discord settings** opens the Settings window at its Discord section, where the check
// and **Set up Discord** stand (`openSettings` in `settingsWindow.ts`): once, until a keeping that
// lands a request meets none of it, and again at every setup. A refusal sorted into a fault is told
// by it alone. Each other refusal the keeping answers is shown in an error notification naming the
// mission and Discord's refusal, a setup telling every one and a re-read only one not already told.
// The mission page's notices stay those of what would stop a run: no fault is drawn on it.
//
// Each keeping also keeps the finishes (`discordFinished.ts`): where a mission whose channel is kept
// is gone from the read and no run of it is going, the finished missions are read afresh from the
// project root the session's read reads (`readFinishedMissions` and `readFinishedSummary` in
// `finishedMissions.ts`), and each listed finished has its description posted into
// `finished-missions`, carrying **Capture principles**, and then its channel removed. Those buttons
// are among those a click resolves against for as long as the store keeps their descriptions. A
// refusal met in reporting a run of a mission whose channel is no longer kept, removed by its finish
// while the run's last report was still on its way, is not told.
//
// While the bridge stands, each interaction its Gateway connection receives is answered here
// (`answerInteraction` in `discordInteractions.ts`), under the token held for the project at the
// click and against the list of who may act as the store holds it then: a button's action is started
// through the page's own start (`startPageAction` in `pane.ts`), Discord's own two refusals weighed
// after the page's (`discordRefusal` in `discordActions.ts`), resolved against the buttons the
// bridge draws from the session's read as it stands (`drawnButtons`), and a message a stale button
// stood on is redrawn by forgetting what this window last drew of its mission's messages, the
// mission found by the channel or thread the message stands in, every mission's where none is, and
// keeping them again.
//
// The `new-mission` channel's standing message (`discordNewMission.ts`) is kept beside the mission
// channels, at every keeping above and after every change to a variant remembered once per project
// or edit in the Settings window (`onStartingSelection` in `pane.ts`), drawn from what the side-bar
// view's controls run, read afresh (`readStartingOffers`), and from whether the project root the
// session's read reads holds the workflow section; its buttons are among those a click resolves
// against, and a stale one on it redraws it. A run of no mission is handed an end file only while
// this project is connected as it starts (`noMissionRunEnds`, handed to `registerRuns` by
// `extension.ts`), and its end is posted into that channel the moment the file stands, a refusal
// told in an error notification.
//
// A run of a mission is handed a progress file only while this project is connected as it starts
// (`missionRunReports`, handed to `registerRuns` by `extension.ts`), read without waiting from the
// bridge standing open, which only a connected project's activation or setup opens and Disconnect
// closes, and the store holding the server's and the category's ids. Each chain so started is
// reported into its thread (`RunReports` in `discordRunReports.ts`), under the bot's token held at
// each request, once the mission channels were kept for its start, a refusal told in an error
// notification naming the mission, and one that stops at its end signal, leaving its mission
// waiting on you, followed there by a message mentioning every user on the list of who may act. A
// task run of **Complete tasks** so started is reported into its
// thread the same way, task by task, with the Tasks pane's progress line read afresh from the
// project root the session's read reads (`readProgressLine`), each task handed to the person
// mentioning every user on the list of who may act, and each pause requested or withdrawn told. A
// `Derive tasks` run is followed in its thread by the task list it derived; an Auto-assign run
// started on its own is reported into the Derive tasks thread as one message, edited at its end to
// what it assigned and left; and `Derive and complete tasks` is reported there as one message under
// its own name across its chain, its Auto-assign step, and its task run, with one report at its end.
// A chain or a task run so started is handed `--remote-control` too, and each interactive Claude
// Code session it reaches is posted where it reports with its name and the session list's link, the
// link composed from the remote session's id added once its id file holds one, and said left, with
// what it changed, at the run's end. A reopened task's session carries **End session** while it lasts,
// among the buttons a click resolves against (`endSessionButtons`), its click writing the task run's
// end-session request file, so the runner ends the session and goes on as when it is left.

import * as vscode from 'vscode';
import { bootstrapOffered } from './bootstrapOffer';
import { allButtons, discordRefusal, leftOutLine, statusButtons, statusComponents } from './discordActions';
import { bridgeClient, onBridgeDispatch } from './discordBridge';
import { type CardButtons, allCardButtons, cardButtons } from './discordCards';
import { MissionChannelKeeper } from './discordChannels';
import { type FinishedRecord, finishedCaptureButtons } from './discordFinished';
import { type ActionButton, ClickedMessage, DrawnButton, INTERACTION_CREATE, answerInteraction } from './discordInteractions';
import { type ReadMission, missionFace } from './discordMessages';
import { NewMissionKeeper, newMissionBody, newMissionButtons, postNoMissionEnd } from './discordNewMission';
import { type Fault, FaultTeller, FaultWatch, OPEN_DISCORD_SETTINGS, faultMessage, faultsOf } from './discordFaults';
import { DiscordRefusal, DiscordRest } from './discordRest';
import { RunReports, endSessionButtons, readProgressLine } from './discordRunReports';
import { restFor } from './discordSettings';
import { connected, isConnected, missionOfChannel, storedBridgeState, storedToken } from './discordStore';
import { readFinishedMissions, readFinishedSummary } from './finishedMissions';
import {
  cardActions,
  onRunningPosted,
  onSessionRead,
  onStartingSelection,
  readStartingOffers,
  sessionRead,
  sessionRoot,
  startPageAction,
  statusActions,
} from './pane';
import {
  type NoMissionEnd,
  type NoMissionRun,
  type RunReporting,
  endableSessions,
  lastRunReports,
  requestEndSession,
  runningMissions,
  runningStage,
  stoppedMissions,
} from './runs';
import { DISCORD_SECTION, openSettings } from './settingsWindow';

/** The one keeper of the window's mission channels. */
const keeper = new MissionChannelKeeper();

/** The keeping set for the moment a stage thread's rename can be sent, with that moment, while one is set. */
let renameKeeping: { at: number; timer: ReturnType<typeof setTimeout> } | undefined;

/**
 * Sets a keeping of the mission channels for the moment `at`, in milliseconds since the Unix epoch, a
 * stage thread's rename Discord's window held no room for can be sent, unless one is set for that
 * moment or earlier, which keeps every mission then; a later one set before is replaced.
 */
function keepAt(context: vscode.ExtensionContext, at: number): void {
  if (renameKeeping !== undefined && renameKeeping.at <= at) {
    return;
  }
  if (renameKeeping !== undefined) {
    clearTimeout(renameKeeping.timer);
  }
  const timer = setTimeout(() => {
    renameKeeping = undefined;
    void keepMissionChannelsNow(context);
  }, Math.max(0, at - Date.now()) + 1000);
  renameKeeping = { at, timer };
}

/** The one keeper of the `new-mission` channel's standing message. */
const newMissionKeeper = new NewMissionKeeper();

/** The watch the request layer of every keeping of the window's channels is handed. */
const keepingWatch = new FaultWatch();

/** Which faults to tell, each once until a keeping meets none of it. */
const faultTeller = new FaultTeller();

/** The line of every refusal sorted into a fault, which is told by its fault alone and never as a channel's refusal. */
const faultTexts = new Set<string>();

/**
 * Shows the fault `fault` in one error notification naming it, whose action opens the Settings
 * window at its Discord section, where the check and **Set up Discord** stand.
 */
function tellFault(context: vscode.ExtensionContext, fault: Fault): void {
  void Promise.resolve(vscode.window.showErrorMessage(faultMessage(fault), OPEN_DISCORD_SETTINGS)).then(
    (picked) => {
      if (picked === OPEN_DISCORD_SETTINGS) {
        openSettings(context, DISCORD_SECTION);
      }
    },
    () => undefined,
  );
}

/**
 * Sorts the refusals `refused` into their faults (`faultsOf` in `discordFaults.ts`), the server read
 * under `token` where one asks for it, and tells each fault the teller says to tell, `landed` where
 * a keeping that landed a request met them, which forgets the faults it met none of, and `atSetup` at
 * **Set up Discord**, which tells every one again.
 */
async function tellFaults(context: vscode.ExtensionContext, token: string, refused: readonly DiscordRefusal[], landed: boolean, atSetup = false): Promise<void> {
  const sorted = await faultsOf(refused, storedBridgeState(context.workspaceState), restFor(token));
  for (const text of sorted.texts.keys()) {
    faultTexts.add(text);
  }
  for (const fault of faultTeller.take(sorted.faults, landed, atSetup)) {
    tellFault(context, fault);
  }
}

/** The notification telling that the `new-mission` channel's message, or a run's end posted there, could not be kept, with Discord's refusal. */
export function newMissionRefusedMessage(text: string): string {
  return `Gurita could not keep the Discord channel new-mission. ${text}`;
}

/** Whether the project root the session's read reads, else none, is not bootstrapped, so the bootstrap offer stands. */
function bootstrapStands(): boolean {
  const root = sessionRoot();
  return root !== undefined && bootstrapOffered(root);
}

/** The buttons of the `new-mission` channel's standing message, drawn from what the side-bar view's controls run now. */
export function newMissionButtonsNow(context: vscode.ExtensionContext): ActionButton[] {
  return newMissionButtons(readStartingOffers(context), bootstrapStands());
}

/** The notification telling that the channel of the mission at `mission`, or a message pinned in it, could not be kept, with Discord's refusal. */
export function channelRefusedMessage(mission: string, text: string): string {
  return `Gurita could not keep the Discord channel of the mission ${mission}. ${text}`;
}

/**
 * Keeps the channels of the live missions the session's read lists while this project is
 * connected, `atSetup` for the keeping **Set up Discord** makes, under a request layer the keeping
 * watch sees; then tells each fault its refusals show in one notification (`tellFaults`), and each
 * other refusal to tell in an error notification; resolves once the keeping ended.
 */
export async function keepMissionChannelsNow(context: vscode.ExtensionContext, atSetup = false): Promise<void> {
  const state = storedBridgeState(context.workspaceState);
  if (state.serverId === undefined || state.categoryId === undefined) {
    return;
  }
  let token: string | undefined;
  try {
    token = await storedToken({ secrets: context.secrets, workspaceState: context.workspaceState });
  } catch {
    return;
  }
  const read = sessionRead();
  if (token === undefined || !connected(token, storedBridgeState(context.workspaceState)) || read.state !== 'read') {
    return;
  }
  const running = new Set(runningMissions());
  const stopped = new Set(stoppedMissions());
  const last = new Map(lastRunReports().map((each) => [each.mission, each.outcome]));
  const faces = read.missions.map((each) => {
    const path = each.mission.path;
    const stage = runningStage(path);
    const outcome = last.get(path);
    const face = missionFace(each, {
      running: running.has(path),
      stopped: stopped.has(path),
      ...(stage === undefined ? {} : { stage }),
      ...(outcome === undefined ? {} : { last: outcome }),
    });
    const buttons = statusButtons(each.mission.path, statusActions(context, each.mission.path));
    const line = leftOutLine(buttons.leftOut);
    return {
      ...face,
      ...(line === undefined ? {} : { status: `${face.status}\n${line}` }),
      components: statusComponents(buttons),
      cardButtons: missionCardButtons(context, each),
    };
  });
  const rest = new DiscordRest({ token, watch: keepingWatch });
  const refused = await keeper.keep(
    {
      rest,
      workspaceState: context.workspaceState,
      live: read.missions.map((each) => each.mission),
      faces,
      finishes: { read: (gone) => readFinishedRecords(context, gone), busy: running },
      renameDue: (at) => keepAt(context, at),
    },
    atSetup,
  );
  const buttons = newMissionButtonsNow(context);
  const told = await newMissionKeeper.keep(
    { rest, workspaceState: context.workspaceState, body: newMissionBody(buttons, bootstrapStands()) },
    atSetup,
  );
  const drained = keepingWatch.drain();
  await tellFaults(context, token, drained.refused, drained.landed, atSetup);
  for (const refusal of refused) {
    if (!faultTexts.has(refusal.text)) {
      void vscode.window.showErrorMessage(channelRefusedMessage(refusal.mission, refusal.text));
    }
  }
  for (const text of told) {
    if (!faultTexts.has(text)) {
      void vscode.window.showErrorMessage(newMissionRefusedMessage(text));
    }
  }
}

/**
 * Which of the missions at `gone` the record lists finished, each with its title, its finish's day,
 * and its summary, read with the bundled missions tool from the project root the session's read
 * reads, the newest finish of a path taken; undefined while no root is known or the list does not
 * read, and a mission whose summary does not read, or reads as live again, left out until it does.
 */
async function readFinishedRecords(context: vscode.ExtensionContext, gone: readonly string[]): Promise<FinishedRecord[] | undefined> {
  const root = sessionRoot();
  if (root === undefined) {
    return undefined;
  }
  const tool = context.asAbsolutePath('bundled/missions.py');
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

/** The card buttons of each open question of the live mission `read`, by its Short Title, none while `open_questions.xml` does not read. */
function missionCardButtons(context: vscode.ExtensionContext, read: ReadMission): Map<string, CardButtons> {
  const buttons = new Map<string, CardButtons>();
  if (read.documents.questions.state !== 'read') {
    return buttons;
  }
  const actions = cardActions(context, read.mission.path);
  for (const question of read.documents.questions.questions) {
    buttons.set(question.id, cardButtons(read.mission.path, question, actions?.get(question.id)));
  }
  return buttons;
}

/**
 * Keeps the live missions' channels after every re-read the session keeps and every time the
 * running missions are posted afresh, a run's start or end and a pause requested or withdrawn, for
 * as long as the extension runs.
 */
export function registerMissionChannels(context: vscode.ExtensionContext): void {
  context.subscriptions.push(onSessionRead(() => void keepMissionChannelsNow(context)));
  context.subscriptions.push(onRunningPosted(() => void keepMissionChannelsNow(context)));
  context.subscriptions.push(onStartingSelection(() => void keepMissionChannelsNow(context)));
  context.subscriptions.push({
    dispose: () => {
      if (renameKeeping !== undefined) {
        clearTimeout(renameKeeping.timer);
        renameKeeping = undefined;
      }
    },
  });
}

/**
 * The buttons the messages the bridge keeps draw from the session's read as it stands, each with
 * the key its `custom_id` carries (`buttonKey` in `discordInteractions.ts`): a click is resolved
 * against this list alone, so each message drawing a button draws it through the function that
 * lists it here, and a key found in none is a stale button. The status messages draw theirs
 * (`statusButtons` in `discordActions.ts`), the question cards theirs (`cardButtons` in
 * `discordCards.ts`), every open question's whether or not its card is posted, and the
 * `new-mission` channel's message its own (`newMissionButtons` in `discordNewMission.ts`), drawn
 * whether or not the read has settled, and the message of each reopened task's session still
 * open its **End session** (`endSessionButtons` in `discordRunReports.ts`, over `endableSessions` in
 * `runs.ts`, a click writing that task run's end-session request file through `requestEndSession`),
 * and the **Capture principles** of each finished mission's description kept in `finished-missions`
 * (`finishedCaptureButtons` in `discordFinished.ts`), both drawn whatever the read.
 */
export function drawnButtons(context: vscode.ExtensionContext): DrawnButton[] {
  const starting = [
    ...newMissionButtonsNow(context),
    ...endSessionButtons(endableSessions(), requestEndSession),
    ...finishedCaptureButtons(storedBridgeState(context.workspaceState)),
  ];
  const read = sessionRead();
  if (read.state !== 'read') {
    return starting;
  }
  return [
    ...read.missions.flatMap((each) => [
      ...allButtons(statusButtons(each.mission.path, statusActions(context, each.mission.path))),
      ...[...missionCardButtons(context, each).values()].flatMap(allCardButtons),
    ]),
    ...starting,
  ];
}

/**
 * Redraws the message `message` stands on: the `new-mission` channel's standing message where it
 * stands in that channel, and otherwise the messages of the mission it stands in, every mission's
 * where none is found, from the session's read.
 */
function redrawMessage(context: vscode.ExtensionContext, message: ClickedMessage): void {
  const state = storedBridgeState(context.workspaceState);
  if (message.channelId !== undefined && message.channelId === state.newMissionChannelId) {
    newMissionKeeper.forget();
  } else {
    keeper.forget(message.channelId === undefined ? undefined : missionOfChannel(state, message.channelId));
  }
  void keepMissionChannelsNow(context);
}

/**
 * Posts the end of the run of no mission `run` into the `new-mission` channel, under the bot's
 * token held for the project, while it is connected; a refusal is told in an error notification.
 */
export async function reportNoMissionEnd(context: vscode.ExtensionContext, run: NoMissionRun): Promise<void> {
  let token: string | undefined;
  try {
    token = await storedToken({ secrets: context.secrets, workspaceState: context.workspaceState });
  } catch {
    return;
  }
  if (token === undefined || !connected(token, storedBridgeState(context.workspaceState))) {
    return;
  }
  const watch = new FaultWatch();
  const refusal = await postNoMissionEnd(new DiscordRest({ token, watch }), context.workspaceState, run);
  await tellFaults(context, token, watch.drain().refused, false);
  if (refusal !== undefined && !faultTexts.has(refusal)) {
    void vscode.window.showErrorMessage(newMissionRefusedMessage(refusal));
  }
}

/**
 * What decides, for `registerRuns`, whether a run of no mission is handed an end file, this project
 * being connected to Discord as it starts, read from its token and its values, a store that cannot
 * be read counting as not connected, and what posts its end (`reportNoMissionEnd`).
 */
export function noMissionRunEnds(context: vscode.ExtensionContext): NoMissionEnd {
  return {
    connected: () => isConnected({ secrets: context.secrets, workspaceState: context.workspaceState }).catch(() => false),
    ended: (run) => void reportNoMissionEnd(context, run),
  };
}

/**
 * Whether this project is connected to Discord now, read without waiting: the bridge stands open,
 * which only a connected project's activation or **Set up Discord** opens and **Disconnect**
 * closes, and the store holds the server's and the category's ids.
 */
export function connectedNow(context: vscode.ExtensionContext): boolean {
  const state = storedBridgeState(context.workspaceState);
  return bridgeClient() !== undefined && state.serverId !== undefined && state.categoryId !== undefined;
}

/**
 * What decides, for `registerRuns`, whether a mission's run is handed a progress file, this project
 * being connected to Discord as it starts (`connectedNow`), and what reports a chain's start, the
 * lines it passes, and its end, a task run's start, its tasks, the tasks it hands to the person,
 * its pauses, and its end, an Auto-assign run's start and end, the parts `Derive and complete
 * tasks` passes, and each interactive session a run handed `--remote-control` opens, links, and
 * leaves, into its thread, under the bot's token read at each request, after the
 * mission channels were kept for its start; a refusal is told in an error notification.
 */
export function missionRunReports(context: vscode.ExtensionContext): RunReporting {
  const reports = new RunReports({
    connection: async () => {
      let token: string | undefined;
      try {
        token = await storedToken({ secrets: context.secrets, workspaceState: context.workspaceState });
      } catch {
        return undefined;
      }
      if (token === undefined || !connected(token, storedBridgeState(context.workspaceState))) {
        return undefined;
      }
      return { rest: restFor(token), workspaceState: context.workspaceState };
    },
    keep: () => keepMissionChannelsNow(context),
    refused: (mission, text, refusal) => void tellReportRefusal(context, mission, text, refusal),
    progress: (mission) => {
      const root = sessionRoot();
      return root === undefined ? Promise.resolve(undefined) : readProgressLine(root, context.asAbsolutePath('bundled/missions.py'), mission);
    },
  });
  return {
    connected: () => connectedNow(context),
    started: (run) => void reports.started(run),
    progressed: (run, progress) => void reports.progressed(run, progress),
    ended: (run, ending) => void reports.ended(run, ending),
    taskStarted: (run, task) => void reports.taskStarted(run, task),
    taskReopened: (run, reopened) => void reports.taskReopened(run, reopened),
    pauseChanged: (run, requested) => void reports.pauseChanged(run, requested),
    partStarted: (run, part) => void reports.partStarted(run, part),
    sessionOpened: (run, session) => void reports.sessionOpened(run, session),
    sessionLinked: (run, session, id) => void reports.sessionLinked(run, session, id),
    sessionLeft: (run, session, changed) => void reports.sessionLeft(run, session, changed),
  };
}

/**
 * Tells a refusal a run's report met for the mission at `mission`: in the notification of its fault
 * where it belongs to one, else, while the mission's channel is still kept, in an error notification
 * naming the mission.
 */
async function tellReportRefusal(context: vscode.ExtensionContext, mission: string, text: string, refusal: DiscordRefusal | undefined): Promise<void> {
  if (refusal !== undefined) {
    let token: string | undefined;
    try {
      token = await storedToken({ secrets: context.secrets, workspaceState: context.workspaceState });
    } catch {
      token = undefined;
    }
    if (token !== undefined) {
      await tellFaults(context, token, [refusal], false);
    }
  }
  if (!faultTexts.has(text) && Object.prototype.hasOwnProperty.call(storedBridgeState(context.workspaceState).missionChannels, mission)) {
    void vscode.window.showErrorMessage(channelRefusedMessage(mission, text));
  }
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
    buttons: () => drawnButtons(context),
    start: (action) => startPageAction(context, action, discordRefusal),
    redraw: (message) => redrawMessage(context, message),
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
