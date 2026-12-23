// What the user is asked as an action is added in the queue's window, each pick in a QuickPick and
// each typed text as a page's button asks for it (`askValues` in `pane.ts`), so all of it works by
// keyboard. A new row's mission or idea is picked from those that have no row yet (`askRow`), a mission
// whose idea has one being left out, since that row goes on as the mission's. An
// action is picked from the one list `rowActions` gives, then the question, the alternative, or the
// decision it is queued on, from those standing open in the session's live read, which an action on a
// mission still to be made has none of and is refused for, then its variant
// where the queue offers more than one, and last its text is typed (`askAction`). The action keeps
// all of that from then on: its variant by name, whatever is selected for it elsewhere afterwards,
// and its text exactly as typed. A variant the queue does not take is refused with the reason, before
// anything is typed. The text an action not recorded kept can be given for the new one, whose own is
// then typed in the input panel, opened on it. With a chosen alternative goes what it says
// (`chosenAlternative`). A series is asked for as its missions and ideas alone, picked one after another
// in the order they are to go (`askSeries`), those with a row among them, each told with what it would
// get; which actions that is, and in which variants, is worked out only as they are added
// (`seriesChange`). A pick dismissed or a panel closed adds nothing. Nothing here changes the queue:
// the window puts what was asked for into the queue as it stands by then.

import * as vscode from 'vscode';
import { Idea, missionIdea } from './ideas';
import { askInPanel } from './inputPanel';
import type { Harness } from './lineValues';
import { settledRead } from './missionTree';
import { SessionRead, askValues, readRecipeList, sessionRead } from './pane';
import { OPTIONAL_PLACEHOLDERS } from './placeholders';
import { Queue, QueueRow, QueuedAction, QueuedRun, newQueueId } from './queue';
import { RowAction, recipeAction, rowActions } from './queueActions';
import { actionName } from './queueBoxes';
import type { Change, NewAction } from './queueChanges';
import { SeriesSubject, addSeries, seriesSteps } from './queueSeries';
import { offeredVariants, queueRefusal } from './queueVariants';
import { BUTTON_RECIPES, Recipe, Variant, defaultVariant, onDisabledHarness } from './recipes';
import { ideaRunNote, runNotes } from './runs';
import {
  ALTERNATIVE_SELECTIONS_KEY,
  PROJECT_SELECTIONS_KEY,
  SELECTIONS_KEY,
  alternativeSelection,
  missionSelections,
  readAlternativeSelections,
  readProjectSelections,
  readSelections,
} from './selections';
import { variantValues } from './startingRows';
import { PANEL_VALUES, PROMPTS } from './typedValues';

/** The mission or the idea a row stands for. */
export type RowSubject = Pick<QueueRow, 'kind' | 'path' | 'title'>;

/** What the QuickPick of a new row's mission or idea is titled, and what is told when none is left to pick. */
export const PICK_ROW_TITLE = 'Queue on a Mission or an Idea';
export const NO_ROW_MESSAGE = 'Every mission and idea of the project has its row in the queue already, or none stands.';

/** What the QuickPicks of a series are titled, the entry that ends them, and what is told when nothing stands to pick. */
export const SERIES_TITLE = 'Add a Series to the Queue';
export const SERIES_DONE = 'Add the series';
export const NO_SERIES_MESSAGE = 'No mission or idea stands to add a series of.';

/** What stands beside an action on a mission as it is offered in an idea's row. */
export const ON_MADE_MISSION = 'On the mission the idea becomes';

/** One entry of a QuickPick with the value it stands for. */
export interface Choice<T> extends vscode.QuickPickItem {
  readonly value: T;
}

/** The value picked from `choices` in a QuickPick titled `title`, or undefined when it is dismissed. */
export async function pick<T>(title: string, placeHolder: string, choices: readonly Choice<T>[]): Promise<T | undefined> {
  return (await vscode.window.showQuickPick(choices, { title, placeHolder, matchOnDescription: true }))?.value;
}

/** Tells `message` in an error notification, and gives back undefined for the pick it stands in place of. */
export function refuse(message: string): undefined {
  void vscode.window.showErrorMessage(message);
  return undefined;
}

/** The title of the input panel for a typed value whose own is asked for in an input box as it is added. */
const TEXT_TITLE = 'Gurita: Text';

/** Asks for the value of the placeholder `name` in the input panel, opened on `start`, whichever way it is asked for with none. */
export function askText(context: vscode.ExtensionContext, name: string, start: string): Promise<string | undefined> {
  return askInPanel(context, PANEL_VALUES[name] ?? TEXT_TITLE, PROMPTS[name]?.prompt ?? name, start, OPTIONAL_PLACEHOLDERS.includes(name));
}

/**
 * What the alternative `values` chooses on the mission `subject` says, as the session's live read holds
 * it, to be noted with the action queued on it; nothing where it chooses none or none is held.
 */
export function chosenAlternative({ kind, path }: Pick<QueueRow, 'kind' | 'path'>, values: Readonly<Record<string, string>>): Pick<QueuedAction, 'alternative'> {
  const read = sessionRead();
  const questions = kind === 'mission' && read.state === 'read' ? read.missions.find(({ mission }) => mission.path === path)?.documents.questions : undefined;
  const question = questions?.state === 'read' ? questions.questions.find((each) => each.id === values['Short Title']) : undefined;
  const text = question?.alternatives.find((each) => each.id === values['Alternative Id'])?.text ?? '';
  return text === '' ? {} : { alternative: text };
}

/** The session's live read once it has settled, a failure of it, or of its ideas alone, told; undefined where the missions did not read. */
async function toldRead(context: vscode.ExtensionContext): Promise<Extract<SessionRead, { state: 'read' }> | undefined> {
  const read = await settledRead(context);
  if (read.state !== 'read') {
    return read.state === 'failed' ? refuse(`The missions and ideas could not be read. ${read.cause}`) : undefined;
  }
  if (read.ideas.state === 'failed') {
    void vscode.window.showErrorMessage(`The ideas could not be read. ${read.ideas.cause}`);
  }
  return read;
}

/** The ideas of `read` not handed over. */
function openIdeas(read: Extract<SessionRead, { state: 'read' }>): Idea[] {
  return read.ideas.state === 'read' ? read.ideas.ideas.filter((idea) => idea.document.handover === undefined) : [];
}

/** What `kind` and `path` tell of a mission or an idea beside its title in a QuickPick. */
function described({ kind, path }: Pick<QueueRow, 'kind' | 'path'>): string {
  return `${kind === 'mission' ? 'Mission' : 'Idea'} · ${path}`;
}

/** Asks which live mission, or which idea not handed over, a new row stands for, of those `queue` holds no row of. */
export async function askRow(context: vscode.ExtensionContext, queue: Queue): Promise<RowSubject | undefined> {
  const read = await toldRead(context);
  if (read === undefined) {
    return undefined;
  }
  const promoted = (mission: string): boolean => {
    const idea = missionIdea(read.ideas, mission)?.path;
    return queue.rows.some((row) => row.kind === 'idea' && row.path === idea);
  };
  const subjects: RowSubject[] = [
    ...read.missions.filter(({ mission }) => !promoted(mission.path)).map(({ mission: { path, title } }) => ({ kind: 'mission' as const, path, title })),
    ...openIdeas(read).map(({ path, title }) => ({ kind: 'idea' as const, path, title })),
  ].filter(({ kind, path }) => !queue.rows.some((row) => row.kind === kind && row.path === path));
  if (subjects.length === 0) {
    void vscode.window.showInformationMessage(NO_ROW_MESSAGE);
    return undefined;
  }
  return pick(
    PICK_ROW_TITLE,
    'The mission or the idea to add a row for',
    subjects.map((value) => ({ label: value.title, description: described(value), value })),
  );
}

/** What stands on `subject` now to be picked for `placeholder`, `values` holding what was picked before it, or why nothing can be. */
function standing({ kind, path, title }: RowSubject, placeholder: string, values: Readonly<Record<string, string>>): Choice<string>[] | string {
  const read = sessionRead();
  if (kind === 'idea') {
    const document = read.state === 'read' && read.ideas.state === 'read' ? read.ideas.ideas.find((idea) => idea.path === path)?.document : undefined;
    if (document === undefined) {
      return `The idea ${title} could not be read.`;
    }
    if (placeholder === 'Decision Identifier') {
      const { decisions } = document;
      return decisions.state === 'failed'
        ? decisions.message
        : decisions.content.map(({ identifier, text }) => ({ label: identifier, detail: text, value: identifier }));
    }
    const { questions } = document;
    return questions.state === 'failed' ? questions.message : questions.content.map((each) => ({ label: each.title, detail: each.text, value: each.title }));
  }
  const questions = read.state === 'read' ? read.missions.find(({ mission }) => mission.path === path)?.documents.questions : undefined;
  if (questions?.state !== 'read') {
    return `The open questions of ${title} could not be read.`;
  }
  if (placeholder === 'Short Title') {
    return questions.questions.map((each) => ({ label: each.id, detail: each.question, value: each.id }));
  }
  const question = questions.questions.find((each) => each.id === values['Short Title']);
  return (question?.alternatives ?? []).map(({ id, text }) => ({
    label: id,
    ...(id === question?.recommendation?.option ? { description: 'Recommended' } : {}),
    detail: text,
    value: id,
  }));
}

/** What each value picked from the mission or the idea is called to the user. */
const SELECTED_WORDS: Readonly<Record<string, string>> = {
  'Short Title': 'open question',
  'Alternative Id': 'alternative',
  'Decision Identifier': 'decision',
};

/** Asks for each of the placeholders `names` in turn, out of what stands on `subject`, telling where nothing does. */
async function askSelected(subject: RowSubject, title: string, names: readonly string[]): Promise<Record<string, string> | undefined> {
  const values: Record<string, string> = {};
  for (const name of names) {
    const word = SELECTED_WORDS[name];
    const choices = standing(subject, name, values);
    if (typeof choices === 'string') {
      return refuse(choices);
    }
    if (choices.length === 0) {
      return refuse(`${values['Short Title'] ?? subject.title} has no ${word} to pick.`);
    }
    const picked = await pick(title, `The ${word} to queue it on`, choices);
    if (picked === undefined) {
      return undefined;
    }
    values[name] = picked;
  }
  return values;
}

/** The name of the variant remembered for the recipe `recipe` on the pages of `subject`, for the alternative `values` names where it runs on one. */
function rememberedVariant({ workspaceState }: vscode.ExtensionContext, { kind, path }: RowSubject, recipe: string, values: Readonly<Record<string, string>>): string | undefined {
  if (kind === 'idea') {
    return readProjectSelections(workspaceState.get(PROJECT_SELECTIONS_KEY))[recipe];
  }
  if (recipe === BUTTON_RECIPES.answerWithAlternative) {
    const selections = readAlternativeSelections(workspaceState.get(ALTERNATIVE_SELECTIONS_KEY));
    return alternativeSelection(selections, path, values['Short Title'], values['Alternative Id']);
  }
  return missionSelections(readSelections(workspaceState.get(SELECTIONS_KEY)), path).get(recipe);
}

/**
 * Asks which of the variants `offered` the action shown as `name` runs, `marked` told by `word`, and
 * gives back the one picked, or undefined when the pick was dismissed or the variant cannot be
 * queued, which is told with the reason.
 */
export async function pickVariant(
  title: string,
  name: string,
  offered: readonly Variant[],
  disabled: readonly Harness[],
  marked: string | undefined,
  word: string,
): Promise<Variant | undefined> {
  const variant = await pick(
    title,
    'The variant it runs, kept from now on',
    offered.map((value) => ({ label: value.name, description: variantValues(value.lines), ...(value.name === marked ? { detail: word } : {}), value })),
  );
  const refusal = variant === undefined ? undefined : queueRefusal(name, variant, disabled);
  return refusal === undefined ? variant : refuse(refusal);
}

/**
 * Asks what action to add to the row of `subject`, and for all it is queued with, as the module's
 * header states: the action, its id a fresh one, or undefined when a pick was dismissed or refused.
 * With `start` given, its text is typed on from there.
 */
export async function askAction(context: vscode.ExtensionContext, subject: RowSubject, start?: string): Promise<NewAction | undefined> {
  const read = readRecipeList(context);
  if (read.state === 'failed') {
    return refuse(`The actions could not be read: ${read.cause}`);
  }
  const { recipes, disabled } = read;
  const action = await pick(
    `Queue on ${subject.title}`,
    'The action to add',
    rowActions(subject.kind, recipes).map((value): Choice<RowAction> => {
      // Two actions of an idea share one name, and their recipes' names tell them apart.
      const description = [
        ...(value.on === subject.kind ? [] : [ON_MADE_MISSION]),
        ...(value.kind === 'autoAssign' || value.recipe.name === value.name ? [] : [value.recipe.name]),
      ].join(' · ');
      return { label: value.name, ...(description === '' ? {} : { description }), value };
    }),
  );
  if (action === undefined) {
    return undefined;
  }
  const queued = (run: QueuedRun, values: Readonly<Record<string, string>>): NewAction => ({ id: newQueueId(), run, values });
  if (action.kind === 'autoAssign') {
    return queued({ kind: 'autoAssign' }, {});
  }
  const { name, recipe, variants } = action;
  /** Whether what it runs on stands already, and is not the mission the idea's promotion is still to make. */
  const made = action.on === subject.kind;
  /** The variant the action stands on outside the queue: the one remembered there, else the recipe's default. */
  const selectedElsewhere = (values: Readonly<Record<string, string>>): Variant => {
    const remembered = made ? rememberedVariant(context, subject, recipe.name, values) : undefined;
    const standard = defaultVariant(recipe).name;
    return variants.find((each) => each.name === remembered) ?? variants.find((each) => each.name === standard) ?? variants[0];
  };
  if (variants.every((variant) => queueRefusal(name, variant, disabled) !== undefined)) {
    return refuse(queueRefusal(name, selectedElsewhere({}), disabled) as string);
  }
  if (!made && action.selected.length > 0) {
    return refuse(`${name} cannot be queued on ${subject.title} yet: its mission is not made, so it has no ${SELECTED_WORDS[action.selected[0]]} to pick.`);
  }
  const title = `${name} on ${subject.title}`;
  const selected = await askSelected(subject, title, action.selected);
  if (selected === undefined) {
    return undefined;
  }
  const offered = offeredVariants(variants, disabled);
  // One offered alone is one the queue takes, since not every variant is refused.
  const variant = offered.length === 1 ? offered[0] : await pickVariant(title, name, offered, disabled, selectedElsewhere(selected).name, 'Selected');
  if (variant === undefined) {
    return undefined;
  }
  // No action takes two typed values.
  const [placeholder] = action.typed;
  let typed: Record<string, string> | undefined;
  if (start === undefined || placeholder === undefined) {
    typed = await askValues(context, action.typed);
  } else {
    const text = await askText(context, placeholder, start);
    typed = text === undefined ? undefined : { [placeholder]: text };
  }
  if (typed === undefined) {
    return undefined;
  }
  return { ...queued({ kind: 'recipe', recipe: recipe.name, variant: variant.name }, { ...selected, ...typed }), ...chosenAlternative(subject, selected) };
}

/** Every live mission and every idea not handed over as `read` holds it, each with what the series is worked out from. */
function seriesSubjects(read: Extract<SessionRead, { state: 'read' }>): SeriesSubject[] {
  return [
    ...read.missions.map(({ mission: { path, title }, chosen }) => ({
      kind: 'mission' as const,
      path,
      title,
      idea: missionIdea(read.ideas, path)?.path,
      step: chosen,
      going: runNotes().find((each) => each.mission === path)?.recipe,
    })),
    ...openIdeas(read).map(({ path, title }) => ({ kind: 'idea' as const, path, title, going: ideaRunNote(path)?.recipe })),
  ];
}

/** What `subject` would get of a series added to `queue` now, in words. */
function seriesDetail(queue: Queue, subject: SeriesSubject): string {
  const steps = seriesSteps(queue, subject);
  if (steps === undefined) {
    return 'Its next step could not be told';
  }
  const names = steps.map((recipe) => actionName({ kind: 'recipe', recipe, variant: '' }));
  return names.length === 0 ? 'Gets nothing more: its row holds Finish mission already' : `Gets ${names.join(', ')}`;
}

/**
 * Asks for the missions and ideas of a series, one after another in the order they are to go, each
 * told with what it would get in `queue`, until the user ends the series or none is left to pick;
 * undefined when a pick was dismissed.
 */
export async function askSeries(context: vscode.ExtensionContext, queue: Queue): Promise<readonly RowSubject[] | undefined> {
  const read = await toldRead(context);
  if (read === undefined) {
    return undefined;
  }
  const left = seriesSubjects(read);
  if (left.length === 0) {
    void vscode.window.showInformationMessage(NO_SERIES_MESSAGE);
    return undefined;
  }
  const picked: SeriesSubject[] = [];
  while (left.length > 0) {
    const choices = left.map((value): Choice<SeriesSubject | 'done'> => ({ label: value.title, description: described(value), detail: seriesDetail(queue, value), value }));
    const last = picked.at(-1);
    if (last !== undefined) {
      choices.unshift({ label: SERIES_DONE, detail: picked.map(({ title }) => title).join(', then '), value: 'done' });
    }
    const next = await pick(SERIES_TITLE, last === undefined ? 'The mission or the idea that goes first' : `What goes once ${last.title} is finished`, choices);
    if (next === undefined) {
      return undefined;
    }
    if (next === 'done') {
      break;
    }
    picked.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return picked;
}

/**
 * The action running the recipe named `name` for `subject`, in the variant its button stands on
 * outside the queue. It throws the reason where that one cannot be queued, since another is the
 * user's to choose.
 */
function seriesAction(context: vscode.ExtensionContext, recipes: readonly Recipe[], disabled: readonly Harness[], subject: SeriesSubject, name: string): NewAction {
  const action = recipeAction(recipes, name);
  const shown = actionName({ kind: 'recipe', recipe: name, variant: '' });
  if (action === undefined) {
    throw new Error(`the recipes hold no variant of ${shown} that can run.`);
  }
  const { recipe, variants } = action;
  const remembered = action.on === subject.kind ? rememberedVariant(context, subject, name, {}) : undefined;
  // A button leaves out the variants on a disabled harness before it looks for the one selected.
  const enabled = variants.filter((each) => !onDisabledHarness(each, disabled));
  const among = enabled.length === 0 ? variants : enabled;
  const variant = among.find((each) => each.name === remembered) ?? among.find((each) => each.name === defaultVariant(recipe).name) ?? among[0];
  const refusal = queueRefusal(shown, variant, disabled);
  if (refusal !== undefined) {
    throw new Error(refusal);
  }
  return { id: newQueueId(), run: { kind: 'recipe', recipe: name, variant: variant.name }, values: {} };
}

/**
 * Adds the series of `picked` to `queue`, each mission and idea, its step, and the run going on it
 * taken from the session's live read as it stands now. It throws the reason where one of them stands
 * no more, the recipes cannot be read, or an action cannot be queued in its variant.
 */
export function seriesChange(context: vscode.ExtensionContext, queue: Queue, picked: readonly RowSubject[]): Change {
  const recipes = readRecipeList(context);
  if (recipes.state === 'failed') {
    throw new Error(`the actions could not be read: ${recipes.cause}`);
  }
  const read = sessionRead();
  const standing = read.state === 'read' ? seriesSubjects(read) : [];
  const subjects = picked.map(({ kind, path, title }) => {
    const subject = standing.find((each) => each.kind === kind && each.path === path);
    if (subject === undefined) {
      throw new Error(`${title} stands no more as it was picked.`);
    }
    return subject;
  });
  return addSeries(queue, subjects, (subject, name) => seriesAction(context, recipes.recipes, recipes.disabled, subject, name), newQueueId);
}
