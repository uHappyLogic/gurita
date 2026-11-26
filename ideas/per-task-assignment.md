# Per-task assignment

A draft of one capability for the VS Code extension: choosing the harness, model, and effort each task of a mission runs under, by hand for the tasks that need it and by a model run for the rest. It was started on 2026-11-26, and the maintainer names the capability as the extension's next big thing. The idea states it as it was first put, and everything after that section is this draft's reading of it against what the extension does today, except the five sections from A possible shape to The unit of an assignment, which hold the directions the maintainer gave later the same day, each after the one before it. A possible shape holds the shape the maintainer set out. What it replaces holds the direction that the shape takes the place of the looped task run and its rule file whole, instead of standing on them. Execute tasks and a task that stops holds the direction that **Execute tasks** keeps its name and becomes the shipped task run, every task headless, and that a task that stops is resumed interactively by itself, the resumed session awaited as a headless one is. What a run records holds the direction that each task's `Task-completion:` commit says what completed it, and that auto-assign's result is kept and checked against what it was made from. The unit of an assignment holds the direction given last: an assignment is a harness, a model, and an effort, whether a pick, auto-assign, or the default gave it, and no longer the name of a single-task line. Nothing here is decided, and those directions too bind work only once a mission's decisions take them up. The draft uses the plugin's and the extension's words as they stand on `main` at the extension's 0.4.0 release.

## The idea

- **Every task carries an assignment.** The mission window lists the tasks, and each one is assigned a model, by default the default one.
- **The person overrides the tasks that need it.** An override is saved in the project folder.
- **Auto-assign follows the saved overrides.** One click, and a model run goes through all the tasks, reads the past overrides, and assigns each task as tasks of its kind were assigned before. An example: model generation is always done with one model and effort, so every later model-generation task gets the same.
- **Later, a guideline from past executions.** A run looks at what was executed and writes an assignment guideline, judging for instance whether a task really needed a strong model.

The choice is of the harness as well as the model: different models make different things, in design work most of all, so which harness and model a task goes to is part of the work's outcome and not only of its cost.

## Why

- **Nobody assigns sixty tasks by hand.** An average-sized mission in another of the maintainer's projects held 61 tasks, and assignment by hand does not happen at that size, so without auto-assign every task runs on the default.
- **The assignment decides what is made, not only what is spent.** For code the choice is mostly cost against risk. For design and copy it changes the result, which is the reason a user other than the maintainer wants it.
- **It removes a step of thought, as the plugin did.** The maintainer's own weighing: no strong need for it today, since velocity is not what is being maximised, and an expectation that once delivered it changes the work as much as clicking buttons in place of typing commands did.

## What stands today

The extension already assigns per task, in one place and one way. `gurita-vscode/USAGE.md` holds the mechanics under **The looped task run and the rule file** and **Single-task lines**; in short:

- An assignment is the name of a single-task line, and a line fixes harness, model, and effort together.
- The rule file in the project root gives each remaining task a line by pattern over its title and brief, first match winning, with one default.
- The assignment is shown in a looped recipe's preview, after a click on that recipe, where any task can be given another line for that run.
- No shipped recipe is looped, so the whole of it is reached only through a recipe the person writes.

This is the decision recorded on 2026-11-19 as **Per-task model assignment**, in the commit `Recommendation-answer: Per-task model assignment` of the mission that revised the extension's design draft. Its question and its seven alternatives stand in that commit's removed lines, and they are worth reading before this draft is taken up, because the idea would replace what that decision chose, on four points:

| | Decided 2026-11-19, standing today | The idea |
|---|---|---|
| What assigns | patterns the person writes | a model run reading the tasks and the saved overrides |
| An override | lasts one run, kept nowhere | saved in the project folder |
| What an override teaches | nothing, until the person writes a rule for it | the next auto-assign follows it |
| Where the assignment is seen | a looped recipe's preview | the mission window's task list |

Two of the alternatives rejected then are this idea's halves. **Assignment table in a project file** was set aside because the extension would start writing into the project and because entries keyed by a task's title go stale: a title leaves the task list when its task completes and may be used again. A model run reading each brief was named in the question and enumerated by no alternative. The reason given for choosing rules still holds and is the bar the idea has to clear: a handful of rules covers a long task list with no per-task work, and a wrong match is caught in the preview before it spends tokens.

## A possible shape

The shape the maintainer set out on 2026-11-26, after this draft's first version, with the additions settled alongside it. It turns the idea's last step into its first: the guideline is what auto-assign reads, and the saved overrides and the completed tasks are what the guideline is written from. The steps are written as the later directions leave them: with no rule file and no looped recipe, with the task run standing behind **Execute tasks**, and with an assignment made of three values and not of a line's name. What it replaces says what the first takes away, Execute tasks and a task that stops what the second does, and The unit of an assignment what the third changes.

1. **The guideline is one tracked file.** `task_assignment_guideline.md` stands directly in the project root under that fixed name, beside the project's recipe file, and is committed. It is prose, written by kind of work and what each kind demands: the strongest model at the highest effort for one kind, a particular model for design because of what it makes. A harness, a model, or an effort named in it stands only as the current mapping of a demand.
2. **A pick is saved for the person who made it.** A pick on a task sets its harness, model, and effort and saves the override in the workspace's storage: the task's title and brief as they stood, and the three values picked. Overrides are one person's and are not tracked.
3. **A session writes the guideline from two histories.** A button in the Settings window starts an interactive session under a prompt the extension owns. The extension hands it the saved overrides, and it reads the completed tasks from their `Task-completion:` commits, each a title, a brief, and a verified bar. The session groups the work into kinds, asks the person what each kind should run under, and writes the file. It needs no override to start, since the commits alone give the kinds. Once the file stands, the button reads **Update guideline** and says how many overrides were saved since the file last changed.
4. **Auto-assign follows the guideline, and only the guideline.** An **Auto-assign** button stands among a mission page's actions, disabled while the project has no guideline, its disabled state leading to the Settings button. A click runs a headless line under a second prompt the extension owns, given the guideline, the remaining tasks, and the harnesses the person has enabled with each one's model and effort lists, and it names for each task the harness, model, and effort among them nearest to what the guideline demands. So a collaborator without the harness the guideline's author runs, or without a model the guideline names, still gets an assignment. Its print is held to a contract, one harness, model, and effort per task title, each value checked against the enabled harnesses and their lists, and a task it gives a value outside them is left as it was.
5. **Three sources, in one order, giving one thing.** A task's assignment is the person's pick, else auto-assign's, else the default, and each of the three gives the same three values: a harness, a model, and an effort. A pick is pinned, so a later auto-assign never replaces it. No rule file is read, so nothing assigns by pattern.
6. **The list shows it before anything runs.** The **Remaining tasks** list shows each task's harness, model, and effort beside its title and which of the three sources gave them, each still open to a pick. The list is the preview: it stands before any click, and no run shows another.
7. **A shipped task run takes each task's assignment.** One run, reached from the mission's page as **Execute tasks** with no recipe of the person's own, completes the remaining tasks one per headless session, each on the harness and with the model and effort its assignment holds.

The shape answers the drawbacks named on 2026-11-19. The extension still writes nothing into the project's tree: the overrides stay in the workspace's storage, and the guideline is written by the session, as a skill's session writes its files. An override holds the title and brief beside the three values, so it still says what kind of work the task was once the task has left the list. And one person's harness is not pushed onto another, since what is shared names demands and each person's auto-assign maps them to the harnesses and models that person has.

It has a precedent in the plugin: a finished mission's recorded answers are distilled into the project's principle store, which later recommendations read. Saved overrides and an assignment guideline are the same loop, one level down, from a person's corrections to a standing text a model follows.

One thing it rests on is in neither the extension nor the plugin today: a record of what completed each task. What a run records holds the direction given for it.

## What it replaces

The direction the maintainer gave on 2026-11-26, after the shape: the shape does not stand on the looped task run, it replaces it whole. The looped run was built for the 2026-11-19 decision and is reached today only through a recipe a person writes, so no shipped action is lost with it.

What goes:

- **The looped recipe.** The slot line `<single-task line>`, the kind of recipe it makes, and the preview a click on such a recipe shows, with its **Start run**. The task run is shipped, and the **Remaining tasks** list shows what it will do.
- **The rule file.** `task_line_rules.txt` is read by nothing, in the extension or in its runner, and this repository's own leaves the tree.
- **The override for one run.** A pick is the only override, saved and pinned until the person changes it or its task completes.

What the task run keeps, because the shape's last step needs it: a fresh session for each task, the top remaining heading of the task list read again before each, the run going on by itself only when the task's line ended on `Task completed.`, and a stop, before anything runs, at a task with no assignment. What a task ending on any other line leads to changes, as the next section sets out. The named single-task lines are no longer what is assigned, since an assignment is three values, and what is left of them and of their part of the Settings window is open, below.

What is given up, to be weighed before a mission takes this up:

- **The floor that costs nothing.** Rules assign a whole list with no click and no tokens, and give the same result every time. Without them a project with no guideline, or a list auto-assign was never run on, runs every task on the default, and an assignment covering the list is a model run again whenever the list changes. This is the reason rules were chosen on 2026-11-19.
- **An assignment the project fixes.** A tracked rule names a line, so everyone running the project's tasks gets the same line for the same task. The guideline is tracked but names demands, and each person's auto-assign maps them to what that person's harnesses offer, so one task may run under different models for two people. The shape wants this for the collaborator without the author's harness; it is still a change for a project that relied on the rules.
- **Lines around each task.** A looped recipe may hold lines of its own ahead of the slot line, run in every task's session. A shipped task run has no recipe to hold them.
- **A line for a task added during the run.** The rules give a line to a task that joins the list after the run started. Under the shape such a task has no pick and no auto-assign's result, so it runs on the default.

## Execute tasks and a task that stops

The direction the maintainer gave on 2026-11-26, after What it replaces, with the additions settled alongside it. It answers a question this draft held open until then, whether **Execute tasks** stays beside the shipped task run: the name stays, and the run behind it changes. How a resumed session is awaited and closed is a later direction of the same day, answering another question held open here: what closes a resumed session.

Today both variants of **Execute tasks**, and the last line of **Prepare and Execute tasks**, are one interactive line completing every task in one session, as `gurita-vscode/shipped_recipes.md` holds them. The session is interactive for one reason: when a task stalls, fails, or trips on an error, the person talks to the orchestrator, repairs what stopped it, and the run goes on. That is what has to be kept, and the single session is not what gives it.

- **Execute tasks is the shipped task run.** The button keeps its name and its place at the execute-tasks step and starts the run of the shape's step 7: every task headless, in a session of its own, under its assignment. Both interactive variants leave the shipped recipes. The skill they ran stays in the plugin, for whoever runs it by hand.
- **A task that stops is resumed interactively, by itself.** When a task's session ends on any line but `Task completed.`, the runner opens that same session again as an interactive one, in the run's terminal, and the person reads what stopped it and answers there. The session is the one that did the work, holding everything it read and tried, where today's orchestrator holds a subagent's report of a failure.
- **The runner watches, not the extension.** The runner owns the session's process and the loop, so the resume and the watch for the task's end stand in it. The run stays one a person can start by hand and one `gurita-vscode/runner_tests/` covers, and the extension starts the run and reads its end as it does today.
- **The repository says the task ended.** An interactive session prints no final message for a check to read, so the runner reads the task's end from what the session left: a `Task-completion:` commit for the task's title, made since the run began. A session the person leaves with no such commit stops the run, and a run started again follows the task list as the person left it, so a task dropped or split in the session needs no handling of its own.
- **A resumed session is awaited as a headless one is.** The runner waits for a headless session to end and then reads how it ended. It waits for the resumed one the same way, to the end of its turn, and reads the repository there. A turn that ends with the commit made ends the task: the runner closes the session and the run goes on headless with the next task, the person closing nothing and needing to be at the machine for nothing further. A turn that ends without it leaves the session with the person. So the commit alone closes nothing, a session still writing its report is not cut off, and no grace period guesses when it is done. What tells the runner that an interactive session's turn ended is each harness's own mechanism, and is open, below.
- **The close is an attempt, and the run does not wait on it.** The runner closes the instance, and kills its process where that is all it can do. An instance that still stands does not hold the run: the next task starts headless, and two CLI instances run on the one mission, the hanging interactive one and the next task's, until the person comes and closes the hanging one by hand. This is the one exception to a run that otherwise holds a single instance on its mission at a time.
- **A stall is not a stop.** A headless session cannot be spoken to, and one that hangs ends on no line, so the resume above never comes. An interrupt in the run's terminal while a task runs therefore offers the same interactive resume beside stopping the run, and a limit on the time a task may run without progress may be needed with it, which is open, below.
- **A hiccup gets one headless resume first.** A session ending on one of the plugin's fixed stop lines is a stop a person has to read. One ending on no fixed line at all, as after an API error, a usage limit, or a dropped connection, is resumed once headless, and only a second such end opens the interactive session. An interactive session waiting for the person holds the run exactly as today's does, and the person may be away.
- **Prepare and Execute tasks ends in the task run.** Its last line becomes the task run, a chain followed by a loop. The runner composes a chain or a loop today and never one after the other.

What is given up, to be weighed with the rest:

- **Watching the work.** Today's session shows the orchestrator at work, task by task. A headless task shows its step marker and then, on Claude Code, nothing until its final message, so a stall forming is seen only as time passing.
- **One session over the whole list.** The orchestrator holds the run from its first task and takes a word about the tasks ahead in the same conversation. A resumed session knows its own task, and what the run did before it is in the commits alone.
- **A word after the task's commit.** The resumed session closes at the end of the turn that made the commit, as a headless one ends there, so the person says nothing further to it.

The resume rests on each harness opening a session again by its id. The flags below were read from the help of the CLIs installed on the maintainer's machine on 2026-11-26, and no resume was run:

- **Claude Code** takes a session's id on the line that starts it (`--session-id`) and resumes by it (`--resume`), so the runner can choose the id before the task starts.
- **Antigravity** resumes a conversation by id (`--conversation`), and **Codex** a session by id (`codex resume`, and `codex exec resume` headless). How the runner learns the id of a headless run on either was not read.
- **Claude Desktop** is never a task's harness, since a task's session starts headless and the three CLIs alone run a headless line, so nothing here reaches it.

## What a run records

The direction the maintainer gave on 2026-11-26, after Execute tasks and a task that stops. It starts from one requirement: however an assignment is saved, a later read has to be able to judge how well a harness, model, and effort did on a task. It answers two questions this draft held open until then, what an execution leaves to judge and how long auto-assign's result holds, and it answers them together, because the requirement falls on the first. Auto-assign's result says what a task should run under. What is judged is what the task ran under, and that is written by the run, whichever of the three sources gave the assignment.

- **The task's own commit says what completed it.** A `Task-completion:` commit made in a task run's session closes with trailers:

  ```
  Task-harness: claude
  Task-model: opus
  Task-effort: high
  Task-assigned-by: auto-assign
  Task-guideline: <the commit that last changed the guideline>
  Task-resumed: interactive
  ```

- **The values are the assignment's own.** The harness, model, and effort are the three values the task's assignment held, as the run gave them to the task. No name of one person's stands in the history, so it reads the same to another person and to a later read.
- **The source and the guideline's version stand beside them.** `Task-assigned-by` is `pick`, `auto-assign`, or `default`, and `Task-guideline` stands only beside `auto-assign`. With them a later read tells a model's failing from the guideline's, and reads the guideline as it stood, since the file is tracked.
- **`Task-resumed` stands only where a resume happened.** It is `headless` or `interactive`, the furthest the resume went. It is the one sign of a run that went badly that is known before the commit is made.
- **The runner hands the values over, and the commit tool writes them.** The runner knows the three values, the source, and whether it resumed the session. It sets them in the environment of the task's session, the resumed one included, and the plugin's commit tool appends the trailers to the commit's body when they are set. This is the first change the draft asks of the plugin. A task completed outside a task run has none set and gets no trailers, which reads as not known. `core/tools/README.md` holds that the missions tool drops a trailing paragraph of trailers from every body it prints, so whatever reads the completed tasks today reads them unchanged.
- **Auto-assign's result is kept, and checked against what it was made from.** It stands in the workspace's storage beside the overrides: the task's title, a hash of its brief, the harness, model, and effort named, the guideline's version, and the time. It survives a reload, so the list of the shape's step 6 shows it before anything runs and no window pays for a second run.
- **A changed brief drops the result.** The task is another task now, and it falls to the default until a pick or the next auto-assign.
- **A changed guideline marks the result and does not drop it.** The result stays the task's assignment, the list shows it as outdated, and **Auto-assign** says how many results are. One edit to the guideline would otherwise put a whole list back on the default, and a result made from the guideline as it stood is nearer than the default.
- **A pick records what it replaced.** A saved override holds, beside the title, the brief, and the three values picked, auto-assign's result the pick took the place of, with the guideline's version. This is the measure of auto-assign itself, and it shows the guideline's session where the guideline led wrong.

Set aside with it:

- **A result held in memory, run again when it is missing.** It is never stale and needs no check. The list shows nothing after a reload, every window pays for a run, and a pick made after a reload has no result to record.
- **A result committed, as a tracked file or a commit of its own.** It is the one form in which a result that never ran stands in the history. The extension would write into the project, the drawback named on 2026-11-19, a file in the mission's directory would be a fourth beside its three, and a result is one person's, mapped to the harnesses that person has, in a history every collaborator shares.
- **A git note written by the runner after the session's end.** It asks no change of the plugin and can hold what is known only after the commit. Notes are neither pushed nor fetched unless configured and are lost when a commit is rewritten, so the record of what ran stands in the commit, and a note stays open for what the commit cannot hold.

## The unit of an assignment

The direction the maintainer gave on 2026-11-26, after What a run records. It answers a question this draft held open until then, the unit of a pick: whether a pick by hand stays the choice of a named single-task line, as auto-assign's choice was, or becomes three values.

- **An assignment is a harness, a model, and an effort, whatever gave it.** A pick, auto-assign's result, and the default each hold the same three values, and none names a single-task line. A pick holds all three, the ones the person left as they stood included.
- **Every task shows all three.** The **Remaining tasks** list shows each task's harness, model, and effort, with the source that gave them, so what a task will run under is read from its row and not from a line's name the person has to know.
- **A pick stands over the other two.** A pick by hand takes precedence over auto-assign's result and over the default, as the shape's step 5 orders them.
- **Auto-assign names values, as a pick does.** It chooses among the harnesses the person has enabled and the model and effort lists the Settings window holds for each, where it chose among named lines before.
- **The run composes each task's line.** Nothing assigned is a line any more, so the task run writes the line a task's session starts with from the three values, in the harness's headless form, as the Settings window's harness dropdown writes a line onto another harness today. `gurita-vscode/USAGE.md` holds that rewrite under **Variants**.

What changes with it:

- **Any combination can be assigned.** With a line's name as the unit, every assignment was a line someone wrote. Now it is any model and effort a harness's lists hold, and `gurita-vscode/USAGE.md` says under **Model and effort lists** that a list keeps no record of which model takes which effort, so a combination its harness refuses can be picked or named.
- **The record and the assignment are one thing.** The trailers of What a run records hold the assignment as it is, and a kept result or a saved override reads the same to any person and any later session, with no name to resolve.
- **The named single-task lines lose their use.** Nothing names one. What is left of them is open, below.

## Open questions

- **How the runner sees a resumed session's turn end.** A headless session's end is its process's end. An interactive session's turn ends with its process still standing, so the sign is each harness's own mechanism, and none was read. Open with it: what the runner waits for on a harness that gives no sign, and what an instance that could not be closed does to the run's terminal, which the next task's session prints into.
- **A session left with its task gone from the list.** Whether a session the person leaves with its task dropped or split, and so with no commit for its title, lets the run go on instead of stopping it.
- **How a stall is noticed.** The person's interrupt covers a stall the person sees. A limit on time without progress covers the one nobody is watching, and it has to say what progress is for a line that prints nothing until its end, and what happens at the limit: the interactive resume, or the headless one first.
- **The session's id on Antigravity and Codex.** Whether a headless run can be given its id or prints one the runner can read, and what a task gets where neither holds: perhaps a fresh interactive session on the same task, which finds the stopped session's work in the tree and nothing of what it learned.
- **Where the default stands.** Today the default is the rule file's `*` line, tracked with the project. With the file gone it is either a harness, model, and effort each person sets in the Settings window, or a demand the guideline names for work of no stated kind, mapped like any other.
- **What a standing rule file is worth.** A project's rules are assignment knowledge already written down. The guideline's session could be handed the file once, as a third history beside the overrides and the commits, or the file is no longer read and nothing converts it, as the plugin ships no migration.
- **A task that leaves no commit.** A task dropped or split in its resumed session makes no `Task-completion:` commit, so the runs that went worst leave nothing to judge.
- **What is known only after the commit.** The tokens a task spent and the time its session took are known once the session ends, after the trailers are written. Whether they are recorded at all, and whether in a note, is open.
- **Which commits take the trailers.** Whether the commit tool appends them to every commit made in a session holding the values or to a `Task-completion:` one alone, and how the values are named in the environment.
- **The guideline's version while the file holds uncommitted changes.** The last commit that changed the file then names a text the result was not made from.
- **A kept assignment whose values are gone.** Whether a pick or a result naming a harness since disabled, or a model or effort since removed from its list, is dropped, as auto-assign's print giving a value outside the lists gives none, or stops the run as a task with no assignment does.
- **What a saved override holds beyond the task, the three values, and what the pick replaced.** Perhaps the person's reason, which the guideline's session would otherwise ask for again. And whether the workspace's storage, which stays on one machine, is history enough, or the overrides follow the person in the per-user store.
- **What is left of the named single-task lines.** Nothing assigns one by name. The run still needs each harness's form of the line a task's session starts with, which is either fixed in the extension or one line for each harness that the person may edit, and the **Single-task lines** part of the Settings window either becomes that or goes. The model and effort lists are read from the values lines carry, the single-task lines among them, so a list may shrink with them.
- **A combination its harness refuses.** Whether anything checks a model and an effort against each other before a task runs, or the task's stop is the check, as it is for a line today.
- **The two prompts and the lines they run on.** The guideline's session and auto-assign are the first prompts the extension owns, every other run being a skill of the plugin. Where their text stands, and whether the harness, model, and effort each runs under is a line the person edits in the Settings window like any other, are open.

## Beside the idea

Near this idea and not part of it:

- **Several models on one task, each giving an option.** Wanted for design and copy: the same task run on three different models, the person choosing among the results. A mission plans the work and then waits, while an option set needs work produced before its question can be asked, so this belongs to a loop above the missions. `ideas/kepala.md` drafts that loop.
- **Assigning open questions to people.** Proposed as the same move one step earlier: as tasks are assigned to models, a mission's questions would be assigned to the people who can answer them, a person outside the technical work seeing only theirs. No draft holds it yet.
- **Harnesses beyond the extension's four.** Open-source chat applications and coding agents are places to switch models freely. What can be assigned is whatever the Settings window lists under **Harnesses**, so a further harness is work of its own, ahead of this draft or apart from it.
