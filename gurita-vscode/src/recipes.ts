// The recipe reader. A recipe is a `###` heading, its name, and one or more named variants, each a
// literal block of lines: every `####` sub-heading beneath the `###` heading names a variant, its
// lines those of the first fenced block beneath the sub-heading, and a recipe with no `####`
// sub-heading is a recipe of one variant, named `default` (`ONE_BLOCK_VARIANT`), its lines those
// of the first fenced block beneath the `###` heading, so that every such recipe opens on a
// variant called `default` while a recipe of several `####` variants keeps the names written.
// Once a recipe holds a `####` sub-heading only the blocks beneath its sub-headings are read, and
// of a variant name repeated within one recipe the first is kept. The same form is read in the
// shipped file, in the project's file, and in a person's own file. The shipped recipe file,
// `shipped_recipes.md`, yields only the recipes under its one recipe section, its `## Recipes`
// heading, each in the shipped group, each chain shipped once and not once per harness; the
// project's recipe file, `gurita_recipes.md` directly in the project root
// (`PROJECT_RECIPES_FILE`), its absence meaning the project has no recipes, and a person's own
// recipe file are each a flat list of `###` recipes. The three sources are merged in
// the order shipped, project, own: a recipe carrying the name of a recipe an earlier source holds
// replaces neither that recipe nor any of its variants: its variants join that recipe, listed after
// the earlier sources' variants under their own names and marked by their origin, `project` or
// `own`, a variant carrying another source's variant name kept as a second entry beside it, so all
// three sources of one name form one recipe, which keeps the name, group, stage, and description
// of the first source that holds it; every other project recipe is listed after the shipped
// recipes, which keep the shipped file's order, in the project file's order, in the project group,
// and every other own recipe after them, in the own file's order.
// Over that merged list the per-user variant store (`variantStore.ts`) is laid wherever the
// extension reads recipes: a stored copy stands in for the shipped or own variant it copies and
// keeps its place in the recipe's order, a hidden variant is left out, a variant whose lines a pick
// in the settings view changed is listed in its place, under its name and origin, with the picks laid
// over the lines its file holds now (`linePicks.ts`), and the further stored
// variants are listed after the recipe's other variants, in the store's order, of a stored
// variant repeated within one recipe, the same name standing in for the same variant or for none,
// the first kept; the store's records under a recipe name none of the three files holds, a retired
// name, are passed over, stored variants, changes, hiding records, and picks alike, so they form no recipe,
// stand in the store untouched, and join the recipe again once a file holds the name; and a recipe
// every variant of which is left out is dropped. A recipe's default is its picked variant, the store's
// pick standing for it when it names a listed variant, a pick of a copied variant meaning the copy
// standing in for it, and, while no picked default stands, its first variant in order, worked out
// afresh at each read and never written: the mission page's recipe buttons and the buttons that
// run a recipe by its fixed name take it while no dropdown selection is remembered for the recipe.
// Each variant is classified by its content alone: which known and unknown placeholders it holds.
// A recipe may also declare the one step
// of the workflow diagram it belongs to, by one `Stage: <step name>` line standing outside any fence
// between its `###` heading and its first fence or first `####` sub-heading, once for the whole
// recipe, in the shipped file and in a person's own file alike, the step named as the diagram
// labels its block (first review round, additional review round, derive tasks, execute tasks,
// follow up tasks, or finish); an own recipe that joins a shipped one keeps the shipped recipe's
// declaration, as one joining a project recipe keeps the project recipe's. A recipe with no such line, with more than one,
// or with a name the reader does not know, `define` included, counts as undeclared. Beside it a
// recipe may carry one line of description, by one `Description: <text>` line read by the same
// rule, standing outside any fence between its heading and its first fence or first `####`
// sub-heading, its text trimmed; a recipe with none, with more than one, or with one of no text
// has no description, and a recipe that joins one of an earlier source keeps that recipe's. A
// mission page draws each recipe's button on a row of its own with the description to its right. A mission page
// lists only the recipes that fit the step its diagram fills: those declaring that step, beside them
// the additional review round's when derive tasks is filled, or when first review round is while
// any question is open, and follow up tasks' when finish is, and every undeclared recipe whatever
// the step; once a `Starting-state:` commit stands for a mission filling first review round, its
// first run made, the additional review round's recipes are listed in place of the first review
// round's, while a page whose step could not be chosen lists every
// recipe; the page's other rules, the shipped recipes before the project group and the project group
// before the own group, and the placeholders it
// cannot fill, hold within that list, and the buttons that run a recipe by its fixed name are untouched by
// it. In the shipped file every chain declares its one step and spans no other, while the button
// recipes declare nothing. The shipped `Complete tasks`
// (`TASK_RUN_RECIPE`) holds its `Stage:` and `Description:` lines and one `####` sub-heading with no
// block beneath it, so it reads as a recipe of one variant, `per-task assignment`
// (`TASK_RUN_VARIANT`), of no line: that shipped variant, or the stored copy a rename
// makes stand in for it, is the task run (`isTaskRun`), which a mission page draws as an entry of
// its own kind whose click starts the task run the extension composes from each remaining task's
// assignment, never a chain; a project or own variant joining the recipe by its heading, or any
// other stored variant of it, is no task run and is drawn and run as any variant is. The shipped
// `Derive and complete tasks` (`PREPARE_AND_EXECUTE_RECIPE`) holds its two headless lines as one
// block, and that shipped variant alone, its lines changed by a pick or not, ends in the task run
// (`endsInTaskRun`), unless its last line goes to Claude Desktop: a mission page draws
// it as a runnable entry so marked, whose click runs its lines as a chain and, once they all
// finished, Auto-assign and the task run; a project, own, or stored variant of it, a rename's copy
// included, runs its lines as a chain and nothing after them. A mission page also leaves out every variant with at least
// one line on a harness the settings view disabled, a recipe so left with no variant losing its
// button and a button that runs a recipe by its fixed name so left standing with none. This module
// imports nothing from `vscode`.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Harness, readLine } from './lineValues';
import { layPicks } from './linePicks';
import { ReadOrigin, ReadVariantRef, SourceRef, StoredVariant, VariantOrigin, VariantRef, VariantStore, readVariantStore } from './variantStore';
import type { WorkflowStep } from './workflow';

/** The one heading of the shipped recipe file whose `###` blocks are recipes. */
export const RECIPE_SECTION = 'Recipes';

/**
 * `shipped` for a recipe of the shipped file, `project` for a project recipe that joins no shipped
 * one, or `own` for an own recipe that joins no shipped or project one.
 */
export type RecipeGroup = 'shipped' | 'project' | 'own';

/** The fixed name of the project's recipe file, read directly in the project root. */
export const PROJECT_RECIPES_FILE = 'gurita_recipes.md';

/** The path of the project's recipe file in the project root `root`, the git top level `projectRoot` finds. */
export function projectRecipesFile(root: string): string {
  return path.join(root, PROJECT_RECIPES_FILE);
}

/** The placeholders the extension knows, each written `<name>` in a line. */
export const KNOWN_PLACEHOLDERS: readonly string[] = [
  'path',
  'Task Title',
  'Short Title',
  'Alternative Id',
  'idea description',
  'idea path',
  'answer text',
  'issue description',
  'question',
  'note',
  'Decision Identifier',
  'idea input',
  'idea question',
];

/** The name of the one variant a recipe of one block and no `####` sub-heading holds. */
export const ONE_BLOCK_VARIANT = 'default';

/**
 * The shipped recipe whose button starts the task run: its shipped variant of no line
 * (`TASK_RUN_VARIANT`) is the task run (`isTaskRun`).
 */
export const TASK_RUN_RECIPE = 'Complete tasks';

/**
 * The name the shipped file gives the one variant of `Complete tasks`, the task run: each task runs
 * on the harness, model, and effort its own assignment gives. A stored copy standing in for a
 * variant of any other name, the `default` it was once shipped as included, is no task run.
 */
export const TASK_RUN_VARIANT = 'per-task assignment';

/**
 * The shipped recipe whose chain ends in the task run: its shipped variant, its two headless lines,
 * is followed, once they all finished, by Auto-assign and the task run (`endsInTaskRun`).
 */
export const PREPARE_AND_EXECUTE_RECIPE = 'Derive and complete tasks';

/** The marker opening a recipe's stage line, written at column 0 before the step's name. */
export const STAGE_MARKER = 'Stage:';

/** The marker opening a recipe's description line, written at column 0 before its one line of text. */
export const DESCRIPTION_MARKER = 'Description:';

/**
 * The step names a stage line may give, each exactly as the workflow diagram labels its block,
 * with the diagram step it declares. `define` is no stage a recipe declares.
 */
export const STAGE_NAMES: ReadonlyMap<string, WorkflowStep> = new Map<string, WorkflowStep>([
  ['first review round', 'first-review'],
  ['additional review round', 'additional-review'],
  ['derive tasks', 'derive'],
  ['execute tasks', 'execute'],
  ['follow up tasks', 'follow-up'],
  ['finish', 'finish'],
]);

/** One variant of a recipe: a named, literal block of lines. */
export interface Variant {
  /** The `####` sub-heading's text, or `default` (`ONE_BLOCK_VARIANT`) for a recipe of one block. */
  name: string;
  /** Whether it comes from the person's own recipe file, or, `stored` set, from the variant store. */
  own: boolean;
  /** Set on a variant of the project's recipe file. */
  project?: true;
  /** The path of the file the variant's lines came from. */
  file: string;
  /** The fenced block's non-blank lines, as written. */
  lines: string[];
  /** The known placeholders its lines hold, by name, in order of first appearance. */
  knownPlaceholders: string[];
  /** The placeholder names its lines hold that the extension does not know, likewise. */
  unknownPlaceholders: string[];
  /** Set on a variant of the per-user variant store, which also counts as the person's own. */
  stored?: true;
  /** The shipped, project, or own variant a stored copy stands in for. */
  copies?: ReadVariantRef;
  /** The variant a stored variant was made from, whose lines a reset returns it to. */
  from?: SourceRef;
}

export interface Recipe {
  /** The `###` heading's text, the recipe's name. */
  name: string;
  /** The group of the first source that holds it: `shipped`, `project`, or `own`. */
  group: RecipeGroup;
  /**
   * Its variants, at least one: the shipped ones in the shipped file's order, then the ones a
   * project recipe of the same name adds, in the project file's order, then the ones an own recipe
   * of the same name adds, in the own file's order.
   */
  variants: Variant[];
  /**
   * The workflow step its one stage line declares, left out when the recipe is undeclared: it
   * chooses the mission pages that list the recipe, an undeclared one being listed on every page.
   */
  stage?: WorkflowStep;
  /**
   * The one line of text its one description line gives, left out when it has none: a mission
   * page draws it to the right of the recipe's button.
   */
  description?: string;
  /** The default the variant store picks for the recipe, left out when it picks none. */
  picked?: VariantRef;
}

/** Where a variant comes from: the variant store, the person's own recipe file, the project's recipe file, or the shipped file. */
export function variantOrigin(variant: Variant): VariantOrigin {
  return variant.stored ? 'stored' : variant.project ? 'project' : variant.own ? 'own' : 'shipped';
}

/**
 * Whether `variant` of `recipe` is the task run: a variant holding no line of the shipped recipe
 * named `Complete tasks` (`TASK_RUN_RECIPE`) that is its shipped variant, `per-task assignment`
 * (`TASK_RUN_VARIANT`), or the stored copy a rename in the Settings window made to stand in for it. A variant of the project's
 * recipe file or of the person's own joining that recipe, and any other stored variant of it, a
 * duplicate included, is none, and neither is a variant of another recipe, whatever it holds.
 */
export function isTaskRun(recipe: Recipe, variant: Variant): boolean {
  if (recipe.name !== TASK_RUN_RECIPE || recipe.group !== 'shipped' || variant.lines.length > 0) {
    return false;
  }
  const origin = variantOrigin(variant);
  return (
    (origin === 'shipped' && variant.name === TASK_RUN_VARIANT) ||
    (origin === 'stored' && variant.copies?.origin === 'shipped' && variant.copies.name === TASK_RUN_VARIANT)
  );
}

/**
 * Whether `variant` of `recipe` ends in the task run: a variant holding lines of the shipped recipe
 * named `Derive and complete tasks` (`PREPARE_AND_EXECUTE_RECIPE`) that is the shipped file's own,
 * whose lines run as a chain followed, once they all finished, by Auto-assign and the task run, a
 * harness, model, or effort picked on one of them included. One whose last line was switched onto
 * Claude Desktop is none, since nothing tells when the session that line opens there is over. A
 * variant of the project's recipe file or of the person's own joining that recipe, every stored
 * variant of it, a rename's copy, a duplicate, and a `custom N` alike, and a variant of another
 * recipe, whatever it holds, is none: it runs its lines as a chain and nothing after them.
 */
export function endsInTaskRun(recipe: Recipe, variant: Variant): boolean {
  const last = variant.lines[variant.lines.length - 1];
  return (
    recipe.name === PREPARE_AND_EXECUTE_RECIPE &&
    recipe.group === 'shipped' &&
    variantOrigin(variant) === 'shipped' &&
    last !== undefined &&
    readLine(last)?.harness !== 'claude-desktop'
  );
}

/** A block of lines read beneath a heading: undefined until its first fence opens. */
type Lines = string[] | undefined;

interface Block {
  name: string;
  /** The `##` heading the block stands under, or undefined above the first one. */
  section: string | undefined;
  /** The first fenced block's lines beneath the `###` heading itself, before any `####`. */
  lines: Lines;
  /** Its `####` sub-headings, each with the lines of the first fenced block beneath it. */
  variants: { name: string; lines: Lines }[];
  /** The names its stage lines give, read outside any fence before its first fence or `####`. */
  stages: string[];
  /** The texts its description lines give, read by the stage lines' rule. */
  descriptions: string[];
}

const FENCE = /^\s*```/;
const PLACEHOLDER = /<([A-Za-z][A-Za-z0-9 _-]*)>/g;
const INVOCATION = /[/$]gurita:/;
const INTERACTIVE_MARK = /(?:^|\s)#\s*interactive\s*$/;

/**
 * Splits a Markdown text into its `###` blocks, reading headings outside fences only: each block
 * with the first fence beneath its heading, its `####` sub-headings each with the first fence
 * beneath it, and the stage and description lines standing outside any fence between the block's
 * heading and its first fence or first sub-heading.
 */
function blocks(text: string): Block[] {
  const found: Block[] = [];
  let section: string | undefined;
  let current: Block | undefined;
  /** The heading, `###` or `####`, whose first fence the next fence would be. */
  let target: { lines: Lines } | undefined;
  let inFence = false;
  /** Whether the fence open now is the first beneath `target`, its lines read. */
  let reading = false;
  let opened = false;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (FENCE.test(line)) {
      if (inFence) {
        inFence = false;
        reading = false;
      } else {
        inFence = true;
        if (current) {
          opened = true;
        }
        if (target && target.lines === undefined) {
          target.lines = [];
          reading = true;
        }
      }
      continue;
    }
    if (inFence) {
      if (reading && target?.lines && line.trim() !== '') {
        target.lines.push(line);
      }
      continue;
    }
    if (line.startsWith('### ')) {
      current = { name: line.slice(4).trim(), section, lines: undefined, variants: [], stages: [], descriptions: [] };
      found.push(current);
      target = current;
      opened = false;
    } else if (line.startsWith('## ')) {
      section = line.slice(3).trim();
      current = undefined;
      target = undefined;
    } else if (current && line.startsWith('#### ')) {
      const variant = { name: line.slice(5).trim(), lines: undefined };
      current.variants.push(variant);
      target = variant;
      opened = true;
    } else if (current && !opened && line.startsWith(STAGE_MARKER)) {
      current.stages.push(line.slice(STAGE_MARKER.length).trim());
    } else if (current && !opened && line.startsWith(DESCRIPTION_MARKER)) {
      current.descriptions.push(line.slice(DESCRIPTION_MARKER.length).trim());
    }
  }
  return found;
}

/**
 * The workflow step a recipe's stage lines declare: the step its one stage line names, undefined
 * when it has none, more than one, or one naming a step the reader does not know.
 */
export function declaredStage(stages: readonly string[]): WorkflowStep | undefined {
  return stages.length === 1 ? STAGE_NAMES.get(stages[0]) : undefined;
}

/**
 * The description a recipe's description lines give: the text of its one description line,
 * undefined when it has none, more than one, or one of no text.
 */
export function declaredDescription(descriptions: readonly string[]): string | undefined {
  return descriptions.length === 1 && descriptions[0] !== '' ? descriptions[0] : undefined;
}

/**
 * The step whose recipes a mission page lists beside those of the step its workflow diagram fills:
 * the additional review round's beside derive tasks and follow up tasks' beside finish, the two
 * optional steps a person may take there instead of moving on.
 */
export const PAIRED_STAGES: ReadonlyMap<WorkflowStep, WorkflowStep> = new Map<WorkflowStep, WorkflowStep>([
  ['derive', 'additional-review'],
  ['finish', 'follow-up'],
]);

/**
 * The step whose recipes a mission page lists beside those of the step its workflow diagram fills
 * while any question of the mission is open: the additional review round's beside first review
 * round, so a mission holding an open question before its first review commit stands, the one
 * case first review round is filled with a question open, can also run a further round from its
 * page; a mission whose first review left questions open fills the additional review round itself.
 */
export const OPEN_QUESTION_PAIRED_STAGES: ReadonlyMap<WorkflowStep, WorkflowStep> = new Map<WorkflowStep, WorkflowStep>([
  ['first-review', 'additional-review'],
]);

/**
 * The recipes a mission page whose workflow diagram fills `step` lists, in the order given: every
 * recipe declaring `step`, every recipe declaring the step `PAIRED_STAGES` pairs with it, while
 * `questionsOpen` holds every recipe declaring the step `OPEN_QUESTION_PAIRED_STAGES` pairs with
 * it, and every undeclared recipe. Once `firstRunMade` holds at the first review round, a
 * `Starting-state:` commit standing for the mission, the recipes declaring the first review round,
 * `Review requirements` among them, are listed no more, and those declaring the step
 * `OPEN_QUESTION_PAIRED_STAGES` pairs with it, `Approve picks and review again` among them, are
 * listed in their place whether or not a question is open, so the rest of a first run that stopped
 * after its starting-state line is left to them. A page whose step could not be chosen, `step`
 * left undefined, lists every recipe.
 */
export function stageRecipes<T extends { stage?: WorkflowStep }>(
  recipes: readonly T[],
  step: WorkflowStep | undefined,
  questionsOpen = false,
  firstRunMade = false,
): T[] {
  if (step === undefined) {
    return [...recipes];
  }
  const made = firstRunMade && step === 'first-review';
  const own = made ? undefined : step;
  const paired = PAIRED_STAGES.get(step) ?? (questionsOpen || made ? OPEN_QUESTION_PAIRED_STAGES.get(step) : undefined);
  return recipes.filter(
    (recipe) => recipe.stage === undefined || (own !== undefined && recipe.stage === own) || (paired !== undefined && recipe.stage === paired),
  );
}

/** Whether a line is interactive: it ends in the `# interactive` mark, left open in its terminal once its turn ends. */
export function isInteractive(line: string): boolean {
  return INTERACTIVE_MARK.test(line);
}

/** Whether an action of `lines` is a conversation: it holds an interactive line, so it needs the user in its session and cannot be queued. */
export function isConversation(lines: readonly string[]): boolean {
  return lines.some(isInteractive);
}

/**
 * Whether a chain line is one the runner starts for Remote Control on a connected project's run, as
 * its `with_remote_control` decides: an interactive line whose command, its first word, is `claude`.
 */
export function isRemoteControlLine(line: string): boolean {
  return isInteractive(line) && /^\s*claude(?=\s|$)/.test(line);
}

/** Whether a line is headless: it holds a `gurita:` invocation and carries no `# interactive` mark. */
export function isHeadless(line: string): boolean {
  return INVOCATION.test(line) && !INTERACTIVE_MARK.test(line);
}

/** Classifies one variant's lines, read from a file of origin `origin`, by their content alone. */
function variant(name: string, lines: readonly string[], origin: ReadOrigin, file: string): Variant {
  const known: string[] = [];
  const unknown: string[] = [];
  for (const line of lines) {
    for (const match of line.matchAll(PLACEHOLDER)) {
      const placeholder = match[1];
      const into = KNOWN_PLACEHOLDERS.includes(placeholder) ? known : unknown;
      if (!into.includes(placeholder)) {
        into.push(placeholder);
      }
    }
  }
  return {
    name,
    own: origin === 'own',
    ...(origin === 'project' ? { project: true as const } : {}),
    file,
    lines: [...lines],
    knownPlaceholders: known,
    unknownPlaceholders: unknown,
  };
}

/**
 * The recipe a block reads as: one variant per `####` sub-heading, the first of a repeated name
 * kept, or, when it holds none, one variant named `default` and holding the block's own lines.
 * A heading with no fence beneath it gives a variant of no line.
 */
function classify(block: Block, group: RecipeGroup, file: string): Recipe {
  const variants: Variant[] = [];
  if (block.variants.length === 0) {
    variants.push(variant(ONE_BLOCK_VARIANT, block.lines ?? [], group, file));
  } else {
    for (const each of block.variants) {
      if (!variants.some((kept) => kept.name === each.name)) {
        variants.push(variant(each.name, each.lines ?? [], group, file));
      }
    }
  }
  const stage = declaredStage(block.stages);
  const description = declaredDescription(block.descriptions);
  return {
    name: block.name,
    group,
    variants,
    ...(stage === undefined ? {} : { stage }),
    ...(description === undefined ? {} : { description }),
  };
}

/** Reads the shipped recipe file's text: the `###` blocks under its recipe section only, the first of a repeated name kept. */
export function parseShippedRecipes(text: string, file: string): Recipe[] {
  const recipes: Recipe[] = [];
  const seen = new Set<string>();
  for (const block of blocks(text)) {
    if (block.section !== RECIPE_SECTION || seen.has(block.name)) {
      continue;
    }
    seen.add(block.name);
    recipes.push(classify(block, 'shipped', file));
  }
  return recipes;
}

/** Reads a flat recipe file's text into the group `group`: every `###` block, the first of a repeated name kept. */
function parseFlatRecipes(text: string, file: string, group: 'project' | 'own'): Recipe[] {
  const recipes: Recipe[] = [];
  const seen = new Set<string>();
  for (const block of blocks(text)) {
    if (seen.has(block.name)) {
      continue;
    }
    seen.add(block.name);
    recipes.push(classify(block, group, file));
  }
  return recipes;
}

/** Reads a person's own recipe file's text: every `###` block, flat, the first of a repeated name kept. */
export function parseOwnRecipes(text: string, file: string): Recipe[] {
  return parseFlatRecipes(text, file, 'own');
}

/** Reads the project's recipe file's text: every `###` block, flat, the first of a repeated name kept, each in the project group. */
export function parseProjectRecipes(text: string, file: string): Recipe[] {
  return parseFlatRecipes(text, file, 'project');
}

/**
 * Merges the three lists in the order shipped, project, own: the shipped recipes in the shipped
 * file's order, then the project recipes that carry no shipped recipe's name, in the project file's
 * order, then the own recipes that carry neither, in the own file's order. A recipe carrying the
 * name of one an earlier source holds joins it, its variants listed after that recipe's and kept
 * beside any variant of the same name, the joined recipe keeping the name, group, stage, and
 * description of the first source that holds it.
 */
export function mergeRecipes(shipped: Recipe[], own: Recipe[], project: Recipe[] = []): Recipe[] {
  const merged: Recipe[] = [];
  const byName = new Map<string, number>();
  for (const source of [shipped, project, own]) {
    for (const recipe of source) {
      const at = byName.get(recipe.name);
      if (at === undefined) {
        byName.set(recipe.name, merged.length);
        merged.push(recipe);
      } else {
        merged[at] = { ...merged[at], variants: [...merged[at].variants, ...recipe.variants] };
      }
    }
  }
  return merged;
}

/** A recipe's first variant in order, the first shipped one when it has any. */
export function firstVariant(recipe: Recipe): Variant {
  return recipe.variants[0];
}

/** The variant a stored record classifies as, from the store file `file`. */
function storedVariant(stored: StoredVariant, file: string): Variant {
  return {
    ...variant(stored.name, stored.lines, 'own', file),
    stored: true,
    ...(stored.copies === undefined ? {} : { copies: { ...stored.copies } }),
    ...(stored.from === undefined ? {} : { from: { ...stored.from } }),
  };
}

/**
 * The variant `read`, read from a file of origin `origin` in the recipe `recipe`, with the picks
 * `store` holds for it laid over its lines, or as read when it holds none.
 */
function changedVariant(read: Variant, recipe: string, origin: ReadOrigin, store: VariantStore): Variant {
  const change = store.changes.find((each) => each.recipe === recipe && each.name === read.name && each.origin === origin);
  return change === undefined ? read : variant(read.name, layPicks(read.lines, change.lines), origin, read.file);
}

/** Whether two stored variants stand in for the same shipped, project, or own variant, or both for none. */
export function sameCopies(one: ReadVariantRef | undefined, other: ReadVariantRef | undefined): boolean {
  return one === undefined || other === undefined ? one === other : one.name === other.name && one.origin === other.origin;
}

/**
 * Lays the variant store `store`, read from `file`, over the merged recipe list: in each recipe a
 * stored copy stands in for the shipped or own variant it copies, in that variant's place, the
 * first copy of a variant doing so; a hidden variant not copied is left out; a variant the store
 * holds picks for has them laid over the lines its file holds (`layPicks`); every other stored
 * variant of the recipe follows, in the store's order. Of stored variants of one recipe carrying
 * one name and standing in for the same variant, or for none, the first is kept, so a copy of a
 * shipped variant and a copy of an own variant of that name stand side by side as the two do.
 * Records under a recipe name the list does not hold, a retired one, are passed over and form no
 * recipe, and a recipe left with no variant is dropped. The first pick the store holds for a
 * recipe is carried as its `picked`.
 */
export function overlayVariantStore(recipes: readonly Recipe[], store: VariantStore, file: string): Recipe[] {
  const storedBy = new Map<string, StoredVariant[]>();
  for (const each of store.variants) {
    const list = storedBy.get(each.recipe) ?? [];
    storedBy.set(each.recipe, list);
    if (!list.some((kept) => kept.name === each.name && sameCopies(kept.copies, each.copies))) {
      list.push(each);
    }
  }
  const picks = new Map<string, VariantRef>();
  for (const pick of store.defaults) {
    if (!picks.has(pick.recipe)) {
      picks.set(pick.recipe, { name: pick.name, origin: pick.origin });
    }
  }
  const overlaid: Recipe[] = [];
  for (const recipe of recipes) {
    const stored = storedBy.get(recipe.name) ?? [];
    const placed = new Set<StoredVariant>();
    const variants: Variant[] = [];
    for (const each of recipe.variants) {
      const origin = variantOrigin(each);
      const copy = stored.find(
        (record) => !placed.has(record) && record.copies?.name === each.name && record.copies.origin === origin,
      );
      if (copy !== undefined) {
        placed.add(copy);
        variants.push(storedVariant(copy, file));
        continue;
      }
      if (store.hidden.some((hidden) => hidden.recipe === recipe.name && hidden.name === each.name && hidden.origin === origin)) {
        continue;
      }
      variants.push(changedVariant(each, recipe.name, origin as ReadOrigin, store));
    }
    variants.push(...stored.filter((record) => !placed.has(record)).map((record) => storedVariant(record, file)));
    if (variants.length > 0) {
      const pick = picks.get(recipe.name);
      overlaid.push({ ...recipe, variants, ...(pick === undefined ? {} : { picked: { ...pick } }) });
    }
  }
  return overlaid;
}

/**
 * The variant a recipe's standing pick names: the listed variant its `picked` names, or the stored
 * copy standing in for the variant it names; undefined while no pick stands or the pick names no
 * listed variant.
 */
export function pickedVariant(recipe: Recipe): Variant | undefined {
  const pick = recipe.picked;
  if (pick === undefined) {
    return undefined;
  }
  return (
    recipe.variants.find((each) => each.name === pick.name && variantOrigin(each) === pick.origin) ??
    recipe.variants.find((each) => each.copies?.name === pick.name && each.copies.origin === pick.origin)
  );
}

/**
 * The variant a recipe runs, its default: the variant its standing pick names (`pickedVariant`),
 * and, while no pick stands or the pick names no listed variant, its first variant in order.
 */
export function defaultVariant(recipe: Recipe): Variant {
  return pickedVariant(recipe) ?? firstVariant(recipe);
}

/** The text of the file at `file`, undefined when it is not given or missing; any other read failure throws. */
function readOptional(file: string | undefined): string | undefined {
  if (file === undefined) {
    return undefined;
  }
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
    return undefined;
  }
}

/**
 * Reads the shipped recipe file and, when given and present, a person's own recipe file and the
 * project's recipe file at `projectFile`, merges them in the order shipped, project, own, and lays
 * the variant store at `storeFile`, when given, over the merged list. A missing own or project file
 * holds no recipe and a missing store file nothing; any other read failure throws.
 */
export function readRecipes(shippedFile: string, ownFile?: string, storeFile?: string, projectFile?: string): Recipe[] {
  const shipped = parseShippedRecipes(fs.readFileSync(shippedFile, 'utf8'), shippedFile);
  const ownText = readOptional(ownFile);
  const own = ownText === undefined ? [] : parseOwnRecipes(ownText, ownFile as string);
  const projectText = readOptional(projectFile);
  const project = projectText === undefined ? [] : parseProjectRecipes(projectText, projectFile as string);
  const merged = mergeRecipes(shipped, own, project);
  if (storeFile === undefined) {
    return merged;
  }
  return overlayVariantStore(merged, readVariantStore(storeFile), storeFile);
}

/** The default path of a person's own recipe file, under their home directory. */
export const DEFAULT_OWN_RECIPES_FILE = '~/.gurita/recipes.md';

/**
 * The path of a person's own recipe file: the `gurita.ownRecipesFile` setting's value when it is
 * set and not blank, otherwise the default, a leading `~` expanded to the home directory `home`
 * and no environment variable read.
 */
export function ownRecipesFile(setting: string | undefined, home: string): string {
  const chosen = setting !== undefined && setting.trim() !== '' ? setting.trim() : DEFAULT_OWN_RECIPES_FILE;
  if (chosen === '~') {
    return home;
  }
  if (chosen.startsWith('~/')) {
    return `${home.replace(/\/+$/, '')}/${chosen.slice(2)}`;
  }
  return chosen;
}

/** The heading of the page's group of own recipes that carry no shipped or project recipe's name. */
export const OWN_GROUP_HEADING = 'Your actions';

/** The heading of the page's group of project recipes that carry no shipped recipe's name, drawn between the shipped recipes and the own group. */
export const PROJECT_GROUP_HEADING = 'Project actions';

/**
 * One variant a page recipe's dropdown offers: its name, which the dropdown and the button beside
 * it show, whether it is the person's own, whether it is the project's, which the page marks, and
 * whether it is the recipe's default, which the dropdown alone marks.
 */
export interface PageVariantChoice {
  name: string;
  /** Set for a variant of the person's own recipe file or of the variant store. */
  own: boolean;
  /** Set for a variant of the project's recipe file. */
  project?: true;
  /** Set for the recipe's default (`defaultVariant`), whichever variant is selected. */
  isDefault?: true;
}

/**
 * The dropdown choices `variants`, those of `recipe` a dropdown offers, give, in order: each one's
 * name, whether it is the person's own, whether it is the project's, and whether it is the recipe's
 * default. None is marked the default when the default is not among those offered.
 */
export function variantChoices(recipe: Recipe, variants: readonly Variant[]): PageVariantChoice[] {
  const standing = defaultVariant(recipe);
  return variants.map((variant) => ({
    name: variant.name,
    own: variant.own,
    ...(variant.project ? { project: true as const } : {}),
    ...(variant === standing ? { isDefault: true as const } : {}),
  }));
}

/** The dropdown beside a page recipe: the variants it offers, in the recipe's order, and the one selected. */
export interface PageChoices {
  /** The recipe's variants the page can draw, at least one. */
  variants: PageVariantChoice[];
  /** The index in `variants` of the variant selected, the one the entry's other fields describe. */
  selected: number;
}

/** A recipe as one of its variants draws it on a mission page: its name, group, and description, and that variant. */
export type PageEntry =
  | {
      kind: 'runnable';
      name: string;
      group: RecipeGroup;
      /** The recipe's one line of description, left out when it has none. */
      description?: string;
      /** The variant's lines as written, placeholders included. */
      lines: string[];
      /**
       * Set on the variant that ends in the task run (`endsInTaskRun`): a click runs its lines as a
       * chain and, once they all finished, Auto-assign and the task run.
       */
      endsInTaskRun?: true;
      /** Set on a variant holding an interactive line (`isConversation`), whose button is drawn disabled while a run of the mission goes. */
      conversation?: true;
    }
  | {
      /** The task run (`isTaskRun`): a click starts it, composed from each remaining task's assignment, and runs no line. */
      kind: 'taskRun';
      name: string;
      group: RecipeGroup;
      description?: string;
    }
  | {
      kind: 'unknown';
      name: string;
      group: RecipeGroup;
      description?: string;
      lines: string[];
      /** The placeholder names the extension does not know, in order of first appearance. */
      placeholders: string[];
      /** The file the variant came from. */
      file: string;
    };

/**
 * One entry of a mission page's recipe list, in the merged list's order: the recipe as its selected
 * variant draws it, the one its button shows and runs, with the dropdown of its variants, and, set
 * on the one entry `markPrimary` picks, its mark as the page's one primary button.
 */
export type PageRecipe = PageEntry & PageChoices & { primary?: true };

/**
 * The page entry the variant `runs` of `recipe` draws, for a page holding values for `fillable`,
 * or undefined when the page leaves the variant off: the task run draws its entry of its own kind,
 * and the variant that ends in the task run a runnable entry so marked.
 */
export function variantEntry(recipe: Recipe, runs: Variant, fillable: readonly string[]): PageEntry | undefined {
  const description = recipe.description === undefined ? {} : { description: recipe.description };
  if (isTaskRun(recipe, runs)) {
    return { kind: 'taskRun', name: recipe.name, group: recipe.group, ...description };
  }
  if (runs.unknownPlaceholders.length > 0) {
    return {
      kind: 'unknown',
      name: recipe.name,
      group: recipe.group,
      ...description,
      lines: [...runs.lines],
      placeholders: [...runs.unknownPlaceholders],
      file: runs.file,
    };
  }
  if (runs.lines.length === 0 || runs.knownPlaceholders.some((name) => !fillable.includes(name))) {
    return undefined;
  }
  const ending = endsInTaskRun(recipe, runs) ? { endsInTaskRun: true as const } : {};
  const conversation = isConversation(runs.lines) ? { conversation: true as const } : {};
  return { kind: 'runnable', name: recipe.name, group: recipe.group, ...description, lines: [...runs.lines], ...ending, ...conversation };
}

/** Whether at least one of the variant's lines runs on one of the harnesses `disabled` names. */
export function onDisabledHarness(variant: { readonly lines: readonly string[] }, disabled: readonly Harness[]): boolean {
  return disabled.length > 0 && variant.lines.some((line) => {
    const harness = readLine(line)?.harness;
    return harness !== undefined && disabled.includes(harness);
  });
}

/**
 * The recipes a mission page lists out of `recipes`, for a page the part of the merged list
 * `stageRecipes` keeps for its step, given the placeholder names the page holds a value for and the
 * variant name `remembered` holds for each recipe, the dropdown selection remembered for the page's
 * mission, and the harnesses `disabled` names, those the settings view disabled. A variant with at
 * least one line on a disabled harness is left out, mixed variants included. The task run
 * (`isTaskRun`) is drawn as its entry of its own kind, which runs no line. Every other variant is
 * drawn by its content: one holding a placeholder the extension does not
 * know as a non-runnable entry naming it and its file, and every other one as a button, the one
 * that ends in the task run (`endsInTaskRun`) marked so; a variant
 * holding a known placeholder the page has no value for, or no line, is left off silently, staying
 * reachable by name for the button that fills it. A recipe every variant of which is left off is not listed, and neither is a
 * recipe one of the buttons outside the chains runs by its fixed name (`BUTTON_RECIPES`), whose
 * variants that button's own dropdown offers (`buttonRecipe`). Each entry offers the variants the page draws in its dropdown and
 * describes the one selected: the first carrying the remembered name, a remembered selection always
 * winning over the default, and otherwise the recipe's default when it is drawn, and otherwise its
 * first variant drawn, so a remembered variant left out for a disabled harness gives way without
 * being forgotten and is selected again once the harness is enabled.
 */
export function pageRecipes(
  recipes: Recipe[],
  fillable: readonly string[],
  remembered: ReadonlyMap<string, string> = new Map(),
  disabled: readonly Harness[] = [],
): PageRecipe[] {
  const fixed: readonly string[] = Object.values(BUTTON_RECIPES);
  const listed: PageRecipe[] = [];
  for (const recipe of recipes) {
    if (fixed.includes(recipe.name)) {
      continue;
    }
    const drawn: { variant: Variant; entry: PageEntry }[] = [];
    for (const variant of recipe.variants) {
      if (onDisabledHarness(variant, disabled)) {
        continue;
      }
      const entry = variantEntry(recipe, variant, fillable);
      if (entry !== undefined) {
        drawn.push({ variant, entry });
      }
    }
    if (drawn.length === 0) {
      continue;
    }
    const name = remembered.get(recipe.name);
    let selected = name === undefined ? -1 : drawn.findIndex((each) => each.variant.name === name);
    if (selected < 0) {
      const fallback = defaultVariant(recipe);
      selected = Math.max(0, drawn.findIndex((each) => each.variant === fallback));
    }
    listed.push({
      ...drawn[selected].entry,
      variants: variantChoices(recipe, drawn.map((each) => each.variant)),
      selected,
    });
  }
  return listed;
}

/** The order a mission page draws its recipe groups in: the shipped file's recipes, then the project's, then your own. */
const PAGE_GROUP_ORDER: readonly RecipeGroup[] = ['shipped', 'project', 'own'];

/**
 * The page list `entries` with its one primary button marked: the first entry, in the order the
 * page draws them (the shipped file's recipes, then the project's, then your own, each group in its
 * given order), whose recipe in `recipes` declares `step`, the step the page's workflow diagram
 * fills, and that draws a button, a runnable or task run entry. No entry is marked when no listed
 * recipe declares `step`, or when `step` is undefined, the diagram filling no block. Every other
 * entry is left as given, its button drawn secondary.
 */
export function markPrimary(entries: readonly PageRecipe[], recipes: readonly { name: string; stage?: WorkflowStep }[], step: WorkflowStep | undefined): PageRecipe[] {
  const marked = entries.map((entry) => entry);
  if (step === undefined) {
    return marked;
  }
  const declaring = new Set(recipes.filter((recipe) => recipe.stage === step).map((recipe) => recipe.name));
  for (const group of PAGE_GROUP_ORDER) {
    const index = marked.findIndex((entry) => entry.group === group && entry.kind !== 'unknown' && declaring.has(entry.name));
    if (index >= 0) {
      marked[index] = { ...marked[index], primary: true };
      return marked;
    }
  }
  return marked;
}

/** The variant a page entry describes, its dropdown's selected one. */
export function selectedChoice(entry: PageRecipe): PageVariantChoice {
  return entry.variants[entry.selected];
}

/**
 * The fixed names of the recipes the buttons outside the chains run, each the name of the
 * skill its one line invokes: two on a question's card, one on each alternative on that card,
 * the starting row and the bootstrap offer row of the side-bar view, the new-task
 * and discuss-in-mission-context buttons among a mission page's mission-wide actions in its
 * Actions list, and the five
 * working on an existing idea: its promotion to a mission, its review pass, the input given on one
 * of its open questions, the free question about it, and the input given on one of its decisions
 * to be made during delivery. A recipe carrying a prepared input into a skill that also runs
 * without one adds to the skill's name a hyphenated suffix saying what it carries.
 */
export const BUTTON_RECIPES = {
  discussQuestion: 'discuss-open-question',
  answerQuestion: 'answer-open-question',
  answerWithAlternative: 'answer-open-question-with-alternative',
  discussGoal: 'discuss-new-mission-idea',
  promoteIdea: 'promote-mission-idea-to-delivery',
  discussTask: 'discuss-new-task',
  askMission: 'discuss-in-mission-context',
  bootstrap: 'init-mission-base-workflow',
  reviewIdea: 'review-mission-idea',
  inputIdeaQuestion: 'discuss-mission-idea-open-question-with-input',
  askIdea: 'discuss-in-mission-idea-context',
  inputIdeaDecision: 'discuss-in-mission-idea-context-on-decision',
} as const;

/**
 * The name each of those buttons and rows carries in the UI, by the same keys: the name the Settings
 * window heads the recipe's entry by. The side-bar rows take theirs from here; a page script loads
 * no module, so the pages write their labels themselves and the tests hold them to these. The two
 * inputs on an idea share one name, and their recipes' names tell them apart.
 */
export const BUTTON_ACTIONS: Readonly<Record<keyof typeof BUTTON_RECIPES, string>> = {
  discussQuestion: 'Discuss',
  answerQuestion: 'Answer',
  answerWithAlternative: 'Answer with this alternative',
  discussGoal: 'New idea',
  promoteIdea: 'Promote to mission',
  discussTask: 'New task',
  askMission: 'Ask in mission context',
  bootstrap: 'Bootstrap the workflow',
  reviewIdea: 'Review idea',
  inputIdeaQuestion: 'Give input',
  askIdea: 'Ask in idea context',
  inputIdeaDecision: 'Give input',
};

/** The name the action running the fixed-name recipe `recipe` carries in the UI, or undefined for any other recipe. */
export function buttonAction(recipe: string): string | undefined {
  const key = (Object.keys(BUTTON_RECIPES) as (keyof typeof BUTTON_RECIPES)[]).find((each) => BUTTON_RECIPES[each] === recipe);
  return key === undefined ? undefined : BUTTON_ACTIONS[key];
}

/**
 * The recipe a button runs, by its fixed name: the variants its dropdown offers and the one
 * selected, which it runs; or, when every variant it could run has a line on a disabled harness,
 * the recipe with no variant offered and the cause; or the cause it cannot be run at all.
 */
export type ButtonRecipe =
  | { state: 'found'; recipe: Recipe; variant: Variant; variants: Variant[]; selected: number }
  | { state: 'disabled'; recipe: Recipe; cause: string }
  | { state: 'refused'; cause: string };

/**
 * Why the button holding values for `fillable` cannot run `variant` of the recipe named `name`, or
 * undefined when it can: the variant holds a line and every placeholder it holds is one the button
 * holds a value for.
 */
function buttonRefusal(name: string, variant: Variant, fillable: readonly string[]): string | undefined {
  const where = `The action ${name} in ${variant.file}`;
  if (variant.lines.length === 0) {
    return `${where} holds no line.`;
  }
  const unfilled = [
    ...variant.unknownPlaceholders,
    ...variant.knownPlaceholders.filter((placeholder) => !fillable.includes(placeholder)),
  ];
  if (unfilled.length > 0) {
    const named = unfilled.map((placeholder) => `<${placeholder}>`).join(', ');
    return `${where} holds ${unfilled.length === 1 ? 'a placeholder' : 'placeholders'} this button has no value for: ${named}.`;
  }
  return undefined;
}

/**
 * The recipe of the fixed name `name` in the merged list, its shipped variants and those an own
 * recipe of the same name adds, with the variants the button's dropdown offers: every variant the
 * button can run, one holding a line and holding only placeholders the
 * button holds a value for, `fillable` naming them, in the recipe's order, a variant with at least
 * one line on a harness `disabled` names left out. The variant selected, the one the button runs,
 * is the first offered carrying the name `remembered` gives, the dropdown selection remembered for
 * the recipe, a remembered selection always winning over the default, and otherwise the recipe's
 * default when it is offered, and otherwise the first variant offered. A recipe of which the
 * button can run some variant but every one is left out for a disabled harness is the recipe with
 * no variant offered, the button standing with none; a recipe of no such name, or one no variant
 * of which the button can run, is refused, the cause naming the recipe and what is wrong with its
 * default.
 */
export function buttonRecipe(
  recipes: Recipe[],
  name: string,
  fillable: readonly string[],
  remembered?: string,
  disabled: readonly Harness[] = [],
): ButtonRecipe {
  const recipe = recipes.find((entry) => entry.name === name);
  if (recipe === undefined) {
    return { state: 'refused', cause: `No action is named ${name}.` };
  }
  const runnable = recipe.variants.filter((variant) => buttonRefusal(name, variant, fillable) === undefined);
  if (runnable.length === 0) {
    return { state: 'refused', cause: buttonRefusal(name, defaultVariant(recipe), fillable) as string };
  }
  const variants = runnable.filter((variant) => !onDisabledHarness(variant, disabled));
  if (variants.length === 0) {
    return { state: 'disabled', recipe, cause: `Every variant of ${name} this button can run has a line on a disabled harness.` };
  }
  let selected = remembered === undefined ? -1 : variants.findIndex((variant) => variant.name === remembered);
  if (selected < 0) {
    selected = Math.max(0, variants.indexOf(defaultVariant(recipe)));
  }
  return { state: 'found', recipe, variant: variants[selected], variants, selected };
}
