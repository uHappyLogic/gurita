# VS Code extension improvements pack

## Goal

Deliver, as one pack, the eleven loosely coupled improvements to Gurita for VS Code described in `ideas/vs-code-extension-improvements-pack/idea.md`. The demo GIF `gurita-vscode/media/demo.gif` is updated to present the whole Gurita journey, from New idea to Finish mission, with the terminal pane positioned to the left, to showcase the actual usage, and it stands in the root `README.md` as well, as the single GIF in place of the images of that file's Gurita for VS Code section. Each idea and each mission is assigned an icon of its own, unique among the ideas and missions currently open and kept when an idea becomes a mission. The buttons under Actions are all of the same width and change their size as little as possible, as when a recipe's preset is changed. Each action's entry in the configuration can be found from the name the action carries in the UI, as New idea's could not be, while the modification protection of the default configuration entry is removed and each entry carries a button that resets it to the default the extension proposes. An action's entry in the configuration is also reached in one click from the action's button on a page. The Command Palette offers New idea, Settings, and Open Idea… beside the commands it offers already. An idea's row carries a context menu with Open idea.md, Reveal in Explorer View, and Copy Idea Path, as a mission's row carries its own. An idea's window carries the Settings gear on its title bar, as a mission's window does. A window comes back as it was left: its goal shown or hidden, its completed tasks shown or hidden, and its selected pane. A sample of an open question carries a button that opens the input panel with that sample as the starting text. And an idea's open question carries Give input alone, the Discuss button next to it dropped.

## Relevant starting state

### Demo GIF, stills, and the capture script

`gurita-vscode/media/demo.gif` (1.09 MB) and the three stills beside it, `sidebar-view.png`, `mission-page.png`, and `settings-window.png`, are recorded together by `gurita-vscode/scripts/capture_demo.js`, never by hand, and written only when every step succeeded, a GIF over 5 MB refused. The script needs macOS with VS Code under `/Applications` and `ffmpeg`, installs the packaged VSIX into a throwaway profile at 1440 by 900 with the side bar dragged to 350 px, and seeds a project from `tests/fixtures/host_project/` with `scripts/demo_idea.md` committed as a reviewed idea. The recording shows one stretch of the journey: the sample mission opened from its row and one `Review requirements` run, until the page fills derive tasks. That run goes against `scripts/demo_claude.py`, a stand-in `claude` that scripts the four skills of that recipe and the harness check's two listings alone, answering any other skill with an `Error:` line and exit 1. The profile's settings set no panel position, so the run's terminal opens in VS Code's default bottom panel.

### Where the GIF and the stills stand

The root `README.md`'s `## Gurita for VS Code` section holds the three stills, each followed by a paragraph on what it shows, and closes on a line sending the reader to `gurita-vscode/README.md` for "a recording of a run"; it holds no GIF. `gurita-vscode/README.md`, the listing page the VSIX carries, holds the same three stills and, under `## See it run`, the GIF, each with an alt text describing what the present capture shows. `.vscodeignore` keeps all four files out of the VSIX, and `npm run package` passes `--baseImagesUrl`, so the packaged README points at the copies on GitHub. `gurita-vscode/BUILDING.md` describes the capture and what each file shows, and the `gurita-vscode/` description in `CLAUDE.md` holds the rule that the GIF is a capture nothing compares with its maker's output.

### Icons and colours of missions and ideas

Every mission carries the same codicon, `rocket`, and every idea `lightbulb` (`src/tints.ts`): on its side-bar row while idle, on its window's tab (drawn only from VS Code 1.108.0, above the 1.107.0 engine floor), and on its runs' terminals; on the row `loading~spin` takes its place while a run goes and `bell-dot` while it waits on you. What tells one mission or idea from another is its colour alone: `src/colours.ts` hands each one of the theme's six ANSI terminal colours, kept in `workspaceState` under `gurita.colours` as two maps from path to colour, and once all six are carried it hands out again the one the fewest carry. A promoted mission takes its idea's colour, told by the handover mark naming the mission's path, and an entry is dropped once its mission or idea no longer stands. The icons are built-in codicons tinted through a `ThemeColor`: the extension holds no icon image per mission or idea, and the tree's other rows already use `library`, `archive`, `pass`, and `warning`, a thinking window's tab `eye`.

### Actions lists and their buttons

A mission's page (`src/webview/page.ts`) lists under **Actions** the recipes that fit the filled step, then **Pause execution**, **New task**, **Ask in mission context**, and **Auto-assign**, then the project's and your own recipes; an idea's page (`src/webview/idea.ts`) lists **Review idea**, **Ask in idea context**, and **Promote to mission**. Each row holds the button, beside it an arrow-only variant dropdown 1.8em wide where the action has variants, and a description to their right. A button shows the action's name and, on a line beneath it, the selected variant's name exactly as the variant is named, with `project` beneath that for a project's variant, so `Review requirements` reads `starting state, review, alternatives, picks` and **New task** reads `fable high`. The stylesheet in `src/pane.ts` gives these buttons padding and no width, so each is as wide as its longer line: the buttons of one list differ in width, and a button's width changes when another variant is selected.

### Action names and recipe names

The six chain recipes carry the name their button shows (`Review requirements`, `Approve picks and review again`, `Derive tasks`, `Derive and complete tasks`, `Complete tasks`, `Finish mission`), while thirteen actions run a recipe named after its skill, mapped in `BUTTON_RECIPES` in `src/recipes.ts`: **New idea** runs `discuss-new-mission-idea`, **New task** `discuss-new-task`, **Ask in mission context** `discuss-in-mission-context`, **Promote to mission** `promote-mission-idea-to-delivery`, an idea question's **Give input** `discuss-mission-idea-open-question-with-input`, and so on. The Settings window's **Variants** section heads each recipe by its recipe name alone, in one alphabetical list, and its filter box matches a recipe's name, a harness's name, and a model, so typing `New idea` matches nothing. The names the actions carry are literals in the webview scripts and `src/startingRows.ts`; nothing maps a recipe name back to its action's name. The **New idea** row's hover text names its recipe, as `Action: discuss-new-mission-idea`, and a page button's hover text shows its variant's lines.

### Variant edits and the per-user store

Every edit under **Variants** is written to `~/.gurita/variants.json` (`src/variantStore.ts`, `src/variantEdits.ts`), the extension its only writer, and never to the shipped file, the project's `gurita_recipes.md`, or your own recipe file. A variant read from one of those three files is never changed in place: a harness, model, or effort pick on one of its lines leaves it untouched and adds a stored variant `custom N` beside it, neither selected nor made the default, a rename writes a stored copy standing in for it, and a delete a record hiding it. **Reset** stands on a stored variant, returning its lines to those of the variant it was made from (its `from`), and on a variant listed as **Deleted**, removing the hiding record; a shipped, project, or own variant carries none. No shipped variant is named `default`, each being named by its model and effort or its steps; `default` remains the name the recipe reader gives a one-block recipe's variant (`ONE_BLOCK_VARIANT`), and a recipe's default is a separate mark, the variant picked with **Make default** or the first listed.

### Opening the Settings window

`gurita.openSettings` (`src/settingsWindow.ts`) opens the one Settings window, or brings it forward. It takes an optional section, of which `discord` alone is accepted (`SettingsSection`); the page is then posted `openSection`, which expands that section and scrolls it into view. Nothing opens the window at a recipe or a variant: the recipes under **Variants** are collapsed by default, each block carrying its recipe name as `data-recipe`, with the collapse states kept in the page's webview state. No mission's or idea's page draws a control leading to Settings.

### Commands, the Command Palette, and menus

`package.json` contributes fourteen commands, and its `commandPalette` menu hides twelve with `when: false`, leaving **Gurita: Refresh Missions** and **Gurita: Open Mission…**, the latter a QuickPick of the live missions that says so in a notification when none is live. Among the hidden are `gurita.newMission`, titled `New idea`, `gurita.openSettings`, titled `Settings`, and `gurita.openIdea`, titled `Open Idea` with no ellipsis; run with no argument, `gurita.openIdea` starts the live read and opens nothing, while the other two do what the row and the gear do. A mission's row (`viewItem == gurita.missionRow`) has a context menu of **Open requirements.md**, **Open TASKS_TODO.md**, **Reveal in Explorer View**, and **Copy Mission Path**; an idea's row carries `gurita.ideaRow` only while the idea is not handed over, and its menu holds **Promote to Mission** and **Choose Promotion Variant** alone. The `editor/title` gear stands on `activeWebviewPanelId == gurita.mission` only, an idea's window being `gurita.idea`. `src/test/missionTree.test.ts` pins that the palette offers exactly those two commands, and `src/test/ideaWindow.test.ts` that the open-idea command is hidden.

### What a window keeps

A mission's page saves, with the webview's `setState`, its mission's path and the question view's positions alone; whether the goal is shown, whether the completed tasks are shown, and the selected pane are held in the page script's memory, so every load of the page hides both and opens on the default pane, which the extension works out from the review commits and the open questions. An idea's page saves its idea's path, the sub tab shown, and its place in both lists, and hides the goal on every load; the Settings page saves each section's and each recipe's collapse state. Webview state lasts through hiding and showing a tab and, through the serializers registered for `gurita.mission`, `gurita.idea`, and `gurita.settings`, through a restart or a window reload; it is gone once a window is closed, so a window opened again starts from the defaults. What outlasts a closed window is kept in `workspaceState` by path: the variant selections, the colours, and the assignment stores. The finished-mission, thinking, and input windows register no serializer.

### An idea's open-question card and the input panel

The card (`src/webview/idea.ts`) shows the question's Short Title, its text, and its samples as plain list items carrying no control, the samples read by `src/ideaDocument.ts` as a list of strings. It carries two buttons side by side, each with its variant dropdown: **Discuss**, running `discuss-mission-idea-open-question` as an interactive session, and **Give input**, which asks in the input panel and runs `discuss-mission-idea-open-question-with-input` headless. The input panel (`askInPanel` in `src/inputPanel.ts`, called from one place in `src/pane.ts`) takes a title and a prompt and opens on an empty textarea: it has no parameter for a starting text, and its page brings back only text typed before its tab was hidden. `discuss-mission-idea-open-question` is one of the five idea recipes in `gurita-vscode/shipped_recipes.md`, listed under **Variants**, counted as five in `USAGE.md`, and named in the tests of the recipes, the runs, and the idea window.

### Tests and documents that follow the extension

`npm test` runs `node:test` over the compiled tests of `src/test/`, the extension host code against a stub of the `vscode` module and the page scripts against a stand-in for the DOM, nothing running inside an editor; the manifest's commands and menus, the pages' draws, the restored windows, the colours, and the variant edits each have tests there. `gurita-vscode/USAGE.md` (4,107 lines) is the full reference and states each behaviour above as it stands, `gurita-vscode/README.md` is the listing page, and `CHANGELOG.md` holds one entry per published version, headed per mission, the latest 1.0.1, the version in `package.json`. Every `npm` command runs under Node 22 through nvm, and CI runs `npm ci`, `npm test`, and `npm run package` there.

### Record and work in flight

No other live mission overlaps this scope. The mission was promoted from `ideas/vs-code-extension-improvements-pack/idea.md`, which stands handed over with no open question and nine entries under Decisions to be made during delivery: Journey recording, Stills, Icon set, Button sizing, Entry naming, Editing in place, Jump to an entry, Palette commands, and Remembered view. Of the missions finished in `gurita-vscode/`, VS Code extension update pack (2026-12-20) delivered the colours, the descriptive shipped variant names with the `(default)` mark, and the decision cards with **Give input**; Idea Support In The VS Code Extension (2026-12-15) the Ideas rows, the idea windows, and their recipes; UI improvements (2026-11-30) the Actions list, the mission row's context menu, and the Settings filter; and Recipe variants and harness settings view (2026-11-23) the variant store and the `custom N` rule. The first three each re-recorded the captures.

## Decisions

### Journey length and size

The GIF of the whole journey runs at most 45 seconds, and the 5 MB bound the capture script `gurita-vscode/scripts/capture_demo.js` refuses a larger file by stays as it is. The length is the working limit, which the stops shown and their pace have to fit, and the size bound is only a guard against an accident.

### Recording window layout

In the recording the terminal is VS Code's own panel moved to the left, through the throwaway profile's `workbench.panel.defaultLocation` setting, in the present 1440 by 900 window. From left to right stand the activity bar, the Gurita side bar at 350 px, the terminal, and the idea's or mission's window. The window is not widened, so the text stays as large as in the present GIF, and the page's narrower form is what a terminal on the left gives in a window of this size.

### Root README section text

In the root `README.md`'s Gurita for VS Code section the three paragraphs stand word for word beside the GIF, each naming its own view or window, and no text of their own is written for the journey the GIF shows, which its alt text alone describes. The closing line stays as the link to `gurita-vscode/README.md` for how to use the extension, its mention of a recording removed.

### Stills on the listing page

All three stills stay on `gurita-vscode/README.md`, each under its section (The side-bar view, A mission page, The Settings window), with the GIF under See it run; they leave the root `README.md` alone. `gurita-vscode/scripts/capture_demo.js` goes on taking them in the GIF's own session and writing the four files together, only when every step succeeded, so they are re-recorded with the journey GIF and their alt texts are brought up to date.

### Icon set

The icons handed out are a fixed, ordered list of some 30 to 50 built-in codicons that each picture a thing and differ in silhouette at 16 px, such as `beaker`, `flame`, `telescope`, `compass`, `squirrel`, `snake`, `robot`, `magnet`, `globe`, `key`, `gift`, `piano`, `coffee`, `game`, `paintcan`, `ruby`, and `plug`, the most distinct first. Left out are the icons the extension already draws with a meaning of their own (`library`, `archive`, `pass`, `warning`, `eye`, `bell-dot`, `loading`), arrows, state marks, and logos, and every codicon the 1.107.0 engine floor lacks. The extension ships no icon file: each icon is drawn through a `ThemeIcon`, as the rocket and the light bulb are, so it takes its colour on the row, the tab, and the terminals.

### Idea versus mission mark

The icon tells which piece of work it is, and the kind is written in text at the one place where nothing else says it: an idea's window is titled with the word in front, such as `Idea: <title>`, while a mission's tab keeps its bare title as the unmarked case. Rows stay told apart by the Ideas group and terminals by the path in their name, both unchanged, so the kept icon is identical through the promotion.

### Icon uniqueness scope

An icon is unique among every live mission and every idea standing under `ideas/` in the project, whether or not its window is open: the set the colours are kept for. An icon is handed out when the extension first reads the mission or idea and is freed once that one no longer stands. An idea handed over as a live mission counts with that mission as one carrier of one icon.

### Shared button width

The buttons under Actions share one constant width set in the stylesheet, in em, large enough for the longest line the shipped recipes draw: the 43-character variant name `starting state, review, alternatives, picks` at 0.85em, wider than the longest action name, so roughly 20em with the padding. Nothing is measured, and no variant pick, filled step, edit, or added recipe changes the width.

### Entry naming

Under Variants in the Settings window each of the thirteen entries whose recipe is named after its skill is headed by its action's name and sorted into the alphabetical list by it, with the recipe name shown in smaller, muted text beside or beneath the heading. The filter box matches both names. The recipe name stays the identifier in the recipe files and in `~/.gurita/variants.json`, and an entry whose recipe already carries its button's name shows that one name.

### Entries edited in place

A harness, model, or effort pick under Variants changes any variant in place, whether shipped, the project's, or your own, and every change is kept in `~/.gurita/variants.json` laid over the variant. None of the three recipe files is written, each file's lines staying beneath the change for a reset to return to, and a pick no longer makes a `custom N` at all.

### Reset button scope

The reset button stands on each variant and returns that variant's lines alone, the variant keeping its name. The recipe's other variants and its picked default are untouched, a variant listed as Deleted keeps its own Reset that shows it again, and a recipe carries no reset.

### Existing custom variants

Every stored `custom N` stays in `~/.gurita/variants.json` and in the lists exactly as any other stored variant: selectable, able to be the default, renamed or deleted by hand, and changed in place by a pick as it already is. Nothing is converted, marked, or removed, and `USAGE.md` states that a pick no longer makes a `custom N` and that those standing are kept until deleted.

### Jump control placement

The jump to an action's entry is a small icon-only control of its own, such as a gear, drawn at all times directly after the variant dropdown in the same group (the `recipe-entry` span), or directly after the button where the action has no dropdown. It is about as narrow as the 1.8em arrow, with a hover text and a screen-reader label naming the action's settings. It is no part of the button itself, so it cannot start a run by a slip and stays usable while a run has the button disabled.

### Jump target

The jump opens the Settings window on the action's recipe under Variants: the recipe is expanded, its expansion saved as a click on its heading saves it, and scrolled into view, every other recipe left as it stood, and no variant marked. A text in the filter box is cleared when it would hide the recipe or any of its variants, and otherwise left.

### Palette commands on nothing

The added commands are always listed in the Command Palette. Open Idea… waits for the live read to settle, as Open Mission… does, then shows an information notification when there is no idea to list and an error notification with the cause when no folder is open or the ideas cannot be read. New idea shows an error notification, before it asks for anything, only when no folder is open; while the ideas cannot be read it runs as usual. The side bar's New idea row runs the same command, so it refuses the same way.

### Open Idea pick list

Open Idea… offers exactly the ideas the side bar's Ideas group shows a row for at that moment, in the same order, each by its title and path, by the one rule the extension already holds for the rows (`ideaHidden` in `src/ideaRows.ts`). An idea handed over to a live mission is left out, except while its promotion's run still goes or has stopped with its terminal open. A handed-over idea whose mark names no live mission is offered, since it keeps its row.

### Handed-over idea menu

Every idea's row carries Open idea.md, Reveal in Explorer View, and Copy Idea Path, a handed-over idea's row included. The two promotion entries and their inline icons stay off a handed-over idea's row, whose menu is therefore these three alone.

### Remembered view lifetime

The goal's and the completed tasks' shown or hidden state and the selected pane are saved by the page itself with the webview's `setState`, beside the mission's path and the question view's positions it saves there already. They hold through hiding and showing the tab and through a restart or a window reload that brings the open window back. A window closed and opened again starts from the defaults: goal hidden, completed tasks hidden, default pane. No new store and no message between page and extension is added for it.

### Windows remembering their view

A mission's window comes back with its goal, its completed tasks, and its selected pane as they were left, and an idea's window with its goal shown or hidden, beside the sub tab and the places in its lists that it already keeps. A finished mission's window stays as it is: it draws its summary and its completed tasks at once, with no goal, no pane, and nothing to show or hide, and it is not reopened after a restart or a window reload.

### Discuss recipe fate

The recipe `discuss-mission-idea-open-question` leaves `gurita-vscode/shipped_recipes.md` and `BUTTON_RECIPES` in the same change as the button, so Variants no longer lists it. Give input's own recipe, `discuss-mission-idea-open-question-with-input`, and the skill both recipes invoke stay as they are. Whatever a user stored under the removed name stays untouched in `~/.gurita/variants.json`, listed nowhere unless a recipe file of the project or the user holds a recipe of that name, and `USAGE.md` says so.

### Icon exhaustion

Once every icon of the set is carried, a late idea or mission is handed the icon the fewest carry, the first of those in the set's order, as `src/colours.ts` does with the six colours. It keeps that icon for as long as it stands, even after an icon frees up. Nothing further is added to tell the sharers apart: the title on the row and on the window's tab does that.

### Icon and colour

Each live mission and each idea keeps a colour handed out by today's rule in `src/colours.ts`: the one of the six theme colours the fewest carry, kept in `workspaceState` by path and passed from an idea to its promoted mission. The icon is handed out beside it by a rule of its own, neither choosing the other, and the colour tints whatever icon stands on the row, the tab, and the terminals.

### Buttons sharing one width

Every button under Actions, on a mission's page and on an idea's page, has the one same width, given by one rule in the stylesheet both pages share. The buttons on the question and decision cards keep sizing to their text.

### Overlong button text

On a button under Actions the action's name and the variant's name each take one line, cut with an ellipsis where longer than the shared width, the whole text standing in the hover above the variant's lines. The project mark moves up to the end of the variant's line, never cut itself, and every button in the list is held at the height of two lines, so a pick changes neither a button's width nor its height.

### Shared action names

Both buttons keep the label Give input, and nothing is added for the shared name. Both entries in the configuration carry Give input alike, and the recipe name each has today, `discuss-mission-idea-open-question-with-input` or `discuss-in-mission-idea-context-on-decision`, is what tells one from the other.

### Reset target

Every entry has a reset, each to its own origin, where the extension proposes no default. A variant of `gurita_recipes.md` or of your own recipe file returns to the lines its file holds now; a duplicate returns to the lines of the variant it was made from, read from the `from` it already records, as that variant now stands, any change made to it in place included.

### Buttons carrying the jump

Every button on a page that runs a recipe carries the jump: those of both Actions lists, Discuss, Answer, and each Answer with this alternative on a mission's question card, and Give input on an idea's question card and decision card. The side bar's rows carry none. Auto-assign carries one as well, opening the Settings window at its values under Auto-assign and guideline runs; Pause execution, which has no entry anywhere in Settings, carries none.

### Remembered pane versus default

The selected pane holds whatever the mission's state becomes, while the page is shown and when it comes back. The default pane decides only for a mission whose pane headers were never clicked.

### Journey stops

The recording shows six stops on one path from end to end: New idea, Promote to mission, Review requirements, Answer with this alternative on one question's card, Derive and complete tasks, and Finish mission. The idea is opened and promoted without being shaped on screen, neither its review nor input on its open questions shown, one mission question is answered by hand, no second review round runs, and one click derives and completes the tasks.

### Journey capture method

The whole journey is recorded in one session with cuts, against the stand-in `claude`. `gurita-vscode/scripts/capture_demo.js` drives one VS Code session on one seeded project through the whole journey and holds the recording between the chosen stretches, as it already does while a still is taken, so waits and unshown steps leave no frames. `scripts/demo_claude.py` scripts every skill a recorded stretch runs, interactive sessions included, and what an unshown step leaves behind is brought about in the same project while the recording is held. No stretch is captured in a session of its own and joined into the GIF.

### Sample button controls

Each sample's button on an idea's open-question card carries the full group Give input has on the same card: the button showing the selected variant's name, the variant dropdown, and the jump to the entry in the configuration. Every sample's dropdown stands on the one selection Give input keeps for the project, so a pick on any sample moves Give input and every other sample with it, and no selection is stored per sample.

### Changed variant after update

A changed variant takes up its recipe file's new lines, with only the picked values laid over them. `~/.gurita/variants.json` keeps only what was picked, per line: the harness with its form, the model, and the effort, each only where picked, a harness pick bringing the model and effort it set. At every read the picks are laid over the lines the file holds now, each pick finding its line by the skill the line runs, and by order where a chain runs one skill twice. New, removed, and reordered steps, changed prompts and flags, and every value not picked come from the file. A pick whose line is gone, or that its line can no longer take, is not laid, the file's own value standing there, with no mark.

## Out of Scope

