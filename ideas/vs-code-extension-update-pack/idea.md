# VS Code extension update pack

## Goal

Deliver the pack of updates to Gurita for VS Code (`gurita-vscode/`) described in `ideas/vs-code-extension-update-pack/idea.md`, starting with per-mission color coding across a mission's side-bar entry, open terminal entries, and mission window so someone working across several open missions at once can match each terminal and editor tab to its mission at a glance, together with the further extension improvements collected in that pack.

## Per-mission color coding

When several missions are open at once in VS Code — for example six active missions — three components for each mission can stand on screen together: its row in the Gurita side-bar view, its open terminal entry in the Terminal panel's list, and its mission window in the editor tab bar. Without color coding, the entries in the open-terminals list and the editor tabs look alike and require reading truncated titles or paths to tell which terminal or window belongs to which mission. Giving each mission a distinct icon or icon-background color links those components visually so they can be matched at a glance.

## Decisions to be made during delivery

This idea captures what improvements belong in the update pack and how they should feel to the user, while leaving technical and visual mechanics to be weighed and decided in the mission.

- **Mission color assignment** How colors are chosen from a palette, assigned to missions, and kept stable across refreshes or window reloads
- **Component icon rendering** How colored icons or icon-background badges are rendered across terminal list entries, mission editor tabs, and side-bar rows, including running and waiting states and light or dark themes
