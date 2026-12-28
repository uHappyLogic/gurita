// What the user is asked as an action is added to the canvas, each pick in a QuickPick and each typed
// text as a page's button asks for it (`askValues` in `pane.ts`), so all of it works by keyboard. The
// mission or idea it is for is picked from the live missions and the ideas not handed over, whatever the
// canvas holds for them already (`askSubject`). An action is picked from the one list `nodeActions`
// gives, then the question, the alternative, or the decision it is queued on, from those standing open in
// the session's live read, which an action on a mission still to be made has none of and is refused for,
// then its variant where the queue offers more than one, and last its text is typed (`askAction`). A
// condition stands in the same list and needs nothing more. The
// action keeps all of that from then on: its variant by name, whatever is selected for it elsewhere
// afterwards, and its text exactly as typed. A variant the queue does not take is refused with the
// reason, before anything is typed. The text an action not recorded kept can be given for the new one,
// whose own is then typed in the input panel, opened on it. With a chosen alternative goes what it says
// (`chosenAlternative`). What a node added so could be queued on instead is told here too, for its settings
// (`standingValues`). A pick dismissed or a panel closed adds nothing. Nothing here changes the queue:
// what was asked for is put into the queue as it stands by then.

import * as vscode from 'vscode';
import type { NewNode } from './canvasChanges';
import type { StandingValues } from './canvasPosted';
import { CanvasNode, NodeSubject, OUTCOMES, QueuedAction, QueuedRun, newQueueId } from './canvasQueue';
import { OUTCOME_WORDS } from './canvasWords';
import type { Idea } from './ideas';
import { askInPanel } from './inputPanel';
import type { Harness } from './lineValues';
import { settledRead } from './missionTree';
import { SessionRead, askValues, readRecipeList, sessionRead } from './pane';
import { OPTIONAL_PLACEHOLDERS } from './placeholders';
import { NodeAction, actionSubject, nodeActions } from './queueActions';
import { offeredVariants, queueRefusal } from './queueVariants';
import { BUTTON_RECIPES, Variant, defaultVariant } from './recipes';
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

/** What an added action is asked to be, beside the mission or the idea it is for. */
export type AddedAction = Omit<NewNode, 'subject'>;

/** What the QuickPick of a new node's mission or idea is titled, and what is told when none stands to pick. */
export const PICK_SUBJECT_TITLE = 'Queue on a Mission or an Idea';
export const NO_SUBJECT_MESSAGE = 'No mission or idea stands to queue an action on.';

/** What stands beside an action on a mission as it is offered for an idea. */
export const ON_MADE_MISSION = 'On the mission the idea becomes';

/** What stands beside a condition among the actions. */
export const IS_CONDITION = `Condition · what follows it goes on by ${OUTCOMES.map((each) => OUTCOME_WORDS[each]).join(' or ')}`;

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
export function chosenAlternative({ kind, path }: Pick<NodeSubject, 'kind' | 'path'>, values: Readonly<Record<string, string>>): Pick<QueuedAction, 'alternative'> {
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
function described({ kind, path }: Pick<NodeSubject, 'kind' | 'path'>): string {
  return `${kind === 'mission' ? 'Mission' : 'Idea'} · ${path}`;
}

/** Asks which live mission, or which idea not handed over, an action is to be added for, or whatever else `purpose` says is to be done with it. */
export async function askSubject(context: vscode.ExtensionContext, purpose = 'add an action for'): Promise<NodeSubject | undefined> {
  const read = await toldRead(context);
  if (read === undefined) {
    return undefined;
  }
  const subjects: NodeSubject[] = [
    ...read.missions.map(({ mission: { path, title } }) => ({ kind: 'mission' as const, path, title })),
    ...openIdeas(read).map(({ path, title }) => ({ kind: 'idea' as const, path, title })),
  ];
  if (subjects.length === 0) {
    void vscode.window.showInformationMessage(NO_SUBJECT_MESSAGE);
    return undefined;
  }
  return pick(
    PICK_SUBJECT_TITLE,
    `The mission or the idea to ${purpose}`,
    subjects.map((value) => ({ label: value.title, description: described(value), value })),
  );
}

/** What stands on `subject` now to be picked for `placeholder`, `values` holding what was picked before it, or why nothing can be. */
function standing({ kind, path, title }: NodeSubject, placeholder: string, values: Readonly<Record<string, string>>): Choice<string>[] | string {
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

/**
 * Everything the action of `node` could be queued on as the session's live read stands: each open
 * question or decision of what it runs on or, where it is queued on an alternative, each alternative
 * of each of these questions. Told in words where that cannot be read, undefined for an action
 * queued on none of these or on a mission not made yet.
 */
export function standingValues({ subject, run, values }: Pick<CanvasNode, 'subject' | 'run' | 'values'>): StandingValues[] | string | undefined {
  const on = actionSubject(subject, run);
  const name = ['Short Title', 'Decision Identifier'].find((each) => Object.hasOwn(values, each));
  if (on === undefined || name === undefined) {
    return undefined;
  }
  const of = { ...on, title: subject.title.trim() === '' ? on.path : subject.title };
  const first = standing(of, name, {});
  if (typeof first === 'string' || !Object.hasOwn(values, 'Alternative Id')) {
    return typeof first === 'string' ? first : first.map(({ value }) => ({ values: { [name]: value } }));
  }
  return first.flatMap(({ value }) => {
    const alternatives = standing(of, 'Alternative Id', { [name]: value });
    return typeof alternatives === 'string'
      ? []
      : alternatives.map(({ value: id, detail, description }) => ({
          values: { [name]: value, 'Alternative Id': id },
          // One saying nothing is noted as saying nothing, an empty note being none the stored queue takes.
          ...(detail === undefined || detail === '' ? {} : { says: detail }),
          ...(description === undefined ? {} : { recommended: true }),
        }));
  });
}

/** What each value picked from the mission or the idea is called to the user. */
const SELECTED_WORDS: Readonly<Record<string, string>> = {
  'Short Title': 'open question',
  'Alternative Id': 'alternative',
  'Decision Identifier': 'decision',
};

/** Asks for each of the placeholders `names` in turn, out of what stands on `subject`, telling where nothing does. */
async function askSelected(context: vscode.ExtensionContext, subject: NodeSubject, title: string, names: readonly string[]): Promise<Record<string, string> | undefined> {
  if (names.length > 0) {
    // Right after an opening nothing is read yet.
    await settledRead(context);
  }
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
function rememberedVariant({ workspaceState }: vscode.ExtensionContext, { kind, path }: NodeSubject, recipe: string, values: Readonly<Record<string, string>>): string | undefined {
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
 * Asks what action or condition to add for `subject`, and for all it is queued with, as the module's
 * header states: the action, its id a fresh one, or undefined when a pick was dismissed or refused.
 * With `start` given, its text is typed on from there, and no condition is offered: it would take no
 * text, and what is led through the new node would follow on no outcome of it.
 */
export async function askAction(context: vscode.ExtensionContext, subject: NodeSubject, start?: string): Promise<AddedAction | undefined> {
  const read = readRecipeList(context);
  if (read.state === 'failed') {
    return refuse(`The actions could not be read: ${read.cause}`);
  }
  const { recipes, disabled } = read;
  const action = await pick(
    `Queue on ${subject.title}`,
    'The action to add',
    nodeActions(subject.kind, recipes).filter(({ kind }) => start === undefined || kind !== 'condition').map((value): Choice<NodeAction> => {
      // Two actions of an idea share one name, and their recipes' names tell them apart.
      const description = [
        ...(value.on === subject.kind ? [] : [ON_MADE_MISSION]),
        ...(value.kind === 'condition' ? [IS_CONDITION] : []),
        ...(value.kind !== 'recipe' || value.recipe.name === value.name ? [] : [value.recipe.name]),
      ].join(' · ');
      return { label: value.name, ...(description === '' ? {} : { description }), value };
    }),
  );
  if (action === undefined) {
    return undefined;
  }
  const queued = (run: QueuedRun, values: Readonly<Record<string, string>>): AddedAction => ({ id: newQueueId(), run, values });
  if (action.kind === 'autoAssign') {
    return queued({ kind: 'autoAssign' }, {});
  }
  if (action.kind === 'condition') {
    return queued({ kind: 'condition', asks: action.asks }, {});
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
  const selected = await askSelected(context, subject, title, action.selected);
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
