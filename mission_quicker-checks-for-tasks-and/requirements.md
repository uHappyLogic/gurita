# Quicker checks for tasks and missions

## Goal

Lose less time on checks while a mission's tasks are executed, as described in `ideas/quicker-mission-checks/idea.md`. In this repository, every check a task waits for that can be made quicker is made quicker, the pytest suite among them by running in parallel. A task checks only what its change could break, a relevant battery of tests runs at the end of the mission, and a test that came out green is not run again to see whether it stays green. Where a guideline that fits any kind of work can be drawn from this, such as scoping a task's check to the task and checking the whole at the end of the mission, it goes into the plugin's skills, `derive-tasks` for example, so that every project's missions work by it.

## Relevant starting state

Every timing below was taken on 2026-12-29 at `ce3670b0`, on the maintainer's machine of 14 cores. The pytest timings were taken with several runs going beside each other, so they are close to, but not exactly, what each run takes alone.

### Pytest suite and its two runs

`uv run pytest` (the pinned run, Python 3.13) and `uv run --no-project --python 3.9 --with pytest pytest` (the floor run) each collect `tests/` (77 modules) and `gurita-vscode/runner_tests/` (21 modules) through `testpaths` in `pyproject.toml`, about 2,890 tests, one after another. `pyproject.toml` sets no parallel option, and `pytest` is the one package of its `dev` group; `uv.lock` pins it for the pinned run, while the floor run takes its pytest from its command line alone. One after another, `tests/` took 190 s pinned and 176 s under 3.9. With `pytest-xdist` added on the command line and 8 workers, the whole suite took 52 s pinned, every test passing, and 122 s under 3.9, two tests failing on the race described below and each waiting out its 30 s limit. The time is spread over many short tests that start `git` and the tools as processes; the longest passing ones, about 4.5 s each, wait out the commit tool's lock retry window (15 pauses of 0.25 s).

### Tests that depend on timing or shared state

Each test builds its repositories, home, and environment under its own `tmp_path` through `tests/conftest.py`, and the tests read the tracked `hosts/`, `core/`, `assets/`, and `scripts/` trees without writing to them. `gurita-vscode/runner_tests/test_runner_end_session.py` failed in three of the four runs that held it while others ran beside it, on different tests each time and also where its own run was serial, and passed alone, 19 tests in 31 s. Its `dismiss` sends the key as soon as `Press any key to close this terminal.` is printed, while `wait_for_key` in `gurita-vscode/runner.py` prints that line before `tty.setcbreak`, whose default discards input already typed, so a key sent between the two is lost and the test fails after `DEADLINE`, 30 s. The lock tests (`test_commit_retry.py`, `test_commit_removal.py`, `test_completion_call_lock_retry.py`) assert upper bounds on elapsed time, the tightest being the retry window plus 3 s, and passed in every run.

### Extension's `npm test`

`npm test` in `gurita-vscode/` compiles with `tsc` (0.6 s) and runs `node --test` over the 96 compiled test files, 1,776 tests, in 4 min 34 s, all passing. Node already runs the files side by side, each in a process of its own, and the tests within one file one after another, so the run lasts as long as its longest file: `queueEngine.test.ts` with 101 tests takes 272 s, ahead of `pane.test.ts` (116 s), `runs.test.ts` (70 s), and `missionTree.test.ts` (38 s). `queueEngine.test.ts` used about a fifth of one core while it ran alone: its tests share one activated extension, one `git` fixture, and one `HOME`, and wait on real timers and processes, polling every 20 ms for the extension's re-reads, which run the missions tool under `python3`. The timers in play are constants of the source, such as `DEBOUNCE_MS` 300, `FINISHED_POLL_MS` 200, and `UNFIT_POLL_MS` 2000; only six Discord test files use mock timers. No script runs a part of the suite, though `node --test` takes single files.

### Other checks a task can wait for

`uv run scripts/build_hosts.py --check` takes 0.3 s. A change to a host's trigger set (its definition under `scripts/hosts/`, `core/agents/*.md`, `scripts/build_hosts.py`, or `host_tests/`) owes a passing host-suite run on each host it touches before the commit (`notes/host-build.md`); that suite drives real model sessions, stands outside `testpaths` and CI, and was not timed here. `npm run package` and `scripts/capture_demo.js`, which re-records the listing's GIF and stills when the UI they show changes, are the extension's further slow steps, also not timed.

### Rules that say when the checks run

`CLAUDE.md` and `tests/README.md` tell the reader to run both pytest runs before committing a tool change, and `notes/test-suite.md` and `CONTRIBUTING.md` make that a rule: both pass before a change to a tool under `core/tools/` is committed. `gurita-vscode/BUILDING.md` and `gurita-vscode/src/README.md` give `npm test` whole, and BUILDING.md also `uv run pytest gurita-vscode/runner_tests`; `tests/README.md` gives the one-module form `uv run pytest tests/test_<name>.py`. `CONTRIBUTING.md` also asks for the pinned run after a change to the build. No document says in general which tests a given change can break, asks for a check at the end of a mission, or says anything about running a green test again. By the root node's rules, new knowledge goes into a leaf of the tree, and other documents take only corrections of what a change made untrue, except where the request itself orders the text.

### CI and release checks

`.github/workflows/drift-gate.yml` is one job run on every push and pull request, its steps one after another: `--check`, the pinned run, the floor run, `npm ci`, `npm test`, and `npm run package`. `notes/host-build.md` and `notes/ci-workflows.md` rule that it stays one job with no matrix and no path filter, and that a pull request must pass exactly what a maintainer runs. `publish-vscode-extension.yml` runs `npm test` again on the release tag, `/release-vscode-extension` runs `npm test` and the runner tests before it, and `/release-plugin` runs `--check` and, on each host whose trigger set changed, the host suite, those hosts side by side.

### How the skills word a task's check

`core/shared/task-format.md` has each brief say in prose how the task would be verified, and `core/skills/derive-tasks/SKILL.md` splits a mission into briefs, maps every requirement to one, and orders them by dependency. `core/shared/complete-procedure.md`, followed by the `complete-task` skill and agent alike, derives the acceptance bar in step 2, "nothing wider" than the description asks, applies the project's way of verifying after creating or modifying any file (step 3), and applies any done-verification convention of the context file before removing the task (step 4). `submit-task` and `discuss-new-task` write or shape briefs in the same format. None of them says how wide a task's check should be, whether a check that passed is run again, or that a mission ends on a check of the whole, and `derive-tasks` tells the author to add no brief the requirements do not state.

### End of a task run and of a mission

`core/skills/complete-all-tasks/SKILL.md` dispatches one fresh agent per task, commits each, and ends on `All tasks completed.` once the list is empty, with no check of its own; an agent sees nothing of the checks an earlier task ran beyond the tree and the log. `core/skills/finish-mission/SKILL.md` checks only that no open question and no task stands, and runs a project check only on the knowledge documents it edited itself. A check of the whole has so far been a task: `mission_rename-cairn-to-gurita/` decided on one host-suite run on all three hosts, ordered after every task that changes a trigger set and before the release.

### What a change to the skills owes

The skills, shared procedures, and agents are written once under `core/` and rendered into three trees under `hosts/`, rebuilt and committed with the change. `notes/task-completion.md` owns the rules on briefs, the bar, and the completion agent, with their retired forms, among them a `Success` section and a bar written into a task file. `docs/workflow.md`, `docs/skill-reference.md`, and claims 7 and 8 of `docs/design-claims.md` describe derivation and completion to users. Wording in `core/` is host-neutral and assumes no kind of work: how work is verified comes from the project's context file.

### Finished and live work in the scope

No other mission is live, so nothing in flight touches this ground. The three latest finished missions, `gurita-vscode/mission_visual-nodes-for-the-queue/`, `core/skills/mission_one-way-door-questions/`, and `gurita-vscode/mission_vs-code-run-queue/` (2026-12-28 and 2026-12-29), built the run queue and its canvas, whose engine the slowest extension test file covers. `mission_project-defined-knowledge-placement/` (2026-11-26) made the completion procedure and `derive-tasks` follow what the context file directs, so a rule on checks placed in this repository's tree reaches every task that works in the folder it binds. The mission's idea, `ideas/quicker-mission-checks/idea.md`, is handed over and stays unedited; it lists six decisions left to this mission and gives two missions outside engineering that ended on one check of the whole.

## Decisions

### Battery at the end of a mission

In this repository the battery at the end of a mission is chosen from CI's checks: the drift check `uv run scripts/build_hosts.py --check`, the pinned pytest run, the floor run under Python 3.9, `npm test`, and `npm run package`. Each of them is in the battery only if the mission's changes taken together could break something in it, and one that is in is run whole, never narrowed to some of its tests. A mission that changed the extension's TypeScript alone therefore runs no pytest, one that changed tools or skills runs pytest and, where the extension reads what changed, `npm test` as well, and one that changed only documents no check reads runs none of them. What a check reads decides, not the folder the change lies in, since the suites cross folders in both directions.

### Means of running pytest in parallel

The pytest suite is run in parallel by `pytest-xdist`. It is added beside `pytest` in the `dev` group of `pyproject.toml` and pinned in `uv.lock`, together with `execnet`, the one further package it brings, so `uv run` installs it for everyone and pytest itself hands the tests out to worker processes (`-n`). The suite stays one pytest run with one summary, and no script or shell command of the repository's own divides it.

### Means of a quicker npm test

`npm test` in `gurita-vscode/` is made quicker by two means together. The long test files are divided by subject into files that run side by side over a shared helper module, and the test run puts the real Python interpreter first on the tests' `PATH`, which makes each start of `python3` cheaper. The timers keep their real values: nothing changes in the extension's source, every test still runs the real tool at the intervals users get, and no setting for the intervals and no fake of the tool or of `git` is kept.

### Guidelines taken into the plugin

The plugin's skills take up two of the three rules as guidelines for every project: a task checks only what its change could break, and the mission ends on a check of the whole. The rule that a check which passed is not run again to see whether it still passes stays with this repository alone and goes into no skill of the plugin.

### Step that carries out the closing check

In the plugin the check of the whole at the end of a mission is a task. `derive-tasks` writes it as the last brief of the list, after every task whose work it covers, and it is completed like any other task, by an agent of `complete-all-tasks` or by hand through `complete-task`. `complete-all-tasks` and `finish-mission` stay as they are, and neither gains a check of its own.

### Number of workers

A parallel pytest run starts as many workers as the machine it runs on has cores, but never more than 8 (`-n auto --maxprocesses 8` in `pytest-xdist`): 8 on the maintainer's machine of 14 cores, the core count on a machine with fewer.

### Floor run in parallel

The floor run under Python 3.9 is run in parallel too. It spreads its tests over several workers as its own run, started apart from the pinned one, the two never going beside each other. Its command line names what it needs for that beside pytest, as `--with pytest-xdist` would, and it still takes nothing from `uv.lock`.

### End-session test race

The race is removed where it lies, in the runner. `wait_for_key` in `gurita-vscode/runner.py` puts the terminal into cbreak mode first and prints `Press any key to close this terminal.` only then, so every key pressed after the line is shown is read. Keys typed before the line are still discarded, and the saved terminal mode is still restored on every way out. `gurita-vscode/runner_tests/test_runner_end_session.py` stays as it is and runs beside the other modules in the parallel run.

### Tests that disturb each other

A test that passes alone and fails when others run beside it is always corrected, in the test or in the code it tests, until it passes beside the others. No mark for running alone exists, no second, serial step is kept, and every test belongs to the one parallel run.

### Target time for npm test

The whole `npm test` run, and so every one of its test files, comes under 60 s on the maintainer's machine, measured once with nothing else running, as the bar of this mission's work. That takes in `queueEngine.test.ts`, `pane.test.ts` (116 s), and `runs.test.ts` (70 s); `missionTree.test.ts` (38 s) and all shorter files stay as they are. No limit is kept for later changes.

### Running part of npm test

`package.json` in `gurita-vscode/` gains a second script beside `test`, for example `test:some`, which compiles and then runs `node --test` on the compiled files named after `--`, as in `npm run test:some -- out/test/colours.test.js`. The smallest part a task runs is one whole test file, and single tests are not chosen by a name pattern. `npm test` stays exactly as it is.

### How a task tells its checks

In this repository a task tells which checks its change calls for from a short written rule and, beyond it, from judgment. The rule gives the general way: run the tests named for the subject changed, then those of whatever uses it. It lists only the links that the names do not show, such as the extension tests that run `core/tools/missions.py`, the tests that read `tests/fixtures/` or the rendered `hosts/claude/`, and the shared `tests/conftest.py`, a change to which calls for the whole suite. Beyond that the one carrying out the task judges, and takes the wider check when in doubt. No full map from folders or kinds of file to checks is written, and no script works the checks out from the change.

### Interpreters in a task's check

A task that changes a tool runs the tests its change could break twice before its commit, once under the pinned Python 3.13 and once under Python 3.9, and both pass. The rule that both runs pass before a tool change is committed stays, its width cut from the whole suite to those tests.

### Running a green test again

The rule against running a green test again binds the mission's tasks together. Within a task, a pass holds until an edit that could break the test. A later task takes the tests as green where the earlier tasks left them, since each was committed only after its bar was verified: it makes no run before its first edit and runs an earlier task's green test only once its own change could break it, and it needs no record of the earlier runs. The battery at the end of the mission is not bound by the rule.

### Host suite timing

Within a mission no task owes a host-suite run before its commit. The whole suite runs once, after the last task that changes any trigger set, on every host whose set the mission's tasks changed taken together, and must pass there before the mission is finished, as `mission_rename-cairn-to-gurita/` did. The rule in `notes/host-build.md` and `CONTRIBUTING.md` is reworded to say so for a mission's tasks.

Codex is excepted, as the user decided on 2026-12-29 during the closing check: its result, 4 of 7 tests passed on `gpt-6-luna`, the newer of the two models the user's account offers, is left as it is, and no host-suite run on Codex is owed from then on, by a mission, another change, or a release.

### Changes outside a mission

The rule stays as it stands for every change made outside a mission, by hand or in a contributor's pull request: both pytest runs pass whole before a change to a tool under `core/tools/` is committed, and the pinned run passes after a change to the build. The narrow check belongs to a mission's tasks alone. Step 6 of `CONTRIBUTING.md`, both runs passing before a pull request that touched a tool is opened, stays too.

### Quicker checks in CI

Each step of `.github/workflows/drift-gate.yml` runs exactly the command a maintainer runs for that check, in its quicker form wherever the maintainer's is quicker, a parallel pytest run included. The workflow stays one job with its steps one after another, and the rule that a pull request passes exactly what a maintainer runs stands unchanged.

### Checks at a release

The release skills and the publish workflow keep every check they run today, and nothing is taken out of any of them. `/release-vscode-extension` runs `npm test` and the runner tests before it writes anything, `publish-vscode-extension.yml` runs `npm test` on the tagged commit, and `/release-plugin` runs the drift check and the host suite on each host whose trigger set changed since the last release. The host suite on Codex is the one exception, no longer run at a release, as "Host suite timing" states.

### Where the task-scoping guideline stands

The guideline that a task checks only what its change could break stands in `core/shared/complete-procedure.md` alone, over the bar in step 2 and the project's way of verifying in steps 3 and 4. `core/shared/task-format.md` carries only a limit that serves it: a brief says what would show the task done and asks for no check of the whole, unless checking the whole is what the task is for. Briefs are not asked to name the narrow check.

### Closing check for every mission

The plugin works out no check of the whole on its own and skips none silently. Where neither a mission's requirements nor the project's context file say how the mission's whole is checked, the review of the requirements raises it as an open question, and the answer, which may be that the mission needs no such check, is recorded as a decision. The mission then ends on exactly the check its requirements or its context file describe.

### Failed closing check

The step that ran the closing check corrects every finding itself, whatever its size, and checks again, with no limit on the rounds, until nothing is found. It stops and reports, the mission left open, only when it cannot correct a finding at all. A finding does not become a new task on the mission's list.

### Further slow checks

The mission makes the pytest suite and `npm test` quicker and no other check. The host suite, `npm run package`, and `scripts/capture_demo.js` are left as slow or quick as they are: the mission neither times them nor looks for ways to make them quicker. No follow-up is promised, and a later mission takes them up only if someone asks for it.

### Parallel by default

The parallel option is set once in `pyproject.toml`, so a bare `uv run pytest` is parallel. The runs that gain nothing from it turn it off on their own command line (`-n 0` with `pytest-xdist`): the host suite's commands, whose model sessions stay one after another, and the documented form for one module, `uv run pytest tests/test_<name>.py`. No hook and no script is kept to choose between the two.

## Out of Scope

