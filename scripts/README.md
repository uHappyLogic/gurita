## Purpose

For maintainers of `scripts/`: the one generic host build (`build_hosts.py`), the host definitions under `scripts/hosts/<host>/` it renders `core/` through, the version script (`set_version.py`), and the two render scripts (`render_banner.py`, `render_icon.py`). Each script's module docstring is its reference and each definition's `settings.toml` comments its own keys. The `README.md`, `CONTRIBUTING.md`, manifest, and workflow files inside a definition are templates the build renders into `hosts/<host>/`, not nodes. No script touches git.

## Rules

- → `notes/host-build.md` — The build, its output `hosts/`, a definition's hands-on record, and the runs a change owes. Read it before changing the build, a definition, or anything in `hosts/`.
- → `notes/host-wording.md` — Named slots and what a rendered file may say. Read it before adding or changing a slot value or a template.
- → `notes/alternatives-agent.md` — The alternatives agent's file, its batch and repair, and their host slots. Read it before changing an `ALTERNATIVES_*` slot value.
- → `notes/agent-dispatch.md` — How each host's tree names a dispatched agent. Read it before changing a dispatch slot value.
- → `notes/discuss-skills.md` — How the four discuss skills ask at their wrap-up. Read it before changing a `WRAP_UP_*` slot value.
- → `notes/version-and-marketplace.md` — `VERSION`, its mirrors, and the distribution repositories. Read it before changing `set_version.py`.
- → `notes/drawings.md` — The banner and icons as derived output. Read it before changing a render script.
- → `notes/ci-workflows.md` — The traffic workflow's copies, one per definition. Read it before changing one.
- → `notes/tool-calls.md` — The tool sources' own rendering rules (no host name, no placeholder of their own). Read it before changing how the build copies a tool.
- → `CONTRIBUTING.md#development` — The build loop, both test runs, and the distribution repositories, for a contributor.

## Commands

- `uv run scripts/build_hosts.py` — rebuild `hosts/` after any change under `core/` or `scripts/hosts/`.
- `uv run scripts/build_hosts.py --check` — the drift gate: fails if a committed host tree differs from a fresh build.
- `uv run scripts/set_version.py X.Y.Z` — bump `VERSION` and its three mirrors.
- `uv run scripts/render_banner.py` — regenerate the banner SVG, then rebuild `hosts/`.
- `uv run scripts/render_icon.py` — regenerate the extension's activity-bar and listing icons.

## Pointers

- → `scripts/build_hosts.py` — Its docstring is the reference for definitions, slot forms, the check set, and exit codes. Read it before changing a definition key or a check.
- → `scripts/hosts/` — One definition per host, its `settings.toml` opening with the dated hands-on block. Read a host's before changing one of its slot values.
