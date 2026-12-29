// The mission windows: one webview panel in the editor area per mission, opened by a click on the
// mission's row in the side-bar view (`missionTree.ts`) through the hidden open-mission command,
// which reveals the mission's window when one is already open, so several missions' windows stand
// open at once, never two for one mission. Each window's `webview.html` is set once, to a page
// shell whose scripts, the text renderer and then the page script, loaded from the output
// directory through `asWebviewUri` under a content security policy, the page script posting a
// ready message on every load and drawing what the extension answers: that one mission's page,
// with no tab row, no refresh control, and no starting row's button, those belonging to the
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
// completed tasks whose rows draw a Show thinking button, each a task with a session remembered for
// its title on the mission (`taskSessions.ts`) whose transcript, a Codex session's its rollout file
// and an Antigravity session's the print the task run kept, stands on this machine (`thinkingSources`), a click opening that session's Show thinking window
// (`thinkingWindow.ts`) whether or not a run is going, a title the latest answer drew no button for
// opening nothing, and, while the mission's run is going, the buttons looked at afresh every
// `THINKING_POLL_MS`, so the task in flight gets its button once its session is reported and its
// transcript written; the task in flight of the mission's task run, while one goes, the task its
// session file reported last when it is among the remaining tasks, with the moment the run reached
// it (`missionTaskInFlight` in `runs.ts`), from which its row's live timer ticks, looked at afresh
// with the Show thinking buttons and posted no longer once the run ends; what the Show thinking button
// of its status area does while its run goes, posted with the running missions too, opening the
// running step's session (`runningStepThinking` in `thinkingWindow.ts`) or, during a task run, the
// running task's as that task's row does, or standing disabled for the cause posted, looked at afresh
// with the others, a click opening the session running as it arrives; each remaining task's assignment,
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
// the same title, re-titled on every successful live read, and carries the built-in codicon the
// project keeps for the mission (`icons.ts`) through a `ThemeIcon`, with no image file, whatever the
// state of the mission's run, in the colour kept for it (`colours.ts`), both drawn again on every
// re-read that keeps them (`tints.ts`). The mission windows open before a restart or a window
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
// carries is dropped at the next answer. The starting row and the bootstrap offer are the side-bar view's
// rows, which this module serves (`startingOffers`, `runStartingRow`, `pickStartingVariant`), their
// selection remembered once per project in `workspaceState` under a key of its own, as is that of each
// action on an existing idea (`ideaButtons`, `promotionOffer`), which the ideas' windows
// (`ideaWindow.ts`) and their rows run. The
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
// and discuss-in-mission-context buttons. The
// Short Title and the Alternative Id come from the card clicked, the answer text, the idea, and
// the issue description each from the input panel (`inputPanel.ts`), an editor tab holding one
// textarea with Run and Cancel, every other typed value from VS Code's own input box, one line per
// value, and each value reaches its line only as its `GURITA_*` session variable. Every one of these
// clicks, a recipe button's, a fixed-name button's, and a starting row's, starts its run
// through `startAction` (`runs.ts`), which sends a variant's last line opening with
// `claude-desktop` to Claude Desktop instead, its prompt built with the typed values written in, a
// one-line variant creating no terminal and holding no run, and a chain sending its last line once
// its earlier lines finished in their tracked run. The discuss button always asks for an optional discussion note,
// the one value a box accepts empty: a note typed is carried after the Short Title as
// `<Short Title>. <note>`, an empty one leaves the line as if it held no note, and Escape starts
// nothing. While a run started for a mission goes, a click on one of its page's action buttons, or
// one whose values are typed only then, starts nothing: it is handed to the queue, which places it
// directly behind that run (`placedBehindRun`). Only a conversation, an action whose selected variant
// holds an interactive line, cannot be placed there, so the page draws its button disabled meanwhile,
// told by the `conversation` its entry is posted with. The page also pulses its
// workflow diagram's filled block, and shows beneath the diagram its status area, whose headline
// names the action the run was started as, the variant the click ran, and the clock since the
// action started, out of the run's note posted with the running missions (`runNotes` in `runs.ts`),
// adds during a task run the title of the task in flight, and carries a `Show terminal` control,
// whose click brings the run's terminal forward and gives it the focus (`bringRunTerminal`), the
// headline's space reserved while no run is going, so its showing moves nothing on the page; once
// the run has ended, the headline says what it did, finished or stopped, for a stopped chain its
// recipe line and that line's skill, and how many questions it answered, out
// of the mission's last run posted with the running missions and with every
// page (`lastRunReports` in `runs.ts`) until its next run starts, while
// its two pane headers and every other mission's window stay enabled. A run's start, its end at its end file, and its terminal's close post every shown window its page afresh from the
// session's live read (`postPages`), so the block the running recipe declares is filled, and its
// recipes listed, from the run's start, and the step the documents and the review commits choose
// is back from its end. The page's Pause execution button is posted with the page and the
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
// buttons' and starting row's dropdowns as a disabled harness's is, whatever its state.
// Every edit the window makes re-reads the recipes and posts every shown mission window again, the
// failure state again while it stands, so the pages' dropdowns and the fixed-name buttons'
// dropdowns and labels show it at once.
// The
// extension posts the
// paths of the missions with a running runner to every open window when a run starts, when it ends,
// when its terminal closes, and with every redraw, so a hidden window shown again draws them too; a click
// on a conversation that still reaches the extension for such a mission is refused, and that run's
// terminal shown. Each time a mission's
// window becomes the active editor while that mission's run is going, whether opened afresh by a
// click on its row, revealed by one, or reached through its editor tab or keyboard navigation
// between editors, read from the panel's view-state change, that run's terminal is brought
// forward without taking the focus, and the `Show terminal` control of the page's status area
// brings it forward on a click, the focus going to it. When a run's terminal
// closes the live missions are re-read and the fresh parse posted to every shown window. While the
// terminal of a promotion started from an idea's row or window, or of a New idea run, is open, the
// first full re-read that lists a mission the live read did not list when the run started, the one
// the file or git watcher prompts as the definition lands, opens that mission's window by itself, as
// a click on its row would open it. A New idea run opens its idea's window so too, once, on the first
// re-read, a full one or the ideas' alone, that lists an idea beyond those found at its start, that
// window taking no keyboard focus (`onIdeaMade`). A re-read started once the terminal closed opens
// nothing for the run, unless it is the one kept in place of a re-read still under way at the close.
// A mission made by a promotion the queue runs (`queuedPromotion`) opens no window, whichever such
// terminal is open.
//
// The live read belongs to the extension's session, not to any window: the extension reads no
// mission and watches no file until the side-bar view is first resolved, a Gurita command first
// runs, a window is restored after a reload, or the extension activates (`extension.ts`) in a window
// whose project is connected to Discord or whose run queue holds a node that is due, and whichever comes first starts the session's live read, which, with the file system watchers over the mission documents and the ideas under
// the project root and the one over its git state, created with the first live read that succeeds, lasts until the extension
// deactivates, released neither when a window is hidden nor when every window is closed. The
// watchers' events are debounced so that a burst of writes causes one re-read, made whatever is
// visible. A change to a mission's requirements file, question document, or task list re-reads
// that mission's documents in process against the live list last read, its introduction's title
// and goal among them, reading its scope gate and its mission files' changes afresh, choosing its next step, and with it the recipes its page lists, and its
// default pane and counting its review commits afresh, and creating or deleting a
// `requirements.md`, or changing a `TASKS_TODO.md`, also re-runs `missions.py live`. The project's
// ideas (`ideas.ts`), each with its document's parts, its title, and its state, are held in the same
// read: every full re-read reads them, and an idea made, changed, or removed re-reads them alone.
// The idea whose handover mark names a live mission is what that mission's page draws its Open idea
// control for (`missionIdea`), a click on it having the idea's window opened (`onIdeaAsked`).
// The settings jump beside each of a page's buttons that runs a recipe, and beside Auto-assign, has
// the Settings window opened where that action is set in the same way (`onSettingsAsked`), and so has
// the one beside each button of an idea's window (`askSettings`).
// A re-read posts to a window only while it is shown, a burst's only to the windows of the missions
// it touched and of those whose idea it found or lost; a hidden window's page is drawn from the current read by the ready message it posts
// when shown, so no stale flag is kept. A further watcher covers the repository's git state, the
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

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { MissionDocuments, TaskPart, readMissionDocuments } from './documents';
import { LiveMission, LiveRead, gitDirectories, holdStatement, projectRoot, readLive } from './live';
import {
  BUTTON_RECIPES,
  PageEntry,
  PageRecipe,
  PageVariantChoice,
  Recipe,
  TASK_RUN_RECIPE,
  buttonAction,
  buttonRecipe,
  isConversation,
  markPrimary,
  ownRecipesFile,
  pageRecipes,
  projectRecipesFile,
  readRecipes,
  selectedChoice,
  stageRecipes,
  variantChoices,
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
import {
  EventEffect,
  FileEventKind,
  IDEAS_WATCHED_PATTERN,
  RefreshBatch,
  RefreshQueue,
  WATCHED_PATTERN,
  eventEffect,
  gitEventEffect,
  gitWatches,
  ideaEventEffect,
} from './refresh';
import { IdeasRead, missionIdea, readIdeas } from './ideas';
import { OPTIONAL_PLACEHOLDERS } from './placeholders';
import { askInPanel } from './inputPanel';
import { queueRefusal } from './queueVariants';
import { bridgeState, onBridgeState } from './discordBridge';
import { GatewayState } from './discordGateway';
import {
  PostedLastRun,
  PostedRun,
  RunEndNotice,
  RunSubject,
  bringRunTerminal,
  lastRunReports,
  missionTaskInFlight,
  pausingMissions,
  refuseWhileRunning,
  runningIdeas,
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
import { IDEA_BUTTONS, IdeaButton, MISSION_ACTIONS, MISSION_BUTTONS, MissionAction, PANEL_VALUES, PROMPTS, QUESTION_BUTTONS, QuestionButton } from './typedValues';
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
import {
  PostedRunThinking,
  RunThinking,
  ThinkingSource,
  openThinkingWindow,
  tintThinkingWindows,
  postedRunThinking,
  runningStepThinking,
  sameRunThinking,
  sessionNotReported,
  transcriptNotWritten,
} from './thinkingWindow';
import { QueuedRun, storedCanvasQueue } from './canvasQueue';
import { canvasWork } from './canvasWork';
import { keepColours } from './colours';
import { keepIcons } from './icons';
import { standingOf } from './keptMarks';
import { drawTab, missionLook, storedLooks } from './tints';

/** The view type of every mission window. */
export const MISSION_VIEW_TYPE = 'gurita.mission';

/** What stands between a colliding mission window's title and its mission's scope on its editor tab. */
export const TAB_SCOPE_SEPARATOR = ' — ';

/** The command a click on a mission's row in the side-bar view runs with its path, opening or revealing that mission's window, and which the Command Palette offers with no path. */
export const OPEN_MISSION_COMMAND = 'gurita.openMission';

/** The placeholders a mission page holds a value for: the mission's own path. */
const PAGE_PLACEHOLDERS = ['path'];

/** A button on a question's card, and one among a mission page's mission-wide actions, as `typedValues.ts` names them. */
export type { MissionAction, QuestionButton };

/** The starting row of the side-bar view, or its bootstrap offer row. */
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
  | { type: 'openIdea'; mission: string }
  | { type: 'openSettings'; mission: string; recipe?: string; button?: PageButton | 'answerWithAlternative' | 'autoAssign' }
  | { type: 'selectButtonVariant'; button: FixedButton; mission: string; variant: string }
  | { type: 'selectAlternativeVariant'; mission: string; question: string; alternative: string; variant: string }
  | { type: 'pickTask'; mission: string; title: string; kind: PickKind; value: string }
  | { type: 'removePick'; mission: string; title: string }
  | { type: 'autoAssign'; mission: string }
  | { type: 'pauseExecution'; mission: string; pause: boolean }
  | { type: 'seeThinking'; mission: string; title: string }
  | { type: 'showTerminal'; mission: string }
  | { type: 'showThinking'; mission: string };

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

/** One of the twelve actions outside the recipe list, each running the recipe of its fixed name. */
type FixedButton = keyof typeof BUTTON_RECIPES;

/**
 * A fixed-name button on a mission's page, its dropdown's selection remembered per recipe on that
 * mission; the answer-with-alternative buttons, one per alternative, each with a dropdown and a
 * selection of its own, are posted apart.
 */
type PageButton = Exclude<FixedButton, MissionButton | IdeaAction | 'answerWithAlternative'>;

/** An action that runs on an existing idea: the four of its own, and the promotion to a mission, which its row in the side-bar view offers too. */
export type IdeaAction = IdeaButton | 'promoteIdea';

/** The actions an idea's window posts a button for. */
const IDEA_ACTIONS: readonly IdeaAction[] = ['reviewIdea', 'askIdea', 'promoteIdea', 'inputIdeaQuestion', 'inputIdeaDecision'];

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
      /** Set while that variant holds an interactive line (`isConversation`): the button is drawn disabled while a run goes. */
      conversation?: true;
    }
  | { state: 'disabled'; cause: string };

/** What each fixed-name button runs, by the button; a button whose recipe cannot be read or run is left out. */
type FixedButtons = Partial<Record<FixedButton, FixedButtonEntry>>;

/** What the latest answer posted for a fixed-name button, which its click and its dropdown's selection are checked against. */
export type ButtonPost =
  | { state: 'offered'; recipe: string; lines: string[]; variants: string[]; selected: number }
  | { state: 'disabled' }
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
 * fixed-name buttons, the titles of the remaining and completed tasks whose rows draw a Show
 * thinking button, the remaining task in flight of its task run, left out while none is, and the
 * path of the idea it was promoted from, left out where none is found (`missionIdea`).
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
    idea?: string;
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
      /** What the status area's Show thinking button does while the mission's run goes; left out while none does. */
      runThinking?: PostedRunThinking;
      /** The status area's line on what waits in the queue for the mission (`canvasWork.ts`); left out while nothing does. */
      queued?: string;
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
      /** What the status area's Show thinking button does while the run of the window's mission goes; left out while none does. */
      runThinking?: PostedRunThinking;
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
 * task whose row drew a Show thinking button opens, by the task's title, the task in flight it
 * posted, none when it posted none, what its status area's Show thinking button was last posted
 * to do, by this answer or with the running missions since, none while no run goes, and the path of
 * the idea its title row's Open idea control opens, none when it drew none.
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
  runThinking?: RunThinking;
  idea?: string;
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
  /** The project's ideas as last read. */
  ideas: IdeasRead;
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

/** The watchers over the mission documents, the ideas, and the git state, and the project root they were created over. */
let watcher: { root: string; disposables: vscode.Disposable[] } | undefined;

/**
 * The debounce gathering the watcher's events into one re-read, created when the session's live
 * read starts and kept until the extension deactivates: undefined until the side-bar view is first
 * resolved, a Gurita command first runs, or activation starts the read.
 */
let queue: RefreshQueue | undefined;

/** The number of full re-reads started, so only the latest one started posts its answer. */
let reads = 0;

/** The number of the latest full re-read that settled, so a ready message knows whether one is still under way. */
let settled = 0;

/** What is called after every re-read the session's live read keeps, a full one or a burst's. */
const readListeners: (() => void)[] = [];

/** What waits for the latest full re-read started to settle (`untilReadSettled`). */
const settling: (() => void)[] = [];

/** What is called after every change to the variants remembered once per project. */
const startingListeners: (() => void)[] = [];

/** The number of re-reads of the ideas alone under way. */
let ideaReads = 0;

/** What is called with the path of each idea a New idea run made, as the first re-read lists it. */
const ideaMadeListeners: ((idea: string) => void)[] = [];

/** What is called with the path of the idea a mission page's Open idea control was clicked for. */
const ideaAskedListeners: ((idea: string) => void)[] = [];

/** What is called with where the Settings window is to open at each click on a settings jump of a mission's or an idea's page. */
const settingsAskedListeners: ((target: AskedSettings) => void)[] = [];

/**
 * One run whose subject's window opens by itself, a promotion of an idea or a New idea run, whose
 * conversation may define a mission too: the paths of the live missions it found when it started,
 * each mission whose window opened since added; for a New idea run, the paths of the ideas it found,
 * until the one idea it opens was listed; and whether its terminal closed while a re-read started
 * before the close was still under way.
 */
interface OpeningRun {
  missions: Set<string>;
  ideas?: Set<string>;
  /** The idea it promotes, left out for a New idea run. */
  promotes?: string;
  closing: boolean;
}

/**
 * The opening runs whose terminal is open, or closed while a re-read started before the close
 * was under way, which the next full re-read kept stands in for: every full re-read the session
 * keeps opens the window of each live mission it lists that one of them did not find, and every
 * re-read of the ideas the window of the idea a New idea run among them made.
 */
const openingRuns = new Set<OpeningRun>();

/** The ideas whose promotion the queue started in this session. */
const queuedPromotions = new Set<string>();

/**
 * What the side-bar view's starting row and bootstrap offer row last drew, which a row's click runs,
 * undefined before the view first drew them and from each redraw asked for until the view draws them
 * again, which a view that is not shown does not.
 */
let drawnOffers: Record<MissionButton, StartingOffer> | undefined;

/**
 * One live mission as the session's live read holds it: its documents and what its workflow draws,
 * its step the running recipe's while a run the extension started goes for it (`drawnWorkflow`).
 */
export interface SessionMission {
  mission: LiveMission;
  documents: MissionDocuments;
  workflow: MissionWorkflow;
  /** The step its documents and commits choose (`nextStep`), whatever runs, left out where none could be chosen. */
  chosen?: WorkflowStep;
  /** What would stop a run of it, as last read, left out while not read. */
  stops?: MissionStops;
}

/**
 * The session's live read: not yet settled, the live missions in the order printed and the project's
 * ideas, or the failure's cause.
 */
export type SessionRead =
  | { state: 'pending' }
  | { state: 'read'; missions: SessionMission[]; ideas: IdeasRead }
  | { state: 'failed'; cause: string };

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
        chosen: shown.workflows.get(mission.path)?.step,
        stops: shown.stops.get(mission.path),
      })),
      ideas: shown.ideas,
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
 * Calls `listener` after every change to a variant remembered once per project, for the
 * starting row or an idea's promotion, made from the side-bar view's QuickPick, or for a
 * button of a finished mission's or an idea's window, made from its dropdown, and after every edit in
 * the Settings window, which may change what any of them runs, until the returned disposable is disposed.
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

/** Tells every listener that what a control whose variant is remembered once per project runs may have changed. */
function startingChanged(): void {
  for (const listener of [...startingListeners]) {
    listener();
  }
}

/** Calls `listener` with the path of the idea a New idea run made, once for that run, after the re-read that first lists it, until the returned disposable is disposed. */
export function onIdeaMade(listener: (idea: string) => void): vscode.Disposable {
  ideaMadeListeners.push(listener);
  return {
    dispose(): void {
      const index = ideaMadeListeners.indexOf(listener);
      if (index >= 0) {
        ideaMadeListeners.splice(index, 1);
      }
    },
  };
}

/** Calls `listener` with the path of a mission's idea at each click on its page's Open idea control, until the returned disposable is disposed. */
export function onIdeaAsked(listener: (idea: string) => void): vscode.Disposable {
  ideaAskedListeners.push(listener);
  return {
    dispose(): void {
      const index = ideaAskedListeners.indexOf(listener);
      if (index >= 0) {
        ideaAskedListeners.splice(index, 1);
      }
    },
  };
}

/** Where a settings jump has the Settings window opened: at an action's recipe under Variants, or at Auto-assign's values. */
export type AskedSettings = { recipe: string } | 'run-assignments';

/** Calls `listener` with where the Settings window is to open at each click on a settings jump of a mission's or an idea's page, until the returned disposable is disposed. */
export function onSettingsAsked(listener: (target: AskedSettings) => void): vscode.Disposable {
  settingsAskedListeners.push(listener);
  return {
    dispose(): void {
      const index = settingsAskedListeners.indexOf(listener);
      if (index >= 0) {
        settingsAskedListeners.splice(index, 1);
      }
    },
  };
}

/** Tells every listener that a settings jump was clicked asking for the Settings window at `target`. */
export function askSettings(target: AskedSettings): void {
  for (const listener of [...settingsAskedListeners]) {
    listener(target);
  }
}

/** A click on an action's button, noted as it is made (`clickAction`), before anything is asked for it. */
export interface ActionClick {
  readonly subject: RunSubject;
  /** What the action runs, as the queue would hold it. */
  readonly run: QueuedRun;
  /** The lines of the variant clicked, none for the task run and Auto-assign. */
  readonly lines: readonly string[];
  /** The click's place among all clicks of the session: a later click has a higher one, whichever of them has its values typed first. */
  readonly order: number;
}

/** A click made while a run of its mission or idea goes, with the values it was given beside its path, for the queue to place directly behind that run. */
export type ClickBehindRun = ActionClick & { readonly values: Readonly<Record<string, string>> };

/** What is called with each click to place behind a run. */
const clickListeners: ((click: ClickBehindRun) => void)[] = [];

/** How many clicks were noted so far. */
let clicks = 0;

/** Calls `listener` with each click on an action to place directly behind the run going on its mission or idea, until the returned disposable is disposed. */
export function onClickBehindRun(listener: (click: ClickBehindRun) => void): vscode.Disposable {
  clickListeners.push(listener);
  return {
    dispose(): void {
      const index = clickListeners.indexOf(listener);
      if (index >= 0) {
        clickListeners.splice(index, 1);
      }
    },
  };
}

/**
 * Notes the click on the action `run`, in a variant of `lines`, on the mission or the idea `subject`,
 * or gives back undefined, the click refused, where a run of `subject` goes and the action cannot be
 * queued behind it: a conversation as `refuseWhileRunning` tells it, its button being drawn disabled
 * then, and any other in the queue's own words.
 */
export function clickAction(subject: RunSubject, run: QueuedRun, lines: readonly string[] = []): ActionClick | undefined {
  const click: ActionClick = { subject, run, lines, order: (clicks += 1) };
  return refusedBehindRun(click) ? undefined : click;
}

/** Whether a run of `subject` goes, whoever started it. */
function runGoing(subject: RunSubject): boolean {
  return typeof subject === 'string' ? runningMissions().includes(subject) : runningIdeas().includes(subject.idea);
}

/** Whether a run goes that the action `click` was made on cannot be queued behind, which is then told. */
function refusedBehindRun({ subject, run, lines }: ActionClick): boolean {
  if (!runGoing(subject)) {
    return false;
  }
  if (isConversation(lines)) {
    return refuseWhileRunning(subject);
  }
  const refusal = run.kind === 'recipe' ? queueRefusal(buttonAction(run.recipe) ?? run.recipe, { name: run.variant, lines }) : undefined;
  tell(refusal);
  return refusal !== undefined;
}

/**
 * Whether the click `click`, all its values given, is not to start a run now: while a run of its
 * mission or idea goes, also one that started since the click, it is handed to the queue, which
 * places it directly behind that run, or refused as `clickAction` refuses it. With none going it
 * gives back false, and whoever took the click starts the run at once.
 */
export function placedBehindRun(click: ActionClick, values: Readonly<Record<string, string>> = {}): boolean {
  if (!runGoing(click.subject)) {
    return false;
  }
  if (!refusedBehindRun(click)) {
    for (const listener of [...clickListeners]) {
      listener({ ...click, values });
    }
  }
  return true;
}

/** Tells every listener of each idea of `ideas`, made by a New idea run. */
function tellIdeasMade(ideas: readonly string[]): void {
  for (const idea of ideas) {
    for (const listener of [...ideaMadeListeners]) {
      listener(idea);
    }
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
 * started it yet: the live missions, every mission's documents, the ideas, and the recipes, the side-bar tree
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
 * of each running run, which the page's status area names (`runNotes`), and, to the window of a
 * mission among them, what its Show thinking button does (`missionRunThinking`). A hidden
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
    const runThinking = thinkingContext === undefined || current === undefined ? undefined : missionRunThinking(thinkingContext, current, each.mission);
    if (each.posted !== undefined) {
      each.posted.runThinking = runThinking;
    }
    void post(each.panel, { type: 'running', missions, taskRuns, pausing, runs, lastRuns, ...(runThinking === undefined ? {} : { runThinking: postedRunThinking(runThinking) }) });
  }
  watchThinking();
  for (const listener of [...runningListeners]) {
    listener();
  }
}

/** What is called each time the running missions are posted afresh: a run's start or end, a task of one beginning to wait for the user or waiting no more, and a pause requested or withdrawn. */
const runningListeners: (() => void)[] = [];

/**
 * Calls `listener` each time the running missions are posted afresh (`postRunning`), at a run's
 * start and end, as a task of one begins to wait for the user or waits no more, and at a pause requested or withdrawn from the page, whether or not a window is
 * open; the missions' posts in Discord are redrawn from it. Disposing removes it.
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
 * Keeps in the project's storage the colour and the icon of every live mission of `live` and every
 * idea of `ideas`, each handed out by its own set's order, neither choosing the other. Both updates
 * are made before this returns, so the redraws right after it find them.
 */
function keepStanding(context: vscode.ExtensionContext, live: readonly LiveMission[], ideas: IdeasRead): void {
  const standing = standingOf(live, ideas);
  void keepColours(context.workspaceState, standing);
  void keepIcons(context.workspaceState, standing);
}

/**
 * Draws on every open mission window's editor tab, shown or hidden, the codicon kept for its mission
 * in the colour kept for it, so a window opened before its mission had them takes them, and one whose
 * mission's changed follows; a window whose mission is no longer live keeps the ones it has.
 * The open Show thinking windows' tabs, of missions and ideas alike, are tinted with them.
 */
function tintWindows(context: vscode.ExtensionContext): void {
  const kept = storedLooks(context.workspaceState);
  for (const each of windows.values()) {
    drawTab(each.panel, missionLook(kept, each.mission));
  }
  tintThinkingWindows(context);
}

/**
 * Opens the window of the mission at `mission`, or reveals it when one is already open, starting the
 * session's live read when nothing has started it yet: a webview panel of its own in the active
 * editor column, its tab titled as `tabTitles` titles the mission from the session's read, else with
 * its path, and carrying the mission's codicon in its colour, beside every other
 * mission's window. Every successful live read re-titles and re-tints the open windows' tabs. A window created afresh is the active editor at once, and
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
 * The path a window's saved webview state, the state its page saved with `setState`, names under
 * `key`, the mission of a mission window or the idea of an idea's window, or undefined when the state
 * is missing or cannot be read: not an object, or what stands there not a path ending in a slash.
 */
export function savedPath(state: unknown, key: 'mission' | 'idea'): string | undefined {
  if (typeof state !== 'object' || state === null) {
    return undefined;
  }
  const saved = (state as Record<string, unknown>)[key];
  return typeof saved === 'string' && saved.length > 1 && saved.endsWith('/') ? saved : undefined;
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
  const mission = savedPath(state, 'mission');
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
 * Takes the panel `created` over as the window of the mission at `mission`: its tab
 * carrying the mission's codicon in its colour, the uncoloured rocket until a read hands the mission
 * both, its page shell titled `title` and
 * carrying the mission's path, and its listeners, the page's messages, its view-state changes, and
 * its disposal.
 */
function hookMissionWindow(context: vscode.ExtensionContext, mission: string, created: vscode.WebviewPanel, title: string): void {
  const scripts = vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
  drawTab(created, missionLook(storedLooks(context.workspaceState), mission));
  const win: MissionWindow = { mission, panel: created };
  windows.set(mission, win);
  created.webview.html = pageShell(created.webview, [vscode.Uri.joinPath(scripts, 'text.js'), vscode.Uri.joinPath(scripts, 'page.js')], title, { mission });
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
      } else if (message?.type === 'openIdea') {
        openPostedIdea(win, message.mission);
      } else if (message?.type === 'openSettings') {
        openActionSettings(win, message.mission, message.recipe, message.button);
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
      } else if (message?.type === 'showThinking') {
        openRunThinking(context, win, message.mission);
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
 * Watches the mission documents and the ideas under the project root `root`, and its git state beside them,
 * replacing the watchers created over another root. Each event is handed to the debounce as the
 * effect it asks for.
 */
function watch(root: string): void {
  if (watcher?.root === root) {
    return;
  }
  unwatch();
  const over = (pattern: string, effectOf: (root: string, file: string, kind: FileEventKind) => EventEffect | undefined): vscode.Disposable[] => {
    const created = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(root), pattern));
    const event = (kind: FileEventKind) => (uri: vscode.Uri) => {
      const effect = effectOf(root, uri.fsPath, kind);
      if (effect !== undefined) {
        queue?.add(effect);
      }
    };
    return [created.onDidCreate(event('created')), created.onDidChange(event('changed')), created.onDidDelete(event('deleted')), created];
  };
  const own = { root, disposables: [...over(WATCHED_PATTERN, eventEffect), ...over(IDEAS_WATCHED_PATTERN, ideaEventEffect)] };
  watcher = own;
  void watchGit(own);
}

/**
 * Watches the git state of the project root `own.root` beside its mission documents and ideas: the files that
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
 * The project's ideas are re-read beside them when the burst touched one, and alone when it touched
 * no mission, the window of an idea a New idea run made then opening, and each shown window whose
 * mission's idea is found now and was not before, or the other way round, is posted its page too.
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
  if (touched.length === 0 && !batch.ideas) {
    return;
  }
  const opening = [...openingRuns];
  const read = touched.map((mission) => ({ mission, documents: readMissionDocuments(shown.root, mission.path) }));
  ideaReads += batch.ideas ? 1 : 0;
  const [workflows, stops, completed, completions, ideas] = await Promise.all([
    Promise.all(read.map(({ mission, documents }) => readWorkflow(shown.root, mission, documents))),
    Promise.all(read.map(({ mission }) => readStops(context, shown.root, mission))),
    Promise.all(read.map(({ mission }) => readCompleted(context, shown.root, mission))),
    Promise.all(read.map(({ mission }) => readCompletions(shown.root, mission))),
    batch.ideas ? readIdeas(shown.root) : undefined,
  ]).finally(() => {
    ideaReads -= batch.ideas ? 1 : 0;
  });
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
  let made: string[] = [];
  if (ideas !== undefined) {
    made = madeIdeas(ideas, opening.filter((run) => openingRuns.has(run)));
    shown.ideas = ideas;
    keepStanding(context, shown.live, ideas);
    tintWindows(context);
  }
  readKept();
  tellIdeasMade(made);
  const paths = new Set(touched.map((mission) => mission.path));
  const moved = (each: MissionWindow): boolean => each.posted !== undefined && each.posted.idea !== missionIdea(shown.ideas, each.mission)?.path;
  await Promise.all(shownWindows().filter((each) => paths.has(each.mission) || moved(each)).map((each) => post(each.panel, publish(context, shown, each))));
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
export function readRecipeList(context: vscode.ExtensionContext, root = sessionRoot()): RecipeRead {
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
 * documents, what would stop a run of it, its completed tasks, and its task commits, the project's ideas, and the recipes
 * and what the remaining tasks' assignments are read against, keeps the fresh parse, or the failure state the live read gives, and
 * posts it to every mission window while it is shown, each its own mission's page, the notice that
 * its mission is no longer live, or the failure state. Only the latest re-read started keeps and
 * posts its answer, opening first the window of the idea a New idea run waiting when it started made
 * and of each live mission an opening run waiting then did not find.
 */
async function answer(context: vscode.ExtensionContext): Promise<void> {
  const sequence = ++reads;
  const opening = [...openingRuns];
  let made: string[] = [];
  let defined: string[] = [];
  try {
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const read: LiveRead = await readLive(folder, context.asAbsolutePath('bundled/missions.py'));
    if (sequence !== reads || queue === undefined) {
      return;
    }
    if (read.state === 'read') {
      const documents = new Map(read.missions.map((mission) => [mission.path, readMissionDocuments(read.root, mission.path)]));
      const [workflows, stops, completed, completions, ideas] = await Promise.all([
        Promise.all(read.missions.map((mission) => readWorkflow(read.root, mission, documents.get(mission.path) as MissionDocuments))),
        Promise.all(read.missions.map((mission) => readStops(context, read.root, mission))),
        Promise.all(read.missions.map((mission) => readCompleted(context, read.root, mission))),
        Promise.all(read.missions.map((mission) => readCompletions(read.root, mission))),
        readIdeas(read.root),
      ]);
      if (sequence !== reads || queue === undefined) {
        return;
      }
      const waiting = opening.filter((run) => openingRuns.has(run));
      made = madeIdeas(ideas, waiting);
      defined = definedMissions(read.missions, ideas, waiting);
      dropClosedRuns();
      watch(read.root);
      current = {
        root: read.root,
        live: read.missions,
        documents,
        workflows: new Map(read.missions.map((mission, index) => [mission.path, workflows[index]])),
        stops: new Map(read.missions.map((mission, index) => [mission.path, stops[index]])),
        completed: new Map(read.missions.map((mission, index) => [mission.path, completed[index]])),
        completions: new Map(read.missions.map((mission, index) => [mission.path, completions[index]])),
        ideas,
        recipes: readRecipeList(context, read.root),
        settings: readAssignmentSettings(context, read.root),
      };
      failure = undefined;
      keepStanding(context, read.missions, ideas);
      retitleWindows(read.missions);
      tintWindows(context);
    } else {
      dropClosedRuns();
      current = undefined;
      failure = read.cause;
    }
    settle(sequence);
    readKept();
    tellIdeasMade(made);
    for (const mission of defined) {
      openMissionWindow(context, mission);
    }
    await Promise.all(shownWindows().map((each) => postAnswer(context, each)));
  } finally {
    if (sequence === reads) {
      settle(sequence);
    }
  }
}

/** Notes the latest full re-read, the one of the number `sequence`, as settled, and lets go what waited for it. */
function settle(sequence: number): void {
  settled = sequence;
  settling.splice(0).forEach((go) => go());
}

/**
 * Waits until no full re-read of the session's live read is under way, starting that read when
 * nothing has: what it holds then is no older than the last run's end, which starts one, while
 * `sessionRead` gives the earlier read for as long as a newer one goes.
 */
export async function untilReadSettled(context: vscode.ExtensionContext): Promise<void> {
  startLiveRead(context);
  while (reads !== settled) {
    await new Promise<void>((resolve) => settling.push(resolve));
  }
}

/** Notes that the queue runs the promotion of the idea at `idea`, the window of whose mission is then not to open by itself. */
export function queuedPromotion(idea: string): void {
  queuedPromotions.add(idea);
}

/**
 * The paths of the live missions `live` that one of the opening runs `runs` did not find, each
 * listed once in the order printed and added to what every such run found, so each mission's window
 * opens once: none when no opening run is waiting or none of them made a mission. A mission the
 * queue's promotion of its idea made, the idea told by its mark in `ideas`, is noted as found and not
 * given; one no mark names yet while such a promotion goes may be its, and is left to the next re-read.
 */
function definedMissions(live: readonly LiveMission[], ideas: IdeasRead, runs: readonly OpeningRun[]): string[] {
  const promoting = runningIdeas().some((idea) => queuedPromotions.has(idea));
  const defined: string[] = [];
  for (const { path } of live.filter((mission) => runs.some((run) => !run.missions.has(mission.path)))) {
    const idea = missionIdea(ideas, path)?.path;
    if (idea === undefined && promoting) {
      continue;
    }
    runs.forEach((run) => run.missions.add(path));
    if (idea === undefined || !queuedPromotions.has(idea) || runs.some((run) => run.promotes === idea)) {
      defined.push(path);
    }
  }
  return defined;
}

/**
 * The paths of the ideas of `read` that the New idea runs among `runs` made: an idea one of them did
 * not find is taken as the one idea of the run started first of those, which then waits for no
 * other, and as found by the rest, so one run opens one window and one idea's window opens once.
 */
function madeIdeas(read: IdeasRead, runs: readonly OpeningRun[]): string[] {
  if (read.state !== 'read') {
    return [];
  }
  const made: string[] = [];
  for (const { path } of read.ideas) {
    const [maker, ...others] = runs.filter((run) => run.ideas !== undefined && !run.ideas.has(path));
    if (maker !== undefined) {
      maker.ideas = undefined;
      others.forEach((run) => run.ideas?.add(path));
      made.push(path);
    }
  }
  return made;
}

/** Drops every opening run whose terminal closed, once the full re-read that stood in for its last has settled. */
function dropClosedRuns(): void {
  for (const run of [...openingRuns]) {
    if (run.closing) {
      openingRuns.delete(run);
    }
  }
}

/**
 * Ends the opening run `run` at its terminal's close: dropped at once when no re-read is under
 * way, and otherwise kept for the next full re-read the session keeps, the one the close starts,
 * which stands in for the one started while the terminal was open.
 */
function closeOpeningRun(run: OpeningRun): void {
  if (reads === settled && ideaReads === 0) {
    openingRuns.delete(run);
  } else {
    run.closing = true;
  }
}

/**
 * Starts a run through `start`, which is handed what to call once the run's terminal closes and tells
 * whether a terminal was started, as an opening run: while a successful live read stands, the live
 * missions that read lists are noted as found, and, `opensIdea` set, its ideas too, and the window of
 * what the run makes beyond them opens by itself while its terminal is open. `promotes` is the idea a promotion runs on.
 */
export async function startOpeningRun(start: (closed?: () => void) => Promise<boolean>, { opensIdea = false, promotes }: { opensIdea?: boolean; promotes?: string }): Promise<void> {
  if (current === undefined) {
    await start();
    return;
  }
  const run: OpeningRun = { missions: new Set(current.live.map((mission) => mission.path)), ...(promotes === undefined ? {} : { promotes }), closing: false };
  if (opensIdea && current.ideas.state === 'read') {
    run.ideas = new Set(current.ideas.ideas.map((idea) => idea.path));
  }
  if (await start(() => closeOpeningRun(run))) {
    openingRuns.add(run);
  }
}

/**
 * The selections of the controls whose variant the project's `workspaceState` remembers once for the
 * project, the starting row's and the ideas' among them, by recipe name, every remembered variant its recipe in the merged list `read` no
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
 * side-bar view's starting row is redrawn, its recipe read afresh, and every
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
        variants: variantChoices(found.recipe, found.variants),
        selected: found.selected,
        ...(isConversation(lines) ? { conversation: true as const } : {}),
      },
      post: { state: 'offered', recipe: found.recipe.name, lines, variants: found.variants.map((variant) => variant.name), selected: found.selected },
    };
  }
  if (found.state === 'disabled') {
    return { entry: { state: 'disabled', cause: found.cause }, post: { state: 'disabled' } };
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
  const runThinking = missionRunThinking(context, shown, mission.path);
  const idea = missionIdea(shown.ideas, mission.path)?.path;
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
    ...(idea === undefined ? {} : { idea }),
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
    ...(runThinking === undefined ? {} : { runThinking }),
    ...(idea === undefined ? {} : { idea }),
  };
  thinkingContext = context;
  watchThinking();
  const discord = bridgeState();
  const queued = canvasWork(storedCanvasQueue(context.workspaceState), { kind: 'mission', path: mission.path })?.line;
  return {
    type: 'page',
    mission: page,
    running: runningMissions(),
    taskRuns: taskRunMissions(),
    pausing: pausingMissions(),
    runs: runNotes(),
    lastRuns: lastRunReports(),
    ...(runThinking === undefined ? {} : { runThinking: postedRunThinking(runThinking) }),
    ...(queued === undefined ? {} : { queued }),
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
 * A click on the Open idea control of the page of the mission window `win`, for the mission at
 * `mission`: has the window of the idea the latest answer drew it for opened or revealed, whether or
 * not a run is going, since it starts nothing. A mission the window does not show, or a page posted
 * with no idea, opens nothing.
 */
function openPostedIdea(win: MissionWindow, mission: unknown): void {
  const idea = postedFor(win, mission)?.idea;
  if (idea !== undefined) {
    for (const listener of [...ideaAskedListeners]) {
      listener(idea);
    }
  }
}

/**
 * A click on the settings jump beside a button of the page of the mission window `win`, for the
 * mission at `mission`: has the Settings window opened where that button's action is set, whether or
 * not a run is going, since it starts nothing. The button is a recipe the latest answer listed, by
 * its name `recipe`, or a fixed-name button or Auto-assign, by its key `button`. A mission the window
 * does not show, a recipe not listed, or any other button opens nothing.
 */
function openActionSettings(win: MissionWindow, mission: unknown, recipe: unknown, button: unknown): void {
  const posted = postedFor(win, mission);
  if (posted === undefined) {
    return;
  }
  let target: AskedSettings | undefined;
  if (button === 'autoAssign') {
    target = 'run-assignments';
  } else if (button === 'answerWithAlternative' || (PAGE_BUTTONS as readonly unknown[]).includes(button)) {
    target = { recipe: BUTTON_RECIPES[button as PageButton | 'answerWithAlternative'] };
  } else {
    const listed = posted.recipes.find((each) => each.name === recipe);
    target = listed === undefined ? undefined : { recipe: listed.name };
  }
  if (target !== undefined) {
    askSettings(target);
  }
}

/**
 * The session each task of the mission at `mission`, in the project at `root`, opens from its Show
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
 * Opens the Show thinking window of the task titled `title` the latest answer drew a Show thinking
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

/**
 * What the Show thinking button of the status area of the page of the mission at `mission` does now,
 * out of the read `shown`: undefined while no run of the mission goes; while its task run goes, opens
 * the session of the running task, the one whose row draws the live timer (`remainingInFlight`), as
 * that row's own button does (`thinkingSources`), a task reopened for the person included, since its
 * session stays the one reported; and while a chain or an Auto-assign run goes, what
 * `runningStepThinking` gives.
 */
function missionRunThinking(context: vscode.ExtensionContext, shown: Current, mission: string): RunThinking | undefined {
  if (!runningMissions().includes(mission)) {
    return undefined;
  }
  if (!taskRunMissions().includes(mission)) {
    return runningStepThinking(shown.root, mission);
  }
  const tasks = shown.documents.get(mission)?.tasks;
  const flying = tasks === undefined ? undefined : remainingInFlight(missionTaskInFlight(mission), tasks);
  if (tasks?.state !== 'read' || flying === undefined) {
    return { state: 'none', cause: sessionNotReported('task') };
  }
  const running: TaskPart = { state: 'read', remaining: tasks.remaining.filter((task) => task.title === flying.title) };
  const source = thinkingSources(storedTaskSessions(context.workspaceState), shown.root, mission, running, undefined).get(flying.title);
  return source === undefined ? { state: 'none', cause: transcriptNotWritten('task') } : { state: 'ready', source };
}

/**
 * A click on the Show thinking button of the status area of the mission window `win`'s page, for the
 * mission at `mission`: opens the Show thinking window of the session running now, not the one the
 * button was drawn for, or reveals it, so a click after the run moved on to its next step or a retry
 * opens the new one. With none to open now the page is posted afresh, its button following; a mission
 * the window does not show changes nothing.
 */
function openRunThinking(context: vscode.ExtensionContext, win: MissionWindow, mission: unknown): void {
  const posted = postedFor(win, mission);
  if (posted === undefined || current === undefined) {
    return;
  }
  const now = missionRunThinking(context, current, posted.mission);
  if (now?.state === 'ready') {
    openThinkingWindow(context, now.source);
  } else {
    void postWindow(context, win);
  }
}

/** How often, in milliseconds, the Show thinking buttons of a running mission's shown window are looked at afresh. */
export const THINKING_POLL_MS = 1000;

/** The extension's context as the latest answer was posted with, which the look at the Show thinking buttons posts with. */
let thinkingContext: vscode.ExtensionContext | undefined;

/** The timer of the look at the Show thinking buttons, standing while a mission has a running runner. */
let thinkingTimer: ReturnType<typeof setInterval> | undefined;

/**
 * Starts, while any mission has a running runner and none is going, the look at the Show thinking
 * buttons and the task in flight: every `THINKING_POLL_MS`, each shown window of a mission with a
 * running runner whose latest answer drew its buttons for other tasks or other sessions than
 * `thinkingSources` gives now, a session reported or a transcript written since, or posted another
 * task in flight than its task run now reports, or whose status area's button now opens another
 * session, opens none, or stands disabled for another cause (`missionRunThinking`), is posted its
 * answer again, so the task in flight gets its button and its live timer, and the status area's
 * button follows the step running, while it runs. The look stops once no mission has a running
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
      if (!same || !sameInFlight(flying, win.posted.inFlight) || !sameRunThinking(missionRunThinking(context, shown, win.mission), win.posted.runThinking)) {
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
 * an error notification. While a run of the mission goes, the click is placed directly behind it
 * instead (`placedBehindRun`). A mission the window does not show, or a recipe or variant the latest
 * answer did not list so on its page, starts nothing.
 */
function runRecipe(context: vscode.ExtensionContext, win: MissionWindow, mission: string, recipe: string, variant: unknown): void {
  const posted = postedFor(win, mission);
  const listed = postedEntry(win, mission, recipe, variant);
  if (posted === undefined || listed === undefined || listed.kind === 'unknown') {
    return;
  }
  const { name } = selectedChoice(listed);
  const click = clickAction(posted.mission, { kind: 'recipe', recipe: listed.name, variant: name }, listed.kind === 'runnable' ? listed.lines : []);
  if (click === undefined || placedBehindRun(click)) {
    return;
  }
  tell(runListed(context, posted.root, posted.mission, listed, name));
}

/**
 * Starts the runnable entry `listed`, a recipe as its variant named `chosen` draws it, for the mission
 * at `mission`, in the project at `root`, as a click on its button does and as the queue does at the
 * action's turn (`queueEngine.ts`): the task run
 * (`missionTaskRun`), the chain of a variant ending in the task run followed by Auto-assign and the
 * task run (`startPrepareAndExecute`), or the chain of its lines (`startAction`), filled with its path
 * and, for a queued action, `values`, its terminal standing once the call returns, or a one-line variant's send to Claude Desktop
 * under way. Gives back the words a refusal is told in, the page's own, or undefined once it
 * started, a run holding the mission refusing it as `refuseWhileRunning` tells.
 */
export function runListed(
  context: vscode.ExtensionContext,
  root: string,
  mission: string,
  listed: Exclude<PageEntry, { kind: 'unknown' }>,
  chosen: string,
  values: Readonly<Record<string, string>> = {},
): string | undefined {
  if (listed.kind === 'taskRun') {
    return missionTaskRun(context, root, mission, listed.name, chosen);
  }
  if (listed.endsInTaskRun === true) {
    return startPrepareAndExecute(context, root, mission, listed.name, listed.lines, chosen);
  }
  void startAction(context, root, mission, listed.name, listed.lines, { path: mission, ...values }, undefined, chosen);
  return undefined;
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
 * its page draws, and the task run starts at once, each task on its saved pick, its kept
 * auto-assign result, or the default, handed `AUTO_ASSIGN_SKIPPED` to print in its end. Otherwise
 * Auto-assign's run starts as a further runner process (`startMissionAutoAssign`), and once its
 * result is read and kept the task run starts as the `Complete tasks` button would start it, every
 * assignment resolved then, only when the step took a task (`tookSomething`): a step that took
 * nothing stops the chain before the task run, told in an error notification, while one that took
 * only some goes on, its left tasks on their pick, an earlier kept result, or the default, the
 * step's own end and the page naming them. Each run so started follows the one before it, taking
 * the mission's note over. A task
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
 * posts it for the mission at `mission`, or, while a run for that mission goes, places it directly
 * behind that run (`placedBehindRun`): the remaining tasks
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
  const click = clickAction(posted.mission, { kind: 'autoAssign' });
  if (click === undefined || placedBehindRun(click)) {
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
export function missionAutoAssign(context: vscode.ExtensionContext, root: string, mission: string): string | undefined {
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
 * closes, the outcome kept (`keepAutoAssignOutcome`), and then `kept`, when given, is called with
 * the outcome, whether its results could be written, and the run's terminal, the run's end signal
 * releasing the mission only once that call is made, so the task run it starts follows it unbroken.
 * Returns the cause the run could not be started, values, settings, a guideline, or a prompt that
 * cannot be read among them,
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
  const settle = (stood: boolean): Promise<boolean> => {
    let outcome: AutoAssignOutcome;
    try {
      outcome = stood ? readAutoAssignResult(result.read(), titles, handed) : noResultOutcome(titles, NO_RESULT_FILE);
    } catch (error) {
      outcome = noResultOutcome(titles, `its result file could not be read: ${error instanceof Error ? error.message : String(error)}`);
    }
    result.remove();
    return keepAutoAssignOutcome(context, mission, outcome, briefs).then((written) => {
      if (kept !== undefined && run !== undefined) {
        kept(outcome, written, run);
      }
      return written && tookSomething(outcome);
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

/** The placeholders an action on an existing idea holds a value for: the idea's path, what it is started on, and what is typed. */
function ideaPlaceholders(button: IdeaButton): readonly string[] {
  return ['idea path', ...IDEA_BUTTONS[button].selected, ...IDEA_BUTTONS[button].typed];
}

/** The placeholders each fixed-name button holds a value for, its click and its label alike. */
const BUTTON_PLACEHOLDERS: Record<FixedButton, readonly string[]> = {
  discussQuestion: ['path', 'Short Title', ...QUESTION_BUTTONS.discussQuestion.typed],
  answerQuestion: ['path', 'Short Title', ...QUESTION_BUTTONS.answerQuestion.typed],
  answerWithAlternative: ['path', 'Short Title', 'Alternative Id'],
  discussGoal: MISSION_BUTTONS.discussGoal.typed,
  promoteIdea: ['idea path'],
  discussTask: ['path', ...MISSION_ACTIONS.discussTask.typed],
  askMission: ['path', ...MISSION_ACTIONS.askMission.typed],
  bootstrap: MISSION_BUTTONS.bootstrap.typed,
  reviewIdea: ideaPlaceholders('reviewIdea'),
  inputIdeaQuestion: ideaPlaceholders('inputIdeaQuestion'),
  askIdea: ideaPlaceholders('askIdea'),
  inputIdeaDecision: ideaPlaceholders('inputIdeaDecision'),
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

/** What a fixed-name button's click runs, as the queue holds it. */
export function queuedRun({ name, variant }: PostedButtonRun): QueuedRun {
  return { kind: 'recipe', recipe: name, variant };
}

/**
 * Asks for each of `names` in the order given, and returns the values by placeholder name, or
 * undefined when the person dismisses a box or cancels or closes a panel. A long value, one of
 * `PANEL_VALUES`, is asked for in the input panel (`inputPanel.ts`), an editor tab holding one
 * textarea, which refuses blanks; every other in VS Code's own input box, one line, which for an
 * optional placeholder accepts an empty value and for every other asks for one. `starts` holds, by
 * placeholder name, the text a long value's panel opens on, there to be edited, one it does not name
 * opening empty.
 */
export async function askValues(
  context: vscode.ExtensionContext,
  names: readonly string[],
  starts: Readonly<Record<string, string>> = {},
): Promise<Record<string, string> | undefined> {
  const values: Record<string, string> = {};
  for (const name of names) {
    const panel = PANEL_VALUES[name];
    if (panel !== undefined) {
      const typed = await askInPanel(context, panel, PROMPTS[name].prompt, starts[name]);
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
 * standing on. While a run of the mission goes, once the values are typed, the action is placed
 * directly behind it instead, a conversation refused before anything is asked (`clickAction`,
 * `placedBehindRun`). A question the latest answer did not show, a mission the window does not show, a
 * variant it did not post the button standing on, a box dismissed with Escape, or a panel cancelled
 * or closed starts nothing.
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
  const recipe = postedButton(posted.buttons, button, variant);
  const click = recipe === undefined ? undefined : clickAction(mission, queuedRun(recipe), recipe.lines);
  if (recipe === undefined || click === undefined) {
    return;
  }
  const root = posted.root;
  const typed = await askValues(context, spec.typed);
  if (typed === undefined || placedBehindRun(click, { 'Short Title': question, ...typed })) {
    return;
  }
  await startAction(context, root, mission, recipe.name, recipe.lines, { path: mission, 'Short Title': question, ...typed }, undefined, recipe.variant);
}

/**
 * Runs the answer-with-alternative button of the alternative `alternative` on the card of the
 * question `question`, the Short Title and the Alternative Id both from the card clicked, the
 * lines those of the variant named `variant` the latest answer posted that alternative's own
 * dropdown standing on, or, while a run of the mission goes, places the action directly behind it.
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
  const recipe = postedRun(posted.alternatives.get(question)?.get(alternative), variant);
  const click = recipe === undefined ? undefined : clickAction(mission, queuedRun(recipe), recipe.lines);
  if (recipe === undefined || click === undefined || placedBehindRun(click, { 'Short Title': question, 'Alternative Id': alternative })) {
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
 * those of the variant named `variant` the latest answer posted the button standing on. While a run
 * of the mission goes, the action is placed directly behind it as a question card's is. A mission
 * the window does not show, a variant the latest answer did not post the button standing on, a panel
 * cancelled or closed, or a box dismissed with Escape starts nothing.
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
  const recipe = postedButton(posted.buttons, button, variant);
  const click = recipe === undefined ? undefined : clickAction(mission, queuedRun(recipe), recipe.lines);
  if (recipe === undefined || click === undefined) {
    return;
  }
  const root = posted.root;
  const typed = await askValues(context, MISSION_ACTIONS[button].typed);
  if (typed === undefined || placedBehindRun(click, typed)) {
    return;
  }
  await startAction(context, root, mission, recipe.name, recipe.lines, { path: mission, ...typed }, undefined, recipe.variant);
}

/**
 * The directory a starting row's run starts in: the project root the latest live read read, else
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
 * What the control `button`, a side-bar row or the promotion of an idea, runs, out of the merged list `read` and the variant
 * the project remembers for its recipe, as `buttonRecipe` offers it.
 */
function startingOffer(read: RecipeRead, button: MissionButton | 'promoteIdea', remembered: ProjectSelections): StartingOffer {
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

/** What the starting row and the bootstrap offer run, their recipes read afresh, each on the variant the project remembers. */
function readStartingOffers(context: vscode.ExtensionContext): Record<MissionButton, StartingOffer> {
  const read = readRecipeList(context);
  const remembered = projectSelections(context, read);
  return {
    bootstrap: startingOffer(read, 'bootstrap', remembered),
    discussGoal: startingOffer(read, 'discussGoal', remembered),
  };
}

/**
 * What the side-bar view's starting row and bootstrap offer row draw, their recipes read afresh, noted as what
 * a row's click runs.
 */
export function startingOffers(context: vscode.ExtensionContext): Record<MissionButton, StartingOffer> {
  drawnOffers = readStartingOffers(context);
  return drawnOffers;
}

/** Forgets what the side-bar view's rows last drew, as a redraw of the view is asked for: what they ran may have changed. */
export function forgetStartingOffers(): void {
  drawnOffers = undefined;
}

/** Whether what the side-bar view's rows run stands as they last drew it. */
export function startingOffersDrawn(): boolean {
  return drawnOffers !== undefined;
}

/** The error notification a New idea asked for with no folder open is answered with. */
export const NEW_IDEA_NO_FOLDER = 'New idea was not started: no folder is open in this window, so there is no project to keep the idea in.';

/**
 * Runs the side-bar view's row `button` on the variant it last drew, or, where the view has not drawn
 * it, as when the Command Palette runs New idea with the view not shown, on the one it would draw,
 * its recipe read afresh: for New idea the idea, typed
 * into the input panel, and for the bootstrap offer row nothing typed. Either run belongs to
 * nothing. New idea with no folder open tells so in an error notification and asks for nothing. A row drawn with no variant, or whose recipe cannot be read or run,
 * tells why in an error notification, and a panel cancelled or closed
 * starts nothing. A New idea run is an opening run (`startOpeningRun`): while its terminal is open
 * the window of the idea it opens opens by itself, without taking the keyboard focus, and so does
 * that of a mission defined in its conversation, as the active editor.
 */
export async function runStartingRow(context: vscode.ExtensionContext, button: MissionButton): Promise<void> {
  const spec = MISSION_BUTTONS[button];
  if (spec === undefined) {
    return;
  }
  if (button === 'discussGoal' && (vscode.workspace.workspaceFolders?.length ?? 0) === 0) {
    void vscode.window.showErrorMessage(NEW_IDEA_NO_FOLDER);
    return;
  }
  const offer = (drawnOffers ?? readStartingOffers(context))[button];
  if (offer.state !== 'offered') {
    void vscode.window.showErrorMessage(offer.cause);
    return;
  }
  const typed = await askValues(context, spec.typed);
  if (typed === undefined) {
    return;
  }
  const variant = offer.variants[offer.selected];
  const root = await startingRoot();
  const start = (closed?: () => void): Promise<boolean> => startAction(context, root, undefined, offer.recipe, variant.lines, typed, closed);
  if (button === 'discussGoal') {
    await startOpeningRun(start, { opensIdea: true });
  } else {
    await start();
  }
}

/**
 * Offers the variants the side-bar view's row `button` can run in a QuickPick, each by its
 * name with its harness, model, and effort beside it and the one selected marked, and remembers
 * the variant picked once per project without starting a run; every listener is told. A control
 * with no variant to offer tells why in an error notification, and a QuickPick dismissed remembers
 * nothing.
 */
export async function pickStartingVariant(context: vscode.ExtensionContext, button: MissionButton): Promise<void> {
  if (MISSION_BUTTONS[button] !== undefined) {
    await pickOffered(context, readStartingOffers(context)[button]);
  }
}

/** Offers the variants `offer` holds in a QuickPick and remembers the one picked, as `pickStartingVariant` says. */
async function pickOffered(context: vscode.ExtensionContext, offer: StartingOffer): Promise<void> {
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
 * What the promotion's control on an idea's row in the side-bar view runs, its recipe read afresh,
 * on the variant the project remembers for it, the one the promotion's button in every idea's window
 * stands on too.
 */
export function promotionOffer(context: vscode.ExtensionContext): StartingOffer {
  const read = readRecipeList(context);
  return startingOffer(read, 'promoteIdea', projectSelections(context, read));
}

/** Offers the promotion's variants in a QuickPick, as `pickStartingVariant` offers a starting row's. */
export async function pickPromotionVariant(context: vscode.ExtensionContext): Promise<void> {
  await pickOffered(context, promotionOffer(context));
}

/**
 * What the buttons of an idea's window run, their recipes read afresh, as `fixedButton` gives them,
 * each on the variant remembered for its recipe once per project, so every idea's window and row
 * stands on one: the entries posted to the page, a button whose recipe cannot be read or run left
 * out, and what each button's click and dropdown are checked against.
 */
export function ideaButtons(context: vscode.ExtensionContext): { entries: Partial<Record<IdeaAction, FixedButtonEntry>>; posts: Partial<Record<IdeaAction, ButtonPost>> } {
  const read = readRecipeList(context);
  return fixedButtons(read, IDEA_ACTIONS, new Map(Object.entries(projectSelections(context, read))));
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
 * order: a mission window's, a finished mission's window's, an idea's window's, a Show thinking window's, and the queue's window's the text renderer (`text.js`) and then its page script, the Settings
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
 * line beneath a button's name. One rule gives every button of an Actions list, on a mission's page
 * and on an idea's, the same width and height, both in em: wide enough for the longest line the
 * shipped recipes draw, the variant name `starting state, review, alternatives, picks`, and two
 * lines high, so nothing is measured and no variant pick changes a button's size. The name and the
 * variant's name take one line each there, cut with an ellipsis, the mark of a project's variant
 * standing uncut at the end of the variant's line; the buttons on the cards keep sizing to their
 * text. Push buttons, the `recipe`, `action`, and `control` classes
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
 * with its goal control and its Open idea control beside it on one line, the line stating the directory the mission holds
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
 * task's Show thinking button stands on a line of its own beneath its heading. A Show
 * thinking window sets the task's title, or a step's recipe, place, and skill, as a heading with the session's harness, id, and transcript
 * path beneath it, an Antigravity session's line saying its interactive resume does not appear muted and in italics beneath
 * that, and the session's entries one beneath the other, each with a line down its left
 * edge, its label above it, the thinking muted and in italics, a message's line in the link colour,
 * an error's in the error colour, and context, a tool call, or a result as wrapping preformatted text
 * in the editor's font, the line saying what was left out of it muted beneath it. On a question card,
 * in the goal, in a task's brief or bar, on a finished mission's window, and on a Show thinking
 * window a stretch of text the text renderer draws as code is set
 * in the editor's font on the theme's code-block background. The input panel sets its prompt above
 * a textarea as wide as the page, in the editor's font and the theme's input colours, its refusal
 * line beneath it in the error colour, keeping its space while empty, and Run and Cancel beneath.
 * An idea's window takes a mission page's introduction, pane headers, pager, and card, its path and
 * status on one muted line beneath the title, its status area and its Actions list; the line beside
 * the promotion saying how many questions stand open takes the warning colour; a question's samples stand apart by a line down each
 * one's left edge, each with its button beneath its text, and the entries of the decisions list are cards one beneath the other, each its
 * identifier, wrapping where it is long, with its button at the right, and its text beneath, a card
 * brought into view stopping clear of the sticky status area. The queue's window fills the whole page with
 * its canvas beneath one row of controls, the canvas cutting off what stands outside it and never
 * scrolling, since its page script alone moves the surface in it; a node's font, its five lines, and its controls are
 * set in px, as its size is by that script, so that all of it grows with the zoom alone, and a node's
 * and a line's colour follows from its state, what is dimmed only fading, and a condition is told from an
 * action by its round shape and its two exits, whose places its script sets. A clicked node's settings stand
 * beside the canvas in an area scrolling by itself, which takes its room from the canvas, and so do the saved
 * flows at its other side, the outlines of one dragged from there lying over the nodes.
 */
export function pageShell(webview: vscode.Webview, scripts: vscode.Uri[], title: string, carried: { mission?: string; idea?: string } = {}): string {
  const token = nonce();
  const attributes = Object.entries(carried).map(([name, value]) => ` data-${name}="${escapeAttribute(value)}"`).join('');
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
  .status-headline.waits { border-color: var(--vscode-editorWarning-foreground); }
  .status-headline.waits .status-task { color: var(--vscode-editorWarning-foreground); font-weight: bold; }
  .status-headline .status-separator, .status-headline .status-line { color: var(--vscode-descriptionForeground); }
  .status-queued { margin: 0; padding: 0.2em 0.8em 0.3em; color: var(--vscode-descriptionForeground); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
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
  .settings .variant-recipe { scroll-margin-top: 3em; }
  .variant-recipe h5 { margin: 0.6em 0 0.2em; font-size: 1em; }
  .variant-recipe h5 .recipe-name { margin-left: 0.3em; font-size: 0.85em; font-weight: normal; opacity: 0.8; overflow-wrap: anywhere; }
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
  .card code, .introduction code, .tasks code, .finished code, .thinking code, .idea code, .not-found code { font-family: var(--vscode-editor-font-family); font-size: 0.95em; background: var(--vscode-textCodeBlock-background); padding: 0 0.2em; border-radius: 3px; }
  .card .question-text { box-sizing: border-box; border-top: none; margin-top: 0; }
  .one-way-door p { margin-top: 0.35em; }
  .alternative { margin: 0.4em 0 0; padding: 0; }
  .alternative-head { display: flex; align-items: center; gap: 0.6em; }
  .alternative-actions { display: flex; align-items: center; margin: 0.25em 0 0.2em; }
  .alternative.recommended h6 { color: var(--vscode-textLink-foreground); }
  .alternative-head .badge, .one-way-door .badge { font-size: 0.85em; padding: 0 0.5em; border-radius: 1em; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); white-space: nowrap; }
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
  .finished-part + .finished-part { margin-top: 1em; }
  .finished-summary .summary-text p, .finished-summary .summary-text ul { margin: 0.3em 0; }
  .idea-facts { margin: 0.3em 0 0; color: var(--vscode-descriptionForeground); overflow-wrap: anywhere; }
  .idea .handover { margin: 0.8em 0 0; }
  .idea .status-area { margin-top: 0.8em; }
  .idea .promotion-notice { display: block; color: var(--vscode-editorWarning-foreground); }
  .idea .handover p { margin: 0.3em 0; overflow-wrap: anywhere; }
  .idea-question .idea-text p + p, .idea-question .idea-text p + ul, .idea-question .idea-text ul + p, .idea-question .sample p + p { margin-top: 0.5em; }
  .idea-question .idea-text ul { list-style: disc; padding-left: 1.6em; }
  .idea-question .samples .sample { margin: 0.5em 0 0; padding-left: 0.6em; border-left: 3px solid var(--vscode-descriptionForeground); }
  .sample-actions { display: flex; align-items: center; margin: 0.35em 0 0; }
  .decision-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5em; }
  .decision-list .decision { scroll-margin-top: 4em; }
  .decision-list .decision-identifier { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .decision-list .decision-text p, .decision-list .decision-text ul { margin: 0.3em 0 0; }
  .decision-list .decision-text ul { list-style: disc; padding-left: 1.6em; }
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
  button.settings-jump { box-sizing: border-box; width: 1.8em; min-width: 1.8em; padding: 0; cursor: pointer; font: inherit; line-height: 1; color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); border: 1px solid var(--vscode-dropdown-border); }
  button.settings-jump:hover { background: var(--vscode-toolbar-hoverBackground); }
  button.settings-jump:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  select.recipe-variant option { color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); }
  button.recipe .recipe-variant-name, button.action .recipe-variant-name { display: block; font-size: 0.85em; opacity: 0.8; }
  .alternative-actions button.action .recipe-variant-name, .sample-actions button.action .recipe-variant-name { display: inline; margin-left: 0.5em; }
  button.recipe .recipe-variant-origin, button.action .recipe-variant-origin { display: block; font-size: 0.8em; font-style: italic; opacity: 0.7; }
  .alternative-actions button.action .recipe-variant-origin { display: inline; margin-left: 0.5em; }
  .recipe-list button.recipe, .recipe-list button.action { box-sizing: border-box; width: 20em; min-width: 20em; height: 3.2em; line-height: 1.3; }
  .recipe-list .recipe-name, .recipe-list .recipe-variant-name { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .recipe-list .recipe-variant-line { display: flex; justify-content: center; align-items: baseline; gap: 0.5em; }
  .recipe-list .recipe-variant-origin { flex: none; }
  .recipe-unknown { border: 1px dashed var(--vscode-inputValidation-warningBorder); padding: 0.3em 0.9em; opacity: 0.85; }
  .input-panel { display: flex; flex-direction: column; gap: 0.5em; margin: 1em 0; }
  .input-panel .input-prompt { margin: 0; }
  .input-panel textarea.input-value { box-sizing: border-box; width: 100%; min-height: 12em; resize: vertical; padding: 0.4em; font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--vscode-panel-border)); }
  .input-panel textarea.input-value:focus { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
  .input-panel .input-refusal { margin: 0; min-height: 1.2em; color: var(--vscode-errorForeground); }
  .queue { position: fixed; inset: 0; display: flex; flex-direction: column; }
  .queue-head { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 0.4em 0.8em; padding: 0.6em 1em; border-bottom: 1px solid var(--vscode-panel-border); }
  .queue-marked { font-weight: 600; }
  .queue-status { color: var(--vscode-descriptionForeground); }
  .queue-status.paused { color: var(--vscode-editorWarning-foreground); }
  .queue-head button[aria-disabled="true"] { opacity: 0.5; cursor: default; }
  .queue-empty { margin: 1em; color: var(--vscode-descriptionForeground); }
  .queue-body { flex: 1 1 0; min-height: 0; display: flex; }
  .canvas { position: relative; flex: 1 1 0; min-width: 0; overflow: clip; touch-action: none; user-select: none; cursor: grab; }
  .canvas.panning, .canvas.dragging { cursor: grabbing; }
  .canvas.drawing { cursor: crosshair; }
  .canvas-surface { position: absolute; left: 0; top: 0; width: 0; height: 0; transform-origin: 0 0; }
  .canvas-lines { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: visible; pointer-events: none; }
  .canvas-line, .canvas-drawn-line { fill: none; stroke: var(--vscode-descriptionForeground); stroke-width: 2px; }
  .canvas-line.running { stroke: var(--vscode-focusBorder); }
  .canvas-line.done { stroke: var(--vscode-testing-iconPassed, var(--vscode-charts-green)); }
  .canvas-line.stopped { stroke: var(--vscode-editorWarning-foreground); }
  .canvas-line.passedOver { stroke-dasharray: 6 4; }
  .canvas-line.gone { stroke: var(--vscode-editorWarning-foreground); stroke-dasharray: 6 4; }
  .canvas-line.to-cut { stroke-width: 4px; }
  .canvas-node { position: absolute; left: 0; top: 0; box-sizing: border-box; padding: 5px 10px; font-size: 13px; line-height: 20px; background: var(--vscode-editor-background); border: 1px solid var(--vscode-descriptionForeground); border-left-width: 4px; border-radius: 4px; }
  .canvas-node > div { height: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .canvas-control { position: absolute; box-sizing: border-box; width: 22px; height: 22px; padding: 0; font-size: 14px; line-height: 18px; text-align: center; color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); border: 1px solid var(--vscode-contrastBorder, var(--vscode-foreground)); border-radius: 50%; cursor: pointer; }
  .canvas-control:hover { background: var(--vscode-button-secondaryHoverBackground); }
  .canvas-control:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 1px; }
  .canvas-control.addBehind { right: -12px; top: calc(50% + 14px); }
  .canvas-control.removeNode { right: -10px; top: -12px; }
  .canvas-control.startFlow { left: -4px; top: -16px; width: auto; padding: 0 8px; font-size: 12px; white-space: nowrap; border-radius: 11px; }
  .canvas-choices { position: absolute; left: -4px; top: -16px; display: flex; gap: 4px; }
  .canvas-choices .canvas-control { position: static; flex: none; width: auto; padding: 0 6px; font-size: 12px; white-space: nowrap; border-radius: 11px; }
  .canvas-control.openFinished { left: -4px; bottom: -12px; width: auto; height: 18px; padding: 0 6px; font-size: 11px; line-height: 14px; white-space: nowrap; border-radius: 9px; }
  .canvas-arranging { position: absolute; right: -4px; bottom: -12px; display: flex; gap: 4px; }
  .canvas-arranging .canvas-control { position: static; flex: none; width: auto; height: 18px; padding: 0 6px; font-size: 11px; line-height: 14px; white-space: nowrap; border-radius: 9px; }
  .canvas-control.markNode { left: -12px; top: 22px; width: 18px; height: 18px; font-size: 12px; line-height: 14px; border-radius: 3px; }
  .canvas-node.marked .markNode { color: var(--vscode-editor-background); background: var(--vscode-foreground); }
  .canvas-node:not(:hover):not(:focus-within):not(.selected):not(.marked) .markNode { opacity: 0; pointer-events: none; }
  .canvas-node:not(:hover):not(:focus-within):not(.selected) .clearSubject, .canvas-node:not(:hover):not(:focus-within):not(.selected) .openFinished, .canvas-node:not(:hover):not(:focus-within):not(.selected) .canvas-arranging { opacity: 0; pointer-events: none; }
  .canvas-control.cutLine { left: 0; top: 0; margin: -9px 0 0 -9px; width: 18px; height: 18px; font-size: 10px; line-height: 14px; }
  .canvas-exit { position: absolute; right: -10px; top: calc(50% - 8px); box-sizing: border-box; width: 16px; height: 16px; background: var(--vscode-editor-background); border: 2px solid var(--vscode-foreground); border-radius: 50%; cursor: crosshair; }
  .canvas-exit:hover { background: var(--vscode-foreground); }
  .canvas-exit-words { position: absolute; right: 12px; height: 16px; font-size: 12px; line-height: 16px; }
  .canvas-node.condition { padding: 5px 40px 5px 18px; border-left-width: 1px; border-radius: 28px; }
  .canvas-node.done .canvas-exit-words:not(.closed) { font-weight: 600; }
  .canvas-exit.closed, .canvas-exit-words.closed { opacity: 0.4; }
  .canvas-node-title, .canvas-node-subject, .canvas-node-line { color: var(--vscode-descriptionForeground); }
  .canvas-node-name { font-weight: 600; }
  .canvas-node-clock { font-variant-numeric: tabular-nums; }
  .canvas-node.laid-out { border-style: dotted; }
  .canvas-node.laid-out .canvas-node-state { font-style: italic; }
  .canvas-node.running { border-color: var(--vscode-focusBorder); }
  .canvas-node.running .canvas-node-state { color: var(--vscode-focusBorder); font-weight: 600; }
  .canvas-node.waits-for-user { border-color: var(--vscode-editorWarning-foreground); }
  .canvas-node.waits-for-user .canvas-node-state { color: var(--vscode-editorWarning-foreground); }
  .canvas-node.done { border-color: var(--vscode-testing-iconPassed, var(--vscode-charts-green)); }
  .canvas-node.stopped { border-color: var(--vscode-editorWarning-foreground); }
  .canvas-node.stopped .canvas-node-state { color: var(--vscode-editorWarning-foreground); font-weight: 600; }
  .canvas-node.skipped { border-style: dashed; }
  .canvas-node.notRecorded { border-style: dashed; border-color: var(--vscode-editorWarning-foreground); }
  .canvas-node.notRecorded .canvas-node-state { color: var(--vscode-editorWarning-foreground); font-weight: 600; }
  .canvas-node.selected { outline: 1px solid var(--vscode-foreground); outline-offset: 3px; }
  .canvas-node.shown { outline: 3px double var(--vscode-foreground); outline-offset: 3px; }
  .canvas-node.target { outline: 2px dashed var(--vscode-foreground); outline-offset: 3px; }
  .canvas.dragging .canvas-node.selected { z-index: 1; }
  .canvas-node:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 3px; }
  .canvas-node.dimmed, .canvas-line.dimmed, .canvas-control.dimmed { opacity: 0.3; }
  .canvas-line.dimmed.to-cut, .canvas-control.cutLine:hover { opacity: 1; }
  .canvas-palette { flex: none; box-sizing: border-box; width: 14em; max-width: 30%; overflow-y: auto; padding: 0.8em 1em; border-right: 1px solid var(--vscode-panel-border); }
  .canvas-palette h2 { margin: 0; font-size: 1.1em; }
  .canvas-palette-note { margin: 0.4em 0 0; font-size: 0.9em; overflow-wrap: anywhere; color: var(--vscode-descriptionForeground); }
  .canvas-flow { display: block; box-sizing: border-box; width: 100%; margin-top: 0.6em; padding: 0.4em 0.7em; font: inherit; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); border: 1px solid var(--vscode-descriptionForeground); border-radius: 3px; cursor: grab; touch-action: none; user-select: none; }
  .canvas-flow:hover { background: var(--vscode-button-secondaryHoverBackground); }
  .canvas-flow:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 1px; }
  .canvas-outlines { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 2; pointer-events: none; }
  .canvas-outline { position: absolute; left: 0; top: 0; box-sizing: border-box; padding: 5px 10px; font-size: 13px; line-height: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--vscode-foreground); background: var(--vscode-editor-background); border: 1px dashed var(--vscode-foreground); border-radius: 4px; opacity: 0.8; }
  .canvas-settings { flex: none; box-sizing: border-box; width: 24em; max-width: 50%; overflow-y: auto; padding: 0.8em 1em; border-left: 1px solid var(--vscode-panel-border); }
  .canvas-settings:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
  .canvas-settings-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.8em; }
  .canvas-settings h2 { margin: 0; font-size: 1.2em; overflow-wrap: anywhere; }
  .canvas-settings-close { flex: none; padding: 0 0.4em; font: inherit; color: inherit; background: none; border: none; cursor: pointer; }
  .canvas-settings-close:hover { background: var(--vscode-toolbar-hoverBackground); }
  .canvas-settings-close:focus-visible, .canvas-settings-choice:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .canvas-settings dl { margin: 0.6em 0 0; }
  .canvas-settings dt { margin-top: 0.8em; font-size: 0.9em; color: var(--vscode-descriptionForeground); }
  .canvas-settings dd { margin: 0.2em 0 0; }
  .canvas-settings p { margin: 0; }
  .canvas-settings-text { white-space: pre-wrap; overflow-wrap: anywhere; }
  .canvas-settings-text.code { font-family: var(--vscode-editor-font-family); font-size: 0.9em; }
  .canvas-settings-note { font-style: italic; color: var(--vscode-descriptionForeground); }
  .canvas-settings-choice { box-sizing: border-box; width: 100%; padding: 0.2em; font: inherit; color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); border: 1px solid var(--vscode-dropdown-border, var(--vscode-foreground)); }
  .canvas-settings button.control { margin-top: 0.4em; }
  button.link { background: none; border: none; padding: 0; color: var(--vscode-textLink-foreground); cursor: pointer; font: inherit; text-decoration: underline; }
</style>
</head>
<body>
<div id="root"${attributes}></div>
${scripts.map((script) => `<script nonce="${token}" src="${webview.asWebviewUri(script).toString()}"></script>`).join('\n')}
</body>
</html>`;
}
