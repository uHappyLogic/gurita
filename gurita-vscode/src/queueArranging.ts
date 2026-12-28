// What the user is asked as a node of the canvas is changed: the variant a waiting one runs, picked from
// those the queue offers for its recipe now, its typed text, edited in the input panel opened on the text
// it holds, and the other node a wait on is to be set or taken away, picked from a list naming each
// node's mission or idea beside it. All of it works by keyboard. Whether a stopped node can be run again
// in the variant it holds is told here too, with nothing asked. As in `queueAdding.ts`, nothing here
// changes the queue: the change is made on the queue as it stands once all was given. A pick dismissed or
// a panel closed changes nothing.

import * as vscode from 'vscode';
import { subjectKey } from './canvasDue';
import { nodeName } from './canvasPosted';
import { ActionState, CanvasNode, CanvasQueue, countsAsDone } from './canvasQueue';
import { actionName, subjectName, subjectOf, typedName } from './canvasWords';
import { goneAhead } from './canvasWork';
import { readRecipeList } from './pane';
import { recipeAction } from './queueActions';
import { Choice, askText, pick, pickVariant, refuse } from './queueAdding';
import { offeredVariants, queueRefusal } from './queueVariants';

/** The entry of a wait on a node removed since, what stands beside each node waited for now, and what is told when there is none to pick. */
export const REMOVED_NODE = 'An action no longer in the queue';
export const WAITED_FOR = 'Waited for now, picking it takes the wait away';
export const NOTHING_TO_WAIT_FOR = 'The queue holds no other action still to be done.';

const STATE_WORDS: Readonly<Record<ActionState, string>> = { waiting: 'Waiting', running: 'Running', done: 'Done', stopped: 'Stopped', skipped: 'Skipped', notRecorded: 'Not recorded' };

/** Asks which variant `node` runs from now on, and gives back its name, or undefined where nothing is to change. */
export async function askOtherVariant(context: vscode.ExtensionContext, queue: CanvasQueue, node: CanvasNode): Promise<string | undefined> {
  const { run } = node;
  if (run.kind !== 'recipe') {
    return undefined;
  }
  const read = readRecipeList(context);
  if (read.state === 'failed') {
    return refuse(`The variants could not be read: ${read.cause}`);
  }
  const name = actionName(run);
  const offered = offeredVariants(recipeAction(read.recipes, run.recipe)?.variants ?? [], read.disabled);
  if (offered.every((variant) => variant.name === run.variant)) {
    void vscode.window.showInformationMessage(`${name} has no other variant to be queued in.`);
    return undefined;
  }
  const variant = await pickVariant(`Variant of ${nodeName(queue, node)}`, name, offered, read.disabled, run.variant, 'Kept now');
  return variant?.name === run.variant ? undefined : variant?.name;
}

/**
 * Why the stopped `node` cannot be run again, in words for the user, or undefined where it
 * can: a run started by hand may stand there in a variant the queue does not take. A variant or
 * a recipe the recipes hold no more refuses nothing, being met as the action starts, and neither does
 * a variant the queue itself already ran another one in place of.
 */
export function againRefusal(context: vscode.ExtensionContext, { run, ranIn }: Pick<CanvasNode, 'run' | 'ranIn'>): string | undefined {
  const read = run.kind === 'recipe' && ranIn === undefined ? readRecipeList(context) : undefined;
  if (run.kind !== 'recipe' || read === undefined || read.state === 'failed') {
    return undefined;
  }
  const variant = read.recipes.find((each) => each.name === run.recipe)?.variants.find((each) => each.name === run.variant);
  return variant === undefined ? undefined : queueRefusal(actionName(run), variant, read.disabled);
}

/** Asks for the typed text of `node` in the input panel, opened on the one it holds, and gives it back with its placeholder's name. */
export async function askOtherText(context: vscode.ExtensionContext, node: CanvasNode): Promise<{ name: string; text: string } | undefined> {
  const name = typedName(node);
  if (name === undefined) {
    return undefined;
  }
  const text = await askText(context, name, node.values[name]);
  return text === undefined ? undefined : { name, text };
}

/** A wait picked for a node: the id of the other one, and whether it is waited for now, so that the pick takes that wait away. */
export interface PickedWait {
  readonly from: string;
  readonly waited: boolean;
}

/**
 * Asks which other node of `queue` a wait of `node` is to be set on or taken away from, out of those
 * still to be done and those it waits for now, one removed since included. A node that would close a
 * circle is listed too, its refusal naming the nodes.
 */
export async function askWait(queue: CanvasQueue, node: CanvasNode): Promise<PickedWait | undefined> {
  const choices = queue.nodes.flatMap((each): Choice<PickedWait>[] => {
    const waited = node.waitsFor.includes(each.id);
    if (each.id === node.id || (countsAsDone(each.state) && !waited)) {
      return [];
    }
    const own = queue.nodes.filter((other) => subjectKey(other.subject) === subjectKey(each.subject));
    const subject = subjectOf(each);
    return [
      {
        label: actionName(each.run),
        description: `${each.subject.kind === 'mission' ? 'Mission' : 'Idea'} · ${subjectName(each.subject)}`,
        detail: [
          `Action ${own.indexOf(each) + 1} of ${own.length} added there`,
          STATE_WORDS[each.state],
          ...(subject === undefined ? [] : [subject]),
          ...(waited ? [WAITED_FOR] : []),
        ].join(' · '),
        value: { from: each.id, waited },
      },
    ];
  });
  choices.push(...goneAhead(queue, node).map((from) => ({ label: REMOVED_NODE, detail: WAITED_FOR, value: { from, waited: true } })));
  if (choices.length === 0) {
    void vscode.window.showInformationMessage(NOTHING_TO_WAIT_FOR);
    return undefined;
  }
  return pick(`What ${nodeName(queue, node)} waits for`, 'It starts only once every action it waits for is done', choices);
}
