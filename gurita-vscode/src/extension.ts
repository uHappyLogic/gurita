// The extension's activation. `package.json` activates it on its side-bar view, on either of its
// windows restored, and on `onStartupFinished`, so it activates in every window shortly after the
// window has started. Outside native Windows, which stays inert, activation registers the side-bar
// view, the mission windows, the commit documents, the Settings window, and the runs in every
// window, starting nothing, and then checks whether this project is connected to Discord, from the
// bot's token in secret storage and the values kept in `workspaceState` (`discordStore.ts`). Only
// where it is connected does it start the session's live read and open the bridge's Gateway
// connection, so the bridge is up from the moment the window opens; anywhere else the live read
// waits for the side-bar view's first showing or a Gurita command's first run, as it always has,
// and no connection is opened. A check that cannot read the store counts as not connected. In every
// window activation also registers the keeping of the live missions' Discord channels after each
// re-read the session keeps and each time the running missions are posted afresh, a run's start
// among them (`discordMissions.ts`), which sends nothing where the project is not
// connected, and the answering of every click Discord sends over the bridge's connection, which
// hears none while no bridge stands. The runs are registered with what hands a run of no mission an
// end file only where the project is connected as it starts, and posts its end into the
// `new-mission` channel (`noMissionRunEnds`), and with what hands a run of a mission a progress file
// only where the project is connected as it starts, and reports each chain into its thread
// (`missionRunReports`).

import * as vscode from 'vscode';
import { registerCommitDocuments } from './commitDocuments';
import { openBridge } from './discordBridge';
import { missionRunReports, noMissionRunEnds, registerInteractions, registerMissionChannels } from './discordMissions';
import { connected, storedBridgeState, storedToken } from './discordStore';
import { gitRunHistory } from './lastRun';
import { registerMissionTree } from './missionTree';
import { postPages, postRunning, recipeStage, refreshMissions, registerMissionWindows, runEndNotice, startLiveRead } from './pane';
import { registerRuns } from './runs';
import { registerSettingsWindow } from './settingsWindow';

/** The one message activation shows on native Windows, where the extension leaves everything inert. */
export const NATIVE_WINDOWS_MESSAGE =
  'Gurita for VS Code runs only on macOS, Linux, or through Remote-WSL, so it does nothing in this native Windows window.';

/**
 * Whether the extension host runs on native Windows: the platform is `win32` and the window is not
 * a remote one. In a Remote-WSL window the extension runs on the Linux side, so this never holds there.
 */
function onNativeWindows(): boolean {
  return process.platform === 'win32' && !vscode.env.remoteName;
}

/** The last activation's check of the Discord connection, settled with whether it brought the bridge up. */
let connecting: Promise<boolean> = Promise.resolve(false);

/** The last activation's check of the Discord connection: true once it started the live read and opened the bridge. */
export function connectionAtActivation(): Promise<boolean> {
  return connecting;
}

/**
 * Starts the session's live read and opens the bridge's Gateway connection when this project is
 * connected to Discord, telling whether it did; a store that cannot be read counts as not connected.
 */
async function bringUpWhereConnected(context: vscode.ExtensionContext): Promise<boolean> {
  let token: string | undefined;
  try {
    token = await storedToken({ secrets: context.secrets, workspaceState: context.workspaceState });
  } catch {
    return false;
  }
  if (token === undefined || !connected(token, storedBridgeState(context.workspaceState))) {
    return false;
  }
  startLiveRead(context);
  openBridge(token);
  return true;
}

export function activate(context: vscode.ExtensionContext): void {
  if (onNativeWindows()) {
    connecting = Promise.resolve(false);
    void vscode.window.showErrorMessage(NATIVE_WINDOWS_MESSAGE);
    return;
  }
  const tree = registerMissionTree(context);
  registerMissionWindows(context);
  registerCommitDocuments(context);
  registerSettingsWindow(context);
  registerMissionChannels(context);
  registerInteractions(context);
  registerRuns(context, {
    started: () => {
      postRunning();
      postPages(context);
      tree.redraw();
    },
    ended: () => {
      postRunning();
      postPages(context);
      tree.redraw();
      refreshMissions(context);
    },
    stage: recipeStage,
    history: gitRunHistory,
    notice: runEndNotice(context),
    noMissionEnd: noMissionRunEnds(context),
    report: missionRunReports(context),
  });
  connecting = bringUpWhereConnected(context);
}

export function deactivate(): void {}
