# Discord structure overhaul

## Goal

Carry out the overhaul drafted in `ideas/discord_structure.md`: the extension's Discord bridge posts the draft's proposed shape in place of today's layout. That shape is an `active-missions` forum with one post per live mission, its first message the status, edited in place and tagged by state; a `needs-you` inbox with one mentioning message per open wait, removed once settled; and a `finished-missions` forum with one post per mission finished from then on. The per-mission channels, stage threads, pins, question cards, the `new-mission` channel, and every action taken from Discord except **End session** on a task handed over are removed with their code and tests. The mission also adds the rebuild started from the Settings window's Discord section, which removes what the bridge has standing and makes the new layout from the live missions alone, posting no mission finished before it. It makes the shipped sessions headless unless a person's input is needed, beginning with the recommendation pass that closes the review chains, in `shipped_recipes.md` and `snippets/GURITA_USAGE.md` alike. It is done when both pytest runs and the extension's tests pass with Discord faked in process and the extension's documents describe the new layout, with no live pass and no count of the old layout's messages. What the draft leaves to the mission is raised as its open questions, and the carried-out draft leaves `ideas/`.

## Relevant starting state

## Decisions

## Out of Scope

