// What the user is asked as a node of the canvas is changed: its typed text, edited in the input panel
// opened on the text it holds, the other node a wait on is to be set or taken away, picked from a list
// naming each node's mission or idea beside it, and the other node of its own mission or idea it is to run
// before or after, given back as the line that fixes that order. A condition stands in either list once for
// each of its exits, named with the outcome, so that both are reached as the one of an action is. All of it works by keyboard. Whether a waiting node can
// run in a variant picked in its settings, and whether a stopped one can be run again in the variant it
// holds, is told here too, with nothing asked. As in `queueAdding.ts`, nothing here
// changes the queue: the change is made on the queue as it stands once all was given. A pick dismissed or
// a panel closed changes nothing.

import * as vscode from 'vscode';
import { subjectKey } from './canvasDue';
import { nodeName } from './canvasPosted';
import { ActionState, CanvasNode, CanvasQueue, OUTCOMES, Outcome, countsAsDone, isCondition } from './canvasQueue';
import { OUTCOME_WORDS, actionName, exitName, subjectName, subjectOf, typedName } from './canvasWords';
import { goneAhead } from './canvasWork';
import { readRecipeList } from './pane';
import { recipeAction } from './queueActions';
import { Choice, askText, pick } from './queueAdding';
import { queueRefusal } from './queueVariants';

/** The entry of a wait on a node removed since, what stands beside each node waited for now, and what is told when there is none to pick. */
export const REMOVED_NODE = 'An action no longer in the queue';
export const WAITED_FOR = 'Waited for now, picking it takes the wait away';
export const NOTHING_TO_WAIT_FOR = 'The queue holds no other action still to be done.';
/** What is told when a node has none of its own mission or idea beside it to run before or after. */
export const NOTHING_TO_ORDER = 'The queue holds no other action of the same mission or idea whose order with this one is still open.';

const STATE_WORDS: Readonly<Record<ActionState, string>> = { waiting: 'Waiting', running: 'Running', done: 'Done', stopped: 'Stopped', skipped: 'Skipped', notRecorded: 'Not recorded' };

/** Why the waiting `node` cannot run its recipe in the variant named `name` from now on, in words for the user, or undefined where it can. */
export function variantRefusal(context: vscode.ExtensionContext, { run }: Pick<CanvasNode, 'run'>, name: string): string | undefined {
  const read = readRecipeList(context);
  if (read.state === 'failed') {
    return `the variants could not be read. ${read.cause}`;
  }
  const variant = run.kind === 'recipe' ? recipeAction(read.recipes, run.recipe)?.variants.find((each) => each.name === name) : undefined;
  return variant === undefined ? 'the action has no such variant any more.' : queueRefusal(actionName(run), variant, read.disabled);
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

/** What tells `node` from the others of its mission or idea in a list: its turn there, its state, its subject, and `more`. */
function toldApart({ nodes }: CanvasQueue, node: CanvasNode, more: readonly string[] = []): string {
  const own = nodes.filter((other) => subjectKey(other.subject) === subjectKey(node.subject));
  const subject = subjectOf(node);
  return [`Action ${own.indexOf(node) + 1} of ${own.length} added there`, STATE_WORDS[node.state], ...(subject === undefined ? [] : [subject]), ...more].join(' · ');
}

/** The exits a line can be picked to leave `node` by: that of each outcome of a condition, or the one of an action, which has no outcome to name. */
function exitsOf(node: CanvasNode): readonly (Outcome | undefined)[] {
  return isCondition(node) ? OUTCOMES : [undefined];
}

/** `exit` as a picked line names it, nothing for that of an action. */
function leaving(exit: Outcome | undefined): { readonly exit?: Outcome } {
  return exit === undefined ? {} : { exit };
}

/** A wait picked for a node: the id of the other one, the exit of it where that is a condition, and whether it is waited for now, so that the pick takes that wait away. */
export interface PickedWait {
  readonly from: string;
  readonly exit?: Outcome;
  readonly waited: boolean;
}

/**
 * Asks which other node of `queue` a wait of `node` is to be set on or taken away from, out of those
 * still to be done and those it waits for now, one removed since included, a condition by each of its
 * exits. A node that would close a circle is listed too, its refusal naming the nodes, and so is the
 * other exit of a condition the node follows already.
 */
export async function askWait(queue: CanvasQueue, node: CanvasNode): Promise<PickedWait | undefined> {
  const choices = queue.nodes.flatMap((each): Choice<PickedWait>[] =>
    exitsOf(each).flatMap((exit) => {
      const waited = node.waitsFor.includes(each.id) && node.exits?.[each.id] === exit;
      if (each.id === node.id || (countsAsDone(each.state) && !waited)) {
        return [];
      }
      return [
        {
          label: exitName(each.run, exit),
          description: `${each.subject.kind === 'mission' ? 'Mission' : 'Idea'} · ${subjectName(each.subject)}`,
          detail: toldApart(queue, each, waited ? [WAITED_FOR] : []),
          value: { from: each.id, ...leaving(exit), waited },
        },
      ];
    }),
  );
  choices.push(...goneAhead(queue, node).map((from) => ({ label: REMOVED_NODE, detail: WAITED_FOR, value: { from, waited: true } })));
  if (choices.length === 0) {
    void vscode.window.showInformationMessage(NOTHING_TO_WAIT_FOR);
    return undefined;
  }
  return pick(`What ${nodeName(queue, node)} waits for`, 'It starts only once every action it waits for is done', choices);
}

/** The line that fixes the order of two nodes: the one of the id `to` waits for the one of the id `from`, on the outcome `exit` where that is a condition. */
export interface PickedOrder {
  readonly from: string;
  readonly exit?: Outcome;
  readonly to: string;
}

/**
 * Asks which other node of its own mission or idea the waiting `node` is to run before or after, and gives
 * back the line that has it so. It can run after each one still to be done and before each one still
 * waiting, but where that line stands already; what follows a condition follows on one of its outcomes, each listed. An order that would close a circle is listed too, its
 * refusal naming the nodes.
 */
export async function askOrder(queue: CanvasQueue, node: CanvasNode): Promise<PickedOrder | undefined> {
  const choices = queue.nodes.flatMap((each): Choice<PickedOrder>[] => {
    if (each.id === node.id || subjectKey(each.subject) !== subjectKey(node.subject)) {
      return [];
    }
    const detail = toldApart(queue, each);
    const after = countsAsDone(each.state) || node.waitsFor.includes(each.id) ? [] : exitsOf(each);
    const before = each.state !== 'waiting' || each.waitsFor.includes(node.id) ? [] : exitsOf(node);
    return [
      ...after.map((exit) => ({ label: `After ${exitName(each.run, exit)}`, detail, value: { from: each.id, ...leaving(exit), to: node.id } })),
      ...before.map((exit) => ({ label: `Before ${actionName(each.run)}${exit === undefined ? '' : `, on ${OUTCOME_WORDS[exit]}`}`, detail, value: { from: node.id, ...leaving(exit), to: each.id } })),
    ];
  });
  if (choices.length === 0) {
    void vscode.window.showInformationMessage(NOTHING_TO_ORDER);
    return undefined;
  }
  return pick(`When ${nodeName(queue, node)} runs`, `The other action of ${subjectName(node.subject)} it runs before or after`, choices);
}
