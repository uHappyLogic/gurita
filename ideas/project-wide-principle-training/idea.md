# Project-wide principle training

## Goal

Bring the training of the recommendation guideline, the principle store `answer_decision_principles.md`, towards the way the task assignment guideline is kept, as described in `ideas/project-wide-principle-training/idea.md`: where the store today learns from one named mission at a time, Gurita for VS Code's Settings window gains a section that prints how many new missions have passed since the store was last trained and does the training on one click. The Gurita plugin is changed in whatever way is necessary to enable that to its full potential.

## What is wanted

The recommendation guideline is the principle store `answer_decision_principles.md`, which the recommendations read as advice, and its training is the run that distils principles into it from recorded answers. Today that learning is per mission: each training is given one mission.

The author wants it brought towards the task assignment guideline, `task_assignment_guideline.md`, which is kept for the project as a whole from a section of the extension's Settings window. The Settings window holds a section for the recommendation guideline as well. It prints how many new missions have passed since the last training, and one click there does the training.

## The plugin

The author wants whatever changes to the Gurita plugin are necessary to enable this to its full potential.

## Decisions to be made during delivery

The idea holds what the author wants of the training: what it is brought towards, where it is started, and what is shown of it. How the training is built, in the plugin and in the extension, is its mission's.

- **Count of new missions** Which missions count as passed since the last training, and what the last training is read from
- **Training over several missions** How one training learns from every mission passed since the last one
- **Per-mission capture** What becomes of the capture of one named mission and of the button starting it
- **Plugin and extension shares** What of the training the plugin holds and what the extension holds
