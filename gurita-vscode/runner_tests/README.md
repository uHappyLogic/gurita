## Purpose

This folder holds the pytest tests of the extension's Python files, `runner.py`, `harness_check.py`, and `install_plugin.py`, which both runs of the repository's suite collect.

## Rules

- → `gurita-vscode/BUILDING.md#building-and-packaging` — How these tests run and what they stub. Read its last paragraphs before changing a runner test.
- → `notes/discord-bridge.md` — How Remote Control is faked and what only a connected project's run is handed. Read it before changing a test of `--remote-control` or `--progress-file`.
- → `tests/README.md#rules` — That every test passes with others running beside it, and how a run is parallel. Read it before adding or changing a test.
- → `notes/test-suite.md` — The two runs that collect these tests. Read it before relying on anything newer than the Python floor.
