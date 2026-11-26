// The read that gives every remaining task of a mission its assignment: the harness, the model,
// and the effort it runs under now, with the source that gave them named as the runner's task run
// takes it (`pick`, `auto-assign`, or `default`), or none, the task then reading as unassigned.
// Each task is read in one order, its saved pick, then its kept auto-assign result, then the
// default, the first that applies giving the assignment.
//
// A saved pick applies by the mission's path and the task's title, until a `Task-completion:`
// commit for that title follows it: a commit whose committer date is later than the pick's
// `pickedAt`, the two compared as moments whatever offset each is written at, so a commit made at
// or before the moment of the pick leaves it applying. A commit whose date cannot be read follows
// nothing. A pick still applies once the task's brief has changed, marked as made for an earlier
// brief, its stored brief no longer the live one. A kept auto-assign result applies by the title
// and the hash of the brief (`briefHash` in `assignmentStores.ts`): once the brief has changed the
// hash no longer matches and the result no longer applies. The default is the one standing, the
// person's own or the shipped one (`defaultAssignment.ts`).
//
// A pick, a result, or the default naming a harness that is disabled, or a model or an effort that
// harness's list no longer holds, is passed over and the task falls to the next source; a task with
// nothing left to fall to reads as unassigned. Nothing is deleted for it: the read writes nothing,
// so a stored assignment passed over applies again once its harness is enabled or its value is
// back in the list. Nothing checks a model and an effort against each other, any combination the
// lists hold applying, and nothing compares a kept result with the assignment guideline, which the
// read neither takes nor reads.
//
// The commits a pick is read against are the `Task-completion:` commits that changed the mission's
// directory, each title with its committer date, read from `git log` run at the project root
// (`readTaskCompletions`). This module imports nothing from `vscode` and reads no file: the
// extension hands it the stores, the default, the harnesses' states and lists, and the commits.
//
// The task run is handed what this read gives when it starts, and nothing the extension holds is
// read after (`taskRunHanding`, `taskRunArguments`): every remaining task's assignment with its
// source, one `--task` group each on the runner's `loop` command line, and the default, one
// `--default` group, the runner giving it to every title it finds with no group of its own, such as
// a task added or split while it runs. A task with nothing left to fall to is handed no group, and
// the default none while it is passed over, so the run stops before such a task.

import { execFile } from 'node:child_process';
import { KeptResults, SavedPick, SavedPicks, briefHash, keptResult, savedPick } from './assignmentStores';
import type { Assignment } from './defaultAssignment';
import type { HarnessLists, HarnessStates } from './harnessSettings';
import type { RemainingTask } from './tasks';

/** The source that gave a task its assignment, as the runner's task run takes it. */
export type AssignmentSource = 'pick' | 'auto-assign' | 'default';

/** An assignment with the source that gave it. */
export interface SourcedAssignment extends Assignment {
  source: AssignmentSource;
}

/**
 * One remaining task's assignment as it reads now: the assignment that applies, and whether it is a
 * pick made for an earlier brief than the task's live one; or unassigned, nothing being left to fall to.
 */
export type TaskAssignment =
  | { title: string; state: 'assigned'; assignment: SourcedAssignment; earlierBrief: boolean }
  | { title: string; state: 'unassigned' };

/** One `Task-completion:` commit: the title its subject names and its committer date. */
export interface TaskCompletion {
  title: string;
  /** The commit's committer date, in ISO 8601, as git's `%cI` writes it. */
  committedAt: string;
}

/** What a mission's tasks are read against: the two stores, the default, the harnesses, and the task commits. */
export interface AssignmentFacts {
  picks: SavedPicks;
  results: KeptResults;
  /** The default standing, the person's own or the shipped one. */
  defaultAssignment: Assignment;
  states: HarnessStates;
  lists: HarnessLists;
  completions: readonly TaskCompletion[];
}

/** The subject marker of a task's completion commit. */
export const TASK_COMPLETION_MARKER = 'Task-completion:';

/** Whether `assignment` can be taken now: its harness is enabled and its lists hold its model and its effort. */
function usable(assignment: Assignment, states: HarnessStates, lists: HarnessLists): boolean {
  if (states[assignment.harness] !== true) {
    return false;
  }
  const offer = lists[assignment.harness];
  return offer !== undefined && offer.models.includes(assignment.model) && offer.efforts.includes(assignment.effort);
}

/** Whether a `Task-completion:` commit for the pick's title follows it, its committer date later than the pick's moment. */
export function pickFollowed(pick: SavedPick, completions: readonly TaskCompletion[]): boolean {
  const picked = Date.parse(pick.pickedAt);
  return completions.some((completion) => completion.title === pick.title && Date.parse(completion.committedAt) > picked);
}

function sourced(assignment: Assignment, source: AssignmentSource): SourcedAssignment {
  return { harness: assignment.harness, model: assignment.model, effort: assignment.effort, source };
}

/** The assignment of `task` on the mission at `mission`, read against `facts`: its pick, else its kept result, else the default. */
export function taskAssignment(mission: string, task: RemainingTask, facts: AssignmentFacts): TaskAssignment {
  const pick = savedPick(facts.picks, mission, task.title);
  if (pick !== undefined && !pickFollowed(pick, facts.completions) && usable(pick, facts.states, facts.lists)) {
    return { title: task.title, state: 'assigned', assignment: sourced(pick, 'pick'), earlierBrief: pick.brief !== task.brief };
  }
  const result = keptResult(facts.results, mission, task.title);
  if (result !== undefined && result.briefHash === briefHash(task.brief) && usable(result, facts.states, facts.lists)) {
    return { title: task.title, state: 'assigned', assignment: sourced(result, 'auto-assign'), earlierBrief: false };
  }
  if (usable(facts.defaultAssignment, facts.states, facts.lists)) {
    return { title: task.title, state: 'assigned', assignment: sourced(facts.defaultAssignment, 'default'), earlierBrief: false };
  }
  return { title: task.title, state: 'unassigned' };
}

/** The assignment of every remaining task of the mission at `mission`, in the order `tasks` holds them, read against `facts`. */
export function taskAssignments(mission: string, tasks: readonly RemainingTask[], facts: AssignmentFacts): TaskAssignment[] {
  return tasks.map((task) => taskAssignment(mission, task, facts));
}

/**
 * What the task run is handed when it starts, resolved once: one assignment per remaining task
 * that has one, by its title, in the task list's order, and the default the run gives every other
 * title, left out while the default cannot be taken.
 */
export interface TaskRunHanding {
  tasks: { title: string; assignment: SourcedAssignment }[];
  defaultAssignment?: Assignment;
}

/**
 * The hand-over of the task run of the mission at `mission` whose remaining tasks are `tasks`, read
 * against `facts` at the moment the run starts: each task's assignment as `taskAssignment` reads it,
 * its pick, else its kept auto-assign result, else the default, with its source, an unassigned task
 * handed none, a title the list repeats handed once, as its first task reads; and the default
 * standing while its harness is enabled and its lists hold its model and its effort, so that a task
 * the run finds with nothing handed, an unassigned one or one added while it runs, stops it.
 */
export function taskRunHanding(mission: string, tasks: readonly RemainingTask[], facts: AssignmentFacts): TaskRunHanding {
  const handed: TaskRunHanding['tasks'] = [];
  for (const read of taskAssignments(mission, tasks, facts)) {
    if (read.state === 'assigned' && !handed.some((each) => each.title === read.title)) {
      handed.push({ title: read.title, assignment: { ...read.assignment } });
    }
  }
  const standing = facts.defaultAssignment;
  return {
    tasks: handed,
    ...(usable(standing, facts.states, facts.lists) ? { defaultAssignment: { harness: standing.harness, model: standing.model, effort: standing.effort } } : {}),
  };
}

/**
 * The runner's `loop` command with its arguments for the task run of the mission at `mission`,
 * handed `handing`: `--mission` with the mission's path, one `--task TITLE HARNESS MODEL EFFORT
 * SOURCE` group per task handed, in order, and one `--default HARNESS MODEL EFFORT` group while a
 * default is handed, every value one argument of its own, as the runner's command line takes them.
 */
export function taskRunArguments(mission: string, handing: TaskRunHanding): string[] {
  const tasks = handing.tasks.flatMap(({ title, assignment }) => [
    '--task',
    title,
    assignment.harness,
    assignment.model,
    assignment.effort,
    assignment.source,
  ]);
  const standing = handing.defaultAssignment;
  const fallback = standing === undefined ? [] : ['--default', standing.harness, standing.model, standing.effort];
  return ['loop', '--mission', mission, ...tasks, ...fallback];
}

/**
 * The task completions of a `git log --format=%cI%x09%s` print, in the order printed: every line
 * whose subject opens with the `Task-completion:` marker, its title the rest of the subject with
 * its outer whitespace trimmed, beside its committer date. Every other line is passed over.
 */
export function parseTaskCompletions(print: string): TaskCompletion[] {
  const completions: TaskCompletion[] = [];
  for (const raw of print.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const tab = line.indexOf('\t');
    if (tab < 0) {
      continue;
    }
    const committedAt = line.slice(0, tab);
    const subject = line.slice(tab + 1);
    if (!subject.startsWith(TASK_COMPLETION_MARKER) || Number.isNaN(Date.parse(committedAt))) {
      continue;
    }
    const title = subject.slice(TASK_COMPLETION_MARKER.length).trim();
    if (title !== '') {
      completions.push({ title, committedAt });
    }
  }
  return completions;
}

/**
 * The `Task-completion:` commits other than merges that changed the directory of the mission at
 * `missionPath`, its path as `missions.py live` prints it, each with its committer date, read with
 * `git` from the project root `root`; undefined when git could not be read.
 */
export function readTaskCompletions(root: string, missionPath: string, git = 'git'): Promise<TaskCompletion[] | undefined> {
  return new Promise((resolve) => {
    execFile(
      git,
      ['log', '--full-history', '--no-merges', '--format=%cI%x09%s', '--', missionPath],
      { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => {
        resolve(error ? undefined : parseTaskCompletions(stdout));
      },
    );
  });
}
