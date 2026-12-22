## Purpose

This node is for maintainers of `assets/`, the drawings behind the README banner and the VS Code extension's icons. `banner.txt` is the banner drawing and `banner-colors.txt` its colour legend and mask; `banner.svg` is the banner itself, the derived output of `scripts/render_banner.py`, which the root `README.md` shows and the host build copies byte for byte to the root of every host tree beside its README. `icon-centre-arm.txt` is the hand-drawn centre arm of the extension's icons, which `scripts/render_icon.py` reads beside `banner.txt`, taking the banner's first and last arms for the two side arms, to write `gurita-vscode/media/activity-bar.svg` and `gurita-vscode/media/icon.png`. Each render script's module docstring is the reference for the two plain-text formats.

## Rules

- → `notes/drawings.md` — What each render script writes, from which drawings, and the rebuild after a banner change. Read it before editing or renaming a drawing or an output here.

## Commands

- `uv run scripts/render_banner.py` — regenerate `banner.svg` from `banner.txt` and `banner-colors.txt`, then rebuild `hosts/`.
- `uv run scripts/render_icon.py` — regenerate the extension's activity-bar and listing icons from `banner.txt` and `icon-centre-arm.txt`.
