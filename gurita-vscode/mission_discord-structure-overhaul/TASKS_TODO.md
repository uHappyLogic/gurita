# TASKS TODO

## Bring The Other Documents To The New Layout

The bridge's paragraph and the list of what the extension needs in `gurita-vscode/README.md`, the account of what the bridge's tests cover in `gurita-vscode/BUILDING.md`, and the `### gurita-vscode/` description in the root `CLAUDE.md` are brought to the new layout: missions as forum posts, the inbox, the finished posts, the rebuild, and End session as the one action taken from Discord. It is needed because the mission is done only once the extension's documents describe the new layout. It is verified by reading each against the code and by `uv run pytest tests/test_knowledge_tree.py` passing, the root file staying within its 20,000 bytes.

---

## Remove The Carried-Out Draft From Ideas

`ideas/discord_structure.md` is removed, its text standing in git history, and `ideas/README.md` no longer names it in its Purpose or points at it under its Pointers, because a carried-out draft leaves `ideas/`. It is verified by `uv run pytest tests/test_knowledge_tree.py` passing and by no tracked file outside the mission's own directory pointing at the draft.

---
