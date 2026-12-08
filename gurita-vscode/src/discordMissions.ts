// Where the bridge's mission channels (`discordChannels.ts`) meet the extension: while this
// project is connected to Discord, after every re-read the session's live read keeps
// (`onSessionRead` in `pane.ts`) and at the end of every **Set up Discord** that passed
// (`settingsWindow.ts`), the channels of the live missions the read lists are kept, one keeping at
// a time, under the bot's token held for the project, and with them the goal and status messages
// pinned in each (`discordMessages.ts`), drawn from the same read: the goal from the mission's
// `requirements.md` as the read holds it, and the status message from the mission's side-bar row
// (`missionRow` in `missionRows.ts`, given the run facts the tree gives it), so it says whether a
// run is going exactly as the row's hover text does, and the threads of the stages it has reached
// (`discordStages.ts`), its stage being the step the read draws, the running recipe's while a run
// goes, and its question cards (`discordCards.ts`), drawn from the open questions the read holds
// once its recommendations stand to be approved (`missionFace` in `discordMessages.ts`), the
// status message's buttons (`discordActions.ts`), drawn from what the mission's page lists
// (`statusActions` in `pane.ts`), and each card's buttons (`cardButtons` in `discordCards.ts`), drawn
// from what the question's card on the page draws (`cardActions` in `pane.ts`). Every time the running missions are posted afresh, a run's start,
// which no re-read follows, its end, and a pause requested or withdrawn, keeps them too. A project not connected, its token, its server,
// or its category's id missing, sends nothing, and neither does a read still pending or failed. Each refusal the keeping answers is shown in an error notification naming the mission and
// Discord's refusal, a setup telling every one and a re-read only one not already told.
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

import * as vscode from 'vscode';
import { allButtons, discordRefusal, leftOutLine, statusButtons, statusComponents } from './discordActions';
import { onBridgeDispatch } from './discordBridge';
import { type CardButtons, allCardButtons, cardButtons } from './discordCards';
import { MissionChannelKeeper } from './discordChannels';
import { ClickedMessage, DrawnButton, INTERACTION_CREATE, answerInteraction } from './discordInteractions';
import { type ReadMission, missionFace } from './discordMessages';
import { restFor } from './discordSettings';
import { connected, missionOfChannel, storedBridgeState, storedToken } from './discordStore';
import { cardActions, onRunningPosted, onSessionRead, sessionRead, startPageAction, statusActions } from './pane';
import { runningMissions, stoppedMissions } from './runs';

/** The one keeper of the window's mission channels. */
const keeper = new MissionChannelKeeper();

/** The notification telling that the channel of the mission at `mission`, or a message pinned in it, could not be kept, with Discord's refusal. */
export function channelRefusedMessage(mission: string, text: string): string {
  return `Gurita could not keep the Discord channel of the mission ${mission}. ${text}`;
}

/**
 * Keeps the channels of the live missions the session's read lists while this project is
 * connected, `atSetup` for the keeping **Set up Discord** makes, telling each refusal to tell in an
 * error notification; resolves once the keeping ended.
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
  const faces = read.missions.map((each) => {
    const face = missionFace(each, { running: running.has(each.mission.path), stopped: stopped.has(each.mission.path) });
    const buttons = statusButtons(each.mission.path, statusActions(context, each.mission.path));
    const line = leftOutLine(buttons.leftOut);
    return {
      ...face,
      ...(line === undefined ? {} : { status: `${face.status}\n${line}` }),
      components: statusComponents(buttons),
      cardButtons: missionCardButtons(context, each),
    };
  });
  const refused = await keeper.keep(
    { rest: restFor(token), workspaceState: context.workspaceState, live: read.missions.map((each) => each.mission), faces },
    atSetup,
  );
  for (const refusal of refused) {
    void vscode.window.showErrorMessage(channelRefusedMessage(refusal.mission, refusal.text));
  }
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
}

/**
 * The buttons the messages the bridge keeps draw from the session's read as it stands, each with
 * the key its `custom_id` carries (`buttonKey` in `discordInteractions.ts`): a click is resolved
 * against this list alone, so each message drawing a button draws it through the function that
 * lists it here, and a key found in none is a stale button. The status messages draw theirs
 * (`statusButtons` in `discordActions.ts`) and the question cards theirs (`cardButtons` in
 * `discordCards.ts`), every open question's whether or not its card is posted.
 */
export function drawnButtons(context: vscode.ExtensionContext): DrawnButton[] {
  const read = sessionRead();
  if (read.state !== 'read') {
    return [];
  }
  return read.missions.flatMap((each) => [
    ...allButtons(statusButtons(each.mission.path, statusActions(context, each.mission.path))),
    ...[...missionCardButtons(context, each).values()].flatMap(allCardButtons),
  ]);
}

/** Redraws the messages of the mission the message `message` stands in, every mission's where none is found, from the session's read. */
function redrawMessage(context: vscode.ExtensionContext, message: ClickedMessage): void {
  const mission = message.channelId === undefined ? undefined : missionOfChannel(storedBridgeState(context.workspaceState), message.channelId);
  keeper.forget(mission);
  void keepMissionChannelsNow(context);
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
