## Purpose

This node is for maintainers of `.claude-plugin/`. The folder holds one file, `marketplace.json`: the maintainer's directory marketplace, named `gurita`, whose one `plugins[]` entry points at `./hosts/claude`. A checkout registered as a directory marketplace installs the plugin straight from the working tree's built Claude Code tree, with no release. Users never install from here: they install from the distribution repository `gurita-claude`, which carries its own marketplace file rendered under `hosts/claude/`. No plugin manifest stands at the repository root; the Claude Code manifest is rendered under `hosts/claude/` like the rest of that tree.

## Rules

- → `notes/version-and-marketplace.md` — The version rule whole, the release path that bumps it, and what the marketplace entry must keep. Read it before changing `marketplace.json` or adding a version surface.
- → `CONTRIBUTING.md#development` — How a contributor registers the checkout, refreshes the install, and where each host's installed copy is found. Follow it when the install from the checkout misbehaves.

## Commands

- `/plugin marketplace add /path/to/gurita` — register a checkout as a directory marketplace in Claude Code.
- `/plugin install gurita@gurita` — install the plugin from that marketplace; rebuild `hosts/` first so the installed tree is current.
