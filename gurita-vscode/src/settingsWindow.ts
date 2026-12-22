// The Settings window: one webview panel of its own in the editor area, belonging to no mission,
// opened by the Settings command, which the Command Palette offers and which the side-bar view's title
// bar, beside Refresh, and the editor title bar of every mission's and idea's window run as an icon
// action, and revealed when it is already open. Its `webview.html`
// is set once, to the page shell the mission windows use with the window's own script,
// `out/webview/settings.js`, which posts a ready message on every load, the window opened or
// shown again included, and draws what the extension answers. Every ready message is answered
// with each harness's enabled state, its model and effort lists, the person's default task
// assignment, the values of the three runs the extension owns, and the recipes and variants, each
// read afresh, and with the harness check.
//
// The harness check belongs to the extension's session, not to the window: it first runs, the
// packaged `harness_check.py` through `execFile` from the project root, on the side-bar view's
// first drawing or the first opening of the window after the extension activates, whichever comes
// first, and its result is kept in this module's state for the
// rest of that session, across every close and reopening of the window, every later opening
// posting the result kept without running the check again. Only the window's check-again control
// and the end of an install or update run run it afresh: no refresh, re-read, or reopening does, a restart or a window reload ends the
// session, and no timestamp or stored record is kept. The view starts it in the background
// (`startHarnessCheck`) through the code path the window's opening runs, so it most often runs
// before the window is first opened, that opening then posting the result kept. Its result reaches the window and the side-bar view's plugin notice row (`pluginNotice.ts`) alone,
// the latest finished result standing for the notice while a later check runs, and the mission
// pages are drawn and their clicks run whatever it reports.
//
// The window also starts the install and update runs (`pluginRuns.ts`): a page's request to install
// or update the plugin on a harness that is a CLI, never on Claude Desktop, starts the packaged `install_plugin.py` as a terminal's own
// process at the project root, opened and shown as a recipe run's terminal is, with a note of the
// run kept in this extension's state for the session, so that at most one goes at a time: while it
// stands a second request starts nothing, showing a notification and revealing that run's terminal,
// and check again runs no check. The note is posted to the window on every ready message and each
// time it changes, and the page draws check again disabled while it stands. An install request
// from the page starts the run at once, with no confirmation; on Claude Code VS Code's own quick
// pick first lists the scopes the request offers, each with where an install there is recorded,
// user alone when no workspace folder is open, whether one is being posted to the page on every
// ready message, and a dismissed pick installs nothing. When the run's terminal
// closes, its exit status read from the terminal, the window reports how the run ended in a
// notification, an information one for a success, adding the one sentence that running sessions of
// that harness must be restarted to use the new copy, and an error one for a failure, a failed
// release lookup included, and then runs the whole harness check afresh through the code path check
// again runs, its result replacing the kept one for every harness.
//
// Claude Desktop's outcome is read beside the script's, from its application bundle
// (`harnessCheck.ts`), and the window's model and effort lists, as its install and update runs,
// cover the three CLIs alone. Claude Desktop is offered only in a local macOS window, by the fixed
// rule `desktopOffered` reads from the window (`desktopOfferedHere`), with no probe of the
// application: every ready message tells the page, with whether a folder is open, whether it is
// offered, and where it is not the page draws no row for it, no line editor offers it, and a pick
// of it writes nothing.
//
// The window enables and disables each harness, Claude Desktop included: a click of a harness's enable or disable control
// writes that state to the harness part of the variant store file and posts it again. Every
// harness starts enabled and stays so until the person disables it, the check never changing it.
// The window holds each harness's model list and its one effort list for the whole harness: the
// lists the extension ships (`SHIPPED_LISTS` in `harnessSettings.ts`), merged afresh with the
// `--model` and `--effort` values, on a Codex line `-m` and the config override
// `-c model_reasoning_effort=<level>`, the lines of the shipped recipes, the project recipes, the own recipes, and the stored variants carry, with the
// person's overlay from the harness part of the variant store file laid over them. A click of a
// list's add control asks for the entry in VS Code's own input box, whose validation refuses an
// empty entry and one the list already offers, and a click of an entry's remove control takes it
// out of the offer; either is written to the overlay and the lists posted again.
//
// The window holds the person's default task assignment (`defaultAssignment.ts`): a harness, a
// model, and an effort kept per user in the `defaultAssignment` part of the variant store file,
// beside its harness part, read afresh and posted with whether the person set it, the shipped
// Claude Code, `opus`, `high` standing until then. A pick in one of its three dropdowns changes that
// one value and writes the three together: a harness only among the enabled Claude Code,
// Antigravity, and Codex, Claude Desktop never taken, the default then standing on that harness's
// first listed model and keeping its effort where that harness's effort list offers it, otherwise
// its first listed; a model or an effort only from the lists of the default's harness while that
// harness is enabled. Any other pick writes and posts nothing, a harness listing no model or no
// effort is told in an error notification, and every pick written posts the default again, and
// the runs' values with it, a run whose values are unset standing on the default.
//
// The window holds the values of the three runs the extension owns, the run that assigns a mission's
// tasks, the run that writes the assignment guideline, and the run that trains the principle store
// (`runAssignments.ts`): for each a harness,
// a model, and an effort kept per user in the `runAssignments` part of the variant store file,
// read afresh and posted with where they come from, the run's own, the person's default, or the
// shipped default, a run whose values are unset standing on the default as it stands. A pick in
// one of a run's three dropdowns changes that one value and writes the run's three together,
// starting from the values it stands on: a harness only among the enabled Claude Code, Antigravity,
// and Codex, Claude Desktop never taken, a model or an effort only from the lists of the harness
// standing while it is enabled, the other of the two kept where that list holds it, otherwise its
// first listed (`pickedRunAssignment`). Any other pick writes and posts nothing, a harness listing
// no model or no effort is told in an error notification, and every pick written posts the runs'
// values again. A run whose values could not be read is posted with the cause, the other run as it
// reads.
//
// The window also starts the run that writes or updates the assignment guideline
// (`guidelineRun.ts`), from its Task assignment guideline part: every ready message, refresh, and
// end of that run posts whether `task_assignment_guideline.md` stands in the project root, or that
// no folder is open, and the note of the guideline run going. A page's request composes the run's
// interactive line from the guideline run's three values as they stand when it starts, its own or
// the default's (`readRunAssignment`), and the bundled guideline prompt filled with the write it
// makes and the bundled missions tool's path, reading neither the saved picks nor git, and starts it
// as a terminal's own process at the project root, as the install and update runs are started,
// under a note of its own kept for the session, so that at most one goes at a time: while it stands
// a second request starts nothing, showing a notification and revealing that run's terminal. A
// request that cannot start its run, no folder being open or the run's values or the prompt not
// read, is told in an error notification, nothing started.
//
// The window also starts the run that trains the principle store (`trainingRun.ts`), from its
// Answer decision principles part: every ready message, refresh, and close of that run's terminal
// posts whether `answer_decision_principles.md` stands in the project root and the count of the
// finished missions new since its last training, read by running the bundled missions tool's
// `untrained` query with `python3` from the project root (`principleStore.ts`), the extension
// running no git of its own for it, or that no folder is open, and every ready message and the
// run's start and end post the note of the training run going. Nothing else re-reads the count
// while the window stands open: the window is tied to no git watcher, so a mission finished
// meanwhile shows only after one of those moments. A page's request composes the run's interactive
// line from the training run's three values as they stand when it starts, its own or the default's,
// its prompt the installed training skill alone, and starts it as the guideline run is started,
// under a note of its own, so that at most one goes at a time: while it stands a second request
// starts nothing, showing a notification and revealing that run's terminal. A request that cannot
// start its run, no folder being open or the run's values not read, is told in an error
// notification, nothing started. The count is not read again for a request: the page draws its
// control disabled while the count posted is zero.
//
// The window also edits variants: every recipe, the chains, the twelve fixed-name button recipes,
// and the recipes and variants of the project's recipe file and of the own recipe file alike, each
// with its variants as the variant store lays them over the three Markdown files,
// a project variant marked as the project's and an own one as the person's, its default marked,
// and the variants a hiding record hides. A click of a variant's duplicate, rename, delete, or default
// control, or of a reset control, on a listed variant returning its lines alone to its own origin,
// the lines its file holds or, for a stored one, those of the variant it was made from, its name
// kept, and on a deleted variant showing it again, is carried
// out through the variant store's edits (`variantEdits.ts`); a duplicate's name and a rename are
// asked for in VS Code's own input box, a rename's box opening on the current name, and the box's
// validation refusing an empty name and one the recipe's other variants carry. Each variant is
// posted with its lines and the line editor each gets: a `claude` or `agy` line carrying both
// `--model` and `--effort` gets model and effort dropdowns, a Codex line carrying `-m` its model
// dropdown and, when it also carries the override, its effort dropdown, and every other line is
// shown as its text, read-only; one of these lines, headless or interactive, a Codex one opening
// `codex exec` or a bare `codex '$gurita:…'`, gets a harness dropdown offering Claude Code,
// Antigravity, and Codex, Claude Desktop after them on a variant's last line, headless or
// interactive, the one line of a one-line variant included, and any other Codex line keeps its
// harness as text. The dropdown picks a harness together with its form, each CLI headless and
// interactive on a variant's last line and headless alone on every earlier line. A model or effort
// pick replaces the value the line carries through the store's edit (`replaceLineValue`), a
// harness pick rewrites the line onto the picked harness and into the picked form
// (`replaceLineHarness`), every variant changed in place: a shipped, project, or own one through the
// picks the store keeps and lays over the lines its file holds, no recipe file written, and a stored
// one in the store.
//
// Every edit made in the window shows at once on every other surface: the window's lists are
// posted again, and every shown mission window is posted its page again with the recipes re-read,
// or the failure state again while it stands, and the side-bar view's starting row is
// redrawn, its recipe read afresh (`recipesChanged`), and an enabling or disabling redraws the
// side-bar view's plugin notice row as well. A pick of the default task assignment and an edit of a
// model or effort list post every shown mission window its page again, its Remaining tasks list's
// assignments read against the default and the lists as they now stand (`assignmentsChanged`). The refresh command re-reads the window
// too, posting its lists afresh while it is shown, the harness check left as it stands.
//
// The window also holds the Discord section, the connection of this project to a Discord server
// through a bot of its own (`discordStore.ts`, `discordSettings.ts`): every ready message and
// refresh posts whether the bot's token is held, never the token itself, with the name and id of
// the application it belongs to, read from Discord with it, or the refusal that read met, the
// authorization link composed from that id, the target server's id, the category's name, the
// project folder's name while none is set, and the list of Discord user ids that may act. The
// token is asked for in VS Code's own input box drawn as a password and kept in secret storage
// alone; Replace asks for it again and Remove deletes it. The target server is picked in VS Code's
// quick pick among the servers the bot was added to, read from Discord at the click, or typed as an
// id in an input box; the category's name is typed in an input box opening on the name standing,
// refusing a name Discord does not take, and given back to the folder's name by a control of its
// own; and each user id that may act is typed in an input box refusing an id that is not one or is
// already listed, and removed by its chip's control. Add the bot to a server reads the application
// afresh and opens its authorization link in the browser. A value the store refuses, or a read
// Discord refuses where the click needs it, is told in an error notification, nothing written.
// Set up Discord runs the setup's steps (`discordSetup.ts`) with the values standing, its last
// step opening the window's Gateway connection (`discordBridge.ts`) and waiting for it to come up,
// and the section is posted while it runs and again with how it ended: every step passed, with the
// category's name, or the steps passed and the first that failed, named with its cause. The
// outcome is kept for the session and posted with every reading of the section until the next
// setup or a Disconnect, which marks the project disconnected, forgetting no id, closes the
// connection, and deletes nothing in Discord, so the next setup takes up every post and message by
// its remembered id. A second click while a setup or a rebuild runs starts nothing. A setup whose
// steps all passed then keeps, before its outcome is posted, every live mission's and idea's post and every open
// wait's message (`discordMissions.ts`), each refusal told in an error notification.
//
// Every reading of the section posts too whether the category remembered holds an earlier layout
// than the one the extension makes, which the Connection row says until a rebuild: until then the
// project is at rest (`isResting` in `discordStore.ts`), nothing sent to Discord for it, and Set up
// Discord stops at that category, changing nothing in Discord.
//
// Rebuild, taken while the project is set up with its token held, at rest or not, whatever the Gateway
// connection's state, removes everything standing in the project's category and makes the layout anew
// (`discordRebuild.ts`). Every click first works out what it would remove, by GET requests alone, and
// asks in VS Code's modal warning naming it, the section posted as asking until that is answered;
// only its confirming button starts the rebuild, whatever else closes it leaving everything, the
// outcome shown before included, as it stood. A list that cannot be worked out is told in an error
// notification, no question asked. The rebuild is shown, kept, and followed by the check as a setup
// is, in the same place, its steps its own.
//
// Beside Set up Discord stands the section's check (`discordCheck.ts`), one row per fact the bridge
// rests on, each passed or failed: the token reads, the bot is in the server, it holds each
// permission the link asks for, the category and its four standing channels stand open to the bot,
// and the connection is up. It sends GET requests alone and reads the Gateway client's state, so
// it takes and creates nothing in Discord. Like the harness check it is kept for the session: it
// first runs on the window's first ready message, then afresh on its Check again, at the end of
// every Set up Discord, rebuild, and Disconnect, and after a change of the token, the server, or the
// category, every reading of the window posting the check kept; the refresh command leaves it as
// it stands.
//
// The window can be opened at a target, given to `openSettings` or to the Settings command as its
// argument (`SettingsTarget`): a section by its name, the Discord section, as a notification of a
// fault the bridge cannot repair asks for it (`discordMissions.ts`), or Auto-assign and guideline
// runs, or `{ recipe }`, one recipe under Variants by its recipe name, the last two also as the
// settings jump beside a button on a mission's or an idea's page asks for it (`onSettingsAsked` in `pane.ts`). The page is posted
// `openSection`, which expands the section and scrolls it into view as its anchor does, and for a
// recipe expands the recipe there and scrolls to it. A page not loaded, the window opened afresh or
// its tab hidden, takes no message, so the target then waits for the page's next ready message.
//
// The Settings window open before a restart or a window reload comes back in the editor group and
// tab position it held, through a `WebviewPanelSerializer` for its view type: its page saves one
// fixed state naming the window, and a restored window is taken over as one opened afresh, drawn
// from fresh reads as every opening is, the session's harness check running on its first opening
// after the reload; one first shown while the Settings window is already open, or whose saved state
// is missing or cannot be read, is closed.

import * as os from 'node:os';
import * as vscode from 'vscode';
import { BUTTON_RECIPES, readRecipes } from './recipes';
import { ReadVariantRef, readVariantStore, variantStoreFile, writeVariantStore } from './variantStore';
import {
  LineEditor,
  SettingsRecipe,
  VariantTarget,
  deleteVariant,
  duplicateVariant,
  pickDefault,
  renameVariant,
  replaceLineHarness,
  replaceLineValue,
  resetVariant,
  resetVariantLines,
  settingsRecipes,
} from './variantEdits';
import {
  HarnessKey,
  HarnessLists,
  HarnessStates,
  ListKind,
  editHarnessList,
  harnessStates,
  isHarnessKey,
  isListKind,
  readHarnessLists,
  readHarnessStates,
  setHarnessEnabled,
} from './harnessSettings';
import { HarnessOffer, LineForm, SwitchableHarness } from './lineValues';
import { DefaultPick, defaultAssignment, isDefaultPick, pickedDefault, withDefaultAssignment } from './defaultAssignment';
import { RUN_KEYS, RUN_NAMES, RunKey, RunSource, isRunKey, pickedRunAssignment, readRunAssignment, runAssignment, withRunAssignment } from './runAssignments';
import { GUIDELINE_PROMPT_FILE, fillGuidelinePrompt, readGuidelinePrompt } from './guidelinePrompt';
import {
  GuidelineRun,
  guidelineLine,
  guidelineRefusedWhileGoing,
  guidelineRunArguments,
  guidelineRunGoing,
  guidelineStands,
  guidelineWrite,
  registerGuidelineRuns,
  startGuidelineRun,
} from './guidelineRun';
import { autoCloseFinishedRuns, runnerFile } from './runs';
import { registerTrainingRuns, startTrainingRun, trainingLine, trainingRefusedWhileGoing, trainingRunArguments, trainingRunGoing } from './trainingRun';
import { principleStoreStands, readUntrainedCount } from './principleStore';
import {
  BridgeStorage,
  DiscordStoreError,
  isCategoryName,
  isDiscordId,
  isSetUp,
  holdsEarlierLayout,
  removeToken,
  setActingUsers,
  setCategoryName,
  setServerId,
  disconnect,
  storeToken,
  storedBridgeState,
  storedToken,
} from './discordStore';
import { DiscordApplication, authorizationLink, folderCategoryName, readApplication, readServers, restFor } from './discordSettings';
import { SETUP_STEP_NAMES, setUpDiscord } from './discordSetup';
import { REBUILD_STEP_NAMES, planRebuild, rebuildDiscord, rebuildQuestion } from './discordRebuild';
import { bridgeClient, closeBridge, openBridge, settled } from './discordBridge';
import { DiscordCheckRow, checkDiscord } from './discordCheck';
import { aloneFromKeepings, keepMissionsNow } from './discordMissions';
import { PickKind, isPickKind } from './taskPicks';
import { CHECK_SCRIPT, CheckResult, CliHarnessKey, HARNESSES, PLUGIN_VERSION_FILE, isCliHarnessKey, readPackagedVersion, runHarnessCheck } from './harnessCheck';
import { assignmentsChanged, desktopOfferedHere, guidelineChanged, onSettingsAsked, pageShell, recipeFiles, recipesChanged, startLiveRead, startingRoot, webviewOptions } from './pane';
import {
  CLAUDE_SCOPES,
  PLUGIN_ACTIONS,
  PluginAction,
  PluginRun,
  claudeScopePicks,
  pluginRunEnd,
  pluginRunGoing,
  refusedWhileGoing,
  registerPluginRuns,
  startPluginRun,
} from './pluginRuns';

/** The Settings window's webview view type. */
export const SETTINGS_VIEW_TYPE = 'gurita.settings';

/** The window a Settings window's saved webview state names, as its page saves it on every load. */
export const SAVED_WINDOW = 'settings';

/** The Settings window's editor tab title. */
export const SETTINGS_TITLE = 'Gurita Settings';

/**
 * The Settings command, offered by the Command Palette as Gurita: Settings and run by the side-bar view's Settings
 * title-bar action: it opens the Settings window, or reveals it when it is already open.
 */
export const SETTINGS_COMMAND = 'gurita.openSettings';

/** The Discord section's name, which `openSettings` is given to open the window at it. */
export const DISCORD_SECTION = 'discord';

/** The name of the section Auto-assign and guideline runs, which holds the values Auto-assign starts under. */
export const RUNS_SECTION = 'run-assignments';

/** The name of the Variants section, which a recipe's entry stands in. */
const VARIANTS_SECTION = 'variant-edits';

/** What the window can be opened at: a section by its name, or one recipe under Variants by its recipe name. */
export type SettingsTarget = typeof DISCORD_SECTION | typeof RUNS_SECTION | { recipe: string };

/** The target a page not loaded yet is to be opened at, posted to it with its next ready message. */
let pendingTarget: SettingsTarget | undefined;

/** A message the Settings window's page posts to the extension. */
type SettingsPageMessage =
  | { type: 'ready' }
  | { type: 'checkHarnesses' }
  | { type: 'runPlugin'; harness: string; action: string; scopes?: string[] }
  | { type: 'installPlugin'; harness: string; scopes?: string[] }
  | { type: 'setHarnessEnabled'; harness: string; enabled: boolean }
  | { type: 'addHarnessValue'; harness: string; kind: string }
  | { type: 'removeHarnessValue'; harness: string; kind: string; value: string }
  | { type: 'pickDefaultAssignment'; kind: string; value: string }
  | { type: 'pickRunAssignment'; run: string; kind: string; value: string }
  | { type: 'writeGuideline' }
  | { type: 'trainPrinciples' }
  | { type: 'duplicateVariant'; recipe: string; variant: VariantTarget }
  | { type: 'renameVariant'; recipe: string; variant: VariantTarget }
  | { type: 'deleteVariant'; recipe: string; variant: VariantTarget }
  | { type: 'pickDefault'; recipe: string; variant: VariantTarget }
  | { type: 'resetVariant'; recipe: string; original: ReadVariantRef }
  | { type: 'resetVariantLines'; recipe: string; variant: VariantTarget }
  | { type: 'replaceLineValue'; recipe: string; variant: VariantTarget; line: number; kind: string; value: string }
  | { type: 'replaceLineHarness'; recipe: string; variant: VariantTarget; line: number; harness: string; form?: string }
  | { type: 'setDiscordToken' }
  | { type: 'removeDiscordToken' }
  | { type: 'addDiscordBot' }
  | { type: 'pickDiscordServer' }
  | { type: 'setDiscordCategory' }
  | { type: 'resetDiscordCategory' }
  | { type: 'addDiscordUser' }
  | { type: 'removeDiscordUser'; user: string }
  | { type: 'setUpDiscord' }
  | { type: 'rebuildDiscord' }
  | { type: 'disconnectDiscord' }
  | { type: 'checkDiscord' };

/** The harness check as the Settings window shows it: running, or what it gave. */
type HarnessCheck = { state: 'running' } | CheckResult;

/** Each harness's enabled state as the variant store file holds it, or the cause it could not be read. */
type HarnessSettings = { state: 'read'; enabled: HarnessStates } | { state: 'failed'; cause: string };

/** Each harness's model and effort lists, the overlay laid over them, or the cause they could not be read. */
type HarnessListsRead = { state: 'read'; lists: HarnessLists } | { state: 'failed'; cause: string };

/**
 * The person's default task assignment, its harness, model, and effort, with whether the person set
 * it or the shipped one stands, or the cause it could not be read.
 */
type DefaultAssignmentRead =
  | { state: 'read'; harness: CliHarnessKey; model: string; effort: string; set: boolean }
  | { state: 'failed'; cause: string };

/**
 * The values one of the three runs the extension owns stands on, its harness, model, and effort, with
 * where they come from, or the cause they could not be read.
 */
type RunAssignmentRead =
  | { run: RunKey; state: 'read'; harness: CliHarnessKey; model: string; effort: string; source: RunSource }
  | { run: RunKey; state: 'failed'; cause: string };

/** The recipes and variants the Settings window lists for editing, or the cause they could not be read. */
type VariantsRead = { state: 'read'; recipes: SettingsRecipe[] } | { state: 'failed'; cause: string };

/**
 * Whether `task_assignment_guideline.md` stands in the project root, which decides whether the
 * guideline run writes it first or updates it, or that no folder is open and there is no project root.
 */
type GuidelineState = { state: 'read'; stands: boolean } | { state: 'noFolder' };

/**
 * Whether `answer_decision_principles.md` stands in the project root, with the count of the finished
 * missions new since its last training or the cause that count could not be read, or that no folder
 * is open and there is no project root.
 */
type PrinciplesState =
  | { state: 'read'; stands: boolean; count: number }
  | { state: 'failed'; stands: boolean; cause: string }
  | { state: 'noFolder' };

/**
 * Whether the bot's token is held for this project, never the token itself: none, or held with
 * the application it belongs to, read from Discord with it, and the authorization link composed
 * from that application's id, or with the refusal that read met.
 */
type DiscordCredential =
  | { state: 'none' }
  | { state: 'held'; application: DiscordApplication; link: string }
  | { state: 'held'; cause: string };

/**
 * The Discord section's values as they stand for this project: the credential, the target
 * server's id, the category's name, set by the owner or the project folder's name while none is,
 * absent where neither stands, and the Discord user ids that may act.
 */
interface DiscordSettings {
  credential: DiscordCredential;
  serverId?: string;
  category: { name?: string; set: boolean };
  actingUsers: string[];
  setup: DiscordSetupShown;
}

/**
 * One step of Set up Discord or of a rebuild as the section shows it: what it does, and whether it passed or
 * failed, with the cause of a failure.
 */
type DiscordStepShown = { step: string; passed: true } | { step: string; passed: false; cause: string };

/**
 * Set up Discord as the section shows it: whether the category's and channels' ids are
 * remembered, whether a Disconnect since marks the project disconnected with those ids kept, whether
 * what they name is an earlier layout, which only a rebuild replaces, and the
 * setup or rebuild of this session, running or ended, with each step it reached, and the category's
 * name once every step passed.
 */
interface DiscordSetupShown {
  remembered: boolean;
  disconnected?: true;
  layoutChanged?: true;
  run?: DiscordRunShown;
}

/** A setup or a rebuild that ended: every step passed, or those passed and the one that failed. */
type DiscordRunEnded = { state: 'passed'; categoryName: string; steps: DiscordStepShown[] } | { state: 'failed'; steps: DiscordStepShown[] };

/** The setup of this session, or the rebuild where it says so: a rebuild asking whether to start, either one running, or ended. */
type DiscordRunShown = ({ state: 'asking' } | { state: 'going' } | DiscordRunEnded) & { rebuild?: true };

/**
 * The Discord section's check as the window shows it: running, one row per fact it checked, each
 * passed or failed with what it says, or the cause it could not be run.
 */
type DiscordCheckShown = { state: 'running' } | { state: 'checked'; rows: DiscordCheckRow[] } | { state: 'failed'; cause: string };

/** A message the extension posts to the Settings window's page. */
type SettingsMessage =
  | { type: 'harnessCheck'; check: HarnessCheck }
  | { type: 'pluginRun'; run: PluginRun | null }
  | { type: 'guideline'; guideline: GuidelineState }
  | { type: 'guidelineRun'; run: GuidelineRun | null }
  | { type: 'principles'; principles: PrinciplesState }
  | { type: 'trainingRun'; going: boolean }
  | { type: 'workspace'; folderOpen: boolean; desktopOffered: boolean }
  | { type: 'harnessSettings'; settings: HarnessSettings }
  | { type: 'harnessLists'; lists: HarnessListsRead }
  | { type: 'defaultAssignment'; assignment: DefaultAssignmentRead }
  | { type: 'runAssignments'; runs: RunAssignmentRead[] }
  | { type: 'variants'; variants: VariantsRead }
  | { type: 'discord'; discord: DiscordSettings }
  | { type: 'discordCheck'; check: DiscordCheckShown }
  | { type: 'openSection'; section: string; recipe?: string };

/** The Settings window, while it is open. */
let settingsPanel: vscode.WebviewPanel | undefined;

/**
 * The harness check kept for the rest of the extension's session, across every close and
 * reopening of the window: undefined until the window is first opened or the side-bar view
 * first draws, whichever comes first.
 */
let harnessCheck: HarnessCheck | undefined;

/** The number of harness checks started, so only the latest one started keeps its result. */
let checks = 0;

/**
 * What the latest finished harness check of the session gave, kept while a later one runs, so the
 * side-bar view's plugin notice stands on the last result known: undefined until one finishes.
 */
let finishedCheck: CheckResult | undefined;

/** The listeners told each time a harness check finishes or a harness is enabled or disabled. */
const checkListeners: (() => void)[] = [];

/** What the latest finished harness check of the session gave, or undefined while none has finished. */
export function sessionHarnessCheck(): CheckResult | undefined {
  return finishedCheck;
}

/** Calls `listener` each time a harness check finishes or a harness is enabled or disabled in the window. */
export function onHarnessCheck(listener: () => void): vscode.Disposable {
  checkListeners.push(listener);
  return {
    dispose(): void {
      const index = checkListeners.indexOf(listener);
      if (index >= 0) {
        checkListeners.splice(index, 1);
      }
    },
  };
}

/** Tells every listener that the harness check or a harness's enabled state may have changed. */
function checkChanged(): void {
  for (const listener of [...checkListeners]) {
    listener();
  }
}

/**
 * Starts the session's harness check in the background unless one has already been started in the
 * session, as the side-bar view's first drawing does: through the code path the window's first
 * opening runs, its result kept for the rest of the session.
 */
export function startHarnessCheck(context: vscode.ExtensionContext): void {
  if (harnessCheck === undefined) {
    void checkHarnesses(context);
  }
}

/**
 * Registers the Settings command, which the side-bar view's Settings title-bar action runs, and the
 * serializer that restores the Settings window open before a restart or a window reload, in the
 * editor group and tab position it held, as the editor hands it over when it is first shown. A
 * restored window whose saved state is missing or cannot be read, or that is first shown while the
 * Settings window is already open, is closed; any other is taken over as a window opened afresh is,
 * its restore starting the session's live read, and drawn from fresh reads on its ready message.
 */
export function registerSettingsWindow(context: vscode.ExtensionContext): void {
  registerPluginRuns(context, (run, status) => void pluginRunEnded(context, run, status));
  registerGuidelineRuns(context, () => {
    void postGuidelineRun();
    void guidelineChanged(context);
  });
  registerTrainingRuns(context, () => void postTrainingRun(context, true));
  context.subscriptions.push(
    { dispose: closeBridge },
    onSettingsAsked((target) => openSettings(context, target)),
    vscode.commands.registerCommand(SETTINGS_COMMAND, (target?: unknown) => openSettings(context, settingsTarget(target))),
    vscode.window.registerWebviewPanelSerializer(SETTINGS_VIEW_TYPE, {
      deserializeWebviewPanel: async (panel: vscode.WebviewPanel, state: unknown) => restoreSettings(context, panel, state),
    }),
  );
}

/** Whether `state`, a restored window's saved webview state, is the one the Settings window's page saves. */
function savedSettings(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as { window?: unknown }).window === SAVED_WINDOW;
}

/** Restores the Settings window `panel` from its saved webview state `state`, as `registerSettingsWindow` describes. */
function restoreSettings(context: vscode.ExtensionContext, panel: vscode.WebviewPanel, state: unknown): void {
  if (!savedSettings(state) || settingsPanel !== undefined) {
    panel.dispose();
    return;
  }
  startLiveRead(context);
  panel.webview.options = webviewOptions(context);
  hookSettings(context, panel);
}

/** The target the Settings command's argument `value` names, undefined for anything else, what the editor hands a title-bar action included. */
function settingsTarget(value: unknown): SettingsTarget | undefined {
  if (value === DISCORD_SECTION || value === RUNS_SECTION) {
    return value;
  }
  const recipe = typeof value === 'object' && value !== null ? (value as { recipe?: unknown }).recipe : undefined;
  return typeof recipe === 'string' ? { recipe } : undefined;
}

/** The message opening the window's page at `target`. */
function openingMessage(target: SettingsTarget): SettingsMessage {
  return typeof target === 'string'
    ? { type: 'openSection', section: target }
    : { type: 'openSection', section: VARIANTS_SECTION, recipe: target.recipe };
}

/**
 * Opens the Settings window in the editor area, or reveals it when it is already open, starting
 * the session's live read when nothing has started it yet, as every Gurita command does; given
 * `target`, the window is opened at it, expanded and scrolled into view, at once where its page
 * stands loaded and otherwise with the page's next ready message.
 */
export function openSettings(context: vscode.ExtensionContext, target?: SettingsTarget): void {
  startLiveRead(context);
  if (settingsPanel !== undefined) {
    const loaded = settingsPanel.visible && pendingTarget === undefined;
    settingsPanel.reveal();
    if (target !== undefined && loaded) {
      void post(settingsPanel, openingMessage(target));
    } else if (target !== undefined) {
      pendingTarget = target;
    }
    return;
  }
  pendingTarget = target;
  hookSettings(context, vscode.window.createWebviewPanel(SETTINGS_VIEW_TYPE, SETTINGS_TITLE, vscode.ViewColumn.Active, webviewOptions(context)));
}

/** Takes the panel `created` over as the Settings window: its page shell and its listeners, the page's messages and its disposal. */
function hookSettings(context: vscode.ExtensionContext, created: vscode.WebviewPanel): void {
  const scripts = vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
  settingsPanel = created;
  created.webview.html = pageShell(created.webview, [vscode.Uri.joinPath(scripts, 'settings.js')], SETTINGS_TITLE);
  created.webview.onDidReceiveMessage(
    (message: SettingsPageMessage) => {
      if (settingsPanel !== created) {
        return;
      }
      if (message?.type === 'ready') {
        settingsReady(context, created);
      } else if (message?.type === 'checkHarnesses') {
        void checkHarnesses(context);
      } else if (message?.type === 'runPlugin') {
        const run = pluginRunOf(message.harness, message.action, message.scopes);
        if (run !== undefined) {
          void startPluginInstallRun(context, run);
        }
      } else if (message?.type === 'installPlugin') {
        void installPlugin(context, message.harness, message.scopes);
      } else if (message?.type === 'setHarnessEnabled') {
        void enableHarness(context, created, message.harness, message.enabled);
      } else if (message?.type === 'addHarnessValue') {
        void addHarnessValue(context, created, message.harness, message.kind);
      } else if (message?.type === 'removeHarnessValue') {
        void removeHarnessValue(context, created, message.harness, message.kind, message.value);
      } else if (message?.type === 'pickDefaultAssignment') {
        void pickDefaultAssignment(context, created, message.kind, message.value);
      } else if (message?.type === 'pickRunAssignment') {
        void pickRunAssignment(context, created, message.run, message.kind, message.value);
      } else if (message?.type === 'writeGuideline') {
        void writeGuideline(context, created);
      } else if (message?.type === 'trainPrinciples') {
        void trainPrinciples(context, created);
      } else if (
        message?.type === 'duplicateVariant' ||
        message?.type === 'renameVariant' ||
        message?.type === 'deleteVariant' ||
        message?.type === 'pickDefault' ||
        message?.type === 'resetVariantLines'
      ) {
        void editVariant(context, created, message.type, message.recipe, message.variant);
      } else if (message?.type === 'resetVariant') {
        void resetStoredVariant(context, created, message.recipe, message.original);
      } else if (message?.type === 'replaceLineValue') {
        void editLineValue(context, created, message.recipe, message.variant, message.line, message.kind, message.value);
      } else if (message?.type === 'replaceLineHarness') {
        void editLineHarness(context, created, message.recipe, message.variant, message.line, message.harness, message.form);
      } else if (message?.type === 'setDiscordToken') {
        void setDiscordToken(context, created);
      } else if (message?.type === 'removeDiscordToken') {
        void removeDiscordToken(context, created);
      } else if (message?.type === 'addDiscordBot') {
        void addDiscordBot(context, created);
      } else if (message?.type === 'pickDiscordServer') {
        void pickDiscordServer(context, created);
      } else if (message?.type === 'setDiscordCategory') {
        void setDiscordCategory(context, created);
      } else if (message?.type === 'resetDiscordCategory') {
        void resetDiscordCategory(context, created);
      } else if (message?.type === 'addDiscordUser') {
        void addDiscordUser(context, created);
      } else if (message?.type === 'removeDiscordUser') {
        void removeDiscordUser(context, created, message.user);
      } else if (message?.type === 'setUpDiscord') {
        void setUpDiscordClicked(context, created);
      } else if (message?.type === 'rebuildDiscord') {
        void rebuildDiscordClicked(context, created);
      } else if (message?.type === 'disconnectDiscord') {
        void disconnectDiscord(context, created);
      } else if (message?.type === 'checkDiscord') {
        void runDiscordCheck(context);
      }
    },
    undefined,
    context.subscriptions,
  );
  created.onDidDispose(
    () => {
      if (settingsPanel === created) {
        settingsPanel = undefined;
        pendingTarget = undefined;
      }
    },
    undefined,
    context.subscriptions,
  );
}

/**
 * Re-reads the Settings window while it is shown, as the refresh command does: each harness's
 * enabled state, its lists, the default task assignment, the runs' values, whether the guideline
 * stands, whether the principle store stands with the count of missions new since its last
 * training, the variants, and the Discord section, posted afresh. The
 * harness check is left as it stands, and a hidden or closed window draws from its next ready
 * message.
 */
export async function refreshSettings(context: vscode.ExtensionContext): Promise<void> {
  const target = settingsPanel;
  if (target === undefined || !target.visible) {
    return;
  }
  await postLists(context, target);
  await postPrinciples(context, target);
  await postDiscord(context, target);
}

/** Each harness's enabled state, read afresh from the variant store file, or the cause it could not be read. */
function readHarnessSettings(): HarnessSettings {
  try {
    return { state: 'read', enabled: readHarnessStates(variantStoreFile(os.homedir())) };
  } catch (error) {
    return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Posts each harness's enabled state, its lists, the default task assignment, the values of the two
 * runs the extension owns, whether the guideline stands, and the variants to the window, each read
 * afresh.
 */
async function postLists(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  await post(target, { type: 'harnessSettings', settings: readHarnessSettings() });
  await post(target, { type: 'harnessLists', lists: readListsOf(context) });
  await post(target, { type: 'defaultAssignment', assignment: readDefaultOf() });
  await post(target, { type: 'runAssignments', runs: readRunsOf() });
  await post(target, { type: 'guideline', guideline: await readGuidelineState() });
  await post(target, { type: 'variants', variants: readVariantList(context) });
}

/**
 * Answers a ready message of the window's page, posted on every opening of the window and every
 * time it is shown again: the lists, the principle store's part, and the Discord section are posted, read afresh, and the first opening of the session
 * runs the harness check, every later one posting the check kept, running or done, without running it.
 */
function settingsReady(context: vscode.ExtensionContext, target: vscode.WebviewPanel): void {
  void postLists(context, target);
  void postPrinciples(context, target);
  void postDiscord(context, target);
  if (discordCheck === undefined) {
    void runDiscordCheck(context);
  } else {
    void post(target, { type: 'discordCheck', check: discordCheck });
  }
  void post(target, { type: 'pluginRun', run: pluginRunGoing() ?? null });
  void post(target, { type: 'guidelineRun', run: guidelineRunGoing() ?? null });
  void post(target, { type: 'trainingRun', going: trainingRunGoing() });
  void post(target, { type: 'workspace', folderOpen: folderOpen(), desktopOffered: desktopOfferedHere() });
  if (pendingTarget !== undefined) {
    void post(target, openingMessage(pendingTarget));
    pendingTarget = undefined;
  }
  if (harnessCheck === undefined) {
    void checkHarnesses(context);
    return;
  }
  void post(target, { type: 'harnessCheck', check: harnessCheck });
}

/**
 * Runs the harness check afresh, unless one is running or an install or update run is going: the
 * packaged `harness_check.py` run from the project root, else the home directory when no folder is
 * open, its installed versions compared with the packaged plugin version. The window, while open,
 * is told it runs, and then what it gave, which is kept for the rest of the session whether or not
 * the window is still open. `afterRun`, the check that follows an install or update run's end,
 * runs even while an earlier check is running, the latest started keeping its result.
 */
async function checkHarnesses(context: vscode.ExtensionContext, afterRun = false): Promise<void> {
  if (pluginRunGoing() !== undefined || (!afterRun && harnessCheck?.state === 'running')) {
    return;
  }
  const sequence = ++checks;
  harnessCheck = { state: 'running' };
  await postCheck();
  const root = (await startingRoot()) ?? os.homedir();
  const packaged = readPackagedVersion(context.asAbsolutePath(PLUGIN_VERSION_FILE));
  const result = await runHarnessCheck(context.asAbsolutePath(CHECK_SCRIPT), root, packaged);
  if (sequence !== checks) {
    return;
  }
  harnessCheck = result;
  finishedCheck = result;
  checkChanged();
  await postCheck();
}

/**
 * The install or update run a page message names: a harness key, an action, and, on Claude Code
 * alone, the scopes it acts at, each one of user, project, and local, named once, exactly one for
 * an install and at least one for an update. Undefined for anything else.
 */
function pluginRunOf(harness: unknown, action: unknown, scopes: unknown): PluginRun | undefined {
  if (!isCliHarnessKey(harness) || typeof action !== 'string' || !PLUGIN_ACTIONS.includes(action as PluginAction)) {
    return undefined;
  }
  const named = scopes === undefined ? [] : scopes;
  if (!Array.isArray(named) || !named.every((scope) => typeof scope === 'string' && CLAUDE_SCOPES.includes(scope))) {
    return undefined;
  }
  if (new Set(named).size !== named.length) {
    return undefined;
  }
  if (harness === 'claude' ? named.length === 0 || (action === 'install' && named.length !== 1) : named.length !== 0) {
    return undefined;
  }
  return { harness, action: action as PluginAction, scopes: named as string[] };
}

/** Whether a workspace folder is open, which decides whether Claude Code's project and local scopes are offered for an install. */
function folderOpen(): boolean {
  return (vscode.workspace.workspaceFolders?.length ?? 0) > 0;
}

/**
 * Starts the install an Install click's request names, at once and with no confirmation: on
 * Antigravity and Codex, which take no scope, the run starts straight away; on Claude Code VS
 * Code's own quick pick first lists the scopes the request offers, each one of user, project, and
 * local named once, with where an install there is recorded, user alone when no workspace folder
 * is open, and the install runs at the scope picked. A dismissed pick installs nothing, and a
 * request naming no harness or no scope on offer starts nothing. While a run is going the request
 * is refused as every start is, no pick opened.
 */
async function installPlugin(context: vscode.ExtensionContext, harness: unknown, scopes: unknown): Promise<void> {
  if (!isCliHarnessKey(harness)) {
    return;
  }
  if (harness !== 'claude') {
    if (scopes === undefined) {
      await startPluginInstallRun(context, { harness, action: 'install', scopes: [] });
    }
    return;
  }
  if (!Array.isArray(scopes) || !scopes.every((scope) => typeof scope === 'string' && CLAUDE_SCOPES.includes(scope)) || new Set(scopes).size !== scopes.length) {
    return;
  }
  const picks = claudeScopePicks(scopes as string[], folderOpen());
  if (picks.length === 0 || refusedWhileGoing()) {
    return;
  }
  const picked = await vscode.window.showQuickPick(picks, {
    title: 'Install the Gurita plugin on Claude Code',
    placeHolder: 'The scope to install at; picking one starts the install',
  });
  if (picked === undefined) {
    return;
  }
  await startPluginInstallRun(context, { harness: 'claude', action: 'install', scopes: [picked.scope] });
}

/**
 * Starts the install or update run `run` at the project root, else the home directory when no
 * folder is open, unless one is going, which shows a notification and reveals its terminal, and
 * posts the window the run's note. Returns whether the run started.
 */
export async function startPluginInstallRun(context: vscode.ExtensionContext, run: PluginRun): Promise<boolean> {
  const root = (await startingRoot()) ?? os.homedir();
  if (!startPluginRun(context, root, run)) {
    return false;
  }
  await postPluginRun();
  return true;
}

/**
 * Reports how the install or update run `run` ended, its exit status `status`, in a notification,
 * an information one adding the restart sentence for a success and an error one for a failure,
 * posts the window that no run is going, and runs the whole harness check afresh.
 */
async function pluginRunEnded(context: vscode.ExtensionContext, run: PluginRun, status: number | undefined): Promise<void> {
  const end = pluginRunEnd(run, status);
  if (end.succeeded) {
    void vscode.window.showInformationMessage(end.message);
  } else {
    void vscode.window.showErrorMessage(end.message);
  }
  await postPluginRun();
  await checkHarnesses(context, true);
}

/** Posts the install or update run going, or that none is, to the window, while it is open. */
async function postPluginRun(): Promise<void> {
  if (settingsPanel !== undefined) {
    await post(settingsPanel, { type: 'pluginRun', run: pluginRunGoing() ?? null });
  }
}

/** Posts the harness check kept to the window, while it is open. */
async function postCheck(): Promise<void> {
  if (settingsPanel !== undefined && harnessCheck !== undefined) {
    await post(settingsPanel, { type: 'harnessCheck', check: harnessCheck });
  }
}

/**
 * Enables or disables the harness `harness` in the harness part of the variant store file, read
 * afresh and written whole, then tells the side-bar view's plugin notice, which counts enabled
 * harnesses alone, and posts each harness's state and the pages again, their recipes re-read, so
 * a variant on a disabled harness leaves its dropdown at once. A key naming no harness
 * or a state that is not true or false writes nothing; a store that cannot be read or written is
 * told in an error notification, nothing written.
 */
async function enableHarness(context: vscode.ExtensionContext, target: vscode.WebviewPanel, harness: unknown, enabled: unknown): Promise<void> {
  if (settingsPanel !== target || !isHarnessKey(harness) || typeof enabled !== 'boolean') {
    return;
  }
  try {
    setHarnessEnabled(variantStoreFile(os.homedir()), harness, enabled);
  } catch (error) {
    void vscode.window.showErrorMessage(
      `The harness could not be ${enabled ? 'enabled' : 'disabled'}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  checkChanged();
  await post(target, { type: 'harnessSettings', settings: readHarnessSettings() });
  await recipesChanged(context);
}

/** Each harness's model and effort lists, read afresh, or the cause they could not be read. */
function readListsOf(context: vscode.ExtensionContext): HarnessListsRead {
  try {
    const files = recipeFiles(context);
    return { state: 'read', lists: readHarnessLists(files.shipped, files.own, files.store, files.project) };
  } catch (error) {
    return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
}

/** The name the Settings window gives the harness `key`. */
function harnessName(key: string): string {
  return HARNESSES.find((harness) => harness.key === key)?.name ?? key;
}

/**
 * Adds an entry to the harness `harness`'s list of `kind`: the entry is asked for in VS Code's own
 * input box, whose validation refuses an empty entry and one the list already offers, and written
 * to the overlay in the harness part of the variant store file, the lists then posted again. A key
 * naming no harness, a kind naming no list, lists that cannot be read, or a dismissed
 * box writes nothing; a store that cannot be written is told in an error notification.
 */
async function addHarnessValue(context: vscode.ExtensionContext, target: vscode.WebviewPanel, harness: unknown, kind: unknown): Promise<void> {
  if (settingsPanel !== target || !isCliHarnessKey(harness) || !isListKind(kind)) {
    return;
  }
  const read = readListsOf(context);
  if (read.state === 'failed') {
    void vscode.window.showErrorMessage(`The ${kind} list could not be read: ${read.cause}`);
    return;
  }
  const offered = kind === 'model' ? read.lists[harness].models : read.lists[harness].efforts;
  const typed = await vscode.window.showInputBox({
    prompt: `The ${kind} to add to the ${harnessName(harness)} ${kind} list`,
    placeHolder: kind === 'model' ? 'a model name' : 'an effort level',
    ignoreFocusOut: true,
    validateInput: (value) =>
      value.trim() === ''
        ? `Type a ${kind}, or press Escape to add nothing.`
        : offered.includes(value.trim())
          ? `The ${kind} list already offers ${value.trim()}.`
          : undefined,
  });
  if (typed === undefined || typed.trim() === '' || offered.includes(typed.trim()) || settingsPanel !== target) {
    return;
  }
  editList(context, target, harness, kind, 'add', typed.trim());
}

/**
 * Removes the entry `value` from the offer of the harness `harness`'s list of `kind`, written to the
 * overlay in the harness part of the variant store file, the lists then posted again. A key naming
 * no harness, a kind naming no list, or an entry the list does not offer writes nothing.
 */
async function removeHarnessValue(context: vscode.ExtensionContext, target: vscode.WebviewPanel, harness: unknown, kind: unknown, value: unknown): Promise<void> {
  if (settingsPanel !== target || !isCliHarnessKey(harness) || !isListKind(kind) || typeof value !== 'string') {
    return;
  }
  const read = readListsOf(context);
  if (read.state === 'failed' || !(kind === 'model' ? read.lists[harness].models : read.lists[harness].efforts).includes(value)) {
    return;
  }
  editList(context, target, harness, kind, 'remove', value);
}

/**
 * Writes one edit of a harness's list to the variant store file and posts the lists again, and
 * every shown mission window its page again, its remaining tasks' assignments read against the
 * lists as they now stand (`assignmentsChanged`).
 */
function editList(
  context: vscode.ExtensionContext,
  target: vscode.WebviewPanel,
  harness: CliHarnessKey,
  kind: ListKind,
  edit: 'add' | 'remove',
  value: string,
): void {
  try {
    const files = recipeFiles(context);
    editHarnessList(files.shipped, files.own, files.store, harness, kind, edit, value, files.project);
  } catch (error) {
    void vscode.window.showErrorMessage(
      `The ${kind} could not be ${edit === 'add' ? 'added' : 'removed'}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  void post(target, { type: 'harnessLists', lists: readListsOf(context) });
  void assignmentsChanged(context);
}

/**
 * The person's default task assignment, read afresh from the variant store file, the shipped one
 * while the person has set none, or the cause it could not be read.
 */
function readDefaultOf(): DefaultAssignmentRead {
  try {
    const file = variantStoreFile(os.homedir());
    const read = defaultAssignment(readVariantStore(file), file);
    return { state: 'read', ...read.assignment, set: read.set };
  } catch (error) {
    return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Carries out a pick of `value` for the `kind` of the default task assignment, one of its harness,
 * model, and effort, made in the Settings window's dropdowns, through `pickedDefault`: the variant
 * store file, each harness's enabled state, and its lists are read afresh, the default standing is
 * changed in that one value, and the three are written together to the store's `defaultAssignment`
 * part, then posted again with the runs' values, a run whose values are unset standing on the
 * default, and every shown mission window is posted its page again, its remaining
 * tasks' assignments read against the default as it now stands (`assignmentsChanged`). A kind
 * naming none of the three, a value that is not text, or a pick the window does not offer or that
 * changes nothing writes and posts nothing; a harness listing no model or no effort, or a store or
 * lists that cannot be read or written, is told in an error notification.
 */
async function pickDefaultAssignment(context: vscode.ExtensionContext, target: vscode.WebviewPanel, kind: unknown, value: unknown): Promise<void> {
  if (settingsPanel !== target || !isDefaultPick(kind) || typeof value !== 'string') {
    return;
  }
  try {
    const files = recipeFiles(context);
    const store = readVariantStore(files.store);
    const current = defaultAssignment(store, files.store).assignment;
    const lists = readHarnessLists(files.shipped, files.own, files.store, files.project);
    const picked = pickedDefault(current, kind as DefaultPick, value, harnessStates(store, files.store), lists);
    if (picked === undefined) {
      return;
    }
    writeVariantStore(files.store, withDefaultAssignment(store, picked));
  } catch (error) {
    void vscode.window.showErrorMessage(`The default task assignment could not be set: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (settingsPanel === target) {
    await post(target, { type: 'defaultAssignment', assignment: readDefaultOf() });
    await post(target, { type: 'runAssignments', runs: readRunsOf() });
  }
  await assignmentsChanged(context);
}

/**
 * The values each of the three runs the extension owns stands on, in the window's order, read afresh
 * from the variant store file: its own, the person's default, or the shipped default, with where
 * they come from, or the cause they could not be read, each run read on its own.
 */
function readRunsOf(): RunAssignmentRead[] {
  const file = variantStoreFile(os.homedir());
  let store: ReturnType<typeof readVariantStore>;
  try {
    store = readVariantStore(file);
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    return RUN_KEYS.map((run): RunAssignmentRead => ({ run, state: 'failed', cause }));
  }
  return RUN_KEYS.map((run): RunAssignmentRead => {
    try {
      const read = runAssignment(store, file, run);
      return { run, state: 'read', ...read.assignment, source: read.source };
    } catch (error) {
      return { run, state: 'failed', cause: error instanceof Error ? error.message : String(error) };
    }
  });
}

/**
 * Carries out a pick of `value` for the `kind`, one of harness, model, and effort, of the values of
 * the run `run`, made in the Settings window's dropdowns, through `pickedRunAssignment`: the variant
 * store file, each harness's enabled state, and its lists are read afresh, the values the run
 * stands on, its own or the default's, are changed in that one value, and the three are written
 * together as the run's entry in the store's `runAssignments` part, then the runs' values are
 * posted again. A run or a kind naming none of those offered, a value that is not text, or a pick
 * the window does not offer or that changes nothing writes and posts nothing; a harness listing no
 * model or no effort, or a store or lists that cannot be read or written, is told in an error
 * notification.
 */
async function pickRunAssignment(context: vscode.ExtensionContext, target: vscode.WebviewPanel, run: unknown, kind: unknown, value: unknown): Promise<void> {
  if (settingsPanel !== target || !isRunKey(run) || !isPickKind(kind) || typeof value !== 'string') {
    return;
  }
  try {
    const files = recipeFiles(context);
    const store = readVariantStore(files.store);
    const standing = runAssignment(store, files.store, run).assignment;
    const lists = readHarnessLists(files.shipped, files.own, files.store, files.project);
    const picked = pickedRunAssignment(standing, run, kind as PickKind, value, harnessStates(store, files.store), lists);
    if (picked === undefined) {
      return;
    }
    writeVariantStore(files.store, withRunAssignment(store, files.store, run, picked));
  } catch (error) {
    void vscode.window.showErrorMessage(`The values of the ${RUN_NAMES[run]} run could not be set: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (settingsPanel === target) {
    await post(target, { type: 'runAssignments', runs: readRunsOf() });
  }
}

/** Whether the guideline stands in the project root, read afresh, or that no folder is open. */
async function readGuidelineState(): Promise<GuidelineState> {
  const root = await startingRoot();
  return root === undefined ? { state: 'noFolder' } : { state: 'read', stands: guidelineStands(root) };
}

/**
 * Posts the guideline run going, or that none is, and whether the guideline stands, read afresh, to
 * the window, while it is open: as a run starts, and once its terminal closes.
 */
async function postGuidelineRun(): Promise<void> {
  const target = settingsPanel;
  if (target === undefined) {
    return;
  }
  await post(target, { type: 'guidelineRun', run: guidelineRunGoing() ?? null });
  await post(target, { type: 'guideline', guideline: await readGuidelineState() });
}

/** The error notification a guideline request that started nothing shows, with `cause`. */
export function guidelineNotStarted(cause: string): string {
  return `The task assignment guideline run was not started: ${cause}`;
}

/**
 * Starts the guideline run on a request of the window's Task assignment guideline part, unless one
 * is going, which shows a notification and reveals its terminal: at the project root, its write
 * judged afresh, an update once `task_assignment_guideline.md` stands there and otherwise the first
 * write, its line composed from the guideline run's three values as they stand now and the bundled
 * prompt filled with that write and the bundled missions tool's path, no saved pick and no git read
 * entering it. The window is then posted the run's note. No folder open, and values or a prompt
 * that cannot be read, are told in an error notification, nothing started.
 */
async function writeGuideline(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target || guidelineRefusedWhileGoing()) {
    return;
  }
  const root = await startingRoot();
  if (root === undefined) {
    void vscode.window.showErrorMessage(guidelineNotStarted('no folder is open, so there is no project root to write it in.'));
    return;
  }
  let started: boolean;
  try {
    const values = readRunAssignment(variantStoreFile(os.homedir()), 'guideline').assignment;
    const write = guidelineWrite(root);
    const template = readGuidelinePrompt(context.asAbsolutePath(GUIDELINE_PROMPT_FILE));
    const prompt = fillGuidelinePrompt(template, { write, missionsTool: context.asAbsolutePath('bundled/missions.py') });
    started = startGuidelineRun(root, write, guidelineRunArguments(runnerFile(context), guidelineLine(values, prompt), autoCloseFinishedRuns()));
  } catch (error) {
    void vscode.window.showErrorMessage(guidelineNotStarted(error instanceof Error ? error.message : String(error)));
    return;
  }
  if (started) {
    await postGuidelineRun();
  }
}

/**
 * Whether the principle store stands in the project root, with the count of the finished missions
 * new since its last training, both read afresh, the count from the bundled missions tool's print,
 * or that no folder is open.
 */
async function readPrinciplesState(context: vscode.ExtensionContext): Promise<PrinciplesState> {
  const root = await startingRoot();
  if (root === undefined) {
    return { state: 'noFolder' };
  }
  const stands = principleStoreStands(root);
  const read = await readUntrainedCount(root, context.asAbsolutePath('bundled/missions.py'));
  return read.state === 'read' ? { state: 'read', stands, count: read.count } : { state: 'failed', stands, cause: read.cause };
}

/** Posts the principle store's part, read afresh, to `target`: on a ready message, a refresh, and the end of a training run alone. */
async function postPrinciples(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  const principles = await readPrinciplesState(context);
  if (settingsPanel === target) {
    await post(target, { type: 'principles', principles });
  }
}

/**
 * Posts the training run going, or that none is, to the window, while it is open: as a run starts,
 * and, `ended`, once its terminal closes, the principle store's part then read afresh and posted too.
 */
async function postTrainingRun(context: vscode.ExtensionContext, ended: boolean): Promise<void> {
  const target = settingsPanel;
  if (target === undefined) {
    return;
  }
  await post(target, { type: 'trainingRun', going: trainingRunGoing() });
  if (ended) {
    await postPrinciples(context, target);
  }
}

/** The error notification a training request that started nothing shows, with `cause`. */
export function trainingNotStarted(cause: string): string {
  return `The principle training run was not started: ${cause}`;
}

/**
 * Starts the training run on a request of the window's Answer decision principles part, unless one
 * is going, which shows a notification and reveals its terminal: at the project root, its line
 * composed from the training run's three values as they stand now, its prompt the installed
 * training skill. The window is then posted the run's note, the count left unread. No folder open,
 * and values that cannot be read, are told in an error notification, nothing started.
 */
async function trainPrinciples(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target || trainingRefusedWhileGoing()) {
    return;
  }
  const root = await startingRoot();
  if (root === undefined) {
    void vscode.window.showErrorMessage(trainingNotStarted('no folder is open, so there is no project root to train the principles in.'));
    return;
  }
  let started: boolean;
  try {
    const values = readRunAssignment(variantStoreFile(os.homedir()), 'training').assignment;
    started = startTrainingRun(root, trainingRunArguments(runnerFile(context), trainingLine(values), autoCloseFinishedRuns()));
  } catch (error) {
    void vscode.window.showErrorMessage(trainingNotStarted(error instanceof Error ? error.message : String(error)));
    return;
  }
  if (started) {
    await postTrainingRun(context, false);
  }
}

/**
 * The recipes and variants the Settings window lists, read afresh: the shipped recipe file, the
 * project's recipe file, and the person's own recipe file merged, the variant store laid over them, as `settingsRecipes` lists
 * them, or the cause they could not be read.
 */
function readVariantList(context: vscode.ExtensionContext): VariantsRead {
  try {
    const files = recipeFiles(context);
    const base = readRecipes(files.shipped, files.own, undefined, files.project);
    return { state: 'read', recipes: settingsRecipes(base, readVariantStore(files.store), files.store, Object.values(BUTTON_RECIPES), desktopOfferedHere()) };
  } catch (error) {
    return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
}

function isOrigin(value: unknown, allowed: readonly string[]): boolean {
  return typeof value === 'string' && allowed.includes(value);
}

/** The variant a page message names, or undefined when it names none in the form a target takes. */
function variantTargetOf(value: unknown): VariantTarget | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const { name, origin, copies } = value as Record<string, unknown>;
  if (typeof name !== 'string' || !isOrigin(origin, ['shipped', 'project', 'own', 'stored'])) {
    return undefined;
  }
  if (copies === undefined) {
    return { name, origin: origin as VariantTarget['origin'] };
  }
  const original = readVariantRefOf(copies);
  return original === undefined ? undefined : { name, origin: origin as VariantTarget['origin'], copies: original };
}

/** The shipped, project, or own variant a page message names, or undefined when it names none. */
function readVariantRefOf(value: unknown): ReadVariantRef | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const { name, origin } = value as Record<string, unknown>;
  if (typeof name !== 'string' || !isOrigin(origin, ['shipped', 'project', 'own'])) {
    return undefined;
  }
  return { name, origin: origin as ReadVariantRef['origin'] };
}

/** Whether a listed variant is the one `target` names. */
function isTarget(variant: VariantTarget, target: VariantTarget): boolean {
  return (
    variant.name === target.name &&
    variant.origin === target.origin &&
    (variant.copies === undefined || target.copies === undefined
      ? variant.copies === target.copies
      : variant.copies.name === target.copies.name && variant.copies.origin === target.copies.origin)
  );
}

/**
 * Asks for a variant's name in VS Code's own input box, one box for the one value, as `askValues`
 * asks for a page's values: the box opens on `value` when given, and its validation refuses an
 * empty name and one of `taken`, the names the recipe's other variants carry. The name is returned
 * with its outer spaces trimmed, or undefined when the box is dismissed.
 */
async function askVariantName(prompt: string, taken: readonly string[], value?: string): Promise<string | undefined> {
  const typed = await vscode.window.showInputBox({
    prompt,
    ...(value === undefined ? {} : { value }),
    ignoreFocusOut: true,
    validateInput: (text) =>
      text.trim() === ''
        ? 'Type a name, or press Escape to change nothing.'
        : taken.includes(text.trim())
          ? `The action recipe already has a variant named ${text.trim()}.`
          : undefined,
  });
  if (typed === undefined || typed.trim() === '' || taken.includes(typed.trim())) {
    return undefined;
  }
  return typed.trim();
}

/** The word a notification gives each variant edit. */
const EDIT_VERBS: Record<'duplicateVariant' | 'renameVariant' | 'deleteVariant' | 'pickDefault' | 'resetVariant' | 'resetVariantLines', string> = {
  duplicateVariant: 'duplicated',
  renameVariant: 'renamed',
  deleteVariant: 'deleted',
  pickDefault: 'picked as the default',
  resetVariant: 'reset',
  resetVariantLines: 'reset',
};

/**
 * Makes one edit of the Settings window on the variant `variant` of the recipe `recipe`, as the
 * variant list read afresh lists it, through the variant store's edits: a duplicate under a name
 * and a rename to one, each asked for in VS Code's own input box, a rename's box opening on the
 * current name, a delete, the pick of the variant as its recipe's default, or the reset of the
 * variant, returning its lines alone to its own origin, its name kept. A recipe or variant the list
 * does not hold, a reset of a stored variant it lists with no variant to return to,
 * or a dismissed box, writes nothing; an edit the store refuses, or a store
 * that cannot be read or written, is told in an error notification. Every edit made posts the
 * variant list, the harness lists, and the pages again, their recipes re-read.
 */
async function editVariant(
  context: vscode.ExtensionContext,
  target: vscode.WebviewPanel,
  edit: 'duplicateVariant' | 'renameVariant' | 'deleteVariant' | 'pickDefault' | 'resetVariantLines',
  recipe: unknown,
  variant: unknown,
): Promise<void> {
  const named = variantTargetOf(variant);
  if (settingsPanel !== target || typeof recipe !== 'string' || named === undefined) {
    return;
  }
  const read = readVariantList(context);
  if (read.state === 'failed') {
    void vscode.window.showErrorMessage(`The variants could not be read: ${read.cause}`);
    return;
  }
  const listed = read.recipes.find((each) => each.name === recipe);
  const index = listed?.variants.findIndex((each) => isTarget(each, named)) ?? -1;
  if (listed === undefined || index < 0) {
    return;
  }
  if (edit === 'resetVariantLines' && named.origin === 'stored' && listed.variants[index].from === undefined) {
    return;
  }
  const others = listed.variants.filter((_, each) => each !== index).map((each) => each.name);
  let name: string | undefined;
  if (edit === 'duplicateVariant') {
    name = await askVariantName(`The name of the duplicate of ${named.name} in ${recipe}`, listed.variants.map((each) => each.name));
  } else if (edit === 'renameVariant') {
    name = await askVariantName(`The new name of ${named.name} in ${recipe}`, others, named.name);
  }
  if ((edit === 'duplicateVariant' || edit === 'renameVariant') && name === undefined) {
    return;
  }
  if (settingsPanel !== target) {
    return;
  }
  try {
    const files = recipeFiles(context);
    const base = readRecipes(files.shipped, files.own, undefined, files.project);
    if (edit === 'duplicateVariant') {
      duplicateVariant(files.store, base, recipe, named, name as string);
    } else if (edit === 'renameVariant') {
      renameVariant(files.store, base, recipe, named, name as string);
    } else if (edit === 'deleteVariant') {
      deleteVariant(files.store, base, recipe, named);
    } else if (edit === 'resetVariantLines') {
      resetVariantLines(files.store, base, recipe, named);
    } else {
      pickDefault(files.store, base, recipe, named);
    }
  } catch (error) {
    void vscode.window.showErrorMessage(
      `The variant could not be ${EDIT_VERBS[edit]}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  await postVariantEdit(context, target);
}

/**
 * Resets the deleted shipped or own variant `original` of the recipe `recipe`, removing the hiding
 * record and any stored copy standing for it, so it shows again as its file holds it, then posts
 * the variant list, the harness lists, and the pages again. A variant the list read afresh does
 * not list as deleted writes nothing; a store that cannot be read or written is told in an error notification.
 */
async function resetStoredVariant(context: vscode.ExtensionContext, target: vscode.WebviewPanel, recipe: unknown, original: unknown): Promise<void> {
  const ref = readVariantRefOf(original);
  if (settingsPanel !== target || typeof recipe !== 'string' || ref === undefined) {
    return;
  }
  const read = readVariantList(context);
  if (read.state === 'failed') {
    void vscode.window.showErrorMessage(`The variants could not be read: ${read.cause}`);
    return;
  }
  const listed = read.recipes.find((each) => each.name === recipe);
  const offered = listed?.hidden ?? [];
  if (!offered.some((each) => each.name === ref.name && each.origin === ref.origin)) {
    return;
  }
  try {
    resetVariant(recipeFiles(context).store, recipe, ref);
  } catch (error) {
    void vscode.window.showErrorMessage(`The variant could not be ${EDIT_VERBS.resetVariant}: ${error instanceof Error ? error.message : String(error)}`);
  }
  await postVariantEdit(context, target);
}

/**
 * Replaces the model or the effort that line `line` of the variant `variant` of the recipe `recipe`
 * carries with `value`, picked in the line's dropdown in the Settings window, through the store's
 * edit, the variant changed in place and no recipe file written, then
 * posts the variant list, the harness lists, and the pages again. Only a line the variant list read
 * afresh gives a control of `kind` is changed, and only to a value the harness's list of `kind`
 * offers: anything else, or the value the line already carries, writes nothing. An edit the store
 * refuses, or lists or a store that cannot be read or written, is told in an error notification.
 */
async function editLineValue(
  context: vscode.ExtensionContext,
  target: vscode.WebviewPanel,
  recipe: unknown,
  variant: unknown,
  line: unknown,
  kind: unknown,
  value: unknown,
): Promise<void> {
  const named = variantTargetOf(variant);
  if (
    settingsPanel !== target ||
    typeof recipe !== 'string' ||
    named === undefined ||
    typeof line !== 'number' ||
    !Number.isInteger(line) ||
    line < 0 ||
    !isListKind(kind) ||
    typeof value !== 'string'
  ) {
    return;
  }
  const read = readVariantList(context);
  if (read.state === 'failed') {
    void vscode.window.showErrorMessage(`The variants could not be read: ${read.cause}`);
    return;
  }
  const editor = listedEditor(read, recipe, named, line);
  const current = editor === undefined || editor === null ? undefined : kind === 'model' ? editor.model : editor.effort;
  if (editor === undefined || editor === null || current === undefined || current === value) {
    return;
  }
  const lists = readListsOf(context);
  if (lists.state === 'failed') {
    void vscode.window.showErrorMessage(`The ${kind} list could not be read: ${lists.cause}`);
    return;
  }
  const offered = kind === 'model' ? lists.lists[editor.harness].models : lists.lists[editor.harness].efforts;
  if (!offered.includes(value) || settingsPanel !== target) {
    return;
  }
  try {
    const files = recipeFiles(context);
    replaceLineValue(files.store, readRecipes(files.shipped, files.own, undefined, files.project), recipe, named, line, kind, value);
  } catch (error) {
    void vscode.window.showErrorMessage(`The ${kind} could not be changed: ${error instanceof Error ? error.message : String(error)}`);
  }
  await postVariantEdit(context, target);
}

/** The line editor the variant list read afresh gives line `line` of the listed variant `named` of `recipe`. */
function listedEditor(read: Extract<VariantsRead, { state: 'read' }>, recipe: string, named: VariantTarget, line: number): LineEditor | null | undefined {
  return read.recipes.find((each) => each.name === recipe)?.variants.find((each) => isTarget(each, named))?.editors[line];
}

/**
 * The harnesses a line's harness dropdown picks between, by key, each with the word its lines open
 * with: the three CLIs, and Claude Desktop, offered only on a variant's last line, headless or
 * interactive (`lineEditor`).
 */
const SWITCHABLE: readonly { key: CliHarnessKey | 'claude-desktop'; cli: SwitchableHarness }[] = [
  { key: 'claude', cli: 'claude' },
  { key: 'antigravity', cli: 'agy' },
  { key: 'codex', cli: 'codex' },
  { key: 'claude-desktop', cli: 'claude-desktop' },
];

/**
 * Rewrites line `line` of the variant `variant` of the recipe `recipe` onto the harness `harness`,
 * Claude Code, Antigravity, Codex, or, on a variant's last line, headless or interactive, Claude
 * Desktop, whose rewrite makes the line interactive, drops its model, effort, and bypass flag, and
 * reads no lists, and, where `form` is
 * given, into that form, `headless` or `interactive`, picked in the line's harness dropdown in the
 * Settings window,
 * through the store's edit (`replaceLineHarness`): the line's prompt kept, its form kept where no
 * form is given, a pick of its own harness in its other form changing the form alone and reading
 * no lists, its model the picked harness's first listed model, and its effort kept
 * where that harness's effort list offers it and otherwise the first listed, a line switched onto
 * Codex while Codex's effort list is empty written with no effort override, stored as a model or
 * effort pick is, the variant changed in place; then posts the variant
 * list, the harness lists, and the pages again. Only a line the variant list read afresh gives a
 * harness control is rewritten, and only onto an entry that control offers other than the one the
 * line stands on: a harness among its harnesses, and, on a line whose control picks a form too, a
 * form among its forms, a message naming no form taken as naming the line's own, Claude Desktop
 * taken interactive alone; anything else writes nothing. An
 * edit the store refuses, a picked harness listing no model, or no effort for
 * Claude Code or Antigravity, or lists or a store that cannot be read or written, is told in an
 * error notification.
 */
async function editLineHarness(
  context: vscode.ExtensionContext,
  target: vscode.WebviewPanel,
  recipe: unknown,
  variant: unknown,
  line: unknown,
  harness: unknown,
  form?: unknown,
): Promise<void> {
  const named = variantTargetOf(variant);
  const picked = SWITCHABLE.find((each) => each.key === harness);
  if (
    settingsPanel !== target ||
    typeof recipe !== 'string' ||
    named === undefined ||
    typeof line !== 'number' ||
    !Number.isInteger(line) ||
    line < 0 ||
    picked === undefined ||
    (form !== undefined && form !== 'headless' && form !== 'interactive')
  ) {
    return;
  }
  const read = readVariantList(context);
  if (read.state === 'failed') {
    void vscode.window.showErrorMessage(`The variants could not be read: ${read.cause}`);
    return;
  }
  const editor = listedEditor(read, recipe, named, line);
  if (editor === undefined || editor === null || editor.harnesses === undefined || !editor.harnesses.includes(picked.key)) {
    return;
  }
  // A pick names its form where the line's dropdown picks one, a message naming none keeping the
  // line's own form, which must then be among those offered.
  const asked = picked.key === 'claude-desktop' || editor.forms === undefined ? (form as LineForm | undefined) : ((form as LineForm | undefined) ?? editor.form);
  if (picked.key === 'claude-desktop') {
    if (asked === 'headless') {
      return;
    }
  } else if (editor.forms === undefined ? asked !== undefined : asked === undefined || !editor.forms.includes(asked)) {
    return;
  }
  if (editor.harness === picked.key && (asked === undefined || asked === editor.form)) {
    return;
  }
  let offer: HarnessOffer = { models: [], efforts: [] };
  if (picked.key !== 'claude-desktop' && picked.key !== editor.harness) {
    const lists = readListsOf(context);
    if (lists.state === 'failed') {
      void vscode.window.showErrorMessage(`The harness lists could not be read: ${lists.cause}`);
      return;
    }
    offer = { models: lists.lists[picked.key].models, efforts: lists.lists[picked.key].efforts };
  }
  if (settingsPanel !== target) {
    return;
  }
  try {
    const files = recipeFiles(context);
    replaceLineHarness(
      files.store,
      readRecipes(files.shipped, files.own, undefined, files.project),
      recipe,
      named,
      line,
      picked.cli,
      offer,
      picked.key === 'claude-desktop' ? undefined : asked,
    );
  } catch (error) {
    void vscode.window.showErrorMessage(`The harness could not be changed: ${error instanceof Error ? error.message : String(error)}`);
  }
  await postVariantEdit(context, target);
}

/** Posts the variant list and the harness lists, read afresh, and the pages again, their recipes re-read. */
async function postVariantEdit(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  await post(target, { type: 'variants', variants: readVariantList(context) });
  await post(target, { type: 'harnessLists', lists: readListsOf(context) });
  await recipesChanged(context);
}

/** The part of the extension's context the bridge's token and values are kept in. */
function bridgeStorage(context: vscode.ExtensionContext): BridgeStorage {
  return { secrets: context.secrets, workspaceState: context.workspaceState };
}

/**
 * The Discord section's values, read afresh: whether the token is held, with the application it
 * belongs to read from Discord with it, the target server's id, the category's name or the project
 * folder's while none is set, and the user ids that may act.
 */
async function readDiscordSettings(context: vscode.ExtensionContext): Promise<DiscordSettings> {
  const storage = bridgeStorage(context);
  const state = storedBridgeState(storage.workspaceState);
  const token = await storedToken(storage);
  let credential: DiscordCredential = { state: 'none' };
  if (token !== undefined) {
    const read = await readApplication(restFor(token));
    credential = read.ok
      ? { state: 'held', application: read.value, link: authorizationLink(read.value.id) }
      : { state: 'held', cause: read.refusal.text };
  }
  const name = state.categoryName ?? folderCategoryName(await startingRoot());
  return {
    credential,
    ...(state.serverId === undefined ? {} : { serverId: state.serverId }),
    category: { ...(name === undefined ? {} : { name }), set: state.categoryName !== undefined },
    actingUsers: state.actingUsers,
    setup: {
      remembered: state.categoryId !== undefined,
      ...(state.categoryId !== undefined && state.disconnected === true ? { disconnected: true } : {}),
      ...(holdsEarlierLayout(state) ? { layoutChanged: true } : {}),
      ...(setupShown === undefined ? {} : { run: setupShown }),
    },
  };
}

/** Posts the Discord section's values, read afresh, to the window, while it is the one open. */
async function postDiscord(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  const discord = await readDiscordSettings(context);
  if (settingsPanel === target) {
    await post(target, { type: 'discord', discord });
  }
}

/** Shows the error notification of a Discord value that could not be written, with its cause. */
function discordNotWritten(what: string, error: unknown): void {
  const cause = error instanceof DiscordStoreError || error instanceof Error ? error.message : String(error);
  void vscode.window.showErrorMessage(`The ${what} could not be set: ${cause}`);
}

/**
 * Sets the bot's token, or replaces the one held, asked for in VS Code's own input box drawn as a
 * password, whose validation refuses an empty token and one holding a space, and keeps it in
 * secret storage alone, then posts the section again. A dismissed box writes nothing.
 */
async function setDiscordToken(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  const held = (await storedToken(bridgeStorage(context))) !== undefined;
  const typed = await vscode.window.showInputBox({
    title: held ? "Replace the Discord bot's token" : "The Discord bot's token",
    prompt: "The token of this project's own bot, from its application's Bot page in Discord's developer portal. It is kept in VS Code's secret storage for this project and never shown again.",
    password: true,
    ignoreFocusOut: true,
    validateInput: (value) => (value.trim() === '' ? 'Paste the token, or press Escape to keep what is held.' : /\s/.test(value.trim()) ? 'A token holds no space.' : undefined),
  });
  if (typed === undefined || typed.trim() === '' || /\s/.test(typed.trim()) || settingsPanel !== target) {
    return;
  }
  try {
    await storeToken(bridgeStorage(context), typed.trim());
  } catch (error) {
    discordNotWritten("bot's token", error);
  }
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/** Removes the bot's token held for this project from secret storage, then posts the section again. */
async function removeDiscordToken(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  await removeToken(bridgeStorage(context));
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/**
 * Opens in the browser the authorization link that adds the bot to a server, composed from the id
 * of the application the token belongs to, read afresh. No token held, or a read Discord refuses,
 * is told in an error notification, nothing opened.
 */
async function addDiscordBot(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  const token = await storedToken(bridgeStorage(context));
  if (token === undefined) {
    void vscode.window.showErrorMessage("The bot cannot be added to a server: no bot's token is held for this project.");
    return;
  }
  const read = await readApplication(restFor(token));
  if (!read.ok) {
    void vscode.window.showErrorMessage(`The bot cannot be added to a server: ${read.refusal.text}`);
    return;
  }
  await vscode.env.openExternal(vscode.Uri.parse(authorizationLink(read.value.id)));
}

/** The quick pick's entry that has the server's id typed. */
const TYPE_SERVER_ID = 'Type a server id…';

/**
 * Sets the target server: VS Code's quick pick lists the servers the bot was added to, read from
 * Discord with the token at the click, each by its name with its id, and last an entry that has
 * the id typed in an input box refusing what is not a Discord id. With no token held only that
 * entry is offered, and a read Discord refuses is told in an error notification, the entry still
 * offered. A dismissed pick or box writes nothing; the section is posted again once one is written.
 */
async function pickDiscordServer(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  const storage = bridgeStorage(context);
  const token = await storedToken(storage);
  const items: (vscode.QuickPickItem & { serverId?: string })[] = [];
  if (token !== undefined) {
    const read = await readServers(restFor(token));
    if (read.ok) {
      items.push(...read.value.map((server) => ({ label: server.name, description: server.id, serverId: server.id })));
    } else {
      void vscode.window.showErrorMessage(`The servers the bot was added to could not be listed: ${read.refusal.text}`);
    }
  }
  items.push({ label: TYPE_SERVER_ID });
  const picked = await vscode.window.showQuickPick(items, {
    title: 'The Discord server this project is connected to',
    placeHolder: token === undefined ? "No bot's token is held, so the server's id is typed" : 'A server the bot was added to, or its id typed',
  });
  if (picked === undefined || settingsPanel !== target) {
    return;
  }
  let serverId = picked.serverId;
  if (serverId === undefined) {
    const typed = await vscode.window.showInputBox({
      title: 'The Discord server this project is connected to',
      prompt: "The server's id, as Discord's Copy Server ID gives it with Developer Mode on.",
      value: storedBridgeState(storage.workspaceState).serverId ?? '',
      ignoreFocusOut: true,
      validateInput: (value) => (isDiscordId(value.trim()) ? undefined : 'A server id is a number of up to 20 digits.'),
    });
    if (typed === undefined || !isDiscordId(typed.trim()) || settingsPanel !== target) {
      return;
    }
    serverId = typed.trim();
  }
  try {
    await setServerId(storage.workspaceState, serverId);
  } catch (error) {
    discordNotWritten("server's id", error);
  }
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/**
 * Sets the category's name, typed in VS Code's own input box opening on the name standing, whose
 * validation refuses a name Discord does not take, blank or past 100 characters, then posts the
 * section again. A dismissed box writes nothing.
 */
async function setDiscordCategory(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  const storage = bridgeStorage(context);
  const standing = storedBridgeState(storage.workspaceState).categoryName ?? folderCategoryName(await startingRoot()) ?? '';
  const typed = await vscode.window.showInputBox({
    title: "The Discord category's name",
    prompt: "The name of the category this project's channels stand in, up to 100 characters.",
    value: standing,
    ignoreFocusOut: true,
    validateInput: (value) => (isCategoryName(value.trim()) ? undefined : 'Type a name of 1 to 100 characters, or press Escape to keep the one standing.'),
  });
  if (typed === undefined || !isCategoryName(typed.trim()) || settingsPanel !== target) {
    return;
  }
  try {
    await setCategoryName(storage.workspaceState, typed.trim());
  } catch (error) {
    discordNotWritten("category's name", error);
  }
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/** Clears the category's name set, so the project folder's name stands for it again, then posts the section again. */
async function resetDiscordCategory(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  await setCategoryName(context.workspaceState, undefined);
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/**
 * Adds a Discord user id to the list of who may act, typed in VS Code's own input box whose
 * validation refuses what is not a Discord id and an id already listed, then posts the section
 * again. A dismissed box writes nothing.
 */
async function addDiscordUser(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target) {
    return;
  }
  const listed = storedBridgeState(context.workspaceState).actingUsers;
  const typed = await vscode.window.showInputBox({
    title: 'A Discord user who may act',
    prompt: "The user's id, as Discord's Copy User ID gives it with Developer Mode on.",
    ignoreFocusOut: true,
    validateInput: (value) =>
      !isDiscordId(value.trim())
        ? 'A user id is a number of up to 20 digits.'
        : listed.includes(value.trim())
          ? `The user ${value.trim()} is already listed.`
          : undefined,
  });
  if (typed === undefined || !isDiscordId(typed.trim()) || settingsPanel !== target) {
    return;
  }
  const users = storedBridgeState(context.workspaceState).actingUsers;
  if (users.includes(typed.trim())) {
    return;
  }
  try {
    await setActingUsers(context.workspaceState, [...users, typed.trim()]);
  } catch (error) {
    discordNotWritten('list of who may act', error);
  }
  await postDiscord(context, target);
}

/** The setup or rebuild of this session as the section shows it, until the next one or a Disconnect. */
let setupShown: DiscordRunShown | undefined;

/** Whether a setup or a rebuild runs, or a rebuild asks whether to start, so no other, no Disconnect, and no Check again is taken. */
function setupBusy(): boolean {
  return setupShown?.state === 'going' || setupShown?.state === 'asking';
}

/** How a setup or a rebuild ended, as the section shows it, each step of `outcome` by its name in `names`. */
function endedRun<Step extends string>(
  outcome: { ok: true; passed: Step[]; categoryName: string } | { ok: false; passed: Step[]; failed: Step; cause: string },
  names: Record<Step, string>,
): DiscordRunEnded {
  const steps: DiscordStepShown[] = outcome.passed.map((step) => ({ step: names[step], passed: true }));
  return outcome.ok
    ? { state: 'passed', categoryName: outcome.categoryName, steps }
    : { state: 'failed', steps: [...steps, { step: names[outcome.failed], passed: false, cause: outcome.cause }] };
}

/** A setup or a rebuild, named by `step`, that threw `error`, as the section shows it. */
function thrownRun(step: string, error: unknown): DiscordRunEnded {
  return { state: 'failed', steps: [{ step, passed: false, cause: error instanceof Error ? error.message : String(error) }] };
}

/**
 * Runs Set up Discord with the values standing, posting the section while it runs and again with
 * how it ended. The last step opens the window's Gateway connection under the token and waits for
 * it to come up. A click while a setup or a rebuild runs starts nothing.
 */
async function setUpDiscordClicked(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target || setupBusy()) {
    return;
  }
  setupShown = { state: 'going' };
  await postDiscord(context, target);
  const storage = bridgeStorage(context);
  const state = storedBridgeState(storage.workspaceState);
  const token = await storedToken(storage);
  let run: DiscordRunEnded;
  try {
    const outcome = await setUpDiscord({
      token,
      serverId: state.serverId,
      categoryName: state.categoryName ?? folderCategoryName(await startingRoot()),
      workspaceState: storage.workspaceState,
      rest: restFor(token ?? ''),
      connect: () => settled(openBridge(token ?? '')),
    });
    run = endedRun(outcome, SETUP_STEP_NAMES);
  } catch (error) {
    run = thrownRun('Set up Discord', error);
  }
  if (run.state === 'passed') {
    await keepMissionsNow(context, true);
  }
  setupShown = run;
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/** The confirming button of a rebuild's question, the one answer that starts it. */
export const CONFIRM_REBUILD = 'Rebuild';

/**
 * Asks whether to rebuild what stands in Discord, naming what that removes as the server holds it
 * now, and answers true only for the confirming button. What cannot be worked out is told in an error
 * notification and asks nothing.
 */
async function rebuildConfirmed(context: vscode.ExtensionContext, token: string): Promise<boolean> {
  try {
    const plan = await planRebuild({ rest: restFor(token), workspaceState: context.workspaceState });
    if (!plan.ok) {
      void vscode.window.showErrorMessage(`Nothing was removed from Discord: what a rebuild would remove could not be worked out. ${plan.text}`);
      return false;
    }
    const { detail, message } = rebuildQuestion(plan.value);
    return (await vscode.window.showWarningMessage(message, { modal: true, detail }, CONFIRM_REBUILD)) === CONFIRM_REBUILD;
  } catch (error) {
    void vscode.window.showErrorMessage(`Nothing was removed from Discord. ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

/**
 * Rebuilds what stands in Discord once the person confirmed what that removes, posting the section
 * while it asks, while it runs, and again with how it ended, as Set up Discord does. A question not
 * confirmed has the section show again what it showed before. A click while the project is not set up
 * or its token not held, or while a setup or a rebuild runs, asks nothing.
 */
async function rebuildDiscordClicked(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target || setupBusy()) {
    return;
  }
  const before = setupShown;
  setupShown = { state: 'asking', rebuild: true };
  const token = await storedToken(bridgeStorage(context)).catch(() => undefined);
  if (token === undefined || !isSetUp(storedBridgeState(context.workspaceState))) {
    setupShown = before;
    await postDiscord(context, target);
    return;
  }
  await postDiscord(context, target);
  if (!(await rebuildConfirmed(context, token))) {
    setupShown = before;
    await postDiscord(context, target);
    return;
  }
  setupShown = { state: 'going', rebuild: true };
  await postDiscord(context, target);
  let run: DiscordRunEnded;
  try {
    const outcome = await rebuildDiscord({
      token,
      workspaceState: context.workspaceState,
      rest: restFor(token),
      alone: aloneFromKeepings,
      keep: () => keepMissionsNow(context, true),
      connect: () => settled(openBridge(token)),
    });
    run = endedRun(outcome, REBUILD_STEP_NAMES);
  } catch (error) {
    run = thrownRun('Rebuild', error);
  }
  setupShown = { ...run, rebuild: true };
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/**
 * Disconnects the project: marks it disconnected, every id kept, closes the window's Gateway
 * connection, and forgets the setup shown, then posts the section again. Nothing in Discord is
 * deleted, so a later Set up Discord takes up every channel, post, and message by its id.
 */
async function disconnectDiscord(context: vscode.ExtensionContext, target: vscode.WebviewPanel): Promise<void> {
  if (settingsPanel !== target || setupBusy()) {
    return;
  }
  await disconnect(context.workspaceState);
  closeBridge();
  setupShown = undefined;
  await postDiscord(context, target);
  await runDiscordCheck(context, true);
}

/** Removes the user id `user` from the list of who may act, then posts the section again; an id not listed writes nothing. */
async function removeDiscordUser(context: vscode.ExtensionContext, target: vscode.WebviewPanel, user: unknown): Promise<void> {
  const users = storedBridgeState(context.workspaceState).actingUsers;
  if (settingsPanel !== target || typeof user !== 'string' || !users.includes(user)) {
    return;
  }
  await setActingUsers(context.workspaceState, users.filter((each) => each !== user));
  await postDiscord(context, target);
}

/** The Discord section's check kept for the rest of the extension's session, across every close and reopening of the window. */
let discordCheck: DiscordCheckShown | undefined;

/** The number of Discord checks started, so only the latest one started keeps its result. */
let discordChecks = 0;

/**
 * Runs the Discord section's check afresh with the values standing (`discordCheck.ts`), sending GET
 * requests alone and reading the state the window's Gateway client last told, so it takes and
 * creates nothing in Discord and opens no connection. Check again starts nothing while a check or a
 * setup or a rebuild runs; `force`, the check that follows either, a Disconnect, or a change of the token, the
 * server, or the category, runs even while an earlier check runs, the latest started keeping its
 * result. The check is posted while it runs and again with what it gave, while the window is open.
 */
async function runDiscordCheck(context: vscode.ExtensionContext, force = false): Promise<void> {
  if (!force && (discordCheck?.state === 'running' || setupBusy())) {
    return;
  }
  const sequence = ++discordChecks;
  discordCheck = { state: 'running' };
  await postDiscordCheck();
  let result: DiscordCheckShown;
  try {
    const storage = bridgeStorage(context);
    const state = storedBridgeState(storage.workspaceState);
    const token = await storedToken(storage);
    const client = bridgeClient();
    const rows = await checkDiscord({
      token,
      serverId: state.serverId,
      categoryName: state.categoryName ?? folderCategoryName(await startingRoot()),
      ids: state,
      earlierLayout: holdsEarlierLayout(state),
      rest: restFor(token ?? ''),
      connection: { client: client !== undefined, state: client?.state },
    });
    result = { state: 'checked', rows };
  } catch (error) {
    result = { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
  if (sequence !== discordChecks) {
    return;
  }
  discordCheck = result;
  await postDiscordCheck();
}

/** Posts the Discord check kept to the window, while it is open. */
async function postDiscordCheck(): Promise<void> {
  if (settingsPanel !== undefined && discordCheck !== undefined) {
    await post(settingsPanel, { type: 'discordCheck', check: discordCheck });
  }
}

async function post(target: vscode.WebviewPanel, message: SettingsMessage): Promise<void> {
  try {
    await target.webview.postMessage(message);
  } catch {
    // The window was closed; there is no page left to answer.
  }
}
