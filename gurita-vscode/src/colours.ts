// The colour of each live mission and each idea, which its side-bar row, its window's tab, its
// sessions' Show thinking windows' tabs, and its runs' terminals are drawn in. A colour is a theme colour id, one of the active theme's six
// chromatic terminal ANSI colours (`COLOUR_PALETTE`), referred to by its id as a `ThemeColor`, so
// the theme in use decides every value: the extension contributes no colour to `package.json`,
// holds no colour value of its own, and none of the six bright counterparts joins the palette.
//
// The colours are handed out, passed to a promoted mission, freed, and kept in the project's
// `workspaceState`, under a key of their own (`COLOURS_KEY`), by the rule `keptMarks.ts` states for
// every mark, with the palette as the set. This module imports nothing from `vscode`: the extension
// makes each colour id a `ThemeColor` where it draws one.

import type { WorkspaceStorage } from './assignmentStores';
import { Marks, MarkSet, Standing, ideaMark, keepMarks, keptMarks, missionMark, readMarks, storedMarks } from './keptMarks';

/** The `workspaceState` key the colours are kept under. */
export const COLOURS_KEY = 'gurita.colours';

/** The palette: the theme's six chromatic terminal ANSI colours, by their theme colour ids, in the order they are handed out. */
export const COLOUR_PALETTE = [
  'terminal.ansiRed',
  'terminal.ansiGreen',
  'terminal.ansiYellow',
  'terminal.ansiBlue',
  'terminal.ansiMagenta',
  'terminal.ansiCyan',
] as const;

/** One colour of the palette, by its theme colour id. */
export type Colour = (typeof COLOUR_PALETTE)[number];

/** The colours kept: by path, each live mission's and each idea's colour. */
export type Colours = Marks<Colour>;

const COLOURS: MarkSet<Colour> = { key: COLOURS_KEY, marks: COLOUR_PALETTE };

/** The colours a stored value holds; anything else in the value is not read. */
export function readColours(value: unknown): Colours {
  return readMarks(COLOURS, value);
}

/** The colours `storage` holds. */
export function storedColours(storage: WorkspaceStorage): Colours {
  return storedMarks(COLOURS, storage);
}

/** The colour of the live mission at `mission`, if one is kept. */
export function missionColour(colours: Colours, mission: string): Colour | undefined {
  return missionMark(colours, mission);
}

/** The colour of the idea at `idea`, if one is kept. */
export function ideaColour(colours: Colours, idea: string): Colour | undefined {
  return ideaMark(colours, idea);
}

/** The colours `stored` gives back with every mission and idea of `standing` carrying one, as `keptMarks` states. */
export function keptColours(stored: Colours, standing: Standing): Colours {
  return keptMarks(COLOURS, stored, standing);
}

/** Keeps in `storage` the colours of what stands and gives them back, as `keepMarks` states. */
export function keepColours(storage: WorkspaceStorage, standing: Standing): Promise<Colours> {
  return keepMarks(COLOURS, storage, standing);
}
