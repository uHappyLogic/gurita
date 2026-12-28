// How the canvas's queue is kept, and who hears of it. Whatever changes it keeps it here, whole and in
// place of the one `workspaceState` holds: the queue's engine its own marks (`keepCanvas`), and a change
// the user makes, a click on a page during a run included, through `changeCanvas`, which makes it on the
// queue as it is stored by then. Everything that shows the queue hears of each change kept, whoever made
// it, and of each change of the causes the engine holds nodes for (`onCanvasKept`). The engine alone
// hears of the user's changes too (`onCanvasChanged`), since they may have made a node due. The causes
// stand in `queuedWork.ts`, in memory alone, since the engine finds them again (`showHeld`).
//
// The rows of `queue.ts`, which the queue's window still draws, are kept by that window itself. No
// change of them is told here, so none starts anything or shows outside that window.

import * as vscode from 'vscode';
import type { CanvasChange, CanvasRefusal } from './canvasChanges';
import { CanvasQueue, keepCanvasQueue, storedCanvasQueue } from './canvasQueue';
import { Hold, setHeld } from './queuedWork';

/** What is called each time the stored queue, or what its nodes are held for, was changed, by the user or by the engine. */
const keptListeners: (() => void)[] = [];

/** What is called after each change the user made to the stored queue. */
const changeListeners: (() => void)[] = [];

/** Has `listener` stand among `listeners` until the returned disposable is disposed. */
function listen(listeners: (() => void)[], listener: () => void): vscode.Disposable {
  listeners.push(listener);
  return {
    dispose(): void {
      const index = listeners.indexOf(listener);
      if (index >= 0) {
        listeners.splice(index, 1);
      }
    },
  };
}

function call(listeners: readonly (() => void)[]): void {
  for (const listener of [...listeners]) {
    listener();
  }
}

/** Calls `listener` each time a change of the queue is kept, whoever made it, or what its nodes are held for changes, until the returned disposable is disposed. */
export function onCanvasKept(listener: () => void): vscode.Disposable {
  return listen(keptListeners, listener);
}

/** Calls `listener` after each change the user made to the queue (`changeCanvas`), once it is kept, until the returned disposable is disposed. */
export function onCanvasChanged(listener: () => void): vscode.Disposable {
  return listen(changeListeners, listener);
}

/** Keeps `queue` and has it drawn afresh wherever it shows, and tells whether it could be kept, a failure told to the user behind `failed`. */
export async function keepCanvas(context: vscode.ExtensionContext, queue: CanvasQueue, failed = 'The queue could not be kept'): Promise<boolean> {
  try {
    await keepCanvasQueue(context.workspaceState, queue);
  } catch (error) {
    void vscode.window.showErrorMessage(`${failed}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
  call(keptListeners);
  return true;
}

/**
 * Makes `change`, one the user asked for, to the queue as it is stored now and keeps it, a write that
 * fails told behind `failed`. The refusal of a change that cannot be made is given back, for whoever
 * asked for it to tell, and the queue then stands as it was.
 */
export async function changeCanvas(context: vscode.ExtensionContext, failed: string, change: (queue: CanvasQueue) => CanvasChange): Promise<CanvasRefusal | undefined> {
  const changed = change(storedCanvasQueue(context.workspaceState));
  if ('refusal' in changed) {
    return changed.refusal;
  }
  if (await keepCanvas(context, changed.queue, failed)) {
    call(changeListeners);
  }
  return undefined;
}

/** Has the nodes that `holds` names shown as held, each for its cause, and no other one, wherever the queue shows. */
export function showHeld(holds: ReadonlyMap<string, Hold>): void {
  if (setHeld(holds)) {
    call(keptListeners);
  }
}
