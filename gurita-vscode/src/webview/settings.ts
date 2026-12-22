// The Settings window's page script. On every load, the window opened or shown again included, it
// posts a ready message and draws the settings from what the extension answers. The window belongs
// to no mission, holds buttons and dropdowns only, and draws no close control of its own: it is
// closed as any editor tab is. Its parts stand one beneath the other under their headings,
// Harnesses, Models and efforts, Default task assignment, Auto-assign and guideline runs, Task
// assignment guideline, Answer decision principles, Variants, and Discord, each drawn from what the
// extension last posted for it and redrawn whenever it posts it again. Each of the eight is a block of its own, set apart from the
// others by the one class they share, and opens, directly beneath its heading, on one fixed line
// saying what it holds, drawn in every state, before anything is posted and when a read failed
// included.
//
// Under Harnesses the window lists Claude Code, Antigravity, Codex, and Claude Desktop, the last
// only while the extension posts it offered, the window being a local macOS one; elsewhere it gets
// no row and no harness dropdown offers it, whatever the extension posts. Claude
// Desktop, an application rather than a CLI, gets its one check alone, whether it is installed,
// read from its application bundle, with the bundle's version shown as information only when it
// passes and the bundle it was looked for at when it fails, the failure drawn on its row alone; it
// gets no scopes, source, Install, or Update, and keeps its enabled state and control as every
// harness does. Each CLI is listed with the checks it
// passed or the one that failed first, named: CLI not found, Gurita plugin not installed, or
// installed version older than the packaged one, with the versions read. Before what its check
// gave, every harness with a result carries a status icon, one mark while every check passes and
// another while one fails, and none while no result is posted. For Claude Code it also
// names every scope a Gurita copy applying to the project was detected at: the winning scope first,
// as the one in effect, the others after it as also installed, with the one version the status
// shows being the winner's; a disabled winner's scope is marked disabled. For a copy installed but
// disabled the status says, in place of plugin not installed, that the copy is disabled and must
// be enabled in the harness itself: in Claude Code through its `/plugin` menu or
// `claude plugin enable`, in Antigravity with `agy plugin enable gurita`, and in Codex through its
// own plugin settings; the window adds no control of its own to enable it. When Claude Code's or
// Codex's Gurita copy or its marketplace named `gurita` comes from a source other than the
// harness's distribution repository, the window states the source found and the CLI commands
// that would switch the harness to that repository. Every harness whose check found its CLI and
// that has an install to offer gets an Install control: Antigravity or Codex holding no copy, and
// Claude Code while any of user, project, and local holds no copy applying to the project, a
// disabled copy's scope counting as held, user alone when no workspace folder is open; none is
// drawn for a disabled Antigravity or Codex copy, a copy from another source, or a listing that
// could not be read. A click posts the install to the extension at once, with no confirmation, on
// Claude Code with the scopes on offer, among which VS Code's own quick pick asks for one, and the
// control is drawn disabled while an install or update run is going. The control reads `Install`
// where it stands alone on its row, and `Install at another scope…` where it stands beside Update,
// as Claude Code's does while a scope holds an applying copy and another is free, its hover text
// naming the free scopes either way. Every harness whose check found its CLI and an
// installed Gurita copy gets an Update control, whether or not the copy's version is older than the
// packaged one, and none whose copy is disabled or comes from another source: a click posts the
// update to the extension at once, with no confirmation, on Claude Code over every scope a copy
// applying to the project was detected at, and the control is drawn disabled while an install or
// update run is going. Its check-again
// control, disabled while a check runs and while an install or update run is going, asks the
// extension to run the check afresh. While the extension posts an install or update run as going,
// the window says beneath the harnesses which harness it installs or updates the plugin on, its
// terminal showing the run, and redraws once the extension posts that none is. The extension
// runs the check on the first opening of the window in the extension's session and otherwise
// posts the result it keeps. Beside each harness the window also shows whether it is enabled, as
// one toggle with no text of its own, a switch drawn on while the harness is enabled and off while
// it is disabled: a click asks for the other state, posted to the extension, which stores the state
// and posts it again. The toggle is drawn whatever the check reports, while it runs or could not
// run included, and its state is redrawn only from what the extension posts. It stands at the
// right of its row, beside the row's main part, which alone wraps where the window is narrow, so
// no row carries its toggle onto a second line. Under Models and efforts the window draws each harness's model list and its
// one effort list: each entry with its remove control, and each list
// with its add control, each posted to the extension, which asks for an added entry in VS Code's
// own input box, writes the change, and posts the lists again. The block of a harness that cannot
// run at all, its CLI not found by the check or the user having disabled it, is dimmed, with one
// line beneath its name saying which, both when both hold: only its name, its list labels, and its
// values are dimmed, its remove and add controls staying at full strength and working. A failing
// plugin check, a copy not installed, disabled, unreadable, or outdated, dims nothing. Under Default task assignment the
// window draws the person's default as three dropdowns, its harness, its model, and its effort,
// with a note while the default the extension ships stands, the person having set none: the
// harness dropdown offers the enabled Claude Code, Antigravity, and Codex, never Claude Desktop
// whatever the extension posts, and the model and effort dropdowns that harness's model list and
// whole effort list as the extension last posted them, each dropdown standing on the default's own
// value, offered too when the list lacks it. While the default's harness is disabled the window
// says so and draws its model and effort dropdowns disabled. A pick of another entry posts its kind
// and value to the extension, which writes the default and posts it again. Under Auto-assign and
// guideline runs the window draws, for each of the three runs the extension owns, the run that
// assigns a mission's tasks, the run that writes the assignment guideline, and the run that trains
// the principle store, the values it stands
// on as three dropdowns, its harness, its model, and its effort, offered as the default's are, Claude
// Desktop never among them whatever the extension posts, with a note while the run's values are
// unset and it follows the person's default or the default the extension ships, and the model and
// effort dropdowns drawn disabled with a note while the harness it stands on is disabled. A pick of
// another entry posts the run, the kind, and the value to the extension, which writes the run's
// values and posts them again; a run whose values could not be read is drawn with the cause.
// Under Task assignment guideline the window says what the guideline run does and whether
// `task_assignment_guideline.md` stands in the project root, as the extension posts it, or that no
// folder is open, and draws its one control, Write the guideline while none stands and Update the
// guideline once one does: a click posts the request to the extension, which judges the write
// afresh and starts the run in a terminal. The control is drawn disabled until the extension posts
// the guideline's state, while no folder is open, and while the extension posts a guideline run as
// going, which the part then names, its terminal showing it, until the extension posts that none is.
// Under Answer decision principles the window says what the training run does, then on a fixed line
// whether `answer_decision_principles.md` stands in the project root or is absent, as the extension
// posts it, or that no folder is open, and the count of the finished missions new since the store's
// last training, as the extension read it from the bundled missions tool: one neutral fixed line,
// naming no last training, while it is zero, or the cause it could not be read. Its one control
// always reads Train the principles, with or without a store: a click posts the request to the
// extension, which starts the run in a terminal. The control is drawn disabled until the extension
// posts the part, while no folder is open, while the count is zero or could not be read, and while
// the extension posts a training run as going, which the part then names, its terminal showing it.
// Under Variants the window draws
// every recipe the extension posts, the chains, the twelve fixed-name button recipes, and the
// recipes and variants of the own recipe file, in one flat alphabetical list sorted
// case-insensitively by heading, whatever file or store a recipe comes from and with no grouping by
// source, a fixed-name recipe headed by the name its action carries in the UI with the recipe's own
// name in smaller, muted text beside it, every other recipe by its one name, each recipe's variants in the order posted, the deleted ones last: each variant
// with where it comes from, whether it is the recipe's default, and its Duplicate, Rename, Delete,
// and Make default controls, and its Reset control, which returns its lines alone to its own origin
// and keeps its name, a variant of a recipe file to the lines its file holds and a stored one to
// those of the variant the extension posts it with, one posted with none carrying no Reset, and
// each variant a hiding record hides with its Reset control alone, which shows it again. Each
// control posts its edit to the extension, which asks for a duplicate's name or a new name in
// VS Code's own input box, writes the edit to the variant store, and posts the variants again.
// Beneath each listed variant its line editor draws each line as the row the extension posts for
// it: a line of a known harness running a `gurita:` skill as the skill's bare name, an
// `interactive` mark beside it when the line is not headless, and the line as written in its hover
// text, followed on the right by its harness's name, and every other line, a shell step and a
// command the extension does not know, as its text. Only a line
// the extension posts with an editor, a `claude` or `agy` line carrying both `--model` and
// `--effort`, gets a model and an effort dropdown after its harness, a Codex line carrying `-m` its
// model dropdown and, when it also carries `-c model_reasoning_effort=<level>`, its effort
// dropdown, every other line staying read-only. A line the extension posts with the harnesses it
// may be switched between, Claude Code, Antigravity, and Codex for a headless or an interactive
// line and Claude Desktop after them on a variant's last line, the one line of a one-line variant
// included, headless or interactive, shows its harness as a dropdown offering them, standing on the one
// it runs on, in the harness's place on a skill row and before the model dropdown on a line drawn
// as its text; a pick of another posts the line and the harness to the extension, which rewrites
// the line onto it, and every other line keeps its harness as text. A line posted with its form and
// the forms offered lists each harness together with its form instead, `Claude Code`,
// `Claude Code interactive`, `Antigravity`, `Antigravity interactive`, `Codex`, and
// `Codex interactive` on a variant's last line and the three headless entries alone on an earlier
// one, the entry the line stands on drawn too when the forms offered lack it, and Claude Desktop
// as `Claude Desktop interactive`; a pick posts the harness and the form, and the extension
// rewrites the line onto that harness in that form. The model dropdown offers the harness's
// model list and the effort dropdown its whole effort list, whatever the line's model, as the
// extension last posted them, each standing on the value the line carries, offered too when the
// list lacks it. A model or effort pick posts the line, the kind, and the value to the extension,
// which replaces the value the line carries. Each variant, a deleted one included, is drawn as a
// card of its own, indented under its recipe's heading, a line down its left edge and space between
// it and the next; the cards change only how the window looks. Every value is drawn as text, never as
// markup, since it comes from the workspace and the person's own files.
//
// Under Discord the window draws this project's connection to a Discord server through a bot of
// its own, as the extension posts it, saying that it is being read until it is posted: whether the
// bot's token is held, never the token itself, which no message carries, with the name of the
// application it belongs to, as Discord gave it, or the refusal that read met, and its Replace and
// Remove controls, or a Set token control while none is held; Add the bot to a server, drawn
// disabled until the application is read, its hover text naming the permissions the link asks
// for; the target server's id with its Pick a server control; the category's name, with a note
// while it is the project folder's name, its Change control, and, once a name is set, Use the
// folder's name; and the Discord user ids that may act, each a chip with its remove control,
// with an Add user control, and a line saying no one may act while the list is empty. Each
// control posts its request to the extension, which asks for what is typed in VS Code's own input
// box or quick pick, writes it, and posts the section again. Last, under Connection, Set up Discord,
// Rebuild, and Disconnect, each drawn disabled while a setup or a rebuild runs or a rebuild asks in
// VS Code's modal warning whether to start; Rebuild besides while no token is held, no server is set,
// no ids are remembered, or the project is disconnected, whatever the connection's state; and
// Disconnect, with no setup or rebuild of this session to clear, while no ids are remembered or the
// project is disconnected already, which a line says with its ids kept. While what is remembered is an
// earlier layout, the Connection row opens with a line saying that it has changed and a rebuild is
// needed, whatever else it says after it. Beneath them stands the setup
// or the rebuild of this session, the latest one: a line while it asks or runs, then one row per step it reached, `✓` before each that passed and `✗` before the one that
// failed, with its cause, and once every step passed a line naming the category. Beneath them stands
// the check, drawn as the harness check is: one row per fact, `✓` or `✗` before its text, a failed
// row saying what to do, a line while it runs, and Check again, disabled while the check, a setup, or
// a rebuild runs. The check is drawn once the section's values are posted.
//
// Beneath the window's heading a row of anchors, one per section named by its heading, in the
// sections' order, sticks to the top edge of the window as it scrolls; a click on one opens its
// section when it is collapsed and scrolls it into view beneath the row. The extension opens a
// section the same way when it posts `openSection`, as it does for the Discord section when a
// notification of a Discord fault opens the window there, and for Auto-assign and guideline runs.
// Posted with a recipe's name, it opens Variants and, there, that recipe, once the variants are
// posted: expanded, saved as a click on its heading saves it, and scrolled into view, no variant
// marked and every other recipe left as it stood, the filter box emptied first when its text hides
// the recipe or any of its variants and left otherwise. What it opened stays in view through the
// redraws that follow, whatever they draw above it, until the window is scrolled. Every section can be
// collapsed and expanded by its heading, its toggle marked expanded or not: a collapsed section
// keeps its heading and the line saying what it holds and hides the rest. Every recipe under
// Variants can be collapsed and expanded the same way by its own heading, a collapsed recipe
// keeping its heading alone. The sections open expanded and the recipes collapsed by default. On
// every load, before anything is posted, the page reads its saved state back with `getState` and
// saves, with `setState`, the one fixed value naming the Settings window, so a window restored
// after a restart or a window reload is known to the extension as this one, beside the state of
// each section and each recipe toggled away from its default, saved again on every toggle; the
// state survives hiding and showing the tab and a restart or reload that restores the open window,
// while a window closed and opened again starts from the defaults.
//
// Above the recipes under Variants stands a filter box, the one control on the window typed into.
// While it holds text other than blanks, the recipes are filtered by it, a match being the text
// found, case-insensitively, in a recipe's name, the name of the action heading it, a harness's name
// as the window shows it, or a model: a recipe either of whose names matches is listed with all its variants, the deleted ones included, a
// recipe matched only through the harness or model of some of its variants, any of a variant's
// lines counting, with those variants alone, and every other recipe is hidden, a line saying so
// when none is left. Every listed recipe is drawn expanded, whatever its saved state; a recipe
// toggled while the box holds text is drawn as toggled until the text changes, and nothing toggled
// then is saved. Clearing the box draws every recipe in the state it held before the text was
// typed. The text is kept, in memory alone, across every redraw while the window's page stands,
// and the box keeps the focus and the caret through a redraw the extension's posting causes.

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

(() => {
  type RecipeGroup = 'shipped' | 'project' | 'own';

  /** The check of a harness that failed first: its CLI, its installed plugin, or that copy's version; Claude Desktop's application. */
  type FailedCheck = 'cli' | 'plugin' | 'version' | 'application';

  /** One harness's outcome, as the extension posts it. */
  interface HarnessOutcome {
    key: string;
    name: string;
    cli: string;
    failed?: FailedCheck;
    installed?: string;
    packaged?: string;
    detail?: string;
    /** The scopes a copy was detected at, the one in effect first; Claude Code's alone. */
    scopes?: string[];
    /** Set when the harness's copy, Claude Code's in effect at the first of `scopes`, is installed but disabled. */
    disabled?: true;
    /** The other source the copy or the `gurita` marketplace comes from, with the commands that switch it to the distribution repository. */
    source?: { found: string; repository: string; commands: string[] };
    /** Claude Desktop's alone: the bundle its presence was read from and the version it reads, when it reads one. */
    application?: { bundle: string; version?: string };
  }

  /** The harness check: running, every harness's outcome, or the cause it could not be run. */
  type HarnessCheck = { state: 'running' } | { state: 'checked'; harnesses: HarnessOutcome[] } | { state: 'failed'; cause: string };

  /** The install or update run going: its harness's key, its action, and its Claude Code scopes. */
  interface PluginRun {
    harness: string;
    action: 'install' | 'update';
    scopes: string[];
  }

  /** Each harness's enabled state, by its key, or the cause it could not be read. */
  type HarnessSettings = { state: 'read'; enabled: Record<string, boolean> } | { state: 'failed'; cause: string };

  /** One harness's lists: its models and its efforts. */
  interface HarnessList {
    models: string[];
    efforts: string[];
  }

  /** Each harness's model and effort lists, by its key, or the cause they could not be read. */
  type HarnessLists = { state: 'read'; lists: Record<string, HarnessList> } | { state: 'failed'; cause: string };

  /**
   * The person's default task assignment, its harness, model, and effort, with whether the person
   * set it or the shipped one stands, or the cause it could not be read.
   */
  type DefaultAssignment =
    | { state: 'read'; harness: string; model: string; effort: string; set: boolean }
    | { state: 'failed'; cause: string };

  /** One of the three runs the extension owns: the run that assigns a mission's tasks, the one that writes the assignment guideline, or the one that trains the principle store. */
  type RunKey = 'assign' | 'guideline' | 'training';

  /**
   * The values one of the three runs stands on, its harness, model, and effort, with where they come
   * from, its own, the person's default, or the shipped default, or the cause they could not be read.
   */
  type RunAssignment =
    | { run: RunKey; state: 'read'; harness: string; model: string; effort: string; source: 'run' | 'default' | 'shipped' }
    | { run: RunKey; state: 'failed'; cause: string };

  /** Where a variant read from a file comes from: the shipped file, the project's recipe file, or the person's own recipe file. */
  type ReadOrigin = 'shipped' | 'project' | 'own';

  /** Where a variant comes from: a recipe file, or the variant store. */
  type VariantOrigin = ReadOrigin | 'stored';

  /** A variant read from a file, which a stored copy stands in for or a hiding record hides. */
  interface ReadVariantRef {
    name: string;
    origin: ReadOrigin;
  }

  /** One variant as the window lists it. */
  interface SettingsVariant {
    name: string;
    origin: VariantOrigin;
    /** The shipped, project, or own variant a stored copy stands in for. */
    copies?: ReadVariantRef;
    lines: string[];
    /** The line editor each line gets, in the lines' order, null for a line shown read-only. */
    editors?: (LineEditor | null)[];
    /** The row each line is drawn as, in the lines' order, null for a line drawn as its text. */
    rows?: (LineRow | null)[];
    /** What the filter box matches each line by, in the lines' order, null for a line of no known harness. */
    matches?: (LineMatch | null)[];
    isDefault: boolean;
    /** For a stored variant, the variant whose lines its reset returns it to, left out when none is held. */
    from?: { name: string; origin: VariantOrigin };
  }

  /** The row a line running a `gurita:` skill is drawn as: the skill, whether the line is interactive, and its harness's key. */
  interface LineRow {
    skill: string;
    interactive: boolean;
    harness: string;
  }

  /** What the filter box matches one line by: its harness's key and the model it carries. */
  interface LineMatch {
    harness: string;
    model?: string;
  }

  /**
   * The dropdowns one line gets: the harness whose lists they offer, its model, its effort where it
   * gets an effort dropdown, and the harnesses its harness dropdown offers where it gets one, with,
   * where that dropdown picks a form too, the line's own form and the forms offered on each CLI.
   */
  interface LineEditor {
    harness: string;
    model: string;
    effort?: string;
    harnesses?: string[];
    form?: LineForm;
    forms?: LineForm[];
  }

  /** A line's form: headless, or interactive, left open in its terminal. */
  type LineForm = 'headless' | 'interactive';

  /** One entry of a line's harness dropdown: a harness's key, the form a pick sets where it sets one, and its label. */
  interface HarnessEntry {
    key: string;
    form?: LineForm;
    label: string;
  }

  /** One recipe as the window lists it, with its variants and those a hiding record hides. */
  interface SettingsRecipe {
    name: string;
    /** For a recipe named after its skill, the name its action carries in the UI, which heads its entry. */
    action?: string;
    group: RecipeGroup;
    /** Whether a button outside the recipe list runs it by its fixed name. */
    fixed: boolean;
    variants: SettingsVariant[];
    hidden: ReadVariantRef[];
  }

  /** The recipes and variants the window edits, or the cause they could not be read. */
  type VariantsRead = { state: 'read'; recipes: SettingsRecipe[] } | { state: 'failed'; cause: string };

  /**
   * Whether `task_assignment_guideline.md` stands in the project root, as the extension posts it, or
   * that no folder is open and there is no project root.
   */
  type GuidelineState = { state: 'read'; stands: boolean } | { state: 'noFolder' };

  /** The guideline run going: the write it makes. */
  interface GuidelineRun {
    write: 'first write' | 'update';
  }

  /**
   * Whether `answer_decision_principles.md` stands in the project root, with the count of the
   * finished missions new since its last training or the cause that count could not be read, as the
   * extension posts it, or that no folder is open.
   */
  type PrinciplesState =
    | { state: 'read'; stands: boolean; count: number }
    | { state: 'failed'; stands: boolean; cause: string }
    | { state: 'noFolder' };

  /** The application a bot's token belongs to, as Discord gave it. */
  interface DiscordApplication {
    id: string;
    name: string;
  }

  /** Whether the bot's token is held, as the extension posts it: none, or held with its application and link, or with the cause that read failed. */
  type DiscordCredential =
    | { state: 'none' }
    | { state: 'held'; application: DiscordApplication; link: string }
    | { state: 'held'; cause: string };

  /** One step of Set up Discord or of a rebuild as the extension posts it: what it does, and whether it passed, with a failure's cause. */
  type DiscordStepShown = { step: string; passed: true } | { step: string; passed: false; cause: string };

  /** Set up Discord as the extension posts it: whether ids are remembered, whether a Disconnect since marks the project disconnected, whether what they name is an earlier layout, and the setup of this session, or the rebuild where it says so: a rebuild asking whether to start, either one running, or ended. */
  interface DiscordSetupShown {
    remembered: boolean;
    disconnected?: true;
    layoutChanged?: true;
    run?: (
      | { state: 'asking' }
      | { state: 'going' }
      | { state: 'passed'; categoryName: string; steps: DiscordStepShown[] }
      | { state: 'failed'; steps: DiscordStepShown[] }
    ) & { rebuild?: true };
  }

  /** One row of the Discord check as the extension posts it: its fact, a permission row's permission, whether it passed, and what it says. */
  interface DiscordCheckRow {
    fact: string;
    permission?: string;
    passed: boolean;
    text: string;
  }

  /** The Discord check as the extension posts it: running, its rows, or the cause it could not be run. */
  type DiscordCheck = { state: 'running' } | { state: 'checked'; rows: DiscordCheckRow[] } | { state: 'failed'; cause: string };

  /** The Discord section's values, as the extension posts them. */
  interface DiscordSettings {
    credential: DiscordCredential;
    serverId?: string;
    category: { name?: string; set: boolean };
    actingUsers: string[];
    setup: DiscordSetupShown;
  }

  type SettingsMessage =
    | { type: 'harnessCheck'; check: HarnessCheck }
    | { type: 'pluginRun'; run: PluginRun | null }
    | { type: 'guideline'; guideline: GuidelineState }
    | { type: 'guidelineRun'; run: GuidelineRun | null }
    | { type: 'principles'; principles: PrinciplesState }
    | { type: 'trainingRun'; going: boolean }
    | { type: 'workspace'; folderOpen: boolean; desktopOffered: boolean }
    | { type: 'harnessSettings'; settings: HarnessSettings }
    | { type: 'harnessLists'; lists: HarnessLists }
    | { type: 'defaultAssignment'; assignment: DefaultAssignment }
    | { type: 'runAssignments'; runs: RunAssignment[] }
    | { type: 'variants'; variants: VariantsRead }
    | { type: 'discord'; discord: DiscordSettings }
    | { type: 'discordCheck'; check: DiscordCheck }
    | { type: 'openSection'; section: string; recipe?: string };

  /** The heading of the settings. */
  const SETTINGS_LABEL = 'Settings';
  /** The value the page saves in its state on every load, naming the Settings window for a restore after a reload. */
  const SAVED_WINDOW = 'settings';
  /** The mark on a section's or a recipe's toggle while what it toggles is expanded, and while collapsed. */
  const EXPANDED_MARK = '▾';
  const COLLAPSED_MARK = '▸';
  /** What the row of anchors to the sections is called. */
  const NAVIGATION_LABEL = 'Settings sections';
  const CHECK_AGAIN_LABEL = 'Check again';
  const HARNESSES_HEADING = 'Harnesses';
  /** What the window says of the harnesses beneath their heading. */
  const HARNESSES_LINE = 'The harnesses a line can run on: what the check found of each, its Gurita plugin, and whether its variants are offered.';
  const CHECKING_LINE = 'Checking the harnesses…';
  /** What the window says of the run going beside where it runs. */
  const RUN_TERMINAL_NOTE = 'Its terminal shows the run.';
  const CHECK_FAILURE_LINE = 'The harness check could not be run.';
  const SETTINGS_FAILURE_LINE = 'The harness settings could not be read.';
  const LISTS_HEADING = 'Models and efforts';
  /** What the window says of the model and effort lists beneath their heading. */
  const LISTS_LINE = "The models and efforts each harness's dropdowns offer, kept for all your projects.";
  const LISTS_FAILURE_LINE = 'The model and effort lists could not be read.';
  /** What a dimmed models and efforts block says of a harness the user disabled under Harnesses. */
  const DISABLED_HARNESS_CAUSE = 'disabled under Harnesses';
  /** What a dimmed models and efforts block says, opening its one line on why the harness cannot run. */
  const CANNOT_RUN_LINE = 'Cannot run';
  /** What a chip's small remove control shows. */
  const CHIP_REMOVE_MARK = '×';
  const NO_ENTRY_LINE = 'No entry';
  const DEFAULT_HEADING = 'Default task assignment';
  const DEFAULT_FAILURE_LINE = 'The default task assignment could not be read.';
  /** What the window says of the default task assignment beneath its heading. */
  const DEFAULT_LINE = 'The harness, model, and effort a task runs under when nothing else assigns it, kept for all your projects.';
  /** What the window says while the default the extension ships stands. */
  const SHIPPED_DEFAULT_LINE = 'The default the extension ships stands until you pick another.';
  /** Each of the default's three dropdowns, with its kind and its label. */
  const DEFAULT_PICKS: ['harness' | 'model' | 'effort', string][] = [
    ['harness', 'Harness'],
    ['model', 'Model'],
    ['effort', 'Effort'],
  ];
  const RUNS_HEADING = 'Auto-assign and guideline runs';
  /** What the window says of the three runs' values beneath their heading. */
  const RUNS_LINE = 'The harness, model, and effort each run the extension owns starts under, kept for all your projects.';
  /** Each run's name and what the window says it does, by its key, in the window's order. */
  const RUNS: [RunKey, string, string][] = [
    ['assign', 'Auto-assign', "The run that assigns a mission's remaining tasks a harness, a model, and an effort."],
    ['guideline', 'Assignment guideline', 'The run that writes or updates task_assignment_guideline.md in the project root.'],
    ['training', 'Principle training', 'The run that trains answer_decision_principles.md in the project root from the missions finished since its last training.'],
  ];
  /** What the window says while a run's values are unset and it follows the person's default. */
  const RUN_FOLLOWS_DEFAULT_LINE = 'Runs under your default task assignment until you pick its own values.';
  /** What the window says while a run's values are unset and the default the extension ships stands. */
  const RUN_FOLLOWS_SHIPPED_LINE = 'Runs under the default the extension ships until you set your default or pick its own values.';
  const GUIDELINE_HEADING = 'Task assignment guideline';
  /** What the window says of the guideline part beneath its heading. */
  const GUIDELINE_LINE =
    'Writes task_assignment_guideline.md, the guideline Auto-assign follows, in the project root with you, in an interactive session in a terminal under the Assignment guideline run\'s values.';
  /** What the window says while no guideline stands in the project root. */
  const GUIDELINE_ABSENT_LINE = 'No task_assignment_guideline.md stands in the project root yet: the run writes it first, from the completed tasks.';
  /** What the window says while the guideline stands in the project root. */
  const GUIDELINE_STANDS_LINE =
    'task_assignment_guideline.md stands in the project root: the run updates it from the tasks completed since its last commit.';
  /** What the window says while no folder is open. */
  const GUIDELINE_NO_FOLDER_LINE = 'No folder is open, so there is no project root to write the guideline in.';
  const WRITE_GUIDELINE_LABEL = 'Write the guideline';
  const UPDATE_GUIDELINE_LABEL = 'Update the guideline';
  const PRINCIPLES_HEADING = 'Answer decision principles';
  /** What the window says of the principle store's part beneath its heading. */
  const PRINCIPLES_LINE =
    "Trains answer_decision_principles.md, the principles recommendations weigh, in the project root from the answers of the missions finished since its last training, with you, in an interactive session in a terminal under the Principle training run's values.";
  /** What the window says while no principle store stands in the project root. */
  const PRINCIPLES_ABSENT_LINE = 'No answer_decision_principles.md stands in the project root yet: a training writes it from the new missions.';
  /** What the window says while the principle store stands in the project root. */
  const PRINCIPLES_STANDS_LINE = 'answer_decision_principles.md stands in the project root: a training updates it from the new missions.';
  /** What the window says while no finished mission is new since the last training, naming no training. */
  const PRINCIPLES_NONE_NEW_LINE = 'No finished mission is new to train from.';
  /** What the window says while no folder is open. */
  const PRINCIPLES_NO_FOLDER_LINE = 'No folder is open, so there is no project root to train the principles in.';
  const PRINCIPLES_FAILURE_LINE = 'The count of new finished missions could not be read.';
  const TRAIN_PRINCIPLES_LABEL = 'Train the principles';
  const VARIANTS_HEADING = 'Variants';
  /** What the window says of the variants beneath their heading. */
  const VARIANTS_LINE = 'Every action recipe in alphabetical order, each with its variants: where a variant comes from, which is the default, and its lines.';
  const VARIANTS_FAILURE_LINE = 'The variants could not be read.';
  /** What the filter box above the recipes is called, and what it shows while empty. */
  const FILTER_LABEL = 'Filter the recipes by action name, recipe name, harness, or model';
  const FILTER_PLACEHOLDER = 'Filter by action, recipe, harness, or model';
  /** What the window says while the filter's text matches no recipe. */
  const NO_MATCH_LINE = 'No action, recipe, harness, or model matches the filter.';
  const DUPLICATE_LABEL = 'Duplicate';
  const RENAME_LABEL = 'Rename';
  const DELETE_LABEL = 'Delete';
  const PICK_DEFAULT_LABEL = 'Make default';
  const RESET_LABEL = 'Reset';
  const DEFAULT_MARK = 'Default';
  const DELETED_MARK = 'Deleted';
  const FIXED_NOTE = 'Run by a button outside the action list, which runs this default until another variant is selected beside it.';
  /** The mark beside a skill row whose line is not headless. */
  const INTERACTIVE_MARK = 'interactive';
  /** Each of a harness's two lists, with its kind, its label, and its add control's label. */
  const LISTS: ['model' | 'effort', string, string][] = [
    ['model', 'Models', 'Add model'],
    ['effort', 'Efforts', 'Add effort'],
  ];
  /** The four harnesses the window lists, in its order, each with its key and its name. */
  const HARNESSES: [string, string][] = [
    ['claude', 'Claude Code'],
    ['antigravity', 'Antigravity'],
    ['codex', 'Codex'],
    ['claude-desktop', 'Claude Desktop'],
  ];
  /** The harnesses the window lists and its dropdowns may offer: all four, Claude Desktop only while the extension posts it offered. */
  function listedHarnesses(): [string, string][] {
    return HARNESSES.filter(([key]) => key !== 'claude-desktop' || desktopOffered);
  }
  const DISCORD_HEADING = 'Discord';
  /** What the window says of the Discord section beneath its heading. */
  const DISCORD_LINE = 'Connects this project to a Discord server through a bot of its own: its token, the server, the category, and who may act, kept for this project alone.';
  const DISCORD_READING_LINE = 'Reading the Discord settings…';
  /** Each of the section's four values, by its kind, with its label. */
  const DISCORD_LABELS: Record<'credential' | 'server' | 'category' | 'users' | 'setup', string> = {
    credential: 'Bot',
    server: 'Server',
    category: 'Category',
    users: 'Who may act',
    setup: 'Connection',
  };
  const NO_TOKEN_LINE = "No bot's token is held.";
  const SET_TOKEN_LABEL = 'Set token';
  const REPLACE_TOKEN_LABEL = 'Replace';
  const REMOVE_TOKEN_LABEL = 'Remove';
  const ADD_BOT_LABEL = 'Add the bot to a server';
  /** The permissions the authorization link asks for, as the Add the bot to a server control's hover text names them. */
  const BOT_PERMISSION_NAMES = 'View Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage Channels';
  const NO_SERVER_LINE = 'No server is set.';
  const PICK_SERVER_LABEL = 'Pick a server';
  const NO_CATEGORY_LINE = 'No folder is open, so no name stands until you set one.';
  /** What the window says while the category's name is the project folder's. */
  const FOLDER_CATEGORY_NOTE = "The project folder's name, until you change it.";
  const CHANGE_CATEGORY_LABEL = 'Change';
  const FOLDER_CATEGORY_LABEL = "Use the folder's name";
  /** What the window says while no Discord user may act. */
  const NO_USER_LINE = 'No one: nothing can be clicked in Discord until a user is listed.';
  const ADD_USER_LABEL = 'Add user';
  const SET_UP_DISCORD_LABEL = 'Set up Discord';
  const REBUILD_LABEL = 'Rebuild';
  const DISCONNECT_LABEL = 'Disconnect';
  /** What the window says while no setup ran this session and no ids are remembered. */
  const NOT_SET_UP_LINE = 'Not set up.';
  /** What the window says while no setup ran this session and the ids of an earlier one are remembered. */
  const SET_UP_LINE = 'Set up: the category and its channels are remembered.';
  /** What the window says while no setup ran since a Disconnect, the ids of the setup before it kept. */
  const DISCONNECTED_LINE = 'Disconnected: nothing is sent to Discord until Set up Discord takes up the category, its channels, and their posts again.';
  /** What the window says until the rebuild while what is remembered is an earlier layout, and while the project is disconnected besides. */
  const LAYOUT_CHANGED_LINE = 'The layout has changed and a rebuild is needed: nothing is sent to Discord until Rebuild makes the new one.';
  const DISCONNECTED_LAYOUT_CHANGED_LINE = 'Disconnected, and the layout has changed since, so a rebuild is needed: click Set up Discord, then Rebuild.';
  /** What the window says while a setup runs. */
  const SETTING_UP_LINE = 'Setting up Discord…';
  /** What the window says from a click on Rebuild until its question is answered. */
  const ASKING_REBUILD_LINE = 'Rebuild asks first: nothing is removed until you confirm what it would remove.';
  /** What the window says while a rebuild runs. */
  const REBUILDING_LINE = 'Rebuilding what stands in Discord…';
  /** What the Discord check is called, beside its rows. */
  const DISCORD_CHECK_LABEL = 'Check';
  /** What the window says while the Discord check runs, and when it could not be run. */
  const DISCORD_CHECKING_LINE = 'Checking Discord…';
  const DISCORD_CHECK_FAILURE_LINE = 'The Discord check could not be run.';
  /** The control that updates a harness's installed Gurita copy. */
  const UPDATE_LABEL = 'Update';
  /** The control that installs the Gurita plugin on a harness, where it stands alone on its row. */
  const INSTALL_LABEL = 'Install';
  /** Claude Code's install control where it stands beside Update, its ellipsis marking the scope pick that follows. */
  const INSTALL_ELSEWHERE_LABEL = 'Install at another scope…';
  /** Claude Code's scopes, in the order an update takes them. */
  const CLAUDE_SCOPES = ['user', 'project', 'local'];
  /** The status icon of a harness whose every check passes, and of one with a failing check. */
  const PASSED_MARK = '✓';
  const FAILED_MARK = '✗';
  /** The name of each of a harness's checks, as the window names the one that failed. */
  const FAILED_CHECKS: Record<FailedCheck, string> = {
    cli: 'CLI not found',
    plugin: 'Gurita plugin not installed',
    version: 'Installed version older than the packaged one',
    application: 'Application not found',
  };
  /** What the window says of a harness's copy that is installed but disabled, by the harness's key. */
  const DISABLED_COPY_LINES: Record<string, string> = {
    claude:
      'Gurita plugin disabled: the copy in effect is disabled and must be enabled in Claude Code itself, through its /plugin menu or claude plugin enable.',
    antigravity: 'Gurita plugin disabled: the copy is disabled and must be enabled in Antigravity itself, with agy plugin enable gurita.',
    codex: 'Gurita plugin disabled: the copy is disabled and must be enabled in Codex itself, through its own plugin settings.',
  };

  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root') as HTMLElement;

  /**
   * Whether each section, by its class, and each recipe under Variants, by its name, is expanded,
   * read back from the state saved before this load; one holding no entry stands on its default,
   * a section expanded and a recipe collapsed.
   */
  const expanded = savedExpansion(vscode.getState());

  /** The entries of `value` that are booleans, as a record; none when it is not an object. */
  function booleans(value: unknown): Record<string, boolean> {
    const kept: Record<string, boolean> = {};
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      for (const [key, each] of Object.entries(value)) {
        if (typeof each === 'boolean') {
          kept[key] = each;
        }
      }
    }
    return kept;
  }

  /** The sections' and the recipes' expansion out of the saved state `state`, nothing kept from a state that does not read. */
  function savedExpansion(state: unknown): { sections: Record<string, boolean>; recipes: Record<string, boolean> } {
    const read = typeof state === 'object' && state !== null ? (state as { sections?: unknown; recipes?: unknown }) : {};
    return { sections: booleans(read.sections), recipes: booleans(read.recipes) };
  }

  /** Saves the window's state: the value naming the Settings window and the expansion of each section and recipe. */
  function saveState(): void {
    vscode.setState({ window: SAVED_WINDOW, sections: expanded.sections, recipes: expanded.recipes });
  }

  /** Whether the section of class `name` is expanded: as last toggled, else by default. */
  function sectionExpanded(name: string): boolean {
    return expanded.sections[name] ?? true;
  }

  /** The text typed in the filter box above the recipes, kept across redraws; empty while nothing is. */
  let filterText = '';

  /**
   * Each listed recipe toggled, by its name, while the filter box holds its present text, kept
   * apart from the saved state and emptied whenever the text changes.
   */
  let filteredExpansion: Record<string, boolean> = {};

  /** The filter's text as matched: trimmed and in small letters; empty while the box holds nothing but blanks. */
  function filterNeedle(): string {
    return filterText.trim().toLowerCase();
  }

  /**
   * Whether the recipe named `name` is expanded under Variants: while the filter box holds text,
   * as toggled since the text was typed, else expanded; otherwise as last toggled, else collapsed by
   * default.
   */
  function recipeExpanded(name: string): boolean {
    if (filterNeedle() !== '') {
      return filteredExpansion[name] ?? true;
    }
    return expanded.recipes[name] ?? false;
  }

  /** Records the recipe named `name` toggled `open`: apart from the saved state while the filter box holds text. */
  function rememberRecipe(name: string, open: boolean): void {
    if (filterNeedle() !== '') {
      filteredExpansion[name] = open;
    } else {
      expanded.recipes[name] = open;
    }
  }

  /** The recipe the extension opened the window at, by its name, while the variants it stands among are not posted yet. */
  let awaitedRecipe: string | undefined;

  /**
   * What the extension last opened the window at, a section and, for a recipe, the recipe's name,
   * with the scroll position that brought it into view; undefined once the window was scrolled.
   */
  let landing: { section: string; recipe?: string; at: number } | undefined;
  /** The harness check the extension last posted; undefined until one is posted. */
  let harnessCheck: HarnessCheck | undefined;
  /** The install or update run the extension last posted as going; undefined while none is. */
  let pluginRun: PluginRun | undefined;
  /** Whether a workspace folder is open, as the extension last posted it; none counted until it is posted. */
  let folderOpen = false;
  /**
   * Whether Claude Desktop is offered in the window, a local macOS one, as the extension last posted
   * it; not offered until it is posted.
   */
  let desktopOffered = false;
  /** Each harness's enabled state the extension last posted; undefined until one is posted. */
  let harnessSettings: HarnessSettings | undefined;
  /** Each harness's lists the extension last posted; undefined until they are posted. */
  let harnessLists: HarnessLists | undefined;
  /** The default task assignment the extension last posted; undefined until it is posted. */
  let defaultRead: DefaultAssignment | undefined;
  /** The values of the three runs the extension last posted; undefined until they are posted. */
  let runsRead: RunAssignment[] | undefined;
  /** Whether the guideline stands, as the extension last posted it; undefined until it is posted. */
  let guidelineState: GuidelineState | undefined;
  /** The guideline run the extension last posted as going; undefined while none is. */
  let guidelineRun: GuidelineRun | undefined;
  /** The principle store's part as the extension last posted it; undefined until it is posted. */
  let principlesState: PrinciplesState | undefined;
  /** Whether the extension last posted a training run as going; none until it posts one. */
  let trainingGoing = false;
  /** The recipes and variants the extension last posted; undefined until they are posted. */
  let variantsRead: VariantsRead | undefined;
  /** The Discord section's values the extension last posted; undefined until they are posted. */
  let discordRead: DiscordSettings | undefined;
  /** The Discord check the extension last posted; undefined until it is posted. */
  let discordCheck: DiscordCheck | undefined;

  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    if (className !== undefined) {
      node.className = className;
    }
    return node;
  }

  function button(text: string, className: string, onClick: () => void): HTMLButtonElement {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  /**
   * A heading's collapse toggle: a control marked expanded or not, standing in the heading `title`
   * of the block `holder` beside its text and naming `name` in its hover text, focus key `focus`,
   * which shows or hides every element of `body` and marks `holder` collapsed or not as
   * `isExpanded` says, and saves the change through `remember`. A click on the heading's text works
   * the toggle too. Returns the toggle, drawn in the state `isExpanded` gives now.
   */
  function collapseToggle(
    holder: HTMLElement,
    title: HTMLElement,
    name: string,
    focus: string,
    body: HTMLElement[],
    isExpanded: () => boolean,
    remember: (open: boolean) => void,
  ): HTMLButtonElement {
    const toggle = element('button', undefined, 'toggle');
    toggle.type = 'button';
    toggle.dataset.focus = focus;
    const show = (): void => {
      const open = isExpanded();
      toggle.textContent = open ? EXPANDED_MARK : COLLAPSED_MARK;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', `${open ? 'Collapse' : 'Expand'} ${name}`);
      toggle.title = `${open ? 'Collapse' : 'Expand'} ${name}`;
      holder.classList.toggle('collapsed', !open);
      for (const each of body) {
        each.hidden = !open;
      }
    };
    toggle.addEventListener('click', () => {
      remember(!isExpanded());
      saveState();
      show();
    });
    title.addEventListener('click', (event: Event) => {
      if (event.target !== toggle) {
        toggle.click();
      }
    });
    title.classList.toggle('collapsible', true);
    title.append(toggle);
    show();
    return toggle;
  }

  /**
   * One of the window's eight sections, opened: a block of its own class `name` and of the one class
   * every section shares, which sets the sections apart and which its anchor scrolls to, holding its
   * heading with its collapse toggle and, directly beneath it, the line saying what the section
   * holds, drawn in every state of the section, collapsed included. Returns the block and the body
   * the section's content is drawn into, hidden while the section is collapsed.
   */
  function openSection(name: string, heading: string, line: string): [HTMLElement, HTMLElement] {
    const part = element('div', undefined, `${name} settings-section`);
    part.id = `section-${name}`;
    part.dataset.section = name;
    part.dataset.heading = heading;
    const title = element('h4', heading);
    const body = element('div', undefined, 'section-body');
    part.append(title, element('p', line, 'section-line'), body);
    collapseToggle(part, title, heading, `toggle-section-${name}`, [body], () => sectionExpanded(name), (open) => {
      expanded.sections[name] = open;
    });
    return [part, body];
  }

  /**
   * What Claude Desktop's one check gave: installed, with the bundle's version when it reads one, or
   * not found at the bundle it was looked for at.
   */
  function applicationStatus(application: { bundle: string; version?: string }, failed: boolean): string {
    if (failed) {
      return `${FAILED_CHECKS.application}: no Claude Desktop at ${application.bundle}.`;
    }
    return application.version !== undefined
      ? `Installed: Claude Desktop ${application.version} at ${application.bundle}.`
      : `Installed: Claude Desktop at ${application.bundle}, its version not read.`;
  }

  /** What a harness's checks gave: every check passing, or the one that failed first, named, with what it read. */
  function harnessStatus(outcome: HarnessOutcome): string {
    if (outcome.application !== undefined) {
      return applicationStatus(outcome.application, outcome.failed !== undefined);
    }
    const installed = outcome.installed ?? 'unknown';
    const packaged = outcome.packaged ?? 'unknown';
    if (outcome.failed === undefined) {
      return installed === packaged
        ? `Every check passes: Gurita ${installed} is installed, the packaged version.`
        : `Every check passes: Gurita ${installed} is installed, newer than the packaged ${packaged}.`;
    }
    if (outcome.failed === 'cli') {
      return `${FAILED_CHECKS.cli}: the runner's shell finds no ${outcome.cli} command.`;
    }
    if (outcome.failed === 'plugin' && outcome.disabled === true && DISABLED_COPY_LINES[outcome.key] !== undefined) {
      return DISABLED_COPY_LINES[outcome.key];
    }
    if (outcome.failed === 'plugin') {
      return outcome.detail !== undefined ? `${FAILED_CHECKS.plugin}: ${outcome.detail}` : `${FAILED_CHECKS.plugin}.`;
    }
    return `${FAILED_CHECKS.version}: installed ${installed}, packaged ${packaged}.`;
  }

  /**
   * The scopes a harness's copy was detected at: the first, the scope in effect, marked disabled
   * when its copy is, then the others as also installed; undefined when the outcome names none.
   */
  function harnessScopes(outcome: HarnessOutcome): string | undefined {
    const scopes = outcome.scopes ?? [];
    if (scopes.length === 0) {
      return undefined;
    }
    const [winner, ...others] = scopes;
    const inEffect = `In effect at ${winner} scope${outcome.disabled === true ? ', disabled' : ''}`;
    if (others.length === 0) {
      return `${inEffect}.`;
    }
    const also = others.length === 1 ? `${others[0]} scope` : `${others.slice(0, -1).join(', ')} and ${others[others.length - 1]} scopes`;
    return `${inEffect}; also installed at ${also}.`;
  }

  /**
   * The other source a harness's copy or `gurita` marketplace comes from, named, with the CLI
   * commands, one per line, that would switch the harness to its distribution repository;
   * undefined when the outcome names none.
   */
  function drawSource(outcome: HarnessOutcome): HTMLElement | undefined {
    const source = outcome.source;
    if (source === undefined) {
      return undefined;
    }
    const part = element('div', undefined, 'harness-source');
    part.dataset.source = source.found;
    part.append(
      element(
        'p',
        `The Gurita plugin comes from another source: ${source.found}, not the distribution repository ${source.repository}. ` +
          `To switch ${outcome.name} to its distribution repository, run:`,
        'harness-source-line',
      ),
      element('pre', source.commands.join('\n'), 'harness-source-commands'),
    );
    return part;
  }

  /**
   * The scopes an update of a harness's copy acts at, when the window offers one: an update is
   * offered for a harness whose check found its CLI and an installed Gurita copy, whether or not
   * that copy's version is older than the packaged one, and for none whose copy is disabled or comes
   * from another source. On Claude Code it acts at every scope a copy applying to the project was
   * detected at, in the order user, project, local, and is offered only when one was; Antigravity
   * and Codex take no scope. Undefined when no update is offered.
   */
  function updateScopes(outcome: HarnessOutcome): string[] | undefined {
    if (outcome.failed === 'cli' || outcome.failed === 'plugin' || outcome.disabled === true || outcome.source !== undefined) {
      return undefined;
    }
    if (outcome.key !== 'claude') {
      return [];
    }
    const detected = outcome.scopes ?? [];
    const scopes = CLAUDE_SCOPES.filter((scope) => detected.includes(scope));
    return scopes.length === 0 ? undefined : scopes;
  }

  /**
   * A harness's Update control, which starts the update at once, with no confirmation, by posting
   * it to the extension, on Claude Code over `scopes`; drawn disabled while an install or update
   * run is going.
   */
  function drawUpdate(outcome: HarnessOutcome, scopes: string[], going: boolean): HTMLButtonElement {
    const update = button(UPDATE_LABEL, 'action', () =>
      vscode.postMessage({ type: 'runPlugin', harness: outcome.key, action: 'update', ...(outcome.key === 'claude' ? { scopes } : {}) }),
    );
    const at = scopes.length === 0 ? '' : ` at ${scopes.length === 1 ? `${scopes[0]} scope` : `${scopes.slice(0, -1).join(', ')} and ${scopes[scopes.length - 1]} scopes`}`;
    update.title = `Update the Gurita plugin on ${outcome.name} to the latest published release${at}`;
    update.disabled = going;
    update.dataset.harness = outcome.key;
    update.dataset.focus = `update-${outcome.key}`;
    return update;
  }

  /**
   * The scopes an install on a harness is offered at, when the window offers one: none for a CLI
   * not found, a listing that could not be read, or a copy or `gurita` marketplace from another
   * source. Antigravity and Codex are offered an install, at no scope, while they hold no copy, a
   * copy installed but disabled counting as held. Claude Code is offered one at every scope of
   * user, project, and local that holds no copy applying to the project, a disabled copy's scope
   * counting as held, user alone when no workspace folder is open, and only while one is free.
   * Undefined when no install is offered.
   */
  function installScopes(outcome: HarnessOutcome): string[] | undefined {
    if (outcome.failed === 'cli' || outcome.detail !== undefined || outcome.source !== undefined) {
      return undefined;
    }
    if (outcome.key !== 'claude') {
      return outcome.failed === 'plugin' && outcome.disabled !== true ? [] : undefined;
    }
    const held = outcome.scopes ?? [];
    const free = CLAUDE_SCOPES.filter((scope) => !held.includes(scope) && (folderOpen || scope === 'user'));
    return free.length === 0 ? undefined : free;
  }

  /**
   * A harness's Install control, which starts the install at once, with no confirmation, by posting
   * it to the extension, on Claude Code with the scopes on offer, among which VS Code's own quick
   * pick asks for one; drawn disabled while an install or update run is going. It reads `Install`
   * where it stands alone on its row and, `besideUpdate`, where it stands beside the row's Update
   * control, as only Claude Code's can, `Install at another scope…`; its hover text is the same
   * either way.
   */
  function drawInstall(outcome: HarnessOutcome, scopes: string[], going: boolean, besideUpdate: boolean): HTMLButtonElement {
    const install = button(besideUpdate ? INSTALL_ELSEWHERE_LABEL : INSTALL_LABEL, 'action', () =>
      vscode.postMessage({ type: 'installPlugin', harness: outcome.key, ...(outcome.key === 'claude' ? { scopes } : {}) }),
    );
    const at =
      scopes.length === 0
        ? ''
        : scopes.length === 1
          ? ` at ${scopes[0]} scope`
          : ` at the scope you pick of ${scopes.slice(0, -1).join(', ')} and ${scopes[scopes.length - 1]}`;
    install.title = `Install the Gurita plugin on ${outcome.name} from the latest published release${at}`;
    install.disabled = going;
    install.dataset.harness = outcome.key;
    install.dataset.focus = `install-${outcome.key}`;
    return install;
  }

  /**
   * The status icon of a harness whose check gave `outcome`: one mark for every check passing and
   * another for a failing check, each in a colour of its own, kept from assistive technology since
   * the status text beside it says the same.
   */
  function drawStatusIcon(outcome: HarnessOutcome): HTMLElement {
    const passed = outcome.failed === undefined;
    const icon = element('span', passed ? PASSED_MARK : FAILED_MARK, passed ? 'harness-icon passed' : 'harness-icon failed');
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  /**
   * A harness's enabled state as one toggle, a switch drawn on while the harness is enabled and off
   * while it is disabled, with no text of its own and named by its harness: a click asks for the
   * other state by posting it to the extension, which stores the state and posts it again.
   */
  function drawEnabled(key: string, name: string, enabled: boolean): HTMLButtonElement {
    const toggle = button('', 'harness-switch', () => vscode.postMessage({ type: 'setHarnessEnabled', harness: key, enabled: !enabled }));
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-checked', String(enabled));
    toggle.setAttribute('aria-label', name);
    toggle.title = enabled
      ? `Leave every variant with a line on ${name} out of the mission pages' action lists`
      : `List the variants with a line on ${name} on the mission pages again`;
    toggle.dataset.harness = key;
    toggle.dataset.focus = `harness-${key}`;
    return toggle;
  }

  /**
   * The window's harness part: the line saying what it holds, that the check runs or could not be run, then each harness
   * as one row: in the row's main part, which wraps where the window is narrow, its name, the status
   * icon with what its checks gave, the two kept together, when they gave anything, and its Install
   * and Update controls where offered, and beside that part, never wrapped beneath it, the toggle of whether it is enabled; then
   * the install or update run going, when one is, and the check-again control, disabled while a check
   * runs or a run is going, as the Install and Update controls are while a run is going.
   */
  function drawHarnesses(): HTMLElement {
    const [part, body] = openSection('harnesses', HARNESSES_HEADING, HARNESSES_LINE);
    const check = harnessCheck;
    if (check === undefined || check.state === 'running') {
      body.append(element('p', CHECKING_LINE, 'checking'));
    } else if (check.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.setAttribute('role', 'alert');
      box.append(element('p', CHECK_FAILURE_LINE), element('pre', check.cause));
      body.append(box);
    }
    const settings = harnessSettings;
    if (settings !== undefined && settings.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.setAttribute('role', 'alert');
      box.append(element('p', SETTINGS_FAILURE_LINE), element('pre', settings.cause));
      body.append(box);
    }
    const run = pluginRun;
    const list = element('ul', undefined, 'harness-list');
    for (const [key, name] of listedHarnesses()) {
      const outcome = check?.state === 'checked' ? check.harnesses.find((each) => each.key === key) : undefined;
      const item = element('li', undefined, outcome === undefined ? 'harness' : outcome.failed === undefined ? 'harness passed' : 'harness failed');
      item.dataset.harness = key;
      if (outcome?.failed !== undefined) {
        item.dataset.failed = outcome.failed;
      }
      const main = element('div', undefined, 'harness-main');
      main.append(element('span', outcome?.name ?? name, 'harness-name'));
      if (outcome !== undefined) {
        const result = element('span', undefined, 'harness-result');
        result.append(drawStatusIcon(outcome), element('span', harnessStatus(outcome), 'harness-status'));
        main.append(result);
      }
      if (outcome !== undefined && outcome.application === undefined) {
        const scopes = harnessScopes(outcome);
        if (scopes !== undefined) {
          const shown = element('span', scopes, outcome.disabled === true ? 'harness-scopes disabled' : 'harness-scopes');
          shown.dataset.scopes = (outcome.scopes ?? []).join(' ');
          main.append(shown);
        }
        const installed = installScopes(outcome);
        const updated = updateScopes(outcome);
        const actions = element('span', undefined, 'harness-actions');
        if (installed !== undefined) {
          actions.append(drawInstall(outcome, installed, run !== undefined, updated !== undefined));
        }
        if (updated !== undefined) {
          actions.append(drawUpdate(outcome, updated, run !== undefined));
        }
        if (actions.childElementCount > 0) {
          main.append(actions);
        }
      }
      item.append(main);
      if (settings?.state === 'read') {
        item.append(drawEnabled(key, outcome?.name ?? name, settings.enabled[key] !== false));
      }
      const source = outcome === undefined || outcome.application !== undefined ? undefined : drawSource(outcome);
      if (source !== undefined) {
        item.append(source);
      }
      list.append(item);
    }
    body.append(list);
    if (run !== undefined) {
      const name = HARNESSES.find(([key]) => key === run.harness)?.[1] ?? run.harness;
      const going = element('p', `${run.action === 'install' ? 'Installing' : 'Updating'} the Gurita plugin on ${name}… ${RUN_TERMINAL_NOTE}`, 'plugin-run');
      going.dataset.harness = run.harness;
      going.setAttribute('role', 'status');
      body.append(going);
    }
    const controls = element('div', undefined, 'controls');
    const again = button(CHECK_AGAIN_LABEL, 'control', () => vscode.postMessage({ type: 'checkHarnesses' }));
    again.title = "Run the harness check again: each CLI, its Gurita plugin, and that copy's version, and whether Claude Desktop is installed";
    again.disabled = check === undefined || check.state === 'running' || run !== undefined;
    again.dataset.focus = 'check-again';
    controls.append(again);
    body.append(controls);
    return part;
  }

  /**
   * Why the harness `key`, named `cli` on the command line, cannot run at all, as the extension last
   * posted its check and its enabled state: disabled by the user under Harnesses, its CLI not found,
   * or both; undefined while it can run or nothing says it cannot. A failing plugin check, a copy not
   * installed, disabled, unreadable, or outdated, is no such cause.
   */
  function cannotRun(key: string): { causes: ('disabled' | 'cli')[]; line: string } | undefined {
    const settings = harnessSettings;
    const check = harnessCheck;
    const outcome = check?.state === 'checked' ? check.harnesses.find((each) => each.key === key) : undefined;
    const causes: ('disabled' | 'cli')[] = [];
    const reasons: string[] = [];
    if (settings?.state === 'read' && settings.enabled[key] === false) {
      causes.push('disabled');
      reasons.push(DISABLED_HARNESS_CAUSE);
    }
    if (outcome?.failed === 'cli') {
      causes.push('cli');
      reasons.push(`${FAILED_CHECKS.cli}, the runner's shell finds no ${outcome.cli} command`);
    }
    return causes.length === 0 ? undefined : { causes, line: `${CANNOT_RUN_LINE}: ${reasons.join(', and ')}.` };
  }

  /**
   * The window's part of model and effort lists: the line saying what it holds, then the cause they could not be read, or for
   * each harness its model list and its effort list, each entry a chip holding its value and a small remove control, and
   * each list followed by its one add control. The block of a harness that cannot run at all, its CLI not found or the
   * user having disabled it, is dimmed and opens beneath its name on one line saying which: only its labels and its
   * values are dimmed, its remove and add controls drawn at full strength and working as in every other block.
   */
  function drawLists(): HTMLElement {
    const [part, body] = openSection('harness-values', LISTS_HEADING, LISTS_LINE);
    const read = harnessLists;
    if (read === undefined) {
      return part;
    }
    if (read.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.setAttribute('role', 'alert');
      box.append(element('p', LISTS_FAILURE_LINE), element('pre', read.cause));
      body.append(box);
      return part;
    }
    for (const [key, name] of HARNESSES) {
      const lists = read.lists[key];
      if (lists === undefined) {
        continue;
      }
      const blocked = cannotRun(key);
      const harness = element('div', undefined, blocked === undefined ? 'harness-lists' : 'harness-lists dimmed');
      harness.dataset.harness = key;
      harness.append(element('h5', name));
      if (blocked !== undefined) {
        harness.dataset.cannotRun = blocked.causes.join(' ');
        harness.append(element('p', blocked.line, 'harness-cannot-run'));
      }
      for (const [kind, label, addLabel] of LISTS) {
        const entries = kind === 'model' ? lists.models : lists.efforts;
        const row = element('div', undefined, 'value-list');
        row.dataset.kind = kind;
        row.append(element('span', label, 'value-label'));
        const list = element('ul');
        for (const value of entries) {
          const item = element('li', undefined, 'value chip');
          item.dataset.value = value;
          const remove = button(CHIP_REMOVE_MARK, 'chip-remove', () => vscode.postMessage({ type: 'removeHarnessValue', harness: key, kind, value }));
          remove.setAttribute('aria-label', `Remove ${value}`);
          remove.title = `Remove ${value} from the ${name} ${kind} list`;
          remove.dataset.focus = `remove-${kind}-${key}-${value}`;
          item.append(element('span', value, 'value-name'), remove);
          list.append(item);
        }
        if (entries.length === 0) {
          list.append(element('li', NO_ENTRY_LINE, 'value-empty'));
        }
        const add = button(addLabel, 'action', () => vscode.postMessage({ type: 'addHarnessValue', harness: key, kind }));
        add.title = `Type a ${kind} to add to the ${name} ${kind} list`;
        add.dataset.focus = `add-${kind}-${key}`;
        row.append(list, add);
        harness.append(row);
      }
      body.append(harness);
    }
    return part;
  }

  /**
   * The entries one of the default's dropdowns offers, each its value and its label: for the
   * harness, the CLIs the extension last posted enabled, in the window's order, Claude Desktop never
   * among them; for the model and the effort, the list of that kind of the default's harness as the
   * extension last posted it. The default's own value is offered too, first, when they lack it.
   */
  function defaultEntries(assignment: Extract<DefaultAssignment, { state: 'read' }>, kind: 'harness' | 'model' | 'effort'): [string, string][] {
    if (kind === 'harness') {
      const settings = harnessSettings;
      const enabled = HARNESSES.filter(
        ([key]) => key !== 'claude-desktop' && settings?.state === 'read' && settings.enabled[key] !== false,
      );
      const current = HARNESSES.find(([key]) => key === assignment.harness) ?? [assignment.harness, assignment.harness];
      return enabled.some(([key]) => key === assignment.harness) ? enabled : [current, ...enabled];
    }
    const lists = harnessLists?.state === 'read' ? harnessLists.lists[assignment.harness] : undefined;
    const listed = (kind === 'model' ? lists?.models : lists?.efforts) ?? [];
    const current = kind === 'model' ? assignment.model : assignment.effort;
    return (listed.includes(current) ? listed : [current, ...listed]).map((value) => [value, value]);
  }

  /**
   * One of the default's dropdowns, offering the entries `defaultEntries` gives and standing on the
   * default's own value; a pick of another posts its kind and value. Drawn disabled when `disabled`.
   */
  function defaultDropdown(assignment: Extract<DefaultAssignment, { state: 'read' }>, kind: 'harness' | 'model' | 'effort', disabled: boolean): HTMLSelectElement {
    const entries = defaultEntries(assignment, kind);
    const current = assignment[kind];
    const choice = element('select', undefined, `assignment-${kind}`);
    choice.setAttribute('aria-label', `The ${kind} of the default task assignment`);
    choice.title = kind === 'harness' ? 'Pick the harness a task runs on when nothing else assigns it' : `Pick the ${kind} a task runs with when nothing else assigns it`;
    choice.dataset.focus = `default-${kind}`;
    choice.dataset.kind = kind;
    choice.disabled = disabled;
    for (const [value, text] of entries) {
      const option = element('option', text);
      option.value = value;
      option.selected = value === current;
      choice.append(option);
    }
    choice.addEventListener('change', () => {
      if (choice.value !== current && entries.some(([value]) => value === choice.value)) {
        vscode.postMessage({ type: 'pickDefaultAssignment', kind, value: choice.value });
      }
    });
    return choice;
  }

  /**
   * The window's part of the default task assignment: what it is for, then the cause it could not
   * be read, or a note while the shipped one stands, and its harness, model, and effort dropdowns, the
   * model and effort ones drawn disabled with a note while the default's harness is disabled.
   */
  function drawDefault(): HTMLElement {
    const [part, body] = openSection('default-assignment', DEFAULT_HEADING, DEFAULT_LINE);
    const read = defaultRead;
    if (read === undefined) {
      return part;
    }
    if (read.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.setAttribute('role', 'alert');
      box.append(element('p', DEFAULT_FAILURE_LINE), element('pre', read.cause));
      body.append(box);
      return part;
    }
    if (!read.set) {
      body.append(element('p', SHIPPED_DEFAULT_LINE, 'assignment-note assignment-shipped'));
    }
    const settings = harnessSettings;
    const off = settings?.state === 'read' && settings.enabled[read.harness] === false;
    if (off) {
      const name = HARNESSES.find(([key]) => key === read.harness)?.[1] ?? read.harness;
      body.append(element('p', `${name} is disabled: pick an enabled harness to change the model or effort.`, 'assignment-note assignment-disabled'));
    }
    const row = element('div', undefined, 'assignment-values');
    for (const [kind, label] of DEFAULT_PICKS) {
      row.append(element('span', label, 'assignment-label'), defaultDropdown(read, kind, off && kind !== 'harness'));
    }
    body.append(row);
    return part;
  }

  /**
   * One of a run's dropdowns, offering the entries `defaultEntries` gives for the values it stands
   * on, Claude Desktop never among them, and standing on its own value; a pick of another posts the
   * run, its kind, and its value. Drawn disabled when `disabled`.
   */
  function runDropdown(read: Extract<RunAssignment, { state: 'read' }>, name: string, kind: 'harness' | 'model' | 'effort', disabled: boolean): HTMLSelectElement {
    const values = { state: 'read' as const, harness: read.harness, model: read.model, effort: read.effort, set: true };
    const entries = defaultEntries(values, kind);
    const current = read[kind];
    const choice = element('select', undefined, `assignment-${kind}`);
    choice.setAttribute('aria-label', `The ${kind} of the ${name} run`);
    choice.title = kind === 'harness' ? `Pick the harness the ${name} run starts on` : `Pick the ${kind} the ${name} run starts with`;
    choice.dataset.focus = `run-${read.run}-${kind}`;
    choice.dataset.run = read.run;
    choice.dataset.kind = kind;
    choice.disabled = disabled;
    for (const [value, text] of entries) {
      const option = element('option', text);
      option.value = value;
      option.selected = value === current;
      choice.append(option);
    }
    choice.addEventListener('change', () => {
      if (choice.value !== current && entries.some(([value]) => value === choice.value)) {
        vscode.postMessage({ type: 'pickRunAssignment', run: read.run, kind, value: choice.value });
      }
    });
    return choice;
  }

  /**
   * The window's part of the three runs the extension owns: what it is for, then for each run its
   * name and what it does, and either the cause its values could not be read or a note while they
   * are unset, naming the default it follows, and its harness, model, and effort dropdowns, the model
   * and effort ones drawn disabled with a note while the harness it stands on is disabled.
   */
  function drawRuns(): HTMLElement {
    const [part, body] = openSection('run-assignments', RUNS_HEADING, RUNS_LINE);
    const read = runsRead;
    if (read === undefined) {
      return part;
    }
    for (const [run, name, line] of RUNS) {
      const values = read.find((each) => each.run === run);
      if (values === undefined) {
        continue;
      }
      const block = element('div', undefined, 'run-assignment');
      block.dataset.run = run;
      block.append(element('h5', name), element('p', line, 'assignment-note'));
      if (values.state === 'failed') {
        const box = element('div', undefined, 'notice');
        box.setAttribute('role', 'alert');
        box.append(element('p', `The values of the ${name} run could not be read.`), element('pre', values.cause));
        block.append(box);
        body.append(block);
        continue;
      }
      if (values.source !== 'run') {
        block.append(element('p', values.source === 'default' ? RUN_FOLLOWS_DEFAULT_LINE : RUN_FOLLOWS_SHIPPED_LINE, 'assignment-note assignment-follows'));
      }
      const settings = harnessSettings;
      const off = settings?.state === 'read' && settings.enabled[values.harness] === false;
      if (off) {
        const harness = HARNESSES.find(([key]) => key === values.harness)?.[1] ?? values.harness;
        block.append(element('p', `${harness} is disabled: pick an enabled harness to change the model or effort.`, 'assignment-note assignment-disabled'));
      }
      const row = element('div', undefined, 'assignment-values');
      for (const [kind, label] of DEFAULT_PICKS) {
        row.append(element('span', label, 'assignment-label'), runDropdown(values, name, kind, off && kind !== 'harness'));
      }
      block.append(row);
      body.append(block);
    }
    return part;
  }

  /**
   * The window's part of the task assignment guideline: what its run does, whether the guideline
   * stands in the project root or no folder is open, and the one control that starts the run, Write
   * the guideline while none stands and Update the guideline once one does, posting the request to
   * the extension, drawn disabled until the extension posts the guideline's state, while no folder is
   * open, and while a guideline run is going, which the part then names, its terminal showing it.
   */
  function drawGuideline(): HTMLElement {
    const [part, body] = openSection('guideline', GUIDELINE_HEADING, GUIDELINE_LINE);
    const state = guidelineState;
    if (state !== undefined) {
      const line = state.state === 'noFolder' ? GUIDELINE_NO_FOLDER_LINE : state.stands ? GUIDELINE_STANDS_LINE : GUIDELINE_ABSENT_LINE;
      const shown = element('p', line, 'guideline-note guideline-state');
      shown.dataset.stands = state.state === 'read' ? String(state.stands) : 'none';
      body.append(shown);
    }
    const run = guidelineRun;
    if (run !== undefined) {
      const going = element(
        'p',
        `${run.write === 'update' ? 'Updating' : 'Writing'} the task assignment guideline… ${RUN_TERMINAL_NOTE}`,
        'guideline-run',
      );
      going.dataset.write = run.write;
      going.setAttribute('role', 'status');
      body.append(going);
    }
    const stands = state?.state === 'read' && state.stands;
    const controls = element('div', undefined, 'controls');
    const start = button(stands ? UPDATE_GUIDELINE_LABEL : WRITE_GUIDELINE_LABEL, 'action', () => vscode.postMessage({ type: 'writeGuideline' }));
    start.title = stands
      ? 'Start an interactive session that updates task_assignment_guideline.md from the tasks completed since its last commit, asking you about new kinds of work'
      : 'Start an interactive session that writes task_assignment_guideline.md from the completed tasks, asking you what each kind of work runs under';
    start.disabled = state === undefined || state.state === 'noFolder' || run !== undefined;
    start.dataset.focus = 'write-guideline';
    controls.append(start);
    body.append(controls);
    return part;
  }

  /** The fixed line saying how many finished missions are new to train from, `count` at least one. */
  function newMissionsLine(count: number): string {
    return count === 1 ? '1 finished mission is new to train from.' : `${count} finished missions are new to train from.`;
  }

  /**
   * The window's part of the principle store: what the training run does, whether the store stands
   * in the project root or is absent, or that no folder is open, the count of the finished missions
   * new since its last training, and the one control that starts the run, Train the principles,
   * posting the request to the extension, drawn disabled until the extension posts the part, while no
   * folder is open, while the count is zero or could not be read, and while a training run is going,
   * which the part then names, its terminal showing it.
   */
  function drawPrinciples(): HTMLElement {
    const [part, body] = openSection('principles', PRINCIPLES_HEADING, PRINCIPLES_LINE);
    const state = principlesState;
    if (state !== undefined) {
      const line = state.state === 'noFolder' ? PRINCIPLES_NO_FOLDER_LINE : state.stands ? PRINCIPLES_STANDS_LINE : PRINCIPLES_ABSENT_LINE;
      const shown = element('p', line, 'principles-note principles-state');
      shown.dataset.stands = state.state === 'noFolder' ? 'none' : String(state.stands);
      body.append(shown);
      if (state.state === 'read') {
        const count = element('p', state.count === 0 ? PRINCIPLES_NONE_NEW_LINE : newMissionsLine(state.count), 'principles-note principles-count');
        count.dataset.count = String(state.count);
        body.append(count);
      } else if (state.state === 'failed') {
        body.append(element('p', PRINCIPLES_FAILURE_LINE, 'principles-note'), element('pre', state.cause));
      }
    }
    if (trainingGoing) {
      const going = element('p', `Training the principle store… ${RUN_TERMINAL_NOTE}`, 'principles-run');
      going.setAttribute('role', 'status');
      body.append(going);
    }
    const controls = element('div', undefined, 'controls');
    const start = button(TRAIN_PRINCIPLES_LABEL, 'action', () => vscode.postMessage({ type: 'trainPrinciples' }));
    start.title = 'Start an interactive session that trains answer_decision_principles.md from the answers of the missions finished since its last training, asking you where they pull apart';
    start.disabled = state === undefined || state.state !== 'read' || state.count === 0 || trainingGoing;
    start.dataset.focus = 'train-principles';
    controls.append(start);
    body.append(controls);
    return part;
  }

  /** The words naming whose a variant read from a file is, before the word `variant`. */
  const READ_ORIGIN_WORDS: Record<ReadOrigin, string> = { shipped: 'the shipped', project: "the project's", own: 'your' };

  /** Where a variant comes from, as the window names it. */
  function originLabel(origin: VariantOrigin, copies?: ReadVariantRef): string {
    if (origin === 'stored') {
      return copies === undefined ? 'stored' : `stored copy of ${READ_ORIGIN_WORDS[copies.origin]} variant ${copies.name}`;
    }
    return origin === 'own' ? 'yours' : origin === 'project' ? "the project's" : 'shipped';
  }

  /** The variant a control's message names: its name, where it comes from, and, for a stored copy, the variant it stands in for. */
  function variantTarget(variant: { name: string; origin: VariantOrigin; copies?: ReadVariantRef }): {
    name: string;
    origin: VariantOrigin;
    copies?: ReadVariantRef;
  } {
    const copies = variant.copies;
    return {
      name: variant.name,
      origin: variant.origin,
      ...(copies === undefined ? {} : { copies: { name: copies.name, origin: copies.origin } }),
    };
  }

  /**
   * The dropdown of a line's `kind`, offering the harness's list of that kind as the extension last
   * posted it, the line's value `current` offered too when the list lacks it, and standing on it;
   * a pick of another value posts it for the line.
   */
  function lineDropdown(
    recipe: string,
    variant: SettingsVariant,
    focus: string,
    lineIndex: number,
    harness: string,
    kind: 'model' | 'effort',
    current: string,
  ): HTMLSelectElement {
    const lists = harnessLists?.state === 'read' ? harnessLists.lists[harness] : undefined;
    const listed = (kind === 'model' ? lists?.models : lists?.efforts) ?? [];
    const offered = listed.includes(current) ? listed : [current, ...listed];
    const choice = element('select', undefined, kind === 'model' ? 'line-model' : 'line-effort');
    choice.setAttribute('aria-label', `The ${kind} of line ${lineIndex + 1} of ${variant.name} in ${recipe}`);
    choice.title = `Pick the ${kind} this line runs with`;
    choice.dataset.focus = `line-${kind}-${focus}-${lineIndex}`;
    for (const value of offered) {
      const option = element('option', value);
      option.value = value;
      option.selected = value === current;
      choice.append(option);
    }
    choice.addEventListener('change', () => {
      if (choice.value !== current && offered.includes(choice.value)) {
        vscode.postMessage({ type: 'replaceLineValue', recipe, variant: variantTarget(variant), line: lineIndex, kind, value: choice.value });
      }
    });
    return choice;
  }

  /** The label of Claude Desktop's one entry in a harness dropdown, Claude Desktop taking the interactive form alone. */
  const DESKTOP_ENTRY = 'Claude Desktop interactive';

  /**
   * The entries of the harness dropdown of a line posted with the harnesses it offers, in the
   * window's order, Claude Desktop left out while it is not offered and listed as its one
   * interactive entry: each harness alone for a line posted with no form, and for a line posted
   * with its form each CLI once per form offered, headless before interactive, its name for the
   * headless entry and its name with `interactive` for the other, the entry the line stands on
   * drawn in its place too when the forms offered lack it.
   */
  function harnessEntries(editor: LineEditor, offered: readonly string[]): HarnessEntry[] {
    const entries: HarnessEntry[] = [];
    for (const [key, name] of listedHarnesses().filter(([each]) => offered.includes(each))) {
      if (key === 'claude-desktop') {
        entries.push({ key, label: DESKTOP_ENTRY });
      } else if (editor.form === undefined || editor.forms === undefined) {
        entries.push({ key, label: name });
      } else {
        for (const form of ['headless', 'interactive'] as const) {
          if (editor.forms.includes(form) || (key === editor.harness && form === editor.form)) {
            entries.push({ key, form, label: form === 'interactive' ? `${name} ${INTERACTIVE_MARK}` : name });
          }
        }
      }
    }
    return entries;
  }

  /** The value an entry's option carries: its key, followed by its form where it sets one. */
  function entryValue(entry: HarnessEntry): string {
    return entry.form === undefined ? entry.key : `${entry.key} ${entry.form}`;
  }

  /**
   * The harness dropdown of a line posted with the harnesses it offers, its entries as
   * `harnessEntries` gives them, standing on the harness the line runs on in its form; a pick of
   * another entry it offers posts its harness, and its form where it sets one, for the line.
   */
  function harnessDropdown(
    recipe: string,
    variant: SettingsVariant,
    focus: string,
    lineIndex: number,
    editor: LineEditor,
    entries: readonly HarnessEntry[],
  ): HTMLSelectElement {
    const choice = element('select', undefined, 'line-harness');
    choice.setAttribute('aria-label', `The harness of line ${lineIndex + 1} of ${variant.name} in ${recipe}`);
    choice.title = editor.forms === undefined ? 'Pick the harness this line runs on' : 'Pick the harness this line runs on and its form';
    choice.dataset.focus = `line-harness-${focus}-${lineIndex}`;
    const current = entryValue({ key: editor.harness, ...(editor.forms === undefined || editor.form === undefined ? {} : { form: editor.form }), label: '' });
    for (const entry of entries) {
      const option = element('option', entry.label);
      option.value = entryValue(entry);
      option.selected = option.value === current;
      choice.append(option);
    }
    choice.addEventListener('change', () => {
      const picked = entries.find((entry) => entryValue(entry) === choice.value);
      if (choice.value !== current && picked !== undefined) {
        vscode.postMessage({
          type: 'replaceLineHarness',
          recipe,
          variant: variantTarget(variant),
          line: lineIndex,
          harness: picked.key,
          ...(picked.form === undefined ? {} : { form: picked.form }),
        });
      }
    });
    return choice;
  }

  /**
   * A variant's line editor: a line posted with a row as its skill's name, its interactive mark
   * where it is not headless, and its harness, the line as written in its hover text, every other
   * line as its text; a line posted with an editor followed by its model dropdown and, where it
   * gets one, its effort dropdown, every other line read-only. A line posted with the harnesses it
   * may be switched between shows its harness as a dropdown offering them, in the place a skill
   * row's harness stands and before the model dropdown on a line drawn as its text; every other
   * line keeps its harness as text.
   */
  function drawLines(recipe: string, variant: SettingsVariant, focus: string): HTMLElement {
    const list = element('ul', undefined, 'variant-lines');
    variant.lines.forEach((line, lineIndex) => {
      const row = variant.rows?.[lineIndex];
      const editor = variant.editors?.[lineIndex];
      const offered = editor !== undefined && editor !== null && editor.harnesses !== undefined && editor.harnesses.includes(editor.harness) ? editor.harnesses : [];
      const entries = editor !== undefined && editor !== null ? harnessEntries(editor, offered) : [];
      const switchable = editor !== undefined && editor !== null && entries.length > 1;
      const item = element('li', undefined, row !== undefined && row !== null ? 'variant-line skill-line' : 'variant-line');
      if (row !== undefined && row !== null) {
        const label = element('span', undefined, 'line-label');
        label.title = line;
        label.append(element('code', row.skill, 'line-skill'));
        if (row.interactive) {
          label.append(element('span', INTERACTIVE_MARK, 'line-interactive'));
        }
        item.append(label);
        if (!switchable) {
          const harness = HARNESSES.find(([key]) => key === row.harness)?.[1] ?? row.harness;
          item.append(element('span', harness, 'line-harness'));
        }
      } else {
        item.append(element('code', line, 'line-text'));
      }
      if (switchable) {
        item.append(harnessDropdown(recipe, variant, focus, lineIndex, editor, entries));
      }
      if (editor !== undefined && editor !== null) {
        item.append(lineDropdown(recipe, variant, focus, lineIndex, editor.harness, 'model', editor.model));
        if (editor.effort !== undefined) {
          item.append(lineDropdown(recipe, variant, focus, lineIndex, editor.harness, 'effort', editor.effort));
        }
      }
      list.append(item);
    });
    return list;
  }

  /** The name the entry of the recipe `recipe` is headed by: its action's where it has one, else its own. */
  function recipeHeading(recipe: SettingsRecipe): string {
    return recipe.action ?? recipe.name;
  }

  /** Orders headings and recipe names alphabetically, a capital and its small letter counting as one. */
  const NAME_ORDER = new Intl.Collator('en', { sensitivity: 'accent' });

  /**
   * The posted recipes in the order the window lists them: one flat alphabetical list by
   * heading, sorted case-insensitively, whatever file or store a recipe comes from and with no
   * grouping by source, two of one heading standing by their recipe names, and two whose names
   * differ only in case keeping the order posted. Each recipe comes with its
   * place in what the extension posted, which its controls' focus keys name it by, so a key names
   * the same recipe wherever the list draws it.
   */
  function alphabetical(recipes: readonly SettingsRecipe[]): [SettingsRecipe, number][] {
    return recipes
      .map((recipe, posted): [SettingsRecipe, number] => [recipe, posted])
      .sort(([a, first], [b, second]) => NAME_ORDER.compare(recipeHeading(a), recipeHeading(b)) || NAME_ORDER.compare(a.name, b.name) || first - second);
  }

  /**
   * The window's part of variant edits: the cause the variants could not be read, or each
   * recipe, in one alphabetical list, with its variants in the order posted, each named with where it comes from and whether it is the default,
   * and its duplicate, rename, delete, default, and reset controls, and
   * after them each variant a hiding record hides, with its reset control, beneath the filter box
   * that narrows them. Beneath each listed variant stands its line editor. Every control posts its
   * edit; the list is redrawn only from what the extension posts and from the filter's text.
   */
  function drawVariants(): HTMLElement {
    const [part, body] = openSection('variant-edits', VARIANTS_HEADING, VARIANTS_LINE);
    const read = variantsRead;
    if (read === undefined) {
      return part;
    }
    if (read.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.setAttribute('role', 'alert');
      box.append(element('p', VARIANTS_FAILURE_LINE), element('pre', read.cause));
      body.append(box);
      return part;
    }
    const list = element('div', undefined, 'variant-recipes');
    list.append(...drawRecipes(read.recipes));
    body.append(drawFilter(read.recipes, list), list);
    return part;
  }

  /**
   * The recipes `recipes` as the window lists them under Variants, in one alphabetical list, each
   * headed by its action's name with the recipe's beside it, or by the recipe's alone, with
   * their variants in the order posted, each named with where it comes from and whether it is the
   * default, and after them each variant a hiding record hides: while the filter box holds text,
   * the recipes and variants it matches alone, each recipe expanded until toggled, or the line
   * saying none matches.
   */
  function drawRecipes(recipes: readonly SettingsRecipe[]): HTMLElement[] {
    const needle = filterNeedle();
    const drawn: HTMLElement[] = [];
    for (const [recipe, recipeIndex] of alphabetical(recipes)) {
      const kept = filtered(recipe, needle);
      if (kept === undefined) {
        continue;
      }
      const block = element('div', undefined, 'variant-recipe');
      block.id = `recipe-${recipeIndex}`;
      block.dataset.recipe = recipe.name;
      const title = element('h5', recipeHeading(recipe));
      if (recipe.action !== undefined) {
        title.append(element('span', recipe.name, 'recipe-name'));
      }
      block.append(title);
      const shown: HTMLElement[] = [];
      if (recipe.fixed) {
        const note = element('p', FIXED_NOTE, 'variant-note');
        block.append(note);
        shown.push(note);
      }
      const list = element('ul', undefined, 'variant-list');
      shown.push(list);
      for (const variantIndex of kept.variants) {
        const variant = recipe.variants[variantIndex];
        list.append(drawVariantItem(recipe.name, variant, `variant-%-${recipeIndex}-${variantIndex}`, `${recipeIndex}-${variantIndex}`));
      }
      (kept.hidden ? recipe.hidden : []).forEach((hidden, hiddenIndex) => {
        list.append(
          drawHiddenItem(hidden, `variant-reset-${recipeIndex}-hidden-${hiddenIndex}`, {
            type: 'resetVariant',
            recipe: recipe.name,
            original: { name: hidden.name, origin: hidden.origin },
          }),
        );
      });
      block.append(list);
      const named = recipe.action === undefined ? recipe.name : `${recipe.action} (${recipe.name})`;
      collapseToggle(block, title, named, `toggle-recipe-${recipeIndex}`, shown, () => recipeExpanded(recipe.name), (open) => {
        rememberRecipe(recipe.name, open);
      });
      drawn.push(block);
    }
    if (drawn.length === 0 && needle !== '') {
      drawn.push(element('p', NO_MATCH_LINE, 'variant-filter-empty'));
    }
    return drawn;
  }

  /** Whether `text` holds the filter's matched text `needle`, a capital and its small letter counting as one. */
  function holds(text: string, needle: string): boolean {
    return text.toLowerCase().includes(needle);
  }

  /**
   * Whether the filter's matched text `needle` matches the variant `variant` through any of its
   * lines: the name of the harness a line runs on, as the window shows it, or the model it carries.
   */
  function variantMatches(variant: SettingsVariant, needle: string): boolean {
    return (variant.matches ?? []).some((match) => {
      if (match === null) {
        return false;
      }
      const harness = HARNESSES.find(([key]) => key === match.harness)?.[1] ?? match.harness;
      return holds(harness, needle) || (match.model !== undefined && holds(match.model, needle));
    });
  }

  /**
   * What the filter lists of the recipe `recipe` while it matches `needle`: every variant and every
   * hidden one when its name or its action's matches, else the indices of the variants matched through a line and
   * none of the hidden ones, or undefined when nothing of it matches and it is hidden. With an empty
   * `needle` every recipe is listed whole.
   */
  function filtered(recipe: SettingsRecipe, needle: string): { variants: number[]; hidden: boolean } | undefined {
    const every = recipe.variants.map((_, index) => index);
    if (needle === '' || holds(recipe.name, needle) || holds(recipeHeading(recipe), needle)) {
      return { variants: every, hidden: true };
    }
    const matched = every.filter((index) => variantMatches(recipe.variants[index], needle));
    return matched.length === 0 ? undefined : { variants: matched, hidden: false };
  }

  /**
   * The filter box above the recipes, standing on the text typed so far: each change of its text
   * keeps it, forgets what was toggled under the text before, and redraws the recipes into `list`
   * from `recipes`, the box itself kept as it stands.
   */
  function drawFilter(recipes: readonly SettingsRecipe[], list: HTMLElement): HTMLInputElement {
    const box = element('input', undefined, 'variant-filter');
    box.type = 'search';
    box.value = filterText;
    box.placeholder = FILTER_PLACEHOLDER;
    box.title = FILTER_LABEL;
    box.setAttribute('aria-label', FILTER_LABEL);
    box.setAttribute('spellcheck', 'false');
    box.dataset.focus = 'variant-filter';
    box.addEventListener('input', () => {
      if (box.value === filterText) {
        return;
      }
      filterText = box.value;
      filteredExpansion = {};
      list.replaceChildren(...drawRecipes(recipes));
    });
    return box;
  }

  /**
   * One listed variant of the recipe `recipe` in the window: its name, where it comes from,
   * whether it is the default, its duplicate, rename, delete, and default controls, its reset
   * control, left out only for a stored variant posted with no variant to return to, and
   * beneath them its line editor, drawn as a card of its own, Delete and Reset drawn destructive and
   * the other controls secondary, the window drawing no primary button. `key` names each control's focus key,
   * its `%` standing for the control, and `focus` the line editor's.
   */
  function drawVariantItem(recipe: string, variant: SettingsVariant, key: string, focus: string): HTMLElement {
    const item = element('li', undefined, variant.isDefault ? 'variant variant-card default' : 'variant variant-card');
    item.dataset.variant = variant.name;
    item.dataset.origin = variant.origin;
    const name = element('span', variant.name, 'variant-name');
    name.title = variant.lines.join('\n');
    item.append(name, element('span', originLabel(variant.origin, variant.copies), 'variant-origin'));
    if (variant.isDefault) {
      item.append(element('span', DEFAULT_MARK, 'variant-default'));
    }
    const actions = element('span', undefined, 'variant-actions');
    const control = (label: string, which: string, hover: string, message: Record<string, unknown>, destructive = false): void => {
      const each = button(label, destructive ? 'action destructive' : 'action', () => vscode.postMessage(message));
      each.title = hover;
      each.dataset.focus = key.replace('%', which);
      actions.append(each);
    };
    const named = variantTarget(variant);
    control(DUPLICATE_LABEL, 'duplicate', `Type a name and add a copy of ${variant.name} to ${recipe}`, {
      type: 'duplicateVariant',
      recipe,
      variant: named,
    });
    control(RENAME_LABEL, 'rename', `Type a new name for ${variant.name}`, { type: 'renameVariant', recipe, variant: named });
    control(DELETE_LABEL, 'delete', `Take ${variant.name} out of ${recipe}`, { type: 'deleteVariant', recipe, variant: named }, true);
    if (!variant.isDefault) {
      control(PICK_DEFAULT_LABEL, 'default', `Make ${variant.name} the variant ${recipe} runs by default`, {
        type: 'pickDefault',
        recipe,
        variant: named,
      });
    }
    const target =
      variant.origin === 'shipped'
        ? 'the default the extension proposes'
        : variant.origin !== 'stored'
          ? 'those its file holds now'
          : variant.from === undefined
            ? undefined
            : `those of ${variant.from.name}`;
    if (target !== undefined) {
      control(RESET_LABEL, 'reset', `Return the lines of ${variant.name} to ${target}, keeping its name`, {
        type: 'resetVariantLines',
        recipe,
        variant: named,
      }, true);
    }
    item.append(actions, drawLines(recipe, variant, focus));
    return item;
  }

  /** One shipped or own variant a hiding record hides, marked deleted, drawn as a card of its own with the reset control alone, drawn destructive as every Reset is, posting `reset`. */
  function drawHiddenItem(hidden: ReadVariantRef, focus: string, reset: Record<string, unknown>): HTMLElement {
    const item = element('li', undefined, 'variant variant-card deleted');
    item.dataset.variant = hidden.name;
    item.dataset.origin = hidden.origin;
    item.append(
      element('span', hidden.name, 'variant-name'),
      element('span', originLabel(hidden.origin), 'variant-origin'),
      element('span', DELETED_MARK, 'variant-deleted'),
    );
    const actions = element('span', undefined, 'variant-actions');
    const each = button(RESET_LABEL, 'action destructive', () => vscode.postMessage(reset));
    each.title = `Show ${hidden.name} again as its file holds it`;
    each.dataset.focus = focus;
    actions.append(each);
    item.append(actions);
    return item;
  }

  /** One of the Discord section's rows: its label, then `parts`, the row's value and its controls. */
  function discordRow(kind: keyof typeof DISCORD_LABELS, ...parts: HTMLElement[]): HTMLElement {
    const row = element('div', undefined, 'discord-value');
    row.dataset.kind = kind;
    row.append(element('span', DISCORD_LABELS[kind], 'value-label'), ...parts);
    return row;
  }

  /** What the Connection row says of `setup`: that its layout has changed, for as long as it has, then its latest setup or rebuild of this session, or what stands where none ran. */
  function connectionLine(setup: DiscordSetupShown): string {
    if (setup.layoutChanged !== true) {
      return setupLine(setup);
    }
    const changed = setup.disconnected === true ? DISCONNECTED_LAYOUT_CHANGED_LINE : LAYOUT_CHANGED_LINE;
    return setup.run === undefined ? changed : `${changed} ${setupLine(setup)}`;
  }

  /** What `setup` comes to: its latest setup or rebuild of this session, or what stands where none ran. */
  function setupLine({ disconnected, remembered, run }: DiscordSetupShown): string {
    switch (run?.state) {
      case 'asking':
        return ASKING_REBUILD_LINE;
      case 'going':
        return run.rebuild === true ? REBUILDING_LINE : SETTING_UP_LINE;
      case 'passed':
        return run.rebuild === true
          ? `Rebuilt: the category ${run.categoryName} holds the new layout and is connected.`
          : `Every check passes: the category ${run.categoryName} is set up and connected.`;
      case 'failed':
        return run.rebuild === true ? 'The rebuild stopped at a step that failed.' : 'The setup stopped at a step that failed.';
      default:
        return disconnected === true ? DISCONNECTED_LINE : remembered ? SET_UP_LINE : NOT_SET_UP_LINE;
    }
  }

  /**
   * The window's Discord section: the line saying what it holds, that its values are being read
   * until the extension posts them, then a row for each of its four values. The bot: that a token is
   * held for the application named, or that its application could not be read and why, with
   * Replace and Remove, or that none is held with Set token, and Add the bot to a server, enabled
   * only while the application is read. The server's id, with Pick a server. The category's name,
   * noted as the folder's while none is set, with Change, and Use the folder's name once one is
   * set. The user ids that may act, each a chip with its remove control, with Add user. The token
   * itself is never drawn: no message carries it.
   */
  function drawDiscord(): HTMLElement {
    const [part, body] = openSection('discord', DISCORD_HEADING, DISCORD_LINE);
    const read = discordRead;
    if (read === undefined) {
      body.append(element('p', DISCORD_READING_LINE, 'discord-reading'));
      return part;
    }
    const credential = read.credential;
    const held = credential.state === 'held';
    const status =
      credential.state === 'none'
        ? NO_TOKEN_LINE
        : 'application' in credential
          ? `A token is held for the application ${credential.application.name}.`
          : `A token is held, but the application it belongs to could not be read: ${credential.cause}`;
    const shown = element('span', status, held && !('application' in credential) ? 'discord-status failed' : 'discord-status');
    shown.dataset.credential = credential.state === 'none' ? 'none' : 'application' in credential ? 'read' : 'failed';
    const tokenControls = element('span', undefined, 'discord-actions');
    if (held) {
      const replace = button(REPLACE_TOKEN_LABEL, 'action', () => vscode.postMessage({ type: 'setDiscordToken' }));
      replace.title = "Type another bot's token in place of the one held";
      replace.dataset.focus = 'discord-replace-token';
      const remove = button(REMOVE_TOKEN_LABEL, 'action destructive', () => vscode.postMessage({ type: 'removeDiscordToken' }));
      remove.title = "Remove the bot's token from VS Code's secret storage";
      remove.dataset.focus = 'discord-remove-token';
      tokenControls.append(replace, remove);
    } else {
      const set = button(SET_TOKEN_LABEL, 'action', () => vscode.postMessage({ type: 'setDiscordToken' }));
      set.title = "Type this project's bot's token, kept in VS Code's secret storage and never shown again";
      set.dataset.focus = 'discord-set-token';
      tokenControls.append(set);
    }
    const add = button(ADD_BOT_LABEL, 'action', () => vscode.postMessage({ type: 'addDiscordBot' }));
    add.title = `Open in the browser the link that adds the bot to a server, asking for ${BOT_PERMISSION_NAMES}`;
    add.disabled = !(held && 'application' in credential);
    add.dataset.focus = 'discord-add-bot';
    tokenControls.append(add);
    body.append(discordRow('credential', shown, tokenControls));

    const server = element('span', read.serverId ?? NO_SERVER_LINE, read.serverId === undefined ? 'discord-server unset' : 'discord-server');
    const pick = button(PICK_SERVER_LABEL, 'action', () => vscode.postMessage({ type: 'pickDiscordServer' }));
    pick.title = "Pick the server among those the bot was added to, or type its id";
    pick.dataset.focus = 'discord-pick-server';
    const serverControls = element('span', undefined, 'discord-actions');
    serverControls.append(pick);
    body.append(discordRow('server', server, serverControls));

    const category = element('span', read.category.name ?? NO_CATEGORY_LINE, read.category.name === undefined ? 'discord-category unset' : 'discord-category');
    category.dataset.set = String(read.category.set);
    const categoryParts: HTMLElement[] = [category];
    if (!read.category.set && read.category.name !== undefined) {
      categoryParts.push(element('span', FOLDER_CATEGORY_NOTE, 'discord-note'));
    }
    const categoryControls = element('span', undefined, 'discord-actions');
    const change = button(CHANGE_CATEGORY_LABEL, 'action', () => vscode.postMessage({ type: 'setDiscordCategory' }));
    change.title = "Type the name of the category this project's channels stand in";
    change.dataset.focus = 'discord-change-category';
    categoryControls.append(change);
    if (read.category.set) {
      const folder = button(FOLDER_CATEGORY_LABEL, 'action', () => vscode.postMessage({ type: 'resetDiscordCategory' }));
      folder.title = "Name the category after the project's folder again";
      folder.dataset.focus = 'discord-folder-category';
      categoryControls.append(folder);
    }
    categoryParts.push(categoryControls);
    body.append(discordRow('category', ...categoryParts));

    const list = element('ul');
    for (const user of read.actingUsers) {
      const item = element('li', undefined, 'value chip');
      item.dataset.value = user;
      const remove = button(CHIP_REMOVE_MARK, 'chip-remove', () => vscode.postMessage({ type: 'removeDiscordUser', user }));
      remove.setAttribute('aria-label', `Remove ${user}`);
      remove.title = `Remove ${user} from who may act`;
      remove.dataset.focus = `discord-remove-user-${user}`;
      item.append(element('span', user, 'value-name'), remove);
      list.append(item);
    }
    if (read.actingUsers.length === 0) {
      list.append(element('li', NO_USER_LINE, 'value-empty'));
    }
    const addUser = button(ADD_USER_LABEL, 'action', () => vscode.postMessage({ type: 'addDiscordUser' }));
    addUser.title = 'Type the id of a Discord user who may act on this project from Discord';
    addUser.dataset.focus = 'discord-add-user';
    const users = discordRow('users', list, addUser);
    users.className = 'discord-value value-list';
    body.append(users);

    const run = read.setup.run;
    const going = run?.state === 'going' || run?.state === 'asking';
    const disconnected = read.setup.disconnected === true;
    const connection = element('span', connectionLine(read.setup), run?.state === 'failed' ? 'discord-connection failed' : 'discord-connection');
    connection.dataset.setup = run?.state ?? (disconnected ? 'disconnected' : read.setup.layoutChanged === true ? 'resting' : read.setup.remembered ? 'remembered' : 'none');
    const setupControls = element('span', undefined, 'discord-actions');
    const setUp = button(SET_UP_DISCORD_LABEL, 'action', () => vscode.postMessage({ type: 'setUpDiscord' }));
    setUp.title = 'Take or create the category and its four standing channels in the server, remember their ids, and connect';
    setUp.disabled = going;
    setUp.dataset.focus = 'discord-set-up';
    const rebuild = button(REBUILD_LABEL, 'action destructive', () => vscode.postMessage({ type: 'rebuildDiscord' }));
    rebuild.title = 'Remove every channel standing in the category, with all its posts, and make the layout anew from the live missions and the ideas, asking first with what it would remove';
    rebuild.disabled = going || !held || read.serverId === undefined || !read.setup.remembered || disconnected;
    rebuild.dataset.focus = 'discord-rebuild';
    const disconnect = button(DISCONNECT_LABEL, 'action', () => vscode.postMessage({ type: 'disconnectDiscord' }));
    disconnect.title = 'Close the connection and send nothing more, deleting nothing in Discord and keeping what Set up Discord takes it up by';
    disconnect.disabled = going || (run === undefined && (!read.setup.remembered || disconnected));
    disconnect.dataset.focus = 'discord-disconnect';
    setupControls.append(setUp, rebuild, disconnect);
    body.append(discordRow('setup', connection, setupControls));
    if (run?.state === 'passed' || run?.state === 'failed') {
      const steps = element('ul', undefined, 'discord-steps');
      for (const each of run.steps) {
        const item = element('li', undefined, each.passed ? 'passed' : 'failed');
        item.dataset.passed = String(each.passed);
        const icon = element('span', each.passed ? PASSED_MARK : FAILED_MARK, each.passed ? 'harness-icon passed' : 'harness-icon failed');
        icon.setAttribute('aria-hidden', 'true');
        item.append(icon, element('span', each.passed ? each.step : `${each.step}: ${each.cause}`, 'discord-step'));
        steps.append(item);
      }
      body.append(steps);
    }
    body.append(drawDiscordCheck(going));
    return part;
  }

  /**
   * The Discord section's check, drawn as the harness check is: its label, then a line while it
   * runs, or one row per fact it checked, `✓` before each that passed and `✗` before each that
   * failed, the failed row's text in the error colour saying what to do, or the cause it could not
   * be run; then Check again, disabled while the check, a setup, or a rebuild runs.
   */
  function drawDiscordCheck(settingUp: boolean): HTMLElement {
    const block = element('div', undefined, 'discord-check');
    const check = discordCheck;
    block.dataset.check = check?.state ?? 'none';
    block.append(element('span', DISCORD_CHECK_LABEL, 'value-label'));
    const shown = element('div', undefined, 'discord-check-body');
    if (check === undefined || check.state === 'running') {
      shown.append(element('p', DISCORD_CHECKING_LINE, 'checking'));
    } else if (check.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.setAttribute('role', 'alert');
      box.append(element('p', DISCORD_CHECK_FAILURE_LINE), element('pre', check.cause));
      shown.append(box);
    } else {
      const rows = element('ul', undefined, 'discord-check-list');
      for (const row of check.rows) {
        const item = element('li', undefined, row.passed ? 'passed' : 'failed');
        item.dataset.fact = row.fact;
        if (row.permission !== undefined) {
          item.dataset.permission = row.permission;
        }
        const icon = element('span', row.passed ? PASSED_MARK : FAILED_MARK, row.passed ? 'harness-icon passed' : 'harness-icon failed');
        icon.setAttribute('aria-hidden', 'true');
        item.append(icon, element('span', row.text, 'discord-check-text'));
        rows.append(item);
      }
      shown.append(rows);
    }
    const controls = element('div', undefined, 'controls');
    const again = button(CHECK_AGAIN_LABEL, 'control', () => vscode.postMessage({ type: 'checkDiscord' }));
    again.title = 'Check Discord again: the token, the bot in the server and its permissions, the category and its channels, and the connection, creating nothing';
    again.disabled = check === undefined || check.state === 'running' || settingUp;
    again.dataset.focus = 'discord-check-again';
    controls.append(again);
    shown.append(controls);
    block.append(shown);
    return block;
  }

  /**
   * The row of anchors to the sections `sections`, one per section, named by its heading, in their
   * order: a click opens the section when it is collapsed, saving that, and scrolls it into view.
   */
  function drawNavigation(sections: HTMLElement[]): HTMLElement {
    const nav = element('nav', undefined, 'settings-nav');
    nav.setAttribute('aria-label', NAVIGATION_LABEL);
    for (const part of sections) {
      const name = part.dataset.section ?? '';
      const heading = part.dataset.heading ?? name;
      const anchor = element('a', heading, 'section-anchor');
      anchor.href = `#${part.id}`;
      anchor.dataset.section = name;
      anchor.dataset.focus = `anchor-${name}`;
      anchor.title = `Go to ${heading}`;
      anchor.addEventListener('click', (event: Event) => {
        event.preventDefault();
        const toggle = part.querySelector<HTMLButtonElement>(`[data-focus="toggle-section-${name}"]`);
        if (!sectionExpanded(name) && toggle !== null) {
          toggle.click();
        }
        part.scrollIntoView({ block: 'start' });
      });
      nav.append(anchor);
    }
    return nav;
  }

  /**
   * The settings, belonging to no mission: their heading, the row of anchors to their sections,
   * sticking to the top edge, then the harness check, the model and effort lists, the default task
   * assignment, the values of the three runs the extension owns, the task assignment guideline, the
   * principle store, the variants, and the Discord section. They hold buttons and dropdowns only, beside the anchors.
   */
  function drawSettings(): HTMLElement {
    const view = element('section', undefined, 'settings');
    view.setAttribute('role', 'region');
    view.setAttribute('aria-label', SETTINGS_LABEL);
    const sections = [drawHarnesses(), drawLists(), drawDefault(), drawRuns(), drawGuideline(), drawPrinciples(), drawVariants(), drawDiscord()];
    view.append(element('h3', SETTINGS_LABEL), drawNavigation(sections), ...sections);
    return view;
  }

  /**
   * Redraws the whole window in place, keeping the scroll position and the focus on the control
   * that held it, the filter box keeping its caret too, and what the extension opened the window at
   * in view while the window was not scrolled since.
   */
  function draw(): void {
    const scrolled = window.scrollY;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const focused = active?.dataset.focus;
    const caret = active !== undefined && 'selectionStart' in active ? (active as HTMLInputElement) : undefined;
    const [start, end] = [caret?.selectionStart ?? null, caret?.selectionEnd ?? null];
    root.replaceChildren(drawSettings());
    window.scrollTo(0, scrolled);
    if (focused !== undefined) {
      const again = root.querySelector<HTMLButtonElement | HTMLInputElement>(`[data-focus="${focused}"]`);
      if (again !== null && !again.disabled) {
        again.focus();
        if ('setSelectionRange' in again && start !== null && end !== null) {
          again.setSelectionRange(start, end);
        }
      }
    }
    if (landing !== undefined && landing.at === scrolled) {
      land(landing.section, landing.recipe);
    } else {
      landing = undefined;
    }
  }

  window.addEventListener('message', (event: MessageEvent<SettingsMessage>) => {
    const message = event.data;
    if (message.type === 'harnessCheck') {
      harnessCheck = message.check;
    } else if (message.type === 'pluginRun') {
      pluginRun = message.run ?? undefined;
    } else if (message.type === 'workspace') {
      folderOpen = message.folderOpen === true;
      desktopOffered = message.desktopOffered === true;
    } else if (message.type === 'harnessSettings') {
      harnessSettings = message.settings;
    } else if (message.type === 'harnessLists') {
      harnessLists = message.lists;
    } else if (message.type === 'defaultAssignment') {
      defaultRead = message.assignment;
    } else if (message.type === 'runAssignments') {
      runsRead = Array.isArray(message.runs) ? message.runs : undefined;
    } else if (message.type === 'guideline') {
      guidelineState = message.guideline;
    } else if (message.type === 'guidelineRun') {
      guidelineRun = message.run ?? undefined;
    } else if (message.type === 'principles') {
      principlesState = message.principles;
    } else if (message.type === 'trainingRun') {
      trainingGoing = message.going === true;
    } else if (message.type === 'variants') {
      variantsRead = message.variants;
    } else if (message.type === 'discord') {
      discordRead = message.discord;
    } else if (message.type === 'discordCheck') {
      discordCheck = message.check;
    } else if (message.type === 'openSection') {
      openAt(message.section, message.recipe);
      return;
    } else {
      return;
    }
    draw();
    openAwaitedRecipe();
  });

  /**
   * Opens the section of class `section` as a click on its anchor does: expanded where it was
   * collapsed, saving that, and scrolled into view beneath the row of anchors; nothing for a name no
   * section has. Given `recipe`, the recipe of that name is opened there too, as
   * `openAwaitedRecipe` opens it, once the variants are posted.
   */
  function openAt(section: unknown, recipe: unknown): void {
    if (typeof section !== 'string') {
      return;
    }
    const name = section.replace(/[^a-z-]/g, '');
    const anchor = root.querySelector<HTMLElement>(`[data-focus="anchor-${name}"]`);
    if (anchor === null) {
      return;
    }
    anchor.click();
    land(name);
    awaitedRecipe = typeof recipe === 'string' ? recipe : undefined;
    openAwaitedRecipe();
  }

  /**
   * Opens the recipe the window waits to be opened at, once the variants are posted: the filter
   * box emptied when its text hides the recipe or any of its variants, the recipe expanded where it
   * was collapsed, saved as a click on its heading saves it, and scrolled into view. A recipe the
   * variants posted do not hold, or a list that could not be read, leaves the window at Variants.
   */
  function openAwaitedRecipe(): void {
    if (awaitedRecipe === undefined || variantsRead === undefined) {
      return;
    }
    const name = awaitedRecipe;
    awaitedRecipe = undefined;
    const recipe = variantsRead.state === 'read' ? variantsRead.recipes.find((each) => each.name === name) : undefined;
    if (recipe === undefined) {
      return;
    }
    if (!listedWhole(recipe)) {
      filterText = '';
      filteredExpansion = {};
    }
    if (!recipeExpanded(name)) {
      rememberRecipe(name, true);
      saveState();
    }
    draw();
    land('variant-edits', name);
  }

  /** Whether the filter box's present text leaves the recipe `recipe` listed with every variant, the deleted ones included. */
  function listedWhole(recipe: SettingsRecipe): boolean {
    const kept = filtered(recipe, filterNeedle());
    return kept !== undefined && kept.variants.length === recipe.variants.length && (kept.hidden || recipe.hidden.length === 0);
  }

  /** Scrolls the section `section`, or the recipe `recipe` listed under Variants, into view, and keeps it there through the redraws that follow (`draw`). */
  function land(section: string, recipe?: string): void {
    const place = recipe !== undefined && variantsRead?.state === 'read' ? variantsRead.recipes.findIndex((each) => each.name === recipe) : -1;
    const block = place < 0 ? null : root.querySelector<HTMLElement>(`#recipe-${place}`);
    (block ?? root.querySelector<HTMLElement>(`#section-${section}`))?.scrollIntoView({ block: 'start' });
    landing = { section, recipe, at: window.scrollY };
  }

  draw();
  saveState();
  vscode.postMessage({ type: 'ready' });
})();
