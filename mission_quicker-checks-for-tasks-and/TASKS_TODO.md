# TASKS TODO

## Raise The Closing Check In The Requirements Review

`core/skills/review-mission-requirements/SKILL.md` has the review raise, as an open question, how the mission's whole is checked at its end wherever neither the mission's requirements nor the project's context file say it, so that the answer, which may be that the mission needs no such check, is recorded as a decision; the plugin works out no check of the whole on its own and skips none silently. It is verified by reading the skill against the decision `Closing check for every mission`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the user pages that describe the review still saying what it does.

---

## Derive The Closing Check As The Last Task

`core/skills/derive-tasks/SKILL.md` has the derivation write the check of the mission's whole as the last brief of the list, after every task whose work it covers, as exactly the check the mission's requirements or the project's context file describe, and none where a decision records that the mission needs no such check; it works out no check of its own and skips none silently, and `complete-all-tasks` and `finish-mission` stay as they are, neither gaining a check of its own. The brief is completed like any other task, by an agent of `complete-all-tasks` or by hand through `complete-task`. It is verified by reading the skill against the decisions `Step that carries out the closing check` and `Closing check for every mission`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the user pages that describe the derivation still saying what it does.

---

## Correct Closing Check Findings Within Their Task

`core/shared/complete-procedure.md` has the task that carries out a mission's closing check correct every finding itself, whatever its size, and check again, with no limit on the rounds, until nothing is found; it stops and reports, the mission left open, only when it cannot correct a finding at all, and a finding does not become a new task on the mission's list. It is verified by reading the procedure against the decision `Failed closing check`, by `uv run scripts/build_hosts.py --check` passing on the rebuilt host trees, and by the tests that read the rendered procedure passing.

---

## Run The Closing Check Of This Mission

The mission ends on its check of the whole: of `uv run scripts/build_hosts.py --check`, the pinned pytest run, the floor run under Python 3.9, `npm test`, and `npm run package`, each one that the mission's changes taken together could break is run whole, and the host suite is run once on every host whose trigger set the mission's tasks changed taken together. Every finding is corrected within this task, whatever its size, and the check is made again until nothing is found, the task stopping with the mission left open only where a finding cannot be corrected at all. It is verified by every check that is in the battery, and the host suite on each such host, passing on the tree as this task leaves it.

---
