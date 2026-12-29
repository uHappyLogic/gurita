## Purpose

This node is for maintainers of `host_tests/`, the on-demand host suite. It drives the installed CLI of one host, chosen per run (`claude`, `agy`, or `codex`), with the real home directory, against the plugin copy that host has installed, and it stands outside the `testpaths` of `pyproject.toml`, so neither pytest run nor CI reaches it. The module docstring of `conftest.py` is its reference (the up-front prerequisite check, the run fixture, and each host's entry), each test module's docstring states what its run asserts, and `CONTRIBUTING.md` gives each host's install and refresh commands. `conftest.py` imports `tomllib`, so the suite runs under the pinned interpreter only.

## Rules

- → `notes/host-suite.md` — How the suite runs, what a test may touch, and which rule each test pins. Read it before running the suite or changing a test.
- → `notes/host-build.md` — Which change owes a run of the suite, and on which host. Read it before changing `host_tests/`, itself in every host's trigger set.
- → `notes/missions-tool.md` — The one discovery pattern, with no exclusion. Read it before renaming the fixture mission.
- → `CONTRIBUTING.md#development` — Where each host's installed copy is found and how to refresh it, the remedies the stop lines name.

## Commands

- `uv run pytest -n 0 host_tests --host claude` — run the suite against Claude Code's installed copy.
- `uv run pytest -n 0 host_tests --host antigravity` — run it against Antigravity's installed copy.
- `uv run pytest -n 0 host_tests --host codex` — run it against Codex's installed copy.

## Pointers

- → `host_tests/conftest.py` — The suite's reference: the prerequisite check, the run fixture and its bounds, and each host's entry. Read it before adding a test or a host entry.
