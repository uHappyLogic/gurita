# TASKS TODO

## Remove The Key-Wait Race In The Runner

`wait_for_key` in `gurita-vscode/runner.py` puts the terminal into cbreak mode first and prints `Press any key to close this terminal.` only then, so every key pressed after the line is shown is read, while keys typed before the line are still discarded and the saved terminal mode is still restored on every way out. The mission needs it because a key lost between the two fails `gurita-vscode/runner_tests/test_runner_end_session.py` after its `DEADLINE`, 30 s, whenever other tests run beside it, which the parallel run would meet. It is verified by that module, left exactly as it is, passing under the pinned Python 3.13 and under Python 3.9 while other test modules run beside it.

---

## Write The Rules For Mission-End Checks

This repository's knowledge tree states what a mission ends on, placed by the root node's rules where the derivation and the closing task of any mission here find it: the battery is chosen from CI's checks (`uv run scripts/build_hosts.py --check`, the pinned pytest run, the floor run under Python 3.9, `npm test`, and `npm run package`), each of them in it only if the mission's changes taken together could break something in it, by what a check reads and not by the folder a change lies in, and each one that is in is run whole, never narrowed to some of its tests. The host-suite rule in `notes/host-build.md` and `CONTRIBUTING.md` is reworded for a mission's tasks: no task owes a host-suite run before its commit, and the whole suite runs once, after the last task that changes any trigger set, on every host whose set the mission's tasks changed taken together, and must pass there before the mission is finished. It is verified by reading the written rules against the decisions `Battery at the end of a mission` and `Host suite timing`, each rule standing once and in the form the root node gives.

---

## Run The Pytest Suite In Parallel

`pytest-xdist` is added beside `pytest` in the `dev` group of `pyproject.toml` and pinned in `uv.lock` together with `execnet`, and `-n auto --maxprocesses 8` is set once in `pyproject.toml`, so a bare `uv run pytest` is one parallel run with one summary; the floor run names what it needs on its own command line, as `--with pytest-xdist` does, and still takes nothing from `uv.lock`, the host suite's commands and the documented one-module form `uv run pytest tests/test_<name>.py` turn the option off with `-n 0`, and `.github/workflows/drift-gate.yml`, still one job with its steps one after another, and every document stating these commands give them in the form a maintainer now runs. A test that passes alone and fails when others run beside it is corrected, in the test or in the code it tests, with no mark for running alone and no second, serial step, and that rule is recorded for later changes. It is verified by the pinned run and the floor run, each started apart from the other, passing whole in parallel; within this mission the change to the host suite's commands owes no host-suite run before its commit.

---

## Add A Script For Single Extension Test Files

`package.json` in `gurita-vscode/` gains a second script beside `test`, `test:some`, which compiles and then runs `node --test` on the compiled files named after `--`, as in `npm run test:some -- out/test/colours.test.js`, so that a task can run one whole test file where its change can break no more; `npm test` stays exactly as it is, and single tests are not chosen by a name pattern. It is verified by that example running the tests of `colours.test.js` alone and passing, and by the script standing where the extension's commands are given.

---

## Write The Rules Scoping Task Checks

This repository's knowledge tree gains the short written rule by which a mission's task tells its checks: run the tests named for the subject changed, then those of whatever uses it, listing only the links the names do not show (the extension tests that run `core/tools/missions.py`, the tests that read `tests/fixtures/` or the rendered `hosts/claude/`, and the shared `tests/conftest.py`, a change to which calls for the whole suite), with judgment beyond it, the wider check in doubt, and no full map and no script working the checks out. With it stand that a task changing a tool runs the tests its change could break under both the pinned Python 3.13 and Python 3.9 before its commit, that a green test is not run again until an edit could break it, within a task and from one task of a mission to the next, with no run before a task's first edit and the battery at the mission's end not bound by this, and that every change made outside a mission still passes both pytest runs whole after a change to a tool under `core/tools/` and the pinned run after a change to the build; every statement of the old whole-suite rule, in `CLAUDE.md`, `tests/README.md`, `notes/test-suite.md`, and `CONTRIBUTING.md`, is corrected to match, step 6 of `CONTRIBUTING.md` staying as it is. It is verified by reading the written rules against the decisions `How a task tells its checks`, `Interpreters in a task's check`, `Running a green test again`, and `Changes outside a mission`.

---

## Put Real Python First On Extension Test Path

The extension's test run puts the real Python interpreter first on the tests' `PATH`, for `npm test` and `npm run test:some` alike, so that each start of `python3` by a test is cheaper, with nothing changed in the extension's source and every test still running the real missions tool and `git`. The mission needs it as one of the two means that bring `npm test` under 60 s. It is verified by `npm test` passing whole and by the time `queueEngine.test.ts` takes alone, 272 s at the mission's start, coming out lower.

---

## Divide The Queue Engine Tests By Subject

`gurita-vscode/src/test/queueEngine.test.ts`, 101 tests taking 272 s, is divided by subject into test files that run side by side over a shared helper module, so that each of them comes under 60 s on the maintainer's machine; the timers keep their real values, nothing changes in the extension's source, every test is kept and still runs the real tool at the intervals users get, and no setting for the intervals and no fake of the tool or of `git` is added. It is verified by each new file passing through `npm run test:some` in under 60 s, the 101 tests all still run among them, and by every statement that names the old file, in `gurita-vscode/src/README.md` among others, being corrected.

---

## Divide The Pane Tests By Subject

`gurita-vscode/src/test/pane.test.ts`, taking 116 s, is divided by subject into test files that run side by side over a shared helper module, so that each of them comes under 60 s on the maintainer's machine; the timers keep their real values, nothing changes in the extension's source, every test is kept, and no setting for the intervals and no fake of the tool or of `git` is added. It is verified by each new file passing through `npm run test:some` in under 60 s, no test of the old file missing among them, and by every statement that names the old file being corrected.

---

## Divide The Runs Tests By Subject

`gurita-vscode/src/test/runs.test.ts`, taking 70 s, is divided by subject into test files that run side by side over a shared helper module, under the same limits as the two files divided before it: real timer values, no change in the extension's source, every test kept, no setting for the intervals, and no fake of the tool or of `git`; `missionTree.test.ts` (38 s) and all shorter files stay as they are. As the last of the mission's work on `npm test`, it is verified by the whole `npm test` run, and so every one of its test files, passing in under 60 s on the maintainer's machine, measured once with nothing else running, with no limit kept for later changes.

---

## Scope A Task Check In The Completion Procedure

`core/shared/complete-procedure.md` gains the guideline that a task checks only what its change could break, standing there alone, over the bar derived in step 2 and the project's way of verifying in steps 3 and 4, and worded for any kind of work; `core/shared/task-format.md` gains only the limit that serves it: a brief says what would show the task done and asks for no check of the whole, unless checking the whole is what the task is for, and briefs are not asked to name the narrow check. The rule that a check which passed is not run again stays with this repository and goes into no skill of the plugin. It is verified by reading both files against the decisions `Guidelines taken into the plugin` and `Where the task-scoping guideline stands`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the tests that read the two rendered files passing.

---

## Raise The Closing Check In The Requirements Review

`core/skills/review-mission-requirements/SKILL.md` has the review raise, as an open question, how the mission's whole is checked at its end wherever neither the mission's requirements nor the project's context file say it, so that the answer, which may be that the mission needs no such check, is recorded as a decision; the plugin works out no check of the whole on its own and skips none silently. It is verified by reading the skill against the decision `Closing check for every mission`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the user pages that describe the review still saying what it does.

---

## Derive The Closing Check As The Last Task

`core/skills/derive-tasks/SKILL.md` has the derivation write the check of the mission's whole as the last brief of the list, after every task whose work it covers, as exactly the check the mission's requirements or the project's context file describe, and none where a decision records that the mission needs no such check; it works out no check of its own and skips none silently, and `complete-all-tasks` and `finish-mission` stay as they are, neither gaining a check of its own. The brief is completed like any other task, by an agent of `complete-all-tasks` or by hand through `complete-task`. It is verified by reading the skill against the decisions `Step that carries out the closing check` and `Closing check for every mission`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the user pages that describe the derivation still saying what it does.

---

## Correct Closing Check Findings Within Their Task

`core/shared/complete-procedure.md` has the task that carries out a mission's closing check correct every finding itself, whatever its size, and check again, with no limit on the rounds, until nothing is found; it stops and reports, the mission left open, only when it cannot correct a finding at all, and a finding does not become a new task on the mission's list. It is verified by reading the procedure against the decision `Failed closing check`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the tests that read the rendered procedure passing.

---

## Run The Closing Check Of This Mission

The mission ends on its check of the whole: of `uv run scripts/build_hosts.py --check`, the pinned pytest run, the floor run under Python 3.9, `npm test`, and `npm run package`, each one that the mission's changes taken together could break is run whole, and the host suite is run once on every host whose trigger set the mission's tasks changed taken together. Every finding is corrected within this task, whatever its size, and the check is made again until nothing is found, the task stopping with the mission left open only where a finding cannot be corrected at all. It is verified by every check that is in the battery, and the host suite on each such host, passing on the tree as this task leaves it.

---
