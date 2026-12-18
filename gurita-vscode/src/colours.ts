// The colour of each live mission and each idea, which its side-bar row, its window's tab, its
// sessions' Show thinking windows' tabs, and its runs' terminals are drawn in. A colour is a theme colour id, one of the active theme's six
// chromatic terminal ANSI colours (`COLOUR_PALETTE`), referred to by its id as a `ThemeColor`, so
// the theme in use decides every value: the extension contributes no colour to `package.json`,
// holds no colour value of its own, and none of the six bright counterparts joins the palette.
//
// The colours are kept in the project's `workspaceState` under a key of their own (`COLOURS_KEY`),
// beside the variant selections and the assignment stores, as two maps from path to colour id, one
// for the missions and one for the ideas, so they belong to one machine's workspace and survive a
// reload: nothing is written for them into the project's tree. Each re-read of the session's live
// read hands `keptColours` what stands, and it gives back the colours with every standing mission
// and idea carrying one:
//
// - A stored colour is kept, so it holds through re-reads, reloads, and others coming and going.
// - An entry whose mission or idea no longer stands is dropped, freeing its colour. The ideas'
//   entries are left as they stand while the ideas could not be read, and still count as carriers.
// - A promoted mission, the live one an idea's handover mark names by its path, takes its idea's
//   colour, and the pair counts as one carrier of it.
// - Every other mission or idea first seen is handed the colour the fewest carry, the first of
//   those in palette order: the first colour no one carries while one is free, and once all six
//   are carried a reuse spread so that none is carried by many more than the others. An idea and
//   the promoted mission its mark names, both first seen, share the one colour the mission is handed.
//
// Missions are handed theirs first, in the order `missions.py live` prints them, then the ideas in
// the order of their directories' names. A stored value is read entry by entry, an entry not in
// form passed over. Paths are kept as own properties whatever text they hold, `__proto__`
// included. This module imports nothing from `vscode`: the extension hands it its `workspaceState`
// as a `WorkspaceStorage`, and makes each colour id a `ThemeColor` where it draws one.

import type { WorkspaceStorage } from './assignmentStores';
import type { IdeasRead } from './ideas';
import type { LiveMission } from './live';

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
export interface Colours {
  missions: Record<string, Colour>;
  ideas: Record<string, Colour>;
}

/** One idea as the colours read it: its path, and the mission path its handover mark names, if any. */
export interface ColouredIdea {
  path: string;
  handedOverTo?: string;
}

/**
 * What stands at one re-read: the live missions' paths in the order printed, and the ideas in the
 * order of their directories' names, or undefined while the ideas could not be read.
 */
export interface Standing {
  missions: readonly string[];
  ideas: readonly ColouredIdea[] | undefined;
}

/** What stands at a re-read that read the live missions `live` and the ideas `ideas`. */
export function standingOf(live: readonly LiveMission[], ideas: IdeasRead): Standing {
  return {
    missions: live.map((mission) => mission.path),
    ideas: ideas.state === 'read' ? ideas.ideas.map((idea) => ({ path: idea.path, handedOverTo: idea.document.handover?.mission })) : undefined,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether `value` is a colour of the palette. */
export function isColour(value: unknown): value is Colour {
  return typeof value === 'string' && (COLOUR_PALETTE as readonly string[]).includes(value);
}

function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

/** Sets `key` on `record` as an own property, whatever text the key holds, `__proto__` included. */
function put<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

/** The map from path to colour `value` holds, every entry naming a palette colour kept and every other passed over. */
function readMap(value: unknown): Record<string, Colour> {
  const map: Record<string, Colour> = {};
  if (isRecord(value)) {
    for (const [path, colour] of Object.entries(value)) {
      if (path !== '' && isColour(colour)) {
        put(map, path, colour);
      }
    }
  }
  return map;
}

/** The colours a stored value holds; anything else in the value is not read. */
export function readColours(value: unknown): Colours {
  return isRecord(value) ? { missions: readMap(value.missions), ideas: readMap(value.ideas) } : { missions: {}, ideas: {} };
}

/** The colours `storage` holds. */
export function storedColours(storage: WorkspaceStorage): Colours {
  return readColours(storage.get(COLOURS_KEY));
}

/** The colour of the live mission at `mission`, if one is kept. */
export function missionColour(colours: Colours, mission: string): Colour | undefined {
  return own(colours.missions, mission);
}

/** The colour of the idea at `idea`, if one is kept. */
export function ideaColour(colours: Colours, idea: string): Colour | undefined {
  return own(colours.ideas, idea);
}

/** The colour the fewest of `carried` carry, the first of those in palette order. */
function leastCarried(carried: Map<Colour, number>): Colour {
  let least: Colour = COLOUR_PALETTE[0];
  for (const colour of COLOUR_PALETTE) {
    if ((carried.get(colour) ?? 0) < (carried.get(least) ?? 0)) {
      least = colour;
    }
  }
  return least;
}

/**
 * The colours `stored` gives back with every mission and idea of `standing` carrying one, as the
 * module's header states: a stored colour kept, an entry no longer standing dropped, a promoted
 * mission taking its idea's colour, and every other one first seen handed the colour the fewest
 * carry, the first of those in palette order.
 */
export function keptColours(stored: Colours, standing: Standing): Colours {
  const live = new Set(standing.missions);
  /** The live mission each idea's handover mark names, the first idea naming it taken where several do. */
  const missionOf = new Map<string, string>();
  const paired = new Set<string>();
  for (const idea of standing.ideas ?? []) {
    if (idea.handedOverTo !== undefined && live.has(idea.handedOverTo) && !paired.has(idea.handedOverTo)) {
      missionOf.set(idea.path, idea.handedOverTo);
      paired.add(idea.handedOverTo);
    }
  }
  const ideaOf = new Map([...missionOf].map(([idea, mission]) => [mission, idea]));
  const missions: Record<string, Colour> = {};
  const ideas: Record<string, Colour> = {};
  for (const path of standing.missions) {
    const idea = ideaOf.get(path);
    const colour = (idea === undefined ? undefined : own(stored.ideas, idea)) ?? own(stored.missions, path);
    if (colour !== undefined) {
      put(missions, path, colour);
    }
  }
  const ideaPaths = standing.ideas === undefined ? Object.keys(stored.ideas) : standing.ideas.map((idea) => idea.path);
  for (const path of ideaPaths) {
    const colour = own(stored.ideas, path);
    if (colour !== undefined) {
      put(ideas, path, colour);
    }
  }
  const carried = new Map<Colour, number>();
  const count = (colour: Colour): void => {
    carried.set(colour, (carried.get(colour) ?? 0) + 1);
  };
  Object.values(missions).forEach(count);
  for (const [path, colour] of Object.entries(ideas)) {
    const mission = missionOf.get(path);
    if (mission === undefined || own(missions, mission) !== colour) {
      count(colour);
    }
  }
  for (const path of standing.missions) {
    if (own(missions, path) === undefined) {
      const colour = leastCarried(carried);
      put(missions, path, colour);
      count(colour);
    }
  }
  for (const path of ideaPaths) {
    if (own(ideas, path) !== undefined) {
      continue;
    }
    const mission = missionOf.get(path);
    if (mission !== undefined) {
      put(ideas, path, own(missions, mission) as Colour);
    } else {
      const colour = leastCarried(carried);
      put(ideas, path, colour);
      count(colour);
    }
  }
  return { missions, ideas };
}

/** `colours` as one text, each map's entries in path order, so two keeping the same colours under the same paths read alike. */
function canonical(colours: Colours): string {
  const sorted = (map: Record<string, Colour>): [string, Colour][] => Object.entries(map).sort(([one], [other]) => (one < other ? -1 : one > other ? 1 : 0));
  return JSON.stringify([sorted(colours.missions), sorted(colours.ideas)]);
}

/**
 * Keeps in `storage` the colours of what stands, as `keptColours` gives them back from what it
 * holds, writing only when they differ from what it holds, and gives them back.
 * The update is made before the call returns, so a read of `storage` right after it finds them.
 */
export async function keepColours(storage: WorkspaceStorage, standing: Standing): Promise<Colours> {
  const held = storedColours(storage);
  const kept = keptColours(held, standing);
  if (canonical(held) !== canonical(kept)) {
    await storage.update(COLOURS_KEY, kept);
  }
  return kept;
}
