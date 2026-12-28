// The side-bar view: the one view of the extension's activity-bar container, a native tree of leaf
// rows but two, the Ideas row and the Finished missions row described below, which have child rows: first, while it
// stands, the plugin notice row described below, then the
// one starting row, New idea,
// standing above the mission rows in every state of the view, drawn as `startingRows.ts` lays
// it out from the variant the project remembers for its recipe, a click on it running that variant
// and its inline icon action, also in its context menu, offering the recipe's variants in a
// QuickPick that changes the remembered one without starting a run, and its click's command offered by
// the Command Palette too as Gurita: New idea, which runs the same with the view never shown and which,
// with no folder open, tells so in an error notification before it asks for anything; then one row per live mission,
// in the order `missions.py live` prints them. Each
// row is drawn from the session's live read as `missionRows.ts` lays it out: its label the
// mission's title, its description the next workflow step's name and the two counts, its tooltip
// the five facts spelled out in full beside the mission's path and the directory it holds, both closing on
// what waits in the queue for the mission while anything does (`canvasWork.ts`), an idea's row alike, and its icon a spinning
// `ThemeIcon` while the mission's run is going, a bell while the mission waits on the user, for a task
// its going run reopened for them (`missionsWithWaitingTask`) too, as
// `missionWaits` in `missionRows.ts` decides from its documents, the uncommitted changes in its
// mission files, and whether its last run stopped with its terminal still open
// (`stoppedMissions`), and for as long as something holds it in the queue (`canvasHold` in `canvasWork.ts`),
// an idea's row alike, what holds it then named in the tooltip, and the steady icon the project keeps for the mission (`icons.ts`) otherwise,
// each of the three drawn in the colour kept for it (`colours.ts`), as a `ThemeColor`. The view's badge counts the missions
// and the ideas that wait, and is taken away while none does. A click on a
// mission row does nothing beyond running the open-mission command with the mission's path, which
// opens that mission's own window in the editor area (`pane.ts`), or reveals it when one is already
// open. A mission row's `contextValue` gives it a context menu of four entries, each a hidden
// command run with the row: Open requirements.md and Open TASKS_TODO.md open that file of the
// mission in an editor, a file that cannot be opened told in an error notification; Reveal in
// Explorer View selects the mission's directory in the Explorer; and Copy Mission Path puts the
// mission's path on the clipboard exactly as `missions.py live` prints it, trailing slash included,
// the form `--mission` takes. The Command Palette offers the same command as Gurita: Open Mission…, run there with no
// path: it waits for the session's live read to settle, starting it when nothing has, lists the
// live missions in a QuickPick in the order the read printed them, each labelled with its title and
// described by its path, and opens or reveals the picked one's window, a dismissed QuickPick opening
// nothing; with no mission live, or while the read fails, it opens no QuickPick and says so in a
// notification instead. The view's first resolution, its first `getChildren` call, starts the
// session's live read when no Gurita command has started it yet, and the tree is redrawn on every
// re-read the session keeps, at every run's start and end, as a task of a run begins to wait for the
// user or waits no more, and each time a change of the queue is kept. Until the read settles, and while it
// fails, the tree holds no mission row. Each state in which it holds no mission row is shown through the
// view's own `message`: `No mission is live.` with no mission live, and the failure line followed by
// the cause as the read gave it while the read fails; a read with missions clears it. The
// starting row is redrawn too whenever the variant remembered for it changes. The
// view's title bar carries Refresh as an icon action running the refresh command, which re-reads
// the live missions and redraws the tree and every open window from the fresh read, the Settings
// window included, and which the Command Palette offers too; and beside it
// Settings, an icon action running the Settings command, which the Command Palette offers as well and which
// opens the Settings window (`settingsWindow.ts`) or reveals it.
//
// The view's first resolution in a session also starts the harness check in the background, through
// the code path the Settings window runs (`startHarnessCheck`), unless it has already started; its
// result is kept for the session, so no re-read and no Refresh runs it again. While the latest
// finished check counts a harness as `pluginNotice.ts` lays out, or could not be run at all, the
// tree holds the plugin notice row at its very top, above the starting row: a leaf with
// a warning icon, labelled that the plugin is missing or outdated, its hover text naming each
// counted harness or the check's cause, and its click running the Settings command. Each finished
// check and each enabling or disabling of a harness in the Settings window redraws the tree when the
// notice changes. The notice is a row alone: the view's message and the notifications are left to
// what the live read gives.
//
// While the session's live read has read the project root and neither `CLAUDE.md` nor `AGENTS.md`
// there holds a `## Mission Workflow` heading, as `bootstrapOffer.ts` reads them afresh at each
// resolution, whatever harnesses are enabled, the tree holds the bootstrap offer row directly
// beneath the plugin notice row and above the starting row. It is drawn and run as
// that one is (`startingRows.ts`), from the shipped button recipe named by its skill,
// `init-mission-base-workflow`, with its own hidden command and the same variant action: a click
// runs the remembered variant, which asks for no value, at the project root, the run belonging to
// no mission. Once either file holds the heading the row is gone at the next redraw, which the
// bootstrap's commit, the run's end, and Refresh each bring.
//
// While the session's live read has read the project root, the tree holds the Ideas row beneath the
// mission rows and above the Finished missions row, a row with no mission live included: expanded by
// default, its children are one row per idea the read holds (`ideas.ts`), in the order it holds them,
// but for one handed over as a live mission, which has no row once no run of it goes and none that
// stopped holds its terminal open (`ideaHidden` in `ideaRows.ts`), each a leaf drawn as `ideaRows.ts`
// lays it out, its icon a spinner while a run of the idea goes, a bell while the idea waits on the
// user (`stoppedIdeas`), and the steady icon kept for the idea otherwise, each drawn in the idea's kept
// colour as a mission row's icon is. With no idea to list, none found or every one hidden, it holds one leaf
// saying so, and while `ideas/` cannot be read one leaf with the failure line, the cause as its hover
// text. A click on an idea's row runs the open-idea command with the idea's path, which
// opens the idea's window (`ideaWindow.ts`), or reveals it when one is open. The Command Palette offers
// the same command as Gurita: Open Idea…, run there with no path: once the live read has settled, it
// lists in a QuickPick the ideas that have a row at that moment, in the rows' order, each labelled with
// its title and described by its path, and opens or reveals the picked one's window; with no idea to
// list it says so in a notification instead, and in an error notification with the cause while the
// ideas, or the live missions read before them, cannot be read. Every idea's row, a handed-over one's
// included, has a context menu of three entries, each a hidden command run with the row: Open idea.md
// opens the idea's document in an editor, a failure told in an error notification; Reveal in Explorer
// View selects the idea's directory in the Explorer; and Copy Idea Path puts the idea's path on the
// clipboard, trailing slash included, the form `--idea` takes. While the idea is not
// handed over, its row's `contextValue` gives it two inline icon actions, also in its context menu, each
// a hidden command run with the row: Promote to Mission starts the promotion of the idea at once, asking
// nothing, on the variant the row was drawn with, held under the idea's path, or, while a run of the
// idea goes, has it queued directly behind that run as the idea's window does, and Choose Promotion
// Variant offers that recipe's variants in a QuickPick as the starting row's action does. A promotion is
// started from an idea's row or window alone. A
// handed-over idea's row, told apart by a `contextValue` of its own, carries no control that starts a run.
//
// While the session's live read has read the project root, the tree holds the Finished missions row
// at its bottom, beneath the Ideas row, a row with no mission live included: collapsed by
// default, its expansion lists every finished mission the record holds, read afresh at each
// expansion and each redraw while it stays expanded, as the bundled missions tool's `missions .`
// prints them with no `--last`, every `finished` line kept, newest first as the tool sorts them,
// with no count, setting, or further row limiting the list (`finishedMissions.ts`). Each finished
// mission's row is a leaf labelled with the mission's title, its path when its finish commit names
// none, described by the date it was finished,
// with its title, path, and finish date as its hover text, and its click runs a hidden command of
// its own that opens that mission's read-only window, its summary and its completed tasks
// (`finishedWindow.ts`), or reveals it when one is open. With no mission finished the row expands
// to one leaf saying so, and while the read fails to one leaf with the failure line, the cause as
// its hover text.

import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { HARNESSES } from './harnessCheck';
import { HarnessStates, readHarnessStates } from './harnessSettings';
import { IDEA_NAME } from './ideaDocument';
import { IdeaRow, ideaHidden, ideaRow } from './ideaRows';
import { OPEN_IDEA_COMMAND, openIdeaWindow, promoteIdea } from './ideaWindow';
import { MissionRow, RowState, missionRow } from './missionRows';
import {
  OPEN_MISSION_COMMAND,
  SessionRead,
  forgetStartingOffers,
  onSessionRead,
  onStartingSelection,
  openMissionWindow,
  pickPromotionVariant,
  pickStartingVariant,
  promotionOffer,
  refreshMissions,
  runStartingRow,
  sessionRead,
  sessionRoot,
  startLiveRead,
  startingOffers,
  startingOffersDrawn,
} from './pane';
import { missionsWithWaitingTask, runningIdeas, runningMissions, stoppedIdeas, stoppedMissions } from './runs';
import { PLUGIN_NOTICE_LABEL, pluginNotice } from './pluginNotice';
import { SETTINGS_COMMAND, onHarnessCheck, refreshSettings, sessionHarnessCheck, startHarnessCheck } from './settingsWindow';
import { BOOTSTRAP_ROW, STARTING_ROW, StartingButton, StartingOffer, StartingRow, startingRow } from './startingRows';
import { KeptLooks, Look, ideaLook, missionLook, storedLooks, tintedIcon } from './tints';
import { BOOTSTRAP_REASON, bootstrapOffered } from './bootstrapOffer';
import { CanvasQueue, EMPTY_CANVAS_QUEUE, storedCanvasQueue } from './canvasQueue';
import { canvasHold, canvasWork } from './canvasWork';
import { variantStoreFile } from './variantStore';
import { FinishedMission, readFinishedMissions } from './finishedMissions';
import { OPEN_FINISHED_COMMAND, openFinishedWindow } from './finishedWindow';

/**
 * The open-mission command a click on a mission row runs with the mission's path, opening or
 * revealing that mission's window, and which the Command Palette offers as Gurita: Open Mission…,
 * run there with no path to pick a live mission first.
 */
export { OPEN_MISSION_COMMAND };

/** The title of the QuickPick the open-mission command opens when run with no mission path. */
export const PICK_MISSION_TITLE = 'Open Mission';

/** The placeholder of the QuickPick the open-mission command opens when run with no mission path. */
export const PICK_MISSION_PLACEHOLDER = 'The live mission whose window to open';

/** The title of the QuickPick the open-idea command opens when run with no idea path. */
export const PICK_IDEA_TITLE = 'Open Idea';

/** The placeholder of the QuickPick the open-idea command opens when run with no idea path. */
export const PICK_IDEA_PLACEHOLDER = 'The idea whose window to open';

/** The id of the side-bar view, as the manifest's `views` entry contributes it. */
export const MISSIONS_VIEW = 'gurita.missions';

/** The icon of a mission row while the mission's run is going. */
export const RUNNING_ICON = 'loading~spin';

/** The icon of a mission row while the mission waits on the user, its run going or not. */
export const WAITING_ICON = 'bell-dot';

/** The hover text of the view's badge, counting the missions and the ideas that wait on the user, a kind with none left out. */
export function waitingBadgeTooltip(missions: number, ideas = 0): string {
  const counted = [
    ...(missions > 0 ? [missions === 1 ? '1 mission' : `${missions} missions`] : []),
    ...(ideas > 0 ? [ideas === 1 ? '1 idea' : `${ideas} ideas`] : []),
  ];
  return `${counted.join(' and ')} ${missions + ideas === 1 ? 'waits' : 'wait'} on you`;
}

/** The view's badge counting the missions among `missions` and the ideas among `ideas` that wait on the user, undefined while none does. */
export function waitingBadge(missions: readonly MissionRow[], ideas: readonly IdeaRow[] = []): vscode.ViewBadge | undefined {
  const waiting = (rows: readonly { state: RowState }[]): number => rows.filter((row) => row.state === 'waiting').length;
  const [ofMissions, ofIdeas] = [waiting(missions), waiting(ideas)];
  return ofMissions + ofIdeas === 0 ? undefined : { value: ofMissions + ofIdeas, tooltip: waitingBadgeTooltip(ofMissions, ofIdeas) };
}

/**
 * The refresh command, Gurita: Refresh Missions, which the Command Palette offers and the view's
 * Refresh title-bar action runs: it re-reads the live missions, redrawing the tree and every open
 * window from the fresh read, and re-reads the Settings window while it is shown.
 */
export const REFRESH_COMMAND = 'gurita.refreshMissions';

/**
 * The command a click on the starting row and on the bootstrap offer row runs: the starting row's
 * offered by the Command Palette as Gurita: New idea, the bootstrap offer's hidden from it.
 */
export const STARTING_COMMANDS: Readonly<Record<StartingButton, string>> = {
  bootstrap: 'gurita.bootstrapWorkflow',
  discussGoal: 'gurita.newMission',
};

/** The command of the starting row's inline icon action and context-menu entry, hidden from the Command Palette. */
export const PICK_VARIANT_COMMAND = 'gurita.pickStartingVariant';

/** The `contextValue` of the starting row and of the bootstrap offer row, which the manifest's `view/item/context` entries match. */
export const STARTING_ROW_CONTEXT = 'gurita.startingRow';

/** The `contextValue` of a live mission's row, which the manifest's `view/item/context` entries of its context menu match. */
export const MISSION_ROW_CONTEXT = 'gurita.missionRow';

/** The hidden command of a mission row's context-menu entry opening the mission's `requirements.md`. */
export const OPEN_REQUIREMENTS_COMMAND = 'gurita.openMissionRequirements';

/** The hidden command of a mission row's context-menu entry opening the mission's `TASKS_TODO.md`. */
export const OPEN_TASKS_COMMAND = 'gurita.openMissionTasks';

/** The hidden command of a mission row's context-menu entry revealing the mission's directory in the Explorer. */
export const REVEAL_MISSION_COMMAND = 'gurita.revealMission';

/** The hidden command of a mission row's context-menu entry copying the mission's path. */
export const COPY_MISSION_PATH_COMMAND = 'gurita.copyMissionPath';

/** The `contextValue` of the row of an idea not yet handed over, which the manifest's `view/item/context` entries of the promotion match, and those of every idea's row too. */
export const IDEA_ROW_CONTEXT = 'gurita.ideaRow';

/** The `contextValue` of a handed-over idea's row, which the manifest's `view/item/context` entries of every idea's row match and those of the promotion do not. */
export const HANDED_OVER_ROW_CONTEXT = 'gurita.handedOverIdeaRow';

/** The hidden command of an idea row's context-menu entry opening the idea's `idea.md`. */
export const OPEN_IDEA_DOCUMENT_COMMAND = 'gurita.openIdeaDocument';

/** The hidden command of an idea row's context-menu entry revealing the idea's directory in the Explorer. */
export const REVEAL_IDEA_COMMAND = 'gurita.revealIdea';

/** The hidden command of an idea row's context-menu entry copying the idea's path. */
export const COPY_IDEA_PATH_COMMAND = 'gurita.copyIdeaPath';

/** The hidden command of an idea row's action promoting the idea to a mission. */
export const PROMOTE_IDEA_COMMAND = 'gurita.promoteIdea';

/** The hidden command of an idea row's action choosing the promotion's variant. */
export const PICK_PROMOTION_COMMAND = 'gurita.pickPromotionVariant';

/** VS Code's own command selecting a resource in the Explorer, which Reveal in Explorer View runs. */
export const REVEAL_IN_EXPLORER = 'revealInExplorer';

/** The error notification telling that the mission's or the idea's file `file` could not be opened, its cause following. */
export function openFailure(file: string, cause: string): string {
  return `${file} could not be opened: ${cause}`;
}

/** The icon of the starting row and of the bootstrap offer row. */
export const STARTING_ICONS: Readonly<Record<StartingButton, string>> = {
  bootstrap: 'tools',
  discussGoal: 'comment-discussion',
};

/** The icon of the plugin notice row. */
export const PLUGIN_NOTICE_ICON = 'warning';

/** The id of the plugin notice row's tree item. */
export const PLUGIN_NOTICE_ID = 'gurita.pluginNotice';

/** The label of the row whose children are the project's ideas. */
export const IDEAS_LABEL = 'Ideas';

/** The id of the Ideas row's tree item. */
export const IDEAS_ID = 'gurita.ideas';

/** The icon of the Ideas row. */
export const IDEAS_GROUP_ICON = 'library';

/** The label of the one child the Ideas row holds while it lists no idea, the project having none or only hidden ones, which Open Idea… then says in a notification too. */
export const NO_IDEA_LABEL = 'No idea waits for promotion.';

/** The label of the one child the Ideas row holds while the ideas cannot be read, and the opening of the error notification Open Idea… then shows, the cause following it. */
export const IDEAS_FAILURE_LABEL = 'The ideas could not be read.';

/** The hidden command a click on a finished mission's row runs, opening or revealing that mission's window. */
export { OPEN_FINISHED_COMMAND };

/** The label of the row whose children are the finished missions. */
export const FINISHED_LABEL = 'Finished missions';

/** The id of the Finished missions row's tree item. */
export const FINISHED_ID = 'gurita.finishedMissions';

/** The icon of the Finished missions row. */
export const FINISHED_GROUP_ICON = 'archive';

/** The icon of each finished mission's row. */
export const FINISHED_ICON = 'pass';

/** The label of the one child the Finished missions row expands to while no mission is finished. */
export const NO_FINISHED_LABEL = 'No mission is finished.';

/** The label of the one child the Finished missions row expands to while the finished missions cannot be read. */
export const FINISHED_FAILURE_LABEL = 'The finished missions could not be read.';

/**
 * A row of the side-bar view: the plugin notice row with its hover text, the bootstrap offer row or
 * the starting row, a live mission's row, the Ideas row, an idea's row beneath it with
 * what its promotion's control runs, the Finished missions row, a finished mission's row beneath it, or the one note beneath either saying
 * it has none or its read failed.
 */
export type TreeRow =
  | { kind: 'notice'; tooltip: string }
  | { kind: 'starting'; row: StartingRow }
  | { kind: 'mission'; row: MissionRow }
  | { kind: 'ideasGroup' }
  | { kind: 'idea'; row: IdeaRow; promotion: StartingOffer }
  | { kind: 'ideasNote'; label: string; tooltip?: string }
  | { kind: 'finishedGroup' }
  | { kind: 'finished'; mission: FinishedMission }
  | { kind: 'finishedNote'; label: string; tooltip?: string };

/**
 * Each harness's enabled state, read afresh from the variant store file; every harness enabled,
 * as each starts, when the file cannot be read, the Settings window telling that failure.
 */
function enabledStates(): HarnessStates {
  try {
    return readHarnessStates(variantStoreFile(os.homedir()));
  } catch {
    return Object.fromEntries(HARNESSES.map((harness) => [harness.key, true])) as HarnessStates;
  }
}

/**
 * The plugin notice row's hover text for the session's latest finished harness check and each
 * harness's enabled state read afresh, or undefined while the row does not stand.
 */
export function noticeTooltip(): string | undefined {
  return pluginNotice(sessionHarnessCheck(), enabledStates());
}

/** The tree item drawing the plugin notice row: a leaf with a warning icon whose click opens the Settings window. */
export function noticeItem(tooltip: string): vscode.TreeItem {
  const item = new vscode.TreeItem(PLUGIN_NOTICE_LABEL, vscode.TreeItemCollapsibleState.None);
  item.id = PLUGIN_NOTICE_ID;
  item.tooltip = tooltip;
  item.iconPath = new vscode.ThemeIcon(PLUGIN_NOTICE_ICON);
  item.command = { command: SETTINGS_COMMAND, title: 'Open Settings' };
  return item;
}

/** The view's message while the session's live read lists no mission. */
export const NO_MISSION_MESSAGE = 'No mission is live.';

/** The opening of the view's message while the session's live read fails, the cause following it. */
export const FAILURE_MESSAGE = 'The live missions could not be read.';

/**
 * The view's message for the session's live read as it stands: the no-mission line, the failure
 * line followed by the cause, or none while the read is pending or lists missions.
 */
export function viewMessage(): string | undefined {
  const read = sessionRead();
  if (read.state === 'failed') {
    return `${FAILURE_MESSAGE} ${read.cause}`;
  }
  if (read.state === 'read' && read.missions.length === 0) {
    return NO_MISSION_MESSAGE;
  }
  return undefined;
}

/**
 * The session's live read once it has settled, starting it when nothing has started it yet and
 * waiting for its first kept read while it is pending.
 */
export async function settledRead(context: vscode.ExtensionContext): Promise<SessionRead> {
  startLiveRead(context);
  if (sessionRead().state === 'pending') {
    await new Promise<void>((resolve) => {
      const listening = onSessionRead(() => {
        listening.dispose();
        resolve();
      });
    });
  }
  return sessionRead();
}

/** A live mission as the open-mission QuickPick offers it: its title as the label, its path as the description. */
export interface MissionPick extends vscode.QuickPickItem {
  path: string;
}

/**
 * The open-mission command run with no mission path, as the Command Palette runs it: once the
 * session's live read has settled, a QuickPick of the live missions in the order the read printed
 * them, the picked one's window opened or revealed and a dismissed QuickPick opening nothing; with
 * no mission live, or while the read fails, a notification saying so in place of the QuickPick.
 */
export async function pickMission(context: vscode.ExtensionContext): Promise<void> {
  const read = await settledRead(context);
  if (read.state === 'failed') {
    void vscode.window.showErrorMessage(`${FAILURE_MESSAGE} ${read.cause}`);
    return;
  }
  if (read.state !== 'read') {
    return;
  }
  if (read.missions.length === 0) {
    void vscode.window.showInformationMessage(NO_MISSION_MESSAGE);
    return;
  }
  const items: MissionPick[] = read.missions.map(({ mission }) => ({ label: mission.title, description: mission.path, path: mission.path }));
  const picked = await vscode.window.showQuickPick(items, { title: PICK_MISSION_TITLE, placeHolder: PICK_MISSION_PLACEHOLDER });
  if (picked !== undefined) {
    openMissionWindow(context, picked.path);
  }
}

/** An idea as the open-idea QuickPick offers it: its title as the label, its path as the description. */
export interface IdeaPick extends vscode.QuickPickItem {
  path: string;
}

/**
 * The open-idea command run with no idea path, as the Command Palette runs it: once the session's
 * live read has settled, a QuickPick of the ideas that have a row at that moment, in the rows' order
 * (`ideaRows`), the picked one's window opened or revealed and a dismissed QuickPick opening nothing;
 * with no idea to list, or while the ideas or the live missions read before them cannot be read, a
 * notification saying so in place of the QuickPick.
 */
export async function pickIdea(context: vscode.ExtensionContext): Promise<void> {
  const read = await settledRead(context);
  if (read.state === 'pending') {
    return;
  }
  const failed = read.state === 'failed' ? read : read.ideas.state === 'failed' ? read.ideas : undefined;
  if (failed !== undefined) {
    void vscode.window.showErrorMessage(`${IDEAS_FAILURE_LABEL} ${failed.cause}`);
    return;
  }
  const items: IdeaPick[] = ideaRows().map((row) => ({ label: row.label, description: row.path, path: row.path }));
  if (items.length === 0) {
    void vscode.window.showInformationMessage(NO_IDEA_LABEL);
    return;
  }
  const picked = await vscode.window.showQuickPick(items, { title: PICK_IDEA_TITLE, placeHolder: PICK_IDEA_PLACEHOLDER });
  if (picked !== undefined) {
    openIdeaWindow(context, picked.path);
  }
}

/** The side-bar view's tree, which `redraw` asks the editor to draw afresh. */
export interface MissionTree {
  redraw(): void;
}

/**
 * The rows of the session's live read as it stands: one per live mission, none until it reads, each
 * with whether its run is going, whether a task of that run waits for the user, whether its last run stopped with its terminal still open, and
 * whether its mission files hold an uncommitted change, and with what waits for it in `queue` and what holds it there.
 */
export function missionRows(queue: CanvasQueue = EMPTY_CANVAS_QUEUE): MissionRow[] {
  const read = sessionRead();
  if (read.state !== 'read') {
    return [];
  }
  const running = new Set(runningMissions());
  const taskWaits = new Set(missionsWithWaitingTask());
  const stopped = new Set(stoppedMissions());
  return read.missions.map(({ mission, documents, workflow, stops }) => {
    const run = { running: running.has(mission.path), taskWaits: taskWaits.has(mission.path), stopped: stopped.has(mission.path), changed: (stops?.changes?.length ?? 0) > 0 };
    return missionRow(mission, documents, workflow, run, canvasWork(queue, { kind: 'mission', path: mission.path }), canvasHold(queue, { kind: 'mission', path: mission.path }));
  });
}

/**
 * The rows of the project's ideas as the session's live read holds them: one per idea that is not
 * hidden, as `ideaHidden` decides, none until it reads or while `ideas/` cannot be read, each with
 * whether a run of it is going and whether its last run stopped with its terminal still open, and,
 * `promotion` given, what its promotion's control runs, and with what waits for it in `queue` and what holds it there.
 */
export function ideaRows(promotion?: StartingOffer, queue: CanvasQueue = EMPTY_CANVAS_QUEUE): IdeaRow[] {
  const read = sessionRead();
  if (read.state !== 'read' || read.ideas.state !== 'read') {
    return [];
  }
  const running = new Set(runningIdeas());
  const stopped = new Set(stoppedIdeas());
  const live = new Set(read.missions.map(({ mission }) => mission.path));
  return read.ideas.ideas.flatMap((idea) => {
    const run = { running: running.has(idea.path), stopped: stopped.has(idea.path) };
    return ideaHidden(idea, live, run) ? [] : [ideaRow(idea, run, promotion, canvasWork(queue, { kind: 'idea', path: idea.path }), canvasHold(queue, { kind: 'idea', path: idea.path }))];
  });
}

/** The children of the Ideas row: one row per idea listed, else the one note saying there is none, or that the read failed with its cause. */
export function ideasChildren(context: vscode.ExtensionContext): TreeRow[] {
  const read = sessionRead();
  if (read.state !== 'read') {
    return [];
  }
  if (read.ideas.state === 'failed') {
    return [{ kind: 'ideasNote', label: IDEAS_FAILURE_LABEL, tooltip: read.ideas.cause }];
  }
  const promotion = promotionOffer(context);
  const rows = ideaRows(promotion, storedCanvasQueue(context.workspaceState));
  return rows.length === 0 ? [{ kind: 'ideasNote', label: NO_IDEA_LABEL }] : rows.map((row): TreeRow => ({ kind: 'idea', row, promotion }));
}

/**
 * Whether the bootstrap offer row stands: the session's live read has read the project root and
 * neither context file there, read afresh, holds the workflow heading.
 */
export function bootstrapStands(): boolean {
  const root = sessionRoot();
  return root !== undefined && bootstrapOffered(root);
}

/**
 * The starting row, beneath the bootstrap offer row when `bootstrap` holds, their
 * recipes read afresh, each on the variant the project remembers.
 */
export function startingRows(context: vscode.ExtensionContext, bootstrap = false): StartingRow[] {
  const offers = startingOffers(context);
  const row = startingRow(STARTING_ROW.button, STARTING_ROW.label, offers[STARTING_ROW.button]);
  return bootstrap ? [startingRow(BOOTSTRAP_ROW.button, BOOTSTRAP_ROW.label, offers[BOOTSTRAP_ROW.button], BOOTSTRAP_REASON), row] : [row];
}

/**
 * The tree item drawing the starting row or the bootstrap offer row `row`: a leaf whose click runs the variant it
 * describes, its `contextValue` offering the inline icon action and the context-menu entry.
 */
export function startingItem(row: StartingRow): vscode.TreeItem {
  const item = new vscode.TreeItem(row.label, vscode.TreeItemCollapsibleState.None);
  item.id = `gurita.starting.${row.button}`;
  item.description = row.description;
  item.tooltip = row.tooltip;
  item.iconPath = new vscode.ThemeIcon(STARTING_ICONS[row.button]);
  item.contextValue = STARTING_ROW_CONTEXT;
  item.command = { command: STARTING_COMMANDS[row.button], title: row.label };
  return item;
}

/**
 * The icon of the row in the state `state` of a mission or an idea drawn as `look`: its own codicon
 * while idle, in its colour whatever the state, or uncoloured while none is kept.
 */
function stateIcon(state: RowState, look: Look): vscode.ThemeIcon {
  const id = state === 'running' ? RUNNING_ICON : state === 'waiting' ? WAITING_ICON : look.icon;
  return tintedIcon(id, look.colour);
}

/**
 * The tree item drawing the row `row`, its icon the mission's as `look` gives it: a leaf whose click
 * runs the open-mission command with the mission's path, opening that mission's window or revealing
 * it when it is open, its `contextValue` offering the four entries of its context menu.
 */
export function rowItem(row: MissionRow, look: Look): vscode.TreeItem {
  const item = new vscode.TreeItem(row.label, vscode.TreeItemCollapsibleState.None);
  item.id = row.path;
  item.description = row.description;
  item.tooltip = row.tooltip;
  item.iconPath = stateIcon(row.state, look);
  item.contextValue = MISSION_ROW_CONTEXT;
  item.command = { command: OPEN_MISSION_COMMAND, title: 'Open Mission', arguments: [row.path] };
  return item;
}

/**
 * The path of the mission or the idea whose row is `element`, when it is a row of the kind `kind`;
 * undefined otherwise, the context-menu commands then doing nothing.
 */
function rowPath(element: unknown, kind: 'mission' | 'idea'): string | undefined {
  const row = element as TreeRow | undefined;
  return (row?.kind === 'mission' || row?.kind === 'idea') && row.kind === kind ? row.row.path : undefined;
}

/**
 * Opens the file `file` in the directory `directory`, the path of a mission or an idea its row gave,
 * in an editor, telling in an error notification when it cannot be opened, such as when it is missing.
 */
async function openRowFile(directory: string | undefined, file: string): Promise<void> {
  const root = sessionRoot();
  if (root === undefined || directory === undefined) {
    return;
  }
  try {
    await vscode.window.showTextDocument(vscode.Uri.file(path.join(root, directory, file)));
  } catch (error) {
    void vscode.window.showErrorMessage(openFailure(`${directory}${file}`, error instanceof Error ? error.message : String(error)));
  }
}

/** Selects the directory `directory`, the path of a mission or an idea its row gave, in the Explorer. */
async function revealRow(directory: string | undefined): Promise<void> {
  const root = sessionRoot();
  if (root !== undefined && directory !== undefined) {
    await vscode.commands.executeCommand(REVEAL_IN_EXPLORER, vscode.Uri.file(path.resolve(root, directory)));
  }
}

/** Puts the path of a mission or an idea its row gave on the clipboard as the live read holds it, trailing slash included. */
async function copyRowPath(directory: string | undefined): Promise<void> {
  if (directory !== undefined) {
    await vscode.env.clipboard.writeText(directory);
  }
}

/** The tree item drawing the Ideas row: expanded by default, its children the project's ideas. */
export function ideasGroupItem(): vscode.TreeItem {
  const item = new vscode.TreeItem(IDEAS_LABEL, vscode.TreeItemCollapsibleState.Expanded);
  item.id = IDEAS_ID;
  item.iconPath = new vscode.ThemeIcon(IDEAS_GROUP_ICON);
  return item;
}

/**
 * The tree item drawing the idea's row `row`, its icon the idea's as `look` gives it: a leaf whose
 * click opens that idea's window or reveals it, its `contextValue` offering the three entries of every
 * idea's context menu, and the promotion and its variants while the idea is not handed over.
 */
export function ideaItem(row: IdeaRow, look: Look): vscode.TreeItem {
  const item = new vscode.TreeItem(row.label, vscode.TreeItemCollapsibleState.None);
  item.id = `${IDEAS_ID}.${row.path}`;
  item.description = row.description;
  item.tooltip = row.tooltip;
  item.iconPath = stateIcon(row.state, look);
  item.contextValue = row.promotable ? IDEA_ROW_CONTEXT : HANDED_OVER_ROW_CONTEXT;
  item.command = { command: OPEN_IDEA_COMMAND, title: 'Open Idea', arguments: [row.path] };
  return item;
}

/** The tree item drawing the Finished missions row: collapsed by default, its children the finished missions. */
export function finishedGroupItem(): vscode.TreeItem {
  const item = new vscode.TreeItem(FINISHED_LABEL, vscode.TreeItemCollapsibleState.Collapsed);
  item.id = FINISHED_ID;
  item.iconPath = new vscode.ThemeIcon(FINISHED_GROUP_ICON);
  return item;
}

/** The label of a finished mission's row: its title, or its path when its finish commit's body names none (the tool's `-`). */
export function finishedLabel(mission: FinishedMission): string {
  return mission.title === '-' || mission.title === '' ? mission.path : mission.title;
}

/**
 * The tree item drawing the finished mission `mission`: a leaf labelled with its title, described
 * by the date it was finished, whose click opens that mission's window or reveals it.
 */
export function finishedItem(mission: FinishedMission): vscode.TreeItem {
  const label = finishedLabel(mission);
  const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
  item.id = `${FINISHED_ID}.${mission.path}`;
  item.description = mission.date;
  item.tooltip = [label, mission.path, `Finished: ${mission.date}`].join('\n');
  item.iconPath = new vscode.ThemeIcon(FINISHED_ICON);
  item.command = { command: OPEN_FINISHED_COMMAND, title: 'Open Finished Mission', arguments: [mission.path, label] };
  return item;
}

/** The tree item drawing the note beneath the group row whose id is `group`: a leaf with no click. */
function noteItem(group: string, label: string, tooltip?: string): vscode.TreeItem {
  const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
  item.id = `${group}.note`;
  if (tooltip !== undefined) {
    item.tooltip = tooltip;
  }
  return item;
}

/**
 * The children of the Finished missions row: one row per finished mission of the project at
 * `root`, newest first, read afresh with the bundled missions tool, every one kept; else the one
 * note saying none is finished, or that the read failed with its cause.
 */
export async function finishedRows(context: vscode.ExtensionContext, root: string | undefined): Promise<TreeRow[]> {
  if (root === undefined) {
    return [];
  }
  const read = await readFinishedMissions(root, context.asAbsolutePath('bundled/missions.py'));
  if (read.state === 'failed') {
    return [{ kind: 'finishedNote', label: FINISHED_FAILURE_LABEL, tooltip: read.cause }];
  }
  if (read.missions.length === 0) {
    return [{ kind: 'finishedNote', label: NO_FINISHED_LABEL }];
  }
  return read.missions.map((mission): TreeRow => ({ kind: 'finished', mission }));
}

/** The tree item drawing the row `element`, whatever its kind, a mission's and an idea's with the icon and the colour `kept` holds for it. */
function treeItem(element: TreeRow, kept: KeptLooks): vscode.TreeItem {
  switch (element.kind) {
    case 'notice':
      return noticeItem(element.tooltip);
    case 'starting':
      return startingItem(element.row);
    case 'mission':
      return rowItem(element.row, missionLook(kept, element.row.path));
    case 'ideasGroup':
      return ideasGroupItem();
    case 'idea':
      return ideaItem(element.row, ideaLook(kept, element.row.path));
    case 'ideasNote':
      return noteItem(IDEAS_ID, element.label, element.tooltip);
    case 'finishedGroup':
      return finishedGroupItem();
    case 'finished':
      return finishedItem(element.mission);
    case 'finishedNote':
      return noteItem(FINISHED_ID, element.label, element.tooltip);
  }
}

/**
 * Creates the side-bar view's tree, its rows and its message redrawn on every re-read the session's live read keeps, and
 * returns it so the run listeners can redraw it at every run's start and end, and the queue's at every change kept.
 */
export function registerMissionTree(context: vscode.ExtensionContext): MissionTree {
  const changed = new vscode.EventEmitter<void>();
  /** The plugin notice row's hover text as the tree was last resolved with, undefined with no row. */
  let drawnNotice: string | undefined;
  const provider: vscode.TreeDataProvider<TreeRow> = {
    onDidChangeTreeData: changed.event,
    getTreeItem: (element) => treeItem(element, storedLooks(context.workspaceState)),
    getChildren(element?: TreeRow): TreeRow[] | Promise<TreeRow[]> {
      if (element !== undefined) {
        if (element.kind === 'ideasGroup') {
          return ideasChildren(context);
        }
        return element.kind === 'finishedGroup' ? finishedRows(context, sessionRoot()) : [];
      }
      startLiveRead(context);
      startHarnessCheck(context);
      drawnNotice = noticeTooltip();
      return [
        ...(drawnNotice === undefined ? [] : [{ kind: 'notice', tooltip: drawnNotice } as TreeRow]),
        ...startingRows(context, bootstrapStands()).map((row): TreeRow => ({ kind: 'starting', row })),
        ...missionRows(storedCanvasQueue(context.workspaceState)).map((row): TreeRow => ({ kind: 'mission', row })),
        ...(sessionRoot() === undefined ? [] : [{ kind: 'ideasGroup' } as TreeRow, { kind: 'finishedGroup' } as TreeRow]),
      ];
    },
  };
  const view = vscode.window.createTreeView(MISSIONS_VIEW, { treeDataProvider: provider });
  const redraw = (): void => {
    forgetStartingOffers();
    view.message = viewMessage();
    const queue = storedCanvasQueue(context.workspaceState);
    view.badge = waitingBadge(missionRows(queue), ideaRows(undefined, queue));
    changed.fire();
  };
  context.subscriptions.push(
    changed,
    view,
    onSessionRead(redraw),
    onStartingSelection(redraw),
    onHarnessCheck(() => {
      if (noticeTooltip() !== drawnNotice) {
        redraw();
      }
    }),
    vscode.commands.registerCommand(REFRESH_COMMAND, () => {
      refreshMissions(context);
      void refreshSettings(context);
    }),
    ...[BOOTSTRAP_ROW, STARTING_ROW].map(({ button }) =>
      vscode.commands.registerCommand(STARTING_COMMANDS[button], async () => {
        startLiveRead(context);
        // With no row drawn the recipe is read here, and the project's own recipe file is known only once the read has settled.
        if (!startingOffersDrawn()) {
          await settledRead(context);
        }
        await runStartingRow(context, button);
      }),
    ),
    vscode.commands.registerCommand(OPEN_MISSION_COMMAND, (mission?: unknown) => {
      if (typeof mission === 'string') {
        openMissionWindow(context, mission);
        return undefined;
      }
      return pickMission(context);
    }),
    vscode.commands.registerCommand(OPEN_IDEA_COMMAND, (idea?: unknown) => {
      if (typeof idea === 'string') {
        openIdeaWindow(context, idea);
        return undefined;
      }
      return pickIdea(context);
    }),
    vscode.commands.registerCommand(OPEN_FINISHED_COMMAND, (mission?: unknown, title?: unknown) => {
      const root = sessionRoot();
      if (typeof mission === 'string' && root !== undefined) {
        openFinishedWindow(context, root, mission, typeof title === 'string' && title !== '' ? title : mission);
      } else {
        startLiveRead(context);
      }
    }),
    vscode.commands.registerCommand(OPEN_REQUIREMENTS_COMMAND, (element?: unknown) => openRowFile(rowPath(element, 'mission'), 'requirements.md')),
    vscode.commands.registerCommand(OPEN_TASKS_COMMAND, (element?: unknown) => openRowFile(rowPath(element, 'mission'), 'TASKS_TODO.md')),
    vscode.commands.registerCommand(REVEAL_MISSION_COMMAND, (element?: unknown) => revealRow(rowPath(element, 'mission'))),
    vscode.commands.registerCommand(COPY_MISSION_PATH_COMMAND, (element?: unknown) => copyRowPath(rowPath(element, 'mission'))),
    vscode.commands.registerCommand(OPEN_IDEA_DOCUMENT_COMMAND, (element?: unknown) => openRowFile(rowPath(element, 'idea'), IDEA_NAME)),
    vscode.commands.registerCommand(REVEAL_IDEA_COMMAND, (element?: unknown) => revealRow(rowPath(element, 'idea'))),
    vscode.commands.registerCommand(COPY_IDEA_PATH_COMMAND, (element?: unknown) => copyRowPath(rowPath(element, 'idea'))),
    vscode.commands.registerCommand(PROMOTE_IDEA_COMMAND, (element?: TreeRow) =>
      element?.kind === 'idea' && element.row.promotable ? promoteIdea(context, element.row.path, element.promotion) : undefined,
    ),
    vscode.commands.registerCommand(PICK_PROMOTION_COMMAND, (element?: TreeRow) =>
      element?.kind === 'idea' && element.row.promotable ? pickPromotionVariant(context) : undefined,
    ),
    vscode.commands.registerCommand(PICK_VARIANT_COMMAND, (element?: TreeRow) => {
      startLiveRead(context);
      return element?.kind === 'starting' ? pickStartingVariant(context, element.row.button) : undefined;
    }),
  );
  return { redraw };
}
