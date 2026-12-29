# Building Gurita for VS Code from the checkout

This file covers building, packaging, and installing the extension by hand from a checkout of
the Gurita repository. How to use the installed extension is documented in
[`USAGE.md`](USAGE.md), which [`README.md`](README.md), the file the package carries and the
listings show, links to. This file and `USAGE.md` are kept out of the package.

## Requirements

- VS Code 1.107.0 or later (the manifest declares `engines.vscode` `^1.107.0`), or an editor
  built on VS Code 1.107.0 or later, with its `code` command on `PATH` for the command-line
  install. The floor is set by the global `WebSocket` the Discord bridge is written against:
  VS Code 1.107.0 ships Electron 39.2.3 with Node 22.21.1, as its release record, the
  `cgmanifest.json` of VS Code's `1.107.0` tag, states, and its extension host exposes
  `WebSocket` as a global.
- Node 22 through nvm under `$HOME/.nvm`, to build and package. Node is needed only for the
  build; the installed extension needs no Node install of its own.
- `python3`, 3.9 or later, on `PATH`: the extension runs the bundled missions tool and its own
  runner with it.
- `git`: the project root is the top level of a git work tree.
- `claude` and, for the `agy` lines, `agy`, each with the Gurita plugin installed, on the
  `PATH` of the shell the runner starts.
- macOS or Linux. On Windows only through Remote-WSL, where the extension runs on the Linux side.

## Building and packaging

Every Node command runs under Node 22 through nvm, in a subshell, from the repository root:

```
(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm ci)
(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm run compile)
(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm test)
(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm run test:some -- out/test/colours.test.js)
(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm run package)
```

- `npm ci` installs the pinned build dependencies from `package-lock.json` into
  `node_modules/`: TypeScript, `@types/vscode` 1.107.0 (the typings of the engine floor),
  `@types/node`, and `@vscode/vsce`.
- `npm run compile` compiles the extension host code (`tsconfig.json`, CommonJS) and the
  webview page's script (`tsconfig.webview.json`, with the DOM library) from `src/` into `out/`,
  one emitted file per source file, with no bundler.
- `npm test` compiles, then runs the unit tests of the recipe reader and the stage filter of a
  page's recipe list, the `open_questions.xml` parser, and the `TASKS_TODO.md` heading read,
  among others, with Node's built-in `node:test` over the compiled files under `out/test/`; the
  run path, the mission windows a row's click opens, each posted its own mission's page, the
  failure state, or the notice that its mission is no longer live, the recipe list and the
  fixed-name buttons each page is posted, with the variant selections it remembers, the harness check it runs, with the check script's print stubbed, and
  the harnesses it enables and disables, with their model and effort lists, and the variant
  edits it makes, the line editor's harness, model, and effort picks, each changing its variant in
  place, and the resets of changed, stored, and deleted variants, among them, and the side-bar view's
  mission rows and their redraws and its one starting row with its runs and variant
  QuickPick, against a tree stand-in, the mission windows, the idea windows, and the Settings window restored
  after a reload, the idea windows with their answers, clicks, and notifications, the queue's window and its engine, and the check at activation that leaves everything inert on native Windows,
  are tested against a stub of the `vscode`
  module,
  and the page script against a small stand-in for the DOM. Nothing runs inside an editor.
  The Discord bridge is tested against scripted fakes of Discord's transport inside the test
  process, with no server built: its Gateway client takes its socket factory and its request
  layer its request function as parameters, the global `WebSocket` and `fetch` by default, and
  each test passes fakes instead. A fake socket delivers the Gateway messages the test scripts
  and records what the client sends, and a fake request function returns the HTTP replies the
  test scripts, while `node:test`'s mock timers drive the heartbeat interval and `retry_after`,
  so a withheld heartbeat ACK, Reconnect, Invalid Session and Resume, a 429, and a 403 or 404
  are covered without waiting. The fake request function scripts the forums as it scripts
  anything else: a forum post started with its first message, its tags, and its archive time in
  one request, a post edited, tagged, and removed by its one id, and an archived post refusing an
  edit and a tag until it is reopened. The modules built on the two are tested through the same
  fakes: the setup; the four standing channels, the three forums and the `needs-you` inbox, with
  the overwrites they are created under and the state tags; each live mission's post in
  `active-missions`, its status message edited in place, its tag set as its state changes, and
  the one repair of a post gone whole or left without its first message; each idea's post in
  `development-ideas`, holding the way into a session open on the idea, marked at the handover, and
  removed once its idea is gone; the inbox's one message per open wait, an idea's stopped run's among
  them, posted once and removed once settled; the finished posts, each description in
  one embed; the one keeping that draws these; the rebuild, with what it would remove worked
  out before anything is removed; the project at rest on an earlier layout; and **End session**,
  the one click taken from Discord, a listed user's against an unlisted and a stale one. The mock
  timers also drive the 15 seconds a handed-over task's inbox message is held for its session's
  id, and the rebuild's confirmation is the modal warning of the `vscode` stub, answered by the
  test. No test opens a network connection, and none makes a live pass against Discord.
- `npm run test:some -- <file> …` compiles, then runs only the compiled test files named after
  `--`, each whole.
- `npm run package` runs `vsce package`, which first runs the `vscode:prepublish` script: the
  compile, then `scripts/bundle.js`, the extension's own build step, which copies
  `core/tools/missions.py`, the extension's shipped recipe file, `gurita-vscode/shipped_recipes.md`,
  and the prompts of the extension's own two runs, the one that writes the assignment guideline,
  `gurita-vscode/guideline_prompt.md`, and Auto-assign's, which assigns a mission's tasks,
  `gurita-vscode/assign_prompt.md`, verbatim into a freshly emptied `bundled/` and writes
  `bundled/fixed_lines.tsv` from the plugin's fixed console line file,
  `tests/fixed_console_lines.tsv`, one `kind<TAB>line` row per row of that file, and
  `bundled/plugin_version.txt`, the repository's `VERSION` as one line. Every package therefore
  carries the missions tool, the recipes, the two prompts, the fixed lines, and the plugin
  version of the checkout it was built from.

The runner's own tests are pytest tests under `gurita-vscode/runner_tests/`, collected by the
repository's ordinary pytest runs, run from the repository root:

```
uv run pytest gurita-vscode/runner_tests
```

They run the runner in process or in a fresh interpreter, stub the functions that would start a
model session, and start only `git`, shells, and stand-in scripts. Remote Control is stood in for the same way: the
tests of `--remote-control` put a stand-in `claude` first on `PATH` that records the arguments it
was started with and runs, by `/bin/sh`, the hook commands its `--settings` JSON registers, with
`CLAUDE_CODE_BRIDGE_SESSION_ID` set as a Remote Control session's hooks hold it, and the tests of
ending a session on request run a whole task run on a pseudo-terminal of its own, in a git repository
made for the test, and end the process group of a stand-in `claude` reopened for the person. No session
is opened for Remote Control and no live pass is made against it.

`node_modules/`, `out/`, `bundled/`, and `dist/` are build output, ignored by git; nothing the
build writes is committed.

### Files the build reads from the checkout

- The activity-bar icon, `gurita-vscode/media/activity-bar.svg`, is generated by hand from the
  repository root with `uv run scripts/render_icon.py` and carried in the VSIX; it is never
  edited by hand.
- The demo GIF, `gurita-vscode/media/demo.gif`, and the four screenshots beside it,
  `media/sidebar-view.png` (the side-bar view), `media/mission-page.png` (a mission's page),
  `media/settings-window.png` (the Settings window), and `media/queue-window.png` (the queue's window), are recorded together by
  `scripts/capture_demo.js`, never by hand, and re-recorded by running it again whenever the UI
  they show changes. On macOS with VS Code under `/Applications` and `ffmpeg` on `PATH`, after
  `npm ci`, run it from the repository root:

  ```
  (source "$HOME/.nvm/nvm.sh" && nvm use 22 && node gurita-vscode/scripts/capture_demo.js)
  ```

  It builds and installs the package into a throwaway VS Code profile, its window 1440 by 900 and
  its side bar widened so every row's description shows whole, the run failing when it does not reach
  that width, and its terminal panel moved to the left by the profile's
  `workbench.panel.defaultLocation` setting, so from left to right stand the activity bar, the Gurita
  side bar, the terminal, and the idea's or the mission's window. It seeds a sample project from
  `tests/fixtures/host_project/`, its Pocket Ledger Foundations mission included, with the sample idea
  `scripts/demo_idea.md` committed in it as a reviewed idea, and drives every run against
  `scripts/demo_claude.py`, a stand-in for `claude` placed first on `PATH`, so no model session starts
  and the harness check finds Claude Code's Gurita copy up to date; the stand-in leaves each skill's work
  in the tree and the log under the subject the real skill uses.

  One session on that one project records the whole journey, an idea named Savings Goals carried
  through six stops: **New idea**, **Promote to mission**, **Review requirements**, **Answer with this
  alternative** on one question's card, **Derive and complete tasks**, and **Finish mission**. The
  recording is held between the stretches it shows, so waits and unshown steps leave no frame: ending
  the new idea's conversation, most of the review, the middle of the task run, a finished run's terminal
  closing and its notification being closed, and each still. What each file shows:

  - `media/demo.gif`: the six stops, ending on the finished mission's summary opened from its row under
    **Finished missions**. The script refuses one longer than 45 seconds or larger than 5 MB. Its palette
    is the full 256 colours weighed over whole frames, since a smaller one draws the coloured icons grey.
  - `media/sidebar-view.png`: the side-bar view before the journey starts, with the row of the Pocket
    Ledger Foundations mission and, under **Ideas**, that of the Monthly Budgets idea, each with its own
    icon in its own colour.
  - `media/mission-page.png`: the Savings Goals mission's page after the review, the status area saying
    the run finished, `derive tasks` filled in the diagram, each button under **Actions** with its
    variant's name, its dropdown, and its gear, and the first open question's card with its alternatives and
    pick; the idea's tab stands beside the mission's, both with the one icon and colour the two share.
  - `media/settings-window.png`: the Settings window after the recording, its harness check finished, with
    the finished mission's row in the side bar.
  - `media/queue-window.png`: the queue's canvas, taken last, zoomed out so its ten nodes show whole, in
    three rows: the Pocket Ledger Foundations mission from **Review requirements** to **Finish mission**;
    the Monthly Budgets idea from **Promote to mission** to **Finish mission**, joined behind the
    mission's finish by a line; and a second idea, Recurring Expenses, from
    `scripts/demo_queued_idea.md`, which the script commits only for this still, its **Review idea** followed
    by the condition **Open questions left?** and, on **No**, by its promotion. The palette holds one flow,
    Idea to finish, saved from the Monthly Budgets nodes. The script lays all of it out as a person does,
    with the buttons, the pick lists, and the pointer, and starts the two flows last: the first action of
    the mission and that of Recurring Expenses run, started by the queue, and every other node waits.

  The terminal panel is hidden for the last three stills. The five files are
  written together, only when every step succeeded. The GIF and the stills are kept
  out of the VSIX: `npm run package` passes `--baseImagesUrl`, so the packaged README points at the
  copies on GitHub.
- A change to the shipped recipes is made in `gurita-vscode/shipped_recipes.md`, the file
  `scripts/bundle.js` copies into `bundled/`, a change to the guideline run's prompt in
  `gurita-vscode/guideline_prompt.md`, copied beside it and filled at run time by
  `src/guidelinePrompt.ts`, and a change to Auto-assign's prompt in `gurita-vscode/assign_prompt.md`,
  copied beside it too and filled at run time by `src/assignPrompt.ts`, each module's header naming
  its placeholders. The example entry Auto-assign's prompt gives is one a runner test runs through
  the `assign` command's check. `snippets/GURITA_USAGE.md` holds the same recipes
  for running the chains by hand, with nothing checking one copy against the other.
- The runner can be run by hand from `gurita-vscode/` once a build has written `bundled/`;
  `python3 runner.py --help` lists its `chain` command, its `loop` command, the task run, and
  its `assign` command, auto-assign's check, and their arguments.

## Installing

The package lands at one fixed path, overwritten by every build:

```
gurita-vscode/dist/gurita-vscode.vsix
```

Install it by hand, from the repository root:

```
code --install-extension gurita-vscode/dist/gurita-vscode.vsix
```

The installed extension's id is `BusyMinds.gurita-vscode`. Its version, `0.1.0` at first, is
the extension's own, kept in `gurita-vscode/package.json` independent of the plugin's `VERSION`
and bumped by hand whenever the extension changes. To install a rebuilt package of the same
version over the installed one, add `--force`; to remove it, run
`code --uninstall-extension BusyMinds.gurita-vscode`.
