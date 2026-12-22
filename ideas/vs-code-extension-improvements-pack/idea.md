# VS Code extension improvements pack

## Goal

Deliver, as one pack, the eleven loosely coupled improvements to Gurita for VS Code described in `ideas/vs-code-extension-improvements-pack/idea.md`. The demo GIF `gurita-vscode/media/demo.gif` is updated to present the whole Gurita journey, from New idea to Finish mission, with the terminal pane positioned to the left, to showcase the actual usage, and it stands in the root `README.md` as well, as the single GIF in place of the images of that file's Gurita for VS Code section. Each idea and each mission is assigned an icon of its own, unique among the ideas and missions currently open and kept when an idea becomes a mission. The buttons under Actions are all of the same width and change their size as little as possible, as when a recipe's preset is changed. Each action's entry in the configuration can be found from the name the action carries in the UI, as New idea's could not be, while the modification protection of the default configuration entry is removed and each entry carries a button that resets it to the default the extension proposes. An action's entry in the configuration is also reached in one click from the action's button on a page. The Command Palette offers New idea, Settings, and Open Idea… beside the commands it offers already. An idea's row carries a context menu with Open idea.md, Reveal in Explorer View, and Copy Idea Path, as a mission's row carries its own. An idea's window carries the Settings gear on its title bar, as a mission's window does. A window comes back as it was left: its goal shown or hidden, its completed tasks shown or hidden, and its selected pane. A sample of an open question carries a button that opens the input panel with that sample as the starting text. And an idea's open question carries Give input alone, the Discuss button next to it dropped.

## The journey GIF

The demo GIF at `gurita-vscode/media/demo.gif` is almost what is wanted, so it is the one to update, and no second GIF is made beside it. Updated, it presents the whole Gurita journey, which starts at New idea and ends at Finish mission. It shows the terminal pane positioned to the left, since that is how the extension is actually used and the GIF is to showcase that usage.

The same GIF is used in the root `README.md` as well: the images of that file's Gurita for VS Code section become this single GIF.

## An icon per idea and per mission

Each idea and each mission has its own unique icon assigned. The uniqueness is maintained over the set of ideas and missions currently open. The icon is stable through the transition from idea to mission: a mission keeps the icon its idea had.

## The Actions buttons

The change in size of the Actions buttons should be minimized, for example when the recipe preset is changed. All the buttons should also be of the same width.

## Finding an action's entry, and the reset to default

An action is called one thing in the UI and its entry in the configuration another: the UI says New idea, and the entry behind it could not be found in the configuration from that name. Each action's entry should be findable from the name the UI gives the action, New idea's as well.

An action's entry is also reached straight from the action: from the action's button on a page, one click jumps to that action's entry in the configuration.

The modification protection is removed from the default configuration entry. In its place stands a new button on each entry, reset to default, so that each entry can be reset to the default the extension proposes.

## The Command Palette

The Command Palette offers New idea, Settings, and Open Idea… as well, beside Refresh Missions and Open Mission…, the two commands it offers already.

## What an idea's row and window carry, as a mission's do

An idea's row has a context menu with Open idea.md, Reveal in Explorer View, and Copy Idea Path, as a mission's row has a menu that opens its files, reveals it, and copies its path.

An idea's window carries the Settings gear on its title bar, as a mission's window does.

## A window comes back as it was left

A window comes back as it was left: the goal shown or hidden, the completed tasks shown or hidden, and the selected pane.

## Taking a sample as input

A sample of an open question carries a button that opens the input panel with that sample as the starting text.

## The buttons on an idea's open question

The Discuss button on an idea's open question, the one next to Give input, is dropped, so that only Give input remains there.

## One pack

The eleven improvements are loosely coupled and are delivered together, as one pack.

## Decisions to be made during delivery

The idea holds what the pack gives the extension's user: the eleven improvements as they are wanted. How each is drawn, built, stored, and recorded is its mission's.

- **Journey recording** How the journey is recorded, which stops between its two ends it shows, how long it runs, and how the window is laid out around the terminal on the left
- **Stills** What becomes of the three stills where the GIF takes their place and where it does not
- **Icon set** Which icons are handed out, what happens once more ideas and missions are open than there are icons, and how the icon sits with the colour and with what tells an idea from a mission
- **Button sizing** Which buttons share the one width, what that width is, and how a name longer than it is shown
- **Entry naming** How an entry in the configuration carries the name its action has in the UI
- **Editing in place** Which entries are changed in place, what a reset returns each one to, and what becomes of the entries the present protection made
- **Jump to an entry** Where the jump stands on an action's button, and what it opens the configuration on
- **Palette commands** What each added command does where it has nothing to act on
- **Remembered view** Which windows come back as they were left, through what, and where that is kept

## Open questions

Handed over as `gurita-vscode/mission_vs-code-extension-improvements-pack/`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `gurita-vscode/mission_vs-code-extension-improvements-pack/requirements.md`, and none is promised.
