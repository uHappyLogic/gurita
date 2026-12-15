# VS Code extension idea support

## Goal

Add support for ideas to the Gurita VS Code extension, as described in `ideas/vs-code-extension-idea-support/idea.md`, so that an idea can be worked on without composing a single CLI prompt, as the extension already allows for a mission. The side-bar panel lists the project's ideas with their status, so that each is easy to find and locate. Each idea opens in a window of its own, similar in spirit to the mission window but holding only what an idea needs, which lists the idea's open questions, lets the user interact with them, lists in a sub tab of its own beside them the decisions to be made during delivery, lets the user give input on a selected one, and can open the idea's `idea.md` in a native VS Code editor. The ideation stage changes with it: `/discuss-new-mission-idea` never asks to promote the idea to a mission, `/discuss-in-mission-idea-context` updates the idea's document directly where what it is given is a new fact about the idea and commits every change it makes automatically, without asking about the commit or mentioning it, the section `Where the idea ends` of an idea's document is renamed `Decisions to be made during delivery`, each of its entries carrying a unique identifier, and promoting an idea with `/promote-mission-idea-to-delivery` always assigns the mission's scope automatically. The Discord integration is extended to ideas: each idea gets a post of its own in a new place there called `development-ideas`. The extension may be overhauled where this flow needs it.

## What it is for

Working with an idea should take no CLI prompt. The extension's handling of a mission's delivery already saves the mental effort of composing those calls, and ideas should get the same.

It should also be easy to see which ideas are present, what the status of each one is, and where each one is.

## What it should be like

The panel that lists the missions lists the ideas too. An idea opens in a new window made for ideas, not in a mission's window.

The idea window is similar to the mission window in spirit only. Where being like the mission window and suiting an idea pull apart, suiting an idea wins. Like the mission window, it lists the open questions, here the idea's own, and they can be acted on from there rather than only read.

The idea window also lists the decisions to be made during delivery, in a sub tab of their own next to the open questions. A button there lets the user give input on a selected one.

From the extension it is possible to open `idea.md` itself as an ordinary VS Code file window, the editor's own and not a rendering of the document.

## The open questions are read reliably

The idea's open questions must be kept in a form reliable enough for tooling to extract them for display. Keeping them in the one document, `idea.md`, is fine as long as that can be achieved there.

## The ideation stage

Five changes to the ideation stage are decided.

`/discuss-new-mission-idea` never asks to promote the idea to a mission.

Where the input given to `/discuss-in-mission-idea-context` is recognized as a new fact about the idea, the skill may just update the idea's document.

Every change `/discuss-in-mission-idea-context` makes, a direct update and a planned change alike, is always committed automatically, without asking about the commit or mentioning it.

The section `Where the idea ends` of an idea's document is renamed `Decisions to be made during delivery`, and each entry in it has a unique identifier. The author may want to give input, at the level of the idea, on a selected decision to be made during delivery. That input is given through `/discuss-in-mission-idea-context <Priming part> <user input>`, where `<Priming part>` is a prompt segment the VS Code extension provides.

When an idea is promoted by calling `/promote-mission-idea-to-delivery`, the scope (`--at`) is always assigned automatically.

## Discord

The Discord integration is extended to ideas. A new "category" called `development-ideas` is introduced, and a new post about the idea is created there.

## What may change

The extension as it is now may be overhauled to enable the extended flow for ideas.

## Where the idea ends

This idea holds what the extension and its Discord integration should offer for ideas, what that should be like, and the changes to the ideation stage that go with it. How it is built, and how each part looks and behaves in detail, is its mission's.

- Which ideas the panel lists, and how an idea's status is told and shown
- Which actions the idea window offers, and how each one runs
- How an idea's open questions are written and extracted
- How a decision to be made during delivery is identified, written, and extracted
- How opening an idea ends
- How a mission's scope is assigned at promotion, and what becomes of `--at`
- What the idea catch-all takes as a new fact, and what still takes a plan
- What the idea catch-all reports at the end of a run, a failed commit included
- What the priming part holds, and what input on a decision does to its entry
- How `development-ideas` is set up in Discord, and what an idea's post holds and how it is kept

## Open questions

Handed over as `gurita-vscode/mission_idea-support-in-the-vs/`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `gurita-vscode/mission_idea-support-in-the-vs/requirements.md`, and none is promised.
