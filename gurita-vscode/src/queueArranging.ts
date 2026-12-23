// What the user is asked as a waiting action is changed from the buttons of its box in the queue's
// window: the variant it runs, picked from those the queue offers for its recipe now, its typed
// text, edited in the input panel opened on the text it holds, and the action of another row it
// waits for, picked from a list naming each action's mission or idea beside it, or none. All of it
// works by keyboard. Whether a stopped action can be run again in the variant it holds is told here
// too, with nothing asked. As in `queueAdding.ts`, nothing here changes the queue: the window makes the
// change on the queue as it stands once all was given. A pick dismissed or a panel closed changes
// nothing.

import * as vscode from 'vscode';
import { askInPanel } from './inputPanel';
import { readRecipeList } from './pane';
import { OPTIONAL_PLACEHOLDERS } from './placeholders';
import { ActionState, Queue, QueuePlace, countsAsDone } from './queue';
import { rowActions } from './queueActions';
import { Choice, pick, pickVariant, refuse } from './queueAdding';
import { actionName, placeName, rowName, subjectOf, typedName } from './queueBoxes';
import { offeredVariants, queueRefusal } from './queueVariants';
import { PANEL_VALUES, PROMPTS } from './typedValues';

/** The entry that takes a wait away, and what is told when no other row holds an action to wait for. */
export const NO_WAIT = 'Wait for no other row';
export const NOTHING_TO_WAIT_FOR = 'No other row of the queue holds an action still to be done.';

/** The title of the input panel for a typed value whose own is asked for in an input box as it is added. */
const TEXT_TITLE = 'Gurita: Text';

const STATE_WORDS: Readonly<Record<ActionState, string>> = { waiting: 'Waiting', running: 'Running', done: 'Done', stopped: 'Stopped', skipped: 'Skipped' };

/** Asks which variant the action at `place` runs from now on, and gives back its name, or undefined where nothing is to change. */
export async function askOtherVariant(context: vscode.ExtensionContext, queue: Queue, place: QueuePlace): Promise<string | undefined> {
  const { row, action } = place;
  const { run } = action;
  if (run.kind !== 'recipe') {
    return undefined;
  }
  const read = readRecipeList(context);
  if (read.state === 'failed') {
    return refuse(`The variants could not be read: ${read.cause}`);
  }
  const name = actionName(run);
  const found = rowActions(row.kind, read.recipes).find((each) => each.kind === 'recipe' && each.recipe.name === run.recipe);
  const offered = found?.kind === 'recipe' ? offeredVariants(found.variants, read.disabled) : [];
  if (offered.every((variant) => variant.name === run.variant)) {
    void vscode.window.showInformationMessage(`${name} has no other variant to be queued in.`);
    return undefined;
  }
  const variant = await pickVariant(`Variant of ${placeName(queue, place)}`, name, offered, read.disabled, run.variant, 'Kept now');
  return variant?.name === run.variant ? undefined : variant?.name;
}

/**
 * Why the stopped action at `place` cannot be run again, in words for the user, or undefined where it
 * can: a run started by hand may stand there in a variant the queue does not take. A variant or
 * a recipe the recipes hold no more refuses nothing, being met as the action starts.
 */
export function againRefusal(context: vscode.ExtensionContext, { action: { run } }: QueuePlace): string | undefined {
  const read = run.kind === 'recipe' ? readRecipeList(context) : undefined;
  if (run.kind !== 'recipe' || read === undefined || read.state === 'failed') {
    return undefined;
  }
  const variant = read.recipes.find((each) => each.name === run.recipe)?.variants.find((each) => each.name === run.variant);
  return variant === undefined ? undefined : queueRefusal(actionName(run), variant, read.disabled);
}

/** Asks for the typed text of the action at `place` in the input panel, opened on the one it holds, and gives it back with its placeholder's name. */
export async function askOtherText(context: vscode.ExtensionContext, { action }: QueuePlace): Promise<{ name: string; text: string } | undefined> {
  const name = typedName(action);
  if (name === undefined) {
    return undefined;
  }
  const text = await askInPanel(context, PANEL_VALUES[name] ?? TEXT_TITLE, PROMPTS[name]?.prompt ?? name, action.values[name], OPTIONAL_PLACEHOLDERS.includes(name));
  return text === undefined ? undefined : { name, text };
}

/**
 * Asks which action of another row of `queue` the one at `place` waits for, out of those not done
 * yet, or for none where it has a wait now; gives back the id picked, undefined in it for none. An
 * action that would close a circle is listed too, its refusal naming the rows and actions.
 */
export async function askWait(queue: Queue, place: QueuePlace): Promise<{ waitsFor: string | undefined } | undefined> {
  const { row, action } = place;
  const others = queue.rows.filter((each) => each !== row);
  const choices = others.flatMap((other) =>
    other.actions.flatMap((each, at): Choice<{ waitsFor: string | undefined }>[] => {
      if (countsAsDone(each.state)) {
        return [];
      }
      const subject = subjectOf(each);
      return [
        {
          label: actionName(each.run),
          description: `${other.kind === 'mission' ? 'Mission' : 'Idea'} · ${rowName(other)}`,
          detail: [
            `Action ${at + 1} of ${other.actions.length}`,
            STATE_WORDS[each.state],
            ...(subject === undefined ? [] : [subject]),
            ...(each.id === action.waitsFor ? ['Waited for now'] : []),
          ].join(' · '),
          value: { waitsFor: each.id },
        },
      ];
    }),
  );
  if (action.waitsFor !== undefined) {
    choices.unshift({ label: NO_WAIT, value: { waitsFor: undefined } });
  }
  if (choices.length === 0) {
    void vscode.window.showInformationMessage(NOTHING_TO_WAIT_FOR);
    return undefined;
  }
  return pick(`What ${placeName(queue, place)} waits for`, 'It starts only once the action picked is done', choices);
}
