// The tint of a mission's and an idea's built-in codicon: the colour `colours.ts` keeps for it, a
// theme colour id, made a `ThemeColor` on a `ThemeIcon`, so no icon image is made for any colour.

import * as vscode from 'vscode';
import type { Colour } from './colours';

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
