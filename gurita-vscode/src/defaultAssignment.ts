// The person's default task assignment: a harness, a model, and an effort each person sets in the
// Settings window, kept per user in the variant store file `~/.gurita/variants.json` as its
// `defaultAssignment` part, beside the `harnesses` part that holds each harness's switch and its
// model and effort lists (`harnessSettings.ts`), so that it holds for every project of that person
// and is read from that file alone, with no model run. The part is one object
// `{ "harness", "model", "effort" }`: `harness` is the key of one of the three CLIs, `claude`,
// `antigravity`, or `codex`, never Claude Desktop, which takes no model or effort, and `model` and
// `effort` are text that is not empty. The three are read and written together, never field by
// field. While the store holds no such part the person has set none, and the default the extension
// ships stands: Claude Code, `opus`, `high` (`SHIPPED_DEFAULT`). A part that is not in this form is
// refused with an error naming the file, every other part of the store read as before.
//
// A pick in the Settings window changes one of the three (`pickedDefault`) and writes the whole
// default: a harness is picked only from the enabled Claude Code, Antigravity, and Codex, the
// default then taking that harness's first listed model and keeping its effort where that
// harness's effort list offers it, otherwise the first listed, as a line switched onto another
// harness does; a model or an effort is picked only from the lists of the default's harness, and
// only while that harness is enabled. This module imports nothing from `vscode`.

import { CLI_HARNESSES, CliHarnessKey, isCliHarnessKey } from './harnessCheck';
import { HarnessLists, HarnessStates } from './harnessSettings';
import { VariantStore, VariantStoreError, readVariantStore, writeVariantStore } from './variantStore';

/** One task assignment: a CLI harness, a model, and an effort. */
export interface Assignment {
  harness: CliHarnessKey;
  model: string;
  effort: string;
}

/** The default task assignment that stands while the person has set none: Claude Code, `opus`, `high`. */
export const SHIPPED_DEFAULT: Readonly<Assignment> = Object.freeze({ harness: 'claude', model: 'opus', effort: 'high' });

/** The default task assignment as read: the one standing, and whether the person set it or the shipped one stands. */
export interface DefaultRead {
  assignment: Assignment;
  set: boolean;
}

/** Which of the default's three values a pick in the Settings window changes. */
export type DefaultPick = 'harness' | 'model' | 'effort';

/** Whether `value` names one of the default's three values. */
export function isDefaultPick(value: unknown): value is DefaultPick {
  return value === 'harness' || value === 'model' || value === 'effort';
}

/** A pick the default cannot take: a harness listing no model or no effort to stand on. */
export class DefaultAssignmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DefaultAssignmentError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The name the Settings window gives the CLI harness `key`. */
function harnessName(key: CliHarnessKey): string {
  return CLI_HARNESSES.find((harness) => harness.key === key)?.name ?? key;
}

/**
 * The default the person set, as `store`, read from `file`, holds it in its `defaultAssignment`
 * part, or undefined when it holds none. A part that is no object, names no CLI harness, or carries
 * a model or an effort that is not text or is empty is refused, naming `file`.
 */
export function storedDefault(store: VariantStore, file: string): Assignment | undefined {
  const part = store.defaultAssignment;
  if (part === undefined) {
    return undefined;
  }
  if (!isRecord(part)) {
    throw new VariantStoreError(`The variant store ${file} holds a "defaultAssignment" part that is not an object.`);
  }
  if (!isCliHarnessKey(part.harness)) {
    throw new VariantStoreError(`The variant store ${file} holds a "defaultAssignment" whose "harness" is not claude, antigravity, or codex.`);
  }
  for (const field of ['model', 'effort'] as const) {
    if (typeof part[field] !== 'string' || part[field] === '') {
      throw new VariantStoreError(`The variant store ${file} holds a "defaultAssignment" whose "${field}" is not text or is empty.`);
    }
  }
  return { harness: part.harness, model: part.model as string, effort: part.effort as string };
}

/** The default standing in `store`, read from `file`: the one the person set, or the shipped one while none is set. */
export function defaultAssignment(store: VariantStore, file: string): DefaultRead {
  const stored = storedDefault(store, file);
  return stored === undefined ? { assignment: { ...SHIPPED_DEFAULT }, set: false } : { assignment: stored, set: true };
}

/**
 * The store with `assignment` set as the person's default, written whole, every other part kept as
 * read. A harness that is not one of the three CLIs, or an empty model or effort, is refused.
 */
export function withDefaultAssignment(store: VariantStore, assignment: Assignment): VariantStore {
  if (!isCliHarnessKey(assignment.harness)) {
    throw new DefaultAssignmentError(`The default task assignment takes Claude Code, Antigravity, or Codex, not ${String(assignment.harness)}.`);
  }
  if (assignment.model === '' || assignment.effort === '') {
    throw new DefaultAssignmentError('The default task assignment takes a model and an effort that are not empty.');
  }
  return { ...store, defaultAssignment: { harness: assignment.harness, model: assignment.model, effort: assignment.effort } };
}

/** The default standing in the variant store file at `file`, read afresh, the shipped one while the person has set none. */
export function readDefaultAssignment(file: string): DefaultRead {
  return defaultAssignment(readVariantStore(file), file);
}

/** Sets `assignment` as the person's default in the variant store file at `file`, read afresh and written whole. */
export function setDefaultAssignment(file: string, assignment: Assignment): void {
  writeVariantStore(file, withDefaultAssignment(readVariantStore(file), assignment));
}

/**
 * The default `current` becomes on a pick of `value` for its `kind` in the Settings window, given
 * each harness's enabled state `states` and each CLI harness's lists `lists`, or undefined when the
 * pick is not one the window offers or changes nothing. A harness is taken only when it is a CLI,
 * enabled, and not the one standing: the default then takes its first listed model and keeps its
 * effort where its effort list offers it, otherwise taking the first listed, and a harness listing
 * no model or no effort is refused with a `DefaultAssignmentError`. A model or an effort is taken
 * only from the list of the default's harness, only while that harness is enabled, and only when it
 * is not the value standing.
 */
export function pickedDefault(current: Assignment, kind: DefaultPick, value: string, states: HarnessStates, lists: HarnessLists): Assignment | undefined {
  if (kind === 'harness') {
    if (!isCliHarnessKey(value) || states[value] !== true || value === current.harness) {
      return undefined;
    }
    const offer = lists[value];
    if (offer.models.length === 0) {
      throw new DefaultAssignmentError(`The ${harnessName(value)} model list offers no model for the default task assignment.`);
    }
    if (offer.efforts.length === 0) {
      throw new DefaultAssignmentError(`The ${harnessName(value)} effort list offers no effort for the default task assignment.`);
    }
    return { harness: value, model: offer.models[0], effort: offer.efforts.includes(current.effort) ? current.effort : offer.efforts[0] };
  }
  if (states[current.harness] !== true) {
    return undefined;
  }
  const offered = kind === 'model' ? lists[current.harness].models : lists[current.harness].efforts;
  if (!offered.includes(value) || value === current[kind]) {
    return undefined;
  }
  return { ...current, [kind]: value };
}
