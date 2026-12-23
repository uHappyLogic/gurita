// The read of the project's ideas, the one the side-bar view, the idea windows, and the Discord
// bridge draw from. An idea is listed exactly when it is a directory directly under `ideas/` at the
// top level of the git work tree that holds an `idea.md` (`ideas/*/idea.md`), tracked by git or not;
// an idea standing anywhere else is not listed, though the idea skills take it. Each is kept with
// its path, as `--idea` takes it, its trailing slash included, the parts of its document as
// `ideaDocument.ts` parses them, its title, its path standing for a missing or blank one, and its
// state, the first of these that holds:
//
// - **handed over**, told from the handover mark alone;
// - **no review recorded**, while git holds no `Idea-review:` commit naming the idea's path,
//   whatever questions stand, a pass that changed nothing leaving no commit;
// - **open questions standing**, with their count;
// - **reviewed**, with no open question standing.
//
// Where what the state rests on did not read, git's log or the open questions part, it is unread,
// with the cause. The documents are read as they stand in the work tree, and whether one holds an
// uncommitted change is neither read nor told. An `ideas/` that stands but cannot be read fails the
// whole read and is never taken as holding no idea, since what is kept for an idea elsewhere is
// removed once the idea is gone. This module imports nothing from `vscode`.

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { IDEA_NAME, IdeaDocument, parseIdeaDocument, readIdeaDocument } from './ideaDocument';

/** The directory at the top level of the work tree whose own directories are the ideas. */
export const IDEAS_DIRECTORY = 'ideas';

/** The subject marker of the commit a review pass that changed an idea lands. */
export const IDEA_REVIEW_MARKER = 'Idea-review:';

/** What an idea is at, as its row tells it apart, or why that could not be told. */
export type IdeaState =
  | { state: 'handed-over' }
  | { state: 'no-review' }
  | { state: 'open-questions'; count: number }
  | { state: 'reviewed' }
  | { state: 'unread'; cause: string };

/** One idea of the project. */
export interface Idea {
  /** Its directory relative to the top level of the work tree, with its trailing slash, as `--idea` takes it. */
  path: string;
  /** Its document's title, or its path where the document opens with none or a blank one. */
  title: string;
  /** Its document's parts, each read or failed on its own. */
  document: IdeaDocument;
  state: IdeaState;
}

/** The outcome of reading the project's ideas, in the order of their directories' names. */
export type IdeasRead = { state: 'read'; ideas: Idea[] } | { state: 'failed'; cause: string };

/** The paths git holds an `Idea-review:` commit for, or the cause its log could not be read. */
export type ReviewedRead = { state: 'read'; paths: ReadonlySet<string> } | { state: 'failed'; cause: string };

/** Whether `error` says that nothing stands at the path read. */
function absent(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/** Whether the directory entry at `directory` holds an `idea.md`; one that cannot be looked at counts, its document then telling why. */
function holdsIdea(directory: string): boolean {
  try {
    return fs.statSync(path.join(directory, IDEA_NAME)).isFile();
  } catch (error) {
    return !absent(error);
  }
}

/**
 * The paths of the ideas of the project at `root`, in the order of their directories' names: the
 * directories directly under `ideas/` that hold an `idea.md`, none when no `ideas/` stands. It throws when `ideas/` stands but
 * cannot be read.
 */
export function findIdeas(root: string): string[] {
  const ideas = path.join(root, IDEAS_DIRECTORY);
  let names: string[];
  try {
    names = fs.readdirSync(ideas);
  } catch (error) {
    if (absent(error)) {
      return [];
    }
    throw error;
  }
  return names
    .filter((name) => holdsIdea(path.join(ideas, name)))
    .sort()
    .map((name) => `${IDEAS_DIRECTORY}/${name}/`);
}

/** The idea paths the `Idea-review: <path>` subjects of a `git log --format=%s` print name. */
export function parseReviewed(print: string): Set<string> {
  const paths = new Set<string>();
  for (const line of print.split('\n')) {
    const subject = line.trim();
    if (subject.startsWith(`${IDEA_REVIEW_MARKER} `)) {
      paths.add(subject.slice(IDEA_REVIEW_MARKER.length + 1));
    }
  }
  return paths;
}

function runGit(git: string, args: string[], root: string): Promise<{ stdout: string } | { cause: string }> {
  return new Promise((resolve) => {
    execFile(git, args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      const printed = (stderr ?? '').trim();
      resolve(error ? { cause: printed !== '' ? printed : error.message } : { stdout });
    });
  });
}

/**
 * The idea paths an `Idea-review:` commit reachable from `HEAD` names in the project at `root`,
 * none in a repository with no commit yet, read by one `git log` whatever the number of ideas.
 */
export async function readReviewed(root: string, git = 'git'): Promise<ReviewedRead> {
  const log = await runGit(git, ['log', '--no-merges', '--format=%s', '--fixed-strings', `--grep=${IDEA_REVIEW_MARKER}`], root);
  if ('stdout' in log) {
    return { state: 'read', paths: parseReviewed(log.stdout) };
  }
  // `git log` fails where no commit stands yet, which is no review recorded and not a failed read.
  const commits = await runGit(git, ['rev-list', '--all', '--max-count=1'], root);
  if ('stdout' in commits && commits.stdout.trim() === '') {
    return { state: 'read', paths: new Set() };
  }
  return { state: 'failed', cause: log.cause };
}

/** Whether an idea gone from the work tree had been handed over, and as which mission where its mark names one, or the cause that could not be read. */
export type RemovedHandoverRead = { state: 'read'; handedOver: boolean; mission?: string } | { state: 'failed'; cause: string };

/**
 * Whether the idea at `ideaPath`, whose document no longer stands in the work tree of the project at
 * `root`, had been handed over: told by the mark in the last document git holds of it, the one at
 * `HEAD` where its removal is not committed, else the one its removal's commit took away. An idea git
 * never held had not.
 */
export async function readRemovedHandover(root: string, ideaPath: string, git = 'git'): Promise<RemovedHandoverRead> {
  const file = `${ideaPath}${IDEA_NAME}`;
  const marked = (text: string): RemovedHandoverRead => {
    const { handover } = parseIdeaDocument(text);
    return { state: 'read', handedOver: handover !== undefined, ...handover };
  };
  const held = await runGit(git, ['show', `HEAD:${file}`], root);
  if ('stdout' in held) {
    return marked(held.stdout);
  }
  const removal = await runGit(git, ['log', '-1', '--no-show-signature', '--no-renames', '--diff-filter=D', '--format=%H', '--', `:(literal)${file}`], root);
  if ('cause' in removal) {
    return { state: 'failed', cause: removal.cause };
  }
  const commit = removal.stdout.trim();
  if (commit === '') {
    return { state: 'read', handedOver: false };
  }
  const last = await runGit(git, ['show', `${commit}^:${file}`], root);
  return 'stdout' in last ? marked(last.stdout) : { state: 'failed', cause: last.cause };
}

/** The state of the idea at `ideaPath` whose document reads as `document`, against the reviews git holds. */
export function ideaState(ideaPath: string, document: IdeaDocument, reviewed: ReviewedRead): IdeaState {
  if (document.handover !== undefined) {
    return { state: 'handed-over' };
  }
  if (reviewed.state === 'failed') {
    return { state: 'unread', cause: reviewed.cause };
  }
  if (!reviewed.paths.has(ideaPath)) {
    return { state: 'no-review' };
  }
  if (document.questions.state === 'failed') {
    return { state: 'unread', cause: document.questions.message };
  }
  const count = document.questions.content.length;
  return count > 0 ? { state: 'open-questions', count } : { state: 'reviewed' };
}

/**
 * The idea the mission at `mission` was promoted from, out of the read `read`: the one whose handover
 * mark names the mission's path exactly, the first where several do, as the colours pair them, and
 * none where no mark does or the ideas could not be read. What the mission's own files say is not read.
 */
export function missionIdea(read: IdeasRead, mission: string): Idea | undefined {
  return read.state === 'read' ? read.ideas.find((idea) => idea.document.handover?.mission === mission) : undefined;
}

/**
 * The ideas of the project at `root`, each with its document's parts, its title, and its state, or
 * the cause `ideas/` could not be read. Git is read first, so the documents are those standing when
 * the read ends.
 */
export async function readIdeas(root: string, git = 'git'): Promise<IdeasRead> {
  const reviewed = await readReviewed(root, git);
  let paths: string[];
  try {
    paths = findIdeas(root);
  } catch (error) {
    return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
  }
  const ideas: Idea[] = [];
  for (const ideaPath of paths) {
    const read = readIdeaDocument(path.join(root, ideaPath, IDEA_NAME));
    if (read.state === 'read') {
      const { document } = read;
      ideas.push({ path: ideaPath, title: document.title ?? ideaPath, document, state: ideaState(ideaPath, document, reviewed) });
    }
  }
  return { state: 'read', ideas };
}
