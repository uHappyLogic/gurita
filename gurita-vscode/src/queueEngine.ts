// The queue's engine: what starts the queued actions as they fall due and marks what became of them.
// Each time something may have made an action due, a change made in the queue's window, the end of a
// run, a re-read the session's live read keeps, or an edit in the Settings window, it takes the
// actions `dueActions` gives, from the top row to the bottom one, and starts every one whose mission
// or idea has no run going, however many runs already go. An action is started as its button starts
// it, through the same functions, by the path of its row and with the values it was queued with, in
// its kept variant as the recipes hold it at that moment, or in the recipe's default where they hold
// no variant of that name any more. One whose variant cannot be queued, or cannot be run there at
// all, stays waiting and is looked at again the next time.
//
// Nothing is started before the re-read a run's end sets off has settled, since the task run and
// Auto-assign take their tasks from the session's live read. An action is marked running in the
// stored queue before its run starts, so none is ever started twice, and done or stopped from its
// run's end as `runs.ts` tells it, by the one `SubjectRun` both are told with. One whose run could
// not be started is marked stopped, with the reason told as the button tells it. The terminal of a run
// started here, and of every run following it, is not shown by itself (`quiet`). A pause holds back
// starts alone: `dueActions` gives none, and the ends of the runs going are marked all the same.

import * as vscode from 'vscode';
import { startOnIdea } from './ideaWindow';
import { missionAutoAssign, onSessionRead, onStartingSelection, readRecipeList, runListed, sessionRoot, untilReadSettled } from './pane';
import { ActionState, QueuePlace, QueueRow, QueuedEnd, inState, keepQueue, storedQueue } from './queue';
import { rowActions } from './queueActions';
import { placeName } from './queueBoxes';
import { dueActions } from './queueDue';
import { queueRefusal } from './queueVariants';
import { onQueueChanged, postQueue } from './queueWindow';
import { defaultVariant, variantEntry } from './recipes';
import { SubjectRun, SubjectRunEnd, SubjectRunListener, runningIdeas, runningMissions } from './runs';

/** The id of the action each run the queue started belongs to. */
const queuedRuns = new WeakMap<SubjectRun, string>();

/** The id of the action being started, from just before its start until its run is told as started. */
let starting: string | undefined;

/** Whether the due actions are being started, and whether something may have made another one due since. */
let advancing = false;
let again = false;

/** Has the due actions started from now on, and gives back what `runs.ts` is to tell each run's start and end. */
export function registerQueueEngine(context: vscode.ExtensionContext): SubjectRunListener {
  const look = (): void => void advance(context);
  context.subscriptions.push(onQueueChanged(look), onSessionRead(look), onStartingSelection(look));
  return {
    quiet: () => starting !== undefined,
    started: (run) => {
      if (starting !== undefined) {
        queuedRuns.set(run, starting);
        starting = undefined;
      }
    },
    ended: (run, end) => void runEnded(context, run, end),
  };
}

/** Marks the action `run` belongs to, where the queue started it, as `end` says, and starts what that end, or the mission or idea now free, made due. */
async function runEnded(context: vscode.ExtensionContext, run: SubjectRun, { done, ...stoppedOn }: SubjectRunEnd): Promise<void> {
  const id = queuedRuns.get(run);
  if (id !== undefined) {
    await mark(context, id, done ? 'done' : 'stopped', stoppedOn);
  }
  await advance(context);
}

/** Starts every due action, looking again for as long as something may have made another one due meanwhile. */
async function advance(context: vscode.ExtensionContext): Promise<void> {
  if (advancing) {
    again = true;
    return;
  }
  advancing = true;
  try {
    do {
      again = false;
      if (dueActions(storedQueue(context.workspaceState)).length === 0) {
        continue;
      }
      await untilReadSettled(context);
      const root = sessionRoot();
      if (root === undefined) {
        continue;
      }
      for (const { action } of dueActions(storedQueue(context.workspaceState))) {
        await startDue(context, root, action.id);
      }
    } while (again);
  } finally {
    advancing = false;
  }
}

/** Whether a run goes on the mission or the idea of `row`, whoever started it. */
function busy({ kind, path }: QueueRow): boolean {
  return (kind === 'mission' ? runningMissions() : runningIdeas()).includes(path);
}

/** Starts the action of the id `id`, in the project at `root`, where it is still due, nothing goes on its mission or idea, and its variant can run. */
async function startDue(context: vscode.ExtensionContext, root: string, id: string): Promise<void> {
  const queue = storedQueue(context.workspaceState);
  const place = dueActions(queue).find(({ action }) => action.id === id);
  if (place === undefined || busy(place.row)) {
    return;
  }
  const start = startOf(context, root, place);
  if (start === undefined || !(await mark(context, id, 'running'))) {
    return;
  }
  if (busy(place.row)) {
    // A run started by hand while the mark was written goes first.
    await mark(context, id, 'waiting');
    return;
  }
  let refusal: string | undefined;
  starting = id;
  try {
    refusal = start();
  } catch (error) {
    refusal = error instanceof Error ? error.message : String(error);
  }
  const refused = starting !== undefined;
  starting = undefined;
  if (refused) {
    void vscode.window.showErrorMessage(refusal ?? `${placeName(queue, place)} was not started.`);
    await mark(context, id, 'stopped');
  }
}

/**
 * What starts the action at `place` as its button does, giving back the words a refusal is told in, or
 * undefined where it cannot be started now: the recipes cannot be read or no longer hold its recipe,
 * or neither its kept variant nor, that one gone, the recipe's default can be queued.
 */
function startOf(context: vscode.ExtensionContext, root: string, { row, action }: QueuePlace): (() => string | undefined) | undefined {
  const { run, values } = action;
  const { kind, path } = row;
  if (run.kind === 'autoAssign') {
    return kind === 'mission' ? () => missionAutoAssign(context, root, path) : undefined;
  }
  const read = readRecipeList(context, root);
  if (read.state === 'failed') {
    return undefined;
  }
  const offered = rowActions(kind, read.recipes).flatMap((each) => (each.kind === 'recipe' && each.recipe.name === run.recipe ? [each] : []))[0];
  if (offered === undefined) {
    return undefined;
  }
  const { name, recipe, variants } = offered;
  const variant = variants.find((each) => each.name === run.variant) ?? variants.find((each) => each.name === defaultVariant(recipe).name);
  if (variant === undefined || queueRefusal(name, variant, read.disabled) !== undefined) {
    return undefined;
  }
  if (kind === 'idea') {
    return () => {
      void startOnIdea(context, root, path, { name: recipe.name, variant: variant.name, lines: [...variant.lines] }, values);
      return undefined;
    };
  }
  const entry = variantEntry(recipe, variant, ['path', ...Object.keys(values)]);
  return entry === undefined || entry.kind === 'unknown' ? undefined : () => runListed(context, root, path, entry, variant.name, values);
}

/** Marks the action of the id `id` in the queue as it is stored now, draws the window from it, and tells whether it could be kept, a failure told to the user. */
async function mark(context: vscode.ExtensionContext, id: string, state: ActionState, end?: QueuedEnd): Promise<boolean> {
  let kept = true;
  try {
    await keepQueue(context.workspaceState, inState(storedQueue(context.workspaceState), id, state, end));
  } catch (error) {
    kept = false;
    void vscode.window.showErrorMessage(`The queue could not be kept: ${error instanceof Error ? error.message : String(error)}`);
  }
  postQueue(context);
  return kept;
}
