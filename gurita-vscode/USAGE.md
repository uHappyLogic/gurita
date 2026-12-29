# Using Gurita for VS Code

This is the reference for the installed extension: its side-bar view, the mission windows, the idea
windows, the queue's canvas, the Settings window, the recipes, the runner, and sending an action to Claude
Desktop. The optional Discord bridge, which connects a project to a Discord server, is set up and
described under Discord in The Settings window. What the extension needs and
how to install it are in [`README.md`](README.md), the page the listings show.

## The side-bar view

The extension contributes an activity-bar entry, **Gurita**, its icon three octopus arms,
holding one side-bar view, **Missions**: a native tree of rows, the one starting row,
**New idea**, standing above one row per live mission, in the
order `missions.py live` prints them, and beneath them all the two rows with child rows: **Ideas**,
which lists the project's ideas but those already handed over to a live mission (see The Ideas row
below), and under it **Finished missions**, which expands to the missions already finished (see The
Finished missions row below). While the
Gurita plugin is missing or outdated on a harness you use, a plugin notice row stands above them
all (see The plugin notice row below), and while the project has not been bootstrapped for the
mission workflow, a bootstrap offer row stands above the starting row (see The
bootstrap offer row below).

The view's title bar carries **Refresh** as an icon action. It runs the command
**Gurita: Refresh Missions** (`gurita.refreshMissions`), which the Command Palette also offers:
it re-reads the live missions, every mission's documents, the project's ideas, and the recipes, and redraws the tree
and every open window from that fresh read, the Settings window included, in every state of the
view. Beside it stands **Settings**, a gear icon action that opens the Settings window (see The
Settings window below), or brings it forward when it is already open; the Command Palette offers its
command too, as **Gurita: Settings** (`gurita.openSettings`), which does the same. After it stands
**Queue**, a numbered-list icon action that opens the queue's one window, or brings it forward (see The
queue's canvas below); the
Command Palette offers its command too, as **Gurita: Queue** (`gurita.openQueue`).

### The plugin notice row

Showing the view for the first time in a session also starts the harness check (see The harness
check below) in the background, unless opening the Settings window has already started it. Its
result is kept for the rest of the session: **Refresh** and every re-read leave it as it stands,
and only **Check again** in the Settings window and the end of an install or update run run it
afresh.

While at least one harness counts, the tree holds a plugin notice row at its very top, above
**New idea**. A harness counts when it is enabled under **Harnesses**
in the Settings window, its CLI is found, and its plugin check or version check fails: the Gurita
plugin is not installed, the harness's plugin listing could not be read, the copy is installed but
disabled, or the installed copy is older than the packaged version. A harness you disabled in the
Settings window, and one whose CLI is not found, never counts, nor does Claude Desktop, whose one
check is whether the application is installed. A check that could not be run at
all also makes the row stand.

- The row's label is `Gurita plugin missing or outdated`, and its icon is a warning.
- Its hover text names each harness that counts and why, for example `Claude Code: the Gurita
  plugin is not installed`, or, when the check could not be run, the check's cause.
- A click on the row opens the Settings window, or brings it forward when it is already open,
  where the plugin is installed or updated.

The row goes as soon as no harness counts any more: once a check run afresh passes, or once the
harnesses that counted are disabled in the Settings window. While a check run afresh is going the
row stands on the last result. The notice is the row alone: the view's message keeps only the
two lines described under The mission rows below, and no notification is shown.

### The bootstrap offer row

While neither `CLAUDE.md` nor `AGENTS.md` at the project root holds a `## Mission Workflow`
heading, the section `init-mission-base-workflow` writes, the tree offers the workflow bootstrap as
a row, **Bootstrap the workflow**, at its top: above **New idea**, and
beneath the plugin notice row while that stands. Both files are read, whatever harnesses are
enabled in the Settings window, since `CLAUDE.md` is the context file of Claude Code and
`AGENTS.md` that of Antigravity and Codex; a file that is absent holds no heading, and the heading
counts only as a line of its own, so the older `## Milestone Workflow` section an earlier copy of
the plugin wrote leaves the row standing. The row needs a project root, so it stands only once the
live missions have been read.

- The row is drawn as the starting row is (see The New idea row
  below): its description shows the model and effort of the variant remembered for its recipe,
  for example `sonnet · medium` for the shipped one, and its hover text says why the row stands,
  then names the recipe, as `Action: init-mission-base-workflow`, and the variant, then the
  variant's harness, model, and effort in full, as `Claude Code · sonnet · medium`, with its
  lines beneath them.
- A click on the row runs that variant of the shipped button recipe named by its skill,
  `init-mission-base-workflow`, whose one line is
  `claude -p "/gurita:init-mission-base-workflow" --dangerously-skip-permissions --model "sonnet" --effort medium;`.
  The skill takes no argument, so nothing is asked for: the run starts at once at the project
  root and belongs to no mission.
- The same **Choose Variant** action as on the row below, inline and in the row's context
  menu, changes the variant remembered for the recipe once per project.

The offer is gone once either file holds the heading: the bootstrap's commit, the run's end, and
**Refresh** each redraw the tree, which reads both files afresh. Its command
(`gurita.bootstrapWorkflow`) is hidden from the Command Palette.

### The New idea row

**New idea** runs the `discuss-new-mission-idea` recipe. Every mission starts from an idea, kept in a directory
of its own holding an `idea.md`. A **New idea** run opens one from the description you type: it
writes and commits `ideas/<slug>/idea.md`, holds a conversation about what you want done, writes
what it settles into that document, and ends on the idea's path. It defines no mission and never
asks to. A headless variant of the recipe ends once the idea is committed and reported.
It is the one starting row: no row defines a mission. A mission is created only from a listed idea, one
that a **New idea** run left or one you wrote by hand under `ideas/` with its goal under `## Goal`, by
the promotion on that idea's row (see The Ideas row below) or in its window (see The idea windows
below). There you type nothing: the promotion takes the idea's path from where you click and works out
the mission's scope, the directory holding the core of its work, itself. The row stands at the top of
the tree in every state of the view: before the first read
settles, with no mission live, while the live missions cannot be read, and above the mission rows.

- The row's label is its control's name.
- Its description shows the model and effort of the variant remembered for its recipe, read from
  that variant's lines, for example `fable · xhigh` for the shipped
  `discuss-new-mission-idea`. The harness is left out, so that the description fits a side bar of
  normal width. A variant whose lines carry different values names each once, separated by commas, a value no line carries is left out (a Codex line
  written without its effort override has no effort), and a variant whose lines carry neither a
  model nor an effort is described by its name.
- Its hover text names the recipe, as `Action: <name>`, and the variant, then the variant's
  harness, model, and effort in full on one line, for example `Claude Code · fable · xhigh`,
  with the variant's lines as written beneath it. A variant whose lines carry none of the three
  has no such line.
- A click on the row runs that variant: it asks for the idea, what you want done, in
  the input panel, and the run then starts at the project root. It belongs to no mission and no idea.
  **Cancel** or closing the panel's tab starts nothing.
- The Command Palette offers the row's command at all times as **Gurita: New idea**
  (`gurita.newMission`), which does what a click on the row does, whether or not the side-bar view
  is shown.
- With no folder open there is no project to keep an idea in, so the click and the Command Palette's
  command alike ask for nothing and show one error notification, `New idea was not started: no folder
  is open in this window, so there is no project to keep the idea in.` While the ideas or the live
  missions cannot be read, **New idea** runs as usual.
- The new idea's window opens by itself, without taking the keyboard focus, so the cursor stays in
  the terminal where the conversation runs. The run notes the ideas it finds when it starts, and the
  window opens on the first re-read, made while the run's terminal is still open, that lists an idea
  beyond them: the one the file watcher makes as the idea's `idea.md` appears. One run opens one
  idea's window, once: closed, it is not opened again by a later re-read. A run that opened no idea
  opens nothing, and so does a re-read that fails; a re-read still under way when the terminal closes
  counts as made while it was open, so the re-read that replaces it opens the window.
- An idea made any other way, by hand, in a terminal outside the extension, or arriving with a pull or
  a branch switch, gets its row alone, and a click on that row opens its window.
- A **New idea** run defines no mission of its own, but should you promote an idea yourself in its
  conversation, the new mission's window opens by itself as it does for a promotion (see An idea's
  runs below).
- An inline icon action on the row, **Choose Variant**, also offered in the row's context menu,
  opens a QuickPick of the recipe's variants, each by its name with its harness, model, and effort
  beside it in full, as the hover text names them, and the one selected marked. Picking one changes the remembered selection, kept once
  per project as a map from recipe name to variant name, and starts no run; dismissing the
  QuickPick changes nothing. The row shows the pick at once.
- The QuickPick offers only the variants the row can run, so a variant holding a placeholder the
  row has no value for, one of no line, and one with a line on a disabled
  harness are left out. A row whose every variant is left out reads `no variant enabled`,
  and one whose recipe cannot be read or run reads `cannot run`, each with the cause in its hover
  text and told in an error notification on a click or on the action.

The command behind the action (`gurita.pickStartingVariant`, which the bootstrap offer row also
offers) is hidden from the Command Palette.

### The mission rows

- The row's label is the mission's title.
- Its description is the next workflow step's short name followed by the counts of its open
  questions and its remaining tasks, each count with one letter, `Q` for questions and `T` for
  tasks, in a compact form such as `Derive · 3 Q · 2 T`, short enough to fit a side bar of
  normal width, and, while actions of the mission wait in the queue, by their count, as in
  `Derive · 3 Q · 2 T · 2 queued`, those not started yet counted too and a condition not. While at least one
  open question is marked as a one-way door, the number of marked ones follows the count of open
  questions with the letter `D`, as in `Derive · 3 Q · 1 D · 2 T`; with none marked nothing stands
  there. The step is one of **First review round**, **Additional review round**,
  **Derive tasks**, **Execute tasks**, and **Finish**, shown as `Review`, `Review 2+`, `Derive`,
  `Execute`, and `Finish`, and chosen as a mission window's workflow diagram chooses its
  filled block: while a run the extension started for the mission goes, the step the running
  recipe's `Stage:` line declares, such as **Additional review round** throughout a run of
  `Approve picks and review again`, and from the run's end the step its documents and review
  commits choose.
- Its icon spins while a run started for the mission is going, until the run ends at its end
  file, or its terminal closes should that come first (see When a run ends below). While the
  mission waits on you, the icon is a bell with a dot (`bell-dot`), and
  otherwise, the mission merely idle, it is the mission's own icon, steady (see Each mission's and
  idea's icon below). All three are drawn in the mission's colour (see Each mission's and idea's
  colour below).
- For as long as the mission is held in the queue, it waits on you, whether or not a
  run of it goes and also after a stopped run's terminal was closed, and the hover text names each action
  that holds it and the cause (see What holds an action back below).
- Beside that, while a run of it goes, a mission waits on you only for a task: from the moment the task run
  reopens a stopped task's session for you until that task ends, the bell stands in place of the
  spinning icon (see A task that waits for you below).
- With no run going and nothing holding it in the queue, a mission waits on you in exactly two states. One is recommendations standing to be approved:
  every open question carries a pick, so the step is **Derive tasks** with questions still open.
  The other is a run that stopped, from the moment it stops, at its end file, until its terminal
  is closed, by the keypress the runner waits for or by you closing it; this is held only in the
  extension's memory beside the run's terminal, so it ends with the terminal and never outlives a
  restart of the editor. A run that finished leaves its mission idle, even while its terminal
  waits for a keypress. Every other state is merely idle: questions lacking alternatives or a
  pick (a newly defined mission awaiting its first review included), tasks derived and not yet
  run, a defined mission ready to derive tasks with no question open, and a mission ready to
  finish. A mission no run can start for until you act on it is idle too, its picks standing or
  not: one whose `requirements.md`, `open_questions.xml`, or `TASKS_TODO.md` does not read,
  shown by the row's `?` placeholders, and one whose `requirements.md` or `open_questions.xml`
  holds an uncommitted change, shown by the page's notice.
- The view carries a badge counting the missions and the ideas that wait on you (see The Ideas row
  below for when an idea does), on its title and on the activity-bar icon, its hover text such as
  `2 missions wait on you` or `1 mission and 1 idea wait on you`; with none waiting it carries no
  badge.
- Its hover text spells out all five facts in full beside the mission's path: the title, the
  next step under its full name, the number of open questions, the number of remaining tasks,
  and whether a run is going. While at least one open question is marked, a line beneath the number
  of open questions gives the number of marked ones, such as `One-way doors: 1`. Then comes what holds the mission in the queue while anything does, and, while any wait, the mission's queued actions in their order. Beneath the path, on a line of its own, it names the directory the
  mission holds, the parent of the mission's path, the same statement the mission page shows
  beneath its title (see The mission windows below): `Holds gurita-vscode/` for a started
  mission, `Will hold gurita-vscode/ once started` for one only defined, and `the project root`
  in place of the directory for a mission standing at the top of the project. The row's label
  and description do not show it.
- Each step or count that could not be read is replaced, on its own, by `?` in its slot, for
  example `? · ? Q · 2 T` when `open_questions.xml` is missing, and the facts that
  did read are drawn as usual, so a failed read never shows as a zero count. The hover text then
  names the cause of each: the file that is missing or does not parse, with its path, or for the
  step a failed git read of the mission's `Requirements-review:` commits. The row gets no
  warning icon or colour.

A click on a mission row does nothing beyond opening that mission's own window in the editor area
(see The mission windows below), or bringing it forward when it is already open. The command
behind the click (`gurita.openMission`) is also offered by the Command Palette as
**Gurita: Open Mission…**, which lists the live missions in a QuickPick, each by its title and
path, and opens the picked one's window (see The mission windows below).

A mission row's context menu, opened by right-clicking it, offers four entries:

- **Open requirements.md** and **Open TASKS_TODO.md** open that file of the mission in an
  editor. A file that cannot be opened, such as one that is missing, opens nothing and is told in
  an error notification naming its path.
- **Reveal in Explorer View** selects the mission's directory in the Explorer.
- **Copy Mission Path** puts the mission's path on the clipboard exactly as `missions.py live`
  prints it, trailing slash included, for example `gurita-vscode/mission_ui-improvements/`, the
  form a skill's `--mission` takes.

Their commands (`gurita.openMissionRequirements`, `gurita.openMissionTasks`,
`gurita.revealMission`, and `gurita.copyMissionPath`) are hidden from the Command Palette, and the
**New idea** row does not offer them.

Showing the view for
the first time starts the
extension's read of the live missions, as running a Gurita command does, and the tree is
redrawn on every re-read (after each burst of file events, each refresh, and each run's end)
and at every run's start and end. Until the first read settles, and while the live missions
cannot be read, the tree holds no mission row.

When the view has no mission row to draw it says why in its own message, above the
**New idea** row, with no placeholder row:
with no mission live the message is `No mission is live.`, and while the live missions cannot be
read it is `The live missions could not be read.` followed by the cause as the read gave it. A read
that lists missions clears the message, and the view's other contents stay as they are in every
state.

### The Ideas row

Beneath the mission rows and above **Finished missions** stands the **Ideas** row, expanded by
default, its children one row per idea of the project, in the order of their directories' names. The
ideas are exactly the directories directly under `ideas/` at the top of the git work tree that hold an
`idea.md` (see What is read of an idea below), and each has a row but one handed over to a mission
that is live, as the first point below says. The row stands whenever the live missions have been
read, with no mission live too, and not while they cannot be read.

- An idea promoted to a mission leaves the list while the mission its handover mark names is live,
  that mission's own row standing for it and **Open idea** on that mission's page opening the idea's
  window. Its row stays, with its icon and its place in the view's
  badge, until the promotion's run has ended and, where the run stopped, its terminal is closed. An
  idea whose mark names a path with no live mission there, or names no path, stays listed.
- An idea's row is labelled with the idea's title, or its path where its `idea.md` opens with none.
- Its description tells the idea's state: `No review recorded` while git holds no `Idea-review:`
  commit naming the idea, whatever questions stand in it; the count of its open questions, such as
  `3 Q`, once it was reviewed and while any stand; `Reviewed` once it was reviewed and none stands;
  and `Handed over` on an idea promoted to a mission, for as long as its row stays. While actions on
  the idea wait in the queue their count follows, such as `Reviewed · 2 queued`. Whether the idea
  changed after its last review is not told.
- Its icon spins while a run started on the idea goes, and is a bell with a dot (`bell-dot`) while
  the idea waits on you: a run of it stopped, none is going, and the stopped run's terminal is still
  open (see An idea's runs below), or it is held in the queue, whether or not a run goes (see What holds an
  action back below). Otherwise it is the idea's own icon, steady, however many open
  questions stand (see Each mission's and idea's icon below). All three are drawn in the idea's colour
  (see Each mission's and idea's colour below). An idea that waits counts in the view's badge.
- Its hover text gives the title, the path, the state in words, the number of open questions, and
  whether a run is going, then what holds the idea in the queue while anything does, and, while any wait, the idea's queued actions in their order. For an idea with no review recorded it adds that a review pass that found
  nothing to raise or list leaves no record.
- What could not be read shows as `?` in its own slot, with the cause in the hover text. Open
  questions that depart from the form read `? · ? Q` on a reviewed idea, whose state rests on them,
  and `No review recorded · ? Q` or `Handed over · ? Q` on one whose state does not; a failed git read
  of the `Idea-review:` commits leaves `?` for the state. A goal or a list of decisions that does not
  read changes nothing on the row, which shows neither.
- While the idea is not handed over, its row offers the promotion to a mission as two inline icon
  actions, shown as you point at the row and offered in its context menu too. **Promote to Mission**
  runs the `promote-mission-idea-to-delivery` recipe on the idea at once, asking nothing, or, while a
  run of the idea goes, queues it directly behind that run (see Actions the queue places itself below). **Choose
  Promotion Variant** opens a QuickPick of that recipe's variants, as **Choose Variant** does on the
  **New idea** row, and starts no run; the pick is remembered once per project, so every
  idea's row and window stands on it. The row's hover text names the variant a click runs, such as
  `Promote to mission: sonnet medium (Claude Code · sonnet · medium)`, or why none runs, and beneath it, only
  while open questions stand, how many there are and that a promotion leaves them unanswered, such as
  `3 open questions stand: a promotion leaves them unanswered.` A handed-over idea's row offers neither.
- With no idea to list, `ideas/` holding none or only ones left out as above, the row holds one line,
  `No idea waits for promotion.`, and while `ideas/` cannot be read `The ideas could not be read.`,
  with the cause as its hover text.

The list is redrawn on every re-read and at every run's start and end, as the mission rows are. A
click on an idea's row opens that idea's own window (see The idea windows below), and so does picking
the idea from the Command Palette's **Gurita: Open Idea…**, which lists the ideas that have a row here.

The context menu of an idea's row, opened by right-clicking it, offers three entries on every idea,
beneath the two promotion actions where the row has them; on a handed-over idea's row they are the
whole menu:

- **Open idea.md** opens the idea's document in an editor. One that cannot be opened, such as one that
  is missing, opens nothing and is told in an error notification naming its path.
- **Reveal in Explorer View** selects the idea's directory in the Explorer.
- **Copy Idea Path** puts the idea's path on the clipboard, trailing slash included, for example
  `ideas/user-guide/`, the form an idea skill's `--idea` takes.

The commands behind the promotion actions and these entries (`gurita.promoteIdea`,
`gurita.pickPromotionVariant`, `gurita.openIdeaDocument`, `gurita.revealIdea`, and
`gurita.copyIdeaPath`) are hidden from the Command Palette.

### Each mission's and idea's colour

Every live mission and every idea is given a colour of its own by the extension, with nothing to
pick or set. The colours are six of the active theme's terminal colours, taken in this order: red,
green, yellow, blue, magenta, and cyan (`terminal.ansiRed`, `terminal.ansiGreen`,
`terminal.ansiYellow`, `terminal.ansiBlue`, `terminal.ansiMagenta`, and `terminal.ansiCyan`). The
theme decides how each of them looks, light, dark, and high-contrast alike; the extension adds no
colour to the theme and holds none of its own.

In the side bar the colour tints the icon of the mission's or the idea's row in every state: its own
icon (see Each mission's and idea's icon below) while idle, the spinning icon while a run goes, and the
bell with a dot while it waits on you. The other rows' icons stay uncoloured.

In the editor area the same colour tints the icon on the tab of the mission's or the idea's window:
its own icon, kept whatever the state of the run. It needs an editor built on VS Code
1.108.0 or later: one below 1.108, which the extension still runs on from 1.107.0, draws the tab with
no icon and therefore no colour. A window that stays open after its mission or idea is gone keeps its
tab's icon and colour until you close it. The tab of every thinking window (see Showing a task's thinking below)
takes the colour of the mission or the idea its session belongs to in the same way, on an eye, an icon
of its own that tells it from every mission's and idea's window.

In the terminal panel every run's terminal carries the icon of what it runs for in that one's colour:
the mission's own icon for a mission's run and the idea's own for an idea's run, its promotion to a
mission included. The terminal of a run that belongs to neither, such as one opening a new idea, keeps the
editor's default terminal icon. A terminal keeps the icon and colour it was created with.

- A mission or an idea gets its colour when the extension first reads it: the first of the six that
  no other live mission or idea carries. Where several are first read at once, the missions are given
  theirs first, in the order the view lists them, and then the ideas.
- Once all six are taken, a colour already carried is given again, always one the fewest carry, so
  none is carried by many more than the others. Nothing goes without a colour, and nothing more tells
  two carriers of one colour apart.
- The colour stays the same through every re-read, a window reload, and other missions and ideas
  coming and going.
- A mission promoted from an idea takes that idea's colour, told by the handover mark in the idea's
  `idea.md` that names the mission's path. The handed-over idea keeps it too, and the two count as
  one carrier.
- Once a mission or an idea no longer stands, its colour is forgotten and free to be given again. A
  read of the live missions or of `ideas/` that fails forgets nothing.

The colours are kept per project on your machine, in VS Code's storage for the open workspace (the
extension's `workspaceState`), by the mission's or the idea's path. Nothing is written into the
project's files, so the same mission may carry another colour on another machine.

### Each mission's and idea's icon

Every live mission and every idea is also handed an icon of its own, whether or not its window is
open, with nothing to pick or set. It tells which piece of work it is at each of the places the colour
tints: on its row in the side bar while idle, the spinning icon and the bell with a dot still taking
its place while a run goes and while it waits on you, on its window's tab, and on its runs' terminals.
While none is kept for it yet, as on a window that comes back before the first read that hands one out,
a mission shows an uncoloured rocket and an idea an uncoloured light bulb.

The icons are a fixed list of 44 of VS Code's built-in icons (codicons), each picturing a thing and
told from the others by its outline, handed out in this order: `flame`, `beaker`, `squirrel`, `piano`,
`key`, `telescope`, `coffee`, `ruby`, `magnet`, `snake`, `globe`, `plug`, `gift`, `robot`, `paintcan`,
`game`, `music`, `heart`, `home`, `compass`, `jersey`, `cloud`, `bug`, `mortar-board`, `zap`, `law`,
`map`, `radio-tower`, `megaphone`, `device-camera`, `briefcase`, `mic`, `watch`, `wand`, `location`,
`symbol-color`, `chip`, `milestone`, `database`, `vr`, `wrench`, `eraser`, `attach`, and `keyboard`.
None of them is an icon the extension draws with a meaning of its own, such as the bell with a dot,
nor an arrow, a state mark, or a logo, and VS Code 1.107.0, the oldest the extension runs on, has
them all.

- A mission or an idea gets its icon when the extension first reads it: the first of the list that no
  other live mission or idea of the project carries, so no two carry the same one. Where several are
  first read at once, the missions are given theirs first, in the order the view lists them, and then
  the ideas.
- Once every icon of the list is carried, a late mission or idea is handed the one the fewest carry,
  the first of those in the list's order. It keeps that icon for as long as it stands, even after
  another frees up, and only the titles tell the two that share it apart.
- The icon stays the same through every re-read, a window reload, and other missions and ideas coming
  and going.
- A mission promoted from an idea takes that idea's icon, told by the handover mark as for the colour.
  The handed-over idea keeps it too, and the two count as one carrier, so the row, the tab, and the
  terminals look the same before and after the promotion.
- Once a mission or an idea no longer stands, its icon is free to be handed out again. A read of the
  live missions or of `ideas/` that fails frees nothing.

The icon and the colour are handed out side by side, neither choosing the other, and the icons are
kept where the colours are, by path, with nothing written into the project's files.

### The Finished missions row

Beneath the **Ideas** row stands one more row, **Finished missions**, collapsed by default, which
expands to every mission the project's record holds as finished: each mission whose directory a
`Mission-finish:` commit removed. The list is read with the bundled missions tool's `missions .`,
with no `--last`, keeping every `finished` line, newest first as the tool sorts them; no count, no
setting, and no further row limits it, so a long-lived project lists all its finished missions. The
row stands whenever the live missions have been read, with no mission live too, and not while
they cannot be read, since the read needs the project root. The list is read afresh each time you
expand the row and at every redraw of the tree while it stays expanded, so a mission finished
while the view is open appears there once its finish commit lands, as its mission row leaves the
list above.

- Each finished mission's row is labelled with the mission's title, the first line of its finish
  commit's body (its path when that body names none), and described by the date it was finished,
  with its title, path, and finish date as its hover text.
- With no mission finished the row expands to one line, `No mission is finished.`, and while the
  finished missions cannot be read to `The finished missions could not be read.`, with the tool's
  error line as its hover text (a repository with no commit yet gives the tool no log to read).

A click on a finished mission's row opens that mission's own window in the editor area, titled
with its title and carrying the archive codicon, or brings it forward when it is already open; the
command behind the click (`gurita.openFinishedMission`) is hidden from the Command Palette. The
window shows the mission's title, its path, and the date it was finished, then, under **Summary**,
the summary its finish commit carries, read with the missions tool's `summary <path>` and drawn by
the text renderer the mission windows use, so its `- ` bullets show as a bulleted list and text
between backticks as code. Under **Completed tasks** it lists the mission's completed tasks, read
with `tasks <path> --with-body --with-trailers`, newest first, each drawn as a mission window's
Tasks pane draws one: its title, with the time the task took beside it when its commit carries a
`Gurita-Duration:` trailer and none otherwise, beneath it the **Open commit** link with the commit's abbreviated hash, which
opens that commit as a read-only text document in an editor tab of its own, and beneath that its
verified bar. They are shown at once, behind no button. A summary or task list that cannot be
read shows its own failure line with the tool's error line beneath it, and a mission with no
completed task shows `No task is completed.` Both are read each time the window's page loads. The
window is not restored after a restart or a window reload; open it again from its row.

The window is a read-only view: it carries no action. The project's principle store is trained
from the Settings window alone.

## The mission windows

A click on a mission's row in the side-bar view opens that mission's own window in the editor
area, titled with the mission's title, or brings it forward when it is already open, so a mission
never has two windows. Several missions' windows stand open at once, each showing that one
mission's page with no tab row, and you close one as you close any editor tab. Each window's
editor tab shows the mission's title alone, with no word such as the `Idea:` of an idea window's tab in front, and the mission's own icon in its colour, whatever
the state of its run (on an editor built on VS Code 1.108.0 or later; on an older one the tab draws
no icon and therefore no colour; see Each mission's and idea's colour and Each mission's and idea's
icon above); while another live mission
carries the same title, each of those tabs adds its mission's scope after a dash, such as
`Shared title — lib`, and the tabs are re-titled on every re-read. Beside the
side-bar view, the Command Palette's **Gurita: Open Mission…** (`gurita.openMission`) opens a
window too: it waits for the read of the live missions to settle, starting it when nothing has,
lists the live missions in a QuickPick in the order `missions.py live` prints them, each labelled
with its title and described by its path, and opens the picked one's window, or brings it forward
when it is already open; dismissing the QuickPick opens nothing, and with no mission live, or
while the live missions cannot be read, it opens no QuickPick and says so in a notification. There
is no other entry point: there is no status bar item or keybinding, and the one mission window that
opens by itself is that of a mission made by a promotion started by hand from an idea's row or window, or in a
**New idea** run's conversation, on the first full re-read that lists it while that run's terminal is
open (see An idea's runs below); a mission made any other way gets its row through the next re-read and
its window with a click on that row. The windows survive a
restart or a window reload: every mission window that was open comes back in the editor group
and tab position it held, its page redrawn from a fresh read of the live missions as you left it,
its goal and its completed tasks shown or hidden, its selected pane, and its question view's place, and a window that comes back for a mission whose window is
already open, or whose saved state cannot be read, is closed.
**Gurita: Refresh Missions** (`gurita.refreshMissions`) and the side-bar view's **Refresh**
title-bar action re-read everything and redraw every open window; of the extension's own
commands the Command Palette offers that refresh command, **Gurita: Open Mission…**,
**Gurita: Open Idea…**, **Gurita: New idea**, **Gurita: Settings**, and **Gurita: Queue**, each at all times, and no other.

The project root is the top level of the git work tree holding the first workspace folder;
every other folder is ignored. The extension reads the live missions that `missions.py live`
prints from that root once for the whole session, and every open window draws its mission from
that one read. A mission's window holds no **Refresh** or **New idea**
control: those belong to the side-bar view (see The side-bar view above). Its editor title bar
carries **Settings**, a gear icon action that opens the Settings window, or brings it forward,
exactly as the side-bar view's gear does (see The Settings window below), and beside it **Queue**,
which opens the queue's window (see The queue's canvas below), as the side-bar view's title bar does; both stand there in
every state of the window, on the mission's page, the failure state, and the notice alike. The
page itself draws no control opening the window as a whole, only a small gear beside each button
that runs a recipe, opening it where that button's action is set (see The gear beside a button
below). Its page opens on an introduction, then holds the
workflow diagram under a heading of its own, **Workflow**, marking where it starts, the recipe
buttons of the recipes that fit the step its diagram fills, each on a row of its own with a dropdown of its variants beside it
and the recipe's one line of description to its right (see The recipes a page lists), beneath the shipped recipes' rows the four mission-wide actions, each on a row of its own in the same design, its button, its dropdown where it has one, and its note to its right: **Pause execution**, which has no dropdown (see Pausing the task run below), **New task** and **Ask in mission context**, each
with its dropdown, and **Auto-assign**, which has none (see Auto-assign below), then the project's and your own recipes under their headings, and directly beneath the **Actions** list two panes behind one row of two headers, **Open questions**, holding the question view
parsed from `open_questions.xml`, and **Tasks**, holding the mission's tasks. The pane opens on
one line summing the mission's progress, such as `3 of 11 done · 1h 42m 0s spent · 1 untimed`:
the completed tasks counted against the completed and the remaining together, then the times of
the completed tasks whose commits record one (see Each task's time below) added up in the task
run's form, then how many completed tasks that sum leaves out. When every completed task is
timed, the untimed count is dropped, as in `2 of 3 done · 13m 8s spent`; when none is timed, or
none is completed, both the time and the count are dropped and the line reads `3 of 11 done`. The
line follows every read of the mission's facts, and it is not drawn while the task list or the
completed tasks could not be read. Beneath it the tasks stand in two parts, each
under a heading of its own. The first, **Remaining tasks**, holds the remaining
tasks of `TASKS_TODO.md` in the list's order, each task's `##` heading with its brief, the
section's text down to its `---` separator, beneath it, drawn by the text renderer the goal uses,
described below, and between the two one line naming the harness, the model, and the effort the
task runs under with the source that gave them, with the task's pick control beneath it (see The
remaining tasks' assignments and Picking a task's assignment below; a task whose brief is empty
shows its heading, that line, and its pick control alone). While the mission's task run goes, the
task in flight, the one its session file last reported (see Each task's session below), shows a
live timer beside its title, such as `12m 34s`, ticking each second from the moment the run
reached the task, that entry's `started`, and its whole row is highlighted, set off by a coloured
bar down its left edge on a tinted background; both are held in memory only while the run goes,
never stored, and are gone once the run ends (see When a run ends below), and every other
remaining task shows neither.
Beneath it, **Completed
tasks** holds the mission's completed tasks behind one **Show completed tasks** button beside its
heading, hidden by default, which shows them and turns into **Hide completed tasks**, which hides
them again. They are read with the bundled missions tool's `tasks <path> --with-body
--with-trailers`, one per `Task-completion:` commit that changed the mission's directory, newest
first as the tool prints them, each its title, the task's `##` heading as the commit's subject
carries it, with its verified bar, the commit's body, beneath it, drawn by the same text renderer,
so the bar's `- ` bullets show as a bulleted list (a commit with no body shows its title alone).
Beside the title stands the time the task took, in the task run's form (`34s`, `12m 34s`,
`1h 2m 3s`), read from the commit's `Gurita-Duration:` trailer (see Each task's time below); the
commit's closing paragraph of trailers is kept out of the bar, which is drawn exactly as without
it, and a commit carrying no `Gurita-Duration:`, such as one made outside the task run, shows no
time. Between the title
and the bar stands a link to the task's commit, **Open commit** followed by its abbreviated hash,
which opens that commit inside VS Code as one read-only text document in an editor tab of its own:
the extension serves it through a content provider of its own `gurita-commit` scheme, whose content
is `git show <hash>` run from the project root, and opens it with the diff language, so the tab
holds the commit's subject, the verified bar as its body, and the whole patch, the task's brief
among the removed lines of `TASKS_TODO.md`. No remote host is involved and no other extension is
called, and a commit git cannot read shows "The commit could not be read." with git's message
beneath it. No task completed
yet shows "No task is completed.", and a read that fails shows "The completed tasks could not be
read." with the tool's error line beneath it. They are read again with the mission's other facts,
so a task completed while the window is open appears once its commit lands. A remaining or a
completed task whose session the extension remembers also carries a **Show thinking**
button, which opens that session in a window of its own (see Showing a task's thinking below). Like the goal, they
are hidden in a window you open and then stay as you left them, shown or hidden, for as long as
the window is open. The introduction shows the mission's title, the first `# ` heading of its
`requirements.md`, with one **Show goal** button beside it. Beneath them stands, always, one line
naming the directory the mission holds, its scope, which the extension takes as the parent of the
mission's path: a started mission states the hold in force, such as `Holds gurita-vscode/`, in
the body's colour and bold, and a mission only defined the hold it will take, such as `Will hold
gurita-vscode/ once started`, muted and in italics. A mission standing at the top of the project
reads `the project root` in place of the directory. The statement switches the first time the live
read finds the mission started, that is once tasks were entered in its list, and while it holds
that directory no other mission in it, above it, or under it can derive, add, or complete tasks
(see the scope notice below); the line's hover text says so. **Show goal** shows the whole goal
beneath that line, the `## Goal` section of `requirements.md` as it stands there, and turns into **Hide goal**,
which hides it again. The button is there whatever the goal's length, and a goal however long is
shown whole, with no cut-off and no scrolling area of its own. The goal is drawn by the same small
text renderer as the question cards: paragraphs separated by a blank line show as paragraphs,
consecutive `- ` lines as a bulleted list, and text between two backticks as code, while emphasis,
links, headings, and numbered lists show as plain text. The goal is hidden in a window
you open and then stays as you left it, shown or hidden, for as long as the window is open: through
every redraw, hiding and showing the window's tab, a restart or a window reload, and the failure
state or the notice below standing in between. A window you close and open again starts with it
hidden. On a mission promoted from an idea
the title row also carries, after **Show goal**, an **Open idea** button, which opens that idea's
window, or brings it to the front when it is already open, whether or not a run goes (see The idea
windows); it is how you reach an idea whose row left the **Ideas** list at its handover. The
mission's idea is the one directly under `ideas/` whose handover mark names the mission's path
exactly; what the mission's goal says is not read for it, and where no mark names the mission the
button is not drawn. On a project connected to Discord
(see Discord under The Settings window), the title row also carries, after those buttons, the
connection's mark, the same on every open mission page: the muted tag `Connected to Discord` while
the bridge holds its Gateway connection, the bot online. While the connection is down the tag says
which of two states it is in instead: `Discord: reconnecting` while the network is gone or Discord
closed the connection and the bridge retries by itself, so it comes back without you, and
`Discord refused the connection: see Settings › Discord`, in the warning colour, once Discord
rejected the bot's token or its access, which needs you in the Settings window's Discord section;
each tag's hover text says what it means. The mark changes the moment the connection's events show
the change, not at the next re-read, and only the mark is redrawn: it takes no room of its own in
the row, growing into what the title and the buttons leave and cut short with an ellipsis where that
is too little, so nothing else on the page moves. It is words alone, with no icon. A project never
connected, one whose connection was closed by **Disconnect**, and one at rest until its rebuild,
for which no connection is opened, draw no mark, and while the
connection is still opening for the first time none is drawn either. The mission-wide actions stand in the **Actions** list rather than inside either pane, so
**Pause execution**, **New task**, **Ask in mission context**, and **Auto-assign** are drawn on every mission page whichever pane is
shown and whatever step the diagram fills, and on a page whose recipe list could not be read
too, their four rows then standing beneath that list's notice. Each note is fixed text the page
carries: **New task**'s reads
`Discusses an issue you type in an interactive session and adds the tasks it settles to this mission's list.`,
**Ask in mission context**'s
`Answers a question you type in an interactive session, from this mission's goal, decisions, tasks, and work, changing something only once you approve it.`,
and **Pause execution**'s and **Auto-assign**'s are given under Pausing the task run and Auto-assign below. The two
headers are of equal width and together fill the window's whole width, and only the selected
pane's content is shown beneath them. Each header carries its pane's count whichever pane is
shown, so the other pane's state reads without switching to it: **Open questions** the number
of open questions, such as `Open questions (4)`, and **Tasks** the number of remaining tasks,
such as `Tasks (3 remaining)`, a count of none drawn as `(0)` and `(0 remaining)`. Both follow
every redraw, and a header whose document could not be read shows its bare name. A window you open stands on **Tasks** when git holds at least
one `Requirements-review:` commit for the mission (the count the workflow diagram reads) and no
question is open, and on **Open questions** otherwise, a failed git read included. Until you
click a header the page follows that default as the mission changes. A header you
click stays selected whatever the mission's state becomes, for as long as the window is open, held
as the goal's state is; a window you close and open again starts on its default. The diagram shows the choices you make, not the plugin's inner steps, as one line of
seven blocks joined by arrows: **define**, **first review round**, **additional review round**,
**derive tasks**, **execute tasks**, **follow up tasks**, and **finish**. The two optional
blocks, **additional review round** and **follow up tasks**, have a dashed border and the five
required ones a solid border. The diagram is centered in the window and lies in one horizontal
row while that row fits the window's width; in a window too narrow for the row, the same blocks
stack vertically, joined by downward arrows and likewise centered, each block keeping its border
and its fill, and the diagram goes back to the row once the window is wide enough again, never
wrapping or scrolling sideways. The additional review round reads plain while git holds at most
one `Requirements-review:` commit for the mission and then carries the count of those beyond the
first: **additional review round 1** at two, **2** at three, and so on. The block of the step to
run next is filled purple, and the steps the diagram has already passed, the required blocks
before the filled one, are drawn muted with a check, so the mission's progress reads at a glance.
An optional block keeps the look of a step to come while the page still offers it:
**additional review round** is marked only once **execute tasks** or a later block is filled,
with the check when two or more `Requirements-review:` commits stand and muted and struck
through, as skipped, otherwise, and **follow up tasks** is never marked. This marking reads
nothing beyond what the diagram already reads. A mission's first review round is behind it once git holds one
`Requirements-review:` commit for it, so **first review round** is filled for a defined mission
with no open question, no task, and no review commit, and while a question lacks alternatives or
a pick and no review commit stands; **additional review round** while a question lacks
alternatives or a pick and one or more stand; **derive tasks** when every open question has a
pick, or when none is open and no task exists on a defined mission whose review commit stands;
**execute tasks** while tasks remain and no question is open; and **finish** for a started
mission with no open question and no task. A started mission with a question lacking alternatives
or a pick shows a review round whatever its tasks, **define** and **follow up tasks** are never
filled, and an open question outranks a remaining task. A review pass that changed nothing leaves
no commit, so the diagram does not count it. No block is filled when a document or the git read
the choice needs does not read; a document's notice stays in its own pane. While a run the
extension started for the mission goes, the diagram fills instead the block the running recipe's
`Stage:` line declares (see The stage line below), which the extension keeps in memory beside
the run's terminal, so a review commit the run lands moves nothing until it ends; the page lists
that step's recipes and the mission's side-bar row names that step too. A run of an action whose
recipe declares no step, such as a question card's answer, leaves the choice above standing, and
each run of `Derive and complete tasks` fills the step of the action it is started as: its chain
**derive tasks**, its Auto-assign step none, and its task run **execute tasks**, as
`Complete tasks` declares. Once no run goes, the choice above alone decides, from the moment the
run ends (see When a run ends below), its terminal perhaps still waiting for a keypress. The diagram is display only: its blocks are not buttons
and gate nothing. **New task** runs the `discuss-new-task` recipe for the page's mission: you
type the issue in the input panel, and an interactive conversation clarifies it into tasks and adds them to the
mission's task list through `submit-task` inside that same conversation, so there is no separate
submit button. **Ask in mission context** runs the `discuss-in-mission-context` recipe for the
page's mission: you type your question, or a request to change something in the mission, before the
run starts, an empty one being refused, and an interactive session opens on the answer, drawn from
the mission's goal, decisions, task lists, and live deliverables, and stays open for follow-up
questions. It changes something only once you approve it: where what you want is the work of
another skill that takes the mission, it proposes that skill and, on your approval, invokes it in
the same session, and otherwise it shows a plan, which changes only the mission's
`requirements.md`, `open_questions.xml`, and `TASKS_TODO.md`, and, on your approval, carries it out
and commits it. **Auto-assign**
assigns the mission's remaining tasks by a model run following the project's assignment guideline
and keeps each assignment that passes its check, and stays disabled while no
`task_assignment_guideline.md` stands in the project root (see Auto-assign below). The question view shows one fully opened card per question, one at a time under a
position counter such as `3 / 12`: **Previous** and **Next**, or the left and right arrow keys,
move between the cards, **First**, before **Previous**, jumps straight back to the first card,
and a dependency on a card links to the named question's card. Each card
opens on an area that holds the question text and, on a question marked a one-way door, a
`One-way door` badge beneath it with the mark's reason, the sentence naming what cannot be undone.
The area is as tall as the tallest of the mission's open questions, each taken with its own badge
and reason, drawn at the window's current width, so what follows it starts at the same height on
every card, marked or not, and no question is cut off or scrolls inside it: it is measured again
whenever the window is resized and whenever the open questions change, so it shrinks once the
tallest question is answered and grows when a taller one is added. Beneath the area the card stacks
the alternatives, the dependencies, and the principles, and carries
**Discuss** and **Answer** buttons and an **Answer with this alternative** button on each
alternative. A question without the mark shows only blank space in the badge's place. The marked cards are
not set apart otherwise: the cards stand in the order the question file holds them, and the counter
and the buttons that move between them take in every card, marked or not. The alternative the question's pick names is listed first, a `Recommended` badge
beside its id, and the pick's rationale stands inside it, beneath its text and above its
advantages and drawbacks; the other alternatives follow in the order the question file holds
them. Directly above the alternatives a line of its own stands only while no `Recommended` badge
can carry the pick: `No pick yet` while the question has no pick, and, while the pick names no
alternative of the question, the warning `Pick: <id> (names no alternative of this question)`
with its rationale beneath it, the alternatives then keeping the file's order with none badged.
Each alternative's id stands on its head line,
and directly beneath it, above the alternative's text, a row of its own holds that
alternative's **Answer with this alternative** button, its label reading the title and then the
selected variant's name on one line, with its variant dropdown and its gear beside it. Beneath the text,
the alternative's advantages and drawbacks stand as one list in the order the question file
holds them, every advantage and then every drawback, each item opening on its bold `Advantage`
or `Drawback` word and coloured by its kind: the word and a left border take the theme's green
chart colour for an advantage and its orange chart colour for a drawback, never the error
colour, so a drawback does not read as a fault, and the kept word still tells the two apart
where the colours do not. Every alternative is drawn in full, with nothing to fold, each set
apart from the one above it by a gap and a dashed rule. The question, the mark's reason, the pick's rationale, and each
alternative's text, advantages, and drawbacks are drawn by the extension's own small text
renderer: text between two backticks, such as a file name or a command, shows as code in the
editor's font with no backticks around it, and nothing else is read as markup: emphasis, links,
headings, and list markers in these texts show as plain text, each text stays one block, and a
backtick with no closing one shows literally. **Discuss** always asks for an
optional note first: a note you type is carried to the discussion directly after the Short
Title, as `--mission <path> <Short Title>. <note>`; an empty note starts the discussion of the
question alone, and Escape starts nothing. After a run removes a question the view keeps its
place in the list.

Push buttons have a hierarchy of three ranks: primary, secondary, and destructive. Every one is
drawn with a clearly visible 1px outline in the theme's contrast border colour, or its foreground
colour where the theme sets none, so each button stands out against the page and its own fill
alike. On a mission page exactly one button is primary, drawn in the theme's primary button colour
with its name in bold: the first recipe on the **Actions** list, in the page's list order (the
shipped file's order, then the project's recipes, then your own), that declares the step the
workflow diagram fills. With the shipped recipes that is **Review requirements** at first review
round, **Approve picks and review again** at additional review round, **Derive tasks** at derive
tasks, **Complete tasks** at execute tasks, and **Finish mission** at finish. No button is primary
when no listed recipe declares the step, as at first review round once the mission's first run is made, or
when the diagram fills no block and the page lists every recipe. Every other push button that is
not destructive is secondary, drawn in the theme's secondary button colour: the other recipe
buttons, among them **Derive and complete tasks** at derive tasks, the recipes listed beside the
step for an optional one, and every undeclared recipe; the question card's **Discuss** and
**Answer**; every **Answer with this alternative**, the recommended one included; **New task**,
**Ask in mission context**, **Auto-assign**, **Pause execution** and **Cancel pause**; **Show
goal** and **Hide goal**; **Show completed tasks** and **Hide completed tasks**, every **Remove
pick**, and every **Show thinking**; **First**, **Previous**, and **Next**; and in the Settings
window, which has no primary button at all, **Add model**, **Add effort**, **Duplicate**,
**Rename**, **Make default**, **Install** or **Install at another scope…**, **Update**, **Check
again**, and **Write the guideline** or **Update the guideline**. The Settings window's
destructive buttons, **Delete** and **Reset**, are styled apart: unfilled, their text and outline
in the theme's error colour. A disabled button is drawn faded. The two pane headers, the links of
a card's dependencies, the completed tasks' **Open commit** links, and the small `×` remove
control on each model and effort chip under **Models and efforts** keep their own unfilled look,
the gear beside a button takes the look of the variant dropdown it stands by,
and each harness's toggle under **Harnesses** is drawn as a switch, no push button.

Every value a button needs is typed before its run starts, nothing being typed on a mission page.
The long ones, an answer, an issue description, for **New idea** an idea, and on an idea's window
your input or question, are typed
into the input panel: a small window of its own opened as an editor tab, titled
**Gurita: Answer**, **Gurita: Issue**, **Gurita: Idea**, **Gurita: Input**, or **Gurita: Ask**, holding the value's prompt above one
textarea, where the text may run over several lines, with **Run** and **Cancel** beneath it.
The textarea opens empty, except from **Give input from this sample** on an idea's window, where it
opens on that sample's text for you to edit, and from **Edit text** and **Use again** in the queue's
window, where it opens on the text an action holds (see The settings of an action and Setting a stopped
action going below). There **Run** keeps the text with the action and starts nothing, and a value with no
title of its own above opens under **Gurita: Text**.
**Run** starts the run with the text exactly as typed, line breaks included, and closes the
panel; a **Run** with nothing but blanks typed is refused with a line beneath the textarea and
the panel stays open. **Cancel**, or closing the panel's tab, starts nothing, as Escape in an
input box does. Text typed in a panel whose tab you leave and come back to is still there, but
a panel open when VS Code restarts or the window reloads is not restored, and its run is not
started. The other values, a question and a discussion note, are typed into VS Code's own
input box, one line per value, as are the Settings window's names and list entries. Only the discussion note may be left
empty. A click
on a recipe button starts its run at once in a terminal; every recipe button shows its lines,
placeholders included, before you click, but for **Complete tasks** on its shipped variant, which
runs no line of its own and says in its hover text what it starts (see Complete tasks and the task
run below), while **Derive and complete tasks** on its shipped variant adds beneath its lines what
follows them (see Derive and complete tasks below). While a run started for a mission is going, until its
end (see When a run ends below), that mission's page shows it: the button of a conversation, an action
whose selected variant holds an interactive line, is disabled, the workflow diagram's filled block, the one the running recipe declares while it declares one, pulses, and beneath the diagram the
status area names the run, as described below. **Pause execution** is
enabled only while that run is the task run (see Pausing the
task run below). Every other action button, the recipe
buttons, the buttons on the question card and its alternatives, and **Auto-assign** among them, stays
enabled, and a click on one means as soon as possible: the action is queued directly behind the run,
ahead of the mission's actions already waiting on the queue's canvas, and several clicked during one
run keep the order of their clicks (see Actions the queue places itself below). What it needs typed is asked for at the click, as ever. With no run
going a click starts its action at once, ahead of what is queued, also while the queue is paused. The recipe dropdowns
and the dropdowns beside the buttons that run a recipe by its fixed name, the gear beside each button, **Show goal** and
**Hide goal**, **Open idea**, the status area's **Show terminal**, **Show completed tasks** and **Hide completed tasks**, each completed task's **Open commit** link, each remaining task's pick control and its **Remove pick**, every task's **Show thinking** button (see Showing a task's thinking below), the status area's own once the running step has a session to open (see Showing the running step's thinking below), the **Open questions** and **Tasks** headers, the question view's **First**, **Previous**, and **Next**, and every other
mission's window stay enabled, and the page is drawn this way again whenever it is redrawn, after
the window was hidden and shown included. Should a click on a conversation still reach the extension
for that mission, it starts nothing: a notification says a chain is already running and the run's
terminal is shown. An action whose last line goes to Claude Desktop cannot be queued either, and a
click on one that holds no interactive line tells so (see What cannot be queued below).

**When a run ends.** A run ends for the page the moment the runner says so, not when its terminal
closes. Every run the extension starts for a mission, every recipe chain, the task run,
Auto-assign's run, and the runs of the question card, **New task**, and **Ask in mission context**,
is handed the runner's `--end-file` (see The end file below), naming a file `end` in a directory of
the extension's own, made afresh under the system's temporary directory with a name opening
`gurita-end-`. The extension looks for that file five times a second while the run goes, and once
more when its terminal closes, and the moment it stands, finished or stopped, the page shows the
run ended: the status area's clock stops and its headline says what the run did (see The last
run's report below), the workflow diagram stops pulsing
and fills the step the mission's documents and review commits choose, and a conversation's button is
enabled again, while the run's terminal may still wait for a keypress so you can read its report.
That holds for a stopped run and for a finished one alike, a finished run with
`gurita.autoCloseFinishedRuns` off included. The live missions are re-read at once, and the file's
directory is taken away. The extension's note of the run is so split in two: the mission is
released from its run at the signal, while its terminal stays noted, in memory only, as the
mission's waiting terminal until it closes, by the keypress the runner waits for or by your
closing it. Start a new run of that mission while that terminal still waits and the extension
first closes it for you, ending the waiting, and then starts the new run in a terminal of its own; a
run the queue starts leaves it open, the waiting ended all the same, where it is the terminal the
panel shows.
A chain whose run is followed by another, as **Derive and complete tasks** is followed by its
Auto-assign step and its task run, is not drawn ended between them: the run that follows takes the
mission over before the one it follows is released, so the page shows the action running from the
click until the task run's own end file stands. A run whose terminal is closed before its file
stands, such as one you kill mid-run, ends at that close, as does a run whose file's directory
could not be made, which is started without the option; its report then calls it stopped. A run
started on an existing idea ends the same way (see An idea's runs). A run that belongs to neither,
**New idea**'s and **Bootstrap the workflow**'s, is handed no end file and ends when its terminal
closes. On a project connected to Discord as the run starts (see Discord
under The Settings window) a run of a mission or an idea is also handed a progress file beside its end file,
which Discord alone reads (see The progress file under The runner); the page draws the run's end exactly as above.

**The run-end notification.** So you need not watch the page while a run goes, the moment a run's
end file stands VS Code shows one information notification saying how it ended, with one button,
**Open mission**, which opens the mission's window, or brings it to the front when it is already
open. It names the mission by its title, the action you started, and whether it finished or
stopped, and for a chain that stopped the recipe line it stopped on of all its lines and that
line's skill, such as `Add a parser: Review requirements finished.` or
`Add a parser: Review requirements stopped at line 3 of 4 (provide-alternatives-to-all-open-questions).`
It is shown only when, at that moment, the mission's window is not the active editor or the VS Code
window is not focused; while you are looking at the mission's page, its status area says the same
and no notification is shown. Every run of a live mission that holds a headless line notifies:
every recipe chain, the task run, **Auto-assign**, and the question card's typed answer and answer
with an alternative. **Derive and complete tasks** notifies once, under its own name, at its task
run's end, or at the step that stopped when its chain or its Auto-assign step ends the action. A
run made of one interactive line alone, the card's discussion, **New task**, and
**Ask in mission context**, notifies nothing, nor do **New idea** and any run belonging to no
live mission; an idea's runs are told of under
An idea's runs. The
terminal's later close adds no second notification, and a run whose terminal is closed before its
end file stands, such as one you kill mid-run, gets none. A finished run whose terminal closed by
itself the moment its end file stood, before the extension looked for the file, is notified at
that close.

A run the queue starts notifies by a rule of its own, so that a long queue does not call you at each
step. One that finished shows nothing and is read in the queue's window, and so does the end of a
single flow. Each one that stopped, and so holds what waits for it, shows the notification above, also while you
are looking at the mission's page, and also where its terminal was closed or its lines are all shell
steps; an **Auto-assign** run that took at least one task has not stopped. Once the last run has
finished and nothing on the canvas is left waiting, an action not started yet included, or stopped, one
notification says
`The whole queue is done.`, however many flows it held, its one button, **Open queue**, opening the
queue's window or bringing it forward. A run you start by hand notifies as told above, also where it
was given a place on the canvas.

**A mission or an idea held in the queue.** A mission or an idea can become held with no run stopping at
that moment, and then one notification names it, the action that holds it, and the cause, such as
`Add a parser is held in the queue: Finish mission · Cut off as VS Code closed or reloaded.`, its one
button, **Open queue**, opening the queue's window or bringing it forward. Every cause that holds until
you act is told so; What holds an action back below lists them. Missions and ideas found held together as the
project opens share one notification. A hold by a run that stopped gets none beside that run's own,
and neither does a mission or an idea whose actions only wait for a held one. Each hold is told once: that it was told is
kept with the queue, so a reload does not repeat it, while a mission held a second time, by another
action or after it went on, is told of again. An action that waits for another mission's scope to be free, for tasks being
entered beside it, or for a variant it can be queued in starts by itself once it can, so it is told on the
canvas and on its page alone. Until nothing holds it any more, the side-bar row of the mission or idea shows the bell.

**A task that waits for you.** When the task run reopens a stopped task's session for you (see The
task run under The runner), the run stands still until you have dealt with it, so VS Code tells you
at once, for every task run, started by you or by the queue, on a project connected to Discord or
not. One information notification names the mission and the task, such as
`Add a parser: the task "Write the parser" waits for you in its terminal.`, also while you are
looking at the mission's page, and its one button, **Show terminal**, brings the run's terminal
forward with the focus. Until the task ends, completed or stopping the run, the mission's row in the
side bar shows the bell in place of the spinning icon and is counted in the view's badge, the
status area on its page says `Task waits for you: Write the parser`, and in the queue's window the
action the run belongs to reads `Waiting for you`. To the queue that run still goes: only the other
actions of its mission, and those of other missions and ideas that wait for them or for it, stay where
they are, and everything else goes on. A further task the same run reopens is told in the same way. The extension reads all of it from
the run's session file, within a fifth of a second, and holds it in memory alone.

Beneath the workflow diagram stands the mission page's status area, the one place the page holds
messages about a run, one going, ended, or waiting in the queue, and nothing else moves into it. While a run started for the mission goes,
its headline, drawn in a bordered row with a thick left edge in the theme's focus colour, reads
`Running`, then the name of the action you started, then the name of the variant the click ran
(left out for **Auto-assign**, which runs no variant), then a clock counting, each second, the time
since the action started, such as `Running  Review requirements  Claude Code  2m 13s`. During a
task run the headline adds the title of the task in flight, such as `Task: Write the parser`,
the same task whose row under **Remaining tasks** shows its own live timer, taken from the run's
session file as that timer is, or, while a task waits for you, `Task waits for you: Write the parser`
in the theme's warning colour. **Derive and complete tasks** stays named, with its variant and its
clock, through its chain, its Auto-assign step, and its task run, the clock counting from the
chain's start. At the headline's right end stands **Show terminal**, enabled while the run goes:
a click brings the run's terminal forward and gives it the focus, so you can read it or type into
it. Beside it stands **Show thinking**, which opens the session of the step running in a window of
its own, and is disabled while that step has none to open (see Showing the running step's thinking
below). Both leave the headline the moment the run ends. The extension keeps the action's name, the variant, and the start time in memory beside the
run's terminal, so a window closed and opened again during the run shows them too; nothing is
written to disk.

**The last run's report.** Once the mission's run has ended, the headline says what it did, in
place of the running headline: `Finished` or `Stopped`, then, for a chain that stopped, the recipe
line it stopped on of all its lines and the skill that line invokes, such as `line 3 of 4` and
`provide-alternatives-to-all-open-questions` (no skill for a line invoking none), then the count
of the questions the run answered, the parts set apart by `·`, such as
`Finished · answered 12 questions` or
`Stopped · line 3 of 4 · provide-alternatives-to-all-open-questions · answered 2 questions`. A
stopped run is drawn with its word and the headline's border in the theme's warning colour. A
stopped task run or Auto-assign run, and a run whose terminal was closed before its end file
stood, names no line. The count is all the page says of the answers, after an answer sweep and
after a single **Answer** or **Answer with this alternative** click alike: which questions were
answered, and how, stands in the mission's `requirements.md` and its answer commits. How the run
ended is read from its end file (see The end file below). How many questions it answered is read
from git: when a run of the mission starts, the extension notes the commit `HEAD` names, and once
it has ended it counts the commits made since that changed the mission's `open_questions.xml` and
whose subject opens with `Recommendation-answer:`, `Alternative-answer:`, or `Manual-answer:`.
Nothing else the run changed is reported, and the question document is not compared before and
after. **Derive and complete tasks** gets one report, at its
task run's end, covering everything since its chain started. When git cannot be read the headline
leaves the count out. The report is kept in memory by mission path for
the editor's session and sent with every page, so it is still there when you close the mission's
window and open it again, and after its terminal closes; it is cleared when the mission's next run
starts, and a restart of the editor drops it. Nothing is written to disk.

The headline sticks to the top edge of the window: while the page is scrolled to its top it sits
in its place beneath the diagram, and once you scroll past it, it stays pinned at the top over the
content scrolling beneath it, on the editor's own background. Its space is kept on the page
whether or not a run is going or has a report, so its showing and hiding moves none of the page's
content.

The status area holds run messages only: the headline and, while actions of the mission wait in the
queue, one line beneath it naming the next one, how many stand behind it, all it waits for, the start of
its flow and the end of a pause included, and what
keeps it from starting where its turn has come (see What holds an action back below). The
notices of what would stop a run stand beneath it as
their own bordered column, and Auto-assign's notice of its last run stays beneath the
**Remaining tasks** heading (see Auto-assign below).

Beneath the status area, a mission's page shows what would stop a run before you start it, as up to two
notices, each only while its condition holds and gone with the next re-read once it no longer
does. The first stands while the mission's scope is held:
`The scope is held by another started mission or could not be checked, so a run that derives, adds, or completes tasks would stop.`
It is read with the bundled missions tool's `gate <path>`, the same check `derive-tasks`,
`submit-task`, `complete-task`, and `complete-all-tasks` run before their work, and it shows
whenever that call prints anything: beneath its line stand the paths of the other started missions
holding the scope, or the tool's `Error:` line when the gate could not be checked, such as in a
shallow clone. The second stands while the mission's `requirements.md` or `open_questions.xml`
holds an uncommitted change, staged, unstaged, or untracked:
`requirements.md or open_questions.xml holds an uncommitted change, so the answer sweep would stop.`
Beneath it stand the `git status --porcelain` lines of those two files, the same lines the answer
sweep's guard prints when it stops; commit or discard the changes and the notice goes. Both
conditions are read with the mission's other facts on every re-read, after a run's end and its
terminal's close, on a change to a mission document, on a commit, pull, or branch switch, and on
**Refresh**; a git read that fails shows no changes notice. The notices are display only and
disable nothing: a run started while one shows stops as the plugin stops it.

Each time a mission's window becomes the active editor while that mission's run is going, the
run's terminal comes forward without taking the focus, so the window stays active: whether you
reach the window by a click on its row in the side-bar view, a click on its editor tab, or
keyboard navigation between editors, and when a click on its row opens it afresh. To bring it
forward with the focus, click **Show terminal** in the page's status area.

The live missions are re-read by themselves after each run, at its end file (see When a run ends
above) and again once its terminal closes, and on changes to any mission's `requirements.md`, `open_questions.xml`, or `TASKS_TODO.md`. The
project's ideas are read with them and watched too (see What is read of an idea below). Git
state is watched beside them all: in the repository's git directory, as
`git rev-parse --absolute-git-dir` gives it, the extension watches `HEAD`, `packed-refs`, and the branch refs
under `refs/heads/` (a linked worktree's `HEAD` in its own git directory and its branch refs in the
`--git-common-dir` it shares), and leaves lock files, the index, objects, and remote refs
unwatched. So a commit, a pull, or a branch switch made outside the extension's runs, in a terminal
or another tool, re-reads everything **Refresh** re-reads, after the same short pause that gathers
a burst of file changes into one re-read, and a mission's next step, its review-round count, and
whether it is started no longer stay stale until you press **Refresh**. No other extension is used
for it. The extension reads no mission and no idea and watches no file until the side-bar view
is first shown or a Gurita command first runs, unless the project is connected to Discord (see
Discord under The Settings window) or its queue holds an action ready to start, in which case the read starts as the window opens; from then the read and the watch last until the
extension deactivates, kept current whether a window is shown, hidden, or closed, so a window
shown or opened again draws the latest read at once. While the live missions cannot be read,
every open window replaces its whole page with one line saying so,
`The live missions could not be read.`, and the cause beneath it, drawing no diagram, recipe, pane, or button, so nothing can
be clicked against a failed read; each window stays open and draws its mission's page again on
the next read that succeeds. A window whose mission stops being live, finished or its directory
otherwise gone, stays open and shows one fixed notice, `This mission is no longer live.`, with no
diagram, recipe, pane, or action button, until you close it (a finished mission's summary and
completed tasks are then under the Finished missions row in the side-bar view); should a later read list the path
again, after a reverted finish or a branch switched back, the window draws that mission's page
again. When a single mission document is missing or does not parse, only the part of the page
drawn from it is replaced by a notice naming the file.

### The idea windows

A click on an idea's row under **Ideas** opens that idea's own window in the editor area, or brings it
forward when it is already open, so an idea never has two windows while several ideas' windows can
stand open at once. Its editor tab is titled `Idea: <title>`, with the idea's path where its `idea.md`
opens with no title, while a mission window's tab shows the mission's title with no word in front: the
icon tells which piece of work it is and stays the same through a promotion, so the word is what tells
an idea's tab from a mission's. The tab is re-titled on every re-read, and carries the idea's own icon in its colour, whatever the state of its run, on the same
editors a mission window's tab draws its icon on. **Open idea** on the page of the mission an idea was
handed over as does the same as a click on the idea's row. One idea window opens by itself: that of the idea a **New idea** run opens, without
taking the keyboard focus (see The New idea row above).

Its editor title bar carries **Settings**, the gear icon action a mission window's title bar carries,
which opens the Settings window, or brings it forward (see The Settings window below), and beside it
**Queue**, which opens the queue's window (see The queue's canvas below), as a mission window's does. Both stand there
in every state of the window, on the idea's page, the page of an idea handed over, and the notices alike.

The command behind the click (`gurita.openIdea`) is also offered by the Command Palette, at all times,
as **Gurita: Open Idea…**. It waits for the read of the live missions and the ideas to settle, starting
it when nothing has, then lists in a QuickPick exactly the ideas that have a row under **Ideas** at that
moment, in the same order, each labelled with its title and described by its path, and opens the picked
one's window, or brings it forward when it is already open; dismissing the QuickPick opens nothing. An
idea handed over to a live mission is thus left out, except while its promotion's run still goes or has
stopped with its terminal open, and one whose mark names no live mission is offered. With no idea to
list it opens no QuickPick and says `No idea waits for promotion.` in a notification, and with no folder
open, or while the ideas or the live missions cannot be read, it shows an error notification,
`The ideas could not be read.` followed by the cause.

The windows survive a restart or a window reload: every idea window that was open comes back in the
editor group and tab position it held, redrawn from a fresh read of the idea, with its goal shown or
hidden as you left it, on the sub tab and the open question you left it on, and with the card of the
decision you last clicked **Give input** on brought into view. Where that question or decision is gone, the one now at its place in the
list is shown. A window that comes back for an idea
whose window is already open, or whose saved state cannot be read, is closed, and one whose idea is no
longer found stays open on the notice saying so.

- **The introduction.** The idea's title, and beneath it its path and its status in words: `No review
  recorded`, whose hover text says that a review pass that found nothing to raise or list leaves no
  record; the count of open questions standing; `Reviewed, no open question standing`; or `Handed
  over`. A status that could not be told reads `Status not read`, with the cause as its hover text.
- **Show goal** shows the whole `## Goal` section beneath them and turns into **Hide goal**. The goal
  is hidden in a window you open and then stays as you left it, shown or hidden, for as long as the
  window is open, as on a mission's page. A window you close and open again starts with it hidden.
- **Open idea.md** opens the idea's document in an ordinary editor tab. The window shows none of the
  document's free-prose sections, so that tab is where you read them, and where you edit the document.
- **The status area** names the run of the idea while one goes, `Running` with the action, its variant,
  and the time since it started, with **Show terminal**, which brings the run's terminal forward, and
  beside it **Show thinking**, which opens the session of the step running in a window of its own and is
  disabled, its hover text saying why, while that step has none to open (see Showing the running step's
  thinking below). Both stand there for every run of the idea, whichever button started it, and leave
  the moment it ends. Once the run ends the status area says how: `Finished`, or `Stopped` with the recipe line it stopped on and that line's
  skill. While actions on the idea wait in the queue, one line beneath names the next one, how many stand
  behind it, all it waits for, and what keeps it from starting where its turn has come, as on a mission's page.
- **Actions** lists three actions on the whole idea, the same at every moment:
  - **Review idea** runs one headless review pass, the `review-mission-idea` recipe.
  - **Ask in idea context** asks for a question about the idea, or something you hold about it, in the
    input panel and opens an interactive session on it, the `discuss-in-mission-idea-context` recipe.
  - **Promote to mission** runs the `promote-mission-idea-to-delivery` recipe at once, asking nothing.
    While open questions stand, a line beside it says how many there are and that a promotion leaves
    them unanswered; it only informs, and with none standing it is not shown.
- **Open questions**, the pane the window opens on, shows one question at a time as a card: its Short
  Title, its text, and its samples. **First**, **Previous**, and **Next**, or the left and right arrow
  keys, step through them. In the card's head stands **Give input**, which asks for
  your input in the input panel and records it in a headless run, the
  `discuss-mission-idea-open-question-with-input` recipe. Beneath each sample stands the same button
  again, **Give input from this sample**, which opens the input panel with that sample as the starting
  text: run it as it stands, or edit it first. The run starts with the text as you
  leave it.
- **Decisions to be made during delivery**, the sub tab beside it, lists every entry of that list as a
  card of its own, its identifier and its text, each carrying its own **Give input** button. It asks for
  your input on that decision in the input panel and opens an interactive session on it, the
  `discuss-in-mission-idea-context-on-decision` recipe. The list opens at its top until you click one.
  From then on the window remembers the decision you last clicked **Give input** on: when you come back
  to its tab after another one was shown in its place, or after a restart or a window reload, that
  card is brought into view, or, where a run has removed or renamed the entry, the one now at its place
  in the list, the last where the list has become shorter. The card carries no mark, and while the page
  stays shown a redraw keeps your scroll position.

Each of these buttons fills in the idea's path, and the Short Title or the identifier it stands on, so
the input is all you type. Beside each stands a dropdown of its recipe's variants, the default's entry
marked `(default)` after its name, the button showing
the selected one's bare name and, as its hover text, its lines. After the dropdown stands a small gear,
which opens the Settings window on that button's recipe (see The gear beside a button below). The three buttons under **Actions** take
the one width and the height of two lines a mission page's **Actions** buttons have, their hover text
opening on the action's and the variant's whole names (see The buttons' one width below), while the
buttons on the cards size to their text. A pick is remembered once per project, for
every idea's window and for the promotion on the ideas' rows, so a pick on one decision's card shows on
every decision's card, and a pick beneath any sample shows on the question card's **Give input** and
beneath every other sample, none keeping a pick of its own. A recipe in the project's file or in your
own only adds variants to the one of the same name; none is listed as an action of its own. A button whose
every variant is on a disabled harness is drawn disabled, and one whose recipe cannot be run shows its
name alone, its click telling why. A run starts whether or not the idea's `idea.md` holds an
uncommitted change.

While a run of the idea goes, whichever button started it, headless or interactive, a click on one of
these buttons queues its action directly behind that run, as on a mission's page: ahead of the idea's
actions already waiting on the queue's canvas, in the order of the clicks (see Actions the queue places
itself below). Only the button of a
conversation, as shipped **Ask in idea context** and a decision's **Give input**, is drawn disabled, and
enabled again the moment the run ends. Everything else stays usable meanwhile:
the buttons' dropdowns, the gear beside each button, **Show goal**, **Open idea.md**, the two sub tabs, **First**, **Previous**, **Next**, and the arrow keys, and **Show
terminal**.

Each sub tab's header carries its count. The window follows every re-read, keeping the question shown
by its Short Title. A goal, open questions, or decisions that depart from the form are replaced, where they are shown, by a notice naming the file and what departs, while the other
parts are drawn as usual; that part's header then carries no count.

The window of an idea already handed over says so and names the mission by its path. While that
mission is live, **Open mission** beside it opens the mission's window. The open questions and
decisions left standing are still listed, and **Open idea.md** and **Show goal** work as before, but the
window holds neither the **Actions** list nor any button that starts a run.

When no idea stands at the window's path any longer, it stays open on a notice saying so, and while the
ideas or the live missions cannot be read, on `The ideas could not be read.` with the cause beneath it.
It draws the idea again on the next read that lists it.

### What is read of an idea

Every re-read of the live missions reads the project's ideas too: exactly the directories directly
under `ideas/` at the top of the git work tree that hold an `idea.md` (`ideas/*/idea.md`), whether or
not git tracks them. An idea standing anywhere else is not found, while the idea skills still take it
by its path. Of each idea the extension reads:

- **Its title**, the first `# ` heading standing before the first `## ` heading of its `idea.md`. Where
  none stands there, or it is blank, the idea's path stands for the title, and nothing is told of it.
- **Its three parts**, the goal, the open questions, and the decisions to be made during delivery, each
  on its own, so one that departs from the form leaves the other two read.
- **Its state**, one of four: no review recorded, while git holds no `Idea-review:` commit naming the
  idea's path, whatever questions stand; open questions standing, with their count; reviewed, with no
  open question standing; or handed over, once the line `Handed over as` heads its open questions. A
  review pass that found nothing to raise or list leaves no commit, so it is not told as a review.

Each `idea.md` is watched, and so are `ideas/` and the directories in it, so an idea made, changed, or
removed, with its whole directory too, is re-read and the tree and the open idea windows redrawn after the same short pause as
for a mission's documents. The `Idea-review:` commits are read afresh then and, as the watch of git
state asks for a full re-read, on every commit. An `idea.md` is read as it stands on disk: whether it
holds a change not yet committed is neither read nor shown.

### An idea's runs

Every run started on an idea that already exists, the promotion to a mission included, is held under
the idea's path as a mission's run is held under the mission's: those of the idea window's buttons and the
promotion from the idea's row. A run that opens a new idea, **New idea**'s, has
no idea to belong to when it starts, so it belongs to nothing.

- **One run at a time.** While a run of the idea goes, a second click on it, in its window or for the
  promotion on its row, queues its action directly behind that run. A conversation cannot be queued, so
  it starts nothing and sends nothing to Claude Desktop: a notification says
  `A run is already going for this idea.` and the going run's terminal comes forward. Another idea's runs, and any mission's, go beside it.
- **When it ends.** The run is handed an end file (see The end file under The runner), and the idea is
  released the moment that file stands, finished or stopped, its terminal still open or not. A
  terminal closed before the file stands ends the run too, as stopped. Start another run of the idea
  while the ended run's terminal still waits for a keypress and the extension closes that terminal
  first, unless the queue starts the run and that terminal is the one the panel shows.
- **The run-end notification.** A run holding a headless line, such as a review pass or the promotion,
  notifies its end as a mission's run does, naming the idea by its title, while the idea's window is
  not the active editor or the VS Code window is not focused; its one button, **Open idea**, opens that
  window, or brings it forward when it is already open. A run of one interactive line alone notifies
  nothing, and one the queue starts notifies only where it stopped, by the queue's rule told there (see The run-end notification above).
- **The new mission's window.** A promotion started by hand, from the idea's row or from its window alike, opens
  the window of the mission it makes by itself, as the active editor, as a click on the mission's new
  row would. The run notes the live missions when it starts, and the window opens on the first full
  re-read, made while the run's terminal is still open, that lists a mission beyond them: the one the
  file and git watchers make as the mission's definition lands. It opens once: closed, it is not opened
  again by a later re-read. A promotion the queue runs opens no window, also not while another such
  run's terminal is open. A promotion that made no mission opens nothing, and a re-read still under
  way when the terminal closes counts as made while it was open. A mission that arrives while no such
  run's terminal is open, with a pull or a branch switch or from a terminal outside the extension,
  gets its row alone.
- **The last run's report.** The idea window's status area shows it. It says only how the run ended: finished, or stopped, with the recipe line
  it stopped on and that line's skill. What the run changed is not read. It is kept in memory until
  the idea's next run starts or the editor restarts.
- **When an idea waits on you.** In one state alone: a run of it stopped, none is going, and the
  stopped run's terminal is still open. Closing that terminal, or starting another run of the idea,
  ends the wait. Open questions standing in the idea are no wait, however many there are.

On a project connected to Discord an idea's run is handed a progress file and Remote Control too, as a
mission's is (see The progress file and Remote Control on interactive lines under The runner). The way
into its open interactive session then stands on the idea's post, and a run that stopped waits in
`needs-you` while its terminal is open (see An idea's post and The needs-you inbox under Discord in
The Settings window). A **New idea** run belongs to no idea, so it runs there as on a project not
connected.

### The remaining tasks' assignments

Each task in **Remaining tasks** shows, before anything runs, the harness, the model, and the
effort it runs under now, on one line between its heading and its brief, such as
`Claude Code · opus · high`, followed by the source that gave them:

- `by pick`: a pick saved for the task by hand (see Picking a task's assignment below).
- `by auto-assign`: the result the last auto-assign run kept for the task (see Auto-assign
  below).
- `by default`: your default task assignment from the Settings window (see Default task
  assignment below), or the shipped Claude Code, `opus`, `high` while you have set none.

Each task is read in that order, its pick, then its kept auto-assign result, then the default,
and the first that applies gives the line. Picks and kept results are kept in the workspace's own
storage, for you on this machine alone, and nothing is written into the project's tree for them.

- **A pick** applies to its task by the mission's path and the task's title, until a
  `Task-completion:` commit for that title is committed after the moment the pick was made. A
  pick made while the task's brief read otherwise still applies, and its line adds
  `picked for an earlier brief`.
- **A kept auto-assign result** applies only while the task's brief is the one it was named for.
  Once the brief changes, the task falls to the default until you pick for it or auto-assign runs
  again. A result is shown as any other, with no mark, however the assignment guideline has
  changed since it was kept.
- **A pick or a result passed over.** A pick or a result naming a harness you have disabled, or a
  model or an effort that harness's lists no longer hold, is passed over, and the line shows the
  assignment that applies now, the next source's. The pick or result is not deleted: it applies
  again once the harness is enabled or the value is back in its list.
- **Unassigned.** The default is passed over on the same terms, and a task left with nothing to
  fall to shows `Unassigned` with `nothing left to fall to` beside it.

Nothing checks a model against an effort: any combination the lists hold is shown as it is. What
a task's line names when you click **Complete tasks** is what the task run runs that task under
(see Complete tasks and the task run below). The
list is drawn afresh at once whenever a pick or a kept result is saved or removed, an Auto-assign
run's results among them, whenever you
pick the default, enable or disable a harness, or add or remove a model or an effort in the
Settings window, and with the mission's other facts on every re-read, a commit included. When the
default, the harness switches, or the model and effort lists cannot be read, as when
`~/.gurita/variants.json` holds a part not in its form, the part shows
`The assignments could not be read.` with the cause beneath it, above the tasks, which then show
no line and no pick control.

### Picking a task's assignment

Beneath each task's assignment line in **Remaining tasks** stands its pick control: the word
**Pick** and three dropdowns, the harness, the model, and the effort, standing on the values the
line names, or, on an `Unassigned` task, on your default task assignment.

- **Harness** offers Claude Code, Antigravity, and Codex, as many of them as are enabled in the
  Settings window, in that order. Claude Desktop is never offered.
- **Model** and **Effort** offer that harness's whole model list and effort list from **Models and
  efforts**, so any combination the lists hold can be picked; nothing checks a model against an
  effort. A value standing that a list lacks is offered too, first. While the harness standing is
  disabled, as on an `Unassigned` task whose default names a disabled harness, **Model** and
  **Effort** are drawn disabled until you pick an enabled harness.

Each pick is saved at once as the task's pick, and its line shows `by pick` straight away. A pick
stands over the task's kept auto-assign result and the default, as the order above reads.

- **A harness pick** takes that harness's first listed model, and keeps the effort where that
  harness's effort list offers it, otherwise taking the first listed. Picking Codex on a task
  standing on Claude Code, `opus`, `medium` gives `gpt-6-luna` at `high`. A harness whose model or
  effort list is empty cannot be picked, and an error notification says which list is empty.
- **A model or effort pick** changes that one value. Where the harness's lists no longer hold the
  other of the two, its first listed is taken, so a pick always names values the lists hold.

Nothing is asked of you for a pick. Beside the harness, the model, and the effort picked, the
saved pick holds what the extension already knows:

- the task's title and its brief as they stood;
- the assignment that stood on the task's row, its harness, model, and effort, and whether
  auto-assign or the default gave it;
- the moment the pick was made, as a UTC timestamp.

A second pick on a task replaces the first, and it keeps as the assignment it replaced the one
the first pick replaced, never the first pick itself, so the record still says what auto-assign
or the default had given the task. A pick on an `Unassigned` task records your default as the
assignment it replaced. No reason is asked for and no guideline version is kept.

A task carrying a pick has a **Remove pick** control beside its dropdowns. A task carries one
while a pick is saved for it that no later `Task-completion:` commit for its title follows,
including a pick passed over for a disabled harness or a value gone from a list. **Remove pick**
deletes that one task's pick from the workspace's storage, leaving no trace of it, and the task
falls at once to its kept auto-assign result where one applies, otherwise to the default. Picks
are removed one task at a time: nothing removes the picks of a whole mission.

Neither a pick nor **Remove pick** starts a run, so both stay enabled while a run of the mission
is going. Picks belong to the workspace's storage on this machine alone. Nothing is written into the project's tree or into
`~/.gurita/variants.json` for them.

### Auto-assign

**Auto-assign**, the last of the mission-wide actions in a mission page's **Actions** list, assigns that
page's mission's remaining tasks a harness, a model, and an effort each, by a model run that
follows the project's assignment guideline, and keeps each assignment that passes its check as
that task's auto-assign result. It acts on that page's mission alone and shows its name alone,
with no count and no dropdown beside it, only the gear that opens the Settings window at its values
under **Auto-assign and guideline runs** (see The gear beside a button below). To its right stands its note,
`Assigns every remaining task a harness, a model, and an effort in a headless run following task_assignment_guideline.md.`
It is drawn disabled while no
`task_assignment_guideline.md` stands in the project root, its hover text then saying so and its
note reading
`Disabled: no task_assignment_guideline.md stands in the project root to follow; write it from the Settings window first.`
(the Settings window writes the guideline with you, see Task assignment guideline below). Whether the guideline stands is read
afresh each time the page is drawn, and every mission window is drawn again when the Settings
window's guideline run ends.

A click starts the run at once, with nothing to type. As it starts, the extension reads the
remaining tasks, the text of `task_assignment_guideline.md`, and the harnesses you have enabled
under **Harnesses**, Claude Code, Antigravity, and Codex, with their model and effort lists from
**Models and efforts**, Claude Desktop never among them, and builds the run:

- **The line.** One headless line, composed from the **Auto-assign** run's three values as they
  stand when it starts (see Auto-assign and guideline runs below), in its harness's headless form:
  `claude -p PROMPT --dangerously-skip-permissions --model MODEL --effort EFFORT`, its
  `agy -p PROMPT …` twin, or `codex exec PROMPT --dangerously-bypass-approvals-and-sandbox -m MODEL
  -c model_reasoning_effort=EFFORT`. PROMPT is the extension's own assigning prompt, the bundled
  `assign_prompt.md`, filled with the guideline's text, the remaining tasks' titles and briefs, and
  the enabled harnesses with their lists, and written quoted as one shell word. Neither the line
  nor the prompt is yours to edit.
- **The run.** The bundled runner's `assign` command, started with `python3` as the terminal's own
  process at the project root, as every run is, and held as the mission's run until its terminal
  closes. Everything reaches it on its command line, nothing in the terminal's environment: the
  line, one `--title` per remaining task in the task list's order, one `--harness` per enabled
  harness with a `--model HARNESS MODEL` and an `--effort HARNESS EFFORT` per entry of its lists,
  and `--result-file`, naming `result.json` in a directory of the extension's own, made afresh
  under the system's temporary directory with a name opening `gurita-assign-`, so nothing is
  written into the project. For two tasks with Claude Code and Codex enabled, a click starts the
  same run as

  ```
  python3 runner.py assign --line LINE --title 'Add The Parser' --title 'Write The Docs' --harness claude --harness codex --model claude fable --model claude opus --model codex gpt-6-luna --effort claude xhigh --effort claude high --effort codex high --result-file /tmp/gurita-assign-a1b2c3/result.json
  ```

  with `--close-when-finished` after `assign` while `gurita.autoCloseFinishedRuns` is on.

The runner runs the line in its shell session, its print shown in the terminal as it comes, and
checks every entry of the print on its own: a line opening with `Task assignment:` and one JSON
object naming a task's title, a harness, a model, and an effort, the title one of the remaining
tasks, the harness one you have enabled, and the model and the effort in that harness's lists.
Once the line has ended it writes the result file whole and prints its end, such as
`Auto-assign took 2 of 3 remaining tasks`, with one line for each task taken or left and each entry
refused.

The extension reads the result file as soon as it stands, while the terminal still shows that
end, or at the latest when the terminal closes, as a chain's finished file is read (see The
finished file below), and then removes its directory:

- **Every passing entry is kept.** Each task the run took has the harness, the model, and the
  effort its entry named written into the workspace's storage as its kept auto-assign result,
  replacing an earlier one, for the brief the run was handed: once that brief changes, the result
  no longer applies (see The remaining tasks' assignments above). Its row shows `by auto-assign` at
  once, unless a pick of yours stands over it, and no pick is touched.
- **A task left keeps what it had.** A task whose entry failed its check, that more than one entry
  named, or that the print left out is left as it was, keeping its pick, its earlier kept result,
  or the default.
- **Nothing taken.** A line that failed, exiting with a status other than 0 or cut off before its
  end, takes nothing, as does a print holding no readable entry, a result file not in the runner's
  form, and a run whose terminal closed before the file was written. Every task then keeps what it
  had.

The mission's page then says what the run gave, in a notice directly beneath the **Remaining
tasks** heading: `The last Auto-assign run took 1 of 3 remaining tasks.`, or
`The last Auto-assign run took nothing:` and why, then, under
`Left as they were, each keeping its pick, its earlier auto-assign result, or the default:`, each
task left with its reason, such as `the print holds no entry for it`. The notice is kept for the
rest of the extension's session and drawn with every page until the mission's next Auto-assign run
replaces it. A click that cannot start its run, the task list not read or holding no task, the
guideline gone since the page was drawn, or the run's values, the harnesses' lists, or the prompt
not read, starts nothing and shows one error notification,
`Auto-assign of <path> was not started: <cause>`. Auto-assign starts no task run, and **Complete
tasks** starts no auto-assign: a kept result is simply what its task's row reads, and so what the
next task run is handed. Only **Derive and complete tasks** runs the two in turn, after its own
lines (see Derive and complete tasks below).

### Complete tasks and the task run

**Complete tasks**, the action a page lists while its diagram fills **execute tasks**, starts the
task run: it completes the mission's remaining tasks one at a time, each in a fresh session of its
own under the harness, model, and effort its row in **Remaining tasks** shows, a task that stops
being handed to you in that task's own session (see The task run below). Its button stands among
the actions with its description to its right and reads `per-task assignment` beneath its name, the
one variant the shipped recipe holds, named for where each task's setup comes from: its own
assignment. That variant holds no line, so the button's hover text says what
it starts instead of showing lines.

A click resolves every remaining task's assignment there and then, exactly as its row reads it:
its pick, else its kept auto-assign result, else the default, a value passed over falling to the
next source. It then starts one run for the mission, the bundled runner's `loop` command (see The
task run below), as the terminal's own process at the project root, as every run is started. The
whole set reaches the runner on its command line, nothing of it in the terminal's environment:

- one `--task` group per task, in the task list's order, with its title, harness, model, effort,
  and source (`pick`, `auto-assign`, or `default`);
- one `--default` group with the default standing, your own or the shipped Claude Code, `opus`,
  `high`, which the run gives any task it finds with no group of its own, such as one added or
  split while it runs.

For a mission at `pkg/mission_alpha/` with one task picked and one on the default, the click starts
the same run as

```
python3 runner.py loop --mission pkg/mission_alpha/ --task 'Add The Parser' claude fable xhigh pick --task 'Write The Docs' claude opus high default --default claude opus high
```

with `--close-when-finished` after `loop` while `gurita.autoCloseFinishedRuns` is on.

- **Nothing is read after the start.** A pick changed or removed while the run is going counts for
  the next run, not this one, and no auto-assign starts with the run.
- **A task with nothing to fall to stops the run.** A task showing `Unassigned` is handed no group,
  and the default none while it is passed over, so the run stops before that task, saying it has no
  assignment.
- **One run at a time.** While the run goes a click on another action, but for **Pause execution**
  (see Pausing the task run below), queues it directly behind the run, as for any run.
- **Nothing to hand.** A task list that does not read, or settings that cannot be read, start
  nothing and are told in one error notification, `The task run of <path> was not started: <cause>`.

`Complete tasks` holds no `complete-all-tasks` line any more, so it has no variant of its own to
pick in its dropdown. A variant of the project's recipe file or of your own joining it by its
`### Complete tasks` heading, or one stored for it holding lines, is listed in its dropdown beside
`per-task assignment` and, selected, runs its lines as a chain, as any variant does, never as the task run. The plugin's
`complete-all-tasks` stays for you to run by hand or to put in such a recipe of your own. The
Settings window lists the task run under **Variants** as the one shipped variant of `Complete tasks`,
holding no line to edit (see Variants below).

### Derive and complete tasks

**Derive and complete tasks**, listed while a page's diagram fills **derive tasks**, derives the
mission's tasks and completes them from one click. Its one variant, `answer, derive, assign, complete`,
holds the two headless lines of `Derive tasks`, the answer sweep and `derive-tasks`. Once both finished, the
extension runs Auto-assign over the tasks they derived and then the task run, each as a runner
process of its own in a terminal of its own:

- **The chain.** A click starts the bundled runner's `chain` over the two lines, as any recipe's
  run is started, with `--finished-file` naming `finished` in a directory of the extension's own,
  made afresh under the system's temporary directory with a name opening `gurita-chain-`. The
  runner writes that file once both lines finished (see The finished file below). A chain that
  stopped, its sweep or its derive having stopped on its second run too (see A headless line that
  stopped below), writes none, and nothing follows it.
- **The Auto-assign step.** As soon as the file stands, whether or not the chain's terminal still
  waits for a keypress, the extension reads the mission's remaining tasks afresh from its
  `TASKS_TODO.md`, as the chain left them, and starts Auto-assign's run on them exactly as the
  **Auto-assign** button does (see Auto-assign above): the runner's `assign`, its result file read
  and every passing entry kept as that task's auto-assign result.
- **The task run.** Once that result is kept, the extension starts the task run exactly as
  **Complete tasks** does (see Complete tasks and the task run above), every remaining task's
  assignment resolved then, so a task the step took runs on its new result unless a pick of yours
  stands over it.

Each run follows the one before it and takes the mission's place as its run, so the page stays
drawn as running from the click until the task run's end file stands (see When a run ends above),
the run that follows taking the mission over before the one it follows is released at its own end
file, and the runner runs the
chain, the assigning line, or the task run, never two of them at once. The terminal of the run it
followed may still stand, waiting for a keypress, while `gurita.autoCloseFinishedRuns` is off or
after an Auto-assign run that left a task; close it once you have read it.

The step goes one of three ways:

- **No guideline.** While no `task_assignment_guideline.md` stands in the project root, the step is
  skipped and the task run starts at once, each task on its pick, its kept auto-assign result, or
  the default. The task run is handed
  `--notice 'The Auto-assign step was skipped because no task_assignment_guideline.md stands in the project root.'`,
  which it prints in its end, and the page's notice beneath **Remaining tasks** says the same
  until the mission's next Auto-assign run.
- **Nothing taken.** A step that took nothing, its headless line failing, its print holding no
  readable entry, its result file not in the runner's form, or its run ending without writing one,
  stops the chain before the task run. One error notification says
  `The task run of <path> was not started: its Auto-assign step took nothing.`, and the step's end
  in its terminal and the page's notice say why. Look at what it printed first, then pick, run
  **Auto-assign**, or click **Complete tasks** yourself.
- **Some taken.** A step that took only some tasks goes on to the task run. The tasks it left run
  on their pick, an earlier kept result, or the default, and the step's end in its terminal and the
  page's notice name each one with its reason.

With no task remaining after the chain, nothing is assigned, and the task run starts and ends at
once on `Loop finished: no task remains`. A task list that does not read once the chain finished
starts nothing more, shown as `The task run of <path> was not started: its task list could not be read.`,
and a step that cannot start shows `Auto-assign of <path> was not started: <cause>`.

Only the shipped variant runs so, a harness, model, or effort picked on one of its lines in the
Settings window included; with its last line picked onto Claude Desktop alone it runs as a chain
ending in Claude Desktop, with nothing after it, since nothing tells when that session is over. A
variant of the project's recipe file or of your own joining the
recipe by its `### Derive and complete tasks` heading, and every variant stored for it in the
Settings window, a rename's copy, a duplicate, or a `custom N` an earlier version made, runs its
lines as a chain and nothing after them, with no Auto-assign step and no task run, as does a recipe
of your own holding the same lines: no recipe file has a form or a marker for the step or the task
run. To complete the tasks after such a chain, end it with an interactive `complete-all-tasks` line
of your own, or click **Complete tasks** once it has ended.

### Pausing the task run

**Pause execution** stops a mission's task run from its page once the task in flight has finished,
without interrupting that task. It stands on the first of the four mission-wide actions' rows in
the **Actions** list, directly beneath the shipped recipes' rows, on every mission page at every
step, its label alone with no dropdown and, having no entry in the Settings window, no gear. To its
right stands its note, drawn like a recipe's
description, whether or not a run is going:
`Ends the task run once its current task has finished, before the next one starts; the task in flight is never interrupted.`
It is enabled only while that mission's task run is going: the one **Complete tasks** starts, or the
task run **Derive and complete tasks** ends in. It is disabled while no run is going, during the
chain of **Derive and complete tasks** and its Auto-assign step, and during every other run, and its
hover text then says when it is enabled.

Every task run the extension starts is handed `--pause-file` with the path of a pause-request file
of its own, `pause` in a fresh directory opening `gurita-pause-` under the system's temporary
directory, outside the project. The file does not stand when the run starts.

- **Asking for a pause.** A click writes that file. The button then reads **Cancel pause**, and in
  place of the note a line beside it says `A pause is requested: the task run ends once its current task has finished, before the next one starts.`
- **What the run does.** The runner checks the file each time it is about to start a task, so the
  task in flight runs to its end first, its headless retry and its interactive resume included.
  It then ends on `Loop paused on request before task: <Task Title>` (see The task run below).
  A run with no task left finishes as it always does.
- **Withdrawing it.** A click on **Cancel pause** removes the file, so the run goes on to its next
  task, and the button reads **Pause execution** again, its note back beside it.
- **Until the run ends.** The page shows the pause pending until the run ends, at its end file
  (see When a run ends above) or at its terminal's close should that come first, and the file's
  directory is then taken away. With `gurita.autoCloseFinishedRuns` on, a run paused
  on request closes its terminal by itself, as a finished one does. Click **Complete tasks** again to
  go on with the tasks that remain.

The page draws the button and the pending pause afresh after every click, whenever a run starts,
ends, or its terminal closes, and with every redraw. A file that cannot be written or removed is told in one
error notification, `The pause of the task run of <path> could not be requested: <cause>` (or
`withdrawn`), and a task run whose pause-request or session-file directory cannot be made is not
started, `The task run of <path> was not started: its pause request or session file could not be made: <cause>`.

### Each task's session

The extension remembers, for each task a task run has run, the session it ran in: the harness and
the id the session can be reopened by. Every task run the extension starts is handed
`--session-file` with the path of a session file of its own, `sessions.json` in a fresh directory
opening `gurita-sessions-` under the system's temporary directory, outside the project, just before
its `--pause-file`. The file does not stand when the run starts. Just before the session file, the
run is handed `--print-dir ~/.gurita/antigravity-prints`, the folder in which the runner keeps each
Antigravity task's headless print (see Showing a task's thinking below).

- **When a session is reported.** The runner writes the file each time a task's session id is known
  (see The task run below): on Claude Code as soon as it has chosen the UUID, before the session
  starts, and on Antigravity and Codex as soon as the print's first event names the id, while the
  session runs. The task in flight is so known while it still runs.
- **When its task started.** Each task's entry in the file also holds, as `started`, the moment the
  run reached the task, in whole seconds since the Unix epoch: the same moment its sessions hold as
  `GURITA_STARTED`, from which its commit's `Gurita-Duration:` is counted (see The task run below).
  The entry the file lists last is the task in flight, and its `started` is what that task's live
  timer in **Remaining tasks** counts from; the extension holds it in memory only, while the run
  goes, lets it go when the run ends, and never keeps it with the session.
- **Where it is kept.** The extension reads the file while the run goes, five times a second, and
  once more when the run ends, at its end file or at its terminal's close should that come first,
  and keeps each reported session in VS Code's storage
  for the open workspace (the extension's `workspaceState`), under a key of its own,
  `gurita.taskSessions`, as a map from mission path and task title to the session's harness and
  id. It belongs to you on this machine, and survives the run's end, a window reload, and a
  restart.
- **The latest one only.** A task keeps only its latest session: a task started again after a
  stopped run, or a paused one, keeps the session of its newest run in place of the earlier one.
  A headless retry and an interactive resume reopen the same session, so they change no kept session.
- **Nothing in the project.** Nothing is written into the project's tree for it, and no commit
  carries the session: no trailer names it in the task's `Task-completion:` commit, whose
  `Gurita-Duration:` comes from the sessions' own `GURITA_STARTED`, not from this file. The kept
  Antigravity prints stand under your home folder, outside every project.

The session file's directory is taken away once the run ends. A session the runner
could not write into its file is told in one line in the run's terminal and is not remembered; the
run goes on.

### Showing a task's thinking

A task whose session the extension remembers (see Each task's session above) gets a **Show
thinking** button in the mission window's **Tasks** pane, so you can read what the model thought
and did in it, while it runs or after it ended.

- **Which tasks get it.** A remaining task gets the button, on a line of its own beneath its pick
  control, when a session is remembered for its title on the mission: the task in flight of a task
  run, or a task whose run stopped there. A completed task gets it beneath its **Open commit** link
  when a session is remembered for its title, on Claude Code, Codex, or Antigravity. A task with no
  remembered session gets none, and so does one whose transcript does not stand on this machine,
  such as a session run on another computer, a transcript its harness has since cleared away, or an
  Antigravity print you have removed.
- **Where the transcript is found.** A Claude Code session's transcript is
  `~/.claude/projects/<project>/<session-id>.jsonl`, `<project>` the project root's path with every
  character that is not a letter or digit written as `-`, as Claude Code names it, so
  `/Users/you/work/app` gives `-Users-you-work-app`; a transcript not under that name is looked for
  in every directory of `~/.claude/projects/`. A Codex session's transcript is its rollout file,
  `~/.codex/sessions/YYYY/MM/DD/rollout-<timestamp>-<thread_id>.jsonl`, found by the session's
  `thread_id` alone: first in the folder of the day the id was made on and the days either side of
  it, then in every day folder there. Antigravity keeps its conversations in a database of its own
  that nothing else can read, so an Antigravity session's transcript is the headless print the task
  run kept of it: the runner tees each Antigravity task session's `stream-json` print, as it goes, to
  `~/.gurita/antigravity-prints/<conversation_id>.jsonl` as well as to the terminal, under a name
  opening `.gurita-print-` until the print's first event names the conversation, and appends the
  print of the task's one headless retry beneath it. The print so outlives the session and the run.
  Neither the runner nor the extension ever removes a kept print: remove that folder's files by hand
  when you no longer want them, and their tasks lose their buttons. While a task run of the mission goes, the buttons are looked
  at again every second, so the task in flight gets its button as soon as its session is reported
  and its harness has written its transcript, which happens shortly after the session starts.
- **The window.** A click opens the session in a window of its own in the editor area, its tab
  titled `Thinking: <Task Title>` with an eye icon in the mission's colour, on the same editors a
  mission window's tab draws its icon on (see Each mission's and idea's colour above); a second click
  on the same session brings that window forward rather than opening another. The window shows the
  task's title, the harness, the session id, and the transcript's path, and then the whole session in order, one entry beneath
  the other, each under its label: **Prompt**, the line the session was started with, a slash
  command shown as typed; **Context**, what Claude Code added on its own, such as the skill's text;
  **Thinking**, the model's thinking, muted, or the line `Its text is not kept in the transcript.`
  where Claude Code stored only a signature of it; **Message**, each message of the model's; **Tool
  call** with the tool's name and its input; and **Result**, the tool's result, or **Error** where
  the tool reported one. The prompt, the thinking, and the messages are drawn with the extension's
  text renderer, so their paragraphs, `- ` lists, and text between backticks show as such. Context,
  tool input, and results are shown as plain preformatted text, shortened to their first 12 lines
  and at most 1,200 characters, with a line saying how many characters were left out. Claude Code's
  own bookkeeping records in the transcript are not shown.
- **What a Codex session shows.** A Codex session is drawn in the same form from its rollout
  file. **Prompt** is the line you or the task run gave, such as
  `$gurita:complete-task --mission <path> <Task Title>`. **Context** is what Codex added on its
  own: its instructions, the project's `AGENTS.md`, the environment, and the selected skill's
  text. **Thinking** is whatever reasoning the rollout file holds in the clear, which is usually
  only short summary headings, and only when Codex is set to write reasoning summaries (its
  `model_reasoning_summary` setting, which the task run's line does not set). Codex stores
  the model's reasoning itself encrypted, and an encrypted reasoning item is left out, so a Codex
  session may show no thinking at all. **Message** is each message of the model's. **Tool call**
  is each call by its tool's name with its input, which for Codex's `exec` tool is the script it
  ran. **Result** is the tool's output, or **Error** where Codex marked the call unsuccessful.
  Codex's events repeating these, its token counts, and its other bookkeeping records are not
  shown.
- **What an Antigravity session shows.** An Antigravity session is drawn in the same form from the
  print the task run kept, and the window says beneath the session's facts that an interactive
  resume of the task is not teed, so nothing of it appears: what you did with the task after the run
  reopened it for you is not in the window. **Context** opens each print, the first session's and the
  headless retry's, naming the model and the folder the session ran in. **Message** is each of the
  model's answers, the pieces Antigravity prints as it writes one joined into one message.
  **Tool call** is each step's call by its tool's name with its parameters, such as `run_command`
  with its `CommandLine`, drawn once however many events the step prints. **Result** is the tool's
  output, or **Error** where the session or a step reported an error, such as a quota reached.
  The print holds no prompt, so none is shown, and **Thinking** only where Antigravity printed the
  model's thinking, which it usually does not. Its other events, its step and token bookkeeping, are
  not shown.
- **Live.** The window redraws by itself whenever the transcript file changes, looking at it a few
  times a second, so the window of a task that is still running follows its session as it goes. It
  opens at the session's end, and while you stay scrolled to the end a redraw keeps you there, so
  new entries come into view by themselves; scroll up and it stays where you are. A transcript
  removed while the window is open shows "The session's transcript could not be read." with the
  cause beneath it.
- **Nothing started, nothing written.** The button and the window start no run, so the button
  stays enabled while a run is going, and the window offers no control. The window reads the
  transcript only, writes nothing anywhere, and is not reopened after a window reload or a restart.

### Showing the running step's thinking

While a run of a mission or of an idea goes, the status area on its page carries a **Show thinking**
button beside **Show terminal**, so you can read what the model thinks and does in the step running
now, such as deriving the tasks or recommending answers, without looking for its session yourself. It
stands there for the length of every run, a mission's chain, its **Auto-assign** run, and its task run
alike, and every run of an idea, whichever of its window's five buttons started it, a promotion started
from the idea's row included. It leaves with **Show terminal** the moment the run ends, so the headline
of an ended run carries no button.

- **When it is enabled.** For a chain, an idea's run, and an **Auto-assign** run, once the step running is a Claude
  Code step whose session the runner has reported (see Each step's session below) and whose
  transcript stands under `~/.claude/projects/`, which happens shortly after the step starts. During
  the task run, once the running task has a transcript here, on Claude Code, Codex, or Antigravity,
  exactly as the button on that task's own row does; a task reopened for you to go on with by hand
  keeps its session, so the button opens it too. The page looks again every second while the run goes.
- **When it is disabled.** At every other moment, its hover text naming the cause:

  | The step running | The hover text |
  | --- | --- |
  | has no session reported, as when the run has just started or the line names a session of its own | `No session of the running step has been reported.` |
  | has a session whose transcript is not written yet | `The transcript of the running step's session has not been written on this machine yet.` |
  | is a shell step | `The running step is a shell step, which has no thinking to show.` |
  | is a headless line on Codex or Antigravity | `The running step runs on Codex; only a Claude Code step's thinking can be shown here.`, or the same with `Antigravity` |
  | is an interactive line of a chain, on any harness | `The running step's session is open in the run's terminal.` |

  During the task run the first two speak of the running task in place of the step. On an idea,
  **Ask in idea context** and **Give input** on a decision run one interactive line as
  shipped, so the button stands disabled through them with the last text, the session being the one in
  the run's terminal.
- **What a click opens.** The session of the step running at the moment of the click. During the task
  run that is the running task's window, the one its row's button opens (see Showing a task's
  thinking above). For any other step it is a window of the same kind, its tab titled `Thinking:`
  and the skill the step's line invokes, such as `Thinking: derive-tasks`, or, for a line invoking no
  skill, the name of the run, such as `Thinking: Auto-assign`, with the same eye icon in the colour of
  the mission or the idea the run is of. The heading on its page names the
  recipe, the step's place in the chain, and the skill, such as
  `Derive tasks · line 2 of 2 · derive-tasks`, the skill left out where the line invokes none, and
  beneath it stand the harness, the session id, and the transcript's path, then the session, drawn
  and followed live as a task's is.
- **When the run moves on.** A window stays on the session it was opened on, under the same title, and
  says nothing of the run having moved on, its transcript growing no further. Click **Show
  thinking** again once the run is on its next step, or runs a stopped step once more, and the new
  session opens in a window of its own beside the first; where a window is already open on the session,
  the click brings it forward. A window also stays open after its run has ended, until you close it.

## The queue's canvas

The queue lines up what is to run next, across all missions and ideas of the project, so that each
action starts by itself once all it waits for is done. It has one window, an editor tab titled **Gurita
Queue**: a free canvas on which every action you queue stands as a node, and a line from one node to
another has the second wait for the first. The numbered-list icon **Queue** in the title bar of the
side-bar view and of every mission's and idea's window opens it, or brings it forward, and so do the
Command Palette's **Gurita: Queue** and the **Open queue** button of the queue's notifications. It never
opens by itself.

The quickest way in is the normal flow of an idea. Click **Add an action**, pick the idea, and pick
**Promote to mission**. Click the `+` on the node that appears and add **Review requirements** behind it,
then **Derive and complete tasks** and **Finish mission** in the same way. Click **▶ Start flow** on the
first of them, and the four run one after another. Mark them and save them as a flow, and the next idea
needs one drag (see Saving a flow and Using a saved flow below).

The window holds, from its top:

- **The controls of the whole queue.** **Pause queue**, which turns into **Resume queue**; **Add an
  action**; **Clear everything done**, dimmed while nothing is; and **Save as flow**, dimmed while no
  node is marked. Beside them one line says whether the queue runs or is paused.
- **Saved flows**, the palette at the left edge, with every flow you saved.
- **The canvas** itself, which says `Nothing is queued.` while it is empty.
- **The settings** of one node, at the right side, while they are open.

### Moving about the canvas

- **Pan** by dragging the empty canvas or with the wheel, and **zoom** about the pointer with the wheel
  while Ctrl or Cmd is held, or with a pinch on a trackpad, from a fifth of the normal size to two and a
  half times it.
- **Move a node** by dragging it. It moves alone, its lines following, and stays where you drop it. Where
  a node stands never changes what runs or when.
- **See what belongs together** by pointing at a node or selecting it, by a click or with the Tab key:
  the nodes of every other mission and idea are dimmed. A click on the empty canvas, or Escape, selects
  nothing again.

### The nodes

Every node belongs to one mission or one idea and has the same size and the same five lines, each cut to
one line, with everything uncut in its hover text:

1. the title of its mission or idea;
2. the name of its action, as its button carries it;
3. its state;
4. what it is queued on: the question's Short Title, behind the alternative's id where one was chosen,
   the decision, or the first words of the text you typed; empty on an action that takes none;
5. a line on that state: the variant while it waits, or the cause that holds it; the time since it
   started and the task in flight while it runs; and how it ended afterwards. An action that started in
   another variant than the one chosen names both (see What holds an action back below).

A node's colour and border tell its state and nothing else:

| State | What it means | How it is drawn |
| --- | --- | --- |
| `Not started` | It is only laid out: its flow was not started since it was added. | grey, dotted |
| `Waiting` | It is started, and runs once all it waits for is done. | grey |
| `Running` | Its run goes. | the theme's focus colour |
| `Waiting for you` | Its run goes, and a task of it waits for you in the terminal (see A task that waits for you above). | the theme's warning colour |
| `Done` | Its run finished, you counted it as done, or, on a condition, it was decided. | green |
| `Stopped` | Its run stopped, was cut off, or could not be started. What waits for it is held. | the theme's warning colour |
| `Skipped` | The queue passed it over without a run; its last line says why. | grey, dashed |
| `Not recorded` | Its question, or the alternative chosen on it, was gone when its turn came, so nothing was recorded. | the theme's warning colour, dashed |

`Done`, `Skipped`, and `Not recorded` all count as done for whatever waits for the node. A condition is
told from an action by its rounded shape and its two exits (see Branching on a condition below).

What a node offers follows from its state. The controls marked * show only on the node pointed at,
selected, or in focus:

| Control | Where it stands | On which nodes | What it does |
| --- | --- | --- | --- |
| the exit, a small circle | right edge | every node; a condition has two | Drag from it to draw a line. |
| `+` | beneath the exit | every node; on a condition beneath each exit still open | Adds the next action behind this one. |
| `✕` | top right corner | not started or waiting | Removes the node. |
| **▶ Start flow** | top edge | one not started node of each flow holding any | Starts the flow. |
| **Waits for (W)** and **Order (O)** * | bottom edge | not started or waiting | Draw and cut lines from a list (see Working by keyboard below). |
| the box * | left edge | every node; it stays in view once marked | Marks the node, to save it in a flow. |
| **Run again**, **Count as done**, **Remove** | top edge | stopped | See Setting a stopped action going below. |
| **Copy**, **Use again**, **Dismiss** | top edge | not recorded | See Setting a stopped action going below. |
| **Clear done** * | top edge | done or skipped | Clears everything done of its mission or idea. |
| **Open finished mission** * | bottom edge | every node of a finished mission, in place of **Waits for** and **Order** | Opens the finished mission's window. |

### Adding an action

**Add an action** asks first for the mission or the idea, out of the live missions and the ideas not
handed over; with none of either it says `No mission or idea stands to queue an action on.` The `+` on a
node asks nothing of that, since the new node goes on the same mission or idea. Both then ask, one after
the other:

1. **The action.** The list holds every action of the mission or the idea, whatever step it stands at,
   your own and the project's recipes included. For an idea it holds those of the mission it is to
   become too, marked `On the mission the idea becomes`. The condition stands last (see Branching on a
   condition below).
2. **What it is queued on**, the open question, the alternative, or the decision, for an action that
   needs one. An action on the mission an idea is still to become cannot be queued on a question or an
   alternative, since none stands yet.
3. **The variant**, where the queue offers more than one, the one selected on the page marked `Selected`.
   The node keeps it, whatever you select on the page afterwards.
4. **The text**, for an action that takes one, asked for as its button asks for it.

Escape at any of these adds nothing. The new node is only laid out and reads `Not started`; the canvas
moves to show it. From the `+` it stands to the right of its node with a line leading to it; where that
node has left the queue while you were asked, it is added with no line, and a notification says so. From **Add
an action** no line leads to it, and it stands beside the last node added for its mission or idea, or
below everything where that one has none.

The `✕` on a node takes it out again. Nodes that waited for it are not let go by that: their line stays,
leading from nowhere, and holds them until you cut it. A running node cannot be removed.

### Joining actions with lines

Drag from a node's exit to another node to draw a line: the second then waits for the first. A dashed
outline shows the node it would lead to, and let go anywhere else it is nothing. The two may belong to
different missions or ideas, any number of lines may leave a node, and a node with several lines leading
to it waits for all of them. Only a node that has not run yet can be given a line or lose one.

To cut a line, click the `✕` at its middle, which stands on every line leading to a node still waiting.

A line's look tells how far the work has come along it:

| The line | What it tells |
| --- | --- |
| grey | The action it leads from is still to run. |
| in the theme's focus colour | That action runs. |
| green | That action is done, and the work went on. |
| in the theme's warning colour | That action stopped. |
| grey, dashed | No work came along it and nothing waits for it any more: that action was passed over or not recorded, or the condition went the other way. |
| in the theme's warning colour, dashed, leading from nowhere | That action was removed. The line holds its node until you cut it. |

A flow only leads onward. A line that would lead back is refused, naming the actions of the circle, and
an action that is done never runs again. For a part you may need several times, lay out that many nodes,
such as three of **Approve picks and review again** one behind the other. A line is refused as well where
it stands already, where its node has started, and in the cases told under Branching on a condition below.
Each refusal is told in a notification.

### The order actions run in

- **Lines come first.** An action starts once every action that a line leads from to it counts as done.
- **One at a time on one mission or idea.** Where two actions of one mission are free at the same moment,
  the one added first goes first. One that still waits for something else does not keep back a free one
  added later. To have it otherwise, draw a line between the two.
- **Missions and ideas run side by side**, any number of them, unless a line joins them. To carry one
  through after another, draw a line from the last action of the first to the first action of the next.
- **Review rounds that are not needed are skipped.** When **Approve picks and review again** finishes and
  leaves no open question, the further rounds joined directly behind it are skipped, with the note `The
  round before it left no open question`, up to the first other action or condition. This cannot be
  turned off.

### Branching on a condition

A condition is a node that runs nothing and asks one thing, `Open questions left?`: whether its mission
or idea holds an open question. It is the last entry in the list of actions. It has one way in, from the
action whose outcome it asks about, and two exits, **Yes** and **No**, each with a `+` of its own. Draw a
line from each exit to what is to follow on that outcome.

It is decided the moment the action ahead of it is done, also while the queue is paused, and from then on
shows its outcome, the other exit faded. One that could not be decided at that moment, or that no line
leads to, is decided as soon as it can be once its flow is started. On an idea that has become a mission
it asks about the mission. An action that stopped decides nothing: it holds the condition as it holds any node.

- **The way not taken is skipped.** Every node of the same mission or idea that can be reached only by
  that way is marked `Skipped`, with a note such as `Not on the way taken: Open questions left? No`.
- **Where both ways meet the flow goes on**, once the way taken has reached that node.
- **Other missions and ideas are never skipped.** Their nodes take a wait for a skipped one as done.
- **What is refused:** a second line into a condition, a line from both exits to the same node, and, once
  it is decided, a line from the exit not taken.

A condition is not counted among the queued actions on the side bar.

### Starting a flow and pausing the queue

All nodes joined by lines, in whichever direction, are one flow, and a node no line joins is a flow by
itself. Nothing you lay out starts until you click **▶ Start flow**, which stands on one node of each flow
holding any that reads `Not started`. It starts the flow for the nodes it holds at that moment. A node
you add later reads `Not started` until you start the flow again, while the others go on, whatever lines
you draw or cut meanwhile. An action clicked on a mission's or an idea's page needs no start.

**Pause queue** holds the whole queue: runs already going go on to their end, and nothing new starts
until **Resume queue**. A pause starts no flow and undoes no start. An action you start by hand on a page
runs during a pause as at any time.

### The settings of an action

A click on a node opens its settings beside the canvas, and a click on another node has them go on to
that one. They close with their `✕`, with Escape, or as the node leaves the queue. They show in full all
the node holds: its state, its mission or idea with the path, its recipe where that has another name, its
variant and the lines it runs, what it is queued on, its text, what it waits for, and what it came after.

While the node has not run yet, three things are changed there:

- **The variant**, out of those the queue offers now. One the queue cannot take is refused with the
  reason.
- **The question, the alternative, or the decision** it is queued on, out of those standing open now.
- **The text**, with **Edit text**, which opens it in the input panel. **Run** keeps it as typed, and
  **Cancel** changes nothing.

Once the action has started, its settings only tell.

### Working by keyboard

The Tab key goes from node to node and over their buttons. Everything that bears on a run can be done from
a node in focus; only where a node stands is changed by dragging alone.

| Key | What it does |
| --- | --- |
| Enter | Opens the node's settings and moves the focus into them. |
| `W` | On a node not run yet: lists the other actions still to be done, for you to pick one to wait for, or one it waits for already, marked `Waited for now, picking it takes the wait away`. |
| `O` | On a node not run yet: lists the other actions of the same mission or idea, for you to pick one to run before or after. |
| `M` | Marks the node, or takes its mark away. |
| Escape | Closes the settings, the focus going back to the node; on the canvas it also selects nothing again. |

In both lists a condition stands once for each of its exits, and what would lead back is refused as for a
line drawn. A wait for a removed action stands in the list of `W` as `An action no longer in the queue`. Enter on a saved flow in the palette puts it on the canvas.

### Saving a flow

A flow is saved from nodes standing on the canvas:

1. Mark them, in whatever state they are, with the box on each one's left edge or with `M`. **Mark all**
   at the top marks every node of that mission or idea, and **Unmark all** none. The marked nodes are
   always of one mission or idea, so marking a node of another begins anew there.
2. Click **Save as flow** and type a name, or pick a flow saved before, which is then replaced.

The flow keeps each action with its variant, each condition, the lines between them, and how the nodes
stood to each other. It keeps no mission and no idea, and lines to nodes that are not marked are left out.
An action that takes a typed or picked value, such as **Answer** or **Give input**, is left out too, and
the notification names it; no line is drawn past it. To change a saved flow, change such nodes on the
canvas and save them again under its name. No control renames or removes one.

The flows are kept in `~/.gurita/flows.json`, which the extension alone writes, so you have them in every
project on this machine. Nothing of them is written into a project. The extension comes with no flow of
its own, and the palette is empty until you save one.

### Using a saved flow

Drag a flow from the palette onto the canvas. Outlines show where its nodes would land.

- **Dropped on a node, or among the nodes, of a mission or an idea**, it goes to that one, whose nodes
  are outlined and all others dimmed while you drag.
- **Dropped beside them**, it asks for the mission or the idea and lands where you dropped it.
- **Clicked instead of dragged**, it asks the same and finds a place by itself.

Every node of the flow is added as it was saved, whatever step the mission stands at and whatever stands
on the canvas for it already, and nothing is started or joined to what is there. Remove the nodes you do
not want, draw any line to other nodes, and start the flow. Put on an idea, it goes on over the mission the
idea becomes. The nodes keep no tie to the saved flow, so saving that one anew changes none of them.

### What holds an action back

A node's hover text and its settings name all it waits for: the actions that lead to it, a run going on
its mission or idea, the start of its flow, and the end of a pause. These end as told above. Beside them
an action or a condition whose turn has come can be held for a cause of its own, shown in the last line of its node.

Some causes end by themselves, with nothing for you to do:

| The cause | What ends it |
| --- | --- |
| Its mission's scope is held by another started mission. This keeps back only an action that derives, adds, or completes tasks. | That mission's finish. |
| Tasks are just being entered into a mission whose scope overlaps. This too keeps back only such an action. | The end of that run, unless that mission then holds the scope. |
| No variant of it can be queued now, or the recipes no longer hold it. | A variant that can be, looked for every two seconds. |

The others hold until you act. They are told in a notification, and the mission or the idea shows the bell
in the side bar (see A mission or an idea held in the queue under The mission windows above):

| The cause | How you free it |
| --- | --- |
| Its run stopped, was cut off as VS Code closed or reloaded, or could not be started. | **Run again**, **Count as done**, or **Remove** (see below). |
| An action it waits for was removed. | Cut the line leading from nowhere. |
| Its mission was removed without being finished, or its idea without being handed over. | Bring the directory back, or remove the action. |
| Its idea was not promoted to a mission yet, or the handover names no mission. | Promote the idea, or remove the action. |
| It runs on an idea, and a saved flow put it on a mission the queue knows no idea of. | Remove the action. |
| The open questions, the finish of its mission, the handover of its idea, or the scope could not be read. | Mend what the cause names. The queue looks again at the next re-read, such as **Refresh**. |

An action held so holds what waits for it, on through further lines. Everything else goes on, other
actions of the same mission that no line joins to it included.

Two things hold nothing back. An action whose mission is already finished, or whose idea was already
handed over, is skipped with that note, and what waits for it goes on. And an action whose variant can no
longer be queued at its turn starts in the recipe's default instead, or in the first that can be, its
last line naming both, such as `in sonnet high instead of opus high`.

### Setting a stopped action going

A stopped node keeps its place and holds what waits for it until you choose:

- **Run again** runs it from its first line as soon as nothing else of its mission or idea runs and the
  queue is not paused. A run you
  started by hand in a variant the queue cannot take is refused here; start it by hand again.
- **Count as done** marks it `Done`, and what waits for it goes on.
- **Remove** takes it out. What waited for it stays held until you cut the line.

A node reads `Not recorded` where the question of an answer, a chosen alternative, or an idea's input was
gone when its turn came. It holds nothing back, and keeps what you gave it:

- **Copy** puts the text on the clipboard.
- **Use again** asks for an action and opens the input panel on the text. The new node stands behind the
  old one and reads `Not started`, and what still waited there on the same mission or idea waits for it.
- **Dismiss** takes the node out with its text. No other clearing does.

What is done stays on the canvas until you clear it: **Clear everything done** takes out every done and
skipped node, and **Clear done** on such a node those of its mission or idea alone. Neither holds
anything back or lets anything start.

### Actions the queue places itself

- **An action clicked during a run.** While a run of a mission or an idea goes, a click on a button of its
  page, or on the promotion on the idea's side-bar row, puts the action on the canvas directly behind that
  run, already started. What comes next there waits for it, and several keep the order of the clicks.
- **A run you start by hand** gets a node, running, ahead of what waits next on its mission or idea, so
  nothing of that one starts before it ends, and if it stops it holds what follows. It gets none where
  nothing waits there, or where a stopped action already holds all that does.
- **A promoted idea.** Once its promotion has made the mission, the idea's nodes go on as that mission's,
  in their places and with their lines.

The queue draws the lines for these nodes and leads those already standing through them. It sets each at
the nearest free spot and moves no other node.

### What cannot be queued

A queued action starts with nobody there, and the next one starts from its end. So the queue takes no
variant that

- **holds an interactive line**, which needs you in its session. As shipped these are **Discuss**, **New
  task**, **Ask in mission context**, **Ask in idea context**, and **Give input** on an idea's decision.
  Picked for the queue, they are refused with the reason, and their buttons are disabled while a run of
  the mission or the idea goes;
- **ends in Claude Desktop**, whose session never tells its end (see Sending an action to Claude Desktop
  below). It is not offered at all;
- **has a line on a disabled harness**, not offered either.

It is the variant that counts, not the action: one switched to headless lines in the Settings window can
be queued. **New idea** and **Bootstrap the workflow** belong to no mission and no idea and are not
offered, and neither is **Pause execution**, which runs nothing. Everything can still be started by hand.

### What is kept over a reload

The queue is kept in VS Code's storage for the open workspace (the extension's `workspaceState`), for this
project on this machine: every node with its place, its state, its lines, its text, and whether you started
it, and whether the queue is paused. Nothing of it is written into the project.

The queue's runs go only while the project is open in VS Code. A run that was going as the window closed or
reloaded counts as stopped, whatever it had done, its node saying `Cut off as VS Code closed or reloaded`,
and you set it going as any stopped one. Everything else goes on by itself as the project is opened, with
no window of the extension shown.

The queue's window is not reopened after a restart or a reload. The pan, the zoom, and the marks are not
kept: they start afresh each time the window is opened, and also when its tab is shown again after another
one hid it, which brings back only the settings left open. Should a part of the stored queue not be readable, that part is dropped and the
queue is paused, so that nothing starts too early; look the canvas over before you resume it.

## The Settings window

The settings open in a window of their own in the editor area, titled **Gurita Settings** and
belonging to no mission. The **Settings** gear in the side-bar view's title bar, beside
**Refresh**, opens it, or brings it forward when it is already open, so there is never more than
one, and so does the same gear in the editor title bar of every mission's and every idea's window, which runs the same
command, and the Command Palette's **Gurita: Settings**. The small gear beside a button on a
mission's or an idea's page opens the window at that button's action (see The gear beside a button below). You
close it as you close any editor tab, and it has no close control of its own. The window holds
buttons, dropdowns, and the anchors to its sections only: anything you type is asked for in VS
Code's own input box. Every
edit you make in it shows at once on every other surface: the mission pages, their dropdowns and
the buttons that run a recipe by its fixed name, are posted again with their recipes re-read,
and the side-bar view's **New idea** row is redrawn from the variant
it now runs. **Refresh** re-reads the window too, its lists read afresh, without running the
harness check. Like the mission windows it survives a restart or a window reload: when it was
open it comes back in the editor group and tab position it held, redrawn from fresh reads, and a
second one coming back while it is already open is closed.

The window's eight sections stand one beneath the other under their headings: **Harnesses**, **Models
and efforts**, **Default task assignment**, **Auto-assign and guideline runs**, **Task assignment
guideline**, **Answer decision principles**, **Variants**, and **Discord**. Each is set apart from the others as a bordered block of its own,
with space between one block and the next and its heading larger than the headings inside it. Each
opens, directly beneath its heading, on one fixed line saying what it holds, shown whatever the
section's state, before its values are read and when they could not be read included:

- **Harnesses**: `The harnesses a line can run on: what the check found of each, its Gurita plugin,
  and whether its variants are offered.`
- **Models and efforts**: `The models and efforts each harness's dropdowns offer, kept for all your
  projects.`
- **Default task assignment**: `The harness, model, and effort a task runs under when nothing else
  assigns it, kept for all your projects.`
- **Auto-assign and guideline runs**: `The harness, model, and effort each run the extension owns
  starts under, kept for all your projects.`
- **Task assignment guideline**: `Writes task_assignment_guideline.md, the guideline Auto-assign
  follows, in the project root with you, in an interactive session in a terminal under the
  Assignment guideline run's values.`
- **Answer decision principles**: `Trains answer_decision_principles.md, the principles
  recommendations weigh, in the project root from the answers of the missions finished since its
  last training, with you, in an interactive session in a terminal under the Principle training
  run's values.`
- **Variants**: `Every action recipe in alphabetical order, each with its variants: where a variant
  comes from, which is the default, and its lines.`
- **Discord**: `Connects this project to a Discord server through a bot of its own: its token, the
  server, the category, and who may act, kept for this project alone.`

Beneath the window's own heading a row of anchors, one per section named by its heading and in the
sections' order, sticks to the top of the window as you scroll, over the editor's background. A
click on an anchor scrolls its section into view beneath the row, opening it first when it is
collapsed. Every section can be collapsed and expanded by its heading: a click anywhere on the
heading, or on the mark before its name (`▾` while expanded, `▸` while collapsed), toggles it, and a
collapsed section keeps its heading and its line saying what it holds and hides the rest. Every
recipe under **Variants** collapses and expands the same way by its own heading, a collapsed recipe
showing its heading alone. The sections open expanded and the recipes under **Variants** collapsed
by default. The window keeps each section's and each recipe's state with VS Code's own webview
state, beside the value naming the window that restores it, so the state survives hiding and
showing the tab and a restart or window reload that brings the open window back; a window you close
and open again starts from the defaults. Collapsing and navigating change nothing the window
stores in `~/.gurita/variants.json` or anywhere else.

The command behind the gear, `gurita.openSettings`, can also open the window at one place, whether
the window is not open yet, open, or open in a hidden tab, and the gear beside a button on a mission's
or an idea's page opens it at that button's action in the same way. What the command takes as its argument says where:

- `{ "recipe": "<recipe name>" }` opens it on that recipe under **Variants**, named by its recipe
  name, such as `discuss-new-task` for **New task**. The recipe is expanded, its expansion kept as a
  click on its heading keeps it, and scrolled into view; every other recipe stays as it stood, and
  no variant is marked. A text in the filter box (see Variants below) is cleared when it would hide
  the recipe or any of its variants, a **Deleted** one included, and otherwise left. A name no listed
  recipe carries opens the window at **Variants**.
- `"run-assignments"` opens it at **Auto-assign and guideline runs**, whose first values are
  **Auto-assign**'s.
- `"discord"` opens it at **Discord**, as **Open Discord settings** on a fault's notification does.

The section is opened first when it is collapsed, and the place stays in view while the window is
still filling in above it, until you scroll. With no argument, as from the gear and the Command Palette, or with any other,
the command only opens the window or brings it forward.

Under
**Variants** each recipe is headed
by the name its action carries on the pages and in the side bar (see Variants below), collapsed until you expand it. Beneath each such heading every variant, a **Deleted** one included, is drawn as a
card of its own: indented under the heading, with a vertical line down its left edge and space
between one card and the next, the card holding the variant's name, where it comes from, its
controls, and its line editor. The cards only set the recipes apart from their variants; they
change no control and nothing the window stores.

### The harness check

Under **Harnesses** the window lists Claude Code, Antigravity, and Codex, each with the result of
the harness check, and, in a local macOS window, Claude Desktop fourth (see Claude Desktop's row
below). The check is the packaged `harness_check.py`, beside `runner.py`, which the
extension runs with `python3` from the project root. In one session of the shell the runner
starts its chains in, it looks up each harness's CLI (`claude`, `agy`, `codex`) and, when found,
reads which Gurita copy that harness has installed (`claude plugin list --json`,
`agy plugin list --json`, `codex plugin list -m gurita --json`). The extension then compares each
installed copy's version with the plugin version the package was built from, the one
recorded in the package's `bundled/plugin_version.txt`, as a minimum: a copy equal to or
newer than it passes and an older one fails, the versions ordered as bare MAJOR.MINOR.PATCH, and a
version in any other form failing. The check compares with that packaged version alone and reads
nothing over the network. Beside each harness the window either says that every check passes,
with the version installed, or names the first of the three checks that failed:

- **CLI not found**: the runner's shell finds no such command.
- **Gurita plugin not installed**: the harness lists no Gurita copy for the project, or its
  listing could not be read, the reason shown after the check's name. A copy the harness lists
  installed but disabled is told apart from this, as described below.
- **Installed version older than the packaged one**: the installed and the packaged versions
  are both shown.

Directly before that text every harness with a result carries a status icon: `✓`, in the theme's
passed colour, while every check passes, and `✗`, in the error colour the failing text is drawn in,
while one fails. The icon and the text stay together where a narrow window wraps the row. No icon
is drawn while the check runs or when it could not run, a row then showing no result at all.

For Claude Code the check also reads at which scopes a `gurita@gurita` copy applying to the
project is installed: the `user` scope, and the `project` and `local` scopes recorded for the
project root, copies recorded for other project roots not counting. The most specific of them,
`local` over `project` over `user`, wins, and `harness_check.py` prints every such scope, the
winning one first, together with which scope won and whether its copy is disabled. Beside Claude
Code the window then names the scopes: the winning scope first, as the one in effect, and the
others after it as also installed, for example `In effect at project scope; also installed at
user scope.` It shows one version, the winning copy's, and none for a scope that does not win.
When the winning copy is disabled, its scope is marked disabled, even beside an enabled copy at a
less specific scope, and in place of **Gurita plugin not installed** the window says the copy in
effect is disabled and must be enabled in Claude Code itself, through its `/plugin` menu or
`claude plugin enable`; the window adds no control of its own to enable it.

Antigravity and Codex likewise each report a disabled copy as a state of its own, installed but
disabled, beside not installed and installed: `harness_check.py` prints `disabled` for every
harness, true when Antigravity's `gurita` entry or Codex's installed `gurita@gurita` entry reads
`enabled` false. In place of **Gurita plugin not installed** the window then says the copy is
disabled and must be enabled in the harness itself, on Antigravity with `agy plugin enable gurita`
and on Codex through its own plugin settings, and again adds no control of its own to enable it.

For Claude Code and Codex the check also reads where the Gurita plugin comes from, in the same
session (`claude plugin marketplace list --json`, `codex plugin marketplace list --json`). The
plugin comes from another source when the marketplace named `gurita` is not the harness's
distribution repository, `uHappyLogic/gurita-claude` or `uHappyLogic/gurita-codex` at any ref,
for example a local checkout registered as a directory marketplace under the same name, or when,
with that marketplace not another source, Claude Code's copy applying to the project is read from
a folder or Codex's copy names another marketplace source; no `gurita` marketplace counts as no
other source. `harness_check.py` prints Claude Code's and Codex's `source`, null for the
distribution repository and otherwise the source found, for example `the directory
/path/to/checkout`, and a marketplace listing that cannot be read is reported like an unreadable
plugin listing. Beside the harness the window then states the source found and the CLI commands
that would switch the harness to its distribution repository, for example for Claude Code:

```
claude plugin marketplace remove gurita
claude plugin marketplace add uHappyLogic/gurita-claude
claude plugin install gurita@gurita --scope user
```

The marketplace's removal uninstalls the copies installed from it, so Claude Code's commands
install the copy again at each scope one was detected at, and Codex's end with
`codex plugin add gurita@gurita` when a copy is held, enabled or disabled. The status line and
its checks are unchanged by the source. Antigravity's listing names no source, so its copy is
reported as before.

Claude Desktop's row stands only where the extension host runs on macOS in a local window,
`process.platform` reading `darwin` and the window having no remote name. In a local Linux or
Windows window and in every remote window (Remote-WSL, SSH, a dev container) the window draws no
Claude Desktop row, no harness dropdown offers it, and no action can be sent to it (see Sending
an action to Claude Desktop below). The rule is fixed and read from the window, with no probe of
the application. Claude Desktop is an application rather than a CLI, so `harness_check.py` does
not cover it, and its row makes one check of its own in place of the CLI check: whether Claude
Desktop is installed, read from its application bundle at `/Applications/Claude.app` through the
file system, never through a command in the shell, and made each time the harness check runs.
The row then reads `Installed: Claude Desktop <version> at /Applications/Claude.app.`, the
version taken from the bundle's `Contents/Info.plist` as information only and compared with
nothing (`Installed: Claude Desktop at /Applications/Claude.app, its version not read.` when the
bundle holds none), or, when no bundle stands there, **Application not found**:
`Application not found: no Claude Desktop at /Applications/Claude.app.` The row makes no plugin
check and no version check of a Gurita copy, names no scope or source, and carries no
**Install** or **Update** control; it keeps its status icon and its toggle
(see Enabling and disabling harnesses below). A failed presence check is drawn on the row alone:
the side-bar view's plugin notice row never counts Claude Desktop.

The check runs in the background as soon as the side-bar view first shows after the extension
starts, or the first time you open the Settings window, when that comes first. Its
result is kept in the extension, with no timestamp and nothing stored, for the rest of that
session: opening the window, closing it and opening it again, or showing it again after it was
hidden, shows the result kept without the check running again. **Check again** in the window runs
it afresh, and so does the end of an install or update run.
Neither **Refresh** nor any re-read runs it; a restart or a window reload ends the session, so the
check runs again on the view's next first showing. A failed check is shown here and, for the
harnesses that count, by the side-bar view's plugin notice row (see The plugin notice row above),
and nowhere else. The mission pages still draw every variant and
the buttons that run a recipe of a fixed name exactly as they would if every
check passed, and a click runs the lines as written. When the check cannot run at all, the window
shows one line saying so, with the cause beneath it.

### Installing and updating the plugin

Beside every harness whose check found its CLI and that has an install to offer, the window draws
an **Install** control. Antigravity and Codex are offered one while they hold no Gurita copy,
installed per-user, the only scope they support. Claude Code is offered one while any of its three
scopes, `user`, `project`, and `local`, holds no copy applying to the project, whether that scope
is more or less specific than the copy in effect; a scope already holding an applying copy is
reached through **Update** instead, and a disabled copy's scope counts as held. With no workspace
folder open, Claude Code is offered `user` alone, and project and local are not mentioned. No
**Install** is drawn for a disabled Antigravity or Codex copy, which must be enabled in the
harness itself, for a copy or `gurita` marketplace from another source, whose switching commands
the window states instead, or for a harness whose listing could not be read. A click starts the
install at once, with no confirmation. On Antigravity and Codex the run starts straight away. On
Claude Code, VS Code's own quick pick first lists the scopes on offer, each with one line saying
where an install there is recorded: `user` in your user settings, `project` in the project's
shared `.claude/settings.json`, and `local` in the project's local settings. The install runs at
the scope you pick, and dismissing the pick installs nothing; nothing is selected or stored on the
page. While any install or update run is going, every **Install** control is drawn disabled. The
window offers no uninstall control.

The control's text says what a click does there. Where it stands alone on its row it reads
**Install**: on Antigravity and Codex always, since they are offered an install only while they
hold no copy, and on Claude Code while no **Update** is drawn beside it, no scope holding an
applying copy or the copy in effect being disabled. Where Claude Code's stands beside **Update**,
one scope holding a copy and another still free, it reads **Install at another scope…**, the
ellipsis marking the scope pick that follows. Either way its hover text names the scopes on offer,
and the click, the pick, and the run are the same.

Beside every harness whose check found its CLI and an installed Gurita copy, the window draws an
**Update** control. It is offered whether or not the installed version differs from the packaged
one, the check line beside it still saying which, and it is drawn the same, enabled, either way.
No **Update** is drawn for a harness whose CLI was not found or that holds no copy, for a copy
installed but disabled, Claude Code's copy in effect included, or for a copy whose plugin or `gurita`
marketplace comes from another source, whose switching commands the window states instead. A
click starts the update at once, with no confirmation, the click itself being your consent. On
Claude Code the update acts at every scope a copy applying to the project was detected at, the
`user` scope and the `project` and `local` scopes recorded for the project root, taken in the
order user, project, local, and you choose nothing about scope; Antigravity and Codex take none.
While any install or update run is going, every **Update** control is drawn disabled, as
**Check again** is.

An install or update of the Gurita plugin that the window starts runs in a terminal of its own,
opened and shown as a recipe run's terminal is. The terminal's own process is the packaged
`install_plugin.py`, beside `runner.py`, run with `python3` at the project root (the home
directory when no folder is open) and given the harness, `install` or `update`, the project root,
each Claude Code scope it acts at, and `--wait`. The script first reads the tag of the latest
published release of the harness's distribution repository, then installs or updates the plugin
at that tag by the harness's own install path, and at the end waits for a keypress, so its output
and any prompt stay visible and answerable in the terminal until you dismiss it. Run by hand
without `--wait`, it exits as soon as it is done.

Only one install or update runs at a time. The extension keeps a note of the run going for the
rest of its session, until the run's terminal closes: meanwhile the window says beneath the
harnesses which harness the plugin is being installed or updated on, draws **Check again**
disabled, and starts no second run, a request that still reaches the extension showing a
notification and bringing the running terminal forward. When the terminal closes, the extension
reads the run's exit status from it and reports how the run ended in a notification. A success,
status 0, is an information notification, for example `The Gurita plugin was installed on Claude
Code.`, followed by the one sentence `Running sessions of that harness must be restarted to use
the new copy.`, whether or not the version changed. Any other status is an error notification
naming the status, and so is a failed release lookup, which the script reports in the terminal
before exiting non-zero with no install, update, or marketplace command run. Either way the
window then runs the whole harness check afresh, for every harness, as **Check again**
does, and its result replaces the one kept.

### Enabling and disabling harnesses

Beside each harness the window also shows whether it is enabled, as one toggle at the right of its
row: a switch drawn on, its knob at the right over the theme's button colour, while the harness is
enabled, and off, its knob at the left, while it is disabled. The toggle carries no text, neither
the state as a word nor a button naming the change: a click switches the harness, and its hover
text says what that click does. It keeps its place on the first line of its row however narrow the
window is, the rest of the row (the name, the check's result, the scopes, and **Install** and
**Update**) wrapping beside it, never the toggle beneath them. Every harness starts enabled, whatever its
check reports and whatever recipes run on it, and stays enabled until you disable it; the check
never changes it. The state is kept in your per-user variant store, `~/.gurita/variants.json`, in
the part of that file set aside for harness values, its `harnesses` object, as
`"<harness>": { "enabled": false }` keyed `claude`, `antigravity`, `codex`, or `claude-desktop`, so it lasts across
every window, the editor, and every project. When the file cannot be read, the window says so with the
cause beneath it and draws no toggle.

Disabling a harness acts on the mission pages' recipe lists alone. A variant with at least one
line on a disabled harness (a line opening with `claude`, `agy`, `codex`, or `claude-desktop`) is
left out of the list, mixed variants included, so it leaves its recipe's dropdown and a click on it starts
nothing, and a recipe every variant of which is left out loses its button. Where the variant
selected for a recipe or its default is left out, the button stands on the default if that
variant is still listed and otherwise on the first listed variant; the remembered selection is
kept and comes back once the harness is enabled again. The buttons that run a recipe by its fixed
name (on the question card and its alternatives, **New task**, and **Ask in mission context**) are reached the same way: such a variant leaves the dropdown beside the button and a
click on it starts nothing, the button stands on its default or its first remaining variant as a
recipe button does, and a button left with no variant stays drawn but disabled, with no dropdown
beside it, until the harness is enabled again. The side-bar view's **New idea** row
leaves such a variant out of its QuickPick the same way, and left with no
variant reads `no variant enabled`. In a window where Claude Desktop is not offered, any but a
local macOS one, a variant with a line opening with `claude-desktop` is left out the same way
whatever Claude Desktop's state, its remembered selection kept and coming back in a local macOS
window.

### Model and effort lists

Under **Models and efforts** the window holds each harness's model list and its one effort list
for the whole harness, Claude Code, Antigravity, and Codex alike, built afresh every time the
window opens in three layers, and the extension queries no harness for any of them.

- **The shipped lists.** The extension ships a model list and an effort list for each of the
  three, holding the values the shipped recipe file's lines carried when the lists were fixed:
  `fable`, `opus`, and `sonnet` with `xhigh`, `high`, and `medium` for Claude Code,
  `claude-opus-5-5` with `high` for Antigravity, and `gpt-6-luna` with `high` for Codex. They
  stand whatever the recipe files hold, so no list shrinks when a line leaves the shipped file:
  Antigravity's and Codex's lists keep their values though no shipped line carries them any more.
- **The values the lines carry.** The values the lines of the shipped recipes, the project's
  recipe file, your own recipes, your stored variants (those under a recipe name no recipe file
  holds included), and the variants a pick changed carry are still read and merged in after
  the shipped ones, in the order they first appear, a value the shipped list already holds not
  listed twice: `--model` and `--effort` on a `claude` or `agy` line, and on a `codex` line `-m`
  for the model and the config override `-c model_reasoning_effort=<level>` for the effort. The
  override is read in the `--config` spelling too (`--config model_reasoning_effort=high`,
  `--config=model_reasoning_effort=high`), a level written as a quoted TOML string
  (`-c 'model_reasoning_effort="high"'`) is read without its quotes, and a `-c` naming another key
  is no effort; `--effort` on a `codex` line is not Codex's effort and is not read. A line of your
  own on `gpt-5.5` therefore gives Codex the models `gpt-6-luna` and `gpt-5.5`, in that order.
- **Your overlay.** Your additions and removals, described below, are laid over the merged list.

The list keeps no record of which model takes which effort. Claude Desktop has no model or effort
list, since no value a line could carry for it reaches a Desktop session (see Variants below).

Each entry is drawn as a chip, a small rounded label holding the value and a small **×** remove
control (named `Remove <value>`), which takes the entry out of the offer, a shipped entry
included; no full-size **Remove** button stands beside a value. Each list has one **Add model** or
**Add effort** control after its chips, which asks for an entry the list does not offer yet in VS
Code's own input box; the box refuses an empty entry and one the list already offers. Your additions and removals are stored as an overlay on the merged lists in the
`harnesses` part of `~/.gurita/variants.json`, as `addedModels`, `removedModels`, `addedEfforts`,
and `removedEfforts` beside the harness's `enabled` state: an addition follows the merged entries
in the order you added it, and a removal leaves the offer even while a shipped list or a line
still holds it. Adding a removed entry back takes it out of the removals, and removing an entry
you added takes it out of the additions. No recipe file is written. When the
lists cannot be read, the window says so with the cause beneath it.

The block of a harness that cannot run at all is dimmed: one whose CLI the harness check did not
find, or one you disabled under **Harnesses**. Beneath the harness's name the block then says
which on one line, `Cannot run: disabled under Harnesses.` or `Cannot run: CLI not found, the
runner's shell finds no codex command.` (naming that harness's command), the two joined with `, and` when both hold. Only the
block's labels (the harness's name and **Models** and **Efforts**) and its values are dimmed: the
small **×** remove controls and **Add model** and **Add effort** stay at full strength and work as
in any other block, so you can still shape the lists of a harness you mean to install or enable
again. The dimming follows the check and your switch as each is posted: a check that finds the
CLI, or enabling the harness, takes it away. A failing plugin check dims nothing, whether the
harness's Gurita copy is not installed, disabled, unreadable, or older than the packaged one,
since the harness itself can still run; the variant cards under **Variants** and the mission pages
are drawn as before whatever a harness's state.

### Default task assignment

Under **Default task assignment** the window holds your default: the harness, the model, and the
effort a task runs under when nothing else assigns it. It is drawn as three dropdowns,
**Harness**, **Model**, and **Effort**, each standing on the default's own value.

- **Harness** offers Claude Code, Antigravity, and Codex, as many of them as are enabled under
  **Harnesses**, in that order. Claude Desktop is never offered, in any window, since it takes no
  model or effort.
- **Model** and **Effort** offer that harness's model list and its whole effort list from
  **Models and efforts**. A value the default carries that a list no longer holds is offered too,
  standing as it is until you pick another. Nothing checks a model against an effort.

Until you set one, the default the extension ships stands: Claude Code, `opus`, `high`. The window
says so above the dropdowns. Your first pick in any dropdown sets your own default, and every pick
writes the harness, the model, and the effort together.

- **A harness pick** moves the default onto that harness's first listed model, and keeps its
  effort where that harness's effort list offers it, otherwise taking the first listed. Picking
  Codex from the shipped default gives `gpt-6-luna` at `high`. A harness whose model or effort list
  is empty cannot be picked, and an error notification says which list is empty.
- **A model or effort pick** changes that one value. Picks are taken only while the default's
  harness is enabled. While it is disabled the window says so and draws **Model** and **Effort**
  disabled, the default standing as it is until you pick an enabled harness.

Your default is kept in your per-user variant store, `~/.gurita/variants.json`, as its
`defaultAssignment` part, beside the `harnesses` part:

```json
"defaultAssignment": { "harness": "codex", "model": "gpt-6-luna", "effort": "high" }
```

`harness` is `claude`, `antigravity`, or `codex`. The default holds for every window and every
project of yours, and the extension reads it from that file alone, with no model run. Nothing is
written into a project's tree. Every remaining task that no pick or auto-assign result assigns
shows the default in its mission window, and a pick here shows there at once (see The remaining
tasks' assignments above). When the part is not in that form, for example naming
`claude-desktop` or an empty model, the window says so with the cause beneath it and draws no
dropdown. Each of the three runs the extension owns whose own values are unset runs under your
default too (see Auto-assign and guideline runs below).

### Auto-assign and guideline runs

The extension owns three runs of its own: the run that assigns a mission's remaining tasks a
harness, a model, and an effort (**Auto-assign**), the run that writes or updates the assignment
guideline, `task_assignment_guideline.md` in the project root (**Assignment guideline**), and the
run that trains the principle store, `answer_decision_principles.md` in the project root, from the
missions finished since its last training (**Principle training**). None is a line you edit: the extension composes each run's line from three values
alone. Under **Auto-assign and guideline runs** the window holds those values for each run, headed
by its name, as three dropdowns, **Harness**, **Model**, and **Effort**, each standing on the
value the run starts under.

- **Harness** offers Claude Code, Antigravity, and Codex, as many of them as are enabled under
  **Harnesses**, in that order. Claude Desktop is never offered for any of the three runs, in any window.
- **Model** and **Effort** offer that harness's model list and its whole effort list from
  **Models and efforts**, a value the run stands on that a list no longer holds offered too.

While a run's three values are unset, the run runs under your default task assignment as it stands
when the run starts, or under the shipped Claude Code, `opus`, `high` while you have set no
default either. The three are taken together from that one source, never one value from it and
another from elsewhere. The window says which the run follows above its dropdowns, and the
dropdowns stand on its values, moving with your default whenever you pick another. Your first pick
in a run's dropdowns sets that run's own values, starting from the ones it stood on, and from then
on they replace the default for that run alone: a later default leaves the run as it is, and the
other runs, while unset, still follow the default.

Every pick writes the run's harness, model, and effort together, and the values are always picked
from the lists:

- **A harness pick** moves the run onto that harness's first listed model, and keeps its effort
  where that harness's effort list offers it, otherwise taking the first listed. A harness whose
  model or effort list is empty cannot be picked, and an error notification says which list is
  empty.
- **A model or effort pick** changes that one value, and keeps the other where the harness's list
  holds it, otherwise taking its first listed. Picks are taken only while the run's harness is
  enabled. While it is disabled the window says so and draws **Model** and **Effort** disabled, the
  run standing as it is until you pick an enabled harness.

Each run's values are kept in your per-user variant store, `~/.gurita/variants.json`, as one entry
of its `runAssignments` part, beside the `defaultAssignment` part, and only once you have set them:

```json
"runAssignments": {
  "assign": { "harness": "codex", "model": "gpt-6-luna", "effort": "high" },
  "guideline": { "harness": "claude", "model": "fable", "effort": "xhigh" },
  "training": { "harness": "claude", "model": "opus", "effort": "high" }
}
```

`assign` is the run that assigns a mission's tasks, `guideline` the run that writes the
guideline, and `training` the run that trains the principle store, and `harness` is `claude`, `antigravity`, or `codex`. The values hold for every window
and every project of yours, and nothing is written into a project's tree. An entry not in that
form, for example naming `claude-desktop` or lacking its effort, is never filled in from the
default: the window says the run's values could not be read, with the cause beneath it, and draws
no dropdown for that run, the other runs drawn as they read. The guideline run itself is started from
**Task assignment guideline**, below, and the Auto-assign run from a mission page's **Auto-assign**
(see Auto-assign above).

### Task assignment guideline

The guideline Auto-assign follows is one file, `task_assignment_guideline.md`, directly in the
project root, committed with the project and shared by everyone who works on it; a mission page's
**Auto-assign** stays disabled until it stands. Under **Task
assignment guideline** the window says whether that file stands in the project root and draws one
control that starts the run writing it with you: **Write the guideline** while no such file stands,
and **Update the guideline** once one does. The control is drawn disabled while no folder is open,
there being no project root to write the guideline in, and while a guideline run is going.

A click starts the run at once, with no confirmation. As the run starts, the extension judges
afresh which write it makes and composes its line, reading nothing else: the run is handed no saved
pick, and the extension reads neither the workspace's storage nor git for it.

- **The write.** While no `task_assignment_guideline.md` stands in the project root the run is a
  first write, and once one stands it is an update. The prompt has the session follow that part
  alone.
- **What it learns from.** The run learns from the completed tasks' `Task-completion:` commits
  alone, which its session reads itself with the bundled missions tool. A first write reads every
  completed task. An update reads only the tasks completed since the last commit touching the file,
  every one while no commit has touched it yet, and asks you only about kinds of work that are new or
  whose tasks ran under values other than the kind's preferred ones. Of each commit's trailers the
  session takes `Gurita-Harness:`, `Gurita-Model:`, and `Gurita-Effort:` as the record of what the
  task ran under and gives `Gurita-Source:` no weight, so it judges a task by what it ran under, not
  by whether a pick, Auto-assign, or the default gave it. Your saved picks stay stored as they are
  (see Picking a task's assignment), and none is read here.
- **The line.** The run is one interactive line, composed from the **Assignment guideline** run's
  three values as they stand when it starts (see Auto-assign and guideline runs above), in its
  harness's interactive form: `claude PROMPT --dangerously-skip-permissions --model MODEL --effort
  EFFORT`, its `agy -i PROMPT …` twin, or the bare `codex PROMPT
  --dangerously-bypass-approvals-and-sandbox -m MODEL -c model_reasoning_effort=EFFORT`, each ending
  in the `# interactive` mark. PROMPT is the extension's own guideline prompt, the bundled
  `guideline_prompt.md`, filled with the write and the bundled missions tool's path, and written
  quoted as one shell word with nothing in it rewritten. Neither the line nor the prompt is yours to edit.

The run goes in a terminal of its own, opened and shown as the install and update runs' terminals
are. Its own process is the bundled `runner.py`, started with `python3` at the project root as
`runner.py chain [--close-when-finished] -- LINE`, so the runner runs the line in its shell session
as a chain's interactive line and you answer the session in the terminal. The session reads the
completed tasks' `Task-completion:` commits, asks you what each kind of
work should run under, writes `task_assignment_guideline.md`, and commits that one file once you
agree; the extension itself writes nothing into the project. When the run's terminal closes, every
mission window is drawn again too, so its **Auto-assign** follows whether the guideline now
stands. `--close-when-finished` is passed
while `gurita.autoCloseFinishedRuns` is on (see Closing a finished run's terminal), so the terminal
closes by itself once you leave the session.

Only one guideline run goes at a time. The extension keeps a note of it for the rest of its
session, until its terminal closes: meanwhile the part says the guideline is being written or
updated, its terminal showing the run, and draws its control disabled, and a request that still
reaches the extension starts nothing, showing the notification `A run writing or updating the task
assignment guideline is already going.` and bringing the running terminal forward. The note is a
note of its own: an install or update run going leaves the control enabled, and a guideline run
going leaves **Install**, **Update**, and **Check again** as they are. When the terminal closes the
part is drawn again, saying whether the guideline now stands. A request that cannot start its run,
no folder being open or the run's values or the prompt not read, shows one
error notification beginning `The task assignment guideline run was not started:` with the cause,
and starts nothing.

### Answer decision principles

Under **Answer decision principles** the window says on one fixed line whether the principle store,
`answer_decision_principles.md`, stands directly in the project root: `No
answer_decision_principles.md stands in the project root yet: a training writes it from the new
missions.` while it is absent, and `answer_decision_principles.md stands in the project root: a
training updates it from the new missions.` once it stands. Beneath it the window prints how many
finished missions are new since the store was last trained, as `1 finished mission is new to train
from.` or `N finished missions are new to train from.`, and while none is, the one neutral line `No
finished mission is new to train from.`, which names no last training and reads the same whether a
training has ever run or not. A finished mission counts once its `Mission-finish:` commit comes
after the latest `Principle-training: answer_decision_principles.md` commit, every finished
mission counting while there is none, and a live mission never counts. The extension takes the
count from the print of the bundled missions tool's `untrained` query, run with `python3` from the
project root, and runs no git of its own for it; a count that could not be read is shown as `The
count of new finished missions could not be read.` with the cause beneath it. With no folder open
the section says `No folder is open, so there is no project root to train the principles in.`

The section draws one control, **Train the principles**, which reads the same with or without a
store: whether the run writes the store first or updates it is told only by the line above. A click
starts the principle training run (below) at once, with no confirmation. The control is drawn
disabled while no folder is open, while a training run is going, which the section then names,
`Training the principle store… Its terminal shows the run.`, while the count is zero, and while it
could not be read; it is enabled from a count of one, a store standing or not.

The count is read afresh at exactly three moments: every time the window opens or is shown again,
on **Refresh**, and when a training run's terminal closes. Nothing else reads it while the window
stands open, and the window does not follow the git log, so a mission finished meanwhile shows
only after one of those moments.

### Principle training run

The principle store, `answer_decision_principles.md` directly in the project root, is trained by
the plugin's own skill, `train-principle-store`, from every mission finished since its last
training. The extension starts that skill as a run of its own from the Settings window, holding no
prompt of its own for it: the skill finds the missions it reads, consults you, and commits the
store itself, and the extension writes nothing into the project.

- **The start.** **Train the principles** under Answer decision principles (above) starts the run.
  A request that cannot start it, no folder being open or the run's values not read, shows one
  error notification beginning `The principle training run was not started:` with the cause, and
  starts nothing.
- **The line.** The run is one interactive line, composed from the **Principle training** run's
  three values as they stand when it starts (see Auto-assign and guideline runs above), in its
  harness's interactive form, its prompt the installed skill alone with no argument:
  `claude "/gurita:train-principle-store" --dangerously-skip-permissions --model MODEL --effort
  EFFORT`, its `agy -i "/gurita:train-principle-store" …` twin, or the bare
  `codex '$gurita:train-principle-store' --dangerously-bypass-approvals-and-sandbox -m MODEL -c
  model_reasoning_effort=EFFORT`, each ending in the `# interactive` mark. The line is not yours to
  edit. Nothing else is read as it starts: no git command runs.
- **The terminal.** The run goes in a terminal of its own, named `Gurita: train the principle
  store`, opened and shown as the guideline run's is: its own process is the bundled `runner.py`,
  started with `python3` at the project root as `runner.py chain [--close-when-finished] -- LINE`,
  so you answer the session in the terminal, and `--close-when-finished` is passed while
  `gurita.autoCloseFinishedRuns` is on.
- **One at a time.** The extension keeps a note of the run for the rest of its session, until its
  terminal closes: meanwhile a request to start another starts nothing, showing the notification
  `A run training the principle store is already going.` and bringing the running terminal
  forward. The note is a note of its own: a guideline run or an install or update run going
  neither refuses it nor is refused by it. When the terminal closes the note is cleared and the
  Answer decision principles section is drawn again, the store's line and the count read afresh.

### Variants

Under **Variants** the window lists every recipe with its variants, read afresh every time the window
opens: the chains, the eight recipes the buttons and rows outside the recipe list run by their fixed names, the four that work on an existing idea,
and the recipes and variants of the project's recipe file and of your own recipe file. Each of
those twelve is named after its skill, so its entry is headed by the name its button or row carries, with
the recipe's name in smaller, muted text beside it:

| Heading | Recipe |
| --- | --- |
| **Answer** | `answer-open-question` |
| **Answer with this alternative** | `answer-open-question-with-alternative` |
| **Ask in idea context** | `discuss-in-mission-idea-context` |
| **Ask in mission context** | `discuss-in-mission-context` |
| **Bootstrap the workflow** | `init-mission-base-workflow` |
| **Discuss** | `discuss-open-question` |
| **Give input**, on a decision | `discuss-in-mission-idea-context-on-decision` |
| **Give input**, on an open question | `discuss-mission-idea-open-question-with-input` |
| **New idea** | `discuss-new-mission-idea` |
| **New task** | `discuss-new-task` |
| **Promote to mission** | `promote-mission-idea-to-delivery` |
| **Review idea** | `review-mission-idea` |

The two **Give input** entries carry the same heading, and the recipe name beside it tells one from
the other. Every other recipe already carries its button's name and shows that one name. The recipe
name stays what a recipe file and `~/.gurita/variants.json` know a recipe by. **Give input from this
sample** has no entry of its own: it runs the recipe of **Give input** on an open question.

The recipes stand in one flat alphabetical list, sorted by heading
with a capital and its small letter counting as one, two of the same heading by their recipe names, whatever file a recipe comes from and
with no grouping by source, so **Discuss** stands between `Derive tasks` and
`Finish mission`; the mission pages keep their own order, the shipped file's, then the project's
recipes, then your own. Within a recipe the variants are not sorted: they keep their order, the
shipped ones, the project's, your own, then the stored ones, a stored copy in the place of the
variant it stands in for, with the **Deleted** entries last. Variants stored under a recipe name
that none of the shipped file, the project's recipe file, and your own recipe file holds, such as a
name the shipped file no longer ships, are listed neither here nor on any page; `~/.gurita/variants.json`
keeps them, with any record of a deleted variant or a picked default under that name, and they join
the recipe again once a recipe file holds the name. A
recipe whose one line completes one task, holding `<Task Title>`, is listed here as any recipe is,
its line offered every harness entry a one-line variant gets, and neither a recipe's stage nor a
disabled harness leaves anything out. The
task run, `Complete tasks` on its shipped variant `per-task assignment` (see Complete tasks and the task run above), is listed as any variant
is, holding no line and so no line editor. Renamed, it stays the task run under its new name; a duplicate of it holds no line,
is no task run, and is drawn on no page; and deleting it takes the button off the pages until you reset it, as deleting any
shipped variant takes its button off. Each
variant shows its name, its lines in the name's hover text, and where it comes from (`shipped`,
`the project's` for the project's recipe file, `yours` for your own recipe file, `stored` for a
duplicate or a `custom N` an earlier version made, or `stored copy of` the variant a rename made it
stand in for), and the recipe's default is marked
**Default**. A button recipe carries a note
that its default is the variant its button runs until another variant is selected in the dropdown
beside the button.

Above the recipes stands a filter box, the one place in the window you type into, empty when the
window opens. While it holds text other than blanks it narrows the list to what the text matches,
a capital and its small letter counting as one: the text is looked for in each recipe's name, in
the name of the action heading it, so `New idea` and `discuss-new-mission-idea` find the same entry, in
the name of the harness each variant's lines run on as the window shows it (`Claude Code`,
`Antigravity`, `Codex`, `Claude Desktop`), and in the model each line carries, whether or not the
line gets a model dropdown. A recipe either of whose names matches is listed with all its variants, the
**Deleted** ones included; a recipe matched only through the harness or model of some of its
variants is listed with those variants alone, a variant matching when any one of its lines does, so
`sonnet` finds a two-line variant whose second line runs on `sonnet`; every other recipe is hidden,
and a line, `No action, recipe, harness, or model matches the filter.`, says so when none is left. Every
recipe listed is drawn expanded, whatever its collapse state; you can still collapse one while
filtering, but that lasts only until the text changes and is never saved. Clearing the box lists
every recipe again, each in the collapse state it held before you typed. The text stays in the box
while the window redraws, and filtering changes nothing the window stores in
`~/.gurita/variants.json` or anywhere else.

Each variant has these controls, every one carried out in your per-user variant store,
`~/.gurita/variants.json`, and never in the shipped file, the project's recipe file, or your own
recipe file:

- **Duplicate** asks for the new variant's name and adds a copy of the variant's lines under it,
  listed after the recipe's other variants and remembering the variant it was made from.
- **Rename** asks for the new name, the box opening with the current name filled in. A shipped
  variant or one of the project's or your own recipe file gets a stored copy of the new name standing in for it in
  its place, holding its lines as they stand, what you picked on them included, and taking up no later
  change of the file; a stored variant is renamed in the store. When the variant is the picked default,
  the pick goes with it to the new name.
- **Delete** takes the variant out of its recipe. A shipped variant or one of the project's or your
  own recipe file gets a record hiding it, what you picked on its lines dropped, and is then listed as **Deleted** with a **Reset** control alone; a
  stored duplicate leaves the store; a stored copy leaves it and hides the variant it stood in
  for. Deleting the picked default drops the pick, and the recipe falls back to its first listed
  variant.
- **Make default**, on every variant but the default, picks it as the recipe's default, the
  variant a mission page's dropdown, or the dropdown beside a fixed-name button, stands on while no
  selection is remembered for the recipe, and the one every such dropdown marks `(default)` after its name.
- **Reset**, on every variant, returns that variant's lines alone to its own origin. The variant
  keeps its name and its place, the recipe's other variants and its picked default are untouched,
  and a recipe has no **Reset** of its own. The origin depends on where the variant comes from:
  - a shipped variant returns to the default the extension proposes, and a variant of the project's
    or your own recipe file to the lines its file holds now, everything you picked on its lines
    dropped, a pick not laid at the moment included;
  - a stored copy, made by a rename, returns to the lines the file holds now of the variant it stands
    in for, under its new name;
  - a duplicate, or a `custom N` an earlier version made, returns to the lines of the variant it was
    made from as that variant now stands, any change you made to it included, whether it was renamed
    since or not, and to its file's lines when it is a **Deleted** one. A stored variant whose source is
    held no longer, a duplicate deleted from the store or a variant its file no longer holds, has no
    **Reset**.

  On a variant listed as **Deleted**, **Reset** removes the hiding record, so the variant shows again
  as its file holds it.

A duplicate's name and a new name are each asked for in VS Code's own input box, one box per
value; the box refuses an empty name and one another variant of the recipe already carries, and
the name is kept with its outer spaces trimmed. Pressing Escape changes nothing. Every edit is
shown at once in the window and on the mission pages, whose recipe lists are read again, the
fixed-name buttons' dropdowns, labels, and hover text included, in the failure state too, so every
button runs the variant its label shows. An edit that cannot be made, or a variant store that cannot be read or written,
is told in an error notification and writes nothing. When the variants cannot be read, the window
says so with the cause beneath it.

Beneath each variant stands its line editor, one row per line. A line of a known harness
(`claude`, `agy`, `codex`, or `claude-desktop`) that runs a `gurita:` skill is drawn as the skill's bare name
(`specify-mission-starting-state`, not the whole
`claude -p "/gurita:specify-mission-starting-state --mission <path>" …` line), with an
`interactive` mark beside it when the line is not headless (when it carries the `# interactive`
mark), and the line as written in its hover text; on the right of the row stand its harness
(Claude Code, Antigravity, Codex, or Claude Desktop) and then its dropdowns. Every other line, a shell step
or a command the extension does not know, is drawn as its
text. A `claude` or `agy` line carrying both `--model` and `--effort` gets a model dropdown and an
effort dropdown, and its harness is a dropdown too, standing on the entry the line runs on (on a
line drawn as its text, it stands before the model dropdown), headless and interactive lines
alike, its entries described below. A
`codex` line carrying `-m` gets its model dropdown and, when it also carries the override
`-c model_reasoning_effort=<level>`, an effort dropdown beside it; a `codex` line written
without the override has no effort dropdown, since a pick inserts no text, until you write the
override into the line yourself. A headless `codex exec` line and an interactive bare
`codex '$gurita:…'` line carrying `-m` get the harness dropdown too, with or without the
override, while any other `codex` line keeps its harness as text. Every other line, a `claude` or `agy` line without both flags
included, gets no dropdown and stays read-only, its harness shown as text. Drawing the rows changes no line,
stored value, or mission page. The model dropdown offers the harness's model list and the
effort dropdown its whole effort list, as **Models and efforts** holds them, whatever the line's
model; each stands on the value the line carries, offered too when the list lacks it. A line
given an effort its model lacks is accepted and stops when it is run, with the harness's own
message, as a hand-written line does.

Under **Variants** the harness dropdown picks a harness together with its form, headless or
interactive. Its entries are `Claude Code`, `Claude Code interactive`, `Antigravity`,
`Antigravity interactive`, `Codex`, `Codex interactive`, and `Claude Desktop interactive`: an
entry of a harness's bare name is its headless form, and one ending in `interactive` its
interactive form. The entries a line is offered follow where it stands in its variant:

- On a variant's last line, the one line of a one-line variant included, the dropdown offers all
  six CLI entries, whichever form the line is in, and `Claude Desktop interactive` after them in a
  local macOS window, under the rules for Claude Desktop below.
- On every earlier line of a chain it offers the three headless entries alone, `Claude Code`,
  `Antigravity`, and `Codex`, since only a variant's last line may be made interactive; an earlier
  line already interactive, written so by hand, also lists its own interactive entry, so the
  dropdown can stand on it.
- Over the shipped recipes, `Review requirements`'s first three lines are thus offered the headless entries
  alone and its last line, headless as they are, all six and Claude Desktop, and `Finish mission`'s
  one headless line and `discuss-new-task`'s one interactive line each all six and Claude
  Desktop.
- On a line in neither form (an unmarked `claude "…"` line, or a
  `-p` line carrying the `# interactive` mark), the dropdown picks a harness alone: its entries are
  `Claude Code`, `Antigravity`, and `Codex`, by their bare names, a pick keeps the line's form,
  and Claude Desktop is never among them.

A model or effort pick replaces the value the line already carries, in the quoting it was written
in, and inserts no text into the line; on a `codex` line an effort pick rewrites only the
override's level, so `-c model_reasoning_effort=high` becomes `-c model_reasoning_effort=xhigh`, in
the spelling and quoting the override was written in. A harness pick rewrites the line onto the
picked harness and then into the form its entry names, or, where the dropdown picks a harness
alone, keeps the line's form: the line keeps its prompt and its other flags, so `Antigravity` on
`claude -p "…"` gives `agy -p "…"`, `Antigravity interactive` on an interactive `claude "…"` gives
`agy -i "…"`, and back; it takes the picked harness's first listed model, and it keeps its effort
when that harness's effort list offers it, taking its first listed effort otherwise (a `claude`
line at `xhigh` lands on `agy` at the first effort Antigravity's list holds, `high` with the
shipped lists). Both lists are those **Models and efforts** holds. A pick of the line's own
harness in its other form changes the form alone, keeping the model and effort and reading no list.

The form is rewritten in both directions, the line's harness, prompt, model, effort, bypass flag,
and every other word kept as written, only the form's own words and the trailing `# interactive`
mark changing:

- On Claude Code, `claude -p "…"` and `claude "…"`: making a line interactive drops its `-p` or
  `--print`, and making it headless writes `-p` after `claude`.
- On Antigravity, `agy -p "…"` and `agy -i "…"`: the one flag is swapped in place, and an
  interactive line carrying no `-i` gets `-p` written after `agy`.
- On Codex, `codex exec '$gurita:…'` and the bare `codex '$gurita:…'`: making a line interactive
  drops its `exec`, a prompt written as `/gurita:` becoming the single-quoted `'$gurita:…'` the
  bare form needs, and making it headless writes `exec` after `codex`. A `codex exec` line
  invoking no skill has no bare form.
- A line made interactive gains ` # interactive` after its last word, and a line made headless
  loses the mark with the blanks before it.

So `Claude Code interactive` on the shipped `Finish mission` line,
`claude -p "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;`,
writes
`claude "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive`,
and `Claude Code` on that line writes the shipped line back, while `Antigravity` on the shipped
`discuss-new-task` line makes it a headless `agy -p` line. An interactive pick on a line that is not
its variant's last is refused, `… cannot be made interactive: only a variant's last line can.`, and
writes nothing.

A headless line switched to `Codex` is written in the form Codex runs a skill in, `codex exec`
with the skill named as `$gurita:` in a single-quoted prompt:
`claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model "opus" --effort high;`
becomes
`codex exec '$gurita:complete-task --mission <path> <Task Title>' --dangerously-bypass-approvals-and-sandbox -m "gpt-6-luna" -c model_reasoning_effort=high;`
with Codex's lists holding `gpt-6-luna` first and `high`, as shipped. The `-p` goes,
`--dangerously-bypass-approvals-and-sandbox` takes the place of `--dangerously-skip-permissions`,
the model is written as `-m` with Codex's first listed model, and the effort as the override
`-c model_reasoning_effort=<level>`, kept when Codex's effort list offers it and Codex's first
listed effort otherwise. While Codex's model list is empty, as it is only once you have removed
its shipped entry and every other, the switch is refused in an error notification and nothing is
written, so every line the switch writes carries `-m`; while its
effort list is empty the switch goes ahead with no override written, and the line runs at your
account's default effort, with no effort dropdown until you write the override yourself. A
`codex exec` line switched back to Claude Code or Antigravity becomes `claude -p "/gurita:…"` or
`agy -p "/gurita:…"` with `--dangerously-skip-permissions`, `--model`, and `--effort`, its effort
kept or mapped the same way, a line written without the override taking the harness's first
listed effort; with the lists the line was switched from, the line comes back as it was written.

An interactive line switched to `Codex interactive` stays interactive, written in the form Codex opens a session
on a skill in, a bare `codex` with no `exec`, the skill named as `$gurita:` in its initial prompt:
`claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive`
becomes
`codex '$gurita:complete-all-tasks --mission <path>' --dangerously-bypass-approvals-and-sandbox -m "gpt-6-luna" -c model_reasoning_effort=high; # interactive`
with the same lists. The bypass flag, `-m`, and the effort override are written as for a
headless line, under the same rules for an empty model or effort list, an `-i` an `agy` line
carried is dropped, since on `codex` that flag attaches an image, and the trailing
`# interactive` mark is kept. The skill runs from the initial prompt and the session stays open
on its result, as checked with `codex` 0.159.3. Switched back, the line becomes
`claude "/gurita:…"` or `agy -i "/gurita:…"`, so the interactive form survives the round trip.

`Claude Desktop interactive` is offered in a line's harness dropdown, after the six CLI entries,
only in a local macOS window (see The harness check above) and only on a variant's last line,
headless or interactive: the one line of any one-line variant and the last line of any chain.
Among the shipped recipes that is seventeen lines: the one line of `Finish mission`, of each of
the eight button recipes, and of each of the four idea recipes, and the last line of `Review requirements`,
`Approve picks and review again`, `Derive tasks`, and
`Derive and complete tasks`. No earlier line of a chain and no line in neither form is
offered it, and a pick of it there is refused and
writes nothing, as is a pick of Claude Desktop headless: Claude Desktop takes the interactive form
alone. A line set to go to Claude Desktop opens with the word `claude-desktop`, which names no CLI,
and keeps its quoted prompt, its other words, and the trailing `# interactive` mark, a headless
line being made interactive first, as above, so it gains the mark. It carries no value Claude
Desktop does not take: no parameter of the link Desktop opens a session from names a model, an
effort, or a permission mode, so the pick drops `--model` and `--effort`, Codex's `-m` and its
`model_reasoning_effort` override, and the bypass flag, `--dangerously-skip-permissions` or
`--dangerously-bypass-approvals-and-sandbox`, together with the headless form's `-p`, `--print`,
or `exec` and an `agy` line's `-i`, and writes a bare `codex` line's prompt as a double-quoted
`/gurita:` invocation, so the line shows exactly what the session gets. The shipped
`Finish mission` line, a headless one,
`claude -p "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;`,
becomes
`claude-desktop "/gurita:finish-mission --mission <path>"; # interactive`,
and the interactive line of the shipped `discuss-new-task`,
`claude "/gurita:discuss-new-task --mission <path> <issue description>" --dangerously-skip-permissions --model "fable" --effort high; # interactive`,
becomes
`claude-desktop "/gurita:discuss-new-task --mission <path> <issue description>"; # interactive`.
On a chain the pick rewrites the last line alone, its earlier lines kept as they stand: on
`Review requirements` the chain keeps its first three lines unchanged and gets, as its
last line, `claude-desktop "/gurita:recommend-all-open-questions --mission <path>"; # interactive`.
How each such variant is run is described under Sending an action to Claude Desktop below.
A Claude Desktop line is drawn as its skill's name with its `interactive` mark and Claude Desktop
as its harness, as text: it gets no harness, model, or effort dropdown, so it is not switched back
from its row. Its variant's **Reset** returns the lines, a shipped variant, or one of the project's or
your own recipe file, to its file's, and a stored one to those it was made from. No indicator of the dropped values is drawn in the window, on the action's button, or
at the send.

A pick, of any harness, model, or effort, changes its variant in place, whether shipped, the
project's, your own, or stored: the variant keeps its name, its place, and its standing as the
default, so every button standing on it runs the changed line from the next click. Like every other
edit, a pick is shown at once in the window and on the mission pages.

None of the three recipe files is written. For a shipped variant or one of the project's or your own
recipe file, `~/.gurita/variants.json` keeps only what you picked, per line, in its `changes` part:
the harness with its form, the model, and the effort, each only where picked, a harness pick bringing
the model and effort it set. At every read the picks are laid over the lines the file holds then, so
an update of the extension, or an edit of the project's or your own file, still reaches a variant you
changed:

- New, removed, and reordered steps, changed prompts and flags, and every value you did not pick
  come from the file.
- A pick finds its line by the skill the line runs, and by order where a chain runs one skill twice;
  lines of a known harness that run no skill are told apart by their order among themselves.
- A pick whose line is gone, or that its line can no longer take, is not laid, and the file's own
  value stands there, with no mark: an interactive or Claude Desktop pick on a line that is no longer
  the last, or a model picked on Claude Code where the file's line now runs on Antigravity. It stays
  in the store, and is laid again once the file holds a line that takes it, until you pick anew on
  the line or reset the variant.

A stored variant holds its lines whole, and a pick changes them in the store.

A pick no longer makes a `custom N`. Earlier versions left a shipped, project, or own variant
untouched and added a stored variant of that name beside it for each pick; those standing are kept
until you delete them, as any other stored variant: listed and selectable, able to be the default,
renamed, deleted, and reset by hand, and changed in place by a pick.

### Discord

Under **Discord** the window holds the four values that connect this project to a Discord server:
the bot's token, the target server, the category's name, and the list of Discord users who may act.
Each is kept for the open workspace alone, never in a settings file, in `~/.gurita/variants.json`,
or in the project's tree, so a second project opened on the same machine holds values of its own.
The section reads `Reading the Discord settings…` until the extension has read them, which it does
afresh every time the window opens or is shown again and on **Refresh**. It draws one row per
value, each under its label:

- **Bot.** The credential is the token of a bot of this project's own, from its application's Bot
  page in Discord's developer portal, one application per project. While none is held the row says
  `No bot's token is held.` and offers **Set token**, which asks for the token in VS Code's own
  input box drawn as a password, refusing an empty token and one holding a space. The token is kept
  in VS Code's secret storage and never shown again: no message the window is posted carries it.
  While one is held the row reads, with it, the application it belongs to from Discord and says
  `A token is held for the application NAME.`, or, when Discord refuses that read, that a token is
  held but its application could not be read, with Discord's refusal. **Replace** asks for another
  token in the same password box, kept in place of the one held, and **Remove**, drawn in the error
  colour, deletes it from secret storage. **Add the bot to a server** opens in the browser the
  authorization link composed from the application's id, read afresh at the click, which a member
  of the server holding Manage Server follows to add the bot. The link asks for exactly five
  permissions, View Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage
  Channels, as the control's hover text names them, and never for Manage Roles or Manage Threads
  (see The five permissions below). The control is drawn disabled until the application is read,
  and a click that still finds no token or a refused read shows an error notification and opens
  nothing.
- **Server.** The target server's id, or `No server is set.`, with **Pick a server**. The click
  opens VS Code's quick pick, listing the servers the bot was added to, each by its name with its
  id, read from Discord with the token at that moment, and last **Type a server id…**, which asks
  for the id in an input box refusing anything but a Discord id. With no token held the pick offers
  the typed id alone, and a list Discord refuses is told in an error notification, the typed id
  still offered.
- **Category.** The name of the category the project's channels stand in. Until you change it, it is
  the project folder's name, cut to Discord's 100 characters and noted `The project folder's name,
  until you change it.`; with no folder open no name stands. **Change** asks for the name in an
  input box opening on the name standing, refusing a blank name and one past 100 characters, and
  once a name is set, **Use the folder's name** gives the category the folder's name again.
- **Who may act.** The Discord user ids that may act on this project from Discord, each drawn as a
  chip with its `×` remove control, or `No one: nothing can be clicked in Discord until a user is
  listed.` **Add user** asks for an id in an input box refusing anything but a Discord id and an id
  already listed. Only a click from a listed id is taken, whatever the server's roles say: an
  administrator not listed is refused like anyone else (see End session below). The listed users
  are also the ones the bridge mentions, all of them, in every message of the inbox (see The
  needs-you inbox below).
- **Connection.** **Set up Discord**, **Rebuild**, and **Disconnect**, with a line saying how the
  project stands: `Not set up.`; `Set up: the category and its channels are remembered.` while the
  ids of an earlier setup are kept; or, after a **Disconnect**, `Disconnected: nothing is sent to
  Discord until Set up Discord takes up the category, its channels, and their posts again.` All
  three controls are drawn disabled while a setup or a rebuild runs and while a rebuild asks
  whether to start. **Rebuild**, drawn in the error colour, is disabled besides while no token is
  held, no server is set, no ids are remembered, or the project is disconnected, whatever the
  connection's state, and **Disconnect**, with no setup or rebuild of this session shown for it to
  clear, while no ids are remembered or the project is disconnected already.

Every value you set or remove is written at once and the section posted again; a dismissed box or
pick changes nothing.

**Set up Discord** is the one click that connects the project. It runs these steps in order and
stops at the first that fails, naming it:

1. **Read the application the token belongs to**, for its bot's user id.
2. **Check the bot is in the server, holding its permissions**: the bot's membership of the target
   server and the permissions its roles and `@everyone` give it there, each of the five the
   authorization link asks for (Administrator counting as every one). A bot not in the server says
   to add it through **Add the bot to a server**, and each lacking permission is named.
3. **Take or create the category.** While no id is held for the project, on the first click, a
   category already standing in the server under the configured name is taken as the project's,
   keeping the visibility it has; where none stands it is created private, its request denying View
   Channels to everyone and allowing it to the bot, which leaves the bot and the server's
   administrators able to see it. Once an id is held, a **Disconnect** since keeping it, the
   category is known by it: it is renamed in place where you changed the configured name since,
   created afresh where it was deleted in Discord, and looked for by its name, as with no id held,
   where the id names no category of the server now set. A category standing under its held id
   with an earlier layout fails the step, nothing in Discord touched (see An earlier layout rests
   until its rebuild below).
4. **Take or create the four standing channels** in the category, `active-missions`, `needs-you`,
   `finished-missions`, and `development-ideas`, in that order (see The four channels below). A
   channel whose id is held stands wherever it was moved and whatever it was renamed to, and is
   created again only where it was deleted; one whose id is not held is looked for in the category
   by its name and its kind, so a text channel named as a forum is never taken for it. The ids held
   count only for the category they were held with, so none does where the category was created
   afresh or looked for by its name.
5. **Remember the ids** of the category, its four channels, and the state tags, kept for the open
   workspace with the number of the layout made. The ids of the posts and messages already
   remembered stay, so the setup takes each up where it stands; only where the ids held were
   another server's, or an earlier layout's whose category is gone, is every one forgotten first.
6. **Open the Gateway connection** under the bot's token, the bot showing online while it stands.
   The step fails where Discord refuses the token or the bot's access, or where the connection is
   not up within 30 seconds, in which case it goes on retrying by itself.

While the setup runs the row says `Setting up Discord…`. When it ends the section lists each step
it reached, `✓` before each that passed and `✗` before the one that failed, with the cause, and
once every step passed the row says `Every check passes: the category NAME is set up and
connected.` The outcome stays shown until the next setup, a rebuild, or a **Disconnect**. The click
can be repeated: it creates no second category or channel, makes what is missing, and keeps the
connection standing rather than opening a second one. A setup whose steps all passed then keeps,
before its outcome is shown, every live mission's post, every idea's, and every open wait's message,
editing each afresh, which is what finds a post or a message somebody deleted while nothing about its
mission or idea changed.

**Disconnect keeps the ids.** It closes the connection, the bot going offline, and marks the
project disconnected, which is all it writes: every id the bridge remembers, the category's, the
channels', the tags', and each post's and message's, is kept, with the token, the server, the
category's name, and who may act. It deletes nothing in Discord, where the category, its channels,
and their posts stand as they were, and nothing more is sent there: a keeping still running at the
click sends no further request. A later **Set up Discord** in the same server takes up every
channel, post, and message by its remembered id, editing, removing, and posting as any keeping
does, so nothing is made a second time. Where a setup holds no ids at all, as in another checkout
of the project, whose workspace remembers none, it takes the category and the four channels by
their names, and the posts and messages standing in them, which it knows nothing of, are left
beside the ones it makes; a **Rebuild** clears them.

The extension activates in every window shortly after the window has started, and once set up a
project stays connected across restarts and reloads: in a window whose project holds its token,
its server, and the ids of an earlier setup, with no **Disconnect** since and no earlier layout,
the extension reads the live missions and opens the Gateway connection as the window opens, the
bot coming online without the side-bar view or the Settings window being shown, and the connection
closes with the window. In any other window the extension opens no connection, and at startup it
starts nothing and reads no mission until the side-bar view is first shown or a Gurita command first
runs, unless the queue holds an action ready to start, and in a native Windows window it does nothing at all.

Once the connection is opened, every open mission page shows its state in the title row, after
its buttons: connected, reconnecting, or refused (see The mission windows).

**The four channels.** While the project is connected, its category holds four channels,
whatever its missions and its ideas, and nothing else of the bridge's:

- **`active-missions`** is a forum holding one post per live mission, the mission's status its
  first message (see A mission's post below). The forum shows its posts as a list, archives a post
  nobody has written in for a week, the longest Discord takes, and carries one tag per state a
  mission can show.
- **`needs-you`** is a text channel, the inbox: one message per open wait, mentioning you, removed
  once the wait is settled, so the channel is empty exactly when nothing waits (see The needs-you
  inbox below). It is the one place the bridge notifies anybody.
- **`finished-missions`** is a forum holding one post per mission finished since the layout was
  made (see The finished posts below).
- **`development-ideas`** is a forum holding one post per idea of the project (see An idea's post
  below), made as `active-missions` is: it shows its posts as a list, archives a post nobody has written in for a week, and carries
  one tag per state an idea's document can be in: `open questions` while any stands in it,
  `no open question` while none does, and `handed over` once the idea was promoted to a mission.

Each is created with the category's permission overwrites as they stand at that moment, read afresh
from the category just before. `finished-missions` is given them unchanged. `active-missions`,
`needs-you`, and `development-ideas` are made closed to what people would write there, a post of
their own and a message: their creating request adds Send Messages as denied to everyone and
allowed to the bot. Writing beneath a post is Send Messages in Threads, which stays as the category
has it, so talk about a mission, and about a wait, goes into the mission's post, and talk about an
idea into the idea's. Where Discord
refuses the added overwrites, the channel is created under the category's overwrites alone and
stays open. The bot never holds Manage Roles, so a channel's overwrites are set only as it is
created and none is edited afterwards: a channel already standing keeps what it has, as it keeps
its layout and its archive time. The one thing put right in a forum taken as it stands is a state's
tag it lacks, added beside the tags it has.

**A mission's post.** Each live mission has one post in `active-missions`. A **Set up Discord**
whose steps all passed, a rebuild, and after them every keeping make one for each live mission that
has none. A keeping is made after every re-read of the live missions or of the ideas, at every run's
start and end, whenever a pause is requested or withdrawn, and each time what a going run reports
changes; they run one at a time, each drawing the inbox and the posts from one reading of the
missions and the ideas, so the inbox and a mission's post never disagree.

- **Its name** is the mission's title, cut to Discord's 100 characters, or the mission's path
  where the title is blank. The bridge names a post only as it makes it and never renames it.
- **Its id** is remembered beside the mission's path, and the post is known by that id alone.
- **Its first message is the status message**, the only message the bridge writes in the post: the
  status text, with the goal in an embed beneath it, both described below. It carries no button.
  It is edited in place, and only where what it shows changed, so a re-read or a window opened
  again that finds nothing new sends nothing.
- **Its tag shows the mission's state.** The tag is set when the state changes, in a request of its
  own, and at no other time. The state tags are ordinary tags, never ones only moderators may set,
  and the bridge does nothing about a tag changed by hand, which stands until the next change of
  state writes over it.
- **Beneath the first message the post is people's.** The bridge posts nothing there, no report,
  no wait, and no mention, and adds nobody to the post.
- **An archived post is reopened by the bridge** when it has a tag to change or the status message
  to edit, in the request that changes the tag, or in one leaving the tags as they are, so a post
  Discord archived after its week of quiet shows the mission again as soon as something of it
  changes.

**A mission shows one state**, the first that holds in a fixed order, and the post's tag and the
status message's opening show the same one:

1. **Waiting on you, in a run**: a run of the mission is going and has handed a task to a person.
2. **Running**: any other going run. Recommendations standing meanwhile are not a wait.
3. **Stopped**: no run is going, and the mission's last run stopped with its terminal still open,
   even when recommendations stand.
4. **Waiting on you, for picks**: the recommendations stand to be approved, every open question
   carrying a pick and none of the mission's files holding an uncommitted change, once a stopped
   run's terminal is closed or where no run stopped.
5. **Idle**: none of the above.

The two waits share one tag, so the forum carries five: `waiting on you`, `running`, `stopped`,
`idle`, and `not checked out`, the last for a mission gone from the checked-out tree (see below).
The embed's bar is coloured by the same state.

**The status text** is a few lines, each read as the keeping starts:

- **The state**, in bold, in its tag's words, and for a wait what waits: `**Waiting on you**: the
  task **Write the parser** was handed to you.`, `**Waiting on you**: 3 open questions carry a pick
  to be approved at the machine.`, `**Stopped**: its last run stopped and waits to be settled at
  the machine.`, `**Running**`, or `**Idle** at its next step.`
- **`Step:`** and the step under its full name, such as `Step: Execute tasks`, the going run's step
  where that run declares one.
- **`Open questions:`** and their number.
- **`Tasks:`** and how many are done of all, such as `Tasks: 3 of 11 done`, counted as the Tasks
  pane counts them: the mission's `Task-completion:` commits against them and the tasks its
  `TASKS_TODO.md` still holds.
- **The run line**, `Run:`, while a run goes: the action it was started as, then where it is,
  joined by ` · `. A chain names the line it is on of all its lines, with that line's skill, as
  `Run: Derive tasks · line 2 of 3 (derive-tasks)`. A task run names how many tasks are done and
  the task in flight, as `Run: Complete tasks · 3 of 11 done · on Write the parser`. **Derive and
  complete tasks** names its chain's line as a chain does, then `Auto-assign step`, then `task run`
  with the counts and the task in flight. What is not known yet is left out.
- **The last-run line**, in the run line's place once the run ended and until the mission's next
  one starts: `Last run:`, the action, and `finished` or where it stopped, such as `Last run:
  Review requirements stopped at line 2 of 3 (review-mission-requirements)`, `Last run: Complete
  tasks stopped at Write the parser`, `paused on request before` a task, or `stopped before` one
  it could not start.
- **One line per interactive session open**, holding its way in (see Interactive sessions below).

A step or a count that could not be read says `not read`, with the cause where one is known. The
run line is composed from what the runner already reports, its progress file and its session file
(see The progress file under The runner), and the counts from the extension's own read of git and
the task list, so the runner writes nothing more for it; on Antigravity and Codex a task's name can
arrive a few seconds after the task started. What a run reported is held in memory for the
extension's session, so a mission no run was started for since the window opened has no run line.

**The goal** stands beneath the status text in an embed: the Goal section of the mission's
`requirements.md`, its own formatting kept. A goal of up to 1,100 characters stands whole; a
longer one is cut at the last whole word within them and ended with `(...)`. While the section is
empty the embed says `No goal is written.`, and while `requirements.md` does not read the goal is
left as last drawn. Beneath the goal one line says where the whole of it is read:

- **`Whole goal on GitHub`**, a link to
  `https://github.com/<owner>/<repo>/blob/<branch>/<mission path>/requirements.md`. The repository
  is read from the remote named `origin`, always, and the branch is the one checked out, by its
  local name, so the link's address changes only when another branch is checked out and no commit
  edits the status message.
- **`Whole goal at the machine: <path>`**, the file's repo-relative path as plain text, wherever
  the link would lead nowhere: in a project whose `origin` is missing or is no GitHub address,
  with no branch checked out, and for a mission whose `requirements.md` is not yet pushed. Pushed
  is checked locally, nothing fetched: the file stands in `origin/<branch>` as your clone last saw
  it. The line becomes the link at the first re-read that finds the file pushed.

**A mission gone from the live missions without a finish**, its directory gone from the
checked-out tree after a branch switch, a pull, or a reset, keeps its post, which stays open in
`active-missions` under the fifth tag, `not checked out`. Its status message says `**Not checked
out**` and that the mission is not in the checked-out tree, above the goal as last drawn. The
mission is known by its path, so when it returns to the live missions the same post is drawn again
with its real state. Only a finish removes a post (see The finished posts below).

**Who a person's message notifies is left to Discord.** The bridge does nothing about it: it adds
nobody to a post and names nobody in one. You hear of a message someone writes in a mission's post
once you follow that post, have written in it yourself, are mentioned there by that person, or set
your own notifications for it in Discord. To follow a post, open it and press **Follow**, the bell
at its top, or right-click it in the forum's list (press and hold it on a phone) and choose
**Follow Post**; the same control, then reading **Following**, unfollows it. Every write of the
bridge's in `active-missions` is silent: a post is made with Discord's `@silent` flag and no
mention, whatever made it, a new mission, a setup, a rebuild, or a repair, and its first message
is then edited and its tag changed without notifying anyone. So a post's unread mark means a
person wrote, and only a message in `needs-you` notifies you of the mission's own doings.

**An idea's post.** Each idea the side-bar view lists has one post in `development-ideas`, made by the
same setups, rebuilds, and keepings as a mission's. It is kept as a mission's is: named by the idea's
title, or by its path where it has none, and never renamed, known by its id, its first message the
only one the bridge writes there, silent, carrying no button, and edited in place only where what it
shows changed, and an archived post reopened when there is something to write. Beneath the first
message the post is people's.

- **The status text** opens with the state in bold, in its tag's words, and whether a review is
  recorded, as the idea's row tells it: `**Open questions** standing.`, `**No open question**
  standing, reviewed.`, either of them with `no review recorded` while git holds none, or, once the
  idea was promoted, `**Handed over** as the mission`, with the mission's path as the handover mark in
  `idea.md` holds it. Beneath stands `Open questions:` and their number, then one line per interactive
  session open on the idea, holding its way in (see Interactive sessions below). No question is named,
  and an idea has no step, no task count, and no run line: the post does not say that a run goes or
  how one ended.
- **The goal** stands in an embed beneath, cut as a mission's is, its last line the link to the
  idea's `idea.md` on GitHub, or the file's path where the link would lead nowhere.
- **Its one tag** shows the state its document is in, read from `idea.md` alone: `open questions`,
  `no open question`, or `handed over`. It is set when that state changes and at no other time, so a
  tag changed by hand stands until the next change.
- **What does not read** is left standing: while the open questions do not read the text says so with
  the cause and the tag stays as it was, and while the goal does not read it stays as last drawn.
- **At the handover** the bridge tags the post `handed over` and edits its own first message in place,
  once, to say so and to name the mission. Nothing people wrote is touched, and the post stands for as
  long as the idea's directory does. An idea already handed over when the project is connected or its
  layout rebuilt gets its post in this form.
- **Once the idea is gone from the checked-out tree its post is removed, with whatever people wrote in
  it**, which Discord cannot undo. Why it is gone makes no difference: the finish of its mission, a
  deletion by hand, and a switch to a branch without it all remove the post, so an idea has no
  `not checked out` state as a mission has. An idea that returns gets a new post. While `ideas/`
  cannot be read no post is removed.

**The needs-you inbox** holds one message per open wait and nothing else. A mission has one wait
at most, the one its state shows, so the inbox and the mission's post never disagree. Each message
opens by mentioning every user under **Who may act**, then names the mission in bold and says what
waits and where it is settled. A mission has three waits:

- **Recommendations standing to be approved**, the state waiting on you for picks: `<@…> **Data
  import**: 3 open questions carry a pick to be approved. They are settled at the machine.` It
  holds only how many open questions carry a pick: no list of them and nothing to click. The
  questions and their recommended alternatives are read on the mission page.
- **A run that stopped**, while its terminal is still open, whatever kind of run it is, a chain, a
  task run, an Auto-assign run, or **Derive and complete tasks**: what stopped and where, as the
  last-run line says it, such as `<@…> **Data import**: Review requirements stopped at line 2 of 3
  (review-mission-requirements). It is settled at the machine.`, and beneath it `Run ended on:`
  with the line the run ended on, as the terminal printed it. A run started before the project was
  connected is named as the mission's last run.
- **A task handed to a person**, while its run goes on with that task's session reopened for you:
  `<@…> **Data import**: the task **Write the parser** was handed to you.`, followed by the way
  into its session (see Interactive sessions below), and beneath it `Its session ended on:` with
  the line the task's last headless session ended on.

An idea has one wait alone: **a run started on it that stopped**, while that run's terminal is still
open, the state in which its side-bar row shows the bell (see An idea's runs). Its message is the one a
mission's stopped run gets, naming the idea by its title, such as `<@…> **Offline export**:
review-mission-idea stopped at line 1 of 1 (review-mission-idea). It is settled at the machine.`, with
`Run ended on:` beneath. It is removed once the terminal is closed or another run of the idea starts.
Open questions standing in the idea open no wait, however many there are.

The ended-on line is given whole, cut, and then ended with `(...)`, only where the message would
pass Discord's 2,000 characters, since a wait is one message; it is left out where the runner
reports none, as for an Auto-assign run, a refused run, or a task with no assignment.

- **A wait is posted once.** Its message is remembered by its id, so a window opened again posts
  none twice. Each stopped run is a wait of its own, known by the moment the run started, so a
  second run stopping the same way is posted, and mentions you, anew; so is each task handed over.
  The recommendations of a mission are one wait for as long as they stand.
- **A settled wait's message is removed**, never edited down: once the picks are approved or no
  longer stand, the stopped run's terminal is closed or another run starts, or the task's session
  is left, the next keeping removes the message.
- **While its wait is open a message is edited only where what it says changed**, such as the
  number of questions carrying a pick, which notifies no one.
- **Only the listed users are notified.** The message mentions them in its text and allows no
  other mention, so nothing else in it, an `@everyone` in a run's last line included, notifies
  anyone. While **Who may act** names no one the wait is posted all the same, silently.
- **No interactive session of a chain is a wait**, wherever its line stands in the chain: nothing
  is posted here for it and no one is mentioned. Its way in stands on the mission's or the idea's post.

**Interactive sessions.** An interactive session of a run started while the project is connected,
a chain's interactive `claude` line or a stopped task's session reopened for you on Claude Code,
is started for Claude Code's Remote Control (see Remote Control on interactive lines under The
runner), so you can carry it from claude.ai/code or the Claude app. So is every interactive `claude`
session of a run started on an idea that already exists, such as **Ask in idea
context**. The conversation of a **New idea** run is not, since no idea stands yet as it starts.

- **Its way in.** While the session is open the mission's status message, or the first message of the
  idea's post for a session on an idea, holds one line for it, with the session's name and the link
  to the session list, where you find the session under that name: `The session **Data import · discuss-new-task** is open for Remote Control: find it under
  its name in the session list, <https://claude.ai/code>.`, a task's naming the task too and an
  idea's opening on the idea's title, as `Offline export · discuss-in-mission-idea-context`. The line is
  edited in silently and edited out when the session is left: when the chain goes on to its next
  line, the reopened task ends, or the run ends.
- **Once its id is known.** The session's hook writes the remote session's id into the run's id
  file, which the extension reads five times a second while the run goes. For a task reopened on
  Claude Code it reads that session's own transcript as often (see Where the transcript is found
  under Showing a task's thinking), where Claude Code writes the same id as Remote Control connects,
  and takes whichever gives it first. The line is then edited to carry the link composed from it
  beside the name and the list link, as `open it at <https://claude.ai/code/session_01AbC>, or find
  it under its name in the session list`. Where neither ever gives the id, as on a Claude Code too
  old to write it, or with Remote Control turned off in your Claude Code settings
  (`"disableRemoteControl": true`, which keeps every session off Remote Control, so the session is
  not in the list either), the name and the list link stand alone.
- **A task handed to you is held back briefly for that id.** The `needs-you` message of a task
  reopened on Claude Code carries the same way in, and it is held until the id is known, for at
  most 15 seconds from the task's reopening, so that the notification on your phone carries the
  direct link. At the limit it is posted with the session's name and the session list link, and
  edited once if the id comes later. A wait settled during the hold is never posted.
- **A task reopened on Antigravity or Codex** is posted at once, saying `Its session on Codex waits
  at the machine, where it is both entered and left.`, since only Claude Code's sessions are
  reached from away. An interactive line of a chain on either opens no session here.

**End session** is the one button the bridge draws and the one thing taken from Discord. It stands
on the `needs-you` message of a task reopened on Claude Code, for as long as its session lasts,
whether or not its direct link was ever written, so you can end a session you no longer need
without the run's terminal. No other message carries a button: nothing in Discord starts a run,
answers a question, or asks for a typed value, and a chain's session is left at the machine or
through Remote Control.

- **What a click does.** A click writes the task run's end-session request file and is answered
  `Ending the session: the run goes on as when the session is left at the machine.` The runner
  then ends the session (see Ending an interactive session on request under The runner), and the
  run goes on exactly as when you leave the session at the machine: with the next task where the
  task's completion commit was made, and otherwise stopped at the task. Nothing is typed into the
  run's terminal.
- **Who may act.** A click from a Discord user whose id is not under **Who may act** is answered
  `You are not on this project's list of who may act, so nothing was done.`, whatever the server's
  roles and permissions say of that user, and with no one listed every click is.
- **A stale message.** The button carries a short key standing for the session it ends, and a click
  is checked against the sessions open now. A click once the session was left, by you or closed by
  the run at the end of the turn that leaves the task's commit, ends nothing: it is answered `This
  message is stale: the session it was drawn for is no longer open, so nothing was done. The
  message is being removed.`, and a keeping then removes the message.
- **How a click is answered.** Clicks reach the extension over the bot's Gateway connection, so
  they are taken only while the bridge is up in a window of the project, and each is answered
  within Discord's three seconds with a reply seen only by whoever clicked. A request that could
  not be made is answered `End session was refused.` with the cause.

**The finished posts.** The `finished-missions` forum holds one post per mission finished since
the layout was made. A finished mission keeps no post in `active-missions`: its description is
posted here and its post there is removed.

- **What tells the extension.** Only the mission being listed finished, by its `Mission-finish:`
  commit, as the Finished missions row in the side-bar view lists it. The finished missions are
  read at a keeping that finds a mission whose post is kept gone from the live missions, so the
  re-read that first lists a mission finished is the one that posts it. A mission gone without a
  finish keeps its post, and so does one whose run is still going, the `Finish mission` run itself
  among them, until that run ends.
- **What is posted.** One post per mission, named by its title, carrying no tag. Its first
  message, the only one the bridge writes there, holds the description in one embed: the mission's
  title in bold, its path, `Finished on` and the day it was finished, and the summary its finish
  commit's body holds, as the finished mission's window shows it. A description past the 4,096
  characters an embed's description takes is cut at the last whole word within them and ends with
  `(...)`; the whole summary stands in the git log and in the finished mission's window. The post
  carries no button, mentions no one, is made silently, and is never edited.
- **What is removed.** The mission's post in `active-missions`, with whatever people wrote in it,
  once its finished post stands, and never before. Discord cannot undo the removal.
- **Only missions finished since.** A mission is posted here only while its post is kept, that is
  when it was live while the project was connected, and only when its finish is no older than the
  day before that post was made, so an older finish of a mission path used again is none of the
  newer mission's. The missions finished before stand in the git log and under the Finished
  missions row alone, and a rebuild posts none of them.

Each finished post is made once and each mission's post removed once. Where Discord refuses the
finished post, the mission's post stays, an error notification names the mission and the refusal,
and the next keeping tries again; a refused removal is told the same way and tried again alone,
the finished post never made twice, and a post already deleted in Discord counts as removed.

A project not connected starts every run exactly as it would without Discord.

**Rebuild** removes everything standing in the project's category and makes the layout anew from
the live missions and the ideas alone. It is a control of its own, enabled whenever the project is set up, its
token held, its server set, the category's id remembered, and no **Disconnect** since, whatever
the Gateway connection's state, and so also while the project rests on an earlier layout.

- **What it removes.** Every channel standing in the category, whoever made it and whatever the
  bridge remembers, read from the server's own list, together with any of the four standing
  channels remembered that was moved out of the category, each with all its posts and messages and
  everything people wrote there. It rests on no record of what was made and recognises no layout,
  so it also clears what an earlier layout, an earlier **Disconnect**, or another checkout left.
- **What it keeps.** The category itself, which is never removed, renamed, or written to: it keeps
  its name, its place, and its permission overwrites, and the new layout is made in it.
- **It asks first.** Every click first works out what this rebuild would remove, sending Discord
  read requests alone, while the row says `Rebuild asks first: nothing is removed until you
  confirm what it would remove.` It then opens VS Code's modal warning, `Rebuild what stands in the
  Discord category NAME?`, naming every channel that goes by its name, how many mission posts, idea
  posts, and finished posts go with them, as the bridge remembers them, and that Discord cannot undo the
  removal. Only its **Rebuild** button starts the removal; closing the dialog any other way leaves
  everything as it stood, the outcome shown before included. A list that cannot be worked out, as
  for a category deleted in Discord, is told in an error notification, `Nothing was removed from
  Discord`, with the cause, and nothing is asked or removed.

Once confirmed, the row says `Rebuilding what stands in Discord…` and the rebuild runs these steps
in order, stopping at the first that fails, naming it, each shown in the section as a setup's are:

1. **Read the application the token belongs to.**
2. **Check the bot is in the server, holding its permissions.** These two are the setup's checks,
   and a rebuild that stops at either has removed nothing.
3. **Read the category and the channels standing in it**, the category's own read showing it open
   to the bot. Nothing is removed until this passed.
4. **Remove every channel standing in the category.** A channel Discord answers is gone already
   counts as removed, and one it refuses to remove stops the rebuild, the cause saying how many
   were removed before it. Each channel is forgotten as it goes, with what the bridge had standing
   in it, and once all are gone everything else remembered is forgotten but the category.
5. **Create the four standing channels**, as a setup creates them.
6. **Remember the ids**, with the number of the layout made, which is what ends the rest of a
   project that held an earlier layout.
7. **Open the Gateway connection**, or keep the one standing.

Between the last two, every live mission and every idea is given its post and every open wait its
message in the new channels, as after a setup. `finished-missions` starts empty: no mission finished before the
rebuild is posted. When every step passed the row says `Rebuilt: the category NAME holds the new
layout and is connected.` A rebuild that stopped leaves the project set up, the bridge sending
nothing for a channel it no longer remembers, and the next click on **Rebuild** lists the category
afresh and goes on from there. No keeping runs beside the removal, so nothing just removed is
taken for something found gone and made again.

**An earlier layout rests until its rebuild.** The setup and the rebuild store the number of the
layout they made beside the ids, and the extension compares it with the number of the layout its
own code makes. A project holding a category's id with another number, or with none, as every
project connected before the layout described here, holds an earlier layout, which no code
converts. Set up and not disconnected, such a project is at rest:

- **Nothing is sent.** No Gateway connection is opened, nothing is posted, edited, or removed in
  Discord, and the project's runs are handed none of the options of a connected project, so they
  start exactly as without Discord.
- **You are told once per window.** As the window activates, one warning notification says `The
  layout Gurita keeps in Discord has changed and a rebuild is needed: nothing is sent to Discord
  for this project until you click Rebuild in the Settings window.`, its **Open Discord settings**
  opening this window at its Discord section.
- **The Connection row says so** for as long as the rest lasts, opening with `The layout has
  changed and a rebuild is needed: nothing is sent to Discord until Rebuild makes the new one.`
  The check's category row fails saying the same, and its connection row says that no connection
  is opened meanwhile.
- **Set up Discord does not end it.** Its category step fails, `The category NAME holds an earlier
  layout, which a rebuild alone replaces: click Rebuild.`, nothing in Discord touched. For a
  project disconnected besides, whose row says `Disconnected, and the layout has changed since, so
  a rebuild is needed: click Set up Discord, then Rebuild.`, that same click clears the
  **Disconnect**'s mark, which enables **Rebuild**.

The rebuild is what ends the rest. Where the category of an earlier layout was deleted in Discord,
**Set up Discord** creates it afresh with the new layout instead, forgetting the ids of the old.

**The five permissions.** The authorization link, the setup's permission step, and the check ask
for the same five, from one list, and for no other:

- **View Channels**, to see the category and its channels.
- **Send Messages**, to post in `needs-you` and to start a post in a forum.
- **Send Messages in Threads**, which reopening an archived post requires.
- **Embed Links**, for the goal and the finished description, each held in an embed.
- **Manage Channels**, to create the category and its channels and to remove what a finish, a
  repair, and a rebuild remove.

Manage Roles is never asked for, since a channel's overwrites are set only in the request that
creates it, nor Manage Threads, since the state tags are ordinary ones.

**What Discord answers is gone.** When a post or an edit is refused between clicks because what it
names was deleted in Discord (a 404), the extension makes it again by itself, with no notification
and no click, the category alone excepted:

- **A mission's post, gone whole or left without its first message.** The one repair serves both:
  what is left of the post is removed, with whatever people wrote in it, and the mission gets a new
  post in `active-missions`, named by its title and tagged by its state, the status its first
  message, made silently. The new post's id replaces the old one in what the bridge remembers. A
  post that cannot be removed is kept, so no mission ever has two, and the next keeping tries
  again. A status message is edited only where it changed, so a post deleted while its mission
  stands still is found at the mission's next change, or at the next **Set up Discord**. An idea's
  post in `development-ideas` is repaired the same way.
- **A message of the inbox.** An open wait's message deleted in Discord is posted anew, found at
  its next edit or at the next **Set up Discord**, and mentions you again; one whose wait is
  settled is forgotten.
- **A standing channel.** `active-missions`, `needs-you`, `finished-missions`, or
  `development-ideas` deleted in Discord, found when something is posted into it, is created again in
  the category as a setup creates it, and the same keeping goes over the missions or the ideas once
  more and makes each live mission's post, each idea's post, or each open wait's message, in the new
  one. The finished posts that stood in a deleted
  `finished-missions` are not made again.

The category is never made again by itself. What the extension cannot repair is a fault, of four
kinds, each shown in one error notification naming the fault, with the first refusal met of it,
whose **Open Discord settings** opens this window at its Discord section, where the check and
**Set up Discord** stand:

- **The bot was removed from the server**: Discord refuses the bot (a 403) and refuses it the server
  itself too. Add it again through **Add the bot to a server**.
- **A permission the bot needs was refused**: Discord refuses the bot (a 403) while it is still in
  the server, a permission withdrawn from its role or an overwrite closing a channel to it. The
  check names which permission is lacking.
- **The category was deleted**: a channel was to be made again as a repair, and Discord answers
  that the category is gone. **Set up Discord** makes it afresh with its four channels.
- **A repair was refused**: Discord refuses a repair for another cause, such as a server error.

Each fault is told once, however many requests it refuses, and again only after a keeping that
reaches Discord meets none of it, or at the next **Set up Discord**; its refusals are not told again
as a mission's or an idea's. Every other refusal of a post, an edit, a tag, or a removal is shown in
an error notification naming the mission or the idea and Discord's refusal, told once until a keeping meets it no more,
while a **Set up Discord** tells every one afresh; what was refused is not remembered as done, so
the next keeping sends it again. The mission page's notices stay those of what would stop a run:
no fault is drawn there.

Beneath the Connection row stands the section's **Check**, drawn as the harness check is: one row
per fact the bridge rests on, `✓` before each that passed and `✗` before each that failed, a failed
row in the error colour saying what to do. The rows, in order:

- **The bot's token reads**, naming the application it belongs to; failed while no token is held
  (set one under **Bot**) or when Discord refuses it (replace it under **Bot**).
- **The bot is in the target server**; failed while no server is set (pick one under **Server**)
  or when the bot is not in it (add it through **Add the bot to a server**).
- **The bot holds each permission** the authorization link asks for, one row per permission, View
  Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage Channels, summed from
  `@everyone` and the bot's roles in the server, Administrator holding every one; a lacking one
  says to grant it to the bot's role or to add the bot again through the link.
- **The category and its four standing channels stand and are open to the bot.** They are looked
  for as **Set up Discord** looks for them, by the ids it remembered or, while none are, by the
  category's name and each channel's name and kind, and the bot must hold View Channels on each,
  the category's and the channel's permission overwrites laid over its server permissions. The row
  only reports: that the category stands, holding `active-missions`, `needs-you`,
  `finished-missions`, and `development-ideas`, or what is missing, which **Set up Discord** beside
  it creates, a category renamed since, which it renames, a category or channel closed to the bot,
  which you open to it in Discord, or a category holding an earlier layout, which **Rebuild**
  replaces.
- **The Gateway connection is up**; failed while none is open, which **Set up Discord** opens,
  while it is down and retrying by itself, while it is still opening, or once Discord refused it.

A fact resting on one that failed is not checked and its row says so: the server and the
permissions wait on the token reading, and the permissions and the category on the bot being in
the server. The check sends Discord read requests alone, so it takes and creates nothing there,
opens no connection of its own, and carries no row for Remote Control. It reads `Checking
Discord…` while it runs and is kept for the session, like the harness check: it first runs when the
window first opens, then afresh on its **Check again**, at the end of every **Set up Discord**,
rebuild, and **Disconnect**, and after you change the token, the server, or the category. Check
again is disabled while the check, a setup, or a rebuild runs, and **Refresh** leaves the check as
it stands.

## Recipes

Each recipe in a recipe file is shown as an action where it is fired, on a mission page and on
the side-bar view's rows, and as an action recipe in the Settings window; the recipe files, their
`## Recipes` heading, and the `gurita.ownRecipesFile` setting keep the name recipe.

A recipe is a `###` heading, its name, and one or more named variants, each a literal block of
lines. Each `####` sub-heading beneath the `###` heading names a variant, its lines those of the
first fenced block beneath the sub-heading:

````
### Complete all tasks
Stage: execute tasks

#### Normal difficulty
```
claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive
```

#### Critical tasks
```
claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort xhigh; # interactive
```
````

A recipe with one fenced block and no `####` sub-heading is a recipe of one variant, named
`default`, in the shipped file, the project's file, and your own file alike, so every such recipe opens on a variant called `default` in its dropdown and in the Settings window.
In the shipped file every recipe names its variant by a `####` sub-heading: one of one line by the
line's model, then its effort, such as `fable xhigh`, and a chain by the steps it goes through, such
as `answer, derive` (see The shipped recipe file below), so no shipped variant is called `default`. A
recipe of several `####` variants, such as `Complete all tasks` above, a recipe of your own running
the plugin's `complete-all-tasks` in one interactive session, keeps the names written. A heading
with no fenced block beneath it and no `####` sub-heading is a recipe of one variant `default` of
no line, which a page leaves off. The shipped `Complete tasks` writes its `####` sub-heading,
`per-task assignment`, with no block beneath it, and that variant is the task run (see Complete
tasks and the task run above).
The variant of a one-block recipe once carried the recipe's name in place of `default`, and nothing
renames what you stored or selected under that old name: a stored copy made under it no longer stands in for the variant, which shows again
beside it, a hiding record or a picked default naming it matches no variant, and a remembered
selection naming it is dropped as one naming a variant gone from the recipe. Once a recipe holds
a `####` sub-heading, only the blocks beneath its sub-headings are read, a block standing above
the first sub-heading included in none; a sub-heading with no fence beneath it is a variant of no
line, and of a variant name repeated within one recipe only the first is read. Headings inside a fence are lines, not headings. The
extension reads recipes from three files, the shipped file, the project's file, and your own file
(see The project's recipe file below), and reads all three in this same form. A recipe's default is the variant picked for it in the Settings window (see Variants
above), and while none is picked its first variant: the recipe button on a mission's page and each
button that runs a recipe by its fixed name run the variant selected in the dropdown beside it, the default until you select
another (see The recipes a page lists and The buttons that run a recipe by its fixed name).

### The stage line

A recipe may declare the one step of the workflow diagram it belongs to, by one `Stage:` line
standing between its `###` heading and its first fence or first `####` sub-heading, outside the
fence, once for the whole recipe:

````
### Derive tasks
Stage: derive tasks

#### answer, derive
```
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:derive-tasks --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```
````

The step is named exactly as the diagram labels its block: `first review round`,
`additional review round`, `derive tasks`, `execute tasks`, `follow up tasks`, or `finish`. The
line opens with `Stage:` at its first column, and the name after it is read with its outer spaces
trimmed. A recipe with no `Stage:` line before its first fence or sub-heading, with more than
one, or with a name the reader does not know (`define`, or a step's name spelled otherwise,
capitals included) is undeclared; a `Stage:` line inside the fence is an ordinary line of the
recipe, and one after the first fence or beneath a `####` sub-heading is not read. The same rule
reads the shipped file, the project's file, and your own file, and a recipe that joins one of an
earlier file keeps that recipe's declaration, its own `Stage:` line not read. The declared step chooses the
mission pages that list the recipe, and while a run of the recipe goes, the block its mission's
diagram fills (see The mission windows above).

### The description line

A recipe may carry one line of description, by one `Description:` line read by the stage line's
rule: standing between its `###` heading and its first fence or first `####` sub-heading, outside
the fence, once for the whole recipe, before or after its `Stage:` line:

````
### Derive tasks
Stage: derive tasks
Description: Record every standing recommendation as its question's answer first, then derive the mission's task list from the requirements.

#### answer, derive
```
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:derive-tasks --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```
````

The line opens with `Description:` at its first column, and the text after it is read with its
outer spaces trimmed and shown as written, backticks and all. A mission page draws it to the right
of the recipe's button (see The recipes a page lists below). A recipe with no `Description:` line
before its first fence or sub-heading, with more than one, or with one holding no text has no
description, and its button stands on its row alone; a `Description:` line inside the fence is an
ordinary line of the recipe, and one after the first fence or beneath a `####` sub-heading is not
read. The same rule reads the shipped file, the project's file, and your own file, and a recipe
that joins one of an earlier file keeps that recipe's description, its own `Description:` line not
read. Every
chain the shipped file holds carries one, and so does `Complete tasks`; its button recipes and its
recipes on an existing idea carry none.

### The recipes a page lists

Each mission's page lists only the recipes that fit the step its workflow diagram fills, the
step to run next, or while a run the extension started for the mission goes the step the
running recipe declares:

- every recipe declaring that step;
- beside them, when **derive tasks** is filled, and when **first review round** is filled while
  any question of the mission is open, every recipe declaring **additional review round**, and
  when **finish** is filled, every recipe declaring **follow up tasks**, the optional step you may
  take there instead of moving on;
- every undeclared recipe, whatever the step.

When **first review round** is filled and git holds a `Starting-state: <path>` commit for the
mission, reachable from `HEAD`, the mission's first run is made: the page lists every recipe
declaring **additional review round** in place of those declaring **first review round**, whether
or not a question is open, so `Review requirements` is offered only while no first run was made.
The extension reads that commit with a `git log --grep` on the marker, beside the
`Requirements-review:` commits, and any such commit counts, whoever made it: a run of
`Review requirements`, another recipe or variant holding the starting-state line, or
`specify-mission-starting-state` run by hand in a terminal. Neither the extension nor the runner
records anything of its own for it. A starting-state line that committed nothing leaves
`Review requirements` listed, to be run again whole; a run that stopped on a later line leaves its
rest to `Approve picks and review again`, whose review, alternatives, and recommendation lines
cover exactly what remained. While a run the extension started goes, the step the running recipe
declares decides the list alone, so a starting-state commit the run lands takes nothing off the
list until it ends.

A page whose diagram fills no block, because a document or the git read the choice needs did not
read, lists every recipe. The page's other rules hold within that list as described below: the
shipped recipes come first, the project's under **Project actions** below them, and your own under
**Your actions** below those, a variant holding a
placeholder the page cannot fill is left off, and one holding a placeholder the extension does not
know is shown as a non-runnable entry when selected. The list follows the step, so it changes
whenever a run or a change to a mission document moves the diagram's filled block. The buttons
that run a recipe by its fixed name (on the question card and its alternatives, **New task**, and
**Ask in mission context**) are offered whatever the step, as are the side-bar view's **New idea**
row and its bootstrap offer row.

Under the page's **Actions** heading the list is drawn in up to three parts, one recipe to a row: each
row holds the recipe's button with its dropdown beside it and, to their right, the recipe's one
line of description from its `Description:` line (see The description line above), a recipe
with none standing on its row alone, while the button's hover text still shows the selected
variant's lines, beneath the recipe's and the variant's whole names. First come the shipped
recipes, one button each in the shipped file's order, with no heading of their own; a project or
own recipe carrying a shipped recipe's name joins that recipe's button rather than adding one.
Beneath them, still under no heading of their own, stand the four mission-wide actions' rows
(see The mission windows above). Directly below those, under **Project actions**, come the recipes of the project's recipe file that
carry no shipped recipe's name, in that file's order, the heading drawn only when at least one of
them fits the step the diagram fills. Then, under **Your actions**, come your own recipes that
carry no shipped or project recipe's name, in your file's order, the heading left out when there is none. Each button shows the recipe's name and, beneath it, the
name of the variant it runs, the one selected in its dropdown, always and exactly as the variant
is named, so a button says which variant a click runs: `Review requirements` as shipped reads
`starting state, review, alternatives, picks`, `Derive tasks` reads `answer, derive`, and
`Complete tasks` on the task run reads `per-task assignment`, and the same button standing on a
variant of your own reads that variant's name. The button lists
no harness, model, or effort; those stay readable in its hover text, which shows, beneath the two
names, the variant's lines as written, and in the Settings window (see Variants above); the task run's hover text says
what it starts instead, and that of `Derive and complete tasks` on its shipped variant adds, beneath
its lines, the Auto-assign step and the task run that follow them.

**The buttons' one width.** Every button under **Actions**, on a mission's page and on an idea's page
alike, has the same width, 20em, and the same height, that of two lines, **Pause execution** and
**Auto-assign**, which show their label alone, included. The width is fixed in the pages' stylesheet,
wide enough for the longest text the shipped recipes draw,
`starting state, review, alternatives, picks`, and follows your font size alone: no variant you pick,
step the diagram fills, edit of a recipe, or recipe you add changes a button's size. The action's name
and the variant's name take one line each, and one longer than the width is cut with an ellipsis, so
the button's hover text opens on both in full, a line each, above the variant's lines. The buttons on
the question and decision cards take no fixed width: each is as wide as its text, and its hover text
shows the variant's lines alone.

Beside each recipe's button, or its non-runnable entry, stands a dropdown of the recipe's
variants, drawn as its arrow alone, since the button beside it already names the variant
selected. Opened, it lists the variants in the recipe's order, the shipped ones first, then the
project's, then your own, each by its name, a variant of the project's recipe file marked
`(project)` after it, those of your own recipe file and your variant store carrying no mark of their
own; the Settings window says where each comes from. The entry of the recipe's default is marked
`(default)` after its name, and after `(project)` where it is the project's: the variant picked with
**Make default** in the Settings window, or the first listed while none is picked (see Variants
above). The mark stays on the default whichever variant you select, no entry carries it while the
default is left out of the dropdown, and the button never shows it. A button whose selected variant is the
project's shows `project` at the end of the variant's line, after its name, never cut even where the
name is. The dropdown offers only the variants the page can draw: a
variant holding a placeholder the page cannot fill, or no line, is left out of it, the task run
alone excepted, and a recipe none of whose variants the page can draw
is not listed. The dropdown stands on the variant selected, and the button's label, its hover
text, and a click all follow it: a click runs the variant the dropdown shows, and picking another
variant starts nothing, so the dropdowns stay enabled while a run is going. The variant you select
is remembered per recipe name on each mission, keyed by the mission's path as the live read lists it,
in VS Code's storage for the open workspace (the extension's `workspaceState`), as a map from
mission path and recipe name to variant name; nothing is written into the project's tree, and the
selection lasts across closing the mission's window and the editor. A remembered selection always wins over
the recipe's default. With nothing remembered, or with the remembered variant one the page cannot
draw, the dropdown stands on the default, or on the first variant drawn when the page cannot draw
the default. When the remembered variant is gone from the recipe, taken out of your own recipe
file for instance, the selection is dropped and the button falls back to the recipe's current
default. Of variants sharing one name, a selection stands on the first. A click on a variant the
page's last list did not show selected starts nothing. The recipes of the buttons that run a
recipe by its fixed name are never listed on the page; those buttons carry their own dropdowns
(see below).

### The buttons that run a recipe by its fixed name

Five buttons on a mission's page run a recipe by its fixed name, whatever the step: **Discuss**
and **Answer** on the question card, **Answer with this alternative** on each of its
alternatives, and **New task** and **Ask in mission context** among the mission-wide actions in
the **Actions** list. The **New idea**
row and the bootstrap offer row run theirs from the side-bar view (see The New idea
row and The bootstrap offer row above), the buttons of an idea's window and the promotion on an
idea's row run theirs (see The idea windows and The Ideas row above). The five pick a variant as
the recipe buttons do. Beside each stands a dropdown of its
recipe's variants, drawn as its arrow alone and listing, opened, the variants in the recipe's
order, marked as the recipe buttons' dropdowns mark them, the default's entry with `(default)` after
its name and your own with no mark, while the button shows the bare name. Every **Answer with this alternative**
button has such a dropdown of its own beside it, one per alternative on the card, so each
alternative's button carries its own variant choice and no dropdown is shared between them. The
dropdown offers only the variants the button can run: a variant holding a placeholder the button has no value for,
one of no line, and one with at least one line on a disabled harness are left out of it.

The dropdown stands on the variant selected, and the button's label, its hover text, and a click
all follow it. Each button, every **Answer with this alternative** button included, standing on
its own dropdown's variant, shows its name and, beneath it, the name of the variant selected, always and exactly as the variant is
named, with that variant's lines as written in its hover text, those of **New task** and **Ask in
mission context** in the recipe buttons' one width and with both names above the lines (see The
recipes a page lists above), a **Discuss** or **Answer** button as wide as its text, a project's variant
marked `project` beneath its name there, so
**New task** on the shipped `discuss-new-task` and **Ask in mission context** on the shipped
`discuss-in-mission-context` each read `fable high` beneath their names; an **Answer
with this alternative** button, on its alternative's row of its own, reads the variant's name
after its name on the same line instead. A click runs the
variant the dropdown shows, and only when the window's last post of the button stood on that
variant; picking another variant starts nothing, so these dropdowns stay enabled while a
run is going.

The variant you select is remembered in VS Code's storage for the open workspace (the extension's
`workspaceState`). For **Discuss**, **Answer**, **New task**, and **Ask in mission context**
it is remembered per recipe on each mission, keyed by the mission's path, in the same map as the
recipe buttons' selections, so every card of a mission shares its selection. For each **Answer
with this alternative** button it is remembered per mission, question, and alternative, keyed by
the mission's path, the question's Short Title, and the Alternative Id, in a map of its own, so a
pick on one alternative leaves every other alternative's button, on that card and on every
other, where it stood, and a click runs the variant its own button stands on. A
remembered selection always wins over the default picked in the Settings window, and picking a new
default leaves it standing. With nothing remembered, or with the remembered variant left out of
the dropdown, the button stands on the default when the dropdown offers it and otherwise on the
first variant offered. For the idea windows' buttons and the promotion on an idea's row it is
remembered once for the workspace, in the same map as the **New idea** row's. When the remembered variant is gone from the recipe, deleted or renamed in
the Settings window or taken out of your own recipe file, the selection is dropped and the button
falls back to the recipe's current default; a variant left out only because its harness is
disabled keeps its selection, which comes back once the harness is enabled again.

A button whose every variant it could run is left out for a disabled harness stays drawn but
disabled, its name alone, with no dropdown beside it and its hover text saying why. A button whose
recipe cannot be read or run at all (no recipe of its name, or no variant the button can fill)
shows its name alone with a hover text saying what the button does, and a click on it tells why
in an error notification.

### The gear beside a button

Beside every button on a mission's page that runs a recipe stands a small gear, which opens the
Settings window at that button's action in one click: beside each recipe's button in the
**Actions** list, the project's and your own included, beside **New task** and **Ask in mission
context**, and, on the question card, beside **Discuss**, **Answer**, and each **Answer with this
alternative**. It stands directly after the button's variant dropdown, or directly after the button
where no dropdown is drawn, is as narrow as the dropdown's arrow, and names the action in its hover
text and to a screen reader, as `Open the settings of New task`.

The buttons of an idea's window carry the same gear in the same place: **Review idea**, **Ask in idea
context**, and **Promote to mission** in the **Actions** list, **Give input** on the question's card,
**Give input from this sample** beneath each of its samples, and **Give input** on every decision's.
The question's gear and a decision's open different entries, each its own button's recipe, while a
sample's opens the question's, the one entry the two buttons share. The window of an idea handed over holds none of these buttons, and so none of their gears, only the one on its title bar.

A click opens the window, or brings it forward, on the action's recipe under **Variants**, expanded
and scrolled into view (see The Settings window above). **Auto-assign** runs no recipe, so its gear
opens the window at **Auto-assign and guideline runs**, whose first values are its own. **Pause
execution** has no entry in the Settings window and carries no gear, and neither does an entry
drawn in place of a button for its unknown placeholder, or a row of the side bar.

The gear is a control of its own, no part of the button: a click on it starts nothing, and it stays
enabled while the button is disabled, while a run of the mission or the idea is going, while every variant is
left out for a disabled harness, and, for **Auto-assign**, while no guideline stands.

### The shipped recipe file

The shipped recipes are the extension's own file, which the package carries as
`bundled/shipped_recipes.md`, read at run time. The extension does not read the Gurita
repository's `snippets/GURITA_USAGE.md`: that file is a document for running chains by hand, its recipes kept
apart from the shipped ones and not matching them in every name and line. Only the `###` blocks under the shipped file's one recipe
section, the `## Recipes` heading, are recipes, listed in the file's order with no heading of
their own on the page, and the notes on running a line on Antigravity stand as prose at the top of the
recipe section. Each chain is shipped once, not once per harness: a line is moved onto another
harness from its harness dropdown in the Settings window (see Variants above), so no recipe is
grouped into one copy per harness. Every shipped recipe holds one variant,
named by one `####` sub-heading. A chain of several lines is named by the steps it goes through, in
order, with no model or effort: `starting state, review, alternatives, picks` on
`Review requirements`, `answer, review, alternatives, picks` on `Approve picks and review again`,
`answer, derive` on `Derive tasks`, and `answer, derive, assign, complete` on
`Derive and complete tasks`, whose variant ends in the task run. `Complete tasks` holds its
`Stage:` and `Description:` lines and no block beneath its sub-heading, its one variant
`per-task assignment` the task run. Every other shipped recipe is one `claude` line, its variant
named by the line's model, then its effort, and nothing else: `fable xhigh`, `fable high`,
`opus high`, or `sonnet medium`. A stored copy of
a variant the file no longer holds, such as an `Antigravity` variant an earlier copy of the file
shipped, stays listed as a stored variant of its recipe, after the shipped one.

Five of the shipped chains were shipped under other names, and nothing carries what you stored or
selected under an old name over to the new one, as nothing renames what you stored under a
one-block recipe's old variant name. For each of the five below: the variants you stored under the
old name, stored copies of its shipped variants included, stay in `~/.gurita/variants.json` but are
listed neither in the Settings window nor on any page; a hiding record
or a picked default under the old name matches no variant, so the renamed recipe shows its shipped
variant and opens on it; a selection remembered under the old name is never read for the renamed
recipe; and
a `### <old name>` heading in the project's `gurita_recipes.md` or in your own recipe file no
longer joins the shipped recipe, so the recipe beneath it is one of the project's or of your own,
with no step and no description but those it declares itself, and what you stored under the old name
joins it. To keep a variant stored under an old name, make it again on the renamed recipe in the
Settings window, or copy its lines from `~/.gurita/variants.json` into your own recipe file as a
variant beneath a `### <new name>` heading.

- `Review requirements` was shipped as `First run`. Nothing you stored or selected under
  `First run` is carried over to `Review requirements`.
- `Approve picks and review again` was shipped as
  `Approve all standing recommendations and review again`, and before that as
  `Requirements iteration`, which also held a second variant,
  `Mixed-agent (Gemini reviews, Claude annotates)`, that the file no longer ships. Nothing you
  stored or selected under either old name, stored copies of the `default` or mixed-agent variant
  included, is carried over to `Approve picks and review again`.
- `Derive tasks` was shipped as `Prepare tasks`. Nothing you stored or selected under
  `Prepare tasks` is carried over to `Derive tasks`.
- `Derive and complete tasks` was shipped as `Prepare and Execute tasks`, which once held two
  variants, `Normal difficulty` and `Critical tasks`, each its two headless lines followed by one
  interactive `complete-all-tasks` line, before its chain ended in the Auto-assign step and the
  task run. Nothing you stored or selected under `Prepare and Execute tasks` is carried over to
  `Derive and complete tasks`. Lines you bring back from there as a variant of your own run as a
  chain, with nothing after them.
- `Complete tasks` was shipped as `Execute tasks`, which once held two variants,
  `Normal difficulty` and `Critical tasks`, each one interactive `complete-all-tasks` line, before
  its button started the task run. Nothing you stored or selected under `Execute tasks` is carried
  over to `Complete tasks`. Lines you bring back from there as a variant of your own run as a
  chain, never as the task run.

The one variant of every shipped recipe was shipped as `default`, before it was given the name it
has now. The chains and the task run took the names of their steps or their setup:
`starting state, review, alternatives, picks` on `Review requirements`,
`answer, review, alternatives, picks` on `Approve picks and review again`, `answer, derive` on
`Derive tasks`, `answer, derive, assign, complete` on `Derive and complete tasks`, and
`per-task assignment` on `Complete tasks`. The recipes of one line took their line's model and
effort: `opus high` on `Finish mission`; `fable xhigh` on
`discuss-open-question`, `discuss-new-mission-idea`, and
`review-mission-idea`; `sonnet medium` on `promote-mission-idea-to-delivery` and
`init-mission-base-workflow`; and `fable high` on `discuss-mission-idea-open-question-with-input`,
`discuss-in-mission-idea-context`, `discuss-in-mission-idea-context-on-decision`,
`discuss-new-task`, `discuss-in-mission-context`, `answer-open-question`, and
`answer-open-question-with-alternative`. Nothing you stored
or selected under the shipped `default` of one of them is carried over to the new name, and nothing
removes it from `~/.gurita/variants.json`. The recipes keep their names, so what you stored stays
under its recipe:

- a stored copy a rename made of `default` no longer stands in for the shipped variant, which shows
  again beside it, the copy listed after it as a stored variant; such a copy of the `default` of
  `Complete tasks` is no longer the task run and, holding no line, is drawn on no page, and one of
  any chain runs its lines as a chain, as it did;
- a stored copy, a duplicate, or a `custom N` made from `default` keeps its lines, but has no
  **Reset**, since the variant it was made from is no longer listed;
- a record of the deleted `default` hides nothing, so the shipped variant shows again, while the
  Settings window still lists `default` as **Deleted**, its **Reset** removing the record;
- a default picked as `default` matches no variant, so the recipe falls back to its first listed
  one, unless a stored copy a rename made of `default` still stands, which the pick then means; and
- a selection naming `default` is dropped, and the button falls back to the recipe's default, unless
  a variant of that name from the project's recipe file or your own joins the recipe, which the
  selection then stands on.

Delete, rename, or pick again by hand in the Settings window and the dropdowns what you want to keep.

The file also shipped a button recipe `answer-open-question-with-recommendation`, run by an
**Answer with recommendation** button the question card no longer carries; accepting a
question's recommendation is left to `Approve picks and review again`,
which accepts every standing one together. Nothing removes what you stored under that name, but
variants stored under it alone are listed nowhere. A recipe of that name in your own recipe file is
a recipe of your own, joined by the variants stored under the name, which the Settings window lists
as an ordinary recipe, and which no mission page draws, since each of its
variants holds `<Short Title>`, a value the page's action list cannot fill.

The file also shipped a recipe `discuss-mission-idea-open-question`, run by a **Discuss** button an
idea's question card no longer carries: the card's buttons are **Give input** and, beneath each
sample, **Give input from this sample**, whose one recipe,
`discuss-mission-idea-open-question-with-input`, runs the same skill and ships as before. Nothing
removes or changes what you stored under the removed name in `~/.gurita/variants.json`, a renamed or
changed variant, a record of a deleted one, and a picked default alike, but it is listed nowhere,
neither in the Settings window nor on a page, unless the project's recipe file or your own holds a
recipe of that name. That recipe is then one of the project's or of your own, joined by what you
stored under the name, which the Settings window lists as an ordinary recipe and no button of an
idea's window runs.

The file also shipped four recipes of one headless `complete-task` line each,
`Single task with Opus xHigh (Claude Code)`, `Single task with Opus High (Claude Code)`,
`Single task with Opus High (Antigravity)`, and `Single task with GPT-6-Luna High (Codex)`, which the
Settings window listed and edited in a part of their own, before the task run composed each
task's line from its assignment. Nothing removes what you stored under their names, but the
variants stored under one, a `custom N` among them, and a copy the window stored under a name you
gave it when you renamed or duplicated one, are listed nowhere, neither in the Settings window nor
on a page, unless a recipe file holds a recipe of that name; a hiding record or a picked default
under one of the four names matches no variant.

Every chain in the file declares the one step it runs, once for the whole recipe, and spans no
other:

- **first review round**: `Review requirements`, one block of `claude` lines (the starting-state
  pass, a review, the alternatives pass, and the recommendation pass), each of them headless.
- **additional review round**: `Approve picks and review again`, whose one
  variant, `answer, review, alternatives, picks`, is one block of `claude` lines (the answer sweep, a review, the
  alternatives pass, and the recommendation pass), each of them headless.
- **derive tasks**: `Derive tasks`, the answer sweep and `derive-tasks`, one block of `claude`
  lines; and `Derive and complete tasks`, one block of the same two lines and no interactive line,
  which the extension follows, once both finished, with the Auto-assign step and the task run (see
  Derive and complete tasks above).
- **execute tasks**: `Complete tasks`, which holds no line: its button starts the task run (see
  Complete tasks and the task run above). It holds no answer sweep and no `derive-tasks` line: a
  mission's tasks are derived by `Derive tasks`, or by the lines of `Derive and complete tasks`,
  before the task run completes them.
- **finish**: `Finish mission`, one `claude` line, its variant `opus high`.

A page filling **derive tasks** thus lists
`Approve picks and review again`, `Derive tasks`, and
`Derive and complete tasks`; one filling **first review round** lists
`Approve picks and review again` beside `Review requirements` while a question is open, such as on a mission
holding a question before its first review commit stands, `Review requirements` alone on a fresh mission with no open
question, and `Approve picks and review again` alone once a `Starting-state:` commit stands for the
mission; one filling **additional review round**, such as a mission whose first review left
questions lacking alternatives or a pick, lists `Approve picks and review again` alone; one
filling **execute tasks** lists `Complete tasks`; and one filling **finish** lists
`Finish mission`. No shipped recipe declares **follow up tasks**. Besides the chains, the file
carries the eight button recipes, none of which declares a step, each one block of one `claude`
line named by the skill it invokes: `discuss-open-question`, `discuss-new-mission-idea`,
`discuss-new-task`, `discuss-in-mission-context`, `answer-open-question`,
`answer-open-question-with-alternative`, `promote-mission-idea-to-delivery`, and
`init-mission-base-workflow`. The buttons on a mission's page and in
an idea's window and the side-bar view's rows run the recipes of these fixed names; `discuss-new-task`'s one line is
`claude "/gurita:discuss-new-task --mission <path> <issue description>" --dangerously-skip-permissions --model "fable" --effort high; # interactive`,
`discuss-in-mission-context`'s is
`claude "/gurita:discuss-in-mission-context --mission <path> <question>" --dangerously-skip-permissions --model "fable" --effort high; # interactive`,
and `discuss-open-question`'s is
`claude "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive`.

Four further recipes work on an idea that already exists, each of one `claude` line and none
declaring a step. The extension's actions on an idea go by these fixed names, so no mission page
lists them, and a recipe of the same name in the project's file or in your own adds variants to
them. The buttons of the idea windows start them (see The idea windows); the Settings window lists and edits them as it does every
other recipe.

- `review-mission-idea` runs one review pass over the idea, headless:
  `claude -p "/gurita:review-mission-idea --idea <idea path>" --dangerously-skip-permissions --model "fable" --effort xhigh;`
- `discuss-mission-idea-open-question-with-input` records the input you type for one of the idea's
  open questions, named by its Short Title, headless:
  `claude -p "/gurita:discuss-mission-idea-open-question --idea <idea path> <Short Title>. <idea input>" --dangerously-skip-permissions --model "fable" --effort high;`
- `discuss-in-mission-idea-context` opens a session on a question about the idea, or on something
  you hold about it:
  `claude "/gurita:discuss-in-mission-idea-context --idea <idea path> <idea question>" --dangerously-skip-permissions --model "fable" --effort high; # interactive`
- `discuss-in-mission-idea-context-on-decision` opens a session on the input you type for one of the
  idea's decisions to be made during delivery:
  `claude "/gurita:discuss-in-mission-idea-context --idea <idea path> On the decision <Decision Identifier>: <idea input>" --dangerously-skip-permissions --model "fable" --effort high; # interactive`

A recipe carrying a prepared input into a skill that also runs without one adds to the skill's name
a suffix saying what it carries, as `-with-input` and `-on-decision` do. The words `On the decision` stand in the last line
itself, so you edit them like the rest of the line, and nothing checks them. No shipped recipe
chains a review pass behind another idea step: you start each pass yourself.

No shipped recipe holds an Antigravity or a Codex line, and none holds `<Task Title>`: each task's
line is composed by the task run itself (see The task run below).

No shipped recipe holds a Claude Desktop line: a variant that sends an action to Claude Desktop is
one you change so yourself, from a harness dropdown in the Settings window (see Variants above).

### The project's recipe file

A project can carry recipes of its own, shared by everyone who works on it, in one Markdown file
under the fixed name `gurita_recipes.md`, directly in the project root, the top level of the git
work tree the extension reads its missions from. No setting names
it, and when the file is absent the project simply has no recipes.

The file is a flat list of `###` recipes in the form above, read exactly as your own recipe file
is (see below): `##` headings in it are ignored, of a recipe name repeated in it only the first is
read, and a recipe may carry a `Stage:` line and a `Description:` line. The recipes are read in
the order shipped, project, own. A project recipe carrying a shipped recipe's name joins it as
further variants, listed after the shipped variants, and an own recipe carrying a project recipe's
name joins it the same way, so all three files' recipes of one name form one recipe, which keeps
the name, the `Stage:` line, and the description of the first file that holds it; a variant
carrying another file's variant name is kept as a second entry beside it. The project's variants
are marked as the project's on a mission page and in the Settings window, and the variant store
names them by the origin `project` in its stored copies, hiding records, and picked defaults, so a
rename, a delete, or a pick of one stays apart from a shipped or own variant of the same name.
Every other project recipe is listed on a mission page under **Project actions**, between the
shipped recipes and **Your actions**.

### Your own recipe file

You can keep recipes of your own in one Markdown file, by default `~/.gurita/recipes.md`, the
`~` standing for your home directory on every operating system. The user setting
`gurita.ownRecipesFile` changes the path; left empty, the default is read, and a leading `~` in
it is expanded. A missing file simply holds no recipe.

The file is a flat list of `###` recipes in the form above, each heading followed by a fenced
block of lines or by `####` variants; `##` headings in it are ignored, and of a recipe name
repeated in it only the first is read. An own recipe carrying the name of a shipped recipe, a
button recipe included, replaces neither that recipe nor any of its variants: its block, or each
of its variants when it writes several, joins the shipped recipe as one more variant, listed after
the shipped variants under its own variant name (a one-block own recipe's being `default`) and
marked as your own. An own variant carrying a shipped variant's name is kept as a second
entry beside it, so every shipped variant stays, and the shipped variant stays the one the recipe
runs first. An own recipe carrying a project recipe's name joins it the same way (see The
project's recipe file above). Every other own recipe is listed below the shipped recipes and the
project's under **Your actions**, in the order your file lists them.
An own recipe may declare its step by a `Stage:` line, as a shipped one does (see the stage line
above), and is then listed only on the pages that step fits; an undeclared one is listed on every
page. It may carry a `Description:` line likewise (see the description line above), shown to the
right of its button. For example:

````
### Review twice
Stage: additional review round
Description: Run the review pass twice in a row.
```
claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```
````

Each line is one of three kinds, read from its text:

- **Headless** when it holds a `gurita:` invocation (`/gurita:` or `$gurita:`) and carries no
  `# interactive` mark: its output is checked, and the chain goes on only when the last whole
  line of its print that is a success, no-op, or stop line of the plugin's fixed console lines
  is a success or no-op line. The whole print is read because a host may print several messages
  for one line (an interim one each time the skill's background agents wake its session), and
  lines of the verdict kind, such as the review's convergence line, never count. A line that
  ended on a stop line, or whose print holds no success, no-op, or stop line, has stopped: it is
  run once more by itself, as written, and the chain stops only when that second run
  stops too (see A headless line that stopped below). One headless line is checked beyond its
  fixed line, the alternatives pass: one that ends on a success or no-op line while an open
  question of its mission still has no alternatives counts as stopped as well (see The
  alternatives pass's gap check below).
- **Interactive** when it ends in a `# interactive` comment: it runs in the terminal as written.
- **A shell step** otherwise: it runs as written.

The placeholders the extension knows are `<path>`, `<Task Title>`, `<Short Title>`,
`<Alternative Id>`, `<idea description>`, `<idea path>`, `<answer text>`,
`<issue description>`, `<question>`, `<note>`, `<Decision Identifier>`, `<idea input>`, and
`<idea question>`. On a line that names an idea `<Short Title>` is the title of one of the idea's
own open questions, and `<Decision Identifier>` is the identifier of one of its decisions to be
made during delivery.
`<note>`, the discussion note, is the one optional placeholder: when it is empty the line is
built with it dropped, together with the `. ` written directly before it, so the line reads as if
it held no note. A mission page fills `<path>`; a
variant holding any other known placeholder is left off the page's list, a recipe every variant
of which is left off is not listed, and the recipe stays reachable by name for the button
that fills it. A variant
holding a placeholder name the extension does not know is shown, while selected, as a non-runnable
entry naming that placeholder and the file it came from.

Values never enter a line's text: each placeholder is written as a reference to a session
variable set in the run's environment, named `GURITA_` followed by the placeholder upper-cased
with spaces turned into underscores: `GURITA_PATH`, `GURITA_TASK_TITLE`, `GURITA_SHORT_TITLE`,
`GURITA_ALTERNATIVE_ID`, `GURITA_IDEA_DESCRIPTION`, `GURITA_IDEA_PATH`,
`GURITA_ANSWER_TEXT`, `GURITA_ISSUE_DESCRIPTION`, `GURITA_QUESTION`, `GURITA_NOTE`,
`GURITA_DECISION_IDENTIFIER`, `GURITA_IDEA_INPUT`, and `GURITA_IDEA_QUESTION`. A shell step
in your own recipe may read them as `"$GURITA_TASK_TITLE"` and the like.

## The runner

Every run is the bundled `runner.py`, started with `python3` as the run terminal's own process at
the project root. A recipe's run is its `chain` command, and so is the Settings window's guideline
run, a chain of its one interactive line (see Task assignment guideline above), **Complete
tasks** starts its `loop` command, the task run (see The task run below), and **Auto-assign** its
`assign` command, auto-assign's check (see Auto-assign above). **Derive and complete tasks** starts
its `chain` command and then, each as a runner of its own, `assign` and `loop`, one after the other
(see Derive and complete tasks above). A line sent to Claude Desktop never reaches it: a variant of that one line is no
run at all, and a chain ending in one hands the runner its earlier lines alone (see Sending an
action to Claude Desktop below). It composes the chain into one script and runs it in one shell session, using
the shell `$SHELL` names as an interactive shell (so it reads `~/.zshrc` or `~/.bashrc`), or
`/bin/sh` with no startup files when `$SHELL` is unset or names a shell outside the sh, bash, zsh
family. Before each line it prints a marker naming the line's number, the total, and its text,
such as `Step 3 of 4: claude -p ...`.
The marker shows every session-variable reference in the line, such as `${GURITA_PATH}` or
`${GURITA_TASK_TITLE}`, as its value, so it names the real mission path and task title; nothing
else in the line is expanded, and the line that runs keeps its references as written, with a session
id added on a headless Claude Code line (see Each step's session below). The marker
is never part of the output a headless line's check reads. When the chain ends it
prints the line the run ended on and the recipe line it stopped at; the terminal closes, and the
live missions are re-read, once the runner exits.

The runner can also be run by hand outside the editor, from the installed extension's own
directory, which holds it beside `bundled/` (for VS Code,
`~/.vscode/extensions/busyminds.gurita-vscode-<version>/`); `python3 runner.py --help` lists its `chain` command, its `loop`
command, the task run, and its `assign` command, auto-assign's check, and their arguments.

### A headless line that stopped

A chain's headless line has stopped when its print's last success, no-op, or stop line is a stop
line, or when its print holds none of the three, an empty print included, such as a session that
died before its message. The runner runs such a line once more by itself, right away, as the recipe
wrote it, so in a fresh session of its own, never by resuming the stopped one. It adds nothing to
the line but, on Claude Code, a session id of its own, another than the first run's (see Each
step's session below); the second run is a
second copy of the line, with its output check, inside the chain's one script, reached only when
the first check found the line stopped. Before it the terminal shows one line naming the step
and the line's text as the step's marker shows it:

```
Running step 2 of 4 once more, its first run having stopped: claude -p ...
```

The second run's print is read exactly as the first's was, by itself, nothing of the first run's
print counting for it. When it ends on a success or no-op line the chain goes on to its next line
as if the line had never stopped. When it stops too, on a stop line or on a print holding none,
the chain stops there and no later line runs: no line is ever run a third time. The report then
names both runs, the line the run ended on being the second run's:

```
Chain stopped at recipe line 2 of 4: claude -p ...
Run ended on: <the line the second run was read by>
The line was run twice, its first run ending on: <the line the first run was read by>
```

A run that printed nothing is reported as `(the line printed nothing)`. A chain that stopped this
way is a stopped chain like any other: its terminal waits for a keypress, it writes no finished
file, and nothing that would follow it is started.

A line you interrupt yourself (Ctrl+C in the run's terminal) is not run again. Where the shell
goes on after the interrupt, as bash and `/bin/sh` do, the runner tells the interrupt by the exit
status the line's `tee` ended with (130) and stops the chain at that line; where the shell itself
ends on it, as zsh does, the chain is reported as ended early at that line. An interrupt during a
line's second run ends the chain there too, reported as stopped or as ended early as the shell
has it, and no later line runs. Only a chain's headless lines are retried this way:
an interactive line and a shell step run once, and the task run retries a task's session by its
own rule (see The task run below).

### The alternatives pass's gap check

`provide-alternatives-to-all-open-questions` ends on `Alternatives embedded.` once at least one
question got its set, listing any questions it left bare only as an advisory beneath that line,
and on `No alternatives embedded — every dispatched question was skipped.` when none did; either
would let the chain go on to the headless recommendation pass, which then stops on the
questions still lacking alternatives. So a chain's line invoking that skill, in any recipe, in
the `claude`, `agy`, or `codex` form, has one more check: when it ends on a success or no-op line,
the runner reads the mission's `open_questions.xml` itself, the mission being the path the line's
`--mission` names, and counts the line as stopped when any open question there holds no
alternative. The advisory the skill prints is not read; the document is. A line that leaves no
such question, such as one ending on `No alternatives embedded — the document holds no
questions.`, goes on as before, and a document that cannot be read counts as a gap.

A gap is handled exactly as a stop: the line is run once more (see A headless line that stopped
above), and when the gap still stands after that second run the chain stops at that line, no later
line runs, the terminal waits for a keypress, and the runner exits 1. The report names the
questions still lacking alternatives as what the line ended on:

```
Chain stopped at recipe line 3 of 4: claude -p "/gurita:provide-alternatives-to-all-open-questions ...
Run ended on: 2 open questions still lack alternatives: "Rollout order", "Cache policy"
The line was run twice, its first run ending on: 2 open questions still lack alternatives: "Rollout order", "Cache policy"
```

Every other headless line is read by its fixed line alone, and the check changes nothing in the
plugin: the skill's own lines and what it prints are as before.

### The task run

The runner's `loop` command is the task run, which **Complete tasks** on a mission page starts with
every remaining task's assignment as its row shows it and the default (see Complete tasks and the
task run above): it completes a mission's remaining tasks one at a
time, each in a fresh headless session of its own under the harness, model, and effort it was
handed, all of them given on its command line, and a run started by hand is given exactly what the
extension gives, through the same flags:

```
python3 runner.py loop --mission <path> [--task <Task Title> <harness> <model> <effort> <source>]... [--default <harness> <model> <effort>] [--notice <text>]... [--pause-file <file>] [--session-file <file>] [--print-dir <dir>] [--end-file <file>] [--progress-file <file>] [--close-when-finished]
```

Each `--task` group hands one task its assignment: the task's title as its `##` heading reads, its
harness (`claude`, `antigravity`, or `codex`), its model, its effort, and the source that gave
them (`pick`, `auto-assign`, or `default`). The one `--default` group hands the harness, model, and
effort every other task takes. A harness or source not among those, a blank model or effort, a
title handed twice, or a second `--default` is refused before anything runs. Each `--notice` hands
one line the run prints in its end, beneath the number of tasks completed and the run's time, in the
order handed, as
the extension hands the notice that the Auto-assign step of `Derive and complete tasks` was skipped
(see Derive and complete tasks above). Before each task the
run re-reads the top `##` heading of the mission's `TASKS_TODO.md` and prints the task, the moment it
started (see Each task's time below), and the assignment it takes, such as
`Assignment: claude, opus, xhigh (by pick)`: a title among the handed
ones takes its own, any other title, such as a task submitted or split while the run is on, takes
the default, and a task left with neither stops the run before anything runs for it. Each task's
line is composed by the runner from its three values alone, one fixed line per harness, closed by
what makes the session leave an id it can be reopened by:

```
claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model <model> --effort <effort> --session-id <uuid>
agy -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model <model> --effort <effort> --output-format stream-json
codex exec '$gurita:complete-task --mission <path> <Task Title>' --dangerously-bypass-approvals-and-sandbox -m <model> -c model_reasoning_effort=<effort> --json -o <file>
```

It runs in a fresh session of its own, its step marker shown as a chain's is and its print going
unchanged to the terminal, so an Antigravity or Codex task shows its JSON events as they come: the
runner renders nothing of them. The session's environment holds `GURITA_PATH` and
`GURITA_TASK_TITLE` and, for the plugin's commit tool to record in every commit the session makes,
`GURITA_HARNESS`, `GURITA_MODEL`, `GURITA_EFFORT`, `GURITA_SOURCE`, and `GURITA_STARTED`, the moment
the run reached the task (see Each task's time below). No limit is set on how long a session may
run.

Once the session has ended, the runner prints the line it ended on and the id the session can be
reopened by, as `Task session id: <id>`, or `none left`:

- On Claude Code the runner chooses the id itself, a fresh UUID for each session, and passes it
  as `--session-id`.
- On Antigravity the id is the `conversation_id` of the print's first event,
  `{"event":"init","conversation_id":…}`, and the line read is the last fixed line of the
  response text gathered from the print's `result` events.
- On Codex the id is the `thread_id` of the print's first event,
  `{"type":"thread.started","thread_id":…}`, and the line read is the last fixed line of the last
  message Codex wrote to the run-local `<file>` its line names with `-o`.

Since the id is read from the first event, a print cut off after it, by an interrupt or a session
that died, still yields it. A session that ended on `Task completed.` takes the run to the next
task; any other has stopped. One that ended on no fixed line, such as an empty print or a session
that died before its message, unless you interrupted it (see below), is first resumed once
headless, right away, before it reaches you: the runner prints
`No fixed line was read, so the session is resumed once headless by its id: <id>` and reopens the
same session by that id with a fixed prompt to carry on, under the same harness, model, effort, and
permission flag:

```
claude -p '<prompt>' --resume <uuid> --dangerously-skip-permissions --model <model> --effort <effort>
agy -p '<prompt>' --conversation <id> --dangerously-skip-permissions --model <model> --effort <effort> --output-format stream-json
codex exec resume <thread_id> '<prompt>' --dangerously-bypass-approvals-and-sandbox -m <model> -c model_reasoning_effort=<effort> --json -o <file>
```

The prompt names no skill, so the session goes on with the task it already holds: `Your last turn
ended on no fixed console line. Carry on with the task from where you left off and finish it as the
complete-task skill directs, ending on the fixed console line it ends on.` The retry runs and is
read as the task's first session is, in a fresh session of its own, its print going unchanged to the
terminal, and its environment holds the task's record with `GURITA_RESUME` set to `headless`, so a
commit made in it records the resume as headless. The runner prints what it ended on, as
`Headless retry ended on: <line>`. A retry that ended on `Task completed.` takes the run to the
next task; one that ended on a fixed stop line, on none, or that failed when it ran, such as a CLI
that could not resume the session, goes to you, as a session that ended on a fixed line other than
`Task completed.`, the no-op line included, does at once. No session is retried twice. Going to
you, the session is reopened as an interactive session in the same terminal, by the id the task's
first session left, under the task's model and effort, and with the permission flag the task's
headless line carries, so the session asks you for no approval its headless sessions never asked
for:

```
claude --resume <uuid> --dangerously-skip-permissions --model <model> --effort <effort> --settings '<hook JSON>'
agy --conversation <id> --dangerously-skip-permissions --model <model> --effort <effort> --add-dir <hook dir>
codex resume <thread_id> --dangerously-bypass-approvals-and-sandbox -m <model> -c model_reasoning_effort=<effort> -c '<notify program>'
```

On a run handed `--remote-control`, the Claude Code line also carries the Remote Control flag and
the hook reporting the remote session's id, as Remote Control on interactive lines below describes;
the other two lines stay as shown.

Its environment holds the task's record with `GURITA_RESUME` set to `person`, a headless retry
before it included, so every commit you make there records the resume as yours, and
`GURITA_TURN_MARKER`, naming a marker file in a
temporary directory of the session's own, outside the project and removed once the session has
ended; the extension learns nothing of it. On Claude Code the line's `--settings` JSON gives that
one session a `Stop` hook whose command only appends a line to the marker file at the end of each
turn:

```
{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"echo turn >> \"$GURITA_TURN_MARKER\""}]}]}}
```

On Antigravity, whose `--settings` carries no hooks, the runner writes for each reopened session a
directory of its own, `<hook dir>`, in that temporary directory, holding `.agents/hooks.json` with
one `Stop` hook whose command appends the same line and prints `{}`, the JSON object Antigravity has
a hook answer with, and the line adds that directory to the one session with `--add-dir`:

```
{"gurita-turn-end":{"Stop":[{"type":"command","command":"echo turn >> \"$GURITA_TURN_MARKER\"; echo '{}'"}]}}
```

On Codex the line's second `-c` sets, for that one session, Codex's `notify` program rather than a
`Stop` hook, so the line carries no `--dangerously-bypass-hook-trust`, no `Hooks need review`
dialog is raised, and Codex's hook review stays as you have it. Codex runs the program at the end
of each turn with a JSON payload added as its last argument, and the program only appends that
argument as one line of the marker file:

```
notify=["/bin/sh","-c","for payload; do :; done; printf \"%s\\n\" \"$payload\" >> \"$GURITA_TURN_MARKER\"","gurita-turn-end"]
```

Since Codex also runs it for a thread of its own that names the session, under another id, the
runner parses each line's `thread-id` and counts a turn's end only for a line naming the
`thread_id` it resumed, reading and ignoring a line that names another thread or none.

In every case nothing is written into your own configuration or the project's tree.

The runner records `HEAD` each time it reaches a task and looks for one thing: a commit whose
subject is exactly `Task-completion: <Task Title>`, as `complete-task` makes it, made after that
`HEAD`. It waits on the reopened session to the end of each of its turns: at the end of the turn
after which that commit stands, it closes the session itself and goes on headless with the next
task, so you close nothing, while a turn that leaves no such commit leaves the session open to
your next one. Should the session not close, the runner kills its process five seconds later, and
should it still stand after that, the runner prints a notice naming it, its harness, session id,
and process id, and starts the next task headless at once in the same terminal, leaving that
session for you to close by hand. A session from which no marker comes, on Claude Code with its
hooks turned off, on an Antigravity that reads no hook from the added directory, or on a Codex from
which no line ever names the resumed thread, is read once you leave it, as is one you leave before
the completing turn ends: with the commit the run goes on headless with the next task; without it the run stops,
whatever you did to `TASKS_TODO.md`, and a commit made under the same title earlier in the run does
not count. A stopped session that left no id is not
reopened, retried, or started afresh: the run stops on a notice naming the task, its harness,
model, and effort, and that no session id was left.

To end a task's headless session yourself, its headless retry included, such as one that seems to
hang, interrupt the run's terminal (Ctrl+C): the session ends as any command does on an interrupt,
and an interrupted session is never retried. Once its process is gone, the runner asks in the
terminal:

```
Task session interrupted: <Task Title>
Open the same session interactively (o) or stop the run (s)?
```

Press `o` to open that same session interactively: the task goes straight into the resume a
stopped session gets, by the id it left, its end read and the run going on exactly as above. Press `s`, or
interrupt again at the question, to stop the run there with nothing reopened; keys typed before the
question shows, and any other key, are passed over. An interrupted session that left no id stops
the run on the notice above, with no question. The runner tells an interrupted session from one
that stopped by the exit status its line or its shell ended with (130), or by the interrupt
reaching the runner itself, so it asks under zsh, bash, and sh alike. Nothing else watches a
session or limits its time, the session file's look for an id below reading nothing of its
progress: it runs for as long as it takes unless you interrupt it.

To stop a task run without interrupting the task in flight, ask for a pause: `--pause-file`
hands the path of a pause-request file, which a mission page's **Pause execution** writes and
**Cancel pause** removes for the task run the extension started (see Pausing the task run
above), and the run checks whether a file stands there each time it is about to start a task,
once the task before it has fully ended, its headless retry and its interactive resume included,
so a task that is running always runs to its end first. A file
standing at that check ends the run there, before the next task, on
`Loop paused on request before task: <Task Title>` with the number of tasks completed beneath it.
The run only looks whether the file stands and never writes or removes it, so a request withdrawn,
the file removed, before the check counts for nothing, and a run with no task left finishes as it
always does, whether the file stands or not. A run handed no `--pause-file` never pauses.

To learn each task's session while the run goes, hand `--session-file` the path of a session file,
as the extension does for the task run it starts (see Each task's session above). Each time a
task's session id is known the run writes the file whole afresh, at once, a file written beside it
and renamed over it, so a reader that finds it standing reads all of it: on Claude Code as soon as
the runner has chosen the UUID, before the session starts, and on Antigravity and Codex as soon as
the print's first event names the id, the runner looking at the session's print for that event five
times a second while the session runs, and only until it is read, or, if it was not read meanwhile,
once the session has ended. The file holds one JSON object:

```
{
  "sessions": [
    {"title": "Add The Parser", "harness": "claude", "session_id": "0b7c…", "started": 1795791005},
    {"title": "Write The Docs", "harness": "codex", "session_id": "019a…", "started": 1795791759}
  ]
}
```

with one entry per task whose session id the run has known, in the order known, a task known again
taking the place of its earlier entry at the end, each entry's `started` the moment the run reached
its task, as its sessions hold it in `GURITA_STARTED`. A headless retry and an interactive resume reopen
the same session by the same id, so they add no entry, and a session that left no id is not written.
A file that cannot be written is told in one line once the session has ended, and the run goes on.
A run handed no `--session-file` writes nothing.

The same file tells of a task that waits on you. From the moment the run reopens a stopped task's
session for you until that task ends, completed or stopping the run, the file holds a second field,
`reopened`, beside `sessions`:

```
{
  "sessions": [
    {"title": "Add The Parser", "harness": "claude", "session_id": "0b7c…", "started": 1795791005}
  ],
  "reopened": {"title": "Add The Parser", "harness": "claude", "ended_on": "No task matches the given name."}
}
```

Its three fields are those the progress file holds for the same task (see The progress file below),
but the session file needs no Discord: the extension hands it to every task run it starts, on every
project, and tells you of the task from there (see A task that waits for you under The mission
windows). The run writes the file with `reopened` before your session starts and without it as the task
ends, before it goes on to another task or writes its end file. A write that fails is told in one line,
and the run goes on.

To keep each Antigravity task's print beyond its session, hand `--print-dir` a folder outside the
project, as the extension hands `~/.gurita/antigravity-prints` (see Showing a task's thinking above);
the runner makes the folder when it does not stand. Each Antigravity task session's print is
appended there as the session goes, through the same `tee` that shows it in the terminal, to a
fresh file opening `.gurita-print-`, renamed to `<conversation_id>.jsonl` as soon as the print's
first event names the id, before the session file names the session, and the task's headless retry
appends its print to that same file beneath it. An interactive resume is not teed, so nothing of
it reaches the file. A session that left no id has its fresh file taken away; every other kept
print stays, the runner removing none. A folder or file that cannot be written, or a file that
cannot be renamed, is told in one line once the session has ended, and the run goes on without
keeping that print. Claude Code and Codex keep their own transcripts, so nothing of theirs is
written there, and a run handed no `--print-dir` keeps nothing.

**Each task's time.** The run takes each task's time for you to see and for its commit, and sets
no limit by it and cuts nothing off. It notes the moment it reaches a task, where it records
`HEAD`, and counts wall clock from there until the task ends for the run, its headless retry and
your interactive resume included. Beneath the `Task: <Task Title>` line it prints that moment in
your local time and its offset from UTC, and when the task ends, completed or stopped, the time it
took, as the task's last line:

```
Task: Add The Parser
Task started: 2026-11-27 15:50:05 +0100
Assignment: claude, opus, xhigh (by pick)
…
Task took 12m 34s
```

A time under a minute reads like `34s`, and one of an hour or more like `1h 2m 3s`. A task stopped
before it runs, for having no assignment, prints neither line. Every session of the task, its first
one, its headless retry, and the one reopened for you, holds the moment as `GURITA_STARTED`, whole
seconds since the Unix epoch, whatever value the runner was started with, so the plugin's commit
tool writes the whole seconds since it as the last trailer of the task's `Task-completion:` commit,
such as `Gurita-Duration: 754s`; the task's entry in the session file below holds the same moment
as `started`. A mission window's Tasks pane shows both: each completed task's time beside its title,
read back from that trailer, and, while the run goes, a live timer beside the title of the task in
flight, counted from `started` (see The mission windows above).

The run ends on `Loop finished: no task remains` once no heading is left; with
`--close-when-finished` that finished run, and a run paused on request, exit without waiting for a
keypress, while a stopped one waits. Beneath the number of tasks completed, whatever the run ended
on, it prints its own whole time, from its start to its end, such as `Run took 1h 14m 37s`.

### Closing a finished run's terminal

The user setting `gurita.autoCloseFinishedRuns`, on unless you turn it off, closes a run's
terminal by itself once the run finishes: a chain that ran all its lines, the guideline run once
you leave its session among them, a task run that ended
on `Loop finished: no task remains` or paused on request, or an Auto-assign run that took every remaining task, prints its report and exits without waiting, so the terminal
closes by itself. The mission's page is usable again at the run's end file in either case (see When
a run ends above), a terminal still waiting for its keypress included. A
run that stopped, a chain that stopped or ended early, a task run that stopped at a task, or an
Auto-assign run that left a task or took nothing, still prints
`Press any key to close this terminal.` and waits for a keypress, so you can read why. With the
setting off, every run waits for a keypress, finished or stopped, and its terminal closes once you
dismiss it. The setting is read each time a run starts, and the extension passes it to the runner
as the option `--close-when-finished` of its `chain`, `loop`, and `assign` commands.

### The finished file

The runner's `chain` command takes the option `--finished-file FILE`, which the extension passes
when it runs a chain's earlier lines ahead of a last line it sends to Claude Desktop (see A chain
ending in Claude Desktop below), naming a file `finished` in a directory of its own, made afresh
under the system's temporary directory with a name opening `gurita-desktop-`, and when it runs the
lines of `Derive and complete tasks` ahead of its Auto-assign step and its task run (see Derive and
complete tasks above), in a directory whose name opens `gurita-chain-`. When the chain ran
all its lines, the runner writes FILE, empty, once its shell has exited, before it prints its
report and before any wait for a keypress, with or without `--close-when-finished`, so the
extension learns the lines finished without waiting for the terminal to close. A chain that
stopped or ended early writes nothing, and without the option no file is written. A file that
cannot be written is reported in one line beneath the report,
`The finished file <FILE> could not be written: <reason>`, and the extension, finding no file,
sends nothing and starts nothing more. No other run is passed the option; an Auto-assign run's result file, which its
`assign` command takes as `--result-file`, is looked for in the same way, while the run goes and
once more when its terminal closes (see Auto-assign above).

### The end file

Each of the runner's three commands, `chain`, `loop`, and `assign`, takes the option
`--end-file FILE`, through which the extension can learn how a run ended without waiting for its
terminal to close; the extension hands it to every run it starts for a mission or on an existing
idea, shows the run ended the moment the file stands (see When a run ends and An idea's runs above),
and reads the file's fields into the run's report (see The last run's report above). A run it starts
for neither, from **New idea** or **Bootstrap the workflow**, is handed none and ends for the
extension when its terminal closes. On every end of the run, finished or stopped, the runner writes FILE once its
work is over, before it prints its report and so before any `Press any key to close this
terminal.`, with or without `--close-when-finished`, and after the finished file or the result file
it writes on that end. A run refused before anything runs, such as a task run handed a blank model,
writes it too, before its `Error:` line. FILE is written whole at once, a file written beside it and
renamed over it, so a reader that finds it standing reads all of it, and holds one JSON object:

```
{
  "outcome": "stopped",
  "line": 3,
  "total": 4,
  "skill": "provide-alternatives-to-all-open-questions"
}
```

`outcome` is `finished` for a run whose runner exits 0: a chain that ran all its lines, a task run
that ended on `Loop finished: no task remains`, or an Auto-assign run that took every remaining
task and wrote its result file. Every other end is `stopped`, the runner exiting 1: a chain that
stopped or ended early, a task run paused on request or stopped at a task, an Auto-assign run that
left a task or took nothing, and a refused run. For a chain that stopped or ended early, `line` is
the number of the recipe line its report names, as in `Chain stopped at recipe line 3 of 4`,
`total` the number of its lines, and `skill` the skill that line invokes, its name after `gurita:`,
or `null` for a shell step or any line invoking none; every other end holds the three as `null`. A
file that cannot be written is reported in one line beneath the report, or beneath the `Error:`
line of a refused run, `The end file <FILE> could not be written: <reason>`, and a run handed no
`--end-file` writes nothing.

### The progress file

Each of the runner's three commands also takes the option `--progress-file FILE`, naming a file
beside the end file, through which a reader that cannot see the run's terminal learns three things
the terminal alone shows otherwise: the line a stopped run ended on, the step a chain has reached,
and the task whose session the task run has reopened for you. The option is meant only for the runs of a project connected to Discord: the extension
hands it, as `progress` in the end file's own directory and directly after `--end-file`, to every
run it starts for a mission, a chain, a task run, and an Auto-assign run alike, and to every run it
starts on an existing idea, only while the project is connected as the run starts. A chain's lines
and its end, those of **Derive and complete tasks** included, and the task run's tasks handed to you
so reach the mission's post and the `needs-you` inbox, and an idea's open session the idea's post and
its stopped run the same inbox (see Discord under The Settings window). No run of a project not
connected is handed it, a task reopened for you being told there through the session file alone (see
The task run above), and no run that belongs to neither, **New idea**'s included. Neither the mission page nor the status area reads what it adds. With or without it the
terminal shows exactly the same.

With the option the end file holds a fifth field, `ended_on`, the line a stopped run ended on as
the terminal prints it:

```
{
  "outcome": "stopped",
  "line": 2,
  "total": 3,
  "skill": "derive-tasks",
  "ended_on": "No task matches the given name."
}
```

For a chain that stopped or ended early it is the text its report prints after `Run ended on: `,
such as `(the line printed nothing)` or `(no headless line read)` where no line was read. For a task
run stopped at a task whose headless session ran, it is the line that task's last headless
session, its first one or its headless retry, is reported as having ended on, the text after
`Task session ended on: ` or `Headless retry ended on: `, or that report line whole for a session
that ended early, such as `Task session ended early, its shell exiting with status 130`; the task's
session reopened for you does not change it. Every other end holds `null`: a finished run, a task
run paused on request, stopped at a task with no assignment, or unable to read its task list, every
Auto-assign run, and a refused run.

A chain also writes FILE as each of its lines starts, before that line's step marker, whole at
once, a file whose name opens `.gurita-progress-` written beside it and renamed over it, so a reader
that finds FILE standing reads all of it. It holds one JSON object on one line:

```
{"line": 2, "total": 3, "skill": "derive-tasks"}
```

`line` is the number of the line starting, `total` the number of the chain's lines, and `skill` the
skill that line invokes, read as the end file reads it, or `null` for a shell step or any line
invoking none. A line run once more after it stopped writes nothing new, and FILE is left as the
last line to start wrote it. A file that cannot be written changes nothing the terminal shows, and
the chain goes on.

The task run writes FILE as it reopens a stopped task's session for you, whole at once in the same
way, so a reader can say that a task waits on you while the run still goes and its end file does
not yet stand. It holds one JSON object on one line:

```
{"title": "Add The Parser", "harness": "claude", "ended_on": "No task matches the given name."}
```

`title` is the task's title, `harness` the harness its session runs on (`claude`, `antigravity`,
or `codex`), and `ended_on` the line its last headless session is reported as having ended on, the
same text the end file names for a run stopped at that task, an interrupted session's ended-early
line included when you chose to open it at the question. The run removes FILE when that task ends,
whether the commit completing it was made and the run goes on with the next task or the run stops
there, so FILE stands only while your session is open. A file that cannot be written or removed
changes nothing the terminal shows, and the run goes on. Auto-assign writes nothing into FILE.

Without the option the end file holds its four fields alone and no progress file is written; the
session file, the reopened session's line, and the terminal's print are the same either way.

### Each step's session

Each run of a headless Claude Code line of a chain, and the line the `assign` command is handed when
it is one, runs under a session id the runner chooses, as a task of the task run does: a fresh UUID,
added as `--session-id` right after the line's command, its first word, `claude`:

```
claude --session-id 0b7c… -p "/gurita:derive-tasks --mission pkg/mission_alpha/" --dangerously-skip-permissions --model "opus" --effort high;
```

A line that stopped and is run once more gets a new id for its second run. The id is added whether
or not anything asks for it, and a chain's markers show the line as the recipe wrote it, without it;
an Auto-assign run's marker shows its line with the id. These lines run exactly as written, with no
session known for them:

- a line on Antigravity or Codex, or any line whose first word is not `claude`;
- a Claude Code line that already names its own session, by `--session-id`, `--resume` (`-r`), or
  `--continue` (`-c`);
- an interactive line, which opens its session in the run's terminal, and a shell step.

To learn each step's session while the run goes, hand `chain` or `assign` the option
`--session-file FILE`, as the task run takes it (see The task run above). Each time a run of a line
under an id the runner chose is about to start, the runner writes FILE whole afresh, at once, a file
whose name opens `.gurita-sessions-` written beside it and renamed over it, so a reader that finds it
standing reads all of it. It holds one JSON object, each entry naming the step where the task run's
names a task, and, ahead of them, the number of the line running as `line`:

```
{"line": 2, "sessions": [
  {"line": 1, "total": 3, "skill": "answer-all-open-questions-with-recommendation", "harness": "claude", "session_id": "0b7c…", "started": 1795791005},
  {"line": 2, "total": 3, "skill": "derive-tasks", "harness": "claude", "session_id": "51fe…", "started": 1795791759}
]}
```

`line` is the number of the step's line, `total` the number of the chain's lines, and `skill` the
skill that line invokes, as the end file names them, or `null` for a line invoking none; an
Auto-assign run's entry is always line 1 of 1 with `skill` `null`, since its line invokes no skill,
whatever the briefs in its prompt name. `started` is the moment that run of the line started, in
whole seconds since the Unix epoch. The file holds one entry per step so far, in the chain's order,
the session of a line's second run taking the place of its first's. As a chain's step with no session
known starts, the runner writes the file too, its `line` naming that step and no entry added: the step
running has a session known only while the last entry names the same line, so an earlier step's
session no longer stands once the chain has moved on. An Auto-assign run with no session known writes
nothing. A file that cannot be written is reported in one line before a line under an id runs,
`The session file <FILE> could not be written` and, on an Auto-assign run, why, and
the run goes on. Without the option no file is written, and the progress file is the same either way.

The extension hands the option to every chain and every Auto-assign run of a mission or an idea, on a
project connected to Discord or not, FILE being `sessions.json` in a fresh directory opening
`gurita-sessions-` under the system's temporary directory, outside the project, as a task run's is. It
reads the file five times a second while the run goes and holds the session of the step running, with
its line, total, and skill, in memory only, under the mission's or the idea's path, which is the
session the status area's **Show thinking** opens (see Showing the running step's thinking above); it lets it go at a
step reporting none and when the run ends, and takes the directory away then, or at the terminal's
close should that come first. Nothing of it is stored. A run that belongs to neither is handed none,
and neither is a run whose directory cannot be made, which runs all the same.

### Remote Control on interactive lines

The `chain` and `loop` commands also take the option `--remote-control NAME FILE`, through which an
interactive Claude Code session of the run, a chain's interactive line or a task session reopened
for you, is started for Claude Code's Remote Control, so it can be reached over the network, under
the session name NAME, and reports the remote session's id into FILE. Like the progress file, the
option is meant only for the runs of a project connected to Discord: the extension hands it, directly
after the progress file, to every chain and task run it starts for a mission and every run it starts
on an existing idea while the project is connected, never to Auto-assign's run or **New idea**'s, and
to none on a project not connected, whose runs build every line exactly as without it. NAME is the
mission's title, or the idea's, its path standing for a title it lacks, and the action the run was
started as, joined by ` · `, such as `Data import · Review requirements`, the run following the chain of
**Derive and complete tasks** named after that action, and a run held under a finished mission's
path after that path, since it has no live title; FILE is
`remote-id` beside the end file, which the extension reads as it reads the session file (see
Interactive sessions under Discord in The Settings window). No recipe line carries the flag, and
no shipped, project, or stored variant is edited for it: the runner adds it as it composes the
chain's script and as it builds a reopened task session's line.

In a chain handed the option, every interactive line whose command, its first word, is `claude`
runs with two things added right after that word, `--remote-control NAME` and a `--settings` JSON
that hands that one session a hook, nothing in your Claude Code configuration changing:

```
claude --remote-control 'gurita mission_alpha' --settings '{"hooks":{"SessionStart":[...],...}}' "/gurita:discuss-open-question --mission pkg/mission_alpha/ ..." --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive
```

The hook is registered on every event from the session's start to the end of a turn, `SessionStart`,
`UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PermissionDenied`, `PostToolUse`,
`Notification`, `SubagentStart`, `SubagentStop`, `PreCompact`, `PostCompact`, and `Stop`, and each
runs the same command. While the session is connected to Remote Control, Claude Code sets
`CLAUDE_CODE_BRIDGE_SESSION_ID` in its hooks' environment, and the first event to find it set writes
its value, one line, into FILE, whole at once, a file named after FILE written beside it and renamed
over it; no later event rewrites it. Which event first sees the variable is left to the session: on
Claude Code 2.1.340 the session connects just after its first prompt is submitted, so `SessionStart`
and that first `UserPromptSubmit` find the variable unset and a later event, at the latest the
turn's `Stop`, writes it. For a reopened task session the extension therefore also reads the id from
the session's transcript, from the `bridge-session` and `bridge_status` records Claude Code writes
there as the session connects, and takes whichever of the two gives it first. The id is the one
Claude Code itself shows the session at, such as `session_01AbC` in
`https://claude.ai/code/session_01AbC`. With Remote Control turned off in your Claude Code settings
(`"disableRemoteControl": true`) the session never connects, the variable is never set, and FILE is
never written. The command prints nothing, a FILE that cannot be written is passed over, and it
always exits 0, so it never holds up or changes the session. A chain neither makes nor removes FILE,
and a blank NAME or FILE is refused before anything runs.

A headless line, a shell step, and an interactive line on another harness, such as `agy -i` or
`codex`, stand as they do without the option, and each step marker still shows the line as the recipe wrote
it, without the added words. Without the option every interactive line runs exactly as written.

In the task run, the same option changes only the line that reopens a stopped Claude Code task
session for you, as The task run above describes it: `--remote-control NAME` is added before the
line's `--settings`, and that line's one JSON carries the same id hook, on the same events, beside
the `Stop` hook that marks a turn's end, `Stop` running the turn-end hook first and the id hook
after it, so the run still sees each turn end and closes the session as before:

```
claude --resume <uuid> --dangerously-skip-permissions --model <model> --effort <effort> --remote-control 'gurita mission_alpha' --settings '{"hooks":{"SessionStart":[...],...,"Stop":[<turn-end hook>,<id hook>]}}'
```

Once that session has ended, whether the run closed it or you left it, the run removes FILE, so FILE
names only a session still open and the id of the next task reopened for you in the same run is
written afresh. A task reopened on Antigravity or Codex is reopened exactly as without the option,
every headless session and its retry are the same either way, and without the option the `claude
--resume` line is exactly the one shown under The task run.

### Ending an interactive session on request

The `loop` command, the task run, also takes the option `--end-session-file FILE`, naming an
end-session request file, through which the session of a stopped task reopened for you on Claude Code
can be ended from outside its terminal, with nothing typed into it, as `--pause-file` lets the run be
paused (see Pausing the task run above). Like the progress file, the option is meant only for the runs
of a project connected to Discord: the extension hands it, directly after the Remote Control input, to
every task run it starts for a mission while the project is connected, that of **Derive and complete
tasks** included, naming `end-session` beside the end file, and to no other run, a chain,
Auto-assign's run, a run of no mission, and every run on a project not connected among them. The
extension writes FILE only on a click on **End session** in Discord, while the session the click was
drawn for is still open (see End session under Discord in The Settings window), and the
runner itself never writes it.

With the option the runner starts such a session in a process group of its own, the terminal's
foreground group while the session is open, so that it can be ended whole without touching the run,
and takes the terminal back once it has ended; the session's line, its environment, and what the
terminal shows are the same. While the session is open the runner looks for FILE twice a second, as it
looks for the end of each of the session's turns (see The task run above). When it finds FILE it
removes it and sends that group, the session and the processes it started in it, SIGTERM, then SIGKILL
when a process of it still stands five seconds later. The run then goes on exactly as when you leave
the session yourself: it prints `Reopened session ended, its process exiting with status …` and judges
the task by its commit, going on headless with the next task where `Task-completion: <Task Title>` was
made after the run reached the task, and stopping there where it was not.

Each request ends at most one session. A FILE already standing as a session is about to be reopened
was meant for one that has ended, so it is removed and ends nothing, and where it cannot be removed
FILE is not looked for while that session is open. FILE is not looked for while a headless session
runs, nor while a session reopened on Antigravity or Codex is open: that session is started as without
the option and is left at the machine. Without the option the runner looks for nothing and starts every
session as The task run describes it.

## Sending an action to Claude Desktop

An action whose selected variant's last line opens with `claude-desktop` (see Variants above)
does not run that line in a terminal: it goes to Claude Desktop, to open as a session in
Desktop's Code tab on the project's folder. A variant of that one line is sent outright at a
click, and a chain first runs its earlier lines in a terminal and then sends its last line (see A
chain ending in Claude Desktop below). That holds wherever the action is fired: its button in a
mission page's action list, such as `Review requirements`, `Derive tasks`, or `Finish mission`, **Discuss**,
**Answer**, and **Answer with this alternative** on the question card, **New task** and **Ask in
mission context** on a mission's page, the side-bar view's **New idea**
row and its bootstrap offer row. Every
other variant runs in a terminal as before.
Claude Desktop is offered only in a local macOS window:
in any other window no such variant is listed or selectable, and a click naming one sends nothing
and starts no run.

The values the action fills or asks for are taken as for any run, in VS Code's own input box or
the input panel, before anything runs, and are written into the prompt itself, since no terminal
holds them: the prompt is the last line's quoted `/gurita:` word as the shell reads it, each
`<name>` replaced by its value exactly as typed, in one pass, and an optional value left empty
dropped together with the `. ` before it, as a run's line drops it. The extension then builds the
`claude://code/new` link, Claude Desktop's own way of opening a session from outside, carrying the
prompt as `q` and the project's root as `folder`, each written as a URI component, and passes it as
the one argument to `open`, the macOS opener, run as a child process. The `Finish mission` line
set to go to Claude Desktop, for a mission at `lib/mission_alpha/` in a project at `/my project`,
is sent as
`claude://code/new?q=%2Fgurita%3Afinish-mission%20--mission%20lib%2Fmission_alpha%2F&folder=%2Fmy%20project`.
Neither the `claude` CLI nor its `--desktop` option is used. The session gets no model, effort, or
permission mode from the line, which carries none (see Variants above), and opens on Claude
Desktop's own settings.

The send is fire-and-forget: no run is tracked for the session Claude Desktop opens. A variant of
one line holds no run at all: the mission's page keeps its action buttons enabled, a second click
sends the action again, the live missions are not re-read for it, and the
**New idea** row's send, as an idea's promotion's, opens no window by itself, since no terminal of its run is open. A click is still refused, as any is,
while a terminal run of that mission is going. After a send that went out VS Code shows nothing;
Claude Desktop coming to the front is the sign. A failed send is told only from the outcome of the
`open` call itself, with no check made beforehand, in one error notification,
`The action "<action>" could not be sent to Claude Desktop: <cause>`, the cause being what the
opener wrote to its standard error, trimmed, or the failed call's own message when it wrote
nothing; nothing runs in its place.

### A chain ending in Claude Desktop

A chain whose last line opens with `claude-desktop`, such as `Review requirements` or `Derive tasks`
once its last line is picked onto it in the harness dropdown, runs its earlier lines first, as an
ordinary run in a terminal of its own: the runner is handed those lines alone, never the Desktop
word, the run is tracked until it ends (see When a run ends above), a click on the mission's page
meanwhile queued behind it as for any run, and the live missions are re-read at its end
and once the terminal closes. The
extension passes the runner `--finished-file` naming a file of its own (see The finished file
above), looks for that file every 200 milliseconds while the run goes, and looks once more when the
terminal closes. As soon as the file stands, the earlier lines having all finished, the last line is
sent to Claude Desktop as above, its prompt the one built at the click, while the terminal still
stands; the runner's end file, which it writes just after, then ends the run. With `gurita.autoCloseFinishedRuns` on, the runner exits
without waiting once those lines finished, so the terminal may close first; the look made at its
close then sends the line. Either way the line is sent exactly once, and the file's directory is
taken away once the extension has looked for the last time. The run of the earlier lines is
notified at its end file as any run is when it holds a headless line (see The run-end notification
above); the session Claude Desktop opens is not.

- A chain whose earlier lines stopped, or ended early, writes no finished file, so nothing is sent
  to Claude Desktop, neither while its terminal stands nor at its close. The terminal waits for a
  keypress as any stopped run's does, so you can read why the chain stopped.
- A chain whose last line's prompt is past Claude Desktop's limit (see below) sends nothing: the
  whole variant runs in the terminal instead as one tracked chain, its earlier lines followed by
  the last line rewritten for Claude Code, with no finished file.
- A send that fails after the earlier lines finished shows the one error notification above, for
  example `The action "Derive tasks" could not be sent to Claude Desktop: <cause>`, and nothing
  runs in its place; the run ends as any does, at its end file. The same notification, with
  nothing started, is shown when the extension cannot make the finished file's directory.
- A click on such a chain is refused while a run of its mission is going, since it cannot be queued (see
  What cannot be queued under The queue's canvas).

### An over-long prompt

Claude Desktop's link cuts its prompt at 14,336 characters, counted as JavaScript counts a
string's length, in UTF-16 code units, so a character outside the Basic Multilingual Plane, an
emoji for instance, counts as two. At the click the extension measures the prompt of the line it
would send, its values written in, the same way: a prompt of up to 14,336 characters is sent as
above, and one past that is not sent to Claude Desktop at all. The action runs in a VS Code terminal
instead, without asking, as an ordinary run tracked until it ends, its values set in the
terminal's environment as for any run, and one information notice says why:
`The prompt of the action "<action>" is too long for Claude Desktop (<length> characters, past its limit of 14,336), so it runs in a terminal instead.`
The terminal runs the line the extension builds from the Desktop line before the run starts, its
opening word `claude-desktop` replaced by `claude` and every other word kept as stored, so
`claude-desktop "/gurita:complete-all-tasks --mission <path>"; # interactive` runs as
`claude "/gurita:complete-all-tasks --mission <path>"; # interactive`, an interactive Claude Code
session on Claude Code's own defaults, or with any flag the line still holds. A variant of that one
line hands the runner that line as a chain of one line, and a chain hands it its earlier lines
followed by that line, so the runner never sees the Desktop word.
