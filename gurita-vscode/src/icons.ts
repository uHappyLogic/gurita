// The icon of each live mission and each idea, telling which piece of work it is. An icon is a
// built-in codicon, by its id, so the extension ships no icon file and each is drawn through a
// `ThemeIcon`, tinted as any other. `ICON_SET` is the fixed, ordered list they are handed out from,
// the most distinct first, and an edit of it keeps to this:
//
// - Each pictures a thing and differs from every other in silhouette at 16 px.
// - Left out are the icons the extension draws with a meaning of their own, on a row, a tab, or a
//   command (`library`, `archive`, `pass`, `warning`, `eye`, `bell-dot`, `loading`, `refresh`, `gear`,
//   `versions`, `list-ordered`), `rocket` and `lightbulb`, which a mission and an idea carry while no icon is kept for
//   them (`tints.ts`), and every arrow, state mark, and logo.
// - Each stands in VS Code 1.107.0, the engine floor, whose codicons
//   `src/test/fixtures/codicons-1.107.0.json` lists: an editor lacking one draws nothing in its place.
//
// The icons are handed out, passed to a promoted mission, freed, and kept in the project's
// `workspaceState`, under a key of their own (`ICONS_KEY`), by the rule `keptMarks.ts` states for
// every mark, so an icon is unique among all that stand until every icon of the set is carried. The
// colour (`colours.ts`) is handed out beside it by the same rule run on its own, neither choosing
// the other. This module imports nothing from `vscode`.

import type { WorkspaceStorage } from './assignmentStores';
import { Marks, MarkSet, Standing, ideaMark, keepMarks, keptMarks, missionMark, readMarks, storedMarks } from './keptMarks';

/** The `workspaceState` key the icons are kept under. */
export const ICONS_KEY = 'gurita.icons';

/** The icons handed out, by their codicon ids, in the order they are handed out. */
export const ICON_SET = [
  'flame',
  'beaker',
  'squirrel',
  'piano',
  'key',
  'telescope',
  'coffee',
  'ruby',
  'magnet',
  'snake',
  'globe',
  'plug',
  'gift',
  'robot',
  'paintcan',
  'game',
  'music',
  'heart',
  'home',
  'compass',
  'jersey',
  'cloud',
  'bug',
  'mortar-board',
  'zap',
  'law',
  'map',
  'radio-tower',
  'megaphone',
  'device-camera',
  'briefcase',
  'mic',
  'watch',
  'wand',
  'location',
  'symbol-color',
  'chip',
  'milestone',
  'database',
  'vr',
  'wrench',
  'eraser',
  'attach',
  'keyboard',
] as const;

/** One icon of the set, by its codicon id. */
export type Icon = (typeof ICON_SET)[number];

/** The icons kept: by path, each live mission's and each idea's icon. */
export type Icons = Marks<Icon>;

const ICONS: MarkSet<Icon> = { key: ICONS_KEY, marks: ICON_SET };

/** The icons a stored value holds; anything else in the value is not read. */
export function readIcons(value: unknown): Icons {
  return readMarks(ICONS, value);
}

/** The icons `storage` holds. */
export function storedIcons(storage: WorkspaceStorage): Icons {
  return storedMarks(ICONS, storage);
}

/** The icon of the live mission at `mission`, if one is kept. */
export function missionIcon(icons: Icons, mission: string): Icon | undefined {
  return missionMark(icons, mission);
}

/** The icon of the idea at `idea`, if one is kept. */
export function ideaIcon(icons: Icons, idea: string): Icon | undefined {
  return ideaMark(icons, idea);
}

/** The icons `stored` gives back with every mission and idea of `standing` carrying one, as `keptMarks` states. */
export function keptIcons(stored: Icons, standing: Standing): Icons {
  return keptMarks(ICONS, stored, standing);
}

/** Keeps in `storage` the icons of what stands and gives them back, as `keepMarks` states. */
export function keepIcons(storage: WorkspaceStorage, standing: Standing): Promise<Icons> {
  return keepMarks(ICONS, storage, standing);
}
