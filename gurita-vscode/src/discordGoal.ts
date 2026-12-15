// The embed of a mission's status message, the first message of its post in `active-missions`, and
// where the mission's whole goal is read, importing nothing from `vscode`. Nothing here is sent to
// Discord: the embed is composed for the post's keeper, and the one thing read is git, locally. An
// idea's goal stands in its post in `development-ideas` the same way, its `idea.md` in the place of
// `requirements.md` (`readWholeFile`) and its colour the one of its document's state
// (`IDEA_STATE_COLOURS`).
//
// - **The goal** (`cutGoal`) is the `## Goal` body of the mission's `requirements.md`, its own
//   Markdown kept. A goal of up to `GOAL_CAP` characters stands whole; a longer one is cut at the
//   last whole word within them and ended with `(...)`, a single word longer than the cap cut at
//   the cap, so a goal of ordinary length is never cut.
// - **The embed** (`goalEmbed`) holds the goal as its description, coloured by the mission's state
//   (`STATE_COLOURS`), with one line beneath the goal saying where the whole of it is read
//   (`wholeGoalLine`).
// - **The link** (`requirementsLink`) is
//   `https://github.com/<owner>/<repo>/blob/<local branch>/<mission path>/requirements.md`: the
//   repository is read from the remote named `origin`, always, whatever other remote stands
//   (`parseGitHubRemote` over `git remote get-url origin`), and the branch is the one checked out,
//   by its local name (`git symbolic-ref`), so the address changes only when another branch is
//   checked out and no commit changes it.
// - **Where the link would lead nowhere**, the file's repo-relative path stands in its place as
//   plain text, `Whole goal at the machine: <path>`: in a project whose `origin` is missing or is
//   no GitHub address, with no branch checked out, and for a mission whose `requirements.md` is not
//   yet pushed. Pushed is checked locally and nothing is fetched: the file stands in the
//   remote-tracking branch `origin/<local branch>` (`git cat-file -e`), the branch the link names.
//   `readWholeGoal` holds nothing between two reads, so the line becomes the link at the first
//   re-read that finds the file pushed.

import { execFile } from 'node:child_process';
import { escapeMarkdown } from './discordMarkdown';
import type { IdeaDocumentState, MissionState } from './discordStore';

/** The most characters of a mission's goal its status message holds. */
export const GOAL_CAP = 1100;
/** What the embed says while the goal is empty. */
export const EMPTY_GOAL = 'No goal is written.';
/** What a goal cut at the cap ends with. */
export const CUT_MARK = '(...)';

/** The colour of the embed's bar for each state a mission shows. */
export const STATE_COLOURS: Record<MissionState, number> = {
  waiting: 0xfee75c,
  running: 0x57f287,
  stopped: 0xed4245,
  idle: 0x5865f2,
  absent: 0x99aab5,
};

/** The colour of the embed's bar for each state an idea's document shows. */
export const IDEA_STATE_COLOURS: Record<IdeaDocumentState, number> = {
  'open-questions': 0x5865f2,
  'no-open-question': 0x57f287,
  'handed-over': 0x99aab5,
};

/** A repository on GitHub, by its owner and its name. */
export interface GitHubRepository {
  owner: string;
  repo: string;
}

/** Where the whole goal of a mission or an idea is read: its `requirements.md` or `idea.md` by its repo-relative path and, where the file is pushed to GitHub, the link to it there. */
export interface WholeGoal {
  path: string;
  url?: string;
}

/**
 * The goal `goal` as the status message holds it: whole up to `GOAL_CAP` characters, a longer one
 * cut at the last whole word within them and ended with `CUT_MARK`.
 */
export function cutGoal(goal: string): string {
  return cutWords(goal.trim(), GOAL_CAP);
}

/**
 * `text` whole up to `cap` characters, a longer one cut at the last whole word within them, a
 * single word longer than the cap at the cap, and ended with `CUT_MARK` beyond them.
 */
export function cutWords(text: string, cap: number): string {
  const characters = Array.from(text);
  if (characters.length <= cap) {
    return text;
  }
  const within = characters.slice(0, cap).join('');
  const words = (/\s/.test(characters[cap]) ? within : within.replace(/\S+$/, '')).trimEnd();
  return `${words === '' ? within : words} ${CUT_MARK}`;
}

/** The repo-relative path of the `requirements.md` of the mission at `mission`, its path as `missions.py live` prints it. */
export function requirementsPath(mission: string): string {
  return `${mission.replace(/\/+$/, '')}/requirements.md`;
}

/** A remote's address on GitHub in its scp form, `git@github.com:owner/repo.git`, and in its URL form under any of git's schemes. */
const REMOTE_FORMS = [
  /^(?:[^@/\s]+@)?(?:www\.|ssh\.)?github\.com:\/?([^\s]+)$/i,
  /^(?:https?|ssh|git|git\+ssh):\/\/(?:[^@/\s]+@)?(?:www\.|ssh\.)?github\.com(?::\d+)?\/([^\s]+)$/i,
];
/** An owner's or a repository's name as GitHub takes one. */
const NAME = /^[A-Za-z0-9._-]+$/;

/**
 * The GitHub repository the remote address `remote` names, undefined for an address on another
 * host or one naming no owner and repository.
 */
export function parseGitHubRemote(remote: string): GitHubRepository | undefined {
  const address = remote.trim();
  for (const form of REMOTE_FORMS) {
    const matched = form.exec(address);
    if (matched === null) {
      continue;
    }
    const [owner, repo, ...rest] = matched[1]
      .replace(/\/+$/, '')
      .replace(/\.git$/i, '')
      .split('/');
    return rest.length === 0 && owner !== undefined && repo !== undefined && NAME.test(owner) && NAME.test(repo) ? { owner, repo } : undefined;
  }
  return undefined;
}

/** `path` as a URL's path holds it: each segment percent-encoded, the brackets a Markdown link ends on among them, its slashes kept. */
function encodePath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/');
}

/**
 * The link to the file at the repo-relative path `path` on the branch `branch` of `repository`:
 * `https://github.com/<owner>/<repo>/blob/<branch>/<path>`.
 */
export function requirementsLink(repository: GitHubRepository, branch: string, path: string): string {
  return `https://github.com/${repository.owner}/${repository.repo}/blob/${encodePath(branch)}/${encodePath(path)}`;
}

/** The line beneath the goal: the link to the whole goal on GitHub, or, where none leads there, the file's path as plain text. */
export function wholeGoalLine(whole: WholeGoal): string {
  return whole.url === undefined ? `Whole goal at the machine: ${escapeMarkdown(whole.path)}` : `[Whole goal on GitHub](${whole.url})`;
}

/** The embed's description: the goal `goal`, cut at the cap, with the line saying where the whole of it is read beneath it. */
export function goalDescription(goal: string, whole: WholeGoal): string {
  const body = cutGoal(goal);
  return `${body === '' ? EMPTY_GOAL : body}\n\n${wholeGoalLine(whole)}`;
}

/** The embed holding `description`, as `goalDescription` gives it, its bar in the colour `colour`. */
export function describedEmbed(description: string, colour: number): Record<string, unknown> {
  return { description, color: colour };
}

/**
 * The embed of the status message of a mission in the state `state`: the goal `goal`, cut at the
 * cap, with the line saying where the whole of it is read beneath it, coloured by the state.
 */
export function goalEmbed(goal: string, state: MissionState, whole: WholeGoal): Record<string, unknown> {
  return describedEmbed(goalDescription(goal, whole), STATE_COLOURS[state]);
}

/** Runs `git` with `args` from `root`, giving its standard output, or undefined when it failed or could not be started. */
function runGit(git: string, root: string, args: string[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile(git, args, { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024, timeout: 30_000 }, (error, stdout) => {
      resolve(error ? undefined : stdout);
    });
  });
}

/**
 * Where the whole goal of the mission at `mission`, its path as `missions.py live` prints it, is
 * read in the project at `root`: the link to its `requirements.md` on GitHub, on the repository
 * of the remote named `origin` and the branch checked out, where the file stands in that branch's
 * remote-tracking branch, and the file's path alone otherwise. Read locally, with nothing fetched.
 */
export function readWholeGoal(root: string, mission: string, git = 'git'): Promise<WholeGoal> {
  return readWholeFile(root, requirementsPath(mission), git);
}

/** Where the file at the repo-relative path `path`, the one holding a whole goal, is read, as `readWholeGoal` states it for a mission's. */
export async function readWholeFile(root: string, path: string, git = 'git'): Promise<WholeGoal> {
  const remote = await runGit(git, root, ['remote', 'get-url', 'origin']);
  const repository = remote === undefined ? undefined : parseGitHubRemote(remote);
  if (repository === undefined) {
    return { path };
  }
  const branch = (await runGit(git, root, ['symbolic-ref', '--quiet', '--short', 'HEAD']))?.trim();
  if (branch === undefined || branch === '') {
    return { path };
  }
  const pushed = await runGit(git, root, ['cat-file', '-e', `refs/remotes/origin/${branch}:${path}`]);
  return pushed === undefined ? { path } : { path, url: requirementsLink(repository, branch, path) };
}
