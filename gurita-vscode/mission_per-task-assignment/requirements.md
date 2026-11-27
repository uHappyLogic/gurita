# Per-task assignment

## Goal

Give every remaining task of a mission a harness, a model, and an effort in Gurita for VS Code: picked by hand and saved, assigned by a model run that follows what the project has learned from its completed tasks, or else the default, and shown in the mission window before anything runs. A shipped task run completes each task under its assignment, a task that stops is taken up by the person in that task's own session (a harness that cannot resume one stops the run), and each task's commit records what completed it, with the plugin changed where that needs it. No commit names which version of that learning an assignment followed. `ideas/per-task-assignment.md` (as it stands at `ee0fcf39`) is the source and not a decision: the mission raises its directions as open questions, the replacement of the looped task run and its rule file among them, checks a harness's CLI hands-on where a question turns on it, and removes the draft once it is carried out. No release of the plugin or the extension is made within the mission.

## Relevant starting state

### The draft the mission carries out

`ideas/per-task-assignment.md` stands as `ee0fcf39` added it, its one commit. It holds the idea as first put, its reading against the extension at the 0.4.0 release, five sections of later directions (A possible shape, What it replaces, Execute tasks and a task that stops, What a run records, The unit of an assignment), fifteen open questions, and three ideas set beside it. `ideas/README.md` names the draft in its purpose and by one pointer line, and its rules have a draft leave `ideas/` once it is carried out, its text standing in git history.

### The 2026-11-19 decision and the looped task run

Per-task assignment exists today as the decision `Per-task model assignment`, recorded by commit `6b8148ff` in `ideas/mission_vs-code-extension-draft-revision/`: rules in a tracked project file map patterns over a task's title and brief to a line, and an override lasts one run and is kept nowhere. `gurita-vscode/runner.py` carries it as two subcommands beside `chain`: `preview`, which prints `resolved` or `missing`, the line name, and the title for each remaining task, and `loop`, which takes `--mission`, `--rules`, repeated `--line NAME LINE` and `--override TITLE NAME`, and the looped recipe's lines, exactly one of them the slot line `<single-task line>`. Before each task `loop` re-reads the top `##` heading of `TASKS_TODO.md`, stops before a task whose assignment is unresolved, and otherwise runs the recipe's lines in a fresh shell session holding `GURITA_PATH` and `GURITA_TASK_TITLE`, going on only when the session ran to its end and the line its check read from the slot line's print was `Task completed.`. The runner gives a session no id, resumes none, sets no other value in a task's environment, and composes a chain or a loop, never one after the other.

### The rule file and the named single-task lines

`task_line_rules.txt` stands at the repository root, at a path no setting moves: five patterns (`core/tools/`, a `.py` file, a test, a parser, the runner) name `Single task with Opus xHigh (Claude Code)`, and the `*` default names `Single task with Opus High (Claude Code)`. A named single-task line is any recipe whose default variant is exactly one headless line holding `<Task Title>`; `gurita-vscode/shipped_recipes.md` ships four, two on Claude Code, one on Antigravity, and one on Codex, each a `complete-task` line. The names are what the rule file, the preview's override list, and the Settings window's **Single-task lines** part use, and that part duplicates, renames, deletes, and edits the lines through `~/.gurita/variants.json`. Beyond the runner the looped run is carried by `src/loop.ts`, the `singleTask` and `looped` flags of `src/recipes.ts`, the preview handling in `src/pane.ts` and `src/webview/page.ts`, three runner test modules (`test_runner_rules.py`, `test_runner_preview.py`, `test_runner_loop.py`), and `loop.test.ts` and `singleTaskLineEdits.test.ts`. It is named in `gurita-vscode/USAGE.md`, the listing `README.md`, the description of the `gurita.autoCloseFinishedRuns` setting, the root `CLAUDE.md` description of `gurita-vscode/`, and the `Execute tasks one at a time` recipe of `snippets/GURITA_USAGE.md`.

### Execute tasks and the plugin's two completion paths

No shipped recipe is looped. `Execute tasks` holds two variants, `Normal difficulty` and `Critical tasks`, each one interactive `claude "/gurita:complete-all-tasks --mission <path>"` line on `opus` at `high` or `xhigh`, and both variants of `Prepare and Execute tasks` end in that line after two headless ones. `complete-all-tasks` is an orchestrator that dispatches the `complete-task` agent once per task and commits each task from the body and path files the agent wrote; the inline `complete-task` skill, which every shipped single-task line runs, follows `core/shared/complete-procedure.md` in its own session, commits through one fixed shell call, and ends on `Task completed.`. The fixed lines are rows of `tests/fixed_console_lines.tsv`, which `scripts/bundle.js` writes into the package as `bundled/fixed_lines.tsv` for the runner's check: a headless line lets its chain go on only on a success or no-op line, and a print holding no fixed line stops it.

### The mission window's task list and runs

The **Tasks** pane's **Remaining tasks** part draws each task's `##` title and brief from the extension's own parse of `TASKS_TODO.md` (`src/tasks.ts`) and shows no harness, model, effort, or line. An assignment is shown only in a looped recipe's preview, after a click on that recipe, and an override picked there lasts that one run and is stored nowhere. A mission's page offers the recipe buttons of the step its diagram fills and, above the panes, **New task** and **Ask in mission context**, and its **Completed tasks** part reads `tasks <path> --with-body` from the bundled missions tool. Each run is the runner started as a terminal's own process at the project root, one per mission at a time, the page's action buttons disabled meanwhile, and the extension learns that a run ended when its terminal closes.

### Harnesses, model and effort lists, and what the extension stores

The Settings window lists Claude Code, Antigravity, Codex, and, in a local macOS window, Claude Desktop, which takes interactive lines only and no model or effort. Each harness's enabled state and the overlay on its model list and its one effort list are per-user, in the `harnesses` part of `~/.gurita/variants.json`; the lists are derived from the values recipe lines carry, so from the shipped file alone they are `fable`, `opus`, `sonnet` with `xhigh`, `high`, `medium` for Claude Code, `claude-opus-5-5` with `high` for Antigravity, and `gpt-6-luna` with `high` for Codex, with no record of which model takes which effort. The workspace's storage (`workspaceState`) holds three maps of remembered variant selections and nothing else, the extension writes nothing into the project's tree, and its two settings are `gurita.ownRecipesFile` and `gurita.autoCloseFinishedRuns`, neither a default harness, model, or effort. `src/lineValues.ts` reads a line's harness, model, and effort and rewrites an existing line onto another harness, form, model, or effort; nothing composes a line from three values alone. A project's own recipes are read from `gurita_recipes.md` at the project root, a file this repository does not track.

### The task commit and the commit tool

A `Task-completion:` commit is made by `core/tools/commit.py` from one of two fixed calls, the inline skill's (`--body "$bar" --path-file -`) or the orchestrator's from its two files, and its body is the verified bar alone, one `- ` bullet per criterion, which the completion-call tests assert as the commit's whole body. The commit tool passes its body to git as given, reads no value of its own from the environment, and writes no trailer; of the 497 task commits in the log, 37 close with a `Co-Authored-By:` trailer and one with `Claude-Session:`, and none says what harness, model, or effort completed its task. `core/tools/missions.py` drops a trailing paragraph whose every line is a `Token: value` trailer from every body it prints, pinned by `tests/test_missions_trailers.py`, so `tasks --with-body`, which the extension's completed-task lists and the completion procedure's past-work read both read, prints a bar the same with or without one. The tools are stdlib-only single files rendered byte-identical into every host tree, and the extension bundles `core/tools/missions.py` alone.

### What a change to the plugin or the extension carries with it

A change under `core/` is committed with the three trees under `hosts/` rebuilt by `uv run scripts/build_hosts.py` and passes `--check` and both pytest runs, the pinned one and the Python 3.9 floor, the fixed-call tests reading their calls from the rendered `hosts/claude/` tree; a change to `core/agents/*.md` also owes a host-suite run on all three hosts, while `core/tools/`, `core/skills/`, and `core/shared/` stand outside every host's trigger set. A rule changed in a folder is written into that folder's node in the same change, within budgets that leave little room: `core/tools/README.md` stands at 10,847 bytes, `core/shared/README.md` at 11,964, and `core/skills/README.md` at 11,997 of 12,000, and the root `CLAUDE.md`, whose `gurita-vscode/` description names the runner and the rule file, at 19,865 of 20,000. The extension's own checks are `npm test`, node:test over `src/test/` against a stub of the `vscode` module, and the pytest modules under `gurita-vscode/runner_tests/`, which both pytest runs and CI collect. Its user reference is `gurita-vscode/USAGE.md`, the shipped recipes are repeated by hand in `snippets/GURITA_USAGE.md` with nothing checking one copy against the other, and the three screenshots and the demo GIF under `media/` are re-recorded by `scripts/capture_demo.js` when the UI they show changes. The extension stands at 0.4.0, released under the tag `gurita-vscode-0.4.0` on 2026-11-26, and the plugin's `VERSION` at 2.1.0.

### The harness CLIs on the maintainer's machine

On 2026-11-26 the machine holds `claude` 2.1.332, `agy` 1.5.18, and `codex-cli` 0.172.0, which stood at 0.159.3 until the hands-on checks, when the update dialog an interactive `codex` opens on was confirmed by the checking session's own keystrokes and installed 0.172.0, the 0.159.3 release left on disk beside it. Their help, Codex's as read on 0.159.3, lists, for Claude Code, `--session-id <uuid>`, `-r, --resume [value]`, and `--fork-session`; for Antigravity, `--conversation` (aliases `--resume` and `-r`), `--continue`, `--prompt-interactive`, `--output-format` (`text`, `json`, `stream-json`), and `--print-timeout`; and for Codex, `codex resume`, `codex exec resume [SESSION_ID] [PROMPT]` with `--last`, and on `codex exec` the options `--json` and `-o, --output-last-message <FILE>`. What running the three CLIs showed beyond their help stands in the next section.

### What the hands-on checks found

On 2026-11-26 the task `Run Hands-On Harness CLI Checks` ran the three hands-on checks in the maintainer's place, on `claude` 2.1.332 (model `haiku`), `agy` 1.5.18 (`gemini-3.8-flash-low`), and `codex-cli` (its default model at `model_reasoning_effort=low`), every session started at this repository's root with an environment holding only `HOME`, `PATH`, the terminal's own variables, and the test values. Each interactive session was driven through a pseudo-terminal by a script that typed the turns and watched a marker file. On Codex the id field and the variables were read on 0.159.3 and again, with the same result, on 0.172.0, and everything interactive was read on 0.172.0 alone: on 0.159.3 `codex resume <id>` started and showed `Resuming session…`, but the update dialog standing in front of it took the first typed turn, so nothing more was read there. No headless resume by id (`claude -p --resume`, `agy -p --conversation`, `codex exec resume`) was run on any of the three.

Every harness reopened a headless session as an interactive one by its id, in the directory the headless run was started in, with that run's transcript shown and its content still known to the model, which answered a question only the headless turn's prompt could settle. On Claude Code `claude -p … --session-id <uuid>` took the id the caller chose, its `--output-format json` print naming the same value as `session_id`, and `claude --resume <uuid>` reopened it. On Antigravity the id is `conversation_id`: `--output-format json` prints one object once the turn has ended, holding it beside `status` and `response`, while `stream-json` prints it in its first event, `{"event":"init","conversation_id":…}`, and in every later one, so only `stream-json` gives the id of a run interrupted before its end; `agy --conversation <id>` reopened the session. Its first interactive session in a folder that `trustedWorkspaces` in `~/.gemini/antigravity-cli/settings.json` does not list opens on a dialog asking to trust the folder, which the headless run there never showed. On Codex the id is `thread_id` in the first JSONL event of `codex exec --json`, `{"type":"thread.started","thread_id":…}`, the file `-o` names holds the last message, and `codex resume <thread_id>` reopened the session; `codex exec` with a standard input that is no terminal prints `Reading additional input from stdin...` and reads it, and ran on with `/dev/null` there.

The end of an interactive turn was read from a marker file named in the session's environment, to which each harness's hook command, inheriting that environment, appended one line. Each session took a turn answered with no tool call and a turn of two separate shell calls four seconds long each, and Antigravity and Codex a third plain turn. On Claude Code a `Stop` hook passed on the resume line as `--settings '{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"…"}]}]}}'` wrote one line per finished turn, two for two turns, the second only after both shell calls and the closing message. On Antigravity `--settings` carries no hooks: it stops with `Error: --settings: unknown setting "hooks"`, since hooks are read only from a `hooks.json` in a customization root. A `Stop` hook did fire by another route the starting line gives: a directory holding `.agents/hooks.json`, of the form `{"<name>":{"Stop":[{"type":"command","command":"…"}]}}`, added to the one session by `--add-dir <dir>`, was listed by `/hooks` and wrote one line per finished turn, three for three turns, none between the two shell calls, its command printing `{}` because the CLI's hook contract has a hook answer with a JSON object, and no hook was written into the person's own configuration for it. On Codex both forms run a program at the end of a turn and never mid-turn, with nothing written to `~/.codex/config.toml`, but they differ. A program set by `-c 'notify=["<program>",…]'` is run with a JSON payload as its last argument (`type` `agent-turn-complete`, `thread-id`, `turn-id`, `last-assistant-message`) once per finished turn of the session and once more for a thread of Codex's own that names the session, under another `thread-id`: four runs for three turns. A `Stop` hook set by `-c 'hooks.Stop=[{hooks=[{type="command",command="…"}]}]'` makes the interactive session open on a `Hooks need review` dialog (`Review hooks`, `Trust all and continue`, `Continue without trusting (hooks won't run)`), and with `--dangerously-bypass-hook-trust` on the starting line it opens with no dialog and the hook, handed `session_id`, `turn_id`, and `last_assistant_message` on its standard input, wrote one line per finished turn: three for three turns, and two for two on a session Codex named during the first of them. Trusting the hook in the dialog, and where that trust is then kept, was not run.

Every harness passed the variables through to the shell its tools run in: one headless run on each (`claude -p … --dangerously-skip-permissions`, `agy -p … --dangerously-skip-permissions`, `codex exec … --dangerously-bypass-approvals-and-sandbox`), started with `GURITA_PATH`, `GURITA_TASK_TITLE`, `GURITA_HARNESS`, `GURITA_MODEL`, and `GURITA_EFFORT` set, had its shell tool write `env | grep '^GURITA_'` to a file, and the file held all five with their values, the title's space included.

### What does not exist yet

No `task_assignment_guideline.md` stands in the tree, and no pick, override, or auto-assign result is stored anywhere. Every run the extension starts is a plugin skill or a line the person wrote, so it owns no prompt of its own. Nothing records which harness, model, and effort completed a task, and no default assignment stands anywhere but the rule file's `*` line. The one learned text the plugin keeps is the principle store `answer_decision_principles.md` at the root, written by `capture-mission-principle-updates` from a finished mission's recorded answers and read by the recommendation pass.

### The record and what is in flight

The scope's overview lists eleven finished missions, the oldest finished on 2026-11-18, and four bear here. `gurita-vscode/mission_vs-code-extension-first-version/` (2026-11-20) built the runner's `chain`, `loop`, and `preview` and this repository's rule file; `gurita-vscode/mission_recipe-variants-and-harness-settings/` (2026-11-23) built the variants, the per-user store, the harness switches and lists, and the single-task line editing, leaving the looped run and the runner unchanged; `gurita-vscode/mission_tracker-improvements-and-next-release/` (2026-11-25) added task briefs, completed tasks linked to their commits, the project's recipe file, and the shipped Codex line; and `gurita-vscode/mission_claude-desktop-harness/` (2026-11-26) added Claude Desktop, the harness and form dropdown, and the runner's `chain --finished-file`. One other live mission overlaps this scope: `mission_project-defined-knowledge-placement/`, started, at the root, so it holds this mission's scope until it finishes; its goal is to make the plugin agnostic about where a project keeps its lasting knowledge, the context-reading runners following what the context file directs and `finish-mission` recording lasting changes where the project says. Four of its tasks are completed and seven remain, of which two reach what this goal reaches: `Tasks Record Lasting Knowledge Where Directed` gives `core/shared/complete-procedure.md` a step by which a task writes the knowledge its change makes true into the documents the project directs, those paths riding in its `Task-completion:` commit (its decision `Recording by tasks or finish`), and `Finish Checks And Reports Its Placement` adds fixed first lines for `finish-mission` to `tests/fixed_console_lines.tsv`, the file the extension bundles. Its other remaining tasks edit the discussion skills, `finish-mission`, the user pages, the READMEs, and the host suite, and with them `core/skills/README.md` and `core/shared/README.md` within their budgets; what it has decided is left to it.

## Decisions

### Checking the resume

The task run's behaviour at a stopped task, the person's resume, the reading of the task's end, and the going on are verified only by new tests under `gurita-vscode/runner_tests/`, driven through `runner.main` as the looped run's tests are today. In them the function that starts a task's session and the one that would open the interactive session are replaced by stubs returning the prints, exits, and task-list and log states a real session would leave. Within the mission no real CLI is run to verify this behaviour, on Claude Code, Antigravity, or Codex, and the task list holds no task that only a person can complete for it.

### Auto-assign results after a guideline change

A kept auto-assign result stays its task's assignment whatever happens to the assignment guideline afterwards. Nothing compares the guideline version a result was made from with the guideline as it now stands, the Remaining tasks list shows such a result as it shows any other auto-assign result, with no outdated mark, and the Auto-assign action carries no count of results predating a change. A kept result is replaced only when the person runs auto-assign again or picks by hand.

### Naming the guideline version

Nothing names a version of the assignment guideline. A kept auto-assign result, a saved pick's record of the assignment it replaced, and a task's commit each hold no guideline version, neither the commit that last changed the guideline file nor a hash of its content, and nothing computes one when the assigning run reads the file.

### Stall time limit

The task run sets no limit on how long a task's headless session may run, and nothing measures its progress: no timer, no watch of its print, its transcript, or the project's tree, and no headless line changes form for one. The runner waits on the session's shell for as long as it stands, as `run_task_session` does today, so no limit can cut off a long healthy task, and a hung session is ended only by the person, through an interrupt of the run's terminal.

### Fate of looped recipes

The looped recipe kind leaves the extension and its runner whole in this mission. The slot line `<single-task line>` goes, and with it the `looped` flag of `src/recipes.ts`, the preview a click shows with its **Start run** and its one-run override, the preview handling in `src/pane.ts` and `src/webview/page.ts`, `src/loop.ts`, the runner's `preview` subcommand, and `loop`'s `--override` and its slot-line form. Their tests and every mention of them go too: in `USAGE.md`, the listing `README.md`, the description of the `gurita.autoCloseFinishedRuns` setting, the root `CLAUDE.md` description of `gurita-vscode/`, and the `Execute tasks one at a time` recipe of `snippets/GURITA_USAGE.md`. The shipped task run is the only way to run tasks one session each, its preview is the **Remaining tasks** list, and its one override is the saved pick. Lines of a person's own run in every task's session are given up.

### Execute tasks recipe

The shipped task run is what the `Execute tasks` button starts: it keeps the name, the place at the execute-tasks step (`Stage: execute tasks`), and the description slot beside the button on a mission page. The two interactive variants, `Normal difficulty` and `Critical tasks`, leave `gurita-vscode/shipped_recipes.md`, so the recipe has no variants of its own to pick in its dropdown. The `complete-all-tasks` skill stays in the plugin, for a person to run by hand or to put in a recipe of their own, in `gurita_recipes.md` or their own recipe file.

### Where picks are saved

A pick made by hand is saved in the workspace's storage (`workspaceState`), under a key of its own beside the three maps of remembered variant selections. It belongs to one person on one machine and is untracked: nothing is written for it into the project's tree or into `~/.gurita/variants.json`.

### Where the default stands

The default is a harness, a model, and an effort each person sets in the Settings window, kept per-user in `~/.gurita/variants.json` beside the harness switches and the model lists, so it holds for all of that person's projects and is read with no model run. Until the person sets one, a value the extension ships stands: the values of today's `*` line, Claude Code, `opus`, `high`.

### Standing guideline or histories

What the project has learned is held as a standing guideline: a text written ahead of time from the completed tasks alone, and rewritten only when it is updated; by the maintainer's direction of 2026-11-27 the saved picks are no input to it. The assigning run is given that guideline, the remaining tasks, and the person's enabled harnesses with their model and effort lists, and reads no pick and no completed task itself. While no guideline stands the assigning run has nothing to follow: Auto-assign is disabled until one exists, and the tasks take the default.

### Home of the two prompts

The prompt of the model run that assigns a mission's tasks and the prompt of the run that writes the assignment guideline are both text the extension owns: files under `gurita-vscode/` that `scripts/bundle.js` copies into `bundled/` beside the runner and the fixed lines. The extension fills each at run time with what its run is handed (the guideline, the remaining tasks, and the enabled harnesses with their model and effort lists for the assigning run; the write it makes and the bundled missions tool's path for the run writing the guideline, which is handed no saved pick) and passes it to the harness CLI. No skill is added to the plugin, and neither run can be started by hand outside the extension.

### Invalid auto-assign output

Every entry of auto-assign's print is checked on its own, for its form and for its values: its title is one of the remaining tasks, its harness is one the person has enabled, and its model and effort are in that harness's lists. Every entry that passes is taken. An entry that fails, an entry naming a title not on the list or naming one twice, and a task the print leaves out each leave that task as it was, with whatever assignment it had before the run, a pick, an earlier kept result, or the default. A print with no readable entry at all takes nothing. The mission window and the run's end say which tasks were left and why.

### Keeping auto-assign results

The result of auto-assign is kept in the workspace's storage (`workspaceState`), as a fourth map beside the three of remembered variant selections. It is keyed by mission path and task and holds the harness, model, and effort named for each task. It survives a reload and a window restart, so the mission window shows it before anything runs, and it belongs to one person's workspace on one machine, untracked.

### Assignment after a changed brief

A saved pick and a kept auto-assign result are tied to their task differently. A pick is tied by the mission's path and the task's title, and it stops applying once a `Task-completion:` commit for that title follows it. Its stored brief is compared with the live one, and on a mismatch the pick still applies, the mission window showing that it was made for an earlier brief. A kept result is tied by the title and a hash of the brief, and on a mismatch it no longer applies, so the task falls to the default until a pick or the next auto-assign.

### Assignment with values gone

A saved pick or a kept auto-assign result that names a disabled harness, or a model or an effort no longer in that harness's list, is passed over when its task's assignment is read, and the task falls to the next source in order: pick, then kept result, then default. The stored assignment is not deleted and applies again once the harness is enabled or the value is back in the list. The mission window shows the assignment that applies now, the fallen-back one, and a run stops only before a task with nothing left to fall to.

### Refused model and effort

Nothing checks a task's model and effort against each other. Each harness keeps one model list and one effort list, with no record of which model takes which effort, and a pick, the assigning run, or the default may name any combination the lists hold. When the harness refuses one, as `agy` stops with `has no "xhigh" effort`, the task's headless session ends on no fixed line and is handled like any other task that stops, as a recipe line is today.

### Assignments reaching the runner

When a task run starts, the extension resolves every remaining task's assignment in the goal's order, saved pick, then kept auto-assign result, then the default, and hands the whole set to one long-lived runner on its command line, generalising today's `--override TITLE NAME`: one argument group per task carrying its title, harness, model, and effort, and one group carrying the default. The runner still re-reads the top heading of `TASKS_TODO.md` before each task. A title found in the handed set takes its assignment, and any other title, such as a task submitted or split during the run, takes the handed default. Nothing the extension holds is read after the start, so a pick changed while a run is on does not count for that run. A run started by hand is given exactly what the extension gives, through the same flags.

### Owner of the resume

`runner.py` owns the whole resume, inside the run's own terminal. When a task's headless session stops, the runner starts that task's interactive resume line as a foreground child of the same terminal, the way a chain runs an interactive line there today, watches for the task's end itself, and then goes on or stops in the same process. The extension stays as it is: it starts the runner as a terminal's process, learns nothing of the resume, and learns that the run ended only when its terminal closes.

### Session id per harness

On Claude Code the runner chooses the session's id itself, putting `--session-id <uuid>` on the task's `claude -p` line and reopening the session with `claude --resume <uuid>`. On Antigravity and Codex it switches the headless line to the harness's structured print and reads the id from it: `agy -p … --output-format json` (or `stream-json`), reopened with `agy --conversation <id>`, and `codex exec … --json` with `-o <file>` holding the last message, the id read from the JSONL events and the session reopened with `codex resume <id>`. That each of the three CLIs in fact reopens a headless session as an interactive one was checked hands-on by the task `Run Hands-On Harness CLI Checks`, in the maintainer's place, one headless run on each reopened interactively through a pseudo-terminal, which also settled the field holding the id: `conversation_id` on Antigravity and `thread_id` on Codex. A harness whose headless session does not reopen interactively by its id is treated as one that cannot resume, so the run stops at a stopped task on it.

### End of a resumed task

When a resumed session ends, the task run judges the task completed by one thing: a commit whose subject is exactly `Task-completion: <Task Title>`, made since the task's first session started. The run records `HEAD` when that headless session starts and reads the commits made after it, from git directly or from the bundled missions tool's `tasks <MISSION_DIR>` join. Such a commit means completed and its absence means not completed, and nothing else is read.

### Run after a resumed task

The task run waits on a resumed interactive session to the end of each of its turns. At the end of the turn after which the task reads as completed, it closes that session itself and goes on headless with the next task. The person closes nothing, and the session takes no word after the turn that completed its task.

### Form of the commit record

A `Task-completion:` commit carries the record of what completed its task as git trailers in one paragraph closing the body, after the verified bar: one `Token: value` line per fact under a namespaced token, for instance `Gurita-Harness: claude`, `Gurita-Model: opus`, `Gurita-Effort: xhigh`. That last paragraph is shared with any `Co-Authored-By:` line, so it stays one of trailers alone. The bar above it and the subject are unchanged.

### Values reaching the commit

The runner puts the task's harness, model, and effort into the task session's environment as new `GURITA_*` variables, beside the `GURITA_PATH` and `GURITA_TASK_TITLE` it sets today, and `core/tools/commit.py` reads them when they are present and writes them into the commit it makes. The `complete-task` skill's fixed call and its tests stay exactly as they are, and a session started without the variables, such as a person's own run, commits as it does today. That each harness passes the variables through to the shell its tools run in was confirmed by the task `Run Hands-On Harness CLI Checks`, in the maintainer's place, with one headless run of each CLI.

### Tokens and time record

By the maintainer's direction of 2026-11-27, this mission records the time a task took and not the tokens it spent. The task run sets `GURITA_STARTED`, the moment it reached the task in whole seconds since the Unix epoch, in every session of that task, and `core/tools/commit.py` writes the whole seconds elapsed since as a `Gurita-Duration:` trailer, such as `754s`, closing the record's one paragraph after `Gurita-Resume:` on every commit made in such a session; a session without the variable, or with a value that is no such moment or lies in the future, commits without it. The tokens a task spent are measured and kept nowhere, a record of them left to a later mission if a need shows.

### Fate of the rule file

Nothing reads the rule file: not the extension, not its runner, and not any run that writes or uses the learned assignment knowledge, and nothing converts it. A pick, auto-assign, or the default gives every assignment. This repository's `task_line_rules.txt` leaves the tree, and so does everything that exists only for it: `RULE_FILE_NAME` and the rule file's path in `src/loop.ts`, the `--rules` option and its parser in `runner.py`, `test_runner_rules.py` and the rule-file fixtures in the other runner tests, the check in `recipes.test.ts` that the repository's rule file names shipped headings, the rule-file sections of `USAGE.md`, and the mention in the root `CLAUDE.md` description of `gurita-vscode/`. A project that still holds a rule file finds it unused.

### Prepare and Execute ending

`Prepare and Execute tasks` keeps its two headless lines as a chain, run by `runner.py chain` as today, and its interactive last line goes. When that chain ends on success, which the extension reads through `chain --finished-file`, the extension starts the shipped task run on the mission as a second runner process, the same way the task-run action would. The runner keeps running a chain or a task run, never both, and the recipe's two variants become one.

### Guideline file location

The assignment guideline is one file under a fixed name directly in the project root, `task_assignment_guideline.md`, at a path no setting moves, committed with the project and shared by everyone who works on it. The run that writes or updates it commits it, and the assigning run, the extension's button state, and any run started by hand find it by that name alone.

### Demands or fixed values

For each kind of work the guideline states what that kind demands and also names a preferred harness, model, and effort that currently meet the demand. The assigning run uses the preferred values whenever the person has all three enabled and listed, and only when one of them is missing picks the nearest values that person has to the stated demand, so one task may run under different models for two people.

### Writing the learned text

The guideline is written, and every later update made, by an interactive session the person starts. On the first write the session reads the completed tasks' `Task-completion:` commits, groups the work into kinds, asks the person what each kind should run under, writes the file, and commits it once the person agrees. On an update it reads the existing text and only the tasks completed since the file last changed, and asks only about kinds that are new or whose tasks completed since then ran under values other than the kind's preferred ones. It reads each commit's `Gurita-Harness:`, `Gurita-Model:`, and `Gurita-Effort:` as the record of what the task ran under and gives `Gurita-Source:` no weight, the commit tool still writing `Gurita-Source:` and `Gurita-Resume:`. No saved pick is read: by the maintainer's direction of 2026-11-27 the run learns from the completed tasks alone.

### Lines of the two runs

Neither the run that assigns a mission's tasks nor the run that writes the guideline is a line the person edits. For each of the two the Settings window holds a harness, a model, and an effort, picked from the enabled harnesses and the **Models and efforts** lists and kept per user. When the run starts, the extension composes its line from those three values in the form the run needs, headless for the run whose print is read, the same way the task run composes each task's line. The prompt and the remaining flags are fixed by the extension.

### Placement of the new actions

Auto-assign is a button in a mission page's row of mission-wide actions and acts on that page's mission. The action that writes or updates the guideline is a new part of the Settings window, which belongs to no mission and already starts the install and update runs, at most one at a time, under a note it keeps.

### Headless retry before the person

A task session that ends on a fixed line other than `Task completed.` goes straight to the person. A session that ends on no fixed line, an empty print included, is first resumed once headless: the same session is reopened by its id with a prompt to carry on, right away, under the same harness, model, and effort. The interactive session opens only if that resume also ends on no fixed line; a resume that ends on a fixed stop line goes to the person, and one that ends on `Task completed.` lets the run go on.

### Interactive turn end sign

The sign of an interactive turn's end is the harness's own end-of-turn hook, injected for the one resumed session on its starting line so that nothing in the person's configuration changes. On Claude Code it is a `Stop` hook passed in a `--settings` JSON; on Codex a turn-complete program set through `-c`, either its `notify` setting or a hook of the `hooks` feature, which `codex features list` shows as stable and on. On Antigravity the session-only `--settings` carries no hooks, refusing the key, so no hook is given through it and an Antigravity session is one that gives no sign. The hook command only writes a marker into a file the runner names in the session's environment, and the runner watches that file. The task `Run Hands-On Harness CLI Checks` ran each harness hands-on, in the maintainer's place, for whether its hook fires once per finished turn of an interactive session and never mid-turn, the hook trust Codex asks for included, and what it found stands in Relevant starting state. On a harness where no such hook fires the run treats the session as giving no sign and acts only once the session's process has exited, after the person leaves it.

### Resumed session that stays open

When the runner's close, and then its kill of the session's process, leave the resumed interactive instance standing, the runner prints a notice naming it and starts the next task headless at once, in the same terminal. Two CLI instances then run on the one mission, the standing interactive one and the next task's, until the person closes the standing one by hand. This is the one exception to a run that otherwise holds a single instance on its mission at a time.

### Session left without completion

When the person leaves the resumed interactive session and no commit whose subject is exactly `Task-completion: <Task Title>` for the stopped task has been made after the `HEAD` the runner recorded when that task's first headless session started, the task run stops, whatever the session did to `TASKS_TODO.md`. The runner records `HEAD` again each time it reaches a task, so the task's own sessions all fall inside the window, the first headless one, its one headless retry, and the person's interactive one, and a commit made under the same title earlier in the run does not count. A run started again reads the top `##` heading of the list as the person left it, so a task dropped or split there needs no handling of its own.

### Interrupting a running task

An interrupt of the run's terminal ends the running headless session as it does today. Once that session's process is gone, the runner asks in the run's terminal whether to open the same session interactively or to stop the run, a second interrupt at the question meaning stop. Opening it takes the task into the same interactive resume a stopped task gets, its end read and the run going on as for any resumed task.

### Commits taking the record

Every commit `core/tools/commit.py` makes while the values the task run handed over are present in its session carries the record, whatever its subject: the `Task-completion:` commit, a `Task-submission:` commit made while splitting the task, and any answer, goal-revision, or other skill commit the person makes after taking the task up. The tool never looks at the subject to decide.

### Reading the record back

The missions tool's `tasks` query gains an option, such as `--with-trailers`, that prints each body under `--with-body` with its trailing trailer paragraph kept, not dropped, the tool parsing nothing of the record. The run writing the guideline reads the trailers beneath each bar and picks out the harness, model, and effort itself. Without the option every print stays as `tests/test_missions_trailers.py` pins it.

### Named single-task lines

Each harness's headless task line is fixed in the extension. The task run composes it from the task's harness, model, and effort alone, with nothing the person edits: `claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model … --effort …`, its `agy` twin, and `codex exec '$gurita:complete-task …' --dangerously-bypass-approvals-and-sandbox -m … -c model_reasoning_effort=…`. The four shipped single-task recipes leave `shipped_recipes.md`, the Settings window's **Single-task lines** part is removed, and the `singleTask` flag of `src/recipes.ts`, `singleTaskLineEdits.test.ts`, and their `USAGE.md` section go with them.

### When auto-assign runs

Auto-assign runs on a click, and also as an explicit step of any chain that derives tasks and then runs them, such as `Prepare and Execute tasks`, standing between the chain's derive line and its task run. A task run started on its own, `Execute tasks` from the page, and changes to the task list start no auto-assign by themselves.

### Record of an uncompleted task

No new store records an uncompleted task. A task dropped or split in its resumed session carries its record of harness, model, and effort on the commits that session made through the plugin's commit tool, such as the removal of its section or the submission of the tasks that replace it. A task whose run stopped for good, with no commit of any kind, stays unrecorded.

### Source of model lists

The extension ships a model list and an effort list for each CLI harness, and the values recipe lines carry are still derived and merged into them, shipped values first and derived ones after, in order of first appearance. The per-user overlay is laid over the merged list.

### Contents of a saved pick

Beside the task's title and brief as they stood and the harness, model, and effort picked, a saved pick holds the assignment that stood on the task's row when the pick was made: its harness, model, and effort and the source that gave them, auto-assign or the default. The extension fills this in from what it already holds, so the person is asked nothing for it. The record holds no guideline version, and no reason for the pick is asked for or kept. The pick is stored whole, `replaced` included, though no run reads it to learn from: the run writing the guideline learns from the completed tasks alone.

### Facts a task commit records

Beyond the harness, the model, and the effort, a `Task-completion:` commit made in the shipped task run records the source that gave the task's assignment, a pick, the model run, or the default, and, where the task's session was resumed, the furthest the resume went, headless or by the person. The extension names the source where it resolves each assignment and the runner knows of the resume, and both reach the commit on the path the three values already travel. The commit records no guideline version.

### When hands-on checks happen

All three hands-on checks on `claude`, `agy`, and `codex` are run before `derive-tasks` runs, and by the maintainer's direction of 2026-11-26 the task `Run Hands-On Harness CLI Checks` ran them in the maintainer's place, its session driving each interactive session through a pseudo-terminal: one headless run on each reopened interactively by its id, reading the field that holds the id; one interactive session on each with the injected end-of-turn hook, watching that it writes its marker once per finished turn and never mid-turn, Codex's hook trust included; and one run on each whose tool shell prints the `GURITA_*` variables it was started with. The findings, with the CLI versions they were read on, stand in `requirements.md` before tasks are derived: in Relevant starting state, and, where a finding differed from what a decision assumed, as a revision of that decision. The task list `derive-tasks` writes holds no check.

### Task run in own recipes

The shipped task run stays fixed in the extension for `Execute tasks` and `Prepare and Execute tasks` alone, and a recipe file has no form or marker for it. A recipe of the person's own, in `gurita_recipes.md` or their own recipe file, runs only its lines as a chain, as today. To complete tasks after it, the person either ends it with an interactive `complete-all-tasks` line or clicks `Execute tasks` once the chain has ended. A project or own variant joining either shipped recipe by its heading is not run as a task run.

### Where auto-assign executes

Auto-assign runs in `runner.py`, which gains a subcommand for it, for instance `assign`, started by the extension as a terminal's own process at the project root, as every recipe run is started. The subcommand is handed the composed headless line, the remaining titles, and the enabled harnesses with their lists on its command line. It runs the line in the runner's session shell with the print teed to the terminal, checks every entry in Python, and writes the passing entries, with each refused or missing task and its reason, into a file the extension names. The extension reads that file when it stands or when the terminal closes, as `chain --finished-file` is read today, and writes the entries into `workspaceState`. In a chain it is a third runner process, started between the chain's finished file and the task run.

### Auto-assign step without guideline

A recipe whose chain holds the auto-assign step starts whether or not `task_assignment_guideline.md` stands. When the chain reaches the step and the file is absent, the step is skipped and the task run starts at once, each task on its saved pick, its kept auto-assign result where one already stands, or the default. A notice in the run's end and on the mission page says the step was skipped because no guideline stands.

### Chain after failed auto-assign

A chain's auto-assign step that took nothing and one that took only some entries are handled differently. When the step took nothing, because its headless line failed or its print held no readable entry, it is a failed step: the chain stops before the task run, and the person looks first and goes on by hand. When the step took some entries and left others, the chain goes on to the task run: the left tasks run on their pick, an earlier kept result, or the default, and the report names them.

### Removing a saved pick

The person can remove a saved pick, one task at a time. Each remaining task carrying a pick gets a control in the Remaining tasks list, a remove action or a "no pick" entry in its pick control, that deletes the saved pick from the workspace's storage. The task falls at once to the next source in order: its kept auto-assign result if one applies, otherwise the default. A removed pick leaves no trace. No mission-wide clear of picks is offered.

### Initial values of two runs

Each of the two runs, the one that assigns a mission's tasks and the one that writes the assignment guideline, while its three values in the Settings window are unset, runs under the person's default task assignment as it stands when the run starts: the harness, model, and effort set as the default in `~/.gurita/variants.json`, or, while that too is unset, the shipped Claude Code, `opus`, `high`. The three values are taken together, never field by field. Once the person sets a run's three values, they replace the default for that run alone. Both actions work from first use, Auto-assign still waiting for a guideline to exist.

### Antigravity turn end hook

A resumed Antigravity session is given its end-of-turn hook through a directory the runner writes and adds to that one session. For each resumed Antigravity session the runner writes a directory of its own outside the project, for instance inside the temporary run directory `run_task_session` already makes with `tempfile.mkdtemp`, holding `.agents/hooks.json` with one `Stop` hook whose command appends a line to the marker file named in the session's environment and prints `{}`. The runner adds the directory to the `agy --conversation <id>` line with `--add-dir <dir>` and removes it once the session has ended, so nothing is written into the person's configuration or the project's tree. The runner then reads a turn's end on Antigravity as it does on Claude Code and Codex, closing the session itself at the turn that completed its task, and still falls back to the session's exit when no marker comes, as it would should a later `agy` stop reading hooks from an added directory.

### Codex turn end program

On Codex the end-of-turn program of a resumed session is the `notify` setting, not a `Stop` hook. The session's starting line carries `-c 'notify=[...]'` with a command that only appends its last argument, the JSON payload, as one line of the marker file. The runner reads each new line, parses its `thread-id` in Python, and counts a turn's end only for a line whose id equals the `thread_id` it resumed; a line from the thread of Codex's own that names the session is read and ignored. No `--dangerously-bypass-hook-trust` stands on the starting line and no `Hooks need review` dialog is raised, so Codex's hook review stays as the person has it. If no line ever matches the resumed id, the session is read at its exit, as one giving no sign.

### Antigravity headless print format

The task's headless `agy -p` line, and its one headless retry by `--conversation <id>`, print in `--output-format stream-json`. The print goes through the runner's `tee` unchanged, to the terminal, where the JSON events show as they come, and to the run-local file, and the runner renders nothing of it. The runner takes `conversation_id` from the first event, `{"event":"init","conversation_id":…}`, as soon as it is written, so a session interrupted or cut off before its turn ends still leaves the id that reopens it, and its fixed-line check reads the response text gathered from the events in that file.

### Checking the headless resume

The headless resume by id is checked on the three real CLIs before `derive-tasks` runs, as a fourth hands-on check beside the three of When hands-on checks happen and run the same way, by a task in the maintainer's place or by the maintainer. On each of `claude` 2.1.332, `agy` 1.5.18, and `codex-cli` 0.172.0, one headless session is started as the task run would start it and then reopened headless by its id with a prompt to carry on, using the line the run would use: `claude -p --resume <uuid>`, `agy -p --conversation <id> --output-format …`, and `codex exec resume <thread_id> <prompt> --json -o <file>`, with the task's model, effort, and permission flags. The check reads whether the reopened turn still knows the first turn's content and which id its structured print names, and its findings, with the CLI versions, go into Relevant starting state. Where a harness's headless resume does not work, the decision Headless retry before the person is revised so that harness skips the retry and its session goes straight to the person. A headless resume that fails at run time anyway, for example on a later CLI version, is handled as a retry that ended on no fixed line.

### Stopped session without id

At a stopped task whose headless session left no id to reopen, the task run stops. The runner makes no retry, opens no interactive session, and starts no fresh session for the task: it prints a notice in the run's terminal naming the task, its harness, model, and effort, and the fact that no session id was left, and stops the run there, as it stops at a stopped task on a harness that cannot resume. The person reads the harness's print, changes the pick or the default if the values were refused, and starts the run again, which reads the same top heading of `TASKS_TODO.md`.

### Moment a pick records

A saved pick records the wall-clock moment it was made: an ISO 8601 UTC timestamp the extension takes when it writes the pick into `workspaceState`, and no commit. A `Task-completion:` commit for the pick's title follows the pick when its committer date is later than that timestamp. No run compares the timestamp with the guideline file's last change: the run writing the guideline is handed no pick.

### Claude Desktop guideline run

The harness of the run that writes the assignment guideline is picked only from the enabled Claude Code, Antigravity, and Codex, exactly as for the assigning run, a task's assignment, and the default. Claude Desktop is never offered in that part of the Settings window, in any window, and the run is always one interactive CLI line the extension composes from the three values and starts in a terminal, as the Settings window starts its install and update runs today.

## Out of Scope

