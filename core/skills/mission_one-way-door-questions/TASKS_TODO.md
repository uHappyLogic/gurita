# TASKS TODO

## Open-Question Tool Learns The Mark Element

Teach `core/tools/open_questions.py` the one new child element of a question's block that marks a one-way door, named for it, a sibling of `<recommendation>` and at most one per block, whose text is the one sentence naming what cannot be undone and whose presence is the mark: every subcommand reads a document holding it, every write renders it in a fixed place of the canonical child order, and any other unknown element or attribute is refused as today. The mark enters a block only in the fragment of `embed --recommendation`, together with that fragment's pick, and leaves with the pick wherever one is cleared (`strip --recommendation`, the bare `strip`, and `remove`'s reconciliation of dependents and undermined blocks), while `lift`'s line, `list` and its filters, and the set of subcommands stay as they are and a block judged a two-way door carries no element at all; the skill and shared-procedure texts that state what clearing a pick deletes follow in the same change, `core/agents/` left as it is. Verified by tests in `tests/` for each subcommand touched and a golden fixture holding a marked block, and by the drift gate and both pytest runs passing.

---

## Walk And Sort Put One-Way Doors First

Change the one order `walk` prints and `sort` writes in `core/tools/open_questions.py`, as far as the dependencies allow: the front holds the marked questions together with every unmarked question they depend on, directly or through others, each one after those it depends on, the remaining questions with a pick follow in dependency order, and those without a pick stay last, so the answer sweep records in the order the document shows. The texts that state this order (the tool's help, the recommendation pass, the answer sweep) are made true to it in the same change, no call of theirs changing. Verified by tests of `walk` and `sort` on seeded graphs (a marked block behind an unmarked one it depends on, marked and unmarked chains mixed, a document holding no mark keeping today's order), the two sweep tests passing on the rebuilt host trees, and the drift gate and both pytest runs passing.

---

## Recommendation Pass Marks The One-Way Doors

Give `core/skills/recommend-all-open-questions/SKILL.md` the plugin's definition of a one-way door, the same for every project and stated nowhere else (for a mission: an answer many other decisions build on, one taking relatively much time or resources, or one that leaves the repository, such as a released format, stored data, or a public name), with `core/shared/recommend-procedure.md` left as it is. For each question it picks for, the pass judges the recommended answer alone, marking the question when recording that pick would be hard to undo (a pick that does little now but closes off another alternative for good included, doubt marking, an alternative not picked never marking) and rendering the mark with its one sentence naming what cannot be undone beside the pick in the same fragment, nothing at all for a two-way door; a standing pick is never judged again, and the pass's fixed report lines and commit bodies stay as they are, naming no question. Verified by a hand run on a scratch mission that leaves one block marked with its reason and one unmarked and prints the one fixed line, a re-run that changes neither, and the drift gate and both pytest runs passing.

---

## Discussion Shows The Standing Mark

Have `/discuss-open-question` show the mark of the block under discussion: when the located block carries one, it shows it with its reason, labelled as the recommendation pass's and called a one-way door, forming no judgment of its own on whether the question is one, and for a block without a mark, or one the pass has not reached, it says nothing on the matter. Verified by runs on a scratch mission (a marked block shown with its reason under that label, an unmarked and a bare block discussed with no word on it), and the drift gate and both pytest runs passing.

---

## User Pages Tell Of One-Way Doors

Bring `docs/` in line with the mark: `docs/workflow.md` says once what a one-way door and a two-way door are, that the recommendation pass marks the one-way doors and puts them, with what they depend on, at the front of the question document, that the order of answering stays hand answers first, then a re-run of the recommendation pass, then the answer sweep, the mark adding only which questions to answer by hand, and how a user who disagrees with a mark acts on the question itself; `docs/skill-reference.md` follows for the recommendation pass, `/discuss-open-question`, and the sweep's order, the term standing there with no second explanation, and a design claim the change made untrue is corrected. Verified by every statement on the pages matching the live `SKILL.md` files, the term explained exactly once across the pages, the pages holding user content only, and every link into their headings still resolving.

---

## Extension Reads The Mark Element

Teach the question parser of Gurita for VS Code (`gurita-vscode/src/questions.ts`) the one mark element the open-question tool writes, as strictly as the tool reads it (a sibling of the recommendation, at most one per block, its text the reason) and as strict as today toward any other element or attribute, so a document holding marks reads where it now turns `unparsable`, and each read question carries its mark and reason for the views. The step choice, the recipes a page lists, and the queue never read the mark: once every open question carries a pick, the diagram fills Derive tasks, the page lists Approve picks and review again, Derive tasks, and Derive and complete tasks, and Derive tasks is the primary button, whether or not a question is marked. Verified by `questions.test.ts` on a fixture holding a marked block and on one holding an unknown element, `workflow.test.ts` giving the same step with and without marks, and the extension's unit tests passing.

---

## Marked Cards Carry A One-Way Door Badge

In the Open questions pane of a mission's page (`gurita-vscode/src/webview/page.ts`), give each marked question's card a badge naming it a one-way door and, with it, the reason sentence, an unmarked card showing nothing of the kind. The sequence stays in the question document's order, the counter stays as it is, First, Previous, and Next go through every card, and the pane neither puts the marked cards first by an order of its own nor has a switch that shows only them; the pane's account in `gurita-vscode/USAGE.md` follows in the same change. Verified by `page.test.ts` drawing a marked and an unmarked card and stepping through both, and the extension's unit tests passing.

---

## Side-Bar Row Counts The One-Way Doors

Have the description of a mission's side-bar row in Gurita for VS Code carry the number of marked questions beside the count of open ones, in the same compact form and only while at least one is marked, and have the row's hover text spell that number out, while both Discord texts go on giving the one count. The account of the mission rows in `gurita-vscode/USAGE.md` follows in the same change. Verified by the row's tests (a mission with marked questions, and one with none reading exactly as today), the Discord status tests passing unchanged, and the extension's unit tests passing.

---
