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
// goes. A run's start, which no re-read follows, keeps them too. A project not connected, its
// token, its server, or its category's id missing, sends nothing, and neither does a read still
// pending or failed. Each refusal the keeping answers is shown in an error notification naming the mission and
// Discord's refusal, a setup telling every one and a re-read only one not already told.

import * as vscode from 'vscode';
import { MissionChannelKeeper } from './discordChannels';
import { MissionFace, statusText } from './discordMessages';
import { restFor } from './discordSettings';
import { connected, storedBridgeState, storedToken } from './discordStore';
import { missionRow } from './missionRows';
import { onSessionRead, sessionRead } from './pane';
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
  const faces: MissionFace[] = read.missions.map(({ mission, documents, workflow, stops }) => {
    const row = missionRow(mission, documents, workflow, {
      running: running.has(mission.path),
      stopped: stopped.has(mission.path),
      changed: (stops?.changes?.length ?? 0) > 0,
    });
    const goal = documents.introduction.state === 'read' ? documents.introduction.goal : undefined;
    return {
      path: mission.path,
      ...(goal === undefined ? {} : { goal }),
      status: statusText(row.tooltip),
      ...(workflow.step === undefined ? {} : { step: workflow.step }),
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

/** Keeps the live missions' channels after every re-read the session keeps, for as long as the extension runs. */
export function registerMissionChannels(context: vscode.ExtensionContext): void {
  context.subscriptions.push(onSessionRead(() => void keepMissionChannelsNow(context)));
}
