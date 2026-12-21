// The harness, the model, and the effort each of the three runs the extension owns starts under: the
// run that assigns a mission's tasks (`assign`), the run that writes the assignment guideline
// (`guideline`), and the run that trains the principle store (`training`). No run is a line the person edits: a run's line is composed from these three
// values alone (`composeLine` in `lineValues.ts`). Each run's values are kept per user in the variant store file `~/.gurita/variants.json` as one entry of its
// `runAssignments` part, beside its `defaultAssignment` part, so that they hold for every project of
// that person:
//
//   "runAssignments": { "assign": { "harness", "model", "effort" }, "guideline": { … }, "training": { … } }
//
// An entry is one object of the three, `harness` the key of one of the three CLIs, `claude`,
// `antigravity`, or `codex`, never Claude Desktop, and `model` and `effort` text that is not empty.
// While a run has no entry its three values are unset, and the run runs under the person's default
// task assignment as it stands when the run starts (`defaultAssignment.ts`), or the shipped Claude
// Code, `opus`, `high` while that too is unset: the three are taken together from the one source
// that stands, never field by field, and an entry missing one of them is refused rather than filled
// from the default. Once a run's three values are set, they replace the default for that run alone.
// A run's values are read afresh from the file at every read (`readRunAssignment`), so a run reads
// the default as it stands at its start. A part or an entry not in its form is refused with an
// error naming the file, the other runs' entries and every other part of the store read as before.
//
// A pick in the Settings window changes one of a run's three values and writes all three together
// (`pickedRunAssignment`), starting from the values the run stands on, its own or the default's: a
// harness only among the enabled Claude Code, Antigravity, and Codex, Claude Desktop never taken,
// the run then taking that harness's first listed model and keeping its effort where that harness's
// effort list offers it, otherwise its first listed; a model or an effort only from the lists of the
// harness standing while it is enabled, the other of the two kept where that list holds it,
// otherwise its first listed, as a task's pick is made (`pickedAssignment` in `taskPicks.ts`), so a
// run's values are always picked from the lists. This module imports nothing from `vscode`.

import { Assignment, defaultAssignment } from './defaultAssignment';
import { isCliHarnessKey } from './harnessCheck';
import { HarnessLists, HarnessStates } from './harnessSettings';
import { PickKind, pickedAssignment } from './taskPicks';
import { VariantStore, VariantStoreError, readVariantStore, writeVariantStore } from './variantStore';

/** One of the three runs the extension owns: the run that assigns a mission's tasks, the one that writes the assignment guideline, or the one that trains the principle store. */
export type RunKey = 'assign' | 'guideline' | 'training';

/** The three runs, in the order the Settings window lists them. */
export const RUN_KEYS: readonly RunKey[] = ['assign', 'guideline', 'training'];

/** The name the Settings window gives each run. */
export const RUN_NAMES: Readonly<Record<RunKey, string>> = Object.freeze({ assign: 'Auto-assign', guideline: 'Assignment guideline', training: 'Principle training' });

/** Whether `value` names one of the three runs. */
export function isRunKey(value: unknown): value is RunKey {
  return value === 'assign' || value === 'guideline' || value === 'training';
}

/**
 * Where the values a run stands on come from: its own values the person set, the person's default
 * task assignment, or the default the extension ships, the person having set neither.
 */
export type RunSource = 'run' | 'default' | 'shipped';

/** The values a run stands on as read, with where they come from. */
export interface RunRead {
  assignment: Assignment;
  source: RunSource;
}

/** A run's values that cannot be written: a harness that is not one of the three CLIs, or an empty model or effort. */
export class RunAssignmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RunAssignmentError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The `runAssignments` part `store`, read from `file`, holds, or undefined when it holds none; a part that is no object is refused. */
function runPart(store: VariantStore, file: string): Record<string, unknown> | undefined {
  const part = store.runAssignments;
  if (part === undefined) {
    return undefined;
  }
  if (!isRecord(part)) {
    throw new VariantStoreError(`The variant store ${file} holds a "runAssignments" part that is not an object.`);
  }
  return part;
}

/**
 * The values the person set for the run `run`, as `store`, read from `file`, holds them in its
 * `runAssignments` part, or undefined while they are unset. A part that is no object, and an entry
 * that is no object, names no CLI harness, or carries a model or an effort that is not text or is
 * empty, are refused, naming `file`; an entry is never filled from the default.
 */
export function storedRunAssignment(store: VariantStore, file: string, run: RunKey): Assignment | undefined {
  const part = runPart(store, file);
  if (part === undefined || !Object.prototype.hasOwnProperty.call(part, run)) {
    return undefined;
  }
  const entry = part[run];
  if (!isRecord(entry)) {
    throw new VariantStoreError(`The variant store ${file} holds a "runAssignments" entry "${run}" that is not an object.`);
  }
  if (!isCliHarnessKey(entry.harness)) {
    throw new VariantStoreError(`The variant store ${file} holds a "runAssignments" entry "${run}" whose "harness" is not claude, antigravity, or codex.`);
  }
  for (const field of ['model', 'effort'] as const) {
    if (typeof entry[field] !== 'string' || entry[field] === '') {
      throw new VariantStoreError(`The variant store ${file} holds a "runAssignments" entry "${run}" whose "${field}" is not text or is empty.`);
    }
  }
  return { harness: entry.harness, model: entry.model as string, effort: entry.effort as string };
}

/**
 * The values the run `run` stands on in `store`, read from `file`: its own while the person has
 * set them, otherwise the person's default task assignment as `store` holds it, or the shipped
 * Claude Code, `opus`, `high` while that too is unset, the three always taken together from one of
 * them. The default is read only for a run whose values are unset.
 */
export function runAssignment(store: VariantStore, file: string, run: RunKey): RunRead {
  const own = storedRunAssignment(store, file, run);
  if (own !== undefined) {
    return { assignment: own, source: 'run' };
  }
  const fallback = defaultAssignment(store, file);
  return { assignment: fallback.assignment, source: fallback.set ? 'default' : 'shipped' };
}

/**
 * The store with `assignment` set as the values of the run `run`, the three written together, the
 * other runs' entries and every other part kept as read. A harness that is not one of the three
 * CLIs, or an empty model or effort, is refused, and so is a part that is no object.
 */
export function withRunAssignment(store: VariantStore, file: string, run: RunKey, assignment: Assignment): VariantStore {
  if (!isRunKey(run)) {
    throw new RunAssignmentError(`No run the extension owns is named ${String(run)}.`);
  }
  if (!isCliHarnessKey(assignment.harness)) {
    throw new RunAssignmentError(`The ${RUN_NAMES[run]} run takes Claude Code, Antigravity, or Codex, not ${String(assignment.harness)}.`);
  }
  if (typeof assignment.model !== 'string' || typeof assignment.effort !== 'string' || assignment.model === '' || assignment.effort === '') {
    throw new RunAssignmentError(`The ${RUN_NAMES[run]} run takes a model and an effort that are not empty.`);
  }
  const part = runPart(store, file) ?? {};
  return { ...store, runAssignments: { ...part, [run]: { harness: assignment.harness, model: assignment.model, effort: assignment.effort } } };
}

/**
 * The values the run `run` stands on, read afresh from the variant store file at `file`, as the
 * run reads them when it starts: its own, or the default standing then, or the shipped one.
 */
export function readRunAssignment(file: string, run: RunKey): RunRead {
  return runAssignment(readVariantStore(file), file, run);
}

/** Sets `assignment` as the values of the run `run` in the variant store file at `file`, read afresh and written whole. */
export function setRunAssignment(file: string, run: RunKey, assignment: Assignment): void {
  writeVariantStore(file, withRunAssignment(readVariantStore(file), file, run, assignment));
}

/**
 * The values the run `run` takes on a pick of `value` for its `kind` in the Settings window,
 * starting from `standing`, the values it stands on, its own or the default's, given each harness's
 * enabled state `states` and each CLI harness's lists `lists`, or undefined when the pick is not one
 * the window offers or changes nothing, as `pickedAssignment` makes a task's pick. A harness listing
 * no model or no effort to stand on is refused, naming the run.
 */
export function pickedRunAssignment(standing: Assignment, run: RunKey, kind: PickKind, value: string, states: HarnessStates, lists: HarnessLists): Assignment | undefined {
  return pickedAssignment(standing, kind, value, states, lists, `the ${RUN_NAMES[run]} run`);
}
