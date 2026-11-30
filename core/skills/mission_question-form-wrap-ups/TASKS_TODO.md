# TASKS TODO

## Question Skill Stops Name No Follow-Up

Apply the rule that a skill names no follow-up step in its reports or stops to the skills that work on open questions, removing from each stop only the naming of a skill, a command, and a re-run and keeping its remedy as a statement of what must change in the project, worded with no skill name, no slash or `$` invocation, no shell command, and no re-run: `recommend-all-open-questions` on its lacking-alternatives stop and for each skipped block, which needs a fresh alternative set because a bare re-run picks nothing for it; `answer-open-question` on its retired-sentinel stop; `answer-open-question-with-recommendation` and `answer-open-question-with-alternative` on their refused lift; `answer-all-open-questions-with-recommendation` on its dirty-start stop, which says the listed changes must be committed or discarded; and any other report or stop of these skills or of `provide-alternatives-to-all-open-questions` that names one. The two answer skills' closing "Then stay available" sentences and `modify-mission-goal`'s confirmation of an ambiguous revision stay, since neither names a follow-up step, and the rule is recorded in `core/skills/README.md` as one exclusion criterion, every skill but the four conversation skills and `capture-mission-principle-updates`, not as a list, so a new skill falls under it by default. Verified by a search of those skills' rendered files finding no skill, command, or re-run named in a report or stop, `tests/test_fixed_console_lines.py` passing with any fixed line edited changed together with its row, and `uv run scripts/build_hosts.py --check` and both pytest runs passing with the node within its budget.

---

## Task Skill Stops Name No Follow-Up

Under the rule that a skill names no follow-up step in its reports or stops, reword the stops of the remaining skills it covers so each keeps its remedy as a statement of what must change in the project, with no skill name, no slash or `$` invocation, no shell command, and no re-run: `derive-tasks` and `finish-mission` close their open-question stop block saying the listed questions must be answered, `finish-mission`'s tasks-remain stop says the remaining tasks must be completed or moved to another mission, `submit-task` says on its too-vague and not-a-task stops that the issue must be clarified into a task-sized one or is an open design decision, and `define-mission-goal` says on its git and `python3` stops that git or a Python 3.9+ `python3` must be present, naming no re-run. Every other skill the rule covers, each but the four conversation skills and `capture-mission-principle-updates`, is confirmed to name no follow-up in a report or stop, so the unattended skills end without pointing anywhere. Verified by a search of every covered skill's rendered file finding no skill, command, or re-run named in a report or stop, `tests/test_fixed_console_lines.py` passing with any fixed line edited changed together with its row, and `uv run scripts/build_hosts.py --check` and both pytest runs passing.

---

## Remove The Mid-Run Init Suggestion

Remove the suggestion to run `/init` whole from step 3 of `core/skills/derive-tasks/SKILL.md` and from step 2 of `core/shared/starting-state-procedure.md`: both sentences are cut back to reading the context file and going on with whatever it and the project reveal, so a run says nothing about a thin context file and nothing replaces the sentence in the run or in its report. It is needed because a skill that runs unattended names no follow-up step. Verified by neither file's copy in any rebuilt `hosts/` tree suggesting `/init`, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing.

---

## User Pages Follow The New Wrap-Ups

Bring `docs/skill-reference.md` and `docs/workflow.md` in line with the changed skills wherever they describe a hand-over or a stop's pointer: the entries of `discuss-mission-goal`, `discuss-open-question`, `discuss-new-task`, and `ask-in-mission-context` say that the skill shows what it proposes, asks for approval, and on approval runs the next skill in the same conversation, in place of "it suggests the `/define-mission-goal --at <scope> <refined goal>` line to run", "it offers `/answer-open-question`", "it hands each description to `/submit-task`", and "it names the skill for it, but does none of that skill's work"; `submit-task`'s entry no longer says a refusal points at the better tool; and `docs/workflow.md` follows under "Deciding by hand" and in its follow-up phase. The pages stay user content, naming no host's question tool and no slot wording, and no heading is renamed, since other files link the anchors. Verified by each reworded passage matching the skill's own text under `core/skills/`, the `## Fixed console lines` section still true of the stops' remedies and of the conversation skills' lines, and both pytest runs passing.

---

## Extension Reference Follows New Mission Approval

Reword in `gurita-vscode/USAGE.md` the "The rows that start a mission" passage and the "one window that opens by itself" sentence so that a **New mission** conversation is said to define the mission itself on approval, its row appearing through the existing re-read (the watcher's burst, or the re-read made once the run's terminal closes) and opened with a click, while the automatic opening stays described as a **Define mission** run's alone. The extension's code stays as it stands, `runStartingRow` in `gurita-vscode/src/pane.ts` still noting the live missions only when the button is `defineMission`, and no release of the extension is made. Verified by the reworded text matching that code and the changed `discuss-mission-goal`, the change touching no file under `gurita-vscode/` but `USAGE.md`, and the extension's `npm test` passing.

---
