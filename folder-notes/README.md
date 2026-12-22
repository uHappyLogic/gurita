## Purpose

This node is about the files lying directly at the repository root. `AGENTS.md` is a tracked symlink to `CLAUDE.md`, the root node, through which Antigravity and Codex read the same text, never edited directly. `VERSION` holds the bare `MAJOR.MINOR.PATCH`, the plugin's one version source, written only by `scripts/set_version.py` and read by the build. `.python-version` pins the pinned test run's interpreter; Python 3.9 is the floor the tools promise. `answer_decision_principles.md` is the principle store, at the root whatever a mission's scope. The root `README.md` is the landing page and no node. Every other root file that can carry prose describes itself in its header, where its own rules stand; the policy, licence, and lock files carry nothing for this tree.

## Rules

- → `notes/version-and-marketplace.md` — `VERSION` and its mirrors in `pyproject.toml` and `uv.lock`. Read it before changing a version.
- → `notes/principle-training.md` — What the training may change in the principle store. Read it before changing `answer_decision_principles.md`.
- → `notes/test-suite.md` — The interpreters and runs `.python-version` and `pyproject.toml` set. Read it before changing either.
