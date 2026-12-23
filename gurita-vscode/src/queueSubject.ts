// The look at the mission or the idea of a queued action just before the action starts: whether it
// still stands and, where it does not, how it ended. It is read afresh from the work tree each time,
// whatever the session's live read holds. A mission stands while its `requirements.md` does, and an
// idea while its `idea.md` does and carries no handover mark; at which step either is, is not looked
// at, since the skills' own stops guard the order. A mission that is gone has ended where the project's
// record holds its `Mission-finish:` commit, and an idea where it was handed over, told by the mark in
// its document, or, once the finish of its mission removed it, in the last one git holds. Anything else gone was
// removed with its work not done, and one whose end cannot be read counts as neither, so that it only
// holds work back. This module imports nothing from `vscode`.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readFinishedMissions } from './finishedMissions';
import { IDEA_NAME, readIdeaDocument } from './ideaDocument';
import { readRemovedHandover } from './ideas';
import type { QueueRow } from './queue';

/**
 * What an action finds of its mission or idea: it `stands`, so the action starts; it `ended`, so the
 * action is passed over with `note`; or the action is `held`, `cause` saying why.
 */
export type SubjectRead = { readonly state: 'stands' } | { readonly state: 'ended'; readonly note: string } | { readonly state: 'held'; readonly cause: string };

export const MISSION_FINISHED = 'Its mission is already finished';
export const IDEA_HANDED_OVER = 'Its idea was already handed over';
export const MISSION_REMOVED = 'Its mission was removed without being finished';
export const IDEA_REMOVED = 'Its idea was removed without being handed over';

/** Whether a file stands at `file`; one that cannot be looked at counts as standing. */
function stands(file: string): boolean {
  try {
    return fs.statSync(file).isFile();
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    return code !== 'ENOENT' && code !== 'ENOTDIR';
  }
}

async function readMission(root: string, missionsTool: string, mission: string): Promise<SubjectRead> {
  if (stands(path.join(root, mission, 'requirements.md'))) {
    return { state: 'stands' };
  }
  const read = await readFinishedMissions(root, missionsTool);
  if (read.state === 'failed') {
    return { state: 'held', cause: `Its mission is gone, and whether it was finished could not be read: ${read.cause}` };
  }
  return read.missions.some((each) => each.path === mission) ? { state: 'ended', note: MISSION_FINISHED } : { state: 'held', cause: MISSION_REMOVED };
}

async function readIdea(root: string, idea: string): Promise<SubjectRead> {
  const read = readIdeaDocument(path.join(root, idea, IDEA_NAME));
  if (read.state === 'read') {
    return read.document.handover === undefined ? { state: 'stands' } : { state: 'ended', note: IDEA_HANDED_OVER };
  }
  const removed = await readRemovedHandover(root, idea);
  if (removed.state === 'failed') {
    return { state: 'held', cause: `Its idea is gone, and whether it was handed over could not be read: ${removed.cause}` };
  }
  return removed.handedOver ? { state: 'ended', note: IDEA_HANDED_OVER } : { state: 'held', cause: IDEA_REMOVED };
}

/** What stands now of the mission or the idea of a row, in the project at `root`, `missionsTool` being the plugin's missions tool. */
export function readSubject(root: string, missionsTool: string, { kind, path: at }: Pick<QueueRow, 'kind' | 'path'>): Promise<SubjectRead> {
  return kind === 'mission' ? readMission(root, missionsTool, at) : readIdea(root, at);
}
