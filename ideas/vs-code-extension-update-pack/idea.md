# VS Code extension update pack

## Goal

Deliver the pack of updates to Gurita for VS Code (`gurita-vscode/`) described in `ideas/vs-code-extension-update-pack/idea.md`: automatic color coding for each live mission and each idea across its side-bar entry, open terminal entries, and editor window tab so someone working across several open missions and ideas at once can match every terminal and editor tab at a glance; proper descriptive names on every recipe variant, the default variant included, in place of the bare `default` name so each variant states what runs under the hood or tells the story of its multi-step chain; cleanup of mechanical recipe issues, including removing unused duplicate or retired recipes such as `ask-in-mission-context` appearing in Gurita Settings alongside `discuss-in-mission-context`; a `Show thinking` button always shown alongside `Show terminal` on the right side of the running status banner so the thinking window already available for task completions can be opened on the actual running step — such as deriving tasks, approving recommendations, or generating recommendations; hiding ideas already promoted to mission delivery from the side-bar Ideas subsection while keeping it possible to open a promoted idea's document from the mission window; omitting the long list of answered questions printed after applying recommendations to questions finishes, since the status card showing that the run finished and how many questions were answered is enough; blocking the idea window while the `Review idea` recipe is running instead of leaving the window unblocked; replacing the radio-button list in the idea window's `Decisions to be made during delivery` tab with a list of cards where each card carries its own `Give input` button; and ensuring `/gurita:discuss-new-mission-idea` never asks to promote the idea to a mission, together with the further improvements collected in that pack.

## Automatic mission and idea color coding

When several live missions and ideas are open at once in VS Code, three components for each can stand on screen together: its row in the Gurita side-bar view (a mission row or a row under **Ideas**), its open terminal entry in the Terminal panel's list, and its mission or idea window in the editor tab bar. Without color coding, the entries in the open-terminals list and the editor tabs look alike and require reading truncated titles or paths to tell which terminal or window belongs to which mission or idea.

Each live mission and each idea receives a distinct icon or icon-background color across those three components — the side-bar row, the editor tab, and its open terminals. Color coding is purely automatic, with no manual color-picking actions, menus, or settings to configure. Further improvements belong in this same update pack as they are added to this document.

## Descriptive recipe variant names and mechanical recipe cleanup

The bare variant name `default` tells the user nothing about what a recipe's default actually runs under the hood. Each recipe keeps its default variant — still serving and marked as the recipe's default — and every variant, the default variant included, carries a proper descriptive name representing what runs under the hood: for a single-action recipe a name reflecting its execution setup (such as `fable high` on `discuss-new-task` or `interactive claude opus`), and for a multi-step recipe a short title that tells the story of the chain.

Mechanical recipe issues in those categories are cleaned up across the extension as well, including removing unused duplicate or retired recipe entries from Gurita Settings — such as `ask-in-mission-context` appearing alongside `discuss-in-mission-context` while nothing uses it — and fixing mechanical inconsistencies in the recipe definitions and documentation.

## Show thinking on the running banner

While an action is running — for example `Derive tasks`, approving recommendations, or generating recommendations — the status banner shows what is running and for how long, with the **Show terminal** button on its right side. Today the extension offers a thinking button (labelled **See thinking** in the Tasks pane) only for task sessions, leaving no way from the running banner to inspect the model's thinking on the step currently running.

The running banner always carries a **Show thinking** button alongside **Show terminal** on its right side as well. Clicking **Show thinking** opens the thinking window on the actual step currently running, reusing the session-thinking view already provided for task completions so the user can inspect the model's thinking while steps such as deriving tasks, approving recommendations, or generating recommendations run.

## Hiding promoted ideas from the side-bar Ideas list

Today the expandable **Ideas** subsection in the Gurita side-bar view lists every idea in `ideas/`, including ideas already promoted (handed over) to mission delivery. Once an idea has been promoted to a mission, keeping it listed in that expandable **Ideas** subsection clutters the list with ideas that are already in delivery.

The **Ideas** subsection in the side-bar view no longer lists ideas that were promoted to mission delivery, while it remains possible to open that idea's document through the mission window.

## Omitting the answered-questions list after applying recommendations

Today, when the step of applying recommendations to open questions finishes, the mission window prints a long per-question list of what questions were answered beneath the status card, even though the status card itself already says `Finished` and how many questions were answered.

That long list of answered questions is no longer printed when applying recommendations finishes; the status card showing `Finished` and the count of answered questions is kept on its own.

## Blocking the idea window while Review idea is running

Today, while the **Review idea** recipe (`review-mission-idea`) is running on an idea, the idea window is not blocked: its action buttons stay enabled while the run goes, unlike a mission window during a run.

The idea window is blocked while the **Review idea** recipe is running instead of remaining unblocked.

## Cards in the Decisions to be made during delivery tab

Today, the **Decisions to be made during delivery** sub-tab in an idea window renders its entries behind radio buttons, so one entry is selected at a time and only the selected entry carries a **Give input** button.

The **Decisions to be made during delivery** tab no longer uses radio buttons. Instead, it renders the entries as a list of cards, and each card carries its own **Give input** button.

## Never asking to promote an idea in discuss-new-mission-idea

Running `/gurita:discuss-new-mission-idea` never asks whether to promote the idea to a mission.

## Decisions to be made during delivery

This idea captures what improvements belong in the update pack and how they should feel to the user, while leaving technical and visual mechanics to be weighed and decided in the mission.

- **Mission color assignment** How colors are chosen from a palette, assigned automatically across live missions and ideas, and kept stable across refreshes, promotions, or window reloads
- **Component icon rendering** How colored icons or icon-background badges are rendered across terminal list entries, mission and idea editor tabs, and side-bar rows, including running, waiting, and handed-over states and light or dark themes
- **Variant naming mechanics** Exact descriptive names for each shipped single-action and multi-step variant, how unnamed single-block recipes and the zero-line task-run variant are named, and how stored variant records and selections interact with the new names
- **Mechanical recipe cleanup** How unused duplicate or retired recipe entries lingering in Gurita Settings and mechanical inconsistencies across recipe definitions and documentation are cleaned up
- **Step thinking in the running banner** How the runner captures and reports each active step's session and transcript across recipe chains and other runs, how the Show thinking button on the running banner behaves across surfaces, harnesses, and step states (such as before a transcript stands on disk, on steps with no model transcript, or as a multi-step run moves between steps and retries), and how the step's thinking window and existing task thinking labels align
- **Promoted idea listing and access** How handed-over ideas are excluded from the side-bar Ideas list (including empty or unread states and any open idea window or badge state) and how a mission window identifies a promoted idea and exposes opening its document
- **Answered-questions report display** How the mission window's ended-run report omits the per-question list of answered questions while keeping the status card's answered-question count, including whether other ended runs that record answers share the same summary-only report and what git answer history is still read
- **Idea window blocking during runs** How the idea window blocks actions while Review idea runs, including whether every run on an idea disables the window's action buttons in the same way as a mission window, which non-run controls (such as Show terminal, Show thinking, Show goal, Open idea.md, variant dropdowns, sub-tab headers, and question paging) stay enabled, and how focus behaves across run start and end
- **Idea decision cards layout** How the Decisions to be made during delivery tab renders its entries as a list of cards each carrying its own Give input button without radio buttons, including variant-dropdown synchronization across cards, handed-over idea rendering, and webview state, focus, and scroll preservation across redraws and reloads
- **New idea promotion prompt** What changes ensure discuss-new-mission-idea never asks to promote the idea to a mission

## Open questions

Handed over as `gurita-vscode/mission_vs-code-extension-update-pack/`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `gurita-vscode/mission_vs-code-extension-update-pack/requirements.md`, and none is promised.
