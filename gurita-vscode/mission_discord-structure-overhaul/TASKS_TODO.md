# TASKS TODO

## Describe The New Layout In USAGE.md

Discord under The Settings window in `gurita-vscode/USAGE.md` is rewritten to describe the new layout: the three channels, a mission's post and status message with its states and tags, the three waits of the inbox, the finished posts, End session, the rebuild and its confirmation, Disconnect keeping the ids, the rest until a rebuild, the five permissions, the Check, and the repairs, saying that who a person's message in a post notifies is left to Discord and how to follow a post. The sections on the mission windows, the end file, the progress file, and Remote Control on interactive lines are brought in line with it. It is verified by reading the document against the code and finding no description left of a mission's channel, a stage thread, a pin, a question card in Discord, `new-mission`, or an action started from Discord other than End session.

---

## Bring The Other Documents To The New Layout

The bridge's paragraph and the list of what the extension needs in `gurita-vscode/README.md`, the account of what the bridge's tests cover in `gurita-vscode/BUILDING.md`, and the `### gurita-vscode/` description in the root `CLAUDE.md` are brought to the new layout: missions as forum posts, the inbox, the finished posts, the rebuild, and End session as the one action taken from Discord. It is needed because the mission is done only once the extension's documents describe the new layout. It is verified by reading each against the code and by `uv run pytest tests/test_knowledge_tree.py` passing, the root file staying within its 20,000 bytes.

---

## Remove The Carried-Out Draft From Ideas

`ideas/discord_structure.md` is removed, its text standing in git history, and `ideas/README.md` no longer names it in its Purpose or points at it under its Pointers, because a carried-out draft leaves `ideas/`. It is verified by `uv run pytest tests/test_knowledge_tree.py` passing and by no tracked file outside the mission's own directory pointing at the draft.

---
