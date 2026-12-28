// The look at the mission or the idea of a queued action just before the action starts: whether it
// still stands and, where it does not, how it ended. It is read afresh from the work tree each time,
// whatever the session's live read holds. A mission stands while its `requirements.md` does, and an
// idea while its `idea.md` does and carries no handover mark; at which step either is, is not looked
// at, since the skills' own stops guard the order. A mission that is gone has ended where the project's
// record holds its `Mission-finish:` commit, and an idea where it was handed over, told by the mark in
// its document, or, once the finish of its mission removed it, in the last one git holds. Anything else gone was
// removed with its work not done, and one whose end cannot be read counts as neither, so that it only
// holds work back.
//
// What an answer, a chosen alternative, or an idea input is recorded on is looked at the same way, once
// its mission or idea is known to stand (`readOpenQuestion`): its question must stand open there, and
// the chosen alternative on it, both matched as the skills match them. A question document that
// cannot be read, none standing included, holds the action, since nothing then tells that the question is gone.
//
// Whether a review round converged is told by the same document as the round's run left it
// (`leavesNoQuestion`), and one that cannot be read tells of no convergence. A condition is answered from
// it too (`readCondition`), and one that cannot be read holds the condition and so both its ways.
//
// An action on a mission that its node's idea is still to become finds no mission to look at. For it
// the idea's handover mark is read the same way (`readPromotion`), which names the mission once one
// was made. This module imports nothing from `vscode`.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readFinishedMissions } from './finishedMissions';
import { IDEA_NAME, readIdeaDocument } from './ideaDocument';
import { RemovedHandoverRead, readRemovedHandover } from './ideas';
import { DOCUMENT_NAME, isSameId, readQuestionDocument } from './questions';
import type { Condition, NodeSubject, Outcome, QueuedAction } from './canvasQueue';
import { recordsOnQuestion } from './queueActions';

/**
 * What an action finds of its mission or idea: it `stands`, so the action starts; it `ended`, so the
 * action is passed over with `note`; or the action is `held`, `cause` saying why.
 */
export type SubjectRead = { readonly state: 'stands' } | { readonly state: 'ended'; readonly note: string } | { readonly state: 'held'; readonly cause: string };

export const MISSION_FINISHED = 'Its mission is already finished';
export const IDEA_HANDED_OVER = 'Its idea was already handed over';
export const MISSION_REMOVED = 'Its mission was removed without being finished';
export const IDEA_REMOVED = 'Its idea was removed without being handed over';
export const NOT_PROMOTED = 'Its idea was not promoted to a mission yet';
export const NO_IDEA_NAMED = 'It runs on an idea, and its mission was made of none that the queue knows';
export const NO_MISSION_NAMED = 'Its idea was handed over, but the mark names no mission';

/** What an action finds of the question it records on: it `stands`, it is `gone`, `note` saying what is, or the action is `held`, `cause` saying why. */
export type QuestionRead = { readonly state: 'stands' } | { readonly state: 'gone'; readonly note: string } | { readonly state: 'held'; readonly cause: string };

export const QUESTION_GONE = 'Its question is not open any more';
export const ALTERNATIVE_GONE = 'Its question has no such alternative any more';

/** The note of a review round passed over since the one before it converged. */
export const CONVERGED = 'The round before it left no open question';

/** What a condition finds: it is `decided` with its `outcome`, or `held`, `cause` saying why. */
export type ConditionRead = { readonly state: 'decided'; readonly outcome: Outcome } | { readonly state: 'held'; readonly cause: string };

/** What an idea was handed over as: the mission `made`, with its title where only the project's record still holds it, or why the action is `held`. */
export type PromotionRead = { readonly state: 'made'; readonly mission: string; readonly title?: string } | { readonly state: 'held'; readonly cause: string };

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

/** What the handover of the idea at `idea` reads as, with whether its document still stands. */
async function readHandover(root: string, idea: string): Promise<{ stands: boolean; read: RemovedHandoverRead }> {
  const found = readIdeaDocument(path.join(root, idea, IDEA_NAME));
  if (found.state !== 'read') {
    return { stands: false, read: await readRemovedHandover(root, idea) };
  }
  const { handover } = found.document;
  return { stands: true, read: { state: 'read', handedOver: handover !== undefined, ...handover } };
}

/** The cause that holds an action whose idea is gone with no handover known. */
function goneCause(read: RemovedHandoverRead): string {
  return read.state === 'failed' ? `Its idea is gone, and whether it was handed over could not be read: ${read.cause}` : IDEA_REMOVED;
}

async function readIdea(root: string, idea: string): Promise<SubjectRead> {
  const { stands: standing, read } = await readHandover(root, idea);
  if (read.state === 'read' && read.handedOver) {
    return { state: 'ended', note: IDEA_HANDED_OVER };
  }
  return standing ? { state: 'stands' } : { state: 'held', cause: goneCause(read) };
}

/**
 * The mission the idea at `idea` was handed over as, in the project at `root`, `missionsTool` being
 * the plugin's missions tool: the one its mark names, whether or not that one still stands.
 */
export async function readPromotion(root: string, missionsTool: string, idea: string): Promise<PromotionRead> {
  const { stands: standing, read } = await readHandover(root, idea);
  if (read.state === 'failed' || !read.handedOver) {
    return { state: 'held', cause: standing ? NOT_PROMOTED : goneCause(read) };
  }
  const { mission } = read;
  if (mission === undefined) {
    return { state: 'held', cause: NO_MISSION_NAMED };
  }
  if (stands(path.join(root, mission, 'requirements.md'))) {
    return { state: 'made', mission };
  }
  const finished = await readFinishedMissions(root, missionsTool);
  const title = finished.state === 'read' ? finished.missions.find((each) => each.path === mission)?.title : undefined;
  return { state: 'made', mission, ...(title === undefined || title === '-' ? {} : { title }) };
}

/** What stands now of the mission or the idea of a node, in the project at `root`, `missionsTool` being the plugin's missions tool. */
export function readSubject(root: string, missionsTool: string, { kind, path: at }: Pick<NodeSubject, 'kind' | 'path'>): Promise<SubjectRead> {
  return kind === 'mission' ? readMission(root, missionsTool, at) : readIdea(root, at);
}

/** The open questions standing on the mission or the idea now, each its Short Title and the ids of its alternatives, or why they cannot be read. */
function openQuestions(root: string, { kind, path: at }: Pick<NodeSubject, 'kind' | 'path'>): { title: string; alternatives: string[] }[] | string {
  if (kind === 'mission') {
    const read = readQuestionDocument(path.join(root, at, DOCUMENT_NAME));
    return read.state === 'read'
      ? read.document.questions.map(({ id, alternatives }) => ({ title: id, alternatives: alternatives.map((each) => each.id) }))
      : read.state === 'missing' ? `${DOCUMENT_NAME} is missing` : read.message;
  }
  const read = readIdeaDocument(path.join(root, at, IDEA_NAME));
  if (read.state === 'missing') {
    return `${IDEA_NAME} is missing`;
  }
  const { questions, handover } = read.document;
  if (handover !== undefined) {
    return IDEA_HANDED_OVER;
  }
  return questions.state === 'read' ? questions.content.map(({ title }) => ({ title, alternatives: [] })) : questions.message;
}

/** The cause of a hold by open questions that cannot be read, `why` saying why. */
function unreadQuestions(why: string): string {
  return `The open questions could not be read: ${why}`;
}

/** Whether the question document of the mission at `mission`, in the project at `root`, can be read and holds no open question. */
export function leavesNoQuestion(root: string, mission: string): boolean {
  const open = openQuestions(root, { kind: 'mission', path: mission });
  return typeof open !== 'string' && open.length === 0;
}

/** What the condition `asks` finds now on the mission or the idea `subject`, in the project at `root`. */
export function readCondition(root: string, subject: Pick<NodeSubject, 'kind' | 'path'>, asks: Condition): ConditionRead {
  switch (asks) {
    case 'openQuestions': {
      const open = openQuestions(root, subject);
      return typeof open === 'string' ? { state: 'held', cause: unreadQuestions(open) } : { state: 'decided', outcome: open.length > 0 ? 'yes' : 'no' };
    }
  }
}

/**
 * What stands now of the open question `action` records an answer, a chosen alternative, or an input
 * on, on the mission or the idea `subject` in the project at `root`; one that records on none has
 * nothing to look at and stands.
 */
export function readOpenQuestion(root: string, subject: Pick<NodeSubject, 'kind' | 'path'>, { run, values }: Pick<QueuedAction, 'run' | 'values'>): QuestionRead {
  const { 'Short Title': title, 'Alternative Id': alternative } = values;
  if (!recordsOnQuestion(run) || title === undefined) {
    return { state: 'stands' };
  }
  const open = openQuestions(root, subject);
  if (typeof open === 'string') {
    return { state: 'held', cause: unreadQuestions(open) };
  }
  const question = open.find((each) => isSameId(each.title, title));
  if (question === undefined) {
    return { state: 'gone', note: QUESTION_GONE };
  }
  return alternative === undefined || question.alternatives.some((each) => isSameId(each, alternative)) ? { state: 'stands' } : { state: 'gone', note: ALTERNATIVE_GONE };
}
