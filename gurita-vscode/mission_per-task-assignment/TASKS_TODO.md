# TASKS TODO

## Commit Tool Writes The Task Run Record

Make `core/tools/commit.py` read, when its session's environment holds them, the `GURITA_*` variables the task run sets beside `GURITA_PATH` and `GURITA_TASK_TITLE`, for the task's harness, model, and effort (`GURITA_HARNESS`, `GURITA_MODEL`, `GURITA_EFFORT`), the source that gave the assignment (a pick, the model run, or the default), and, where the session was resumed, the furthest the resume went (headless or by the person), and write each one present as a git trailer under a namespaced token (`Gurita-Harness: claude`, `Gurita-Model: opus`, `Gurita-Effort: xhigh`, and two more for the source and the resume) in the one paragraph closing the body after the verified bar, shared with any `Co-Authored-By:` line so it stays a paragraph of trailers alone, the subject and the bar unchanged and no guideline version written. Every commit the tool makes while the values are present carries the record, the tool never looking at the subject, while a session without the variables commits exactly as today and the `complete-task` skill's fixed call and its tests stay as they are. Verified by new tests under `tests/` over commits made with and without the variables, a body already ending in a trailer paragraph and a subject-only commit among them, by `tests/test_missions_trailers.py` still passing, and by the rebuilt `hosts/` trees passing `uv run scripts/build_hosts.py --check` and both pytest runs, the tool's docstring naming every variable and token and `core/tools/README.md` stating the rule within its budget.

---

## Missions Tool Keeps Trailers On Request

Give the `tasks` query of `core/tools/missions.py` the option `--with-trailers`, which prints each body under `--with-body` with its trailing trailer paragraph kept, not dropped, the tool parsing nothing of the record, so that the run writing the assignment guideline can read the harness, model, and effort beneath each bar; without `--with-body` the option is refused, as `--bodies` is. Without the option every print stays exactly as `tests/test_missions_trailers.py` pins it, so the extension's completed-task lists and the completion procedure's past-work read see a bar the same with or without a record. Verified by new tests under `tests/` of the option over bodies with and without a trailer paragraph and of its refusal, and by the rebuilt `hosts/` trees passing `uv run scripts/build_hosts.py --check` and both pytest runs, the tool's `--help` and `core/tools/README.md` stating the option within the node's budget.

---

## Ship Model And Effort Lists Per Harness

Ship in the extension a model list and an effort list for each CLI harness, holding the values the shipped recipe file's lines give today (`fable`, `opus`, `sonnet` with `xhigh`, `high`, `medium` for Claude Code, `claude-opus-5-5` with `high` for Antigravity, and `gpt-6-luna` with `high` for Codex), so that no list shrinks when the single-task recipes later leave that file. The values recipe lines carry are still derived and merged into them, shipped values first and derived ones after, in order of first appearance, and the per-user overlay in `~/.gurita/variants.json` is laid over the merged list. Verified by `npm test` unit tests of the merge order and the overlay in `src/test/harnessLists.test.ts`, with `USAGE.md` describing the lists as they are now built.

---

## Default Assignment In The Settings Window

Add to the Settings window a default task assignment, a harness, a model, and an effort each person sets, the harness picked only from the enabled Claude Code, Antigravity, and Codex and the model and effort from that harness's lists, kept per user in `~/.gurita/variants.json` beside the harness switches and the model lists, so it holds for all of that person's projects and is read with no model run. Until the person sets one, the value the extension ships stands: Claude Code, `opus`, `high`. Verified by `npm test` unit tests of the stored default's read and write and of the shipped fallback, and by Settings window and page tests of the control, Claude Desktop never offered in it, with `USAGE.md` describing it.

---

## Remove Looped Recipes From The Extension

Remove the looped recipe kind from the extension whole: the slot line `<single-task line>` and the `looped` flag of `src/recipes.ts`, the preview a click shows with its **Start run** and its one-run override, the preview handling in `src/pane.ts` and `src/webview/page.ts`, `src/loop.ts` with `RULE_FILE_NAME` and the rule file's path, and `startLoop`, together with `loop.test.ts`, every other test of them, and the check in `recipes.test.ts` that the repository's rule file names shipped headings, so that the extension no longer starts the runner's `preview` or `loop` and reads no rule file. Every mention goes too: the looped-run and rule-file sections of `USAGE.md`, the listing `README.md`, the description of the `gurita.autoCloseFinishedRuns` setting, and the `Execute tasks one at a time` recipe of `snippets/GURITA_USAGE.md`; `runner.py` and the repository's own `task_line_rules.txt` are left as they stand for the tasks that follow. Verified by `npm test` passing with the removed tests gone and by a search of `gurita-vscode/src/` finding no reference to the slot line, the preview, or the rule file.

---

## Runner Task Run Takes Handed Assignments

Turn the `loop` command of `gurita-vscode/runner.py` into the shipped task run, which a run started by hand is given through the same flags: its command line carries `--mission`, one argument group per task with its title, harness, model, effort, and the source that gave them, and one group carrying the default, and before each task it re-reads the top `##` heading of `TASKS_TODO.md`, a title found in the handed set taking its assignment, any other title, such as a task submitted or split during the run, taking the handed default, and a task left with neither stopping the run before anything runs for it. It composes each task's headless line itself from the three values alone, in the fixed forms `claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model … --effort …`, its `agy` twin, and `codex exec '$gurita:complete-task …' --dangerously-bypass-approvals-and-sandbox -m … -c model_reasoning_effort=…`, runs it in a fresh session whose environment holds, beside `GURITA_PATH` and `GURITA_TASK_TITLE`, the variables `core/tools/commit.py` reads for the harness, model, effort, and source, sets no limit on how long a session may run, and goes on only on `Task completed.`; the `preview` command, `--rules` with its parser, `--line`, `--override`, and the slot-line form go, with `test_runner_rules.py`, `test_runner_preview.py`, and the rule-file fixtures of the other runner tests, while the repository's own `task_line_rules.txt` is left for the task that removes it. Verified by tests under `gurita-vscode/runner_tests/` driven through `runner.main` with the function that starts a task's session stubbed, passing in both pytest runs, with the runner's docstring and `--help`, `BUILDING.md`, the runner section of `USAGE.md`, and the root `CLAUDE.md` description of `gurita-vscode/` naming the runner's commands as they now are and no rule file.

---

## Task Sessions Leave A Reopenable Id

Give every task session of the task run an id the runner can reopen it by: on Claude Code the runner chooses the id itself and puts `--session-id <uuid>` on the task's `claude -p` line; on Antigravity the headless `agy -p` line prints in `--output-format stream-json`, the print going through the runner's `tee` unchanged to the terminal and the run-local file, and the runner takes `conversation_id` from the first event, `{"event":"init","conversation_id":…}`, as soon as it is written, its fixed-line check reading the response text gathered from the events in that file; on Codex the line becomes `codex exec … --json` with `-o <file>` holding the last message, which the fixed-line check reads, and the id is `thread_id` in the first JSONL event, `{"type":"thread.started","thread_id":…}`. The runner renders nothing of a structured print, and the run still goes on only on `Task completed.`. Verified by `gurita-vscode/runner_tests/` tests through `runner.main` with the session stub returning each harness's print as the hands-on checks recorded it in `requirements.md`, a print cut off after its first event still yielding the id, passing in both pytest runs.

---

## Stopped Task Resumes Interactively

When a task's headless session ends on anything but `Task completed.`, have `runner.py` open that same session as an interactive one, as a foreground child of the run's own terminal the way a chain runs an interactive line there, by `claude --resume <uuid>`, `agy --conversation <id>`, or `codex resume <thread_id>`, its environment holding the task's record variables with the resume marked as the person's, the extension learning nothing of it. The runner records `HEAD` each time it reaches a task and, once the interactive session's process has exited, judges the task by one thing, a commit whose subject is exactly `Task-completion: <Task Title>` made after that `HEAD`: with it the run goes on headless with the next task, and without it the run stops, whatever the session did to `TASKS_TODO.md`, a commit made under the same title earlier in the run not counting. A stopped session that left no id is not reopened, retried, or started afresh: the runner prints a notice naming the task, its harness, model, and effort, and the fact that no session id was left, and stops the run; verified only by `gurita-vscode/runner_tests/` tests through `runner.main` in which the function that starts a task's session and the one that opens the interactive session are stubs returning the prints, exits, and task-list and log states a real session would leave, no real CLI being run.

---

## Turn Ends Close The Resumed Session

Make the runner wait on a resumed interactive session to the end of each of its turns, not only to its exit: it names a marker file in the session's environment and, on Claude Code, injects for that one session a `Stop` hook, passed on the `claude --resume <uuid>` line in a `--settings` JSON, whose command only appends a line to that file, so nothing in the person's configuration changes. At the end of the turn after which the task reads as completed by its `Task-completion:` commit, the runner closes the session itself and goes on headless with the next task, the person closing nothing, while a session from which no marker comes is still read at its exit. When the runner's close, and then its kill of the session's process, leave the instance standing, it prints a notice naming it and starts the next task headless at once in the same terminal; verified by `gurita-vscode/runner_tests/` tests with the interactive session stubbed, covering a turn that completes the task, a turn that does not, no marker at all, and an instance that survives the kill, passing in both pytest runs.

---

## Turn End Hook For Resumed Antigravity Sessions

Give a resumed Antigravity session its end-of-turn sign through a directory the runner writes for that one session outside the project, inside the temporary run directory, holding `.agents/hooks.json` with one `Stop` hook whose command appends a line to the marker file named in the session's environment and prints `{}`; the runner adds the directory to the `agy --conversation <id>` line with `--add-dir <dir>` and removes it once the session has ended, so nothing is written into the person's configuration or the project's tree. The runner then reads a turn's end on Antigravity as it does on Claude Code, closing the session itself at the turn that completed its task, and still falls back to the session's exit when no marker comes. Verified by `gurita-vscode/runner_tests/` tests of the directory's content, the composed line, the removal, and the fallback, with the session stubbed, passing in both pytest runs.

---

## Turn End Program For Resumed Codex Sessions

Give a resumed Codex session its end-of-turn sign through the `notify` setting, not a `Stop` hook: the `codex resume <thread_id>` line carries `-c 'notify=[...]'` with a command that only appends its last argument, the JSON payload, as one line of the marker file, and no `--dangerously-bypass-hook-trust`, so no `Hooks need review` dialog is raised and Codex's hook review stays as the person has it. The runner parses each new line's `thread-id` in Python and counts a turn's end only for a line whose id equals the `thread_id` it resumed, a line from the thread of Codex's own that names the session being read and ignored, and a session from which no line ever matches is read at its exit. Verified by `gurita-vscode/runner_tests/` tests of the composed line and of marker lines carrying the resumed id, another id, and none, with the session stubbed, passing in both pytest runs.

---

## Interrupt Offers The Interactive Resume

Make an interrupt of the run's terminal during a task lead to a choice: it ends the running headless session as it does today, and once that session's process is gone the runner asks in the run's terminal whether to open the same session interactively or to stop the run, a second interrupt at the question meaning stop. Opening takes the task into the same interactive resume a stopped task gets, its end read and the run going on as for any resumed task, and no timer or progress watch is added. Verified by `gurita-vscode/runner_tests/` tests through `runner.main` with the session functions and the answer to the question stubbed, covering open, stop, and the second interrupt, passing in both pytest runs.

---

## Runner Assign Command Checks Each Entry

Add to `runner.py` the command `assign` for auto-assign, handed on its command line the composed headless line, the remaining task titles, the enabled harnesses with their model and effort lists, and the path of a result file the extension names: it runs the line in the runner's session shell with the print teed to the terminal and checks every entry of the print on its own in Python, for its form and its values, its title being one of the remaining tasks, its harness one of those handed, and its model and effort in that harness's lists. Every entry that passes is taken and written to the result file, beside each task left as it was with its reason, an entry that failed, a title not on the list or named twice, or a task the print left out, a print with no readable entry taking nothing, and the run's end says which tasks were left and why. Verified by `gurita-vscode/runner_tests/` tests over canned prints with the session stubbed, passing in both pytest runs, the entry form and the result file's form stated in the runner's docstring.

---

## Headless Retry Before The Person

Before the interactive resume, give a stopped task one headless retry, following the decision `Headless retry before the person` as `requirements.md` states it when this task is taken up, a harness that decision exempts skipping the retry: a session that ends on a fixed line other than `Task completed.` goes straight to the person, while one that ends on no fixed line, an empty print included, is first reopened once headless by its id with a prompt to carry on, right away, under the same harness, model, effort, and permission flags (`claude -p --resume <uuid>`, `agy -p --conversation <id> --output-format stream-json`, `codex exec resume <thread_id> <prompt> --json -o <file>`), its environment marking the resume as headless. A retry ending on `Task completed.` lets the run go on, one ending on a fixed stop line goes to the person, and one ending on no fixed line, a headless resume that failed at run time included, opens the interactive session, whose commits then record the resume as the person's. Verified by `gurita-vscode/runner_tests/` tests through `runner.main` with the session functions stubbed, one test for each ending, passing in both pytest runs.

---

## Store Saved Picks And Kept Results

Add the two stores of per-task assignment to the workspace's storage (`workspaceState`), read and written through a module importing nothing from `vscode`, as `src/selections.ts` is: saved picks under a key of their own, each tied to its mission's path and task title and holding the title and brief as they stood, the harness, model, and effort picked, the assignment that stood on the task's row when the pick was made with the source that gave it, auto-assign or the default, and the moment it was made as an ISO 8601 UTC timestamp; and kept auto-assign results as a fourth map beside the three of remembered variant selections, keyed by mission path and task and holding the harness, model, and effort named and a hash of the task's brief. Neither holds a guideline version or a reason, a removed pick leaves no trace, and nothing is written into the project's tree or `~/.gurita/variants.json`. Verified by `npm test` unit tests that write, read back, replace, and remove entries of both stores and pass over a stored value not in form.

---

## Resolve Each Remaining Task Assignment

Add the read that gives every remaining task its assignment in one order, saved pick, then kept auto-assign result, then the default, each a harness, a model, and an effort with the source that gave them named. A pick applies by mission path and title until a `Task-completion:` commit for that title follows it, its committer date later than the pick's timestamp, and still applies on a changed brief, marked as made for an earlier brief; a kept result applies by title and the hash of the brief and no longer applies on a mismatch; and a pick or result naming a disabled harness, or a model or effort no longer in that harness's list, is passed over without being deleted, the task falling to the next source and the stored one applying again once the harness is enabled or the value is back, a task with nothing left to fall to reading as unassigned. Nothing checks a model and an effort against each other and nothing compares a kept result with the guideline; verified by `npm test` unit tests over fixture stores, lists, harness states, and commit dates.

---

## Show Assignments In Remaining Tasks

Show in the **Remaining tasks** part of a mission's **Tasks** pane, before anything runs, each task's harness, model, and effort beside its title and brief, with the source that gave them: the assignment that applies now, so the fallen-back one where a stored pick or result is passed over, a pick made for an earlier brief marked as such, an auto-assign result shown like any other with no outdated mark, and a task with nothing left to fall to shown as unassigned. The list redraws when a pick, a kept result, the default, a harness switch, or a model or effort list changes. Verified by pane and page tests under `gurita-vscode/src/test/` of each of those rows, with `USAGE.md` describing the list.

---

## Pick And Remove A Pick Per Task

Give every row of the **Remaining tasks** list a pick control that sets the task's harness, model, and effort, the harness among the enabled Claude Code, Antigravity, and Codex and the model and effort any combination that harness's lists hold: a pick is saved at once as the task's saved pick with everything a saved pick holds, filled in from what the extension already holds so the person is asked nothing, and stands over an auto-assign result and the default. A task carrying a pick also gets a control that deletes the saved pick from the workspace's storage, one task at a time with no mission-wide clear, the task falling at once to its kept auto-assign result where one applies and otherwise the default. Verified by pane and page tests of a pick, a second pick replacing it with the assignment it replaced recorded, and a removal, with `USAGE.md` describing both controls.

---

## Execute Tasks Starts The Task Run

Make the `Execute tasks` button start the shipped task run: it keeps its name, its place at the execute-tasks step (`Stage: execute tasks`), and its description slot beside the button, while the two interactive variants, `Normal difficulty` and `Critical tasks`, leave `gurita-vscode/shipped_recipes.md`, so the recipe has no variants of its own in its dropdown, `complete-all-tasks` staying in the plugin for a person to run by hand or in a recipe of their own. On a click the extension resolves every remaining task's assignment and starts one runner for the mission as a terminal's own process at the project root, as every run is started, handing the whole set and the default through the runner's flags; nothing the extension holds is read after the start, no auto-assign starts with it, and a project or own variant joining the recipe by its heading is not run as a task run. Verified by pane and recipe tests of the arguments a click builds over a fixture of picks, kept results, and the default, and of the recipe as a page draws it, with `USAGE.md`, the listing `README.md`, and the description of the `gurita.autoCloseFinishedRuns` setting describing the task run.

---

## Remove The Named Single-Task Lines

Remove the named single-task lines, which nothing assigns any more: the four shipped single-task recipes leave `gurita-vscode/shipped_recipes.md`, the Settings window's **Single-task lines** part is removed, and the `singleTask` flag of `src/recipes.ts`, `singleTaskLineEdits.test.ts`, and their `USAGE.md` section go with them. The model and effort lists keep every value through the lists the extension ships. Verified by `npm test` passing, by the Settings window and page tests drawing no such part, and by a search of `gurita-vscode/src/` finding no reference to a single-task line.

---

## Compose Lines From Three Values

Add to `src/lineValues.ts` the composition of a run's line from a harness, a model, and an effort alone, for Claude Code, Antigravity, and Codex, in the headless form for a run whose print is read and in the interactive form, around a prompt and remaining flags the extension fixes, since today the module only reads and rewrites a line that exists. Verified by `npm test` unit tests in `src/test/lineValues.test.ts` of both forms on each of the three harnesses, each composed line read back by `readLine` to the same three values.

---

## Settings Values For The Two Runs

Add to the Settings window, for each of the two runs the extension owns, the one that assigns a mission's tasks and the one that writes the assignment guideline, a harness, a model, and an effort picked from the enabled Claude Code, Antigravity, and Codex and their **Models and efforts** lists and kept per user, Claude Desktop never offered for either, in any window. While a run's three values are unset it runs under the person's default task assignment as it stands when the run starts, or the shipped Claude Code, `opus`, `high` while that too is unset, the three taken together and never field by field, and once set they replace the default for that run alone. Verified by `npm test` unit tests of the stored values and the fallback and by Settings window and page tests of the two controls, with `USAGE.md` describing them.

---

## Guideline Prompt Owned By The Extension

Add the prompt of the run that writes the assignment guideline as a file under `gurita-vscode/` that `scripts/bundle.js` copies into `bundled/` beside the runner and the fixed lines, with the function that fills it at run time with the saved picks its run is handed, no skill being added to the plugin. The prompt has its interactive session write `task_assignment_guideline.md` directly in the project root and commit it once the person agrees: on the first write from the saved picks and the completed tasks' `Task-completion:` commits, read with the bundled missions tool's `tasks` query under `--with-body --with-trailers`, grouping the work into kinds, asking the person what each kind should run under, and stating for each kind what it demands and a preferred harness, model, and effort that currently meet the demand; on an update from the existing text and only the picks and completed tasks since the file last changed, asking only about kinds that are new or whose picks disagree with what the text says. Verified by `npm test` unit tests of the fill, by the package build carrying the bundled file, and by reading the prompt against the decisions `Writing the learned text`, `Demands or fixed values`, `Guideline file location`, and `Reading the record back`.

---

## Guideline Action In The Settings Window

Add a new part to the Settings window holding the action that writes or updates the assignment guideline: it composes one interactive CLI line from that run's three values and the filled guideline prompt and starts it in a terminal as the window starts its install and update runs, at most one at a time under the note it keeps. It hands the run every saved pick on a first write and, once `task_assignment_guideline.md` stands in the project root, only the picks whose timestamp is later than the committer date of the last commit touching that file, a removed pick being none of them. Verified by Settings window and page tests of the part, the composed line, the picks handed in both cases, and a second start refused while one is going, with `USAGE.md` describing the action.

---

## Auto-Assign Prompt Owned By The Extension

Add the prompt of the model run that assigns a mission's tasks as a file under `gurita-vscode/` that `scripts/bundle.js` copies into `bundled/`, with the function that fills it at run time with the guideline's text, the remaining tasks, and the person's enabled harnesses with their model and effort lists, the run reading no pick and no completed task itself and naming no guideline version. The prompt has the run name for each task a harness, a model, and an effort, the guideline's preferred values whenever the person has all three enabled and listed and otherwise the nearest values that person has to the stated demand, and print one entry per task in the form the runner's `assign` command reads. Verified by `npm test` unit tests of the fill, by the package build carrying the bundled file, and by a `gurita-vscode/runner_tests/` test in which the entry the prompt gives as its example passes the `assign` command's check.

---

## Auto-Assign Button Keeps Checked Results

Add **Auto-assign** as a button in a mission page's row of mission-wide actions, acting on that page's mission, carrying no count, and disabled while no `task_assignment_guideline.md` stands in the project root: a click composes the headless line from the assigning run's three values and the filled prompt and starts the runner's `assign` command as a terminal's own process at the project root, handing it that line, the remaining titles, the enabled harnesses with their lists, and a result file the extension names. The extension reads that file when it stands or when the terminal closes, as `chain --finished-file` is read today, and writes every passing entry into `workspaceState` as its task's kept result, replacing an earlier one, each left task keeping its pick, its earlier kept result, or the default, and the mission window says which tasks were left and why. Verified by pane and page tests of the disabled and enabled button, the arguments a click builds, a result file taken in full, in part, and not at all, and the left tasks shown, with `USAGE.md` describing the action.

---

## Prepare And Execute Ends In The Task Run

Make `Prepare and Execute tasks` one variant of its two headless lines, run by `runner.py chain` as today with its interactive last line gone, followed by an auto-assign step and the shipped task run: when the chain ends on success, read through `chain --finished-file`, the extension starts the `assign` command as a further runner process and then the task run as the `Execute tasks` button would, the runner still running a chain or a task run and never both. When no `task_assignment_guideline.md` stands the step is skipped and the task run starts at once, a notice in the run's end and on the mission page saying the step was skipped because no guideline stands; a step that took nothing, its headless line failing or its print holding no readable entry, stops the chain before the task run, and one that took only some entries goes on to the task run, the report naming the tasks left. Verified by pane tests of each of those four paths with the runner processes stubbed and by recipe tests of the shipped recipe, with `USAGE.md` describing the chain, a recipe of the person's own getting no such step and no task run.

---

## Re-Record The Screenshots And Demo

Re-record `media/sidebar-view.png`, `media/mission-page.png`, `media/settings-window.png`, and `media/demo.gif` by running `gurita-vscode/scripts/capture_demo.js`, never by hand, since the mission page and the Settings window they show have changed, first updating the script wherever it waits on or clicks something the mission removed or renamed. Verified by the script ending with all four files written and by the two window stills showing the mission page's row of mission-wide actions and the Settings window as they now stand.

---

## Remove The Carried-Out Draft

Remove `ideas/per-task-assignment.md`, now carried out, its text standing in git history, and take it out of `ideas/README.md`, whose purpose names it and whose pointer line leads to it, so that the node speaks only of the drafts that remain. Verified by the file being gone, by a search of the tracked tree finding no pointer or link left to it, and by `uv run pytest tests/test_knowledge_tree.py` passing.

---

## Remove The Repository Rule File

Remove this repository's `task_line_rules.txt` from the root, the last thing standing only for the rule file, left until the end of the list so that a looped run of this mission's own tasks under the installed extension kept its assignments: nothing in the extension, its runner, or any run reads it or converts it. Verified by a search of the tracked tree finding no reference to the file and by both pytest runs and `npm test` passing.

---
