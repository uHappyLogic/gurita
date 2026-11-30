// The step a mission's workflow diagram fills, the step to run next, chosen from the mission's
// state as `missions.py live` prints it, the facts of its documents that read, and the number of
// `Requirements-review:` commits git holds for it. The diagram shows the choices a person makes as
// seven steps in one line: define, first review round, additional review round, derive tasks,
// execute tasks, follow up tasks, and finish, the additional review round and follow up tasks
// optional. A mission's first review round is behind it once git holds one review commit for it.
// An open question outranks a remaining task: while a question lacks alternatives or a pick,
// whatever the mission's tasks, `first review round` while git holds no review commit and
// `additional review round` once it holds one or more; `derive tasks` when every open question has
// a pick; `execute tasks` when no question is open and tasks remain; `finish` for a started mission
// with no open question and no task; and for a defined mission with neither, `derive tasks` once a
// review commit stands and `first review round` while none does. Define and follow up tasks are
// never chosen. A review pass that changed nothing leaves no commit and so is not counted. No step
// is chosen when a document the choice needs did not read, or when the git read the choice needs
// failed. While a run the extension started goes for a mission, its diagram, the recipes its page
// lists, and its side-bar row's step follow instead the step the running recipe's `Stage:` line
// declares, kept in memory beside the run's terminal (`runningWorkflow`); once no run goes, the
// choice above alone decides, as it does while the running recipe declares no step. The additional
// review round's block carries the count of the review commits beyond the first once git holds two
// or more, read for every mission whatever its step. The same count chooses the pane a mission's
// page opens on beneath its two pane headers: Tasks when git holds at least one review commit for
// the mission and no question is open, and Open questions otherwise, a failed git read or a
// question document that did not read included. Beside the review commits, while the step chosen
// is the first review round, git is read for a `Starting-state: <path>` commit of the mission, the
// commit the first line of `Review requirements` lands: once one stands, whoever made it, the
// mission's first run is made (`firstRunMade`), and its page lists the additional review round's
// recipes in place of the first review round's (`stageRecipes` in `recipes.ts`); a starting-state
// line that committed nothing, or a git read that failed, leaves the first run unmade. While a run
// goes, the running recipe's step decides the list alone. This module imports nothing from
// `vscode`.

import { execFile } from 'node:child_process';
import { DocumentFacts } from './documents';

/** The diagram's seven blocks, in the order the flow runs through them. */
export const WORKFLOW_STEPS = [
  'define',
  'first-review',
  'additional-review',
  'derive',
  'execute',
  'follow-up',
  'finish',
] as const;

/** One block of the workflow diagram. */
export type WorkflowStep = (typeof WORKFLOW_STEPS)[number];

/** The blocks of the steps a mission may skip, drawn with a dashed border. */
export const OPTIONAL_STEPS: readonly WorkflowStep[] = ['additional-review', 'follow-up'];

/** The subject marker of the commit a review pass that changed something lands. */
export const REVIEW_MARKER = 'Requirements-review:';

/** The subject marker of the commit a starting-state pass that changed something lands. */
export const STARTING_STATE_MARKER = 'Starting-state:';

/**
 * The step to run next for a mission in state `state` with the document facts `facts`, each left
 * out when its file did not read, and `reviews` the number of review commits git holds for it,
 * undefined when the read failed. Undefined when no step can be chosen.
 */
export function nextStep(state: string, facts: DocumentFacts, reviews?: number): WorkflowStep | undefined {
  if (facts.questionsEmpty === undefined) {
    return undefined;
  }
  if (!facts.questionsEmpty) {
    if (facts.lacksAlternatives || facts.lacksPick) {
      if (reviews === undefined) {
        return undefined;
      }
      return reviews >= 1 ? 'additional-review' : 'first-review';
    }
    return 'derive';
  }
  if (facts.tasksRemain === undefined) {
    return undefined;
  }
  if (facts.tasksRemain) {
    return 'execute';
  }
  if (state === 'started') {
    return 'finish';
  }
  if (state !== 'defined' || reviews === undefined) {
    return undefined;
  }
  return reviews >= 1 ? 'derive' : 'first-review';
}

/**
 * The count the additional review round's block carries: the review commits beyond the first,
 * undefined while git holds at most one or when it could not be read.
 */
export function additionalRounds(reviews: number | undefined): number | undefined {
  return reviews !== undefined && reviews >= 2 ? reviews - 1 : undefined;
}

/** The number of lines of a `git log --format=%s` print that are exactly `<marker> <missionPath>`. */
function countSubjects(print: string, marker: string, missionPath: string): number {
  const subject = `${marker} ${missionPath}`;
  return print.split('\n').filter((line) => line.replace(/\r$/, '').trim() === subject).length;
}

/** The number of lines of a `git log --format=%s` print that are the review subject of the mission at `missionPath`. */
export function countReviewSubjects(print: string, missionPath: string): number {
  return countSubjects(print, REVIEW_MARKER, missionPath);
}

/** The number of lines of a `git log --format=%s` print that are the starting-state subject of the mission at `missionPath`. */
export function countStartingStateSubjects(print: string, missionPath: string): number {
  return countSubjects(print, STARTING_STATE_MARKER, missionPath);
}

/**
 * The number of `<marker> <missionPath>` commits reachable from `HEAD` in the project at `root`,
 * found by a `git log --grep` on the subject and counted by `count`, undefined when git could not
 * be read.
 */
function subjectCount(
  root: string,
  marker: string,
  missionPath: string,
  count: (print: string, missionPath: string) => number,
  git: string,
): Promise<number | undefined> {
  const subject = `${marker} ${missionPath}`;
  return new Promise((resolve) => {
    execFile(
      git,
      ['log', '--no-merges', '--format=%s', '--fixed-strings', `--grep=${subject}`],
      { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => {
        resolve(error ? undefined : count(stdout, missionPath));
      },
    );
  });
}

/**
 * The number of `Requirements-review: <missionPath>` commits reachable from `HEAD` in the project
 * at `root`, undefined when git could not be read.
 */
export function reviewCount(root: string, missionPath: string, git = 'git'): Promise<number | undefined> {
  return subjectCount(root, REVIEW_MARKER, missionPath, countReviewSubjects, git);
}

/**
 * Whether git holds a `Starting-state: <missionPath>` commit reachable from `HEAD` in the project
 * at `root`, whoever made it, undefined when git could not be read.
 */
export async function startingStateCommitted(root: string, missionPath: string, git = 'git'): Promise<boolean | undefined> {
  const count = await subjectCount(root, STARTING_STATE_MARKER, missionPath, countStartingStateSubjects, git);
  return count === undefined ? undefined : count >= 1;
}

/** One of the two panes beneath a mission page's pane headers: Open questions or Tasks. */
export type MissionPane = 'questions' | 'tasks';

/**
 * The pane a mission's page opens on, for the document facts `facts` and `reviews` the number of
 * review commits git holds for the mission, undefined when the read failed: `tasks` (Remaining
 * tasks) when git holds at least one and the question document read with no question open, and
 * `questions` (Open questions) otherwise.
 */
export function defaultPane(facts: DocumentFacts, reviews: number | undefined): MissionPane {
  return reviews !== undefined && reviews >= 1 && facts.questionsEmpty === true ? 'tasks' : 'questions';
}

/**
 * What a mission's page draws from its state, its documents' facts, and git's review commits: the
 * diagram's filled block and the count its additional review round carries, each left out when
 * there is none, the pane the page opens on, and, while the first review round is filled, whether
 * its first run is made, a `Starting-state:` commit standing for it, left out when it is not.
 */
export interface MissionWorkflow {
  step?: WorkflowStep;
  additionalRounds?: number;
  defaultPane: MissionPane;
  firstRunMade?: true;
}

/**
 * What the page and the side-bar row of a mission draw while a run the extension started goes for
 * it: `workflow` with its step replaced by `stage`, the step the running recipe's `Stage:` line
 * declares, so the diagram fills that block and the page lists that step's recipes, whether the
 * first run is made dropped so a starting-state commit the run lands moves no recipe off the list;
 * `workflow` as the documents and the review commits chose it when `stage` is undefined, no run
 * going or the running recipe declaring no step. The count and the default pane stay as chosen.
 */
export function runningWorkflow(workflow: MissionWorkflow, stage: WorkflowStep | undefined): MissionWorkflow {
  if (stage === undefined) {
    return workflow;
  }
  const running: MissionWorkflow = { ...workflow, step: stage };
  delete running.firstRunMade;
  return running;
}

/**
 * What the page of a mission draws from git's review commits, read once through `readReviews`, and,
 * only while the step chosen is the first review round, from its starting-state commit, read once
 * through `readStartingState`, a failed read leaving the first run unmade.
 */
export async function missionWorkflow(
  state: string,
  facts: DocumentFacts,
  readReviews: () => Promise<number | undefined>,
  readStartingState: () => Promise<boolean | undefined> = async () => false,
): Promise<MissionWorkflow> {
  const reviews = await readReviews();
  const step = nextStep(state, facts, reviews);
  const rounds = additionalRounds(reviews);
  const made = step === 'first-review' && (await readStartingState()) === true;
  return {
    ...(step === undefined ? {} : { step }),
    ...(rounds === undefined ? {} : { additionalRounds: rounds }),
    defaultPane: defaultPane(facts, reviews),
    ...(made ? { firstRunMade: true as const } : {}),
  };
}
