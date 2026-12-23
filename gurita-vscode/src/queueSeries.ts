// The one step that lines up a series: several ideas and missions in the order the user gives, each
// row getting the fixed normal flow, Promote to mission, Review requirements, Derive and complete
// tasks, Finish mission, from its present step on, as actions of their own like any other. The first
// action a row gets waits for the one Finish mission of the row before it, whether that row held it or
// was given it here, so the series is carried through one mission after another.
//
// Where a mission stands follows from the step its documents and commits choose (`nextStep` in
// `workflow.ts`), and at two of the steps the flow opens on another action: a mission whose tasks are
// derived but not all completed gets Complete tasks in the place of the derivation, and a reviewed one
// with an open question that lacks alternatives or a pick gets Approve picks and review again in the
// place of the review. A row that holds actions of the flow already, waiting or running, gets only what follows
// the furthest of them, whatever step it stands at, and one holding Finish mission gets nothing. A
// run going on it that stands in no row yet counts as held too, but for a Finish mission: the next
// row needs an action to wait for, and one queued behind that run is passed over once it finished.
// Everything is added behind all a row holds. This module imports nothing from `vscode`: the steps
// are told here by their recipes' names, and `queueAdding.ts` gives the actions their variants.

import { Queue, QueueRow, QueuedAction } from './queue';
import { ROUND_RECIPE } from './queueActions';
import { Change, NewAction, addRow, changeWait } from './queueChanges';
import { BUTTON_RECIPES, PREPARE_AND_EXECUTE_RECIPE, TASK_RUN_RECIPE } from './recipes';
import type { WorkflowStep } from './workflow';

/** The shipped recipes that open and close a mission's flow. */
export const REVIEW_RECIPE = 'Review requirements';
export const FINISH_RECIPE = 'Finish mission';

/** The fixed normal flow, by its recipes' names. */
const FLOW: readonly string[] = [BUTTON_RECIPES.promoteIdea, REVIEW_RECIPE, PREPARE_AND_EXECUTE_RECIPE, FINISH_RECIPE];

/** The action the flow opens on, and the place in the flow it takes. */
interface Opening {
  readonly recipe: string;
  readonly place: number;
}

/** What the flow opens on for an idea, and for a mission at each step that can be chosen for it. */
const IDEA_OPENING: Opening = { recipe: BUTTON_RECIPES.promoteIdea, place: 0 };
const OPENINGS: Readonly<Partial<Record<WorkflowStep, Opening>>> = {
  'first-review': { recipe: REVIEW_RECIPE, place: 1 },
  'additional-review': { recipe: ROUND_RECIPE, place: 1 },
  derive: { recipe: PREPARE_AND_EXECUTE_RECIPE, place: 2 },
  execute: { recipe: TASK_RUN_RECIPE, place: 2 },
  finish: { recipe: FINISH_RECIPE, place: 3 },
};

/** An idea or a mission of a series, as it stands now. */
export interface SeriesSubject extends Pick<QueueRow, 'kind' | 'path' | 'title'> {
  /** The path of the idea a mission was made of, whose row, where it has one, goes on as the mission's. */
  readonly idea?: string;
  /** The step a mission's documents and commits choose, whatever runs; left out where none could be chosen. */
  readonly step?: WorkflowStep;
  /** The recipe of the run going on it, left out while none goes. */
  readonly going?: string;
}

/** The row `queue` has for `subject`: its own, or that of the idea its mission was made of. */
function rowOf(queue: Queue, { kind, path, idea }: SeriesSubject): QueueRow | undefined {
  return queue.rows.find((row) => row.kind === kind && row.path === path) ?? queue.rows.find((row) => row.kind === 'idea' && row.path === idea);
}

/** The recipe of `action` where it is waiting or running, or undefined for any other. */
function heldRecipe({ state, run }: QueuedAction): string | undefined {
  return (state === 'waiting' || state === 'running') && run.kind === 'recipe' ? run.recipe : undefined;
}

/**
 * The recipes of the actions the series adds to the row of `subject` in `queue`, in their order, none
 * where it holds Finish mission, or undefined where the present step has to be known and is not.
 */
export function seriesSteps(queue: Queue, subject: SeriesSubject): readonly string[] | undefined {
  const opening = subject.kind === 'idea' ? IDEA_OPENING : subject.step === undefined ? undefined : OPENINGS[subject.step];
  const place = (recipe: string): number => {
    if (recipe === opening?.recipe) {
      return opening.place;
    }
    // A promotion left in the row of a mission already made says nothing of where that one stands.
    return subject.kind === 'mission' && recipe === BUTTON_RECIPES.promoteIdea ? -1 : FLOW.indexOf(recipe);
  };
  const held = (rowOf(queue, subject)?.actions ?? []).flatMap((each) => heldRecipe(each) ?? []);
  if (subject.going !== undefined && subject.going !== FINISH_RECIPE) {
    held.push(subject.going);
  }
  const furthest = Math.max(-1, ...held.map(place));
  if (furthest >= 0) {
    return FLOW.slice(furthest + 1);
  }
  return opening === undefined ? undefined : [opening.recipe, ...FLOW.slice(opening.place + 1)];
}

/**
 * Adds the series of `subjects`, in their order, to `queue`: to the row of each, one made beneath all
 * others where it has none, the actions `seriesSteps` names, `actionOf` giving each, the first of them
 * waiting for the Finish mission of the row before. All of it is refused, and nothing added, where a
 * present step cannot be told, where no row would get anything, or where a wait would close a circle.
 */
export function addSeries(queue: Queue, subjects: readonly SeriesSubject[], actionOf: (subject: SeriesSubject, recipe: string) => NewAction, newId: () => string): Change {
  let now = queue;
  let finish: string | undefined;
  for (const subject of subjects) {
    const steps = seriesSteps(now, subject);
    if (steps === undefined) {
      return { refusal: { reason: 'noStep', title: subject.title } };
    }
    const { kind, path, title } = subject;
    const row = rowOf(now, subject) ?? { id: newId(), kind, path, title };
    for (const [at, recipe] of steps.entries()) {
      const action = actionOf(subject, recipe);
      let change = addRow(now, row, action);
      if ('queue' in change && at === 0 && finish !== undefined) {
        change = changeWait(change.queue, action.id, finish);
      }
      if ('refusal' in change) {
        return change;
      }
      now = change.queue;
    }
    finish = rowOf(now, subject)?.actions.filter((each) => heldRecipe(each) === FINISH_RECIPE).at(-1)?.id;
  }
  return now === queue ? { refusal: { reason: 'nothingToAdd' } } : { queue: now };
}
