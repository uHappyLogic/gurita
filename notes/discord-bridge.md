# The extension's Discord bridge

This document owns what a change to the bridge, `gurita-vscode/src/discord*.ts`, and to its part in `gurita-vscode/runner.py` must keep. The bridge, set up and rebuilt per project in Settings, keeps a forum post per live mission and per idea, an inbox message per open wait, and a post per mission finished since, and takes only **End session** from listed users.

- **A project not connected runs as before the bridge.** Only a connected project's runs get `--progress-file` or `--remote-control`; no stored line holds `--remote-control`, the page reads neither report, and the bridge keeps nothing in the tree. Reason: the bridge is optional. Retired forms: a variant carrying `--remote-control`.
- **A changed Discord layout raises `LAYOUT_NUMBER`.** Reason: it alone rests each project until its rebuild. Retired forms: converting a layout.
- **Tests fake Discord and Remote Control in process.** The bridge's script its socket and requests under mock timers, the runner's put a `claude` on `PATH`; none opens a connection. Reason: CI runs offline. Retired forms: a fake Discord server; a live pass.
