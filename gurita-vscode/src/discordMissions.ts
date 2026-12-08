// Where the bridge's mission channels (`discordChannels.ts`) meet the extension: while this
// project is connected to Discord, after every re-read the session's live read keeps
// (`onSessionRead` in `pane.ts`) and at the end of every **Set up Discord** that passed
// (`settingsWindow.ts`), the channels of the live missions the read lists are kept, one keeping at
// a time, under the bot's token held for the project. A project not connected, its token, its
// server, or its category's id missing, sends nothing, and neither does a read still pending or
// failed. Each refusal the keeping answers is shown in an error notification naming the mission and
// Discord's refusal, a setup telling every one and a re-read only one not already told.

import * as vscode from 'vscode';
import { MissionChannelKeeper } from './discordChannels';
import { restFor } from './discordSettings';
import { connected, storedBridgeState, storedToken } from './discordStore';
import { onSessionRead, sessionRead } from './pane';

/** The one keeper of the window's mission channels. */
const keeper = new MissionChannelKeeper();

/** The notification telling that the channel of the mission at `mission` could not be made, with Discord's refusal. */
export function channelRefusedMessage(mission: string, text: string): string {
  return `Gurita could not make the Discord channel of the mission ${mission}. ${text}`;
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
  const refused = await keeper.keep(
    { rest: restFor(token), workspaceState: context.workspaceState, live: read.missions.map((each) => each.mission) },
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
