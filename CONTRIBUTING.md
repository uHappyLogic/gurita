# Contributing to Gurita

## Contributor workflow

A change to Gurita arrives as a **contributor-run mission on a maintainer-reserved slot**: you propose it, the maintainer reserves a mission for it, and you run that mission in your fork with Gurita's own workflow before opening the pull request. There is no plain-pull-request tier: a small fix is filed as an [issue](https://github.com/uHappyLogic/gurita/issues/new/choose) for the maintainer to make. The rules a change must preserve live in the repository's knowledge tree: the root [`CLAUDE.md`](CLAUDE.md) holds those that bind everywhere and one pointer per top-level folder, and each folder's own rules stand in that folder's node, its `README.md` or, where that name is taken or rendered, its description in the root. Before you start, read the nodes on the way down to what you are changing and every rule their pointers lead to from there.

The handoff, one step per act:

1. **File the proposal issue.** Open a [Mission proposal](https://github.com/uHappyLogic/gurita/issues/new?template=proposal.yml) with a goal statement in the shape a mission `## Goal` takes, the motivation, what is in and out of scope, and your commitment to run the mission yourself. A proposal is a work item in waiting: its acceptance produces a mission, and your pull request closes it.
2. **The maintainer accepts by reserving a mission.** Every mission starts from an idea, so on `main` the maintainer first puts the accepted goal into one, `ideas/<slug>/idea.md`: written by hand, with the goal under `## Goal`, or opened with `/discuss-new-mission-idea <idea_description>`. Either way the goal names the idea's own path, by which the mission's finish later finds the idea to remove. The maintainer then runs `/promote-mission-idea-to-delivery --idea ideas/<slug>/` on it, which works out the scope itself, the directory holding the core of the proposed work; the mission takes the idea's goal word for word. The promotion's `Mission-definition: <path>` commit creates `<scope>/mission_<slug>/`, marks the idea as handed over, and is the reservation: the path its subject names is yours, and no further step on `main` or on your branch readies the mission, since no mission is current. An abandoned contribution leaves only that defined directory and the marked idea on `main`, and the maintainer reverts its `Mission-definition:` commit, which removes the directory and undoes the handover.
3. **Fork and branch from that commit.** Fork the repository and start your branch at the `Mission-definition:` commit that reserved your mission.
4. **Run the mission through `/finish-mission`.** Work the reserved mission through the full requirements-and-task pipeline — starting state, requirements review and open questions, task derivation, task completion, follow-ups — exactly as the docs' [Workflow pipeline](docs/workflow.md#workflow-pipeline) documents it skill by skill, naming it on every skill as `--mission <path>`, the path the reservation's subject names, written exactly as it stands there, trailing slash included. End with `/finish-mission --mission <path>`, which removes the mission's directory, and the directory of the idea it was promoted from, in one `Mission-finish: <path>` commit whose body is the mission's summary; once the pull request is merged, that removal reaches `main` too, and the mission's record lives in its commits.
5. **Sync from `main` by merge only.** Never rebase: a merge keeps the commits you have already pushed for review exactly as they are. Merge from `main` whenever you need its changes; your mission's directory is written only on your branch, so it never conflicts at the merge, and any conflict that does arise is an ordinary one in a file both sides changed.
6. **Rebuild `hosts/` and pass the drift gate.** Run `uv run scripts/build_hosts.py`, commit the rebuilt trees, and confirm `uv run scripts/build_hosts.py --check` passes — and, if your mission touched a tool under `core/tools/`, that both pytest runs under [Development](#development) pass too; the same checks run as the `drift-gate` status on your pull request.
7. **Open the pull request.** Fill in the [template](.github/PULL_REQUEST_TEMPLATE.md) — the reserved mission path, `Closes #<proposal issue>`, and the finished-mission checklist. The pull request is merged as a **merge commit** (squash merges are disabled on the repository), so the mission's commits survive for the release notes and for `/train-principle-store`, which the maintainer runs after the merge to train the principle store from the missions finished since its last training.

## Development

This project supports Claude Code, Google Antigravity, and Codex from one source. The runtime layer — skills, agents, shared procedures, and the stdlib-only Python tools under `core/tools/` — is authored **once, host-neutrally, under `core/`**: files there refer to each other through the placeholder `{{PLUGIN_ROOT}}` rather than any host's own syntax, and nothing under `core/` names a host.

Each supported host is a **declarative definition directory** under `scripts/hosts/<host>/` — `scripts/hosts/claude/`, `scripts/hosts/antigravity/`, and `scripts/hosts/codex/` today. It holds a `settings.toml`, which says how `core/` is rendered into that host's tree, beside that host's template files (its manifest, plus a marketplace file where the tree is a marketplace, its `README.md`, `CONTRIBUTING.md` pointer, and traffic workflow), each rendered to the same path in the tree with its version filled from the root `VERSION` file and its plugin name from the settings. Wherever wording differs between hosts, `core/` carries a **named slot**, a `{{SLOT_NAME}}` placeholder, and every definition's `[slots]` table gives that host's text for it: the convention is one value file per slot under the definition's `slots/` subdirectory (`NAME = { file = "slots/NAME.md" }`), and the inline form (`NAME = "text"`) is still accepted. Every definition declares the same slot names. Adding a host means adding a definition directory, not code. The module docstring at the top of `scripts/build_hosts.py` (which `--help` does not print) is the one complete reference for the settings keys, the slot forms and how a value file is read, and the checks — this guide does not repeat them.

Two development rules keep each host's tree about that host alone:

- **Host differences reach `core/` as named slots, not as capability-conditional prose.** A sentence that holds for one host and not another becomes a slot whose value each host fills with its own mechanism; `core/` never describes a capability in prose and leaves the runner to choose a branch at run time.
- **A rendered tree never names another host's mechanism.** This covers every file in the tree — the files rendered from `core/` with their slot values, and the host's own templates — a contrastive mention of what this host does not use included; a link to the source repository is not such a mention. Slot values name no host, their own included: they reach the mechanism through that host's own identifiers (tool names, config keys, file and command names) and otherwise say "this host". This is a rule, not a check: the build's `host-name-in-core` check scans `core/` only, so a slot value or template that breaks it passes the build and must be caught in review.

One generic build script renders every host tree from `core/`:

```bash
uv run scripts/build_hosts.py             # build every host into hosts/<host>/
uv run scripts/build_hosts.py claude      # build only the named host(s)
uv run scripts/build_hosts.py --check     # drift gate: render, validate, compare with the committed trees, write nothing
```

Before writing anything it runs every selected host's render through its full check set (listed in the docstring) and swaps the results into the committed `hosts/claude/`, `hosts/antigravity/`, and `hosts/codex/` trees only when every selected host passes; otherwise it exits non-zero listing every failing file and check. Those trees are generated output, never hand-edited: rebuild after changing `core/` or a host definition and commit the rebuilt trees with that change. `--check` compares a fresh render byte-for-byte against the committed trees and is the first thing a release runs.

The Python tools under `core/tools/` share a pytest suite under the repository-root `tests/` (golden fixtures included), run two ways — once under the pinned interpreter with the locked `dev`-group pytest and pytest-xdist, and once under the Python 3.9 floor the plugin promises its users:

```bash
uv run pytest                                                             # pinned run: the .python-version interpreter, locked pytest and pytest-xdist
uv run --no-project --python 3.9 --with pytest --with pytest-xdist pytest  # floor run: Python 3.9 with the last pytest and pytest-xdist that support it
```

Both must pass whole before a change to a tool made outside a mission is committed; a mission's task that changes a tool runs the tests its change could break, under both interpreters. The suite stays on the pytest API the two runs share.

The same suite holds one test of the build itself, `tests/test_build_rendering.py`: it imports `scripts/build_hosts.py` in-process, renders a small synthetic `core/` through one synthetic host definition into a temporary directory, and asserts that inline and file-backed slot values land in the rendered files in the build's substitution order, with one case for each refusal of a bad file-backed `[slots]` entry. It runs under the pinned interpreter only: the build needs Python 3.11+ (`tomllib`), so the module skips itself below 3.11 and the floor run reports it skipped. It covers rendering, not the check set or `--check`; run the pinned pytest whole after changing the build outside a mission.

CI runs both pytest runs as the two steps after `--check` in the same `drift-gate` job, so one status covers the drift gate and both test runs.

A third suite, the host suite, `host_tests/` at the repository root, drives one host's installed CLI (`claude`, `agy`, or `codex`), run with your real home directory, against the plugin copy that host has installed, and sits outside `testpaths`, so neither pytest run above nor CI reaches it. It runs only when named, with the host chosen per run by the required `--host` option, which takes exactly one of `claude`, `antigravity`, or `codex` and has no default:

```bash
uv run pytest -n 0 host_tests --host claude         # Claude Code
uv run pytest -n 0 host_tests --host antigravity    # Antigravity
uv run pytest -n 0 host_tests --host codex          # Codex
```

Before any test it checks the named host alone, in order: its CLI on `PATH`, the installed copy that CLI reports, that copy present, and that copy equal, file for file (a missing or extra file included), to the host's plugin directory in the committed built tree. A run that names no host, an unknown one, or more than one, or that finds one of these missing, stops before any test with one `host suite prerequisite missing:` line on stderr and a non-zero exit, never a skip, and every stop on one of the host's own checks names that host's remedy in its line. The suite writes nothing to any installation: bringing a copy up to date is a step of its own before the run, which you, or an agent working on your machine at your word, take with that host's documented install:

- **Claude Code** — the copy is the `gurita@gurita` entry `claude plugin list --json` reports at a scope outside any project, read from its `readFromFolder` when set (the checkout's `hosts/claude/` under the directory marketplace below, where the comparison passes trivially and is still made) and otherwise from its `installPath`, and is compared with `hosts/claude/`; refresh the directory-marketplace install with `claude plugin marketplace add /path/to/gurita` and `claude plugin install gurita@gurita`.
- **Antigravity** — the copy is the fixed global path `~/.gemini/config/plugins/gurita`, compared with `hosts/antigravity/`; copy the built `hosts/antigravity/` tree, or extract the release, into that path.
- **Codex** — the copy is `~/.codex/plugins/cache/gurita/gurita/<version>/`, for the `gurita@gurita` version `codex plugin list --json` reports installed, compared with `hosts/codex/plugins/gurita/`; re-run `codex plugin marketplace add /path/to/gurita/hosts/codex` and `codex plugin add gurita@gurita`.

Each host has one trigger set: its definition directory (`scripts/hosts/claude/`, `scripts/hosts/antigravity/`, or `scripts/hosts/codex/`) plus the host-neutral paths `core/agents/*.md`, `scripts/build_hosts.py`, and `host_tests/` itself. A change owes a passing run on each host whose set it touches, so a change to a host-neutral path owes a run on Claude Code and Antigravity and a change to one host's definition a run on that host alone. No run is owed on Codex, whatever a change touches; its command above stays for a run by hand. Within a mission, no task owes a run before its commit: run the whole suite once, after the last task that changes any trigger set, on every host whose set the mission's tasks changed taken together, and have it pass there before the mission is finished. A change made outside a mission has its runs before it is committed.

The root `VERSION` file holds the plugin version and nothing else. `uv run scripts/set_version.py <MAJOR.MINOR.PATCH>` writes it together with its mirrored surfaces (the root `.claude-plugin/marketplace.json` entry, `pyproject.toml`, and `uv.lock`); the version in every host manifest is rendered from `VERSION` by the build, never edited by hand.

Each release publishes every `hosts/<host>/` tree verbatim into its own **distribution repository** — [`gurita-claude`](https://github.com/uHappyLogic/gurita-claude), the recommended install source, [`gurita-antigravity`](https://github.com/uHappyLogic/gurita-antigravity), and [`gurita-codex`](https://github.com/uHappyLogic/gurita-codex) — as one ordinary commit tagged with the release version and carrying a GitHub release with the same notes. Nothing in those repositories is edited by hand, and their issues are disabled: bug reports and pull requests belong here.

The monorepo is not the source users install from — that is `gurita-claude`, as described under [Installation](README.md#installation) — but it is the maintainer's install source: its root `.claude-plugin/marketplace.json` stays a working marketplace, named `gurita` and pointing at `./hosts/claude`, so a checkout can be registered as a **directory marketplace** and the plugin installed from it as usual, for running Gurita straight from the working tree while developing it:

```
/plugin marketplace add /path/to/gurita
/plugin install gurita@gurita
```

Claude Code reads that marketplace from the checkout directory, so the `hosts/claude/` tree it points at is what gets installed and updated — no release needed.

The VS Code extension under `gurita-vscode/` has a build and test loop of its own, run with Node 22 through nvm and independent of the host build and the root `VERSION`, the extension carrying a version of its own. That loop is documented in [`gurita-vscode/BUILDING.md`](gurita-vscode/BUILDING.md), not in the extension's `README.md`, which is the use documentation the listings show. The extension is released through the maintainer-only `/release-vscode-extension` skill, never through `/release-plugin`.
