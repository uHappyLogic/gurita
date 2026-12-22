// The edits the settings view makes, each a function that reads the per-user variant store file
// afresh, applies one edit to it, and writes the whole store back (`writeVariantStore`); the
// extension is the store's only writer, and no edit reads or writes the person's own recipe file or
// the shipped one. Each edit but the reset of a deleted variant, which reads the store alone, is
// given the recipe list the three Markdown files yield before the store is laid over it
// (`readRecipes` with no store file), lays the store over it as the reader does, and names its
// variant as that list shows it, by its name, where it comes from, and, for a stored copy, the
// variant it stands in for.
//
// Changing the harness, model, or effort of a line changes its variant in place, the variant keeping
// its name, its place, and any pick of it as the default, and never writes a recipe file: for a
// shipped, project, or own variant the store keeps only what was picked, laid at every read over the
// lines its file holds then (`linePicks.ts`), and a stored variant's line is changed in the store, a
// `custom N` an earlier version added for such a pick included, no pick adding one any more. Renaming
// a shipped or own variant writes a stored copy that stands in for it, holding its lines as they
// stand, the picks laid over them leaving the store, and keeps its place in the
// recipe's order, and deleting it drops its picks and writes a record hiding it, which the reset of a deleted variant
// (`resetVariant`) removes, the variant showing again as its file holds it. A stored variant is
// renamed or removed in the store itself, and deleting a stored copy removes it and hides the
// variant it stood in for, so the deleted variant stays gone until it is reset. A duplicate is a
// further stored variant, listed after the recipe's others. Every stored variant remembers the
// variant it was made from (`from`, a stored copy the variant it stands in for). The reset of a
// listed variant (`resetVariantLines`) returns its lines alone to its own origin, its name, its
// place, and any pick of it as the default kept: a shipped, project, or own variant's to those its
// file holds now, the picks laid over them leaving the store, a stored copy's to those the file of
// the variant it stands in for holds, and a duplicate's to those of the variant it was made from as
// that variant now stands, its picks included. A picked default is stored as the variant it names, a
// stored copy's pick as the variant the copy stands in for; renaming the picked default carries the
// pick to the new name, and only deleting the picked default drops the pick, the recipe then
// falling back to its first listed variant. An edit that cannot be made is refused with a
// `VariantEditError`, nothing written. The list the settings view draws its variant edits from is
// `settingsRecipes`'s: every recipe, each with its listed variants, its default marked, each
// stored one with the variant a reset returns its lines to, and the variants a hiding record hides, and
// each variant's lines with the line editor each one gets (`lineEditor`), each given its place in
// its variant (`linePlace`): only a `claude` or `agy` line carrying both `--model` and `--effort`
// gets model and effort controls, and a `codex` line carrying `-m` its model control and, when it
// also carries the override `-c model_reasoning_effort=<level>`, its effort control, every other
// line shown as its text, read-only; one of these lines, headless or interactive, a Codex one
// opening `codex exec` or a bare `codex '$gurita:…'`, gets a harness control picking between
// Claude Code, Antigravity, and Codex, Claude Desktop after them on the last line of a variant,
// headless or interactive, the one line of a one-line variant included, in a window Claude
// Desktop is offered in, a local macOS one, and any other Codex line keeps its harness. The
// control picks a harness together with its form (`LineEditor.form` and `forms`): a variant's last
// line, the one line of a one-line variant included, is offered each of the three CLIs headless
// and interactive, and every earlier line the three headless alone. A harness pick
// (`replaceLineHarness`) rewrites the line onto the picked harness as `rewriteHarness` in
// `lineValues.ts` does, with that harness's lists as the settings view offers them, then into the
// picked form as `rewriteForm` does, an interactive form refused on a line that is not its
// variant's last, and stores the changed line as a model or effort pick is stored. Each line is also posted
// with the row it is drawn as (`lineRow`): a line of a known harness whose first command runs a
// `gurita:` skill is drawn as the skill's name, marked interactive when the line is not headless,
// with its harness beside it, and every other line keeps its text, and with what the settings
// view's filter box matches it by (`lineMatch`): the harness of a line of a known harness and the
// model it carries, whether or not the line gets an editor. This module imports nothing from
// `vscode`.

import { CLI_HARNESSES, CliHarnessKey, DESKTOP_HARNESS, HARNESSES, Harness as CheckedHarness } from './harnessCheck';
import {
  HarnessOffer,
  LineForm,
  LineValues,
  SwitchableHarness,
  harnessChoices,
  readForm,
  readLine,
  readSkill,
  replaceEffort,
  replaceModel,
  rewriteForm,
  rewriteHarness,
} from './lineValues';
import { LineEdit, layPicks, withPick } from './linePicks';
import {
  Recipe,
  Variant,
  buttonAction,
  defaultVariant,
  isHeadless,
  overlayVariantStore,
  pickedVariant,
  sameCopies,
  variantOrigin,
} from './recipes';
import {
  ReadOrigin,
  ReadVariantRef,
  SourceRef,
  StoredVariant,
  VariantOrigin,
  VariantRef,
  VariantStore,
  readVariantStore,
  writeVariantStore,
} from './variantStore';

/** A variant as the recipe list shows it: its name, where it comes from, and, for a stored copy, the variant it stands in for. */
export interface VariantTarget {
  name: string;
  origin: VariantOrigin;
  copies?: ReadVariantRef;
}

/** An edit of the variant store that cannot be made, nothing written. */
export class VariantEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VariantEditError';
  }
}

/** The target naming a listed variant. */
export function variantTarget(variant: Variant): VariantTarget {
  return {
    name: variant.name,
    origin: variantOrigin(variant),
    ...(variant.copies === undefined ? {} : { copies: { ...variant.copies } }),
  };
}

/** The variant a stored variant was made from: its `from`, or for a stored copy the variant it stands in for. */
export function variantSource(variant: { from?: SourceRef; copies?: ReadVariantRef }): SourceRef | undefined {
  if (variant.from !== undefined) {
    return { ...variant.from };
  }
  return variant.copies === undefined ? undefined : { ...variant.copies };
}

/** The `from` a variant made from the listed variant `variant` records. */
function sourceRef(variant: Variant): SourceRef {
  return { name: variant.name, origin: variantOrigin(variant) };
}

/** What a reset returns a stored variant's lines to: the variant they are read from, by the name it now carries, and its lines. */
interface ResetSource {
  source: SourceRef;
  lines: string[];
}

/**
 * What a reset returns the lines of the stored variant `variant` of the recipe `recipe` to,
 * undefined when it remembers no variant it was made from or that variant is no longer held. A
 * stored copy returns to the lines the file of the variant it stands in for holds. A duplicate
 * returns to the lines of the variant it was made from as that variant now stands: a stored one's as
 * the store holds them, and a shipped, project, or own one's with the picks laid over them, or, once
 * a rename gave it a stored copy, that copy's, named by its new name; a deleted one's are its file's.
 */
function resetSource(
  base: readonly Recipe[],
  store: VariantStore,
  recipe: string,
  variant: { from?: SourceRef; copies?: ReadVariantRef },
): ResetSource | undefined {
  const source = variantSource(variant);
  if (source === undefined) {
    return undefined;
  }
  if (source.origin === 'stored') {
    const found = store.variants.find((each) => each.recipe === recipe && each.name === source.name);
    return found === undefined ? undefined : { source, lines: [...found.lines] };
  }
  const ref: ReadVariantRef = { name: source.name, origin: source.origin };
  const lines = fileLines(base, recipe, ref);
  if (lines === undefined) {
    return undefined;
  }
  if (variant.copies !== undefined) {
    return { source, lines };
  }
  const copy = store.variants.find((each) => each.recipe === recipe && each.copies !== undefined && sameCopies(each.copies, ref));
  if (copy !== undefined) {
    return { source: { name: copy.name, origin: 'stored' }, lines: [...copy.lines] };
  }
  const change = store.changes.find((each) => each.recipe === recipe && each.name === ref.name && each.origin === ref.origin);
  return { source, lines: change === undefined ? lines : layPicks(lines, change.lines) };
}

/** The lines the shipped, project, or own variant `ref` of the recipe `recipe` has in its file, or undefined when no file holds it. */
function fileLines(base: readonly Recipe[], recipe: string, ref: SourceRef): string[] | undefined {
  const found = base.find((each) => each.name === recipe)?.variants.find((each) => each.name === ref.name && variantOrigin(each) === ref.origin);
  return found === undefined ? undefined : [...found.lines];
}

/**
 * The shipped and own variants of each recipe that a stored copy or a hiding record stands for in
 * `store`, each named once in the store's order: the variants a reset shows again.
 */
export function resettableVariants(store: VariantStore, recipe: string): ReadVariantRef[] {
  const found: ReadVariantRef[] = [];
  const add = (ref: ReadVariantRef): void => {
    if (!found.some((each) => each.name === ref.name && each.origin === ref.origin)) {
      found.push({ name: ref.name, origin: ref.origin });
    }
  };
  for (const each of store.variants) {
    if (each.recipe === recipe && each.copies !== undefined) {
      add(each.copies);
    }
  }
  for (const each of store.hidden) {
    if (each.recipe === recipe) {
      add(each);
    }
  }
  return found;
}

/**
 * The line editor one line of a variant gets in the settings view: the key of the harness whose
 * lists its dropdowns offer, the model the line carries, and the effort it carries, left out for a
 * Codex line written without the effort override, which gets its model control alone, and the
 * keys of the harnesses its harness control picks between, its own among them, left out for a line
 * that gets no harness control. A line whose harness control picks a form too also carries its own
 * form and the forms the control offers on each of the three CLIs, Claude Desktop being offered
 * interactive alone; a line whose control picks a harness alone, keeping its form, carries neither.
 */
export interface LineEditor {
  harness: CliHarnessKey;
  model: string;
  effort?: string;
  harnesses?: CheckedHarness['key'][];
  /** The line's own form, `headless` or `interactive`, where its harness control picks a form too. */
  form?: LineForm;
  /** The forms its harness control offers on each CLI: both on a variant's last line, `headless` alone on an earlier one. */
  forms?: LineForm[];
}

/**
 * Where a line stands in its variant, for the forms its harness control offers: `last`, the
 * variant's last line, the one line of a one-line variant included, offered both forms, and
 * `earlier`, any line before it, offered the headless form alone.
 */
export type LinePlace = 'last' | 'earlier';

/**
 * The line editor `line` gets: model and effort controls for a `claude` or `agy` line carrying
 * both `--model` and `--effort`, a model control for a `codex` line carrying `-m` and an effort
 * control beside it when the line also carries `-c model_reasoning_effort=<level>`, and none,
 * the line shown as its text, read-only, for every other line, a line of a known harness without
 * both flags included. Its harness control picks between the harnesses `harnessChoices` gives the
 * line: Claude Code, Antigravity, and Codex for a headless or interactive line, and none for a
 * Codex line neither opening `codex exec` nor a bare `codex '$gurita:…'`. Claude Desktop is offered
 * after them only when `desktop` is set, the line being the last line of a variant, headless or
 * interactive, the one line of a one-line variant included (`linePlace` giving `last`), and
 * `rewriteHarness` rewrites the line onto it, so no earlier line of a chain is offered it. When
 * `place` is given and the line is in one of its harness's two forms (`readForm`), the control
 * picks the form too: the editor carries the line's form and the forms offered, both on the `last`
 * line and `headless` alone on an `earlier` one; with no `place`, or for a line in neither form, it
 * picks a harness alone.
 */
export function lineEditor(line: string, desktop = false, place?: LinePlace): LineEditor | undefined {
  const read = readLine(line);
  if (read === undefined || read.model === undefined) {
    return undefined;
  }
  const harness = CLI_HARNESSES.find((each) => each.cli === read.harness)?.key;
  if (harness === undefined) {
    return undefined;
  }
  if (read.harness !== 'codex' && read.effort === undefined) {
    return undefined;
  }
  const editor: LineEditor = read.effort === undefined ? { harness, model: read.model } : { harness, model: read.model, effort: read.effort };
  const choices = harnessChoices(line);
  if (choices !== undefined) {
    const toDesktop = desktop && desktopRewritable(line);
    editor.harnesses = HARNESSES.filter(
      (each) => (choices as readonly string[]).includes(each.cli) || (toDesktop && each.key === DESKTOP_HARNESS.key),
    ).map((each) => each.key);
    const form = place === undefined ? undefined : readForm(line);
    if (form !== undefined) {
      editor.form = form;
      editor.forms = place === 'last' ? ['headless', 'interactive'] : ['headless'];
    }
  }
  return editor;
}

/** Whether `rewriteHarness` rewrites `line` onto Claude Desktop, which reads no model or effort offer. */
function desktopRewritable(line: string): boolean {
  return rewriteHarness(line, 'claude-desktop', { models: [], efforts: [] }) !== undefined;
}

/**
 * The row one line is drawn as in the settings view when it runs a `gurita:` skill on a known
 * harness: the skill's name, whether the line is interactive rather than headless, and the key of
 * the harness it runs on.
 */
export interface LineRow {
  skill: string;
  interactive: boolean;
  harness: CheckedHarness['key'];
}

/**
 * The row `line` is drawn as: for a `claude`, `agy`, or `codex` line whose first command runs a
 * `gurita:` skill, the skill's name, whether the line is interactive, as a line carrying the
 * `# interactive` mark is, and its harness; undefined for every other line, a shell step and a
 * command the extension does not know included, which is drawn as its text.
 */
export function lineRow(line: string): LineRow | undefined {
  const read = readLine(line);
  const skill = readSkill(line);
  if (read === undefined || skill === undefined) {
    return undefined;
  }
  const harness = HARNESSES.find((each) => each.cli === read.harness)?.key;
  if (harness === undefined) {
    return undefined;
  }
  return { skill, interactive: !isHeadless(line), harness };
}

/**
 * What the settings view's filter box matches one line by: the key of the harness it runs on and
 * the model it carries, where it carries one.
 */
export interface LineMatch {
  harness: CheckedHarness['key'];
  model?: string;
}

/**
 * What the filter box matches `line` by: for a line of a known harness, Claude Desktop included,
 * its harness and the model it carries, read as `readLine` reads them, whether or not the line gets
 * a line editor; undefined for every other line, a shell step and a command the extension does not
 * know included, which no harness or model matches.
 */
export function lineMatch(line: string): LineMatch | undefined {
  const read = readLine(line);
  if (read === undefined) {
    return undefined;
  }
  const harness = HARNESSES.find((each) => each.cli === read.harness)?.key;
  if (harness === undefined) {
    return undefined;
  }
  return read.model === undefined ? { harness } : { harness, model: read.model };
}

/** One variant as the settings view lists it, with what it may be reset to. */
export interface SettingsVariant extends VariantTarget {
  /** The variant's lines as written. */
  lines: string[];
  /** The line editor each of its lines gets, in the lines' order, null for a line shown read-only. */
  editors: (LineEditor | null)[];
  /** The row each of its lines is drawn as, in the lines' order, null for a line drawn as its text. */
  rows: (LineRow | null)[];
  /** What the filter box matches each of its lines by, in the lines' order, null for a line of no known harness. */
  matches: (LineMatch | null)[];
  /** Whether it is its recipe's default, picked or, while no pick stands, its first listed variant. */
  isDefault: boolean;
  /**
   * For a stored variant, the variant whose lines its reset returns it to, by the name that variant
   * now carries, left out when none is held; a variant of a recipe file, always reset to its file's
   * lines, carries none.
   */
  from?: SourceRef;
}

/** One recipe as the settings view lists it: its variants in order and the variants a hiding record hides. */
export interface SettingsRecipe {
  name: string;
  /** For a recipe named after its skill, the name its action carries in the UI, which heads its entry; left out for every other. */
  action?: string;
  group: Recipe['group'];
  /** Whether one of the buttons outside the chains runs it by its fixed name, its default the variant the button runs. */
  fixed: boolean;
  /** Its listed variants, in the recipe's order, the store laid over them. */
  variants: SettingsVariant[];
  /** The shipped and own variants a hiding record hides and no stored copy stands in for, each a reset shows again. */
  hidden: ReadVariantRef[];
}

/**
 * The recipes the settings view lists, out of `base`, the list the three Markdown files yield, with
 * the store `store`, read from `file`, laid over it: every recipe in the merged order, none for a
 * retired name only the store holds, each with its listed variants, its default marked, each stored one
 * with the variant it was made from while that variant's lines can still be read, and the variants
 * hidden by a record. A line's harness control picks a form too, given its place in the variant
 * (`lineEditor`), the last line both forms and every earlier line the headless one alone.
 * A recipe every variant of which is hidden stays listed, so its variants can be reset, and no
 * recipe is left out for its stage or for a disabled harness. `fixed` names the recipes
 * the fixed-name buttons run, each listed with the name its action carries (`buttonAction`). `desktopOffered` is whether Claude Desktop is offered in the window
 * (`desktopOffered` in `harnessCheck.ts`): where it is not, no line editor offers it, a line
 * already opening with `claude-desktop` staying listed as its text.
 */
export function settingsRecipes(
  base: readonly Recipe[],
  store: VariantStore,
  file: string,
  fixed: readonly string[],
  desktopOffered = true,
): SettingsRecipe[] {
  const overlaid = overlayVariantStore(base, store, file);
  return base.map(({ name, group }) => {
    const recipe = overlaid.find((each) => each.name === name);
    const variants = settingsVariants(base, store, name, recipe, recipe?.variants ?? [], desktopOffered);
    const action = fixed.includes(name) ? buttonAction(name) : undefined;
    return { name, ...(action === undefined ? {} : { action }), group, fixed: fixed.includes(name), variants, hidden: hiddenVariants(store, name, variants) };
  });
}

/**
 * The variants `variants` of the overlaid recipe `recipe`, named `name`, as the settings view lists
 * them: each with its lines, their editors and rows, whether it is the recipe's default, and, for a
 * stored one, the variant it was made from while that variant's lines can still be read, Claude
 * Desktop offered by no line editor unless `desktopOffered` is set, and a form offered beside each
 * harness by the line's place in its variant (`linePlace`).
 */
function settingsVariants(
  base: readonly Recipe[],
  store: VariantStore,
  name: string,
  recipe: Recipe | undefined,
  variants: readonly Variant[],
  desktopOffered = true,
): SettingsVariant[] {
  const standing = recipe === undefined ? undefined : defaultVariant(recipe);
  return variants.map((variant): SettingsVariant => {
    const source = variant.stored ? resetSource(base, store, name, variant)?.source : undefined;
    return {
      ...variantTarget(variant),
      lines: [...variant.lines],
      editors: variant.lines.map((line, index) => lineEditor(line, desktopOffered && linePlace(variant, index) === 'last', linePlace(variant, index)) ?? null),
      rows: variant.lines.map((line) => lineRow(line) ?? null),
      matches: variant.lines.map((line) => lineMatch(line) ?? null),
      isDefault: variant === standing,
      ...(source === undefined ? {} : { from: source }),
    };
  });
}

/**
 * The place line `index` of `variant` stands in, for the forms its harness control offers: `last`
 * for the variant's last line and `earlier` for every line before it.
 */
export function linePlace(variant: Variant, index: number): LinePlace {
  return index === variant.lines.length - 1 ? 'last' : 'earlier';
}

/** The shipped and own variants of the recipe `name` a hiding record hides and no listed stored copy stands in for. */
function hiddenVariants(store: VariantStore, name: string, variants: readonly SettingsVariant[]): ReadVariantRef[] {
  return resettableVariants(store, name).filter(
    (ref) => !variants.some((variant) => variant.copies !== undefined && sameCopies(variant.copies, ref)),
  );
}

/** The store and the recipe list it gives, read afresh, with the one recipe an edit names. */
interface Edited {
  store: VariantStore;
  recipe: Recipe;
}

function load(storeFile: string, base: readonly Recipe[], recipeName: string): Edited {
  const store = readVariantStore(storeFile);
  const recipe = overlayVariantStore(base, store, storeFile).find((each) => each.name === recipeName);
  if (recipe === undefined) {
    throw new VariantEditError(`No action recipe is named ${recipeName}.`);
  }
  return { store, recipe };
}

function describe(target: VariantTarget): string {
  return `${target.origin} variant ${target.name}`;
}

/** The listed variant `target` names in the recipe, refused when it lists none. */
function find(recipe: Recipe, target: VariantTarget): Variant {
  const found = recipe.variants.find(
    (each) => each.name === target.name && variantOrigin(each) === target.origin && sameCopies(each.copies, target.copies),
  );
  if (found === undefined) {
    throw new VariantEditError(`The action recipe ${recipe.name} lists no ${describe(target)}.`);
  }
  return found;
}

/** The stored record a stored variant of the recipe was read from: the first of its name standing in for the same variant. */
function record(store: VariantStore, recipe: string, variant: Variant): StoredVariant {
  const found = store.variants.find((each) => each.recipe === recipe && each.name === variant.name && sameCopies(each.copies, variant.copies));
  if (found === undefined) {
    throw new VariantEditError(`The variant store holds no stored variant ${variant.name} of the action recipe ${recipe}.`);
  }
  return found;
}

/** Whether a stored record is one the variant was read from, or a repeat the reader leaves unread. */
function isRecordOf(each: StoredVariant, recipe: string, variant: Variant): boolean {
  return each.recipe === recipe && each.name === variant.name && sameCopies(each.copies, variant.copies);
}

/** The pick naming a variant: a stored copy is picked as the variant it stands in for. */
function pickRef(variant: Variant): VariantRef {
  return variant.copies !== undefined ? { ...variant.copies } : { name: variant.name, origin: variantOrigin(variant) };
}

function setPick(store: VariantStore, recipe: string, pick: VariantRef | undefined): void {
  store.defaults = store.defaults.filter((each) => each.recipe !== recipe);
  if (pick !== undefined) {
    store.defaults.push({ recipe, name: pick.name, origin: pick.origin });
  }
}

/** Refuses a new variant name that is empty or that another listed variant of the recipe carries. */
function checkName(recipe: Recipe, name: string, except?: Variant): void {
  if (name.trim() === '') {
    throw new VariantEditError(`A variant of the action recipe ${recipe.name} needs a name.`);
  }
  if (recipe.variants.some((each) => each !== except && each.name === name)) {
    throw new VariantEditError(`The action recipe ${recipe.name} already has a variant named ${name}.`);
  }
}

/**
 * Duplicates the variant `target` under `name`, as a further stored variant listed after the
 * recipe's others, remembering `target` as the variant it was made from.
 */
export function duplicateVariant(storeFile: string, base: readonly Recipe[], recipeName: string, target: VariantTarget, name: string): void {
  const { store, recipe } = load(storeFile, base, recipeName);
  const source = find(recipe, target);
  checkName(recipe, name);
  store.variants.push({ recipe: recipe.name, name, lines: [...source.lines], from: sourceRef(source) });
  writeVariantStore(storeFile, store);
}

/**
 * Renames the variant `target` to `name`: a stored variant is renamed in the store, and a shipped
 * or own one gets a stored copy of that name standing in for it, holding its lines as they stand,
 * the picks laid over them included and no longer kept apart. A pick of the renamed variant
 * goes with it to the new name, and so does every stored variant of the recipe made from a renamed
 * stored one. Renaming a variant to the name it has writes nothing.
 */
export function renameVariant(storeFile: string, base: readonly Recipe[], recipeName: string, target: VariantTarget, name: string): void {
  const { store, recipe } = load(storeFile, base, recipeName);
  const variant = find(recipe, target);
  if (name === variant.name) {
    return;
  }
  checkName(recipe, name, variant);
  const picked = pickedVariant(recipe) === variant;
  let renamed: Variant;
  if (variant.stored) {
    const stored = record(store, recipe.name, variant);
    store.variants = store.variants.filter((each) => each === stored || !isRecordOf(each, recipe.name, variant));
    for (const each of store.variants) {
      if (each.from !== undefined && each.from.origin === 'stored' && each.from.name === variant.name && each.recipe === recipe.name) {
        each.from.name = name;
      }
    }
    stored.name = name;
    renamed = { ...variant, name };
  } else {
    const copies: ReadVariantRef = { name: variant.name, origin: variantOrigin(variant) as ReadOrigin };
    store.variants.push({ recipe: recipe.name, name, lines: [...variant.lines], copies });
    dropChange(store, recipe.name, copies);
    renamed = { ...variant, name, stored: true, copies };
  }
  if (picked) {
    setPick(store, recipe.name, pickRef(renamed));
  }
  writeVariantStore(storeFile, store);
}

/**
 * Deletes the variant `target`: a stored variant leaves the store, a stored copy also hiding the
 * variant it stood in for, and a shipped or own variant gets a record hiding it, any picks laid over
 * its lines dropped, so a reset shows it again as its file holds it. Deleting the
 * picked default drops the pick, the recipe falling back to its first listed variant.
 */
export function deleteVariant(storeFile: string, base: readonly Recipe[], recipeName: string, target: VariantTarget): void {
  const { store, recipe } = load(storeFile, base, recipeName);
  const variant = find(recipe, target);
  const picked = pickedVariant(recipe) === variant;
  if (variant.stored) {
    store.variants = store.variants.filter((each) => !isRecordOf(each, recipe.name, variant));
  }
  const hide: ReadVariantRef | undefined = variant.stored
    ? variant.copies
    : { name: variant.name, origin: variantOrigin(variant) as ReadOrigin };
  if (hide !== undefined) {
    dropChange(store, recipe.name, hide);
  }
  if (hide !== undefined && !store.hidden.some((each) => each.recipe === recipe.name && each.name === hide.name && each.origin === hide.origin)) {
    store.hidden.push({ recipe: recipe.name, name: hide.name, origin: hide.origin });
  }
  if (picked) {
    setPick(store, recipe.name, undefined);
  }
  writeVariantStore(storeFile, store);
}

/**
 * Stores the pick `edit`, made on line `index` of the listed variant `variant` of `recipe`, the line
 * reading `changed` with it: a stored variant's line is changed in the store; for a shipped,
 * project, or own variant the pick alone is kept, among those laid over the lines its file holds
 * (`withPick`), the file never written. Either way the variant keeps its name and its place.
 */
function storePick(store: VariantStore, base: readonly Recipe[], recipe: Recipe, variant: Variant, index: number, changed: string, edit: LineEdit): void {
  if (variant.stored) {
    record(store, recipe.name, variant).lines[index] = changed;
    return;
  }
  const origin = variantOrigin(variant) as ReadOrigin;
  const lines = fileLines(base, recipe.name, { name: variant.name, origin });
  if (lines === undefined) {
    throw new VariantEditError(`The ${describe(variantTarget(variant))} of the action recipe ${recipe.name} is in no recipe file.`);
  }
  let change = store.changes.find((each) => each.recipe === recipe.name && each.name === variant.name && each.origin === origin);
  if (change === undefined) {
    change = { recipe: recipe.name, name: variant.name, origin, lines: [] };
    store.changes.push(change);
  }
  change.lines = withPick(lines, change.lines, index, edit);
}

/** Drops the picks laid over the variant `ref` of the recipe `recipe`, which its file's lines then stand without. */
function dropChange(store: VariantStore, recipe: string, ref: ReadVariantRef): void {
  store.changes = store.changes.filter((each) => !(each.recipe === recipe && each.name === ref.name && each.origin === ref.origin));
}

/**
 * Replaces the model or the effort that line `index` of the variant `target` carries with `value`,
 * never inserting text into a line, the variant changed in place as `storePick` states. A line that
 * carries no such value, or an empty value, is refused; a value the line already carries writes
 * nothing.
 */
export function replaceLineValue(
  storeFile: string,
  base: readonly Recipe[],
  recipeName: string,
  target: VariantTarget,
  index: number,
  kind: keyof Omit<LineValues, 'harness'>,
  value: string,
): void {
  const { store, recipe } = load(storeFile, base, recipeName);
  const variant = find(recipe, target);
  const line = variant.lines[index];
  if (line === undefined) {
    throw new VariantEditError(`The ${describe(target)} of the action recipe ${recipe.name} has no line ${index + 1}.`);
  }
  if (value === '') {
    throw new VariantEditError(`An empty ${kind} cannot replace a line's ${kind}.`);
  }
  const changed = kind === 'model' ? replaceModel(line, value) : replaceEffort(line, value);
  if (changed === undefined) {
    throw new VariantEditError(`Line ${index + 1} of the ${describe(target)} of the action recipe ${recipe.name} carries no ${kind}.`);
  }
  if (changed === line) {
    return;
  }
  storePick(store, base, recipe, variant, index, changed, { kind, value });
  writeVariantStore(storeFile, store);
}

/**
 * Rewrites line `index` of the variant `target` onto the harness `harness`, `claude`, `agy`,
 * `codex`, or `claude-desktop`, as `rewriteHarness` does with `offer`, that harness's model and
 * effort lists, which Claude Desktop does not read: the line's
 * prompt kept, its model the first listed, and its effort kept
 * where the list offers it and otherwise the first listed, a line switched onto Codex while the
 * list offers no effort carrying no effort override. With no `form` the line keeps its headless or
 * interactive form; with `form`, `headless` or `interactive`, the line on its harness is then
 * rewritten into that form as `rewriteForm` does, so a pick of a line's own harness in its other
 * form changes the form alone. The changed line is stored as a model or
 * effort pick is stored. A line whose harness control does not offer `harness` (a Codex line
 * neither opening `codex exec` nor a bare `codex '$gurita:…'`, a line without both `--model` and
 * `--effort`, a shell step), a line the variant lacks, and an offer listing no model, or no effort
 * for Claude Code or Antigravity, are refused, nothing written; a line already on `harness` in the
 * asked form writes nothing. A `form` is refused on a line in neither form, and the interactive
 * form on a line that is not its variant's last, an earlier line of a chain made headless alone.
 * Onto Claude Desktop, which takes the interactive form alone, only a variant's last line, the one
 * line of a one-line variant included (`linePlace` giving `last`), is rewritten, headless or
 * interactive, a headless one made interactive with its `-p`, model, effort, and bypass flag
 * dropped, while an earlier line of a chain is refused.
 */
export function replaceLineHarness(
  storeFile: string,
  base: readonly Recipe[],
  recipeName: string,
  target: VariantTarget,
  index: number,
  harness: SwitchableHarness,
  offer: HarnessOffer,
  form?: LineForm,
): void {
  const { store, recipe } = load(storeFile, base, recipeName);
  const variant = find(recipe, target);
  const line = variant.lines[index];
  if (line === undefined) {
    throw new VariantEditError(`The ${describe(target)} of the action recipe ${recipe.name} has no line ${index + 1}.`);
  }
  const named = `Line ${index + 1} of the ${describe(target)} of the action recipe ${recipe.name}`;
  if (harness === 'claude-desktop' && linePlace(variant, index) !== 'last') {
    throw new VariantEditError(`${named} cannot be switched onto ${harness}: only a variant's last line can.`);
  }
  if (harness === 'claude-desktop' && form === 'headless') {
    throw new VariantEditError(`${named} cannot be switched onto ${harness} headless: Claude Desktop takes the interactive form alone.`);
  }
  if (harness !== 'claude-desktop' && form === 'interactive' && linePlace(variant, index) !== 'last') {
    throw new VariantEditError(`${named} cannot be made interactive: only a variant's last line can.`);
  }
  let changed: string | undefined;
  try {
    changed = rewriteHarness(line, harness, offer);
  } catch (error) {
    throw new VariantEditError(error instanceof Error ? error.message : String(error));
  }
  if (changed === undefined) {
    throw new VariantEditError(`${named} cannot be switched onto ${harness}.`);
  }
  if (harness !== 'claude-desktop' && form !== undefined) {
    if (readForm(line) === undefined) {
      throw new VariantEditError(`${named} is in neither form, so it cannot be made ${form}.`);
    }
    changed = rewriteForm(changed, form);
    if (changed === undefined) {
      throw new VariantEditError(`${named} cannot be made ${form} on ${harness}.`);
    }
  }
  if (changed === line) {
    return;
  }
  const moved = readLine(line)?.harness !== harness;
  const { model, effort } = readLine(changed) ?? {};
  storePick(store, base, recipe, variant, index, changed, { kind: 'harness', harness, form, ...(moved ? { set: { model, effort } } : {}) });
  writeVariantStore(storeFile, store);
}

/**
 * Resets the listed variant `target` of the recipe `recipeName`, returning its lines alone to its
 * own origin, the variant keeping its name, its place, and any pick of it as the default, and every
 * other variant left as it stands. A shipped, project, or own variant returns to the lines its file
 * holds now, every pick kept for it leaving the store, one not laid now included; a stored one, its
 * entry kept, to the lines `resetSource` gives. A stored variant that remembers no variant it was
 * made from, and one whose source is no longer held, are refused; a variant no pick is kept for, and
 * a stored one whose lines already are its source's, write nothing.
 */
export function resetVariantLines(storeFile: string, base: readonly Recipe[], recipeName: string, target: VariantTarget): void {
  const { store, recipe } = load(storeFile, base, recipeName);
  const variant = find(recipe, target);
  if (!variant.stored) {
    const kept = store.changes.length;
    dropChange(store, recipe.name, { name: variant.name, origin: variantOrigin(variant) as ReadOrigin });
    if (store.changes.length < kept) {
      writeVariantStore(storeFile, store);
    }
    return;
  }
  const stored = record(store, recipe.name, variant);
  const source = variantSource(stored);
  if (source === undefined) {
    throw new VariantEditError(`The stored variant ${variant.name} of the action recipe ${recipe.name} remembers no variant it was made from.`);
  }
  const lines = resetSource(base, store, recipe.name, stored)?.lines;
  if (lines === undefined) {
    throw new VariantEditError(`The ${source.origin} variant ${source.name} that ${variant.name} was made from is no longer listed.`);
  }
  if (lines.length === stored.lines.length && lines.every((line, index) => line === stored.lines[index])) {
    return;
  }
  stored.lines = lines;
  writeVariantStore(storeFile, store);
}

/** Picks the variant `target` as its recipe's default, in place of any pick standing. */
export function pickDefault(storeFile: string, base: readonly Recipe[], recipeName: string, target: VariantTarget): void {
  const { store, recipe } = load(storeFile, base, recipeName);
  setPick(store, recipe.name, pickRef(find(recipe, target)));
  writeVariantStore(storeFile, store);
}

/**
 * Resets the deleted shipped or own variant `original` of the recipe `recipeName`: every stored copy
 * standing in for it and every record hiding it leaves the store, and it shows again as its file
 * holds it, in a recipe every variant of which was hidden too. A variant no copy or record stands
 * for is refused.
 */
export function resetVariant(storeFile: string, recipeName: string, original: ReadVariantRef): void {
  const store = readVariantStore(storeFile);
  const variants = store.variants.filter((each) => !(each.recipe === recipeName && sameCopies(each.copies, original)));
  const hidden = store.hidden.filter((each) => !(each.recipe === recipeName && each.name === original.name && each.origin === original.origin));
  if (variants.length === store.variants.length && hidden.length === store.hidden.length) {
    throw new VariantEditError(`No stored copy or hiding record stands for the ${original.origin} variant ${original.name} of the action recipe ${recipeName}.`);
  }
  store.variants = variants;
  store.hidden = hidden;
  writeVariantStore(storeFile, store);
}
