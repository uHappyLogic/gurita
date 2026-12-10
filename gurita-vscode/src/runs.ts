// The runs the extension starts. Each run is the bundled runner started as a terminal's own
// process, created with `shellPath` `python3`, `shellArgs` the runner file's path and its
// arguments, and `isTransient`, at the project root, the values its lines reference set only in
// the terminal's environment as their `GURITA_*` session variables. The only state held is an
// in-memory note of which mission has a running runner, held from the run's start until its end,
// with beside its terminal the workflow step the recipe the run was started as
// declares by its `Stage:` line (`runningStage`), looked up by the action's name when the run
// starts (`RunListeners.stage`) and left out when the recipe declares none: a run following
// another is noted with the step of the action it is itself started as, so the Auto-assign step of
// `Derive and complete tasks` is noted with none and its task run with `Complete tasks`'s. The
// mission windows draw it: it is posted to every open window when a run starts, when its terminal
// closes, and with every redraw, and the page of a mission with a running runner shows every action
// button disabled and its workflow diagram's filled block pulsing, the diagram filling the noted
// step and the page listing that step's recipes, as the mission's side-bar row names it. Kept in
// memory beside each mission's run terminal too, and posted with the running missions, is the action
// it was started as (`runNotes`): the recipe's name, the variant's name where the click ran one, and
// the moment the action started, which the page's status area names and counts its clock from; a run
// following another keeps the note of the run it follows, so the status area of `Derive and complete
// tasks` names that action and counts from its chain's start through its Auto-assign step and its
// task run. The page's `Show terminal` control brings the run's terminal forward and gives it the
// focus (`bringRunTerminal`). As a
// fallback, a click that still reaches the extension for that mission starts nothing and queues
// nothing, shows a notification, and reveals that run's terminal. Each time a mission's window
// becomes the active editor while that mission's run is going, that run's terminal is brought
// forward without taking the focus. A run a mission-starting row
// starts belongs to no mission and is refused for none. Every run started for a mission is handed
// the runner's `--end-file`, naming a file of the extension's own (`endSignal`), made afresh under
// the system's temporary directory, which the runner writes on every end, finished or stopped,
// before its report and before any wait for a keypress; the extension looks for it with the
// polling a chain's finished file is looked for with (`watchFile`), and the moment it stands the
// run has ended (`endRun`): the mission is released from its held run, its step, its note, its task
// in flight, and its pause request going, every open window is posted the running missions and its
// page afresh, the live missions are re-read, and the page draws the run ended, its clock stopped,
// its diagram no longer pulsing and filling the step the review commit count decides, and every
// action button enabled, while the run's terminal, which may still wait for a keypress, stays
// noted apart as the mission's waiting terminal until it closes. The note is split so: held for
// the run, waiting for the terminal. What the run did is noted then too, as the mission's last run
// (`lastRunReports`), kept in memory by the mission's path for the extension's session, posted with
// the running missions and with every page, and cleared when the mission's next run starts: how it
// ended, as its end file says (`readRunEnd` in `lastRun.ts`), finished or stopped and, for a chain
// that stopped, its recipe line, its number of lines, and that line's skill, and the questions its
// action answered, read from the answer commits made since the HEAD noted at the action's start
// (the `history` listener), a run following another keeping the HEAD of the run it follows. A run
// whose terminal closed while it still held its mission, its end file not yet seen, is noted the
// same way at the close, as stopped when no end file stood. A run of a live mission holding a
// headless line (`isHeadless` in `recipes.ts`), so every recipe chain but one of one interactive
// line alone, every task run, and every Auto-assign run, is noted to notify its end (`notifying`):
// the moment its end file is seen standing, at the run's release or, the file having stood before
// its terminal closed by itself, at that close, one notification says whether it finished or
// stopped, for a chain that stopped the recipe line and its skill, and offers `Open mission`, which
// opens or reveals the mission's window, whenever at that moment the mission's window is not the
// active editor or the VS Code window is not focused (`notifyEnd`). A run following another
// releases nothing when it took the mission over, so `Derive and complete tasks` notifies once, at
// the run that ends it; a terminal's later close adds no second notification, and a run whose
// terminal closed before its end file stood notifies nothing. Any file or run a run's own end decides on, a chain's finished
// file or Auto-assign's result file, is looked at first and what it leads to is done, so a run
// following the chain takes the mission's note over before the chain is released and the mission
// is never drawn idle between them. A new run of a mission started while its waiting terminal is
// still open disposes of that terminal first, ending the waiting, and then starts. A run's end is
// otherwise its terminal's close, which ends the waiting too: a run that ended without the file
// standing (one the person killed, or one whose file's directory could not be made, which starts
// without the option), and a run belonging to no mission. At that close the extension re-reads the
// live missions again; a Define mission run's starter is told of that close first, so the re-read
// can open the window of the mission the run defined. A run belonging to no mission, one a
// mission-starting row or the bootstrap offer starts through `startAction`, is handed `--end-file`
// only when the `noMissionEnd` listener tells, as the run starts, that the project is connected to
// Discord, whichever surface the click came from; the moment its file stands, looked for as a
// mission run's is, the listener is told how it ended (`readRunEnd`), so the bridge reports that end,
// and nothing else: no mission is released, no `ended` is told, and the extension's own handling of
// the run stays on its terminal's close, exactly as for a run handed none. A project not connected,
// or no such listener, starts it as it always has, with no end file.
// A run of a mission is handed `--progress-file` beside its end file, naming `progress` in the end
// signal's directory, only when the `report` listener tells, as the run starts, that the project is
// connected to Discord, a chain, a task run, and an Auto-assign run alike; a project not connected,
// or no such listener, starts every run exactly as before, with no progress file. Of those runs,
// a chain started through `startChain` or `startAction`, not the chain of `Derive and complete
// tasks`, is reported to that listener: its start, once its terminal is created, as the action and
// variant its note holds, the step its recipe declares, and the Short Title of the question its
// values carry; each line its progress file names, read every `FINISHED_POLL_MS` while it goes; and
// once, at its end file, or at its terminal's close where none stood, how it ended, the run-end
// notification's words for it, the line it ended on as the end file's `ended_on` says, and the
// questions its action answered. A task run of **Complete tasks**, one following no other run, is
// reported to it too, as a chain is at its start and its end, the end told with whether a pause
// request stood then and the titles its mission's `TASKS_TODO.md` still held (`TaskRunEnd`), and,
// between them, read with its session file every `FINISHED_POLL_MS`: each task the session file
// names in flight, other than the one last told, with the assignment its handed `--task` group or
// `--default` gives it (`handedAssignments`); each task its progress file names as reopened for the
// person, other than the one last told; and each pause requested or withdrawn through `setPause`.
// A chain declaring the Derive tasks step has its end told with the titles its mission's
// `TASKS_TODO.md` then holds (`ReportedEnd.derived`). An Auto-assign run following no other run is
// reported too, as at its start and its end, its end told with what it gave, as the extension noted
// it for the run (`reportAssigned`). The chain of `Derive and complete tasks` (`startChainThen`) is
// reported as one run throughout: its start and its lines as a chain's, then, as each run following
// it starts, its report carried on to that run (`carryReport`), the titles the task list holds as its
// chain finished noted, and the listener told that its Auto-assign step or its task run started, the
// task run's tasks, reopened tasks, and pauses told as **Complete tasks**' are; its end is told once,
// at the run it ended in, with the part that is, what its Auto-assign step gave, as noted for the step
// or for a chain whose step was skipped, and, ended in its task run, how that stood. A chain and a
// task run of a mission so connected, never Auto-assign's run, are handed `--remote-control` after
// the progress file too: the session name, the mission's title and the action the run was started
// as (`remoteSessionName`), a run following another named after the action it follows, and the id
// file `remote-id` in the end signal's directory, so the runner starts each interactive Claude Code
// session of the run for Remote Control; a project not connected is handed nothing, and the runner
// builds every line as before. A task run so handed is handed `--end-session-file` after it too,
// naming `end-session` in the end signal's directory, a request file the extension writes only on a
// click on **End session** (`requestEndSession`), while the session of the task reopened on Claude
// Code that click was drawn for is still open (`endableSessions`): the runner then ends that
// session's process group and goes on as when the person leaves the session, on with the next task
// where its completion commit stands and stopped where it does not, the extension typing nothing
// into its terminal; a chain, whose sessions are left at the machine or through Remote Control, is
// handed none. A reported run so handed tells its sessions to the `report` listener
// (`SessionWatch`): a chain's as its progress file names an interactive `claude` line, the closing
// one where it is the last, a task run's as its progress file names a task reopened on Claude Code;
// the id file, read with the progress file and the session file every `FINISHED_POLL_MS`, tells the
// remote session's id the first time it holds one, and while a task reopened on Claude Code is open
// that session's own transcript, its id the session file's, is read beside it, the records Claude
// Code writes there as Remote Control connects naming the id before the runner's hook may have run
// (`RemoteSessionIdReader` in `sessionTranscript.ts`), so the id is told once, from whichever of
// the two gives it first; and the session is told left, with the subjects of the commits made since
// it opened (`RunHistory.commits`), once the chain names another line, the reopened task ends, or
// the run ends, before the run's end is told. The page reads neither the progress file nor
// `ended_on`: the mission's last run is noted exactly as for a run handed no progress file.
// The runner delays that close until the person dismisses it, except that while the setting
// `gurita.autoCloseFinishedRuns` is on, read when each run starts, every run is started with the
// runner's `--close-when-finished`, so a chain that ran all its lines, and a task run that ended
// with no task remaining, exits after its report and its terminal closes by itself; a run that
// stopped still waits for a keypress. The task run, which the `Complete tasks` button starts
// (`startTaskRun`), is the runner's `loop` command, handed every remaining task's assignment and
// the default on its command line and nothing in its environment, with `--pause-file` naming the
// pause-request file of its own (`pause.ts`), made afresh for it outside the project and taken away
// once the run ends, `--print-dir` before both naming the directory the runner keeps every
// Antigravity task session's print in, `~/.gurita/antigravity-prints/`, the same for every run and
// never taken away, and `--session-file` between them naming a session file of its own
// (`taskSessions.ts`), made and taken away the same way, which the runner writes each time a task's
// session id is known and the extension reads while the run goes and once more at that end, keeping
// the latest session per mission path and task title in `workspaceState`. While a mission's held
// run is a task run (`taskRunMissions`), that mission's page draws its Pause execution button enabled; a click writes the file and a second,
// on Cancel pause, removes it (`setPause`), and a pause is pending while the file stands
// (`pausingMissions`), both posted with the running missions. Auto-assign's run, which the
// Auto-assign button starts (`startAssignRun`), is the runner's `assign` command, handed its
// composed line, the remaining titles, the enabled harnesses with their lists, and a result file of
// the extension's own on its command line and nothing in its environment, held and posted as every
// run is; its result file is looked for while the run goes and once more when its terminal closes,
// exactly as a chain's finished file is (`watchFile`), and its starter told once, as soon as the
// file stands or at the latest at that close.
// The shipped `Derive and complete tasks` runs its lines as a chain (`startChainThen`), the runner
// started with `--finished-file` naming a file of the extension's own, looked for as a Desktop
// chain's is, and once it stands its starter is told, at most once, so it can start Auto-assign's
// run and then the task run, each a runner process of its own. A run so started follows the one
// before it (`follows`): it is refused only while another run holds the mission, and it takes the
// mission's note over from the run it follows, which may still be waiting for a keypress, so the
// mission stays held from the chain's start to the task run's end and never runs two runners'
// steps at once; a run it took over from no longer clears the note when its terminal closes.
// An action whose variant ends in a line opening with `claude-desktop` does not run that line:
// `startAction`, through which every action that starts a chain goes, sends it to Claude Desktop
// instead (`desktop.ts`), its prompt built with the typed values written in and carried in the
// `claude://code/new` link with the project root as `folder`, passed to `open`. A variant of that
// one line is sent at once and starts no run. A chain runs its earlier lines first as an ordinary
// tracked run, held and posted like any other until it ends, the runner started with
// `--finished-file` naming a file of the extension's own (`finishedSignal`), which it writes only
// when the earlier lines all finished; the extension looks for that file while the run goes and
// sends the last line as soon as it stands, without waiting for the terminal to close, and looks
// once more when the terminal closes, so a run that finished and closed by itself is sent too. A
// chain that stopped or ended early writes no file and sends nothing. The send is fire-and-forget:
// no run is held for the session Desktop opens, and after a send that went out VS Code shows
// nothing, Claude Desktop coming to the front being the sign, while a send the opener reports
// failed is shown as one error notification saying the action could not be sent to Claude Desktop
// and carrying the cause the opener reported. A send for a mission whose run is going is refused as
// a click is. A last-line prompt past the 14,336 characters at which Desktop's link cuts it,
// measured with its typed values written in, is not sent: the whole variant runs in a terminal
// instead, without asking, as an ordinary tracked chain, its last line the Desktop line with its
// opening word replaced by `claude`, its values typed and set in the terminal's environment as
// every run's are, and one notice tells the person the prompt was too long for Claude Desktop. No
// line handed to the runner opens with `claude-desktop`.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  DESKTOP_PROMPT_LIMIT,
  FINISHED_POLL_MS,
  FinishedSignal,
  desktopFallbackLine,
  desktopLine,
  desktopLink,
  desktopPrompt,
  finishedSignal,
  openDesktopLink,
  tooLongForDesktop,
} from './desktop';
import { Answered, ChainProgress, LastRun, ReopenedTask, RunEnd, RunHistory, readChainProgress, readEndedOn, readRemoteSessionId, readReopenedTask, readRunEnd } from './lastRun';
import { buildLine, sessionEnvironment } from './placeholders';
import { isHeadless, isRemoteControlLine } from './recipes';
import { PauseRequest, pauseRequest, withPauseFile } from './pause';
import { RunningRuns } from './running';
import type { WorkflowStep } from './workflow';
import { RemoteSessionIdReader, antigravityPrintsDirectory, claudeTranscriptFile } from './sessionTranscript';
import { ReportedSession as TaskReportedSession, SessionReport, TaskInFlight, readReportedSessions, rememberSessions, sessionReport, taskInFlight, withPrintDirectory, withSessionFile } from './taskSessions';
import { TASK_LIST_NAME, readTaskList } from './tasks';

/** The notification a click shows while a chain started for its mission is running. */
export const ALREADY_RUNNING = 'A chain is already running for this mission.';

const RUNNER_FILE = 'runner.py';
const PYTHON = 'python3';

/** The setting, under the `gurita` section, that closes a finished run's terminal by itself; on unless set. */
export const AUTO_CLOSE_SETTING = 'autoCloseFinishedRuns';

/** The runner's option that makes a finished run exit without waiting for a keypress. */
export const CLOSE_WHEN_FINISHED = '--close-when-finished';

/** The runner's option naming the file it writes on every end of its run, finished or stopped. */
export const END_FILE = '--end-file';

/** The name an end signal's directory opens with. */
export const END_SIGNAL_PREFIX = 'gurita-end-';

/** The runner's option naming the progress file it writes beside the end file, handed only on a project connected to Discord. */
export const PROGRESS_FILE = '--progress-file';

/**
 * The runner's option starting a run's interactive Claude Code sessions for Remote Control under a
 * session name, with a hook reporting the remote session's id into a file, handed after the progress
 * file only to a chain and a task run of a mission on a project connected to Discord.
 */
export const REMOTE_CONTROL = '--remote-control';

/**
 * The runner's option naming the end-session request file whose standing has it end the session of a
 * task reopened for the person on Claude Code, handed after the Remote Control input only to a task
 * run of a mission on a project connected to Discord.
 */
export const END_SESSION_FILE = '--end-session-file';

/** What a connected run's `--remote-control` hands the runner: the name its sessions are started under, and the file their hook writes the remote session's id into. */
export interface RemoteSession {
  name: string;
  file: string;
}

/**
 * The name a connected run's interactive sessions are started under for Remote Control: the title of
 * the mission `title` and the action `recipe` the run was started as, so the session is found under
 * it in the session list.
 */
export function remoteSessionName(title: string, recipe: string): string {
  return `${title} · ${recipe}`;
}

/**
 * The file the runner writes, through its `--end-file`, whole and at once on every end of a run,
 * finished or stopped, before its report and before any wait for a keypress: `file` stands in a
 * directory of its own made afresh under the system's temporary directory, `ended` tells whether it
 * stands now, and `remove` takes the directory away. `progress` names the progress file beside it,
 * which the runner is handed only on a project connected to Discord (`--progress-file`), and
 * `remoteId` the id file beside them, handed with `--remote-control` on such a project's chains and
 * task runs, and `endSession` the end-session request file beside them, handed with
 * `--end-session-file` on such a project's task runs and written only by a click on
 * **End session** (`requestEndSession`).
 */
export interface EndSignal {
  file: string;
  progress: string;
  remoteId: string;
  endSession: string;
  ended(): boolean;
  remove(): void;
}

/** A new end signal, its directory made under the system's temporary directory with a name opening `gurita-end-`, its file not yet written. */
export function endSignal(): EndSignal {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), END_SIGNAL_PREFIX));
  const file = path.join(directory, 'end');
  return {
    file,
    progress: path.join(directory, 'progress'),
    remoteId: path.join(directory, 'remote-id'),
    endSession: path.join(directory, 'end-session'),
    ended: () => fs.existsSync(file),
    remove: () => fs.rmSync(directory, { recursive: true, force: true }),
  };
}

/**
 * The runner's argument list `args` (its file, its command, then the command's arguments) with
 * `--end-file` naming `file` written directly after the command, followed, when `progress` is
 * given, by `--progress-file` naming it, then, when `remote` is given, by `--remote-control`
 * with its session name and id file, and then, when `endSession` is given, by `--end-session-file`
 * naming it, the rest unchanged.
 */
export function withEndFile(args: readonly string[], file: string, progress?: string, remote?: RemoteSession, endSession?: string): string[] {
  return [
    ...args.slice(0, 2),
    END_FILE,
    file,
    ...(progress === undefined ? [] : [PROGRESS_FILE, progress]),
    ...(remote === undefined ? [] : [REMOTE_CONTROL, remote.name, remote.file]),
    ...(endSession === undefined ? [] : [END_SESSION_FILE, endSession]),
    ...args.slice(2),
  ];
}

/**
 * The runner's argument list `args` (its file, its command, then the command's arguments) with
 * `--close-when-finished` written directly after the command when `autoClose` holds, and `args`
 * unchanged otherwise.
 */
export function runnerArguments(args: readonly string[], autoClose: boolean): string[] {
  return autoClose ? [...args.slice(0, 2), CLOSE_WHEN_FINISHED, ...args.slice(2)] : [...args];
}

/**
 * Whether the auto-close setting is on, as it stands now; a value that is not a boolean counts as
 * on. Read as each run starts, the Settings window's guideline run (`guidelineRun.ts`) included.
 */
export function autoCloseFinishedRuns(): boolean {
  return vscode.workspace.getConfiguration('gurita').get<unknown>(AUTO_CLOSE_SETTING, true) !== false;
}

/**
 * The terminal of each mission's running runner, with the step its recipe declares, and of each run
 * a mission-starting row started.
 */
const running = new RunningRuns<vscode.Terminal, WorkflowStep>();

/**
 * The action a mission's run was started as, kept in memory beside its terminal: the recipe's name,
 * the name of the variant the click ran, where it ran one, and the moment the action started, in
 * whole seconds since the Unix epoch.
 */
export interface RunNote {
  recipe: string;
  variant?: string;
  started: number;
}

/** The note of a mission's running run as the mission windows are posted it, with the mission's path. */
export interface PostedRun extends RunNote {
  mission: string;
}

/**
 * The note of each mission's run, by its terminal, set when the run starts and never cleared, so a
 * run following another, started after the terminal of the run it follows closed, still finds that
 * run's note; a closed terminal's note goes with the terminal.
 */
const notes = new WeakMap<vscode.Terminal, RunNote>();

/**
 * The project root and the promise for the commit HEAD named as each mission's run started, by its
 * terminal, read through the `history` listener: a run following another keeps the one of the run
 * it follows, so the answers of a whole action are read from its start.
 */
const heads = new WeakMap<vscode.Terminal, { root: string; head: Promise<string | undefined> }>();

/** How each mission's run ended, as its end file said, by its terminal, read as the file is found standing and before it is taken away. */
const endings = new Map<vscode.Terminal, RunEnd>();

/**
 * What the last run of each mission did, by the mission's path, held in memory for the extension's
 * session and never stored: set when the run ends, at its end signal or at its terminal's close
 * while it still held the mission, and cleared when the mission's next run starts.
 */
const lastRuns = new Map<string, LastRun>();

/** What the last run of a mission did as the mission windows are posted it, with the mission's path. */
export interface PostedLastRun extends LastRun {
  mission: string;
}

/** What the last run of each mission did, sorted by the mission's path, for every mission whose last run ended and whose next has not started. */
export function lastRunReports(): PostedLastRun[] {
  return [...lastRuns.keys()].sort().map((mission) => ({ mission, ...(lastRuns.get(mission) as LastRun) }));
}

/** The action that names a run-end notification's one button, opening or revealing the mission's window. */
export const OPEN_MISSION_ACTION = 'Open mission';

/**
 * The text of the notification saying the action `recipe` of the mission titled `title` ended as
 * `end` says: `finished`, or `stopped`, for a chain that stopped with the recipe line it stopped on
 * of all its lines and, where that line invokes one, its skill.
 */
export function runEndMessage(title: string, recipe: string, end: RunEnd): string {
  if (end.outcome === 'finished') {
    return `${title}: ${recipe} finished.`;
  }
  const at = end.line !== undefined && end.total !== undefined ? ` at line ${end.line} of ${end.total}${end.skill === undefined ? '' : ` (${end.skill})`}` : '';
  return `${title}: ${recipe} stopped${at}.`;
}

/**
 * The title of the live mission each run noted to notify its end belongs to, by its terminal, as
 * the `notice` listener read it when the run started: a run of a live mission holding a headless
 * line. A run of no live mission, or one of interactive lines and shell steps alone, is not noted.
 */
const notifying = new WeakMap<vscode.Terminal, string>();

/**
 * Shows the notification that the run of `terminal`, of the mission at `mission`, ended as `end`
 * says, when the run was noted to notify (`notifying`) and, at this moment, the mission's window is
 * not the active editor or the VS Code window is not focused; its one button, `Open mission`, opens
 * or reveals the mission's window. A run is notified at most once.
 */
function notifyEnd(mission: string, terminal: vscode.Terminal, end: RunEnd): void {
  const title = notifying.get(terminal);
  const notice = listeners?.notice;
  if (title === undefined || notice === undefined) {
    return;
  }
  notifying.delete(terminal);
  if (vscode.window.state.focused && notice.active(mission)) {
    return;
  }
  const recipe = notes.get(terminal)?.recipe ?? terminal.name;
  void Promise.resolve(vscode.window.showInformationMessage(runEndMessage(title, recipe, end), OPEN_MISSION_ACTION)).then((chosen) => {
    if (chosen === OPEN_MISSION_ACTION) {
      notice.open(mission);
    }
  });
}

/** What each run's starter asked to be called once that run's terminal closes, by the terminal. */
const closers = new Map<vscode.Terminal, () => void>();

/**
 * Each file watch of a run, by its terminal (`watchFile`): what looks for its file once more, now,
 * `closing` false, or at the terminal's close, `closing` true, and resolves once what its file
 * stood for, or did not, was done.
 */
const watches = new Map<vscode.Terminal, ((closing: boolean) => Promise<void>)[]>();

/** The pause request of each task run, by its terminal, held until the run ends. */
const pauses = new Map<vscode.Terminal, PauseRequest>();

/**
 * Each reported run, by its terminal, from its start until its end is told: the run as its reports
 * name it, and what stops the reading of its progress file after a last read; for a task run, too,
 * the project root it runs at, the progress file its reopened tasks are read from, the assignment
 * each task takes as the run was handed them, and whether a pause stood as it ended.
 */
const reports = new Map<vscode.Terminal, ReportedEntry>();

/** What is held of one reported run (`reports`). */
interface ReportedEntry {
  run: ReportedRun;
  stop: () => void;
  root?: string;
  progress?: string;
  assignments?: (title: string) => ReportedAssignment | undefined;
  paused?: boolean;
  /** For `Derive and complete tasks`, the part its run of this terminal is. */
  part?: ChainedPart;
  /** The titles the task list held as the chain of `Derive and complete tasks` finished. */
  derived?: string[];
  /** What the Auto-assign run, or step, gave (`reportAssigned`). */
  assigned?: ReportedAssigned;
  /** For a run handed `--remote-control`, what tells its interactive sessions (`sessionWatch`). */
  sessions?: SessionWatch;
  /** For a task run handed `--end-session-file`, the request file a click on **End session** writes. */
  endSession?: string;
}

/**
 * Notes, for the reported run of `terminal`, what an Auto-assign run gave, `assigned`, so its end
 * carries it (`ReportedEnd.assigned`): the Auto-assign run itself, or the chain of `Derive and
 * complete tasks` whose Auto-assign step was skipped, the report then carrying it on to the run that
 * follows. A run not reported notes nothing.
 */
export function reportAssigned(terminal: vscode.Terminal, assigned: ReportedAssigned): void {
  const entry = reports.get(terminal);
  if (entry !== undefined) {
    entry.assigned = assigned;
  }
}

/** The line each run handed a progress file ended on, as its end file's `ended_on` says, by its terminal, read as the file is found standing. */
const endedOns = new WeakMap<vscode.Terminal, string>();

/** What stops the reading of each task run's session file, by its terminal, after a last read, called when the run ends. */
const sessionReads = new Map<vscode.Terminal, () => void>();

/**
 * The task in flight of each mission's task run as its session file last reported it, by the
 * mission's path, held in memory only, from the session file's first report until the run ends,
 * and never stored.
 */
const inFlight = new Map<string, TaskInFlight>();

/** The task in flight of the task run the mission at `mission` holds, as its session file last reported it, or undefined while it holds none or none is reported. */
export function missionTaskInFlight(mission: string): TaskInFlight | undefined {
  return inFlight.get(mission);
}

/** What the extension does when a run starts and when one ends, and the step a run's recipe declares. */
export interface RunListeners {
  /** Called once a run's terminal is created, its note already held. */
  started: () => void;
  /**
   * Called once a mission's run ended at its end signal, its mission already released, and once a
   * run's terminal closed, its note, its waiting included, already cleared.
   */
  ended: () => void;
  /**
   * The workflow step the recipe named `recipe` declares by its `Stage:` line, undefined when it
   * declares none: a mission's run started as the action `recipe` is noted with it beside its
   * terminal. Left out, every run is noted with none.
   */
  stage?: (recipe: string) => WorkflowStep | undefined;
  /**
   * The reads of git the report of a mission's last run takes: HEAD as its run starts, and the
   * questions answered since as it ends. Left out, a run's report carries no answered questions.
   */
  history?: RunHistory;
  /** What a run's end notification reads and opens (`notifyEnd`). Left out, no run's end is notified. */
  notice?: RunEndNotice;
  /**
   * Whether a run of no mission is handed an end file, and whom its end is told to (`startAction`).
   * Left out, no run of no mission is handed one.
   */
  noMissionEnd?: NoMissionEnd;
  /**
   * Whether a mission's run is handed a progress file, and whom a chain's start, the lines it
   * passes, and its end are told to (`launch`). Left out, no run is handed one and none is reported.
   */
  report?: RunReporting;
}

/**
 * A chain of a mission as its report is told: the mission's path and title, the action it was
 * started as, the variant it ran, the moment it started in whole seconds since the Unix epoch, the
 * workflow step its recipe declares, and the Short Title of the question it was fired for, where
 * its values carry one. The same object is handed with each of a run's reports.
 */
export interface ReportedRun {
  mission: string;
  title: string;
  recipe: string;
  variant?: string;
  started: number;
  stage?: WorkflowStep;
  question?: string;
  /** Set for a task run, whose tasks are told one by one (`RunReporting.taskStarted`). */
  tasks?: true;
  /** Set for an Auto-assign run started on its own, told as one run whose end carries what it assigned (`ReportedEnd.assigned`). */
  assign?: true;
  /**
   * Set for the chain of `Derive and complete tasks`, told as one run under its own name throughout
   * its chain, its Auto-assign step, and its task run (`RunReporting.partStarted`), its end told once,
   * at the part it ended in.
   */
  chained?: true;
}

/**
 * An interactive Claude Code session a reported run started for Remote Control, as its reports name
 * it: the name it was started under (`remoteSessionName`), whether it is the chain's closing line,
 * its last, and, for a task run, the title of the task whose session was reopened for the person.
 */
export interface ReportedSession {
  name: string;
  closing: boolean;
  task?: string;
}

/** The three parts of `Derive and complete tasks`, in the order it runs them: its chain, its Auto-assign step, and its task run. */
export type ChainedPart = 'chain' | 'assign' | 'tasks';

/** What an Auto-assign run, or the Auto-assign step of `Derive and complete tasks`, gave, as the extension keeps it (`AutoAssignOutcome` in `autoAssign.ts`). */
export interface ReportedAssigned {
  taken: readonly { title: string; harness: string; model: string; effort: string }[];
  left: readonly { title: string; reason: string }[];
  failure?: string;
  skipped?: string;
}

/** A task's assignment as the task run was handed it: its harness, model, and effort, and the source that gave them. */
export interface ReportedAssignment {
  harness: string;
  model: string;
  effort: string;
  source: string;
}

/**
 * A task a reported task run reached, as its session file reports it: the task's title, the moment
 * the run reached it in whole seconds since the Unix epoch, and the assignment it takes, left out
 * where the run was handed none for it.
 */
export interface ReportedTask {
  title: string;
  started: number;
  assignment?: ReportedAssignment;
}

/**
 * How a reported task run stood as it ended, beside its end file: whether a pause request stood at
 * its end, and the titles of the tasks its mission's `TASKS_TODO.md` still held then, in order, left
 * out where the list could not be read.
 */
export interface TaskRunEnd {
  paused: boolean;
  remaining?: string[];
}

/**
 * How a reported chain ended: as its end file says, the run-end notification's words for it, the
 * line a stopped run ended on, as the end file's `ended_on` says, the questions its action answered,
 * left out when they could not be read, and the moment its end was seen, in whole seconds.
 */
export interface ReportedEnd {
  end: RunEnd;
  notice: string;
  endedOn?: string;
  answered?: Answered[];
  ended: number;
  /** For a task run, and for `Derive and complete tasks` ended in its task run, how it stood as it ended. */
  taskRun?: TaskRunEnd;
  /**
   * For a chain declaring the Derive tasks step, the titles its mission's `TASKS_TODO.md` held as it
   * ended, in order; for `Derive and complete tasks`, as its chain finished, or as it ended in its
   * chain. Left out where the list could not be read.
   */
  derived?: string[];
  /** For an Auto-assign run, and for `Derive and complete tasks` past its chain, what its Auto-assign step gave, where it was told. */
  assigned?: ReportedAssigned;
  /** For `Derive and complete tasks`, the part it ended in. */
  part?: ChainedPart;
  /**
   * Set where this end leaves the mission waiting on you for a run that stopped: it stopped at its
   * end signal and its terminal stays open (`stoppedMissions`). Left out for a finished run and for
   * one whose terminal closed before its end signal was seen, which leaves nothing waiting.
   */
  waits?: true;
}

/** What decides whether a mission's run is handed a progress file, and what is told a chain's start, progress, and end. */
export interface RunReporting {
  /** Whether the project is connected to Discord as the run starts; a run is handed a progress file only while it holds. */
  connected: () => boolean;
  /** Called once a reported chain's terminal is created and its note held. */
  started: (run: ReportedRun) => void;
  /** Called each time the chain's progress file names a line other than the one last told. */
  progressed: (run: ReportedRun, progress: ChainProgress) => void;
  /** Called once, at the chain's end file or, where none stood, at its terminal's close. */
  ended: (run: ReportedRun, ending: ReportedEnd) => void;
  /**
   * Called each time a reported task run's session file names a task in flight other than the one
   * last told: the run reached it, and the task told before it, where one was, completed.
   */
  taskStarted?: (run: ReportedRun, task: ReportedTask) => void;
  /** Called each time a reported task run's progress file names a task whose session was reopened for the person, other than the one last told. */
  taskReopened?: (run: ReportedRun, reopened: ReopenedTask) => void;
  /** Called each time a pause of a reported task run is requested, `requested` true, or withdrawn. */
  pauseChanged?: (run: ReportedRun, requested: boolean) => void;
  /** Called as `Derive and complete tasks` (`ReportedRun.chained`) starts its Auto-assign step, `assign`, or its task run, `tasks`. */
  partStarted?: (run: ReportedRun, part: Exclude<ChainedPart, 'chain'>) => void;
  /**
   * Called as a run handed `--remote-control` reaches an interactive Claude Code session: a chain's
   * progress file naming such a line, or a task run's naming a task reopened on Claude Code.
   */
  sessionOpened?: (run: ReportedRun, session: ReportedSession) => void;
  /**
   * Called once, the first time the remote session's id is known while `session` is open: from the
   * run's id file or, for a task reopened on Claude Code, from that session's transcript, whichever
   * gives it first.
   */
  sessionLinked?: (run: ReportedRun, session: ReportedSession, id: string) => void;
  /**
   * Called once `session` was left: the chain passed on to another line, the reopened task ended, or
   * the run ended. `changed` settles with the subjects of the commits made since the session opened,
   * undefined where they cannot be read.
   */
  sessionLeft?: (run: ReportedRun, session: ReportedSession, changed: Promise<string[] | undefined>) => void;
}

/** A run of no mission as its end is told: the action it was started as, the variant it ran, and how it ended, as its end file says. */
export interface NoMissionRun {
  recipe: string;
  variant?: string;
  end: RunEnd;
}

/** What decides whether a run of no mission is handed an end file, and what is told its end. */
export interface NoMissionEnd {
  /** Whether the project is connected to Discord as the run starts; a run is handed an end file only while it settles true. */
  connected: () => Promise<boolean>;
  /** Called once, the moment the end file of a run of no mission handed one stands, before the file is taken away. */
  ended: (run: NoMissionRun) => void;
}

/** What a mission run's end notification reads of the mission windows and opens. */
export interface RunEndNotice {
  /** The title of the live mission at `mission`, undefined when no live mission stands at that path. */
  title: (mission: string) => string | undefined;
  /** Whether the window of the mission at `mission` is open and the active editor. */
  active: (mission: string) => boolean;
  /** Opens the window of the mission at `mission`, or reveals it when one is already open. */
  open: (mission: string) => void;
}

let listeners: RunListeners | undefined;

/**
 * Registers the listener that ends a run when its terminal closes (`closeRun`); `started` is called
 * after every run starts, and `ended` after every end, at a run's end signal and at its terminal's
 * close.
 */
export function registerRuns(context: vscode.ExtensionContext, on: RunListeners): void {
  listeners = on;
  context.subscriptions.push(vscode.window.onDidCloseTerminal((terminal) => closeRun(terminal)));
}

/**
 * Ends what the run of `terminal` still holds as its terminal closes: every file watch of the run
 * looks one last time, its pause request and session file are let go, and, when it held a note, a
 * mission's run, its waiting, or a mission-starting run, the note is cleared, what the run's starter
 * asked to be called on its close is called, and then `ended`. A run whose note a run following it
 * took over holds none, so its close calls neither. A run that still held its mission's run at the
 * close, its end signal not yet seen, is reported as the mission's last run (`reportClosed`): as its
 * end file says when it stood at that last look, a run whose terminal closed by itself as soon as it
 * finished included, and as stopped when none stood.
 */
function closeRun(terminal: vscode.Terminal): void {
  const looks = watches.get(terminal) ?? [];
  watches.delete(terminal);
  for (const look of looks) {
    void look(true);
  }
  const mission = running.mission(terminal);
  const stood = endings.get(terminal);
  const end = stood ?? { outcome: 'stopped' };
  endings.delete(terminal);
  const closed = closers.get(terminal);
  closers.delete(terminal);
  notePauseAtEnd(terminal);
  stopTaskRun(terminal);
  if (running.close(terminal)) {
    closed?.();
    if (mission !== undefined) {
      reportClosed(mission, terminal, end);
      if (reports.has(terminal)) {
        void answeredSince(terminal, mission).then((answered) => reportEnd(terminal, end, answered));
      }
      if (stood !== undefined) {
        notifyEnd(mission, terminal, stood);
      }
    }
    listeners?.ended();
  }
}

/**
 * Tells the `report` listener, once, that the reported chain of `terminal` ended as `end` says,
 * with the run-end notification's words for it, the line it ended on as its end file said, and the
 * questions `answered`, and stops the reading of its progress file; a run not reported, or one
 * already told, tells nothing.
 */
function reportEnd(terminal: vscode.Terminal, end: RunEnd, answered: Answered[] | undefined): void {
  const reported = reports.get(terminal);
  if (reported === undefined) {
    return;
  }
  reports.delete(terminal);
  reported.stop();
  const endedOn = endedOns.get(terminal);
  endedOns.delete(terminal);
  const { run } = reported;
  const inTasks = run.tasks === true || reported.part === 'tasks';
  const taskRun = inTasks ? { paused: reported.paused === true, ...remainingAtEnd(reported.root, run.mission) } : undefined;
  const derived = reported.derived ?? (derivesTasks(run) && reported.part !== 'assign' && reported.part !== 'tasks' ? remainingAtEnd(reported.root, run.mission).remaining : undefined);
  listeners?.report?.ended(run, {
    end,
    notice: runEndMessage(run.title, run.recipe, end),
    ...(endedOn === undefined ? {} : { endedOn }),
    ...(answered === undefined ? {} : { answered }),
    ended: Math.floor(Date.now() / 1000),
    ...(taskRun === undefined ? {} : { taskRun }),
    ...(derived === undefined ? {} : { derived }),
    ...(reported.assigned === undefined ? {} : { assigned: reported.assigned }),
    ...(reported.part === undefined ? {} : { part: reported.part }),
    ...(end.outcome === 'stopped' && stoppedMissions().includes(run.mission) ? { waits: true as const } : {}),
  });
}

/** Whether the reported run `run` derives its mission's tasks: a chain declaring the Derive tasks step, `Derive and complete tasks`' included. */
function derivesTasks(run: ReportedRun): boolean {
  return run.chained === true || (run.stage === 'derive' && run.tasks !== true && run.assign !== true);
}

/**
 * The titles of the tasks the `TASKS_TODO.md` of the mission at `mission` holds in the project at
 * `root`, in order, as `remaining`; nothing where no root is known or the list cannot be read.
 */
function remainingAtEnd(root: string | undefined, mission: string): { remaining?: string[] } {
  if (root === undefined) {
    return {};
  }
  const read = readTaskList(path.join(root, mission, TASK_LIST_NAME));
  if (read.state === 'read') {
    return { remaining: read.tasks.map((task) => task.title) };
  }
  return read.state === 'missing' ? { remaining: [] } : {};
}

/** Notes, for the reported task run of `terminal`, whether its pause request stands as it ends, before the request is let go. */
function notePauseAtEnd(terminal: vscode.Terminal): void {
  const reported = reports.get(terminal);
  const pause = pauses.get(terminal);
  if (reported !== undefined && pause !== undefined) {
    reported.paused = pause.requested();
  }
}

/**
 * The questions the action the run of `terminal` belongs to answered for the mission at `mission`,
 * read through the `history` listener from the HEAD noted at the action's start, undefined when no
 * history is listened to, no HEAD was noted, or a read failed.
 */
async function answeredSince(terminal: vscode.Terminal, mission: string): Promise<Answered[] | undefined> {
  const since = heads.get(terminal);
  const history = listeners?.history;
  if (since === undefined || history === undefined) {
    return undefined;
  }
  try {
    const head = await since.head;
    return head === undefined ? undefined : await history.answers(since.root, mission, head);
  } catch {
    return undefined;
  }
}

/**
 * Notes the run of `terminal`, closed while it still held the mission at `mission`, as that
 * mission's last run, ended as `end` says, at once with no answered questions, and, once they are
 * read, adds them and tells `ended` again, unless the mission's next run started meanwhile.
 */
function reportClosed(mission: string, terminal: vscode.Terminal, end: RunEnd): void {
  const report: LastRun = { ...end };
  lastRuns.set(mission, report);
  if (heads.get(terminal) === undefined || listeners?.history === undefined) {
    return;
  }
  void answeredSince(terminal, mission).then((answered) => {
    if (answered !== undefined && lastRuns.get(mission) === report) {
      report.answered = answered;
      listeners?.ended();
    }
  });
}

/** Lets go the pause request and, after a last read, the session file of the task run of `terminal`, when it is one. */
function stopTaskRun(terminal: vscode.Terminal): void {
  pauses.get(terminal)?.remove();
  pauses.delete(terminal);
  sessionReads.get(terminal)?.();
  sessionReads.delete(terminal);
}

/**
 * Ends the run of `terminal` at its end signal: once every other file watch of the run looked at its
 * file and did what it stood for, a run following it taking the mission's note over, the mission
 * whose run it still holds has the questions its action answered read (`answeredSince`), and is then
 * released (`RunningRuns.release`), its terminal noted as waiting, the run noted as its last run,
 * ended as its end file says, with those questions, the run's pause request and session file are let
 * go, and `ended` is called. A run that holds no mission's run by then, taken over or closed, changes
 * nothing, its close having reported it.
 */
async function endRun(terminal: vscode.Terminal): Promise<void> {
  const end = endings.get(terminal) ?? { outcome: 'stopped' };
  await Promise.all((watches.get(terminal) ?? []).map((look) => look(false)));
  const held = running.mission(terminal);
  if (held === undefined) {
    return;
  }
  const answered = await answeredSince(terminal, held);
  const mission = running.release(terminal);
  if (mission === undefined) {
    return;
  }
  endings.delete(terminal);
  lastRuns.set(mission, answered === undefined ? { ...end } : { ...end, answered });
  stopTaskRun(terminal);
  listeners?.ended();
  notifyEnd(mission, terminal, end);
  reportEnd(terminal, end, answered);
}

/**
 * Disposes of the terminal of the mission at `mission` that waits after its run's end signal, when
 * it has one other than `follows`, ending its run as its close does, before a new run of that
 * mission starts.
 */
function disposeWaiting(mission: string, follows?: vscode.Terminal): void {
  const waiting = running.waiting(mission);
  if (waiting === undefined || waiting === follows) {
    return;
  }
  closeRun(waiting);
  waiting.dispose();
}

/** The paths of the missions with a running runner, sorted. */
export function runningMissions(): string[] {
  return running.missions();
}

/** The paths of the missions whose run ended at its end signal while its terminal is still open, sorted. */
export function waitingMissions(): string[] {
  return running.waitingMissions();
}

/**
 * The paths of the missions whose last run stopped and whose terminal is still open, sorted: each
 * waits on the user from the moment its run stops, at its end signal, until that terminal closes,
 * by the keypress the runner waits for or by the user disposing of it, held only in this in-memory
 * note. A run that finished and whose terminal still waits is left out.
 */
export function stoppedMissions(): string[] {
  return running.waitingMissions().filter((mission) => lastRuns.get(mission)?.outcome === 'stopped');
}

/**
 * The workflow step noted beside the running runner of the mission at `mission`, the one the recipe
 * its run was started as declares by its `Stage:` line, or undefined while it has none or that
 * recipe declares none.
 */
export function runningStage(mission: string): WorkflowStep | undefined {
  return running.stage(mission);
}

/**
 * The note of every mission's running run, sorted by the mission's path: the action it was started
 * as, the variant the click ran where it ran one, and the moment the action started.
 */
export function runNotes(): PostedRun[] {
  const posted: PostedRun[] = [];
  for (const mission of running.missions()) {
    const terminal = running.terminal(mission);
    const note = terminal === undefined ? undefined : notes.get(terminal);
    if (note !== undefined) {
      posted.push({ mission, ...note });
    }
  }
  return posted;
}

/** The pause request of the task run the mission at `mission` holds, or undefined while its held run is none or another kind. */
function heldPause(mission: string): PauseRequest | undefined {
  const terminal = running.terminal(mission);
  return terminal === undefined ? undefined : pauses.get(terminal);
}

/**
 * The paths of the missions whose running runner is a task run, sorted: not a chain or an
 * Auto-assign run, the earlier steps of `Derive and complete tasks` included, each of which holds
 * its mission until the run following it takes the note over.
 */
export function taskRunMissions(): string[] {
  return running.missions().filter((mission) => heldPause(mission) !== undefined);
}

/** The paths of the missions whose task run has a pause pending, its pause-request file standing, sorted. */
export function pausingMissions(): string[] {
  return running.missions().filter((mission) => heldPause(mission)?.requested() === true);
}

/**
 * Asks for a pause of the task run the mission at `mission` holds, writing its pause-request file,
 * when `pause` holds, and withdraws the request, removing the file, otherwise. Returns whether the
 * mission holds a task run to do it for; a write or removal that fails throws.
 */
export function setPause(mission: string, pause: boolean): boolean {
  const request = heldPause(mission);
  if (request === undefined) {
    return false;
  }
  const before = request.requested();
  if (pause) {
    request.request();
  } else {
    request.withdraw();
  }
  const terminal = running.terminal(mission);
  const reported = terminal === undefined ? undefined : reports.get(terminal);
  if (reported !== undefined && before !== pause) {
    listeners?.report?.pauseChanged?.(reported.run, pause);
  }
  return true;
}

/**
 * Whether the mission at `mission` has a running runner other than the run of `follows`, the
 * terminal of the run a run about to start follows, when given. When it has, shows the notification
 * and reveals that run's terminal: the fallback for a click that reaches the extension although the
 * page draws that mission's action buttons disabled.
 */
export function refuseWhileRunning(mission: string, follows?: vscode.Terminal): boolean {
  const terminal = running.terminal(mission);
  if (terminal === undefined || (follows !== undefined && terminal === follows)) {
    return false;
  }
  void vscode.window.showInformationMessage(ALREADY_RUNNING);
  terminal.show();
  return true;
}

/**
 * Brings the terminal of the running runner of the mission at `mission` forward without taking the
 * focus, as its window becoming the active editor does, and does nothing when it has none. The
 * focus stays with the window, since a terminal that took it would deactivate the window and bring
 * the terminal forward again on the next click back into it.
 */
export function showRunTerminal(mission: string): void {
  running.terminal(mission)?.show(true);
}

/**
 * Brings the terminal of the running runner of the mission at `mission` forward and gives it the
 * focus, as the page's `Show terminal` control asks, and returns whether the mission has one.
 */
export function bringRunTerminal(mission: string): boolean {
  const terminal = running.terminal(mission);
  terminal?.show();
  return terminal !== undefined;
}

/**
 * Starts the runner's `chain` over a recipe's lines for the mission at `mission`, unless a run for
 * that mission is running, or, `mission` undefined, for no mission, as a mission-starting row
 * does. Every optional placeholder with an empty value is dropped from the lines, every known
 * placeholder is written as a reference to its session variable, and `values`, keyed by
 * placeholder name, are set only in the terminal's environment. The run
 * starts at `root`, the project root, or where the terminal starts by default when undefined.
 * `closed`, when given, is called once the run's terminal closes, ahead of the `ended` listener.
 * `variant`, when given, is the name of the variant the click ran, noted beside the run's terminal.
 * `ended`, when given for a run of no mission, hands the runner `--end-file` and is called with how
 * the run ended the moment that file stands (`launch`).
 * Returns whether a run started, its terminal created.
 */
export function startChain(
  context: vscode.ExtensionContext,
  root: string | undefined,
  mission: string | undefined,
  recipe: string,
  lines: readonly string[],
  values: Readonly<Record<string, string>>,
  closed?: () => void,
  variant?: string,
  ended?: (end: RunEnd) => void,
): boolean {
  const terminal = launchChain(context, root, mission, recipe, lines, values, undefined, variant, ended, true);
  if (terminal !== undefined && closed !== undefined) {
    closers.set(terminal, closed);
  }
  return terminal !== undefined;
}

/**
 * Starts the runner's `chain` as `startChain` does, the runner's `--finished-file` naming
 * `finishedFile` when given, noted with the variant named `variant` when given, a run of no mission
 * handed an end file whose standing is told to `ended` when given, a mission's chain told to the
 * `report` listener when `reported` holds, with the Short Title `values` carry, as the one run of
 * `Derive and complete tasks` when it is `chained`, and returns its terminal, or undefined when a
 * run for `mission` is running and nothing started.
 */
function launchChain(
  context: vscode.ExtensionContext,
  root: string | undefined,
  mission: string | undefined,
  recipe: string,
  lines: readonly string[],
  values: Readonly<Record<string, string>>,
  finishedFile?: string,
  variant?: string,
  ended?: (end: RunEnd) => void,
  reported: boolean | 'chained' = false,
): vscode.Terminal | undefined {
  if (mission !== undefined && refuseWhileRunning(mission)) {
    return undefined;
  }
  const filled = lines.map((line) => buildLine(line, values));
  const finishing = finishedFile === undefined ? [] : ['--finished-file', finishedFile];
  const question = values['Short Title'];
  return launch(root, mission, recipe, [runnerFile(context), 'chain', ...finishing, '--', ...filled], sessionEnvironment(values), undefined, {
    variant,
    headless: lines.some((line) => isHeadless(line)),
    ...(mission === undefined && ended !== undefined ? { ended } : {}),
    ...(reported === 'chained'
      ? { report: { chained: true, lines: filled } }
      : reported
        ? { report: { ...(question !== undefined && question.trim() !== '' ? { question } : {}), lines: filled } }
        : {}),
  });
}

/** The name the finished file's directory of a chain that ends in the task run opens with. */
export const CHAIN_SIGNAL_PREFIX = 'gurita-chain-';

/**
 * Starts the runner's `chain` over a recipe's lines for the mission at `mission` as `startChain`
 * does, unless a run for that mission is running, the runner's `--finished-file` naming a file of
 * the extension's own, made afresh under the system's temporary directory with a name opening
 * `gurita-chain-`, and calls `next` with the chain's terminal at most once: as soon as that file
 * stands, every line having finished, while the run goes or, at the latest, when its terminal
 * closes, never when it closed with none standing, a chain that stopped or ended early. The file's
 * directory is taken away once it was looked for the last time. The run is noted with the variant
 * named `variant` when given. On a connected project it is told to the `report` listener as the one
 * run of `Derive and complete tasks`, the report carried on to the runs following it (`launch`).
 * Returns whether the chain started; a directory that cannot be made starts nothing and throws.
 */
export function startChainThen(
  context: vscode.ExtensionContext,
  root: string,
  mission: string,
  recipe: string,
  lines: readonly string[],
  values: Readonly<Record<string, string>>,
  next: (chain: vscode.Terminal) => void,
  variant?: string,
): boolean {
  if (refuseWhileRunning(mission)) {
    return false;
  }
  const finished = finishedSignal(CHAIN_SIGNAL_PREFIX);
  const terminal = launchChain(context, root, mission, recipe, lines, values, finished.file, variant, undefined, 'chained');
  if (terminal === undefined) {
    finished.remove();
    return false;
  }
  watchFile(
    terminal,
    () => finished.finished(),
    (ready) => {
      finished.remove();
      if (ready) {
        next(terminal);
      }
    },
  );
  return true;
}

/** The error notification a send to Claude Desktop the opener reported failed shows, for the action `recipe`. */
export function desktopSendFailed(recipe: string, cause: string): string {
  return `The action "${recipe}" could not be sent to Claude Desktop: ${cause}`;
}

/** The notice an action whose prompt is too long for Claude Desktop shows as it runs in a terminal instead. */
export function desktopPromptTooLong(recipe: string, length: number): string {
  return (
    `The prompt of the action "${recipe}" is too long for Claude Desktop ` +
    `(${length.toLocaleString('en-US')} characters, past its limit of ${DESKTOP_PROMPT_LIMIT.toLocaleString('en-US')}), ` +
    'so it runs in a terminal instead.'
  );
}

/**
 * Starts the action `recipe` of `lines` with `values`, as `startChain` takes them, unless its last
 * line opens with `claude-desktop`: that line is sent to Claude Desktop instead, unless a run for
 * `mission` is running, its prompt with `values` written in carried with `root` as `folder` in the
 * `claude://code/new` link passed to `open`. The one line of a one-line variant is sent at once, no
 * terminal created, no run held, and `closed` never called. The earlier lines of a chain are started
 * first by `startChain`'s path as an ordinary tracked run with `values` and `closed`, the runner
 * told to write a finished file once they all finished, and the last line is sent as soon as that
 * file stands or, at the latest, when the run's terminal closes, at most once; a run that stopped
 * writes no file and sends nothing. A prompt past the limit Desktop accepts is not sent: the
 * variant, its last line with the opening word replaced by `claude`, is started by `startChain` as
 * a chain with `values` and `closed`, after one notice saying the prompt was too long for Claude
 * Desktop. The promise settles once a one-line variant's send is known, a failed send shown in one
 * error notification carrying the cause the opener reported, and at once for a chain, whose later
 * send is shown the same way. A run it starts is noted with the variant named `variant` when given.
 * The promise tells whether a run started, its terminal created, so `closed` will be called at its
 * close: never for a one-line variant sent to Claude Desktop. A run of no mission, `mission`
 * undefined, is handed an end file only when the `noMissionEnd` listener settles that the project is
 * connected to Discord as it starts, asked before anything starts, and that listener is told the
 * run's end, with `recipe` and `variant`, the moment the file stands.
 */
export async function startAction(
  context: vscode.ExtensionContext,
  root: string | undefined,
  mission: string | undefined,
  recipe: string,
  lines: readonly string[],
  values: Readonly<Record<string, string>>,
  closed?: () => void,
  variant?: string,
): Promise<boolean> {
  const ended = mission === undefined ? await noMissionEnded(recipe, variant) : undefined;
  const line = desktopLine(lines);
  if (line === undefined) {
    return startChain(context, root, mission, recipe, lines, values, closed, variant, ended);
  }
  if (mission !== undefined && refuseWhileRunning(mission)) {
    return false;
  }
  const earlier = lines.slice(0, -1);
  const prompt = desktopPrompt(line, values);
  const fallback = desktopFallbackLine(line);
  if (tooLongForDesktop(prompt) && fallback !== undefined) {
    void vscode.window.showInformationMessage(desktopPromptTooLong(recipe, prompt.length));
    return startChain(context, root, mission, recipe, [...earlier, fallback], values, closed, variant, ended);
  }
  const send = async (): Promise<void> => {
    const cause = await openDesktopLink(desktopLink(prompt, root));
    if (cause !== undefined) {
      void vscode.window.showErrorMessage(desktopSendFailed(recipe, cause));
    }
  };
  if (earlier.length === 0) {
    await send();
    return false;
  }
  let finished: FinishedSignal;
  try {
    finished = finishedSignal();
  } catch (error) {
    void vscode.window.showErrorMessage(desktopSendFailed(recipe, error instanceof Error ? error.message : String(error)));
    return false;
  }
  const terminal = launchChain(context, root, mission, recipe, earlier, values, finished.file, variant, ended, true);
  if (terminal === undefined) {
    finished.remove();
    return false;
  }
  if (closed !== undefined) {
    closers.set(terminal, closed);
  }
  // Sends the last line once the finished file stands; at the terminal's close the run is over
  // either way, so the signal is taken away whether or not it stands.
  watchFile(
    terminal,
    () => finished.finished(),
    (ready) => {
      finished.remove();
      if (ready) {
        void send();
      }
    },
  );
  return true;
}

/**
 * What a run of no mission started as the action `recipe`, on the variant named `variant`, tells its
 * end to: the `noMissionEnd` listener's `ended`, when that listener settles that the project is
 * connected to Discord now, and undefined otherwise, a check that fails counting as not connected,
 * so the run is handed no end file.
 */
async function noMissionEnded(recipe: string, variant: string | undefined): Promise<((end: RunEnd) => void) | undefined> {
  const told = listeners?.noMissionEnd;
  if (told === undefined) {
    return undefined;
  }
  let connected: boolean;
  try {
    connected = await told.connected();
  } catch {
    connected = false;
  }
  if (!connected) {
    return undefined;
  }
  return (end) => told.ended({ recipe, ...(variant === undefined ? {} : { variant }), end });
}

/**
 * Looks, while the run of `terminal` goes, every `FINISHED_POLL_MS`, for the file `stands` tells of,
 * and once more when the terminal closes, calling `settle` exactly once, with whether the file
 * stood: as soon as it stands, or, at the latest, at the close, when it is called with false if the
 * file still does not stand. A chain's finished file, an assigning run's result file, and every
 * mission run's end file are read this way. The look is kept as one of the run's watches, so the
 * run's end signal can have it look at once (`endRun`), waiting on what `settle` gives back, a
 * promise for work it started, before the run is released.
 */
function watchFile(terminal: vscode.Terminal, stands: () => boolean, settle: (stood: boolean) => unknown): void {
  let settled: Promise<void> | undefined;
  const look = (closing: boolean): Promise<void> => {
    if (settled !== undefined) {
      return settled;
    }
    const stood = stands();
    if (!stood && !closing) {
      return Promise.resolve();
    }
    settled = Promise.resolve();
    clearInterval(timer);
    settled = Promise.resolve(settle(stood)).then(
      () => undefined,
      () => undefined,
    );
    return settled;
  };
  const timer = setInterval(() => void look(false), FINISHED_POLL_MS);
  timer.unref?.();
  watches.set(terminal, [...(watches.get(terminal) ?? []), look]);
}

/**
 * Starts the assigning run of Auto-assign for the mission at `mission` as the runner's `assign`
 * command, `args` being that command and its arguments as `autoAssignArguments` gives them, unless a
 * run for that mission other than the one of `follows`, the run it follows when given, is running:
 * one runner, a terminal's own process at `root`, the project root, held and posted as every run is
 * until it ends, taking the mission's note over from the run it follows, its terminal
 * named after the action `recipe`, its environment holding no value of the extension's. While it
 * goes the result file `stands` tells of is looked for as a chain's finished file is, and `settle`
 * is called exactly once, with whether it stood: as soon as it stands, or at the latest when the
 * terminal closes, the run's end signal waiting on the promise it gives back, when it gives one, so
 * a run that work starts following this one takes the mission's note over before it is released. A
 * run following another keeps that run's note, its action, variant, and start. A run following
 * none is told to the `report` listener on a connected project, as one run reporting in the Derive
 * tasks thread, its end carrying what it assigned once that is noted (`reportAssigned`); a run
 * following the chain of `Derive and complete tasks` carries that chain's report on as its Auto-assign
 * step. Returns the run's terminal, or undefined when it did not start.
 */
export function startAssignRun(
  context: vscode.ExtensionContext,
  root: string,
  mission: string,
  recipe: string,
  args: readonly string[],
  stands: () => boolean,
  settle: (stood: boolean) => unknown,
  follows?: vscode.Terminal,
): vscode.Terminal | undefined {
  if (refuseWhileRunning(mission, follows)) {
    return undefined;
  }
  const terminal = launch(root, mission, recipe, [runnerFile(context), ...args], {}, undefined, { follows, headless: true, ...(follows === undefined ? { report: { assign: true } } : {}) });
  watchFile(terminal, stands, settle);
  return terminal;
}

/**
 * Starts the task run for the mission at `mission` as the runner's `loop` command, `args` being that
 * command and its arguments as `taskRunArguments` gives them, unless a run for that mission other
 * than the one of `follows`, the run it follows when given, is running: one runner, a terminal's own
 * process at `root`, the project root, held and posted as every run is until it ends,
 * taking the mission's note over from the run it follows, its terminal named after the action
 * `recipe`. Every assignment reaches the runner on its command line, so the terminal's environment
 * holds no value of the extension's and nothing the extension holds is read once it has started.
 * The runner is handed `--print-dir` after `args`, naming the directory Antigravity task sessions'
 * prints are kept in (`antigravityPrintsDirectory`), which outlives the run, then `--session-file`,
 * naming the session file of a report made afresh for the run (`sessionReport`), and then
 * `--pause-file`, last, naming the file of a pause
 * request made afresh for the run (`pauseRequest`), each held as the run's until it ends, when its
 * directory is taken away. The session file is read while the run goes, every
 * `FINISHED_POLL_MS`, and once more when the run ends, and each session it reports is
 * remembered in the project's `workspaceState` for its task on `mission` (`rememberSessions`), the
 * task reported last held in memory as the run's task in flight (`missionTaskInFlight`) until the
 * run ends. The run is noted with the variant named `variant` when given, and a run following
 * another keeps that run's note, its action, variant, and start. A run following none is told to
 * the `report` listener on a connected project, its tasks with the assignments `args` hand them, and
 * a run following a run of `Derive and complete tasks` carries that run's report on as its task run.
 * Returns whether the run started; a directory that cannot be made starts nothing and throws.
 */
export function startTaskRun(
  context: vscode.ExtensionContext,
  root: string,
  mission: string,
  recipe: string,
  args: readonly string[],
  follows?: vscode.Terminal,
  variant?: string,
): boolean {
  if (refuseWhileRunning(mission, follows)) {
    return false;
  }
  const report = sessionReport();
  let pause: PauseRequest;
  try {
    pause = pauseRequest();
  } catch (error) {
    report.remove();
    throw error;
  }
  const handed = withPauseFile(withSessionFile(withPrintDirectory(args, antigravityPrintsDirectory()), report.file), pause.file);
  launch(root, mission, recipe, [runnerFile(context), ...handed], {}, (terminal) => {
    pauses.set(terminal, pause);
    sessionReads.set(terminal, readSessions(context, mission, report, reports.get(terminal)));
  }, { variant, follows, headless: true, report: { tasks: handedAssignments(args) } });
  return true;
}

/**
 * The assignment each task takes as the runner `loop`'s arguments `args` hand them: a title one
 * `--task TITLE HARNESS MODEL EFFORT SOURCE` group names takes that group's, any other the
 * `--default HARNESS MODEL EFFORT` group's with the source `default`, and none where no default is
 * handed, as the runner chooses.
 */
export function handedAssignments(args: readonly string[]): (title: string) => ReportedAssignment | undefined {
  const tasks = new Map<string, ReportedAssignment>();
  let fallback: ReportedAssignment | undefined;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--task' && index + 5 < args.length) {
      const [title, harness, model, effort, source] = args.slice(index + 1, index + 6);
      tasks.set(title.trim(), { harness, model, effort, source });
      index += 5;
    } else if (args[index] === '--default' && index + 3 < args.length) {
      const [harness, model, effort] = args.slice(index + 1, index + 4);
      fallback = { harness, model, effort, source: 'default' };
      index += 3;
    }
  }
  return (title) => tasks.get(title.trim()) ?? fallback;
}

/**
 * Reads the session file of `report` every `FINISHED_POLL_MS` while the task run of the mission at
 * `mission` goes, remembering in the project's `workspaceState` each session it reports whenever its
 * text has changed since the last read, and holding the task it reported last, with the moment the
 * run reached it, as the mission's task in flight; the function given back stops the reading after
 * a last read, lets the task in flight go, and takes the file's directory away, as the run's
 * terminal closing does. A store that cannot be written is passed over, the next change read trying
 * again. For a run `entry` holds as reported to the `report` listener, each look then tells it the
 * task in flight, each time it is another than the one last told, with the assignment it takes,
 * and, from the run's progress file, read after the session file, the task whose session was
 * reopened for the person, each time it is another than the one last told, a file no longer
 * standing letting the last go. The session of a task reopened on Claude Code is opened with its
 * transcript, the one of the session id the session file reports for the task.
 */
function readSessions(context: vscode.ExtensionContext, mission: string, report: SessionReport, entry?: ReportedEntry): () => void {
  let last: string | undefined;
  let toldTask: string | undefined;
  let toldReopened: string | undefined;
  let reported: TaskReportedSession[] = [];
  const transcript = (title: string): string | undefined => {
    const session = reported.find((each) => each.title === title && each.harness === CLAUDE_HARNESS);
    return session === undefined || entry?.root === undefined ? undefined : claudeTranscriptFile(entry.root, session.sessionId);
  };
  const tell = (): void => {
    const reporting = listeners?.report;
    if (entry === undefined || reporting === undefined) {
      return;
    }
    const flying = inFlight.get(mission);
    if (flying !== undefined && flying.title !== toldTask) {
      toldTask = flying.title;
      const assignment = entry.assignments?.(flying.title);
      reporting.taskStarted?.(entry.run, { title: flying.title, started: flying.started, ...(assignment === undefined ? {} : { assignment }) });
    }
    const reopened = entry.progress === undefined ? undefined : readReopenedTask(entry.progress);
    if (reopened === undefined) {
      toldReopened = undefined;
      entry.sessions?.leave();
    } else if (reopened.title !== toldReopened) {
      toldReopened = reopened.title;
      reporting.taskReopened?.(entry.run, reopened);
      if (reopened.harness === CLAUDE_HARNESS) {
        entry.sessions?.open(`task ${reopened.title}`, { closing: false, task: reopened.title }, () => transcript(reopened.title));
      } else {
        entry.sessions?.leave();
      }
    }
    entry.sessions?.look();
  };
  const look = (): void => {
    const text = report.read();
    if (text === undefined || text === last) {
      tell();
      return;
    }
    last = text;
    reported = readReportedSessions(text);
    const flying = taskInFlight(reported);
    if (flying === undefined) {
      inFlight.delete(mission);
    } else {
      inFlight.set(mission, flying);
    }
    rememberSessions(context.workspaceState, mission, reported).then(undefined, () => {
      last = undefined;
    });
    tell();
  };
  const timer = setInterval(look, FINISHED_POLL_MS);
  timer.unref?.();
  return () => {
    clearInterval(timer);
    look();
    entry?.sessions?.leave();
    inFlight.delete(mission);
    report.remove();
  };
}

/** The harness a task's session is reopened for Remote Control on, a task run's progress file naming it so. */
const CLAUDE_HARNESS = 'claude';

/** The bundled runner's path. */
export function runnerFile(context: vscode.ExtensionContext): string {
  return context.asAbsolutePath(RUNNER_FILE);
}

/**
 * Creates the run's terminal, the runner its own process, holds it as the run of `mission`, noted
 * with the step the `stage` listener gives for the action `recipe` and, beside it, the run's note:
 * the note of the run of `follows`, when given and noted, and otherwise the action `recipe`, the
 * variant named `variant` when given, and the moment now. Calls `held` with it, when given, before
 * the `started` listener is told, so what it notes is posted with the run's start, and shows it.
 * A run of a mission first disposes of that mission's waiting terminal, unless it is the one of
 * `follows` (`disposeWaiting`), and is handed `--end-file` naming a new end signal's file, looked
 * for as a chain's finished file is (`watchFile`), the run ended at once when it stands (`endRun`)
 * and the signal's directory taken away once it was looked for the last time; a directory that
 * cannot be made starts the run without the option, its end then being its terminal's close.
 * A run of a mission `about.headless` says holds a headless line is noted to notify its end
 * (`notifying`) when the `notice` listener reads a live mission at its path. A run of no mission is
 * handed an end file only when `about.ended` is given: the moment it stands, `about.ended` is called
 * with how the run ended and the signal's directory is taken away, nothing else of the run changing,
 * its end for the extension still its terminal's close; a directory that cannot be made starts it
 * without the option.
 */
function launch(
  root: string | undefined,
  mission: string | undefined,
  recipe: string,
  args: string[],
  env: Record<string, string>,
  held?: (terminal: vscode.Terminal) => void,
  about: {
    variant?: string;
    follows?: vscode.Terminal;
    headless?: boolean;
    ended?: (end: RunEnd) => void;
    report?: { question?: string; tasks?: (title: string) => ReportedAssignment | undefined; assign?: true; chained?: true; lines?: readonly string[] };
  } = {},
): vscode.Terminal {
  let end: EndSignal | undefined;
  let since: { root: string; head: Promise<string | undefined> } | undefined;
  if (mission !== undefined) {
    disposeWaiting(mission, about.follows);
    if (about.follows === undefined) {
      lastRuns.delete(mission);
      const history = listeners?.history;
      if (root !== undefined && history !== undefined) {
        since = { root, head: history.head(root).catch(() => undefined) };
      }
    } else {
      since = heads.get(about.follows);
    }
    try {
      end = endSignal();
    } catch {
      end = undefined;
    }
  } else if (about.ended !== undefined) {
    try {
      end = endSignal();
    } catch {
      end = undefined;
    }
  }
  const reporting = mission === undefined || end === undefined ? undefined : connectedReporting();
  const followedNote = about.follows === undefined ? undefined : notes.get(about.follows);
  const remote: RemoteSession | undefined =
    reporting !== undefined && end !== undefined && mission !== undefined && REMOTE_COMMANDS.includes(args[1])
      ? { name: remoteSessionName(listeners?.notice?.title(mission) ?? mission, followedNote?.recipe ?? recipe), file: end.remoteId }
      : undefined;
  const endSession = remote !== undefined && end !== undefined && args[1] === 'loop' ? end.endSession : undefined;
  const terminal = vscode.window.createTerminal({
    name: mission === undefined ? `Gurita: ${recipe}` : `Gurita: ${recipe} (${mission})`,
    shellPath: PYTHON,
    shellArgs: runnerArguments(end === undefined ? args : withEndFile(args, end.file, reporting === undefined ? undefined : end.progress, remote, endSession), autoCloseFinishedRuns()),
    cwd: root,
    env,
    isTransient: true,
  });
  running.hold(mission, terminal, mission === undefined ? undefined : listeners?.stage?.(recipe));
  if (since !== undefined) {
    heads.set(terminal, since);
  }
  if (mission !== undefined) {
    const title = about.headless === true ? listeners?.notice?.title(mission) : undefined;
    if (title !== undefined) {
      notifying.set(terminal, title);
    }
    notes.set(terminal, followedNote ?? { recipe, ...(about.variant === undefined ? {} : { variant: about.variant }), started: Math.floor(Date.now() / 1000) });
  }
  let reported: ReportedRun | undefined;
  const carried = about.follows === undefined ? undefined : reports.get(about.follows);
  let part: Exclude<ChainedPart, 'chain'> | undefined;
  if (carried !== undefined && carried.run.chained === true && about.follows !== undefined && mission !== undefined) {
    part = about.report?.tasks === undefined ? 'assign' : 'tasks';
    carryReport(about.follows, terminal, carried, part, root, end === undefined || reporting === undefined ? undefined : end.progress, about.report?.tasks, remote, endSession);
  } else if (about.follows === undefined && reporting !== undefined && end !== undefined && mission !== undefined && about.report !== undefined) {
    const note = notes.get(terminal) as RunNote;
    const stage = running.stage(mission);
    reported = {
      mission,
      title: listeners?.notice?.title(mission) ?? mission,
      recipe: note.recipe,
      ...(note.variant === undefined ? {} : { variant: note.variant }),
      started: note.started,
      ...(stage === undefined ? {} : { stage }),
      ...(about.report.question === undefined ? {} : { question: about.report.question }),
      ...(about.report.tasks === undefined ? {} : { tasks: true as const }),
      ...(about.report.assign === undefined ? {} : { assign: true as const, stage: 'derive' as const }),
      ...(about.report.chained === undefined ? {} : { chained: true as const }),
    };
    const sessions = remote === undefined ? undefined : sessionWatch(reported, remote, root);
    reports.set(
      terminal,
      about.report.tasks !== undefined
        ? { run: reported, stop: () => undefined, root, progress: end.progress, assignments: about.report.tasks, ...(sessions === undefined ? {} : { sessions }), ...(endSession === undefined ? {} : { endSession }) }
        : about.report.assign !== undefined
          ? { run: reported, stop: () => undefined, root }
          : {
              run: reported,
              stop: readProgress(reporting, reported, end.progress, sessions === undefined ? undefined : { watch: sessions, lines: about.report.lines ?? [] }),
              root,
              ...(sessions === undefined ? {} : { sessions }),
              ...(about.report.chained === undefined ? {} : { part: 'chain' as const }),
            },
    );
  }
  if (end !== undefined && mission === undefined) {
    const signal = end;
    const told = about.ended;
    watchFile(
      terminal,
      () => signal.ended(),
      (ended) => {
        const ending = ended ? readRunEnd(signal.file) : undefined;
        signal.remove();
        if (ending !== undefined) {
          told?.(ending);
        }
      },
    );
  } else if (end !== undefined) {
    const signal = end;
    watchFile(
      terminal,
      () => signal.ended(),
      (ended) => {
        if (ended) {
          endings.set(terminal, readRunEnd(signal.file));
          const endedOn = reporting === undefined ? undefined : readEndedOn(signal.file);
          if (endedOn !== undefined) {
            endedOns.set(terminal, endedOn);
          }
          notePauseAtEnd(terminal);
        }
        reports.get(terminal)?.stop();
        signal.remove();
        return ended ? endRun(terminal) : undefined;
      },
    );
  }
  held?.(terminal);
  terminal.show();
  listeners?.started();
  if (reported !== undefined) {
    reporting?.started(reported);
  }
  if (carried !== undefined && part !== undefined) {
    listeners?.report?.partStarted?.(carried.run, part);
  }
  return terminal;
}

/**
 * Carries the report of `Derive and complete tasks`, held by the run of `from` as `entry`, on to the
 * run of `to` that follows it as its part `part`, at the project root `root`: the reading of the
 * progress file of the run it follows is stopped after a last read, the titles the task list holds
 * are noted as derived when it follows the chain, and the report is held by `to` from now on, the
 * task run reading its reopened tasks from `progress`, when handed one, with the assignments
 * `assignments` give, telling its sessions through `remote`, when it was handed one, and holding the
 * end-session request file `endSession`, when it was handed one.
 */
function carryReport(
  from: vscode.Terminal,
  to: vscode.Terminal,
  entry: ReportedEntry,
  part: Exclude<ChainedPart, 'chain'>,
  root: string | undefined,
  progress: string | undefined,
  assignments: ((title: string) => ReportedAssignment | undefined) | undefined,
  remote?: RemoteSession,
  endSession?: string,
): void {
  entry.stop();
  reports.delete(from);
  const derived = entry.part === 'chain' ? remainingAtEnd(root ?? entry.root, entry.run.mission).remaining : entry.derived;
  reports.set(to, {
    run: entry.run,
    stop: () => undefined,
    root: root ?? entry.root,
    part,
    ...(progress === undefined ? {} : { progress }),
    ...(assignments === undefined ? {} : { assignments }),
    ...(derived === undefined ? {} : { derived }),
    ...(entry.assigned === undefined ? {} : { assigned: entry.assigned }),
    ...(remote === undefined ? {} : { sessions: sessionWatch(entry.run, remote, root ?? entry.root) }),
    ...(endSession === undefined ? {} : { endSession }),
  });
}

/**
 * The `report` listener, when one is registered and it tells that the project is connected to
 * Discord now, a check that throws counting as not connected; undefined otherwise, so the run is
 * handed no progress file.
 */
function connectedReporting(): RunReporting | undefined {
  const reporting = listeners?.report;
  if (reporting === undefined) {
    return undefined;
  }
  try {
    return reporting.connected() ? reporting : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reads the progress file at `file` every `FINISHED_POLL_MS` while the reported chain `run` goes,
 * telling `reporting` each line it names other than the one last told; the function given back
 * reads it a last time and stops the reading, and is safe to call again. For a chain handed
 * `--remote-control`, `sessions` holds its lines as the runner was handed them: a line named that is
 * an interactive `claude` line (`isRemoteControlLine`) opens its session, the closing one where it is
 * the chain's last; any other line leaves the session open before it, each look reads the id file,
 * and the last read leaves the session still open.
 */
function readProgress(reporting: RunReporting, run: ReportedRun, file: string, sessions?: { watch: SessionWatch; lines: readonly string[] }): () => void {
  let told: number | undefined;
  let stopped = false;
  const look = (): void => {
    const progress = readChainProgress(file);
    if (progress !== undefined && progress.line !== told) {
      told = progress.line;
      reporting.progressed(run, progress);
    }
    if (sessions !== undefined && progress !== undefined) {
      const key = `line ${progress.line}`;
      const line = sessions.lines[progress.line - 1];
      if (line !== undefined && isRemoteControlLine(line)) {
        sessions.watch.open(key, { closing: progress.line === progress.total });
      } else {
        sessions.watch.leave();
      }
    }
    sessions?.watch.look();
  };
  const timer = setInterval(look, FINISHED_POLL_MS);
  timer.unref?.();
  return () => {
    if (stopped) {
      return;
    }
    stopped = true;
    clearInterval(timer);
    look();
    sessions?.watch.leave();
  };
}

/** The runner commands that take `--remote-control`: a chain and the task run, never Auto-assign's `assign`. */
const REMOTE_COMMANDS: readonly string[] = ['chain', 'loop'];

/**
 * What tells the interactive sessions of one run handed `--remote-control` to the `report` listener:
 * `open` opens the session `key` names, leaving the one open before it where that is another, notes
 * the project's HEAD as it opens, and tells it; `look` reads the id file while a session is open, and
 * the session's transcript where `open` was handed what finds it, `transcript`, and tells its id the
 * first time either holds one; `leave` leaves the open session, where one is,
 * after a last look, taking the id file away so the run's next session writes its own, and tells it
 * with the commits made since it opened; `current` gives the session open now, where one is.
 */
interface SessionWatch {
  open(key: string, session: Omit<ReportedSession, 'name'>, transcript?: () => string | undefined): void;
  look(): void;
  leave(): void;
  current(): ReportedSession | undefined;
}

/** The session watch of the reported run `run`, handed `remote`, at the project root `root` (`SessionWatch`). */
function sessionWatch(run: ReportedRun, remote: RemoteSession, root: string | undefined): SessionWatch {
  let current: { key: string; session: ReportedSession; transcript?: RemoteSessionIdReader; id?: string; head?: Promise<string | undefined> } | undefined;
  const look = (): void => {
    if (current === undefined || current.id !== undefined) {
      return;
    }
    const id = readRemoteSessionId(remote.file) ?? current.transcript?.read();
    if (id !== undefined) {
      current.id = id;
      listeners?.report?.sessionLinked?.(run, current.session, id);
    }
  };
  const leave = (): void => {
    if (current === undefined) {
      return;
    }
    look();
    const left = current;
    current = undefined;
    try {
      fs.rmSync(remote.file, { force: true });
    } catch {
      // A file that cannot be taken away stays; the next session's hook then writes nothing.
    }
    listeners?.report?.sessionLeft?.(run, left.session, changedSince(root, left.head));
  };
  return {
    open: (key, about, transcript) => {
      if (current?.key === key) {
        return;
      }
      leave();
      const history = listeners?.history;
      const session: ReportedSession = { name: remote.name, ...about };
      current = { key, session, ...(transcript === undefined ? {} : { transcript: new RemoteSessionIdReader(transcript) }), ...(root !== undefined && history !== undefined ? { head: history.head(root).catch(() => undefined) } : {}) };
      listeners?.report?.sessionOpened?.(run, session);
      look();
    },
    look,
    leave,
    current: () => current?.session,
  };
}

/** A session **End session** can end: the reported run it belongs to and the session as told, its `task` set. */
export interface EndableSession {
  run: ReportedRun;
  session: ReportedSession & { task: string };
}

/**
 * The sessions **End session** can end now: for each reported run whose task run was handed an
 * end-session request file and whose session of a task reopened on Claude Code is still open, the
 * run and that session, so the button is drawn only while the session lasts.
 */
export function endableSessions(): EndableSession[] {
  const endable: EndableSession[] = [];
  for (const entry of reports.values()) {
    const session = entry.endSession === undefined ? undefined : entry.sessions?.current();
    if (session?.task !== undefined) {
      endable.push({ run: entry.run, session: { ...session, task: session.task } });
    }
  }
  return endable;
}

/** The words **End session** is refused in when the session it was drawn for is no longer open. */
export const SESSION_NOT_OPEN = 'The session is no longer open, so nothing was ended.';

/** The words **End session** is refused in when its request file cannot be written, with the cause. */
export function sessionNotEnded(cause: string): string {
  return `The session could not be ended: ${cause}`;
}

/**
 * A click on **End session** for the session of the task titled `task`, reopened on Claude Code by
 * the run of the mission at `mission` started at `started`: while that session is open
 * (`endableSessions`), writes the task run's end-session request file, on which the runner ends the
 * session's process group and goes on as when the person leaves the session, nothing typed into its
 * terminal.
 * Gives undefined once the file is written, and otherwise the words it was refused in.
 */
export function requestEndSession(mission: string, started: number, task: string): string | undefined {
  for (const entry of reports.values()) {
    const session = entry.endSession === undefined ? undefined : entry.sessions?.current();
    if (entry.run.mission !== mission || entry.run.started !== started || session?.task !== task || entry.endSession === undefined) {
      continue;
    }
    try {
      fs.writeFileSync(entry.endSession, '');
    } catch (error) {
      return sessionNotEnded(error instanceof Error ? error.message : String(error));
    }
    return undefined;
  }
  return SESSION_NOT_OPEN;
}

/** The subjects of the commits made at `root` since the HEAD `head` settles with, through the `history` listener; undefined where any of it cannot be read. */
async function changedSince(root: string | undefined, head: Promise<string | undefined> | undefined): Promise<string[] | undefined> {
  const commits = listeners?.history?.commits;
  if (root === undefined || head === undefined || commits === undefined) {
    return undefined;
  }
  try {
    const since = await head;
    return since === undefined ? undefined : await commits(root, since);
  } catch {
    return undefined;
  }
}
