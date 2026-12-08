// The buttons a mission's status message in Discord draws, importing nothing from `vscode`: the
// buttons the mission page lists for the step its diagram fills, each on the variant selected for
// it, and the mission-wide actions, **New task** and **Ask in mission context**, each on the
// variant selected for it and opening the modal asking for its issue or its question
// (`discordModals.ts`), **Auto-assign**, and, while a task run of the mission goes, **Pause
// execution** or, while a pause is pending, **Cancel pause**, as the page reads them
// (`statusActions` in `pane.ts`). A click runs the page's own start (`startPageAction`),
// so it is refused wherever a click on the page is refused, for the same reason and in the same
// words, a run of the mission already going among them, and each button is drawn clickable whatever
// the page would draw disabled.
//
// - **The buttons.** The recipes come first, in the page's order, one button each, its label the
//   recipe's name and, where the recipe offers more than one variant, the variant selected in
//   parentheses, the page's primary recipe drawn in Discord's primary style and every other in its
//   secondary one; the mission-wide actions follow on a row of their own, in the page's order:
//   the pause button, **New task**, **Ask in mission context**, and **Auto-assign**, the two taking
//   a typed value named, like a recipe, with their variant selected where they offer more than one. Discord takes five rows
//   of five buttons on a message, so at most `RECIPE_ROWS` rows hold recipes, the mission-wide row
//   always kept, and the recipes past them are left out, the status message saying how many stand
//   on the mission page only. The rows, the labels' fitting, and that line are laid out as every
//   message's buttons are (`discordButtons.ts`).
// - **The key.** Each button's `custom_id` is its key (`buttonKey` in `discordInteractions.ts`),
//   drawn for the status message and, for a recipe, New task, and Ask in mission context, the
//   variant selected, so a button drawn before
//   the selection changed is stale and its message is redrawn, never running a variant its label
//   does not name.
// - **Discord's own refusals.** Two refusals are Discord's alone, weighed after every refusal of the
//   page's own on the lines of the variant selected (`discordRefusal`): a variant whose last line
//   goes to Claude Desktop, which opens a session in an application on the machine's screen and
//   tracks no run, and an action whose selected variant holds an interactive line on Antigravity or
//   Codex, an action of that one line and a chain ending in it alike, since an interactive session
//   is reached from away through Claude Code's Remote Control alone. At the machine both run as
//   they always have.

import { desktopLine } from './desktop';
import { ROWS_LIMIT, ROW_LIMIT, buttonRows, fitLabel, variantLabel } from './discordButtons';
import { type ActionButton, buttonKey } from './discordInteractions';
import { readLine } from './lineValues';
import type { MissionAction, PageAction, StatusActions } from './pane';
import { isInteractive } from './recipes';
import { MISSION_ACTIONS } from './typedValues';

export { BUTTON_STYLE, COMPONENT, LABEL_LIMIT, ROWS_LIMIT, ROW_LIMIT, leftOutLine } from './discordButtons';

/** The rows the recipe buttons may take, the last row kept for the mission-wide actions. */
export const RECIPE_ROWS = ROWS_LIMIT - 1;

/** The labels of the mission-wide actions, the page's own. */
export const NEW_TASK_LABEL = 'New task';
export const ASK_MISSION_LABEL = 'Ask in mission context';
export const AUTO_ASSIGN_LABEL = 'Auto-assign';

/** The label of each mission-wide action taking a typed value. */
const MISSION_ACTION_LABELS: Readonly<Record<MissionAction, string>> = { discussTask: NEW_TASK_LABEL, askMission: ASK_MISSION_LABEL };
export const PAUSE_LABEL = 'Pause execution';
export const CANCEL_PAUSE_LABEL = 'Cancel pause';

/** The refusal of a variant whose last line goes to Claude Desktop. */
export const DESKTOP_REFUSAL =
  "Its selected variant sends its last line to Claude Desktop, which opens a session on the machine's screen and tracks no run, so there is nothing for Discord to report or reach: start it at the machine.";

/** The name a line's harness is told by in a refusal, for the two harnesses an interactive line is refused on. */
const HARNESS_NAMES: Readonly<Record<string, string>> = { agy: 'Antigravity', codex: 'Codex' };

/** The refusal of an action whose selected variant holds an interactive line on the harness named `harness`, Antigravity or Codex. */
export function interactiveRefusal(harness: string): string {
  return `Its selected variant holds an interactive line on ${harness}, and an interactive session is reached from away through Claude Code's Remote Control alone, so it would open a session no one away can enter: start it at the machine.`;
}

/**
 * The words Discord refuses a run of `lines`, the variant selected, in, or undefined where it may
 * start: a last line going to Claude Desktop, and an interactive line on Antigravity or Codex.
 */
export function discordRefusal(lines: readonly string[]): string | undefined {
  if (desktopLine(lines) !== undefined) {
    return DESKTOP_REFUSAL;
  }
  for (const line of lines) {
    const harness = readLine(line)?.harness;
    if (harness !== undefined && isInteractive(line) && HARNESS_NAMES[harness] !== undefined) {
      return interactiveRefusal(HARNESS_NAMES[harness]);
    }
  }
  return undefined;
}

/** A button of a status message: what a click is resolved by, and whether it is drawn in the primary style. */
export interface StatusButton extends ActionButton {
  primary: boolean;
}

/** The buttons a status message draws, and how many recipes it left out, past its rows. */
export interface StatusButtons {
  recipes: StatusButton[];
  missionWide: StatusButton[];
  leftOut: number;
}

/** A button starting `action`, drawn for `drawnFor`, labelled `label`, its modal asking for `asks` where given. */
function statusButton(action: PageAction, drawnFor: Record<string, unknown>, label: string, primary = false, asks?: readonly string[]): StatusButton {
  return { key: buttonKey(action, { message: 'status', ...drawnFor }), label: fitLabel(label), action, primary, ...(asks === undefined ? {} : { asks }) };
}

/**
 * The buttons the status message of the mission at `mission` draws for `actions`, none while it is
 * undefined: the recipes, as many as `RECIPE_ROWS` rows hold, and the mission-wide actions.
 */
export function statusButtons(mission: string, actions: StatusActions | undefined): StatusButtons {
  if (actions === undefined) {
    return { recipes: [], missionWide: [], leftOut: 0 };
  }
  const room = RECIPE_ROWS * ROW_LIMIT;
  const recipes = actions.recipes.slice(0, room).map((recipe) =>
    statusButton(
      { kind: 'recipe', mission, recipe: recipe.name },
      { variant: recipe.variant },
      variantLabel(recipe.name, recipe.variant, recipe.variants),
      recipe.primary,
    ),
  );
  const missionWide: StatusButton[] = [];
  if (actions.pause !== undefined) {
    missionWide.push(statusButton({ kind: 'pause', mission, pause: actions.pause }, {}, actions.pause ? PAUSE_LABEL : CANCEL_PAUSE_LABEL));
  }
  for (const each of actions.missionActions) {
    missionWide.push(
      statusButton(
        { kind: 'missionAction', button: each.button, mission, values: {} },
        { variant: each.variant },
        variantLabel(MISSION_ACTION_LABELS[each.button], each.variant, each.variants),
        false,
        MISSION_ACTIONS[each.button].typed,
      ),
    );
  }
  missionWide.push(statusButton({ kind: 'autoAssign', mission }, {}, AUTO_ASSIGN_LABEL));
  return { recipes, missionWide, leftOut: Math.max(0, actions.recipes.length - room) };
}

/** Every button of `buttons`, the recipes first. */
export function allButtons(buttons: StatusButtons): StatusButton[] {
  return [...buttons.recipes, ...buttons.missionWide];
}

/** The status message's components: the recipes' rows, then the mission-wide actions' row. */
export function statusComponents(buttons: StatusButtons): Record<string, unknown>[] {
  return [...buttonRows(buttons.recipes), ...buttonRows(buttons.missionWide)];
}
