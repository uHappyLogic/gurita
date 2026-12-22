# TASKS TODO

## Drop Discuss From The Idea Question Card

Remove the **Discuss** button and its variant dropdown from an idea's open-question card (`gurita-vscode/src/webview/idea.ts`), leaving **Give input** alone there, and take the recipe `discuss-mission-idea-open-question` out of `gurita-vscode/shipped_recipes.md` and `BUTTON_RECIPES` in the same change, so **Variants** no longer lists it, while `discuss-mission-idea-open-question-with-input` and the skill both recipes invoke stay as they are. Whatever a user stored under the removed name stays untouched in `~/.gurita/variants.json`, listed nowhere unless a recipe file of the project or the user holds a recipe of that name, which `gurita-vscode/USAGE.md` says. It is verified by the idea page's, the idea window's, the recipes', and the runs' tests following, with a store holding records under the removed name read without listing them and left as it stood.

---

## Head Variants Entries By Action Name

Under **Variants** in the Settings window, head each entry whose recipe is named after its skill by the name its action carries in the UI (**New idea** for `discuss-new-mission-idea`, **Give input** alike for `discuss-mission-idea-open-question-with-input` and `discuss-in-mission-idea-context-on-decision`, and so on), sort it into the alphabetical list by that name, and show the recipe name in smaller, muted text beside or beneath the heading, an entry whose recipe already carries its button's name showing that one name. The filter box matches both names, so typing `New idea` finds its entry, and the recipe name stays the identifier in the recipe files and in `~/.gurita/variants.json`. It is verified by the Settings window's and its page's tests of the headings, the order, the two **Give input** entries told apart by their recipe names, and the filter matching either name, with `gurita-vscode/USAGE.md` following.

---

## Lay Variant Picks Over Recipe Files

Make a harness, model, or effort pick under **Variants** change any variant in place, whether shipped, the project's, or your own, with no `custom N` made and none of the three recipe files written: `~/.gurita/variants.json` keeps only what was picked, per line (the harness with its form, the model, and the effort, each only where picked, a harness pick bringing the model and effort it set), and at every read the picks are laid over the lines the file holds now, each pick finding its line by the skill the line runs, and by order where a chain runs one skill twice. New, removed, and reordered steps, changed prompts and flags, and every value not picked come from the file, a pick whose line is gone or that its line can no longer take is not laid, the file's own value standing there with no mark, and every stored `custom N` stays in the store and in the lists exactly as any other stored variant, changed in place by a pick as it already is, nothing converted, marked, or removed. It is verified by the variant store's, the variant edits', the recipe reader's, and the Settings tests of a pick on each kind of variant, the picks laid over a recipe file changed afterwards, and a pick that can no longer be laid, with `gurita-vscode/USAGE.md` stating that a pick no longer makes a `custom N` and that those standing are kept until deleted.

---

## Add A Reset To Every Variant

Draw a **Reset** button on each variant under **Variants** that returns that variant's lines alone to its own origin, the variant keeping its name: a shipped variant to the default the extension proposes, a variant of `gurita_recipes.md` or of your own recipe file to the lines its file holds now, and a duplicate to the lines of the variant it was made from, read from the `from` it already records, as that variant now stands, any change made to it in place included. The recipe's other variants and its picked default are untouched, a variant listed as **Deleted** keeps its own **Reset** that shows it again, and a recipe carries no reset. It is verified by the variant edits' and the Settings tests of a reset on a changed shipped, project, and own variant, on a duplicate of a changed variant, and on a deleted one, with `gurita-vscode/USAGE.md` following.

---

## Open Settings On An Action's Entry

Let `gurita.openSettings` open the Settings window on one recipe under **Variants**: the recipe is expanded, its expansion saved as a click on its heading saves it, and scrolled into view, every other recipe left as it stood and no variant marked, and a text in the filter box is cleared when it would hide the recipe or any of its variants, and otherwise left. It also opens the window at the values under **Auto-assign and guideline runs**, the target **Auto-assign**'s jump takes. It is what the jump from a page's button opens, and is verified by the Settings window's and its page's tests of each target on a window not yet open and on one already open, the saved expansion, and the filter cleared and left, with `gurita-vscode/USAGE.md` following.

---

## Give The Actions Buttons One Width

Give every button under **Actions**, on a mission's page and on an idea's page, one constant width set in em by one rule in the stylesheet both pages share (`gurita-vscode/src/pane.ts`), large enough for the 43-character variant name `starting state, review, alternatives, picks` at 0.85em, so roughly 20em with the padding, nothing measured and no variant pick, filled step, edit, or added recipe changing it. The action's name and the variant's name each take one line, cut with an ellipsis where longer than the shared width, the whole text standing in the hover above the variant's lines, the project mark moves up to the end of the variant's line, never cut itself, and every button in the list is held at the height of two lines, while the buttons on the question and decision cards keep sizing to their text. It is verified by the page's, the idea page's, and the stylesheet's tests of the one rule, the two lines, the hover text, and the project mark's place, with `gurita-vscode/USAGE.md` following.

---

## Add The Settings Jump To Mission Pages

On a mission's page, draw a small icon-only control of its own, such as a gear, at all times directly after the variant dropdown in the same `recipe-entry` span, or directly after the button where the action has no dropdown, on every button that runs a recipe: those of the **Actions** list, and **Discuss**, **Answer**, and each **Answer with this alternative** on the question card. It is about as narrow as the 1.8em arrow, carries a hover text and a screen-reader label naming the action's settings, is no part of the button itself, so it cannot start a run by a slip and stays usable while a run has the button disabled, and one click opens the Settings window on the action's recipe under **Variants**, **Auto-assign**'s opening it at its values under **Auto-assign and guideline runs** and **Pause execution**, which has no entry anywhere in Settings, carrying none. It is verified by the page's and the pane's tests of the control on each button, its absence on **Pause execution**, each click's target, and its use during a run, with `gurita-vscode/USAGE.md` following.

---

## Add The Settings Jump To Idea Pages

Draw the same jump control on an idea's page, directly after the variant dropdown of **Review idea**, **Ask in idea context**, and **Promote to mission** in the **Actions** list, of **Give input** on the open-question card, and of **Give input** on each decision card, one click opening the Settings window on that button's recipe under **Variants** and the control staying usable while a run of the idea has the buttons disabled. The side bar's rows carry none. It is verified by the idea page's and the idea window's tests of the control on each button, the recipe each click opens, and its use during a run, with `gurita-vscode/USAGE.md` following.

---

## Start Idea Input From A Sample

Give each sample on an idea's open-question card a button that opens the input panel, as **Give input** does, with that sample as the starting text, `askInPanel` in `gurita-vscode/src/inputPanel.ts` gaining the starting text it has no parameter for today. Each sample's button carries the full group **Give input** has on the same card (the button showing the selected variant's name, the variant dropdown, and the jump to the entry in the configuration), every sample's dropdown standing on the one selection **Give input** keeps for the project, so a pick on any sample moves **Give input** and every other sample with it and no selection is stored per sample. It is verified by the idea page's, the idea window's, and the input page's tests of the sample buttons, the panel opening on the sample's text, the one shared selection, and the run started with the text as edited, with `gurita-vscode/USAGE.md` following.

---

## Keep A Mission Window's View

Have a mission's page save, with the webview's `setState`, whether its goal is shown, whether its completed tasks are shown, and its selected pane, beside the mission's path and the question view's positions it saves there already, so the window comes back as it was left through hiding and showing its tab and through a restart or a window reload, with no new store and no message between page and extension added for it. The selected pane holds whatever the mission's state becomes, while the page is shown and when it comes back, the default pane deciding only for a mission whose pane headers were never clicked, and a window closed and opened again starts from the defaults: goal hidden, completed tasks hidden, default pane. It is verified by the page's and the restore tests of each of the three kept through a re-created page, the kept pane holding against a changed default, and the defaults on a window opened afresh, with `gurita-vscode/USAGE.md` following.

---

## Keep An Idea Window's Goal State

Have an idea's page save whether its goal is shown or hidden with the webview's `setState`, beside the sub tab and the places in its lists that it already keeps, so an idea's window comes back with its goal as it was left through hiding and showing its tab and through a restart or a window reload, and starts with the goal hidden once closed and opened again. A finished mission's window stays as it is. It is verified by the idea page's tests of the goal's state kept through a re-created page and hidden on a window opened afresh, with `gurita-vscode/USAGE.md` following.

---

## Offer New Idea And Settings In Palette

List **Gurita: New idea** and **Gurita: Settings** in the Command Palette at all times, beside **Refresh Missions** and **Open Mission…**, each doing what the side bar's row and the gear do. **New idea** shows an error notification, before it asks for anything, only when no folder is open, and runs as usual while the ideas cannot be read; the side bar's **New idea** row runs the same command, so it refuses the same way. It is verified by the manifest test pinning the palette's commands in `src/test/missionTree.test.ts` following and by tests of the command with no folder open and with the ideas unreadable, with `gurita-vscode/USAGE.md` following.

---

## Add Open Idea To The Palette

Retitle `gurita.openIdea` `Open Idea…` and list it in the Command Palette at all times: run with no argument, it waits for the live read to settle, as **Open Mission…** does, then offers exactly the ideas the side bar's **Ideas** group shows a row for at that moment, in the same order, each by its title and path, by the one rule the extension already holds for the rows (`ideaHidden` in `src/ideaRows.ts`), and opens the picked idea's window. It shows an information notification when there is no idea to list and an error notification with the cause when no folder is open or the ideas cannot be read. It is verified by the manifest tests in `src/test/missionTree.test.ts` and `src/test/ideaWindow.test.ts` following and by tests of the pick list against the rows (an idea handed over to a live mission left out except while its promotion's run still goes or has stopped with its terminal open, a handed-over idea whose mark names no live mission offered) and of each notification, with `gurita-vscode/USAGE.md` following.

---

## Give Every Idea Row A Context Menu

Give every idea's row in the side-bar view a context menu of **Open idea.md**, **Reveal in Explorer View**, and **Copy Idea Path**, as a mission's row carries its own, a handed-over idea's row included, whose menu is these three alone since the two promotion entries and their inline icons stay off it. The three commands stay out of the Command Palette, as the mission row's four are. It is verified by the manifest's and the tree's tests of the three entries on an idea's row and on a handed-over idea's row, the promotion entries on the first alone, and what each command does, with `gurita-vscode/USAGE.md` following.

---

## Put The Settings Gear On Idea Windows

Show the Settings gear on the title bar of an idea's window, as a mission's window does, by having the `editor/title` entry of `gurita.openSettings` in `gurita-vscode/package.json` stand on `activeWebviewPanelId == gurita.idea` as well as on `gurita.mission`. It is verified by the manifest test of the gear standing on both windows and by `gurita-vscode/USAGE.md` stating it.

---

## Assign Each Mission And Idea An Icon

Hand every live mission and every idea standing under `ideas/`, whether or not its window is open, an icon from a fixed, ordered list of some 30 to 50 built-in codicons that each picture a thing and differ in silhouette at 16 px, such as `beaker`, `flame`, `telescope`, `compass`, `squirrel`, `snake`, `robot`, `magnet`, `globe`, `key`, `gift`, `piano`, `coffee`, `game`, `paintcan`, `ruby`, and `plug`, the most distinct first, leaving out the icons the extension already draws with a meaning of their own (`library`, `archive`, `pass`, `warning`, `eye`, `bell-dot`, `loading`), arrows, state marks, logos, and every codicon the 1.107.0 engine floor lacks. The icon is handed out when the extension first reads the mission or idea, by a rule of its own beside the colour's, neither choosing the other, and kept by path as the colours are: unique among all of them, freed once its carrier no longer stands, an idea handed over as a live mission counting with that mission as one carrier of one icon, and, once every icon of the set is carried, a late one handed the icon the fewest carry, the first of those in the set's order, which it keeps for as long as it stands, even after an icon frees up. It is verified by unit tests of the first free pick, the reuse once the set is carried, the icon kept through re-reads, the idea's icon passed to its promoted mission, the freed icon, and the list holding none of the icons left out, with `gurita-vscode/USAGE.md` stating the rule.

---

## Draw Assigned Icons On Rows, Tabs, Terminals

Draw each mission's and each idea's assigned icon in place of the shared `rocket` and `lightbulb` wherever those stand for it, on its side-bar row while idle (`loading~spin` and `bell-dot` still taking its place while a run goes and while it waits on you), on its window's tab, and on its runs' terminals, each through a `ThemeIcon` tinted with its colour, the extension shipping no icon file, so the kept icon is identical through the promotion. It is verified by the tree's, the windows', and the runs' tests reading the assigned icon and its colour at each place for a mission, an idea, and a promoted pair, with `gurita-vscode/USAGE.md` following.

---

## Title Idea Windows With Their Kind

Title an idea's window with the word in front, as `Idea: <title>`, the one place where nothing else says the kind now that the icon tells which piece of work it is, while a mission's tab keeps its bare title as the unmarked case and rows stay told apart by the **Ideas** group and terminals by the path in their name, both unchanged. It is verified by the idea window's tests of the title on a window opened and on one restored, and by `gurita-vscode/USAGE.md` stating it.

---

## Script The Whole Journey In The Stand-In

Extend `gurita-vscode/scripts/demo_claude.py`, the stand-in `claude` the capture runs against, to script every skill the journey's six stops run (**New idea**, **Promote to mission**, **Review requirements**, **Answer with this alternative** on one question's card, **Derive and complete tasks**, and **Finish mission**), interactive sessions included, each leaving in the seeded project what the real skill leaves, committed under the subject the real skill uses, and ending on its fixed console line, any other skill still answered with an `Error:` line and exit 1. It is what lets the whole journey be recorded in one session with no model session started, and is verified by running the stand-in by hand for each stop's lines, in order, on a project seeded as `gurita-vscode/scripts/capture_demo.js` seeds it, and reading from the tree and the log what each real skill would have left: the idea, the promoted mission, its answered question, its derived and completed tasks, and its `Mission-finish:` commit.

---

## Record The Whole Journey GIF

Rework `gurita-vscode/scripts/capture_demo.js` to record the whole journey in one VS Code session on one seeded project, with cuts, against the stand-in `claude`: six stops on one path from end to end (**New idea**, **Promote to mission**, **Review requirements**, **Answer with this alternative** on one question's card, **Derive and complete tasks**, and **Finish mission**), the idea opened and promoted without being shaped on screen, no second review round run, the recording held between the chosen stretches as it already is while a still is taken, what an unshown step leaves behind brought about in the same project while it is held, and no stretch captured in a session of its own and joined into the GIF. The terminal is VS Code's own panel moved to the left through the throwaway profile's `workbench.panel.defaultLocation` setting, in the present 1440 by 900 window, not widened, so from left to right stand the activity bar, the Gurita side bar at 350 px, the terminal, and the idea's or mission's window; the GIF runs at most 45 seconds, the 5 MB bound the script refuses a larger file by stays as it is, and the three stills are taken in the GIF's own session, the four files written together only when every step succeeded. It is verified by the script exiting 0 and writing `media/demo.gif` and the three stills, the GIF's length and size within the two bounds, its frames showing the six stops with the terminal on the left, and the script's header and the recording entry of `gurita-vscode/BUILDING.md` describing what is now recorded and what each file shows.

---

## Show The Journey GIF In Both READMEs

In the root `README.md`'s `## Gurita for VS Code` section, put `gurita-vscode/media/demo.gif` as the single GIF in place of the three stills, its alt text alone describing the journey it shows, the three paragraphs standing word for word beside it, each naming its own view or window, and the closing line staying as the link to `gurita-vscode/README.md` for how to use the extension, its mention of a recording removed. On `gurita-vscode/README.md` all three stills stay, each under its section (The side-bar view, A mission page, The Settings window), with the GIF under See it run, and every alt text there, the GIF's included, and any text of the page describing what this pack changed, such as its naming of **Discuss** beside **Give input**, is brought up to date. It is verified by the root section holding the GIF as its one image with the three paragraphs unchanged, every alt text naming what its re-recorded capture shows, and `npm run package` still building the package with the listing's image links resolved.

---
