// A mission window's page script. On every load it posts a ready message and draws what the
// extension answers for the window's one mission: that mission's page, with no tab row, no refresh
// control, and no button of a starting row, those belonging to the side-bar view; or, in place of the
// whole page while the live missions cannot be read, the one failure state, the failure line with
// the cause beneath it; or, while the live read does not list the window's mission, one fixed
// notice that the mission is no longer live, drawing no diagram, recipe, pane, or action button. A
// later answer that carries the mission's page draws it again. A page opens on its introduction:
// the mission's title, read from its `requirements.md` as the extension posts it, else the live
// read's title, with one Show goal control beside it, and after that, only while the extension posts
// the idea the mission was promoted from, one Open idea control, which opens that idea's window and
// stays enabled while a run goes, and always beneath them one line stating the
// directory the mission holds, the parent of its path as the extension posts it: `Holds <dir>` for a
// started mission, the hold in force, and `Will hold <dir> once started` for a defined one, muted
// and in italics, a future hold, switching when the live read first reads the mission started. The
// title row also holds, after those controls, the project's Discord connection mark while the
// extension posts a state of the project's bridge, and nothing while it posts none, as for a project
// never connected: the muted tag `Connected to Discord` while the bridge holds its Gateway
// connection, and in its place the words of a connection that is down, `Discord: reconnecting` while
// the network is gone or the Gateway closed and the client retries by itself, or `Discord refused
// the connection: see Settings › Discord` once Discord rejected the token or the bot's access, which
// needs the person in the Settings window's Discord section. Each state the extension posts is drawn,
// reworded, or taken away in place at once, the mark's own node alone replaced, with no redraw of
// the page; the mark is words with no glyph, so it needs no icon font, and the stylesheet gives it no
// width of its own in the row and clips it to one line, so drawing it moves nothing else. The
// Show goal control shows the whole goal beneath them, drawn by the text renderer, and turns into Hide goal, which hides it again,
// whatever the goal's length, with no clamp and no overflow measurement. The goal is hidden in a
// window opened afresh, and whether it is shown is saved with `setState` on every click of the
// control, so it holds through every redraw, the failure state, the no-longer-live notice, and a
// re-creation of the page. Beneath the
// introduction stands the workflow diagram under a heading of its own, Workflow, drawn by this script
// with no Mermaid: the choices a person makes as one line of seven neutral blocks joined by arrows,
// define, first review round, additional review round, derive tasks, execute tasks, follow up
// tasks, and finish, with no frame, loop arrow, or handoff label, the two optional blocks,
// additional review round and follow up tasks, drawn with a dashed border and the five required
// ones solid. The diagram is centered horizontally in the window and lies in one horizontal row while
// that row fits the window's width; when the row would overflow, the same blocks stack vertically,
// joined by downward arrows and likewise centered, their borders, fill, and pulse unchanged. The
// row is measured afresh on every redraw and every change of the window's width, so the diagram
// switches back to the row once the window is wide enough again, and it never wraps or scrolls
// sideways. The additional review round reads plain while git holds at most one review commit for
// the mission and then carries the count of those beyond the first, as the extension posts it,
// such as "additional review round 2". The block of the step to run next, which the extension
// chooses and posts, is filled purple, and no block is filled when the extension chose none. The
// required blocks before the filled one are drawn as passed, muted with a check; an optional block
// keeps the look of a step to come while the page still offers it, so the additional review round
// is marked only from execute tasks on, passed with the check once git holds two or more review
// commits and skipped, muted with no check, otherwise, and follow up tasks is never marked, all of
// it drawn from what the extension posts with no read of its own. The
// diagram is display only, its blocks no buttons, gating nothing. Below
// it stands the Actions list: the shipped recipe buttons, each on a row of its own, then beneath
// them, in the same design, a row of its own for each of the four mission-wide actions, each its
// button, its dropdown where it has one, and its note to its right, drawn on every mission page
// whichever pane is shown and at every step, then the project's and your own recipes under their
// headings. First the Pause execution button, with no dropdown, enabled only while the extension
// posts the mission's running runner as a task run, the one
// `Complete tasks` starts or the one `Derive and complete tasks` ends in, and disabled during that
// chain's earlier lines and its Auto-assign step, during every other run, and while no run is going:
// its click posts the page's mission to ask for a pause, the extension writing the pause-request
// file the run's runner was handed, and while the extension posts a pause pending it reads Cancel
// pause, its click posting the withdrawal, and a line beside it says the pause is requested, until
// the run ends, in place of its note, which says what a pause does and that the task
// in flight is never interrupted; then the New task and Ask in mission context buttons, each with
// its dropdown and a fixed note, and the Auto-assign button, which has none and carries no count,
// each posting the page's mission, Auto-assign drawn disabled while the extension posts that no
// `task_assignment_guideline.md` stands in the project root, its hover text and its note then
// saying so; and then two
// panes behind one row of two headers beneath the Actions list, Open questions and Tasks, of
// equal width and together filling the window's whole width, each carrying its pane's count
// whichever pane is shown, `Open questions (4)` and `Tasks (3 remaining)`, the count of the open
// questions and of the remaining tasks as the page posted draws them, and a header whose document
// could not be read its bare name, with only the selected pane's content
// beneath them: the question view in Open questions, and in Tasks first one line summing the
// mission's progress, `3 of 11 done`, the completed tasks counted against the completed and the
// remaining together, then ` · 1h 42m 0s spent`, the times of the completed tasks posted with one
// added up in the task run's form, while at least one is, and ` · 1 untimed`, how many completed
// tasks the sum leaves out, while some but not all are, the line drawn only while both the remaining
// and the completed tasks were read, then two parts, each under a heading of
// its own, first the remaining tasks, each remaining task's heading with its brief beneath it, the
// brief drawn by the text renderer, all drawn from the parse the extension posts, beneath the part's
// heading and above the tasks, while the extension posts what the mission's last Auto-assign run
// gave, one notice of it: how many of the remaining tasks it took, or that it took nothing and why,
// then each task it left as it was with the reason, or, for the Auto-assign step of a chain skipped
// because no guideline stands, the notice the extension posts saying so, every value drawn as text; and between the
// heading and the brief the task's assignment line, as the extension posts it before anything runs:
// the harness, the model, and the effort that apply now, such as `Claude Code · opus · high`, then
// the source that gave them, `by pick`, `by auto-assign`, or `by default`, and for a pick made for
// an earlier brief than the live one the mark `picked for an earlier brief`, an auto-assign result
// carrying no mark of its own, or for a task with nothing left to fall to `Unassigned` with its
// note, a task the extension posts no assignment for drawing no line, and the line saying the
// assignments could not be read, the cause beneath it, above the tasks when their read failed, the
// list drawn afresh from every page the extension posts. Beneath each assignment line, when the
// extension posts what a pick offers, stands the task's pick control: three dropdowns, its harness,
// its model, and its effort, standing on the values the line names, or for an unassigned task on the
// default standing, the harness offering the enabled Claude Code, Antigravity, and Codex as the
// extension posts them and the model and the effort that harness's whole lists, a value standing
// that a list lacks offered too, first, and the model and effort dropdowns drawn disabled while the
// harness standing is not enabled; a pick of another value posts the mission, the task's title, the
// kind, and the value, and the extension saves it as the task's pick and posts the page again. A
// task the extension posts as carrying a pick has a Remove pick control beside its dropdowns, which
// posts the mission and the task's title, and the extension deletes that task's pick and posts the
// page again; nothing removes the picks of a whole mission. Neither control starts a run, so both
// stay enabled while one is going. A remaining task the extension posts among the tasks whose rows
// draw a Show thinking button, a task with a session the extension remembers on Claude Code whose
// transcript stands on this machine, has that button on a line of its own beneath its pick control,
// a completed task so posted beneath its commit link, and every other task none; a click posts the
// mission and the task's title, and the extension opens the task's session in a Show thinking window
// of its own, so the button, starting no run, stays enabled while one is going. The remaining task
// the extension posts as its task run's task in flight shows a live timer beside its title, the
// time since the moment the run reached it, in the task run's form (`12m 34s`), ticking each second
// while the page stays drawn and gone once a page posting none is drawn, and its whole row is
// highlighted, marked as the current one; every other remaining task shows neither. Beneath them stand
// the completed tasks behind one Show completed tasks control beside their heading, hidden by
// default, which shows them, newest first as the missions tool's `tasks <path> --with-body` prints
// them and the extension posts them, each its title with the time it took beside it when the
// extension posts one, read from its commit's `Gurita-Duration:` trailer, in the same form, a task
// posted with none showing no time, beneath it a link to its commit, naming the
// commit's hash, which posts the hash with the page's mission so the extension opens that commit in
// an editor tab of its own, and its verified bar beneath that, drawn by the
// text renderer, and turns into Hide completed tasks, which hides them again. Whether they are shown
// is saved and held as the goal's state is. A window opened afresh stands on the pane the extension posts as the
// mission's default, Tasks when git holds at least one review commit for it and no
// question is open and Open questions otherwise, Open questions too when none is posted. A pane
// header the person clicks stays selected whatever the mission's state becomes: it is saved with
// `setState` on the click and holds as the goal's state does, against a changed default too, so the
// default decides only while no header was ever clicked in the window. The recipe buttons: the recipe list the extension posts with the page's mission,
// holding only the recipes that fit the step its diagram fills, those declaring that step, beside
// them those declaring the additional review round when derive tasks is filled, or when first
// review round is while any question of the mission is open, and follow up tasks when finish is, and every recipe declaring no step, whichever block is filled, or every recipe
// when no block is filled, under the heading "Actions"; first the shipped recipes in
// it, one button each in the order posted, the shipped file's, under no heading of their own,
// directly below them the project recipes that carry no shipped recipe's name under "Project
// actions", in the project file's order, drawn only when at least one is posted, and below them
// the own recipes that carry no shipped or project recipe's name under "Your actions", in the own
// file's order, each button on a row of its own with the recipe's one line of description, as the
// extension posts it from the recipe's `Description:` line, to its right, a recipe posted with none
// drawing no text there, and each with a dropdown beside it drawn as its arrow alone, its opened list offering
// the recipe's variants by their names, a variant of the project's recipe file marked
// `(project)` after its name and the recipe's default `(default)`, and standing on the variant selected, as the
// extension posts it: the one remembered for the recipe on this mission, else the recipe's
// default. Picking another variant posts it to the extension, which remembers it and posts the
// page again with it selected. Each button shows its recipe's name with the selected variant's
// name beneath it, exactly as the variant is named, a variant of the project's recipe file marked
// `project` beneath its name, carries that variant's lines as written in its
// hover text, and starts that variant's chain for the page's mission when clicked, and a selected
// variant holding a placeholder the extension does not know is shown as a non-runnable entry
// naming it and its file. `Complete tasks` standing on its shipped variant, the task run, is drawn as
// any recipe's button, its variant's name, `per-task assignment` as shipped, beneath its name, with a hover text saying that it
// starts the task run, every remaining task in a session of its own under the assignment its row
// shows, since it runs no line of its own, and its click posts that variant as any button's does.
// `Derive and complete tasks` standing on its shipped variant, posted as the one that ends in the
// task run, is drawn as any recipe's button, its hover text its lines followed by a line saying that
// Auto-assign, skipped while no guideline stands, and the task run follow them once they finished.
// The five buttons on a mission's page outside the recipe list, which run a
// recipe by its fixed name, take the recipe list's pick mechanics, as the extension posts them with
// the mission: a dropdown beside each, drawn as its arrow alone, offers the variants the
// button can run, marked the same way, and stands on the one selected, the one remembered for the
// recipe on the mission, else the recipe's default. Each answer-with-alternative button on a
// question card has a dropdown of its own beside it, standing on the variant remembered for that
// alternative of that question on the mission, else the default, so a pick on one alternative
// leaves every other button where it stood; picking another posts it with the button and its
// mission, or with the mission, the Short Title, and the Alternative Id for an
// answer-with-alternative button, to the extension, which remembers it and posts the page again.
// Each button shows its name with the selected variant's
// name beneath it, with that variant's lines as written in its hover text, its click posting that
// variant's name; a button the extension posts with no variant, every one it could run having a
// line on a disabled harness, stays drawn but disabled, with no dropdown, and one posted with
// nothing, its recipe not read or not one it can run, shows its name alone with a hover text
// saying what it does.
// Every button that runs a recipe, a listed recipe's as a fixed-name one, and Auto-assign carries a
// settings jump, a gear alone directly after its dropdown, or after the button where it has none:
// a control of its own, never disabled, whose click posts the button's action, so the extension
// opens the Settings window where that action is set. Pause execution, set nowhere there, has none.
// The question view shows one fully opened card per question, one card at a time, under a
// position counter such as "3 / 12", moved between by the previous and next buttons and by the
// left and right arrow keys, the first button before them jumping straight back to the first
// card, and a dependency link on a card jumps to the named question's card.
// Each card stacks flat, non-indented slots: its Short Title with the discuss and answer
// buttons, then an area holding the question text and, on a question marked a one-way door alone,
// a `One-way door` badge with the mark's reason beneath it, the area as tall as the tallest of the
// mission's open questions, each taken with its own badge and reason, drawn at the window's current
// width, measured by the page and measured again on every redraw and every change of the window's
// width, so what follows it starts at the same height on every card, blank space filling a shorter
// one, and no question scrolls inside it, then a one-line `No pick yet` while the question
// has no pick, or the stray-pick warning with its rationale while the pick names no alternative
// of the question, then the alternatives, the one the pick names listed first under a
// `Recommended` badge on its head line with the pick's rationale beneath its text, the others in
// the document's order, each with its id on its head line and, on a row of its own beneath it
// and above its text, its answer-with-alternative button, then the dependencies, and the
// principles. Each button posts the Short Title and the Alternative Id of the card clicked; the
// extension asks for any typed value in VS Code's own input box, the discuss button's optional
// discussion note included. Every message the extension
// posts redraws the card in place and the view keeps its position: the page keeps its mission's
// position, the Short Title shown and its place in the list, saved with `setState` on every move
// and read back with `getState` when the page is re-created, and when a run removes the question
// shown the view stays at the same place in the list, clamped to its last card. A part drawn from
// a file that did not read is replaced by that file's notice alone. While a chain started for the
// mission is running, as the extension posts when a run starts, when it ends, and with
// every redraw, the page's action buttons stay enabled, a click on one posted as ever and queued by the
// extension directly behind that run, but for those of the entries posted as a conversation, whose
// selected variant holds an interactive line and which are drawn disabled until the run ends; the
// Pause execution button is enabled while the run is a task run, the
// workflow diagram's filled block pulses, and the status area beneath the diagram shows its
// headline, the one place the page holds run messages: `Running`, the action the run was started
// as, the variant the click ran where it ran one, and the clock since the action started, ticking
// each second, out of the run's note the extension posts with the running missions, during a task
// run the title of the task in flight, as the extension posts it for the row's live timer, or, while the
// run's note names a task that waits for the user, that it does, and a
// `Show terminal` control, enabled while the run goes, whose click posts the mission and the
// extension brings the run's terminal forward and gives it the focus, and beside it a
// `Show thinking` button, enabled once the extension posts that the transcript of the running step,
// or of the task run's running task, stands, whose click posts the mission and the extension opens the
// session running then in its Show thinking window, and until then disabled, its hover text the cause
// the extension posts. Both leave with the run. Once no run goes and the
// extension posts what the mission's last run did, until its next run starts, the headline says it:
// `Finished` or `Stopped`, for a chain that stopped the recipe line it stopped on of all its lines
// and that line's skill, and how many questions it answered, such as
// `Finished · answered 12 questions`, which questions those were drawn nowhere. The headline sticks to the
// top edge of the window once the page is scrolled past it, over an opaque background, and is drawn
// on every page, kept out of sight while no run is going and no last run is posted, so its space is
// reserved whether or not it shows and a run starting or ending moves none of the page's content.
// While actions on the mission wait in the queue, one line beneath the headline tells of them as the
// extension posts it, cut where the window is narrower and whole in its hover text.
// Beneath the status area stand
// the notices of what would stop a run before it is started, as the extension posts them with the
// mission, each drawn only while its condition holds and nothing drawn while neither does: one while
// the scope gate is not free, another started mission holding the scope or the gate not checked, the
// holders' paths or the gate's error line beneath it, which stops every run that derives, adds, or
// completes tasks, and one while `requirements.md` or `open_questions.xml` holds an uncommitted
// change, the `git status --porcelain` lines beneath it, which stops the answer sweep. The recipe dropdowns and the fixed-name buttons' dropdowns, the question view's
// first, previous, and next buttons and dependency links, the
// introduction's goal control and its Open idea control, the completed tasks' control and their commit links, each remaining task's pick control and its Remove pick control, every Show thinking button, and the two pane headers stay enabled, and the left and right arrow keys move the question view only while its
// pane is shown. The page draws no Settings control and nothing from the harness check: the
// settings live in the Settings window of their own, drawn by its own script (`settings.ts`), and a
// disabled harness reaches the page only as the recipe lists and fixed-name buttons the extension
// posts without its variants.
// The page keeps its window's mission path, which the page shell carries on its root element, in
// the state it saves with `setState`, beside the question view's positions, whether the goal and
// the completed tasks are shown, and the pane clicked, saving it once on
// every load before anything is posted, so a window that is restored after a restart or a window
// reload hands the extension its mission's path, and the rest comes back with it. The state goes
// with the window when it is closed, so one opened again starts from the defaults.
// Every value is drawn as text, never as markup, since it comes from the workspace; the mission's
// goal, each task's brief and verified bar, and the card's question, rationale, and alternative texts go through the text renderer
// (`text.ts`), which the page shell loads before this script, so a stretch between backticks in
// them shows as code, and the goal's paragraphs and `- ` lists show as such.

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

(() => {
  interface Alternative {
    id: string;
    text: string;
    advantages: string[];
    drawbacks: string[];
  }

  interface Question {
    id: string;
    question: string;
    principles: string[];
    dependsOn: { question: string; option: string }[];
    recommendation?: { option: string; rationale: string };
    /** The sentence naming what cannot be undone, on a question marked a one-way door alone. */
    oneWayDoor?: string;
    alternatives: Alternative[];
  }

  interface Notice {
    file: string;
    reason: 'missing' | 'unparsable';
    message?: string;
  }

  type IntroductionPart = { state: 'read'; title?: string; goal: string } | { state: 'failed'; notice: Notice };
  type QuestionPart = { state: 'read'; questions: Question[] } | { state: 'failed'; notice: Notice };
  interface RemainingTask {
    title: string;
    brief: string;
  }

  type TaskPart = { state: 'read'; remaining: RemainingTask[] } | { state: 'failed'; notice: Notice };

  /** A harness a task runs under, by the key the extension posts. */
  type CliHarness = 'claude' | 'antigravity' | 'codex';

  /** The source that gave a task its assignment: its saved pick, its kept auto-assign result, or the default. */
  type AssignmentSource = 'pick' | 'auto-assign' | 'default';

  /** A harness, a model, and an effort. */
  interface Values {
    harness: CliHarness;
    model: string;
    effort: string;
  }

  /**
   * One remaining task's assignment as the extension posts it: the harness, the model, and the
   * effort that apply now with the source that gave them, and whether it is a pick made for an
   * earlier brief than the task's live one; or unassigned, nothing being left to fall to. Either
   * says whether the task carries a pick, which its Remove pick control deletes.
   */
  type TaskAssignment = (
    | { title: string; state: 'assigned'; assignment: Values & { source: AssignmentSource }; earlierBrief: boolean }
    | { title: string; state: 'unassigned' }
  ) & { carriesPick?: boolean };

  /** One harness a task's pick control offers: an enabled CLI with its model list and its effort list. */
  interface PickOffer {
    harness: CliHarness;
    models: string[];
    efforts: string[];
  }

  /**
   * The remaining tasks' assignments, in the task list's order, with what each task's pick control
   * offers and the default standing, which an unassigned task's control stands on, no control drawn
   * while they are absent; or the cause they could not be read.
   */
  type AssignmentPart = { state: 'read'; tasks: TaskAssignment[]; offer?: PickOffer[]; defaultAssignment?: Values } | { state: 'failed'; cause: string };

  /** One completed task as the missions tool's `tasks <path> --with-body` prints it: its commit's hash and date, its title, its verified bar, and the whole seconds it took when its commit records them. */
  interface CompletedTask {
    hash: string;
    date: string;
    mission: string;
    title: string;
    bar: string;
    duration?: number;
  }

  /** The task in flight of the mission's task run: its title and the moment the run reached it, in whole seconds since the Unix epoch. */
  interface TaskInFlight {
    title: string;
    started: number;
  }

  /** The mission's completed tasks, newest first, or the cause they could not be read. */
  type CompletedRead = { state: 'read'; tasks: CompletedTask[] } | { state: 'failed'; cause: string };

  type WorkflowStep = 'define' | 'first-review' | 'additional-review' | 'derive' | 'execute' | 'follow-up' | 'finish';

  /** One of the two panes beneath a mission page's pane headers. */
  type MissionPane = 'questions' | 'tasks';

  interface Mission {
    path: string;
    state: string;
    title: string;
    /** The title and goal its introduction draws, from its `requirements.md`; drawn as the live title with no goal when absent. */
    introduction?: IntroductionPart;
    /** The statement of the directory it holds, drawn beneath the title, in force once started and future while defined; no line is drawn when absent. */
    hold?: string;
    questions: QuestionPart;
    tasks: TaskPart;
    /** Each remaining task's assignment, drawn between its heading and its brief; no task draws one when absent. */
    assignments?: AssignmentPart;
    /** Its completed tasks, which the Tasks pane lists beneath the remaining ones; drawn as none when absent. */
    completed?: CompletedRead;
    /** The step to run next, which the diagram fills; absent when none could be chosen. */
    step?: WorkflowStep;
    /** The review commits beyond the first, which the additional review round carries; absent while git holds at most one. */
    additionalRounds?: number;
    /** The pane the page opens on; Open questions when absent. */
    defaultPane?: MissionPane;
    /** What would stop a run of the mission, each condition drawn as a notice while it holds; nothing is drawn when absent. */
    stops?: MissionStops;
    /** The recipe list its page shows, the recipes that fit its step, or the cause the recipes could not be read. */
    recipes: RecipePart;
    /** What the fixed-name buttons on its page run, which their dropdowns, labels, and hover text show. */
    buttons?: FixedButtons;
    /** What each alternative's answer-with-alternative button on its question cards runs, each with a dropdown of its own. */
    alternativeButtons?: AlternativeButtonEntry[];
    /** Whether its Auto-assign button is enabled, the guideline standing, and its last run's outcome; the button is drawn disabled when absent. */
    autoAssign?: AutoAssignPart;
    /** The titles of the remaining and completed tasks whose rows draw a Show thinking button; none draws one when absent. */
    thinking?: string[];
    /** The remaining task in flight of the mission's task run, whose row draws the live timer; none draws one when absent. */
    inFlight?: TaskInFlight;
    /** The path of the idea it was promoted from, whose window the title row's Open idea control opens; no control is drawn when absent. */
    idea?: string;
  }

  /** One task the last Auto-assign run left as it was, with the reason. */
  interface LeftTask {
    title: string;
    reason: string;
  }

  /**
   * What the mission's last Auto-assign run gave: how many of the remaining tasks it was handed it
   * took, each task it left with the reason, and why it took nothing when it took nothing for a
   * cause; or, for a chain's Auto-assign step skipped because no guideline stands, the notice saying so.
   */
  interface AutoAssignOutcome {
    taken: number;
    total: number;
    left: LeftTask[];
    failure?: string;
    skipped?: string;
  }

  /**
   * The Auto-assign button's state and its last run's outcome: whether `task_assignment_guideline.md`
   * stands in the project root, the button drawn disabled while it does not, and the outcome of the
   * mission's last run, no notice drawn while it is absent.
   */
  interface AutoAssignPart {
    guideline: boolean;
    outcome?: AutoAssignOutcome;
  }

  /** The scope gate's answer: free, held by the missions it printed, or not checked, with what it printed instead. */
  type GateRead = { state: 'free' } | { state: 'held'; holders: string[] } | { state: 'unchecked'; cause: string };

  /** What would stop a run of the mission: the scope gate's answer and its mission files' uncommitted changes, absent when git did not read. */
  interface MissionStops {
    gate: GateRead;
    changes?: string[];
  }

  type RecipeGroup = 'shipped' | 'project' | 'own';

  /**
   * One variant a recipe's dropdown offers, by its name and, set for a variant of the project's
   * recipe file, its mark as the project's, and, set for the recipe's default, its mark as the
   * default, the parts of what the extension posts for it the page draws.
   */
  interface PageVariantChoice {
    name: string;
    project?: true;
    isDefault?: true;
  }

  /** The dropdown beside a recipe: the variants it offers and the index of the selected one, which the entry describes. */
  interface PageChoices {
    variants: PageVariantChoice[];
    selected: number;
  }

  /**
   * One entry of the recipe list, `primary` set on the one the extension marks as the page's one
   * primary button, the first listed recipe declaring the step the diagram fills.
   */
  type PageRecipe = PageChoices & { primary?: true } &
    (
      | { kind: 'runnable'; name: string; group: RecipeGroup; description?: string; lines: string[]; endsInTaskRun?: true; conversation?: true }
      | { kind: 'taskRun'; name: string; group: RecipeGroup; description?: string }
      | { kind: 'unknown'; name: string; group: RecipeGroup; description?: string; lines: string[]; placeholders: string[]; file: string }
    );

  type RecipePart = { state: 'read'; recipes: PageRecipe[] } | { state: 'failed'; cause: string };

  /** One of the five buttons on a mission's page outside the recipe list, each running the recipe of its fixed name. */
  type FixedButton = 'discussQuestion' | 'answerQuestion' | 'answerWithAlternative' | 'discussTask' | 'askMission';

  /**
   * What a fixed-name button runs, as the extension posts it: the variants its dropdown offers and
   * the one selected, with that variant's lines and, set where it holds an interactive line, its mark
   * as a conversation; or no variant, every one it could
   * run having a line on a disabled harness, the button drawn disabled.
   */
  type FixedButtonEntry =
    | { state: 'offered'; lines: string[]; variants: PageVariantChoice[]; selected: number; conversation?: true }
    | { state: 'disabled'; cause: string };

  /** What each fixed-name button runs, by the button; a button whose recipe cannot be read or run is left out. */
  type FixedButtons = Partial<Record<FixedButton, FixedButtonEntry>>;

  /** What the answer-with-alternative button of one alternative of a question runs, by the question's Short Title and the Alternative Id. */
  interface AlternativeButtonEntry {
    question: string;
    alternative: string;
    entry: FixedButtonEntry;
  }

  type WindowMessage =
    | { type: 'page'; mission: Mission; running: string[]; taskRuns?: string[]; pausing?: string[]; runs?: RunNote[]; lastRuns?: LastRun[]; runThinking?: RunThinking; queued?: string; discord?: DiscordState }
    | { type: 'liveFailure'; cause: string }
    | { type: 'notLive'; path: string }
    | { type: 'running'; missions: string[]; taskRuns?: string[]; pausing?: string[]; runs?: RunNote[]; lastRuns?: LastRun[]; runThinking?: RunThinking }
    | { type: 'discord'; state?: DiscordState };

  /** The state of the project's Discord bridge as the extension posts it, which the title row's mark draws. */
  type DiscordState = 'up' | 'reconnecting' | 'refused';

  /** The note of a mission's running run: the action it was started as, the variant the click ran where it ran one, and the moment the action started, in whole seconds since the Unix epoch. */
  interface RunNote {
    mission: string;
    recipe: string;
    variant?: string;
    started: number;
    /** The title of the task that waits for the user, its session reopened for them, while one does. */
    waits?: string;
  }

  /**
   * What the last run of a mission did, as the extension posts it once the run has ended and until
   * the mission's next run starts: whether it finished or stopped, for a chain that stopped the
   * recipe line it stopped on, the number of its lines, and that line's skill, and how many
   * questions it answered, left out when git could not be read.
   */
  interface LastRun {
    mission: string;
    outcome: 'finished' | 'stopped';
    line?: number;
    total?: number;
    skill?: string;
    answered?: number;
  }

  /** What the status area's Show thinking button does while the mission's run goes: opens the running session, or stands disabled for `cause`. */
  type RunThinking = { state: 'ready' } | { state: 'none'; cause: string };

  /** Where a mission's question view stands: the Short Title shown and its place in the list. */
  interface Position {
    title: string;
    index: number;
  }

  interface PageState {
    /** The path of the window's mission, as the page shell carries it, so a restored window knows its mission. */
    mission?: string;
    /** The position of the mission's question view, keyed by mission path. */
    positions?: Record<string, Position>;
    /** Whether the introduction shows the goal. */
    goal?: boolean;
    /** Whether the Tasks pane shows the completed tasks. */
    completed?: boolean;
    /** The pane whose header the person clicked last, absent while none was. */
    pane?: MissionPane;
  }

  const FAILURE_LINE = 'The live missions could not be read.';
  const NOT_LIVE_LINE = 'This mission is no longer live.';
  const RECIPE_FAILURE_LINE = 'The actions could not be read.';
  const NO_GOAL_LINE = 'requirements.md holds no goal.';
  /** The labels of the introduction's control while the goal is hidden and while it is shown. */
  const SHOW_GOAL = 'Show goal';
  const HIDE_GOAL = 'Hide goal';
  /** The title row's control opening the window of the idea the mission was promoted from, and its hover text. */
  const OPEN_IDEA = 'Open idea';
  const OPEN_IDEA_HOVER = 'Open the window of the idea this mission was promoted from';
  /** The words of the title row's Discord connection mark in each state of the bridge, and its hover text. */
  const DISCORD_MARKS: Record<DiscordState, [string, string]> = {
    up: ['Connected to Discord', "This project's Discord bridge holds its connection: the bot is online"],
    reconnecting: [
      'Discord: reconnecting',
      'The network is gone or Discord closed the connection: the bridge is retrying by itself, and the connection comes back without you',
    ],
    refused: [
      'Discord refused the connection: see Settings › Discord',
      "Discord rejected the bot's token or its access, so the bridge stopped retrying: open the Settings window's Discord section to check and set it up again",
    ],
  };
  /** The heading drawn above the workflow diagram. */
  const WORKFLOW_HEADING = 'Workflow';
  /** The word opening the status area's headline while a run goes for the mission. */
  const RUNNING_WORD = 'Running';
  /** The label of the status area's control bringing the run's terminal forward. */
  const SHOW_TERMINAL = 'Show terminal';
  /** The word before the title of a task run's task in flight on the status area's headline. */
  const TASK_WORD = 'Task:';
  /** The words before the title of a task run's task that waits for the user, in place of `TASK_WORD`. */
  const TASK_WAITS_WORDS = 'Task waits for you:';
  /** The word opening the status area's headline once the last run ended, by how it ended. */
  const ENDED_WORDS: Record<LastRun['outcome'], string> = { finished: 'Finished', stopped: 'Stopped' };
  /** The name the headline gives a run the extension posted no note for. */
  const UNNAMED_RUN = 'A run';
  /** The heading of the notices of what would stop a run, drawn only while at least one holds. */
  const STOPS_HEADING = 'What would stop a run';
  /** The scope notice's line, the holders or the gate's error line beneath it. */
  const GATE_NOTICE_LINE = 'The scope is held by another started mission or could not be checked, so a run that derives, adds, or completes tasks would stop.';
  /** The changes notice's line, the `git status --porcelain` lines beneath it. */
  const CHANGES_NOTICE_LINE = 'requirements.md or open_questions.xml holds an uncommitted change, so the answer sweep would stop.';
  /** The buttons on a question's card, each with its label and the hover text it shows while its recipe cannot be read. */
  const QUESTION_BUTTONS: [FixedButton, string, string][] = [
    ['discussQuestion', 'Discuss', 'Type an optional note and open an interactive discussion of this question'],
    ['answerQuestion', 'Answer', 'Record an answer you type as the decision'],
  ];
  /** The badge on the alternative a question's pick names, listed first on its card, and its hover text. */
  const RECOMMENDED_BADGE = 'Recommended';
  const RECOMMENDED_HOVER = "The question's pick: its rationale stands beneath the alternative's text";
  /** The badge on the card of a question marked a one-way door, above the mark's reason. */
  const ONE_WAY_DOOR_BADGE = 'One-way door';
  /** The one line a card's pick slot holds while its question has no pick. */
  const NO_PICK = 'No pick yet';
  /** The hover text of a block the diagram has passed, drawn muted with a check. */
  const PASSED_HINT = 'A step already passed';
  /** The hover text of the additional review round once passed with no round beyond the first, drawn muted with no check. */
  const SKIPPED_HINT = 'An optional step skipped';
  /** The workflow diagram's seven blocks in flow order, each with its step, its name, and whether it is optional. */
  const WORKFLOW_BLOCKS: [WorkflowStep, string, boolean][] = [
    ['define', 'define', false],
    ['first-review', 'first review round', false],
    ['additional-review', 'additional review round', true],
    ['derive', 'derive tasks', false],
    ['execute', 'execute tasks', false],
    ['follow-up', 'follow up tasks', true],
    ['finish', 'finish', false],
  ];
  /** The two panes beneath a mission page's pane headers, in the order drawn, each with its header's name, drawn with its count. */
  const PANES: [MissionPane, string][] = [
    ['questions', 'Open questions'],
    ['tasks', 'Tasks'],
  ];
  /** The headings of the Tasks pane's two parts, the remaining tasks first. */
  const REMAINING_HEADING = 'Remaining tasks';
  const COMPLETED_HEADING = 'Completed tasks';
  /** The labels of the completed tasks' control while they are hidden and while they are shown. */
  const SHOW_COMPLETED = 'Show completed tasks';
  const HIDE_COMPLETED = 'Hide completed tasks';
  const NO_COMPLETED_LINE = 'No task is completed.';
  /** The parts of the Tasks pane's progress summary after their numbers: the tasks done of all, the time the timed ones took, and how many the time leaves out. */
  const PROGRESS_DONE = 'done';
  const PROGRESS_SPENT = 'spent';
  const PROGRESS_UNTIMED = 'untimed';
  /** The name each harness a task runs under is shown by on its assignment line. */
  const HARNESS_NAMES: Record<CliHarness, string> = { claude: 'Claude Code', antigravity: 'Antigravity', codex: 'Codex' };
  /** What stands between the harness, the model, and the effort on an assignment line, as the side-bar view's rows join them. */
  const VALUE_SEPARATOR = ' · ';
  /** The source each assignment line names after its values, and the hover text that tells what it means. */
  const ASSIGNMENT_SOURCES: Record<AssignmentSource, [string, string]> = {
    pick: ['by pick', 'Picked by hand for this task, and saved'],
    'auto-assign': ['by auto-assign', 'Named for this task by the last auto-assign run, and kept'],
    default: ['by default', 'Your default task assignment, which a task takes when no pick or auto-assign result applies'],
  };
  /** The mark a pick made for an earlier brief than the task's live one carries on its assignment line. */
  const EARLIER_BRIEF_MARK = 'picked for an earlier brief';
  /** An unassigned task's line: its word, and the note after it. */
  const UNASSIGNED_WORD = 'Unassigned';
  const UNASSIGNED_NOTE = 'nothing left to fall to';
  const UNASSIGNED_HOVER = "No pick or auto-assign result applies, and the default names a disabled harness or a model or effort its harness's lists no longer hold";
  /** The line drawn above the remaining tasks when their assignments could not be read, the cause beneath it. */
  const ASSIGNMENT_FAILURE_LINE = 'The assignments could not be read.';
  /** The word before a task's pick control's dropdowns. */
  const PICK_LABEL = 'Pick';
  /** The three dropdowns of a task's pick control, in the order drawn, each with the hover text it shows. */
  const PICK_KINDS: ['harness' | 'model' | 'effort', string][] = [
    ['harness', 'Pick the harness this task runs on, saved at once as its pick'],
    ['model', 'Pick the model this task runs with, saved at once as its pick'],
    ['effort', 'Pick the effort this task runs with, saved at once as its pick'],
  ];
  /** The hover text of a pick control's model and effort dropdowns while the harness standing is not enabled. */
  const PICK_DISABLED_HOVER = 'Pick an enabled harness first';
  /** The label of the control that deletes a task's saved pick, and its hover text. */
  const REMOVE_PICK = 'Remove pick';
  const REMOVE_PICK_HOVER = "Delete this task's saved pick: it falls to its kept auto-assign result where one applies, otherwise to the default";
  const COMPLETED_FAILURE_LINE = 'The completed tasks could not be read.';
  /** The words before a completed task's commit hash on its commit link, and the link's hover text. */
  const COMMIT_LINK_PREFIX = 'Open commit ';
  const COMMIT_LINK_HOVER = "Open this task's commit, its verified bar and its whole patch, in an editor tab";
  /** The label of a Show thinking button, a task's and the status area's, and the hover text of a task's. */
  const SHOW_THINKING = 'Show thinking';
  const SHOW_THINKING_HOVER = "Open this task's session in a window of its own: the model's thinking, its messages, and its tool calls, following the session live while it runs";
  /** The hover text of the status area's Show thinking button while it opens a session, and while it is drawn disabled with no cause posted. */
  const SHOW_RUN_THINKING_HOVER = "Open the session now running in a window of its own: the model's thinking, its messages, and its tool calls, following the session live";
  const NO_RUN_THINKING_HOVER = 'No session of this run has been reported.';
  /** The heading of the page's group of own recipes, drawn below the shipped recipes, which have none, and the project's. */
  const OWN_GROUP_HEADING = 'Your actions';
  /** The heading of the page's group of project recipes, drawn directly below the shipped recipes and above the own group. */
  const PROJECT_GROUP_HEADING = 'Project actions';
  /** The mark a variant of the project's recipe file carries beside its name, on a button and in a dropdown. */
  const PROJECT_VARIANT_MARK = 'project';
  /** The mark a recipe's default variant carries after its name in a dropdown, never on a button. */
  const DEFAULT_VARIANT_MARK = 'default';
  /** The hover text of the task run's button, `Complete tasks` on its shipped variant, which runs no line of its own. */
  const TASK_RUN_HOVER =
    'Start the task run: every remaining task in a session of its own, one at a time, under the harness, model, and effort its row in Remaining tasks shows now';
  /** What the hover text of the variant that ends in the task run says beneath its lines. */
  const ENDS_IN_TASK_RUN_HOVER =
    'Then, once these lines all finished: Auto-assign, skipped while no task_assignment_guideline.md stands, and the task run, every remaining task in a session of its own, one at a time, under the harness, model, and effort its row in Remaining tasks then shows';
  /** The gear every settings jump shows, the text form of the character asked for so that no emoji is drawn. */
  const SETTINGS_JUMP_MARK = '\u2699\uFE0E';
  /** The label of the mission-wide action button that starts Auto-assign's run, which carries no count. */
  const AUTO_ASSIGN_LABEL = 'Auto-assign';
  /** The Auto-assign button's hover text while the guideline stands, and while it does not. */
  const AUTO_ASSIGN_HOVER =
    "Assign every remaining task a harness, a model, and an effort by a headless run following task_assignment_guideline.md, keeping as each task's result every entry that passes its check";
  const AUTO_ASSIGN_NO_GUIDELINE_HOVER =
    'No task_assignment_guideline.md stands in the project root, so there is nothing for Auto-assign to follow: write it from the Settings window first';
  /** The note drawn to the right of New task. */
  const NEW_TASK_NOTE = "Discusses an issue you type in an interactive session and adds the tasks it settles to this mission's list.";
  /** The note drawn to the right of Ask in mission context. */
  const ASK_MISSION_NOTE = "Answers a question you type in an interactive session, from this mission's goal, decisions, tasks, and work, changing something only once you approve it.";
  /** The note drawn to the right of Auto-assign while the guideline stands, and the one saying why it is disabled while none stands. */
  const AUTO_ASSIGN_NOTE =
    'Assigns every remaining task a harness, a model, and an effort in a headless run following task_assignment_guideline.md.';
  const AUTO_ASSIGN_NO_GUIDELINE_NOTE =
    'Disabled: no task_assignment_guideline.md stands in the project root to follow; write it from the Settings window first.';
  /** The label of the button that asks for a pause of the mission's task run, and the one it reads while a pause is pending. */
  const PAUSE_LABEL = 'Pause execution';
  const CANCEL_PAUSE_LABEL = 'Cancel pause';
  /** The pause button's hover text while it asks for a pause, while it withdraws one, and while it is disabled. */
  const PAUSE_HOVER =
    'Stop the task run once its current task has finished, before it starts the next one; the task in flight is never interrupted';
  const CANCEL_PAUSE_HOVER = 'Withdraw the pause request, so the task run goes on to its next task';
  const PAUSE_IDLE_HOVER =
    "Enabled only while this mission's task run is going, the one Complete tasks starts or the one Derive and complete tasks ends in";
  /** The line the page shows beside the pause button while a pause of the mission's task run is pending. */
  const PAUSE_PENDING_LINE = 'A pause is requested: the task run ends once its current task has finished, before the next one starts.';
  /** The one line of explanation the page shows beside the pause button while no pause is pending, drawn like a recipe's description. */
  const PAUSE_EXPLANATION =
    'Ends the task run once its current task has finished, before the next one starts; the task in flight is never interrupted.';
  /** The line above the tasks the last Auto-assign run left, each of which kept its assignment. */
  const AUTO_ASSIGN_LEFT_LINE = 'Left as they were, each keeping its pick, its earlier auto-assign result, or the default:';

  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root') as HTMLElement;
  const saved = (vscode.getState() ?? {}) as PageState;
  const positions = new Map<string, Position>(Object.entries(saved.positions ?? {}));
  /** The path of the window's mission, as the page shell carries it on the root element. */
  const ownMission: string | undefined = root.dataset.mission;
  /** The window's mission as the extension last posted its page. */
  let shownMission: Mission | undefined;
  /** The paths of the missions with a running runner; the page is drawn as running while its mission's is among them. */
  let running = new Set<string>();
  /** The paths of the missions whose running runner is a task run; the page's pause button is enabled while its mission's is among them. */
  let taskRuns = new Set<string>();
  /** The paths of the missions whose task run has a pause pending; the page shows it while its mission's is among them. */
  let pausing = new Set<string>();
  /** The note of each mission's running run, by the mission's path, which its status area names. */
  let runs = new Map<string, RunNote>();
  /** What the last run of each mission did, by the mission's path, which its status area reports once no run goes. */
  let lastRuns = new Map<string, LastRun>();
  /** What the status area's Show thinking button does, as last posted; undefined while no run of the window's mission goes. */
  let runThinking: RunThinking | undefined;
  /** The status area's line on what waits in the queue for the window's mission, as last posted with its page; undefined while nothing does. */
  let queued: string | undefined;
  /** The state of the project's Discord bridge the extension last posted, none while it posts none. */
  let discord: DiscordState | undefined;
  /** The title row of the page as last drawn and the connection mark standing in it, so a posted state is drawn there in place. */
  let titleRow: HTMLElement | undefined;
  let markNode: HTMLElement | undefined;
  /** What the window last drew from the extension's answer: nothing yet, its mission's page, the failure state, or the no-longer-live notice. */
  let drawn: 'nothing' | 'page' | 'failure' | 'notLive' = 'nothing';
  /** The card drawn on the page, so a dependency link can scroll to the card it jumped to. */
  let card: HTMLElement | undefined;
  /** The workflow diagram drawn on the page and its line of blocks, so it can be laid out again whenever the window's width changes. */
  let diagram: { section: HTMLElement; flow: HTMLElement } | undefined;
  /**
   * The question area of the card drawn on the page and every open question of its mission, so the
   * area can be sized again to the tallest of them whenever the window's width changes.
   */
  let questionArea: { area: HTMLElement; questions: Question[] } | undefined;
  /** The pane whose header the person clicked last, as saved, undefined while none was, the mission's default then deciding. */
  let picked: MissionPane | undefined = saved.pane === 'tasks' || saved.pane === 'questions' ? saved.pane : undefined;
  /** Whether the introduction shows the goal, as saved, hidden in a window opened afresh. */
  let goalShown = saved.goal === true;
  /** Whether the Tasks pane shows the completed tasks, as saved, hidden in a window opened afresh. */
  let completedShown = saved.completed === true;
  /** The live timers the page as last drawn holds, each its element and the moment it counts from. */
  let timers: { node: HTMLElement; started: number }[] = [];
  /** The interval ticking the live timers each second, standing only while the page as drawn holds one. */
  let ticking: number | undefined;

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

  /**
   * An element holding the text `text` as the text renderer draws one stretch of it (`renderInline`
   * in `text.ts`): its plain runs as text and each stretch between two backticks as code.
   */
  function inline<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, className?: string): HTMLElementTagNameMap[K] {
    const node = element(tag, undefined, className);
    node.append(...renderInline(text));
    return node;
  }

  /**
   * One advantage or drawback of an alternative, as a list item of the class `kind`: its word
   * `label` in bold, then its text as the text renderer's inline part draws it. The stylesheet
   * colours the label and a left border by the class, one theme colour for an advantage and a
   * warning-like chart colour, never the error colour, for a drawback, while the kept word carries
   * the kind wherever the colour does not.
   */
  function point(kind: 'advantage' | 'drawback', label: string, text: string): HTMLLIElement {
    const item = element('li', undefined, kind);
    item.append(element('strong', label, 'point-label'), document.createTextNode(' '), ...renderInline(text));
    return item;
  }

  function button(text: string, className: string, onClick: () => void): HTMLButtonElement {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  /** An action button of a mission's page, drawn disabled while `disabled` holds. */
  function action(text: string, className: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
    const node = button(text, className, onClick);
    node.disabled = disabled;
    return node;
  }

  /**
   * A fixed-name button, in the form the recipe list's buttons take: its name, then the name of the
   * variant selected in its dropdown, as the extension posts `entry`, exactly as the variant is
   * named, with that variant's lines as written in its hover text; its name alone with `hover` as its
   * hover text when nothing is posted, its recipe not read or not one it can run; and its name
   * alone, drawn disabled, with the cause beneath `hover` in its hover text, when it offers no
   * variant, every one it could run having a line on a disabled harness. A click hands `onClick`
   * the selected variant's name, none while nothing is posted. While `busy`, a run of the mission
   * going, the button of a conversation is drawn disabled too, and a click on any other is queued by
   * the extension behind that run.
   */
  function fixedButton(
    entry: FixedButtonEntry | undefined,
    label: string,
    hover: string,
    className: string,
    busy: boolean,
    onClick: (variant: string | undefined) => void,
  ): HTMLButtonElement {
    const variant = entry?.state === 'offered' ? entry.variants[entry.selected]?.name : undefined;
    const node = action('', className, busy && entry?.state === 'offered' && entry.conversation === true, () => onClick(variant));
    node.append(element('span', label, 'recipe-name'));
    if (entry?.state === 'offered') {
      appendVariantName(node, entry.variants[entry.selected]);
      node.title = entry.lines.join('\n');
    } else if (entry?.state === 'disabled') {
      node.disabled = true;
      node.title = `${hover}\n${entry.cause}`;
    } else {
      node.title = hover;
    }
    return node;
  }

  /**
   * The dropdown beside a fixed-name button, drawn as its arrow alone: one option per variant
   * `entry` offers, in order, by its bare name, standing on the selected one, and none while the
   * button offers no variant or nothing is posted for it. `focus` is its focus key, and picking
   * another option hands `onPick` the variant's name.
   */
  function buttonDropdown(entry: FixedButtonEntry | undefined, label: string, focus: string, onPick: (variant: string) => void): HTMLSelectElement | undefined {
    if (entry?.state !== 'offered') {
      return undefined;
    }
    const choice = variantSelect(`The variant of ${label}`);
    choice.dataset.focus = focus;
    variantOptions(choice, entry.variants, entry.selected);
    choice.addEventListener('change', () => {
      const variant = entry.variants[Number(choice.value)];
      if (variant !== undefined) {
        onPick(variant.name);
      }
    });
    return choice;
  }

  /**
   * The dropdown beside a fixed-name button, as `buttonDropdown` draws it. Picking another posts it
   * to the extension with the button and, for a button on a mission's page, its mission, and the
   * extension remembers it and posts the page again.
   */
  function fixedDropdown(key: FixedButton, entry: FixedButtonEntry | undefined, label: string, mission?: string): HTMLSelectElement | undefined {
    return buttonDropdown(entry, label, `button-variant-${key}`, (variant) =>
      vscode.postMessage({ type: 'selectButtonVariant', button: key, mission, variant }),
    );
  }

  /** A fixed-name button with its dropdown and its settings jump beside it, as `fixedButton`, `fixedDropdown`, and `settingsJump` draw them. */
  function fixedEntry(
    key: FixedButton,
    entry: FixedButtonEntry | undefined,
    label: string,
    hover: string,
    className: string,
    busy: boolean,
    mission: string,
    onClick: (variant: string | undefined) => void,
  ): HTMLElement {
    return buttonEntry(
      fixedButton(entry, label, hover, className, busy, onClick),
      fixedDropdown(key, entry, label, mission),
      settingsJump(mission, label, { button: key }, `button-settings-${key}`),
    );
  }

  /** A button with the dropdown beside it, when one is drawn, and then its settings jump, when it carries one, in one entry. */
  function buttonEntry(node: HTMLButtonElement, dropdown: HTMLSelectElement | undefined, jump?: HTMLButtonElement): HTMLElement {
    const item = element('span', undefined, 'recipe-entry');
    item.append(node);
    if (dropdown !== undefined) {
      item.append(dropdown);
    }
    if (jump !== undefined) {
      item.append(jump);
    }
    return item;
  }

  /**
   * The settings jump of the action `label`: a gear alone, a control of its own beside the action's
   * button, never disabled, so it stays usable while a run or a disabled harness has the button
   * disabled. Its hover text and its screen-reader label name the action's settings, `focus` is its
   * focus key, and a click posts the page's mission with `target`, the action it stands beside, a
   * listed recipe by its name or a button by its key, so the extension opens the Settings window
   * where that action is set, and starts nothing.
   */
  function settingsJump(mission: string, label: string, target: { recipe: string } | { button: FixedButton | 'autoAssign' }, focus: string): HTMLButtonElement {
    const node = button(SETTINGS_JUMP_MARK, 'settings-jump', () => vscode.postMessage({ type: 'openSettings', mission, ...target }));
    node.title = `Open the settings of ${label}`;
    node.setAttribute('aria-label', node.title);
    node.dataset.focus = focus;
    return node;
  }

  /**
   * The answer-with-alternative button of the alternative `alternative` on the card of the
   * question `question`, with its own dropdown beside it, as the extension posts that
   * alternative's entry: the button shows and runs the variant its own dropdown stands on, and a
   * pick posts the mission, the Short Title, the Alternative Id, and the variant, so the extension
   * remembers it for that alternative alone, and with its settings jump after the dropdown. `index`
   * is the alternative's place on the card, which keys the focus of the dropdown and the jump.
   */
  function alternativeEntry(mission: Mission, question: Question, alternative: Alternative, index: number, busy: boolean): HTMLElement {
    const entry = mission.alternativeButtons?.find((each) => each.question === question.id && each.alternative === alternative.id)?.entry;
    const label = 'Answer with this alternative';
    const node = fixedButton(entry, label, `Record ${alternative.id} as the decision`, 'action', busy, (variant) =>
      vscode.postMessage({ type: 'alternativeButton', mission: mission.path, question: question.id, alternative: alternative.id, variant }),
    );
    const dropdown = buttonDropdown(entry, label, `alternative-variant-${index}`, (variant) =>
      vscode.postMessage({ type: 'selectAlternativeVariant', mission: mission.path, question: question.id, alternative: alternative.id, variant }),
    );
    return buttonEntry(node, dropdown, settingsJump(mission.path, label, { button: 'answerWithAlternative' }, `alternative-settings-${index}`));
  }

  /** Saves the window's mission and its view: the question view's positions, what is shown, and the pane clicked. */
  function save(): void {
    const state: PageState = {
      mission: ownMission,
      positions: Object.fromEntries(positions),
      goal: goalShown,
      completed: completedShown,
      pane: picked,
    };
    vscode.setState(state);
  }

  /**
   * The place in `questions` of the card a mission's view shows: the card of the Short Title it
   * showed when that question still stands, otherwise the same place in the list, clamped to the
   * last card, so a run that removes the question shown leaves the view where it was.
   */
  function shownIndex(mission: string, questions: Question[]): number {
    const position = positions.get(mission);
    if (position === undefined) {
      return 0;
    }
    const found = questions.findIndex((question) => question.id === position.title);
    if (found !== -1) {
      return found;
    }
    return Math.max(0, Math.min(position.index, questions.length - 1));
  }

  /** Shows the card at `index` of the mission's questions, saving the position on every move. */
  function moveTo(mission: string, questions: Question[], index: number): void {
    if (index < 0 || index >= questions.length) {
      return;
    }
    positions.set(mission, { title: questions[index].id, index });
    save();
    draw();
  }

  /** The pane shown beneath the mission's pane headers: the one clicked last, else the mission's default. */
  function shownPane(mission: Mission): MissionPane {
    return picked ?? (mission.defaultPane === 'tasks' ? 'tasks' : 'questions');
  }

  /** Shows the pane whose header was clicked, saving it. */
  function pick(pane: MissionPane): void {
    picked = pane;
    save();
    draw();
  }

  /** The questions of the page shown, when its Open questions pane is shown and its question view reads and holds any. */
  function shownQuestions(): { mission: string; questions: Question[] } | undefined {
    const mission = drawn === 'page' ? shownMission : undefined;
    if (
      mission === undefined ||
      shownPane(mission) !== 'questions' ||
      mission.questions.state !== 'read' ||
      mission.questions.questions.length === 0
    ) {
      return undefined;
    }
    return { mission: mission.path, questions: mission.questions.questions };
  }

  /** Moves the shown page's question view one card back or forward. */
  function step(offset: number): void {
    const shown = shownQuestions();
    if (shown !== undefined) {
      moveTo(shown.mission, shown.questions, shownIndex(shown.mission, shown.questions) + offset);
    }
  }

  /** Jumps to the named sibling's card and scrolls it into view. */
  function follow(mission: string, questions: Question[], title: string): void {
    moveTo(
      mission,
      questions,
      questions.findIndex((question) => question.id === title),
    );
    card?.scrollIntoView({ block: 'start' });
  }

  function drawNotice(notice: Notice): HTMLElement {
    const box = element('div', undefined, 'notice');
    box.setAttribute('role', 'alert');
    box.append(element('p', notice.reason === 'missing' ? `${notice.file} is missing.` : `${notice.file} does not parse.`));
    if (notice.message !== undefined) {
      box.append(element('pre', notice.message));
    }
    return box;
  }

  /**
   * The mission's introduction: its title alone, the one in `requirements.md`, else the live read's,
   * with the goal control beside it and, only where the mission's idea is posted, the control
   * opening that idea's window after it, always beneath them the line stating the directory the mission holds
   * as the extension posts it, in a look of its own for a started and for a defined mission, and
   * the goal control showing or hiding the goal beneath them, the goal drawn by the text
   * renderer while shown, or the requirements file's notice in its place when that file did not
   * read. The goal control is drawn whatever the goal's length, and both stay enabled while a run goes.
   */
  function drawIntroduction(mission: Mission): HTMLElement {
    const section = element('section', undefined, 'introduction');
    section.setAttribute('aria-label', 'Introduction');
    const part = mission.introduction;
    const title = part?.state === 'read' && part.title !== undefined ? part.title : mission.title;
    const shown = goalShown;
    const head = element('div', undefined, 'introduction-head');
    const toggle = button(shown ? HIDE_GOAL : SHOW_GOAL, 'control goal-toggle', toggleGoal);
    toggle.setAttribute('aria-expanded', String(shown));
    toggle.dataset.focus = 'goal-toggle';
    head.append(element('h2', title, 'mission-title'), toggle);
    if (mission.idea !== undefined) {
      const open = button(OPEN_IDEA, 'control open-idea', () => vscode.postMessage({ type: 'openIdea', mission: mission.path }));
      open.title = OPEN_IDEA_HOVER;
      open.dataset.focus = 'open-idea';
      head.append(open);
    }
    const mark = drawDiscordMark();
    if (mark !== undefined) {
      head.append(mark);
    }
    titleRow = head;
    markNode = mark;
    section.append(head);
    if (mission.hold !== undefined) {
      const hold = element('p', mission.hold, `hold ${mission.state === 'started' ? 'hold-started' : 'hold-defined'}`);
      hold.title = mission.state === 'started'
        ? 'The directory this started mission holds: no other mission in it, above it, or under it takes task work until this one is finished'
        : 'The directory this mission will hold once tasks are first entered in its list';
      section.append(hold);
    }
    if (shown) {
      const goal = element('div', undefined, 'goal');
      if (part?.state === 'failed') {
        goal.append(drawNotice(part.notice));
      } else {
        const blocks = renderText(part?.goal ?? '');
        goal.append(...(blocks.length > 0 ? blocks : [element('p', NO_GOAL_LINE)]));
      }
      section.append(goal);
    }
    return section;
  }

  /**
   * The title row's Discord connection mark for the state last posted: a muted tag holding the
   * state's words, its class naming the state, with the hover text saying what it means; nothing
   * while no state is posted.
   */
  function drawDiscordMark(): HTMLElement | undefined {
    if (discord === undefined) {
      return undefined;
    }
    const [words, hover] = DISCORD_MARKS[discord];
    const mark = element('span', undefined, `discord-mark discord-${discord}`);
    mark.setAttribute('role', 'status');
    mark.title = hover;
    mark.append(element('span', words, 'discord-tag'));
    return mark;
  }

  /**
   * Draws the state last posted into the title row in place: the mark standing is replaced by the
   * new one, or removed, or the new one appended last in the row, and nothing else on the
   * page is touched. A window showing no page draws nothing now, and its next page carries the state.
   */
  function redrawDiscordMark(): void {
    if (drawn !== 'page' || titleRow === undefined) {
      return;
    }
    const mark = drawDiscordMark();
    if (markNode !== undefined && mark !== undefined) {
      markNode.replaceWith(mark);
    } else if (markNode !== undefined) {
      markNode.remove();
    } else if (mark !== undefined) {
      titleRow.append(mark);
    }
    markNode = mark;
  }

  /** Shows the goal when it is hidden and hides it when it is shown, saving which. */
  function toggleGoal(): void {
    goalShown = !goalShown;
    save();
    draw();
  }

  /**
   * The workflow diagram under its heading: its seven blocks in one line joined by arrows, the optional ones dashed,
   * the additional review round carrying `rounds` when given. The block of `step` is filled, and
   * pulses while `busy`, a chain started for the mission running, and the blocks before it are
   * drawn as passed or skipped as `passedLook` says; every block is display only.
   * The line is drawn as a horizontal row, and `fitWorkflow` turns it into a vertical stack once
   * the page is laid out, when the row would overflow the window.
   */
  function drawWorkflow(step: WorkflowStep | undefined, rounds: number | undefined, busy: boolean): HTMLElement {
    const section = element('section', undefined, 'workflow');
    section.setAttribute('aria-label', WORKFLOW_HEADING);
    section.append(element('h3', WORKFLOW_HEADING));
    const flow = element('div', undefined, 'flow');
    flow.setAttribute('role', 'list');
    WORKFLOW_BLOCKS.forEach(([each, name, optional], index) => {
      if (index > 0) {
        const arrow = element('span', '\u2192', 'arrow');
        arrow.setAttribute('aria-hidden', 'true');
        flow.append(arrow);
      }
      const label = each === 'additional-review' && rounds !== undefined ? `${name} ${rounds}` : name;
      const behind = passedLook(each, step, rounds);
      const kinds = [
        'block',
        ...(optional ? ['optional'] : []),
        ...(each === step ? (busy ? ['next', 'running'] : ['next']) : []),
        ...(behind === undefined ? [] : [behind]),
      ];
      const block = element('div', label, kinds.join(' '));
      block.setAttribute('role', 'listitem');
      const hints: string[] = [];
      if (each === step) {
        block.setAttribute('aria-current', 'step');
        hints.push(busy ? 'The step to run next; a chain is running for this mission' : 'The step to run next');
      }
      if (behind === 'passed') {
        hints.push(PASSED_HINT);
      } else if (behind === 'skipped') {
        hints.push(SKIPPED_HINT);
      }
      if (optional) {
        hints.push('An optional step');
      }
      if (hints.length > 0) {
        block.title = hints.join('. ');
      }
      flow.append(block);
    });
    section.append(flow);
    diagram = { section, flow };
    return section;
  }

  /**
   * How the block of `each` is drawn behind the filled block of `step`, `rounds` the review commits
   * beyond the first: `passed`, muted with a check, for a required block before the filled one;
   * for the additional review round, only once `step` is execute tasks or later, `passed` while
   * git holds two or more review commits (`rounds` posted) and `skipped` otherwise; undefined for
   * the filled block, every block after it, every block while none is filled, the additional
   * review round while the page still offers it, and follow up tasks always, so those keep the
   * look of a step to come. Drawn from what is posted alone, with no read of its own.
   */
  function passedLook(each: WorkflowStep, step: WorkflowStep | undefined, rounds: number | undefined): 'passed' | 'skipped' | undefined {
    if (step === undefined) {
      return undefined;
    }
    const order = WORKFLOW_BLOCKS.map(([block]) => block);
    const at = order.indexOf(step);
    const index = order.indexOf(each);
    if (index >= at || each === 'follow-up') {
      return undefined;
    }
    if (each === 'additional-review') {
      if (at < order.indexOf('execute')) {
        return undefined;
      }
      return rounds !== undefined ? 'passed' : 'skipped';
    }
    return 'passed';
  }

  /**
   * The status area beneath the workflow diagram, the one place the page holds run messages, and its
   * headline, which the stylesheet makes stick to the top edge once the page is scrolled past it.
   * While `busy`, a run going for `mission`, the headline names it: `Running`, the action of its note
   * `run`, the variant the click ran where it ran one, the clock since the action started, a live
   * timer, the title of the task in flight while the mission's task run has one among its remaining
   * tasks, the one whose row draws the live timer (`taskInFlight`), or, from the moment a task's session
   * was reopened for the user until that task ends, that this task waits for them, and the
   * `Show terminal` control, whose click posts the mission so the extension brings the run's
   * terminal forward, and beside it the `Show thinking` button (`runThinkingButton`). Once no run goes and `last` tells what the mission's last run did, the
   * headline says it under the `ended` class (`drawEnded`). The headline is drawn on every page
   * whether or not a run is going, so its space is always reserved, kept out of sight and out of the
   * accessibility tree under the `idle` class while no run goes and no last run is posted, a run
   * going or ending moving none of the page's content. Beneath the headline stands the line on what
   * waits in the queue for the mission (`queued`), while anything does.
   */
  function drawStatusArea(mission: Mission, busy: boolean, run: RunNote | undefined, last?: LastRun): HTMLElement {
    const area = element('section', undefined, 'status-area');
    area.setAttribute('aria-label', 'Run status');
    const ended = !busy && last !== undefined;
    const headline = element('div', undefined, busy ? 'status-headline' : ended ? `status-headline ended ${last.outcome}` : 'status-headline idle');
    headline.setAttribute('role', 'status');
    headline.setAttribute('aria-hidden', String(!busy && !ended));
    if (busy) {
      headline.append(element('span', RUNNING_WORD, 'status-state'), element('span', run?.recipe ?? UNNAMED_RUN, 'status-recipe'));
      if (run?.variant !== undefined) {
        headline.append(element('span', run.variant, 'status-variant'));
      }
      if (run !== undefined && isMoment(run.started)) {
        const clock = liveTimer(run.started, 'status-clock');
        clock.setAttribute('aria-label', 'Time since the action started');
        headline.append(clock);
      }
      const flying = taskInFlight(mission);
      if (run?.waits !== undefined) {
        headline.className += ' waits';
        headline.append(element('span', `${TASK_WAITS_WORDS} ${run.waits}`, 'status-task'));
      } else if (flying !== undefined) {
        headline.append(element('span', `${TASK_WORD} ${flying}`, 'status-task'));
      }
      const show = button(SHOW_TERMINAL, 'control show-terminal', () => vscode.postMessage({ type: 'showTerminal', mission: mission.path }));
      show.title = "Bring this run's terminal forward";
      show.dataset.focus = 'show-terminal';
      headline.append(show, runThinkingButton(mission));
    } else if (ended) {
      drawEnded(headline, last);
    } else {
      headline.append(element('span', RUNNING_WORD, 'status-state'));
    }
    area.append(headline);
    if (queued !== undefined) {
      const line = element('p', queued, 'status-queued');
      line.title = queued;
      area.append(line);
    }
    return area;
  }

  /**
   * The status area's Show thinking button for the run going for `mission`, as the extension posted
   * it last (`runThinking`): enabled while the running step or task has a session to open, its click
   * posting the mission, and otherwise disabled with the cause in its hover text.
   */
  function runThinkingButton(mission: Mission): HTMLElement {
    const node = button(SHOW_THINKING, 'control show-thinking', () => vscode.postMessage({ type: 'showThinking', mission: mission.path }));
    node.disabled = runThinking?.state !== 'ready';
    node.title = runThinking?.state === 'ready' ? SHOW_RUN_THINKING_HOVER : runThinking?.cause ?? NO_RUN_THINKING_HOVER;
    node.dataset.focus = 'show-thinking';
    return node;
  }

  /** `count` questions, in words, as the headline counts what a run answered. */
  function questionCount(count: number): string {
    return count === 0 ? 'no questions' : count === 1 ? '1 question' : `${count} questions`;
  }

  /**
   * Fills `headline` with what the mission's last run `last` did, its parts set apart by a `·` drawn
   * out of the accessibility tree: `Finished` or `Stopped`; for a chain that stopped, the recipe
   * line it stopped on as `line N of M` and that line's skill, where it invokes one; and, when git
   * could be read, the count of the questions it answered, such as `answered 12 questions`.
   */
  function drawEnded(headline: HTMLElement, last: LastRun): void {
    const parts: HTMLElement[] = [element('span', ENDED_WORDS[last.outcome] ?? ENDED_WORDS.stopped, 'status-state')];
    if (last.outcome === 'stopped' && isCount(last.line) && isCount(last.total)) {
      const line = element('span', `line ${last.line} of ${last.total}`, 'status-line');
      line.title = 'The recipe line the chain stopped on, of all its lines';
      parts.push(line);
      if (typeof last.skill === 'string' && last.skill !== '') {
        const skill = element('code', last.skill, 'status-skill');
        skill.title = 'The skill that line invokes';
        parts.push(skill);
      }
    }
    if (typeof last.answered === 'number') {
      parts.push(element('span', `answered ${questionCount(last.answered)}`, 'status-answered'));
    }
    parts.forEach((part, index) => {
      if (index > 0) {
        const separator = element('span', '·', 'status-separator');
        separator.setAttribute('aria-hidden', 'true');
        headline.append(separator);
      }
      headline.append(part);
    });
  }

  /** Whether `value` is a whole number of at least 1. */
  function isCount(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1;
  }

  /**
   * The notices of what would stop a run of the mission, beneath the status area, each drawn only
   * while its condition holds: the scope notice while the scope gate is not free, the paths of the
   * missions holding the scope or the gate's error line beneath its line, and the changes notice
   * while `requirements.md` or `open_questions.xml` holds an uncommitted change, the
   * `git status --porcelain` lines beneath its line; undefined while neither holds.
   */
  function drawStops(stops: MissionStops | undefined): HTMLElement | undefined {
    const notices: HTMLElement[] = [];
    if (stops !== undefined && stops.gate.state !== 'free') {
      const notice = element('div', undefined, 'notice stop-notice gate-notice');
      notice.append(element('p', GATE_NOTICE_LINE));
      if (stops.gate.state === 'held') {
        const holders = element('ul', undefined, 'stop-detail');
        holders.append(...stops.gate.holders.map((holder) => element('li', holder)));
        notice.append(holders);
      } else {
        notice.append(element('pre', stops.gate.cause, 'stop-detail'));
      }
      notices.push(notice);
    }
    if (stops?.changes !== undefined && stops.changes.length > 0) {
      const notice = element('div', undefined, 'notice stop-notice changes-notice');
      notice.append(element('p', CHANGES_NOTICE_LINE), element('pre', stops.changes.join('\n'), 'stop-detail'));
      notices.push(notice);
    }
    if (notices.length === 0) {
      return undefined;
    }
    const section = element('section', undefined, 'stops');
    section.setAttribute('aria-label', STOPS_HEADING);
    section.setAttribute('role', 'status');
    section.append(...notices);
    return section;
  }

  /**
   * Lays the drawn workflow diagram out to the window's width: one horizontal row, centered, while
   * that row fits the diagram's width, and otherwise the `vertical` class, under which the page's
   * stylesheet stacks the same blocks in a centered column joined by downward arrows. The row is
   * measured with the class taken off every time, so the diagram switches back to the row once the
   * window is wide enough again; the measurement and the switch both land before the page is painted.
   */
  function fitWorkflow(): void {
    if (diagram === undefined) {
      return;
    }
    const { section, flow } = diagram;
    section.classList.remove('vertical');
    const overflows = flow.getBoundingClientRect().width > section.getBoundingClientRect().width;
    section.classList.toggle('vertical', overflows);
  }

  /**
   * What a card's question area holds for `question`: its text and, on a question marked a one-way
   * door alone, the slot with the `One-way door` badge and the mark's reason beneath it.
   */
  function questionParts(question: Question): HTMLElement[] {
    const parts: HTMLElement[] = [inline('p', question.question, 'slot question-text')];
    if (question.oneWayDoor !== undefined) {
      const box = element('div', undefined, 'slot one-way-door');
      box.append(element('span', ONE_WAY_DOOR_BADGE, 'badge'), inline('p', question.oneWayDoor));
      parts.push(box);
    }
    return parts;
  }

  /**
   * Sizes the drawn card's question area to the tallest open question of its mission, its text
   * together with its own one-way-door slot, as drawn at the window's current width: the area takes
   * each question's parts in turn with no height of its own, its laid-out height is measured, and
   * the shown question's parts are put back with the tallest height measured set on the area, so
   * every card's area is that height, what follows it starts at the same place on every card, and
   * no question is cut off or scrolls inside it. The measuring and the sizing both land before the
   * page is painted. An area measured with no height at all, the window not laid out, is left to
   * take its own content's height.
   */
  function fitQuestion(): void {
    if (questionArea === undefined) {
      return;
    }
    const { area, questions } = questionArea;
    const shown = [...area.children];
    area.style.height = '';
    let tallest = 0;
    for (const question of questions) {
      area.replaceChildren(...questionParts(question));
      tallest = Math.max(tallest, area.getBoundingClientRect().height);
    }
    area.replaceChildren(...shown);
    if (tallest > 0) {
      area.style.height = `${Math.ceil(tallest)}px`;
    }
  }

  /**
   * One question's card, fully opened: flat, non-indented slots stacked as the Short Title with
   * the card's buttons, the question area sized to the mission's tallest question and holding the
   * question text and, only on a marked question, the `One-way door` badge and the mark's reason, a pick slot only while
   * no badge can carry the pick (`No pick yet` with no pick, the stray-pick warning and its
   * rationale with a pick naming no alternative), the alternatives, the dependencies, and the
   * principles. The alternative the pick names is listed first, a `Recommended` badge beside its
   * id and the pick's rationale beneath its text, above its advantages and drawbacks, and the
   * others follow in the document's order. Each alternative's id stands on its head line, with
   * its answer-with-alternative button and dropdown on a row of their own beneath it, above its
   * text. Its advantages and drawbacks are one list in the tool's order,
   * each item opening on its bold `Advantage` or `Drawback` word and coloured by its kind, and
   * every alternative is drawn in full, set apart from the one above it. The question, the mark's
   * reason, the pick's rationale, and each alternative's text, advantages, and drawbacks are drawn by the text
   * renderer's inline part, so a stretch between backticks shows as code and every other
   * character as written.
   */
  function drawCard(mission: Mission, question: Question, questions: Question[], busy: boolean): HTMLElement {
    const body = element('article', undefined, 'card');
    body.setAttribute('aria-label', question.id);

    const head = element('div', undefined, 'card-head');
    const title = element('h4', question.id, 'short-title');
    title.title = question.id;
    const actions = element('div', undefined, 'card-actions');
    for (const [kind, label, hover] of QUESTION_BUTTONS) {
      actions.append(
        fixedEntry(kind, mission.buttons?.[kind], label, hover, 'action', busy, mission.path, (variant) =>
          vscode.postMessage({ type: 'questionButton', button: kind, mission: mission.path, question: question.id, variant }),
        ),
      );
    }
    head.append(title, actions);
    body.append(head);

    const area = element('div', undefined, 'question-area');
    area.append(...questionParts(question));
    questionArea = { area, questions };
    body.append(area);

    const pick = question.recommendation;
    const recommended = pick === undefined ? -1 : question.alternatives.findIndex((alternative) => alternative.id === pick.option);
    if (pick === undefined) {
      const box = element('div', undefined, 'slot pick');
      box.append(element('h5', NO_PICK));
      body.append(box);
    } else if (recommended === -1) {
      const box = element('div', undefined, 'slot pick stray');
      box.append(element('h5', `Pick: ${pick.option} (names no alternative of this question)`));
      box.append(inline('p', pick.rationale));
      body.append(box);
    }

    if (question.alternatives.length > 0) {
      const part = element('div', undefined, 'slot');
      part.append(element('h5', 'Alternatives'));
      // The recommended alternative is listed first, the others after it in the document's order;
      // each keeps its place in the document as the focus key of its dropdown.
      const order = [...question.alternatives.entries()];
      if (recommended > 0) {
        order.unshift(...order.splice(recommended, 1));
      }
      for (const [index, alternative] of order) {
        const isRecommended = index === recommended;
        const entry = element('div', undefined, isRecommended ? 'alternative recommended' : 'alternative');
        const line = element('div', undefined, 'alternative-head');
        line.append(element('h6', alternative.id));
        if (isRecommended) {
          const badge = element('span', RECOMMENDED_BADGE, 'badge');
          badge.title = RECOMMENDED_HOVER;
          line.append(badge);
        }
        const row = element('div', undefined, 'alternative-actions');
        row.append(alternativeEntry(mission, question, alternative, index, busy));
        entry.append(line, row);
        if (alternative.text !== '') {
          entry.append(inline('p', alternative.text));
        }
        if (isRecommended && pick !== undefined) {
          entry.append(inline('p', pick.rationale, 'rationale'));
        }
        const points = element('ul', undefined, 'points');
        for (const advantage of alternative.advantages) {
          points.append(point('advantage', 'Advantage', advantage));
        }
        for (const drawback of alternative.drawbacks) {
          points.append(point('drawback', 'Drawback', drawback));
        }
        if (points.childElementCount > 0) {
          entry.append(points);
        }
        part.append(entry);
      }
      body.append(part);
    }

    if (question.dependsOn.length > 0) {
      const siblings = new Set(questions.map((each) => each.id));
      const part = element('div', undefined, 'slot');
      part.append(element('h5', 'Depends on'));
      const list = element('ul');
      for (const dependency of question.dependsOn) {
        const item = element('li');
        if (siblings.has(dependency.question)) {
          item.append(button(dependency.question, 'link', () => follow(mission.path, questions, dependency.question)));
        } else {
          item.append(element('span', dependency.question));
        }
        item.append(document.createTextNode(` assuming ${dependency.option}`));
        list.append(item);
      }
      part.append(list);
      body.append(part);
    }

    if (question.principles.length > 0) {
      const part = element('div', undefined, 'slot');
      part.append(element('h5', 'Principles applied'));
      const list = element('ul');
      for (const principle of question.principles) {
        list.append(element('li', principle));
      }
      part.append(list);
      body.append(part);
    }
    return body;
  }

  /** The Open questions pane: the position counter and its first, previous, and next buttons above the one card shown. */
  function drawQuestions(mission: Mission, busy: boolean): HTMLElement {
    const view = element('section', undefined, 'pane questions');
    view.setAttribute('role', 'tabpanel');
    view.setAttribute('aria-label', 'Open questions');
    const part = mission.questions;
    if (part.state === 'failed') {
      view.append(drawNotice(part.notice));
      return view;
    }
    const questions = part.questions;
    if (questions.length === 0) {
      view.append(element('p', 'No open question.'));
      return view;
    }
    const index = shownIndex(mission.path, questions);
    const position = positions.get(mission.path);
    if (position === undefined || position.title !== questions[index].id || position.index !== index) {
      positions.set(mission.path, { title: questions[index].id, index });
      save();
    }
    const pager = element('div', undefined, 'pager');
    const first = button('First', 'control', () => moveTo(mission.path, questions, 0));
    first.title = 'Show the first question';
    first.disabled = index === 0;
    first.dataset.focus = 'first';
    const previous = button('Previous', 'control', () => moveTo(mission.path, questions, index - 1));
    previous.title = 'Show the previous question (Left Arrow)';
    previous.disabled = index === 0;
    previous.dataset.focus = 'previous';
    const next = button('Next', 'control', () => moveTo(mission.path, questions, index + 1));
    next.title = 'Show the next question (Right Arrow)';
    next.disabled = index === questions.length - 1;
    next.dataset.focus = 'next';
    const counter = element('span', `${index + 1} / ${questions.length}`, 'counter');
    counter.setAttribute('aria-live', 'polite');
    pager.append(first, previous, counter, next);
    card = drawCard(mission, questions[index], questions, busy);
    view.append(pager, card);
    return view;
  }

  /**
   * The mission-wide actions with a dropdown, in order, each with its fixed-name button, its label,
   * the hover text it shows while its recipe cannot be read, the message type its click posts, and
   * the fixed note drawn to its right.
   */
  const MISSION_ACTIONS: [FixedButton, string, string, string, string][] = [
    ['discussTask', 'New task', 'Type an issue and open an interactive discussion of it into tasks for this mission', 'taskButton', NEW_TASK_NOTE],
    ['askMission', 'Ask in mission context', 'Type a question and open an interactive session answering it in the context of this mission', 'askButton', ASK_MISSION_NOTE],
  ];

  /**
   * The rows of the mission-wide actions in the Actions list, beneath the step's shipped recipe
   * rows and in their design, each a row of its own: Pause execution, its label alone with no
   * dropdown, then New task and Ask in mission context, each with its dropdown beside it, then
   * Auto-assign, which runs no recipe and has none, each with its note to its right, drawn
   * whichever pane is shown and at every step. Each but Pause execution, which has no entry in the
   * Settings window, carries its settings jump.
   */
  function missionActionRows(mission: Mission, busy: boolean): HTMLElement[] {
    const rows = [drawRunControls(mission)];
    for (const [key, label, hover, type, note] of MISSION_ACTIONS) {
      const row = element('div', undefined, 'recipe-row mission-action');
      const entry = mission.buttons?.[key];
      const node = fixedButton(entry, label, hover, 'action', busy, (variant) => vscode.postMessage({ type, mission: mission.path, variant }));
      headHover(node, label, entry?.state === 'offered' ? entry.variants[entry.selected] : undefined);
      row.append(
        buttonEntry(node, fixedDropdown(key, entry, label, mission.path), settingsJump(mission.path, label, { button: key }, `button-settings-${key}`)),
        element('span', note, 'recipe-description mission-action-note'),
      );
      rows.push(row);
    }
    const guideline = mission.autoAssign?.guideline === true;
    const row = element('div', undefined, 'recipe-row mission-action');
    row.append(
      buttonEntry(autoAssignButton(mission), undefined, settingsJump(mission.path, AUTO_ASSIGN_LABEL, { button: 'autoAssign' }, 'auto-assign-settings')),
      element('span', guideline ? AUTO_ASSIGN_NOTE : AUTO_ASSIGN_NO_GUIDELINE_NOTE, 'recipe-description mission-action-note'),
    );
    rows.push(row);
    return rows;
  }

  /**
   * The Auto-assign button: its label alone, carrying no count, its click posting the page's
   * mission, drawn disabled while no `task_assignment_guideline.md` stands in the project root, as
   * the extension posts it, its hover text then saying so.
   */
  function autoAssignButton(mission: Mission): HTMLButtonElement {
    const guideline = mission.autoAssign?.guideline === true;
    const node = action(AUTO_ASSIGN_LABEL, 'action', !guideline, () => vscode.postMessage({ type: 'autoAssign', mission: mission.path }));
    node.title = guideline ? AUTO_ASSIGN_HOVER : AUTO_ASSIGN_NO_GUIDELINE_HOVER;
    node.dataset.focus = 'auto-assign';
    return node;
  }

  /**
   * The row of the task run's controls, the first row of the mission-wide actions in the Actions
   * list, holding the pause button alone, its label alone with no dropdown, and to its right its
   * note, one line drawn like a recipe's description saying what a pause does and that the task in
   * flight is never interrupted, shown at every step whether a run goes or not, or, while a pause
   * is pending, the line saying so in its place. The button is enabled only while the
   * extension posts the mission's running runner as a task run, the one `Complete tasks` starts or
   * the one `Derive and complete tasks` ends in, and drawn disabled during that chain's earlier
   * lines and its Auto-assign step, during every other run, and while no run is going. It reads
   * Pause execution, its click posting the page's mission with `pause` true, so the extension writes
   * the run's pause-request file, and, while the extension posts a pause pending, Cancel pause, its
   * click posting `pause` false, so the extension removes it; the pending pause is shown until the
   * run ends and the extension posts the run gone.
   */
  function drawRunControls(mission: Mission): HTMLElement {
    const row = element('div', undefined, 'recipe-row run-controls');
    const going = taskRuns.has(mission.path);
    const pending = going && pausing.has(mission.path);
    const node = action(pending ? CANCEL_PAUSE_LABEL : PAUSE_LABEL, 'action', !going, () =>
      vscode.postMessage({ type: 'pauseExecution', mission: mission.path, pause: !pending }),
    );
    node.title = !going ? PAUSE_IDLE_HOVER : pending ? CANCEL_PAUSE_HOVER : PAUSE_HOVER;
    node.dataset.focus = 'pause-execution';
    row.append(buttonEntry(node, undefined));
    if (pending) {
      const line = element('p', PAUSE_PENDING_LINE, 'pause-pending');
      line.setAttribute('role', 'status');
      row.append(line);
    } else {
      row.append(element('span', PAUSE_EXPLANATION, 'recipe-description pause-explanation'));
    }
    return row;
  }

  /**
   * The notice of what the mission's last Auto-assign run gave, as the extension posts it: how many
   * of the remaining tasks it took, or that it took nothing and why, then each task it left as it
   * was with the reason, or, for a chain's step skipped because no guideline stands, the notice the
   * extension posts saying so, every value drawn as text; none while no run's outcome is posted.
   */
  function drawAutoAssignOutcome(mission: Mission): HTMLElement | undefined {
    const outcome = mission.autoAssign?.outcome;
    if (outcome === undefined) {
      return undefined;
    }
    const notice = element('div', undefined, 'notice auto-assign-outcome');
    notice.setAttribute('role', 'status');
    const summary =
      outcome.skipped !== undefined
        ? outcome.skipped
        : outcome.failure !== undefined
          ? `The last Auto-assign run took nothing: ${outcome.failure.replace(/\.$/, '')}.`
          : `The last Auto-assign run took ${outcome.taken} of ${outcome.total} remaining task${outcome.total === 1 ? '' : 's'}.`;
    notice.append(element('p', summary, 'auto-assign-summary'));
    if (outcome.left.length > 0) {
      notice.append(element('p', AUTO_ASSIGN_LEFT_LINE));
      const list = element('ul', undefined, 'auto-assign-left');
      for (const left of outcome.left) {
        const item = element('li');
        item.append(element('span', left.title, 'left-title'), element('span', left.reason, 'left-reason'));
        list.append(item);
      }
      notice.append(list);
    }
    return notice;
  }

  /**
   * The Tasks pane, opening on the progress summary while one can be drawn, then in two parts, each
   * under a heading of its own: first the remaining tasks, each
   * in file order, its heading, the task in flight's row highlighted with its live timer beside its title, beneath
   * it its assignment line when one is posted for it and its
   * pick control beneath the line, and beneath them its brief, drawn by the text renderer, a task
   * with an empty brief its heading, assignment, and pick control alone; then the completed tasks behind one control beside their
   * heading, hidden by default, which shows them, newest first as the missions tool prints them,
   * each its title with the time it took beside it when posted with one, beneath it the link to its
   * commit, and beneath that its verified bar, drawn by
   * the text renderer, and turns into the control that hides them again.
   */
  function drawTasks(mission: Mission): HTMLElement {
    const view = element('section', undefined, 'pane tasks');
    view.setAttribute('role', 'tabpanel');
    view.setAttribute('aria-label', 'Tasks');
    const progress = drawProgress(mission);
    if (progress !== undefined) {
      view.append(progress);
    }
    view.append(drawRemainingTasks(mission), drawCompletedTasks(mission));
    return view;
  }

  /**
   * The line the Tasks pane opens on, summing the mission's progress: the completed tasks counted
   * against the completed and the remaining together, such as `3 of 11 done`, then, while at least
   * one completed task is posted with its time, those times added up in the task run's form with
   * `spent`, and, while some completed tasks but not all are posted with one, how many the sum
   * leaves out with `untimed`, the parts joined by ` · `. A mission whose completed tasks are not
   * posted counts none. None while the remaining or the completed tasks could not be read, as no
   * count would be true.
   */
  function drawProgress(mission: Mission): HTMLElement | undefined {
    const completed = mission.completed ?? { state: 'read', tasks: [] };
    if (mission.tasks.state !== 'read' || completed.state !== 'read') {
      return undefined;
    }
    const done = completed.tasks.length;
    const times = completed.tasks.map((task) => task.duration).filter(isMoment);
    const parts = [`${done} of ${done + mission.tasks.remaining.length} ${PROGRESS_DONE}`];
    if (times.length > 0) {
      parts.push(`${shownDuration(times.reduce((sum, each) => sum + each, 0))} ${PROGRESS_SPENT}`);
      if (times.length < done) {
        parts.push(`${done - times.length} ${PROGRESS_UNTIMED}`);
      }
    }
    return element('p', parts.join(VALUE_SEPARATOR), 'task-progress');
  }

  /**
   * The Tasks pane's first part: the remaining tasks under their heading, each with its assignment
   * line between its heading and its brief when the extension posts one for it, and beneath the line
   * its pick control when the extension posts what a pick offers, or the task list's notice; the
   * notice of the last Auto-assign run's outcome stands directly beneath the heading while one is
   * posted, and the line saying the assignments could not be read, with the cause beneath it, stands
   * above the tasks when their read failed.
   */
  function drawRemainingTasks(mission: Mission): HTMLElement {
    const section = element('section', undefined, 'task-part remaining-tasks');
    section.setAttribute('aria-label', REMAINING_HEADING);
    section.append(element('h3', REMAINING_HEADING, 'task-part-heading'));
    const outcome = drawAutoAssignOutcome(mission);
    if (outcome !== undefined) {
      section.append(outcome);
    }
    const part = mission.tasks;
    if (part.state === 'failed') {
      section.append(drawNotice(part.notice));
    } else if (part.remaining.length === 0) {
      section.append(element('p', 'No task remains.'));
    } else {
      const assignments = mission.assignments;
      if (assignments?.state === 'failed') {
        const failure = element('div', undefined, 'notice assignment-failure');
        failure.append(element('p', ASSIGNMENT_FAILURE_LINE), element('pre', assignments.cause));
        section.append(failure);
      }
      const list = element('ol', undefined, 'task-list');
      part.remaining.forEach((task, index) => {
        const assigned = assignments?.state === 'read' ? assignments.tasks[index] : undefined;
        const below: HTMLElement[] = [];
        if (assignments?.state === 'read' && assigned !== undefined && assigned.title === task.title) {
          below.push(assignmentLine(assigned));
          const control = pickControl(mission.path, assigned, assignments, index);
          if (control !== undefined) {
            below.push(control);
          }
        }
        const thinking = thinkingButton(mission, task.title, `thinking-${index}`);
        if (thinking !== undefined) {
          below.push(thinking);
        }
        const flying = mission.inFlight;
        const inFlight = flying !== undefined && flying.title === task.title && isMoment(flying.started);
        const item = taskItem(task.title, task.brief, inFlight ? 'task in-flight' : 'task', 'task-brief', ...below);
        if (inFlight) {
          (item.children[0] as HTMLElement).append(liveTimer(flying.started));
          item.setAttribute('aria-current', 'step');
        }
        list.append(item);
      });
      section.append(list);
    }
    return section;
  }

  /**
   * A remaining task's assignment line: the harness, the model, and the effort that apply now, such
   * as `Claude Code · opus · high`, then the source that gave them, and for a pick made for an
   * earlier brief the mark saying so; or, for a task with nothing left to fall to, the word saying
   * it is unassigned with its note. Every value is drawn as text.
   */
  function assignmentLine(assigned: TaskAssignment): HTMLElement {
    const line = element('p', undefined, 'task-assignment');
    if (assigned.state === 'unassigned') {
      line.append(element('span', UNASSIGNED_WORD, 'assignment-unassigned'), element('span', UNASSIGNED_NOTE, 'assignment-source'));
      line.title = UNASSIGNED_HOVER;
      return line;
    }
    const { harness, model, effort, source } = assigned.assignment;
    const [label, hover] = ASSIGNMENT_SOURCES[source] ?? [source, ''];
    line.append(
      element('span', [HARNESS_NAMES[harness] ?? harness, model, effort].join(VALUE_SEPARATOR), 'assignment-values'),
      element('span', label, 'assignment-source'),
    );
    if (assigned.earlierBrief) {
      line.append(element('span', EARLIER_BRIEF_MARK, 'assignment-earlier'));
    }
    line.title = hover;
    return line;
  }

  /**
   * A remaining task's pick control, for the task `assigned` names on the mission at `mission`, the
   * `index`th of the list: the word Pick, then the harness, model, and effort dropdowns standing on
   * the values its assignment applies, or the default standing when it is unassigned, and, when the
   * task carries a pick, the Remove pick control, whose click posts the mission and the task's title.
   * None when the extension posts no offer, or no default for an unassigned task. Drawn enabled
   * whether or not a run is going, since neither starts one.
   */
  function pickControl(mission: string, assigned: TaskAssignment, part: Extract<AssignmentPart, { state: 'read' }>, index: number): HTMLElement | undefined {
    const offer = part.offer;
    const standing = assigned.state === 'assigned' ? assigned.assignment : part.defaultAssignment;
    if (!Array.isArray(offer) || standing === undefined) {
      return undefined;
    }
    const control = element('div', undefined, 'task-pick');
    control.append(element('span', PICK_LABEL, 'pick-label'));
    const lists = offer.find((each) => each.harness === standing.harness);
    for (const [kind, hover] of PICK_KINDS) {
      control.append(pickDropdown(mission, assigned.title, index, kind, hover, standing, offer, lists));
    }
    if (assigned.carriesPick === true) {
      const remove = button(REMOVE_PICK, 'control remove-pick', () => vscode.postMessage({ type: 'removePick', mission, title: assigned.title }));
      remove.title = REMOVE_PICK_HOVER;
      remove.dataset.focus = `remove-pick-${index}`;
      control.append(remove);
    }
    return control;
  }

  /**
   * The entries one of a pick control's dropdowns offers, each its value and its label: for the
   * harness, the enabled harnesses `offer` holds, in its order, by their names; for the model and the
   * effort, the list of that kind `lists`, the standing harness's, holds. The value `standing` holds
   * is offered too, first, when they lack it.
   */
  function pickEntries(kind: 'harness' | 'model' | 'effort', standing: Values, offer: PickOffer[], lists: PickOffer | undefined): [string, string][] {
    if (kind === 'harness') {
      const enabled = offer.map((each): [string, string] => [each.harness, HARNESS_NAMES[each.harness] ?? each.harness]);
      return enabled.some(([key]) => key === standing.harness) ? enabled : [[standing.harness, HARNESS_NAMES[standing.harness] ?? standing.harness], ...enabled];
    }
    const listed = (kind === 'model' ? lists?.models : lists?.efforts) ?? [];
    const current = standing[kind];
    return (listed.includes(current) ? listed : [current, ...listed]).map((value): [string, string] => [value, value]);
  }

  /**
   * One of a pick control's dropdowns, of `kind`, offering the entries `pickEntries` gives and
   * standing on the value `standing` holds; a pick of another posts the mission, the title, the kind,
   * and the value. The model and effort dropdowns are drawn disabled while `lists` is absent, the
   * harness standing not being enabled.
   */
  function pickDropdown(
    mission: string,
    title: string,
    index: number,
    kind: 'harness' | 'model' | 'effort',
    hover: string,
    standing: Values,
    offer: PickOffer[],
    lists: PickOffer | undefined,
  ): HTMLSelectElement {
    const entries = pickEntries(kind, standing, offer, lists);
    const current = standing[kind];
    const choice = element('select', undefined, `pick-${kind}`);
    choice.setAttribute('aria-label', `The ${kind} picked for ${title}`);
    choice.dataset.focus = `pick-${index}-${kind}`;
    choice.dataset.kind = kind;
    choice.disabled = kind !== 'harness' && lists === undefined;
    choice.title = choice.disabled ? PICK_DISABLED_HOVER : hover;
    for (const [value, text] of entries) {
      const option = element('option', text);
      option.value = value;
      option.selected = value === current;
      choice.append(option);
    }
    choice.addEventListener('change', () => {
      if (choice.value !== current && entries.some(([value]) => value === choice.value)) {
        vscode.postMessage({ type: 'pickTask', mission, title, kind, value: choice.value });
      }
    });
    return choice;
  }

  /**
   * The Tasks pane's second part: the completed tasks' heading with its control beside it and,
   * while they are shown, the completed tasks, the line saying none is completed, or the failure
   * line with the cause beneath it.
   */
  function drawCompletedTasks(mission: Mission): HTMLElement {
    const section = element('section', undefined, 'task-part completed-tasks');
    section.setAttribute('aria-label', COMPLETED_HEADING);
    const shown = completedShown;
    const head = element('div', undefined, 'task-part-head');
    const toggle = button(shown ? HIDE_COMPLETED : SHOW_COMPLETED, 'control completed-toggle', toggleCompleted);
    toggle.setAttribute('aria-expanded', String(shown));
    toggle.dataset.focus = 'completed-toggle';
    head.append(element('h3', COMPLETED_HEADING, 'task-part-heading'), toggle);
    section.append(head);
    if (shown) {
      const part = mission.completed ?? { state: 'read', tasks: [] };
      if (part.state === 'failed') {
        const failure = element('div', undefined, 'notice');
        failure.append(element('p', COMPLETED_FAILURE_LINE), element('pre', part.cause));
        section.append(failure);
      } else if (part.tasks.length === 0) {
        section.append(element('p', NO_COMPLETED_LINE));
      } else {
        const list = element('ol', undefined, 'task-list completed-list');
        part.tasks.forEach((task, index) => {
          const below = [commitLink(mission.path, task.hash)];
          const thinking = thinkingButton(mission, task.title, `completed-thinking-${index}`);
          if (thinking !== undefined) {
            below.push(thinking);
          }
          const item = taskItem(task.title, task.bar, 'task completed-task', 'task-bar', ...below);
          if (isMoment(task.duration)) {
            (item.children[0] as HTMLElement).append(element('span', shownDuration(task.duration), 'task-time'));
          }
          list.append(item);
        });
        section.append(list);
      }
    }
    return section;
  }

  /**
   * One task of the Tasks pane: its title as a heading, beneath it each of `below` in order, and
   * beneath them `text` drawn by the text renderer, none of it when `text` draws nothing.
   */
  function taskItem(title: string, text: string, className: string, textClass: string, ...below: HTMLElement[]): HTMLElement {
    const item = element('li', undefined, className);
    item.append(element('h4', title, 'task-title'), ...below);
    const blocks = renderText(text);
    if (blocks.length > 0) {
      const body = element('div', undefined, textClass);
      body.append(...blocks);
      item.append(body);
    }
    return item;
  }

  /**
   * The title of the task in flight of the mission's task run, as the extension posts it, while it
   * is among the mission's remaining tasks with a moment in form, the task whose row draws the live
   * timer; undefined otherwise.
   */
  function taskInFlight(mission: Mission): string | undefined {
    const flying = mission.inFlight;
    if (flying === undefined || !isMoment(flying.started) || mission.tasks.state !== 'read') {
      return undefined;
    }
    return mission.tasks.remaining.some((task) => task.title === flying.title) ? flying.title : undefined;
  }

  /** Whether `value` is a whole number of seconds not below zero, a time or a moment as the extension posts one. */
  function isMoment(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  }

  /** The whole seconds since the Unix epoch, by the page's clock. */
  function nowSeconds(): number {
    return Math.floor(Date.now() / 1000);
  }

  /**
   * The live timer of the task in flight, the run having reached it at `started`: the time since,
   * as `shownDuration` gives it, held among the page's timers so each tick of the interval
   * `keepTicking` stands sets it afresh.
   */
  function liveTimer(started: number, className = 'task-time task-timer'): HTMLElement {
    const node = element('span', shownDuration(nowSeconds() - started), className);
    node.setAttribute('aria-label', 'Time since the task run reached this task');
    timers.push({ node, started });
    return node;
  }

  /** Stands the interval ticking the live timers each second while the page as drawn holds one, and takes it away while it holds none. */
  function keepTicking(): void {
    if (timers.length > 0 && ticking === undefined) {
      ticking = window.setInterval(() => {
        const now = nowSeconds();
        for (const each of timers) {
          each.node.textContent = shownDuration(now - each.started);
        }
      }, 1000);
    } else if (timers.length === 0 && ticking !== undefined) {
      window.clearInterval(ticking);
      ticking = undefined;
    }
  }

  /**
   * A completed task's commit link, naming the commit's hash `hash`: a click posts the hash with the
   * mission at `mission` to the extension, which opens the commit in an editor tab of its own. It
   * stays enabled while a chain runs, since it starts nothing.
   */
  function commitLink(mission: string, hash: string): HTMLElement {
    const line = element('p', undefined, 'task-commit');
    const link = button(`${COMMIT_LINK_PREFIX}${hash}`, 'link commit-link', () => vscode.postMessage({ type: 'openCommit', mission, hash }));
    link.title = COMMIT_LINK_HOVER;
    line.append(link);
    return line;
  }

  /**
   * The Show thinking button of the task titled `title` on `mission`'s page, on a line of its own, when
   * the extension posts the title among those whose rows draw one, and none otherwise: a click posts
   * the mission and the title, and the extension opens that task's session in a window of its own.
   * It stays enabled while a run is going, since it starts nothing.
   */
  function thinkingButton(mission: Mission, title: string, focus: string): HTMLElement | undefined {
    if (!Array.isArray(mission.thinking) || !mission.thinking.includes(title)) {
      return undefined;
    }
    const line = element('p', undefined, 'task-thinking');
    const node = button(SHOW_THINKING, 'control see-thinking', () => vscode.postMessage({ type: 'seeThinking', mission: mission.path, title }));
    node.title = SHOW_THINKING_HOVER;
    node.dataset.focus = focus;
    line.append(node);
    return line;
  }

  /** Shows the completed tasks when they are hidden and hides them when they are shown, saving which. */
  function toggleCompleted(): void {
    completedShown = !completedShown;
    save();
    draw();
  }

  /**
   * The Actions list of the mission's page: the recipe buttons, drawn from the recipe list posted
   * with the mission, the shipped recipes first, then beneath them the rows of the mission-wide
   * actions, then the project's recipes and your own, each group under its heading. When the recipe
   * list could not be read, its notice stands in place of the recipes, the mission-wide rows beneath it.
   */
  function drawRecipes(mission: Mission, busy: boolean): HTMLElement {
    const view = element('section', undefined, 'recipes');
    view.append(element('h3', 'Actions'));
    const recipes = mission.recipes;
    if (recipes.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.setAttribute('role', 'alert');
      box.append(element('p', RECIPE_FAILURE_LINE), element('pre', recipes.cause));
      const list = element('div', undefined, 'recipe-list');
      list.append(...missionActionRows(mission, busy));
      view.append(box, list);
      return view;
    }
    const shipped = recipes.recipes.filter((recipe) => recipe.group !== 'own' && recipe.group !== 'project');
    const project = recipes.recipes.filter((recipe) => recipe.group === 'project');
    const own = recipes.recipes.filter((recipe) => recipe.group === 'own');
    const main = recipeList(mission, shipped, busy);
    main.append(...missionActionRows(mission, busy));
    view.append(main);
    if (project.length > 0) {
      view.append(element('h4', PROJECT_GROUP_HEADING), recipeList(mission, project, busy));
    }
    if (own.length > 0) {
      view.append(element('h4', OWN_GROUP_HEADING), recipeList(mission, own, busy));
    }
    return view;
  }

  /**
   * A recipe's button: its name, then the selected variant's name, exactly as the variant is named,
   * with both names in full and then the variant's lines as written in its hover text, followed, for
   * the variant that ends in the task run, by what follows them, or, for the task run, which runs no
   * line of its own, by what it starts in place of the lines. It is drawn primary when the extension marks it so, the one button
   * the step the diagram fills offers, and secondary otherwise, as every other push button is. While
   * `busy`, a run of the mission going, it is drawn disabled where its variant is a conversation.
   */
  function recipeButton(recipe: Extract<PageRecipe, { kind: 'runnable' | 'taskRun' }>, busy: boolean, onClick: () => void): HTMLButtonElement {
    const held = busy && recipe.kind === 'runnable' && recipe.conversation === true;
    const node = action('', recipe.primary === true ? 'recipe primary' : 'recipe', held, onClick);
    node.append(element('span', recipe.name, 'recipe-name'));
    appendVariantName(node, recipe.variants[recipe.selected]);
    if (recipe.kind === 'taskRun') {
      node.title = TASK_RUN_HOVER;
    } else {
      node.title = recipe.endsInTaskRun === true ? `${recipe.lines.join('\n')}\n${ENDS_IN_TASK_RUN_HOVER}` : recipe.lines.join('\n');
    }
    headHover(node, recipe.name, recipe.variants[recipe.selected]);
    return node;
  }

  /**
   * Puts the whole of a button's name `name` and of its selected variant's name, a line each, above
   * the hover text of a button under Actions, whose one width may cut either; the hover text stays
   * as it is while no variant is selected.
   */
  function headHover(node: HTMLElement, name: string, variant: PageVariantChoice | undefined): void {
    if (variant !== undefined) {
      node.title = `${name}\n${variant.name}\n${node.title}`;
    }
  }

  /**
   * Appends to a button the line of its selected variant `variant`: its name, exactly as the variant
   * is named, and, for a variant of the project's recipe file, the mark that it is the project's
   * after it; nothing while no variant is selected.
   */
  function appendVariantName(node: HTMLElement, variant: PageVariantChoice | undefined): void {
    if (variant === undefined) {
      return;
    }
    const line = element('span', undefined, 'recipe-variant-line');
    line.append(element('span', variant.name, 'recipe-variant-name'));
    if (variant.project) {
      line.append(element('span', PROJECT_VARIANT_MARK, 'recipe-variant-origin'));
    }
    node.append(line);
  }

  /**
   * The dropdown beside a recipe's entry, drawn as its arrow alone: one option per variant offered,
   * in order, marked as `variantOptions` marks it, standing on the selected one. Picking another posts it to the
   * extension, which remembers it for the recipe on this mission and posts the page again.
   */
  function variantDropdown(mission: Mission, recipe: PageRecipe): HTMLSelectElement {
    const choice = variantSelect(`The variant of ${recipe.name}`);
    choice.dataset.focus = `variant-${recipe.name}`;
    variantOptions(choice, recipe.variants, recipe.selected);
    choice.addEventListener('change', () => {
      const variant = recipe.variants[Number(choice.value)];
      if (variant !== undefined) {
        vscode.postMessage({ type: 'selectVariant', mission: mission.path, recipe: recipe.name, variant: variant.name });
      }
    });
    return choice;
  }

  /**
   * A variant dropdown, drawn by the stylesheet as its arrow alone, its selected variant's name kept
   * out of sight since the button beside it shows it; `label` names it for a screen reader and in
   * its hover text.
   */
  function variantSelect(label: string): HTMLSelectElement {
    const choice = element('select', undefined, 'recipe-variant');
    choice.setAttribute('aria-label', label);
    choice.title = label;
    return choice;
  }

  /**
   * Appends to `choice` one option per variant of `variants`, in order, each by its name, a variant
   * of the project's recipe file marked as the project's after it and the recipe's default marked as
   * the default last, the one at `selected` selected.
   */
  function variantOptions(choice: HTMLSelectElement, variants: PageVariantChoice[], selected: number): void {
    variants.forEach((variant, index) => {
      const marks = [...(variant.project ? [PROJECT_VARIANT_MARK] : []), ...(variant.isDefault ? [DEFAULT_VARIANT_MARK] : [])];
      const option = element('option', [variant.name, ...marks.map((mark) => `(${mark})`)].join(' '));
      option.value = String(index);
      option.selected = index === selected;
      choice.append(option);
    });
  }

  /**
   * One run of a mission page's recipe entries, in the order given, each on a row of its own: its
   * button with its variant dropdown and its settings jump beside it, then the recipe's one line of
   * description to their right, when it has one. An entry that cannot run draws no button, and so no
   * jump.
   */
  function recipeList(mission: Mission, entries: PageRecipe[], busy: boolean): HTMLElement {
    const list = element('div', undefined, 'recipe-list');
    for (const recipe of entries) {
      const row = element('div', undefined, 'recipe-row');
      const variant = recipe.variants[recipe.selected]?.name;
      const item = element('span', undefined, 'recipe-entry');
      if (recipe.kind === 'runnable' || recipe.kind === 'taskRun') {
        item.append(
          recipeButton(recipe, busy, () => vscode.postMessage({ type: 'runRecipe', mission: mission.path, recipe: recipe.name, variant })),
        );
      } else {
        const named = recipe.placeholders.map((placeholder) => `<${placeholder}>`).join(', ');
        const entry = element('span', `${recipe.name}: ${recipe.placeholders.length === 1 ? 'unknown placeholder' : 'unknown placeholders'} ${named} in ${recipe.file}`, 'recipe-unknown');
        entry.title = recipe.lines.join('\n');
        item.append(entry);
      }
      item.append(variantDropdown(mission, recipe));
      if (recipe.kind !== 'unknown') {
        item.append(settingsJump(mission.path, recipe.name, { recipe: recipe.name }, `settings-${recipe.name}`));
      }
      row.append(item);
      if (recipe.description !== undefined) {
        row.append(element('span', recipe.description, 'recipe-description'));
      }
      list.append(row);
    }
    return list;
  }

  /**
   * A pane header's text: its name with the pane's count, `Open questions (4)` counting the open
   * questions and `Tasks (3 remaining)` the remaining tasks, both drawn whichever pane is shown, or
   * its bare name while the document it counts could not be read.
   */
  function headerWithCount(mission: Mission, pane: MissionPane, header: string): string {
    if (pane === 'questions') {
      return mission.questions.state === 'read' ? `${header} (${mission.questions.questions.length})` : header;
    }
    return mission.tasks.state === 'read' ? `${header} (${mission.tasks.remaining.length} remaining)` : header;
  }

  /**
   * The two panes: one row of two headers of equal width, Open questions and Tasks, each carrying
   * its pane's count, and beneath them the selected pane's content alone. The headers stay enabled
   * while a chain runs.
   */
  function drawPanes(mission: Mission, busy: boolean): HTMLElement {
    const panes = element('section', undefined, 'panes');
    const shown = shownPane(mission);
    const headers = element('div', undefined, 'pane-tabs');
    headers.setAttribute('role', 'tablist');
    headers.setAttribute('aria-label', 'Mission documents');
    for (const [pane, header] of PANES) {
      const tab = button(headerWithCount(mission, pane, header), 'pane-tab', () => pick(pane));
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(pane === shown));
      tab.dataset.focus = `pane-${pane}`;
      headers.append(tab);
    }
    panes.append(headers, shown === 'tasks' ? drawTasks(mission) : drawQuestions(mission, busy));
    return panes;
  }

  function drawPage(mission: Mission): HTMLElement {
    const page = element('section', undefined, 'page');
    page.setAttribute('aria-label', mission.title);
    const busy = running.has(mission.path);
    const last = busy ? undefined : lastRuns.get(mission.path);
    page.append(drawIntroduction(mission), drawWorkflow(mission.step, mission.additionalRounds, busy), drawStatusArea(mission, busy, runs.get(mission.path), last));
    const stops = drawStops(mission.stops);
    if (stops !== undefined) {
      page.append(stops);
    }
    page.append(drawRecipes(mission, busy), drawPanes(mission, busy));
    return page;
  }

  /**
   * Redraws the window's page in place from the latest parse of its mission, laying the workflow
   * diagram out to the window's width and keeping the scroll position and the focus on the first,
   * previous, or next button or a pane header when it held it.
   */
  function draw(): void {
    if (drawn !== 'page' || shownMission === undefined) {
      return;
    }
    const scrolled = window.scrollY;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focus : undefined;
    card = undefined;
    diagram = undefined;
    questionArea = undefined;
    timers = [];
    root.replaceChildren(drawPage(shownMission));
    keepTicking();
    fitWorkflow();
    fitQuestion();
    window.scrollTo(0, scrolled);
    if (focused !== undefined) {
      const again = root.querySelector<HTMLButtonElement>(`[data-focus="${focused}"]`);
      if (again !== null && !again.disabled) {
        again.focus();
      }
    }
  }

  /** Draws, in place of the whole page, the failure line with the cause beneath it, and nothing else. */
  function drawFailure(cause: string): void {
    titleRow = undefined;
    markNode = undefined;
    diagram = undefined;
    card = undefined;
    questionArea = undefined;
    const failure = element('section', undefined, 'failure');
    failure.setAttribute('role', 'alert');
    failure.append(element('p', FAILURE_LINE), element('pre', cause));
    root.replaceChildren(failure);
    timers = [];
    keepTicking();
  }

  /** Draws, in place of the whole page, the one fixed notice that the window's mission is no longer live, and nothing else. */
  function drawNotLive(): void {
    titleRow = undefined;
    markNode = undefined;
    diagram = undefined;
    card = undefined;
    questionArea = undefined;
    const notice = element('section', undefined, 'not-live');
    notice.setAttribute('role', 'status');
    notice.append(element('p', NOT_LIVE_LINE));
    root.replaceChildren(notice);
    timers = [];
    keepTicking();
  }

  window.addEventListener('message', (event: MessageEvent<WindowMessage>) => {
    const message = event.data;
    if (message.type === 'page') {
      shownMission = message.mission;
      running = new Set(message.running ?? []);
      taskRuns = new Set(message.taskRuns ?? []);
      pausing = new Set(message.pausing ?? []);
      runs = new Map((message.runs ?? []).map((run) => [run.mission, run]));
      lastRuns = new Map((message.lastRuns ?? []).map((run) => [run.mission, run]));
      runThinking = message.runThinking;
      queued = message.queued;
      discord = message.discord;
      drawn = 'page';
      draw();
    } else if (message.type === 'liveFailure') {
      drawn = 'failure';
      drawFailure(message.cause);
    } else if (message.type === 'notLive') {
      drawn = 'notLive';
      drawNotLive();
    } else if (message.type === 'running') {
      running = new Set(message.missions);
      taskRuns = new Set(message.taskRuns ?? []);
      pausing = new Set(message.pausing ?? []);
      runs = new Map((message.runs ?? []).map((run) => [run.mission, run]));
      lastRuns = new Map((message.lastRuns ?? []).map((run) => [run.mission, run]));
      runThinking = message.runThinking;
      draw();
    } else if (message.type === 'discord') {
      discord = message.state;
      redrawDiscordMark();
    }
  });

  /** The left and right arrow keys move the shown page's question view while its pane is shown, except while typing or choosing. */
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))) {
      return;
    }
    if (shownQuestions() === undefined) {
      return;
    }
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  });

  /**
   * Every change of the window's width lays the workflow diagram out again, as a row or as a stack,
   * and sizes the question area again to the tallest question as drawn at the new width.
   */
  window.addEventListener('resize', () => {
    fitWorkflow();
    fitQuestion();
  });

  save();
  vscode.postMessage({ type: 'ready' });
})();
