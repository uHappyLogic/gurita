# One-way door questions

## Goal

Mark the one-way doors among a mission's open questions, as described in `ideas/one-way-door-questions/idea.md`: the questions whose answer will be hard to reverse, so that a user facing many open questions sees which of them matter most without reading them all, can attend to those alone, and can have the others answered by their recommendation. The asking of questions is not dropped: a user who wants to go through every question can still do so as today.

## What it is for

A mission raises many open questions, 25 in `gurita-vscode/mission_visual-nodes-for-the-queue/`, and nothing shows which of them are important and which less so: the user has to read them all. Some users should be able to attend only to the ones that will be hard to reverse.

It serves two users alike: the author on their own missions, who reads the marked questions and has the rest answered, and a newcomer who meets 25 questions on a first mission and gives up.

The concept is the one-way door decision, as used at Amazon. A one-way door is a decision that is consequential and can hardly be undone, so it deserves slow and careful thought. A two-way door can be gone back through, so it is decided quickly. The author holds it as a hunch that the concept is useful here.

## What must stay

The process of asking the user questions is not dropped. A user who wants to go through all the questions can do so as today.

## Ways already chosen

- **The mark is made in the recommend pass.** The skill `recommend-all-open-questions` already reasons over the whole set of questions and writes each one's recommendation and what it depends on. The mark is stripped and picked again together with these, because an earlier answer can change what is reversible.
- **The mark is binary and carries a reason.** One sentence names what cannot be undone, such as "this format will be on users' disks after release". The reason keeps the mark checkable and keeps it from being put on everything.
- **One-way is defined for a mission.** What weighs most is that many other decisions build on the answer. A thing that will take relatively much time or resources counts as one-way too. So does what leaves the repository (released formats, stored data, public names), since git makes nearly everything reversible only inside it.
- **In doubt, a question is marked.** A missed one-way door is the costly error, and an extra mark costs one more question read.
- **A middle path stands beside the two present ones.** Today a user answers each question or has all of them answered by their recommendation. The new path answers every two-way door by its recommendation and leaves the one-way doors for the user.
- **The extension can show the marked questions first.**
- **Reversibility alone decides the mark at first.** Hard to reverse is not the same as something the user would want a say in: a matter of pure taste is cheap to reverse, yet there is no basis for picking it for the user. Whether that gap shows in practice is seen before anything is added for it.

## Decisions to be made during delivery

The idea holds what the mark is for, what must stay, and the ways already chosen. How the mark is written, kept, shown, and used inside the skills, the tools, and the extension is its mission's to decide.

- **Showing the mark** Where and how the mark and its reason are shown to a user, what the mark is called there, and how it stands beside the order the questions are kept in
- **Answering by mark** How the skills that answer questions take the mark into account, and how the path that leaves the one-way doors to the user is run
- **Keeping the mark** How the mark and its reason are written into a mission's question document, what writes and clears them, and what an earlier copy of the plugin or the extension makes of a document holding them
- **Judging the mark** Where the definition of a one-way door stands for the pass that makes the mark, and whether a question is judged by its recommended answer or by every answer it could get

## Open questions

Handed over as `core/skills/mission_one-way-door-questions/`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `core/skills/mission_one-way-door-questions/requirements.md`, and none is promised.
