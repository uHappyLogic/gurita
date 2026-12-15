# Idea Support In The VS Code Extension

## Goal

Add support for ideas to the Gurita VS Code extension, as described in `ideas/vs-code-extension-idea-support/idea.md`, so that an idea can be worked on without composing a single CLI prompt, as the extension already allows for a mission. The side-bar panel lists the project's ideas with their status, so that each is easy to find and locate. Each idea opens in a window of its own, similar in spirit to the mission window but holding only what an idea needs, which lists the idea's open questions, lets the user interact with them, lists in a sub tab of its own beside them the decisions to be made during delivery, lets the user give input on a selected one, and can open the idea's `idea.md` in a native VS Code editor. The ideation stage changes with it: `/discuss-new-mission-idea` never asks to promote the idea to a mission, `/discuss-in-mission-idea-context` updates the idea's document directly where what it is given is a new fact about the idea and commits every change it makes automatically, without asking about the commit or mentioning it, the section `Where the idea ends` of an idea's document is renamed `Decisions to be made during delivery`, each of its entries carrying a unique identifier, and promoting an idea with `/promote-mission-idea-to-delivery` always assigns the mission's scope automatically. The Discord integration is extended to ideas: each idea gets a post of its own in a new place there called `development-ideas`. The extension may be overhauled where this flow needs it.

## Relevant starting state

## Decisions

## Out of Scope

