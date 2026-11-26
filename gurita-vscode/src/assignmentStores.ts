// The two stores of per-task assignment, kept in the project's `ExtensionContext.workspaceState`
// beside the three maps of remembered variant selections (`selections.ts`), each under a key of its
// own, so they belong to one person's workspace on one machine and survive a reload and a window
// restart: nothing is written for them into the project's tree or into `~/.gurita/variants.json`.
//
// Saved picks (`SAVED_PICKS_KEY`) are the assignments picked by hand, a map from mission path and
// task title to one pick. A pick holds the task's title and brief as they stood, the harness, model,
// and effort picked, the assignment that stood on the task's row when the pick was made with the
// source that gave it, `auto-assign` or `default`, and the moment it was made as an ISO 8601 UTC
// timestamp (`Date.prototype.toISOString`). A second pick on a task replaces the first, and a
// removed pick leaves no trace: its entry goes, and so does its mission's map once it holds none.
//
// Kept auto-assign results (`KEPT_RESULTS_KEY`) are the fourth map: from mission path and task
// title to the harness, model, and effort the assigning run named and the SHA-256 hash, as
// lowercase hex, of the task's brief as it stood (`briefHash`), a later result replacing an earlier.
//
// Neither store holds a guideline version or a reason. A harness is one of the three CLIs, never
// Claude Desktop, and a model and an effort are text that is not empty; whether they are still
// enabled or listed is not this module's to judge. A stored value is read entry by entry: an entry
// not in form, a field beyond its form included, is passed over or dropped and never refused, and a
// write refuses an entry not in form with an `AssignmentStoreError`, so what is written reads back
// whole. Titles and mission paths are kept as own properties whatever text they hold, `__proto__`
// included. This module imports nothing from `vscode`: the extension hands it the stored value, or
// its `workspaceState` as a `WorkspaceStorage`, and stores what it returns.

import { createHash } from 'node:crypto';
import type { Assignment } from './defaultAssignment';
import { isCliHarnessKey } from './harnessCheck';

/** The `workspaceState` key the saved picks are kept under. */
export const SAVED_PICKS_KEY = 'gurita.savedPicks';

/** The `workspaceState` key the kept auto-assign results are kept under. */
export const KEPT_RESULTS_KEY = 'gurita.keptAutoAssignResults';

/** The source of the assignment a pick replaced: a kept auto-assign result, or the default. */
export type ReplacedSource = 'auto-assign' | 'default';

/** The assignment that stood on a task's row when a pick was made, with the source that gave it. */
export interface ReplacedAssignment extends Assignment {
  source: ReplacedSource;
}

/** One saved pick: the task as it stood, the assignment picked, the one it replaced, and when it was made. */
export interface SavedPick extends Assignment {
  title: string;
  brief: string;
  replaced: ReplacedAssignment;
  /** The moment the pick was made, as an ISO 8601 UTC timestamp. */
  pickedAt: string;
}

/** The saved picks: by mission path, each task's pick, by its title. */
export type SavedPicks = Record<string, Record<string, SavedPick>>;

/** One kept auto-assign result: the assignment the assigning run named, and the hash of the brief it was named for. */
export interface KeptResult extends Assignment {
  briefHash: string;
}

/** The kept auto-assign results: by mission path, each task's result, by its title. */
export type KeptResults = Record<string, Record<string, KeptResult>>;

/** The part of `workspaceState` the two stores are read from and written to, as VS Code's `Memento` offers it. */
export interface WorkspaceStorage {
  get(key: string): unknown;
  update(key: string, value: unknown): PromiseLike<void>;
}

/** An entry a write was handed that is not in its store's form. */
export class AssignmentStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssignmentStoreError';
  }
}

const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

/** Sets `key` on `record` as an own property, whatever text the key holds, `__proto__` included. */
function put<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

/** Whether `value` is an ISO 8601 UTC timestamp naming a real moment, as `toISOString` writes one. */
function isUtcTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !UTC_TIMESTAMP.test(value)) {
    return false;
  }
  const moment = new Date(value);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().slice(0, 19) === value.slice(0, 19);
}

/** The harness, model, and effort `value` holds, or undefined when one is not in form. */
function readAssignment(value: Record<string, unknown>): Assignment | undefined {
  if (!isCliHarnessKey(value.harness) || !isFilled(value.model) || !isFilled(value.effort)) {
    return undefined;
  }
  return { harness: value.harness, model: value.model, effort: value.effort };
}

/** The replaced assignment `value` holds, or undefined when it is not in form. */
function readReplaced(value: unknown): ReplacedAssignment | undefined {
  if (!isRecord(value) || (value.source !== 'auto-assign' && value.source !== 'default')) {
    return undefined;
  }
  const assignment = readAssignment(value);
  return assignment === undefined ? undefined : { ...assignment, source: value.source };
}

/** The pick `value` holds for the task titled `title`, its known fields alone, or undefined when it is not in form. */
function readPick(title: string, value: unknown): SavedPick | undefined {
  if (!isRecord(value) || value.title !== title || title === '' || typeof value.brief !== 'string' || !isUtcTimestamp(value.pickedAt)) {
    return undefined;
  }
  const assignment = readAssignment(value);
  const replaced = readReplaced(value.replaced);
  if (assignment === undefined || replaced === undefined) {
    return undefined;
  }
  return { title, brief: value.brief, ...assignment, replaced, pickedAt: value.pickedAt };
}

/** The result `value` holds, its known fields alone, or undefined when it is not in form. */
function readResult(value: unknown): KeptResult | undefined {
  if (!isRecord(value) || typeof value.briefHash !== 'string' || !SHA256_HEX.test(value.briefHash)) {
    return undefined;
  }
  const assignment = readAssignment(value);
  return assignment === undefined ? undefined : { ...assignment, briefHash: value.briefHash };
}

/** The two-level map a stored value holds, every entry `read` gives back kept and every other passed over. */
function readMap<T>(value: unknown, read: (key: string, entry: unknown) => T | undefined): Record<string, Record<string, T>> {
  const map: Record<string, Record<string, T>> = {};
  if (!isRecord(value)) {
    return map;
  }
  for (const [mission, entries] of Object.entries(value)) {
    if (!isRecord(entries)) {
      continue;
    }
    const kept: Record<string, T> = {};
    for (const [key, entry] of Object.entries(entries)) {
      const inForm = read(key, entry);
      if (inForm !== undefined) {
        put(kept, key, inForm);
      }
    }
    if (Object.keys(kept).length > 0) {
      put(map, mission, kept);
    }
  }
  return map;
}

/** `map` with `entry` set under `mission` and `key`, replacing any earlier one, every other entry kept. */
function withEntry<T>(map: Record<string, Record<string, T>>, mission: string, key: string, entry: T): Record<string, Record<string, T>> {
  const next: Record<string, Record<string, T>> = { ...map };
  const entries: Record<string, T> = { ...(own(map, mission) ?? {}) };
  put(entries, key, entry);
  put(next, mission, entries);
  return next;
}

/** `map` with the entry under `mission` and `key` gone, and the mission's map with it once it holds none. */
function withoutEntry<T>(map: Record<string, Record<string, T>>, mission: string, key: string): Record<string, Record<string, T>> {
  const next: Record<string, Record<string, T>> = {};
  for (const [each, entries] of Object.entries(map)) {
    if (each !== mission) {
      put(next, each, entries);
      continue;
    }
    const kept: Record<string, T> = {};
    for (const [other, entry] of Object.entries(entries)) {
      if (other !== key) {
        put(kept, other, entry);
      }
    }
    if (Object.keys(kept).length > 0) {
      put(next, each, kept);
    }
  }
  return next;
}

/** The hash a kept result holds of the brief `brief`: its SHA-256 over UTF-8, as lowercase hex. */
export function briefHash(brief: string): string {
  return createHash('sha256').update(brief, 'utf8').digest('hex');
}

/**
 * The saved pick of `picked` on `task`, as the task's title and brief stand, recording `replaced`,
 * the assignment that stood on its row, and `moment`, the moment the pick is made, as an ISO 8601
 * UTC timestamp.
 */
export function makeSavedPick(task: { title: string; brief: string }, picked: Assignment, replaced: ReplacedAssignment, moment: Date): SavedPick {
  return {
    title: task.title,
    brief: task.brief,
    harness: picked.harness,
    model: picked.model,
    effort: picked.effort,
    replaced: { harness: replaced.harness, model: replaced.model, effort: replaced.effort, source: replaced.source },
    pickedAt: moment.toISOString(),
  };
}

/** The kept result of `named`, the assignment the assigning run named for a task whose brief stands as `brief`. */
export function makeKeptResult(named: Assignment, brief: string): KeptResult {
  return { harness: named.harness, model: named.model, effort: named.effort, briefHash: briefHash(brief) };
}

/**
 * The saved picks a stored value holds: every mission path mapping to an object, and within it every
 * title mapping to a pick in form, holding that same title; anything else in the value is not read.
 */
export function readSavedPicks(value: unknown): SavedPicks {
  return readMap(value, readPick);
}

/** The pick saved for the task titled `title` on the mission at `mission`, if any. */
export function savedPick(picks: SavedPicks, mission: string, title: string): SavedPick | undefined {
  const entries = own(picks, mission);
  return entries === undefined ? undefined : own(entries, title);
}

/** The saved picks with `pick` saved for its task on the mission at `mission`, replacing an earlier one; a pick not in form is refused. */
export function withSavedPick(picks: SavedPicks, mission: string, pick: SavedPick): SavedPicks {
  const read = readPick(pick.title, pick);
  if (read === undefined) {
    throw new AssignmentStoreError(`The pick for "${pick.title}" is not one a saved pick holds.`);
  }
  return withEntry(picks, mission, pick.title, read);
}

/** The saved picks with the pick of the task titled `title` on the mission at `mission` gone, leaving no trace. */
export function withoutSavedPick(picks: SavedPicks, mission: string, title: string): SavedPicks {
  return withoutEntry(picks, mission, title);
}

/**
 * The kept auto-assign results a stored value holds: every mission path mapping to an object, and
 * within it every title mapping to a result in form; anything else in the value is not read.
 */
export function readKeptResults(value: unknown): KeptResults {
  return readMap(value, (_title, entry) => readResult(entry));
}

/** The auto-assign result kept for the task titled `title` on the mission at `mission`, if any. */
export function keptResult(results: KeptResults, mission: string, title: string): KeptResult | undefined {
  const entries = own(results, mission);
  return entries === undefined ? undefined : own(entries, title);
}

/** The kept results with `result` kept for the task titled `title` on the mission at `mission`, replacing an earlier one; a result not in form is refused. */
export function withKeptResult(results: KeptResults, mission: string, title: string, result: KeptResult): KeptResults {
  const read = readResult(result);
  if (read === undefined || title === '') {
    throw new AssignmentStoreError(`The auto-assign result for "${title}" is not one a kept result holds.`);
  }
  return withEntry(results, mission, title, read);
}

/** The kept results with the result of the task titled `title` on the mission at `mission` gone. */
export function withoutKeptResult(results: KeptResults, mission: string, title: string): KeptResults {
  return withoutEntry(results, mission, title);
}

/** The saved picks `storage` holds. */
export function storedSavedPicks(storage: WorkspaceStorage): SavedPicks {
  return readSavedPicks(storage.get(SAVED_PICKS_KEY));
}

/** Saves `pick` in `storage` for its task on the mission at `mission`, replacing an earlier one. */
export async function savePick(storage: WorkspaceStorage, mission: string, pick: SavedPick): Promise<void> {
  await storage.update(SAVED_PICKS_KEY, withSavedPick(storedSavedPicks(storage), mission, pick));
}

/** Deletes from `storage` the pick of the task titled `title` on the mission at `mission`. */
export async function removeSavedPick(storage: WorkspaceStorage, mission: string, title: string): Promise<void> {
  await storage.update(SAVED_PICKS_KEY, withoutSavedPick(storedSavedPicks(storage), mission, title));
}

/** The kept auto-assign results `storage` holds. */
export function storedKeptResults(storage: WorkspaceStorage): KeptResults {
  return readKeptResults(storage.get(KEPT_RESULTS_KEY));
}

/** Keeps `result` in `storage` for the task titled `title` on the mission at `mission`, replacing an earlier one. */
export async function keepResult(storage: WorkspaceStorage, mission: string, title: string, result: KeptResult): Promise<void> {
  await storage.update(KEPT_RESULTS_KEY, withKeptResult(storedKeptResults(storage), mission, title, result));
}

/** Deletes from `storage` the result kept for the task titled `title` on the mission at `mission`. */
export async function removeKeptResult(storage: WorkspaceStorage, mission: string, title: string): Promise<void> {
  await storage.update(KEPT_RESULTS_KEY, withoutKeptResult(storedKeptResults(storage), mission, title));
}
