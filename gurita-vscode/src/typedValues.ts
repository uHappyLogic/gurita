// The values a button's run needs typed, and the prompts asking for them, importing nothing from
// `vscode`: one table each for a question card's two buttons, the two mission-wide actions taking a
// value, the mission-starting rows with the bootstrap offer, and the five actions on an existing
// idea, each naming in order the placeholders its click asks for, and one prompt per typed value. The mission page asks for them
// in VS Code's own input UI (`askValues` in `pane.ts`), a long value in the input panel and every
// other in an input box.

import type { StartingButton } from './startingRows';

/** A button on a question's card. */
export type QuestionButton = 'discussQuestion' | 'answerQuestion';

/** A button among a mission page's mission-wide actions. */
export type MissionAction = 'discussTask' | 'askMission';

/** The placeholder values each question-card button fills, beyond the mission's path and the Short Title. */
export const QUESTION_BUTTONS: Readonly<Record<QuestionButton, { typed: readonly string[] }>> = {
  discussQuestion: { typed: ['note'] },
  answerQuestion: { typed: ['answer text'] },
};

/** The placeholder values each button among a mission page's mission-wide actions has typed, in the order it asks for them. */
export const MISSION_ACTIONS: Readonly<Record<MissionAction, { typed: readonly string[] }>> = {
  discussTask: { typed: ['issue description'] },
  askMission: { typed: ['question'] },
};

/** The placeholder values each mission-starting row and the bootstrap offer row has typed, in the order it asks for them. */
export const MISSION_BUTTONS: Readonly<Record<StartingButton, { typed: readonly string[] }>> = {
  bootstrap: { typed: [] },
  discussGoal: { typed: ['idea description'] },
  defineMission: { typed: ['idea path'] },
};

/** An action on an existing idea, by the key its fixed-name recipe is listed under. */
export type IdeaButton = 'reviewIdea' | 'discussIdeaQuestion' | 'inputIdeaQuestion' | 'askIdea' | 'inputIdeaDecision';

/**
 * The placeholder values each action on an existing idea fills: `selected`, beyond the idea's path,
 * those taken from the open question or the decision it is started on, and `typed`, those asked for.
 */
export const IDEA_BUTTONS: Readonly<Record<IdeaButton, { selected: readonly string[]; typed: readonly string[] }>> = {
  reviewIdea: { selected: [], typed: [] },
  discussIdeaQuestion: { selected: ['Short Title'], typed: [] },
  inputIdeaQuestion: { selected: ['Short Title'], typed: ['idea input'] },
  askIdea: { selected: [], typed: ['idea question'] },
  inputIdeaDecision: { selected: ['Decision Identifier'], typed: ['idea input'] },
};

/** The prompt for each typed value, with the hint an input box shows while it is empty. */
export const PROMPTS: Readonly<Record<string, { prompt: string; placeHolder?: string }>> = {
  'answer text': { prompt: 'The answer, recorded as the decision' },
  'idea description': { prompt: 'The idea, what you want done, however rough' },
  'idea path': {
    prompt: "The idea's directory, the one holding its idea.md, as a path from the project root, trailing slash included",
    placeHolder: 'ideas/getting-started-guide/',
  },
  'idea input': { prompt: "Your input, what you hold on it, written into the idea's document" },
  'idea question': { prompt: 'A question about the idea, or something you hold about it, stated outright' },
  'issue description': { prompt: 'The issue, to be clarified into tasks for this mission' },
  question: { prompt: 'The question, answered in the context of this mission' },
  note: {
    prompt: 'An optional note for the discussion, carried after the Short Title; leave it empty for none',
    placeHolder: 'Optional',
  },
};

/**
 * The typed values asked for in the input panel rather than an input box, the long ones a line may
 * need, each with its panel's editor-tab title; the idea's path, the discussion note, and the
 * question stay in VS Code's own input box.
 */
export const PANEL_VALUES: Readonly<Record<string, string>> = {
  'answer text': 'Gurita: Answer',
  'idea description': 'Gurita: Idea',
  'idea input': 'Gurita: Input',
  'idea question': 'Gurita: Ask',
  'issue description': 'Gurita: Issue',
};
