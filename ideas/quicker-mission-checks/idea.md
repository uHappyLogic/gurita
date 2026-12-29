# Quicker checks for tasks and missions

## Goal

Lose less time on checks while a mission's tasks are executed, as described in `ideas/quicker-mission-checks/idea.md`. In this repository, every check a task waits for that can be made quicker is made quicker, the pytest suite among them by running in parallel. A task checks only what its change could break, a relevant battery of tests runs at the end of the mission, and a test that came out green is not run again to see whether it stays green. Where a guideline that fits any kind of work can be drawn from this, such as scoping a task's check to the task and checking the whole at the end of the mission, it goes into the plugin's skills, `derive-tasks` for example, so that every project's missions work by it.

## What it is for

The idea comes from looking for the time lost while a mission's tasks are executed one by one. It started from the pytest suite and reaches every check a task waits for.

## What stands today

Before a tool change is committed, the whole pytest suite, `tests/` and `gurita-vscode/runner_tests/`, passes twice, once under the pinned Python and once under Python 3.9, its tests running one after another. A task that changes the extension runs `npm test` in `gurita-vscode/` whole. In the 51 hours of this project's task sessions looked at, whole runs of the pytest suite took about 6 hours and runs of `npm test` about 9.

Tried once under the pinned Python, the pytest suite took 197 seconds one test after another and 57 seconds in parallel, with the same results. It was not tried in parallel under Python 3.9.

The plugin leaves it to each project's context file how work is verified as done, and nothing in it asks for a check of the whole at the end of a mission.

## What the plugin may take up

The plugin's goal is to be work agnostic. Only what holds for any kind of work goes into its skills, and what holds for tests and code alone stays with this repository.

Missions that are no engineering are the measure of whether a guideline fits. The author's other projects hold examples, and two of them already end in this manner:

- A mission that rearranged a workspace of documents moved them folder by folder, one task each, and near its end one task checked the whole once: no old path left, every link and path leading somewhere, every written instruction still working.
- A mission that compared long texts clause by clause built its tables in the first tasks and ended on one independent review of the whole comparison, whose findings were corrected in the same task.

## Decisions to be made during delivery

The idea holds which checks should cost less time, what a task and the end of a mission each check, and what the plugin may take up of it. How the checks are made quicker, and how the rule and the guideline are worded and placed, is its mission's to decide.

- **Means of running in parallel** What runs the pytest suite in parallel, and by what means the other checks are made quicker
- **Runs covered** Which checks and which of their runs are made quicker, by hand, in a task, in CI, and at a release, and under which interpreters
- **Tests that disturb each other** What becomes of a test that passes alone and fails when others run beside it
- **Scope of a task's check** How a task tells what its change could break, and which checks that calls for
- **Check at the end of a mission** What the battery at the end holds, which step runs it, and what follows when something in it fails
- **Guideline in the skills** What the work-agnostic guideline says, and which skills and shared procedures carry it

## Open questions

Handed over as `mission_quicker-checks-for-tasks-and/`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `mission_quicker-checks-for-tasks-and/requirements.md`, and none is promised.
