# VS Code extension idea support

## Goal

Add support for ideas to the Gurita VS Code extension, as described in `ideas/vs-code-extension-idea-support/idea.md`, so that an idea can be worked on without composing a single CLI prompt, as the extension already allows for a mission. The side-bar panel lists the project's ideas with their status, so that each is easy to find and locate. Each idea opens in a window of its own, similar in spirit to the mission window but holding only what an idea needs, which lists the idea's open questions, lets the user interact with them, and can open the idea's `idea.md` in a native VS Code editor. The Discord integration is extended to ideas: each idea gets a post of its own in a new place there called `development-ideas`. The extension may be overhauled where this flow needs it.

## What it is for

Working with an idea should take no CLI prompt. The extension's handling of a mission's delivery already saves the mental effort of composing those calls, and ideas should get the same.

It should also be easy to see which ideas are present, what the status of each one is, and where each one is.

## What it should be like

The panel that lists the missions lists the ideas too. An idea opens in a new window made for ideas, not in a mission's window.

The idea window is similar to the mission window in spirit only. Where being like the mission window and suiting an idea pull apart, suiting an idea wins. Like the mission window, it lists the open questions, here the idea's own, and they can be acted on from there rather than only read.

From the extension it is possible to open `idea.md` itself as an ordinary VS Code file window, the editor's own and not a rendering of the document.

## The open questions are read reliably

The idea's open questions must be kept in a form reliable enough for tooling to extract them for display. Keeping them in the one document, `idea.md`, is fine as long as that can be achieved there.

## Discord

The Discord integration is extended to ideas. A new "category" called `development-ideas` is introduced, and a new post about the idea is created there.

## What may change

The extension as it is now may be overhauled to enable the extended flow for ideas.

## Where the idea ends

This idea holds what the extension and its Discord integration should offer for ideas and what that should be like. How it is built, and how each part looks and behaves in detail, is its mission's.

- Which ideas the panel lists, and how an idea's status is told and shown
- Which actions the idea window offers, and how each one runs
- How an idea's open questions are written and extracted
- How `development-ideas` is set up in Discord, and what an idea's post holds and how it is kept
