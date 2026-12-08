import { test } from 'node:test';
import * as assert from 'node:assert';
import {
  COMPONENT,
  DESCRIPTION_LIMIT,
  GOAL_LABEL,
  INPUT_LIMIT,
  LABEL_LIMIT,
  TEXT_STYLE,
  TITLE_LIMIT,
  modalData,
  submittedValues,
} from '../discordModals';
import { MISSION_ACTIONS, MISSION_BUTTONS, PROMPTS, QUESTION_BUTTONS } from '../typedValues';

// The modals Discord's bridge opens for a button whose run needs typed values, pinned on plain
// values: each modal's inputs, in the order the page asks for them and with the page's own prompts,
// and the values read back from a submission exactly as typed. Their opening and their submission
// starting the action are pinned in `discordInteractions.test.ts` and `pane.test.ts`.

const KEY = 'g1.abcdefghijklmnopqrstuvwx';

/** The text input inside a modal's `index`th component. */
function inputOf(modal: Record<string, unknown>, index: number): Record<string, unknown> {
  return ((modal.components as Record<string, unknown>[])[index].component as Record<string, unknown>);
}

test("each button's modal holds one input per value its page click asks for, in order, each under a short label with the page's own prompt as its description", () => {
  const label = (name: string, text: string, input: Record<string, unknown>) => ({
    type: COMPONENT.label,
    label: text,
    description: PROMPTS[name].prompt,
    component: { type: COMPONENT.textInput, custom_id: name, ...input },
  });
  const answer = label('answer text', 'Answer', { style: TEXT_STYLE.paragraph, required: true });
  const note = label('note', 'Note (optional)', { style: TEXT_STYLE.short, required: false, placeholder: 'Optional' });
  const issue = label('issue description', 'Issue', { style: TEXT_STYLE.paragraph, required: true });
  const question = label('question', 'Question', { style: TEXT_STYLE.short, required: true });
  const goal = label('goal', GOAL_LABEL, { style: TEXT_STYLE.paragraph, required: true, max_length: INPUT_LIMIT });
  const scope = label('scope', 'Scope', { style: TEXT_STYLE.short, required: true, placeholder: '.' });

  const modals: [string, readonly string[], unknown[]][] = [
    ['Answer', QUESTION_BUTTONS.answerQuestion.typed, [answer]],
    ['Discuss', QUESTION_BUTTONS.discussQuestion.typed, [note]],
    ['New task', MISSION_ACTIONS.discussTask.typed, [issue]],
    ['Ask in mission context', MISSION_ACTIONS.askMission.typed, [question]],
    ['New mission', MISSION_BUTTONS.discussGoal.typed, [goal]],
    ['Define mission', MISSION_BUTTONS.defineMission.typed, [goal, scope]],
  ];
  for (const [title, values, inputs] of modals) {
    assert.deepStrictEqual(modalData(KEY, title, values), { custom_id: KEY, title, components: inputs }, title);
  }
  assert.deepStrictEqual(MISSION_BUTTONS.bootstrap.typed, [], 'the bootstrap offer asks for nothing, so opens no modal');
});

test("the goal's input takes at most Discord's 4,000 characters and its label says a longer goal is defined at the machine, and every label and description fits Discord's limits", () => {
  for (const title of ['New mission', 'Define mission']) {
    const goal = inputOf(modalData(KEY, title, ['goal']), 0);
    assert.strictEqual(goal.max_length, 4000);
  }
  assert.match(GOAL_LABEL, /longer.*at the machine/);
  for (const name of Object.keys(PROMPTS)) {
    const component = (modalData(KEY, 'T', [name]).components as Record<string, string>[])[0];
    assert.ok([...component.label].length <= LABEL_LIMIT, `${name}'s label fits`);
    assert.strictEqual(component.description, PROMPTS[name].prompt, `${name}'s description is the page's prompt, whole`);
    assert.ok([...component.description].length <= DESCRIPTION_LIMIT);
  }
  const long = modalData(KEY, 'A'.repeat(60), ['question']).title as string;
  assert.strictEqual([...long].length, TITLE_LIMIT);
  assert.ok(long.endsWith('…'));
});

test("a submission's values are read exactly as typed, from label components or the older action rows, and only the values the modal asked for", () => {
  const typed = '  Line one with "quotes", $(rm -rf ~) and `ticks`\nline two\t';
  const labelled = {
    custom_id: KEY,
    components: [
      { type: COMPONENT.label, id: 1, component: { type: COMPONENT.textInput, id: 2, custom_id: 'goal', value: typed } },
      { type: COMPONENT.label, id: 3, component: { type: COMPONENT.textInput, id: 4, custom_id: 'scope', value: 'pkg' } },
    ],
  };
  assert.deepStrictEqual(submittedValues(labelled, ['goal', 'scope']), { goal: typed, scope: 'pkg' });
  const rows = { custom_id: KEY, components: [{ type: COMPONENT.row, components: [{ type: COMPONENT.textInput, custom_id: 'question', value: typed }] }] };
  assert.deepStrictEqual(submittedValues(rows, ['question']), { question: typed });
  assert.deepStrictEqual(submittedValues(labelled, ['goal']), { goal: typed }, 'a value not asked for is left out');
  assert.deepStrictEqual(submittedValues({ components: [] }, ['note']), {}, 'a value the submission lacks is left out');
  assert.deepStrictEqual(submittedValues(undefined, ['note']), {});
});
