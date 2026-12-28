// The per-user variant store: a JSON file of the extension's own, `~/.gurita/variants.json`, beside
// the default own recipe file, read with `JSON.parse` and laid over the recipes the Markdown reader
// yields wherever the extension reads recipes. The extension is its only writer and the own recipe
// file stays read-only to it. The file is one object of seven parts, each optional and a missing
// one holding nothing:
//
//   `variants` — the stored variants, in order, each `{ "recipe", "name", "lines" }`, a recipe
//     name, a variant name, and the variant's literal lines as an array of strings, and, for a
//     stored copy, `"copies": { "name", "origin" }` naming the shipped, project, or own variant of
//     the same recipe it stands in for, `origin` being `shipped`, `project`, or `own`, and, for a
//     stored variant made from another variant, a duplicate or a `custom N` a line edit once added,
//     `"from": { "name", "origin" }` naming the variant of the same recipe it was made from,
//     `origin` being `shipped`, `project`, `own`, or `stored`, the variant whose lines, as it now
//     stands, a reset returns it to;
//   `changes` — the shipped, project, and own variants a line edit changed, each `{ "recipe",
//     "name", "origin", "lines" }`, `origin` being `shipped`, `project`, or `own`, and `lines` only
//     what was picked, one record per line picked on: the line's `"skill"`, left out for a line that
//     runs none, and `"nth"`, its order among the lines running that skill, left out for the first,
//     then, each only where picked, `"harness"`, the word its lines open with, `"form"`, `headless`
//     or `interactive`, `"model"`, and `"effort"`, and, where a model or an effort was picked and no
//     harness, `"on"`, the harness it was picked on. They are laid over the lines the variant's
//     file holds at every read (`linePicks.ts`), the variant's text never stored, and a reset of
//     the variant removes its record;
//   `hidden` — the records that hide a variant, each `{ "recipe", "name", "origin" }`, `origin`
//     being `shipped`, `project`, or `own`;
//   `defaults` — each recipe's picked default, `{ "recipe", "name", "origin" }`, `origin` being
//     `shipped`, `project`, `own`, or `stored`;
//   `harnesses` — the part set aside for harness values, kept as read here, each harness's
//     enabled state and the overlay on its model and effort lists read and written in it by
//     `harnessSettings.ts`;
//   `defaultAssignment` — the person's default task assignment, kept as read here, its harness,
//     model, and effort read and written in it by `defaultAssignment.ts`;
//   `runAssignments` — the values of the three runs the extension owns, kept as read here, each
//     run's harness, model, and effort read and written in it by `runAssignments.ts`.
//
// The origin `project` names a variant of the project's recipe file, `gurita_recipes.md` at the
// project root. A missing file holds nothing; a file that is not in this form is refused with an
// error naming it.
// How the records are laid over the recipe list is the recipe reader's (`overlayVariantStore` in
// `recipes.ts`), and the edits the settings view makes are `variantEdits.ts`'s; this module reads
// the file and writes it whole, the harness part, the default task assignment, and the runs'
// values written back as read. It imports nothing from `vscode`.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { HARNESSES, Harness, LineForm } from './lineValues';

/** The default path of the variant store, under the person's home directory beside the default own recipe file. */
export const DEFAULT_VARIANT_STORE_FILE = '~/.gurita/variants.json';

/** Where a variant read from a file comes from: the shipped file, the project's recipe file, or the person's own recipe file. */
export type ReadOrigin = 'shipped' | 'project' | 'own';

/** The origins a variant read from a file may carry, in the order the reader merges them. */
export const READ_ORIGINS: readonly ReadOrigin[] = ['shipped', 'project', 'own'];

/** Where a variant comes from: the shipped file, the project's recipe file, the person's own recipe file, or the variant store. */
export type VariantOrigin = ReadOrigin | 'stored';

/** Every origin a variant may carry. */
const VARIANT_ORIGINS: readonly VariantOrigin[] = [...READ_ORIGINS, 'stored'];

/** A variant of one recipe, named by its variant name and where it comes from. */
export interface VariantRef {
  name: string;
  origin: VariantOrigin;
}

/** A variant read from a file, which a stored copy may stand in for and a hiding record may hide. */
export interface ReadVariantRef {
  name: string;
  origin: ReadOrigin;
}

/** The variant of its own recipe a stored variant was made from. */
export interface SourceRef {
  name: string;
  origin: VariantOrigin;
}

/** One stored variant: a further variant of its recipe, or, carrying `copies`, a stored copy. */
export interface StoredVariant {
  recipe: string;
  name: string;
  lines: string[];
  /** The shipped, project, or own variant this stored copy stands in for, keeping its place. */
  copies?: ReadVariantRef;
  /** The variant this stored variant was made from, whose lines a reset returns it to. */
  from?: SourceRef;
}

/** What was picked on one line of a variant read from a file, each value only where picked. */
export interface LinePick {
  /** The skill the line runs, left out for a line of a known harness that runs none. */
  skill?: string;
  /** The line's order from 1 among the variant's lines running that skill, left out for the first. */
  nth?: number;
  harness?: Harness;
  form?: LineForm;
  model?: string;
  effort?: string;
  /** With no harness picked, the harness the model or the effort was picked on, the one they are laid on alone. */
  on?: Harness;
}

/** One variant of a recipe file a line edit changed: the picks laid over the lines its file holds. */
export interface ChangedVariant {
  recipe: string;
  name: string;
  origin: ReadOrigin;
  lines: LinePick[];
}

/** One record hiding a shipped, project, or own variant of a recipe. */
export interface HiddenVariant {
  recipe: string;
  name: string;
  origin: ReadOrigin;
}

/** One recipe's picked default. */
export interface PickedDefault {
  recipe: string;
  name: string;
  origin: VariantOrigin;
}

/** The variant store as read. */
export interface VariantStore {
  variants: StoredVariant[];
  changes: ChangedVariant[];
  hidden: HiddenVariant[];
  defaults: PickedDefault[];
  /** The part set aside for harness values, kept as read, left out when the file holds none. */
  harnesses?: unknown;
  /** The person's default task assignment, kept as read, left out when the file holds none. */
  defaultAssignment?: unknown;
  /** The values of the two runs the extension owns, kept as read, left out when the file holds none. */
  runAssignments?: unknown;
}

/** A variant store file that is not in its stated form. */
export class VariantStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VariantStoreError';
  }
}

/** The store holding nothing, as a missing file reads. */
export function emptyVariantStore(): VariantStore {
  return { variants: [], changes: [], hidden: [], defaults: [] };
}

/** The path of the variant store, a leading `~` of the default expanded to the home directory `home`. */
export function variantStoreFile(home: string): string {
  return `${home.replace(/\/+$/, '')}/${DEFAULT_VARIANT_STORE_FILE.slice(2)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOrigin(value: unknown, allowed: readonly string[]): boolean {
  return typeof value === 'string' && allowed.includes(value);
}

/** The array a part holds, empty when the part is missing, refused when it is no array. */
function part(store: Record<string, unknown>, key: string, file: string): unknown[] {
  const value = store[key];
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new VariantStoreError(`The variant store ${file} holds a "${key}" part that is not an array.`);
  }
  return value;
}

/** Refuses a record of `key` that is not an object whose `fields` are all strings. */
function stringFields(record: unknown, key: string, index: number, fields: readonly string[], file: string): Record<string, unknown> {
  if (!isRecord(record) || fields.some((field) => typeof record[field] !== 'string')) {
    throw new VariantStoreError(
      `The variant store ${file} holds a record ${index + 1} in "${key}" without ${fields.map((field) => `"${field}"`).join(', ')} as text.`,
    );
  }
  return record;
}

/** Reads one line's picks, `where` naming the record in a refusal. */
function linePick(raw: unknown, where: string): LinePick {
  const refuse = (cause: string): VariantStoreError => new VariantStoreError(`${where} ${cause}`);
  if (!isRecord(raw)) {
    throw refuse('that is not an object.');
  }
  const pick: LinePick = {};
  for (const field of ['skill', 'model', 'effort'] as const) {
    const value = raw[field];
    if (value !== undefined) {
      if (typeof value !== 'string' || value === '') {
        throw refuse(`whose "${field}" is not text.`);
      }
      pick[field] = value;
    }
  }
  if (raw.nth !== undefined) {
    if (typeof raw.nth !== 'number' || !Number.isInteger(raw.nth) || raw.nth < 1) {
      throw refuse('whose "nth" is not a whole number from 1.');
    }
    pick.nth = raw.nth;
  }
  for (const field of ['harness', 'on'] as const) {
    const value = raw[field];
    if (value !== undefined) {
      if (!isOrigin(value, HARNESSES)) {
        throw refuse(`whose "${field}" is not ${HARNESSES.join(', ')}.`);
      }
      pick[field] = value as Harness;
    }
  }
  if (raw.form !== undefined) {
    if (raw.form !== 'headless' && raw.form !== 'interactive') {
      throw refuse('whose "form" is not headless or interactive.');
    }
    pick.form = raw.form;
  }
  return pick;
}

/** Reads a variant store file's text, `file` naming it in a refusal. */
export function parseVariantStore(text: string, file: string): VariantStore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new VariantStoreError(`The variant store ${file} is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isRecord(parsed)) {
    throw new VariantStoreError(`The variant store ${file} does not hold one JSON object.`);
  }
  const store = emptyVariantStore();
  part(parsed, 'variants', file).forEach((raw, index) => {
    const record = stringFields(raw, 'variants', index, ['recipe', 'name'], file);
    const lines = record.lines;
    if (!Array.isArray(lines) || lines.some((line) => typeof line !== 'string')) {
      throw new VariantStoreError(`The variant store ${file} holds a record ${index + 1} in "variants" whose "lines" is not an array of text.`);
    }
    const stored: StoredVariant = { recipe: record.recipe as string, name: record.name as string, lines: [...(lines as string[])] };
    if (record.copies !== undefined) {
      const copies = record.copies;
      if (!isRecord(copies) || typeof copies.name !== 'string' || !isOrigin(copies.origin, READ_ORIGINS)) {
        throw new VariantStoreError(
          `The variant store ${file} holds a record ${index + 1} in "variants" whose "copies" does not name a shipped, project, or own variant.`,
        );
      }
      stored.copies = { name: copies.name, origin: copies.origin as ReadOrigin };
    }
    if (record.from !== undefined) {
      const from = record.from;
      if (!isRecord(from) || typeof from.name !== 'string' || !isOrigin(from.origin, VARIANT_ORIGINS)) {
        throw new VariantStoreError(
          `The variant store ${file} holds a record ${index + 1} in "variants" whose "from" does not name a shipped, project, own, or stored variant.`,
        );
      }
      stored.from = { name: from.name, origin: from.origin as VariantOrigin };
    }
    store.variants.push(stored);
  });
  part(parsed, 'changes', file).forEach((raw, index) => {
    const record = stringFields(raw, 'changes', index, ['recipe', 'name'], file);
    const where = `The variant store ${file} holds a record ${index + 1} in "changes"`;
    if (!isOrigin(record.origin, READ_ORIGINS)) {
      throw new VariantStoreError(`${where} whose "origin" is not shipped, project, or own.`);
    }
    if (!Array.isArray(record.lines)) {
      throw new VariantStoreError(`${where} whose "lines" is not an array.`);
    }
    store.changes.push({
      recipe: record.recipe as string,
      name: record.name as string,
      origin: record.origin as ReadOrigin,
      lines: record.lines.map((line, at) => linePick(line, `${where} with a line ${at + 1}`)),
    });
  });
  part(parsed, 'hidden', file).forEach((raw, index) => {
    const record = stringFields(raw, 'hidden', index, ['recipe', 'name'], file);
    if (!isOrigin(record.origin, READ_ORIGINS)) {
      throw new VariantStoreError(`The variant store ${file} holds a record ${index + 1} in "hidden" whose "origin" is not shipped, project, or own.`);
    }
    store.hidden.push({ recipe: record.recipe as string, name: record.name as string, origin: record.origin as ReadOrigin });
  });
  part(parsed, 'defaults', file).forEach((raw, index) => {
    const record = stringFields(raw, 'defaults', index, ['recipe', 'name'], file);
    if (!isOrigin(record.origin, VARIANT_ORIGINS)) {
      throw new VariantStoreError(`The variant store ${file} holds a record ${index + 1} in "defaults" whose "origin" is not shipped, project, own, or stored.`);
    }
    store.defaults.push({ recipe: record.recipe as string, name: record.name as string, origin: record.origin as VariantOrigin });
  });
  if (parsed.harnesses !== undefined) {
    store.harnesses = parsed.harnesses;
  }
  if (parsed.defaultAssignment !== undefined) {
    store.defaultAssignment = parsed.defaultAssignment;
  }
  if (parsed.runAssignments !== undefined) {
    store.runAssignments = parsed.runAssignments;
  }
  return store;
}

/** Reads the variant store file at `file`. A missing file holds nothing; any other read failure throws. */
export function readVariantStore(file: string): VariantStore {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return emptyVariantStore();
    }
    throw error;
  }
  return parseVariantStore(text, file);
}

/**
 * The store's text as written: one JSON object of its parts, the changed variants, the harness part,
 * the default task assignment, and the runs' values only when it holds them.
 */
export function serializeVariantStore(store: VariantStore): string {
  const written: Record<string, unknown> = {
    variants: store.variants.map((each) => ({
      recipe: each.recipe,
      name: each.name,
      lines: [...each.lines],
      ...(each.copies === undefined ? {} : { copies: { name: each.copies.name, origin: each.copies.origin } }),
      ...(each.from === undefined ? {} : { from: { name: each.from.name, origin: each.from.origin } }),
    })),
    ...(store.changes.length === 0
      ? {}
      : { changes: store.changes.map((each) => ({ recipe: each.recipe, name: each.name, origin: each.origin, lines: each.lines.map((line) => ({ ...line })) })) }),
    hidden: store.hidden.map((each) => ({ recipe: each.recipe, name: each.name, origin: each.origin })),
    defaults: store.defaults.map((each) => ({ recipe: each.recipe, name: each.name, origin: each.origin })),
  };
  if (store.harnesses !== undefined) {
    written.harnesses = store.harnesses;
  }
  if (store.defaultAssignment !== undefined) {
    written.defaultAssignment = store.defaultAssignment;
  }
  if (store.runAssignments !== undefined) {
    written.runAssignments = store.runAssignments;
  }
  return `${JSON.stringify(written, null, 2)}\n`;
}

/**
 * Writes `text` to `file` as all it holds, creating its directory when missing: the text goes to a
 * temporary file beside it, renamed into place, so a reader never sees a half-written file.
 */
export function writeWhole(file: string, text: string): void {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const temporary = path.join(dir, `.${path.basename(file)}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(temporary, text);
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

/** Writes the whole store to `file`, creating its directory when missing. */
export function writeVariantStore(file: string, store: VariantStore): void {
  writeWhole(file, serializeVariantStore(store));
}
