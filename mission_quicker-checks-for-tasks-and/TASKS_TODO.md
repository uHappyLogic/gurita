# TASKS TODO

## Correct Closing Check Findings Within Their Task

`core/shared/complete-procedure.md` has the task that carries out a mission's closing check correct every finding itself, whatever its size, and check again, with no limit on the rounds, until nothing is found; it stops and reports, the mission left open, only when it cannot correct a finding at all, and a finding does not become a new task on the mission's list. It is verified by reading the procedure against the decision `Failed closing check`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the tests that read the rendered procedure passing.

---

## Run The Closing Check Of This Mission

The mission ends on its check of the whole: of `uv run scripts/build_hosts.py --check`, the pinned pytest run, the floor run under Python 3.9, `npm test`, and `npm run package`, each one that the mission's changes taken together could break is run whole, and the host suite is run once on every host whose trigger set the mission's tasks changed taken together. Every finding is corrected within this task, whatever its size, and the check is made again until nothing is found, the task stopping with the mission left open only where a finding cannot be corrected at all. It is verified by every check that is in the battery, and the host suite on each such host, passing on the tree as this task leaves it.

---
