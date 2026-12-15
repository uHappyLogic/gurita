# VS Code extension idea support

## Goal

Add support for ideas to the Gurita VS Code extension, as described in `ideas/vs-code-extension-idea-support/idea.md`: the side-bar panel lists the project's ideas, and each idea opens in a window of its own, structured in a similar way to the mission window, which lists the idea's open questions, lets the user interact with them, and can open the idea's `idea.md` in a native VS Code editor.

## What it should be like

The panel that lists the missions lists the ideas too. An idea opens in a new window made for ideas, not in a mission's window.

The idea window is structured in a similar way to the mission window, which is the model for it. Like the mission window, it lists the open questions, here the idea's own, and they can be acted on from there rather than only read.

From the extension it is possible to open `idea.md` itself as an ordinary VS Code file window, the editor's own and not a rendering of the document.

## Where the idea ends

This idea holds what the extension should offer for ideas and what that should be like. How it is built, and how each part looks and behaves in detail, is its mission's.

- Which ideas the panel lists, and how an idea's state is shown there
- Which actions the idea window offers, and how each one runs
