// The mission windows: one webview panel in the editor area per mission, opened by a click on the
// mission's row in the side-bar view (`missionTree.ts`) through the hidden open-mission command,
// which reveals the mission's window when one is already open, so several missions' windows stand
// open at once, never two for one mission. Each window's `webview.html` is set once, to a page
// shell whose scripts, the text renderer and then the page script, loaded from the output
// directory through `asWebviewUri` under a content security policy, the page script posting a
// ready message on every load and drawing what the extension answers: that one mission's page,
// with no tab row, no refresh control, and no mission-starting button, those belonging to the
// side-bar view. Every window draws from the session's one live read, described
// below, and the extension answers every ready message from it, its recipes read afresh: the
// window's mission carrying its documents as the in-process readers parse them, the title and
// goal its page's introduction draws from `requirements.md` among them, and what
// its seven-block workflow diagram draws: the block filled, the step to run next, chosen from the
// mission's state, its documents' facts, and the number of `Requirements-review:` commits git
// holds for it, or, while a run the extension started goes for the mission, the step the running
// recipe's `Stage:` line declares, noted beside the run's terminal (`runningStage` in `runs.ts`),
// which the recipe list and the side-bar row follow too, and the count of those beyond the first, which the additional review round
// carries once git holds two or more; the pane its page opens on beneath its two pane headers,
// Open questions and Tasks, chosen from the same count: Tasks when git holds
// at least one review commit for the mission and no question is open, and Open questions
// otherwise, a failed git read included; its completed tasks, each with its verified bar, as the
// bundled missions tool's `tasks <path> --with-body --with-trailers` prints them, each with the time
// its commit's `Gurita-Duration:` trailer records, the trailer paragraph kept out of the bar
// (`completedTasks.ts`), which its Tasks pane lists beneath
// the remaining tasks, each with a link to its commit, whose click opens that commit, as
// `git show <hash>` prints it, as a read-only text document with the diff language in an editor tab
// of its own through the extension's commit documents (`commitDocuments.ts`), a hash the latest
// answer did not post for the window's mission opening nothing; the titles of the remaining and
// completed tasks whose rows draw a See thinking button, each a task with a session remembered for
// its title on the mission (`taskSessions.ts`) whose transcript, a Codex session's its rollout file
// and an Antigravity session's the print the task run kept, stands on this machine (`thinkingSources`), a click opening that session's See thinking window
// (`thinkingWindow.ts`) whether or not a run is going, a title the latest answer drew no button for
// opening nothing, and, while the mission's run is going, the buttons looked at afresh every
// `THINKING_POLL_MS`, so the task in flight gets its button once its session is reported and its
// transcript written; the task in flight of the mission's task run, while one goes, the task its
// session file reported last when it is among the remaining tasks, with the moment the run reached
// it (`missionTaskInFlight` in `runs.ts`), from which its row's live timer ticks, looked at afresh
// with the See thinking buttons and posted no longer once the run ends; each remaining task's assignment,
// which its Tasks pane's Remaining tasks list shows beside the task before anything runs, read by
// `taskAssignments` (`taskAssignments.ts`) at every answer: the harness, the model, and the effort
// that apply now, with the source that gave them, its saved pick, else its kept auto-assign result,
// else the default, a pick or result passed over for a disabled harness or a value its lists no
// longer hold giving the next source's, a pick made for an earlier brief marked as such, and a task
// with nothing left to fall to unassigned, read against the two stores in the project's
// `workspaceState` (`assignmentStores.ts`), the default standing (`defaultAssignment.ts`), each
// harness's state and lists (`harnessSettings.ts`), and the mission's `Task-completion:` commits
// git holds, a failed git read counting none, and none posted while its task list does not read;
// the settings it is read against are read again with the recipes, so a harness enabled or
// disabled in the Settings window posts it afresh (`recipesChanged`), and a pick or result written
// or removed, a default picked, or a model or effort list edited posts it afresh through
// `assignmentsChanged`; beside the assignments, what each row's pick control offers, the enabled
// Claude Code, Antigravity, and Codex with their model and effort lists, the default standing, on
// which an unassigned row's control stands, and which tasks carry a pick, one saved for them on the
// mission that no later completion commit follows: a pick on a row the latest answer posted is
// saved at once in `workspaceState` as the task's saved pick, the task's title and live brief, the
// harness, model, and effort picked (`pickedAssignment` in `taskPicks.ts`), the assignment the row
// stood on with its source, a pick's own record of it when the row stood on a pick
// (`replacedBy`), and the moment it was made, the person asked nothing, and a task carrying a pick
// has its remove control, which deletes that one pick, each posting every shown window afresh,
// whether or not a run is going; what would stop a run of it before one is started, the
// scope gate the bundled missions tool's `gate <path>` answers, which stops every run that derives,
// adds, or completes tasks whenever it prints anything, and the `git status --porcelain` lines of
// its `requirements.md` and `open_questions.xml`, which stop the answer sweep while any stands, each
// drawn on its page as a notice only while it holds; and the recipe list its page shows, out of the recipes
// read afresh from the shipped recipe file, the project's recipe file `gurita_recipes.md` in the
// project root the live read read, and the person's own recipe file: only those whose
// declared stage is the step its diagram fills, beside them the additional review round's when
// derive tasks is filled, or when first review round is while any question of the mission is open,
// and follow up tasks' when finish is, and every undeclared recipe, the additional review round's in
// place of the first review round's once git holds a `Starting-state:` commit for the mission
// (`startingStateCommitted`, read beside the review commits), or every
// recipe when no step is chosen, laid out within that by the page's other rules, the shipped
// recipes in the shipped file's order followed by its project group and its own group, and the leaving off of a recipe
// holding a placeholder the page cannot fill. While the live read fails, every open window is
// answered with the one failure state in place of its whole page, the failure line with the cause
// beneath it, and while a successful read does not list a window's mission, that window stays open
// and is answered with one fixed notice that the mission is no longer live, drawing no diagram,
// recipe, pane, or action button; either window draws its mission's page again from the next read
// that lists the path. Each window's editor tab is titled with its mission's title alone, every
// colliding tab gaining its mission's scope after a separator while another live mission carries
// the same title, re-titled on every successful live read, and carries one fixed built-in codicon
// through a `ThemeIcon`, with no image file. The mission windows open before a restart or a window
// reload come back in the editor group and tab position they held, through a
// `WebviewPanelSerializer` for their view type: each page keeps its mission's path in the webview
// state it saves, and a restored window is taken over as one opened afresh, its restore starting the
// session's live read as the side-bar view's first resolution does and its page drawn from that
// read for its path, its saved state coming back with it; one first shown while a window for the
// same mission is already open, or whose saved state is missing or cannot be read, is closed.
// Every click a window's page posts is checked against what the latest answer
// posted to that window, for that window's own mission, so a click naming another mission, or one
// reaching a window in the failure state or the no-longer-live notice, starts nothing.
// The recipes are read with the per-user variant store laid over them. Each entry offers the
// recipe's variants for the dropdown beside its button, by their names, and describes the one
// selected, whose name its button shows beneath its own: the variant remembered for the recipe on
// that mission, a remembered selection always winning over the default, and otherwise the
// recipe's default. A selection the page posts is remembered per recipe name on one mission, keyed by the
// mission's path as the live read lists it, in the project's `workspaceState` as a map from mission
// path and recipe name to variant name, nothing written into the project's tree, and the page is
// posted again with it; a remembered variant its recipe no longer carries is dropped there at the
// next answer, the button falling back to the current default. The page redraws its question card in place from
// every such message, keeping the pane the person clicked while the mission stays shown.
// A click on a recipe button starts the selected variant's chain for the window's mission at once,
// and a recipe or variant the latest answer did not list, selected, on that page starts
// nothing. A click on `Complete tasks` standing on the task run (`isTaskRun` in `recipes.ts`), its
// shipped variant of no line or the copy a rename makes stand in for it, starts the task run instead: every remaining task's assignment is
// resolved at the click, as its Remaining tasks row reads it, and handed with the default, while it
// can be taken, to one runner `loop` started as a terminal's own process at the project root as
// every run is (`startTaskRun` in `runs.ts`), on its command line, so nothing the extension holds
// is read after the start, a pick changed meanwhile counting for no running run, and no auto-assign
// starts with it; a project or own variant joining that recipe runs its lines as a chain. A click on
// `Derive and complete tasks` standing on its shipped variant, the one that ends in the task run
// (`endsInTaskRun` in `recipes.ts`), runs its two headless lines as a chain with `--finished-file`
// (`startChainThen` in `runs.ts`), and once that file stands, every line having finished, the
// mission's remaining tasks are read afresh from its task list and Auto-assign's run starts as a
// further runner process, as the Auto-assign button starts it, its result read and kept as that
// button's is, then the task run as the `Complete tasks` button starts it, each run following the one
// before it and taking the mission's note over, so the runner runs a chain, an assigning line, or a
// task run, never two at once. While no `task_assignment_guideline.md` stands the step is skipped,
// the task run starting at once, handed the notice saying so to print in its end, and the page's
// notice of the last Auto-assign run saying so too; a step that took nothing stops the chain before
// the task run, told in an error notification, and one that took only some goes on, its own end and
// the page naming the tasks left. A chain that stopped leads to nothing more, and a project, own, or
// stored variant of that recipe runs its lines as a chain alone. A click on
// the Auto-assign button among a mission page's mission-wide actions, posted with the page as
// enabled only while `task_assignment_guideline.md` stands in the project root, read afresh at every
// answer, starts Auto-assign's run for that page's mission (`autoAssign.ts`): its one headless line
// composed from the Auto-assign run's three values and the bundled assigning prompt filled with the
// guideline's text, the remaining tasks, and the enabled CLI harnesses with their lists, started as
// the runner's `assign` command, a terminal's own process at the project root held as every run is
// (`startAssignRun` in `runs.ts`), handed that line, the remaining titles, the harnesses with their
// lists, and a result file in a directory of the extension's own outside the project. That file is
// read as soon as it stands, or at the latest when the terminal closes, as a chain's finished file
// is, and every task it took is written into `workspaceState` as its kept auto-assign result,
// replacing an earlier one, hashed against the brief the run was handed, each task it left keeping
// its pick, its earlier kept result, or the default; a file not in the runner's form, or none written
// by the close, takes nothing. What the mission's last run of the session gave, how many tasks it
// took and each task it left with the reason, or why it took nothing, is kept in memory and posted
// with the page, and every shown window is posted afresh once it is kept; the guideline run's end in
// the Settings window posts them afresh too (`guidelineChanged`), so the button follows the file. The
// buttons outside the chains, untouched by the step, each run a variant of the recipe of its fixed
// name, its shipped variants and those an own recipe of the same name adds, the variant store laid
// over them, picked as the recipe list's are: each is posted with the page, offering in the
// dropdown beside it the variants it can run, a variant with a line on a disabled harness left
// out, and describing the one selected, its name and its lines, which the button's label and hover
// text show: the variant remembered for the recipe on the mission, a remembered selection always
// winning over the default, where the default or the remembered one is left out the default when
// still offered and otherwise the first offered, and a remembered variant its recipe no longer
// carries is dropped at the next answer. The two mission-starting controls and the bootstrap offer are the side-bar view's
// rows, which this module serves (`startingOffers`, `runStartingRow`, `pickStartingVariant`), their
// selection remembered once per project in `workspaceState` under a key of its own. The
// answer-with-alternative button is posted once per alternative of each question the mission's
// question view shows, each with a dropdown and a selection of its own, remembered in
// `workspaceState` under a third key per mission, question, and alternative, so a pick on one
// alternative leaves every other button where it stood and a click runs the variant its own
// button stands on. A button
// whose every variant it could run is left out for a disabled harness is posted with none and
// drawn disabled, and one whose recipe cannot be read or run is left out, showing its name alone,
// its click telling why in an error notification. A click runs the variant selected only when the
// latest answer posted the button so, standing on that variant, and runs the lines it posted; they
// run
// through the same run path: on a question's card the discuss and answer buttons, on an
// alternative on that card the answer-with-alternative button,
// and on a mission's page, among its mission-wide actions in the Actions list, the new-task
// and ask-in-mission-context buttons. The
// Short Title and the Alternative Id come from the card clicked, the answer text, the goal, and
// the issue description each from the input panel (`inputPanel.ts`), an editor tab holding one
// textarea with Run and Cancel, every other typed value from VS Code's own input box, one line per
// value, and each value reaches its line only as its `GURITA_*` session variable. Every one of these
// clicks, a recipe button's, a fixed-name button's, and a mission-starting row's, starts its run
// through `startAction` (`runs.ts`), which sends a variant's last line opening with
// `claude-desktop` to Claude Desktop instead, its prompt built with the typed values written in, a
// one-line variant creating no terminal and holding no run, and a chain sending its last line once
// its earlier lines finished in their tracked run. The discuss button always asks for an optional discussion note,
// the one value a box accepts empty: a note typed is carried after the Short Title as
// `<Short Title>. <note>`, an empty one leaves the line as if it held no note, and Escape starts
// nothing. While a chain started for a mission is running, from its start until its terminal
// closes, that mission's page draws every action button on it disabled, its recipe buttons, its
// question card's buttons, and its New task, Ask in mission context, and Auto-assign buttons, pulses its
// workflow diagram's filled block, and shows beneath the diagram its status area, whose headline
// names the action the run was started as, the variant the click ran, and the clock since the
// action started, out of the run's note posted with the running missions (`runNotes` in `runs.ts`),
// adds during a task run the title of the task in flight, and carries a `Show terminal` control,
// whose click brings the run's terminal forward and gives it the focus (`bringRunTerminal`), the
// headline's space reserved while no run is going, so its showing moves nothing on the page; once
// the run has ended, the headline says what it did, finished or stopped, for a stopped chain its
// recipe line and that line's skill, and how many questions it answered, every `Answered:` line in
// full beneath it, out of the mission's last run posted with the running missions and with every
// page (`lastRunReports` in `runs.ts`) until its next run starts, while
// its two pane headers and every other mission's window stay enabled. A run's start, its end at its end file, and its terminal's close post every shown window its page afresh from the
// session's live read (`postPages`), so the block the running recipe declares is filled, and its
// recipes listed, from the run's start, and the step the documents and the review commits choose
// is back from its end. The one exception is the page's Pause execution button, posted with the page and the
// running missions as enabled only while the mission's held run is a task run (`taskRunMissions` in
// `runs.ts`), the one `Complete tasks` starts or the last step of `Derive and complete tasks`, never
// its chain or its Auto-assign step: a click writes the pause-request file that run's runner `loop`
// was handed as `--pause-file`, its runner ending the run before its next task while the file stands,
// and Cancel pause, which the button reads while a pause is pending (`pausingMissions`), removes it,
// each click posting every open window the running missions afresh; a pause stays pending on the
// page until the run ends, when the file's directory is taken away. The settings live in
// the Settings window of their own (`settingsWindow.ts`), not on a mission's page: a variant with
// at least one line on a harness the window disabled is left
// out of the list a page is posted, so out of its recipe's dropdown and refused on a click as any
// variant the list lacks is, a recipe whose every variant is left out loses its button, and where
// the remembered variant or the default is left out the button stands on the default when it is
// still listed and otherwise on the first listed variant, the remembered selection kept for when
// the harness is enabled again. The fixed-name buttons' dropdowns leave such a variant out in the
// same way.
// Outside a local macOS window (`desktopOfferedHere`), Claude Desktop is not offered: a variant
// with a line opening with `claude-desktop` is left out of the page's lists and the fixed-name
// buttons' and mission-starting rows' dropdowns as a disabled harness's is, whatever its state.
// Every edit the window makes re-reads the recipes and posts every shown mission window again, the
// failure state again while it stands, so the pages' dropdowns and the fixed-name buttons'
// dropdowns and labels show it at once.
// The
// extension posts the
// paths of the missions with a running runner to every open window when a run starts, when it ends,
// when its terminal closes, and with every redraw, so a hidden window shown again draws them too; a click
// that still reaches the extension for such a mission is refused as before. Each time a mission's
// window becomes the active editor while that mission's run is going, whether opened afresh by a
// click on its row, revealed by one, or reached through its editor tab or keyboard navigation
// between editors, read from the panel's view-state change, that run's terminal is brought
// forward without taking the focus, and the `Show terminal` control of the page's status area
// brings it forward on a click, the focus going to it. When a run's terminal
// closes the live missions are re-read and the fresh parse posted to every shown window. While the
// terminal of a New mission or Define mission run is open, the first full re-read that lists a
// mission the live read did not list when the run started, the one the file or git watcher prompts
// as the definition lands, opens that mission's window by itself, as a click on its row would open
// it; a re-read started once the terminal closed opens nothing for the run, unless it is the one
// kept in place of a re-read still under way at the close.
//
// The live read belongs to the extension's session, not to any window: the extension reads no
// mission and watches no file until the side-bar view is first resolved, a Gurita command first
// runs, a window is restored after a reload, or, in a window whose project is connected to Discord,
// the extension activates (`extension.ts`), and whichever comes first starts the session's live read, which, with the file system watcher over the mission documents under
// the project root and the one over its git state, created with the first live read that succeeds, lasts until the extension
// deactivates, released neither when a window is hidden nor when every window is closed. The
// watchers' events are debounced so that a burst of writes causes one re-read, made whatever is
// visible. A change to a mission's requirements file, question document, or task list re-reads
// that mission's documents in process against the live list last read, its introduction's title
// and goal among them, reading its scope gate and its mission files' changes afresh, choosing its next step, and with it the recipes its page lists, and its
// default pane and counting its review commits afresh, and creating or deleting a
// `requirements.md`, or changing a `TASKS_TODO.md`, also re-runs `missions.py live`.
// A re-read posts to a window only while it is shown, a burst's only to the windows of the missions
// it touched; a hidden window's page is drawn from the current read by the ready message it posts
// when shown, so no stale flag is kept. A second watcher covers the repository's git state, the
// files that move `HEAD` in the git directory `git rev-parse --absolute-git-dir` gives and, for a
// linked worktree, the branch refs in its `--git-common-dir`, lock files, the index, objects, and
// remote refs ignored, so a commit, a pull, or a branch switch made outside the extension's runs
// re-reads everything through the same debounce. The refresh command re-reads everything, as a
// fallback. Every re-read the session keeps, a full one or a burst's, is told to the
// side-bar view's tree (`missionTree.ts`), which redraws its rows from it.
//
// Beside the live read, every page message carries the state of the project's Discord bridge
// (`discordBridge.ts`), up, reconnecting, or refused, left out while no bridge stands or it has told
// nothing yet, and each change of that state is posted to every open mission window at the moment
// the bridge's events show it, never at a re-read, so the page draws, takes away, or rewords its
// title row's connection mark in place; a project never connected posts no state.
//
// Every action a page's click starts can be started by a caller holding no window, Discord's
// bridge, through `startPageAction`, so that Discord is a second surface and never a second runner:
// it names the mission of the current read, the action, and the values the click would have asked
// for, already typed, resolves the recipe and the variant selected afresh as the page drawn now
// would, and starts the run through the same start the click takes, giving back that it started or
// the words it was refused in, the page's own wherever the page tells a refusal, shown to no one at
// the machine. The page's own clicks keep their path: each is checked against the latest answer
// posted to its window and asks for its values in VS Code's own input UI before it reaches that start.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { MissionDocuments, TaskPart, readMissionDocuments } from './documents';
import { LiveMission, LiveRead, gitDirectories, holdStatement, projectRoot, readLive } from './live';
import {
  BUTTON_RECIPES,
  PageRecipe,
  PageVariantChoice,
  Recipe,
  TASK_RUN_RECIPE,
  buttonRecipe,
  markPrimary,
  ownRecipesFile,
  pageRecipes,
  projectRecipesFile,
  readRecipes,
  selectedChoice,
  stageRecipes,
  variantChoice,
} from './recipes';
import {
  ALTERNATIVE_SELECTIONS_KEY,
  AlternativeSelections,
  PROJECT_SELECTIONS_KEY,
  ProjectSelections,
  SELECTIONS_KEY,
  Selections,
  alternativeSelection,
  dropStaleAlternativeSelections,
  dropStaleProjectSelections,
  dropStaleSelections,
  missionSelections,
  readAlternativeSelections,
  readProjectSelections,
  readSelections,
  rememberAlternativeSelection,
  rememberSelection,
} from './selections';
import { variantStoreFile } from './variantStore';
import { HarnessLists, HarnessStates, disabledCommands, readHarnessLists, readHarnessStates } from './harnessSettings';
import { desktopOffered } from './harnessCheck';
import { Harness } from './lineValues';
import { FileEventKind, RefreshBatch, RefreshQueue, WATCHED_PATTERN, eventEffect, gitEventEffect, gitWatches } from './refresh';
import { OPTIONAL_PLACEHOLDERS } from './placeholders';
import { askInPanel } from './inputPanel';
import { bridgeState, onBridgeState } from './discordBridge';
import { GatewayState } from './discordGateway';
import {
  ALREADY_RUNNING,
  PostedLastRun,
  PostedRun,
  RunEndNotice,
  bringRunTerminal,
  lastRunReports,
  missionTaskInFlight,
  pausingMissions,
  refuseWhileRunning,
  reportAssigned,
  runningMissions,
  runNotes,
  runningStage,
  setPause,
  showRunTerminal,
  startAction,
  startAssignRun,
  startChainThen,
  startTaskRun,
  taskRunMissions,
} from './runs';
import { MissionWorkflow, WorkflowStep, missionWorkflow, reviewCount, runningWorkflow, startingStateCommitted } from './workflow';
import { MissionStops, readMissionStops } from './stops';
import { CompletedRead, readCompletedTasks } from './completedTasks';
import { openCommit } from './commitDocuments';
import { StartingButton, StartingOffer, variantValues } from './startingRows';
import { MISSION_ACTIONS, MISSION_BUTTONS, MissionAction, PANEL_VALUES, PROMPTS, QUESTION_BUTTONS, QuestionButton } from './typedValues';
import { keepResult, makeSavedPick, removeSavedPick, savePick, savedPick, storedKeptResults, storedSavedPicks } from './assignmentStores';
import { ASSIGN_PROMPT_FILE, HandedHarness, enabledHarnesses, fillAssignPrompt, readAssignPrompt } from './assignPrompt';
import {
  AUTO_ASSIGN_ACTION,
  AUTO_ASSIGN_SKIPPED,
  AutoAssignOutcome,
  LeftTask,
  NO_RESULT_FILE,
  ResultSignal,
  autoAssignArguments,
  autoAssignLine,
  autoAssignResults,
  noResultOutcome,
  readAutoAssignResult,
  resultSignal,
  skippedOutcome,
  tookSomething,
} from './autoAssign';
import { RemainingTask, TASK_LIST_NAME, readTaskList } from './tasks';
import { GUIDELINE_FILE } from './guidelinePrompt';
import { guidelineStands } from './guidelineRun';
import { readRunAssignment } from './runAssignments';
import { Assignment, readDefaultAssignment } from './defaultAssignment';
import {
  AssignmentFacts,
  TaskAssignment,
  TaskCompletion,
  readTaskCompletions,
  taskAssignment,
  taskAssignments,
  taskRunArguments,
  taskRunHanding,
} from './taskAssignments';
import { PickKind, PickOffer, carriesPick, isPickKind, pickOffer, pickedAssignment, replacedBy, standingValues } from './taskPicks';
import { TaskInFlight, TaskSessions, storedTaskSessions, taskSession } from './taskSessions';
import { sessionTranscriptFile } from './sessionTranscript';
import { ThinkingSource, openThinkingWindow } from './thinkingWindow';

/** The view type of every mission window. */
export const MISSION_VIEW_TYPE = 'gurita.mission';

/** The built-in codicon every mission window's editor tab carries, through a `ThemeIcon`, so no image file is made for it. */
export const MISSION_WINDOW_ICON = 'rocket';

/** What stands between a colliding mission window's title and its mission's scope on its editor tab. */
export const TAB_SCOPE_SEPARATOR = ' — ';

/** The command a click on a mission's row in the side-bar view runs with its path, opening or revealing that mission's window, and which the Command Palette offers with no path. */
export const OPEN_MISSION_COMMAND = 'gurita.openMission';

/** The placeholders a mission page holds a value for: the mission's own path. */
const PAGE_PLACEHOLDERS = ['path'];

/** A button on a question's card, and one among a mission page's mission-wide actions, as `typedValues.ts` names them. */
export type { MissionAction, QuestionButton };

/** A mission-starting row of the side-bar view, or its bootstrap offer row. */
type MissionButton = StartingButton;

/** A message a mission window's page posts to the extension, every one but ready naming the window's mission. */
type PageMessage =
  | { type: 'ready' }
  | { type: 'runRecipe'; mission: string; recipe: string; variant: string }
  | { type: 'selectVariant'; mission: string; recipe: string; variant: string }
  | { type: 'questionButton'; button: QuestionButton; mission: string; question: string; variant: string }
  | { type: 'alternativeButton'; mission: string; question: string; alternative: string; variant: string }
  | { type: 'taskButton'; mission: string; variant: string }
  | { type: 'askButton'; mission: string; variant: string }
  | { type: 'openCommit'; mission: string; hash: string }
  | { type: 'selectButtonVariant'; button: FixedButton; mission: string; variant: string }
  | { type: 'selectAlternativeVariant'; mission: string; question: string; alternative: string; variant: string }
  | { type: 'pickTask'; mission: string; title: string; kind: PickKind; value: string }
  | { type: 'removePick'; mission: string; title: string }
  | { type: 'autoAssign'; mission: string }
  | { type: 'pauseExecution'; mission: string; pause: boolean }
  | { type: 'seeThinking'; mission: string; title: string }
  | { type: 'showTerminal'; mission: string };

/**
 * The merged recipe list as read from the three recipe files, with the commands of the harnesses the
 * Settings window disabled, or the cause they could not be read.
 */
type RecipeRead = { state: 'read'; recipes: Recipe[]; disabled: Harness[] } | { state: 'failed'; cause: string };

/** The recipe list one mission's page shows, or the cause the recipes could not be read. */
type RecipePart = { state: 'read'; recipes: PageRecipe[] } | { state: 'failed'; cause: string };

/**
 * What every remaining task's assignment is read against beside the two stores in `workspaceState`
 * and the mission's task commits: the default task assignment standing, each harness's enabled
 * state, and each CLI harness's model and effort lists, all read from the per-user variant store
 * file and the recipe files, or the cause they could not be read.
 */
type AssignmentSettings =
  | { state: 'read'; defaultAssignment: Assignment; states: HarnessStates; lists: HarnessLists }
  | { state: 'failed'; cause: string };

/** One remaining task's assignment as a mission page is posted it, with whether the task carries a pick its remove control deletes. */
export type PostedAssignment = TaskAssignment & { carriesPick: boolean };

/**
 * The assignment of each remaining task a mission page's Remaining tasks list shows, in the task
 * list's order, as `taskAssignments` reads it now, with what each row's pick control offers, the
 * enabled CLI harnesses with their lists, and the default standing, which an unassigned row's
 * control stands on; or the cause it could not be read.
 */
export type AssignmentPart =
  | { state: 'read'; tasks: PostedAssignment[]; offer: PickOffer[]; defaultAssignment: Assignment }
  | { state: 'failed'; cause: string };

/**
 * What the last Auto-assign run of a mission gave, as its page draws it above the remaining tasks:
 * how many of the remaining tasks it was handed it took, each task it left as it was with the
 * reason, in the task list's order, and, when it took nothing for its line failing, its result file
 * not being in form, or its run writing none, why; or, for the Auto-assign step of a chain skipped
 * because no guideline stands, the notice saying so, no task taken or left.
 */
export interface PostedOutcome {
  taken: number;
  total: number;
  left: LeftTask[];
  failure?: string;
  skipped?: string;
}

/**
 * What a mission page's Auto-assign button and the notice of its last run draw: whether
 * `task_assignment_guideline.md` stands in the project root, the button drawn disabled while it does
 * not, and what the mission's last Auto-assign run of the extension's session gave, left out while
 * none has run.
 */
export interface AutoAssignPart {
  guideline: boolean;
  outcome?: PostedOutcome;
}

/** One of the nine buttons and rows outside the recipe list, each running the recipe of its fixed name. */
type FixedButton = keyof typeof BUTTON_RECIPES;

/**
 * A fixed-name button on a mission's page, its dropdown's selection remembered per recipe on that
 * mission; the answer-with-alternative buttons, one per alternative, each with a dropdown and a
 * selection of its own, are posted apart.
 */
type PageButton = Exclude<FixedButton, MissionButton | 'answerWithAlternative' | 'capturePrinciples'>;

/** The fixed-name buttons on a mission's page posted once with its mission, by the button. */
const PAGE_BUTTONS: readonly PageButton[] = ['discussQuestion', 'answerQuestion', 'discussTask', 'askMission'];

/**
 * What a fixed-name button runs, as its dropdown, label, and hover text show it: the variants it
 * offers and the one selected, with that variant's lines; or no variant at all,
 * every one it could run having a line on a disabled harness, the button drawn disabled.
 */
export type FixedButtonEntry =
  | {
      state: 'offered';
      /** The selected variant's lines as written, placeholders included. */
      lines: string[];
      /** The variants the button's dropdown offers, at least one, in the recipe's order. */
      variants: PageVariantChoice[];
      /** The index in `variants` of the variant selected, the one the button runs. */
      selected: number;
    }
  | { state: 'disabled'; cause: string };

/** What each fixed-name button runs, by the button; a button whose recipe cannot be read or run is left out. */
type FixedButtons = Partial<Record<FixedButton, FixedButtonEntry>>;

/** What the latest answer posted for a fixed-name button, which its click and its dropdown's selection are checked against. */
export type ButtonPost =
  | { state: 'offered'; recipe: string; lines: string[]; variants: string[]; selected: number }
  | { state: 'disabled'; cause: string }
  | { state: 'refused'; cause: string };

/** What the latest answer posted for each fixed-name button of one page, by the button. */
type ButtonPosts = Partial<Record<FixedButton, ButtonPost>>;

/**
 * What the answer-with-alternative button of one alternative on a question's card runs, as its own
 * dropdown, label, and hover text show it: the question's Short Title, the Alternative Id, and the
 * button's entry, the variant selected the one remembered for that alternative, else the default.
 */
interface AlternativeButtonEntry {
  question: string;
  alternative: string;
  entry: FixedButtonEntry;
}

/**
 * A mission as a window's page draws it: its documents, its diagram, what would stop a run of it,
 * its completed tasks, its remaining tasks' assignments, left out while its task list does not
 * read, its Auto-assign button's state and its last run's outcome, its recipe list, its
 * fixed-name buttons, the titles of the remaining and completed tasks whose rows draw a See
 * thinking button, and the remaining task in flight of its task run, left out while none is.
 */
type PageMission = { path: string; state: string; title: string } & MissionDocuments &
  MissionWorkflow & {
    /** The statement of the directory it holds, the parent of its path (`holdStatement` in `live.ts`). */
    hold: string;
    stops: MissionStops;
    completed: CompletedRead;
    assignments?: AssignmentPart;
    autoAssign: AutoAssignPart;
    recipes: RecipePart;
    buttons: FixedButtons;
    alternativeButtons: AlternativeButtonEntry[];
    thinking: string[];
    inFlight?: TaskInFlight;
  };

/** A message the extension posts to a mission window's page. */
type WindowMessage =
  | {
      type: 'page';
      /**
       * The window's mission with its documents, the step its diagram fills, left out when none is
       * chosen, the count its additional review round carries, left out while there is none, the
       * pane its page opens on, what would stop a run of it, the scope gate's answer and its
       * mission files' uncommitted changes, the recipe list its page shows, the recipes that fit
       * that step, and what its fixed-name buttons run.
       */
      mission: PageMission;
      /** The paths of the missions with a running runner; the page is drawn as running while its mission's is among them. */
      running: string[];
      /** The paths of the missions whose running runner is a task run; the page's Pause execution is enabled while its mission's is among them. */
      taskRuns: string[];
      /** The paths of the missions whose task run has a pause pending; the page shows it while its mission's is among them. */
      pausing: string[];
      /** The note of every mission's running run, the action, variant, and start its status area names. */
      runs: PostedRun[];
      /** What the last run of every mission whose next run has not started did, which its status area reports once no run goes. */
      lastRuns: PostedLastRun[];
      /** The state of the project's Discord bridge, which the title row's connection mark draws; left out while no bridge stands or it has told nothing yet. */
      discord?: GatewayState;
    }
  | {
      /** The failure state, drawn in place of the whole page while the live read fails. */
      type: 'liveFailure';
      cause: string;
    }
  | {
      /** The notice drawn in place of the page while a successful live read does not list the window's mission. */
      type: 'notLive';
      path: string;
    }
  | {
      type: 'running';
      /** The paths of the missions with a running runner, whose pages are drawn as running. */
      missions: string[];
      /** The paths of the missions whose running runner is a task run, whose pages draw Pause execution enabled. */
      taskRuns: string[];
      /** The paths of the missions whose task run has a pause pending, whose pages show it. */
      pausing: string[];
      /** The note of every mission's running run, the action, variant, and start its status area names. */
      runs: PostedRun[];
      /** What the last run of every mission whose next run has not started did, which its status area reports once no run goes. */
      lastRuns: PostedLastRun[];
    }
  | {
      /** A change of the project's Discord bridge's state, which the page draws in its title row's mark in place; left out once no bridge stands. */
      type: 'discord';
      state?: GatewayState;
    };

/**
 * What the latest answer posted to one mission window, its mission's page: the project root, the
 * mission's path, the recipes its page listed, the fixed-name buttons it drew, the Short Titles its
 * question view showed, each with its alternatives' ids, the answer-with-alternative button each
 * of those alternatives drew, by Short Title and Alternative Id, the hashes of the completed
 * tasks' commits its Tasks pane listed, the titles of the remaining tasks whose rows drew a pick
 * control, those of the tasks among them carrying a pick, whose rows drew its remove control,
 * whether its Auto-assign button was drawn enabled, the guideline standing, the session each
 * task whose row drew a See thinking button opens, by the task's title, and the task in flight it
 * posted, none when it posted none.
 */
interface Posted {
  root: string;
  mission: string;
  recipes: PageRecipe[];
  buttons: ButtonPosts;
  questions: Map<string, Set<string>>;
  alternatives: Map<string, Map<string, ButtonPost>>;
  commits: Set<string>;
  pickable: Set<string>;
  carrying: Set<string>;
  autoAssign: boolean;
  thinking: Map<string, ThinkingSource>;
  inFlight?: TaskInFlight;
}

/** One open mission window: its mission's path, its panel, and what the latest answer posted to it, none while it shows no page. */
interface MissionWindow {
  mission: string;
  panel: vscode.WebviewPanel;
  posted?: Posted;
}

/**
 * What the latest successful live read gave: the project root, the live
 * missions in the order printed, each one's documents as last read, what its diagram draws, and what
 * would stop a run of it, and the merged recipes, out of which each page's list is chosen for its step.
 */
interface Current {
  root: string;
  live: LiveMission[];
  documents: Map<string, MissionDocuments>;
  workflows: Map<string, MissionWorkflow>;
  stops: Map<string, MissionStops>;
  /** Each live mission's completed tasks as the bundled missions tool's `tasks <path> --with-body --with-trailers` last printed them. */
  completed: Map<string, CompletedRead>;
  /**
   * Each live mission's `Task-completion:` commits, each title with its committer date, as `git
   * log` last printed them, which a saved pick is read against; undefined where git could not be read.
   */
  completions: Map<string, TaskCompletion[] | undefined>;
  recipes: RecipeRead;
  /** What the remaining tasks' assignments are read against beside the stores and the commits, read with the recipes. */
  settings: AssignmentSettings;
}

/** Every open mission window, by its mission's path. */
const windows = new Map<string, MissionWindow>();
let current: Current | undefined;

/**
 * What each mission's last Auto-assign run gave, by its path, kept in memory for the extension's
 * session from the moment its result was read until the mission's next run's is.
 */
const autoAssignOutcomes = new Map<string, AutoAssignOutcome>();

/** The cause the latest live read failed with, kept while the failure stands so an edit can post it again. */
let failure: string | undefined;

/** The watchers over the mission documents and the git state, and the project root they were created over. */
let watcher: { root: string; disposables: vscode.Disposable[] } | undefined;

/**
 * The debounce gathering the watcher's events into one re-read, created when the session's live
 * read starts and kept until the extension deactivates: undefined until the side-bar view is first
 * resolved or a Gurita command first runs.
 */
let queue: RefreshQueue | undefined;

/** The number of full re-reads started, so only the latest one started posts its answer. */
let reads = 0;

/** The number of the latest full re-read that settled, so a ready message knows whether one is still under way. */
let settled = 0;

/** What is called after every re-read the session's live read keeps, a full one or a burst's. */
const readListeners: (() => void)[] = [];

/** What is called after every change to the variants remembered for the two mission-starting controls. */
const startingListeners: (() => void)[] = [];

/**
 * One run of the two defining rows, New mission's or Define mission's: the paths of the live
 * missions it found when it started, each mission whose window it opened since added, and whether
 * its terminal closed while a full re-read started before the close was still under way.
 */
interface DefiningRun {
  found: Set<string>;
  closing: boolean;
}

/**
 * The defining runs whose terminal is open, or closed while a full re-read started before the close
 * was under way, which the next full re-read kept stands in for: every full re-read the session
 * keeps opens the window of each live mission it lists that one of them did not find.
 */
const definingRuns = new Set<DefiningRun>();

/** What the side-bar view's mission-starting rows and bootstrap offer row last drew, which a row's click runs. */
let drawnOffers: Record<MissionButton, StartingOffer> | undefined;

/**
 * One live mission as the session's live read holds it: its documents and what its workflow draws,
 * its step the running recipe's while a run the extension started goes for it (`drawnWorkflow`).
 */
export interface SessionMission {
  mission: LiveMission;
  documents: MissionDocuments;
  workflow: MissionWorkflow;
  /** What would stop a run of it, as last read, left out while not read. */
  stops?: MissionStops;
}

/** The session's live read: not yet settled, the live missions in the order printed, or the failure's cause. */
export type SessionRead = { state: 'pending' } | { state: 'read'; missions: SessionMission[] } | { state: 'failed'; cause: string };

/** The project root the session's live read last read, undefined while the read is pending or fails. */
export function sessionRoot(): string | undefined {
  return current?.root;
}

/** The session's live read as it stands. */
export function sessionRead(): SessionRead {
  if (current !== undefined) {
    const shown = current;
    return {
      state: 'read',
      missions: shown.live.map((mission) => ({
        mission,
        documents: shown.documents.get(mission.path) as MissionDocuments,
        workflow: drawnWorkflow(shown, mission.path),
        stops: shown.stops.get(mission.path),
      })),
    };
  }
  return failure !== undefined ? { state: 'failed', cause: failure } : { state: 'pending' };
}

/**
 * What the page and the side-bar row of the mission at `mission` draw out of the session's live read
 * `shown`: the workflow its documents and review commits chose, its step replaced, while a run the
 * extension started goes for the mission, by the step the running recipe declares, noted beside the
 * run's terminal (`runningWorkflow`), so the diagram, the recipe list, and the row follow one choice.
 */
function drawnWorkflow(shown: Current, mission: string): MissionWorkflow {
  return runningWorkflow(shown.workflows.get(mission) as MissionWorkflow, runningStage(mission));
}

/**
 * The workflow step the recipe named `recipe` declares by its `Stage:` line in the merged recipe
 * list the session's live read holds, undefined when it declares none, no such recipe is listed,
 * the list did not read, or no read stands: the step a mission's run started as the action
 * `recipe` is noted with beside its terminal (`RunListeners.stage` in `runs.ts`).
 */
export function recipeStage(recipe: string): WorkflowStep | undefined {
  const read = current?.recipes;
  return read?.state === 'read' ? read.recipes.find((each) => each.name === recipe)?.stage : undefined;
}

/** Calls `listener` after every re-read the session's live read keeps, until the returned disposable is disposed. */
export function onSessionRead(listener: () => void): vscode.Disposable {
  readListeners.push(listener);
  return {
    dispose(): void {
      const index = readListeners.indexOf(listener);
      if (index >= 0) {
        readListeners.splice(index, 1);
      }
    },
  };
}

/**
 * Calls `listener` after every change to a variant remembered once per project, for either
 * mission-starting control, made from the side-bar view's QuickPick, or for a finished mission's
 * window's Capture principles button, made from its dropdown, and after every edit in the Settings
 * window, which may change what any of them runs, until the returned disposable is disposed.
 */
export function onStartingSelection(listener: () => void): vscode.Disposable {
  startingListeners.push(listener);
  return {
    dispose(): void {
      const index = startingListeners.indexOf(listener);
      if (index >= 0) {
        startingListeners.splice(index, 1);
      }
    },
  };
}

/** Tells every listener that what a mission-starting control or the Capture principles button runs may have changed. */
function startingChanged(): void {
  for (const listener of [...startingListeners]) {
    listener();
  }
}

/** Tells every listener that the session's live read kept a re-read. */
function readKept(): void {
  for (const listener of [...readListeners]) {
    listener();
  }
}

/**
 * Starts the session's live read when nothing has started it yet, as the side-bar view's first
 * resolution does; a read already started is left as it stands.
 */
export function startLiveRead(context: vscode.ExtensionContext): void {
  startSession(context);
}

/** Whether the session's live read has been started and not yet released. */
export function liveReadStarted(): boolean {
  return queue !== undefined;
}

/**
 * Re-reads everything the session's live read holds, starting the session when no command has
 * started it yet: the live missions, every mission's documents, and the recipes, the side-bar tree
 * redrawn from the fresh parse as every kept re-read redraws it, and the fresh parse posted to
 * every mission window while it is shown. A hidden window draws it from its next ready message. The
 * refresh command and the side-bar view's Refresh title-bar action both run it.
 */
export function refreshMissions(context: vscode.ExtensionContext): void {
  if (startSession(context)) {
    return;
  }
  void answer(context);
}

/**
 * Starts the session's live read when no Gurita command has started it yet, and tells whether it
 * did: the debounce the watcher's events go through and the first full read, both kept until the
 * extension deactivates, when the read and the watcher are released.
 */
function startSession(context: vscode.ExtensionContext): boolean {
  if (queue !== undefined) {
    return false;
  }
  queue = new RefreshQueue((batch) => void flushEvents(context, batch));
  context.subscriptions.push({ dispose: endSession });
  void answer(context);
  return true;
}

/** Releases the session's live read and its watcher, as the extension deactivates. */
function endSession(): void {
  queue?.dispose();
  queue = undefined;
  unwatch();
  current = undefined;
  failure = undefined;
  autoAssignOutcomes.clear();
  clearInterval(thinkingTimer);
  thinkingTimer = undefined;
  for (const each of windows.values()) {
    each.posted = undefined;
  }
}

/**
 * Posts the paths of the missions with a running runner to every open mission window, so the page
 * of a mission among them is drawn as running, with those of the missions whose run is a task run
 * and those whose task run has a pause pending, so its Pause execution button follows, and the note
 * of each running run, which the page's status area names (`runNotes`). A hidden
 * window holds no page, and the next redraw, answering the ready message its page posts when shown
 * again, carries them instead.
 */
export function postRunning(): void {
  const missions = runningMissions();
  const taskRuns = taskRunMissions();
  const pausing = pausingMissions();
  const runs = runNotes();
  const lastRuns = lastRunReports();
  for (const each of windows.values()) {
    void post(each.panel, { type: 'running', missions, taskRuns, pausing, runs, lastRuns });
  }
  watchThinking();
  for (const listener of [...runningListeners]) {
    listener();
  }
}

/** What is called each time the running missions are posted afresh: a run's start or end, and a pause requested or withdrawn. */
const runningListeners: (() => void)[] = [];

/**
 * Calls `listener` each time the running missions are posted afresh (`postRunning`), at a run's
 * start and end and at a pause requested or withdrawn, from the page or from Discord, whether or not
 * a window is open; Discord's status messages are redrawn from it. Disposing removes it.
 */
export function onRunningPosted(listener: () => void): vscode.Disposable {
  runningListeners.push(listener);
  return {
    dispose(): void {
      const index = runningListeners.indexOf(listener);
      if (index >= 0) {
        runningListeners.splice(index, 1);
      }
    },
  };
}

/**
 * Posts the state of the project's Discord bridge to every open mission window the moment the
 * bridge's events change it (`onBridgeState` in `discordBridge.ts`), never waiting for a re-read,
 * so each page redraws its title row's connection mark in place and nothing else. A hidden window
 * holds no page, and the page message answering the ready message it posts when shown again
 * carries the state instead.
 */
export function postDiscord(state: GatewayState | undefined): void {
  for (const each of windows.values()) {
    void post(each.panel, state === undefined ? { type: 'discord' } : { type: 'discord', state });
  }
}

onBridgeState(postDiscord);

/**
 * Posts every shown mission window its answer afresh from the session's live read, reading nothing,
 * as a run's start, its end, and its terminal's close do: the page of a mission whose run started fills the
 * block the running recipe declares and lists that step's recipes at once, and the page of one whose
 * run ended goes back to the step its documents and review commits chose. A hidden window draws it
 * from its next ready message.
 */
export function postPages(context: vscode.ExtensionContext): void {
  for (const each of shownWindows()) {
    void postAnswer(context, each);
  }
}

/** The scope of the mission at `mission`, the directory holding its own directory, `.` for one standing at the root. */
function missionScope(mission: string): string {
  const parts = mission.replace(/\/+$/, '').split('/');
  return parts.length > 1 ? parts.slice(0, -1).join('/') : '.';
}

/**
 * The editor-tab title of each live mission in `live`, by its path: the mission's title alone, and
 * while another live mission carries the same title, that title followed by the separator and the
 * mission's scope, on every colliding tab.
 */
function tabTitles(live: readonly LiveMission[]): Map<string, string> {
  const counts = new Map<string, number>();
  for (const mission of live) {
    counts.set(mission.title, (counts.get(mission.title) ?? 0) + 1);
  }
  return new Map(
    live.map((mission) => [
      mission.path,
      (counts.get(mission.title) ?? 0) > 1 ? `${mission.title}${TAB_SCOPE_SEPARATOR}${missionScope(mission.path)}` : mission.title,
    ]),
  );
}

/**
 * Re-titles the editor tab of every open mission window, shown or hidden, from the live missions
 * `live` a successful read gave, as `tabTitles` titles them; a window whose mission the read does not
 * list keeps the title it has.
 */
function retitleWindows(live: readonly LiveMission[]): void {
  const titles = tabTitles(live);
  for (const each of windows.values()) {
    const title = titles.get(each.mission);
    if (title !== undefined && each.panel.title !== title) {
      each.panel.title = title;
    }
  }
}

/**
 * Opens the window of the mission at `mission`, or reveals it when one is already open, starting the
 * session's live read when nothing has started it yet: a webview panel of its own in the active
 * editor column, its tab titled as `tabTitles` titles the mission from the session's read, else with
 * its path, and carrying the one fixed mission codicon, beside every other mission's window. Every
 * successful live read re-titles the open windows' tabs. A window created afresh is the active editor at once, and
 * any window becoming the active editor later raises a view-state change, so each brings the
 * mission's run terminal forward, without taking the focus, while that run is going; a reveal of
 * the window already active changes nothing.
 */
export function openMissionWindow(context: vscode.ExtensionContext, mission: string): void {
  startSession(context);
  const open = windows.get(mission);
  if (open !== undefined) {
    open.panel.reveal();
    return;
  }
  const title = windowTitle(mission);
  const created = vscode.window.createWebviewPanel(MISSION_VIEW_TYPE, title, vscode.ViewColumn.Active, webviewOptions(context));
  hookMissionWindow(context, mission, created, title);
  showRunTerminal(mission);
}

/**
 * The options every mission window's, the Settings window's, and the input panel's webview takes: scripts enabled and
 * only the output directory of the page scripts loadable.
 */
export function webviewOptions(context: vscode.ExtensionContext): vscode.WebviewOptions {
  return { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'out', 'webview')] };
}

/** The editor-tab title of the window of the mission at `mission`, as `tabTitles` titles it from the session's read, else its path. */
function windowTitle(mission: string): string {
  return (current !== undefined ? tabTitles(current.live).get(mission) : undefined) ?? mission;
}

/**
 * The path of the mission a mission window's saved webview state names, the state its page saved
 * with `setState`, or undefined when the state is missing or cannot be read: not an object, or its
 * mission not a path ending in a slash.
 */
function savedMission(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null) {
    return undefined;
  }
  const mission = (state as { mission?: unknown }).mission;
  return typeof mission === 'string' && mission.length > 1 && mission.endsWith('/') ? mission : undefined;
}

/**
 * Registers the serializer that restores the mission windows open before a restart or a window
 * reload, each in the editor group and tab position it held, as the editor hands it over when it is
 * first shown. A restored window whose saved state is missing or cannot be read, or that is first
 * shown while a window for the same mission is already open, is closed; any other is taken over as
 * a window opened afresh is, its page shell set again with its mission's path, so its page's saved
 * state comes back with it, and its restore starts the session's live read as the side-bar view's
 * first resolution does, the page drawn from that read for its path.
 */
export function registerMissionWindows(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.window.registerWebviewPanelSerializer(MISSION_VIEW_TYPE, {
      deserializeWebviewPanel: async (panel: vscode.WebviewPanel, state: unknown) => restoreMissionWindow(context, panel, state),
    }),
  );
}

/** Restores the mission window `panel` from its saved webview state `state`, as `registerMissionWindows` describes. */
function restoreMissionWindow(context: vscode.ExtensionContext, panel: vscode.WebviewPanel, state: unknown): void {
  const mission = savedMission(state);
  if (mission === undefined || windows.has(mission)) {
    panel.dispose();
    return;
  }
  startSession(context);
  panel.webview.options = webviewOptions(context);
  if (current !== undefined) {
    panel.title = windowTitle(mission);
  }
  hookMissionWindow(context, mission, panel, panel.title);
}

/**
 * Takes the panel `created` over as the window of the mission at `mission`: its tab's codicon, its
 * page shell titled `title` and carrying the mission's path, and its listeners, the page's
 * messages, its view-state changes, and its disposal.
 */
function hookMissionWindow(context: vscode.ExtensionContext, mission: string, created: vscode.WebviewPanel, title: string): void {
  const scripts = vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
  // A codicon as a webview panel's icon is typed from VS Code 1.108 on, above the engine floor; a
  // host below it reads no image from the ThemeIcon and draws the tab with no icon.
  (created as { iconPath?: vscode.IconPath }).iconPath = new vscode.ThemeIcon(MISSION_WINDOW_ICON);
  const win: MissionWindow = { mission, panel: created };
  windows.set(mission, win);
  created.webview.html = pageShell(created.webview, [vscode.Uri.joinPath(scripts, 'text.js'), vscode.Uri.joinPath(scripts, 'page.js')], title, mission);
  created.webview.onDidReceiveMessage(
    (message: PageMessage) => {
      if (windows.get(mission) !== win) {
        return;
      }
      if (message?.type === 'ready') {
        if (settled === reads) {
          void postWindow(context, win);
        }
      } else if (message?.type === 'runRecipe') {
        runRecipe(context, win, message.mission, message.recipe, message.variant);
      } else if (message?.type === 'selectVariant') {
        void selectVariant(context, win, message.mission, message.recipe, message.variant);
      } else if (message?.type === 'questionButton') {
        void runQuestionButton(context, win, message.button, message.mission, message.question, message.variant);
      } else if (message?.type === 'alternativeButton') {
        runAlternativeButton(context, win, message.mission, message.question, message.alternative, message.variant);
      } else if (message?.type === 'taskButton') {
        void runMissionAction(context, win, 'discussTask', message.mission, message.variant);
      } else if (message?.type === 'askButton') {
        void runMissionAction(context, win, 'askMission', message.mission, message.variant);
      } else if (message?.type === 'openCommit') {
        openPostedCommit(win, message.mission, message.hash);
      } else if (message?.type === 'selectButtonVariant') {
        void selectButtonVariant(context, win, message.button, message.mission, message.variant);
      } else if (message?.type === 'selectAlternativeVariant') {
        void selectAlternativeVariant(context, win, message.mission, message.question, message.alternative, message.variant);
      } else if (message?.type === 'pickTask') {
        void pickTask(context, win, message.mission, message.title, message.kind, message.value);
      } else if (message?.type === 'removePick') {
        void removePick(context, win, message.mission, message.title);
      } else if (message?.type === 'autoAssign') {
        runAutoAssign(context, win, message.mission);
      } else if (message?.type === 'pauseExecution') {
        pauseExecution(win, message.mission, message.pause);
      } else if (message?.type === 'seeThinking') {
        openPostedThinking(context, win, message.mission, message.title);
      } else if (message?.type === 'showTerminal') {
        showPostedTerminal(win, message.mission);
      }
    },
    undefined,
    context.subscriptions,
  );
  created.onDidChangeViewState(
    (event) => {
      if (windows.get(mission) === win && event.webviewPanel.active) {
        showRunTerminal(mission);
      }
    },
    undefined,
    context.subscriptions,
  );
  created.onDidDispose(
    () => {
      if (windows.get(mission) === win) {
        windows.delete(mission);
      }
    },
    undefined,
    context.subscriptions,
  );
}

/**
 * What a mission run's end notification reads of the mission windows and opens (`RunEndNotice` in
 * `runs.ts`): the title of the live mission at a path as the session's latest successful live read
 * printed it, none where that read lists no live mission there or no read succeeded; whether that
 * mission's window is open and the active editor; and the opening or reveal of its window
 * (`openMissionWindow`).
 */
export function runEndNotice(context: vscode.ExtensionContext): RunEndNotice {
  return {
    title: (mission) => current?.live.find((each) => each.path === mission)?.title,
    active: (mission) => windows.get(mission)?.panel.active === true,
    open: (mission) => openMissionWindow(context, mission),
  };
}

/** The paths of the missions whose window is open, in the order the windows were opened. */
export function openMissionWindows(): string[] {
  return [...windows.keys()];
}

/**
 * Watches the mission documents under the project root `root`, and its git state beside them,
 * replacing the watchers created over another root. Each event is handed to the debounce as the
 * effect it asks for.
 */
function watch(root: string): void {
  if (watcher?.root === root) {
    return;
  }
  unwatch();
  const created = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(root), WATCHED_PATTERN));
  const event = (kind: FileEventKind) => (uri: vscode.Uri) => {
    const effect = eventEffect(root, uri.fsPath, kind);
    if (effect !== undefined) {
      queue?.add(effect);
    }
  };
  const own = {
    root,
    disposables: [
      created.onDidCreate(event('created')),
      created.onDidChange(event('changed')),
      created.onDidDelete(event('deleted')),
      created,
    ],
  };
  watcher = own;
  void watchGit(own);
}

/**
 * Watches the git state of the project root `own.root` beside its mission documents: the files that
 * move `HEAD` in the git directory, and a linked worktree's branch refs in the common directory, as
 * `git rev-parse` resolves them. Each event asks for the full re-read Refresh makes, through the same
 * debounce. Nothing is watched when the directories cannot be read or the watch was replaced
 * meanwhile, Refresh staying the fallback.
 */
async function watchGit(own: { root: string; disposables: vscode.Disposable[] }): Promise<void> {
  const directories = await gitDirectories(own.root);
  if (watcher !== own || 'cause' in directories) {
    return;
  }
  for (const each of gitWatches(directories.gitDir, directories.commonDir)) {
    const created = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(each.base), each.pattern));
    const event = (uri: vscode.Uri) => {
      const effect = gitEventEffect(each.base, uri.fsPath);
      if (effect !== undefined) {
        queue?.add(effect);
      }
    };
    own.disposables.push(created.onDidCreate(event), created.onDidChange(event), created.onDidDelete(event), created);
  }
}

function unwatch(): void {
  for (const disposable of watcher?.disposables ?? []) {
    disposable.dispose();
  }
  watcher = undefined;
}

/**
 * What the page of the live mission `mission` draws from its documents `documents` as read and the
 * review and starting-state commits git holds for it: its diagram's step and count, the pane it
 * opens on, and whether its first run is made.
 */
function readWorkflow(root: string, mission: LiveMission, documents: MissionDocuments): Promise<MissionWorkflow> {
  return missionWorkflow(
    mission.state,
    documents.facts,
    () => reviewCount(root, mission.path),
    () => startingStateCommitted(root, mission.path),
  );
}

/**
 * What would stop a run of the live mission `mission` in the project at `root`: the scope gate the
 * bundled missions tool answers and the uncommitted changes git shows in its mission files.
 */
function readStops(context: vscode.ExtensionContext, root: string, mission: LiveMission): Promise<MissionStops> {
  return readMissionStops(root, context.asAbsolutePath('bundled/missions.py'), mission.path);
}

/**
 * The completed tasks of the live mission `mission` in the project at `root`, each with its
 * verified bar and the time its commit records, as the bundled missions tool's
 * `tasks <path> --with-body --with-trailers` prints them.
 */
function readCompleted(context: vscode.ExtensionContext, root: string, mission: LiveMission): Promise<CompletedRead> {
  return readCompletedTasks(root, context.asAbsolutePath('bundled/missions.py'), mission.path);
}

/**
 * The `Task-completion:` commits that changed the directory of the live mission `mission` in the
 * project at `root`, each title with its committer date, as `readTaskCompletions` reads them from
 * git, which its saved picks are read against; undefined when git could not be read.
 */
function readCompletions(root: string, mission: LiveMission): Promise<TaskCompletion[] | undefined> {
  return readTaskCompletions(root, mission.path);
}

/**
 * Acts on one debounced burst of the watcher's events, whatever is visible: a burst that moves the
 * live list re-reads everything; any other re-reads in process the documents of each live mission
 * it touched, chooses what its diagram draws, and with it the recipes its page lists, and its
 * default pane afresh, reads what would stop a run of it, its completed tasks, and its task commits afresh, keeps it in the session's live
 * read, and posts the fresh parse to the window of each mission it touched while that window is shown.
 */
async function flushEvents(context: vscode.ExtensionContext, batch: RefreshBatch): Promise<void> {
  if (queue === undefined) {
    return;
  }
  if (batch.live || current === undefined) {
    void answer(context);
    return;
  }
  const shown = current;
  const sequence = reads;
  const touched = shown.live.filter((mission) => batch.missions.includes(mission.path) && shown.documents.has(mission.path));
  if (touched.length === 0) {
    return;
  }
  const read = touched.map((mission) => ({ mission, documents: readMissionDocuments(shown.root, mission.path) }));
  const [workflows, stops, completed, completions] = await Promise.all([
    Promise.all(read.map(({ mission, documents }) => readWorkflow(shown.root, mission, documents))),
    Promise.all(read.map(({ mission }) => readStops(context, shown.root, mission))),
    Promise.all(read.map(({ mission }) => readCompleted(context, shown.root, mission))),
    Promise.all(read.map(({ mission }) => readCompletions(shown.root, mission))),
  ]);
  if (sequence !== reads || current !== shown) {
    return;
  }
  read.forEach(({ mission, documents }, index) => {
    shown.documents.set(mission.path, documents);
    shown.workflows.set(mission.path, workflows[index]);
    shown.stops.set(mission.path, stops[index]);
    shown.completed.set(mission.path, completed[index]);
    shown.completions.set(mission.path, completions[index]);
  });
  readKept();
  const paths = new Set(touched.map((mission) => mission.path));
  await Promise.all(shownWindows().filter((each) => paths.has(each.mission)).map((each) => post(each.panel, publish(context, shown, each))));
}

/** The open mission windows that are shown; a hidden window's page holds nothing to post to. */
function shownWindows(): MissionWindow[] {
  return [...windows.values()].filter((each) => each.panel.visible);
}

/**
 * Reads the shipped recipe file, the project's recipe file, and the person's own recipe file into
 * the merged recipe list, the per-user variant store laid over it, the project's file read in the
 * project root `root`.
 */
function readAllRecipes(context: vscode.ExtensionContext, root = sessionRoot()): Recipe[] {
  const files = recipeFiles(context, root);
  return readRecipes(files.shipped, files.own, files.store, files.project);
}

/** The recipe files the extension reads and the per-user variant store file. */
export interface RecipeFiles {
  shipped: string;
  own: string;
  store: string;
  /** The project's recipe file, left out while no project root is known. */
  project?: string;
}

/**
 * The shipped recipe file, the person's own recipe file, the per-user variant store file, and the
 * project's recipe file, `gurita_recipes.md` directly in the project root `root`, by default the
 * one the session's live read last read through `projectRoot`, left out while none is known.
 */
export function recipeFiles(context: vscode.ExtensionContext, root = sessionRoot()): RecipeFiles {
  const setting = vscode.workspace.getConfiguration('gurita').get<string>('ownRecipesFile');
  const home = os.homedir();
  return {
    shipped: context.asAbsolutePath('bundled/shipped_recipes.md'),
    own: ownRecipesFile(setting, home),
    store: variantStoreFile(home),
    ...(root === undefined ? {} : { project: projectRecipesFile(root) }),
  };
}

/**
 * Whether Claude Desktop is offered in this window, by the fixed rule `desktopOffered` reads from
 * it: the extension host on macOS, `process.platform` being `darwin`, in a local window, with no
 * `vscode.env.remoteName`. Nothing of the application is probed.
 */
export function desktopOfferedHere(): boolean {
  return desktopOffered(process.platform, vscode.env.remoteName);
}

/**
 * The commands of the harnesses the Settings window disabled, read afresh from the variant store
 * file, with Claude Desktop's beside them in a window it is not offered in (`desktopOfferedHere`),
 * so no variant whose line opens with `claude-desktop` is listed or selectable there.
 */
function readDisabled(): Harness[] {
  return disabledCommands(readHarnessStates(variantStoreFile(os.homedir())), desktopOfferedHere());
}

/**
 * Reads the shipped recipe file, the project's recipe file in the project root `root`, and the
 * person's own recipe file into the merged list, with the harnesses the Settings window disabled,
 * or the cause they could not be read.
 */
function readRecipeList(context: vscode.ExtensionContext, root = sessionRoot()): RecipeRead {
  try {
    return { state: 'read', recipes: readAllRecipes(context, root), disabled: readDisabled() };
  } catch (error) {
    return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * What the remaining tasks' assignments are read against beside the two stores and the task
 * commits, read afresh: the default task assignment standing in the variant store file, the
 * person's own or the shipped one, each harness's enabled state there, and each CLI harness's
 * lists, the shipped lists merged with the values the recipe files carry, the project's in the
 * project root `root` among them, the overlay laid over them; or the cause they could not be read.
 */
function readAssignmentSettings(context: vscode.ExtensionContext, root = sessionRoot()): AssignmentSettings {
  try {
    const files = recipeFiles(context, root);
    return {
      state: 'read',
      defaultAssignment: readDefaultAssignment(files.store).assignment,
      states: readHarnessStates(files.store),
      lists: readHarnessLists(files.shipped, files.own, files.store, files.project),
    };
  } catch (error) {
    return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * What the remaining tasks' assignments are read against: the saved picks and the kept auto-assign
 * results the project's `workspaceState` holds as it stands, the default, the harnesses' states,
 * and their lists `settings` holds, and the mission's task commits `completions`, none when git
 * could not be read, so every pick stays applying.
 */
function assignmentFacts(
  context: vscode.ExtensionContext,
  settings: Extract<AssignmentSettings, { state: 'read' }>,
  completions: readonly TaskCompletion[] | undefined,
): AssignmentFacts {
  return {
    picks: storedSavedPicks(context.workspaceState),
    results: storedKeptResults(context.workspaceState),
    defaultAssignment: settings.defaultAssignment,
    states: settings.states,
    lists: settings.lists,
    completions: completions ?? [],
  };
}

/**
 * The assignment of each remaining task of the mission at `mission`, whose task part is `tasks`, as
 * `taskAssignments` reads it now against `assignmentFacts`, each with whether the task carries a
 * pick, beside what each row's pick control offers, the enabled CLI harnesses with their lists, and
 * the default standing. A task list that does not read gets none, its notice standing in its
 * place, and settings that could not be read are posted as the cause.
 */
function missionAssignments(
  context: vscode.ExtensionContext,
  mission: string,
  tasks: TaskPart,
  settings: AssignmentSettings,
  completions: readonly TaskCompletion[] | undefined,
): AssignmentPart | undefined {
  if (tasks.state !== 'read') {
    return undefined;
  }
  if (settings.state === 'failed') {
    return { state: 'failed', cause: settings.cause };
  }
  const facts = assignmentFacts(context, settings, completions);
  return {
    state: 'read',
    tasks: taskAssignments(mission, tasks.remaining, facts).map((each) => ({
      ...each,
      carriesPick: carriesPick(facts.picks, mission, each.title, facts.completions),
    })),
    offer: pickOffer(settings.states, settings.lists),
    defaultAssignment: { ...settings.defaultAssignment },
  };
}

/** The page's assignments part `assignments`, as one field to spread into the page, none when there is none. */
function withAssignments(assignments: AssignmentPart | undefined): { assignments?: AssignmentPart } {
  return assignments === undefined ? {} : { assignments };
}

/**
 * The recipe list the page of a mission whose diagram fills `step` shows, out of the merged list
 * `read`: the recipes `stageRecipes` keeps for that step, `questionsOpen` whether any question of
 * the mission is open and `firstRunMade` whether a `Starting-state:` commit stands for it, every
 * recipe when `step` is undefined, as `pageRecipes` lists them for a page holding its mission's path, each recipe's dropdown on the
 * variant `remembered` names for it, every variant with a line on a disabled harness left out, and
 * the one entry `markPrimary` picks for `step` marked primary. A failed read is posted to the page
 * as it stands.
 */
function missionRecipes(
  read: RecipeRead,
  step: WorkflowStep | undefined,
  questionsOpen: boolean,
  firstRunMade: boolean,
  remembered: ReadonlyMap<string, string>,
): RecipePart {
  if (read.state === 'failed') {
    return read;
  }
  const listed = stageRecipes(read.recipes, step, questionsOpen, firstRunMade);
  return { state: 'read', recipes: markPrimary(pageRecipes(listed, PAGE_PLACEHOLDERS, remembered, read.disabled), listed, step) };
}

/** The dropdown selections the project's `workspaceState` remembers, by mission path and recipe name. */
function storedSelections(context: vscode.ExtensionContext): Selections {
  return readSelections(context.workspaceState.get(SELECTIONS_KEY));
}

/**
 * The selections remembered for the live missions `live`, every remembered variant its recipe in
 * the merged list `read` no longer carries dropped from `workspaceState`, so its button falls back
 * to the recipe's current default. A failed read drops nothing.
 */
function liveSelections(context: vscode.ExtensionContext, live: readonly LiveMission[], read: RecipeRead): Selections {
  let selections = storedSelections(context);
  if (read.state === 'failed') {
    return selections;
  }
  let changed = false;
  for (const mission of live) {
    const kept = dropStaleSelections(selections, mission.path, read.recipes);
    if (kept !== undefined) {
      selections = kept;
      changed = true;
    }
  }
  if (changed) {
    void context.workspaceState.update(SELECTIONS_KEY, selections);
  }
  return selections;
}

/**
 * Re-reads everything the session's live read holds, the live missions, every mission's
 * documents, what would stop a run of it, its completed tasks, and its task commits, and the recipes
 * and what the remaining tasks' assignments are read against, keeps the fresh parse, or the failure state the live read gives, and
 * posts it to every mission window while it is shown, each its own mission's page, the notice that
 * its mission is no longer live, or the failure state. Only the latest re-read started keeps and
 * posts its answer, opening first the window of each live mission a defining run waiting when it
 * started did not find.
 */
async function answer(context: vscode.ExtensionContext): Promise<void> {
  const sequence = ++reads;
  const defining = [...definingRuns];
  let defined: string[] = [];
  try {
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const read: LiveRead = await readLive(folder, context.asAbsolutePath('bundled/missions.py'));
    if (sequence !== reads || queue === undefined) {
      return;
    }
    if (read.state === 'read') {
      const documents = new Map(read.missions.map((mission) => [mission.path, readMissionDocuments(read.root, mission.path)]));
      const [workflows, stops, completed, completions] = await Promise.all([
        Promise.all(read.missions.map((mission) => readWorkflow(read.root, mission, documents.get(mission.path) as MissionDocuments))),
        Promise.all(read.missions.map((mission) => readStops(context, read.root, mission))),
        Promise.all(read.missions.map((mission) => readCompleted(context, read.root, mission))),
        Promise.all(read.missions.map((mission) => readCompletions(read.root, mission))),
      ]);
      if (sequence !== reads || queue === undefined) {
        return;
      }
      defined = definedMissions(read.missions, defining.filter((run) => definingRuns.has(run)));
      dropClosedDefiningRuns();
      watch(read.root);
      current = {
        root: read.root,
        live: read.missions,
        documents,
        workflows: new Map(read.missions.map((mission, index) => [mission.path, workflows[index]])),
        stops: new Map(read.missions.map((mission, index) => [mission.path, stops[index]])),
        completed: new Map(read.missions.map((mission, index) => [mission.path, completed[index]])),
        completions: new Map(read.missions.map((mission, index) => [mission.path, completions[index]])),
        recipes: readRecipeList(context, read.root),
        settings: readAssignmentSettings(context, read.root),
      };
      failure = undefined;
      retitleWindows(read.missions);
    } else {
      dropClosedDefiningRuns();
      current = undefined;
      failure = read.cause;
    }
    settled = sequence;
    readKept();
    for (const mission of defined) {
      openMissionWindow(context, mission);
    }
    await Promise.all(shownWindows().map((each) => postAnswer(context, each)));
  } finally {
    if (sequence === reads) {
      settled = sequence;
    }
  }
}

/**
 * The paths of the live missions `live` that one of the defining runs `runs` did not find, each
 * listed once in the order printed and added to what every such run found, so each mission's window
 * opens once: none when no defining run is waiting or none of them made a mission.
 */
function definedMissions(live: readonly LiveMission[], runs: readonly DefiningRun[]): string[] {
  const defined = live.map((mission) => mission.path).filter((path) => runs.some((run) => !run.found.has(path)));
  for (const run of runs) {
    for (const path of defined) {
      run.found.add(path);
    }
  }
  return defined;
}

/** Drops every defining run whose terminal closed, once the full re-read that stood in for its last has settled. */
function dropClosedDefiningRuns(): void {
  for (const run of [...definingRuns]) {
    if (run.closing) {
      definingRuns.delete(run);
    }
  }
}

/**
 * Ends the defining run `run` at its terminal's close: dropped at once when no full re-read is under
 * way, and otherwise kept for the next full re-read the session keeps, which stands in for the one
 * started while the terminal was open.
 */
function closeDefiningRun(run: DefiningRun): void {
  if (reads === settled) {
    definingRuns.delete(run);
  } else {
    run.closing = true;
  }
}

/**
 * The selections of the two mission-starting rows the project's `workspaceState`
 * remembers, by recipe name, every remembered variant its recipe in the merged list `read` no
 * longer carries dropped from it. A failed read drops nothing.
 */
function projectSelections(context: vscode.ExtensionContext, read: RecipeRead): ProjectSelections {
  const selections = readProjectSelections(context.workspaceState.get(PROJECT_SELECTIONS_KEY));
  if (read.state === 'failed') {
    return selections;
  }
  const kept = dropStaleProjectSelections(selections, read.recipes);
  if (kept === undefined) {
    return selections;
  }
  void context.workspaceState.update(PROJECT_SELECTIONS_KEY, kept);
  return kept;
}

/**
 * The message answering the mission window `win` from the session's live read as it stands, noting
 * what it posts as what the latest answer posted to that window: its mission's page when the latest
 * read lists the mission, the notice that it is no longer live when the read does not, and the
 * failure state while the read fails; none while the first read has not settled.
 */
function windowMessage(context: vscode.ExtensionContext, win: MissionWindow): WindowMessage | undefined {
  if (current !== undefined) {
    return publish(context, current, win);
  }
  win.posted = undefined;
  return failure !== undefined ? { type: 'liveFailure', cause: failure } : undefined;
}

/** Posts to the mission window `win` its answer from the session's live read as it stands, as `windowMessage` gives it. */
async function postAnswer(context: vscode.ExtensionContext, win: MissionWindow): Promise<void> {
  const message = windowMessage(context, win);
  if (message !== undefined) {
    await post(win.panel, message);
  }
}

/**
 * Re-reads, into the session's live read, the recipes and what the remaining tasks' assignments
 * are read against, when a successful read stands.
 */
function rereadSettings(context: vscode.ExtensionContext): void {
  if (current !== undefined) {
    current.recipes = readRecipeList(context);
    current.settings = readAssignmentSettings(context);
  }
}

/**
 * Posts the mission window `win` its answer again from the session's live read, the recipes and
 * what the remaining tasks' assignments are read against re-read, in answer to a ready message and
 * after a change to a remembered selection, so the recipe list's dropdowns and the fixed-name
 * buttons' labels show it at once.
 */
async function postWindow(context: vscode.ExtensionContext, win: MissionWindow): Promise<void> {
  if (windows.get(win.mission) !== win) {
    return;
  }
  rereadSettings(context);
  await postAnswer(context, win);
}

/**
 * Tells every surface drawn from the recipes that an edit in the Settings window changed them: the
 * side-bar view's two mission-starting rows are redrawn, their recipes read afresh, and every
 * mission window is posted its answer again while it is shown, the recipes, the harnesses' states
 * and lists, and the default re-read once for them all, so its Remaining tasks list's assignments
 * follow a harness enabled or disabled at once. A hidden window draws it from its next ready message.
 */
export async function recipesChanged(context: vscode.ExtensionContext): Promise<void> {
  startingChanged();
  rereadSettings(context);
  await Promise.all(shownWindows().map((each) => postAnswer(context, each)));
}

/**
 * Tells every mission window that what its Remaining tasks list's assignments are read against may
 * have changed: a saved pick or a kept auto-assign result written to or removed from the project's
 * `workspaceState`, or the default task assignment or a model or effort list changed in the
 * Settings window. The recipes, the default, the harnesses' states, and their lists are read
 * afresh, and every mission window is posted its answer again while it is shown, its picks and
 * results read from `workspaceState` as it stands; a hidden window draws it from its next ready
 * message. Every writer of a pick or a kept result calls it once its write has settled.
 */
export async function assignmentsChanged(context: vscode.ExtensionContext): Promise<void> {
  rereadSettings(context);
  await Promise.all(shownWindows().map((each) => postAnswer(context, each)));
}

/**
 * What the fixed-name button `key` runs, out of the merged list `read`, as `buttonRecipe` offers
 * it, `remembered` the variant name its dropdown's selection remembers: the variants its dropdown
 * offers, every variant with a line on a disabled harness left out, and the one selected, with its
 * lines; or no variant, every one it could run left out, the button drawn disabled. A button whose
 * recipe cannot be read or run gets no entry and shows its name alone. Beside the entry posted,
 * what the button's click and dropdown are checked against, a refused one with its cause.
 */
function fixedButton(read: RecipeRead, key: FixedButton, remembered: string | undefined): { entry?: FixedButtonEntry; post: ButtonPost } {
  const name = BUTTON_RECIPES[key];
  if (read.state === 'failed') {
    return { post: { state: 'refused', cause: `The actions could not be read: ${read.cause}` } };
  }
  const found = buttonRecipe(read.recipes, name, BUTTON_PLACEHOLDERS[key], remembered, read.disabled);
  if (found.state === 'found') {
    const lines = [...found.variant.lines];
    return {
      entry: {
        state: 'offered',
        lines,
        variants: found.variants.map(variantChoice),
        selected: found.selected,
      },
      post: { state: 'offered', recipe: found.recipe.name, lines, variants: found.variants.map((variant) => variant.name), selected: found.selected },
    };
  }
  if (found.state === 'disabled') {
    return { entry: { state: 'disabled', cause: found.cause }, post: { state: 'disabled', cause: found.cause } };
  }
  return { post: { state: 'refused', cause: found.cause } };
}

/**
 * What each of the fixed-name buttons `keys` runs, as `fixedButton` gives it, the variant name
 * `remembered` holds for each recipe the dropdown selection remembered for it, a button whose
 * recipe cannot be read or run left out of the entries; beside them, what each button's click and
 * dropdown are checked against.
 */
function fixedButtons(
  read: RecipeRead,
  keys: readonly FixedButton[],
  remembered: ReadonlyMap<string, string>,
): { entries: FixedButtons; posts: ButtonPosts } {
  const entries: FixedButtons = {};
  const posts: ButtonPosts = {};
  for (const key of keys) {
    const { entry, post } = fixedButton(read, key, remembered.get(BUTTON_RECIPES[key]));
    if (entry !== undefined) {
      entries[key] = entry;
    }
    posts[key] = post;
  }
  return { entries, posts };
}

/** The answer-with-alternative selections the project's `workspaceState` remembers, by mission path, Short Title, and Alternative Id. */
function storedAlternativeSelections(context: vscode.ExtensionContext): AlternativeSelections {
  return readAlternativeSelections(context.workspaceState.get(ALTERNATIVE_SELECTIONS_KEY));
}

/**
 * The answer-with-alternative selections, every remembered variant the recipe those buttons run,
 * in the merged list `read`, no longer carries dropped from `workspaceState`, so its button falls
 * back to the recipe's current default. A failed read drops nothing.
 */
function liveAlternativeSelections(context: vscode.ExtensionContext, read: RecipeRead): AlternativeSelections {
  const selections = storedAlternativeSelections(context);
  if (read.state === 'failed') {
    return selections;
  }
  const kept = dropStaleAlternativeSelections(selections, read.recipes.find((recipe) => recipe.name === BUTTON_RECIPES.answerWithAlternative));
  if (kept === undefined) {
    return selections;
  }
  void context.workspaceState.update(ALTERNATIVE_SELECTIONS_KEY, kept);
  return kept;
}

/**
 * What the answer-with-alternative button of every alternative the question view of the mission at
 * `mission` shows runs, out of the merged list `read`, each standing on the variant remembered for
 * that alternative in `selections`, else the recipe's default, as `fixedButton` gives it; a button
 * whose recipe cannot be read or run left out of the entries. Beside them, what each button's
 * click and dropdown are checked against, by Short Title and Alternative Id.
 */
function alternativeButtons(
  read: RecipeRead,
  mission: string,
  documents: MissionDocuments,
  selections: AlternativeSelections,
): { entries: AlternativeButtonEntry[]; posts: Map<string, Map<string, ButtonPost>> } {
  const entries: AlternativeButtonEntry[] = [];
  const posts = new Map<string, Map<string, ButtonPost>>();
  if (documents.questions.state !== 'read') {
    return { entries, posts };
  }
  for (const question of documents.questions.questions) {
    const byAlternative = posts.get(question.id) ?? new Map<string, ButtonPost>();
    posts.set(question.id, byAlternative);
    for (const alternative of question.alternatives) {
      const { entry, post } = fixedButton(read, 'answerWithAlternative', alternativeSelection(selections, mission, question.id, alternative.id));
      if (entry !== undefined) {
        entries.push({ question: question.id, alternative: alternative.id, entry });
      }
      byAlternative.set(alternative.id, post);
    }
  }
  return { entries, posts };
}

/**
 * The mission window `win`'s message for what `shown` holds: its mission's page, carrying the recipe
 * list it shows for the step its diagram fills, noted as what the latest answer posted to that
 * window; or, when `shown` does not list the mission, the notice that it is no longer live, noting
 * that nothing is posted.
 */
function publish(context: vscode.ExtensionContext, shown: Current, win: MissionWindow): WindowMessage {
  const mission = shown.live.find((each) => each.path === win.mission);
  if (mission === undefined) {
    win.posted = undefined;
    return { type: 'notLive', path: win.mission };
  }
  const selections = liveSelections(context, shown.live, shown.recipes);
  const chosen = liveAlternativeSelections(context, shown.recipes);
  const workflow = drawnWorkflow(shown, mission.path);
  const documents = shown.documents.get(mission.path) as MissionDocuments;
  const remembered = missionSelections(selections, mission.path);
  const fixed = fixedButtons(shown.recipes, PAGE_BUTTONS, remembered);
  const perAlternative = alternativeButtons(shown.recipes, mission.path, documents, chosen);
  const completed = shown.completed.get(mission.path) as CompletedRead;
  const thinking = thinkingSources(storedTaskSessions(context.workspaceState), shown.root, mission.path, documents.tasks, completed);
  const inFlight = remainingInFlight(missionTaskInFlight(mission.path), documents.tasks);
  const page: PageMission = {
    ...mission,
    ...documents,
    ...workflow,
    hold: holdStatement(mission),
    stops: shown.stops.get(mission.path) as MissionStops,
    completed,
    ...withAssignments(missionAssignments(context, mission.path, documents.tasks, shown.settings, shown.completions.get(mission.path))),
    autoAssign: autoAssignPart(shown.root, mission.path),
    recipes: missionRecipes(shown.recipes, workflow.step, documents.facts.questionsEmpty === false, workflow.firstRunMade === true, remembered),
    buttons: fixed.entries,
    alternativeButtons: perAlternative.entries,
    thinking: [...thinking.keys()],
    ...(inFlight === undefined ? {} : { inFlight }),
  };
  const questions = new Map<string, Set<string>>();
  if (page.questions.state === 'read') {
    for (const question of page.questions.questions) {
      questions.set(question.id, new Set(question.alternatives.map((alternative) => alternative.id)));
    }
  }
  win.posted = {
    root: shown.root,
    mission: mission.path,
    recipes: page.recipes.state === 'read' ? page.recipes.recipes : [],
    buttons: fixed.posts,
    questions,
    alternatives: perAlternative.posts,
    commits: new Set(page.completed?.state === 'read' ? page.completed.tasks.map((task) => task.hash) : []),
    pickable: new Set(page.assignments?.state === 'read' ? page.assignments.tasks.map((task) => task.title) : []),
    carrying: new Set(page.assignments?.state === 'read' ? page.assignments.tasks.filter((task) => task.carriesPick).map((task) => task.title) : []),
    autoAssign: page.autoAssign.guideline,
    thinking,
    ...(inFlight === undefined ? {} : { inFlight }),
  };
  thinkingContext = context;
  watchThinking();
  const discord = bridgeState();
  return {
    type: 'page',
    mission: page,
    running: runningMissions(),
    taskRuns: taskRunMissions(),
    pausing: pausingMissions(),
    runs: runNotes(),
    lastRuns: lastRunReports(),
    ...(discord === undefined ? {} : { discord }),
  };
}

/**
 * What the Auto-assign button of the page of the mission at `mission`, in the project at `root`,
 * and the notice of its last run draw: whether `task_assignment_guideline.md` stands in the project
 * root, read afresh, and what the mission's last Auto-assign run of the session gave, if one has.
 */
function autoAssignPart(root: string, mission: string): AutoAssignPart {
  const outcome = autoAssignOutcomes.get(mission);
  return {
    guideline: guidelineStands(root),
    ...(outcome === undefined
      ? {}
      : {
          outcome: {
            taken: outcome.taken.length,
            total: outcome.total,
            left: outcome.left.map((each) => ({ title: each.title, reason: each.reason })),
            ...(outcome.failure === undefined ? {} : { failure: outcome.failure }),
            ...(outcome.skipped === undefined ? {} : { skipped: outcome.skipped }),
          },
        }),
  };
}

/**
 * Opens the commit `hash` of a completed task the latest answer listed on the page of the mission
 * window `win`, for the mission at `mission`, in an editor tab of its own, as `openCommit` opens it,
 * whether or not a chain is running, since it starts nothing. A mission the window does not show, or
 * a hash the latest answer did not list on its page, opens nothing.
 */
function openPostedCommit(win: MissionWindow, mission: string, hash: unknown): void {
  const posted = postedFor(win, mission);
  if (posted === undefined || typeof hash !== 'string' || !posted.commits.has(hash)) {
    return;
  }
  void openCommit(posted.root, hash);
}

/**
 * The session each task of the mission at `mission`, in the project at `root`, opens from its See
 * thinking button, by the task's title, the remaining tasks `tasks` holds in the task list's order
 * and then the completed tasks `completed` holds, each title once: a task whose title has a session
 * remembered in `sessions` on the mission whose transcript, a Codex session's its rollout file and an
 * Antigravity session's the print the task run kept, stands on this machine
 * (`sessionTranscriptFile`). A task with no remembered session or no transcript standing opens none,
 * and a part that did not read gives none.
 */
export function thinkingSources(sessions: TaskSessions, root: string, mission: string, tasks: TaskPart, completed: CompletedRead | undefined): Map<string, ThinkingSource> {
  const titles = [
    ...(tasks.state === 'read' ? tasks.remaining.map((task) => task.title) : []),
    ...(completed?.state === 'read' ? completed.tasks.map((task) => task.title) : []),
  ];
  const sources = new Map<string, ThinkingSource>();
  for (const title of titles) {
    const session = sources.has(title) ? undefined : taskSession(sessions, mission, title);
    if (session === undefined) {
      continue;
    }
    const file = sessionTranscriptFile(root, session.harness, session.sessionId);
    if (file !== undefined) {
      sources.set(title, { mission, title, harness: session.harness, sessionId: session.sessionId, file });
    }
  }
  return sources;
}

/**
 * The task in flight `flying` when the remaining tasks `tasks` holds list its title, so its row
 * draws the live timer, and none otherwise: none while no run reports one, and none for a task
 * that has left the list or a list that did not read.
 */
export function remainingInFlight(flying: TaskInFlight | undefined, tasks: TaskPart): TaskInFlight | undefined {
  if (flying === undefined || tasks.state !== 'read' || !tasks.remaining.some((task) => task.title === flying.title)) {
    return undefined;
  }
  return { title: flying.title, started: flying.started };
}

/** Whether two tasks in flight, either none, are the same task reached at the same moment. */
function sameInFlight(one: TaskInFlight | undefined, other: TaskInFlight | undefined): boolean {
  return one?.title === other?.title && one?.started === other?.started;
}

/**
 * Opens the See thinking window of the task titled `title` the latest answer drew a See thinking
 * button for on the page of the mission window `win`, for the mission at `mission`, or reveals it,
 * whether or not a run is going, since it starts nothing. A mission the window does not show, or a
 * title the latest answer drew no button for, opens nothing.
 */
function openPostedThinking(context: vscode.ExtensionContext, win: MissionWindow, mission: unknown, title: unknown): void {
  const source = typeof title === 'string' ? postedFor(win, mission)?.thinking.get(title) : undefined;
  if (source !== undefined) {
    openThinkingWindow(context, source);
  }
}

/** How often, in milliseconds, the See thinking buttons of a running mission's shown window are looked at afresh. */
export const THINKING_POLL_MS = 1000;

/** The extension's context as the latest answer was posted with, which the look at the See thinking buttons posts with. */
let thinkingContext: vscode.ExtensionContext | undefined;

/** The timer of the look at the See thinking buttons, standing while a mission has a running runner. */
let thinkingTimer: ReturnType<typeof setInterval> | undefined;

/**
 * Starts, while any mission has a running runner and none is going, the look at the See thinking
 * buttons and the task in flight: every `THINKING_POLL_MS`, each shown window of a mission with a
 * running runner whose latest answer drew its buttons for other tasks or other sessions than
 * `thinkingSources` gives now, a session reported or a transcript written since, or posted another
 * task in flight than its task run now reports, is posted its answer again, so the task in flight
 * gets its button and its live timer while it runs. The look stops once no mission has a running
 * runner; the run's terminal closing posts every page afresh, with no task in flight.
 */
function watchThinking(): void {
  if (thinkingTimer !== undefined || thinkingContext === undefined || runningMissions().length === 0) {
    return;
  }
  const context = thinkingContext;
  thinkingTimer = setInterval(() => {
    const running = runningMissions();
    if (running.length === 0) {
      clearInterval(thinkingTimer);
      thinkingTimer = undefined;
      return;
    }
    const shown = current;
    if (shown === undefined) {
      return;
    }
    const sessions = storedTaskSessions(context.workspaceState);
    for (const win of shownWindows()) {
      const documents = shown.documents.get(win.mission);
      if (win.posted === undefined || documents === undefined || !running.includes(win.mission)) {
        continue;
      }
      const now = thinkingSources(sessions, shown.root, win.mission, documents.tasks, shown.completed.get(win.mission));
      const before = win.posted.thinking;
      const same = now.size === before.size && [...now].every(([title, source]) => before.get(title)?.file === source.file);
      const flying = remainingInFlight(missionTaskInFlight(win.mission), documents.tasks);
      if (!same || !sameInFlight(flying, win.posted.inFlight)) {
        void postWindow(context, win);
      }
    }
  }, THINKING_POLL_MS);
  thinkingTimer.unref?.();
}

/**
 * Saves at once, as the saved pick of the remaining task titled `title` on the mission window
 * `win`'s mission, the pick of `value` for its `kind` made in that task's pick control, whether or
 * not a chain is running, since it starts nothing: the task's title and its brief as the session's
 * live read holds them, the harness, the model, and the effort `pickedAssignment` gives on the
 * values the row stands on, the assignment that stood on the row with its source as `replacedBy`
 * gives it, and the moment it is made, read against the stores in `workspaceState`, the settings
 * read afresh, and the mission's task commits, so the person is asked nothing. Every shown mission
 * window is then posted its page again, a refused pick's control standing back where it stood. A
 * mission the window does not show, a title its latest answer drew no pick control for, or a kind
 * or value that is not one is refused with nothing saved and nothing posted; settings that cannot
 * be read, or a harness whose list offers nothing to stand on, are told in an error notification.
 */
async function pickTask(context: vscode.ExtensionContext, win: MissionWindow, mission: unknown, title: unknown, kind: unknown, value: unknown): Promise<void> {
  const posted = postedFor(win, mission);
  if (posted === undefined || typeof title !== 'string' || !posted.pickable.has(title) || !isPickKind(kind) || typeof value !== 'string') {
    return;
  }
  const documents = current?.documents.get(posted.mission);
  const task = documents?.tasks.state === 'read' ? documents.tasks.remaining.find((each) => each.title === title) : undefined;
  if (current !== undefined && task !== undefined) {
    try {
      const settings = readAssignmentSettings(context, posted.root);
      if (settings.state === 'failed') {
        throw new Error(settings.cause);
      }
      const facts = assignmentFacts(context, settings, current.completions.get(posted.mission));
      const row = taskAssignment(posted.mission, task, facts);
      const picked = pickedAssignment(standingValues(row, settings.defaultAssignment), kind, value, settings.states, settings.lists);
      if (picked !== undefined) {
        const replaced = replacedBy(row, savedPick(facts.picks, posted.mission, title), settings.defaultAssignment);
        await savePick(context.workspaceState, posted.mission, makeSavedPick(task, picked, replaced, new Date()));
      }
    } catch (error) {
      void vscode.window.showErrorMessage(`The pick for ${title} could not be saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  await assignmentsChanged(context);
}

/**
 * Deletes from `workspaceState` the saved pick of the remaining task titled `title` on the mission
 * window `win`'s mission, that one task's alone, whether or not a chain is running, and posts every
 * shown mission window its page again, the task falling at once to its kept auto-assign result where
 * one applies, otherwise the default. A mission the window does not show, or a title its latest
 * answer drew no remove control for, deletes nothing.
 */
async function removePick(context: vscode.ExtensionContext, win: MissionWindow, mission: unknown, title: unknown): Promise<void> {
  const posted = postedFor(win, mission);
  if (posted === undefined || typeof title !== 'string' || !posted.carrying.has(title)) {
    return;
  }
  await removeSavedPick(context.workspaceState, posted.mission, title);
  await assignmentsChanged(context);
}

/**
 * What the latest answer posted to the mission window `win`, when it posted the page of the
 * mission at `mission`, the one the window shows; undefined otherwise, so a click naming another
 * mission, or reaching a window in the failure state or the no-longer-live notice, starts nothing.
 */
function postedFor(win: MissionWindow, mission: unknown): Posted | undefined {
  return win.posted !== undefined && win.posted.mission === mission ? win.posted : undefined;
}

/**
 * A click on the `Show terminal` control of the status area of the mission window `win`'s page, for
 * the mission at `mission`: brings that mission's run terminal forward and gives it the focus
 * (`bringRunTerminal`). A mission the window does not show, or one with no run going, changes nothing.
 */
function showPostedTerminal(win: MissionWindow, mission: unknown): void {
  const posted = postedFor(win, mission);
  if (posted !== undefined) {
    bringRunTerminal(posted.mission);
  }
}

/**
 * The entry of the recipe named `recipe` the latest answer listed on the page of the mission window
 * `win`, for the mission at `mission`, when its dropdown stood on the variant named `variant`;
 * undefined otherwise, so the window starts no variant its last posted list lacks.
 */
function postedEntry(win: MissionWindow, mission: unknown, recipe: string, variant: unknown): PageRecipe | undefined {
  const listed = postedFor(win, mission)?.recipes.find((entry) => entry.name === recipe);
  return listed !== undefined && selectedChoice(listed).name === variant ? listed : undefined;
}

/**
 * Starts the chain of the variant named `variant` of the recipe named `recipe`, as the latest
 * answer listed it, selected, on the page of the mission window `win`, for its mission, its path
 * its one value; when that variant is the task run, the task run of that mission
 * (`missionTaskRun`); and when it ends in the task run, its chain followed by Auto-assign and
 * the task run (`startPrepareAndExecute`), all through `runListed`, a refusal it gives back told in
 * an error notification. A mission the window does not show, or a recipe or variant the latest
 * answer did not list so on its page, starts nothing.
 */
function runRecipe(context: vscode.ExtensionContext, win: MissionWindow, mission: string, recipe: string, variant: unknown): void {
  const posted = postedFor(win, mission);
  const listed = postedEntry(win, mission, recipe, variant);
  if (posted === undefined || listed === undefined || listed.kind === 'unknown') {
    return;
  }
  if (listed.kind === 'taskRun' && refuseWhileRunning(posted.mission)) {
    return;
  }
  tell(runListed(context, posted.root, posted.mission, listed));
}

/**
 * Starts the entry `listed` of a mission page's recipe list, for the mission at `mission`, in the
 * project at `root`, on the variant it stands on, as a click on its button does: the task run
 * (`missionTaskRun`), the chain of a variant ending in the task run followed by Auto-assign and the
 * task run (`startPrepareAndExecute`), or the chain of its lines (`startAction`), its path its one
 * value, its terminal standing once the call returns, or a one-line variant's send to Claude Desktop
 * under way. Gives back the words a refusal is told in, the page's own, or undefined once it
 * started, a run holding the mission refusing it as `refuseWhileRunning` tells; an entry drawn with
 * unknown placeholders is refused in the words its row on the page shows.
 */
function runListed(context: vscode.ExtensionContext, root: string, mission: string, listed: PageRecipe): string | undefined {
  const chosen = selectedChoice(listed).name;
  if (listed.kind === 'taskRun') {
    return missionTaskRun(context, root, mission, listed.name, chosen);
  }
  if (listed.kind === 'unknown') {
    return unknownPlaceholders(listed.name, listed.placeholders, listed.file);
  }
  if (listed.endsInTaskRun === true) {
    return startPrepareAndExecute(context, root, mission, listed.name, listed.lines, chosen);
  }
  void startAction(context, root, mission, listed.name, listed.lines, { path: mission }, undefined, chosen);
  return undefined;
}

/** The line a mission page draws in place of the button of the recipe `recipe` whose selected variant holds the unknown placeholders `placeholders`, read from `file`. */
export function unknownPlaceholders(recipe: string, placeholders: readonly string[], file: string): string {
  const named = placeholders.map((placeholder) => `<${placeholder}>`).join(', ');
  return `${recipe}: ${placeholders.length === 1 ? 'unknown placeholder' : 'unknown placeholders'} ${named} in ${file}`;
}

/** Shows `refusal`, the words a click's run was refused in, in an error notification, and nothing when there is none. */
function tell(refusal: string | undefined): void {
  if (refusal !== undefined) {
    void vscode.window.showErrorMessage(refusal);
  }
}

/** The error notification a task run that could not be handed its assignments shows, for the mission at `mission`, with the cause. */
export function taskRunNotStarted(mission: string, cause: string): string {
  return `The task run of ${mission} was not started: ${cause}`;
}

/**
 * Starts the task run of the mission at `mission`, in the project at `root`, as the action `recipe`,
 * unless a run for that mission is going: every remaining task's assignment is resolved now, as its
 * Remaining tasks row reads it, against the saved picks and kept auto-assign results
 * `workspaceState` holds as it stands, the default, the harnesses' states, and their lists read
 * afresh, and the mission's task commits the session's live read holds, and the whole set, with the
 * default while it can be taken, is handed to one runner `loop` on its command line
 * (`taskRunHanding`, `taskRunArguments`), nothing being read after it starts and no auto-assign
 * starting with it, the run noted with the variant named `variant`. A task list that does not read,
 * or settings that cannot be read, start nothing, and the words saying so are given back; undefined
 * once it started or a run holding the mission refused it.
 */
function missionTaskRun(context: vscode.ExtensionContext, root: string, mission: string, recipe: string, variant: string): string | undefined {
  const tasks = current?.documents.get(mission)?.tasks;
  if (current === undefined || tasks === undefined || tasks.state !== 'read') {
    return taskRunNotStarted(mission, 'its task list could not be read.');
  }
  return handTaskRun(context, root, mission, recipe, tasks.remaining, undefined, [], variant);
}

/** The runner's option of `loop` carrying one line the task run prints in its end. */
const TASK_RUN_NOTICE = '--notice';

/**
 * Hands the task run of the mission at `mission`, in the project at `root`, as the action `recipe`,
 * every remaining task of `remaining` with its assignment resolved now, as its Remaining tasks row
 * reads it, against the saved picks and kept auto-assign results `workspaceState` holds as it
 * stands, the default, the harnesses' states, and their lists read afresh, and the mission's task
 * commits the session's live read holds, with the default while it can be taken, and each line of
 * `notices` for the run to print in its end (`--notice`), all on one runner `loop`'s command line
 * (`taskRunHanding`, `taskRunArguments`), started unless a run other than the one of `follows`, the
 * run it follows when given, holds the mission, and noted with the variant named `variant` when
 * given. Settings that cannot be read, or a pause request or session file that cannot be made,
 * start nothing, and the words saying so, `taskRunNotStarted`'s, are given back; undefined once the
 * run started or a run holding the mission refused it.
 */
function handTaskRun(
  context: vscode.ExtensionContext,
  root: string,
  mission: string,
  recipe: string,
  remaining: readonly RemainingTask[],
  follows?: vscode.Terminal,
  notices: readonly string[] = [],
  variant?: string,
): string | undefined {
  const settings = readAssignmentSettings(context, root);
  if (settings.state === 'failed') {
    return taskRunNotStarted(mission, `the assignments could not be read: ${settings.cause}`);
  }
  const facts = assignmentFacts(context, settings, current?.completions.get(mission));
  const args = [...taskRunArguments(mission, taskRunHanding(mission, remaining, facts)), ...notices.flatMap((notice) => [TASK_RUN_NOTICE, notice])];
  try {
    startTaskRun(context, root, mission, recipe, args, follows, variant);
    return undefined;
  } catch (error) {
    return taskRunNotStarted(mission, `its pause request or session file could not be made: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The error notification a click on Pause execution or Cancel pause shows when its file cannot be written or removed, with the cause. */
export function pauseNotChanged(mission: string, pause: boolean, cause: string): string {
  return `The pause of the task run of ${mission} could not be ${pause ? 'requested' : 'withdrawn'}: ${cause}`;
}

/**
 * A click on the Pause execution button of the page of the mission window `win`, for the mission
 * at `mission`, `pause` true, or on Cancel pause, `pause` false: while that mission's held run is a
 * task run, writes its pause-request file, the runner ending the run before its next task while
 * the file stands, or removes it, withdrawing the request (`setPause`), and posts every open window
 * the running missions afresh, so the button and the pending pause follow. A mission the window
 * does not show, a `pause` that is no boolean, and a mission whose held run is none or not a task
 * run change nothing; a file that cannot be written or removed is told in an error notification.
 */
function pauseExecution(win: MissionWindow, mission: unknown, pause: unknown): void {
  const posted = postedFor(win, mission);
  if (posted === undefined || typeof pause !== 'boolean') {
    return;
  }
  try {
    if (!setPause(posted.mission, pause)) {
      return;
    }
  } catch (error) {
    void vscode.window.showErrorMessage(pauseNotChanged(posted.mission, pause, error instanceof Error ? error.message : String(error)));
  }
  postRunning();
}

/** The error notification a chain that ends in the task run shows when it cannot start, for the mission at `mission`, with the cause. */
export function chainNotStarted(recipe: string, mission: string, cause: string): string {
  return `${recipe} of ${mission} was not started: ${cause}`;
}

/** The cause a task run a chain's Auto-assign step should have led to was not started for, the step having taken nothing. */
export const STEP_TOOK_NOTHING = 'its Auto-assign step took nothing.';

/**
 * Starts the chain of `lines`, the variant of the action `recipe` that ends in the task run
 * (`endsInTaskRun` in `recipes.ts`), for the mission at `mission`, in the project at `root`, its path
 * its one value, unless a run for that mission is going: the runner's `chain` with `--finished-file`
 * (`startChainThen`), and once that file stands, every line having finished, the next step at once,
 * whether or not the chain's terminal still waits for a keypress (`afterChain`). A chain that stopped
 * or ended early writes no file and leads to nothing more. The chain is noted with the variant named
 * `variant`, the runs following it keeping its note. A finished file whose directory cannot be made
 * starts nothing, and the words saying so, `chainNotStarted`'s, are given back; undefined once the
 * chain started or a run holding the mission refused it.
 */
function startPrepareAndExecute(context: vscode.ExtensionContext, root: string, mission: string, recipe: string, lines: readonly string[], variant: string): string | undefined {
  try {
    startChainThen(context, root, mission, recipe, lines, { path: mission }, (chain) => afterChain(context, root, mission, chain), variant);
    return undefined;
  } catch (error) {
    return chainNotStarted(recipe, mission, error instanceof Error ? error.message : String(error));
  }
}

/**
 * What follows the finished chain of a variant that ends in the task run, the run of `chain`, for
 * the mission at `mission`, in the project at `root`: its remaining tasks are read afresh from its
 * `TASKS_TODO.md`, as the chain's lines left it. With no task remaining the task run starts at
 * once, nothing to assign. While no `task_assignment_guideline.md` stands in the project root, the
 * Auto-assign step is skipped: the mission's last Auto-assign outcome becomes the skipped one, which
 * its page draws and the chain's report carries (`reportAssigned`), and the task run starts at once, each task on its saved pick, its kept auto-assign
 * result, or the default, handed `AUTO_ASSIGN_SKIPPED` to print in its end. Otherwise Auto-assign's
 * run starts as a further runner process (`startMissionAutoAssign`), and once its result is read and
 * kept the task run starts as the `Complete tasks` button would start it, every assignment resolved
 * then, only when the step took a task (`tookSomething`): a step that took nothing stops the chain
 * before the task run, told in an error notification, while one that took only some goes on, its
 * left tasks on their pick, an earlier kept result, or the default, the step's own end and the page
 * naming them. Each run so started follows the one before it, taking the mission's note over. A task
 * list that does not read, or a step that cannot start, starts nothing more and is told in an error
 * notification.
 */
function afterChain(context: vscode.ExtensionContext, root: string, mission: string, chain: vscode.Terminal): void {
  const read = readTaskList(path.join(root, mission, TASK_LIST_NAME));
  if (read.state !== 'read') {
    void vscode.window.showErrorMessage(taskRunNotStarted(mission, 'its task list could not be read.'));
    return;
  }
  const remaining = read.tasks;
  if (remaining.length === 0) {
    tell(handTaskRun(context, root, mission, TASK_RUN_RECIPE, remaining, chain));
    return;
  }
  if (!guidelineStands(root)) {
    const skipped = skippedOutcome(remaining.map((task) => task.title));
    autoAssignOutcomes.set(mission, skipped);
    reportAssigned(chain, skipped);
    void assignmentsChanged(context);
    tell(handTaskRun(context, root, mission, TASK_RUN_RECIPE, remaining, chain, [AUTO_ASSIGN_SKIPPED]));
    return;
  }
  const cause = startMissionAutoAssign(context, root, mission, remaining, chain, (outcome, kept, assign) => {
    if (!kept || !tookSomething(outcome)) {
      void vscode.window.showErrorMessage(taskRunNotStarted(mission, STEP_TOOK_NOTHING));
      return;
    }
    const tasks = readTaskList(path.join(root, mission, TASK_LIST_NAME));
    if (tasks.state !== 'read') {
      void vscode.window.showErrorMessage(taskRunNotStarted(mission, 'its task list could not be read.'));
      return;
    }
    tell(handTaskRun(context, root, mission, TASK_RUN_RECIPE, tasks.tasks, assign));
  });
  if (cause !== undefined) {
    void vscode.window.showErrorMessage(autoAssignNotStarted(mission, cause));
  }
}

/** The error notification an Auto-assign click that started nothing shows, for the mission at `mission`, with the cause. */
export function autoAssignNotStarted(mission: string, cause: string): string {
  return `Auto-assign of ${mission} was not started: ${cause}`;
}

/** The error notification shown when the results an Auto-assign run of the mission at `mission` took could not be kept, with the cause. */
export function autoAssignNotKept(mission: string, cause: string): string {
  return `The results Auto-assign of ${mission} took could not be kept: ${cause}`;
}

/**
 * Starts the Auto-assign run of the mission window `win`'s mission, as its page's Auto-assign button
 * posts it for the mission at `mission`, unless a run for that mission is going: the remaining tasks
 * as the session's live read holds them, the text of `task_assignment_guideline.md` in the project
 * root, read now, and the enabled CLI harnesses with their model and effort lists, read afresh
 * (`enabledHarnesses`), fill the bundled assigning prompt, its line is composed headless from the
 * Auto-assign run's three values as they stand now (`readRunAssignment`, `autoAssignLine`), and the
 * runner's `assign` is started as a terminal's own process at the project root (`startAssignRun`),
 * handed that line, the remaining titles, the harnesses with their lists, and a result file of the
 * extension's own outside the project (`autoAssignArguments`, `resultSignal`). That file is read as
 * soon as it stands, or at the latest when the run's terminal closes (`keepAutoAssignOutcome`). A
 * mission the window does not show, or a page whose latest answer drew the button disabled, no
 * guideline standing, starts nothing; a task list that does not read or holds no task, a guideline
 * no longer standing, and values, settings, or a prompt that cannot be read start nothing and are
 * told in an error notification.
 */
function runAutoAssign(context: vscode.ExtensionContext, win: MissionWindow, mission: unknown): void {
  const posted = postedFor(win, mission);
  if (posted === undefined || !posted.autoAssign) {
    return;
  }
  if (refuseWhileRunning(posted.mission)) {
    return;
  }
  tell(missionAutoAssign(context, posted.root, posted.mission));
}

/**
 * Starts the Auto-assign run of the mission at `mission`, in the project at `root`, over its
 * remaining tasks as the session's live read holds them (`startMissionAutoAssign`). A task list
 * that does not read or holds no task, no `task_assignment_guideline.md` standing in the project
 * root, and values, settings, or a prompt that cannot be read start nothing, and the words saying
 * so, `autoAssignNotStarted`'s, are given back; undefined once it started or a run holding the
 * mission refused it.
 */
function missionAutoAssign(context: vscode.ExtensionContext, root: string, mission: string): string | undefined {
  const tasks = current?.documents.get(mission)?.tasks;
  if (tasks === undefined || tasks.state !== 'read') {
    return autoAssignNotStarted(mission, 'its task list could not be read.');
  }
  if (tasks.remaining.length === 0) {
    return autoAssignNotStarted(mission, 'no task remains.');
  }
  if (!guidelineStands(root)) {
    return autoAssignNotStarted(mission, `no ${GUIDELINE_FILE} stands in the project root.`);
  }
  const cause = startMissionAutoAssign(context, root, mission, tasks.remaining);
  return cause === undefined ? undefined : autoAssignNotStarted(mission, cause);
}

/**
 * Starts Auto-assign's run for the mission at `mission`, in the project at `root`, over its
 * remaining tasks `tasks`, unless a run other than the one of `follows`, the run it follows when
 * given, holds the mission: the text of `task_assignment_guideline.md` in the project root, read
 * now, and the enabled CLI harnesses with their model and effort lists, read afresh
 * (`enabledHarnesses`), fill the bundled assigning prompt with the tasks, its line is composed
 * headless from the Auto-assign run's three values as they stand now (`readRunAssignment`,
 * `autoAssignLine`), and the runner's `assign` is started as a terminal's own process at the project
 * root (`startAssignRun`), handed that line, the remaining titles, the harnesses with their lists,
 * and a result file of the extension's own outside the project (`autoAssignArguments`,
 * `resultSignal`). That file is read as soon as it stands, or at the latest when the run's terminal
 * closes, the outcome noted for the run's report (`reportAssigned`), and kept (`keepAutoAssignOutcome`), and then `kept`, when given, is called with the
 * outcome, whether its results could be written, and the run's terminal, the run's end signal
 * releasing the mission only once that call is made, so the task run it starts follows it unbroken. Returns the cause the run
 * could not be started, values, settings, a guideline, or a prompt that cannot be read among them,
 * or undefined once it started or a run holding the mission refused it.
 */
function startMissionAutoAssign(
  context: vscode.ExtensionContext,
  root: string,
  mission: string,
  tasks: readonly RemainingTask[],
  follows?: vscode.Terminal,
  kept?: (outcome: AutoAssignOutcome, written: boolean, run: vscode.Terminal) => void,
): string | undefined {
  const remaining = tasks.map((task) => ({ title: task.title, brief: task.brief }));
  let handed: HandedHarness[];
  let args: string[];
  let signal: ResultSignal | undefined;
  try {
    const guideline = fs.readFileSync(path.join(root, GUIDELINE_FILE), 'utf8');
    const settings = readAssignmentSettings(context, root);
    if (settings.state === 'failed') {
      throw new Error(`the harnesses and their lists could not be read: ${settings.cause}`);
    }
    handed = enabledHarnesses(settings.states, settings.lists);
    const values = readRunAssignment(variantStoreFile(os.homedir()), 'assign').assignment;
    const prompt = fillAssignPrompt(readAssignPrompt(context.asAbsolutePath(ASSIGN_PROMPT_FILE)), { guideline, tasks: remaining, harnesses: handed });
    const line = autoAssignLine(values, prompt);
    signal = resultSignal();
    args = autoAssignArguments(line, remaining.map((task) => task.title), handed, signal.file);
  } catch (error) {
    signal?.remove();
    return error instanceof Error ? error.message : String(error);
  }
  const result = signal;
  const titles = remaining.map((task) => task.title);
  const briefs = new Map(remaining.map((task) => [task.title, task.brief]));
  let run: vscode.Terminal | undefined;
  const settle = (stood: boolean): Promise<void> => {
    let outcome: AutoAssignOutcome;
    try {
      outcome = stood ? readAutoAssignResult(result.read(), titles, handed) : noResultOutcome(titles, NO_RESULT_FILE);
    } catch (error) {
      outcome = noResultOutcome(titles, `its result file could not be read: ${error instanceof Error ? error.message : String(error)}`);
    }
    result.remove();
    if (run !== undefined) {
      reportAssigned(run, outcome);
    }
    return keepAutoAssignOutcome(context, mission, outcome, briefs).then((written) => {
      if (kept !== undefined && run !== undefined) {
        kept(outcome, written, run);
      }
    });
  };
  run = startAssignRun(context, root, mission, AUTO_ASSIGN_ACTION, args, () => result.stands(), settle, follows);
  if (run === undefined) {
    result.remove();
  }
  return undefined;
}

/**
 * Keeps what the Auto-assign run of the mission at `mission` gave, `outcome`: every task it took
 * gets its entry's harness, model, and effort written into `workspaceState` as its kept auto-assign
 * result, replacing an earlier one, hashed against the brief `briefs` holds for it, the brief the run
 * was handed, while every task it left keeps its pick, its earlier kept result, or the default, none
 * of them touched. The outcome is then kept as the mission's last run's, and every shown mission
 * window is posted its page again, the Remaining tasks list's assignments and the notice of what the
 * run left following at once. A result that cannot be written is told in an error notification.
 * Resolves to whether every result was written.
 */
async function keepAutoAssignOutcome(
  context: vscode.ExtensionContext,
  mission: string,
  outcome: AutoAssignOutcome,
  briefs: ReadonlyMap<string, string>,
): Promise<boolean> {
  let written = true;
  try {
    for (const { title, result } of autoAssignResults(outcome, briefs)) {
      await keepResult(context.workspaceState, mission, title, result);
    }
  } catch (error) {
    written = false;
    void vscode.window.showErrorMessage(autoAssignNotKept(mission, error instanceof Error ? error.message : String(error)));
  }
  autoAssignOutcomes.set(mission, outcome);
  await assignmentsChanged(context);
  return written;
}

/**
 * Tells every mission window that whether `task_assignment_guideline.md` stands in the project root
 * may have changed, as the Settings window's guideline run ends: every shown window is posted its
 * answer again, the guideline's state read afresh, so its Auto-assign button follows at once; a
 * hidden window draws it from its next ready message.
 */
export async function guidelineChanged(context: vscode.ExtensionContext): Promise<void> {
  await Promise.all(shownWindows().map((each) => postAnswer(context, each)));
}

/**
 * Remembers the variant named `variant` as the one selected in the dropdown of the recipe named
 * `recipe` on the page of the mission window `win`, in the project's `workspaceState`, and posts
 * that window's page again with it selected. A mission the window does not show, or a recipe or
 * variant the latest answer did not list on its page, remembers nothing.
 */
async function selectVariant(
  context: vscode.ExtensionContext,
  win: MissionWindow,
  mission: string,
  recipe: string,
  variant: unknown,
): Promise<void> {
  const posted = postedFor(win, mission);
  if (posted === undefined || typeof variant !== 'string') {
    return;
  }
  const listed = posted.recipes.find((entry) => entry.name === recipe);
  if (listed === undefined || !listed.variants.some((each) => each.name === variant)) {
    return;
  }
  await context.workspaceState.update(SELECTIONS_KEY, rememberSelection(storedSelections(context), posted.mission, recipe, variant));
  if (current !== undefined && windows.get(win.mission) === win) {
    await post(win.panel, publish(context, current, win));
  }
}

/**
 * Remembers the variant named `variant` as the one selected in the dropdown beside the fixed-name
 * button `button` on the page of the mission window `win`, in the project's `workspaceState`, per
 * recipe on its mission, and posts that window's page again with it selected. A button, mission, or
 * variant the latest answer did not post so to the window remembers nothing.
 */
async function selectButtonVariant(
  context: vscode.ExtensionContext,
  win: MissionWindow,
  button: unknown,
  mission: unknown,
  variant: unknown,
): Promise<void> {
  const posted = postedFor(win, mission);
  if (posted === undefined || typeof button !== 'string' || typeof variant !== 'string' || !(PAGE_BUTTONS as readonly string[]).includes(button)) {
    return;
  }
  const post = posted.buttons[button as PageButton];
  if (post?.state !== 'offered' || !post.variants.includes(variant)) {
    return;
  }
  await context.workspaceState.update(SELECTIONS_KEY, rememberSelection(storedSelections(context), posted.mission, post.recipe, variant));
  await postWindow(context, win);
}

/**
 * Remembers the variant named `variant` as the one selected in the dropdown beside the
 * answer-with-alternative button of the alternative `alternative` on the card of the question
 * `question` on the page of the mission window `win`, in the project's `workspaceState`, per
 * mission, question, and alternative, so every other alternative's button stays where it stood, and
 * posts that window's page again with it selected. A mission, question, alternative, or variant the
 * latest answer did not post that button offering to the window remembers nothing.
 */
async function selectAlternativeVariant(
  context: vscode.ExtensionContext,
  win: MissionWindow,
  mission: unknown,
  question: unknown,
  alternative: unknown,
  variant: unknown,
): Promise<void> {
  const posted = postedFor(win, mission);
  if (posted === undefined || typeof question !== 'string' || typeof alternative !== 'string' || typeof variant !== 'string') {
    return;
  }
  const post = posted.alternatives.get(question)?.get(alternative);
  if (post?.state !== 'offered' || !post.variants.includes(variant)) {
    return;
  }
  await context.workspaceState.update(
    ALTERNATIVE_SELECTIONS_KEY,
    rememberAlternativeSelection(storedAlternativeSelections(context), posted.mission, question, alternative, variant),
  );
  await postWindow(context, win);
}

async function post(target: vscode.WebviewPanel, message: WindowMessage): Promise<void> {
  try {
    await target.webview.postMessage(message);
  } catch {
    // The panel was closed; there is no page left to answer.
  }
}

/** The placeholders each fixed-name button holds a value for, its click and its label alike. */
const BUTTON_PLACEHOLDERS: Record<FixedButton, readonly string[]> = {
  discussQuestion: ['path', 'Short Title', ...QUESTION_BUTTONS.discussQuestion.typed],
  answerQuestion: ['path', 'Short Title', ...QUESTION_BUTTONS.answerQuestion.typed],
  answerWithAlternative: ['path', 'Short Title', 'Alternative Id'],
  discussGoal: MISSION_BUTTONS.discussGoal.typed,
  defineMission: MISSION_BUTTONS.defineMission.typed,
  discussTask: ['path', ...MISSION_ACTIONS.discussTask.typed],
  askMission: ['path', ...MISSION_ACTIONS.askMission.typed],
  bootstrap: MISSION_BUTTONS.bootstrap.typed,
  capturePrinciples: ['path'],
};

/**
 * The recipe's name and the lines the fixed-name button `button` runs when clicked with its
 * dropdown standing on the variant named `variant`, as `posts`, what the latest answer posted for
 * the window's page, holds it: only when the button was posted standing on that variant. A
 * button posted as refused, its recipe unreadable or one it cannot run, is told in an error
 * notification naming the cause, and every other click yields nothing.
 */
function postedButton(posts: ButtonPosts | undefined, button: FixedButton, variant: unknown): PostedButtonRun | undefined {
  return postedRun(posts?.[button], variant);
}

/** What a fixed-name button's click runs: the recipe's name, the name of the variant it stood on, and that variant's lines. */
export interface PostedButtonRun {
  name: string;
  variant: string;
  lines: string[];
}

/**
 * The recipe's name, the variant's name, and the lines a fixed-name button posted as `post` runs
 * when clicked with its dropdown standing on the variant named `variant`: only when it was posted
 * standing on that variant. A button posted as refused is told in an error notification naming
 * the cause, and every other click yields nothing.
 */
export function postedRun(post: ButtonPost | undefined, variant: unknown): PostedButtonRun | undefined {
  if (post?.state === 'refused') {
    void vscode.window.showErrorMessage(post.cause);
    return undefined;
  }
  if (post?.state !== 'offered' || post.variants[post.selected] !== variant) {
    return undefined;
  }
  return { name: post.recipe, variant: post.variants[post.selected], lines: [...post.lines] };
}

/**
 * Asks for each of `names` in the order given, and returns the values by placeholder name, or
 * undefined when the person dismisses a box or cancels or closes a panel. A long value, one of
 * `PANEL_VALUES`, is asked for in the input panel (`inputPanel.ts`), an editor tab holding one
 * textarea, which refuses blanks; every other in VS Code's own input box, one line, which for an
 * optional placeholder accepts an empty value and for every other asks for one.
 */
async function askValues(context: vscode.ExtensionContext, names: readonly string[]): Promise<Record<string, string> | undefined> {
  const values: Record<string, string> = {};
  for (const name of names) {
    const panel = PANEL_VALUES[name];
    if (panel !== undefined) {
      const typed = await askInPanel(context, panel, PROMPTS[name].prompt);
      if (typed === undefined) {
        return undefined;
      }
      values[name] = typed;
      continue;
    }
    const optional = OPTIONAL_PLACEHOLDERS.includes(name);
    const typed = await vscode.window.showInputBox({
      ...PROMPTS[name],
      ignoreFocusOut: true,
      validateInput: (value) =>
        !optional && value.trim() === '' ? 'Type a value, or press Escape to start nothing.' : undefined,
    });
    if (typed === undefined) {
      return undefined;
    }
    values[name] = optional ? typed.trim() : typed;
  }
  return values;
}

/** Whether the latest answer `posted` to a window showed the question `question`, and the alternative given. */
function shown(posted: Posted, question: string, alternative?: string): boolean {
  const alternatives = posted.questions.get(question);
  return alternatives !== undefined && (alternative === undefined || alternatives.has(alternative));
}

/**
 * Runs a question card's button for the question `question` on the page of the mission window
 * `win`, as the latest answer posted them to it: the Short Title from the card, the answer text,
 * for the answer button, typed into the input panel, and the optional discussion note, for the
 * discuss button, typed into an input box, the lines those of the variant named `variant` the latest answer posted the button
 * standing on. A question the latest answer did not show, a mission the window does not show, a
 * variant it did not post the button standing on, a mission with a running chain, a box
 * dismissed with Escape, or a panel cancelled or closed starts nothing.
 */
async function runQuestionButton(
  context: vscode.ExtensionContext,
  win: MissionWindow,
  button: QuestionButton,
  mission: string,
  question: string,
  variant: unknown,
): Promise<void> {
  const spec = QUESTION_BUTTONS[button];
  const posted = postedFor(win, mission);
  if (spec === undefined || posted === undefined || !shown(posted, question)) {
    return;
  }
  if (refuseWhileRunning(mission)) {
    return;
  }
  const recipe = postedButton(posted.buttons, button, variant);
  if (recipe === undefined) {
    return;
  }
  const root = posted.root;
  const typed = await askValues(context, spec.typed);
  if (typed === undefined) {
    return;
  }
  await startAction(context, root, mission, recipe.name, recipe.lines, { path: mission, 'Short Title': question, ...typed }, undefined, recipe.variant);
}

/**
 * Runs the answer-with-alternative button of the alternative `alternative` on the card of the
 * question `question`, the Short Title and the Alternative Id both from the card clicked, the
 * lines those of the variant named `variant` the latest answer posted that alternative's own
 * dropdown standing on.
 */
function runAlternativeButton(
  context: vscode.ExtensionContext,
  win: MissionWindow,
  mission: string,
  question: string,
  alternative: string,
  variant: unknown,
): void {
  const posted = postedFor(win, mission);
  if (posted === undefined || !shown(posted, question, alternative)) {
    return;
  }
  if (refuseWhileRunning(mission)) {
    return;
  }
  const recipe = postedRun(posted.alternatives.get(question)?.get(alternative), variant);
  if (recipe === undefined) {
    return;
  }
  void startAction(
    context,
    posted.root,
    mission,
    recipe.name,
    recipe.lines,
    { path: mission, 'Short Title': question, 'Alternative Id': alternative },
    undefined,
    recipe.variant,
  );
}

/**
 * Runs the button `button` among the mission-wide actions on the page of the mission window
 * `win`, New task or Ask in mission context, as the latest answer posted it to the window: the
 * value it has typed, the issue description, asked for in the input panel, or the question, asked
 * for in an input box, either refusing an empty entry, the mission's path from the page, the lines
 * those of the variant named `variant` the latest answer posted the button standing on. A mission
 * the window does not show, a variant the latest answer did not post the button standing on, a
 * mission with a running chain, a panel cancelled or closed, or a box dismissed with Escape starts
 * nothing.
 */
async function runMissionAction(
  context: vscode.ExtensionContext,
  win: MissionWindow,
  button: MissionAction,
  mission: string,
  variant: unknown,
): Promise<void> {
  const posted = postedFor(win, mission);
  if (posted === undefined) {
    return;
  }
  if (refuseWhileRunning(mission)) {
    return;
  }
  const recipe = postedButton(posted.buttons, button, variant);
  if (recipe === undefined) {
    return;
  }
  const root = posted.root;
  const typed = await askValues(context, MISSION_ACTIONS[button].typed);
  if (typed === undefined) {
    return;
  }
  await startAction(context, root, mission, recipe.name, recipe.lines, { path: mission, ...typed }, undefined, recipe.variant);
}

/**
 * The directory a mission-starting run starts in: the project root the latest live read read, else
 * the top level of the git work tree holding the first workspace folder, else that folder, and
 * undefined when no folder is open.
 */
export async function startingRoot(): Promise<string | undefined> {
  if (current !== undefined) {
    return current.root;
  }
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (folder === undefined) {
    return undefined;
  }
  const top = await projectRoot(folder);
  return 'root' in top ? top.root : folder;
}

/**
 * What the mission-starting control `button` runs, out of the merged list `read` and the variant
 * the project remembers for its recipe, as `buttonRecipe` offers it.
 */
function startingOffer(read: RecipeRead, button: MissionButton, remembered: ProjectSelections): StartingOffer {
  if (read.state === 'failed') {
    return { state: 'refused', cause: `The actions could not be read: ${read.cause}` };
  }
  const name = BUTTON_RECIPES[button];
  const found = buttonRecipe(read.recipes, name, BUTTON_PLACEHOLDERS[button], remembered[name], read.disabled);
  if (found.state === 'found') {
    return {
      state: 'offered',
      recipe: found.recipe.name,
      variants: found.variants.map((variant) => ({ name: variant.name, lines: [...variant.lines] })),
      selected: found.selected,
    };
  }
  if (found.state === 'disabled') {
    return { state: 'disabled', recipe: found.recipe.name, cause: found.cause };
  }
  return { state: 'refused', cause: found.cause };
}

/**
 * What the two mission-starting controls and the bootstrap offer run, their recipes read afresh, each
 * on the variant the project remembers, noting nothing as what a side-bar row's click runs: the
 * `new-mission` channel's buttons in Discord are drawn from it.
 */
export function readStartingOffers(context: vscode.ExtensionContext): Record<MissionButton, StartingOffer> {
  const read = readRecipeList(context);
  const remembered = projectSelections(context, read);
  return {
    bootstrap: startingOffer(read, 'bootstrap', remembered),
    discussGoal: startingOffer(read, 'discussGoal', remembered),
    defineMission: startingOffer(read, 'defineMission', remembered),
  };
}

/**
 * What the side-bar view's mission-starting rows and bootstrap offer row draw, their recipes read afresh, noted as what
 * a row's click runs.
 */
export function startingOffers(context: vscode.ExtensionContext): Record<MissionButton, StartingOffer> {
  drawnOffers = readStartingOffers(context);
  return drawnOffers;
}

/**
 * Runs the side-bar view's mission-starting row `button` on the variant it last drew: the goal,
 * typed into the input panel, and for Define mission then the scope, typed into an input box, and
 * for the bootstrap offer row nothing typed, the run belonging to no mission. A row drawn with no variant, or whose recipe cannot be read or run,
 * tells why in an error notification, and a panel cancelled or closed or a box dismissed with
 * Escape starts nothing. A New mission or Define mission run started in a terminal while a
 * successful live read stands notes the missions that read lists, and every full re-read the session
 * keeps while its terminal is open opens the window of each live mission it lists beyond them, once,
 * the one the run defined; a run that defined none, a re-read that fails, and a re-read started
 * once the terminal closed open nothing, unless it is the one kept in place of a re-read still under
 * way at the close.
 */
export async function runStartingRow(context: vscode.ExtensionContext, button: MissionButton): Promise<void> {
  const spec = MISSION_BUTTONS[button];
  const offer = drawnOffers?.[button];
  if (spec === undefined || offer === undefined) {
    return;
  }
  if (offer.state !== 'offered') {
    void vscode.window.showErrorMessage(offer.cause);
    return;
  }
  const typed = await askValues(context, spec.typed);
  if (typed === undefined) {
    return;
  }
  await startOffered(context, button, offer, typed);
}

/**
 * Starts the variant the mission-starting row or bootstrap offer `button`, offered as `offer`, stands
 * on, with the values `typed`, at the directory a mission-starting run starts in (`startingRoot`),
 * the run belonging to no mission. A New mission or Define mission run started in a terminal while a
 * successful live read stands is noted as a defining run, whose terminal's close ends it
 * (`closeDefiningRun`), so the full re-reads kept while it is open open the window of the mission it
 * defined. The variant's name is handed with the run, so a project connected to Discord, whose run
 * of no mission is handed an end file (`startAction`), reports the end naming it. Resolves to
 * whether a run started.
 */
async function startOffered(
  context: vscode.ExtensionContext,
  button: MissionButton,
  offer: Extract<StartingOffer, { state: 'offered' }>,
  typed: Readonly<Record<string, string>>,
): Promise<boolean> {
  const variant = offer.variants[offer.selected];
  const root = await startingRoot();
  const defining: DefiningRun | undefined =
    button !== 'bootstrap' && current !== undefined ? { found: new Set(current.live.map((mission) => mission.path)), closing: false } : undefined;
  const started = await startAction(
    context,
    root,
    undefined,
    offer.recipe,
    variant.lines,
    typed,
    defining === undefined ? undefined : () => closeDefiningRun(defining),
    variant.name,
  );
  if (defining !== undefined && started) {
    definingRuns.add(defining);
  }
  return started;
}

/**
 * Offers the variants the mission-starting control `button` can run in a QuickPick, each by its
 * name with its harness, model, and effort beside it and the one selected marked, and remembers
 * the variant picked once per project without starting a run; every listener is told. A control
 * with no variant to offer tells why in an error notification, and a QuickPick dismissed remembers
 * nothing.
 */
export async function pickStartingVariant(context: vscode.ExtensionContext, button: MissionButton): Promise<void> {
  if (MISSION_BUTTONS[button] === undefined) {
    return;
  }
  const offer = readStartingOffers(context)[button];
  if (offer.state !== 'offered') {
    void vscode.window.showErrorMessage(offer.cause);
    return;
  }
  const items = offer.variants.map((variant, index) => ({
    label: variant.name,
    description: variantValues(variant.lines),
    detail: index === offer.selected ? 'Selected' : undefined,
    variant: variant.name,
  }));
  const picked = await vscode.window.showQuickPick(items, {
    title: offer.recipe,
    placeHolder: 'The variant to remember for this control; picking one starts no run',
  });
  if (picked === undefined) {
    return;
  }
  const stored = readProjectSelections(context.workspaceState.get(PROJECT_SELECTIONS_KEY));
  await context.workspaceState.update(PROJECT_SELECTIONS_KEY, { ...stored, [offer.recipe]: picked.variant });
  startingChanged();
}

/**
 * What a finished mission's window's Capture principles button runs, its recipe, the one named
 * `capture-mission-principle-updates`, read afresh, as `fixedButton` gives it, the variant its
 * dropdown stands on remembered once per project, as the mission-starting rows' is: the entry
 * posted to the page, none when the recipe cannot be read or run, and what the button's click and
 * dropdown are checked against.
 */
export function captureButton(context: vscode.ExtensionContext): { entry?: FixedButtonEntry; post: ButtonPost } {
  const read = readRecipeList(context);
  return fixedButton(read, 'capturePrinciples', projectSelections(context, read)[BUTTON_RECIPES.capturePrinciples]);
}

/**
 * Remembers the variant named `variant` once per project for the recipe of the button posted as
 * `post`, when `post` offers it, and tells every listener; a variant it does not offer is not
 * remembered. Returns whether it was remembered.
 */
export async function rememberProjectVariant(context: vscode.ExtensionContext, post: ButtonPost | undefined, variant: unknown): Promise<boolean> {
  if (post?.state !== 'offered' || typeof variant !== 'string' || !post.variants.includes(variant)) {
    return false;
  }
  const stored = readProjectSelections(context.workspaceState.get(PROJECT_SELECTIONS_KEY));
  await context.workspaceState.update(PROJECT_SELECTIONS_KEY, { ...stored, [post.recipe]: variant });
  startingChanged();
  return true;
}

/**
 * An action a caller holding no window starts, as a click on a mission page, the side-bar view's
 * rows, or a finished mission's window starts it, each naming what the click's page message names
 * and carrying the values the click would have asked for already typed, by placeholder name: a
 * recipe of the mission page's list, by its name; a question card's Discuss or Answer, by the
 * question's Short Title, with the optional `note` or the `answer text`; a card's Answer with this
 * alternative, by its Short Title and Alternative Id; New task or Ask in mission context, with the
 * `issue description` or the `question`; Auto-assign; Pause execution, `pause` true, or Cancel
 * pause, false; New mission, Define mission, or the bootstrap offer, with the `goal`, the `goal`
 * and the `scope`, or nothing; and a finished mission's Capture principles, by its path.
 */
export type PageAction =
  | { kind: 'recipe'; mission: string; recipe: string }
  | { kind: 'questionButton'; button: QuestionButton; mission: string; question: string; values: Readonly<Record<string, string>> }
  | { kind: 'alternativeButton'; mission: string; question: string; alternative: string }
  | { kind: 'missionAction'; button: MissionAction; mission: string; values: Readonly<Record<string, string>> }
  | { kind: 'autoAssign'; mission: string }
  | { kind: 'pause'; mission: string; pause: boolean }
  | { kind: 'startingRow'; button: MissionButton; values: Readonly<Record<string, string>> }
  | { kind: 'capturePrinciples'; mission: string };

/** What `startPageAction` gives back: that the action started, or the words it was refused in. */
export type ActionOutcome = { state: 'started' } | { state: 'refused'; refusal: string };

/** The words an action is refused in while the session's first live read has not settled. */
export const LIVE_PENDING = 'The live missions have not been read yet.';

/** The words an action is refused in while the session's live read fails, with the cause, as the page's failure state draws them. */
export function liveUnread(cause: string): string {
  return `The live missions could not be read. ${cause}`;
}

/** The words an action of a mission the live read does not list is refused in, the page's own notice. */
export const NOT_LIVE = 'This mission is no longer live.';

/** The words a recipe the mission's page does not list at its step is refused in. */
export function recipeNotListed(recipe: string): string {
  return `${recipe} is not among this mission's actions.`;
}

/** The words a card's button for a question the mission does not hold open is refused in. */
export function questionNotOpen(question: string): string {
  return `${question} is not an open question of this mission.`;
}

/** The words Answer with this alternative for an alternative the question's card does not draw is refused in. */
export function alternativeNotOffered(question: string, alternative: string): string {
  return `${alternative} is not an alternative of ${question}.`;
}

/** The words an action is refused in when a value it runs with is missing or blank, a blank one being what the page's input box and panel refuse. */
export function valueNotTyped(name: string): string {
  return `No ${name} was typed, so nothing was started.`;
}

/** The cause Pause execution or Cancel pause is refused for while the mission's held run is none or not a task run. */
export const NO_TASK_RUN = 'no task run of it is going.';

/**
 * The values `names` from `values`, as the page's boxes and panels give them (`askValues`): an
 * optional one trimmed and empty when not given, every other as typed; or the words refusing a
 * required one missing or holding nothing but blanks.
 */
function typedOf(names: readonly string[], values: Readonly<Record<string, string>>): Record<string, string> | string {
  const typed: Record<string, string> = {};
  for (const name of names) {
    const value = values[name];
    if (OPTIONAL_PLACEHOLDERS.includes(name)) {
      typed[name] = typeof value === 'string' ? value.trim() : '';
    } else if (typeof value !== 'string' || value.trim() === '') {
      return valueNotTyped(name);
    } else {
      typed[name] = value;
    }
  }
  return typed;
}

/**
 * What a fixed-name button resolved as `post`, as `fixedButton` gives it, runs: the recipe, the
 * variant it stands on, and that variant's lines; or the words a click on it is refused in, the
 * cause the button is drawn disabled for or the one its click tells.
 */
function resolvedRun(post: ButtonPost): PostedButtonRun | string {
  if (post.state === 'offered') {
    return { name: post.recipe, variant: post.variants[post.selected], lines: [...post.lines] };
  }
  return post.cause;
}

/**
 * Starts the action `action` for a caller holding no window, Discord's bridge, so that every
 * action reaches a run through the one path the page's clicks take, never a second runner. The
 * action is resolved afresh, as the page drawn now would draw it: the session's live read as it
 * stands, the recipes and the assignments' settings read again (`rereadSettings`), the mission's
 * recipe list chosen for the step its diagram fills (`missionRecipes`), and each button on the
 * variant remembered for it, per mission and recipe, per mission, question, and alternative, or once
 * per project for the mission-starting rows, the bootstrap offer, and Capture principles, else the
 * recipe's default, a variant on a disabled harness left out. It starts through the click's own
 * start, `startAction`, `startChainThen` (`startPrepareAndExecute`), `startAssignRun`
 * (`startMissionAutoAssign`), `startTaskRun` (`missionTaskRun`), or `setPause`, which first closes
 * the mission's waiting terminal as a new run from the page does, and its typed values reach the
 * run as a click's do, only as session variables. Nothing is asked for in VS Code's input UI and no
 * click is checked against what a window was posted. Resolves to `started` once the run started,
 * the pause was requested or withdrawn, or a one-line variant was sent to Claude Desktop, as its
 * click sends it; otherwise to the words it was refused in, the page's own wherever the page tells
 * a refusal (`ALREADY_RUNNING`, `taskRunNotStarted`, `chainNotStarted`, `autoAssignNotStarted`,
 * `pauseNotChanged`, a button's cause, the no-longer-live notice), and shown to no one here: a
 * mission the live read does not list, a run of the mission already going, a recipe or question the
 * page does not draw, a button with no variant to run, and a required value missing or blank among
 * them. What a started run tells later, a send to Claude Desktop that failed or a chain's later step
 * that could not start, is told at the machine as for a click. A caller with refusals of its own
 * hands `guard`, weighed after every refusal of the page's own, on the lines of the variant
 * selected, so a run of the mission already going is refused in the page's words first.
 */
export async function startPageAction(context: vscode.ExtensionContext, action: PageAction, guard?: LineGuard): Promise<ActionOutcome> {
  const refusal = await windowlessRefusal(context, action, guard ?? (() => undefined));
  return refusal === undefined ? { state: 'started' } : { state: 'refused', refusal };
}

/**
 * A refusal of the caller's own, weighed once every refusal of the page's own has passed and just
 * before the run starts: handed the lines of the variant selected, as written, it gives the words
 * the action is refused in, or undefined to let it start. An action running no variant's lines,
 * the task run, Auto-assign, and a pause, is never handed to it.
 */
export type LineGuard = (lines: readonly string[]) => string | undefined;

/** Starts the action `action` as `startPageAction` does, resolving to the words it was refused in, or undefined once it started. */
async function windowlessRefusal(context: vscode.ExtensionContext, action: PageAction, guard: LineGuard): Promise<string | undefined> {
  if (action.kind === 'startingRow') {
    const offer = readStartingOffers(context)[action.button];
    if (offer.state !== 'offered') {
      return offer.cause;
    }
    const typed = typedOf(MISSION_BUTTONS[action.button].typed, action.values);
    if (typeof typed === 'string') {
      return typed;
    }
    const guarded = guard(offer.variants[offer.selected].lines);
    if (guarded !== undefined) {
      return guarded;
    }
    await startOffered(context, action.button, offer, typed);
    return undefined;
  }
  if (current === undefined) {
    return failure === undefined ? LIVE_PENDING : liveUnread(failure);
  }
  if (action.kind === 'capturePrinciples') {
    if (runningMissions().includes(action.mission)) {
      return ALREADY_RUNNING;
    }
    const run = resolvedRun(captureButton(context).post);
    if (typeof run === 'string') {
      return run;
    }
    const guarded = guard(run.lines);
    if (guarded !== undefined) {
      return guarded;
    }
    await startAction(context, current.root, action.mission, run.name, run.lines, { path: action.mission }, undefined, run.variant);
    return undefined;
  }
  const mission = current.live.find((each) => each.path === action.mission);
  if (mission === undefined) {
    return NOT_LIVE;
  }
  if (action.kind === 'pause') {
    return changePause(mission.path, action.pause);
  }
  if (runningMissions().includes(mission.path)) {
    return ALREADY_RUNNING;
  }
  rereadSettings(context);
  const shown = current;
  const root = shown.root;
  const documents = shown.documents.get(mission.path) as MissionDocuments;
  const remembered = missionSelections(liveSelections(context, shown.live, shown.recipes), mission.path);
  /** The Alternative Ids of the open question `question` its card draws, none when the mission holds no such question open. */
  const alternativesOf = (question: string): Set<string> | undefined => {
    const found = documents.questions.state === 'read' ? documents.questions.questions.find((each) => each.id === question) : undefined;
    return found === undefined ? undefined : new Set(found.alternatives.map((each) => each.id));
  };
  switch (action.kind) {
    case 'recipe': {
      const workflow = drawnWorkflow(shown, mission.path);
      const recipes = missionRecipes(shown.recipes, workflow.step, documents.facts.questionsEmpty === false, workflow.firstRunMade === true, remembered);
      if (recipes.state === 'failed') {
        return `The actions could not be read: ${recipes.cause}`;
      }
      const listed = recipes.recipes.find((entry) => entry.name === action.recipe);
      if (listed === undefined) {
        return recipeNotListed(action.recipe);
      }
      const guarded = listed.kind === 'runnable' ? guard(listed.lines) : undefined;
      return guarded ?? runListed(context, root, mission.path, listed);
    }
    case 'questionButton': {
      if (alternativesOf(action.question) === undefined) {
        return questionNotOpen(action.question);
      }
      const run = resolvedRun(fixedButton(shown.recipes, action.button, remembered.get(BUTTON_RECIPES[action.button])).post);
      if (typeof run === 'string') {
        return run;
      }
      const typed = typedOf(QUESTION_BUTTONS[action.button].typed, action.values);
      if (typeof typed === 'string') {
        return typed;
      }
      const guarded = guard(run.lines);
      if (guarded !== undefined) {
        return guarded;
      }
      await startAction(context, root, mission.path, run.name, run.lines, { path: mission.path, 'Short Title': action.question, ...typed }, undefined, run.variant);
      return undefined;
    }
    case 'alternativeButton': {
      const alternatives = alternativesOf(action.question);
      if (alternatives === undefined) {
        return questionNotOpen(action.question);
      }
      if (!alternatives.has(action.alternative)) {
        return alternativeNotOffered(action.question, action.alternative);
      }
      const chosen = alternativeSelection(liveAlternativeSelections(context, shown.recipes), mission.path, action.question, action.alternative);
      const run = resolvedRun(fixedButton(shown.recipes, 'answerWithAlternative', chosen).post);
      if (typeof run === 'string') {
        return run;
      }
      const guarded = guard(run.lines);
      if (guarded !== undefined) {
        return guarded;
      }
      const values = { path: mission.path, 'Short Title': action.question, 'Alternative Id': action.alternative };
      await startAction(context, root, mission.path, run.name, run.lines, values, undefined, run.variant);
      return undefined;
    }
    case 'missionAction': {
      const run = resolvedRun(fixedButton(shown.recipes, action.button, remembered.get(BUTTON_RECIPES[action.button])).post);
      if (typeof run === 'string') {
        return run;
      }
      const typed = typedOf(MISSION_ACTIONS[action.button].typed, action.values);
      if (typeof typed === 'string') {
        return typed;
      }
      const guarded = guard(run.lines);
      if (guarded !== undefined) {
        return guarded;
      }
      await startAction(context, root, mission.path, run.name, run.lines, { path: mission.path, ...typed }, undefined, run.variant);
      return undefined;
    }
    case 'autoAssign':
      return missionAutoAssign(context, root, mission.path);
  }
}

/** One recipe button of a mission's page as its status message in Discord draws it: the recipe, its variant selected, how many variants it offers, and whether the page marks it primary. */
export interface StatusRecipe {
  name: string;
  variant: string;
  variants: number;
  primary: boolean;
}

/**
 * One of the mission-wide actions taking a typed value, New task or Ask in mission context, as its
 * mission's status message in Discord draws it: the variant its dropdown on the page stands on and
 * how many it offers, no variant where the page draws the button disabled or cannot read its recipe.
 */
export interface StatusMissionAction {
  button: MissionAction;
  variant?: string;
  variants: number;
}

/**
 * What a mission's status message in Discord draws of its page's actions: the recipe buttons the
 * page lists for the step its diagram fills, in the page's order, each on the variant selected for
 * it, an entry the page draws as a line of unknown placeholders left out; New task and Ask in
 * mission context, in the page's order, each on the variant selected for it; and, while a task run
 * of the mission goes, its pause button, `pause` true for Pause execution and false for Cancel
 * pause, as the page reads it, left out otherwise. Auto-assign, New task, and Ask in mission
 * context are drawn whatever holds, a click refused as the page's button is drawn disabled.
 */
export interface StatusActions {
  recipes: StatusRecipe[];
  missionActions: StatusMissionAction[];
  pause?: boolean;
}

/** The mission-wide actions taking a typed value, in the order a mission page's Actions list draws them. */
const STATUS_MISSION_ACTIONS: readonly MissionAction[] = ['discussTask', 'askMission'];

/**
 * What the status message of the mission at `mission` draws of its page's actions, from the
 * session's live read as it stands, the recipes and selections as the page drawn now would show
 * them; undefined while the read lists no such mission. Nothing is read from disk.
 */
export function statusActions(context: vscode.ExtensionContext, mission: string): StatusActions | undefined {
  if (current === undefined || !current.live.some((each) => each.path === mission)) {
    return undefined;
  }
  const shown = current;
  const documents = shown.documents.get(mission) as MissionDocuments;
  const workflow = drawnWorkflow(shown, mission);
  const remembered = missionSelections(liveSelections(context, shown.live, shown.recipes), mission);
  const listed = missionRecipes(shown.recipes, workflow.step, documents.facts.questionsEmpty === false, workflow.firstRunMade === true, remembered);
  const recipes =
    listed.state === 'read'
      ? listed.recipes
          .filter((entry) => entry.kind !== 'unknown')
          .map((entry) => ({ name: entry.name, variant: selectedChoice(entry).name, variants: entry.variants.length, primary: entry.primary === true }))
      : [];
  const missionActions = STATUS_MISSION_ACTIONS.map((button): StatusMissionAction => {
    const post = fixedButton(shown.recipes, button, remembered.get(BUTTON_RECIPES[button])).post;
    return post.state === 'offered' ? { button, variant: post.variants[post.selected], variants: post.variants.length } : { button, variants: 0 };
  });
  const taskRun = taskRunMissions().includes(mission);
  return { recipes, missionActions, ...(taskRun ? { pause: !pausingMissions().includes(mission) } : {}) };
}

/**
 * The variant a button of a question card stands on, as its dropdown on the page shows it, and how
 * many its recipe offers; no variant where the page draws the button disabled or cannot read its
 * recipe.
 */
export interface CardVariant {
  variant?: string;
  variants: number;
}

/**
 * What a question's card in Discord draws of the buttons its card on the mission page draws: Answer
 * and Discuss, each on the variant selected for it per mission and recipe, and each alternative's
 * Answer with this alternative on the variant selected for it per mission, question, and
 * alternative, by Alternative Id.
 */
export interface CardActions {
  answer: CardVariant;
  discuss: CardVariant;
  alternatives: ReadonlyMap<string, CardVariant>;
}

/**
 * What the question cards of the mission at `mission` draw of their page's card buttons, by each
 * open question's Short Title, from the session's live read as it stands, the recipes and
 * selections as the page drawn now would show them; none while `open_questions.xml` does not read,
 * and undefined while the read lists no such mission. Nothing is read from disk.
 */
export function cardActions(context: vscode.ExtensionContext, mission: string): Map<string, CardActions> | undefined {
  if (current === undefined || !current.live.some((each) => each.path === mission)) {
    return undefined;
  }
  const shown = current;
  const documents = shown.documents.get(mission) as MissionDocuments;
  const cards = new Map<string, CardActions>();
  if (documents.questions.state !== 'read') {
    return cards;
  }
  const remembered = missionSelections(liveSelections(context, shown.live, shown.recipes), mission);
  const chosen = liveAlternativeSelections(context, shown.recipes);
  const variantOf = (post: ButtonPost): CardVariant =>
    post.state === 'offered' ? { variant: post.variants[post.selected], variants: post.variants.length } : { variants: 0 };
  const answer = variantOf(fixedButton(shown.recipes, 'answerQuestion', remembered.get(BUTTON_RECIPES.answerQuestion)).post);
  const discuss = variantOf(fixedButton(shown.recipes, 'discussQuestion', remembered.get(BUTTON_RECIPES.discussQuestion)).post);
  for (const question of documents.questions.questions) {
    const alternatives = new Map<string, CardVariant>();
    for (const alternative of question.alternatives) {
      const selected = alternativeSelection(chosen, mission, question.id, alternative.id);
      alternatives.set(alternative.id, variantOf(fixedButton(shown.recipes, 'answerWithAlternative', selected).post));
    }
    cards.set(question.id, { answer, discuss, alternatives });
  }
  return cards;
}

/**
 * Asks for a pause of the task run the mission at `mission` holds, `pause` true, or withdraws it,
 * false (`setPause`), posting every open window the running missions afresh, as the page's Pause
 * execution and Cancel pause do; undefined once done, and otherwise the words `pauseNotChanged`
 * gives: for a mission whose held run is none or not a task run, and for a file that cannot be
 * written or removed, with the cause.
 */
function changePause(mission: string, pause: boolean): string | undefined {
  let changed: boolean;
  try {
    changed = setPause(mission, pause);
  } catch (error) {
    postRunning();
    return pauseNotChanged(mission, pause, error instanceof Error ? error.message : String(error));
  }
  if (!changed) {
    return pauseNotChanged(mission, pause, NO_TASK_RUN);
  }
  postRunning();
  return undefined;
}

/** `value` escaped for a double-quoted HTML attribute. */
function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function nonce(): string {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let value = '';
  for (let index = 0; index < 32; index += 1) {
    value += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return value;
}

/**
 * The page shell `webview.html` is set to once, titled `title`: the stylesheet the mission windows,
 * the Settings window, and the input panel share and the page's scripts, `scripts`, loaded in
 * order: a mission window's, a finished mission's window's, and a See thinking window's the text renderer (`text.js`) and then its page script, the Settings
 * window's and the input panel's their page script alone; a mission window's root element carrying its mission's path `mission` as a data
 * attribute, which its page keeps in its saved state. The stylesheet centers the workflow diagram's row of blocks horizontally in the window,
 * as wide as the row itself and never wrapping or scrolling sideways, and under the `vertical` class
 * the page script sets when that row would overflow the window, it stacks the same blocks in a
 * centered column of equal width joined by the arrows turned downward, a block's name breaking onto
 * a second line only when the window is narrower than the block itself; the dashed, solid, filled, and pulsing
 * block rules hold in both layouts, as do those of a passed block, muted in the description colour
 * with a check before its name, and of a skipped one, muted and struck through with no check. The
 * status area beneath the diagram sticks to the top edge once the page is scrolled past it
 * (`position: sticky; top: 0`), over the editor's opaque background, its headline drawn as one
 * bordered, wrapping row with a thick left edge in the focus colour, and keeps its space while it
 * is out of sight, hidden under its `idle` class by `visibility` rather than taken out of the
 * layout, so its showing and hiding moves nothing on the page. The notices of what would stop a
 * run, beneath it, stand in one column, each with the notice's bordered left edge, the holders' paths
 * in the editor's font. It lays a mission page's two pane headers, Open questions and
 * Tasks, out as two columns of equal width that together fill the page's whole width,
 * the selected one underlined, with only the selected pane's content beneath them. It draws every
 * variant dropdown beside a button as its arrow alone, the selected name kept out of sight and
 * the opened list's options in the dropdown's colours, and the selected variant's name on its own
 * line beneath a button's name. Push buttons, the `recipe`, `action`, and `control` classes
 * alike, take three ranks. One shared rule draws every one secondary: the theme's secondary button
 * colour, its hover colour, and a 1px outline in the contrast border colour, else the foreground
 * colour, so it stands out against both the page and its own fill. A recipe button marked
 * `primary`, the one button the step the diagram fills offers, takes the theme's primary button
 * colour and its hover colour over that, its name in bold; an action marked `destructive`, the
 * Settings window's Delete and Reset, is unfilled, its text and outline in the error colour. The two pane headers and the dependency links keep looks
 * of their own, as does each harness's toggle in the Settings window, a switch drawn as a rounded
 * track with a knob at its right on the button colour while on and at its left on the input colour
 * while off. A harness's row there is its main part, which wraps, with the toggle beside it at the
 * right, taking no part in the wrapping, so it stays on the row's first line; the row's status icon
 * takes the passed colour or the error colour, and its Install and Update controls stand at the
 * right of the main part. The notice of a mission's last Auto-assign run stands beneath the Remaining tasks
 * heading with the notice's bordered left edge, each task it left on a line of its own with its
 * reason beside its title. In the Settings window the row of anchors to the sections sticks to the
 * top edge over the editor's opaque background, a line beneath it, each anchor in the link colour;
 * each of the six sections is a bordered block of its own with space between it and the next,
 * scrolled to beneath that row, its heading larger than the headings inside it and the line saying
 * what it holds muted beneath that heading; a section's and a recipe's heading carry their collapse
 * toggle before their text as a bare mark, the whole heading clickable, and whatever a collapsed
 * one hides is taken out of the layout; the filter box above the recipes under Variants takes the
 * theme's input colours, its line when nothing matches muted and in italics; and each variant
 * under Variants, a deleted one included, is a card of its own: its list indented under the
 * recipe's heading, a vertical line down the card's left edge, and a gap between one card and the
 * next. A mission page's introduction sets its title as a heading
 * with its goal control beside it on one line, the line stating the directory the mission holds
 * beneath them, in the body's colour and bold for a started mission and muted and in italics for a
 * defined one, and the goal's paragraphs and lists beneath that; the Discord connection mark after
 * the goal control is a muted tag, a refused connection's in the warning colour, taking no width
 * of its own in the row (a zero basis, its margin taking back the row's gap, its words indented
 * by it instead) and growing only into the room the row's line leaves, clipped to one line with an
 * ellipsis, so its drawing, rewording, or removal wraps and moves nothing else,
 * and the workflow diagram's heading stands above its blocks. The Tasks pane sets its two parts'
 * headings, the completed tasks' control beside the second on one line, with a gap between the
 * parts, and each task's heading in the body's size with a completed task's commit link and its
 * brief's or verified bar's paragraphs and lists beneath it, a remaining task's assignment line
 * between its heading and its brief, its values, source, and marks on one wrapping row, the source
 * muted, the earlier-brief mark in the warning colour, and an unassigned task's word in the error
 * colour, and beneath that line its pick control, its label muted and its dropdowns and remove
 * control on one wrapping row. A finished mission's window sets its
 * title as a heading with its path and finish date beneath it, and its Summary and Completed tasks
 * parts one beneath the other with a gap between them, each completed task drawn as the Tasks pane
 * draws one. A task's time, a completed task's and the live timer of the task in flight alike,
 * stands in its heading beside its title, muted, in the body's weight, with figures of one width. A
 * task's See thinking button stands on a line of its own beneath its heading. A See
 * thinking window sets the task's title as a heading with the session's harness, id, and transcript
 * path beneath it, an Antigravity session's line saying its interactive resume does not appear muted and in italics beneath
 * that, and the session's entries one beneath the other, each with a line down its left
 * edge, its label above it, the thinking muted and in italics, a message's line in the link colour,
 * an error's in the error colour, and context, a tool call, or a result as wrapping preformatted text
 * in the editor's font, the line saying what was left out of it muted beneath it. On a question card,
 * in the goal, in a task's brief or bar, on a finished mission's window, and on a See thinking
 * window a stretch of text the text renderer draws as code is set
 * in the editor's font on the theme's code-block background. The input panel sets its prompt above
 * a textarea as wide as the page, in the editor's font and the theme's input colours, its refusal
 * line beneath it in the error colour, keeping its space while empty, and Run and Cancel beneath.
 */
export function pageShell(webview: vscode.Webview, scripts: vscode.Uri[], title: string, mission?: string): string {
  const token = nonce();
  const carried = mission === undefined ? '' : ` data-mission="${escapeAttribute(mission)}"`;
  const policy = [
    "default-src 'none'",
    `style-src 'nonce-${token}'`,
    `script-src 'nonce-${token}' ${webview.cspSource}`,
  ].join('; ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style nonce="${token}">
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 0 1em; }
  .failure pre, .notice pre { white-space: pre-wrap; font-family: var(--vscode-editor-font-family); }
  .introduction { margin: 1em 0 0; }
  .introduction-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.8em; }
  .discord-mark { flex: 1 1 0; min-width: 0; margin-left: -0.8em; text-indent: 0.8em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .discord-mark .discord-tag { font-size: 0.85em; color: var(--vscode-descriptionForeground); border: 1px solid var(--vscode-descriptionForeground); border-radius: 3px; padding: 0 0.4em; }
  .discord-mark.discord-refused .discord-tag { color: var(--vscode-editorWarning-foreground); border-color: var(--vscode-editorWarning-foreground); }
  .introduction h2 { margin: 0; font-size: 1.3em; }
  .introduction .hold { margin: 0.3em 0 0; font-size: 0.95em; }
  .introduction .hold-started { font-weight: 600; }
  .introduction .hold-defined { color: var(--vscode-descriptionForeground); font-style: italic; }
  .introduction .goal { margin-top: 0.5em; }
  .introduction .goal p, .introduction .goal ul { margin: 0.4em 0; }
  .workflow { margin: 1em 0; }
  .workflow h3 { margin: 0 0 0.5em; }
  .workflow .flow { display: flex; flex-wrap: nowrap; align-items: center; gap: 0.4em; width: max-content; margin: 0 auto; }
  .workflow .block { border: 1px solid var(--vscode-descriptionForeground); border-radius: 4px; padding: 0.3em 0.8em; white-space: nowrap; }
  .workflow .block.optional { border-style: dashed; }
  .workflow .block.next { background: #9333ea; border-color: #9333ea; color: #ffffff; }
  .workflow .block.next.optional { border-color: #ffffff; }
  .workflow .block.next.running { animation: running-pulse 1.6s ease-in-out infinite; }
  .workflow .block.passed, .workflow .block.skipped { color: var(--vscode-descriptionForeground); opacity: 0.7; }
  .workflow .block.passed::before { content: '\\2713\\00a0'; }
  .workflow .block.skipped { text-decoration: line-through; }
  @keyframes running-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
  .workflow .arrow { opacity: 0.7; }
  .workflow.vertical .flow { flex-direction: column; align-items: stretch; gap: 0.2em; max-width: 100%; }
  .workflow.vertical .block { white-space: normal; text-align: center; }
  .workflow.vertical .arrow { align-self: center; transform: rotate(90deg); }
  .status-area { position: sticky; top: 0; z-index: 2; margin: 0 0 0.5em; background: var(--vscode-editor-background); }
  .status-headline { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3em 0.8em; min-height: 2.2em; padding: 0.3em 0.8em; border: 1px solid var(--vscode-focusBorder); border-left-width: 4px; background: var(--vscode-editor-background); box-sizing: border-box; }
  .status-headline.idle { visibility: hidden; }
  .status-headline .status-state { font-weight: bold; color: var(--vscode-focusBorder); }
  .status-headline .status-recipe { font-weight: bold; }
  .status-headline .status-variant, .status-headline .status-clock { color: var(--vscode-descriptionForeground); }
  .status-headline .status-clock { font-variant-numeric: tabular-nums; }
  .status-headline .status-task { flex: 1 1 12em; min-width: 0; overflow-wrap: anywhere; }
  .status-headline button.show-terminal { margin-left: auto; }
  .status-headline.ended.stopped { border-color: var(--vscode-editorWarning-foreground); }
  .status-headline.ended.stopped .status-state { color: var(--vscode-editorWarning-foreground); }
  .status-headline .status-separator, .status-headline .status-line { color: var(--vscode-descriptionForeground); }
  .status-answers { list-style: none; margin: 0 0 0.5em; padding: 0.2em 0.8em; }
  .status-answers .status-answer { margin: 0.15em 0; overflow-wrap: anywhere; }
  .status-answers .answered-word { font-weight: bold; }
  .run-controls .pause-pending { flex: 1 1 auto; min-width: 0; margin: 0; font-style: italic; color: var(--vscode-descriptionForeground); }
  .notice { border-left: 3px solid var(--vscode-inputValidation-warningBorder); padding: 0.2em 0.8em; }
  .stops { display: flex; flex-direction: column; gap: 0.4em; margin: 0 0 0.5em; }
  .stop-notice p, .stop-notice ul, .stop-notice pre { margin: 0.2em 0; }
  .stop-notice ul { padding-left: 1.2em; font-family: var(--vscode-editor-font-family); }
  .controls { display: flex; gap: 0.5em; margin-bottom: 0.5em; }
  button.recipe, button.action, button.control { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid var(--vscode-contrastBorder, var(--vscode-foreground)); padding: 0.3em 0.9em; cursor: pointer; font: inherit; }
  button.recipe:hover:not(:disabled), button.action:hover:not(:disabled), button.control:hover:not(:disabled) { background: var(--vscode-button-secondaryHoverBackground); }
  button.recipe.primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); font-weight: bold; }
  button.recipe.primary:hover:not(:disabled) { background: var(--vscode-button-hoverBackground); }
  button.action.destructive { background: none; color: var(--vscode-errorForeground); border-color: var(--vscode-errorForeground); }
  button.action.destructive:hover:not(:disabled) { background: var(--vscode-inputValidation-errorBackground, var(--vscode-toolbar-hoverBackground)); }
  button.recipe:disabled, button.action:disabled, button.control:disabled { opacity: 0.5; cursor: default; }
  button.action { white-space: nowrap; }
  .settings { margin-top: 1em; }
  .settings h4 { margin: 0.6em 0 0.3em; font-size: 1.15em; }
  .settings [hidden] { display: none; }
  .settings-nav { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 0.3em 1.2em; padding: 0.5em 0; background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); }
  .settings-nav a.section-anchor { color: var(--vscode-textLink-foreground); text-decoration: none; white-space: nowrap; }
  .settings-nav a.section-anchor:hover, .settings-nav a.section-anchor:focus-visible { color: var(--vscode-textLink-activeForeground); text-decoration: underline; }
  .settings .settings-section { border: 1px solid var(--vscode-panel-border); border-radius: 4px; margin: 1.2em 0; padding: 0.2em 1em 0.8em; scroll-margin-top: 3em; }
  .settings h4.collapsible, .variant-recipe h5.collapsible { display: flex; align-items: center; gap: 0.3em; cursor: pointer; user-select: none; }
  .settings button.toggle { order: -1; background: none; border: none; color: inherit; padding: 0 0.2em; min-width: 1.2em; cursor: pointer; font: inherit; }
  .settings button.toggle:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .settings .section-line { margin: 0.2em 0 0.7em; opacity: 0.8; }
  .settings input.variant-filter { box-sizing: border-box; width: 100%; max-width: 32em; margin: 0 0 0.8em; padding: 0.3em 0.5em; font: inherit; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--vscode-panel-border)); }
  .settings input.variant-filter:focus { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
  .settings .variant-filter-empty { opacity: 0.8; font-style: italic; }
  .harness-list { list-style: none; margin: 0 0 0.5em; padding: 0; }
  .harness-list li { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0.3em 0.8em; padding: 0.1em 0; }
  .harness-list .harness-main { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3em 0.8em; }
  .harness-list .harness-name { font-weight: 600; min-width: 8em; padding: calc(0.3em + 1px) 0; }
  .harness-list .harness-result { display: flex; align-items: baseline; gap: 0.4em; min-width: 0; }
  .harness-list .harness-icon { font-weight: bold; }
  .harness-list .harness-icon.passed { color: var(--vscode-testing-iconPassed, var(--vscode-charts-green)); }
  .harness-list .harness-icon.failed { color: var(--vscode-errorForeground); }
  .harness-list li.failed .harness-status { color: var(--vscode-errorForeground); }
  .harness-list .harness-status, .harness-list .harness-scopes { min-width: 0; overflow-wrap: anywhere; }
  .harness-list .harness-actions { margin-left: auto; display: flex; flex-wrap: wrap; gap: 0.5em; }
  .harness-list .harness-source { flex-basis: 100%; }
  .harness-list .harness-source p { margin: 0.2em 0; }
  .harness-list .harness-source pre { margin: 0.2em 0; white-space: pre-wrap; }
  .harness-list button.harness-switch { flex: none; position: relative; box-sizing: border-box; width: 2.4em; height: 1.3em; margin: 0.3em 0 0; padding: 0; border: 1px solid var(--vscode-contrastBorder, var(--vscode-descriptionForeground)); border-radius: 0.65em; background: var(--vscode-input-background); cursor: pointer; font: inherit; }
  .harness-list button.harness-switch::after { content: ''; position: absolute; top: 50%; left: 0.15em; width: 0.9em; height: 0.9em; border-radius: 50%; background: var(--vscode-descriptionForeground); transform: translateY(-50%); transition: left 0.1s ease; }
  .harness-list button.harness-switch[aria-checked="true"] { background: var(--vscode-button-background); border-color: var(--vscode-contrastBorder, var(--vscode-button-background)); }
  .harness-list button.harness-switch[aria-checked="true"]::after { left: calc(100% - 1.05em); background: var(--vscode-button-foreground); }
  .harness-list button.harness-switch:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  .harness-lists h5 { margin: 0.5em 0 0.2em; font-size: 1em; }
  .value-list { display: flex; align-items: center; flex-wrap: wrap; gap: 0.5em; padding: 0.15em 0; }
  .value-list .value-label { min-width: 5em; opacity: 0.8; }
  .value-list ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.4em; }
  .value-list li.chip { display: inline-flex; align-items: center; gap: 0.2em; border: 1px solid var(--vscode-panel-border); border-radius: 1em; padding: 0.05em 0.25em 0.05em 0.65em; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .value-list button.chip-remove { background: none; border: none; border-radius: 50%; color: inherit; padding: 0; width: 1.3em; height: 1.3em; line-height: 1; cursor: pointer; font: inherit; opacity: 0.75; }
  .value-list button.chip-remove:hover { opacity: 1; background: var(--vscode-toolbar-hoverBackground); }
  .value-list button.chip-remove:focus-visible { outline: 1px solid var(--vscode-focusBorder); opacity: 1; }
  .value-list li.value-empty { opacity: 0.7; }
  .harness-lists .harness-cannot-run { margin: 0 0 0.2em; color: var(--vscode-descriptionForeground); }
  .harness-lists.dimmed h5, .harness-lists.dimmed .value-label, .harness-lists.dimmed .value-name, .harness-lists.dimmed li.value-empty { opacity: 0.45; }
  .default-assignment .assignment-note { margin: 0.2em 0; opacity: 0.8; }
  .default-assignment .assignment-values { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.5em; padding: 0.15em 0; }
  .default-assignment .assignment-label { opacity: 0.8; }
  .run-assignments .assignment-note { margin: 0.2em 0; opacity: 0.8; }
  .run-assignments .assignment-values { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.5em; padding: 0.15em 0; }
  .run-assignments .assignment-label { opacity: 0.8; }
  .run-assignment h5 { margin: 0.5em 0 0.2em; font-size: 1em; }
  .variant-recipe h5 { margin: 0.6em 0 0.2em; font-size: 1em; }
  .variant-recipe .variant-note { margin: 0 0 0.2em; opacity: 0.8; }
  .variant-list { list-style: none; margin: 0 0 0 1em; padding: 0; display: flex; flex-direction: column; gap: 0.5em; }
  .variant-list li.variant { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.6em; }
  .variant-list li.variant-card { border-left: 2px solid var(--vscode-descriptionForeground); padding: 0.3em 0 0.3em 0.8em; }
  .variant-list .variant-origin { opacity: 0.8; }
  .variant-list .variant-default { font-weight: 600; }
  .variant-list li.deleted .variant-name { text-decoration: line-through; opacity: 0.7; }
  .variant-list .variant-actions { margin-left: auto; display: flex; gap: 0.3em; }
  .variant-lines { list-style: none; flex-basis: 100%; margin: 0.1em 0 0.3em; padding: 0 0 0 1em; }
  .variant-lines li.variant-line { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.4em; padding: 0.1em 0; }
  .variant-lines .line-text { flex: 1 1 20em; overflow-wrap: anywhere; font-family: var(--vscode-editor-font-family); }
  .variant-lines .line-label { flex: 1 1 20em; display: inline-flex; align-items: baseline; gap: 0.5em; overflow-wrap: anywhere; }
  .variant-lines .line-skill { font-family: var(--vscode-editor-font-family); }
  .variant-lines .line-interactive { opacity: 0.8; font-style: italic; }
  .variant-lines span.line-harness { opacity: 0.8; }
  .discord .discord-value { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.5em; padding: 0.2em 0; }
  .discord .discord-value .value-label { min-width: 7em; opacity: 0.8; }
  .discord .discord-status, .discord .discord-server, .discord .discord-category { min-width: 0; overflow-wrap: anywhere; }
  .discord .discord-status.failed { color: var(--vscode-errorForeground); }
  .discord .unset, .discord .discord-note { opacity: 0.8; font-style: italic; }
  .discord .discord-reading { opacity: 0.8; }
  .discord .discord-actions { margin-left: auto; display: flex; flex-wrap: wrap; gap: 0.3em; }
  .discord .discord-connection { min-width: 0; overflow-wrap: anywhere; }
  .discord .discord-connection.failed, .discord .discord-steps li.failed .discord-step { color: var(--vscode-errorForeground); }
  .discord .discord-steps { list-style: none; margin: 0.2em 0 0 7.5em; padding: 0; }
  .discord .discord-steps li { display: flex; align-items: baseline; gap: 0.4em; padding: 0.1em 0; }
  .discord .discord-steps .harness-icon { font-weight: bold; }
  .discord .discord-steps .harness-icon.passed { color: var(--vscode-testing-iconPassed, var(--vscode-charts-green)); }
  .discord .discord-steps .harness-icon.failed { color: var(--vscode-errorForeground); }
  .discord .discord-step { min-width: 0; overflow-wrap: anywhere; }
  .discord .discord-check { display: flex; align-items: baseline; gap: 0.5em; padding: 0.4em 0 0.2em; }
  .discord .discord-check .value-label { min-width: 7em; opacity: 0.8; }
  .discord .discord-check-body { flex: 1 1 auto; min-width: 0; }
  .discord .discord-check-body .checking { margin: 0; opacity: 0.8; }
  .discord .discord-check-list { list-style: none; margin: 0; padding: 0; }
  .discord .discord-check-list li { display: flex; align-items: baseline; gap: 0.4em; padding: 0.1em 0; }
  .discord .discord-check-list .harness-icon { font-weight: bold; }
  .discord .discord-check-list .harness-icon.passed { color: var(--vscode-testing-iconPassed, var(--vscode-charts-green)); }
  .discord .discord-check-list .harness-icon.failed { color: var(--vscode-errorForeground); }
  .discord .discord-check-list li.failed .discord-check-text { color: var(--vscode-errorForeground); }
  .discord .discord-check-text { min-width: 0; overflow-wrap: anywhere; }
  .pager { display: flex; align-items: center; gap: 0.8em; margin-bottom: 0.5em; }
  .pager .counter { font-variant-numeric: tabular-nums; min-width: 4em; text-align: center; }
  .card { border: 1px solid var(--vscode-panel-border); padding: 0.6em 0.8em; }
  .card h4, .card h5, .card h6, .card p, .card ul { margin: 0; padding: 0; }
  .card ul { list-style: none; }
  .card h4, .card h5, .card h6 { font-size: 1em; }
  .card-head { display: flex; align-items: center; gap: 0.6em; flex-wrap: nowrap; min-height: 2em; }
  .card-head .short-title { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .card-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.3em; }
  .card .slot { margin: 0; padding: 0.5em 0 0; border-top: 1px solid var(--vscode-panel-border); margin-top: 0.5em; }
  .card .slot h5 { margin-bottom: 0.2em; }
  .card code, .introduction code, .tasks code, .finished code, .thinking code { font-family: var(--vscode-editor-font-family); font-size: 0.95em; background: var(--vscode-textCodeBlock-background); padding: 0 0.2em; border-radius: 3px; }
  .card .question-text { box-sizing: border-box; border-top: none; margin-top: 0; }
  .alternative { margin: 0.4em 0 0; padding: 0; }
  .alternative-head { display: flex; align-items: center; gap: 0.6em; }
  .alternative-actions { display: flex; align-items: center; margin: 0.25em 0 0.2em; }
  .alternative.recommended h6 { color: var(--vscode-textLink-foreground); }
  .alternative-head .badge { font-size: 0.85em; padding: 0 0.5em; border-radius: 1em; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); white-space: nowrap; }
  .alternative p.rationale { margin-top: 0.35em; padding-left: 0.6em; border-left: 3px solid var(--vscode-textLink-foreground); font-style: italic; }
  .alternative + .alternative { margin-top: 0.7em; padding-top: 0.6em; border-top: 1px dashed var(--vscode-panel-border); }
  .alternative ul.points { margin-top: 0.35em; }
  .alternative li.advantage, .alternative li.drawback { margin: 0.2em 0 0; padding-left: 0.6em; border-left: 3px solid transparent; }
  .alternative li.advantage { border-left-color: var(--vscode-charts-green); }
  .alternative li.drawback { border-left-color: var(--vscode-charts-orange); }
  .alternative li .point-label { font-weight: bold; }
  .alternative li.advantage .point-label { color: var(--vscode-charts-green); }
  .alternative li.drawback .point-label { color: var(--vscode-charts-orange); }
  .panes { margin-top: 1em; }
  .pane-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; border-bottom: 1px solid var(--vscode-panel-border); }
  .pane-tabs button { min-width: 0; background: none; color: var(--vscode-foreground); border: none; border-bottom: 2px solid transparent; margin-bottom: -1px; padding: 0.4em 0.8em; cursor: pointer; font: inherit; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pane-tabs button:hover { background: var(--vscode-list-hoverBackground); }
  .pane-tabs button[aria-selected="true"] { border-bottom-color: var(--vscode-focusBorder); font-weight: 600; }
  .pane { padding-top: 0.6em; }
  .task-list { margin: 0; padding-left: 1.6em; }
  .task-progress { margin: 0 0 0.8em; font-weight: 600; font-variant-numeric: tabular-nums; }
  .task-list .task { margin: 0 0 0.8em; }
  .task-list .task.in-flight { padding: 0.3em 0.6em; border-left: 3px solid var(--vscode-progressBar-background); background: var(--vscode-list-inactiveSelectionBackground); border-radius: 2px; }
  .task-list .task-title { margin: 0; font-size: 1em; }
  .task-title .task-time { margin-left: 0.6em; font-weight: normal; opacity: 0.75; font-variant-numeric: tabular-nums; }
  .task-list .task-commit { margin: 0.2em 0; }
  .task-list .task-assignment { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.6em; margin: 0.2em 0; }
  .task-assignment .assignment-source { opacity: 0.8; }
  .task-assignment .assignment-earlier { font-style: italic; color: var(--vscode-editorWarning-foreground); }
  .task-assignment .assignment-unassigned { font-weight: 600; color: var(--vscode-errorForeground); }
  .task-list .task-pick { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.5em; margin: 0.2em 0 0.3em; }
  .task-pick .pick-label { opacity: 0.8; }
  .auto-assign-outcome { margin: 0 0 0.8em; }
  .auto-assign-outcome p, .auto-assign-outcome ul { margin: 0.2em 0; }
  .auto-assign-outcome ul { padding-left: 1.2em; }
  .auto-assign-left .left-reason { margin-left: 0.6em; opacity: 0.8; }
  .task-list .task-brief p, .task-list .task-brief ul, .task-list .task-bar p, .task-list .task-bar ul { margin: 0.3em 0; }
  .task-part + .task-part { margin-top: 1em; }
  .finished-head h2 { margin: 1em 0 0.2em; font-size: 1.3em; }
  .finished-facts { margin: 0 0 1em; opacity: 0.85; }
  .finished-actions { margin-bottom: 1em; }
  .finished-part + .finished-part { margin-top: 1em; }
  .finished-summary .summary-text p, .finished-summary .summary-text ul { margin: 0.3em 0; }
  .thinking-head h2 { margin: 1em 0 0.2em; font-size: 1.3em; }
  .thinking-facts { margin: 0 0 1em; opacity: 0.85; overflow-wrap: anywhere; }
  .thinking-note { margin: -0.6em 0 1em; font-style: italic; opacity: 0.85; }
  .entries { list-style: none; margin: 0; padding: 0; }
  .entries .entry { margin: 0 0 0.8em; padding-left: 0.8em; border-left: 2px solid var(--vscode-panel-border); }
  .entries .entry-label { margin: 0 0 0.2em; font-weight: 600; font-size: 0.9em; opacity: 0.85; }
  .entries .entry-body p, .entries .entry-body ul { margin: 0.3em 0; }
  .entries .entry-thinking { border-left-color: var(--vscode-descriptionForeground); }
  .entries .entry-thinking .entry-body { font-style: italic; opacity: 0.85; }
  .entries .entry-message { border-left-color: var(--vscode-textLink-foreground); }
  .entries .entry-error { border-left-color: var(--vscode-errorForeground); }
  .entries .entry-error .entry-label { color: var(--vscode-errorForeground); }
  .entries pre.entry-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--vscode-editor-font-family); font-size: 0.9em; }
  .entries .entry-omitted, .entries .entry-none { margin: 0.2em 0 0; font-style: italic; opacity: 0.7; }
  .task-list .task-thinking { margin: 0.2em 0; }
  .task-part-heading { margin: 0 0 0.5em; font-size: 1.05em; }
  .task-part-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.8em; margin: 0 0 0.5em; }
  .task-part-head .task-part-heading { margin: 0; }
  .recipes h4 { margin: 0.8em 0 0.3em; }
  .recipes .notice + .recipe-list { margin-top: 0.5em; }
  .recipe-list { display: flex; flex-direction: column; align-items: stretch; gap: 0.4em; }
  .recipe-row { display: flex; align-items: center; gap: 0.8em; }
  .recipe-description { flex: 1 1 auto; min-width: 0; opacity: 0.85; }
  .recipe-entry { display: inline-flex; align-items: stretch; gap: 0.2em; }
  select.recipe-variant { -webkit-appearance: none; appearance: none; box-sizing: border-box; width: 1.8em; min-width: 1.8em; padding: 0; cursor: pointer; font: inherit; color: transparent; border: 1px solid var(--vscode-dropdown-border); background-color: var(--vscode-dropdown-background); background-image: linear-gradient(45deg, transparent 50%, var(--vscode-dropdown-foreground) 50%), linear-gradient(135deg, var(--vscode-dropdown-foreground) 50%, transparent 50%); background-position: calc(50% - 0.2em) 55%, calc(50% + 0.2em) 55%; background-size: 0.4em 0.4em; background-repeat: no-repeat; }
  select.recipe-variant option { color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); }
  button.recipe .recipe-variant-name, button.action .recipe-variant-name { display: block; font-size: 0.85em; opacity: 0.8; }
  .alternative-actions button.action .recipe-variant-name { display: inline; margin-left: 0.5em; }
  button.recipe .recipe-variant-origin, button.action .recipe-variant-origin { display: block; font-size: 0.8em; font-style: italic; opacity: 0.7; }
  .alternative-actions button.action .recipe-variant-origin { display: inline; margin-left: 0.5em; }
  .recipe-unknown { border: 1px dashed var(--vscode-inputValidation-warningBorder); padding: 0.3em 0.9em; opacity: 0.85; }
  .input-panel { display: flex; flex-direction: column; gap: 0.5em; margin: 1em 0; }
  .input-panel .input-prompt { margin: 0; }
  .input-panel textarea.input-value { box-sizing: border-box; width: 100%; min-height: 12em; resize: vertical; padding: 0.4em; font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--vscode-panel-border)); }
  .input-panel textarea.input-value:focus { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
  .input-panel .input-refusal { margin: 0; min-height: 1.2em; color: var(--vscode-errorForeground); }
  button.link { background: none; border: none; padding: 0; color: var(--vscode-textLink-foreground); cursor: pointer; font: inherit; text-decoration: underline; }
</style>
</head>
<body>
<div id="root"${carried}></div>
${scripts.map((script) => `<script nonce="${token}" src="${webview.asWebviewUri(script).toString()}"></script>`).join('\n')}
</body>
</html>`;
}
