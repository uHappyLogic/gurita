# The upkeep of the knowledge tree

This document owns who keeps the tree. The form a node, a rule, and a pointer take stands in the root `CLAUDE.md`.

- **The knowledge tree is kept by the `optimize-knowledge-tree` skill, which stands outside this repository.** It belongs to the `knowledge-tree` plugin, installed at user scope on the maintainer's machine, and only a person starts it, as `/knowledge-tree:optimize-knowledge-tree`. One run works over the whole tree, checks its pointers, coverage, and sizes with a check of its own, and ends in one commit that the git ref `refs/knowledge-tree/last-run` records, never pushed. No skill, test, or CI step of this repository checks or updates the tree, and the files and folders a run leaves as they are stand in the root `CLAUDE.md`'s rules. Reason: one skill holds every project's tree to one form, where a copy of its own in each project drifts from the others. Retired forms: a tree skill or a tree test of this repository's own.
