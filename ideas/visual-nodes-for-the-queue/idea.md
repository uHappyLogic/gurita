# Visual nodes for the queue

## Goal

Give the run queue of the Gurita VS Code extension the system of visual nodes described in `ideas/visual-nodes-for-the-queue/idea.md`, in the manner of n8n: a free canvas on which the user lays out the actions on a project's ideas and missions as nodes, drags them anywhere, and connects them by drawing lines. It is for a user whose other interfaces are all drag-and-drop and node-based, who does not know how to use the queue's present window and finds it confusing what each of its buttons does. Nodes are added and edited on the canvas itself and show the work as it moves through them, and a flow can branch, can have one node wait for several others, and can be saved and used again on any mission. The flow it is for first is the normal one, saved once and dropped on any idea: Promote to mission, Review requirements, Derive and complete tasks, Finish mission. The actions of one mission always run one after another, as they do today.

## What it is for

All the interfaces the author works with are drag-and-drop and node-based. The queue's window, as `gurita-vscode/mission_vs-code-run-queue/` delivered it, is not: the author finds it cumbersome, does not know how to use it, and finds it confusing what each button actually does. That mission is finished, and its record stands in the git log.

The flow the author would draw first is the normal flow, saved once and dropped on any idea: **Promote to mission**, **Review requirements**, **Derive and complete tasks**, **Finish mission**.

## What it should be like

A system of visual nodes like the one n8n has, with all of these:

- **Handling.** A free canvas that is panned and zoomed, with nodes dragged anywhere, and a wait set by drawing a line from one node to another.
- **Editing.** A `+` on a node's edge that adds the next node, and a click on a node that opens its settings.
- **Watching it run.** Nodes and lines that change colour as the work moves through them.
- **New abilities.** Branches, such as one way on where a review leaves questions and another where it leaves none; one node waiting for several others; and a saved flow that can be used again on any mission.

## What must stay

The actions of one mission always run one after another. This is the only thing of today's queue that has to stay.

## Decisions to be made during delivery

The idea holds what the author finds wrong with the queue's present window, what the visual nodes should be like and be able to do, the flow they are for first, and the one thing that must stay. How the nodes work and are built inside the extension is its mission's to decide.

- **Present window** What becomes of the queue's present window and of the ways to arrange the queue that it offers
- **Drawing the nodes** How the nodes and what connects them are drawn and handled in the extension's window, and whether a library is used for it
- **Branches** What a flow can branch on, and how a branch is set and followed
- **Saved flows** How a flow is saved, where it is kept, and how it is put on an idea or a mission
- **Starting a flow** When the nodes of a flow start to run, also while it is still being drawn or changed

## Open questions

Handed over as `gurita-vscode/mission_visual-nodes-for-the-queue/`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `gurita-vscode/mission_visual-nodes-for-the-queue/requirements.md`, and none is promised.
