## Purpose

This node is for maintainers of `tests/`, the pytest suite of the six tools under `core/tools/` and of the plugin's fixed shell calls, beside the build's in-process rendering test, the banner and icon checks, and the fixed console lines check. `uv run pytest` collects it together with `gurita-vscode/runner_tests/` (the `testpaths` of `pyproject.toml`), and `pythonpath = ["core/tools"]` makes each tool importable by its module name, while the tool tests drive each tool end to end as a subprocess under the running interpreter, so every exit status, stdout, and stderr they see is exactly a caller's. Each test module's docstring says what it covers and each fixture in `conftest.py` is documented where it is defined; a rule a test pins is stated in the document owning what it tests. `fixed_console_lines.tsv`, the one data file standing here, lists every fixed console line, its format stated by the docstring of `test_fixed_console_lines.py`, which reads it. The on-demand host suite is `host_tests/`, not this folder, although its fixture project stands under `tests/fixtures/host_project/`.

## Rules

- → `notes/test-suite.md` — How the suite is organised, its shared fixtures, and its two runs. Read it before adding a test module or a fixture.
- → `notes/fixed-call-tests.md` — How a test extracts a shipped call from the rendered tree. Read it before changing a `test_*_call.py`, the two sweep tests, or `test_parallel_completion.py`.
- → `notes/tool-calls.md` — A tool's self-containment, which the parity tests assert, and the literal calls. Read it before changing a parity test.
- → `notes/question-document.md` — The open-question tool, the elements of `open_questions.xml`, and what `remove` reconciles. Read it before changing what a test of that tool expects.
- → `notes/task-list.md` — The task-list tool and how `derive-tasks` settles a conflicting pair. Read it before changing what a `test_task_list_*.py` expects.
- → `notes/answer-recording.md` — The fold tool, the answer sweep, and the hand answers. Read it before changing what a `test_requirements_*.py` or a sweep test expects.
- → `notes/mission-scope.md` — The definition tool, the promotion's placement, and the scope gate. Read it before changing what a `test_define_*.py` or the gate's test expects.
- → `notes/missions-tool.md` — The ten queries of the missions tool. Read it before changing what a `test_missions_*.py` expects.
- → `notes/commits.md` — The commit tool, its retry schedule, which the lock-retry test holds a lock against, and its record. Read it before changing what a commit test expects.
- → `notes/task-completion.md` — The bar's record form, asserted as each commit's whole body, the completion agent's two files, and the orchestrator's file tests. Read it before changing a completion test.
- → `notes/principle-training.md` — The digest agent's call and early cut. Read it before changing `test_digest_agent_read_call.py`.
- → `notes/skill-reports.md` — The fixed first lines. Read it before changing a row of `fixed_console_lines.tsv` or the test reading it.
- → `notes/host-wording.md` — Slot rendering, which `test_build_rendering.py` pins. Read it before changing that test.
- → `notes/drawings.md` — The banner and icons as derived output. Read it before changing the banner or icon tests.
- → `notes/host-suite.md` — Why the fixture project's mission under `tests/fixtures/host_project/` is tracked under a name the discovery pattern does not match. Read it before renaming anything there.
- → `notes/knowledge-tree.md` — Which skill alone checks the knowledge tree's form, so no test here does. Read it before adding a test that reads the tree.
- → `CONTRIBUTING.md#development` — The build loop and both test runs, for a contributor.
- **Every test passes with any other test running beside it.** A test here or in `gurita-vscode/runner_tests/` that passes alone and fails when others run beside it is corrected, in the test or in the code it tests, until it passes beside them. So a test writes only under its own `tmp_path`, changes nothing in the tracked trees, waits for a state rather than a fixed time, and is collected under the same id in the same order by every worker, which a parameter list built from a set or holding a reading of the clock is not: such a value is read inside the test. `test_collection.py` holds this for both folders by collecting them twice, under another clock, time zone, and hash seed each time. Reason: both runs hand their tests to worker processes in no fixed order, so a test that needs the machine or a shared file to itself fails now and then on changes that did not touch it, and two workers that collected different ids stop the whole run before any test, as the run on the tag 4.0.0 did. Retired forms: a mark for running alone, a second, serial step.
- **A shell a test starts reads no startup file of the person's.** The `environment` fixture drops `BASH_ENV`, `ENV`, and `ZDOTDIR` beside giving a `HOME` of its own, and a test building its environment by itself does the same. Reason: an editor's terminal exports `ZDOTDIR`, so zsh read the person's `.zshenv` whatever `HOME` was, and three tests failed there while passing in CI. Retired forms: none recorded.
- **The parallel option is set once, in `addopts` of `pyproject.toml`, and a run that gains nothing from it adds `-n 0`.** That is one worker per core and never more than 8. The host suite's commands, whose model sessions stay one after another, and the one-module command turn it off. The pinned run and the floor run are started one after the other, never beside each other. The floor run needs `--with pytest-xdist` although it takes nothing from `uv.lock`: it reads the same `addopts`, and pytest without the plugin stops on `-n` as an unknown option. Reason: a bare `uv run pytest` is then one parallel run with one summary for everyone, CI included. Retired forms: a hook or script that chooses between parallel and serial, a script that divides the suite.

## Commands

- `uv run pytest` — the pinned run, collecting `tests/` and `gurita-vscode/runner_tests/`.
- `uv run --no-project --python 3.9 --with pytest --with pytest-xdist pytest` — the floor run; run both whole before committing a tool change made outside a mission.
- `uv run pytest -n 0 tests/test_<name>.py` — one module, under the pinned interpreter, with no workers started.
- `uv run scripts/build_hosts.py` — rebuild the host trees the fixed-call and console-lines tests read.

## Pointers

- → `tests/conftest.py` — The shared tool runners and git-repository fixtures, each documented where it is defined. Read it before building a repository in a new test.
- → `tests/fixtures/` — The golden fixtures and the host suite's fixture project. Change one only together with every test that reads it.
