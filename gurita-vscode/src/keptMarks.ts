// The keeping of a mark on each live mission and each idea, the one rule the colours (`colours.ts`)
// and the icons (`icons.ts`) are each handed out by, on their own: a mark is one name of a fixed,
// ordered set (`MarkSet`), and neither kind of mark is chosen by the other.
//
// The marks of a set are kept in the project's `workspaceState` under a key of the set's own, beside
// the variant selections and the assignment stores, as two maps from path to mark, one for the
// missions and one for the ideas, so they belong to one machine's workspace and survive a reload:
// nothing is written for them into the project's tree. Each re-read of the session's live read hands
// `keptMarks` what stands, and it gives back the marks with every standing mission and idea carrying
// one:
//
// - A stored mark is kept, so it holds through re-reads, reloads, and others coming and going.
// - An entry whose mission or idea no longer stands is dropped, freeing its mark. The ideas'
//   entries are left as they stand while the ideas could not be read, and still count as carriers.
// - A promoted mission, the live one an idea's handover mark names by its path, takes its idea's
//   mark, and the pair counts as one carrier of it.
// - Every other mission or idea first seen is handed the mark the fewest carry, the first of those
//   in the set's order: the first mark no one carries while one is free, and once all of them are
//   carried a reuse spread so that none is carried by many more than the others. An idea and the
//   promoted mission its handover mark names, both first seen, share the one mark the mission is
//   handed.
//
// Missions are handed theirs first, in the order `missions.py live` prints them, then the ideas in
// the order of their directories' names. A stored value is read entry by entry, an entry not in
// form passed over. Paths are kept as own properties whatever text they hold, `__proto__`
// included. This module imports nothing from `vscode`: the extension hands it its `workspaceState`
// as a `WorkspaceStorage`.

import type { WorkspaceStorage } from './assignmentStores';
import type { IdeasRead } from './ideas';
import type { LiveMission } from './live';

/** One kind of mark: the `workspaceState` key its marks are kept under, and every mark of it in the order they are handed out. */
export interface MarkSet<Mark extends string> {
  key: string;
  marks: readonly Mark[];
}

/** The marks of one set kept: by path, each live mission's and each idea's mark. */
export interface Marks<Mark extends string> {
  missions: Record<string, Mark>;
  ideas: Record<string, Mark>;
}

/** One idea as the marks read it: its path, and the mission path its handover mark names, if any. */
export interface StandingIdea {
  path: string;
  handedOverTo?: string;
}

/**
 * What stands at one re-read: the live missions' paths in the order printed, and the ideas in the
 * order of their directories' names, or undefined while the ideas could not be read.
 */
export interface Standing {
  missions: readonly string[];
  ideas: readonly StandingIdea[] | undefined;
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

function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

/** Sets `key` on `record` as an own property, whatever text the key holds, `__proto__` included. */
function put<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

/** The map from path to mark `value` holds, every entry naming a mark of `set` kept and every other passed over. */
function readMap<Mark extends string>(set: MarkSet<Mark>, value: unknown): Record<string, Mark> {
  const map: Record<string, Mark> = {};
  if (isRecord(value)) {
    for (const [path, mark] of Object.entries(value)) {
      if (path !== '' && (set.marks as readonly unknown[]).includes(mark)) {
        put(map, path, mark as Mark);
      }
    }
  }
  return map;
}

/** The marks of `set` a stored value holds; anything else in the value is not read. */
export function readMarks<Mark extends string>(set: MarkSet<Mark>, value: unknown): Marks<Mark> {
  return isRecord(value) ? { missions: readMap(set, value.missions), ideas: readMap(set, value.ideas) } : { missions: {}, ideas: {} };
}

/** The marks of `set` that `storage` holds. */
export function storedMarks<Mark extends string>(set: MarkSet<Mark>, storage: WorkspaceStorage): Marks<Mark> {
  return readMarks(set, storage.get(set.key));
}

/** The mark of the live mission at `mission`, if one is kept. */
export function missionMark<Mark extends string>(marks: Marks<Mark>, mission: string): Mark | undefined {
  return own(marks.missions, mission);
}

/** The mark of the idea at `idea`, if one is kept. */
export function ideaMark<Mark extends string>(marks: Marks<Mark>, idea: string): Mark | undefined {
  return own(marks.ideas, idea);
}

/** The mark of `set` the fewest of `carried` carry, the first of those in the set's order. */
function leastCarried<Mark extends string>(set: MarkSet<Mark>, carried: Map<Mark, number>): Mark {
  let least = set.marks[0];
  for (const mark of set.marks) {
    if ((carried.get(mark) ?? 0) < (carried.get(least) ?? 0)) {
      least = mark;
    }
  }
  return least;
}

/**
 * The marks of `set` that `stored` gives back with every mission and idea of `standing` carrying
 * one, as the module's header states: a stored mark kept, an entry no longer standing dropped, a
 * promoted mission taking its idea's mark, and every other one first seen handed the mark the
 * fewest carry, the first of those in the set's order.
 */
export function keptMarks<Mark extends string>(set: MarkSet<Mark>, stored: Marks<Mark>, standing: Standing): Marks<Mark> {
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
  const missions: Record<string, Mark> = {};
  const ideas: Record<string, Mark> = {};
  for (const path of standing.missions) {
    const idea = ideaOf.get(path);
    const mark = (idea === undefined ? undefined : own(stored.ideas, idea)) ?? own(stored.missions, path);
    if (mark !== undefined) {
      put(missions, path, mark);
    }
  }
  const ideaPaths = standing.ideas === undefined ? Object.keys(stored.ideas) : standing.ideas.map((idea) => idea.path);
  for (const path of ideaPaths) {
    const mark = own(stored.ideas, path);
    if (mark !== undefined) {
      put(ideas, path, mark);
    }
  }
  const carried = new Map<Mark, number>();
  const count = (mark: Mark): void => {
    carried.set(mark, (carried.get(mark) ?? 0) + 1);
  };
  Object.values(missions).forEach(count);
  for (const [path, mark] of Object.entries(ideas)) {
    const mission = missionOf.get(path);
    if (mission === undefined || own(missions, mission) !== mark) {
      count(mark);
    }
  }
  for (const path of standing.missions) {
    if (own(missions, path) === undefined) {
      const mark = leastCarried(set, carried);
      put(missions, path, mark);
      count(mark);
    }
  }
  for (const path of ideaPaths) {
    if (own(ideas, path) !== undefined) {
      continue;
    }
    const mission = missionOf.get(path);
    if (mission !== undefined) {
      put(ideas, path, own(missions, mission) as Mark);
    } else {
      const mark = leastCarried(set, carried);
      put(ideas, path, mark);
      count(mark);
    }
  }
  return { missions, ideas };
}

/** `marks` as one text, each map's entries in path order, so two keeping the same marks under the same paths read alike. */
function canonical<Mark extends string>(marks: Marks<Mark>): string {
  const sorted = (map: Record<string, Mark>): [string, Mark][] => Object.entries(map).sort(([one], [other]) => (one < other ? -1 : one > other ? 1 : 0));
  return JSON.stringify([sorted(marks.missions), sorted(marks.ideas)]);
}

/**
 * Keeps in `storage` the marks of `set` for what stands, as `keptMarks` gives them back from what it
 * holds, writing only when they differ from what it holds, and gives them back.
 * The update is made before the call returns, so a read of `storage` right after it finds them.
 */
export async function keepMarks<Mark extends string>(set: MarkSet<Mark>, storage: WorkspaceStorage, standing: Standing): Promise<Marks<Mark>> {
  const held = storedMarks(set, storage);
  const kept = keptMarks(set, held, standing);
  if (canonical(held) !== canonical(kept)) {
    await storage.update(set.key, kept);
  }
  return kept;
}
