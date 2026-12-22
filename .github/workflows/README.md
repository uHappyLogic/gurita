## Purpose

This folder holds CI (`drift-gate.yml`), the VS Code extension's publish (`publish-vscode-extension.yml`), and the daily traffic badges (`traffic-badges.yml`).

## Rules

- → `notes/ci-workflows.md` — CI's one job, the pinned actions, and the traffic workflow's copies under each host definition, kept in sync by hand. Read it before changing a workflow.
- → `notes/releases.md` — What the extension's tag starts and how the two releases stay apart. Read it before changing the publish workflow.
- → `notes/host-build.md` — Why CI has no path filter and no matrix. Read it before changing the drift gate's trigger or jobs.
