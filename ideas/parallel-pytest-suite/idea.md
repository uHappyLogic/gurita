# Parallel pytest suite

## Goal

Run Gurita's pytest suite in parallel, as described in `ideas/parallel-pytest-suite/idea.md`, so that less time is lost waiting for it. The suite is the one `uv run pytest` collects, `tests/` and `gurita-vscode/runner_tests/`, and today it runs its tests one after another.

## What it is for

The idea comes from looking for the time lost while a mission's tasks are executed one by one. Running the suite in parallel was taken up from there.

Measured on the author's machine, which has 14 cores, the whole suite took 197 seconds one test after another and 57 seconds with 7 tests at once, with the same results both ways. The run under Python 3.9 was not measured in parallel. Runs of the whole suite took about 6 of the 51 hours of the project's task sessions looked at.

## Decisions to be made during delivery

The idea holds what the author wants of the suite's runs. How they are made parallel is its mission's to decide.

- **Means of running in parallel** What runs the suite in parallel, and how many tests run at once
- **Runs covered** Which of the runs of the suite go parallel, by hand, in a task, in CI, and at a release, and under which interpreters
- **Tests that disturb each other** What becomes of a test that passes alone and fails when others run beside it
