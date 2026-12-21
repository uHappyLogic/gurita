# Project-wide principle training

## Goal

Bring the training of the recommendation guideline, the principle store `answer_decision_principles.md`, towards the way the task assignment guideline is kept, as described in `ideas/project-wide-principle-training/idea.md`. Where the store today learns from one named mission at a time, a training takes multiple missions into account at once, and the recommendations the author accepted in them, so that the store builds the author's full mindset. Gurita for VS Code's Settings window gains a section that prints how many new missions have passed since the store was last trained and does the training on one click, the author being consulted on the direction in which the store changes. The Gurita plugin is changed in whatever way is necessary to enable that to its full potential.

## What is wanted

The recommendation guideline is the principle store `answer_decision_principles.md`, which the recommendations read as advice, and its training is the run that distils principles into it from recorded answers. Today that learning is per mission: each training is given one mission.

The author wants it brought towards the task assignment guideline, `task_assignment_guideline.md`, which is kept for the project as a whole from a section of the extension's Settings window. The Settings window holds a section for the recommendation guideline as well. It prints how many new missions have passed since the last training, and one click there does the training.

## What it is for

One run per mission is too many runs: that is the practical reason. Beyond it, the author holds that some learning can only be properly extracted once a lot of work has been done, and does not believe that what a single mission teaches does much.

## What a training learns from

The store's creation takes multiple missions into account at once.

It takes accepted recommendations into account as well, especially the first 25–40% of them in the order of the questions. The author's reason: the questions are ordered from the most impactful to the least, and the author fully analyses up to half of them, so a recommendation among those that went in as recommended was accepted consciously. This is to build a full mindset.

## The author's part in a training

The author does not need to see anything specifically, and wants only to be consulted on the direction in which the principle store changes. Being asked which way to lean where the answers pull apart is what sounds right, as in:

    Your answers split on keeping old forms readable: 9 dropped them, 3 kept them. Which should the store hold?

## What exists and is to be used

`/Users/lucask/workspace/bottom_up_kingdom/` is another project on this machine in which the author uses Gurita heavily. It can be used as a reference for this work, and it is the only one of the author's other projects to be used.

## The plugin

The author wants whatever changes to the Gurita plugin are necessary to enable this to its full potential. That potential, for the author, is a store created from multiple missions at once and from accepted recommendations as well, as stated above.

## Decisions to be made during delivery

The idea holds what the author wants of the training: what it is brought towards, what it learns from, where it is started, what is shown of it, and what the author's part in it is. How the training is built, in the plugin and in the extension, is its mission's.

- **Count of new missions** Which missions count as passed since the last training, and what the last training is read from
- **Training over several missions** How one training takes multiple missions into account at once, and which missions' answers it reads
- **Per-mission capture** What becomes of the capture of one named mission and of the button starting it
- **Plugin and extension shares** What of the training the plugin holds and what the extension holds
- **Accepted recommendations** How accepted recommendations are weighed in a training, and how one's place in the order of its mission's questions is read
- **Consulting on direction** How the author is asked which way to lean, and what a training writes and commits without asking
- **Training run** How the Settings window starts a training, the line it runs, and the harness, model, and effort it runs under
- **Reference project use** How the reference project is read for the work, and what in it the work may change

## Open questions

### Principles already captured

What should become of the principles a project's `answer_decision_principles.md` already holds, each captured from one mission, when the store is first trained over several missions at once? What that first training reads and whether it may drop a principle the missions read together do not bear out rest on it. One sentence answers it.

Samples:

- Keep them as they stand and build on them: the nine in this repository and the eighteen in bottom_up_kingdom were each confirmed when captured.
- Create the store anew from all the missions; what single missions taught is not worth keeping.
- Keep only those the missions read together still bear out.
