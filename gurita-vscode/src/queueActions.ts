// The actions the queue's window offers to add for a mission or an idea: every action of that one, in
// one plain list in the recipes' own order, the same whatever step the mission stands at and whatever
// the canvas holds for it already. A mission's are the recipes its page can draw, whatever step they declare,
// and the fixed-name recipes its page's buttons run, then Auto-assign, which is no recipe and so
// stands behind them; an idea's are the fixed-name recipes its window's buttons run, and beside them every
// action of a mission, which run on the mission the idea's promotion makes. Last of all stands each
// condition, which runs nothing and asks about the mission or idea it is added for. Nothing is left out,
// sorted, or marked for not fitting the step, since the skills' own stops guard the order. An action
// is left out only when no variant of it could ever run there, each holding no line or a placeholder
// nothing fills. Which of its variants the queue takes is `queueVariants.ts`'s to say. What a queued
// action runs on, its node's mission or the idea that one was made of, is told here too (`actionSubject`), and whether it
// derives, adds, or completes tasks (`doesTaskWork`), which a held scope keeps back, and whether the
// lines of a run enter tasks into its mission's list (`entersTasks`), which keeps such an action back
// too, and whether an action is a review round (`isReviewRound`), of which several can stand one behind
// another. This module imports nothing from `vscode`.

import { AUTO_ASSIGN_ACTION } from './autoAssign';
import { readSkill } from './lineValues';
import { CONDITIONS, Condition, NodeSubject, QueuedRun, SubjectKind } from './canvasQueue';
import { actionName } from './canvasWords';
import { BUTTON_RECIPES, Recipe, Variant, buttonAction, endsInTaskRun, isTaskRun } from './recipes';
import { IDEA_BUTTONS, MISSION_ACTIONS, QUESTION_BUTTONS } from './typedValues';

/** The values an action is queued with beyond the path of its mission or idea, by placeholder: those `selected` from what it is queued on, and those `typed`. */
export interface ActionValues {
  readonly selected: readonly string[];
  readonly typed: readonly string[];
}

/** One thing a node can be added with, `on` a mission or an idea: Auto-assign, a recipe with the variants of it that can run there, or a condition. */
export type NodeAction =
  | { readonly kind: 'autoAssign'; readonly on: 'mission'; readonly name: string }
  | { readonly kind: 'condition'; readonly on: SubjectKind; readonly name: string; readonly asks: Condition }
  | ({ readonly kind: 'recipe'; readonly on: SubjectKind; readonly name: string; readonly recipe: Recipe; readonly variants: readonly Variant[] } & ActionValues);

/** A fixed-name action that runs on a mission or an idea; the two others make one and belong to no node. */
type NodeButton = Exclude<keyof typeof BUTTON_RECIPES, 'discussGoal' | 'bootstrap'>;

const NO_VALUES: ActionValues = { selected: [], typed: [] };

/** What each fixed-name action runs on, and the values it takes. */
const BUTTON_VALUES: Readonly<Record<NodeButton, ActionValues & { readonly on: SubjectKind }>> = {
  discussQuestion: { on: 'mission', selected: ['Short Title'], ...QUESTION_BUTTONS.discussQuestion },
  answerQuestion: { on: 'mission', selected: ['Short Title'], ...QUESTION_BUTTONS.answerQuestion },
  answerWithAlternative: { on: 'mission', selected: ['Short Title', 'Alternative Id'], typed: [] },
  discussTask: { on: 'mission', selected: [], ...MISSION_ACTIONS.discussTask },
  askMission: { on: 'mission', selected: [], ...MISSION_ACTIONS.askMission },
  reviewIdea: { on: 'idea', ...IDEA_BUTTONS.reviewIdea },
  inputIdeaQuestion: { on: 'idea', ...IDEA_BUTTONS.inputIdeaQuestion },
  askIdea: { on: 'idea', ...IDEA_BUTTONS.askIdea },
  inputIdeaDecision: { on: 'idea', ...IDEA_BUTTONS.inputIdeaDecision },
  promoteIdea: { on: 'idea', ...NO_VALUES },
};

/** The placeholder the path of a node's mission or idea fills, by which of the two it is. */
export const PATH_PLACEHOLDERS: Readonly<Record<SubjectKind, string>> = { mission: 'path', idea: 'idea path' };

/** What the recipe named `name` runs on and the values it takes there, or undefined for one that belongs to no node. */
function valuesOf(name: string): (ActionValues & { readonly on: SubjectKind }) | undefined {
  const button = Object.entries(BUTTON_RECIPES).find(([, recipe]) => recipe === name)?.[0];
  if (button === undefined) {
    return { on: 'mission', ...NO_VALUES };
  }
  return Object.hasOwn(BUTTON_VALUES, button) ? BUTTON_VALUES[button as NodeButton] : undefined;
}

/** The recipes that record what the user gave on one open question, by its Short Title, and stop where that question is gone. */
const RECORDING_RECIPES: readonly string[] = [BUTTON_RECIPES.answerQuestion, BUTTON_RECIPES.answerWithAlternative, BUTTON_RECIPES.inputIdeaQuestion];

/** Whether `run` records an answer, a chosen alternative, or an input on an open question. */
export function recordsOnQuestion(run: QueuedRun): boolean {
  return run.kind === 'recipe' && RECORDING_RECIPES.includes(run.recipe);
}

/** The shipped recipe that is one more review round of a mission. */
export const ROUND_RECIPE = 'Approve picks and review again';

/** Whether `run` is a review round, Approve picks and review again in any of its variants. */
export function isReviewRound(run: QueuedRun): boolean {
  return run.kind === 'recipe' && run.recipe === ROUND_RECIPE;
}

/** The skills that enter tasks into a mission's list, with which the mission comes to hold its scope. */
const ENTERING_SKILLS: readonly string[] = ['derive-tasks', 'submit-task', 'discuss-new-task'];

/** The skills that derive, add, or complete a mission's tasks, and so stop while another started mission holds its scope. */
export const TASK_SKILLS: readonly string[] = [...ENTERING_SKILLS, 'complete-task', 'complete-all-tasks'];

/** Whether one of `lines` runs one of `skills`. */
function runsSkill(lines: readonly string[], skills: readonly string[]): boolean {
  return lines.some((line) => skills.includes(readSkill(line) ?? ''));
}

/** Whether a run of `lines` enters tasks into its mission's list. */
export function entersTasks(lines: readonly string[]): boolean {
  return runsSkill(lines, ENTERING_SKILLS);
}

/**
 * Whether an action running `variant` of `recipe` derives, adds, or completes tasks: one of its lines
 * runs a skill that does, whatever the recipe is called, or it is or ends in the task run, whose
 * lines the extension composes itself.
 */
export function doesTaskWork(recipe: Recipe, variant: Variant): boolean {
  return isTaskRun(recipe, variant) || endsInTaskRun(recipe, variant) || runsSkill(variant.lines, TASK_SKILLS);
}

/** Whether what `run` runs is an action on a mission or on an idea. */
export function actionKind(run: QueuedRun): SubjectKind {
  return (run.kind === 'recipe' ? valuesOf(run.recipe)?.on : undefined) ?? 'mission';
}

/**
 * The mission or the idea an action running `run` runs on, on a node that
 * stands for the one given: that one itself or, for a mission that began as an idea there, that idea;
 * undefined for one on a mission not made yet. A condition asks about its node's own.
 */
export function actionSubject({ kind, path, idea }: Pick<NodeSubject, 'kind' | 'path' | 'idea'>, run: QueuedRun): Pick<NodeSubject, 'kind' | 'path'> | undefined {
  const on = run.kind === 'condition' ? kind : actionKind(run);
  if (on === kind) {
    return { kind, path };
  }
  return on === 'idea' && idea !== undefined ? { kind: on, path: idea } : undefined;
}

/**
 * The variants of `recipe` that can run with the placeholders `filled`, the task run's included, the
 * first of a name standing for every one of that name, since a queued action keeps the name alone.
 */
function runnableVariants(recipe: Recipe, filled: readonly string[]): Variant[] {
  const runnable = recipe.variants.filter(
    (variant) =>
      isTaskRun(recipe, variant) ||
      (variant.lines.length > 0 && variant.unknownPlaceholders.length === 0 && variant.knownPlaceholders.every((name) => filled.includes(name))),
  );
  return runnable.filter((variant, at) => runnable.findIndex((each) => each.name === variant.name) === at);
}

/** Every action of a mission and of an idea, out of the merged recipes `recipes`, in the order the header states. */
function allActions(recipes: readonly Recipe[]): NodeAction[] {
  const actions = recipes.flatMap((recipe): NodeAction[] => {
    const values = valuesOf(recipe.name);
    if (values === undefined) {
      return [];
    }
    const { on, selected, typed } = values;
    const variants = runnableVariants(recipe, [PATH_PLACEHOLDERS[on], ...selected, ...typed]);
    return variants.length === 0 ? [] : [{ kind: 'recipe', on, name: buttonAction(recipe.name) ?? recipe.name, recipe, variants, selected, typed }];
  });
  return [...actions, { kind: 'autoAssign', on: 'mission', name: AUTO_ASSIGN_ACTION }];
}

/** Every action and every condition a node of a `kind` can be added with, out of the merged recipes `recipes`, in the order the header states. */
export function nodeActions(kind: SubjectKind, recipes: readonly Recipe[]): NodeAction[] {
  const conditions = CONDITIONS.map((asks): NodeAction => ({ kind: 'condition', on: kind, name: actionName({ kind: 'condition', asks }), asks }));
  return [...allActions(recipes).filter(({ on }) => on === kind || kind === 'idea'), ...conditions];
}

/** The action running the recipe named `name`, whatever it runs on, or undefined where `recipes` hold none that can run. */
export function recipeAction(recipes: readonly Recipe[], name: string): Extract<NodeAction, { kind: 'recipe' }> | undefined {
  return allActions(recipes).find((each): each is Extract<NodeAction, { kind: 'recipe' }> => each.kind === 'recipe' && each.recipe.name === name);
}
