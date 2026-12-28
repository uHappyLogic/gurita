// Saving nodes marked on the canvas as a flow: what the user is asked and told as the queue's window has
// them saved. The nodes are taken as they stand when the saving is asked for, those of one idea or
// mission alone, and what of them a flow holds is `savedFlows.ts`'s to say (`flowOfNodes`). Then the name is
// asked for: with flows kept already, one of them is picked, to be replaced, or a new name is typed, and
// a name typed that one of them has says that it takes that one's place. What was left out, since it takes a typed or a picked
// value, is told once the flow is saved. A pick or an input dismissed saves nothing, and nothing here
// changes the queue.

import * as os from 'node:os';
import * as vscode from 'vscode';
import { subjectKey } from './canvasDue';
import type { CanvasQueue } from './canvasQueue';
import { named } from './canvasWords';
import { LIST } from './canvasWork';
import { pick, refuse } from './queueAdding';
import { SavedFlow, flowOfNodes, isSavable, readSavedFlows, saveFlow, savedFlowsFile } from './savedFlows';

/** The title the name of a flow is asked for under. */
export const SAVE_FLOW_TITLE = 'Save as a Flow';

/** The entry for a flow under a name of its own, and what stands beside each flow kept already. */
export const NEW_FLOW = 'New flow…';
export const REPLACED = 'Saved already, replaced by the marked actions';

/** What a saving that cannot be made is told behind. */
const NOT_SAVED = 'The flow was not saved';

/** Asks for the name to save a flow under, `kept` being the flows there are; undefined when it is dismissed. */
async function askName(kept: readonly SavedFlow[]): Promise<string | undefined> {
  if (kept.length > 0) {
    const picked = await pick<{ readonly name?: string }>(SAVE_FLOW_TITLE, 'The flow to save the marked actions as', [
      { label: NEW_FLOW, value: {} },
      ...kept.map(({ name }) => ({ label: name, description: REPLACED, value: { name } })),
    ]);
    if (picked === undefined || picked.name !== undefined) {
      return picked?.name;
    }
  }
  const typed = await vscode.window.showInputBox({
    title: SAVE_FLOW_TITLE,
    prompt: 'The name of the flow',
    ignoreFocusOut: true,
    validateInput: (value) => {
      const name = value.trim();
      if (name === '') {
        return 'Type a name, or press Escape to save nothing.';
      }
      return kept.some((flow) => flow.name === name) ? { message: `Takes the place of the saved flow ${name}.`, severity: vscode.InputBoxValidationSeverity.Warning } : undefined;
    },
  });
  const name = typed?.trim();
  return name === '' ? undefined : name;
}

/** Tells `why` nothing was saved. */
function notSaved(why: string): false {
  refuse(`${NOT_SAVED}: ${why}`);
  return false;
}

/** Saves the nodes of `queue` whose ids `marked` holds as a flow under the name the user gives, tells what was saved or why nothing was, and gives back whether a flow was saved. */
export async function saveMarked(queue: CanvasQueue, marked: readonly unknown[]): Promise<boolean> {
  const nodes = queue.nodes.filter(({ id }) => marked.includes(id));
  if (nodes.length === 0) {
    return notSaved('none of the marked actions is in the queue any more.');
  }
  if (new Set(nodes.map(({ subject }) => subjectKey(subject))).size > 1) {
    return notSaved('the marked actions belong to more than one mission or idea.');
  }
  const flow = flowOfNodes(nodes);
  if (flow.nodes.length === 0) {
    return notSaved('every marked action needs a typed or picked value, which no flow holds.');
  }
  const file = savedFlowsFile(os.homedir());
  try {
    const name = await askName(readSavedFlows(file));
    if (name === undefined) {
      return false;
    }
    saveFlow(file, { name, ...flow });
    const left = nodes.filter((node) => !isSavable(node)).map(named);
    const saved = `The flow ${name} was saved with ${flow.nodes.length} ${flow.nodes.length === 1 ? 'action' : 'actions'}.`;
    void vscode.window.showInformationMessage(left.length === 0 ? saved : `${saved} Left out, needing a typed or picked value: ${LIST.format(left)}.`);
    return true;
  } catch (error) {
    return notSaved(error instanceof Error ? error.message : String(error));
  }
}
