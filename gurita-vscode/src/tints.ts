// How a live mission and an idea are drawn on their side-bar rows, their windows' tabs, and their
// runs' terminals: the built-in codicon `icons.ts` keeps for each, in the colour `colours.ts` keeps
// for it, a theme colour id made a `ThemeColor` on a `ThemeIcon`, so no icon image is made for any.

import * as vscode from 'vscode';
import type { WorkspaceStorage } from './assignmentStores';
import { Colour, Colours, ideaColour, missionColour, storedColours } from './colours';
import { Icons, ideaIcon, missionIcon, storedIcons } from './icons';

/** The codicon of a mission no icon is kept for yet, as before the session's first read lists it. */
export const UNASSIGNED_MISSION_ICON = 'rocket';

/** The codicon of an idea no icon is kept for yet. */
export const UNASSIGNED_IDEA_ICON = 'lightbulb';

/** The icons and the colours the project's storage keeps. */
export interface KeptLooks {
  icons: Icons;
  colours: Colours;
}

/** How one mission or idea is drawn: its codicon, whether that one is kept for it, and its colour, if one is kept. */
export interface Look {
  icon: string;
  assigned: boolean;
  colour: Colour | undefined;
}

/** The icons and the colours `storage` holds. */
export function storedLooks(storage: WorkspaceStorage): KeptLooks {
  return { icons: storedIcons(storage), colours: storedColours(storage) };
}

/** How the mission at `mission` is drawn, as `kept` holds it. */
export function missionLook(kept: KeptLooks, mission: string): Look {
  const icon = missionIcon(kept.icons, mission);
  return { icon: icon ?? UNASSIGNED_MISSION_ICON, assigned: icon !== undefined, colour: missionColour(kept.colours, mission) };
}

/** How the idea at `idea` is drawn, as `kept` holds it. */
export function ideaLook(kept: KeptLooks, idea: string): Look {
  const icon = ideaIcon(kept.icons, idea);
  return { icon: icon ?? UNASSIGNED_IDEA_ICON, assigned: icon !== undefined, colour: ideaColour(kept.colours, idea) };
}

/** The built-in codicon `icon` drawn in the colour `colour`, or uncoloured while none is kept. */
export function tintedIcon(icon: string, colour: Colour | undefined): vscode.ThemeIcon {
  return new vscode.ThemeIcon(icon, colour === undefined ? undefined : new vscode.ThemeColor(colour));
}

/**
 * Has the editor tab of the window `panel` carry the built-in codicon `icon` in the colour `colour`,
 * changing nothing when it does already. With no colour kept a tab that carries an icon keeps it as
 * it is, so a window whose mission or idea no longer stands keeps the colour it had.
 */
export function tintTab(panel: vscode.WebviewPanel, icon: string, colour: Colour | undefined): void {
  // A codicon as a webview panel's icon is typed from VS Code 1.108 on, above the engine floor; a
  // host below it reads no image from the ThemeIcon and draws the tab with no icon, so no colour.
  const tab = panel as { iconPath?: vscode.IconPath };
  const carried = tab.iconPath instanceof vscode.ThemeIcon ? tab.iconPath : undefined;
  if (carried?.id === icon && (colour === undefined || carried.color?.id === colour)) {
    return;
  }
  tab.iconPath = tintedIcon(icon, colour);
}

/**
 * Has the editor tab of the window `panel` of a mission or an idea drawn as `look` carry its codicon
 * in its colour (`tintTab`). With no icon kept a tab that carries one keeps it as it is, so a window
 * whose mission or idea no longer stands keeps the icon and the colour it had.
 */
export function drawTab(panel: vscode.WebviewPanel, look: Look): void {
  if (look.assigned || (panel as { iconPath?: vscode.IconPath }).iconPath === undefined) {
    tintTab(panel, look.icon, look.colour);
  }
}
