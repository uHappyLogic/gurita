// What the side-bar view's row of one idea shows, out of the session's live read: its label, the
// idea's title, which is its path where its document opens with none; its description, the idea's
// state in a form short enough for a side bar: `No review recorded`, the count of its open questions
// as a mission's row writes it, such as `3 Q`, `Reviewed`, or `Handed over`; what its icon shows:
// running while a run of it goes, waiting while it waits on the user, which is while a run of it
// stopped, none is going, and the stopped run's terminal is still open, and idle otherwise, open
// questions standing being no wait; and its tooltip, the title, the path, the state in words, the
// number of its open questions, and whether a run is going. The state that says no review is
// recorded is told from git alone, so its tooltip says that a pass that found nothing to raise or
// list leaves no record. What could not be read is replaced, in its own slot, by the placeholder
// the mission rows use, `?` for the state and `? Q` for the open questions, with the cause in the
// tooltip; the questions' slot stands beside a state told without them, since an idea handed over
// or with no review recorded is known as such whatever its questions read as. While the idea is not
// handed over its row carries the promotion's control, so the tooltip then also names the variant a
// click on it runs, or why none runs, and beneath it, while open questions stand, the line saying how
// many there are and that a promotion leaves them unanswered (`promotionNotice`), a native row having
// no other place for a sentence beside a control; the idea's window shows the same line beside its
// own. The status an idea's window states beside its path is worded here too (`ideaStatus`), out of
// the same states. Which ideas have no row is decided here as well (`ideaHidden`): one handed over as
// a mission that is live, once no run of it goes and none that stopped holds its terminal open. While
// actions of the idea wait in the queue, the description closes on their count and the tooltip on
// their list, as a mission's row does (`canvasWork.ts`), and while something holds it in the queue the idea
// waits on the user, also while a run of it goes, the tooltip naming what holds it. This module imports
// nothing from `vscode`.

import { Idea, IdeaState } from './ideas';
import { QUESTIONS_MARK, RowState, SLOT_SEPARATOR, UNREAD, heldLine } from './missionRows';
import type { QueuedWork } from './canvasWork';
import { DISABLED_DESCRIPTION, REFUSED_DESCRIPTION, StartingOffer, variantValues } from './startingRows';

/** What the extension's in-memory note of an idea's runs says of it. */
export interface IdeaRowRun {
  /** Whether a run of the idea is going. */
  running: boolean;
  /** Whether the idea's last run stopped and its terminal is still open. */
  stopped: boolean;
}

/** The tooltip's line beneath the state of an idea git holds no review of. */
export const NO_REVIEW_HINT = 'A review pass that found nothing to raise or list leaves no record.';

/** One idea's row in the side-bar view. */
export interface IdeaRow {
  /** The idea's path as `--idea` takes it, trailing slash included. */
  path: string;
  /** The idea's title, or its path where it has none. */
  label: string;
  /** The idea's state, the open questions' placeholder while they do not read, and the count of the queued actions while any wait. */
  description: string;
  /** The title, the path, the state, the open questions, the promotion, and the run spelled out, each unread one with its cause, what holds its actions in the queue while one does, and the queued actions while any wait. */
  tooltip: string;
  /** What its icon shows: running, waiting on the user, or idle. */
  state: RowState;
  /** Whether the row carries the promotion's control: only while the idea is not handed over. */
  promotable: boolean;
}

/**
 * Whether the idea `idea` has no row: its handover mark names one of the live missions, whose paths
 * are `live`, and `run` tells neither a run of it going nor a stopped one whose terminal is still
 * open, so that a promotion's row stays until its run waits on no one. A mark naming no live mission,
 * or no path, hides nothing.
 */
export function ideaHidden(idea: Idea, live: ReadonlySet<string>, run: IdeaRowRun): boolean {
  const mission = idea.document.handover?.mission;
  return mission !== undefined && live.has(mission) && !run.running && !run.stopped;
}

/** The state as the row's description writes it. */
function shortState(state: IdeaState): string {
  switch (state.state) {
    case 'handed-over':
      return 'Handed over';
    case 'no-review':
      return 'No review recorded';
    case 'open-questions':
      return `${state.count} ${QUESTIONS_MARK}`;
    case 'reviewed':
      return 'Reviewed';
    case 'unread':
      return UNREAD;
  }
}

/** The state as the row's tooltip spells it out. */
function fullState(state: IdeaState): string {
  switch (state.state) {
    case 'handed-over':
      return 'handed over';
    case 'no-review':
      return `no review recorded\n${NO_REVIEW_HINT}`;
    case 'open-questions':
      return 'open questions standing';
    case 'reviewed':
      return 'reviewed, no open question standing';
    case 'unread':
      return `not read (${state.cause})`;
  }
}

/** An idea's state as its window states it in words, and what its hover text adds, if anything. */
export interface IdeaStatus {
  text: string;
  detail?: string;
}

/** The state `state` as an idea's window states it. */
export function ideaStatus(state: IdeaState): IdeaStatus {
  switch (state.state) {
    case 'handed-over':
      return { text: 'Handed over' };
    case 'no-review':
      return { text: 'No review recorded', detail: NO_REVIEW_HINT };
    case 'open-questions':
      return { text: state.count === 1 ? '1 open question standing' : `${state.count} open questions standing` };
    case 'reviewed':
      return { text: 'Reviewed, no open question standing' };
    case 'unread':
      return { text: 'Status not read', detail: state.cause };
  }
}

/**
 * The line standing beside an idea's promotion while open questions stand in it, saying how many there
 * are and that a promotion leaves them unanswered; undefined with none standing, while they do not
 * read, and once the idea was handed over.
 */
export function promotionNotice(idea: Idea): string | undefined {
  const { questions, handover } = idea.document;
  if (handover !== undefined || questions.state === 'failed' || questions.content.length === 0) {
    return undefined;
  }
  const count = questions.content.length;
  return count === 1 ? '1 open question stands: a promotion leaves it unanswered.' : `${count} open questions stand: a promotion leaves them unanswered.`;
}

/** What the promotion's control runs, as the row's tooltip names it: the variant with its values, or why none runs. */
function promotionLine(promotion: StartingOffer): string {
  if (promotion.state !== 'offered') {
    return `Promote to mission: ${promotion.state === 'disabled' ? DISABLED_DESCRIPTION : REFUSED_DESCRIPTION} (${promotion.cause})`;
  }
  const variant = promotion.variants[promotion.selected];
  const values = variantValues(variant.lines);
  return `Promote to mission: ${variant.name}${values === undefined ? '' : ` (${values})`}`;
}

/**
 * The row of the idea `idea` as the session's live read holds it, `run` what is known of its runs and
 * `promotion`, when given, what the promotion's control on the row runs, and `queued` what the queue
 * holds waiting for it, if anything, and `held` what holds its row there.
 */
export function ideaRow(idea: Idea, run: IdeaRowRun, promotion?: StartingOffer, queued?: QueuedWork, held?: string): IdeaRow {
  const { questions } = idea.document;
  const promotable = idea.document.handover === undefined;
  const notice = promotionNotice(idea);
  const description = [shortState(idea.state), ...(questions.state === 'failed' ? [`${UNREAD} ${QUESTIONS_MARK}`] : []), ...(queued === undefined ? [] : [queued.count])].join(SLOT_SEPARATOR);
  const tooltip = [
    ...(idea.title === idea.path ? [] : [idea.title]),
    idea.path,
    `State: ${fullState(idea.state)}`,
    `Open questions: ${questions.state === 'read' ? questions.content.length : `not read (${questions.message})`}`,
    ...(promotable && promotion !== undefined ? [promotionLine(promotion), ...(notice === undefined ? [] : [notice])] : []),
    `Run: ${run.running ? 'going' : 'not going'}`,
    ...(held === undefined ? [] : [heldLine(held)]),
    ...(queued?.list ?? []),
  ].join('\n');
  const state: RowState = held !== undefined ? 'waiting' : run.running ? 'running' : run.stopped ? 'waiting' : 'idle';
  return { path: idea.path, label: idea.title, description, tooltip, state, promotable };
}
